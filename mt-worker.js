// Translation, on the device. Runs Mozilla's Bergamot engine (the one inside Firefox) in a worker.
// Messages in:  {init:{'ru-en':{model,lex,vocab}, 'en-ru':{...}}}  then  {id, dir, text}
// Messages out: {ready:true} | {id, text} | {id, error} | {fatal}
let service, models = {}, M;

// The matrix routines Firefox supplies natively; other browsers use the copies inside the wasm.
const GEMM = {
    'int8_prepare_a': 'int8PrepareAFallback',
    'int8_prepare_b': 'int8PrepareBFallback',
    'int8_prepare_b_from_transposed': 'int8PrepareBFromTransposedFallback',
    'int8_prepare_b_from_quantized_transposed': 'int8PrepareBFromQuantizedTransposedFallback',
    'int8_prepare_bias': 'int8PrepareBiasFallback',
    'int8_multiply_and_add_bias': 'int8MultiplyAndAddBiasFallback',
    'int8_select_columns_of_b': 'int8SelectColumnsOfBFallback'
};

const aligned = (buf, size) => {
  const mem = new M.AlignedMemory(buf.byteLength, size);
  mem.getByteArrayView().set(new Int8Array(buf));
  return mem;
};

const config = `beam-size: 1
normalize: 1.0
word-penalty: 0
max-length-break: 128
mini-batch-words: 1024
workspace: 16
max-length-factor: 2.0
skip-cost: true
cpu-threads: 0
quiet: true
quiet-translation: true
gemm-precision: int8shiftAlphaAll
alignment: soft
`;

async function init(files) {
  M = await new Promise((resolve, reject) => {
    self.Module = {
      instantiateWasm: (info, accept) => {
        let ex;
        const gemm = {};
        for (const [name, inner] of Object.entries(GEMM)) gemm[name] = (...a) => ex[inner](...a);
        WebAssembly.instantiate(files.wasm, { ...info, wasm_gemm: gemm })
          .then(({ instance }) => { files.wasm = null; ex = instance.exports.asm || instance.exports; accept(instance); }, reject);
        return {};
      },
      onAbort: e => reject(new Error('translator stopped: ' + e)),
      onRuntimeInitialized: () => resolve(self.Module),
    };
    importScripts('vendor/bergamot-translator-worker.js');
  });
  service = new M.BlockingService({ cacheSize: 256 });
  for (const dir of ['ru-en', 'en-ru']) {
    const f = files[dir], vocabs = new M.AlignedMemoryList();
    vocabs.push_back(aligned(f.vocab, 64));
    files[dir] = null;      // no word shortlist: it saves a little time and breaks Russian endings ("я сыты")
    models[dir] = new M.TranslationModel(config, aligned(f.model, 256), new M.AlignedMemory(0, 64), vocabs, null);
  }
}

function translate(dir, text) {
  const input = new M.VectorString(), opts = new M.VectorResponseOptions();
  input.push_back(text);
  opts.push_back({ qualityScores: false, alignment: false, html: false });
  const res = service.translate(models[dir], input, opts);
  const out = res.get(0).getTranslatedText();
  input.delete(); opts.delete(); res.delete();
  return out;
}

self.onmessage = async ({ data }) => {
  if (data.init) {
    try { await init(data.init); postMessage({ ready: true }); }
    catch (e) { postMessage({ fatal: String(e && e.message || e) }); }
    return;
  }
  try { postMessage({ id: data.id, text: translate(data.dir, data.text) }); }
  catch (e) { postMessage({ id: data.id, error: String(e && e.message || e) }); }
};

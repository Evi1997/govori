// Hands microphone sound to the page as 16 kHz chunks of 0.1 s, filtered so high sounds do not fold into speech.
class Mic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;
    const half = Math.ceil(12 * this.step), n = 2 * half + 1, cut = Math.min(0.46 / this.step, 0.5);
    this.h = new Float32Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const x = i - half, w = 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (n - 1));
      sum += this.h[i] = (x ? Math.sin(2 * Math.PI * cut * x) / (Math.PI * x) : 2 * cut) * w;
    }
    for (let i = 0; i < n; i++) this.h[i] /= sum;
    this.ring = new Float32Array(n); this.at = 0; this.pos = 0;
    this.out = new Float32Array(1600); this.k = 0;
  }
  process([input]) {
    const x = input[0], { h, ring } = this, n = h.length;
    if (!x) return true;
    for (let i = 0; i < x.length; i++) {
      ring[this.at] = x[i];
      this.at = (this.at + 1) % n;
      if (++this.pos >= this.step) {
        this.pos -= this.step;
        let s = 0;
        for (let j = 0, r = this.at; j < n; j++) { s += h[j] * ring[r]; if (++r === n) r = 0; }
        this.out[this.k++] = s;
        if (this.k === 1600) { this.port.postMessage(this.out.slice()); this.k = 0; }
      }
    }
    return true;
  }
}
registerProcessor('mic', Mic);

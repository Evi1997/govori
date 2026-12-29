
How the Russian is made natural: `polish.js` tidies spoken English (stumbles, slang, learner's mistakes), tells the engine whether the listener is *вы* or *ты*, and fits the endings to the speaker. Checks: `node tests/text.test.js` and `node tests/polish.test.js`.

Two larger models are optional: a more fluent English to Russian model (`models/mt-plus`) and GigaAM v3 (`models/sharp`), which also decides which language was spoken.

*Just listen* hears Russian only and shows English subtitles on a dark screen. It never speaks unless the headphone setting is on.

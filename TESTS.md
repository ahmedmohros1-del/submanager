# Test runners and training corpus

The runners and the training corpus live in this repo at **`tests/tests/`**:

- `tests/tests/README.md` — how to run each runner, and the state of the work (per-category pass rates, what is fixed, what is unfinished).
- `tests/tests/mock.js` — local server for the app plus a fake Gemini/Groq streaming API (`APP_DIR=<folder> node mock.js`, listens on :8310; a key containing `BADKEY` returns 401).
- `tests/tests/battery.js` — 66 assistant cases.
- `tests/tests/addcases.js` — 9 card cases (add customer + subscription in one sentence, follow-ups, corrections).
- `tests/tests/advcases.js` — 10 adversarial cases.
- `tests/tests/corpus.js` — 351 Egyptian-Arabic inputs across 13 categories plus 30 multi-turn dialogues (113 turns).
- `tests/tests/corpusrun.js` — runs the corpus through the real chat pipeline and prints per-category pass rates.

Quick start:

```
APP_DIR=/path/to/app node tests/tests/mock.js &
URL=http://localhost:8310/ node tests/tests/corpusrun.js
URL=http://localhost:8310/ node tests/tests/addcases.js
URL=http://localhost:8310/ node tests/tests/advcases.js
```

The runners need `puppeteer-core` and a Chrome binary; the two paths to adjust are at the top of each file.
Set `URL` to the live site to run the same cases against production.

# SubManager test runners

These are the runners used to verify the app at https://ahmedmohros1-del.github.io/submanager/.
They drive the real app in headless Chrome against a local mock of the AI provider.

## What each file is

- `mock.js` — serves the built app from a folder and fakes the Gemini/Groq streaming APIs.
  Start it with `APP_DIR=<folder with index.html and app1..app5.js> node tests/mock.js` (listens on :8310).
  A key containing `BADKEY` gets a 401, for testing the wrong-key path.
- `battery.js` — 66 assistant cases (parsing, money answers, malformed model replies, open questions).
  Run by `corpusrun`-style harness or the older `runbat.js`; asserts via `expect`/`shape` fields.
- `addcases.js` — 9 card cases: adding a customer and subscription in one sentence, follow-ups that fill a
  missing field, corrections, duration words. Run: `URL=http://localhost:8310/ node tests/addcases.js`.
- `advcases.js` — 10 adversarial cases (bare commands, run-on text, numbers in words, greetings, duplicate
  commands). Run: `URL=http://localhost:8310/ node tests/advcases.js`.
- `corpus.js` — the training corpus: 351 Egyptian-Arabic inputs across 13 categories plus 30 multi-turn
  dialogues (113 turns). Each input carries `cat` and `want` (what should happen).
- `corpusrun.js` — runs the corpus through the real chat pipeline and prints per-category pass rates.
  `ONLY=customer,pay OUT=/tmp/x.json URL=http://localhost:8310/ node tests/corpusrun.js`
  (`ONLY` takes a comma-separated list of categories; omit it to run everything.)

## How to run

```
APP_DIR=/path/to/app node tests/mock.js &      # :8310
URL=http://localhost:8310/ node tests/corpusrun.js
URL=http://localhost:8310/ node tests/addcases.js
URL=http://localhost:8310/ node tests/advcases.js
```

All runners need `puppeteer-core` and a Chrome binary. The originals used
`require('/tmp/pptr/node_modules/puppeteer-core')` and `/usr/bin/google-chrome`; adjust those two lines if
your environment differs. Set `URL` to the live site to run the same cases against production.

## State of the work (Phase 2, in progress)

Corpus pass rates measured on the local build before/after the fixes in this round:

| category | before | after |
|---|---|---|
| customer | 17% | 92% |
| edit | 0% | 83% |
| sub | 97% | 97% |
| renew | 0% | 76% |
| pay | 9% | (in progress) |
| sale | 0% | (in progress) |
| expense | 0% | (in progress) |
| money / perCustomer / correction / ambiguous / smalltalk / hostile | not run yet | |

Fixed so far: word numbers (مية/ألفين), dual durations (شهرين/سنتين/ونص), stop-word matching against
normalized Arabic, existing-customer detection, bare commands and bare service words, duplicate command
guard, local customer-add, local edit (phone/name/note), local renew and cancel, wrong-key error text.

Still unfinished: payments, sales and expenses typed in the free-phrasing forms the corpus uses
("خالد دفع 200", "بيع نتفليكس لخالد 300", "صرفت 60 على نت") do not produce cards on the local path yet;
the money, per-customer, correction, ambiguous, smalltalk and hostile categories have not been measured;
dialogues have not been run at all.

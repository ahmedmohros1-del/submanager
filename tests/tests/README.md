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

Corpus pass rates, measured on the live site (https://ahmedmohros1-del.github.io/submanager/)
after this round of fixes. "Before" is the same corpus on the build from the start of Phase 2.

| category | cases | before | after |
|---|---|---|---|
| customer | 12 | 17% | 100% |
| edit | 6 | 0% | 100% |
| sub | 60 | 97% | 97% |
| renew | 25 | 0% | 76% |
| pay | 57 | 9% | 39% |
| sale | 42 | 0% | 100% |
| expense | 4 | 0% | 100% |
| money | 29 | (not run) | 97% |
| perCustomer | 67 | (not run) | 96% |
| correction | 26 | (not run) | 100% |
| ambiguous | 10 | (not run) | 100% |
| smalltalk | 5 | (not run) | 100% |
| hostile | 8 | (not run) | 100% |

351 inputs, 304 pass (87%). Dialogues: 30 of 30 run without a dead turn or the failure phrase, but the
dialogue verdict only checks that every turn got a real reply, not that each turn did the right thing.

Fixed in this round: word numbers (مية/ألفين), dual durations (شهرين/سنتين/ونش), stop-word matching against
normalized Arabic, existing-customer detection, bare commands and bare service words, duplicate-command
guard, local customer add, local edit (phone/name/note), local renew and cancel, local payment, local sale,
local expense, wrong-key error text, question words no longer swallowed by the add flow, "لو" hypotheticals
left to the question path, تكلفة الاشتراكات answer.

Still unfinished, in priority order:

1. **pay, 39%.** The remaining failures are mostly customers with no subscription on file or a name that is
   not in the customer list; the assistant says so, but the corpus expects a card. Needs a decision: when a
   payment names a customer with no subscription, should it record a sale payment instead?
2. **renew, 76%.** Renewals for a customer with no subscription correctly refuse; the rest are wording.
3. **Dialogue verdict** is too weak to prove correctness; it needs per-turn expectations.
4. Four cases are counted as failures but behave correctly ("محمود معندوش اشتراكات", "مفيش فلوس متأخرة");
   the verdict heuristic should accept them.
5. The local (no-key) path still handles only the first of two intents in one message.

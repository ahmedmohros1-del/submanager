# Test runners and training corpus

The runners and the training corpus live in this repo at **`tests/tests/`**:

- `tests/tests/README.md` — how to run each runner, and the state of the work (per-category pass rates, what is fixed, what is unfinished).
- `tests/tests/mock.js` — local server for the app plus a fake Gemini/Groq streaming API (`APP_DIR=<folder> node mock.js`, listens on :8310; a key containing `BADKEY` returns 401).
- `tests/tests/battery.js` — 66 assistant cases.
- `tests/tests/addcases.js` — 9 card cases (add customer + subscription in one sentence, follow-ups, corrections).
- `tests/tests/advcases.js` — 10 adversarial cases.
- `tests/tests/corpus.js` — 351 Egyptian-Arabic inputs across 13 categories plus 30 multi-turn dialogues (113 turns).
- `tests/tests/corpusrun.js` — runs the corpus through the real chat pipeline and prints per-category pass rates.
- `tests/tests/numrun.js` — 20 numeric questions on a seeded dataset; every number in every answer must equal
  a value computed from the seeded records, and a number that traces to nothing fails the case.
- `tests/tests/financerun.js` — the money screen from its own buttons: add a sale and an expense through the
  form, pay part of a sale, switch between this month / last month / all, and check every figure against
  financeTotals with no NaN on screen.
- `tests/tests/cornersrun.js` — screen corners: every view empty, very long names on every view, 60 customers
  and 60 sales with search, and all views again at 320px; no sideways scroll, no NaN, no blank screen.
- `tests/tests/settingsrun.js` — the settings screen point by point: every field present, auto-lock and
  country code saved and surviving a reload, the bot's provider/keys/models saved with the key fields masked,
  deleting one key leaves the other, the running build version is shown, a settings screen with no key at all stays clean, a very long name
  wraps instead of stretching the page, 320px has no sideways scroll, and a plan edit reaches the
  subscription on it without touching the customer's agreed price.
- `tests/tests/dialtrain.js` — 335 multi-turn dialogues (1081 turns) driven against the real app: each turn is
  judged as a person would (a card of the right type, a question, a number matching the store, or a sensible
  sentence), and cards are confirmed or cancelled mid-dialogue so later turns see the result.
- `tests/tests/crossrun.js` — the chat's money answers must equal the finance screen's numbers (sales, expenses, profit, total owed), and the total owed must equal the sum of the per-customer balances, both before and after a renewal recorded through the chat (10 checks).
- `tests/tests/privacyrun.js` — privacy checks: the cases export carries no phone number, no real customer name, no notes and no raw card payload (names become «عميل 1»، «عميل 2»، phones and amounts are masked), and the snapshot sent to the model provider carries no phone, email or notes fields.
- `tests/tests/caserun.js` — the local training log: a clarify turn is recorded, a cancelled card is recorded
  with its state, the log keeps the last 200 and survives a reload, and «تصدير الحالات» downloads it as JSON.

Quick start:

```
APP_DIR=/path/to/app node tests/tests/mock.js &
URL=http://localhost:8310/ node tests/tests/corpusrun.js
URL=http://localhost:8310/ node tests/tests/addcases.js
URL=http://localhost:8310/ node tests/tests/advcases.js
URL=http://localhost:8310/ node tests/tests/numrun.js
URL=http://localhost:8310/ node tests/tests/caserun.js
URL=http://localhost:8310/ node tests/tests/dialtrain.js
URL=http://localhost:8310/ node tests/tests/settingsrun.js
URL=http://localhost:8310/ node tests/tests/cornersrun.js
URL=http://localhost:8310/ node tests/tests/financerun.js
```

The runners need `puppeteer-core` and a Chrome binary; the two paths to adjust are at the top of each file.
Set `URL` to the live site to run the same cases against production.

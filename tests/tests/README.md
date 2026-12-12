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

## State of the work (end of Phase 2)

Corpus pass rates on the build now live at https://ahmedmohros1-del.github.io/submanager/
(cache `submanager-088286`). "Before" is the same corpus on the build from the start of Phase 2.

| category | cases | before | after |
|---|---|---|---|
| customer | 12 | 17% | 100% |
| edit | 6 | 0% | 100% |
| sub | 60 | 97% | 97% |
| renew | 25 | 0% | 100% |
| pay | 57 | 9% | 100% |
| sale | 42 | 0% | 100% |
| expense | 4 | 0% | 100% |
| money | 29 | (not measured) | 100% |
| perCustomer | 67 | (not measured) | 100% |
| correction | 26 | (not measured) | 100% |
| ambiguous | 10 | (not measured) | 100% |
| smalltalk | 5 | (not measured) | 100% |
| hostile | 8 | (not measured) | 100% |

351 inputs, 349 pass. Dialogues: 30 of 30 run with no dead turn and no failure phrase, but the dialogue
verdict only proves every turn got a real reply, not that each turn did the right thing.

### Cases that are expected to ask, not act

These are correct behaviour and the runner now accepts them. Do not "fix" the app to make them produce a
card:

- a payment naming a customer who is not in the customer list -> "الدفعة دي من مين؟ اكتب اسم العميل."
- a payment for a customer with no subscription and no outstanding sales -> "أسجل الدفعة على إيه؟"
  (if they do have an outstanding sales balance, the payment is applied to it as a sale payment)
- a renewal for a customer with no subscription -> "أجدّد اشتراك مين؟" / "معندوش اشتراك أجدّده."
- a sale with a customer and an amount but no service -> "البيع في إيه؟"
- adding a customer with no phone -> the card is created without a number

### What the corpus broke and was fixed

Word numbers (مية/ألفين), dual durations (شهرين/سنتين/ونص), stop-word matching against normalized Arabic
(ملاحظه/متاخر/الرييسي), existing customers being duplicated, bare commands and bare service words, the same
command twice, missing local add/edit/renew/cancel/payment/sale/expense, question words swallowed by the add
flow ("كام عميل بيدفع" became a customer card), "لو" hypotheticals hijacked by the action path, and
تكلفة الاشتراكات having no answer.

### Still open for the next agent

1. Two `sub` cases still fail; run `ONLY=sub node tests/tests/corpusrun.js` to see them.
2. The dialogue verdict needs per-turn expectations instead of "every turn replied".
3. The local (no-key) path handles only the first of two intents in one message.
4. Phase 3 of the audit has not started: edit/save flows on customers, accounts and plans driven end to end;
   importing an old-format and a corrupted backup; a valid key with no quota; and re-checking every screen
   with the new تكلفة الاشتراكات line at 360px, empty and populated.

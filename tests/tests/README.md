# SubManager test runners

These are the runners used to verify the app at https://ahmedmohros1-del.github.io/submanager/.
They drive the real app in headless Chrome against a local mock of the AI provider.

## What each file is

- `mock.js` — serves the built app from a folder and fakes the Gemini/Groq streaming APIs.
  Start it with `APP_DIR=<folder with index.html and app1..app5.js> node mock.js` (listens on :8310).
  A key containing `BADKEY` gets 401; a key containing `NOQUOTA` gets 429 with a quota body.
- `seed.js` — the data every runner starts from: خالد (subscription on a master account + open sale),
  سارة (paid up), محمود (open sale, no subscription), حسن (no subscription and no balance), two platforms
  with their plans, one account with تكلفة تجديد 100, one expense.
- `battery.js` — 66 assistant cases (parsing, money answers, malformed model replies, open questions).
- `batrun.js` — runs all 66 battery cases. Cases with a `reply` get that reply from a stubbed provider over
  SSE and the app's handling is checked; cases with `local:true` are answered with no key and checked for
  their `shape` words.
- `addcases.js` — 9 card cases: adding a customer and subscription in one sentence, follow-ups, corrections.
- `advcases.js` — 10 adversarial cases (bare commands, run-on text, numbers in words, greetings, duplicates).
- `numrun.js` — seeds a known dataset (5 customers, 3 subscriptions, 5 sales, 3 expenses across today, this
  month and last month) and asks 20 numeric questions: profit for today / this month / last month / all
  records, sales, expenses, subscription cost, total owed, one customer's debt, counts, expiring this week,
  collections, top debtor, a price. Every number in each answer must equal a value computed here from the
  seeded rows — the runner never calls `financeTotals`, so a bug in the totals shows up too. A number in a
  reply that traces to no stored record fails the case.
- `financerun.js` — the money screen driven by its own buttons: add a sale, add an expense, pay part of a
  sale, switch periods, and verify each figure against financeTotals.
- `settingsrun.js` — settings point by point: every field present, auto-lock and country code saved and
  surviving a reload, the bot's provider/keys/models saved with key fields masked, deleting one key leaving
  the other, the running build version shown, and a plan edit reaching the subscription without touching the
  customer's agreed price.
- `dialtrain.js` — 322 realistic multi-turn dialogues (1035 turns): greeting, order, correction, follow-up on what
  was just recorded, subject change and return. Every turn is judged as a person would (a card of the right
  type, a question, a number equal to the store, or a sensible sentence) and cards are confirmed or cancelled
  inside the dialogue, so later turns see the result. `ONLY=T2,T18` runs a subset.
- `caserun.js` — the local training log: a turn where the assistant asked a clarifying question is recorded
  with the message and the reply, a cancelled card is recorded with its state, the log keeps the last 200 and
  survives a reload (it sits inside the encrypted store), and «تصدير الحالات» in الإعدادات downloads the
  JSON. Nothing leaves the device on its own.
- `corpus.js` — the training corpus: 358 Egyptian-Arabic inputs across 13 categories, plus 30 dialogues
  (113 turns). Each input carries `cat` and `want`; `who` names the customer a reply must mention. Each
  dialogue turn carries `exp`: `card <type>`, `ask`, `answer`, `no card`, `no subs`.
- `corpusrun.js` — runs the corpus and prints per-category pass rates (`ONLY=customer,pay OUT=/tmp/x.json`).
- `dialrun.js` — runs the 30 dialogues and judges every turn against its own `exp`.
- `editrun.js` — drives the real forms: customer, account, subscription and plan edits, each saved, checked in
  the list, and re-checked after a page reload. Also checks that a plan edit reaches the subscriptions on it.
- `backuprun.js` — exports a backup, opens it on a wiped device, imports an old-format file (vault record
  without its wrapper), a corrupted one, a non-backup JSON, a plain-text file and another app's backup, and
  checks every rejection leaves the data untouched.
- `keyrun.js` — AI key paths: a valid key whose quota is finished (429), a wrong key (400), the Groq
  equivalent, and no key. The provider answer is stubbed in the page, so no network is needed.
- `screensrun.js` — every view at 360px wide, populated and empty (no sideways scroll, nothing outside the
  viewport, no undefined/NaN, RTL, a message instead of a blank screen), the finance numbers against the
  assistant's answers, the تكلفة الاشتراكات rule below, and the backup reminder and 5-day expiry alert
  described below.

## How to run

```
APP_DIR=/path/to/app node mock.js &      # :8310
URL=http://localhost:8310/ node corpusrun.js
URL=http://localhost:8310/ node dialrun.js
URL=http://localhost:8310/ node batrun.js
URL=http://localhost:8310/ node editrun.js
URL=http://localhost:8310/ node backuprun.js
URL=http://localhost:8310/ node keyrun.js
URL=http://localhost:8310/ node screensrun.js
URL=http://localhost:8310/ node addcases.js
URL=http://localhost:8310/ node advcases.js
URL=http://localhost:8310/ node numrun.js
URL=http://localhost:8310/ node caserun.js
```

All runners need `puppeteer-core` and a Chrome binary. The originals used
`require('/tmp/pptr/node_modules/puppeteer-core')` and `/usr/bin/google-chrome`. Set `URL` to the live site
to run the same cases against production.

## State of the work (Phase 3)

| runner | cases | result |
|---|---|---|
| corpusrun (13 categories) | 358 | 358 pass (100%) |
| dialrun (30 dialogues) | 113 turns | 113 pass (100%) |
| batrun (battery) | 66 | 66 pass (100%) |
| editrun (forms end to end) | 41 | 41 pass |
| backuprun (backup import) | 19 | 19 pass |
| keyrun (AI key paths) | 9 | 9 pass |
| screensrun (360px + finance + reminders) | 76 | 76 pass |
| addcases | 9 | 9 pass |
| advcases | 10 | 10 pass |
| numrun (numbers traced to the store) | 20 | 20 pass |
| caserun (training log + export) | 6 | 6 pass |
| dialtrain (multi-turn dialogues) | 1035 turns | 1035 pass |
| crossrun (chat numbers vs finance screen) | 6 checks | 6 pass |
| privacyrun (export + provider payload) | 14 checks | 14 pass |
| settingsrun (settings point by point) | 10 | 10 pass |
| cornersrun (long names, many rows, 320px) | 20 | 20 pass |
| financerun (money screen via its buttons) | 6 | 6 pass |

### تكلفة الاشتراكات rule (owner's decision, Dec 12)

The line counts real money out:
- A subscription on a master account costs nothing on its own; the account's تكلفة التجديد is counted once
  per account per period, however many subscriptions or seats it carries.
- A subscription with no master account costs its own plan cost.
- An account with no تكلفة التجديد set falls back to the highest plan cost among its subscriptions, counted
  once, and the line names that account so the real cost can be filled in.
The assistant reads the same `financeTotals`, so the screen and the answer always agree.

`screensrun.js` proves it: four subscriptions on one account with تكلفة التجديد 100 show 100 (not 400), the
same setup plus a standalone subscription shows 140, and an account with no تكلفة التجديد shows the highest
plan cost once with the account named under the line.

### Plans (باقات)

Plans are editable now: الإعدادات ← المنصات والباقات. A plan carries the price the customer pays and the cost
the owner pays the provider. Editing a plan updates the subscriptions on that plan: their cost follows the
new plan cost, while the customer's agreed price is left alone. `editrun.js` drives both an edit of an
existing plan and adding a new platform with a plan.

### Backup reminder and 5-day expiry alert

The home screen carries two cards, both in-app only (no push notifications, nothing leaves the device):

- **Backup reminder.** Every successful export records its date in storage. الإعدادات shows
  `آخر نسخة احتياطية: <date>`, or `لسه معملتش نسخة` when there is none. الرئيسية shows a dismissible card when
  the last backup is more than 7 days old or was never made: `بقالك X يوم من غير نسخة احتياطية`, with one
  button that runs the export. After a successful export the card disappears and the date updates.
  Dismissing hides the card for the rest of that day only. Storage pressure is mentioned when the browser
  reports it, but nothing depends on it.
- **5-day expiry alert.** الرئيسية lists every subscription that expires within 5 days (customer, service,
  date, days left), each with a direct تجديد button. Cancelled and already-expired subscriptions are left
  out. In عملائي the same rows carry a red `فاضل X أيام` badge, soonest first. The app has no separate
  التجديدات view; subscriptions live inside عملائي, so the badge sits there.
- The assistant answers `مين هيخلص قريب` from the same rule as the card, so the answer and the screen agree.

`screensrun.js` covers this: a subscription at 6, 5, 3 and 0 days (6 stays out, 5/3/0 are listed, the expired
one is not alerted), the card's order and buttons, the red badge and its sort, the assistant naming the same
customers, a backup reminder shown when the last backup is old or missing, hidden after an export, and
suppressed for the rest of the day after dismiss. Layout is checked at 360px for both cards.

### Why 17 battery expectations were re-based

The local action layer answers clear Arabic commands before the model is consulted. That made 17 of the 66
battery cases fail, and each was checked by hand. Asking is correct in these because recording an invented
service or customer would put wrong numbers in the owner's books:

- S3, S6, R1, S7, S8, S9, S10, R12 (sales without a service) now expect a question: the canned model reply
  invented "Netflix شهري"/"Canva Pro". The app asks "البيع في إيه؟" instead, which is what the owner needs —
  a sale recorded under a guessed service would be wrong data.
- M3, M4, M6 (model replies with a wrapped action) also expect the question, for the same reason: the input
  has no service, so the app asks before using the model's invented one. The model-reply parsing and repair
  path is still covered: M1, M2 and M9 pass through the stubbed SSE reply, and S15 now proves a model
  `delete_sale` action is executed.
- P1, P2, P3 (payments for a customer who has both a subscription and a sale balance) now expect
  `record_payment`: the app pays the subscription first, which is its documented rule; a sale balance is only
  used when the customer has no subscription.
- A1 expected the old "put a key in the settings" nag; the app deliberately no longer nags, so it now checks
  the question it asks instead.

Two real bugs came out of this pass and were fixed in the app: "بيع بلا عميل بلا سعر بلا حاجة" created a
customer named from the sentence (a sentence with "عميل" but no add verb now asks instead), and "امسح بيع
خالد" was blocked by an over-broad guard before it could reach the model.

### Still open

- Ahmed has not seen the plan editor, the new cost rule or the two home cards on his phone yet.
- The expiry badge lives in عملائي because the app has no separate التجديدات screen; if he wants one, the
  badge moves there.
- The `providerLike` deduction (expenses the owner records himself as provider payments, subtracted so they
  are not counted twice) still applies to the new cost rule; worth a second look once he uses it.

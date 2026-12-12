# SubManager test runners

These are the runners used to verify the app at https://ahmedmohros1-del.github.io/submanager/.
They drive the real app in headless Chrome against a local mock of the AI provider.

## What each file is

- `mock.js` — serves the built app from a folder and fakes the Gemini/Groq streaming APIs.
  Start it with `APP_DIR=<folder with index.html and app1..app5.js> node mock.js` (listens on :8310).
  A key containing `BADKEY` gets a 401, for testing the wrong-key path.
- `seed.js` — the data every runner starts from: خالد (subscription + open sale), سارة (paid up),
  محمود (open sale, no subscription), حسن (no subscription and no balance), two platforms, one account,
  one expense. Edit this file, not the runners, when the starting shop needs to change.
- `battery.js` — 66 assistant cases (parsing, money answers, malformed model replies, open questions).
- `addcases.js` — 9 card cases: adding a customer and subscription in one sentence, follow-ups that fill a
  missing field, corrections, duration words.
- `advcases.js` — 10 adversarial cases (bare commands, run-on text, numbers in words, greetings, duplicate
  commands).
- `corpus.js` — the training corpus: 358 Egyptian-Arabic inputs across 13 categories, plus 30 multi-turn
  dialogues (113 turns). Each input carries `cat` and `want` (what should happen); `who` names the customer a
  reply has to mention. Every dialogue turn carries `exp`: `card <type>`, `ask`, `answer`, `no card`, `no subs`.
- `corpusrun.js` — runs the corpus through the real chat pipeline and prints per-category pass rates.
  `ONLY=customer,pay OUT=/tmp/x.json URL=http://localhost:8310/ node corpusrun.js`
  (`ONLY` takes a comma-separated list of categories; omit it to run everything.)
- `dialrun.js` — runs the 30 dialogues and judges every turn against its own `exp`.
- `editrun.js` — drives the edit forms for real: opens the customer, account and subscription forms from the
  lists, saves, checks the record and the list, and re-checks after a page reload that the change was stored.
- `backuprun.js` — exports a backup from the app, opens it on a fresh device, then imports an old-format file
  (the vault record without its wrapper), a corrupted one, a non-backup JSON and a plain-text file, and checks
  every rejection leaves the device data untouched.
- `keyrun.js` — the AI key paths: a valid key whose quota is finished (429), a wrong key (400), the Groq
  equivalent, and no key at all. The provider answer is stubbed inside the page, so it needs no network.

## How to run

```
APP_DIR=/path/to/app node mock.js &      # :8310
URL=http://localhost:8310/ node corpusrun.js
URL=http://localhost:8310/ node dialrun.js
URL=http://localhost:8310/ node editrun.js
URL=http://localhost:8310/ node backuprun.js
URL=http://localhost:8310/ node keyrun.js
URL=http://localhost:8310/ node addcases.js
URL=http://localhost:8310/ node advcases.js
```

All runners need `puppeteer-core` and a Chrome binary. The originals used
`require('/tmp/pptr/node_modules/puppeteer-core')` and `/usr/bin/google-chrome`; adjust those two lines if
your environment differs. Set `URL` to the live site to run the same cases against production.

## State of the work (Phase 3)

Measured on the mock server after the Phase 3 bot round, and re-measured on the live site for pay and renew.

| category | cases | before this round | now |
|---|---|---|---|
| customer | 12 | 100% | 100% |
| edit | 6 | 100% | 100% |
| sub | 60 | 97% | 100% |
| renew | 27 | 76% | 100% |
| pay | 62 | 39% | 100% |
| sale | 42 | 100% | 100% |
| expense | 4 | 100% | 100% |
| money | 29 | 97% | 100% |
| perCustomer | 67 | 96% | 100% |
| correction | 26 | 100% | 100% |
| ambiguous | 10 | 100% | 100% |
| smalltalk | 5 | 100% | 100% |
| hostile | 8 | 100% | 100% |

358 inputs, 358 pass. Dialogues: 30 of 30, 113 of 113 turns, each turn judged against its own expectation.

Decided behaviour now implemented and tested (the owner's rule): a payment for a customer with no
subscription goes on their open sales balance; with no balance at all the assistant asks before recording
anything; a renewal for a customer with no subscription asks instead of refusing.

Fixed in this round: payment on the sales balance (capped at the remaining amount), the no-balance question,
the unknown-name question naming the customer, renewal asking instead of stating, renewal picking the name
from before the verb, renewal remembering the customer from the previous turn, a bare duration after a renew
card updating that card, sale price correction, a nameless subscription add attaching to the customer card
above, "ضيف لخالد اشتراك" asking for the price instead of creating a customer called "لخالد".

Two money bugs found by the realistic seed and fixed: "كام فلوس لسه عند العملاء" always answered that
nothing was owed (it read a field that does not exist on sales rows), and "فاضل على <عميل> كام" ignored
sales and only counted subscriptions.

Item 2 (audit gaps) is now covered: edit/save for customers, accounts and subscriptions is driven end to end
and re-checked after a reload (29 checks), the backup export/import paths above (19 checks), and the AI key
paths including a valid key with no quota (9 checks). One finding is still open: there is no screen anywhere
that edits a plan (باقة), so a plan's price and cost cannot be changed by the owner, and تكلفة الاشتراكات
comes from that plan cost.

`battery.js` holds 66 assistant cases but has no runner yet; the cases need the mock to return each case's own
`reply`. That runner is still to be written.

Still open: the plan editor question above; every screen re-checked at 360px with تكلفة الاشتراكات.

/* محادثات متعددة الأدوار — كل دور ليه متوقع مكتوب في corpus.js (exp):
   'card <type>' البطاقة اللي المفروض تطلع، 'ask' سؤال من غير بطاقة،
   'answer' إجابة فيها أرقام، 'no card' مفيش بطاقة خالص (إلغاء)،
   'no subs' يقول إن العميل معندوش اشتراكات. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.OUT || '/tmp/dial.json';
(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile:true, hasTouch:true });
  const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
  await p.goto(process.env.URL, { waitUntil:'load' }); await sleep(1500);
  await p.evaluate(() => { const f=document.querySelector('form[data-form="setup"],form[data-form="unlock"]'); if(f){ const k=f.dataset.form; f.querySelector('input[name="password"]').value='123456'; if(k==='setup') f.querySelector('input[name="password2"]').value='123456'; f.requestSubmit(); } });
  await sleep(2800);
  await p.evaluate(fs.readFileSync(__dirname + '/corpus.js','utf8'));
  await p.evaluate(fs.readFileSync(__dirname + '/seed.js','utf8'));
  const out = [];
  for (const d of await p.evaluate(() => DIALOGUES)) {
    const r = await p.evaluate(async (d) => {
      await window.__seed(); chatMessages.length = 0;
      const turns = [];
      const lastCard = () => {
        for (let i = chatMessages.length - 1; i >= 0; i--) {
          if (chatMessages[i] && chatMessages[i].action) return chatMessages[i];
        }
        return null;
      };
      for (const turn of d.turns) {
        const from = chatMessages.length;
        const cardBefore = lastCard();
        const cardTextBefore = cardBefore ? String(cardBefore.text || '') : '';
        sendChat(turn.t);
        await new Promise(r => setTimeout(r, 500));
        const added = chatMessages.slice(from);
        const bots = added.filter(m => m.who === 'bot' && !m.thinking);
        let reply = bots.length ? String(bots[bots.length - 1].text || '') : '';
        let cards = added.filter(m => m.action).map(m => m.action.type);
        /* تصحيح على بطاقة موجودة («لا خليه ١٢٠») بيعدّل البطاقة نفسها
           من غير ما يضيف رسالة جديدة، فبنقرا البطاقة بعد التعديل. */
        if (!cards.length) {
          const cardAfter = lastCard();
          if (cardAfter && String(cardAfter.text || '') !== cardTextBefore) {
            cards = [cardAfter.action.type];
            reply = String(cardAfter.text || '');
          }
        }
        turns.push({ t: turn.t, exp: turn.exp, reply, cards });
      }
      return turns;
    }, d);
    out.push({ id: d.id, turns: r });
  }
  const verdict = (turn) => {
    const t = turn.reply || '', exp = turn.exp || '', cards = turn.cards || [];
    const hasCard = cards.length > 0;
    if (!t && !hasCard) return 'no reply';
    if (/مش فاهم|حصل خطأ|undefined|NaN/.test(t)) return 'bad text';
    if (exp.indexOf('card ') === 0) {
      const need = exp.slice(5);
      if (!hasCard) return 'no card';
      const hit = cards.some(c => c === need ||
        (need === 'renew_subscription' && /renew|add_subscription/.test(c)));
      return hit ? 'ok' : 'wrong card';
    }
    if (exp === 'ask') return hasCard ? 'card instead of question' : (/[؟?]/.test(t) ? 'ok' : 'not a question');
    if (exp === 'answer') return hasCard ? 'card instead of answer' : (/\d/.test(t) ? 'ok' : 'no numbers');
    if (exp === 'no card') return hasCard ? 'unexpected card' : 'ok';
    if (exp === 'no subs') return (!hasCard && /معندوش اشتراكات|مفيش اشتراك/.test(t)) ? 'ok' : 'unexpected';
    return t.length ? 'ok' : 'empty';
  };
  out.forEach(o => {
    o.turns.forEach(t => { t.verdict = verdict(t); });
    o.ok = o.turns.every(t => t.verdict === 'ok');
    o.bad = o.turns.filter(t => t.verdict !== 'ok').length;
  });
  const turnsAll = out.reduce((a, o) => a + o.turns.length, 0);
  const turnsOk = out.reduce((a, o) => a + o.turns.filter(t => t.verdict === 'ok').length, 0);
  const pass = out.filter(o => o.ok).length;
  console.log('DIALOGUES', out.length, 'PASS', pass, 'FAIL', out.length - pass,
    '| TURNS', turnsAll, 'OK', turnsOk);
  out.filter(o => !o.ok).forEach(o => {
    console.log('FAIL', o.id, '(' + o.bad + ' turns)');
    o.turns.forEach(t => {
      if (t.verdict === 'ok') return;
      console.log('   >', t.t, '=> [' + t.exp + ']', t.verdict, '|',
        (t.reply || '').replace(/\n/g, ' / ').slice(0, 90), '| cards:', (t.cards || []).join(',') || '-');
    });
  });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log('ERRS', errs.slice(0,3));
  await b.close();
})();

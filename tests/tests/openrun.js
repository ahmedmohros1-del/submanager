/* أول رسالة في «اسألني»: من بيانات الجهاز، سطر واحد، ومبتتكررش —
   لا مع نفس البيانات ولا في الحالة الفاضية. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function openTimes(p, n){
  const out = [];
  for(let i = 0; i < n; i++){
    const line = await p.evaluate(() => {
      closeChat(true);          /* إغلاق + مسح، وبعدين نفتح تاني */
      openChat();
      const last = chatMessages.filter(m => m.who === 'bot' && !m.thinking).slice(-1)[0] || {};
      return { text: String(last.text || ''), cards: chatMessages.filter(m => m.action).length,
        msgs: chatMessages.length };
    });
    out.push(line);
    await sleep(120);
  }
  return out;
}

(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width:390, height:844, isMobile:true, hasTouch:true });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(process.env.URL || 'http://localhost:8310/', { waitUntil:'load' });
  await sleep(1500);
  await p.evaluate(() => {
    const f = document.querySelector('form[data-form="setup"],form[data-form="unlock"]');
    if(!f) return;
    const k = f.dataset.form;
    f.querySelector('input[name="password"]').value = '123456';
    if(k === 'setup') f.querySelector('input[name="password2"]').value = '123456';
    f.requestSubmit();
  });
  await sleep(2600);
  await p.evaluate(fs.readFileSync(__dirname + '/seed.js','utf8'));
  await p.evaluate(() => window.__seed());

  /* ١) بيانات فيها اشتراك قريب يخلص وباقي على عميل */
  await p.evaluate(() => {
    const t = todayStr();
    state.subscriptions.push({ id:'s9', customerId:'c3', platformId:'p2', planId:'pl2', planName:'شهري',
      start:addDays(t,-25), end:addDays(t,3), price:100, cost:40, paid:0, status:'active', accountId:null, notes:'', history:[] });
    persist(); render();
  });
  const withData = await openTimes(p, 4);

  /* ٢) بيانات فاضية تماماً */
  await p.evaluate(() => {
    state.customers = []; state.subscriptions = []; state.sales = [];
    state.expenses = []; state.accounts = []; state.platforms = [];
    persist(); render();
  });
  const empty = await openTimes(p, 4);

  /* ٣) سطر واحد بس، من غير بطاقات */
  const shape = await p.evaluate(() => {
    closeChat(true); openChat();
    const m = chatMessages[chatMessages.length - 1] || {};
    return { lines: String(m.text || '').split('\n').length, hasCard: !!m.action, len: String(m.text || '').length };
  });

  await b.close();

  const results = [];
  const check = (n, ok, d) => results.push({ n, ok:!!ok, d: d === undefined ? '' : String(d) });
  const t1 = withData.map(x => x.text), t2 = empty.map(x => x.text);
  check('four opens with data give four different openers', new Set(t1).size === 4, t1.join(' | '));
  check('four opens on an empty dataset give four different openers', new Set(t2).size === 4, t2.join(' | '));
  check('the opener is one short line, no card', shape.lines === 1 && !shape.hasCard && shape.len < 90, JSON.stringify(shape));
  check('each open shows exactly one bubble', withData.every(x => x.msgs === 1), withData.map(x => x.msgs).join(','));
  check('empty-state openers carry no invented numbers', t2.every(t => !/[0-9]/.test(t)), t2.join(' | '));
  check('data openers use real values only', t1.every(t => !/999|undefined|null|NaN/.test(t)), t1.join(' | '));

  const pass = results.filter(r => r.ok).length;
  console.log('OPENER ' + pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAIL | ' + r.n + ' | ' + r.d));
  console.log('OPENERS_WITH_DATA ' + JSON.stringify(t1));
  console.log('OPENERS_EMPTY ' + JSON.stringify(t2));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('CRASH', e); process.exit(2); });

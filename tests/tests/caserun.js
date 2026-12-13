/* رنر سجل الحالات (الجزء ب): كل سؤال توضيحي وكل بطاقة اتلغت بيتسجلوا
   محلياً، آخر 200، وزرار «تصدير الحالات» في الإعدادات بينزّلهم JSON.
   الاستخدام: URL=https://... node caserun.js */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DL = process.env.DL || '/tmp/cases-dl';

(async () => {
  fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  const client = await p.createCDPSession();
  await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });

  const unlock = async () => {
    await p.evaluate(() => {
      const f = document.querySelector('form[data-form="setup"],form[data-form="unlock"]');
      if (!f) return;
      f.querySelector('input[name="password"]').value = '123456';
      if (f.dataset.form === 'setup') f.querySelector('input[name="password2"]').value = '123456';
      f.requestSubmit();
    });
    await sleep(2600);
  };
  await p.goto(process.env.URL, { waitUntil: 'load', timeout: 60000 }); await sleep(1800);
  await unlock();
  await p.evaluate(async () => {
    state.customers = [{ id: 'c1', name: 'خالد', phone: '01275576643', notes: '' }];
    state.platforms = [{ id: 'p1', name: 'Netflix', active: true, plans: [{ id: 'pl1', name: 'شهري', durValue: 1, durUnit: 'months', price: 400, cost: 60, seats: 4 }] }];
    state.accounts = []; state.subscriptions = []; state.sales = []; state.expenses = [];
    state.cases = [];
    state.settings.aiProvider = 'gemini'; state.settings.aiApiKey = ''; state.settings.groqApiKey = '';
    aiPendingAdd = null; aiPendingPay = null;
    if (typeof chatCtx !== 'undefined') chatCtx = {};
    await persist(); render();
  });

  const results = [];
  const check = (id, ok, detail) => results.push({ id, ok: !!ok, detail: detail || '' });

  /* 1) الزرار موجود في الإعدادات بالنص المطلوب */
  const btn = await p.evaluate(() => {
    goto('settings');
    const b = [...document.querySelectorAll('button')].filter(x => x.textContent.trim() === 'تصدير الحالات');
    return { found: b.length, count: caseLogList().length };
  });
  check('B1 settings button', btn.found === 1, 'buttons=' + btn.found);

  /* 2) سؤال توضيحي بيتسجل: «بيع ٢٥٠ كاش» مش فيه خدمة */
  const clarify = await p.evaluate(async () => {
    chatMessages.length = 0;
    sendChat('بيع ٢٥٠ كاش');
    for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 150)); const t = chatMessages.some(m => m.thinking); if (!t && chatMessages.filter(m => m.who === 'bot').length) break; }
    await new Promise(r => setTimeout(r, 300));
    const last = chatMessages.filter(m => m.who === 'bot' && !m.thinking).pop();
    const rec = caseLogList().filter(c => c.kind === 'clarify').pop();
    return { reply: last ? last.text : '', rec: rec || null, n: caseLogList().length };
  });
  check('B2 clarify logged', clarify.rec && clarify.rec.message === 'بيع ٢٥٠ كاش' && clarify.rec.reply === clarify.reply && /؟/.test(clarify.reply), JSON.stringify({ reply: clarify.reply, rec: clarify.rec && { message: clarify.rec.message, kind: clarify.rec.kind } }));

  /* 3) بطاقة بتظهر وبعدين تتلغى: البطاقة وحالتها بيتسجلوا */
  const cancel = await p.evaluate(async () => {
    chatMessages.length = 0;
    sendChat('ضيف بيع شاهد ٤٠٠ لعميل اسمه محمود');
    for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 150)); if (chatMessages.some(m => m.action && m.actionState === 'pending')) break; }
    const card = chatMessages.filter(m => m.action).pop();
    if (!card) return { err: 'no card', texts: chatMessages.map(m => m.text).slice(-3) };
    const btn = document.querySelector('[data-action="chat-cancel"][data-id="' + card.actionId + '"]');
    if (!btn) return { err: 'no cancel button' };
    btn.click();
    await new Promise(r => setTimeout(r, 400));
    const rec = caseLogList().filter(c => c.kind === 'cancel').pop();
    return { state: card.actionState, rec: rec || null, type: card.action && card.action.type };
  });
  check('B3 cancelled card logged', !cancel.err && cancel.state === 'cancelled' && cancel.rec && cancel.rec.card && cancel.rec.card.state === 'cancelled' && cancel.rec.card.type === cancel.type && cancel.rec.message.indexOf('شاهد') >= 0, JSON.stringify({ err: cancel.err, state: cancel.state, rec: cancel.rec && { kind: cancel.rec.kind, card: cancel.rec.card && { type: cancel.rec.card.type, state: cancel.rec.card.state }, message: cancel.rec.message } }));

  /* 4) آخر 200 بس */
  const cap = await p.evaluate(async () => {
    for (let i = 0; i < 260; i++) caseLogAdd('clarify', { message: 'م' + i, reply: 'ر' + i, card: null });
    const list = caseLogList();
    return { n: list.length, first: list[0].message, last: list[list.length - 1].message };
  });
  check('B4 cap 200', cap.n === 200 && cap.last === 'م259', JSON.stringify(cap));

  /* 5) السجل بيفضل بعد إعادة التحميل (مشفّر على الجهاز) */
  const before = await p.evaluate(async () => { await persist(); return caseLogList().length; });
  await p.reload({ waitUntil: 'load' }); await sleep(2000);
  await unlock();
  const after = await p.evaluate(() => (state && Array.isArray(state.cases)) ? state.cases.length : -1);
  check('B5 survives reload', before === 200 && after === 200, 'before=' + before + ' after=' + after);

  /* 6) الزرار بينزّل JSON بالمحتوى */
  await p.evaluate(() => { goto('settings'); });
  await sleep(800);
  const clicked = await p.evaluate(() => {
    const b = [...document.querySelectorAll('button')].filter(x => x.textContent.trim().indexOf('تصدير الحالات') === 0)[0];
    if (!b) return false; b.click(); return true;
  });
  let file = null, parsed = null;
  for (let i = 0; i < 20; i++) {
    await sleep(300);
    const files = fs.readdirSync(DL).filter(f => f.endsWith('.json'));
    if (files.length) { file = files[0]; try { parsed = JSON.parse(fs.readFileSync(path.join(DL, file), 'utf8')); } catch (e) { parsed = null; } break; }
  }
  check('B6 export json', clicked && parsed && parsed.type === 'cases' && parsed.count === 200 && Array.isArray(parsed.cases) && parsed.cases.length === 200, JSON.stringify({ clicked, file, count: parsed && parsed.count, firstKind: parsed && parsed.cases && parsed.cases[0].kind }));

  const pass = results.filter(r => r.ok).length;
  console.log('CASERUN', results.length, 'PASS', pass, 'FAIL', results.length - pass);
  results.forEach(r => console.log(r.ok ? 'OK  ' : 'FAIL', r.id, '|', r.detail.slice(0, 300)));
  console.log('ERRS', errs.slice(0, 4));
  await b.close();
})().catch(e => { console.log('RUNNER ERROR', e.message); process.exit(1); });

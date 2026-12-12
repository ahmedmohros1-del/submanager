/* تصنيف الرسائل: أي سؤال شغل لازم ياخد حزمة البيانات، والكلام العادي
   بس هو اللي بياخد حزمة المحادثة من غير قوائم. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const DATA = [
  'قولي ال2 عميل بتوع الاشتراك اشتركوا امتي',
  'مين اشترك الشهر ده',
  'امتى بدايات الاشتراكات',
  'الاشتراك اللي عند خالد بدا امتى',
  'كام عميل عندي',
  'الربح الشهر ده كام',
  'مين عليه فلوس',
  'المصروفات اللي الشهر ده',
  'الحساب الرئيسي بتاع نتفلكس هيخلص امتى',
  'افتح'
];
const CHAT = [
  'عامل ايه', 'الحمد لله وانت', 'شكرا يا صاحبي', 'تمام', 'ماشي',
  'صباح الخير', 'ازيك', 'تصبح علي خير', 'سلام', 'تسلم'
];

(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width:390, height:844, isMobile:true, hasTouch:true });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(process.env.URL || 'http://localhost:8310/', { waitUntil:'load' });
  await sleep(1400);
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

  const results = [];
  const check = (n, ok, d) => results.push({ n, ok:!!ok, d: d === undefined ? '' : String(d) });

  const dataOut = await p.evaluate((list) => list.map(t => {
    const kind = aiBundleKind(t);
    const ins = buildAiInstruction('', t);
    return { t, kind,
      hasTotals: ins.indexOf('"tot"') >= 0,
      hasCustList: ins.indexOf('"cust":[') >= 0,
      hasAction: ins.indexOf('[[ACTION]]') >= 0,
      hasNoUi: ins.indexOf('مش بتقدر تفتح شاشات') >= 0 };
  }), DATA);
  dataOut.forEach(r => {
    check('data: "' + r.t.slice(0, 34) + '" takes the data bundle', r.kind === 'data', r.kind);
    check('data: "' + r.t.slice(0, 34) + '" carries the snapshot', r.hasTotals);
    check('data: "' + r.t.slice(0, 34) + '" has no command schema', !r.hasAction);
  });

  const chatOut = await p.evaluate((list) => list.map(t => {
    const kind = aiBundleKind(t);
    const ins = buildAiInstruction('', t);
    return { t, kind, hasCustList: ins.indexOf('"cust":[') >= 0,
      hasAccList: ins.indexOf('"acc":[') >= 0,
      hasAction: ins.indexOf('[[ACTION]]') >= 0,
      hasNoUi: ins.indexOf('مش بتقدر تفتح شاشات') >= 0 };
  }), CHAT);
  chatOut.forEach(r => {
    check('chat: "' + r.t + '" stays conversation', r.kind === 'chat', r.kind);
    check('chat: "' + r.t + '" carries no customer list', !r.hasCustList && !r.hasAccList);
  });

  const hisCase = await p.evaluate(() => {
    const t = 'قولي ال2 عميل بتوع الاشتراك اشتركوا امتي';
    const ins = buildAiInstruction('', t);
    return { hasKhaled: ins.indexOf('خالد') >= 0, hasSarah: ins.indexOf('سارة') >= 0,
      hasSubList: ins.indexOf('"sub"') >= 0, local: answerQuestion(t) };
  });
  check('his sentence carries the real customer names in the snapshot', hisCase.hasKhaled && hisCase.hasSarah);
  check('his sentence carries the subscription rows', hisCase.hasSubList);
  const noUiAll = dataOut.concat(chatOut).every(r => r.hasNoUi);
  check('every bundle tells the model it cannot open screens', noUiAll);
  const noActionChat = chatOut.every(r => !r.hasAction);
  check('conversation never carries the command schema', noActionChat);

  const pass = results.filter(r => r.ok).length;
  console.log('BUNDLE ' + pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAIL | ' + r.n + ' | ' + r.d));
  console.log('LOCAL_ANSWER ' + JSON.stringify(hisCase.local));
  console.log('DATA_KINDS ' + JSON.stringify(dataOut.map(r => r.kind)));
  console.log('CHAT_KINDS ' + JSON.stringify(chatOut.map(r => r.kind)));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('CRASH', e); process.exit(2); });

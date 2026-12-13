/* زوايا الشاشات: أسماء طويلة، بيانات كتير، وشاشات فاضية — على كل
   الشاشات مش الإعدادات بس. الهدف: مفيش سكرول أفقي، مفيش NaN، ومفيش
   شاشة فاضية من غير كلام.
   الاستخدام: URL=https://... node cornersrun.js */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const VIEWS = ['home', 'accounts', 'customers', 'finance', 'settings'];

(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(process.env.URL, { waitUntil: 'load', timeout: 60000 }); await sleep(1800);
  await p.evaluate(() => {
    const f = document.querySelector('form[data-form="setup"],form[data-form="unlock"]');
    if (!f) return;
    f.querySelector('input[name="password"]').value = '123456';
    if (f.dataset.form === 'setup') f.querySelector('input[name="password2"]').value = '123456';
    f.requestSubmit();
  });
  await sleep(2600);
  const R = [];
  const check = (id, ok, detail) => R.push({ id, ok: !!ok, detail: String(detail || '').slice(0, 300) });

  const scan = async (view) => p.evaluate(async (view) => {
    goto(view);
    await new Promise(r => setTimeout(r, 400));
    const t = document.body.innerText || '';
    const wide = [...document.querySelectorAll('#view *')].filter(el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.right > window.innerWidth + 2;
    }).length;
    return { view, nan: /NaN|undefined|\[object Object\]/.test(t),
      scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth,
      wide, len: t.length, text: t.slice(0, 80).replace(/\n/g, ' ') };
  }, view);

  /* 1) كل شاشة فاضية: كلام مش بلانك */
  await p.evaluate(async () => {
    state.customers = []; state.accounts = []; state.subscriptions = []; state.sales = []; state.expenses = []; state.cases = [];
    await persist();
  });
  for (const v of VIEWS) {
    const s = await scan(v);
    check('E-' + v, !s.nan && s.len > 20 && s.scroll <= s.client + 2 && s.wide === 0, JSON.stringify(s));
  }

  /* 2) اسم عميل طويل جداً + اسم خدمة طويل */
  await p.evaluate(async () => {
    const long = 'محمد عبد الرحمن السيد إبراهيم حسن الشاذلي الطويل جداً جداً جداً جداً جداً جداً';
    state.customers = [{ id: 'c1', name: long, phone: '01275576643', notes: 'ملاحظة طويلة جداً '.repeat(8) }];
    state.platforms = [{ id: 'p1', name: 'Netflix', active: true, plans: [{ id: 'pl1', name: 'شهري', durValue: 1, durUnit: 'months', price: 400, cost: 60, seats: 4 }] }];
    state.accounts = [{ id: 'a1', platformId: 'p1', platformName: 'Netflix', name: 'حساب رئيسي اسمه طويل جداً جداً جداً جداً جداً', email: '', start: todayStr(), end: addDays(todayStr(), 20), seats: 4, renewalCost: 100, notes: '', status: 'active', createdAt: new Date().toISOString() }];
    state.subscriptions = [{ id: 's1', customerId: 'c1', platformId: 'p1', planId: 'pl1', planName: 'شهري', start: todayStr(), end: addDays(todayStr(), 30), price: 400, cost: 60, paid: 0, status: 'active', accountId: 'a1', notes: '', history: [] }];
    state.sales = [{ id: 'x1', date: todayStr(), customerName: long, service: 'خدمة اسمها طويل جداً جداً جداً جداً جداً', amount: 1000, paid: 400, notes: '' }];
    state.expenses = [{ id: 'e1', title: 'مصروف اسمه طويل جداً جداً جداً جداً جداً جداً', category: 'تصنيف طويل جداً جداً جداً', date: todayStr(), amount: 100, notes: '' }];
    await persist();
  });
  for (const v of VIEWS) {
    const s = await scan(v);
    check('L-' + v, !s.nan && s.scroll <= s.client + 2 && s.wide === 0, JSON.stringify(s));
  }

  /* 3) بيانات كتير: 60 عميل و60 بيع */
  await p.evaluate(async () => {
    const t = todayStr();
    state.customers = []; state.sales = []; state.subscriptions = [];
    for (let i = 0; i < 60; i++) state.customers.push({ id: 'c' + i, name: 'عميل رقم ' + i, phone: '0100000' + (1000 + i), notes: '' });
    for (let i = 0; i < 60; i++) state.sales.push({ id: 'x' + i, date: addDays(t, -(i % 25)), customerName: 'عميل رقم ' + i, service: 'Netflix شهري', amount: 100 + i, paid: 50, notes: '' });
    await persist();
  });
  for (const v of ['customers', 'finance']) {
    const s = await scan(v);
    check('M-' + v, !s.nan && s.scroll <= s.client + 2 && s.wide === 0, JSON.stringify(s));
  }
  /* البحث في 60 عميل */
  const search = await p.evaluate(async () => {
    goto('customers'); await new Promise(r => setTimeout(r, 400));
    const inp = document.getElementById('custSearch');
    if (!inp) return { err: 'no search' };
    inp.value = 'رقم 7';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 500));
    const cards = document.querySelectorAll('#view .card').length;
    return { cards };
  });
  check('M-search', !search.err && search.cards >= 1 && search.cards <= 12, JSON.stringify(search));

  /* 4) 320px على كل الشاشات ببيانات حقيقية */
  await p.setViewport({ width: 320, height: 720, isMobile: true, hasTouch: true });
  for (const v of VIEWS) {
    const s = await scan(v);
    check('N-' + v, !s.nan && s.scroll <= s.client + 2 && s.wide === 0, JSON.stringify(s));
  }

  /* 5) سؤال باسم طويل مايكسرش الشات */
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await p.evaluate(async () => {
    const long = 'محمد عبد الرحمن السيد إبراهيم حسن الشاذلي الطويل جداً جداً';
    state.customers.push({ id: 'clong', name: long, phone: '01099998888', notes: '' });
    state.sales.push({ id: 'xlong', date: todayStr(), customerName: long, service: 'Netflix شهري', amount: 700, paid: 200, notes: '' });
    await persist();
  });
  const chat = await p.evaluate(async () => {
    chatMessages.length = 0;
    sendChat('كام باقي على محمد عبد الرحمن السيد إبراهيم حسن الشاذلي الطويل جداً جداً');
    for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 150)); if (!chatMessages.some(m => m.thinking) && chatMessages.filter(m => m.who === 'bot').length) break; }
    const last = chatMessages.filter(m => m.who === 'bot' && !m.thinking).pop();
    return { text: last ? String(last.text).slice(0, 120) : '' };
  });
  check('C-longname', chat.text.length > 2 && !/NaN|undefined/.test(chat.text) && /500/.test(chat.text), JSON.stringify(chat));
  const unknown = await p.evaluate(async () => {
    chatMessages.length = 0;
    sendChat('كام باقي على فاطمة');
    for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 150)); if (!chatMessages.some(m => m.thinking) && chatMessages.filter(m => m.who === 'bot').length) break; }
    const last = chatMessages.filter(m => m.who === 'bot' && !m.thinking).pop();
    return { text: last ? String(last.text).slice(0, 120) : '' };
  });
  check('C-unknown', /مفيش عميل/.test(unknown.text), JSON.stringify(unknown));

  const pass = R.filter(r => r.ok).length;
  console.log('CORNERS', R.length, 'PASS', pass, 'FAIL', R.length - pass);
  R.forEach(r => console.log(r.ok ? 'OK  ' : 'FAIL', r.id, '|', r.detail));
  console.log('ERRS', errs.slice(0, 3));
  await b.close();
})().catch(e => { console.log('RUNNER ERROR', e.message); process.exit(1); });

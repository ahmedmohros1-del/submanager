/* رنر الأرقام (الجزء أ): بيزرع بيانات معروفة ويسأل 20 سؤال رقمي،
   وكل رقم في الإجابة لازم يطابق رقم محسوب من نفس البيانات المخزّنة.
   - التوقعات بتتحسب هنا من نفس السطور المزروعة (مش من كود التطبيق)،
     عشان لو financeTotals نفسه بيغلط الرنر يمسكه.
   - أي رقم في الرد مش موجود في مجموعة الأرقام المسموحة = فشل، حتى لو
     الرقم الأساسي صح.
   الاستخدام: URL=https://... node numrun.js */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const OUT = process.env.OUT || '/tmp/num.json';

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- تواريخ ---------- */
const iso = d => d.toISOString().slice(0, 10);
const P = s => s.split('-').map(Number);
const addD = (s, n) => { const [y, m, d] = P(s); const t = new Date(Date.UTC(y, m - 1, d)); t.setUTCDate(t.getUTCDate() + n); return iso(t); };
const firstOf = s => s.slice(0, 8) + '01';
const endOf = s => { const [y, m] = P(s); return iso(new Date(Date.UTC(y, m, 0))); };
const prevLast = s => addD(firstOf(s), -1);
const prevFirst = s => firstOf(prevLast(s));

function buildSeed(T) {
  const pm = { from: prevFirst(T), to: prevLast(T) };
  const m = { from: firstOf(T), to: endOf(T) };
  const seed = {
    customers: [
      { id: 'c1', name: 'خالد', phone: '01275576643', notes: '' },
      { id: 'c2', name: 'سارة', phone: '01000000000', notes: '' },
      { id: 'c3', name: 'محمود', phone: '01111111111', notes: '' },
      { id: 'c4', name: 'حسن', phone: '01122233344', notes: '' },
      { id: 'c5', name: 'رنا', phone: '01155566677', notes: '' }
    ],
    platforms: [
      { id: 'p1', name: 'Netflix', active: true, plans: [{ id: 'pl1', name: 'شهري', durValue: 1, durUnit: 'months', price: 400, cost: 60, seats: 4 }] },
      { id: 'p2', name: 'Spotify', active: true, plans: [{ id: 'pl2', name: 'شهري', durValue: 1, durUnit: 'months', price: 120, cost: 40, seats: 4 }] }
    ],
    accounts: [{ id: 'a1', platformId: 'p1', platformName: 'Netflix', name: 'حساب نتفليكس', email: '', start: addD(T, -20), end: addD(T, 10), seats: 4, renewalCost: 100, notes: '', status: 'active', createdAt: new Date().toISOString() }],
    sales: [
      { id: 'x1', date: T, customerName: 'خالد', service: 'شاهد شهري', amount: 1000, paid: 400, notes: '' },
      { id: 'x2', date: T, customerName: 'سارة', service: 'Netflix شهري', amount: 500, paid: 500, notes: '' },
      { id: 'x3', date: addD(T, -5), customerName: 'محمود', service: 'Spotify شهري', amount: 300, paid: 0, notes: '' },
      { id: 'x4', date: addD(pm.to, -4), customerName: 'خالد', service: 'Netflix شهري', amount: 700, paid: 200, notes: '' },
      { id: 'x5', date: addD(pm.from, 2), customerName: 'حسن', service: 'شاهد شهري', amount: 950, paid: 950, notes: '' }
    ],
    subscriptions: [
      { id: 's1', customerId: 'c1', platformId: 'p1', planId: 'pl1', planName: 'شهري', start: addD(T, -3), end: addD(T, 25), price: 250, cost: 60, paid: 100, status: 'active', accountId: null, notes: '', history: [] },
      { id: 's2', customerId: 'c2', platformId: 'p2', planId: 'pl2', planName: 'شهري', start: addD(pm.from, 5), end: addD(T, -10), price: 120, cost: 40, paid: 120, status: 'active', accountId: null, notes: '', history: [] },
      { id: 's3', customerId: 'c5', platformId: 'p1', planId: 'pl1', planName: 'شهري', start: addD(T, -20), end: addD(T, 3), price: 400, cost: 60, paid: 0, status: 'active', accountId: 'a1', notes: '', history: [] }
    ],
    expenses: [
      { id: 'e1', title: 'إعلانات', category: 'تسويق', date: T, amount: 100, notes: '' },
      { id: 'e2', title: 'باقة نت', category: 'نت', date: addD(T, -6), amount: 50, notes: '' },
      { id: 'e3', title: 'إعلانات', category: 'تسويق', date: addD(pm.from, 6), amount: 200, notes: '' }
    ]
  };
  return { seed, ranges: { today: { from: T, to: T }, month: m, last: pm, all: { from: '', to: '' } } };
}

/* ---------- توقعات محسوبة من نفس السطور ---------- */
function expect(seed, ranges) {
  const inR = (d, r) => (!r.from ? true : (!!d && d >= r.from && d <= r.to));
  const rows = [];
  seed.sales.forEach(s => rows.push({ kind: 'sale', date: s.date, customer: s.customerName, amount: s.amount, paid: s.paid }));
  seed.subscriptions.forEach(s => {
    const c = seed.customers.filter(x => x.id === s.customerId)[0];
    rows.push({ kind: 'sub', date: s.start, customer: c ? c.name : '', amount: s.price, paid: s.paid });
  });
  const out = {};
  Object.keys(ranges).forEach(k => {
    const r = ranges[k];
    let sales = 0, paid = 0;
    rows.filter(x => inR(x.date, r)).forEach(x => { sales += x.amount; paid += x.paid; });
    const expTotal = seed.expenses.filter(e => inR(e.date, r)).reduce((a, e) => a + e.amount, 0);
    /* قاعدة التكلفة: اشتراك على حساب = تكلفة تجديد الحساب مرة واحدة،
       واشتراك من غير حساب = تكلفة باقته. */
    let standalone = 0; const accs = {};
    seed.subscriptions.filter(s => s.status !== 'cancelled' && inR(s.start, r)).forEach(s => {
      if (s.accountId) accs[s.accountId] = true; else standalone += s.cost;
    });
    let accCost = 0;
    Object.keys(accs).forEach(id => {
      const a = seed.accounts.filter(x => x.id === id)[0];
      accCost += (a && a.renewalCost > 0) ? a.renewalCost : 0;
    });
    const cost = accCost + standalone;
    out[k] = { sales, paid, owed: Math.max(0, sales - paid), expenses: expTotal, cost, profit: sales - expTotal - cost };
  });
  /* المستحق لكل عميل على كل الفترة، وعلى الشهر ده */
  const owedBy = (r) => {
    const map = {};
    rows.filter(x => inR(x.date, r)).forEach(x => {
      const o = Math.max(0, x.amount - x.paid);
      if (!x.customer || o <= 0) return;
      map[x.customer] = (map[x.customer] || 0) + o;
    });
    return map;
  };
  out.owedAll = owedBy(ranges.all);
  out.owedMonth = owedBy(ranges.month);
  /* تفصيل مستحق كل عميل: مبيعات لوحدها واشتراكات لوحدها، عشان رد
     بيفصّل («150 اشتراكات و1,100 مبيعات») يتقبل أرقامه. */
  const split = {};
  rows.forEach(x => {
    const o = Math.max(0, x.amount - x.paid);
    if (!x.customer || o <= 0) return;
    const k = x.customer + '|' + x.kind;
    split[k] = (split[k] || 0) + o;
  });
  out.owedSplit = split;
  out.counts = {
    customers: seed.customers.length,
    activeSubs: seed.subscriptions.filter(s => s.status !== 'cancelled' && s.end >= new Date().toISOString().slice(0, 10)).length,
    accounts: seed.accounts.length,
    expiringSoon: seed.subscriptions.filter(s => s.status !== 'cancelled' && s.end >= new Date().toISOString().slice(0, 10)).length
  };
  out.prices = { khaledSub: 250, renewalCost: 100 };
  return out;
}

/* ---------- استخراج الأرقام من رد عربي ---------- */
const AR = '٠١٢٣٤٥٦٧٨٩';
function nums(text) {
  const t = String(text).replace(/[٠-٩]/g, c => AR.indexOf(c));
  const out = [];
  (t.match(/\d[\d,]*(?:\.\d+)?/g) || []).forEach(s => {
    const v = parseFloat(s.replace(/,/g, ''));
    if (isFinite(v)) out.push(v);
  });
  return out;
}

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

  const T = await p.evaluate(() => todayStr());
  const { seed, ranges } = buildSeed(T);
  const exp = expect(seed, ranges);

  /* كل الأرقام المسموحة: أرقام الفترات + المستحقات + العدادات + أرقام
     التواريخ المخزّنة (يوم/سنة) + ثوابت القواعد الموثقة (5 أيام). */
  const allowed = new Set();
  const add = v => { if (typeof v === 'number' && isFinite(v)) { allowed.add(Math.round(v * 100) / 100); allowed.add(Math.abs(Math.round(v * 100) / 100)); } };
  Object.keys(exp).forEach(k => {
    const v = exp[k];
    if (typeof v === 'number') add(v);
    else if (v && typeof v === 'object') Object.keys(v).forEach(kk => { if (typeof v[kk] === 'number') add(v[kk]); });
  });
  ['x1', 'x2', 'x3', 'x4', 'x5'].forEach(() => { });
  const dates = [];
  seed.sales.forEach(s => dates.push(s.date));
  seed.subscriptions.forEach(s => dates.push(s.start, s.end));
  seed.expenses.forEach(e => dates.push(e.date));
  seed.accounts.forEach(a => dates.push(a.start, a.end));
  dates.forEach(d => { const [y, m, dd] = P(d); add(y); add(m); add(dd); });
  add(5); /* نافذة التنبيه الموثقة: 5 أيام */
  add(3); /* فاضل 3 أيام للاشتراك اللي هيخلص */
  add(0); add(1);

  await p.evaluate(async (seed) => {
    state.customers = seed.customers;
    state.platforms = seed.platforms;
    state.accounts = seed.accounts;
    state.subscriptions = seed.subscriptions;
    state.sales = seed.sales;
    state.expenses = seed.expenses;
    state.settings.aiProvider = 'gemini';
    state.settings.aiApiKey = '';
    state.settings.groqApiKey = '';
    aiPendingAdd = null; aiPendingPay = null;
    if (typeof chatCtx !== 'undefined') chatCtx = {};
    await persist(); render();
  }, seed);

  const Q = [
    { id: 'N1', q: 'كام مكسبي النهارده', want: exp.today.profit, what: 'ربح النهارده' },
    { id: 'N2', q: 'كام مكسبي الشهر ده', want: exp.month.profit, what: 'ربح الشهر' },
    { id: 'N3', q: 'كام ربح الشهر اللي فات', want: exp.last.profit, what: 'ربح الشهر اللي فات' },
    { id: 'N4', q: 'إجمالي المبيعات', want: exp.all.sales, what: 'إجمالي المبيعات' },
    { id: 'N5', q: 'كام مبيعات الشهر ده', want: exp.month.sales, what: 'مبيعات الشهر' },
    { id: 'N6', q: 'كام مبيعات النهارده', want: exp.today.sales, what: 'مبيعات النهارده' },
    { id: 'N7', q: 'كام مصروفات الشهر ده', want: exp.month.expenses, what: 'مصروفات الشهر' },
    { id: 'N8', q: 'كام مصروفات النهارده', want: exp.today.expenses, what: 'مصروفات النهارده' },
    { id: 'N9', q: 'إجمالي المصروفات', want: exp.all.expenses, what: 'إجمالي المصروفات' },
    { id: 'N10', q: 'تكلفة الاشتراكات الشهر ده', want: exp.month.cost, what: 'تكلفة الاشتراكات' },
    { id: 'N11', q: 'كام ليا عند العملاء', want: exp.all.owed, what: 'إجمالي المستحق' },
    { id: 'N12', q: 'خالد عليه كام', want: exp.owedAll['خالد'], what: 'مستحق خالد' },
    { id: 'N13', q: 'عندي كام عميل', want: exp.counts.customers, what: 'عدد العملاء' },
    { id: 'N14', q: 'كام اشتراك شغال عندي', want: exp.counts.activeSubs, what: 'اشتراكات شغالة' },
    { id: 'N15', q: 'مين هيخلص خلال الأسبوع', want: 3, what: 'فاضل 3 أيام لرنا' },
    { id: 'N16', q: 'عندي كام حساب رئيسي', want: exp.counts.accounts, what: 'عدد الحسابات' },
    { id: 'N17', q: 'كام اتحصل من العملاء الشهر ده', want: exp.month.paid, what: 'المحصّل' },
    { id: 'N18', q: 'مين عليه أكتر فلوس', want: exp.owedAll['خالد'], what: 'أكبر مديون' },
    { id: 'N19', q: 'إجمالي الربح', want: exp.all.profit, what: 'إجمالي الربح' },
    { id: 'N20', q: 'سعر اشتراك خالد كام', want: exp.prices.khaledSub, what: 'سعر اشتراك خالد' }
  ];

  const results = [];
  for (const c of Q) {
    const r = await p.evaluate(async (input) => {
      chatMessages.length = 0;
      if (typeof chatCtx !== 'undefined') chatCtx = {};
      sendChat(input);
      for (let i = 0; i < 40; i++) {
        await new Promise(r => setTimeout(r, 150));
        const thinking = chatMessages.some(m => m.thinking);
        if (!thinking && chatMessages.filter(m => m.who === 'bot').length) break;
      }
      const bots = chatMessages.filter(m => m.who === 'bot' && !m.thinking);
      const last = bots[bots.length - 1];
      return { text: last ? String(last.text || '') : '' };
    }, c.q);

    const text = r.text || '';
    const found = nums(text);
    const want = Math.round(c.want * 100) / 100;
    const hasWant = found.some(v => Math.abs(v - want) < 0.005);
    const bad = found.filter(v => {
      const k = Math.round(v * 100) / 100;
      return !allowed.has(k);
    });
    let verdict = 'ok';
    if (!text) verdict = 'no reply';
    else if (!hasWant) verdict = 'missing ' + want;
    else if (bad.length) verdict = 'invented ' + bad.join(',');
    results.push({ id: c.id, q: c.q, what: c.what, want, verdict, text: text.replace(/\n/g, ' | ').slice(0, 220) });
  }

  const pass = results.filter(r => r.verdict === 'ok').length;
  console.log('NUMRUN', results.length, 'PASS', pass, 'FAIL', results.length - pass);
  console.log('EXPECT', JSON.stringify({ today: exp.today, month: exp.month, last: exp.last, all: exp.all, owedAll: exp.owedAll, counts: exp.counts }));
  results.forEach(r => console.log(r.verdict === 'ok' ? 'OK  ' : 'FAIL', r.id, r.q, '=> want', r.want, '|', r.verdict, '|', r.text));
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
  console.log('ERRS', errs.slice(0, 4));
  await b.close();
})().catch(e => { console.log('RUNNER ERROR', e.message); process.exit(1); });

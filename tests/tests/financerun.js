/* شاشة المالية من الأزرار نفسها: تسجيل بيع ومصروف من الفورم، دفع على
   بيع، والتحقق إن الأرقام اللي على الشاشة بتتغير صح وبمطابقة
   financeTotals. الاستخدام: URL=https://... node financerun.js */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));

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
  await p.evaluate(async () => {
    state.customers = [{ id: 'c1', name: 'خالد', phone: '01275576643', notes: '' }];
    state.platforms = []; state.accounts = []; state.subscriptions = []; state.sales = []; state.expenses = []; state.cases = [];
    await persist(); goto('finance');
  });
  await sleep(600);
  const R = [];
  const check = (id, ok, detail) => R.push({ id, ok: !!ok, detail: String(detail || '').slice(0, 300) });
  const money = async () => p.evaluate(() => {
    const t = financeTotals(financeRange(financePeriod));
    return { sales: t.sales, exp: t.expTotal, cost: t.costTotal, profit: t.profit, rows: t.rows.length, exps: t.expenses.length };
  });
  const screenText = async () => p.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));

  /* F1: زر البيع بيفتح فورم ويسجل */
  const before = await money();
  const sale = await p.evaluate(async () => {
    const btn = document.querySelector('[data-action="add-sale"]');
    if (!btn) return { err: 'no add-sale button' };
    btn.click(); await new Promise(r => setTimeout(r, 600));
    const f = document.querySelector('form[data-form="sale"]');
    if (!f) return { err: 'no sale form' };
    f.querySelector('input[name="service"]').value = 'شاهد شهري';
    f.querySelector('input[name="customerName"]').value = 'خالد';
    f.querySelector('input[name="amount"]').value = '500';
    f.querySelector('input[name="paid"]').value = '200';
    f.requestSubmit();
    await new Promise(r => setTimeout(r, 900));
    const t = financeTotals(financeRange(financePeriod));
    return { sales: t.sales, paid: t.paid, rows: t.rows.length, last: (t.rows[0] || {}).service };
  });
  check('F1 add sale via form', !sale.err && sale.sales === before.sales + 500 && sale.rows === before.rows + 1, JSON.stringify({ sale, before }));

  /* F2: الشاشة بتعرض نفس الأرقام */
  const shown = await screenText();
  check('F2 screen matches totals', shown.indexOf('500') >= 0 && shown.indexOf('200') >= 0, shown.slice(0, 120));

  /* F3: زر المصروف */
  const expBefore = await money();
  const exp = await p.evaluate(async () => {
    const btn = document.querySelector('[data-action="add-expense"]');
    if (!btn) return { err: 'no add-expense button' };
    btn.click(); await new Promise(r => setTimeout(r, 600));
    const f = document.querySelector('form[data-form="expense"]');
    if (!f) return { err: 'no expense form' };
    f.querySelector('input[name="title"]').value = 'إعلانات';
    f.querySelector('input[name="amount"]').value = '150';
    f.querySelector('input[name="category"]').value = 'تسويق';
    f.requestSubmit();
    await new Promise(r => setTimeout(r, 900));
    const t = financeTotals(financeRange(financePeriod));
    return { exp: t.expTotal, profit: t.profit, exps: t.expenses.length };
  });
  check('F3 add expense via form', !exp.err && exp.exp === expBefore.exp + 150 && exp.exps === expBefore.exps + 1, JSON.stringify({ exp, expBefore }));

  /* F4: دفع على البيع من الشاشة */
  const pay = await p.evaluate(async () => {
    const btns = [...document.querySelectorAll('[data-action="sale-payment"], [data-action="pay-sale"]')];
    if (!btns.length) return { err: 'no payment button' };
    btns[0].click(); await new Promise(r => setTimeout(r, 600));
    const f = document.querySelector('form[data-form="sale-payment"]');
    if (!f) return { err: 'no payment form' };
    f.querySelector('input[name="amount"]').value = '100';
    f.requestSubmit();
    await new Promise(r => setTimeout(r, 900));
    const t = financeTotals(financeRange(financePeriod));
    return { paid: t.paid, owed: t.owed };
  });
  check('F4 pay a sale', !pay.err && pay.paid === 300 && pay.owed === 200, JSON.stringify(pay));

  /* F5: فترات الشهر: الشهر اللي فات بيفصل عن الشهر ده */
  const periods = await p.evaluate(async () => {
    const before = financeTotals(financeRange('month')).sales;
    const btn = [...document.querySelectorAll('[data-action="finance-period"]')].filter(x => x.getAttribute('data-period') === 'last')[0];
    if (!btn) return { err: 'no period button' };
    btn.click(); await new Promise(r => setTimeout(r, 500));
    const last = financeTotals(financeRange('last')).sales;
    const label = (document.querySelector('.card .title-line') || {}).textContent || '';
    const btnAll = [...document.querySelectorAll('[data-action="finance-period"]')].filter(x => x.getAttribute('data-period') === 'all')[0];
    btnAll.click(); await new Promise(r => setTimeout(r, 500));
    const all = financeTotals(financeRange('all')).sales;
    return { before, last, all, label };
  });
  check('F5 period buttons', !periods.err && periods.last === 0 && periods.all === 500, JSON.stringify(periods));

  /* F6: مفيش NaN على الشاشة بعد كل ده */
  const junk = await p.evaluate(() => /NaN|undefined/.test(document.body.innerText));
  check('F6 clean screen', !junk && !errs.length, JSON.stringify({ junk, errs: errs.slice(0, 3) }));

  const pass = R.filter(r => r.ok).length;
  console.log('FINANCE', R.length, 'PASS', pass, 'FAIL', R.length - pass);
  R.forEach(r => console.log(r.ok ? 'OK  ' : 'FAIL', r.id, '|', r.detail));
  await b.close();
})().catch(e => { console.log('RUNNER ERROR', e.message); process.exit(1); });

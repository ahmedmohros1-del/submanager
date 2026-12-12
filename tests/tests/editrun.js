/* تعديل وحفظ من الواجهة نفسها (مش من الدوال) — عميل، حساب، اشتراك —
   وكل تعديل بيتأكد في الحالة وفي القايمة وبعد إعادة تحميل الصفحة
   (يعني اتكتب في التخزين مش في الذاكرة بس). */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.OUT || '/tmp/edit.json';

(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 360, height: 780, isMobile:true, hasTouch:true });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));

  async function login(){
    const f = await p.evaluate(() => {
      const f = document.querySelector('form[data-form="setup"],form[data-form="unlock"]');
      if(!f) return '';
      const k = f.dataset.form;
      f.querySelector('input[name="password"]').value = '123456';
      if(k === 'setup') f.querySelector('input[name="password2"]').value = '123456';
      f.requestSubmit();
      return k;
    });
    await sleep(2600);
    return f;
  }

  await p.goto(process.env.URL, { waitUntil:'load' }); await sleep(1400);
  await login();
  await p.evaluate(fs.readFileSync(__dirname + '/seed.js','utf8'));
  await p.evaluate(() => window.__seed());

  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail: detail === undefined ? '' : String(detail) });

  /* ---------- 1) تعديل عميل من الشاشة ---------- */
  await p.evaluate(() => { goto('customers'); });
  await sleep(400);
  const custBefore = await p.evaluate(() => {
    const c = state.customers.filter(x => x.id === 'c1')[0];
    return { name:c.name, phone:c.phone, notes:c.notes,
      subNames: state.subscriptions.filter(s => s.customerId === 'c1').map(s => s.customerName) };
  });
  const openedCust = await p.evaluate(() => {
    const btn = document.querySelector('[data-action="edit-customer"][data-id="c1"]');
    if(!btn) return false;
    btn.click(); return true;
  });
  await sleep(400);
  check('customer: edit form opens from the list', openedCust);
  const filledCust = await p.evaluate(() => {
    const f = document.querySelector('form[data-form="customer"]');
    if(!f) return false;
    f.querySelector('[name="name"]').value = 'خالد محمد';
    f.querySelector('[name="phone"]').value = '01099998888';
    f.requestSubmit();
    return true;
  });
  check('customer: edit form submits', filledCust);
  await sleep(800);
  const custAfter = await p.evaluate(() => {
    const c = state.customers.filter(x => x.id === 'c1')[0];
    return { name:c.name, phone:c.phone, notes:c.notes,
      subNames: state.subscriptions.filter(s => s.customerId === 'c1').map(s => s.customerName),
      listShows: document.body.innerText.indexOf('خالد محمد') >= 0,
      count: state.customers.length };
  });
  check('customer: new name saved', custAfter.name === 'خالد محمد', custAfter.name);
  check('customer: new phone saved', custAfter.phone === '01099998888', custAfter.phone);
  check('customer: notes survived the form', custAfter.notes === custBefore.notes, JSON.stringify([custBefore.notes, custAfter.notes]));
  check('customer: his subscriptions show the new name',
    custAfter.subNames.every(n => n === 'خالد محمد'), custAfter.subNames.join(','));
  check('customer: list shows the new name', custAfter.listShows);
  check('customer: no duplicate customer created', custAfter.count === 4, custAfter.count);

  /* ---------- 2) تعديل حساب رئيسي من الشاشة ---------- */
  await p.evaluate(() => { goto('accounts'); });
  await sleep(400);
  const accBefore = await p.evaluate(() => {
    const a = state.accounts.filter(x => x.id === 'a1')[0];
    return { name:a.name, seats:a.seats, renewalCost:a.renewalCost, status:a.status, notes:a.notes };
  });
  const openedAcc = await p.evaluate(() => {
    const btn = document.querySelector('[data-action="edit-account"][data-id="a1"]');
    if(!btn) return false;
    btn.click(); return true;
  });
  await sleep(400);
  check('account: edit form opens from the list', openedAcc);
  const filledAcc = await p.evaluate(() => {
    const f = document.querySelector('form[data-form="account"]');
    if(!f) return false;
    f.querySelector('[name="name"]').value = 'حساب العيلة';
    f.querySelector('[name="seats"]').value = '5';
    f.querySelector('[name="renewalCost"]').value = '120';
    f.querySelector('[name="email"]').value = 'family@example.com';
    f.querySelector('[name="notes"]').value = 'بيتجدد على كارت أحمد';
    f.requestSubmit();
    return true;
  });
  check('account: edit form submits', filledAcc);
  await sleep(900);
  const accAfter = await p.evaluate(() => {
    const a = state.accounts.filter(x => x.id === 'a1')[0];
    return { name:a.name, seats:a.seats, renewalCost:a.renewalCost, email:a.email, notes:a.notes,
      listShows: document.body.innerText.indexOf('حساب العيلة') >= 0, count: state.accounts.length };
  });
  check('account: new name saved', accAfter.name === 'حساب العيلة', accAfter.name);
  check('account: seats saved', Number(accAfter.seats) === 5, accAfter.seats);
  check('account: renewal cost saved', Number(accAfter.renewalCost) === 120, accAfter.renewalCost);
  check('account: email saved', accAfter.email === 'family@example.com', accAfter.email);
  check('account: notes saved', accAfter.notes === 'بيتجدد على كارت أحمد', accAfter.notes);
  check('account: list shows the new name', accAfter.listShows);
  check('account: no duplicate account created', accAfter.count === 1, accAfter.count);

  /* ---------- 3) تعديل اشتراك (السعر) من الشاشة ---------- */
  await p.evaluate(() => { goto('customers'); });
  await sleep(300);
  const openedSub = await p.evaluate(() => {
    const btn = document.querySelector('[data-action="edit-sub"][data-id="s1"]');
    if(!btn) return false;
    btn.click(); return true;
  });
  await sleep(400);
  check('subscription: edit form opens', openedSub);
  const subFilled = await p.evaluate(() => {
    const f = document.querySelector('form[data-form="sub"]');
    if(!f) return false;
    f.querySelector('[name="price"]').value = '450';
    const paid = f.querySelector('[name="paid"]');
    if(paid && !paid.checked) paid.checked = true;
    f.requestSubmit();
    return true;
  });
  check('subscription: edit form submits', subFilled);
  await sleep(900);
  const subAfter = await p.evaluate(() => {
    const s = state.subscriptions.filter(x => x.id === 's1')[0];
    return { price:s.price, paid:s.paid, cost:s.cost, planName:s.planName };
  });
  check('subscription: new price saved', Number(subAfter.price) === 450, subAfter.price);
  check('subscription: marked paid at the new price', Number(subAfter.paid) === 450, subAfter.paid);
  check('subscription: plan cost still flows to the subscription', Number(subAfter.cost) === 100, subAfter.cost);

  /* ---------- 4) تعديل باقة (خطة) من الإعدادات ---------- */
  await p.evaluate(() => { goto('settings'); });
  await sleep(500);
  const openedPlan = await p.evaluate(() => {
    const b = document.querySelector('[data-action="edit-plan"][data-id="pl1"]');
    if(!b) return false;
    b.click(); return true;
  });
  await sleep(400);
  check('plan: edit form opens from settings', openedPlan);
  const filledPlan = await p.evaluate(() => {
    const f = document.querySelector('form[data-form="plan"]');
    if(!f) return false;
    f.querySelector('[name="planName"]').value = 'شهري';
    f.querySelector('[name="price"]').value = '500';
    f.querySelector('[name="cost"]').value = '120';
    f.requestSubmit();
    return true;
  });
  check('plan: edit form submits', filledPlan);
  await sleep(900);
  const priceBeforePlan = await p.evaluate(() => state.subscriptions.filter(x => x.id === 's1')[0].price);
  const planAfter = await p.evaluate(() => {
    const pl = state.platforms.filter(x => x.id === 'p1')[0];
    const plan = (pl.plans || []).filter(x => x.id === 'pl1')[0];
    const s1 = state.subscriptions.filter(x => x.id === 's1')[0];
    const fin = financeTotals(financeRange('month'));
    return { price:plan && plan.price, cost:plan && plan.cost, name:plan && plan.name,
      subCost:s1 && s1.cost, subPrice:s1 && s1.price, finCost:fin.costTotal,
      shown: document.body.innerText.indexOf('السعر 500') >= 0 };
  });
  check('plan: new price saved', Number(planAfter.price) === 500, planAfter.price);
  check('plan: new cost saved', Number(planAfter.cost) === 120, planAfter.cost);
  check('plan: the settings list shows the new price', planAfter.shown);
  check('plan: the subscription on that plan takes the new cost', Number(planAfter.subCost) === 120, planAfter.subCost);
  check('plan: the customer price on that subscription is not changed',
    Number(planAfter.subPrice) === Number(priceBeforePlan), planAfter.subPrice + ' vs ' + priceBeforePlan);
  check('plan: the finance cost line follows the plan cost', Number(planAfter.finCost) === 120, planAfter.finCost);

  /* باقة جديدة على منصة جديدة من نفس الشاشة */
  const addedPlan = await p.evaluate(() => {
    const btns = Array.prototype.slice.call(document.querySelectorAll('[data-action="add-plan"]'));
    const b = btns.filter(x => !x.getAttribute('data-platform'))[0] || btns[0];
    if(!b) return false;
    b.click();
    const f = document.querySelector('form[data-form="plan"]');
    if(!f) return false;
    f.querySelector('[name="platform"]').value = 'Shahid';
    f.querySelector('[name="planName"]').value = 'سنة';
    f.querySelector('[name="price"]').value = '900';
    f.querySelector('[name="cost"]').value = '500';
    f.requestSubmit();
    return true;
  });
  await sleep(900);
  const newPlan = await p.evaluate(() => {
    const pl = state.platforms.filter(x => normalizeChatText(x.name) === normalizeChatText('Shahid'))[0];
    const plan = pl ? (pl.plans || [])[0] : null;
    return { found:!!pl, name:plan && plan.name, price:plan && plan.price, cost:plan && plan.cost };
  });
  check('plan: a new platform and plan can be added', addedPlan && newPlan.found, JSON.stringify(newPlan));
  check('plan: the new plan keeps its price and cost',
    newPlan.name === 'سنة' && Number(newPlan.price) === 900 && Number(newPlan.cost) === 500, JSON.stringify(newPlan));

  /* ---------- 5) الإحفظ فعلاً بعد إعادة تحميل ---------- */
  await p.reload({ waitUntil:'load' });
  await sleep(1500);
  await login();
  await sleep(1500);
  const afterReload = await p.evaluate(() => {
    const pl = state.platforms.filter(x => x.id === 'p1')[0];
    const plan = (pl.plans || []).filter(x => x.id === 'pl1')[0];
    const s1 = state.subscriptions.filter(x => x.id === 's1')[0];
    const c = state.customers.filter(x => x.id === 'c1')[0];
    const a = state.accounts.filter(x => x.id === 'a1')[0];
    const s = state.subscriptions.filter(x => x.id === 's1')[0];
    return { cName:c && c.name, cPhone:c && c.phone, aName:a && a.name,
      aSeats:a && a.seats, aCost:a && a.renewalCost, sPrice:s && s.price,
      planPrice:plan && plan.price, planCost:plan && plan.cost, subCost:s1 && s1.cost };
  });
  check('reload: customer name persisted', afterReload.cName === 'خالد محمد', afterReload.cName);
  check('reload: customer phone persisted', afterReload.cPhone === '01099998888', afterReload.cPhone);
  check('reload: account name persisted', afterReload.aName === 'حساب العيلة', afterReload.aName);
  check('reload: account seats persisted', Number(afterReload.aSeats) === 5, afterReload.aSeats);
  check('reload: account renewal cost persisted', Number(afterReload.aCost) === 120, afterReload.aCost);
  check('reload: subscription price persisted', Number(afterReload.sPrice) === 450, afterReload.sPrice);
  check('reload: plan price persisted', Number(afterReload.planPrice) === 500, afterReload.planPrice);
  check('reload: plan cost persisted', Number(afterReload.planCost) === 120, afterReload.planCost);
  check('reload: subscription cost persisted', Number(afterReload.subCost) === 120, afterReload.subCost);

  const pass = results.filter(r => r.ok).length;
  console.log('EDIT RUN', pass + '/' + results.length, 'PASS', results.filter(r=>r.ok).length, 'FAIL', results.length - pass);
  results.filter(r => !r.ok).forEach(r => console.log('FAIL |', r.name, '|', r.detail));
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
  console.log('ERRS', errs.slice(0, 4));
  await b.close();
})();

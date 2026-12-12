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

  /* ---------- 4) هل فيه أي شاشة تعدّل خطة (باقة)؟ ---------- */
  const planUi = await p.evaluate(() => {
    const found = [];
    ['edit-plan','add-plan','edit-platform','add-platform'].forEach(a => {
      if(document.querySelector('[data-action="' + a + '"]')) found.push(a);
    });
    goto('settings'); 
    ['edit-plan','add-plan','edit-platform','add-platform'].forEach(a => {
      if(document.querySelector('[data-action="' + a + '"]')) found.push(a + '@settings');
    });
    return found;
  });
  /* لحد ما يبقى فيه محرر باقات، الشاشة مفيش فيها أي زرار يعدّل خطة،
     وده اللي بنقيسه دلوقتي: الفحص ده بيتقلب لما المحرر يتضاف. */
  check('plans: no edit control exists yet (known gap, flip when added)', planUi.length === 0, planUi.join(',') || 'none found');

  /* ---------- 5) الإحفظ فعلاً بعد إعادة تحميل ---------- */
  await p.reload({ waitUntil:'load' });
  await sleep(1500);
  await login();
  await sleep(1500);
  const afterReload = await p.evaluate(() => {
    const c = state.customers.filter(x => x.id === 'c1')[0];
    const a = state.accounts.filter(x => x.id === 'a1')[0];
    const s = state.subscriptions.filter(x => x.id === 's1')[0];
    return { cName:c && c.name, cPhone:c && c.phone, aName:a && a.name,
      aSeats:a && a.seats, aCost:a && a.renewalCost, sPrice:s && s.price };
  });
  check('reload: customer name persisted', afterReload.cName === 'خالد محمد', afterReload.cName);
  check('reload: customer phone persisted', afterReload.cPhone === '01099998888', afterReload.cPhone);
  check('reload: account name persisted', afterReload.aName === 'حساب العيلة', afterReload.aName);
  check('reload: account seats persisted', Number(afterReload.aSeats) === 5, afterReload.aSeats);
  check('reload: account renewal cost persisted', Number(afterReload.aCost) === 120, afterReload.aCost);
  check('reload: subscription price persisted', Number(afterReload.sPrice) === 450, afterReload.sPrice);

  const pass = results.filter(r => r.ok).length;
  console.log('EDIT RUN', pass + '/' + results.length, 'PASS', results.filter(r=>r.ok).length, 'FAIL', results.length - pass);
  results.filter(r => !r.ok).forEach(r => console.log('FAIL |', r.name, '|', r.detail));
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
  console.log('ERRS', errs.slice(0, 4));
  await b.close();
})();

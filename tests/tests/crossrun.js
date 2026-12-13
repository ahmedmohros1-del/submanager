/* فحص التوافق: أرقام الشات لازم تساوي أرقام شاشة المالية (financeTotals)
   بعد ما الاشتراكات والتجديدات بقت تبدأ غير مدفوعة.
   الاستخدام: URL=https://... node crossrun.js */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(process.env.URL, { waitUntil: 'load', timeout: 60000 }); await sleep(1800);
  await p.evaluate(() => {
    const f = document.querySelector('form[data-form="setup"],form[data-form="unlock"]');
    if(!f) return;
    f.querySelector('input[name="password"]').value = '123456';
    if(f.dataset.form === 'setup') f.querySelector('input[name="password2"]').value = '123456';
    f.requestSubmit();
  });
  await sleep(2600);

  const seed = async () => p.evaluate(async () => {
    const t = todayStr();
    state.customers = [
      { id:'c1', name:'خالد', phone:'01275576643', notes:'' },
      { id:'c2', name:'سارة', phone:'01000000000', notes:'' },
      { id:'c3', name:'محمود', phone:'01111111111', notes:'' }
    ];
    state.platforms = [{ id:'p1', name:'Netflix', active:true,
      plans:[{ id:'pl1', name:'شهري', durValue:1, durUnit:'months', price:400, cost:60, seats:4 }] }];
    state.accounts = [{ id:'a1', platformId:'p1', platformName:'Netflix', name:'حساب رئيسي', email:'',
      start:addDays(t,-10), end:addDays(t,20), seats:4, renewalCost:100, notes:'', status:'active',
      createdAt:new Date().toISOString() }];
    state.subscriptions = [{ id:'s1', customerId:'c3', platformId:'p1', planId:'pl1', planName:'شهري',
      start:t, end:addDays(t,30), price:400, cost:60, paid:0, status:'active', accountId:'a1',
      notes:'', history:[] }];
    state.sales = [
      { id:'x1', date:t, customerName:'خالد', service:'شاهد شهري', amount:1000, paid:400, notes:'' },
      { id:'x2', date:t, customerName:'سارة', service:'Spotify شهري', amount:500, paid:500, notes:'' }
    ];
    state.expenses = [{ id:'e1', title:'إعلانات', category:'تسويق', date:t, amount:100, notes:'' }];
    state.cases = [];
    state.settings.aiProvider = 'gemini'; state.settings.aiApiKey = '';
    aiPendingAdd = null; aiPendingPay = null;
    if(typeof chatCtx !== 'undefined') chatCtx = {};
    chatMessages.length = 0;
    await persist(); render();
  });

  const ask = async (q) => p.evaluate(async (input) => {
    const n0 = chatMessages.length;
    sendChat(input);
    for (let i = 0; i < 50; i++) {
      await new Promise(r => setTimeout(r, 150));
      const th = chatMessages.some(m => m.thinking);
      if (!th && chatMessages.length > n0) break;
    }
    await new Promise(r => setTimeout(r, 250));
    const bots = chatMessages.slice(n0).filter(m => m.who === 'bot' && !m.thinking);
    const last = bots[bots.length - 1];
    return String(last ? last.text : '');
  }, q);

  const nums = (t) => (String(t).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c))
    .match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => parseFloat(x.replace(/,/g, '')));
  const has = (t, want) => nums(t).some(v => Math.abs(v - want) < 0.5);

  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok, detail });

  await seed();
  /* الحالة العادية (من غير تجديد): الإجمالي لازم يساوي مجموع أرصدة العملاء */
  const balOf = async (name) => {
    const a = await ask('كام ' + name + ' عليه');
    const n = nums(a);
    if(!n.length) return null;
    return n[n.length - 1];
  };
  let plainSum = 0, plainOk = true;
  for(const nm of ['خالد','سارة','محمود']){
    const v = await balOf(nm);
    if(v == null) plainOk = false; else plainSum += v;
  }
  const plainTotals = await p.evaluate(() => {
    const all = financeTotals(financeRange('all'));
    return { owed: all.owed };
  });
  const plainAns = await ask('وكام إجمالي اللي ليا');
  check('plain: chat total = sum of customer balances',
    plainOk && has(plainAns, plainSum), plainAns.slice(0, 90) + ' | sum ' + plainSum);
  check('plain: chat total = screen owed',
    has(plainAns, plainTotals.owed), plainAns.slice(0, 90) + ' | screen ' + plainTotals.owed);

  /* تجديد غير مدفوع + اشتراك جديد غير مدفوع، من الشات نفسه */
  await p.evaluate(async () => {
    const n0 = chatMessages.length;
    sendChat('جدد لمحمود شهر بـ ٤٠٠');
    for (let i = 0; i < 50; i++) {
      await new Promise(r => setTimeout(r, 150));
      if (!chatMessages.some(m => m.thinking) && chatMessages.length > n0) break;
    }
    await new Promise(r => setTimeout(r, 400));
    const btn = document.querySelector('[data-action="chat-confirm"]');
    if (btn) { btn.click(); await new Promise(r => setTimeout(r, 900)); }
  });

  const totals = await p.evaluate(() => {
    const t = financeTotals(financeRange('month'));
    const all = financeTotals(financeRange('all'));
    return { sales: t.sales, paid: t.paid, owed: t.owed, expenses: t.expTotal, profit: t.profit,
      owedAll: all.owed };
  });

  const salesAns = await ask('كام مبيعاتي الشهر ده');
  check('chat sales = screen sales', has(salesAns, totals.sales), salesAns.slice(0, 90) + ' | want ' + totals.sales);

  const expAns = await ask('وكام مصروفاتي');
  check('chat expenses = screen expenses', has(expAns, totals.expenses), expAns.slice(0, 90) + ' | want ' + totals.expenses);

  const profAns = await ask('وكام مكسبي');
  check('chat profit = screen profit', has(profAns, totals.profit), profAns.slice(0, 90) + ' | want ' + totals.profit);

  const owedAns = await ask('وكام إجمالي اللي ليا');
  check('chat total owed = screen owed', has(owedAns, totals.owedAll), owedAns.slice(0, 90) + ' | want ' + totals.owedAll);

  let renSum = 0, renOk = true;
  for(const nm of ['خالد','سارة','محمود']){
    const v = await balOf(nm);
    if(v == null) renOk = false; else renSum += v;
  }
  check('renewal: chat total owed = sum of customer balances',
    renOk && has(owedAns, renSum), owedAns.slice(0, 90) + ' | sum ' + renSum);

  const screenText = await p.evaluate(() => { goto('finance'); return document.body.innerText.replace(/\s+/g, ' '); });
  check('finance screen owed = chat total owed', has(screenText, totals.owedAll), 'want ' + totals.owedAll);
  check('finance screen shows the profit', has(screenText, totals.profit), 'want ' + totals.profit);
  check('finance screen has no NaN', !/NaN|undefined/.test(screenText), '');

  const failed = results.filter(r => !r.ok);
  results.forEach(r => console.log((r.ok ? 'OK   ' : 'FAIL ') + r.name + ' | ' + r.detail));
  console.log('CROSSRUN checks', results.length, 'PASS', results.length - failed.length, 'FAIL', failed.length);
  if (errs.length) console.log('ERRS', JSON.stringify(errs.slice(0, 3)));
  await b.close();
  process.exit(failed.length ? 1 : 0);
})();

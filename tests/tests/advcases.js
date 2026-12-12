const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* مرحلة عدائية: اللي صاحب الشغل بيكتبه فعلاً على الماشي. */
const CASES = [
  { id:'ADV1', msgs:['ضيف'], expect:/أضيف إيه/ },
  { id:'ADV2', msgs:['مية'], expect:/.+/ },
  { id:'ADV3', msgs:['احمد ممدوح ميه جنيه سوبتيفاي شهرين ونص بس انا عايز احطه على الحساب الرئيسي وكمان اكتبله ملاحظة انه بيدفع متأخر'],
    card:{ name:'احمد ممدوح', service:'Spotify', price:100, days:75 } },
  { id:'ADV4', msgs:['ضيف عميل خالد 01275576643','سوبتيفاي شهر بـ ١٠٠'],
    card:{ name:'خالد', service:'Spotify', price:100, existing:true } },
  { id:'ADV5', msgs:['Netflix 100 جنيه لمدة شهر للعميل خالد'],
    card:{ name:'خالد', service:'Netflix', price:100, existing:true } },
  { id:'ADV6', msgs:['مرحبا'], expect:/أهلاً/ },
  { id:'ADV7', msgs:['ضيف عميل سامي 01000000000 سوبتيفاي ١٠٠ شهر','ضيف عميل سامي 01000000000 سوبتيفاي ١٠٠ شهر'],
    oneCard:true, card:{ name:'سامي', service:'Spotify', price:100 } },
  { id:'ADV8', msgs:['سوبتيفاي'], expect:/لمين|اسم العميل/ },
  { id:'ADV9', msgs:['كام'], expect:/\d/ },
  { id:'ADV10', msgs:['خالد دفع'], expect:/.+/ }
];
(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  let pass = 0; const fails = [];
  for (const c of CASES) {
    const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile:true, hasTouch:true });
    const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
    await p.goto(process.env.URL, { waitUntil:'load' }); await sleep(1500);
    await p.evaluate(() => { const f=document.querySelector('form[data-form="setup"],form[data-form="unlock"]'); if(f){ const k=f.dataset.form; f.querySelector('input[name="password"]').value='123456'; if(k==='setup') f.querySelector('input[name="password2"]').value='123456'; f.requestSubmit(); } });
    await sleep(2600);
    await p.evaluate(async () => { const t=todayStr();
      state.customers=[{id:'c1',name:'خالد',phone:'01275576643',notes:''},{id:'c2',name:'محمود',phone:'',notes:''}];
      state.platforms=[{id:'p1',name:'Netflix',active:true,plans:[{name:'شهري',durValue:1,durUnit:'months',price:400,cost:100,seats:4}]}];
      state.accounts=[]; state.subscriptions=[]; state.sales=[]; state.expenses=[]; await persist(); render(); });
    let lastText = '', cards = 0;
    for (const m of c.msgs) {
      const r = await p.evaluate(async (m) => {
        sendChat(m);
        await new Promise(r => setTimeout(r, 800));
        const last = chatMessages.filter(x => x.who==='bot' && !x.thinking).pop();
        return { text: last ? String(last.text||'') : '', cards: chatMessages.filter(x=>x.action).length };
      }, m);
      lastText = r.text; cards = r.cards;
    }
    const card = await p.evaluate(() => { const c = chatMessages.filter(x=>x.action).pop(); if(!c) return null; const a = c.action;
      return { name:(a.createCustomer && a.createCustomer.name) || a.customerName, service:a.platformName, price:a.price,
        days: a.months ? a.months*30 : Math.round((new Date(a.end)-new Date(a.start))/86400000), isNew: !!a.createCustomer }; });
    let ok = !errs.length;
    if (c.expect) ok = ok && c.expect.test(lastText);
    if (c.card) {
      ok = ok && !!card && card.name === c.card.name && card.service === c.card.service &&
        Number(card.price) === c.card.price &&
        (c.card.days ? Math.abs(card.days - c.card.days) <= 3 : true) &&
        (c.card.existing ? card.isNew === false : true);
    }
    if (c.oneCard) ok = ok && cards === 1;
    if (ok) pass++; else fails.push({ id:c.id, text:lastText.slice(0,90), card, errs:errs.slice(0,2) });
    await p.close();
  }
  await b.close();
  fails.forEach(f => console.log('FAIL', f.id, '|', f.text.replace(/\n/g,' '), '| card=', JSON.stringify(f.card), f.errs));
  console.log('ADVERSARIAL', CASES.length, 'PASS', pass, 'FAIL', fails.length);
  process.exit(fails.length ? 1 : 0);
})();

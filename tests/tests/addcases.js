const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* بطاقات إضافة العميل/الاشتراك: كل حالة لازم تنتهي ببطاقة واحدة فيها
   الاسم والرقم والخدمة والسعر والمدة. */
const CASES = [
  { id:'AC1', msgs:['ضيف العميل دا احمد ممدوح 01275576643 مده شهر سوبتيفاي مبلغ 100'],
    want:{ name:'احمد ممدوح', phone:'01275576643', service:'Spotify', price:100, months:1 } },
  { id:'AC2', msgs:['ضيف العميل دا احمد ممدوح 01275576643 سوبتيفاي مبلغ 100','مده شهر'],
    want:{ name:'احمد ممدوح', phone:'01275576643', service:'Spotify', price:100, months:1 } },
  { id:'AC3', msgs:['ضيف عميل احمد ممدوح 01275576643','سوبتيفاي شهر بـ ١٠٠'],
    want:{ name:'احمد ممدوح', phone:'01275576643', service:'Spotify', price:100, months:1 } },
  { id:'AC4', msgs:['ضيف اشتراك سوبتيفاي ١٠٠ شهر','احمد ممدوح 01275576643'],
    want:{ name:'احمد ممدوح', phone:'01275576643', service:'Spotify', price:100, months:1 } },
  { id:'AC5', msgs:['ضيف العميل دا احمد ممدوح 01275576643 مده شهر سوبتيفاي مبلغ 100','لا خليه ١٢٠'],
    want:{ name:'احمد ممدوح', phone:'01275576643', service:'Spotify', price:120, months:1 } },
  { id:'AC6', msgs:['ضيف عميل سامي 01000000000 نتفليكس ٣ شهور بـ ٢٥٠'],
    want:{ name:'سامي', phone:'01000000000', service:'Netflix', price:250, months:3 } },
  { id:'AC7', msgs:['ضيف عميل منى 01000000001 يوتيوب سنة بـ ٦٠٠'],
    want:{ name:'مني', phone:'01000000001', service:'YouTube', price:600, months:12 } },
  { id:'AC8', msgs:['ضيف عميل هدى 01000000002 شاهد من النهارده لشهر بـ ١٥٠'],
    want:{ name:'هدي', phone:'01000000002', service:'شاهد', price:150, months:1 } },
  { id:'AC9', msgs:['سوبتيفاي ١٢٠ ٣ شهور','ضيف عميل نور 01000000003'],
    want:{ name:'نور', phone:'01000000003', service:'Spotify', price:120, months:3 } }
];
(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  let pass = 0; const fails = [];
  for (const c of CASES) {
    const p = await b.newPage(); await p.setViewport({ width: 400, height: 900, deviceScaleFactor: 2 });
    const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
    await p.goto(process.env.URL, { waitUntil:'load' }); await sleep(1600);
    await p.evaluate(() => { const f=document.querySelector('form[data-form="setup"],form[data-form="unlock"]'); if(f){ const k=f.dataset.form; f.querySelector('input[name="password"]').value='123456'; if(k==='setup') f.querySelector('input[name="password2"]').value='123456'; f.requestSubmit(); } });
    await sleep(3000);
    await p.evaluate(async () => { state.platforms=[{id:'p1',name:'Netflix',active:true,plans:[]}]; state.customers=[]; state.accounts=[]; state.subscriptions=[]; state.sales=[]; state.expenses=[]; await persist(); });
    await p.evaluate(() => document.getElementById('chatFab').click()); await sleep(600);
    for (const m of c.msgs) { await p.evaluate((m) => sendChat(m), m); await sleep(900); }
    const got = await p.evaluate(() => {
      const card = chatMessages.filter(x => x.action).pop();
      if(!card) return { none:true, last:(chatMessages[chatMessages.length-1]||{}).text || '' };
      const a = card.action;
      const dur = a.months ? a.months : Math.round((new Date(a.end) - new Date(a.start)) / 86400000 / 30);
      return { name:(a.createCustomer && a.createCustomer.name) || a.customerName,
        phone:(a.createCustomer && a.createCustomer.phone) || '',
        service:a.platformName, price:a.price, months:a.months || dur };
    });
    const w = c.want;
    const ok = !got.none && got.name === w.name && got.phone === w.phone &&
      got.service === w.service && Number(got.price) === w.price &&
      Math.abs(Number(got.months) - w.months) <= 0.2;
    if (ok && !errs.length) pass++;
    else fails.push({ id:c.id, want:w, got, errs:errs.slice(0,2) });
    if (process.env.SHOT && c.id === 'AC2') await p.screenshot({ path: process.env.SHOT });
    await p.close();
  }
  await b.close();
  fails.forEach(f => console.log('FAIL', f.id, JSON.stringify(f.want), '->', JSON.stringify(f.got), f.errs));
  console.log('ADDCASES', CASES.length, 'PASS', pass, 'FAIL', fails.length);
  process.exit(fails.length ? 1 : 0);
})();

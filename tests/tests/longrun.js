/* رسايل طويلة مكتوبة زي ما أحمد بيكتب: كلام متواصل من غير فواصل،
   فيها اسم ورقم ومنصة وسعر ومدة ودفعة وأحياناً شخص تاني في نفس النفس.
   المطلوب: يستخرج كل حاجة ويكمّل البطاقة، أو يسأل عن الناقص بس. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.OUT || '/tmp/long.json';

/* اسم المنصة بيتخزن بالإنجليزي، فالمقارنة بتوحّد الاسمين */
const PLAT = { 'يوتيوب':'youtube', 'نتفلكس':'netflix', 'شاهد':'shahid', 'انجوي':'anghami',
  'تود':'tod', 'سبوتيفاي':'spotify', 'أمازون':'amazon', 'امازون':'amazon' };
function samePlatform(a, b){
  const n = v => { const t = String(v || '').trim().toLowerCase();
    return PLAT[t] || t.replace(/[^a-z\u0621-\u064a]/g, ''); };
  const x = n(a), y = n(b);
  return !!x && !!y && (x === y || x.indexOf(y) >= 0 || y.indexOf(x) >= 0);
}
const CASES = [
  { id:'L1', text:'ضيف العميل دا اسمه احمد محمد السيد محسن الرقم 01273376648 لمده شهر منصه يوتيوب دفع 35',
    want:{ customer:'احمد محمد السيد محسن', phone:'01273376648', platform:'يوتيوب', price:35, months:1, paid:35 } },
  { id:'L2', text:'عايز اضيف سارة علي الرقم 01001234567 باقة نتفلكس شهرين ب 700 دفعت 300 والباقي بعدين',
    want:{ customer:'سارة', platform:'نتفلكس', price:700, months:2, paid:300 } },
  { id:'L3', text:'سجل بيع لخالد شاهد شهري 250 ودفع 250',
    want:{ saleCustomer:'خالد', service:'شاهد', amount:250, paid:250 } },
  { id:'L4', text:'العميل محمد عبد الرحمن 01122334455 اشتراك شاهد 3 شهور 450 دفع 150',
    want:{ customer:'محمد عبد الرحمن', phone:'01122334455', platform:'شاهد', price:450, months:3, paid:150 } },
  { id:'L5', text:'ضيف اتنين عميل كريم 01000000001 اشتراك يوتيوب شهر 200 ومصطفي 01000000002 اشتراك نتفلكس شهرين 600',
    want:{ customers:['كريم','مصطفي'], platforms:['يوتيوب','نتفلكس'], prices:[200,600] } },
  { id:'L6', text:'عايز اضيف عميل اسمه حسن مصطفي الرقم 01277778888 منصه انجوي شهري ب 100 ومصاريف اعلانات 200 النهارده',
    want:{ customer:'حسن مصطفي', phone:'01277778888', platform:'انجوي', price:100, expense:200 } },
  { id:'L7', text:'سجل مصروف اعلانات فيسبوك 350 النهارده وضيف عميل اسمه مني 01555667788 اشتراك تود شهر 120',
    want:{ expense:350, customer:'مني', phone:'01555667788', platform:'تود', price:120 } },
  { id:'L8', text:'ضيف عميل جديد اسمه عبدالله الرقم 01099887766 باقة شاهد 6 شهور 900 دفع 900 خلاص',
    want:{ customer:'عبدالله', phone:'01099887766', platform:'شاهد', price:900, months:6, paid:900 } },
  { id:'L9', text:'عميل اسمه احمد سامي رقم 01155443322 عايز اشتراك نتفلكس شهر واحد ب 180 بس مدفعش حاجة',
    want:{ customer:'احمد سامي', phone:'01155443322', platform:'نتفلكس', price:180, months:1, paid:0 } },
  { id:'L10', text:'ضيف عميل اسمه محمود عبد العظيم رقم 01011223344 اشتراك شاهد شهرين 500 ودفع 200 وخلي الباقي عليه',
    want:{ customer:'محمود عبد العظيم', phone:'01011223344', platform:'شاهد', price:500, months:2, paid:200 } },
  { id:'L11', text:'العميل دا اسمه سلمي الرقم 01233445566 باقة يوتيوب 3 شهور 600 دفعت 600 وملاحظة اتكلمت معاها تاني',
    want:{ customer:'سلمي', phone:'01233445566', platform:'يوتيوب', price:600, months:3, paid:600 } },
  { id:'L12', text:'ضيف عميل اسمه طارق الرقم 01000011122 نتفلكس شهر ب 200',
    want:{ customer:'طارق', phone:'01000011122', platform:'نتفلكس', price:200, months:1 } }
];

(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width:390, height:844, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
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

  const rows = [];
  for(const c of CASES){
    const r = await p.evaluate(async (text) => {
      await window.__seed();                 /* كل حالة على بيانات نضيفة */
      chatMessages.length = 0;
      /* من غير مفتاح: المسار المحلي هو اللي بيستخرج الكلام */
      state.settings.aiApiKey = ""; state.settings.groqApiKey = "";
      await persist();
      sendChat(text);
      for(let i = 0; i < 25; i++){
        await new Promise(res => setTimeout(res, 200));
        if(!chatMessages.some(m => m.thinking)) break;
      }
      /* البطاقة بتتأكد الأول، عشان نقيس اللي اتسجل فعلاً مش البطاقة المعلّقة */
      /* ممكن يكون فيه أكتر من بطاقة معلّقة: بنأكد كل واحدة */
      for(let ci = 0; ci < 3; ci++){
        const btn = document.querySelector('[data-action="chat-confirm"]');
        if(!btn) break;
        btn.click();
        await new Promise(res => setTimeout(res, 900));
      }
      const bots = chatMessages.filter(m => m.who === 'bot' && !m.thinking);
      const last = bots[bots.length - 1];
      const cards = chatMessages.filter(m => m.action).map(m => m.action);
      return {
        reply: last ? String(last.text || '') : '',
        cards: cards,
        customers: state.customers.map(x => ({ name:x.name, phone:x.phone || '' })),
        subs: state.subscriptions.map(x => ({ cust:(state.customers.find(c => c.id === x.customerId) || {}).name || '',
          platform: x.platformName || '', price:x.price, start:x.start, end:x.end, paid:x.paid })),
        sales: state.sales.map(x => ({ customer:x.customerName, service:x.service, amount:x.amount, paid:x.paid })),
        expenses: state.expenses.map(x => ({ title:x.title, amount:x.amount }))
      };
    }, c.text);

    /* المقارنة: اللي اتسجل فعلاً مقابل اللي كان في الرسالة */
    const want = c.want, got = [];
    const ok = (name, cond, detail) => got.push({ name, ok:!!cond, detail: detail === undefined ? '' : String(detail) });

    if(want.customer){
      const hit = r.customers.find(x => x.name.replace(/\s+/g,' ').indexOf(want.customer) >= 0 ||
        want.customer.indexOf(x.name) >= 0 && x.name.length > 3);
      ok('customer', !!hit, hit ? hit.name : r.customers.map(x => x.name).join(' / '));
      if(want.phone) ok('phone', !!(hit && hit.phone.replace(/\D/g,'') === want.phone), hit ? hit.phone : '');
    }
    if(want.saleCustomer){
      const sale = r.sales.find(s => s.customer === want.saleCustomer && (!want.amount || Number(s.amount) === want.amount)) ||
        r.sales.find(s => s.customer === want.saleCustomer);
      ok('sale', !!sale, r.sales.map(s => s.customer).join(' / '));
      if(want.amount) ok('sale amount', !!(sale && Number(sale.amount) === want.amount), sale ? sale.amount : '');
    }
    if(want.expense){
      ok('expense', r.expenses.some(e => Number(e.amount) === want.expense),
        r.expenses.map(e => e.amount).join(' / '));
    }
    if(want.platform){
      const sub = r.subs.find(s => samePlatform(s.platform, want.platform) &&
          (!want.price || Number(s.price) === want.price)) ||
        r.subs.find(s => (s.cust || '').indexOf(want.customer) >= 0 && samePlatform(s.platform, want.platform)) ||
        r.subs.find(s => (s.cust || '').indexOf(want.customer) >= 0);
      ok('platform', !!(sub && samePlatform(sub.platform, want.platform)), sub ? sub.platform : r.subs.map(s => s.platform).join(' / '));
      if(want.price) ok('price', !!(sub && Number(sub.price) === want.price), sub ? sub.price : '');
      if(want.paid !== undefined) ok('paid', !!(sub && Number(sub.paid) === want.paid), sub ? sub.paid : '');
      if(want.months){
        const months = sub ? Math.round((new Date(sub.end) - new Date(sub.start)) / (30 * 86400000)) : -1;
        ok('months', months === want.months || (want.months === 1 && months >= 0 && months <= 1), months);
      }
    }
    if(want.customers){
      want.customers.forEach((n, i) => {
        const hit = r.customers.find(x => x.name.indexOf(n) >= 0);
        ok('customer ' + (i + 1), !!hit, hit ? hit.name : r.customers.map(x => x.name).join(' / '));
        if(want.platforms && want.platforms[i]){
          const sub = r.subs.find(s => (s.cust || '').indexOf(n) >= 0);
          ok('platform ' + (i + 1), !!(sub && samePlatform(sub.platform, want.platforms[i])), sub ? sub.platform : '');
        }
        if(want.prices && want.prices[i]){
          const sub = r.subs.find(s => (s.cust || '').indexOf(n) >= 0);
          ok('price ' + (i + 1), !!(sub && Number(sub.price) === want.prices[i]), sub ? sub.price : '');
        }
      });
    }
    rows.push({ id:c.id, text:c.text, reply:r.reply.slice(0, 160), got, passed:got.filter(g => g.ok).length, total:got.length });
  }

  const passed = rows.reduce((n, r) => n + r.passed, 0);
  const total = rows.reduce((n, r) => n + r.total, 0);
  const clean = rows.filter(r => r.passed === r.total).length;
  console.log('LONG ' + passed + '/' + total + ' fields | messages perfect ' + clean + '/' + rows.length);
  rows.forEach(r => {
    console.log((r.passed === r.total ? 'OK   ' : 'MISS ') + r.id + ' ' + r.passed + '/' + r.total + '  ' + r.text.slice(0, 60));
    r.got.filter(g => !g.ok).forEach(g => console.log('      - ' + g.name + ' got: ' + g.detail));
  });
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  fs.writeFileSync(OUT, JSON.stringify({ rows, errors:errs }, null, 2));
  await b.close();
  process.exit(0);
})().catch(e => { console.error('RUNNER CRASH', e); process.exit(2); });

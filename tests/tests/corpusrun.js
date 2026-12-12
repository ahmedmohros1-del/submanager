const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ONLY = process.env.ONLY || '';
const OUT = process.env.OUT || '/tmp/corpus-run.json';
(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile:true, hasTouch:true });
  const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
  await p.goto(process.env.URL, { waitUntil:'load' }); await sleep(1500);
  await p.evaluate(() => { const f=document.querySelector('form[data-form="setup"],form[data-form="unlock"]'); if(f){ const k=f.dataset.form; f.querySelector('input[name="password"]').value='123456'; if(k==='setup') f.querySelector('input[name="password2"]').value='123456'; f.requestSubmit(); } });
  await sleep(2800);
  await p.evaluate(fs.readFileSync('/downloads/sm/corpus.js','utf8'));
  await p.evaluate(() => {
    window.__seed = async function(){
      const t = todayStr();
      state.customers=[{id:'c1',name:'خالد',phone:'01275576643',notes:''},
                       {id:'c2',name:'سارة',phone:'01000000000',notes:''},
                       {id:'c3',name:'محمود',phone:'01111111111',notes:''}];
      state.platforms=[{id:'p1',name:'Netflix',active:true,plans:[{name:'شهري',durValue:1,durUnit:'months',price:400,cost:100,seats:4}]},
                       {id:'p2',name:'Spotify',active:true,plans:[{name:'شهري',durValue:1,durUnit:'months',price:100,cost:40,seats:4}]}];
      state.accounts=[{id:'a1',platformId:'p1',platformName:'Netflix',name:'حساب رئيسي',email:'',start:addDays(t,-20),end:addDays(t,3),seats:4,renewalCost:100,notes:'',status:'active',createdAt:new Date().toISOString()}];
      state.subscriptions=[{id:'s1',customerId:'c1',platformId:'p1',planName:'شهري',start:addDays(t,-5),end:addDays(t,25),price:400,cost:100,paid:100,status:'active',accountId:'a1',notes:'',history:[]},
                           {id:'s2',customerId:'c2',platformId:'p2',planName:'شهري',start:addDays(t,-30),end:addDays(t,-2),price:100,cost:40,paid:100,status:'active',accountId:null,notes:'',history:[]}];
      state.sales=[{id:'x1',date:addDays(t,-1),customerName:'خالد',service:'Netflix شهري',amount:500,paid:200,notes:''},
                   {id:'x2',date:addDays(t,-3),customerName:'سارة',service:'Spotify شهري',amount:200,paid:200,notes:''}];
      state.expenses=[{id:'e1',title:'إعلانات',category:'تسويق',date:addDays(t,-2),amount:150,notes:''}];
      aiPendingAdd = null;
      await persist(); render();
    };
  });
  await p.evaluate(() => window.__seed());
  const cases = await p.evaluate((only) => CORPUS.filter(c => !only || only.split(',').indexOf(c.cat) >= 0), ONLY);
  const results = [];
  for (const c of cases) {
    const r = await p.evaluate(async (c) => {
      await window.__seed();
      chatMessages.length = 0;
      const before = { custs: state.customers.length, subs: state.subscriptions.length, sales: state.sales.length, exps: state.expenses.length };
      sendChat(c.q);
      await new Promise(r => setTimeout(r, 450));
      const last = chatMessages.filter(m => m.who === 'bot' && !m.thinking).pop();
      const card = chatMessages.filter(m => m.action).pop();
      return {
        text: last ? String(last.text || '') : '',
        card: card ? { type: card.action.type, platform: card.action.platformName || '', price: card.action.price,
                       months: card.action.months || null, customer: card.action.customerName || (card.action.createCustomer && card.action.createCustomer.name) || '',
                       state: card.actionState } : null,
        cards: chatMessages.filter(m => m.action).length,
        thinking: chatMessages.some(m => m.thinking)
      };
    }, c);
    results.push({ q: c.q, cat: c.cat, want: c.want, ...r });
  }
  /* الحكم: هل اللي رجع يطابق اللي المفروض؟ */
  const verdict = (r) => {
    const t = r.text || '';
    const hasCard = !!r.card;
    const w = r.want;
    if (r.thinking) return 'stuck thinking';
    if (!t && !hasCard) return 'no reply';
    if (/مش فاهم|حصل خطأ|undefined|NaN|null/.test(t)) return 'bad text';
    if (w.indexOf('card') === 0) {
      /* رد واضح إن العميل مش موجود أو الاشتراك مش موجود = سلوك صح */
      if (!hasCard && /معندوش اشتراك|مش لاقي عميل|موجود أصلاً|أضيفه تاني|مش عليه باقي|دافع كله|دفع كام|معندوش اشتراك مسجل|معندوش اشتراكات|مفيش|أجدّد اشتراك مين|اسجل الدفعه على ايه|أسجل الدفعة على إيه|عنده أكتر من اشتراك|الدفعة دي من مين|الدفعه دي من مين|البيع في ايه|البيع في إيه/.test(t)) return 'ok';
      if (!hasCard) return 'no card';
      const need = w.replace('card ', '').split(' ')[0];
      if (need === 'customer' && !(r.card.type === 'add_customer' || r.card.type === 'add_subscription')) return 'wrong card';
      if (need === 'add_subscription' && r.card.type !== 'add_subscription') return 'wrong card';
      if (need === 'add_sale' && r.card.type !== 'add_sale') return 'wrong card';
      if (need === 'add_expense' && r.card.type !== 'add_expense') return 'wrong card';
      if (need === 'payment' && !/payment/.test(r.card.type)) return 'wrong card';
      if (need === 'renew' && !/renew|add_subscription/.test(r.card.type)) return 'wrong card';
      if (need === 'edit_customer' && r.card.type !== 'edit_customer') return 'wrong card';
      if (need === 'cancel_subscription' && !/cancel/.test(r.card.type)) return 'wrong card';
      return 'ok';
    }
    if (w.indexOf('ask') === 0) {
      if (hasCard) return 'card instead of question';
      if (!/[؟?]/.test(t)) return 'not a question';
      return 'ok';
    }
    if (w.indexOf('money answer') === 0 || w.indexOf('answer') === 0) {
      if (hasCard) return 'card instead of answer';
      /* «معندوش اشتراكات» و«مفيش فلوس متأخرة» إجابات صح من غير أرقام */
      if (/معندوش|مفيش|مش لاقي|مفيش عليه/.test(t)) return 'ok';
      if (!/\d/.test(t)) return 'no numbers';
      return 'ok';
    }
    if (w === 'greeting') return /أهلاً|اهلا|مرحب|صباح|مساء/.test(t) ? 'ok' : 'no greeting';
    if (w === 'help') return t.length > 10 ? 'ok' : 'weak';
    if (w === 'polite') return t.length > 0 ? 'ok' : 'empty';
    if (w === 'no crash') return 'ok';
    if (w === 'sensible') return t.length > 0 && !/مش فاهم/.test(t) ? 'ok' : 'weak';
    return t.length ? 'ok' : 'empty';
  };
  results.forEach(r => r.verdict = verdict(r));
  const byCat = {};
  results.forEach(r => {
    byCat[r.cat] = byCat[r.cat] || { total:0, pass:0, fails:[] };
    byCat[r.cat].total++;
    if (r.verdict === 'ok') byCat[r.cat].pass++; else byCat[r.cat].fails.push({ q:r.q, why:r.verdict, text:(r.text||'').replace(/\n/g,' | ').slice(0,70), card:r.card && r.card.type });
  });
  const summary = Object.keys(byCat).map(k => ({ cat:k, total:byCat[k].total, pass:byCat[k].pass, pct:Math.round(byCat[k].pass*100/byCat[k].total) }));
  const totalPass = results.filter(r => r.verdict === 'ok').length;
  console.log('SUMMARY', JSON.stringify(summary));
  console.log('TOTAL', results.length, 'PASS', totalPass, 'PCT', Math.round(totalPass*100/results.length));
  Object.keys(byCat).forEach(k => {
    byCat[k].fails.slice(0, 12).forEach(f => console.log('FAIL', k, '|', f.q, '|', f.why, '|', f.text, '|', f.card || ''));
  });
  fs.writeFileSync(OUT, JSON.stringify({ summary, total:{n:results.length, pass:totalPass}, results }, null, 1));
  console.log('ERRS', errs.slice(0,4));
  await b.close();
})();

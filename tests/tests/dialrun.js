const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile:true, hasTouch:true });
  const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
  await p.goto(process.env.URL, { waitUntil:'load' }); await sleep(1500);
  await p.evaluate(() => { const f=document.querySelector('form[data-form="setup"],form[data-form="unlock"]'); if(f){ const k=f.dataset.form; f.querySelector('input[name="password"]').value='123456'; if(k==='setup') f.querySelector('input[name="password2"]').value='123456'; f.requestSubmit(); } });
  await sleep(2800);
  await p.evaluate(fs.readFileSync(__dirname + '/corpus.js','utf8'));
  await p.evaluate(() => { window.__seed = async function(){ const t=todayStr();
    state.customers=[{id:'c1',name:'خالد',phone:'01275576643',notes:''},{id:'c2',name:'سارة',phone:'01000000000',notes:''}];
    state.platforms=[{id:'p1',name:'Netflix',active:true,plans:[{name:'شهري',durValue:1,durUnit:'months',price:400,cost:100,seats:4}]},
                     {id:'p2',name:'Spotify',active:true,plans:[{name:'شهري',durValue:1,durUnit:'months',price:100,cost:40,seats:4}]}];
    state.accounts=[]; state.subscriptions=[{id:'s1',customerId:'c1',platformId:'p1',planName:'شهري',start:addDays(t,-5),end:addDays(t,25),price:400,cost:100,paid:100,status:'active',accountId:null,notes:'',history:[]}];
    state.sales=[]; state.expenses=[]; aiPendingAdd=null; await persist(); render(); }; });
  const out = [];
  for (const d of await p.evaluate(() => DIALOGUES)) {
    const r = await p.evaluate(async (d) => {
      await window.__seed(); chatMessages.length = 0;
      const turns = [];
      for (const t of d.turns) {
        sendChat(t);
        await new Promise(r => setTimeout(r, 500));
        const last = chatMessages.filter(m => m.who === 'bot' && !m.thinking).pop();
        turns.push({ t, reply: last ? String(last.text || '').replace(/\n/g,' | ').slice(0,70) : '', card: last && last.action ? last.action.type : '' });
      }
      return turns;
    }, d);
    const empty = r.filter(x => !x.reply);
    const stuck = r.filter(x => /مش فاهم/.test(x.reply));
    out.push({ id:d.id, turns:r, ok: !empty.length && !stuck.length });
  }
  const pass = out.filter(o => o.ok).length;
  console.log('DIALOGUES', out.length, 'PASS', pass, 'FAIL', out.length - pass);
  out.filter(o => !o.ok).slice(0,6).forEach(o => {
    console.log('FAIL', o.id);
    o.turns.forEach(t => console.log('   >', t.t, '=>', t.reply || '(empty)', t.card ? '[card ' + t.card + ']' : ''));
  });
  fs.writeFileSync(process.env.OUT || '/tmp/dial.json', JSON.stringify(out, null, 1));
  console.log('ERRS', errs.slice(0,3));
  await b.close();
})();

const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width:390, height:844, isMobile:true, hasTouch:true });
  const navs = []; p.on('framenavigated', f => navs.push(f.url()));
  await p.goto(process.env.URL || 'http://localhost:8310/', { waitUntil:'load' });
  await sleep(1500);
  await p.evaluate(() => {
    const f = document.querySelector('form[data-form="setup"],form[data-form="unlock"]');
    if(!f) return;
    const k = f.dataset.form;
    f.querySelector('input[name="password"]').value = '123456';
    if(k === 'setup') f.querySelector('input[name="password2"]').value = '123456';
    f.requestSubmit();
  });
  await sleep(2000);
  const out = [];
  for(let i = 0; i < 6; i++){
    const line = await p.evaluate(() => {
      currentView = 'settings'; render();
      const el = document.getElementById('swStatus');
      return { sw: el ? String(el.textContent || '').trim() : '', ver: (window.APP_VERSION||{}).cache, latest: (window.APP_LATEST||{}).cache };
    });
    out.push(line);
    if(/أحدث نسخة \(/.test(line.sw) || /فيه تحديث/.test(line.sw)) break;
    await sleep(2500);
  }
  const fchk = await p.evaluate(async () => {
    try{ const r = await fetch('sw.js?check=' + Date.now(), {cache:'no-store'}); const t = await r.text();
      return { ok:r.ok, head:t.slice(0,40) }; }catch(e){ return { err:String(e.message) }; }
  });
  const okLine = out.some(o => /أحدث نسخة|فيه تحديث/.test(o.sw));
  console.log('SWSTATUS ' + (okLine ? 'PASS' : 'FAIL'));
  console.log('SW_PROBE ' + JSON.stringify(out));
  console.log('NAVS ' + JSON.stringify(navs.slice(-3)));
  await b.close();
  process.exit(okLine ? 0 : 1);
})().catch(e => { console.error('CRASH', e); process.exit(2); });

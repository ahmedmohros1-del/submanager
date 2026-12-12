/* إثبات إن التطبيق المثبّت بياخد النسخة الجديدة:
   بنشغّل نسخة A على سيرفر بيتبدّل، بنحمّل التطبيق، بنبدّل لنسخة B،
   بنعمل update من داخل الصفحة، وبنشوف: الشريط ظهر، والصفحة ما اتعملهاش
   reload لوحدها، وبعد الضغط على الزرار النسخة اللي بتشتغل فعلاً بقت B. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const ROOT = process.env.APP_DIR || '/downloads/sm';
const OUT = process.env.OUT || '/tmp/build.json';
const PORT = 8313;

const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.json':'application/json', '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml',
  '.png':'image/png' };

function makeBuild(dir, mark, cache){
  fs.rmSync(dir, { recursive:true, force:true });
  fs.mkdirSync(dir, { recursive:true });
  for(const f of fs.readdirSync(ROOT)){
    if(!/\.(js|html|webmanifest|svg|png)$/.test(f)) continue;
    if(/^app6\.js$|^firebase-config\.js$/.test(f)) continue;
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  }
  fs.appendFileSync(path.join(dir, 'app1.js'), '\nvar BUILD_MARK = "' + mark + '";\n');
  let sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
  sw = sw.replace(/var CACHE = '[^']*';/, "var CACHE = '" + cache + "';");
  const listMatch = sw.match(/var ASSETS = \[([\s\S]*?)\];/);
  if(listMatch){
    const kept = listMatch[1].split(',').map(x => x.trim()).filter(Boolean).filter(entry => {
      const name = entry.replace(/^'\.\//, '').replace(/'$/, '');
      if(name === '') return true;
      return fs.existsSync(path.join(dir, name));
    });
    sw = sw.replace(listMatch[0], 'var ASSETS = [\n  ' + kept.join(',\n  ') + '\n];');
  }
  fs.writeFileSync(path.join(dir, 'sw.js'), sw);
  return dir;
}

(async () => {
  const A = makeBuild('/tmp/buildA', 'A', 'submanager-test-A');
  const B = makeBuild('/tmp/buildB', 'B', 'submanager-test-B');

  let DIR = A;
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost');
    if(u.pathname === '/__switch'){
      DIR = u.searchParams.get('to') === 'B' ? B : A;
      res.writeHead(200, { 'Content-Type':'text/plain' }); res.end('ok'); return;
    }
    let file = u.pathname === '/' ? '/index.html' : u.pathname;
    const full = path.join(DIR, file);
    if(!full.startsWith(DIR) || !fs.existsSync(full)){
      res.writeHead(404); res.end('nf'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream',
      'Cache-Control':'no-cache' });
    res.end(fs.readFileSync(full));
  });
  await new Promise(r => server.listen(PORT, r));

  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok:!!ok, detail: detail === undefined ? '' : String(detail) });

  const browser = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width:390, height:844, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));

  await page.goto('http://localhost:' + PORT + '/', { waitUntil:'load' });
  let controlled = false;
  for(let i = 0; i < 40; i++){
    await sleep(500);
    try{ controlled = await page.evaluate(() => !!navigator.serviceWorker.controller); }catch(e){ controlled = false; }
    if(controlled) break;
  }
  check('the service worker took control of the page', controlled);
  await page.reload({ waitUntil:'load' });
  await sleep(1500);
  const markA = await page.evaluate(() => (typeof BUILD_MARK === 'string' ? BUILD_MARK : ''));
  check('the installed build is A', markA === 'A', markA);

  /* نفتح الإعدادات ونسأل النسخة اللي شغالة */
  await page.evaluate(() => {
    const f = document.querySelector('form[data-form="setup"],form[data-form="unlock"]');
    if(f){
      const k = f.dataset.form;
      f.querySelector('input[name="password"]').value = '123456';
      if(k === 'setup') f.querySelector('input[name="password2"]').value = '123456';
      f.requestSubmit();
    }
  });
  await sleep(2400);
  const versionA = await page.evaluate(async () => {
    goto('settings');
    await new Promise(r => setTimeout(r, 500));
    const el = document.getElementById('appVersion');
    return el ? el.innerText.trim() : '';
  });
  check('settings shows the running build version', /submanager-test-A/.test(versionA), versionA);

  /* نبدّل السيرفر لنسخة B ونسأل عن تحديث */
  await page.evaluate(() => {
    sessionStorage.__barShown = '';
    new MutationObserver(() => {
      const b = document.getElementById('updateBar');
      if(b && !b.classList.contains('hidden')) sessionStorage.__barShown = '1';
    }).observe(document.body, { attributes:true, subtree:true, attributeFilter:['class'] });
  });
  await fetch('http://localhost:' + PORT + '/__switch?to=B');
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
  let barShown = false;
  for(let i = 0; i < 40; i++){
    await sleep(500);
    barShown = await page.evaluate(() => sessionStorage.__barShown === '1');
    if(barShown) break;
  }
  check('the update bar appeared when a new build was found', barShown);
  const stillA = await page.evaluate(() => (typeof BUILD_MARK === 'string' ? BUILD_MARK : ''));
  check('the app did not reload under the user on its own', stillA === 'A', stillA);
  const barText = await page.evaluate(() => {
    const b = document.getElementById('updateBar');
    return b ? b.innerText.replace(/\s+/g, ' ').trim() : '';
  });
  check('the bar says a new version is ready and offers the button', /نسخة جديدة/.test(barText) && /اقفل وافتح/.test(barText), barText);

  /* الضغط على الزرار بينزّل النسخة الجديدة */
  await page.evaluate(() => document.getElementById('updateBtn').click());
  await sleep(2500);
  const markB = await page.evaluate(() => (typeof BUILD_MARK === 'string' ? BUILD_MARK : ''));
  check('after the button the new build is the one running', markB === 'B', markB);
  await page.evaluate(() => {
    const f = document.querySelector('form[data-form="unlock"],form[data-form="setup"]');
    if(!f) return;
    f.querySelector('input[name="password"]').value = '123456';
    f.requestSubmit();
  });
  await sleep(2400);
  const versionB = await page.evaluate(async () => {
    if(typeof state === 'undefined' || !state) return 'no-state';
    goto('settings');
    await new Promise(r => setTimeout(r, 600));
    const el = document.getElementById('appVersion');
    return el ? el.innerText.trim() : '';
  });
  check('settings now reports the new build version', /submanager-test-B/.test(versionB), versionB);
  check('the data is still there after the update', await page.evaluate(() => !!(typeof state !== 'undefined' && state && state.settings)));

  await page.screenshot({ path: (process.env.SHOTS || '/tmp/shots') + '/build-update.png' });

  const pass = results.filter(r => r.ok).length, fail = results.length - pass;
  console.log('BUILD ' + pass + '/' + results.length + ' PASS ' + pass + ' FAIL ' + fail);
  results.filter(r => !r.ok).forEach(r => console.log('FAIL | ' + r.name + ' | ' + r.detail));
  console.log('VERSION_A ' + versionA + ' | VERSION_B ' + versionB);
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  fs.writeFileSync(OUT, JSON.stringify({ results, versionA, versionB, errors:errs }, null, 2));
  await browser.close(); server.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('RUNNER CRASH', e); process.exit(2); });

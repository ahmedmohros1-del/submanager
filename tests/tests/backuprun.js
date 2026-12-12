/* نسخة احتياطية: تصدير من جهاز، وفتحها على جهاز جديد، وصيغة قديمة
   (سجل الخزنة لوحده من غير الغلاف)، وملفات تالفة أو مش نسخة أصلاً.
   كل رفض لازم يقول رسالة واضحة ويسيب البيانات اللي على الجهاز زي ما هي. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.OUT || '/tmp/backup.json';
const DL = process.env.DL || '/tmp/dl';
const PASSWORD = '123456';

(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 360, height: 780, isMobile:true, hasTouch:true });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  fs.rmSync(DL, { recursive:true, force:true }); fs.mkdirSync(DL, { recursive:true });
  const client = await p.createCDPSession();
  await client.send('Browser.setDownloadBehavior', { behavior:'allow', downloadPath: DL });

  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail: detail === undefined ? '' : String(detail) });

  async function login(pw){
    const kind = await p.evaluate((pw) => {
      const f = document.querySelector('form[data-form="setup"],form[data-form="unlock"]');
      if(!f) return '';
      const k = f.dataset.form;
      f.querySelector('input[name="password"]').value = pw;
      if(k === 'setup') f.querySelector('input[name="password2"]').value = pw;
      f.requestSubmit();
      return k;
    }, pw);
    await sleep(2600);
    return kind;
  }
  async function importFile(filePath){
    const input = await p.$('#importFile');
    if(!input) return 'no-input';
    await input.uploadFile(filePath);
    await sleep(1200);
    return 'ok';
  }
  async function toastText(){
    return p.evaluate(() => { const t = document.querySelector('#toast'); return t ? String(t.textContent || '') : ''; });
  }
  async function confirmImport(){
    const clicked = await p.evaluate(() => {
      const btn = document.querySelector('[data-action="confirm-ok"]');
      if(!btn) return false;
      btn.click(); return true;
    });
    await sleep(1500);
    return clicked;
  }
  async function freshDevice(){
    /* جهاز جديد: امسح التخزين وابدأ من الصفر بكلمة مرور تانية */
    await p.evaluate(() => new Promise(res => {
      const req = indexedDB.deleteDatabase('submanager-db');
      req.onsuccess = req.onerror = req.onblocked = () => res(1);
    }));
    await p.reload({ waitUntil:'load' });
    await sleep(1600);
    const kind = await login('999999');
    return kind;
  }

  await p.goto(process.env.URL, { waitUntil:'load' }); await sleep(1400);
  await login(PASSWORD);
  await p.evaluate(fs.readFileSync(__dirname + '/seed.js','utf8'));
  await p.evaluate(() => window.__seed());
  const seeded = await p.evaluate(() => ({
    customers: state.customers.length, subs: state.subscriptions.length,
    sales: state.sales.length, expenses: state.expenses.length,
    name: state.customers[0].name }));

  /* ---------- 1) تصدير النسخة من الشاشة ---------- */
  await p.evaluate(() => { goto('settings'); });
  await sleep(500);
  await p.evaluate(() => { const b = document.querySelector('[data-action="export-backup"]'); if(b) b.click(); });
  let files = [];
  for(let i = 0; i < 20; i++){
    await sleep(300);
    files = fs.readdirSync(DL).filter(f => /\.json$/.test(f));
    if(files.length) break;
  }
  check('export: a backup file was downloaded', files.length > 0, files.join(','));
  let backup = null;
  if(files.length){
    const raw = fs.readFileSync(path.join(DL, files[0]), 'utf8');
    try{ backup = JSON.parse(raw); }catch(e){ backup = null; }
  }
  check('export: the file is valid JSON', !!backup);
  check('export: it is marked as a SubManager encrypted backup',
    !!backup && backup.app === 'SubManager' && backup.type === 'encrypted-backup',
    backup ? backup.app + '/' + backup.type + '/v' + backup.version : '-');
  check('export: it carries an encrypted vault, not plain data',
    !!backup && !!backup.vault && !!backup.vault.data && !JSON.stringify(backup).includes(seeded.name),
    backup && backup.vault ? Object.keys(backup.vault).join(',') : '-');

  /* ---------- 2) جهاز جديد: استيراد النسخة واسترجاع البيانات ---------- */
  const freshKind = await freshDevice();
  check('import: a new device starts at the setup screen', freshKind === 'setup', freshKind);
  await p.evaluate(fs.readFileSync(__dirname + '/seed.js','utf8')); // __seed موجودة كتعريف بس، مش بنشغلها
  await importFile(path.join(DL, files[0]));
  const t1 = await toastText();
  const confirmed = await confirmImport();
  check('import: current format asks for confirmation', confirmed, t1);
  await sleep(1200);
  await login(PASSWORD);
  const restored = await p.evaluate(() => ({
    customers: state.customers.length, subs: state.subscriptions.length,
    sales: state.sales.length, expenses: state.expenses.length, name: state.customers[0].name }));
  check('import: customers restored', restored.customers === seeded.customers, restored.customers + '/' + seeded.customers);
  check('import: subscriptions restored', restored.subs === seeded.subs, restored.subs + '/' + seeded.subs);
  check('import: sales restored', restored.sales === seeded.sales, restored.sales + '/' + seeded.sales);
  check('import: expenses restored', restored.expenses === seeded.expenses, restored.expenses + '/' + seeded.expenses);
  check('import: customer names restored', restored.name === seeded.name, restored.name);

  /* ---------- 3) صيغة قديمة: سجل الخزنة لوحده من غير الغلاف ---------- */
  const barePath = path.join(DL, 'old-format-backup.json');
  fs.writeFileSync(barePath, JSON.stringify(backup.vault, null, 2));
  const beforeOld = await p.evaluate(() => state.customers.length);
  await importFile(barePath);
  const t2 = await toastText();
  const confirmedOld = await confirmImport();
  check('import: old format (vault record only) is accepted', confirmedOld, t2);
  await sleep(1200);
  await login(PASSWORD);
  const afterOld = await p.evaluate(() => ({ n: state.customers.length, name: state.customers[0].name }));
  check('import: old format restores the same data', afterOld.n === beforeOld && afterOld.name === seeded.name,
    afterOld.n + ' ' + afterOld.name);

  /* ---------- 4) ملف تالف: نفس الغلاف بس البيانات جواها خربانة ---------- */
  const brokenVault = JSON.parse(JSON.stringify(backup));
  brokenVault.vault.data = brokenVault.vault.data.slice(0, 8);
  const brokenPath = path.join(DL, 'corrupted-backup.json');
  fs.writeFileSync(brokenPath, JSON.stringify(brokenVault, null, 2));
  const beforeBroken = await p.evaluate(() => JSON.stringify(state.customers.map(c => c.name)));
  await importFile(brokenPath);
  const t3 = await toastText();
  check('corrupted: rejected with a clear Arabic message',
    /مش نسخة احتياطية سليمة|مش نسخة احتياطية/.test(t3), t3);
  const stillThere = await p.evaluate(() => JSON.stringify(state.customers.map(c => c.name)));
  check('corrupted: current data untouched', stillThere === beforeBroken, stillThere);

  /* ---------- 5) ملف مش نسخة احتياطية أصلاً ---------- */
  const notBackup = path.join(DL, 'not-a-backup.json');
  fs.writeFileSync(notBackup, JSON.stringify({ hello:'world', rows:[1,2,3] }));
  await importFile(notBackup);
  const t4 = await toastText();
  check('not a backup: rejected with a clear message', /مش نسخة احتياطية/.test(t4), t4);

  /* ---------- 6) نص مش JSON ---------- */
  const garbage = path.join(DL, 'garbage.json');
  fs.writeFileSync(garbage, 'this is not json at all {{{');
  await importFile(garbage);
  const t5 = await toastText();
  check('garbage file: rejected with a clear message', /مش نسخة احتياطية/.test(t5), t5);

  /* ---------- 7) نسخة من تطبيق تاني ---------- */
  const otherApp = path.join(DL, 'other-app.json');
  fs.writeFileSync(otherApp, JSON.stringify({ app:'SomeOtherApp', type:'encrypted-backup', vault: backup.vault }));
  await importFile(otherApp);
  const t6 = await toastText();
  check('other app backup: rejected with a clear message', /SubManager/.test(t6) && /مش/.test(t6), t6);

  const stillOk = await p.evaluate(() => ({ n: state.customers.length, name: state.customers[0].name }));
  check('after all rejections: data still intact', stillOk.n === seeded.customers && stillOk.name === seeded.name,
    stillOk.n + ' ' + stillOk.name);

  const pass = results.filter(r => r.ok).length;
  console.log('BACKUP RUN', pass + '/' + results.length, 'PASS', pass, 'FAIL', results.length - pass);
  results.filter(r => !r.ok).forEach(r => console.log('FAIL |', r.name, '|', r.detail));
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
  console.log('ERRS', errs.slice(0, 4));
  await b.close();
})();

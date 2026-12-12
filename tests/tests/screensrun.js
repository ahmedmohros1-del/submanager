/* كل شاشة على 360 بكسل، فاضية ومليانة، والربح على الشاشة لازم يطابق
   الربح اللي البوت بيقوله — مقارنة بالأرقام نفسها. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.OUT || '/tmp/screens.json';
const SHOTS = process.env.SHOTS || '/tmp/shots';
const VIEWS = ['home','accounts','customers','finance','settings'];

(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 360, height: 780, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  fs.rmSync(SHOTS, { recursive:true, force:true }); fs.mkdirSync(SHOTS, { recursive:true });
  const DLDIR = SHOTS + '/downloads';
  fs.mkdirSync(DLDIR, { recursive:true });
  const cdp = await p.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior:'allow', downloadPath: DLDIR });

  await p.goto(process.env.URL, { waitUntil:'load' }); await sleep(1400);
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

  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail: detail === undefined ? '' : String(detail) });

  async function measure(view){
    await p.evaluate((v) => goto(v), view);
    await sleep(450);
    return p.evaluate(() => {
      const doc = document.documentElement;
      const over = doc.scrollWidth - doc.clientWidth;
      const wide = [];
      document.querySelectorAll('body *').forEach(el => {
        const r = el.getBoundingClientRect();
        if(r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1)) {
          const cls = (el.className && String(el.className).slice(0, 24)) || el.tagName;
          if(wide.length < 4) wide.push(cls + ':' + Math.round(r.left) + '→' + Math.round(r.right));
        }
      });
      const txt = document.body.innerText;
      return { over, wide, bad: /undefined|NaN|\[object Object\]/.test(txt),
        len: txt.length, rtl: getComputedStyle(document.body).direction };
    });
  }

  /* ---------- مليانة ---------- */
  await p.evaluate(() => window.__seed());
  for(const v of VIEWS){
    const m = await measure(v);
    check('populated 360 ' + v + ': no sideways scroll', m.over <= 0, 'overflow ' + m.over + 'px');
    check('populated 360 ' + v + ': nothing sticks out', m.wide.length === 0, m.wide.join(' | '));
    check('populated 360 ' + v + ': no undefined/NaN on screen', !m.bad);
    check('populated 360 ' + v + ': RTL', m.rtl === 'rtl', m.rtl);
    await p.screenshot({ path: SHOTS + '/populated-' + v + '.png', fullPage:true });
  }

  /* ---------- فاضية ---------- */
  await p.evaluate(async () => {
    state.customers = []; state.accounts = []; state.subscriptions = [];
    state.sales = []; state.expenses = []; state.platforms = [];
    aiPendingAdd = null; aiPendingPay = null;
    await persist(); render();
  });
  for(const v of VIEWS){
    const m = await measure(v);
    check('empty 360 ' + v + ': no sideways scroll', m.over <= 0, 'overflow ' + m.over + 'px');
    check('empty 360 ' + v + ': nothing sticks out', m.wide.length === 0, m.wide.join(' | '));
    check('empty 360 ' + v + ': no undefined/NaN on screen', !m.bad);
    check('empty 360 ' + v + ': has a message instead of a blank screen', m.len > 40, m.len);
    await p.screenshot({ path: SHOTS + '/empty-' + v + '.png', fullPage:true });
  }

  /* ---------- الربح: الشاشة ضد إجابة البوت ---------- */
  await p.evaluate(() => window.__seed());
  await p.evaluate(() => goto('finance'));
  await sleep(500);
  const screen = await p.evaluate(() => {
    const out = {};
    document.querySelectorAll('.count-box').forEach(box => {
      const lbl = box.querySelector('.lbl'), num = box.querySelector('.num');
      if(lbl && num) out[lbl.textContent.trim()] = num.textContent.trim();
    });
    return out;
  });
  const numOf = s => {
    const m = String(s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/);
    return m ? Number(m[0]) : null;
  };
  const sProfit = numOf(screen['الربح']);
  const sSales = numOf(screen['المبيعات']);
  const sExp = numOf(screen['المصروفات']);
  const sCost = numOf(screen['تكلفة الاشتراكات']);
  check('finance: the تكلفة الاشتراكات line is on the screen', sCost !== null, screen['تكلفة الاشتراكات']);
  check('finance: screen arithmetic holds', Math.abs((sSales - sExp - sCost) - sProfit) < 0.01,
    sSales + ' - ' + sExp + ' - ' + sCost + ' = ' + (sSales - sExp - sCost) + ' vs ' + sProfit);

  async function ask(text){
    return p.evaluate(async (t) => {
      chatMessages.length = 0;
      sendChat(t);
      for(let i = 0; i < 40; i++){
        await new Promise(r => setTimeout(r, 250));
        const last = chatMessages.filter(m => m.who === 'bot' && !m.thinking).pop();
        if(last && !chatMessages.some(m => m.thinking)) return String(last.text || '');
      }
      return '(timeout)';
    }, text);
  }
  const nums = s => String(s || '').replace(/,/g, '').match(/\d+(\.\d+)?/g) || [];
  const a1 = await ask('الربح كام الشهر ده');
  check('assistant profit answer contains the same number as the screen',
    nums(a1).map(Number).indexOf(sProfit) >= 0, sProfit + ' | ' + a1.replace(/\n/g, ' ').slice(0, 100));
  const a2 = await ask('انا كسبان ولا خسران');
  check('assistant "am I winning" answer contains the same profit',
    nums(a2).map(Number).indexOf(sProfit) >= 0, sProfit + ' | ' + a2.replace(/\n/g, ' ').slice(0, 100));
  const a3 = await ask('تكلفة الاشتراكات كام');
  check('assistant subscription-cost answer matches the screen',
    nums(a3).map(Number).indexOf(sCost) >= 0, sCost + ' | ' + a3.replace(/\n/g, ' ').slice(0, 100));

  /* ---------- قاعدة تكلفة الاشتراكات: فلوس خارجة حقيقية ---------- */
  async function costScenario(acctCost, subsCount, withStandalone, label, expected){
    const box = await p.evaluate(async (acctCost, subsCount, withStandalone) => {
      const t = todayStr();
      state.customers = [{ id:'c1', name:'خالد', phone:'', notes:'' }];
      state.platforms = [
        { id:'p1', name:'Netflix', active:true, plans:[{ id:'pl1', name:'شهري', durValue:1, durUnit:'months', price:400, cost:100, seats:null }] },
        { id:'p2', name:'Spotify', active:true, plans:[{ id:'pl2', name:'شهري', durValue:1, durUnit:'months', price:100, cost:40, seats:null }] }
      ];
      state.accounts = [{ id:'a1', platformId:'p1', platformName:'Netflix', name:'حساب رئيسي',
        email:'', start:addDays(t,-10), end:addDays(t,20), seats:4,
        renewalCost:acctCost, notes:'', status:'active', createdAt:new Date().toISOString() }];
      state.subscriptions = [];
      for(let i = 0; i < subsCount; i++){
        state.subscriptions.push({ id:'s'+i, customerId:'c1', platformId:'p1', planId:'pl1',
          planName:'شهري', start:addDays(t,-3), end:addDays(t,27), price:400, cost:100,
          paid:400, status:'active', accountId:'a1', notes:'', history:[] });
      }
      if(withStandalone){
        state.subscriptions.push({ id:'sx', customerId:'c1', platformId:'p2', planId:'pl2',
          planName:'شهري', start:addDays(t,-3), end:addDays(t,27), price:100, cost:40,
          paid:100, status:'active', accountId:null, notes:'', history:[] });
      }
      state.sales = [{ id:'x1', date:addDays(t,-1), customerName:'خالد', service:'Netflix شهري', amount:2000, paid:2000, notes:'' }];
      state.expenses = [];
      await persist(); render(); goto('finance');
      await new Promise(r => setTimeout(r, 400));
      const out = {};
      document.querySelectorAll('.count-box').forEach(b => {
        const l = b.querySelector('.lbl'), n = b.querySelector('.num');
        if(l && n) out[l.textContent.trim()] = n.textContent.trim();
      });
      return { cost:out['تكلفة الاشتراكات'], profit:out['الربح'], text:document.body.innerText };
    }, acctCost, subsCount, withStandalone);
    const cost = numOf(box.cost);
    check('cost rule ' + label + ': screen shows ' + expected, cost === expected, cost);
    const a = await ask('تكلفة الاشتراكات كام');
    check('cost rule ' + label + ': assistant reads the same number',
      nums(a).map(Number).indexOf(cost) >= 0, cost + ' | ' + a.replace(/\n/g, ' ').slice(0, 90));
    return { cost, profit:numOf(box.profit), a, text:box.text };
  }

  const r1 = await costScenario(100, 4, false, 'four subs on one account', 100);
  check('cost rule: four subs on one account is not multiplied', r1.cost === 100, r1.cost);
  const r2 = await costScenario(100, 4, true, 'plus a standalone sub', 140);
  const r3 = await costScenario(0, 4, false, 'account without a renewal cost', 100);
  check('cost rule: fallback is named in the explanation',
    r3.text.indexOf('حساب من غير تكلفة تجديد') >= 0, r3.text.replace(/\n/g, ' ').slice(0, 160));
  check('cost rule: the line explains the rule',
    r3.text.indexOf('تجديد الحسابات الرئيسية مرة واحدة') >= 0, '');

  /* ---------- تذكير النسخة الاحتياطية ---------- */
  async function homeReminder(setup){
    return p.evaluate(async (setup) => {
      if(setup.never){ state.settings.lastBackupAt = ""; }
      else if(setup.daysAgo != null){ state.settings.lastBackupAt = addDays(todayStr(), -setup.daysAgo); }
      if(setup.dismissedToday){ state.settings.backupDismissedOn = todayStr(); }
      if(setup.dismissedYesterday){ state.settings.backupDismissedOn = addDays(todayStr(), -1); }
      if(setup.clearDismiss) state.settings.backupDismissedOn = "";
      await persist(); goto('home');
      await new Promise(r => setTimeout(r, 300));
      const txt = document.body.innerText;
      const hasCard = txt.indexOf('نسخة احتياطية') >= 0 &&
        (txt.indexOf('لسه معملتش نسخة احتياطية') >= 0 || /بقالك \d+ يوم من غير نسخة/.test(txt));
      return { hasCard, txt, lastBackup: state.settings.lastBackupAt,
        dismissed: state.settings.backupDismissedOn };
    }, setup);
  }

  const rNever = await homeReminder({ never:true, clearDismiss:true });
  check('reminder: appears when no backup was ever made',
    rNever.hasCard && rNever.txt.indexOf('لسه معملتش نسخة احتياطية') >= 0, rNever.txt.slice(0, 80));

  const rOld = await homeReminder({ daysAgo:8, clearDismiss:true });
  check('reminder: appears after 8 days with the day count',
    rOld.hasCard && rOld.txt.indexOf('بقالك 8 يوم') >= 0, rOld.txt.slice(0, 80));

  const rFresh = await homeReminder({ daysAgo:2, clearDismiss:true });
  check('reminder: stays away when the last backup is 2 days old', !rFresh.hasCard);

  /* تصدير حقيقي من الكارت: الكارت يختفي والتاريخ يتسجّل */
  await homeReminder({ daysAgo:8, clearDismiss:true });
  const beforeExport = fs.readdirSync(DLDIR).filter(f => /\.json$/.test(f)).length;
  const exported = await p.evaluate(async () => {
    const btn = Array.prototype.slice.call(document.querySelectorAll('[data-action="export-backup"]'))
      .filter(b => b.offsetParent !== null)[0];
    if(!btn) return { clicked:false };
    btn.click();
    await new Promise(r => setTimeout(r, 1500));
    return { clicked:true, lastBackup: state.settings.lastBackupAt,
      cardGone: document.body.innerText.indexOf('من غير نسخة احتياطية') < 0,
      txt: document.body.innerText.slice(0, 120) };
  });
  let dlFiles = [];
  for(let i = 0; i < 12; i++){
    await sleep(300);
    dlFiles = fs.readdirSync(DLDIR).filter(f => /\.json$/.test(f));
    if(dlFiles.length > beforeExport) break;
  }
  check('reminder: the card button really exports a backup file',
    exported.clicked && dlFiles.length > beforeExport, dlFiles.join(','));
  check('reminder: the export date is recorded', exported.lastBackup === await p.evaluate(() => todayStr()),
    exported.lastBackup);
  check('reminder: the card disappears after a successful export', exported.cardGone);

  const settingsShows = await p.evaluate(async () => {
    goto('settings');
    await new Promise(r => setTimeout(r, 300));
    return document.body.innerText;
  });
  check('reminder: settings shows the last backup date',
    /آخر نسخة احتياطية:/.test(settingsShows) && !/آخر نسخة احتياطية: لسه معملتش نسخة/.test(settingsShows),
    (settingsShows.match(/آخر نسخة احتياطية:[^\n]*/) || [''])[0]);

  /* تأجيل: يختفي النهارده ويرجع بكرة */
  const beforeDismiss = await homeReminder({ daysAgo:10, clearDismiss:true });
  check('reminder: card is back when the backup is 10 days old again', beforeDismiss.hasCard);
  const dismissed = await p.evaluate(async () => {
    const btn = Array.prototype.slice.call(document.querySelectorAll('[data-action="dismiss-backup"]'))
      .filter(b => b.offsetParent !== null)[0];
    if(!btn) return { clicked:false };
    btn.click();
    await new Promise(r => setTimeout(r, 600));
    return { clicked:true, dismissed: state.settings.backupDismissedOn,
      cardGone: document.body.innerText.indexOf('بقالك 10 يوم') < 0 };
  });
  check('reminder: dismissing hides the card for today',
    dismissed.clicked && dismissed.cardGone && dismissed.dismissed === await p.evaluate(() => todayStr()),
    dismissed.dismissed);
  const nextDay = await homeReminder({ daysAgo:10, dismissedYesterday:true });
  check('reminder: it comes back the next day if he still has not backed up', nextDay.hasCard,
    nextDay.txt.slice(0, 80));
  const noNagSameDay = await homeReminder({ daysAgo:10, dismissedToday:true });
  check('reminder: it does not nag twice in the same day', !noNagCard(noNagSameDay), '');
  function noNagCard(r){ return r.hasCard; }

  /* لقطة للكارت على 360 */
  await homeReminder({ daysAgo:9, clearDismiss:true });
  await p.screenshot({ path: SHOTS + '/reminder-home.png', fullPage:true });
  const shotWidth = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('reminder: the card does not push the page sideways at 360px', shotWidth <= 0, shotWidth);

  /* ---------- تنبيه الاشتراكات اللي هتخلص خلال 5 أيام ---------- */
  const expSeed = await p.evaluate(async () => {
    const t = todayStr();
    state.customers = [{ id:'c1', name:'خالد', phone:'', notes:'' },
      { id:'c2', name:'سارة', phone:'', notes:'' },
      { id:'c3', name:'محمود', phone:'', notes:'' },
      { id:'c4', name:'حسن', phone:'', notes:'' },
      { id:'c5', name:'منى', phone:'', notes:'' }];
    state.platforms = [{ id:'p1', name:'Netflix', active:true,
      plans:[{ id:'pl1', name:'شهري', durValue:1, durUnit:'months', price:400, cost:100, seats:null }] }];
    state.accounts = []; state.sales = []; state.expenses = [];
    const mk = (id, cust, days, status) => ({ id:id, customerId:cust, platformId:'p1', planId:'pl1',
      planName:'شهري', start:addDays(t, days - 30), end:addDays(t, days), price:400, cost:100,
      paid:400, status:status || 'active', accountId:null, notes:'', history:[] });
    state.subscriptions = [ mk('s6','c1',6), mk('s5','c2',5), mk('s3','c3',3), mk('s0','c4',0),
      mk('sc','c5',2,'cancelled'), mk('sx','c5',-3) ];
    state.settings.lastBackupAt = t; state.settings.backupDismissedOn = t;
    await persist(); render(); goto('home');
    await new Promise(r => setTimeout(r, 400));
    const txt = document.body.innerText;
    const card = document.querySelector('.alert-card');
    return { txt, cardText: card ? card.innerText : '',
      soon: subsExpiringSoon().map(r => r.customer + ':' + r.days) };
  });
  check('expiry: card lists exactly the 5, 3 and 0 day subscriptions',
    expSeed.soon.join(',') === 'حسن:0,محمود:3,سارة:5', expSeed.soon.join(','));
  check('expiry: the 6 day subscription is not on the card',
    expSeed.cardText.indexOf('خالد') < 0, expSeed.cardText.replace(/\n/g, ' ').slice(0, 120));
  check('expiry: cancelled and already-expired are not on the card',
    expSeed.cardText.indexOf('منى') < 0, '');
  check('expiry: the card shows the day counts',
    expSeed.cardText.indexOf('فاضل 0 يوم') >= 0 && expSeed.cardText.indexOf('فاضل 3 أيام') >= 0 &&
    expSeed.cardText.indexOf('فاضل 5 أيام') >= 0, expSeed.cardText.replace(/\n/g, ' ').slice(0, 160));
  check('expiry: the card shows customer, service and date',
    expSeed.cardText.indexOf('حسن') >= 0 && expSeed.cardText.indexOf('Netflix') >= 0 &&
    expSeed.cardText.indexOf('ديسمبر') >= 0, '');

  const expAnswer = await ask('مين هيخلص قريب');
  check('expiry: the assistant names the same three customers',
    expAnswer.indexOf('حسن') >= 0 && expAnswer.indexOf('محمود') >= 0 &&
    expAnswer.indexOf('سارة') >= 0 && expAnswer.indexOf('خالد') < 0,
    expAnswer.replace(/\n/g, ' ').slice(0, 140));
  check('expiry: the assistant says 5 days, not 7',
    expAnswer.indexOf('5 أيام') >= 0 && expAnswer.indexOf('7 أيام') < 0,
    expAnswer.replace(/\n/g, ' ').slice(0, 60));

  /* تجديد من الكارت: الصف يخرج من الكارت */
  const renewed = await p.evaluate(async () => {
    const btn = Array.prototype.slice.call(document.querySelectorAll('.alert-card [data-action="renew-sub"]'))[0];
    if(!btn) return { clicked:false };
    const subId = btn.getAttribute('data-id');
    btn.click();
    await new Promise(r => setTimeout(r, 500));
    const form = document.querySelector('form[data-form="renew"]');
    if(!form) return { clicked:true, form:false, subId };
    form.requestSubmit();
    await new Promise(r => setTimeout(r, 1400));
    const still = subsExpiringSoon().map(r => r.sub.id);
    return { clicked:true, form:true, subId, still, card: document.body.innerText.slice(0, 200) };
  });
  check('expiry: renew opens from the card and saves', renewed.clicked && renewed.form, JSON.stringify(renewed).slice(0, 120));
  check('expiry: the renewed subscription leaves the card',
    renewed.still && renewed.still.indexOf(renewed.subId) < 0, (renewed.still || []).join(','));

  /* لقطة على 360 */
  await p.evaluate(async () => {
    const t = todayStr();
    state.subscriptions = [
      { id:'a1', customerId:'c2', platformId:'p1', planId:'pl1', planName:'شهري', start:addDays(t,-25), end:addDays(t,5), price:400, cost:100, paid:400, status:'active', accountId:null, notes:'', history:[] },
      { id:'a2', customerId:'c3', platformId:'p1', planId:'pl1', planName:'شهري', start:addDays(t,-27), end:addDays(t,3), price:400, cost:100, paid:400, status:'active', accountId:null, notes:'', history:[] },
      { id:'a3', customerId:'c4', platformId:'p1', planId:'pl1', planName:'شهري', start:addDays(t,-30), end:addDays(t,0), price:400, cost:100, paid:400, status:'active', accountId:null, notes:'', history:[] }
    ];
    await persist(); render(); goto('home');
    await new Promise(r => setTimeout(r, 300));
  });
  await p.screenshot({ path: SHOTS + '/expiry-home.png', fullPage:true });
  const expOverflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('expiry: the card does not push the page sideways at 360px', expOverflow <= 0, expOverflow);

  const pass = results.filter(r => r.ok).length;
  console.log('SCREENS', pass + '/' + results.length, 'PASS', pass, 'FAIL', results.length - pass);
  results.filter(r => !r.ok).forEach(r => console.log('FAIL |', r.name, '|', r.detail));
  console.log('screen:', JSON.stringify(screen));
  fs.writeFileSync(OUT, JSON.stringify({ results, screen, answers:{ profit:a1, winning:a2, cost:a3 } }, null, 1));
  console.log('ERRS', errs.slice(0, 4));
  await b.close();
})();

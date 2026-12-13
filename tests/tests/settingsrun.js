/* مراجعة الإعدادات نقطة بنقطة: كل خانة بتتغير، بتتحفظ، وبتفضل بعد
   إعادة التحميل، وأزرار البوت (المزوّد/المفتاح/الموديل/الحذف) بتشتغل
   فعلاً. الاستخدام: URL=https://... node settingsrun.js */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 900, isMobile: true, hasTouch: true });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  const unlock = async () => {
    await p.evaluate(() => {
      const f = document.querySelector('form[data-form="setup"],form[data-form="unlock"]');
      if (!f) return;
      f.querySelector('input[name="password"]').value = '123456';
      if (f.dataset.form === 'setup') f.querySelector('input[name="password2"]').value = '123456';
      f.requestSubmit();
    });
    await sleep(2600);
  };
  await p.goto(process.env.URL, { waitUntil: 'load', timeout: 60000 }); await sleep(1800);
  await unlock();
  await p.evaluate(async () => {
    state.customers = [{ id: 'c1', name: 'خالد', phone: '01275576643', notes: '' }];
    state.platforms = [{ id: 'p1', name: 'Netflix', active: true, plans: [{ id: 'pl1', name: 'شهري', durValue: 1, durUnit: 'months', price: 400, cost: 60, seats: 4 }] }];
    state.accounts = []; state.subscriptions = []; state.sales = []; state.expenses = []; state.cases = [];
    await persist(); goto('settings');
  });
  await sleep(900);
  const R = [];
  const check = (id, ok, detail) => R.push({ id, ok: !!ok, detail: String(detail || '').slice(0, 260) });

  /* S1: كل الحقول الأساسية موجودة */
  const fields = await p.evaluate(() => {
    const f = document.querySelector('form[data-form="settings"]');
    const a = document.querySelector('form[data-form="ai-settings"]');
    return { lock: !!document.getElementById('setLock'), country: !!document.getElementById('setCountry'),
      provider: !!document.getElementById('aiProviderInput'), key: !!document.getElementById('aiKeyInput'),
      model: !!document.getElementById('aiModelInput'), groqKey: !!document.getElementById('groqKeyInput'),
      groqModel: !!document.getElementById('groqFastModelInput'),
      hasSettingsForm: !!f, hasAiForm: !!a };
  });
  check('S1 fields', fields.lock && fields.country && fields.provider && fields.key && fields.model && fields.groqKey && fields.groqModel, JSON.stringify(fields));

  /* S2: القفل التلقائي وكود الدولة بيتحفظوا ويفضلوا بعد إعادة التحميل */
  const saved = await p.evaluate(async () => {
    const f = document.querySelector('form[data-form="settings"]');
    f.querySelector('select[name="autoLockMinutes"]').value = '15';
    f.querySelector('input[name="countryCode"]').value = '966';
    f.requestSubmit();
    await new Promise(r => setTimeout(r, 700));
    return { lock: state.settings.autoLockMinutes, country: state.settings.countryCode };
  });
  await p.reload({ waitUntil: 'load' }); await sleep(1900); await unlock();
  const afterReload = await p.evaluate(async () => { goto('settings'); await new Promise(r => setTimeout(r, 400));
    return { lock: state.settings.autoLockMinutes, country: state.settings.countryCode,
      lockSel: (document.getElementById('setLock') || {}).value,
      countryInp: (document.getElementById('setCountry') || {}).value }; });
  check('S2 lock+country persist', saved.lock === 15 && afterReload.lock === 15 && afterReload.country === '966' && afterReload.lockSel === '15' && afterReload.countryInp === '966', JSON.stringify({ saved, afterReload }));

  /* S3: مزوّد البوت والمفاتيح بيتحفظوا، والخانة بتتقنّع بعد الحفظ */
  const aiSaved = await p.evaluate(async () => {
    const f = document.querySelector('form[data-form="ai-settings"]');
    f.querySelector('select[name="aiProvider"]').value = 'groq';
    f.querySelector('input[name="aiApiKey"]').value = 'GEMINI-TEST-123';
    f.querySelector('input[name="aiModel"]').value = 'gemini-test-model';
    f.querySelector('input[name="groqApiKey"]').value = 'GROQ-TEST-456';
    f.querySelector('input[name="groqFastModel"]').value = 'groq-test-model';
    f.requestSubmit();
    await new Promise(r => setTimeout(r, 800));
    goto('settings'); await new Promise(r => setTimeout(r, 400));
    return { provider: state.settings.aiProvider, gem: state.settings.aiApiKey, groq: state.settings.groqApiKey,
      model: state.settings.aiModel, groqModel: state.settings.groqFastModel,
      keyField: (document.getElementById('aiKeyInput') || {}).value,
      providerSel: (document.getElementById('aiProviderInput') || {}).value,
      badge: (document.body.innerText.match(/محفوظ/g) || []).length };
  });
  check('S3 ai settings persist', aiSaved.provider === 'groq' && aiSaved.gem === 'GEMINI-TEST-123' && aiSaved.groq === 'GROQ-TEST-456' && aiSaved.providerSel === 'groq' && aiSaved.keyField === '' && aiSaved.badge >= 1, JSON.stringify(aiSaved));

  /* S4: حذف مفتاح واحد مبيأثرش على التاني */
  const delGem = await p.evaluate(async () => {
    const btn = [...document.querySelectorAll('button[data-action="delete-ai-key"]')].filter(x => x.getAttribute('data-provider') === 'gemini')[0];
    if (!btn) return { err: 'no button' };
    btn.click();
    await new Promise(r => setTimeout(r, 500));
    const okBtn = document.querySelector('[data-action="confirm-ok"]') ||
      [...document.querySelectorAll('button')].filter(x => /^(احذف|حذف|أكد|تمام)$/.test(x.textContent.trim()))[0];
    if (okBtn) { okBtn.click(); await new Promise(r => setTimeout(r, 800)); }
    return { gem: state.settings.aiApiKey, groq: state.settings.groqApiKey, confirmShown: !!okBtn };
  });
  check('S4 delete one key', !delGem.err && delGem.gem === '' && delGem.groq === 'GROQ-TEST-456', JSON.stringify(delGem));

  /* S5: نسخة التطبيق الشغالة معروضة */
  const ver = await p.evaluate(async () => {
    await new Promise(r => setTimeout(r, 1200));
    const t = document.body.innerText;
    const m = t.match(/submanager-\d+/);
    return { shown: m ? m[0] : '', text: (t.match(/نسخة التطبيق[^\n]*/) || [''])[0] };
  });
  check('S5 running version shown', !!ver.shown, JSON.stringify(ver));

  /* S6: تحرير باقة بيوصل للاشتراك اللي عليها */
  const planEdit = await p.evaluate(async () => {
    state.subscriptions = [{ id: 's1', customerId: 'c1', platformId: 'p1', planId: 'pl1', planName: 'شهري', start: todayStr(), end: addDays(todayStr(), 30), price: 400, cost: 60, paid: 0, status: 'active', accountId: null, notes: '', history: [] }];
    await persist(); goto('settings'); await new Promise(r => setTimeout(r, 500));
    const btn = [...document.querySelectorAll('button')].filter(x => /تعديل/.test(x.textContent))[0];
    if (!btn) return { err: 'no edit button' };
    btn.click(); await new Promise(r => setTimeout(r, 600));
    const form = document.querySelector('form[data-form="plan"]') || document.querySelector('#modal form');
    if (!form) return { err: 'no plan form', html: (document.querySelector('#modal') || {}).innerHTML ? 'modal' : 'none' };
    const costIn = form.querySelector('input[name="cost"]');
    const priceIn = form.querySelector('input[name="price"]');
    if (!costIn) return { err: 'no cost field' };
    costIn.value = '99';
    if (priceIn) priceIn.value = '450';
    form.requestSubmit();
    await new Promise(r => setTimeout(r, 900));
    const sub = state.subscriptions[0];
    return { cost: sub.cost, price: sub.price, planCost: state.platforms[0].plans[0].cost };
  });
  check('S6 plan edit reaches subscription', !planEdit.err && planEdit.cost === 99 && planEdit.price === 400, JSON.stringify(planEdit));

  /* S7: مفيش أخطاء صفحة ولا NaN/undefined على شاشة الإعدادات */
  const junk = await p.evaluate(() => {
    const t = document.body.innerText;
    return { nan: /NaN|undefined|null جنيه/.test(t), len: t.length };
  });
  check('S7 clean settings screen', !junk.nan && junk.len > 200 && !errs.length, JSON.stringify({ junk, errs: errs.slice(0, 3) }));

  /* S8: من غير أي مفتاح: مفيش شارة «محفوظ»، والحذف بيقول مفيش مفتاح */
  const noKey = await p.evaluate(async () => {
    state.settings.aiApiKey = ''; state.settings.groqApiKey = '';
    await persist(); goto('settings'); await new Promise(r => setTimeout(r, 500));
    const badges = document.querySelectorAll('form[data-form="ai-settings"] .badge-green').length;
    const btn = [...document.querySelectorAll('button[data-action="delete-ai-key"]')].filter(x => x.getAttribute('data-provider') === 'groq')[0];
    if (btn) btn.click();
    await new Promise(r => setTimeout(r, 400));
    const toastText = (document.getElementById('toast') || {}).textContent || '';
    return { badges, toastText, keys: state.settings.aiApiKey + '|' + state.settings.groqApiKey };
  });
  check('S8 no key state', noKey.badges === 0 && /مفيش مفتاح/.test(noKey.toastText) && noKey.keys === '|', JSON.stringify(noKey));

  /* S9: اسم طويل جداً مبيبوّظش شاشة الإعدادات */
  const longName = await p.evaluate(async () => {
    state.platforms = [{ id: 'p1', name: 'X'.repeat(180), active: true, plans: [{ id: 'pl1', name: 'شهري', durValue: 1, durUnit: 'months', price: 400, cost: 60, seats: 4 }] }];
    await persist(); goto('settings'); await new Promise(r => setTimeout(r, 500));
    const t = document.body.innerText;
    return { nan: /NaN|undefined/.test(t), overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2 };
  });
  check('S9 long names', !longName.nan && !longName.overflow, JSON.stringify(longName));

  /* S10: 320px على الإعدادات */
  await p.setViewport({ width: 320, height: 720, isMobile: true, hasTouch: true });
  await p.evaluate(async () => { state.platforms = [{ id: 'p1', name: 'Netflix', active: true, plans: [{ id: 'pl1', name: 'شهري', durValue: 1, durUnit: 'months', price: 400, cost: 60, seats: 4 }] }]; await persist(); goto('settings'); });
  await sleep(700);
  const narrow = await p.evaluate(() => ({
    scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth,
    wide: [...document.querySelectorAll('#view *')].filter(el => el.getBoundingClientRect().right > window.innerWidth + 2).length
  }));
  check('S10 settings at 320px', narrow.scroll <= narrow.client + 2 && narrow.wide === 0, JSON.stringify(narrow));

  const pass = R.filter(r => r.ok).length;
  console.log('SETTINGS', R.length, 'PASS', pass, 'FAIL', R.length - pass);
  R.forEach(r => console.log(r.ok ? 'OK  ' : 'FAIL', r.id, '|', r.detail));
  await b.close();
})().catch(e => { console.log('RUNNER ERROR', e.message); process.exit(1); });

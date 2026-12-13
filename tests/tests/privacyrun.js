/* فحص الخصوصية: التصدير منظّف، واللي بيروح للمزوّد من غير بيانات تواصل.
   الاستخدام: URL=https://... node privacyrun.js */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const PHONE = '01275576643';
const NAME = 'خالد';
const NOTE = 'ملاحظة سرية للعميل';
const EMAIL = 'khaled.secret@example.com';

(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(process.env.URL, { waitUntil: 'load', timeout: 60000 }); await sleep(1800);
  await p.evaluate(() => {
    const f = document.querySelector('form[data-form="setup"],form[data-form="unlock"]');
    if(!f) return;
    f.querySelector('input[name="password"]').value = '123456';
    if(f.dataset.form === 'setup') f.querySelector('input[name="password2"]').value = '123456';
    f.requestSubmit();
  });
  await sleep(2600);

  await p.evaluate(async (cfg) => {
    const t = todayStr();
    state.customers = [
      { id:'c1', name:cfg.name, phone:cfg.phone, notes:cfg.note },
      { id:'c2', name:'سارة', phone:'01000000000', notes:'' }
    ];
    state.platforms = [{ id:'p1', name:'Netflix', active:true,
      plans:[{ id:'pl1', name:'شهري', durValue:1, durUnit:'months', price:400, cost:60, seats:4 }] }];
    state.accounts = [{ id:'a1', platformId:'p1', platformName:'Netflix', name:'حساب رئيسي',
      email:cfg.email, start:addDays(t,-10), end:addDays(t,20), seats:4, renewalCost:100,
      notes:cfg.note, status:'active', createdAt:new Date().toISOString() }];
    state.subscriptions = [{ id:'s1', customerId:'c1', platformId:'p1', planId:'pl1', planName:'شهري',
      start:t, end:addDays(t,30), price:400, cost:60, paid:100, status:'active', accountId:'a1',
      notes:cfg.note, history:[] }];
    state.sales = [{ id:'x1', date:t, customerName:cfg.name, service:'شاهد شهري',
      amount:1000, paid:400, notes:cfg.note }];
    state.expenses = [{ id:'e1', title:'إعلانات', category:'تسويق', date:t, amount:100, notes:cfg.note }];
    state.cases = [];
    state.settings.aiProvider = 'gemini'; state.settings.aiApiKey = 'test-key';
    aiPendingAdd = null; aiPendingPay = null;
    if(typeof chatCtx !== 'undefined') chatCtx = {};
    chatMessages.length = 0;
    await persist(); render();
    /* حالات فيها بيانات حقيقية، زي اللي بتتسجل فعلاً */
    caseLogAdd('clarify', { message:'خالد رقمه ' + cfg.phone + ' عايز يشترك',
      reply:'اشتراك إيه وبكام؟', card:null, source:'local' });
    caseLogAdd('cancel', { message:'سجل بيع لخالد ٧٥٠ شاهد',
      reply:'أسجل البيع ده؟ العميل: خالد — المبلغ: 750',
      card:{ type:'add_sale', state:'cancelled', summary:'العميل: خالد — 750 جنيه',
        action:{ type:'add_sale', customer:'خالد', amount:750, phone:cfg.phone } } });
    caseLogAdd('clarify', { message:'دفعت ٣٠٠ نت', reply:'المصروف بكام؟', card:null, source:'local' });
  }, { phone:PHONE, name:NAME, note:NOTE, email:EMAIL });

  const results = [];
  const check = (name, ok, detail) => { results.push({ name, ok, detail }); };

  /* 1) التصدير */
  const exp = await p.evaluate(() => {
    let captured = null;
    const orig = window.downloadFile;
    window.downloadFile = function(content, filename, type){ captured = { content, filename, type }; };
    try{ exportCases(); } finally { window.downloadFile = orig; }
    return captured;
  });
  const raw = exp && exp.content ? exp.content : '';
  let parsed = null;
  try{ parsed = JSON.parse(raw); }catch(e){ parsed = null; }
  check('export produced a file', !!raw && exp.filename.indexOf('.json') > 0, exp && exp.filename);
  check('export has no phone number', raw.indexOf(PHONE) < 0, 'looking for ' + PHONE);
  check('export has no real customer name', raw.indexOf(NAME) < 0, 'looking for ' + NAME);
  check('export has no secret note', raw.indexOf(NOTE) < 0, '');
  check('export has no raw card payload', raw.indexOf('"action"') < 0, '');
  check('export marks itself redacted', !!(parsed && parsed.redacted === true), parsed && parsed.version);
  check('export keeps the cases', !!(parsed && parsed.count === 3 && parsed.cases.length === 3),
    parsed && parsed.count);
  check('export uses a pseudonym', raw.indexOf('عميل 1') >= 0, '');

  /* 2) اللي بيروح للمزوّد */
  const snap = await p.evaluate(() => {
    const s = makeAiSnapshot();
    const req = buildGeminiRequest(null, false, s);
    return { snap: JSON.stringify(s), body: JSON.stringify(req) };
  });
  const body = (snap.body || '') + (snap.snap || '');
  check('provider call has no phone', body.indexOf(PHONE) < 0, '');
  check('provider call has no email', body.indexOf(EMAIL) < 0, '');
  check('provider call has no notes', body.indexOf(NOTE) < 0, '');
  check('provider call still has the name', body.indexOf(NAME) >= 0, '');
  check('provider call still has amounts', /"price"|400|1000/.test(body), '');

  /* 3) تحذير على الزرار */
  const ui = await p.evaluate(() => {
    goto('settings');
    const btn = document.querySelector('[data-action="export-cases"]');
    const card = btn ? btn.closest('.card') : null;
    return { text: btn ? btn.textContent : '', title: btn ? (btn.getAttribute('title') || '') : '',
      cardText: card ? card.innerText : '' };
  });
  check('export button warns about the cleaned file',
    /منظف|منظّف/.test(ui.text + ' ' + ui.title + ' ' + ui.cardText), ui.text);

  const failed = results.filter(r => !r.ok);
  results.forEach(r => console.log((r.ok ? 'OK   ' : 'FAIL ') + r.name + (r.detail ? ' | ' + r.detail : '')));
  console.log('PRIVACY checks', results.length, 'PASS', results.length - failed.length, 'FAIL', failed.length);
  if(errs.length) console.log('ERRS', JSON.stringify(errs.slice(0, 3)));
  await b.close();
  process.exit(failed.length ? 1 : 0);
})();

/* مفتاح سليم بس الحصة خلصت، مقابل مفتاح غلط.
   التطبيق بينده على مزوّد حقيقي، فبنحط رد المزوّد في الصفحة نفسها
   (fetch stub) عشان الحالة تبقى ثابتة ومحتاجة نت. اللي بنختبره هو
   كلام التطبيق للصاحب، وإنه لسه بيجاوب من بياناته. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.OUT || '/tmp/key.json';

(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 360, height: 780, isMobile:true, hasTouch:true });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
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
  await p.evaluate(() => window.__seed());

  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail: detail === undefined ? '' : String(detail) });

  async function setKey(provider, geminiKey, groqKey){
    await p.evaluate(() => goto('settings'));
    await sleep(400);
    await p.evaluate((prov, g, q) => {
      const f = document.querySelector('form[data-form="ai-settings"]');
      f.querySelector('[name="aiProvider"]').value = prov;
      f.querySelector('[name="aiApiKey"]').value = g;
      f.querySelector('[name="groqApiKey"]').value = q;
      f.requestSubmit();
    }, provider, geminiKey, groqKey);
    await sleep(1200);
  }
  async function stubProvider(status, body){
    await p.evaluate((status, body) => {
      window.__realFetch = window.__realFetch || window.fetch.bind(window);
      window.fetch = function(url, opts){
        const u = String((url && url.url) || url || '');
        if(/generativelanguage\.googleapis\.com|api\.groq\.com/.test(u)){
          return Promise.resolve(new Response(JSON.stringify(body),
            { status: status, headers: { 'content-type':'application/json' } }));
        }
        return window.__realFetch(url, opts);
      };
    }, status, body);
  }
  async function clearStub(){
    await p.evaluate(() => { if(window.__realFetch) window.fetch = window.__realFetch; });
  }
  async function ask(text){
    return p.evaluate(async (t) => {
      chatMessages.length = 0;
      sendChat(t);
      for(let i = 0; i < 60; i++){
        await new Promise(r => setTimeout(r, 250));
        const thinking = chatMessages.some(m => m.thinking);
        const last = chatMessages.filter(m => m.who === 'bot' && !m.thinking).pop();
        if(last && !thinking) return String(last.text || '');
      }
      return '(timeout)';
    }, text);
  }

  /* 1) Gemini: مفتاح سليم والحصة خلصت */
  await setKey('gemini', 'GOODKEY-NOQUOTA', '');
  await stubProvider(429, { error: { code:429, status:'RESOURCE_EXHAUSTED',
    message:'You exceeded your current quota, please check your plan and billing details.' } });
  const quota = await ask('كام عميل عندي');
  check('quota: not reported as a wrong key', !/المفتاح مش شغال/.test(quota), quota.slice(0, 80));
  check('quota: says the quota is finished', /حصته خلصت|حص[ةت].*خلص/.test(quota), quota.slice(0, 100));
  check('quota: does not just say "wait a bit"', !/استنى شوية وحاول تاني/.test(quota), quota.slice(0, 100));
  check('quota: still answers the question from local data', /عندك|عميل/.test(quota), quota.slice(-70));

  /* 2) Gemini: مفتاح غلط (regression) */
  await stubProvider(400, { error: { code:400, status:'INVALID_ARGUMENT',
    message:'API key not valid. Please pass a valid API key.' } });
  const bad = await ask('كام عميل عندي');
  check('wrong key: says the key is wrong', /المفتاح مش شغال/.test(bad), bad.slice(0, 80));
  check('wrong key: does not claim the quota is finished', !/حصته خلصت/.test(bad), bad.slice(0, 80));

  /* 3) Groq: مفتاح سليم والحصة خلصت */
  await setKey('groq', '', 'GROQ-NOQUOTA');
  await stubProvider(429, { error: { code:429, type:'rate_limit_exceeded',
    message:'Rate limit reached for requests: you have exceeded your quota.' } });
  const gquota = await ask('كام عميل عندي');
  check('groq quota: not reported as a wrong key', !/مفتاح Groq مش شغال/.test(gquota), gquota.slice(0, 80));
  check('groq quota: says the quota is finished', /حصته خلصت|حص[ةت].*خلص/.test(gquota), gquota.slice(0, 100));

  /* 4) من غير أي مفتاح: الإجابة المحلية شغالة */
  await clearStub();
  await setKey('gemini', '', '');
  const local = await ask('كام عميل عندي');
  check('no key: answers locally', /عندك|عميل/.test(local) && local !== '(timeout)', local.slice(0, 80));

  const pass = results.filter(r => r.ok).length;
  console.log('KEY RUN', pass + '/' + results.length, 'PASS', pass, 'FAIL', results.length - pass);
  results.filter(r => !r.ok).forEach(r => console.log('FAIL |', r.name, '|', r.detail));
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
  console.log('ERRS', errs.slice(0, 4));
  await b.close();
})();

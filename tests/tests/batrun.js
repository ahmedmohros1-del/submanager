/* الرنر اللي كان ناقص لـ battery.js: 66 حالة أوامر على مسار الشات
   الحقيقي. الحالات اللي فيها reply بتحط رد الموديل في الصفحة نفسها
   (fetch stub) والبوت لازم يعمل اللي متوقع منه، والحالات اللي فيها
   local:true بتتقاس على الإجابة المحلية من غير أي مفتاح. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.OUT || '/tmp/battery.json';

(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile:true, hasTouch:true });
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
  await p.evaluate(fs.readFileSync(__dirname + '/battery.js','utf8'));
  const cases = await p.evaluate(() => BATTERY);

  const results = [];
  for(const c of cases){
    const r = await p.evaluate(async (c) => {
      await window.__seed();
      chatMessages.length = 0;
      /* الحالات اللي بتحط رد موديل لازم يبقى فيه مفتاح، وإلا التطبيق
         مش هيكلم المزوّد أصلاً؛ والحالات المحلية بتشيل المفتاح. */
      try{
        state.settings.aiProvider = "gemini";
        state.settings.aiApiKey = c.reply != null ? "TESTKEY-BATTERY" : "";
        state.settings.groqApiKey = "";
        await persist();
      }catch(e){}
      /* رد الموديل المطلوب للحالة */
      if(c.reply != null){
        window.__realFetch = window.__realFetch || window.fetch.bind(window);
        window.fetch = function(url, opts){
          const u = String((url && url.url) || url || '');
          if(/generativelanguage\.googleapis\.com|api\.groq\.com/.test(u)){
            /* التطبيق بيقرا الرد كأحداث SSE، فبنبعت الرد بنفس الشكل */
            const isGroq = /api\.groq\.com/.test(u);
            const line = isGroq
              ? 'data: ' + JSON.stringify({ choices:[{ delta:{ content:c.reply } }] }) + '\n\n'
              : 'data: ' + JSON.stringify({ candidates:[{ content:{ parts:[{ text:c.reply }] }, finishReason:'STOP' }] }) + '\n\n';
            return Promise.resolve(new Response(line + 'data: [DONE]\n\n',
              { status:200, headers:{ 'content-type':'text/event-stream' } }));
          }
          return window.__realFetch(url, opts);
        };
      }
      sendChat(c.input);
      for(let i = 0; i < 40; i++){
        await new Promise(r => setTimeout(r, 200));
        const thinking = chatMessages.some(m => m.thinking);
        if(!thinking && (chatMessages.filter(m => m.who === 'bot').length || !c.input)) break;
      }
      if(window.__realFetch) window.fetch = window.__realFetch;
      const bots = chatMessages.filter(m => m.who === 'bot' && !m.thinking);
      const last = bots[bots.length - 1];
      return { text: last ? String(last.text || '') : '',
        cards: chatMessages.filter(m => m.action).map(m => m.action.type),
        nBots: bots.length };
    }, c);

    const verdict = (() => {
      const t = r.text || '', cards = r.cards || [];
      const e = c.expect || {};
      if(c.local){
        if(!t) return 'no reply';
        const shape = c.shape || [];
        const missing = shape.filter(s => t.indexOf(s) < 0);
        return missing.length ? 'missing ' + missing.join(',') : 'ok';
      }
      if(e.cards){
        const want = e.cards.join(',');
        return cards.join(',') === want ? 'ok' : 'cards ' + cards.join(',');
      }
      if(e.question) return (!cards.length && /[؟?]/.test(t)) ? 'ok' : (cards.length ? 'card instead of question' : 'not a question');
      if(e.text) return (!cards.length && t.length > 2 && !/^الرد مش مفهوم|مش فاهم/.test(t)) ? 'ok' : 'no text';
      if(e.none) return cards.length ? 'unexpected card' : 'ok';
      if(e.any){
        if(/"type"\s*:/.test(t)) return 'raw json shown';
        if(/الرد مش مفهوم|حصل خطأ/.test(t)) return 'format error shown';
        return (cards.length || /[؟?]/.test(t) || t.length > 2) ? 'ok' : 'nothing happened';
      }
      return t || cards.length ? 'ok' : 'empty';
    })();
    results.push({ id:c.id, input:c.input, verdict, text:r.text.slice(0, 90), cards:r.cards });
  }

  const pass = results.filter(r => r.verdict === 'ok').length;
  console.log('BATTERY', results.length, 'PASS', pass, 'FAIL', results.length - pass,
    'PCT', Math.round(pass * 100 / results.length));
  results.filter(r => r.verdict !== 'ok').forEach(r =>
    console.log('FAIL', r.id, '|', r.input, '|', r.verdict, '|', (r.text || '').replace(/\n/g, ' '), '|', r.cards.join(',')));
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
  console.log('ERRS', errs.slice(0, 4));
  await b.close();
})();

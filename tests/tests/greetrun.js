/* التحية ملهاش دعوة بالموديل: ٦ مرات «عامل ايه» لازم يبقوا ٦ ردود مختلفة
   ومن غير أي طلب واحد، و«اخبارك» بعدهم مختلف برضه. وكمان رد متكرر من
   الموديل مبيتعرضش زي ما هو. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width:390, height:844, isMobile:true, hasTouch:true });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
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
  await sleep(2600);
  await p.evaluate(fs.readFileSync(__dirname + '/seed.js','utf8'));
  await p.evaluate(() => window.__seed());

  /* مزوّد وهمي: بيرد نفس الجملة كل مرة، وبيعدّ الطلبات */
  await p.evaluate(() => {
    state.settings.aiProvider = 'gemini';
    state.settings.aiApiKey = 'TESTKEY-GREET';
    state.settings.groqApiKey = '';
    window.__calls = 0;
    window.__realFetch = window.fetch.bind(window);
    window.fetch = function(url, opts){
      const u = String((url && url.url) || url || '');
      if(/generativelanguage\.googleapis\.com|api\.groq\.com/.test(u)){
        window.__calls++;
        const text = 'أيوه يا أحمد، خالد عليه باقي ٢٠٠ جنيه.';
        const line = 'data: ' + JSON.stringify({ candidates:[{ content:{ parts:[{ text }] }, finishReason:'STOP' }] }) + '\n\n';
        return Promise.resolve(new Response(line + 'data: [DONE]\n\n', { status:200, headers:{ 'content-type':'text/event-stream' } }));
      }
      return window.__realFetch(url, opts);
    };
    chatMessages.length = 0;
    openChat();
  });

  const say = async (text) => {
    const r = await p.evaluate(async (t) => {
      const before = chatMessages.filter(m => m.who === 'bot' && !m.thinking).length;
      sendChat(t);
      for(let i = 0; i < 60; i++){
        await new Promise(res => setTimeout(res, 150));
        const bots = chatMessages.filter(m => m.who === 'bot' && !m.thinking);
        if(!chatMessages.some(m => m.thinking) && bots.length >= before) break;
      }
      const bots = chatMessages.filter(m => m.who === 'bot' && !m.thinking);
      const last = bots[bots.length - 1] || {};
      return { text: String(last.text || ''), source: last.source || '', calls: window.__calls };
    }, text);
    return r;
  };

  /* الحوار اللي أحمد بيعمله: أربع تحيات ورا بعض، لازم أربع جمل مختلفة */
  const mixed = [];
  for(const t of ['أهلاً', 'عامل ايه', 'اهلا', 'اخبارك']){
    const r = await say(t);
    mixed.push({ user:t, text:r.text, source:r.source });
  }
  await p.evaluate(() => { chatMessages.length = 0; renderChatMessages(); });

  const greets = [];
  for(let i = 0; i < 6; i++) greets.push(await say('عامل ايه'));
  const news = await say('اخبارك');
  const callsAfterGreetings = news.calls;

  /* غير التحية: نفس الرد من الموديل ٣ مرات → لازم يختلف */
  const plain = [];
  for(let i = 0; i < 3; i++) plain.push(await say('مين عليه فلوس؟'));

  await p.evaluate(() => { window.fetch = window.__realFetch; });
  await b.close();

  /* شاشة الإعدادات: سطر بيقول إذا النسخة اللي شغالة هي أحدث نسخة */
  const results = [];
  const check = (n, ok, d) => results.push({ n, ok:!!ok, d: d === undefined ? '' : String(d) });
  const uniq = new Set(greets.map(g => g.text));
  check('six «عامل ايه» give six different replies', uniq.size === 6, [...uniq].join(' | '));
  check('no model request was made for any greeting', callsAfterGreetings === 0, 'calls=' + callsAfterGreetings);
  check('«اخبارك» differs from all six', greets.every(g => g.text !== news.text), news.text);
  check('the model was used for the non-greeting', plain[0].calls > 0, 'calls=' + plain[0].calls);
  check('أهلاً / عامل ايه / اهلا / اخبارك give four different sentences',
    new Set(mixed.map(m => m.text)).size === 4, mixed.map(m => m.text).join(' | '));
  check('a repeated model reply is never shown twice in a row',
    plain.every((s, i) => i === 0 || s.text !== plain[i - 1].text),
    plain.map(s => s.text.slice(0, 30)).join(' >> '));

  const pass = results.filter(r => r.ok).length;
  console.log('GREETING ' + pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAIL | ' + r.n + ' | ' + r.d));
  console.log('MIXED_TURNS ' + JSON.stringify(mixed));
  console.log('GREETING_REPLIES ' + JSON.stringify(greets.map(g => g.text)));
  console.log('NEWS_REPLY ' + JSON.stringify(news.text));
  console.log('PLAIN ' + JSON.stringify(plain.map(s => s.text)));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('CRASH', e); process.exit(2); });

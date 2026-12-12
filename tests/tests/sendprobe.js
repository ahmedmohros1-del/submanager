/* إرسال الرسالة: الخانة بتتفضى، الرسالة بتظهر الأول، والرد بعدها،
   ودوستين بسرعة على نفس الكلام ميعملوش رسالتين. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width:390, height:844, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(process.env.URL || 'http://localhost:8310/', { waitUntil:'load' });
  await sleep(1400);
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
  const check = (n, ok, d) => results.push({ n, ok:!!ok, d: d === undefined ? '' : String(d) });

  /* المسار المحلي (اللي كان بيخلي النص في الخانة) */
  const local = await p.evaluate(async () => {
    state.settings.aiApiKey = ""; state.settings.groqApiKey = "";
    await persist();
    openChat();
    /* الاختبار عن الإرسال نفسه، مش عن الافتتاحية */
    chatMessages.length = 0;
    renderChatMessages();
    const input = document.getElementById('chatInput');
    input.value = 'ضيف العميل';
    document.querySelector('form[data-form="chat"]').requestSubmit();
    const emptyRight = input.value === '';
    await new Promise(r => setTimeout(r, 600));
    return {
      emptyRight,
      emptyLater: input.value === '',
      firstWho: chatMessages[0] ? chatMessages[0].who : '',
      order: chatMessages.map(m => m.who).join(','),
      replyText: (chatMessages.find(m => m.who === 'bot') || {}).text || ''
    };
  });
  check('local path: the input is empty right after send', local.emptyRight);
  check('local path: the input stays empty', local.emptyLater);
  check('local path: the message bubble comes first', local.firstWho === 'user', local.order);
  check('local path: a reply followed it', /bot/.test(local.order), local.order);
  check('local path: it actually answered', local.replyText.length > 0, local.replyText.slice(0, 40));

  /* دوستين بسرعة */
  const dbl = await p.evaluate(async () => {
    chatMessages.length = 0; renderChatMessages();
    const input = document.getElementById('chatInput');
    input.value = 'سجل بيع لخالد شاهد 250';
    const form = document.querySelector('form[data-form="chat"]');
    form.requestSubmit();
    form.requestSubmit();
    await new Promise(r => setTimeout(r, 900));
    return { users: chatMessages.filter(m => m.who === 'user').length,
      texts: chatMessages.filter(m => m.who === 'user').map(m => m.text) };
  });
  check('a double tap sends one message only', dbl.users === 1, dbl.users + ' ' + JSON.stringify(dbl.texts));

  /* مسار الموديل: الخانة بتتفضى فوراً والرد بيجي بعد الرسالة */
  const model = await p.evaluate(async () => {
    chatMessages.length = 0; renderChatMessages();
    state.settings.aiProvider = 'gemini';
    state.settings.aiApiKey = 'TESTKEY-SEND';
    await persist();
    window.__realFetch = window.__realFetch || window.fetch.bind(window);
    window.fetch = function(url, opts){
      const u = String((url && url.url) || url || '');
      if(/generativelanguage\.googleapis\.com|api\.groq\.com/.test(u)){
        return new Promise(resolve => setTimeout(() => {
          const line = 'data: ' + JSON.stringify({ candidates:[{ content:{ parts:[{ text:'تمام يا أحمد' }] }, finishReason:'STOP' }] }) + '\n\n';
          resolve(new Response(line + 'data: [DONE]\n\n', { status:200, headers:{ 'content-type':'text/event-stream' } }));
        }, 900));
      }
      return window.__realFetch(url, opts);
    };
    const input = document.getElementById('chatInput');
    input.value = 'مين عليه فلوس؟';
    document.querySelector('form[data-form="chat"]').requestSubmit();
    const emptyRight = input.value === '';
    const orderRight = chatMessages[0] && chatMessages[0].who === 'user' && chatMessages[1] && chatMessages[1].thinking;
    const inputUsable = !input.disabled;
    await new Promise(r => setTimeout(r, 1600));
    window.fetch = window.__realFetch;
    return { emptyRight, orderRight, inputUsable,
      order: chatMessages.map(m => (m.thinking ? 'thinking' : m.who)).join(','),
      reply: (chatMessages.filter(m => m.who === 'bot' && !m.thinking).slice(-1)[0] || {}).text || '' };
  });
  check('model path: the input is empty right after send', model.emptyRight);
  check('model path: message then thinking, in that order', model.orderRight, model.order);
  check('model path: the composer stays usable while waiting', model.inputUsable);
  check('model path: the reply arrived after the message', /تمام/.test(model.reply), model.reply);

  await p.screenshot({ path: (process.env.SHOTS || '/tmp/shots') + '/send-flow.png' });

  const pass = results.filter(r => r.ok).length;
  console.log('SEND ' + pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAIL | ' + r.n + ' | ' + r.d));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('CRASH', e); process.exit(2); });

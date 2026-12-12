/* مسار الموديل نفسه: أمر على دورين، وبطاقة، وسؤال عن البطاقة.
   بنسجّل اللي الموديل بيستلمه بالحرف في كل دور. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width:390, height:844, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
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

  const results = [];
  const check = (n, ok, d) => results.push({ n, ok:!!ok, d: d === undefined ? '' : String(d) });

  /* مزوّد مزيف بيرد زي ما الموديل هيرد، وبنسجل جسم الطلب */
  await p.evaluate(() => {
    state.settings.aiProvider = 'gemini';
    state.settings.aiApiKey = 'TESTKEY-MODEL';
    state.settings.groqApiKey = '';
    window.__bodies = [];
    window.__nextReply = 'اسم العميل إيه؟';
    window.__realFetch = window.fetch.bind(window);
    window.fetch = function(url, opts){
      const u = String((url && url.url) || url || '');
      if(/generativelanguage\.googleapis\.com|api\.groq\.com/.test(u)){
        try{ window.__bodies.push(String((opts && opts.body) || '')); }catch(e){}
        const text = window.__nextReply || 'تمام';
        const line = 'data: ' + JSON.stringify({ candidates:[{ content:{ parts:[{ text }] }, finishReason:'STOP' }] }) + '\n\n';
        return Promise.resolve(new Response(line + 'data: [DONE]\n\n', { status:200, headers:{ 'content-type':'text/event-stream' } }));
      }
      return window.__realFetch(url, opts);
    };
    chatMessages.length = 0;
    openChat();
  });

  async function say(text, reply){
    return p.evaluate(async (t, r) => {
      window.__nextReply = r;
      window.__bodies = [];
      sendChat(t);
      for(let i = 0; i < 40; i++){
        await new Promise(res => setTimeout(res, 150));
        if(!chatMessages.some(m => m.thinking)) break;
      }
      const bots = chatMessages.filter(m => m.who === 'bot' && !m.thinking);
      const last = bots[bots.length - 1] || {};
      return {
        text: String(last.text || ''),
        source: last.source || '',
        card: !!last.action,
        cardType: last.action ? last.action.type : '',
        cardCustomer: last.action ? (last.action.customer || last.action.name || '') : '',
        body: window.__bodies[0] || ''
      };
    }, text, reply);
  }

  /* الدور الأول: طلب ناقص، والموديل بيسأل */
  const t1 = await say('ضيف عميل', 'اسم العميل إيه؟');
  check('turn 1: the assistant asked a clarifying question', /[?؟]/.test(t1.text), t1.text.slice(0, 50));
  check('turn 1: the quick local path answered it', t1.source === 'local', t1.source);
  check('turn 1: a pending intent was recorded for the next turn', await p.evaluate(() => !!aiPendingAdd));

  /* الدور التاني: إجابة قصيرة — لازم تتحسب تكملة أمر */
  const t2 = await say('اسمه كريم', '[[ACTION]]{"type":"add_customer","name":"كريم","phone":""}[[/ACTION]]');
  check('turn 2: "اسمه محمود" is classified as a command continuation', await p.evaluate(() => aiBundleKind('اسمه كريم')), await p.evaluate(() => aiBundleKind('اسمه كريم')));
  check('turn 2: the ACTION schema travelled with the second turn', t2.body.indexOf('[[ACTION]]') >= 0);
  check('turn 2: the history carried the assistant own question', t2.body.indexOf('اسم العميل') >= 0);
  check('turn 2: the model was told it is mid-way through an add', t2.body.indexOf('في نص أمر') >= 0);
  check('turn 2: a customer card was produced', t2.card && t2.cardType === 'add_customer', t2.cardType);
  check('turn 2: the card names كريم', /كريم/.test(t2.cardCustomer || t2.text), t2.cardCustomer || t2.text.slice(0, 40));

  /* تأكيد البطاقة ثم السؤال عنها */
  await p.evaluate(async () => {
    const btn = document.querySelector('[data-action="chat-confirm"]');
    if(btn) btn.click();
    await new Promise(r => setTimeout(r, 900));
  });
  const t3 = await say('نفذتها؟', 'أيوه، كريم اتضاف خلاص.');
  check('turn 3: the model received the card state', t3.body.indexOf('اتنفّذت') >= 0);
  check('turn 3: the answer came from the model path', t3.source === 'model', t3.source);

  await p.screenshot({ path: (process.env.SHOTS || '/tmp/shots') + '/model-path.png' });

  const pass = results.filter(r => r.ok).length;
  console.log('MODELPATH ' + pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAIL | ' + r.n + ' | ' + r.d));
  console.log('TURN2_BODY_HAS ' + JSON.stringify({
    schema: t2.body.indexOf('[[ACTION]]') >= 0,
    previousQuestion: t2.body.indexOf('اسم العميل') >= 0,
    pendingHint: t2.body.indexOf('في نص أمر') >= 0,
    pendingCustomerField: t2.body.indexOf('مش معروف') >= 0
  }));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('CRASH', e); process.exit(2); });

/* المحادثة اللي أحمد عملها بالحرف: ضيف عميل ← عميل جديد ← محمود ← 01000000002
   لازم تنتهي ببطاقة عميل واحدة باسم محمود ورقمه. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const TURNS = ['ضيف عميل', 'عميل جديد', 'محمود', '01000000002'];

async function run(stubMode){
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

  await p.evaluate((mode) => {
    state.settings.aiProvider = 'gemini';
    state.settings.aiApiKey = 'TESTKEY-PENDING';
    state.settings.groqApiKey = '';
    window.__mode = mode;
    window.__bodies = [];
    window.__realFetch = window.fetch.bind(window);
    window.fetch = function(url, opts){
      const u = String((url && url.url) || url || '');
      if(/generativelanguage\.googleapis\.com|api\.groq\.com/.test(u)){
        try{ window.__bodies.push(String((opts && opts.body) || '')); }catch(e){}
        let text = 'أضيف إيه؟ عميل جديد، ولا اشتراك لحد موجود؟';
        if(window.__mode === 'good' && window.__bodies.length >= 2)
          text = '[[ACTION]]{"type":"add_customer","name":"محمود","phone":"01000000002"}[[/ACTION]]';
        const line = 'data: ' + JSON.stringify({ candidates:[{ content:{ parts:[{ text }] }, finishReason:'STOP' }] }) + '\n\n';
        return Promise.resolve(new Response(line + 'data: [DONE]\n\n', { status:200, headers:{ 'content-type':'text/event-stream' } }));
      }
      return window.__realFetch(url, opts);
    };
    chatMessages.length = 0;
    openChat();
  }, stubMode);

  const said = [];
  for(const t of TURNS){
    const r = await p.evaluate(async (text) => {
      const before = chatMessages.filter(m => m.who === 'bot' && !m.thinking).length;
      sendChat(text);
      for(let i = 0; i < 40; i++){
        await new Promise(res => setTimeout(res, 150));
        const bots = chatMessages.filter(m => m.who === 'bot' && !m.thinking);
        if(!chatMessages.some(m => m.thinking) && bots.length >= before) break;
      }
      const bots = chatMessages.filter(m => m.who === 'bot' && !m.thinking);
      const last = bots[bots.length - 1] || {};
      return { text: String(last.text || '').replace(/\n/g, ' / '),
        card: last.action ? last.action.type : '', source: last.source || '' };
    }, t);
    said.push({ user:t, bot:r.text, card:r.card, source:r.source });
  }

  /* تأكيد أي بطاقة معلّقة */
  const confirmed = await p.evaluate(async () => {
    const out = [];
    for(let i = 0; i < 3; i++){
      const btn = document.querySelector('[data-action="chat-confirm"]');
      if(!btn) break;
      btn.click();
      await new Promise(r => setTimeout(r, 900));
      out.push('clicked');
    }
    const c = state.customers.find(x => x.name === 'محمود' && (x.phone || '').indexOf('01000000002') >= 0);
    return { clicks: out.length, customer: c ? { name:c.name, phone:c.phone } : null,
      all: state.customers.map(x => x.name + ':' + (x.phone || '')) };
  });

  await p.evaluate(() => { window.fetch = window.__realFetch; });
  await b.close();
  return { said, confirmed, errs };
}

(async () => {
  const worst = await run('dumb');
  const good = await run('good');
  const results = [];
  const check = (n, ok, d) => results.push({ n, ok:!!ok, d: d === undefined ? '' : String(d) });

  const uniq = new Set(worst.said.map(s => s.bot));
  check('worst case: the assistant never repeated the same reply twice in a row',
    worst.said.every((s, i) => i === 0 || s.bot !== worst.said[i - 1].bot),
    worst.said.map(s => s.bot.slice(0, 24)).join(' >> '));
  check('worst case: the conversation ended with a customer card', worst.said.some(s => s.card === 'add_customer'));
  check('worst case: محمود was saved with the number', !!(worst.confirmed.customer && worst.confirmed.customer.phone === '01000000002'),
    JSON.stringify(worst.confirmed.customer || worst.confirmed.all));
  check('good model: the card came from the model path', good.said.some(s => s.card === 'add_customer'));
  check('good model: محمود was saved with the number', !!(good.confirmed.customer && good.confirmed.customer.phone === '01000000002'),
    JSON.stringify(good.confirmed.customer || good.confirmed.all));

  const pass = results.filter(r => r.ok).length;
  console.log('PENDING ' + pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAIL | ' + r.n + ' | ' + r.d));
  console.log('WORST_CONVERSATION ' + JSON.stringify(worst.said, null, 1));
  console.log('GOOD_CONVERSATION ' + JSON.stringify(good.said, null, 1));
  console.log('ERRS ' + JSON.stringify(worst.errs.concat(good.errs).slice(0, 3)));
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('CRASH', e); process.exit(2); });

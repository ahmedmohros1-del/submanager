/* قاموس التعلّم: خدمة مش معروفة بتتاخد من كلام أحمد، والبطاقة بتستخدمها،
   والمرة الجاية بتتفهم من غير سؤال. والقواميس بتتحط في البرومبت. */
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

  /* مفيش مفتاح: المسار المحلي، عشان نشوف البطاقة والقواميس */
  await p.evaluate(() => {
    state.settings.aiApiKey = ""; state.settings.groqApiKey = "";
    state.learn = { services:{}, customers:{}, corrections:[] };
    chatMessages.length = 0;
    openChat();
    chatMessages.length = 0;
    renderChatMessages();
  });

  const say = async (text) => {
    const r = await p.evaluate(async (t) => {
      const before = chatMessages.filter(m => m.who === 'bot' && !m.thinking).length;
      sendChat(t);
      for(let i = 0; i < 40; i++){
        await new Promise(res => setTimeout(res, 150));
        const bots = chatMessages.filter(m => m.who === 'bot' && !m.thinking);
        if(!chatMessages.some(m => m.thinking) && bots.length >= before) break;
      }
      const bots = chatMessages.filter(m => m.who === 'bot' && !m.thinking);
      const last = bots[bots.length - 1] || {};
      return { text:String(last.text || ''), card:last.action ? last.action.type : '',
        cardService:(last.action && last.action.service) || '' };
    }, text);
    return r;
  };

  /* ١) خدمة مش معروفة من الأول: «شاهد» معروفة، فبنجرب اسم مخترع */
  const t1 = await say('ضيف اشتراك سكاي شو لخالد');
  const t2 = await say('سكاي شو');
  const t3 = await say('شهر بـ 150');
  /* تنفيذ البطاقة، وبعدها نتأكد إن الخدمة بقت معروفة */
  const executed = await p.evaluate(async () => {
    const btn = document.querySelector('[data-action="chat-confirm"]');
    if(btn){ btn.click(); await new Promise(r => setTimeout(r, 1200)); }
    return {
      platforms: (state.platforms || []).map(x => x.name),
      match: aiMatchService(normalizeChatText('سكاي شو')),
      subs: (state.subscriptions || []).map(x => (x.platformName || '') + '/' + (x.customerName || ''))
    };
  });
  const again = await say('ضيف اشتراك سكاي شو لخالد شهر بـ 120');
  const afterCard = await p.evaluate(() => ({
    services: state.learn.services,
    customers: state.learn.customers,
    card: (chatMessages.filter(m => m.action).slice(-1)[0] || {}).action || null,
    cardText: (chatMessages.filter(m => m.action).slice(-1)[0] || {}).text || ''
  }));

  /* ٢) المرة الجاية: نفس الاسم يتفهم من غير سؤال */
  const understood = await p.evaluate(() => ({
    match: aiMatchService(normalizeChatText('سكاي شو')),
    prompt: (function(){ try{ return buildAiInstruction(); }catch(e){ return 'ERR ' + e.message; } })()
  }));

  await b.close();

  const results = [];
  const check = (n, ok, d) => results.push({ n, ok:!!ok, d: d === undefined ? '' : String(d) });
  const cardText = String(afterCard.cardText || '');
  check('the card uses the service he typed', /سكاي شو/.test(cardText), cardText.slice(0, 120));
  check('the service he invented is now a known platform',
    executed.platforms.some(x => /سكاي/.test(x)) || /سكاي/.test(String(executed.match || '')),
    JSON.stringify(executed.platforms) + ' match=' + executed.match);
  check('the subscription was saved under that service',
    executed.subs.some(x => /سكاي/.test(x) && /خالد/.test(x)), JSON.stringify(executed.subs));
  check('next time the same word is understood without asking about the service',
    !/نوع الاشتراك/.test(again.text) && !/اشتراك\s+سكاي شو لـ/.test(again.text), again.text);
  check('the dictionaries are in the prompt',
    /أسماء الخدمات عند أحمد|أسماء العملاء/.test(String(understood.prompt || '')),
    String(understood.prompt || '').split('\n').filter(l => /أسماء/.test(l)).join(' | ').slice(0, 200));
  check('the prompt stays small',
    String(understood.prompt || '').length < 12000, String(understood.prompt || '').length);

  const pass = results.filter(r => r.ok).length;
  console.log('LEARN ' + pass + '/' + results.length + ' PASS');
  results.filter(r => !r.ok).forEach(r => console.log('FAIL | ' + r.n + ' | ' + r.d));
  console.log('TURNS ' + JSON.stringify([t1, t2, t3]));
  console.log('SERVICES ' + JSON.stringify(afterCard.services));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('CRASH', e); process.exit(2); });

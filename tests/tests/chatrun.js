/* محادثة عادية من غير أوامر: لازم كل رد يروح للموديل ويرجع بكلام مختلف،
   وممنوع أي رد محفوظ يتكرر. بنقيس كمان إن تعليمات الموديل نفسها مبقتش
   بتقول له يرد «أهلاً» على أي تحية. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.OUT || '/tmp/chat.json';
const SHOTS = process.env.SHOTS || '/tmp/shots';

const TURNS = ['عامل ايه', 'الحمد لله وانت', 'بتعمل ايه النهارده', 'تمام', 'هوا الجو حلو النهارده', 'ماشي'];
const MIXED = ['ازيك', 'الربح الشهر ده كام', 'اهلا تاني', 'سجل بيع 200 لكريم شاهد', 'شكرا'];

(async () => {
  fs.mkdirSync(SHOTS, { recursive:true });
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
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail: detail === undefined ? '' : String(detail) });

  /* الموديل المزيف بيرد بجملة مختلفة كل دور، وبنسجل نص التعليمات اللي اتبعتت */
  await p.evaluate(() => {
    state.settings.aiProvider = "gemini";
    state.settings.aiApiKey = "TESTKEY-CHAT";
    state.settings.groqApiKey = "";
    window.__sentInstructions = [];
    window.__realFetch = window.fetch.bind(window);
    window.__replyIndex = 0;
    const replies = [
      'أهلاً يا أحمد، أخبار الشغل النهاردة إيه؟',
      'الحمد لله، يومك عامل إيه مع العملاء؟',
      'بتابع الاشتراكات اللي قربت تخلص وأحسبلك الربح. عايز نشوف حاجة دلوقتي؟',
      'تمام، لو حبيت نراجع أرقام الشهر قولي.',
      'الجو النهاردة حر شوية، تحب نخلص شغل وخلاص؟',
      'ماشي يا أحمد، لو احتجت أي حاجة في الحسابات أنا هنا.'
    ];
    window.fetch = function(url, opts){
      const u = String((url && url.url) || url || '');
      if(/generativelanguage\.googleapis\.com|api\.groq\.com/.test(u)){
        try{
          const body = opts && opts.body ? String(opts.body) : '';
          window.__sentInstructions.push(body.slice(0, 6000));
        }catch(e){}
        const text = replies[window.__replyIndex % replies.length];
        window.__replyIndex++;
        const isGroq = /api\.groq\.com/.test(u);
        const line = isGroq
          ? 'data: ' + JSON.stringify({ choices:[{ delta:{ content:text } }] }) + '\n\n'
          : 'data: ' + JSON.stringify({ candidates:[{ content:{ parts:[{ text:text }] }, finishReason:'STOP' }] }) + '\n\n';
        return Promise.resolve(new Response(line + 'data: [DONE]\n\n',
          { status:200, headers:{ 'content-type':'text/event-stream' } }));
      }
      return window.__realFetch(url, opts);
    };
  });

  async function talk(turns){
    const out = [];
    for(const t of turns){
      const r = await p.evaluate(async (text) => {
        const before = chatMessages.filter(m => m.who === 'bot' && !m.thinking).length;
        sendChat(text);
        for(let i = 0; i < 40; i++){
          await new Promise(res => setTimeout(res, 200));
          const bots = chatMessages.filter(m => m.who === 'bot' && !m.thinking);
          const thinking = chatMessages.some(m => m.thinking);
          if(!thinking && bots.length > before) break;
        }
        const bots = chatMessages.filter(m => m.who === 'bot' && !m.thinking);
        const last = bots[bots.length - 1];
        return last ? String(last.text || '') : '';
      }, t);
      out.push({ turn:t, reply:r });
    }
    return out;
  }

  await p.evaluate(() => { chatMessages.length = 0; renderChatMessages(); });
  const plain = await talk(TURNS);
  const plainReplies = plain.map(x => x.reply);
  check('six turns produced six replies', plainReplies.filter(Boolean).length === 6, plainReplies.filter(Boolean).length);
  check('no two replies are identical', new Set(plainReplies).size === plainReplies.length, plainReplies.join(' | ').slice(0, 120));
  check('no canned greeting leaked through', plainReplies.every(r => !/^أهلاً بيك 👋$/.test(r.trim()) && r.trim() !== 'أهلاً'));
  /* التحية بقت محلية بالقصد (مش بتوصل للموديل)، فبنعدّ اللي مش تحية بس. */
  const greetingsCount = await p.evaluate((turns) => turns.filter(t => isChatGreeting(normalizeChatText(t))).length, TURNS);
  const nonGreeting = TURNS.length - greetingsCount;
  check('every non-greeting turn reached the model', await p.evaluate(() => window.__replyIndex) === nonGreeting,
    (await p.evaluate(() => window.__replyIndex)) + ' of ' + nonGreeting);
  check('the instruction no longer tells the model to answer "أهلاً" only',
    await p.evaluate(() => window.__sentInstructions.every(s => !/رد «أهلاً» بس/.test(s))));

  await p.evaluate(() => { chatMessages.length = 0; renderChatMessages(); });
  const mixed = await talk(MIXED);
  const mixedReplies = mixed.map(x => x.reply);
  check('mixed chat produced a reply on every turn', mixedReplies.filter(Boolean).length === MIXED.length,
    mixedReplies.map(r => r ? 'y' : 'n').join(''));
  check('mixed chat replies are not the same line repeated', new Set(mixedReplies).size >= 3, mixedReplies.join(' | ').slice(0, 120));

  await p.screenshot({ path: SHOTS + '/chat-conversation.png' });

  const pass = results.filter(r => r.ok).length, fail = results.length - pass;
  console.log('CHAT ' + pass + '/' + results.length + ' PASS ' + pass + ' FAIL ' + fail);
  results.filter(r => !r.ok).forEach(r => console.log('FAIL | ' + r.name + ' | ' + r.detail));
  console.log('PLAIN ' + JSON.stringify(plainReplies));
  console.log('ERRS ' + JSON.stringify(errs.slice(0, 3)));
  fs.writeFileSync(OUT, JSON.stringify({ results, plain, mixed, errors: errs }, null, 2));
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('RUNNER CRASH', e); process.exit(2); });

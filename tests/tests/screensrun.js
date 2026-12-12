/* كل شاشة على 360 بكسل، فاضية ومليانة، والربح على الشاشة لازم يطابق
   الربح اللي البوت بيقوله — مقارنة بالأرقام نفسها. */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.OUT || '/tmp/screens.json';
const SHOTS = process.env.SHOTS || '/tmp/shots';
const VIEWS = ['home','accounts','customers','finance','settings'];

(async () => {
  const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox'] });
  const p = await b.newPage(); await p.setViewport({ width: 360, height: 780, isMobile:true, hasTouch:true, deviceScaleFactor:2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  fs.rmSync(SHOTS, { recursive:true, force:true }); fs.mkdirSync(SHOTS, { recursive:true });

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

  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail: detail === undefined ? '' : String(detail) });

  async function measure(view){
    await p.evaluate((v) => goto(v), view);
    await sleep(450);
    return p.evaluate(() => {
      const doc = document.documentElement;
      const over = doc.scrollWidth - doc.clientWidth;
      const wide = [];
      document.querySelectorAll('body *').forEach(el => {
        const r = el.getBoundingClientRect();
        if(r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1)) {
          const cls = (el.className && String(el.className).slice(0, 24)) || el.tagName;
          if(wide.length < 4) wide.push(cls + ':' + Math.round(r.left) + '→' + Math.round(r.right));
        }
      });
      const txt = document.body.innerText;
      return { over, wide, bad: /undefined|NaN|\[object Object\]/.test(txt),
        len: txt.length, rtl: getComputedStyle(document.body).direction };
    });
  }

  /* ---------- مليانة ---------- */
  await p.evaluate(() => window.__seed());
  for(const v of VIEWS){
    const m = await measure(v);
    check('populated 360 ' + v + ': no sideways scroll', m.over <= 0, 'overflow ' + m.over + 'px');
    check('populated 360 ' + v + ': nothing sticks out', m.wide.length === 0, m.wide.join(' | '));
    check('populated 360 ' + v + ': no undefined/NaN on screen', !m.bad);
    check('populated 360 ' + v + ': RTL', m.rtl === 'rtl', m.rtl);
    await p.screenshot({ path: SHOTS + '/populated-' + v + '.png', fullPage:true });
  }

  /* ---------- فاضية ---------- */
  await p.evaluate(async () => {
    state.customers = []; state.accounts = []; state.subscriptions = [];
    state.sales = []; state.expenses = []; state.platforms = [];
    aiPendingAdd = null; aiPendingPay = null;
    await persist(); render();
  });
  for(const v of VIEWS){
    const m = await measure(v);
    check('empty 360 ' + v + ': no sideways scroll', m.over <= 0, 'overflow ' + m.over + 'px');
    check('empty 360 ' + v + ': nothing sticks out', m.wide.length === 0, m.wide.join(' | '));
    check('empty 360 ' + v + ': no undefined/NaN on screen', !m.bad);
    check('empty 360 ' + v + ': has a message instead of a blank screen', m.len > 40, m.len);
    await p.screenshot({ path: SHOTS + '/empty-' + v + '.png', fullPage:true });
  }

  /* ---------- الربح: الشاشة ضد إجابة البوت ---------- */
  await p.evaluate(() => window.__seed());
  await p.evaluate(() => goto('finance'));
  await sleep(500);
  const screen = await p.evaluate(() => {
    const out = {};
    document.querySelectorAll('.count-box').forEach(box => {
      const lbl = box.querySelector('.lbl'), num = box.querySelector('.num');
      if(lbl && num) out[lbl.textContent.trim()] = num.textContent.trim();
    });
    return out;
  });
  const numOf = s => {
    const m = String(s || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/);
    return m ? Number(m[0]) : null;
  };
  const sProfit = numOf(screen['الربح']);
  const sSales = numOf(screen['المبيعات']);
  const sExp = numOf(screen['المصروفات']);
  const sCost = numOf(screen['تكلفة الاشتراكات']);
  check('finance: the تكلفة الاشتراكات line is on the screen', sCost !== null, screen['تكلفة الاشتراكات']);
  check('finance: screen arithmetic holds', Math.abs((sSales - sExp - sCost) - sProfit) < 0.01,
    sSales + ' - ' + sExp + ' - ' + sCost + ' = ' + (sSales - sExp - sCost) + ' vs ' + sProfit);

  async function ask(text){
    return p.evaluate(async (t) => {
      chatMessages.length = 0;
      sendChat(t);
      for(let i = 0; i < 40; i++){
        await new Promise(r => setTimeout(r, 250));
        const last = chatMessages.filter(m => m.who === 'bot' && !m.thinking).pop();
        if(last && !chatMessages.some(m => m.thinking)) return String(last.text || '');
      }
      return '(timeout)';
    }, text);
  }
  const nums = s => String(s || '').replace(/,/g, '').match(/\d+(\.\d+)?/g) || [];
  const a1 = await ask('الربح كام الشهر ده');
  check('assistant profit answer contains the same number as the screen',
    nums(a1).map(Number).indexOf(sProfit) >= 0, sProfit + ' | ' + a1.replace(/\n/g, ' ').slice(0, 100));
  const a2 = await ask('انا كسبان ولا خسران');
  check('assistant "am I winning" answer contains the same profit',
    nums(a2).map(Number).indexOf(sProfit) >= 0, sProfit + ' | ' + a2.replace(/\n/g, ' ').slice(0, 100));
  const a3 = await ask('تكلفة الاشتراكات كام');
  check('assistant subscription-cost answer matches the screen',
    nums(a3).map(Number).indexOf(sCost) >= 0, sCost + ' | ' + a3.replace(/\n/g, ' ').slice(0, 100));

  const pass = results.filter(r => r.ok).length;
  console.log('SCREENS', pass + '/' + results.length, 'PASS', pass, 'FAIL', results.length - pass);
  results.filter(r => !r.ok).forEach(r => console.log('FAIL |', r.name, '|', r.detail));
  console.log('screen:', JSON.stringify(screen));
  fs.writeFileSync(OUT, JSON.stringify({ results, screen, answers:{ profit:a1, winning:a2, cost:a3 } }, null, 1));
  console.log('ERRS', errs.slice(0, 4));
  await b.close();
})();

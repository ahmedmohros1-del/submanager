const http = require('http');
const fs = require('fs');

const log = [];
const APP_DIR = process.env.APP_DIR || '/downloads/sm';

function sse(res, obj){ res.write('data: ' + JSON.stringify(obj) + '\n\n'); }
function sleep(ms){ return new Promise(r => setTimeout(r, ms)); }

function chunks(text, n){
  const out = [];
  const size = Math.ceil(text.length / n);
  for(let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

async function streamGroq(res, text){
  const parts = chunks(text, 6);
  for(const p of parts){
    sse(res, { choices: [{ delta: { content: p } }] });
    await sleep(40);
  }
  sse(res, { choices: [{ delta: {}, finish_reason: 'stop' }] });
  res.write('data: [DONE]\n\n');
  res.end();
}
async function streamGemini(res, text){
  const parts = chunks(text, 6);
  for(const p of parts){
    sse(res, { candidates: [{ content: { parts: [{ text: p }] } }] });
    await sleep(40);
  }
  sse(res, { candidates: [{ content: { parts: [] }, finishReason: 'STOP' }] });
  res.end();
}

const GOOD_ACTION = 'تمام، هجهز أمر إضافة العميل.\n[[ACTION]]{"type":"add_customer","name":"عميل تجريبي","phone":"01000000000"}[[/ACTION]]';
const BAD_ACTION = 'تمام.\n[[ACTION]]{"type":"add_customer","name": [[/ACTION]]';
const TEXT_ANSWER = 'عندك 3 عملاء عليهم فلوس، وإجمالي المتبقي 450 ج.م. أقرب واحد محتاج متابعة هو أحمد علي.';

const server = http.createServer((req, res) => {
  if(req.url === '/' || req.url.indexOf('.html') > 0){
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(fs.readFileSync(APP_DIR + '/index.html'));
    return;
  }
  if(req.url.indexOf('.js') > 0){
    res.setHeader('content-type', 'application/javascript; charset=utf-8');
    res.end(fs.readFileSync(APP_DIR + req.url));
    return;
  }
  if(req.url === '/stats'){
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(log));
    return;
  }
  let body = '';
  req.on('data', c => body += c);
  req.on('end', async () => {
    let j = null;
    try { j = JSON.parse(body); } catch(e) {}
    const isGemini = req.url.indexOf('gemini') >= 0;
    const msgs = (j && j.messages) || [];
    const sys = msgs.find(m => m.role === 'system');
    const lastUser = [...msgs].reverse().find(m => m.role === 'user');
    const q = lastUser ? String(lastUser.content) : '';
    const qAll = msgs.filter(x => x.role === 'user').map(x => String(x.content)).join(' | ');
    const retry = msgs.some(m => /مش صالحة|مفيهوش أمر صالح|أعد الإرسال/.test(String(m.content)));
    const sysLen = sys ? String(sys.content).length : 0;
    let dataLen = 0;
    if(sys){
      const idx = String(sys.content).lastIndexOf('{"t":');
      if(idx >= 0) dataLen = String(sys.content).length - idx;
    }
    /* مفتاح غلط للاختبار: أي مفتاح فيه BADKEY بيرجع 401 */
    const authHdr = String(req.headers['authorization'] || req.headers['x-goog-api-key'] || req.url);
    if(authHdr.indexOf('BADKEY') >= 0){
      res.statusCode = 401;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: { code: 401, message: 'API key not valid', status: 'UNAUTHENTICATED' } }));
      return;
    }
    /* مفتاح سليم بس الحصة خلصت: 429 بكلام الحصة، مش 401 */
    if(authHdr.indexOf('NOQUOTA') >= 0){
      res.statusCode = 429;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: { code: 429,
        message: 'You exceeded your current quota, please check your plan and billing details. Quota exceeded for quota metric GenerateContent requests.',
        status: 'RESOURCE_EXHAUSTED',
        details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'RATE_LIMIT_EXCEEDED' }] } }));
      return;
    }
    let dbg = '';
    log.push({ gemini: isGemini, stream: !!(j && (j.stream || isGemini)), bytes: body.length,
      sysLen, dataLen, q: q.slice(0, 40), retry, text:'', url:req.url });

    res.setHeader('content-type', 'text/event-stream');
    res.setHeader('cache-control', 'no-cache');
    let text = TEXT_ANSWER;
    if(qAll.indexOf('ريبير') >= 0){
      text = retry
        ? '[[ACTION]]{"type":"add_sale","service":"Netflix شهري","customer":"خالد","amount":500,"paidAmount":200,"date":null}[[/ACTION]]'
        : '```json\n{"type":"add_sale","service":"Netflix شهري","customer":"خالد","amount":500,"paidAmount":200,"date":null}\n```';
    }
    else if(qAll.indexOf('اقطع') >= 0){
      res.setHeader('content-type', 'text/event-stream');
      sse(res, { choices: [{ delta: { content: 'بجهز' } }] });
      await sleep(200);
      req.destroy(); res.destroy();
      return;
    }
    else if(qAll.indexOf('خالد') >= 0)
      text = 'تمام، هسجل البيع والدفعة.\n[[ACTION]]{"type":"add_sale","service":"Netflix شهري","customer":"خالد","amount":500,"paidAmount":200,"date":null}[[/ACTION]]\n[[ACTION]]{"type":"add_expense","title":"إعلانات","category":"تسويق","amount":150,"date":null}[[/ACTION]]';
    else if(qAll.indexOf('مصروف') >= 0)
      text = 'تمام.\n[[ACTION]]{"type":"add_expense","title":"إنترنت","amount":200,"date":null}[[/ACTION]]';
    else if(qAll.indexOf('ضيف بيع') >= 0)
      text = 'تمام.\n[[ACTION]]{"type":"add_sale","service":"Netflix شهري","customer":"سارة محمد","amount":300,"paidAmount":100,"date":null}[[/ACTION]]';
    else if(qAll.indexOf('دفعة') >= 0)
      text = 'تمام.\n[[ACTION]]{"type":"sale_payment","service":"Netflix شهري","customer":"سارة محمد","amount":500}[[/ACTION]]';
    else if(qAll.indexOf('دائما') >= 0) text = BAD_ACTION;
    else if(qAll.indexOf('غلط') >= 0) text = retry ? GOOD_ACTION : BAD_ACTION;
    else if(qAll.indexOf('ضيف عميل') >= 0) text = GOOD_ACTION;
    const wantsStream = isGemini ? (req.url.indexOf('sse=1') >= 0) : !!(j && j.stream);
    if(!wantsStream){
      res.setHeader('content-type', 'application/json');
      if(isGemini) res.end(JSON.stringify({ candidates:[{ content:{ parts:[{ text }] }, finishReason:'STOP' }] }));
      else res.end(JSON.stringify({ choices:[{ message:{ content:text }, finish_reason:'stop' }] }));
      return;
    }
    log[log.length-1].text = text.slice(0, 30);
    if(isGemini) await streamGemini(res, text);
    else await streamGroq(res, text);
  });
});

server.listen(8310, () => console.log('mock on 8310'));

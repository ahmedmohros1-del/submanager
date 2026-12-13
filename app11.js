/* AI requests 1/3: state, bridge, extraction, abort. Split from app2.js, loads after it. */
var aiPending = {}, aiRequestSeq = 0;
function decodeAiB64(b64){
  if(!b64) return "";
  try{
    var bin = atob(String(b64));
    var bytes = new Uint8Array(bin.length);
    for(var i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }catch(e){ return ""; }
}
window.__aiDone = function(id, status, b64){
  var pending = aiPending[id];
  if(!pending) return;
  delete aiPending[id];
  clearTimeout(pending.timer);
  pending.resolve({ status:Number(status) || 0, text:decodeAiB64(b64) });
};
function hasAiBridge(){
  return !!(window.AndroidBridge && typeof window.AndroidBridge.aiRequest === "function");
}
function aiViaBridge(req){
  return new Promise(function(resolve, reject){
    var id = "ai-" + Date.now().toString(36) + "-" + (++aiRequestSeq);
    var waitMs = req.deadline ? req.deadline - Date.now() : (req.timeoutMs || 30000);
    if(waitMs <= 0){
      var err0 = new Error("timeout"); err0.aiTimeout = true;
      reject(err0); return;
    }
    var timer = setTimeout(function(){
      delete aiPending[id];
      var err = new Error("timeout"); err.aiTimeout = true;
      reject(err);
    }, waitMs);
    aiPending[id] = { resolve:resolve, timer:timer };
    try{
      window.AndroidBridge.aiRequest(id, req.url, req.apiKey, req.options.body);
    }catch(e){
      clearTimeout(timer);
      delete aiPending[id];
      reject(e);
    }
  });
}
function extractGeminiRaw(data){
  var parts = data && data.candidates && data.candidates[0] &&
    data.candidates[0].content && data.candidates[0].content.parts;
  if(!parts || !parts.length) return "";
  /* أجزاء التفكير الداخلية مبتتعرضش أبداً. */
  return parts.filter(function(p){ return p && !p.thought; })
    .map(function(p){ return p.text || ""; }).join("").replace(/\*\*/g, "");
}
function geminiTruncated(data){
  var c = data && data.candidates && data.candidates[0];
  return !!c && c.finishReason === "MAX_TOKENS";
}
function cleanGeminiText(text){
  /* رسالة الترحيب «أقدر أساعدك بإيه في الاشتراكات؟» ممنوعة تماماً:
     لو النموذج قالها رغم التعليمات، بتتشال من الرد قبل ما تظهر. */
  text = text.replace(/(?:إزاي|ازاي|كيف)?\s*(?:أقدر|اقدر)\s+(?:أساعدك|اساعدك)[^؟?\n]*[؟?]?/g, "");
  text = text.replace(/(?:تحب|عايزني)\s+(?:أساعدك|اساعدك)[^؟?\n]*[؟?]?/g, "");
  text = text.replace(/(?:كيف|إزاي|ازاي)?\s*(?:يمكنني|أستطيع|استطيع)\s+(?:مساعدتك|أساعدك|اساعدك)[^؟?\n]*[؟?]?/g, "");
  text = text.replace(/أنا هنا\s+(?:عشان\s+)?(?:أساعدك|اساعدك|لمساعدتك)[^؟?\n.!]*[؟?.!]?/g, "");
  var cleaned = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n")
    .replace(/^[\s،,.!؟?]+/, "").trim();
  /* الرد كان رسالة الترحيب بس؟ منطلّعش رسالة خطأ مكانها. */
  return cleaned || "تمام.";
}
function extractGeminiText(data){
  var text = extractGeminiRaw(data);
  return text.trim() ? cleanGeminiText(text) : "";
}
function extractGroqRaw(data){
  var msg = data && data.choices && data.choices[0] && data.choices[0].message;
  var content = msg ? msg.content : "";
  if(Array.isArray(content))
    content = content.map(function(part){
      return part && typeof part.text === "string" ? part.text : "";
    }).join("");
  return typeof content === "string" ? content.replace(/\*\*/g, "") : "";
}
function groqTruncated(data){
  var c = data && data.choices && data.choices[0];
  return !!c && c.finish_reason === "length";
}
function extractGroqText(data){
  var text = extractGroqRaw(data);
  return text.trim() ? cleanGeminiText(text) : "";
}
/* stop button: aborts the request for real and drops any late reply */
var aiActiveController = null;
document.addEventListener("click", function(ev){
  var el = ev.target && ev.target.closest ? ev.target.closest('[data-action="chat-stop"]') : null;
  if(!el) return;
  ev.preventDefault();
  aiStop();
}, true);
function aiStop(){
  if(!chatBusy) return;
  try{ if(aiActiveController) aiActiveController.abort(); }catch(e){}
  aiActiveController = null;
  chatGeneration++;
  chatMessages = chatMessages.filter(function(m){ return !m.thinking; });
  setChatBusy(false);
  renderChatMessages();
  toast("وقفت الرد");
}

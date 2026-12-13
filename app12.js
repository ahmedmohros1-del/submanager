/* AI requests 2/3: busy state, request send, SSE parsing. Split from app2.js, loads after app11.js. */
function setChatBusy(on){
  chatBusy = on;
  var stopBtn = document.getElementById("chatStop");
  if(stopBtn) stopBtn.classList.toggle("hidden", !on);
  /* الخانة بتفضل شغالة وهو مستني: زرار الإيقاف هو اللي بيتعامل مع الانتظار */
  var input = $("#chatInput");
  if(input) input.disabled = false;
  var btn = $(".chat-form button[type='submit']");
  if(btn) btn.disabled = false;
  $all(".chat-mode-btn").forEach(function(b){ b.disabled = on; });
}
function sendAiRequest(req){
  /* المهلة للطلب كله: اللي فاضل من الـ30 ثانية هو اللي المحاولة دي
     تاخده، فإعادة أو احتياطي بعد مهلة منتهية مبيبدأش أصلاً. */
  var waitMs = req.deadline ? req.deadline - Date.now() : (req.timeoutMs || 30000);
  if(waitMs <= 0){
    var err0 = new Error("timeout"); err0.aiTimeout = true;
    return Promise.reject(err0);
  }
  if(hasAiBridge()) return aiViaBridge(req);
  var controller = (typeof AbortController !== "undefined") ? new AbortController() : null;
  if(controller) req.options.signal = controller.signal;
  aiActiveController = controller;
  var fetchPromise = fetch(req.url, req.options).then(function(res){
    return res.text().then(function(text){
      return { status:res.status, text:text };
    });
  });
  /* سباق مهلة حتى لو AbortController مش متاح أو قراءة الرد علّقت،
     والرد اللي يوصل بعد المهلة بيترمي. */
  return new Promise(function(resolve, reject){
    var timer = setTimeout(function(){
      if(controller){ try{ controller.abort(); }catch(e){} }
      var err = new Error("timeout"); err.aiTimeout = true;
      reject(err);
    }, waitMs);
    fetchPromise.then(function(result){
      clearTimeout(timer); resolve(result);
    }, function(err){
      clearTimeout(timer); reject(err);
    });
  });
}
/* ---------- الرد بيوصل حرف بحرف (streaming) ----------
   الطلب بيتبعت بصيغة البث للمزوّد، والنص بيترسم أول بأول بدل ما
   نستنى الرد كامل. جوه تطبيق الأندرويد الطلب بيروح للجسر اللي
   بيرجّع الرد كامل، فبنسيب المسار القديم زي ما هو هناك. */
function aiStreamingOk(){
  return !hasAiBridge() && typeof fetch === "function" &&
    typeof TextDecoder !== "undefined";
}
function aiStreamUrl(req){
  if(req.provider === "gemini")
    return req.url.replace(/:generateContent/, ":streamGenerateContent") +
      (req.url.indexOf("?") >= 0 ? "&alt=sse" : "?alt=sse");
  return req.url;
}
function aiStreamBody(req){
  if(req.provider === "gemini") return req.options.body;
  try{
    var payload = JSON.parse(req.options.body);
    payload.stream = true;
    return JSON.stringify(payload);
  }catch(e){ return req.options.body; }
}
function aiSseText(provider, obj){
  if(!obj || typeof obj !== "object") return "";
  if(provider === "gemini"){
    var parts = obj.candidates && obj.candidates[0] &&
      obj.candidates[0].content && obj.candidates[0].content.parts;
    if(!parts || !parts.length) return "";
    return parts.filter(function(p){ return p && !p.thought; })
      .map(function(p){ return p.text || ""; }).join("");
  }
  var ch = obj.choices && obj.choices[0];
  if(!ch) return "";
  var d = ch.delta || ch.message || {};
  var c = d.content;
  if(Array.isArray(c))
    c = c.map(function(x){ return x && typeof x.text === "string" ? x.text : ""; }).join("");
  return typeof c === "string" ? c : "";
}
function aiSseTruncated(provider, obj){
  if(provider === "gemini"){
    var c = obj && obj.candidates && obj.candidates[0];
    return !!c && c.finishReason === "MAX_TOKENS";
  }
  var ch = obj && obj.choices && obj.choices[0];
  return !!ch && ch.finish_reason === "length";
}
function aiConsumeSse(provider, chunk, state, onDelta){
  state.buf += chunk;
  var idx;
  while((idx = state.buf.indexOf("\n")) >= 0){
    var line = state.buf.slice(0, idx).replace(/\r$/, "");
    state.buf = state.buf.slice(idx + 1);
    line = line.trim();
    if(!line || line.charAt(0) === ":") continue;
    if(line.indexOf("data:") !== 0) continue;
    var payload = line.slice(5).trim();
    if(!payload || payload === "[DONE]") continue;
    var obj = null;
    try{ obj = JSON.parse(payload); }catch(e){ continue; }
    var piece = aiSseText(provider, obj);
    if(piece){
      state.text += piece;
      if(onDelta) onDelta(piece);
    }
    if(aiSseTruncated(provider, obj)) state.truncated = true;
  }
}

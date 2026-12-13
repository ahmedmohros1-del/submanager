/* AI requests 3/3: stream request, partial text, painting. Split from app2.js, loads after app12.js. */
function sendAiStreamRequest(req, onDelta){
  var waitMs = req.deadline ? req.deadline - Date.now() : (req.timeoutMs || 30000);
  if(waitMs <= 0){
    var e0 = new Error("timeout"); e0.aiTimeout = true;
    return Promise.reject(e0);
  }
  var controller = (typeof AbortController !== "undefined") ? new AbortController() : null;
  aiActiveController = controller;
  var options = { method: req.options.method, headers: req.options.headers,
    body: aiStreamBody(req) };
  if(controller) options.signal = controller.signal;
  var state = { buf:"", text:"", truncated:false };
  var done = false;
  return new Promise(function(resolve, reject){
    var timer = setTimeout(function(){
      if(done) return;
      done = true;
      if(controller){ try{ controller.abort(); }catch(e){} }
      var err = new Error("timeout"); err.aiTimeout = true;
      reject(err);
    }, waitMs);
    function finish(result){ if(done) return; done = true; clearTimeout(timer); resolve(result); }
    function fail(err){ if(done) return; done = true; clearTimeout(timer); reject(err); }
    fetch(aiStreamUrl(req), options).then(function(res){
      if(!res.ok){
        return res.text().then(function(t){
          finish({ status:res.status, text:t, streamed:true, truncated:false });
        });
      }
      /* متصفح من غير بث: بنقرا الرد كامل ونفكك أحداثه بنفس الطريقة. */
      if(!res.body || typeof res.body.getReader !== "function"){
        return res.text().then(function(t){
          var st = { buf:"", text:"", truncated:false };
          aiConsumeSse(req.provider, t, st, null);
          finish({ status:res.status, text:st.text, streamed:true, truncated:st.truncated });
        });
      }
      var reader = res.body.getReader();
      var decoder = new TextDecoder("utf-8");
      function pump(){
        return reader.read().then(function(r){
          if(r.done){
            finish({ status:res.status, text:state.text, streamed:true,
              truncated:state.truncated });
            return;
          }
          aiConsumeSse(req.provider,
            decoder.decode(r.value, { stream:true }), state, onDelta);
          return pump();
        });
      }
      return pump();
    }).catch(fail);
  });
}
function aiCall(req, onDelta){
  if(onDelta && aiStreamingOk()) return sendAiStreamRequest(req, onDelta);
  return sendAiRequest(req);
}
/* النص الظاهر أثناء البث: كتل [[ACTION]] بتتشال وهي بتوصل،
   فالمستخدم عمره ما يشوف الأمر الخام. */
function aiTrimPartialMarker(text){
  /* علامة [[ACTION]] اللي لسه بتوصل حرف حرف بتتقص، عشان ما تظهرش
     نص خام في الشات أثناء البث. */
  var lower = String(text || "").toLowerCase();
  var open = lower.lastIndexOf("[[");
  if(open < 0) return text;
  var tail = lower.slice(open);
  if(tail.length <= 11 &&
     ("[[action]]".indexOf(tail) === 0 || "[[/action]]".indexOf(tail) === 0))
    return text.slice(0, open);
  return text;
}
function visibleStreamText(raw){
  var text = String(raw || "");
  text = text.replace(/\[\[ACTION\]\][\s\S]*?\[\[\/ACTION\]\]/gi, " ");
  var open = text.toLowerCase().lastIndexOf("[[action]]");
  if(open >= 0) text = text.slice(0, open);
  text = text.replace(/\[\[\/?ACTION\]\]/gi, " ");
  text = aiTrimPartialMarker(text);
  text = text.replace(/\*\*/g, "");
  return text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
/* محاولة جديدة (إعادة أو مزوّد بديل) لازم تبدأ من نص فاضي، وإلا بث
   المحاولة التانية يتلزق في نص المحاولة الأولى ويطلع رد مخلوط. */
function resetStream(placeholder){
  try{
    if(!placeholder) return;
    placeholder.streamRaw = "";
    placeholder.lastPaint = 0;
    placeholder.text = "بيفكر…";
    if(typeof renderChatMessages === "function") renderChatMessages();
  }catch(e){}
}
function paintStream(placeholder, snap, piece){
  if(!placeholder || !aiSnapshotCurrent(snap)) return;
  placeholder.streamRaw = (placeholder.streamRaw || "") + piece;
  var now = Date.now();
  if(placeholder.lastPaint && now - placeholder.lastPaint < 80) return;
  placeholder.lastPaint = now;
  placeholder.text = visibleStreamText(placeholder.streamRaw) || "…";
  renderChatMessages();
}

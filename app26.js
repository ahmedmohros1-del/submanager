/* حاجتين مكانوش مدعومين:
   ١) تغيير نهاية اشتراك بتاريخ («غير نهاية اشتراك محمود لـ ٢٠ يناير») — كان
      بيرد كأنه سؤال عن مين هيخلص. بقى بيطلع بطاقة تعديل بتاريخ النهاية.
   ٢) «مين العملاء اللي من غير رقم» — بقى بيعرض الأسماء فعلاً. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function pushBot(text){
    chatMessages.push({ who: "bot", text: text });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function namesIn(text){
    var q = norm(text), out = [];
    try{
      (state.customers || []).forEach(function(c){
        var n = norm(c.name);
        if(n && q.indexOf(n) >= 0) out.push(c.name);
      });
    }catch(e){}
    return out;
  }
  function noPhoneAnswer(text){
    var q = norm(text);
    if(!/(من غير رقم|بدون رقم|مفيهومش رقم|معهومش رقم|ليس عندهم رقم)/.test(q)) return "";
    if(!/عميل|عملاء/.test(q)) return "";
    var all = state.customers || [];
    var none = all.filter(function(c){ return !String(c.phone || "").trim(); });
    if(!none.length) return "كل العملاء المسجلين عندهم أرقام (" + all.length + (all.length === 2 ? " عميلين)." : (all.length >= 3 && all.length <= 10 ? " عملاء)." : " عميل)."));
    return "من غير رقم: " + none.map(function(c){ return c.name; }).join("، ") +
      " (" + none.length + " من " + all.length + ").";
  }
  function endDateAnswer(text){
    var q = norm(text);
    if(!/(اشتراك|الاشتراك)/.test(q)) return "";
    if(!/(نهايه|نهاية|تاريخ|ميعاد|يخلص|تنتهي|ينتهي)/.test(q)) return "";
    if(!/(غير|عدل|خلي|خلى|ظبط|اضبط)/.test(q)) return "";
    if(typeof parseChatDate !== "function" || typeof aiEmitAction !== "function") return "";
    var names = namesIn(text);
    if(names.length !== 1) return "";
    var d = null;
    try{ d = parseChatDate(norm(text)); }catch(e){ d = null; }
    if(!d || d.invalid || !d.from) return "";
    aiEmitAction({ type: "edit_subscription", customer: names[0], end: d.from });
    return "__EMITTED__";
  }

  window.sendChat = function(text){
    try{
      var n = noPhoneAnswer(text);
      if(n){ pushBot(n); return; }
    }catch(e){}
    try{
      var e2 = endDateAnswer(text);
      if(e2 === "__EMITTED__") return;
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

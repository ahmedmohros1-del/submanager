/* تفكير الموديل مبيوصلش لأحمد: بعض الردود بتيجي فيها جمل تفكير إنجليزي
   («Wait, I shouldn't say…») وسط الكلام العربي، أو رد مقطوع في نص جملة.
   هنا بننضّف نص الموديل قبل ما يظهر في الفقاعة، وبنسيب تحذير القطع في
   سطر لوحده عشان يبان صادق مش مدسوس في الكلام. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app62) return;
  window.__app62 = 1;
  var TRUNC = "⚠️ الرد اتقطع";
  var THINK = /(?:^|[\s(])(wait|hmm+|okay|ok|actually|let me|let's|i should|i shouldn't|i need to|i will|i'll|i executed|i can't|the user|they want|we need)\b[^)\n]{0,200}/gi;
  function latinCount(s){ return (s.match(/[A-Za-z]/g) || []).length; }
  function arabicCount(s){ return (s.match(/[\u0600-\u06FF]/g) || []).length; }
  function cleanBody(text){
    var s = String(text == null ? "" : text);
    /* ١) جملة تفكير إنجليزي (بين قوسين أو مفتوحة) */
    s = s.replace(THINK, " ");
    /* ٢) أي أرجومنتس أو JSON أو أثر استدعاء أداة ميتعرضش خالص:
       مفاتيح بين علامات اقتباس، isNewCustomer=false، أقواس، باك-تيك. */
    s = s.split("\n").filter(function(ln){
      var t = String(ln || "");
      if(/"[A-Za-z_][A-Za-z0-9_]*"\s*:/.test(t)) return false;               /* "key": value */
      if(/\b[A-Za-z_][A-Za-z0-9_]*\s*=\s*(true|false|null|\d+)/i.test(t)) return false; /* key=false */
      if(/[{}]/.test(t) && /["':]/.test(t)) return false;                       /* قوسين + مفاتيح */
      if(/(function_call|tool_call|arguments|tool_calls|"type"\s*:)/i.test(t)) return false;
      if((t.match(/`/g) || []).length >= 2 && /[A-Za-z]/.test(t)) return false;  /* `code` */
      return true;
    }).join("\n");
    s = s.replace(/`+/g, "");
    /* ٣) سطر إنجليزي بحروف لاتينية كتير وسط رد عربي = تفكير مش رد */
    s = s.split("\n").filter(function(ln){
      var L = latinCount(ln), A = arabicCount(ln);
      if(L >= 12 && L > A * 2) return false;
      return true;
    }).join("\n");
    /* ٣) أي بقايا أقواس فاضية أو مسافات زيادة */
    s = s.replace(/\(\s*\)/g, " ").replace(/[ \t]{2,}/g, " ")
      .replace(/\s+([،.!؟])/g, "$1").replace(/\n{3,}/g, "\n\n").trim();
    /* بقايا قوس مقفول أو شرطة بعد شيل جملة التفكير */
    s = s.replace(/^[\s)»\-\u2014،.,:;]+/, "").replace(/\s+\u2014\s+/g, " — ").trim();
    return s;
  }
  function cutPartialSentence(text){
    /* الرد المقطوع ميعرضش نص جملة ناقصة كأنها كاملة */
    var t = String(text || "").trim();
    if(!t) return t;
    if(/[.!؟]$/.test(t)) return t;
    var cut = Math.max(t.lastIndexOf("."), t.lastIndexOf("؟"), t.lastIndexOf("!"), t.lastIndexOf("\n"));
    if(cut > 12) return t.slice(0, cut + 1).trim();
    /* مفيش جملة كاملة: نقف عند آخر فاصلة أو مسافة ونعلّم القطع */
    var comma = Math.max(t.lastIndexOf("،"), t.lastIndexOf(","));
    if(comma > 12) return t.slice(0, comma + 1).trim() + " …";
    var sp = t.lastIndexOf(" ");
    if(sp > 12) return t.slice(0, sp).trim() + " …";
    return t + " …";
  }
  function sanitize(text){
    var raw = String(text == null ? "" : text);
    var truncated = raw.indexOf(TRUNC) >= 0;
    var body = truncated ? raw.split(TRUNC)[0] : raw;
    body = cleanBody(body);
    if(truncated) body = cutPartialSentence(body);
    if(!body) body = "معلش، مكنتش واضح. اسألني تاني وأنا أجاوبك من بياناتك.";
    return truncated ? body + "\n" + TRUNC + "، اسألني أكمّل أو اختصر السؤال." : body;
  }
  window.__smCleanModelText = sanitize;
  /* رد بمدة بس بعد بطاقة «أضيف عميل؟»: بنكمّل سؤال الاشتراك بدل ما نعيد
     السؤال نفسه، ومن غير أي كتابة قبل زر تنفيذ. */
  var origSend = window.sendChat;
  if(typeof origSend === "function"){
    window.sendChat = function(text){
      try{
        var q = (typeof normalizeChatText === "function")
          ? normalizeChatText(String(text || "")).replace(/\s+/g, " ").trim()
          : String(text || "").trim();
        if(/^(شهر|شهرين|تلات شهور|3 شهور|ثلاث شهور|ست شهور|6 شهور|سنه|سنة|سنتين|سنه كامله|12 شهر|اسبوع|أسبوع)$/.test(q)){
          var card = null;
          for(var i = chatMessages.length - 1; i >= 0; i--){
            var m = chatMessages[i];
            if(m && m.action){ card = m; break; }
          }
          if(card && card.actionState === "pending" && card.action && card.action.type === "add_customer"){
            var nm = String(card.action.name || "");
            var months = /شهرين/.test(q) ? 2 : (/(3|تلات|ثلاث)/.test(q) ? 3 : (/(6|ست)/.test(q) ? 6 : 1));
            try{
              aiPendingAdd = { fields:{ name:nm, phone:String(card.action.phone || ""), months:months },
                mode:"subscription", asked:"الخدمة والسعر" };
            }catch(e){}
            chatMessages.push({ who:"bot", source:"local",
              text:"تمام، " + (nm || "العميل") + " اشتراكه إيه وبكام؟ (المدة " +
                (months === 1 ? "شهر" : months + " شهور") + ")\nوبطاقة العميل فوق مستنية ضغطة تنفيذ." });
            if(typeof renderChatMessages === "function") renderChatMessages();
            return;
          }
        }
      }catch(e){}
      return origSend.apply(this, arguments);
    };
  }
  var orig = window.finishAiReply;
  if(typeof orig === "function"){
    window.finishAiReply = function(placeholder, snap){
      try{
        if(placeholder && typeof placeholder.text === "string" && !placeholder.action)
          placeholder.text = sanitize(placeholder.text);
      }catch(e){}
      return orig.apply(this, arguments);
    };
  }
})();

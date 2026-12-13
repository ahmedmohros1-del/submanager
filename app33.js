/* «ضيف حساب نتفليكس جديد» و«ضيف حساب نتفليكس تاني» كانوا بيتقروا كسؤال
   تجديد. دلوقتي بيفتحوا بطاقة حساب رئيسي جديد بنفس شكل الجملة الكاملة:
   المنصة، تاريخ الانتهاء، الأماكن، وتكلفة التجديد. */
/* تحميل ملفات الردود الإضافية من غير ما نلمس index.html */
(function(){
  if(typeof document === "undefined" || window.__app35) return;
  window.__app35 = 1;
  var s = document.createElement("script");
  s.src = "app35.js"; s.async = false;
  document.head.appendChild(s);
})();
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function pushBot(text){
    chatMessages.push({ who: "bot", text: text });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function platformIn(q){
    var found = "";
    try{
      (state.platforms || []).forEach(function(pl){
        var n = norm(pl.name);
        if(n && q.indexOf(n) >= 0 && !found) found = pl;
      });
    }catch(e){}
    if(found) return found;
    try{
      var names = (typeof aiKnownServiceNames === "function") ? aiKnownServiceNames() : [];
      for(var i = 0; i < names.length; i++){
        if(norm(names[i]) && q.indexOf(norm(names[i])) >= 0) return { name: names[i], plans: [] };
      }
    }catch(e){}
    return null;
  }
  function uniqueName(plat){
    var base = plat + " رئيسي";
    var used = {};
    try{ (state.accounts || []).forEach(function(a){ used[norm(a.name)] = 1; }); }catch(e){}
    if(!used[norm(base)]) return base;
    for(var i = 2; i < 30; i++){
      var cand = plat + " " + i;
      if(!used[norm(cand)]) return cand;
    }
    return base + " " + Date.now();
  }

  function canonName(q, plat){
    var d = plat.name;
    try{
      var c = (typeof aiMatchService === "function") ? aiMatchService(q) : "";
      if(c) d = c;
    }catch(e){}
    return d;
  }
  window.sendChat = function(text){
    try{
      var q = norm(text);
      /* «امسح حساب نتفليكس» بيفتح بطاقة حذف الحساب الرئيسي على المنصة دي */
      if(/(^|\s)(امسح|احذف|شيل|مسح|حذف)(\s|$)/.test(q) && /حساب/.test(q) &&
         typeof aiEmitAction === "function"){
        var delPlat = platformIn(q), hasCust = false;
        try{
          (state.customers || []).forEach(function(c){
            var n = norm(c.name);
            if(n && q.indexOf(n) >= 0) hasCust = true;
          });
        }catch(e){}
        if(delPlat && !hasCust && !/عميل|اشتراك/.test(q)){
          var dn = norm(canonName(q, delPlat));
          var dacc = (state.accounts || []).filter(function(a){
            var pn = "";
            try{
              pn = (typeof accountPlatformName === "function") ? accountPlatformName(a) : (a.platformName || "");
            }catch(e){ pn = a.platformName || ""; }
            return norm(pn) === dn || norm(a.name || "").indexOf(dn) >= 0;
          });
          if(!dacc.length){
            pushBot("مفيش حساب رئيسي على " + canonName(q, delPlat) + " عندك.");
            return;
          }
          if(dacc.length > 1){
            pushBot("عندك " + dacc.length + " حسابات رئيسية على " + canonName(q, delPlat) +
              ": " + dacc.map(function(a){ return "«" + a.name + "»"; }).join("، ") +
              ". اكتب اسم الحساب اللي عايز تمسحه.");
            return;
          }
          aiEmitAction({ type: "delete_account", account: dacc[0].name });
          return;
        }
      }
      /* «غير ملاحظة خالد لـ بيدفع متأخر» / «امسح ملاحظة خالد» */
      var raw = String(text == null ? "" : text).trim();
      var mNote = raw.match(/^(?:غير|غيّر|غيًر|عدل|عدّل|بدل)\s+(?:ال)?ملاحظ[هة]\s+(?:ال)?(.+?)\s+(?:ل|ب|على|علي|الي|إلى|:)\s*(.{2,})$/);
      if(mNote && typeof aiEmitAction === "function"){
        aiEmitAction({ type: "edit_customer", customer: mNote[1].trim(),
          notes: mNote[2].replace(/^[\u0640\-\s:]+/, "").trim() });
        return;
      }
      var mNote2 = raw.match(/^(?:امسح|احذف|شيل)\s+(?:ال)?ملاحظ[هة]\s+(?:ال)?(.+?)\s*$/);
      if(mNote2 && typeof aiEmitAction === "function"){
        aiEmitAction({ type: "edit_customer", customer: mNote2[1].trim(), notes: "" });
        return;
      }
      if(/(^|\s)(ضيف|اضف|أضف|عايز اضيف|محتاج اضيف)(\s|$)/.test(q) &&
         /حساب/.test(q) && !/جدد|تجديد/.test(q) &&
         typeof aiEmitAction === "function"){
        var plat = platformIn(q);
        if(!plat){
          pushBot("الحساب الجديد على أي منصة؟ اكتب مثلًا: «ضيف حساب نتفليكس جديد».");
          return;
        }
        var cost = 0;
        try{
          var plans = (plat.plans || []).filter(function(pl){ return Number(pl.cost) > 0; });
          if(plans.length) cost = Number(plans[0].cost);
        }catch(e){}
        var end = (typeof addMonths === "function" && typeof todayStr === "function")
          ? addMonths(todayStr(), 1) : "";
        /* الاسم يتبع اسم المنصة المعروض في البطاقة، مش الاسم العربي */
        var display = canonName(q, plat);
        aiEmitAction({ type: "add_account", platform: plat.name, name: uniqueName(display),
          end: end, seats: 5, renewalCost: cost });
        return;
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

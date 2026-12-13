/* «ضيف حساب نتفليكس جديد» و«ضيف حساب نتفليكس تاني» كانوا بيتقروا كسؤال
   تجديد. دلوقتي بيفتحوا بطاقة حساب رئيسي جديد بنفس شكل الجملة الكاملة:
   المنصة، تاريخ الانتهاء، الأماكن، وتكلفة التجديد. */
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

  window.sendChat = function(text){
    try{
      var q = norm(text);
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
        var display = plat.name;
        try{
          var canon = (typeof aiMatchService === "function") ? aiMatchService(q) : "";
          if(canon) display = canon;
        }catch(e){}
        aiEmitAction({ type: "add_account", platform: plat.name, name: uniqueName(display),
          end: end, seats: 5, renewalCost: cost });
        return;
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

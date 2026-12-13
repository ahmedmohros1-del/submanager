/* «ضيف عميل» وبعد سؤال «أضيف إيه؟»: البوت كان بيروح للموديل ويقول
   «مش قادر أضيف من هنا». دلوقتي بيسأل الاسم محليًا وبيفتح البطاقة. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;
  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function say(text){
    chatMessages.push({ who:"bot", text:text, source:"local" });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  var wantName = false;
  function askingType(){
    try{
      return !!(typeof aiPendingAdd !== "undefined" && aiPendingAdd &&
        /نوع الإضافه|نوع الاضافه|أضيف إيه/.test(String(aiPendingAdd.asked || "") + " " + norm("أضيف إيه")));
    }catch(e){ return false; }
  }
  function isBareCustomer(q){
    return /^(عميل|عميل جديد|زبون|زبون جديد|عميل جديده|عميله|واحد عميل)(\s|$)/.test(q) && q.split(/\s+/).length <= 3;
  }
  function looksLikeName(q){
    if(/\d/.test(q)) return false;
    if(q.split(/\s+/).length > 4) return false;
    if(/(ضيف|اضف|امسح|احذف|عدل|غير|سجل|دفع|بعت|بيع|مصروف|جدد|الغي|اشترك|كام|مين|امتى|فين|ليه|ازاي|ايه|فاضي|تعبان|شكرا|ازيك|اهلا)/.test(q)) return false;
    return q.length >= 2;
  }
  window.sendChat = function(text){
    try{
      var q = norm(text);
      var lastBot = "";
      try{
        for(var bi = chatMessages.length - 1; bi >= 0; bi--){
          var bm = chatMessages[bi];
          if(bm && bm.who === "bot" && !bm.thinking){ lastBot = String(bm.text || ""); break; }
        }
      }catch(e){}
      /* «ضيف حساب» ثم اسم المنصة: بطاقة الحساب الرئيسي، مش اشتراك */
      if(/الحساب الجديد على/.test(lastBot)){
        var plat = null;
        try{
          (state.platforms || []).forEach(function(p){
            var pn = norm(p.name);
            if(!plat && pn && q.indexOf(pn) >= 0) plat = p;
          });
        }catch(e){}
        if(!plat){
          try{
            var canonP = (typeof aiMatchService === "function") ? aiMatchService(q) : "";
            if(canonP) plat = { name: canonP, plans: [] };
          }catch(e){}
        }
        if(plat && typeof aiEmitAction === "function"){
          var nm = plat.name + " رئيسي";
          try{
            (state.accounts || []).forEach(function(a){
              if(norm(a.name) === norm(nm)) nm = plat.name + " 2";
            });
          }catch(e){}
          var cost = 0;
          try{
            var plans = (plat.plans || []).filter(function(pl){ return Number(pl.cost) > 0; });
            if(plans.length) cost = Number(plans[0].cost);
          }catch(e){}
          aiEmitAction({ type:"add_account", platform: plat.name, name: nm,
            end: (typeof addMonths === "function" && typeof todayStr === "function")
              ? addMonths(todayStr(), 1) : "",
            seats: 5, renewalCost: cost });
          return;
        }
      }
      /* «ضيف عميل» من غير اسم: نسأل الاسم على طول */
      if(!wantName && /(^|\s)(ضيف|اضف|اضيف|سجل)(\s|$)/.test(q) && /(عميل|زبون)/.test(q) &&
         !/اشتراك/.test(q) && !/\d/.test(q) && q.split(/\s+/).length <= 4 &&
         !(typeof aiKnownCustomerIn === "function" && aiKnownCustomerIn(q))){
        wantName = true;
        say("اسم العميل إيه؟");
        return;
      }
      /* بعد سؤال «أضيف إيه؟» وجواب «عميل» */
      if(askingType() && isBareCustomer(q)){
        try{ if(typeof aiPendingAdd !== "undefined" && aiPendingAdd) aiPendingAdd.mode = "customer"; }catch(e){}
        wantName = true;
        say("اسم العميل إيه؟");
        return;
      }
      var askedNameMsg = /اسم العميل/.test(lastBot);
      var pend = null;
      try{ pend = (typeof aiPendingAdd !== "undefined") ? aiPendingAdd : null; }catch(e){}
      var askedName = !!(pend && /اسم/.test(String(pend.asked || "")) && !/اشتراك|منصه|منصة|سعر/.test(String(pend.asked || "")));
      if((wantName || askedName || askedNameMsg) && looksLikeName(q)){
        wantName = false;
        try{ if(typeof aiPendingAdd !== "undefined") aiPendingAdd = null; }catch(e){}
        if(typeof aiEmitAction === "function"){
          /* «اسمه ياسر» اسمه «ياسر» مش «اسمه ياسر» (بند ١٣) */
          var nmRaw = String(text || "").trim();
          var nmClean = nmRaw.replace(/^(?:الاسم|اسمه|اسمها|اسمي|اسمى|اسم)\s*[:：]?\s*/, "").trim();
          if(!nmClean) nmClean = nmRaw;
          try{
            var af = (typeof aiAddFields === "function") ? aiAddFields(nmClean) : null;
            if(af && af.name) nmClean = af.name;
          }catch(e){}
          aiEmitAction({ type:"add_customer", name: nmClean, phone:"" });
          return;
        }
      }
      wantName = false;
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

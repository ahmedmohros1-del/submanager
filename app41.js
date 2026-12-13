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
      /* آخر رد للبوت بيسأل عن الاسم؟ */
      var lastBot = "";
      try{
        for(var i = chatMessages.length - 1; i >= 0; i--){
          var m = chatMessages[i];
          if(m && m.who === "bot" && !m.thinking){ lastBot = String(m.text || ""); break; }
        }
      }catch(e){}
      var askedNameMsg = /اسم العميل/.test(lastBot);
      var pend = null;
      try{ pend = (typeof aiPendingAdd !== "undefined") ? aiPendingAdd : null; }catch(e){}
      var askedName = !!(pend && /اسم/.test(String(pend.asked || "")) && !/اشتراك|منصه|منصة|سعر/.test(String(pend.asked || "")));
      if((wantName || askedName || askedNameMsg) && looksLikeName(q)){
        wantName = false;
        try{ if(typeof aiPendingAdd !== "undefined") aiPendingAdd = null; }catch(e){}
        if(typeof aiEmitAction === "function"){
          aiEmitAction({ type:"add_customer", name: text.trim(), phone:"" });
          return;
        }
      }
      wantName = false;
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

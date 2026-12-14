/* app77: قرار أحمد — مفيش أي رد من الجهاز خالص.
   كل رد لازم ييجي من الموديل. لو الموديل فشل أو مفيش مفتاح، التطبيق
   ميعرضش أي إجابة محلية ولا علامة «من الجهاز» — بس تنبيه قصير.
   الملف بيتحمّل بعد كل الملفات وبيستبدل نقطة الدخول، فالملفات المحلية
   اللي بترد من الجهاز مبقتش توصل للمستخدم (الكود لسه موجود، بس مش شغال). */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app77) return;
  window.__app77 = 1;
  window.SM_DEVICE_OFF = true;

  function hasKey(){
    try{
      if(typeof aiKey === "function" && aiKey()) return true;
      if(typeof groqKey === "function" && groqKey()) return true;
    }catch(e){}
    return false;
  }
  function say(t){ try{ if(typeof toast === "function") toast(t); }catch(e){} }
  function render(){ try{ if(typeof renderChatMessages === "function") renderChatMessages(); }catch(e){} }
  function focusInput(){ try{ var i = document.getElementById("chatInput"); if(i && typeof chatOpen !== "undefined" && chatOpen) i.focus(); }catch(e){} }

  /* بينده عليها مسار فشل الموديل في app2: مفيش إجابة، بس تنبيه */
  window.SM_noReply = function(placeholder, kind){
    try{
      if(placeholder){
        var i = chatMessages.indexOf(placeholder);
        if(i >= 0) chatMessages.splice(i, 1);
      }
    }catch(e){}
    try{ if(typeof setChatBusy === "function") setChatBusy(false); }catch(e){}
    render();
    if(kind === "no-key") say("محتاج مفتاح الموديل من الإعدادات ⚙️ قسم «البوت الذكي».");
    else if(kind === "quota") say("الموديل مش متاح دلوقتي (الرصيد خلص). جرّب تاني بعد شوية.");
    else say("مفيش رد من الموديل دلوقتي — جرّب تاني.");
    focusInput();
  };

  /* المسار الحتمي بتاع الأوامر والبطاقات (اللي كان شغال) بنحتفظ بيه:
     قرار أحمد: الجهاز مسؤول عن الأوامر والبطاقات، والموديل للمحادثة. */
  var deviceChain = (typeof window.sendChat === "function") ? window.sendChat : function(){};
  function kindOf(text){
    try{
      if(typeof aiBundleKind !== "function") return "chat";
      var n = (typeof normalizeChatText === "function") ? normalizeChatText(String(text||"")) : String(text||"");
      return aiBundleKind(n);
    }catch(e){ return "chat"; }
  }
  /* الأوامر للجهاز دايمًا. أسئلة بياناته كمان للجهاز لو مفيش مفتاح،
     عشان التطبيق ميبقاش أخرس من غير موديل — الكلام العادي بس للموديل. */
  function toDevice(text){
    var k = kindOf(text);
    if(k === "command") return true;
    if(k === "data" && !hasKey()) return true;
    return false;
  }
  window.sendChat = function(text){
    if(toDevice(text)) return deviceChain.apply(this, arguments);
    text = String(text || "").trim().slice(0, 300);
    if(!text || !state) return;
    try{
      if(typeof chatBusy !== "undefined" && chatBusy && chatMessages.some(function(m){ return m.thinking; })){
        say("استنى الرد الأول، أو دوس إيقاف");
        return;
      }
    }catch(e){}
    try{ if(typeof chatBusy !== "undefined") chatBusy = false; }catch(e){}
    chatMessages.push({ who:"user", text:text });
    var input = document.getElementById("chatInput");
    if(input) input.value = "";
    render();
    if(!hasKey()){ window.SM_noReply(null, "no-key"); return; }
    /* عدد البطاقات قبل الدور: لو الرد اترفض واتعاد توليده، بنشيل بطاقات
       المحاولة الأولى عشان ميتكررش نفس البطاقة. */
    try{ window.__smCardsAtTurnStart = chatMessages.filter(function(m){ return !!m.action; }).length; }catch(e){}
    try{ window.__smCardSuppressed = false; }catch(e){}
    var placeholder = { who:"bot", text:"بيفكر…", thinking:true };
    chatMessages.push(placeholder);
    try{ if(typeof setChatBusy === "function") setChatBusy(true); }catch(e){}
    render();
    var generation = (typeof chatGeneration !== "undefined") ? chatGeneration : 0;
    setTimeout(function(){
      try{
        if(typeof chatGeneration !== "undefined" && generation !== chatGeneration) return;
        if(!state) return;
        askAi(placeholder, function(){ return answerQuestion(text); });
      }catch(e){ window.SM_noReply(placeholder, "error"); }
    }, 0);
  };
})();

/* قرار أحمد (٦:٢٤): الموديل أولًا والجهاز احتياطي. طول ما فيه مفتاح، كل
   رسالة تروح للموديل (تحية أو أمر أو سؤال) ومحدش من المسارات المحلية
   يخطفها. المحلي بيشتغل بس لما مفيش مفتاح أو الموديل يفشل، وساعتها
   الرد بيظهر معلّم «من الجهاز». */
(function(){
  if(typeof window === "undefined") return;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function hasKey(){
    try{
      if(typeof aiKey === "function" && aiKey()) return true;
      if(typeof groqKey === "function" && groqKey()) return true;
    }catch(e){}
    return false;
  }
  function render(){ if(typeof renderChatMessages === "function") renderChatMessages(); }
  window.SM_hasModelKey = hasKey;
  window.sendChat = function(text){
    var t = String(text == null ? "" : text).trim().slice(0, 300);
    if(!t || typeof state === "undefined" || !state) return chain.apply(this, arguments);
    if(!hasKey() || typeof askAi !== "function") return chain.apply(this, arguments);
    try{
      if(typeof chatBusy !== "undefined" && chatBusy &&
         chatMessages.some(function(m){ return m.thinking; })) return chain.apply(this, arguments);
      /* الرسالة والخانة زي المسار الأصلي بالظبط */
      chatMessages.push({ who:"user", text:t });
      var input = document.getElementById("chatInput");
      if(input) input.value = "";
      var placeholder = { who:"bot", text:"بيفكر…", thinking:true };
      chatMessages.push(placeholder);
      if(typeof setChatBusy === "function") setChatBusy(true);
      render();
      var generation = (typeof chatGeneration !== "undefined") ? chatGeneration : 0;
      setTimeout(function(){
        try{
          if(generation !== chatGeneration || !state) return;
          askAi(placeholder, function(){ return answerQuestion(t); });
        }catch(e){}
      }, 0);
      return;
    }catch(e){
      return chain.apply(this, arguments);
    }
  };
})();

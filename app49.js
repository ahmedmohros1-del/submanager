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
    /* فيه سؤال معلّق من التطبيق (سعر/مدة/دفعة) أو بطاقة مستنية؟ الرد عليه
       بيتفسّر محلياً ضد السؤال ده — مش نداء موديل ما يعرفش إن فيه حاجة
       مستنية فيرد «قولي اسمه ورقمه» من الأول. */
    /* القاعدة واحدة ومكتوبة في app66: الجهاز بيملك الدور لو فيه سؤال
       معلّق أو كتابة/حذف أو مفيش مفتاح، والموديل بيصيغ الباقي. */
    try{
      if(typeof window.SM_routeTurn === "function" && window.SM_routeTurn(t).route === "device")
        return chain.apply(this, arguments);
    }catch(e){}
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
          askAi(placeholder, function(){
            /* الاحتياطي = نفس السلسلة المحلية (مش answerQuestion لوحده)،
               عشان السلوك والبطاقات يفضلوا زي وضع «مفيش مفتاح». */
            var outText = "", kept = [];
            try{
              var self = window.sendChat;
              window.__smNoUserEcho = 1;
              /* لازم البوت يبقى مش «بيفكر» عشان المسار الأصلي ميرفضش الرسالة */
              try{ placeholder.thinking = false; chatBusy = false; }catch(e){}
              if(typeof setChatBusy === "function") setChatBusy(false);
              var before = chatMessages.slice();
              window.sendChat = chain;
              /* نمنع إعادة نداء الموديل جوه الاحتياطي: الرد المحلي هو اللي
                 المفروض يوصل، مش رسالة خطأ من غير جواب. */
              window.__smForceLocal = 1;
              try{ chain.call(window, t); }catch(e){}
              window.__smForceLocal = 0;
              window.sendChat = self;
              window.__smUserEcho = 0;
              window.__smNoUserEcho = 0;
              /* اللي السلسلة ضافته: بنشيله ونرجّع نصه (والبطاقات تفضل) */
              var added = chatMessages.filter(function(m){ return before.indexOf(m) < 0; });
              for(var i = chatMessages.length - 1; i >= 0; i--){
                if(added.indexOf(chatMessages[i]) >= 0) chatMessages.splice(i, 1);
              }
              added.forEach(function(m){
                if(m && m.action) kept.push(m);
                else if(m && m.who === "bot" && !m.thinking && !outText) outText = String(m.text || "");
              });
              kept.forEach(function(m){ chatMessages.push(m); });
            }catch(e){}
            return outText;
          });
        }catch(e){}
      }, 0);
      return;
    }catch(e){
      return chain.apply(this, arguments);
    }
  };
})();

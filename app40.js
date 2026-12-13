/* الشات الفاضي يفضل فاضي: مفيش رسالة جاهزة بتظهر من غير ما أحمد يسأل.
   الكومپوزر وزرار المسح زي ما هما. */
(function(){
  if(typeof window === "undefined") return;
  window.chatOpenerLine = function(){ return ""; };
  var orig = window.openChat;
  if(typeof orig === "function"){
    window.openChat = function(){
      var out = orig.apply(this, arguments);
      try{
        var changed = false;
        for(var i = chatMessages.length - 1; i >= 0; i--){
          var m = chatMessages[i];
          if(m && (m.opener || (m.who === "bot" && m.source === "local" && !m.action))){
            chatMessages.splice(i, 1);
            changed = true;
          }
        }
        if(changed && typeof renderChatMessages === "function") renderChatMessages();
      }catch(e){}
      return out;
    };
  }
  /* ضغطة مرتين على نفس الرسالة (أو استدعاء مكرر في نفس اللحظة) متعملش
     ردّين: بنتجاهل نفس النص لو جم في أقل من ١٢٠٠ مللي وأول واحد ردّ. */
  var lastText = "", lastAt = 0, lastLen = 0;
  var scOrig2 = window.sendChat;
  if(typeof scOrig2 === "function"){
    window.sendChat = function(text){
      var now = Date.now();
      var t = String(text == null ? "" : text).trim();
      var lastMsg = chatMessages[chatMessages.length - 1];
      /* نفس الرسالة لسه آخر حاجة ومفيش رد عليها: دي ضغطة مكررة */
      if(t && lastMsg && lastMsg.who === "user" &&
         String(lastMsg.text || "").trim() === t && (now - lastAt) < 800) return;
      lastText = t; lastAt = now; lastLen = chatMessages.length;
      return scOrig2.apply(this, arguments);
    };
  }
})();

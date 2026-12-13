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
})();

/* حارس الإرسال: أي مسار محلي بيرد قبل sendChat الأصلي (app60/app63/app64)
   كان ممكن ينسى يضيف فقاعة المستخدم أو يفضّي خانة الكتابة — وده اللي خلّى
   رسالة أحمد تفضل في الخانة ومتظهرش في الشات. هنا بنصلّحها مرة واحدة
   بعد أي رد: لو مفيش فقاعة للمستخدم، بنحطها قبل الرد، والخانة بتتفضى. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app65) return;
  window.__app65 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function inp(){ try{ return document.getElementById("chatInput"); }catch(e){ return null; } }
  function render(){ if(typeof renderChatMessages === "function") renderChatMessages(); }
  window.sendChat = function(text){
    var t = String(text == null ? "" : text);
    var beforeLen = (typeof chatMessages !== "undefined" && chatMessages) ? chatMessages.length : 0;
    var usersBefore = (typeof chatMessages !== "undefined" && chatMessages)
      ? chatMessages.filter(function(m){ return m && m.who === "user"; }).length : 0;
    var res = chain.apply(this, arguments);
    try{
      if(typeof chatMessages === "undefined" || !chatMessages) return res;
      var added = chatMessages.slice(beforeLen);
      var usersAfter = chatMessages.filter(function(m){ return m && m.who === "user"; }).length;
      var gotReply = added.some(function(m){ return m && m.who === "bot" && (m.text || m.action); });
      if(usersAfter === usersBefore && gotReply && t.trim() && !window.__smNoUserEcho){
        var at = beforeLen;
        for(var i = 0; i < added.length; i++){
          if(added[i] && added[i].who === "bot"){ at = beforeLen + i; break; }
        }
        chatMessages.splice(at, 0, { who:"user", text:t });
        var el = inp(); if(el) el.value = "";
        render();
      } else if(usersAfter > usersBefore){
        var el2 = inp(); if(el2 && el2.value) el2.value = "";
      }
    }catch(e){}
    return res;
  };
})();

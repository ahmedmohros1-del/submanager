/* الإرسال: رسالة المستخدم تظهر فورًا والخانة تتفضى، حتى لو الرد جاي من مسار
   محلي بيرجع بدري (تحية، نصيحة، فاتورة...). المسارات دي كانت بتعدّي على
   إضافة الرسالة وتفضية الخانة اللي بيعملهم المسار الأصلي. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;
  function render(){ if(typeof renderChatMessages === "function") renderChatMessages(); }
  window.sendChat = function(text){
    var t = String(text == null ? "" : text).trim().slice(0, 300);
    if(!t || typeof state === "undefined" || !state) return orig.apply(this, arguments);
    /* الاحتياطي بعد فشل الموديل: الرسالة والخانة اتعملوا خلاص */
    if(window.__smNoUserEcho) return orig.apply(this, arguments);
    /* مشغول برد شغال: المسار الأصلي بينبّه المستخدم، مفيش رسالة تتبعت */
    try{
      if(typeof chatBusy !== "undefined" && chatBusy &&
         chatMessages.some(function(m){ return m.thinking; })) return orig.apply(this, arguments);
    }catch(e){}
    var n0 = chatMessages.length;
    var out = orig.apply(this, arguments);
    try{
      var hasUser = false;
      for(var i = n0; i < chatMessages.length; i++){
        var m = chatMessages[i];
        if(m && m.who === "user" && String(m.text || "").trim() === t){ hasUser = true; break; }
      }
      if(!hasUser) chatMessages.splice(n0, 0, { who:"user", text:t });
      var input = document.getElementById("chatInput");
      if(input && input.value) input.value = "";
      render();
    }catch(e){}
    return out;
  };
})();

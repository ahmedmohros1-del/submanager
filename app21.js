/* صياغات شائعة كانت بتتفسر غلط:
   «ضيف ملاحظة لخالد …» كانت بتتحول لإضافة عميل جديد بدل تعديل ملاحظة،
   و«غير سعر اشتراك محمود لـ ٤٥٠» كانت بتتحول لاشتراك جديد وتسأل عن المدة.
   بنصلّح الصياغة قبل ما الرسالة تتفسر، والمعنى ما بيتغيرش. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  function fix(text){
    var s = String(text == null ? "" : text);
    var before = s;
    /* ملاحظة لخالد → ملاحظة على خالد */
    s = s.replace(/(ملاحظ[هة])\s+ل(?=\S)/g, "$1 على ");
    /* غير/غيّر سعر اشتراك → عدل سعر اشتراك */
    s = s.replace(/(^|\s)(غير|غيّر|غَير)\s+سعر\s+(اشتراك|الاشتراك)/g, "$1عدل سعر $3");
    return s === before ? "" : s;
  }

  window.sendChat = function(text){
    var fixed = "";
    try{ fixed = fix(text); }catch(e){}
    if(fixed){
      var out = orig.call(this, fixed);
      try{
        for(var i = chatMessages.length - 1; i >= 0; i--){
          var m = chatMessages[i];
          if(m && m.who === "user" && m.text === fixed){ m.text = String(text); break; }
        }
        if(typeof renderChatMessages === "function") renderChatMessages();
      }catch(e){}
      return out;
    }
    return orig.apply(this, arguments);
  };
})();

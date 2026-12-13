/* أسئلة يومية بسيطة: فاضل كام يوم في الشهر، النهاردة يوم إيه، وكلمة حلوة. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;
  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function say(text){
    chatMessages.push({ who:"bot", text:text, source:"local" });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  var DAYS = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
  window.sendChat = function(text){
    try{
      var q = norm(text);
      if(/(فاضل|باقي|باقى)\s+كام\s+يوم/.test(q) && /شهر/.test(q)){
        var now = new Date();
        var last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        var left = last - now.getDate();
        say(left > 0 ? "فاضل " + left + " يوم في الشهر ده." : "الشهر ده خلص النهاردة.");
        return;
      }
      if(/(النهارده|النهاردة|اليوم)\s+(يوم\s+)?(ايه|إيه|كام)/.test(q) || /^(يوم ايه|تاريخ النهارده|تاريخ النهاردة)$/.test(q)){
        var d = new Date();
        say("النهاردة " + DAYS[d.getDay()] + " " + (typeof fmtDate === "function" ? fmtDate((typeof todayStr === "function" ? todayStr() : "")) : ""));
        return;
      }
      if(/(حاجه حلوه|حاجة حلوة|كلمه حلوه|كلمة حلوة|قولي حاجه|ضحكني|نكته|نكتة)/.test(q)){
        say("شغلك ماشي، وكل يوم بتقفله وانت عارف فلوسك فين. ده مش حظ — ده انت اللي بتعمله 👌");
        return;
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

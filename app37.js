/* أسئلة المتابعة القصيرة: رد مفيد أو سؤال واحد بدل قائمة قدرات. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.answerQuestion;
  if(typeof orig !== "function") return;
  if(typeof document !== "undefined" && !window.__app38){
    window.__app38 = 1;
    var sc0 = document.createElement("script");
    sc0.src = "app38.js"; sc0.async = false;
    document.head.appendChild(sc0);
  }
  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function hasName(q){
    var hit = false;
    try{ (state.customers || []).forEach(function(c){ var n = norm(c.name); if(n && q.indexOf(n) >= 0) hit = true; }); }catch(e){}
    return hit;
  }
  function hasService(q){
    var hit = false;
    try{ (state.platforms || []).forEach(function(p){ var n = norm(p.name); if(n && q.indexOf(n) >= 0) hit = true; }); }catch(e){}
    return hit;
  }
  function isChat(q){
    if(/\d/.test(q)) return false;
    if(/(ضيف|اضف|امسح|احذف|عدل|غير|سجل|دفع|دفعت|بعت|بيع|مصروف|مصاريف|جدد|الغي|الغى|اشترك|رجع)/.test(q)) return false;
    if(/(كام|مين|امتى|فين|قد ايه|قدايه|ليه|ازاي)/.test(q)) return false;
    if(hasName(q) || hasService(q)) return false;
    return q.split(/\s+/).filter(Boolean).length <= 9;
  }
  function topicOf(q){
    if(/تجديد|هيخلص|هتخلص|ميعاد|مواعيد|فتره/.test(q)) return "renew";
    if(/مصاريف|مصروف|تكاليف/.test(q)) return "expenses";
    if(/اماكن|مكان فاضي|حساب رئيسي|سعه/.test(q)) return "seats";
    if(/تسويق|اعلان|زباين جداد|عملاء جداد|انتشار/.test(q)) return "marketing";
    if(/ازود السعر|السعر|اسعار|اغلي|ارخص|خصم/.test(q)) return "price";
    if(/عميل|زبون/.test(q)) return "customer";
    if(/فلوس|مصاريف|قرض|سلف|ميزانيه|تحصيل/.test(q)) return "money";
    if(/وقت|مشغول|فاضي/.test(q)) return "time";
    if(/شغل|بيزنس|تجاره/.test(q)) return "work";
    return "";
  }
  function topicReply(t){
    try{ if(typeof window.SM_TOPIC_REPLY === "function") return window.SM_TOPIC_REPLY(t); }catch(e){}
    return "";
  }
  function shortReply(q){
    try{ if(typeof window.SM_SHORT_REPLY === "function") return window.SM_SHORT_REPLY(q); }catch(e){}
    return "";
  }
  function say(text){
    if(!text) return;
    chatMessages.push({ who:"bot", text:text });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  /* سؤال رأي/نصيحة: بنرد عليه إحنا بدل ما البارسر يحاول يعمل حركة */
  var ADVICE = /(ولا ل[اأ]|ولا لا|ابدا بايه|ابدا منين|تنصحني|انت شايف|رايك|اعمل ايه)/;
  function isAdvice(q){
    if(!ADVICE.test(q)) return false;
    if(/\d/.test(q)) return false;
    if(hasName(q) || hasService(q)) return false;
    return !/(ضيف|امسح|احذف|عدل|سجل|دفع|بعت|بيع|مصروف|جدد|الغي|اشترك|رجع)/.test(q);
  }
  var lastQ = "", curQ = "";
  if(typeof window.sendChat === "function" && !window.sendChat.__recq){
    var scOrig = window.sendChat;
    var scNew = function(text){
      try{
        lastQ = curQ; curQ = norm(text);
        if(isAdvice(curQ)){
          var t = topicOf(curQ) || topicOf(lastQ);
          say(topicReply(t) || shortReply(curQ));
          return;
        }
      }catch(e){}
      return scOrig.apply(this, arguments);
    };
    scNew.__recq = 1;
    window.sendChat = scNew;
  }
  window.answerQuestion = function(raw){
    var out = orig.apply(this, arguments);
    try{
      var q = norm(raw);
      var isHelp = /تحب نبدأ بإيه|تحب نبدأ منين|تحب أشوفلك|تحب إيه الأول|جرّب تقولي أمر|قولي محتاج إيه بالظبط|تحب نبص على إيه|تحب نجرب حاجة/.test(String(out || ""));
      if(isHelp && isChat(q)){
        var t = topicOf(q);
        if(!t && /^(طيب|لا|ولا|و)?\s*(افتكره|افكره|اسيبه|اعمل ايه|ولا ايه|وبعدين|وبعده|ازاي|استنى|اكلمه)/.test(q))
          t = topicOf(lastQ);
        return topicReply(t) || shortReply(q);
      }
    }catch(e){}
    return out;
  };
})();

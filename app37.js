/* أسئلة المتابعة القصيرة اللي مش عن أرقام ولا عملاء («طيب أفتكره ولا اسيبه»)
   كان التطبيق بيرد عليها بقائمة قدرات. دلوقتي بيرد رد قصير مفيد، أو يسأل
   سؤال واحد بسيط بدل القائمة. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.answerQuestion;
  if(typeof orig !== "function") return;

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function hasName(q){
    var hit = false;
    try{
      (state.customers || []).forEach(function(c){
        var n = norm(c.name);
        if(n && q.indexOf(n) >= 0) hit = true;
      });
    }catch(e){}
    return hit;
  }
  function hasService(q){
    var hit = false;
    try{
      (state.platforms || []).forEach(function(p){
        var n = norm(p.name);
        if(n && q.indexOf(n) >= 0) hit = true;
      });
    }catch(e){}
    return hit;
  }
  /* كلام عادي: مفيش أرقام، ولا اسم عميل، ولا خدمة، ولا فعل تسجيل */
  function isChat(q){
    if(/\d/.test(q)) return false;
    if(/(ضيف|اضف|امسح|احذف|عدل|غير|سجل|دفع|دفعت|بعت|بيع|مصروف|مصاريف|جدد|الغي|الغى|اشترك|رجع)/.test(q)) return false;
    if(/(كام|مين|امتى|فين|قد ايه|قدايه|ليه|ازاي)/.test(q)) return false;
    if(hasName(q) || hasService(q)) return false;
    return q.split(/\s+/).filter(Boolean).length <= 9;
  }
  function shortReply(q){
    if(/عميل|زبون/.test(q))
      return "سجّل ملاحظة عليه، وابعتله تذكير واحد بس. لو مردّش في يومين تلاتة، كمّل شغلك وسيبه — الملاحقة مش بتجيب فلوس.";
    if(/فلوس|مصاريف|قرض|سلف|ميزانيه/.test(q))
      return "خلّي الأولوية للفلوس اللي داخلة: حصّل اللي ليك قبل ما تصرف جديد. لو لازم تصرف، حدّد رقم قبل ما تبدأ.";
    if(/وقت|مشغول|فاضي/.test(q))
      return "قسّم شغلك لحاجتين بس النهاردة: حاجة بتجيب فلوس وحاجة مأجلة. الباقي بكرة.";
    if(/شغل|بيزنس|تجاره/.test(q))
      return "أهم حاجة في الشغل: تعرف مين ليه عندك فلوس ومين قرب يخلص، وتقفل الاتنين قبل ما تزوّد حد جديد.";
    return "مش معايا تفاصيل كفاية أفتيك. قولي إيه اللي حصل بالظبط، أو اسألني عن العملاء والفلوس وأنا أجبلك الأرقام.";
  }
  /* بنسجّل آخر رسالة من المستخدم عشان سؤال المتابعة يعرف بيكمّل على إيه.
     الرسائل بتوصل هنا الأول لأن الملف ده بيتحمّل بعد app35/app36. */
  var lastQ = "", curQ = "";
  if(typeof window.sendChat === "function" && !window.sendChat.__recq){
    var scOrig = window.sendChat;
    var scNew = function(text){
      try{ lastQ = curQ; curQ = norm(text); }catch(e){}
      return scOrig.apply(this, arguments);
    };
    scNew.__recq = 1;
    window.sendChat = scNew;
  }
  function topicOf(q){
    if(/عميل|زبون/.test(q)) return "customer";
    if(/فلوس|مصاريف|قرض|سلف|ميزانيه/.test(q)) return "money";
    if(/وقت|مشغول|فاضي/.test(q)) return "time";
    if(/شغل|بيزنس|تجاره/.test(q)) return "work";
    return "";
  }
  function topicReply(t){
    if(t === "customer") return "لو لسه بيفكر، ابعتله تذكير واحد وحدّد ميعاد. لو مردّش في يومين تلاتة سيبه وكمّل — الملاحقة مش بتجيب فلوس.";
    if(t === "money") return "ابدأ بالفلوس اللي داخلة: حصّل اللي ليك قبل ما تصرف جديد، وحدّد رقم للصرف قبل ما تبدأ.";
    if(t === "time") return "حاجتين بس النهاردة: حاجة بتجيب فلوس وحاجة مأجلة. الباقي بكرة.";
    if(t === "work") return "ابدأ بالعملاء اللي عليهم فلوس قديمة وقفلهم، وبعدين ابص على اللي قرب يخلص قبل ما تزوّد حد جديد.";
    return "";
  }
  window.answerQuestion = function(raw){
    var out = orig.apply(this, arguments);
    try{
      var q = norm(raw);
      var isHelp = /تحب نبدأ بإيه|تحب نبدأ منين|تحب أشوفلك|تحب إيه الأول|جرّب تقولي أمر|قولي محتاج إيه بالظبط|تحب نبص على إيه|تحب نجرب حاجة/.test(String(out || ""));
      if(isHelp && isChat(q)){
        /* سؤال متابعة قصير: نكمّل على موضوع الكلام اللي قبله */
        var t = topicOf(q);
        if(!t && /^(طيب|لا|ولا|و)?\s*(افتكره|افكره|اسيبه|اعمل ايه|ولا ايه|وبعدين|وبعده|ازاي|استنى|اكلمه)/.test(q))
          t = topicOf(lastQ);
        return topicReply(t) || shortReply(q);
      }
    }catch(e){}
    return out;
  };
})();

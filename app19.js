/* سؤالين في رسالة واحدة: «كام عميل عندي وكام اشتراك خلص» كان بيجاوب
   واحد بس ويسيب التاني. بنقسّم الرسالة عند «و» لأسئلة كل واحد ليه أداة
   استفهام، ونجاوب كل جزء، ونلزق الإجابات في رد واحد. */
(function(){
  if(typeof window === "undefined" || typeof answerQuestion !== "function") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  var ACTION = /(^|\s)(بيع|بعت|سجل|ضيف|دفع|دفعت|جدد|اشترك|الغي|امسح|احذف|عدل|غير|خد|خدت|صرفت)(\s|$)/;
  var QWORD = /(^|\s)(كام|مين|فيه|عندي|ايه|ازاي|امتي|هل)(\s|$)/;
  var CLARIFY = /مش متأكد إني فهمت/;

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  /* «خالد عليه كام ومحمود عليه كام»: الجزء التاني بيبدأ باسم عميل مش
     بأداة استفهام، فبندخل أسماء العملاء في قاعدة التقسيم. */
  function split(text){
    var words = ["كام","مين","فيه","عندي","ايه","ازاي","امتي","هل","الشهر","النهارده"];
    try{
      (state.customers || []).forEach(function(c){
        var n = norm(c.name);
        if(n && words.indexOf(n) < 0) words.push(n);
      });
    }catch(e){}
    var re = new RegExp("\\s+و(?=\\s*(" + words.join("|") + "))");
    var parts = String(text || "").split(re);
    return parts.map(function(x){ return String(x || "").trim(); }).filter(function(x){ return x.length > 2; });
  }
  function answerBoth(text){
    var q = norm(text);
    /* «كام دفع خالد وكام دفع محمود» فيها فعل دفع بس هي سؤال، مش أمر */
    var startsQuestion = /^(كام|مين|فيه|هل|ايه|ازاي|امتي)(\s|$)/.test(q);
    if(ACTION.test(q) && !startsQuestion) return "";
    if(!QWORD.test(q)) return "";
    var parts = split(text).filter(function(x){ return norm(x).split(" ").length >= 2; });
    if(parts.length < 2 || parts.length > 3) return "";
    var answers = [];
    for(var i = 0; i < parts.length; i++){
      if(!QWORD.test(norm(parts[i]))) return "";
      var a = "";
      try{ a = answerQuestion(parts[i]); }catch(e){ return ""; }
      a = String(a || "").trim();
      if(!a || CLARIFY.test(a)) return "";
      if(answers.indexOf(a) < 0) answers.push(a);
    }
    if(answers.length < 2) return "";
    /* نفس تصحيح العدّ اللي في app15، لأن الرد هنا بيتكتب هنا مش هناك */
    return answers.join("\n").replace(/عندك\s+(\d+)\s+عميل(?![\u0621-\u064A])/g, function(m, n){
      var v = parseInt(n, 10);
      if(v === 1) return "عندك عميل واحد";
      if(v === 2) return "عندك عميلين";
      if(v >= 3 && v <= 10) return "عندك " + v + " عملاء";
      return "عندك " + v + " عميل";
    });
  }

  window.sendChat = function(text){
    try{
      var both = answerBoth(text);
      if(both){
        try{
          chatMessages.push({ who: "bot", text: both });
          if(typeof renderChatMessages === "function") renderChatMessages();
        }catch(e){}
        return;
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

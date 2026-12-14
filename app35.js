/* ردود إنسانية قصيرة على الكلام اليومي: التحية، «ازيك»، «تعبان»، «شكراً»،
   «مش فاضي»، نصيحة شغل، والعميل اللي مش بيرد. قبل كده كان بيرد بقائمة
   قدرات، وده مش كلام حد بيقوله لحد. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;
  /* المسار الأصلي (موديل أولًا) بنحتفظ بيه عشان app49 يقدّر يناديه مباشرة */
  if(!window.__smBaseSendChat) window.__smBaseSendChat = orig;

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function say(text){
    chatMessages.push({ who:"bot", text:text });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function reply(q){
    if(/^(صباح الخير|صباح النور|صباح الفل)(\s|$)/.test(q)) return "صباح النور يا أحمد ☀️";
    if(/^(مساء الخير|مساء النور)(\s|$)/.test(q)) return "مساء النور يا أحمد 🌙";
    if(/^(ازيك|ازيك يا|اخبارك|عامل ايه|عامل ايه النهارده|انت عامل ايه)(\s|$)/.test(q)) return "تمام الحمد لله، وإنت عامل ايه؟";
    if(/^(شكرا|متشكر|تسلم|شكرا يا|ربنا يكرمك)/.test(q)) return "العفو يا أحمد 🙌";
    if(/(تعبان|مرهق|مش مبسوط|مضايق|زهقت)/.test(q) && q.split(" ").length <= 6)
      return "ألف سلامة عليك. خد نفسك شوية، وأنا معاك لو حبيت نخلّص أي حاجة بسرعة.";
    if(/(مش فاضي|مشغول|مفيش وقت)/.test(q) && q.split(" ").length <= 5)
      return "تمام، لو حبيت نخلّص أي حاجة في دقيقة قولي وأنا أجهّزهالك.";
    if(/نصيحه|نصائح/.test(q) && /شغل|بيزنس|تجاره/.test(q))
      return "نصيحة واحدة: ابدأ بالعملاء اللي عليهم فلوس قديمة وقفلهم، قبل ما تزوّد عملاء جداد.";
    if(/(العميل|عميل).*مش بيرد|مش بيرد/.test(q))
      return "ابعتله رسالة واحدة قصيرة وواضحة، واستنى يومين. لو مردّش، سجّل ملاحظة عليه وكمّل شغلك بدل ما تعلّق عليه.";
    return "";
  }

  window.sendChat = function(text){
    try{
      var q = norm(text);
      var out = reply(q);
      if(out){ say(out); return; }
    }catch(e){}
    return orig.apply(this, arguments);
  };
  /* الملفات التانية بتتحمّل بعد ما الردود دي تتثبّت، عشان تلفّ عليها */
  if(typeof document !== "undefined" && !window.__app36){
    window.__app36 = 1;
    ["app36.js", "app37.js", "app39.js", "app40.js", "app41.js", "app42.js", "app43.js", "app44.js", "app45.js", "app46.js", "app47.js", "app48.js", "app51.js", "app52.js", "app53.js", "app54.js", "app55.js", "app56.js", "app57.js", "app58.js", "app59.js", "app63.js", "app67.js", "app49.js", "app50.js", "app60.js", "app61.js", "app62.js", "app64.js", "app65.js", "app66.js", "app68.js", "app69.js", "app70.js", "app71.js", "app72.js", "app73.js", "app74.js", "app75.js", "app78.js", "app79.js", "app80.js", "app81.js", "app82.js", "app83.js", "app84.js", "app85.js", "app86.js", "app87.js", "app88.js", "app89.js", "app90.js", "app91.js", "app92.js", "app93.js", "app94.js", "app95.js", "app96.js", "app97.js", "app98.js", "app99.js", "app100.js", "app101.js", "app102.js", "app103.js", "app104.js", "app105.js", "app106.js", "app107.js", "app108.js", "app109.js", "app77.js"].forEach(function(f){
      var sc = document.createElement("script");
      sc.src = f; sc.async = false;
      document.head.appendChild(sc);
    });
  }
})();

/* لو السؤال مش مفهوم، التطبيق كان بيرد بملخص عام («عندك ٤ عملاء، و…»)
   وكأنه فهم. الأفضل يسأل. الملخص بيفضل زي ما هو لو السؤال فعلاً عن
   الوضع العام («الوضع عامل ايه»). */
(function(){
  if(typeof window === "undefined" || typeof countsAnswer !== "function") return;
  var orig = countsAnswer;
  var SUMMARY = /^عندك\s+\d+\s+عميل،\s*و\d+\s+حساب رئيسي،\s*و\d+\s+اشتراك شغال\.?$/;
  var ASKS_SUMMARY = /(الوضع|اخبار|الجديد|ملخص|عامل\s+ايه|نظره|الشغل\s+عامل)/;
  window.countsAnswer = function(q){
    var out = orig.apply(this, arguments);
    try{
      var nq = (typeof normalizeChatText === "function") ? normalizeChatText(q) : String(q || "");
      if(SUMMARY.test(String(out || "").trim()) && !ASKS_SUMMARY.test(nq)){
        return "مش متأكد إني فهمت السؤال ده. تقصد إجمالي اللي ليا عند العملاء، ولا مبيعات الشهر، ولا حالة الاشتراكات؟";
      }
    }catch(e){}
    return out;
  };
})();

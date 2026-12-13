/* حارس تاريخ تجديد الحساب:
   لما التطبيق يسأل «الحساب يتجدد لحد إمتى؟» بيفضل مستني تاريخ. لو الرد مش
   تاريخ (سؤال زي «كام دخل الشهر ده») الحارس ده بيلغي الانتظار قبل ما الرسالة
   تتفسر، عشان مطلعش بطاقة تعديل حساب مكان الإجابة. */
(function(){
  if(typeof window === "undefined" || typeof window.sendChat !== "function") return;
  var orig = window.sendChat;
  var dateLike = function(text){
    var q = String(text || "").replace(/[٠-٩]/g, function(c){
      return String("٠١٢٣٤٥٦٧٨٩".indexOf(c));
    }).replace(/[أإآ]/g, "ا").replace(/ة/g, "ه");
    return /\d{1,2}\s*(?:يناير|فبراير|مارس|ابريل|مايو|يونيو|يوليو|اغسطس|سبتمبر|اكتوبر|نوفمبر|ديسمبر)/.test(q) ||
      /(?:يناير|فبراير|مارس|ابريل|مايو|يونيو|يوليو|اغسطس|سبتمبر|اكتوبر|نوفمبر|ديسمبر)\s*\d{1,2}/.test(q) ||
      /(^|\s)\d{1,2}[\/\-]\d{1,2}([\/\-]\d{2,4})?(\s|$)/.test(q) ||
      /(^|\s)(بكره|النهارده|امبارح)(\s|$)/.test(q);
  };
  window.sendChat = function(text){
    try{
      if(window.aiPendingAccRenew && !dateLike(text)) window.aiPendingAccRenew = null;
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

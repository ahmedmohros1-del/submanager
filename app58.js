/* نية ناقصة (بيع بدأ ولسه محتاج بيانات) كانت بتاكل السؤال اللي بعدها:
   «بيع لخالد» → «الخدمة إيه؟» وبعدها «عايز أعرف مكسبي الشهر ده» كان
   بيرجع نفس السؤال القديم بدل ما يجاوب. القاعدة هنا: لو الرسالة الجديدة
   سؤال مستقل (كلمة سؤال + ٣ كلمات على الأقل + مفيش كلمة أمر بيع/دفع/اشتراك)
   بنصفّر النية المعلّقة وبنسيب المسار العادي يجاوب. الردود القصيرة
   («نتفليكس»، «٥٠٠»، «شهر») بتفضل تكمّل الأمر زي ما هي. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function" || orig.__stale) return;
  function norm(t){
    return (typeof normalizeChatText === "function")
      ? normalizeChatText(t || "") : String(t || "").toLowerCase();
  }
  var QW = /(كام|مين|ايه|إيه|فين|امتي|امتى|ازاي|إزاي|ليه|قد ايه|عايز اعرف|عايز أعرف|قولي|قوللى|وريني|اشمعني)/;
  var CMD = /(بيع|بعت|اشتري|دفع|دفعت|خصم|مصروف|مصاريف|اشتراك|اشتراكات|خدمه|خدمة|جدد|جديد|الغ|الغي|امسح|احذف|ضيف|سجل|عدل|حول|خصم)/;
  function hasPending(){
    try{
      if(typeof aiPendingSale !== "undefined" && aiPendingSale) return true;
      if(typeof aiPendingAdd !== "undefined" && aiPendingAdd) return true;
      if(typeof aiPendingPay !== "undefined" && aiPendingPay) return true;
      if(typeof aiPendingAccRenew !== "undefined" && aiPendingAccRenew) return true;
      if(typeof chatAsk !== "undefined" && chatAsk) return true;
    }catch(e){}
    return false;
  }
  function clearPending(){
    try{
      if(typeof aiPendingSale !== "undefined") aiPendingSale = null;
      if(typeof aiPendingAdd !== "undefined") aiPendingAdd = null;
      if(typeof aiPendingPay !== "undefined") aiPendingPay = null;
      if(typeof aiPendingAccRenew !== "undefined") aiPendingAccRenew = null;
      if(typeof chatAsk !== "undefined") chatAsk = null;
    }catch(e){}
  }
  var wrapped = function(text){
    try{
      var q = norm(text);
      var words = q.split(/\s+/).filter(Boolean);
      if(q && words.length >= 3 && QW.test(q) && !CMD.test(q) && hasPending()){
        clearPending();
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
  wrapped.__stale = 1;
  window.sendChat = wrapped;
})();

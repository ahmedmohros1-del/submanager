/* اسم العميل جوه جملة فيها اشتراك ودفع: «محمود اشترك في نتفليكس شهر بـ ٤٠٠
   ودفع ٢٠٠» كان بيطلع عميل جديد اسمه «محمود اشترك ودفع». الكلمات دي مش
   أسماء، فبنمنعها في فلتر الأسماء نفسه عشان تتحل في كل الصيغ. */
(function(){
  if(typeof window === "undefined") return;
  var EXTRA = ["ودفع","دفع","دفعت","اشترك","اشتراك","جدد","تجديد","شهر","شهور",
    "سنه","سنة","مدفوع","الباقي","الباقى","واشترك","ودفعلي",
    "ورقمه","ورقم","رقمه","رقم","واتساب","تليفون","موبايل","وموبايله",
    "اسمو","واسمو","ورقمو","اسمه","ورقمه"];
  function apply(){
    try{
      if(typeof AI_NOT_A_NAME === "undefined" || !AI_NOT_A_NAME.push) return;
      EXTRA.forEach(function(w){
        if(AI_NOT_A_NAME.indexOf(w) < 0) AI_NOT_A_NAME.push(w);
      });
    }catch(e){}
  }
  apply();
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
})();

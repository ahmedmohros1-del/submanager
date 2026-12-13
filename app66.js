/* قاعدة واحدة صريحة لتقسيم الشغل بين الموديل والجهاز (قرار أحمد):
   - الجهاز بيملك الدور لو فيه سؤال معلّق من التطبيق مستني رد (عشان مفيش
     حاجة تضيع)، أو لو الرسالة فيها كتابة/حذف (بطاقة أو تأكيد قبل أي تنفيذ)،
     أو لو مفيش مفتاح/المزوّد فشل.
   - غير كده الموديل هو اللي بيصيغ الرد، والجهاز بيبعتله الأرقام والحقائق.
   أي شرط جديد لازم يتكتب هنا، مش متفرق في الملفات. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app66) return;
  window.__app66 = 1;
  function norm(t){
    try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t || "")) : String(t || ""); }
    catch(e){ return String(t || ""); }
  }
  function hasKey(){
    try{
      if(typeof aiKey === "function" && aiKey()) return true;
      if(typeof groqKey === "function" && groqKey()) return true;
    }catch(e){}
    return false;
  }
  function pendingOut(){
    try{
      return !!((typeof aiPendingAdd !== "undefined" && aiPendingAdd) ||
                (typeof aiPendingPay !== "undefined" && aiPendingPay) ||
                (typeof aiPendingSale !== "undefined" && aiPendingSale));
    }catch(e){ return false; }
  }
  /* كتابة أو حذف: بطاقة لازم تتطلع من الجهاز قبل أي تنفيذ */
  function isWriteIntent(q){
    if(!q) return false;
    if(/^(ضيف|ضيفلي|اضيف|أضيف|اضف|أضف|سجل|سجللي|احدف|امسح|احذف|شيل|الغي|عدل|غير)\s/.test(q)) return true;
    if(/(عايز|عاوز|محتاج|ممكن|نفسي)\s+(اضيف|أضيف|اسجل|أسجل|امسح|احذف|اعدل|أعدل|اغير|أغير)/.test(q)) return true;
    if(/(^|\s)بيع(\s|$)/.test(q) && /\d/.test(q)) return true;
    if(/01\d{9}/.test(q)) return true;
    return false;
  }
  function route(text){
    var q = norm(text);
    if(!q) return { route:"model", why:"empty" };
    if(pendingOut()) return { route:"device", why:"pending-question" };
    if(isWriteIntent(q)) return { route:"device", why:"write-or-delete" };
    if(!hasKey()) return { route:"device", why:"no-key" };
    return { route:"model", why:"conversation" };
  }
  window.SM_routeTurn = route;
  window.SM_routeExplain = function(text){
    var r = route(text);
    return r.route + " (" + r.why + ")";
  };
})();

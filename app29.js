/* تنفيذ بطاقة مسح الدفعة (الجزء التاني من app28). */
(function(){
  function mny(v){ return (typeof money === "function") ? money(v) : (v + " جنيه"); }
  /* تنفيذ البطاقة: نفس اللحظة اللي فيها السجل والمدفوع بيتغيروا */
  function install(){
  if(typeof executeChatAction === "function" && !executeChatAction.__smDel){
    var origExec = executeChatAction;
    window.executeChatAction = function(action){
      if(action && action.type === "delete_payment"){
        var sub = (state.subscriptions || []).filter(function(s){ return s.id === action.subId; })[0];
        if(!sub) throw new Error("الاشتراك ده مش موجود دلوقتي، فمنفّذتش حاجة.");
        if(Number(sub.paid) !== Number(action.prevPaid))
          throw new Error("الدفعات اتغيرت من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب المسح تاني.");
        var h = (sub.history || [])[action.histIndex];
        if(!h || Number(h.paid) !== Number(action.amount))
          throw new Error("الدفعة دي مش زي ما كانت، فمنفّذتش حاجة. اطلب المسح تاني.");
        sub.history.splice(action.histIndex, 1);
        sub.paid = Math.max(0, Number(sub.paid) - Number(action.amount));
        return "اتمسحت دفعة " + mny(action.amount) + " من " + action.customerName +
          " ✅ والباقي عليه بقى " + mny(Math.max(0, Number(sub.price) - Number(sub.paid))) + ".";
      }
      return origExec.apply(this, arguments);
    };
    try{ window.executeChatAction.__smDel = true; }catch(e){}
  }
  }
  /* app3.js بيتحمّل بعد الملف ده، فبنلف الدالة بعد ما الصفحة تخلص */
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", install);
  else install();
})();

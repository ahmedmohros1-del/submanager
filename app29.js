/* تنفيذ بطاقة مسح الدفعة (الجزء التاني من app28). */
(function(){
  function salePayLog(){
    if(!state.salePayLog || !state.salePayLog.length) state.salePayLog = state.salePayLog || [];
    return state.salePayLog;
  }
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
      /* مسح دفعة اتحسبت على بيع: البيع مبيعرفش مبلغ كل دفعة، فبنسجّل
         الدفعات الجديدة في سجل صغير، والمسح بينقص المدفوع بنفس المبلغ. */
      if(action && action.type === "delete_sale_payment"){
        var sale = (state.sales || []).filter(function(x){ return x.id === action.saleId; })[0];
        if(!sale) throw new Error("البيع ده مش موجود دلوقتي، فمنفّذتش حاجة.");
        if(Number(sale.paid) !== Number(action.prevPaid))
          throw new Error("المدفوع على البيع اتغير من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب المسح تاني.");
        var log = salePayLog();
        var idx = -1;
        for(var i = 0; i < log.length; i++){
          if(log[i].id === action.logId){ idx = i; break; }
        }
        if(idx < 0) throw new Error("الدفعة دي مش موجودة في السجل، فمنفّذتش حاجة.");
        sale.paid = Math.max(0, Number(sale.paid) - Number(action.amount));
        log.splice(idx, 1);
        var left = Math.max(0, Number(sale.amount) - Number(sale.paid));
        return "اتمسحت دفعة " + mny(action.amount) + " من " + action.customerName +
          " ✅ والباقي عليه بقى " + mny(left) + ".";
      }
      if(action && action.type === "sale_payment"){
        var before = {};
        (state.sales || []).forEach(function(x){ before[x.id] = Number(x.paid) || 0; });
        var res = origExec.apply(this, arguments);
        try{
          (state.sales || []).forEach(function(x){
            var now = Number(x.paid) || 0;
            var was = before[x.id] || 0;
            if(now > was) salePayLog().push({ id: (typeof uid === "function") ? uid() : String(Date.now()),
              saleId: x.id, amount: now - was, date: (typeof todayStr === "function") ? todayStr() : "",
              customer: x.customerName || "" });
          });
        }catch(e){}
        return res;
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

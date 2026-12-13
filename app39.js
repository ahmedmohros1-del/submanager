/* قرارات أحمد ٥:١٦: تحذير مش منع، تأكيد باسم العدد والإجمالي، وجواب «مين مدفعش» بالقراءتين. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;
  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function say(text){
    chatMessages.push({ who:"bot", text:text });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function card(text, action, danger, label){
    var id = (typeof uid === "function") ? uid() : "a" + Date.now() + Math.random();
    chatMessages.push({ who:"bot", text:text, action:action, actionId:id,
      actionState:"pending", danger:!!danger, confirmLabel:label || "تنفيذ" });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function owedBoth(){
    var sub = {}, sales = {};
    (state.subscriptions || []).forEach(function(s){
      if(String(s.status || "") === "cancelled") return;
      var c = (state.customers || []).filter(function(x){ return x.id === s.customerId; })[0];
      var n = c ? c.name : "";
      var r = Math.max(0, num(s.price) - num(s.paid));
      if(n && r > 0) sub[n] = (sub[n] || 0) + r;
    });
    (state.sales || []).forEach(function(x){
      var r = Math.max(0, num(x.amount) - num(x.paid));
      if(x.customerName && r > 0) sales[x.customerName] = (sales[x.customerName] || 0) + r;
    });
    return { sub: sub, sales: sales };
  }
  function part(obj, empty){
    var names = Object.keys(obj);
    if(!names.length) return { txt: empty, total: 0 };
    var total = 0;
    names.forEach(function(n){ total += obj[n]; });
    return { txt: names.map(function(n){ return n + " " + money(obj[n]); }).join("، "), total: total };
  }
  function unpaidAnswer(){
    var o = owedBoth();
    var s = part(o.sub, "مفيش حد عليه باقي اشتراك");
    var m = part(o.sales, "مفيش حد عليه باقي مبيعات");
    return "اللي عليهم فلوس:\n• اشتراكات: " + s.txt +
      (s.total > 0 ? " — الإجمالي " + money(s.total) : "") +
      "\n• مبيعات: " + m.txt +
      (m.total > 0 ? " — الإجمالي " + money(m.total) : "") +
      "\nإجمالي اللي ليك " + money(s.total + m.total) + ".";
  }
  var prepOrig = window.prepareChatAction;
  if(typeof prepOrig === "function"){
    window.prepareChatAction = function(raw){
      var res = prepOrig.apply(this, arguments);
      try{
        if(res && res.ok && res.summary && /أكبر من الباقي/.test(res.summary) &&
           res.summary.indexOf("⚠️") < 0)
          res.summary = "⚠️ دفع أكتر من الباقي، هيتسجل الباقي بس.\n" + res.summary;
      }catch(e){}
      return res;
    };
  }
  var exOrig = window.executeChatAction;
  if(typeof exOrig === "function"){
    window.executeChatAction = function(action){
      if(action && action.type === "delete_all_expenses"){
        var ids = action.ids || [];
        var now = (state.expenses || []).map(function(e){ return e.id; });
        var missing = ids.filter(function(id){ return now.indexOf(id) < 0; });
        if(missing.length)
          throw new Error("المصروفات اتغيّرت من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب المسح تاني.");
        state.expenses = (state.expenses || []).filter(function(e){ return ids.indexOf(e.id) < 0; });
        return "اتمسح " + ids.length + " مصروف بإجمالي " + money(action.total) + " ✅";
      }
      return exOrig.apply(this, arguments);
    };
  }
  window.sendChat = function(text){
    try{
      var q = norm(text);
      if(/(^|\s)مين(\s|$)/.test(q) && /(مدفعش|مدفعوش|لسه مدفع)/.test(q)){
        say(unpaidAnswer());
        return;
      }
      if(/(امسح|احذف|شيل)/.test(q) && /كل\s+(ال)?(مصاريف|مصروفات)/.test(q)){
        var exps = state.expenses || [];
        if(!exps.length){ say("مفيش مصروفات مسجلة أصلاً."); return; }
        var total = exps.reduce(function(s, e){ return s + num(e.amount); }, 0);
        card("⚠️ أمسح كل المصروفات؟\nعدد المصروفات: " + exps.length +
          "\nالإجمالي: " + money(total) + "\nمش هينفع ترجع.",
          { type:"delete_all_expenses", ids: exps.map(function(e){ return e.id; }),
            count: exps.length, total: total }, true, "امسح الكل");
        return;
      }
      var zs = q.match(/^(?:بعت|بيع|سجل بيع)\s+(?:بيع\s+)?(.+?)\s+(?:بـ\s*)?0\s+(?:ل|لـ|لعميل|للعميل)\s*(.+)$/);
      if(zs){
        var svc = zs[1].trim(), cust = zs[2].trim();
        try{
          (state.customers || []).forEach(function(c){
            var n = norm(c.name);
            if(n && norm(cust).indexOf(n) >= 0) cust = c.name;
          });
        }catch(e){}
        try{
          var canon = (typeof aiMatchService === "function") ? aiMatchService(svc) : "";
          if(canon) svc = canon;
        }catch(e){}
        card("⚠️ أسجّل بيع بمبلغ صفر؟\nالخدمة: " + svc + "\nالعميل: " + cust +
          "\nالمبلغ: " + money(0) + "\n\nالمبلغ صفر — متأكد؟",
          { type:"add_sale", service: svc, customerName: cust, amount: 0, paid: 0,
            date: (typeof todayStr === "function") ? todayStr() : "" });
        return;
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

/* مسح دفعة: «امسح آخر دفعة» أو «امسح دفعة خالد» بيطلع بطاقة فيها العميل
   والمبلغ والتاريخ، وبتتنفذ بس لما يتأكد. التنفيذ بيشيل سطر الدفعة من
   السجل وينزّل المدفوع بنفس المبلغ في نفس اللحظة، فالرصيد والإجمالي
   وشاشة المالية يفضلوا متطابقين. */
(function(){
  if(typeof window === "undefined") return;
  var origSend = window.sendChat;
  if(typeof origSend !== "function") return;

  try{
    if(typeof AI_ACTION_TYPES !== "undefined" && AI_ACTION_TYPES){ AI_ACTION_TYPES.delete_payment = 1; AI_ACTION_TYPES.delete_sale_payment = 1; }
  }catch(e){}

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function mny(v){ return (typeof money === "function") ? money(v) : (v + " جنيه"); }
  function dt(d){ return (typeof fmtDate === "function") ? fmtDate(d) : d; }

  function payments(){
    var out = [];
    (state.subscriptions || []).forEach(function(s){
      (s.history || []).forEach(function(h, i){
        var paid = Number(h && h.paid) || 0;
        if(paid <= 0) return;
        var cust = (typeof findCustomer === "function") ? findCustomer(s.customerId) : null;
        out.push({ subId: s.id, histIndex: i, amount: paid, date: h.date || "",
          customer: cust ? cust.name : (s.customerName || ""),
          label: (h.type || "دفع") + " — " + ((typeof subPlatformName === "function") ? subPlatformName(s) : "") });
      });
    });
    (state.salePayLog || []).forEach(function(l){
      var sale = (state.sales || []).filter(function(x){ return x.id === l.saleId; })[0];
      if(!sale) return;
      out.push({ kind: "sale", saleId: sale.id, logId: l.id, amount: Number(l.amount) || 0,
        date: l.date || "", customer: sale.customerName || l.customer || "",
        label: "دفعة على بيع — " + (sale.service || "") });
    });
    return out;
  }
  function pickPayment(text){
    var list = payments();
    if(!list.length) return null;
    var q = norm(text);
    var names = [];
    (state.customers || []).forEach(function(c){
      var n = norm(c.name);
      if(n && q.indexOf(n) >= 0) names.push(c.name);
    });
    if(names.length) list = list.filter(function(p){ return norm(p.customer) === norm(names[0]); });
    if(!list.length){
      /* دفعة على بيع مش على اشتراك: مفيش سطر سجل بيمسك مبلغها، فبنقول كده */
      var hasSalePaid = (state.sales || []).some(function(x){
        if(Number(x.paid) <= 0) return false;
        if(!names.length) return true;
        return norm(x.customerName || "") === norm(names[0]);
      });
      if(hasSalePaid) return { saleOnly: true, customer: names[0] || "" };
      return null;
    }
    list.sort(function(a, b){ return String(a.date) < String(b.date) ? 1 : (String(a.date) > String(b.date) ? -1 : b.histIndex - a.histIndex); });
    return list[0];
  }
  function asksDeletePayment(text){
    var q = norm(text);
    if(!/(امسح|احذف|الغي|شيل)/.test(q)) return false;
    return /(دفعه|دفعة)/.test(q);
  }
  function emitCard(p){
    if(p.kind === "sale"){
      if(typeof window.smSalePayCard === "function"){ window.smSalePayCard(p); return; }
      return;
    }
    var sub = (state.subscriptions || []).filter(function(s){ return s.id === p.subId; })[0];
    var act = { type: "delete_payment", subId: p.subId, histIndex: p.histIndex,
      amount: p.amount, date: p.date, customerName: p.customer,
      prevPaid: Number(sub && sub.paid) || 0 };
    var remain = Math.max(0, (Number(sub && sub.price) || 0) - (act.prevPaid - p.amount));
    var text = "أمسح الدفعة دي؟\nالعميل: " + p.customer + "\nالمبلغ: " + mny(p.amount) +
      "\nالتاريخ: " + dt(p.date) + "\nهيفضل عليه: " + mny(remain);
    var m = { who: "bot", text: text, action: act, rawAction: act,
      actionId: (typeof uid === "function") ? uid() : String(Date.now()),
      actionState: "pending", danger: true, confirmLabel: "امسح الدفعة", source: "local" };
    chatMessages.push(m);
    if(typeof renderChatMessages === "function") renderChatMessages();
  }

  window.sendChat = function(text){
    try{
      if(asksDeletePayment(text)){
        var p = pickPayment(text);
        if(p && p.saleOnly){
          chatMessages.push({ who: "bot", text: "الدفعة دي مسجلة على بيع مش على اشتراك، ومسحها محتاج تعديل البيع نفسه. عدّل المدفوع من بطاقة البيع وأنا أظبط الباقي." });
          if(typeof renderChatMessages === "function") renderChatMessages();
          return;
        }
        if(!p){
          chatMessages.push({ who: "bot", text: "مفيش دفعة مسجلة تمسحها بالشكل ده." });
          if(typeof renderChatMessages === "function") renderChatMessages();
          return;
        }
        emitCard(p);
        return;
      }
    }catch(e){}
    return origSend.apply(this, arguments);
  };

})();

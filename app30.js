/* بطاقة مسح دفعة مسجلة على بيع (الجزء التالت من مسح الدفعة). */
(function(){
  function mny(v){ return (typeof money === "function") ? money(v) : (v + " جنيه"); }
  function dt(d){ return (typeof fmtDate === "function") ? fmtDate(d) : d; }
  window.smSalePayCard = function(p){

      var sale = (state.sales || []).filter(function(x){ return x.id === p.saleId; })[0];
      var actS = { type: "delete_sale_payment", saleId: p.saleId, logId: p.logId,
        amount: p.amount, date: p.date, customerName: p.customer,
        prevPaid: Number(sale && sale.paid) || 0 };
      var leftS = Math.max(0, (Number(sale && sale.amount) || 0) - (actS.prevPaid - p.amount));
      var msgS = { who: "bot", text: "أمسح الدفعة دي؟\nالعميل: " + p.customer + "\nالمبلغ: " + mny(p.amount) +
        "\nالتاريخ: " + dt(p.date) + "\nهيفضل عليه: " + mny(leftS),
        action: actS, rawAction: actS,
        actionId: (typeof uid === "function") ? uid() : String(Date.now()),
        actionState: "pending", danger: true, confirmLabel: "امسح الدفعة", source: "local" };
      chatMessages.push(msgS);
      if(typeof renderChatMessages === "function") renderChatMessages();
      return;
  };
})();

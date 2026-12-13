/* حاجتين: «جدد كل الاشتراكات» كان بيفتكر «كل الاشتراكات» اسم عميل ويعرض
   إضافته، و«كام إجمالي اللي اتدفع» كان بيرد بسؤال توضيحي. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function pushBot(text){
    chatMessages.push({ who: "bot", text: text });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function mny(v){ return (typeof money === "function") ? money(v) : (v + " جنيه"); }

  function bulkRenew(text){
    var q = norm(text);
    if(!/(جدد|تجديد)/.test(q)) return "";
    if(!/(كل|جميع|الكل)/.test(q)) return "";
    if(!/(اشتراك|اشتراكات)/.test(q)) return "";
    var active = (state.subscriptions || []).filter(function(s){ return s.status !== "cancelled"; });
    return "مش بعمل تجديد جماعي في مرة واحدة، عشان كل تجديد بيتسجل بمدفوعه لوحده. " +
      "عندك " + active.length + " اشتراك شغال. اكتب «جدد لمحمود» أو «جدد لمحمود شهرين» وأنا أجهزلك بطاقة لكل واحد.";
  }
  function totalPaid(text){
    var q = norm(text);
    if(!/(اجمالي|إجمالي)/.test(q)) return "";
    if(!/(اتدفع|مدفوع|دفعوا|دفع)/.test(q)) return "";
    if(/عميل|محمود|خالد|سارة|عليه|عليها/.test(q)) return "";
    if(typeof financeTotals !== "function") return "";
    var t = financeTotals({ from: "", to: "", label: "كل الفترة" });
    return "إجمالي اللي اتدفع: " + mny(t.paid) + "، من مبيعات " + mny(t.sales) +
      (t.owed > 0 ? "، ولسه على العملاء " + mny(t.owed) : " وكله متدفع") + ".";
  }

  window.sendChat = function(text){
    try{
      var b = bulkRenew(text);
      if(b){ pushBot(b); return; }
    }catch(e){}
    try{
      var p = totalPaid(text);
      if(p){ pushBot(p); return; }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

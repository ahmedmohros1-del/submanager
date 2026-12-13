/* دفع باسم خدمة: «خالد دفع ١٠٠ على نتفليكس» كان بيتحسب على أول بيع مفتوح
   لخالد (شاهد) من غير ما يقول، والبطاقة تطلع باسم خدمة تانية. دلوقتي لو
   العميل مش عليه الخدمة اللي اتسمت، بنسأل بدل ما نحوّل الدفعة في صمت. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function pushBot(text){
    try{
      chatMessages.push({ who: "bot", text: text });
      if(typeof renderChatMessages === "function") renderChatMessages();
    }catch(e){}
  }
  function serviceMismatch(text){
    if(typeof aiMatchService !== "function" || typeof customersInQuestion !== "function") return "";
    var q = norm(text);
    if(!/(^|\s)(دفع|دفعت|سدد|استلمت|خدت)(\s|$)/.test(q)) return "";
    /* أمر إضافة/اشتراك مش دفعة، حتى لو فيه «دفع» جوه الجملة */
    if(/(اشترك|اشتراك جديد|سجل اشتراك|ضيف اشتراك|جدد)/.test(q)) return "";
    if(!/\d/.test(q)) return "";
    var svc = aiMatchService(q);
    if(!svc) return "";
    var cust = customersInQuestion(text)[0];
    if(!cust) return "";
    var svcN = norm(svc);
    var hasIt = false;
    try{
      (typeof aiOpenSalesFor === "function" ? aiOpenSalesFor(cust) : []).forEach(function(r){
        if(norm(r.service || "").indexOf(svcN) >= 0) hasIt = true;
      });
      (state.subscriptions || []).forEach(function(s){
        if(s.customerId !== cust.id) return;
        var p = (typeof subPlatformName === "function") ? subPlatformName(s) : "";
        if(norm(p).indexOf(svcN) >= 0) hasIt = true;
      });
    }catch(e){}
    if(hasIt) return "";
    return cust.name + " مفيش عليه " + svc + ". الدفعة دي على إيه؟ اكتب الخدمة اللي عليها الدفع.";
  }

  window.sendChat = function(text){
    try{
      var msg = serviceMismatch(text);
      if(msg){ pushBot(msg); return; }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

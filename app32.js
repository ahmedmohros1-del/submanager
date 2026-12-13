/* «كام مبيعات شاهد» كان بيرد بإجمالي كل المبيعات. دلوقتي لو الخدمة
   اتسمت في السؤال، بنجمع سطور الخدمة دي بس من نفس صفوف شاشة المالية. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function mny(v){ return (typeof money === "function") ? money(v) : (v + " جنيه"); }
  function pushBot(text){
    chatMessages.push({ who: "bot", text: text });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }

  function serviceNameIn(q){
    var found = "";
    try{
      (state.platforms || []).forEach(function(pl){
        var n = norm(pl.name);
        if(n && q.indexOf(n) >= 0 && !found) found = pl.name;
      });
    }catch(e){}
    if(found) return found;
    try{
      var names = (typeof aiKnownServiceNames === "function") ? aiKnownServiceNames() : [];
      for(var i = 0; i < names.length; i++){
        var n2 = norm(names[i]);
        if(n2 && q.indexOf(n2) >= 0) return names[i];
      }
    }catch(e){}
    return "";
  }

  function answer(text){
    if(typeof financeSalesRows !== "function") return "";
    var q = norm(text);
    if(!/(مبيعات|بعت|دخل|كسبت من)/.test(q)) return "";
    /* أي اسم عميل في السؤال يخليه سؤال عن عميل، مش عن خدمة */
    var hasCustomer = /(^|\s)عميل(\s|$)/.test(q);
    try{
      (state.customers || []).forEach(function(c){
        var n = norm(c.name);
        if(n && q.indexOf(n) >= 0) hasCustomer = true;
      });
    }catch(e){}
    if(hasCustomer) return "";
    var svc = serviceNameIn(q);
    if(!svc) return "";
    var rows = financeSalesRows().filter(function(r){
      return norm(r.service || "").indexOf(norm(svc)) >= 0;
    });
    if(!rows.length) return "مفيش مبيعات مسجلة على " + svc + " لسه.";
    var amount = 0, paid = 0, count = 0;
    rows.forEach(function(r){ amount += Number(r.amount) || 0; paid += Number(r.paid) || 0; count++; });
    var left = Math.max(0, amount - paid);
    return "مبيعات " + svc + ": " + mny(amount) + " من " + count + " سطر، اتدفع منها " + mny(paid) +
      (left > 0 ? " ولسه على العملاء " + mny(left) : " وكله متدفع") + ".";
  }

  window.sendChat = function(text){
    try{
      var a = answer(text);
      if(a){ pushBot(a); return; }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

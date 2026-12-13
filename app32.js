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
    /* «نتفليكس» لازم تلاقي «Netflix شهري»: بنجيب كل أسماء نفس المنصة
       (عربي وإنجليزي) ونطابق عليهم كلهم. */
    var aliases = (function(){
      var out = {};
      var push = function(x){ var n = norm(x); if(n) out[n] = 1; };
      push(svc);
      var canon = svc;
      try{ if(typeof aiMatchService === "function"){ var c = aiMatchService(norm(svc)); if(c) canon = c; } }catch(e){}
      push(canon);
      try{
        if(typeof AI_SERVICE_WORDS !== "undefined"){
          for(var j = 0; j < AI_SERVICE_WORDS.length; j += 2){
            var grp = AI_SERVICE_WORDS[j], c2 = AI_SERVICE_WORDS[j+1];
            var hit = norm(c2) === norm(canon) || norm(c2) === norm(svc);
            for(var g = 0; g < grp.length && !hit; g++)
              if(norm(grp[g]) === norm(canon) || norm(grp[g]) === norm(svc)) hit = true;
            if(hit){ push(c2); for(var k = 0; k < grp.length; k++) push(grp[k]); }
          }
        }
      }catch(e){}
      try{
        (state.platforms || []).forEach(function(pl){
          if(norm(pl.name) === norm(canon) || norm(pl.name) === norm(svc)) push(pl.name);
        });
      }catch(e){}
      return Object.keys(out);
    })();
    var rows = financeSalesRows().filter(function(r){
      var s = norm(r.service || "");
      for(var i = 0; i < aliases.length; i++){ if(aliases[i] && s.indexOf(aliases[i]) >= 0) return true; }
      return false;
    });
    if(aliases.length) svc = (function(){
      try{ if(typeof aiMatchService === "function"){ var c3 = aiMatchService(norm(svc)); if(c3) return c3; } }catch(e){}
      return svc;
    })();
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

/* app98: «لو» سيناريو دفع بدون أي بطاقة، دفع للمزوّد كمصروف،
   والاشتراكات فوق/أقل من مبلغ.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app98) return;
  window.__app98 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function today(){ try{ return (typeof todayStr === "function") ? todayStr() : new Date().toISOString().slice(0,10); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function subOf(c){ return (state.subscriptions || []).filter(function(x){ return x.customerId === c.id && String(x.status||"") !== "cancelled"; }); }
  function platOf(x){ var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0]; return (p && p.name) || x.platformName || ""; }
  function salesOf(c){ return (state.sales || []).filter(function(x){ return norm(x.customerName||"") === norm(c.name); }); }
  function owedOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += Math.max(0, (+x.price||0) - (+x.paid||0)); });
    salesOf(c).forEach(function(x){ t += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
    return t;
  }
  function findCust(q){ var hit=null; customers().forEach(function(c){ if(!hit && q.indexOf(norm(c.name))>=0) hit=c; }); return hit; }
  function cashNow(){
    var c = 0, e = 0;
    (state.sales || []).forEach(function(x){ c += (+x.paid||0); });
    (state.subscriptions || []).forEach(function(x){ c += (+x.paid||0); });
    (state.expenses || []).forEach(function(x){ e += (+x.amount||0); });
    return c - e;
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) سيناريو «لو» — حسبة بس، مفيش بطاقة */
    if(/^(لو|اذا|إذا)\s/.test(q) && !/(هيبقى معايا|يبقى معايا|هيبقى معاك|الكاش|الخزنه|الخزنة)/.test(q)){
      var cH = findCust(q);
      var amtH = (q.match(/(\d{1,6})/) || [])[1];
      if(cH && amtH && /(دفع|سدد|حول)/.test(q)){
        var a = parseInt(amtH,10);
        var od = owedOf(cH);
        return "دي حسبة بس — مش هسجل أي بطاقة.\n" +
          "لو " + cH.name + " دفع " + money(a) + ":\n" +
          "• يفضل عليه " + money(Math.max(0, od - a)) + " من " + money(od) + ".\n" +
          "• والكاش في إيدك يبقى " + money(cashNow() + Math.min(a, Math.max(0, od))) + ".\n" +
          "لو الدفع حصل فعلاً قولي «" + cH.name + " دفع " + amtH + "» وأنا أعملك البطاقة.";
      }
    }

    /* ٢) دفعت للمزوّد -> مصروف */
    if(/(دفعت|سجل|ادفع)\s*(\d{1,6})?\s*(?:للمزود|للمزوّد|للمورد|للموزع)/.test(q) && typeof aiEmitAction === "function"){
      var mP = q.match(/(\d{1,6})/);
      if(mP){
        var amtP = parseInt(mP[1],10);
        try{ aiEmitAction({ type:"add_expense", title:"دفع للمزوّد", amount:amtP, date:today() }); }catch(e){}
        return "دي فلوس خارجة للمزوّد — بتتسجل مصروف:\n" +
          "• البطاقة: «دفع للمزوّد» " + money(amtP) + " بتاريخ " + today() + ".\n" +
          "أكّدها وأنا أسجلها. (ولو دي تجديد حساب، سجّلها من شاشة الحسابات عشان تتحدث تكلفة التجديد.)";
      }
    }

    /* ٣) الاشتراكات فوق/أقل من مبلغ */
    var aboveM = q.match(/(فوق|اكتر من|أكتر من|اعلي من|أعلى من)\s*(\d{1,6})/);
    var belowM = q.match(/(اقل من|أقل من|تحت)\s*(\d{1,6})/);
    if((aboveM || belowM) && /(اشتراك|اشتراكات)/.test(q)){
      var isAbove = !!aboveM;
      var lim = parseInt((aboveM || belowM)[2],10);
      var rows = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var p = +x.price||0;
        if(isAbove ? p > lim : p < lim){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          rows.push((c ? c.name : "عميل") + " — " + platOf(x) + " " + money(p));
        }
      });
      if(rows.length) return "اشتراكات " + (isAbove ? "فوق " : "أقل من ") + money(lim) + " (" + rows.length + "):\n• " + rows.join("\n• ");
      return "مفيش اشتراك " + (isAbove ? "فوق " : "أقل من ") + money(lim) + ".";
    }

    return "";
  }

  window.sendChat = function(text){
    try{
      var a = answer(text);
      if(a){
        chatMessages.push({ who:"bot", text:a, source:"local" });
        if(typeof renderChatMessages === "function") renderChatMessages();
        if(typeof persist === "function") persist();
        return;
      }
    }catch(e){}
    return chain.apply(this, arguments);
  };
})();

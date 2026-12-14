/* app109: لو عميل دفع مبلغ معيّن يفضل كام، الداخل المتوقع الشهر الجاي،
   متأخرات الشهر اللي فات، ومنصة جديدة بتكلفة معيّنة.
   بيتحمّل بعد app108 وقبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app109) return;
  window.__app109 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function today(){ try{ return (typeof todayStr === "function") ? todayStr() : new Date().toISOString().slice(0,10); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function fmtD(d){ try{ return (typeof fmtDate === "function") ? fmtDate(d) : String(d||"").slice(0,10); }catch(e){ return String(d||"").slice(0,10); } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function platforms(){ return (state && state.platforms) ? state.platforms : []; }
  function platOf(x){ var p = platforms().filter(function(pp){ return pp.id === x.platformId; })[0]; return (p && p.name) || x.platformName || ""; }
  function planOf(p){ return (p && p.plans && p.plans[0]) ? p.plans[0] : null; }
  function subsOf(c){ return (state.subscriptions || []).filter(function(x){ return x.customerId === c.id && String(x.status||"") !== "cancelled"; }); }
  function salesOf(c){ return (state.sales || []).filter(function(x){ return norm(x.customerName||"") === norm(c.name); }); }
  function findCust(q){ var hit=null; customers().forEach(function(c){ var n=norm(c.name); if(!hit && n && q.indexOf(n)>=0) hit=c; }); return hit; }
  function owedOf(c){
    var t = 0;
    subsOf(c).forEach(function(x){ t += Math.max(0, (+x.price||0) - (+x.paid||0)); });
    salesOf(c).forEach(function(x){ t += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
    return t;
  }
  function cashNow(){
    var t = 0;
    (state.sales || []).forEach(function(x){ t += (+x.paid||0); });
    (state.subscriptions || []).forEach(function(x){ t += (+x.paid||0); });
    (state.expenses || []).forEach(function(e){ t -= (+e.amount||0); });
    return t;
  }
  function monthName(offset){
    var names = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
    var d = new Date(today()+"T00:00:00");
    var m = d.getMonth() + (offset||0), y = d.getFullYear();
    while(m > 11){ m -= 12; y++; }
    while(m < 0){ m += 12; y--; }
    return { key: y + "-" + (m < 9 ? "0" : "") + (m+1), label: names[m] + " " + y };
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) لو عميل دفع مبلغ معيّن: يفضل كام */
    var payM = q.match(/(?:دفع|دفعت|سدد|سددت)\s*(\d{2,6})/);
    if(/(لو|اذا|إذا)/.test(q) && payM){
      var namedP = 0;
      customers().forEach(function(c){ var n = norm(c.name); if(n && q.indexOf(n) >= 0) namedP++; });
      var cP = (namedP === 1) ? findCust(q) : null;
      if(cP){
        var amtP = parseInt(payM[1],10), owedP = owedOf(cP);
        if(owedP <= 0) return cP.name + " مفيش عليه أي باقي أصلاً ✅ — مفيش حاجة تتدفع.";
        var willPay = Math.min(amtP, owedP);
        return "لو " + cP.name + " دفع " + money(amtP) + ":\n" +
          "• هيتسجل منه " + money(willPay) + (amtP > owedP ? " (الباقي عليه " + money(owedP) + " بس، فالزيادة مش هتتحسب)" : "") + ".\n" +
          "• يفضل عليه " + money(owedP - willPay) + ".\n" +
          "• الكاش في إيدك يبقى " + money(cashNow() + willPay) + " بدل " + money(cashNow()) + ".";
      }
    }

    /* ٢) الداخل المتوقع الشهر الجاي */
    if(/(الشهر الجاي|الشهر القادم|الشهر اللي جاي)/.test(q) && /(هيدخل|هيتحصل|هيتحصّل|متوقع|دخل|ايجار|إيجار)/.test(q)){
      var nextM = monthName(1), rowsN = [], totN = 0;
      (state.subscriptions || []).forEach(function(s){
        if(String(s.status||"") === "cancelled") return;
        var en = String(s.end||"").slice(0,7);
        if(en !== nextM.key) return;
        var cc = customers().filter(function(c){ return c.id === s.customerId; })[0];
        rowsN.push((cc ? cc.name : "عميل") + " — " + platOf(s) + " " + money(+s.price||0) + " (ينتهي " + fmtD(s.end) + ")");
        totN += (+s.price||0);
      });
      if(rowsN.length) return "الداخل المتوقع في " + nextM.label + ": " + money(totN) + " من الاشتراكات المسجلة اللي بتنتهي الشهر ده.\n• " + rowsN.join("\n• ");
      return "مفيش اشتراك مسجل بينتهي في " + nextM.label + "، فمفيش دخل متوقع من الاشتراكات فيه لحد دلوقتي.";
    }

    /* ٣) متأخرات الشهر اللي فات */
    if(/(الشهر اللي فات|الشهر الماضي|الشهر السابق)/.test(q) && /(متاخر|متأخر|مش دفع|ما دفع|لسه|باقي|عليهم)/.test(q)){
      var prevM = monthName(-1), rowsL = [], totL = 0;
      (state.sales || []).forEach(function(x){
        if(String(x.date||"").slice(0,7) !== prevM.key) return;
        var owed = Math.max(0, (+x.amount||0) - (+x.paid||0));
        if(owed <= 0) return;
        rowsL.push((x.customerName||"") + " — " + money(owed) + " (" + fmtD(x.date) + ")");
        totL += owed;
      });
      (state.subscriptions || []).forEach(function(s){
        if(String(s.status||"") === "cancelled") return;
        var st = String(s.start||"").slice(0,7), en = String(s.end||"").slice(0,7);
        var inPrev = st === prevM.key || en === prevM.key;
        if(!inPrev) return;
        var owed2 = Math.max(0, (+s.price||0) - (+s.paid||0));
        if(owed2 <= 0) return;
        var cc = customers().filter(function(c){ return c.id === s.customerId; })[0];
        rowsL.push((cc ? cc.name : "عميل") + " — اشتراك " + platOf(s) + " " + money(owed2));
        totL += owed2;
      });
      if(!totL) return "مفيش متأخرات من " + prevM.label + " — كل اللي في الشهر ده اتسدد ✅";
      return "متأخرات " + prevM.label + ": " + money(totL) + ".\n• " + rowsL.join("\n• ");
    }

    /* ٤) منصة جديدة بتكلفة معيّنة */
    if(/(منصه|منصة|بلاتفورم)/.test(q) && /(جديده|جديدة|زودت|ضفت|اضفت|أضفت)/.test(q)){
      var costM = q.match(/(?:بتكلفه|بتكلفة|تكلفتها|التكلفه|التكلفة)\s*(\d{2,6})/);
      var priceM2 = q.match(/(?:بسعر|بـ|ب)\s*(\d{2,6})/);
      if(costM){
        var cNew = parseInt(costM[1],10);
        var pNew = priceM2 ? parseInt(priceM2[1],10) : 0;
        if(pNew > 0){
          return "منصة جديدة بتكلفة " + money(cNew) + " وسعر " + money(pNew) + ":\n" +
            "• هامش العميل: " + money(pNew - cNew) + (pNew - cNew <= 0 ? " ⚠️ بالسعر ده مش بتكسب" : "") + ".\n" +
            "• 10 عملاء = " + money((pNew - cNew) * 10) + " في الشهر، و" + money((pNew - cNew) * 120) + " في السنة.";
        }
        return "تمام — تكلفة المنصة الجديدة " + money(cNew) + " في الشهر للعميل.\n" +
          "قولي هتبيعها بكام للعميل وأنا أحسب الهامش والمكسب الشهري. (مش بحسب بأسعار منصاتك التانية عشان مفيش رقم متخترع.)";
      }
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

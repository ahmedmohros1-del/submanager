/* app108: لو عميل دفع المتأخر، تحصيل الاشتراكات، اللي هيستحق الأسبوع ده،
   تكلفة عميل جديد على منصة، وتكلفة كل منصة.
   بيتحمّل بعد app107 وقبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app108) return;
  window.__app108 = 1;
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
  function findAllCust(q){ var f=[]; customers().forEach(function(c){ var n=norm(c.name); if(n && q.indexOf(n)>=0) f.push(c); }); return f; }
  var aliases = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function aliasKey(w){
    var ww = norm(w||"").replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
    if(!ww) return null;
    if(aliases[ww]) return aliases[ww];
    var hit=null;
    Object.keys(aliases).forEach(function(k){ if(!hit && ww.indexOf(k)>=0) hit=aliases[k]; });
    return hit || ww.toLowerCase();
  }
  function findPlat(q){
    var ql = String(q).toLowerCase(), hit = null;
    platforms().forEach(function(p){ var n = norm(p.name).toLowerCase(); if(!hit && n && ql.indexOf(n) >= 0) hit = p; });
    if(hit) return hit;
    var toks = ql.split(/[^\u0600-\u06FFA-Za-z]+/).filter(Boolean);
    for(var i=0;i<toks.length && !hit;i++){
      var k = aliasKey(toks[i]);
      if(k) hit = platforms().filter(function(p){ var n=norm(p.name).toLowerCase(); return n.indexOf(k) >= 0 || k.indexOf(n) >= 0; })[0] || null;
    }
    return hit;
  }
  function owedOf(c){
    var t = 0;
    subsOf(c).forEach(function(x){ t += Math.max(0, (+x.price||0) - (+x.paid||0)); });
    salesOf(c).forEach(function(x){ t += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
    return t;
  }
  function paidOf(c){
    var t = 0;
    subsOf(c).forEach(function(x){ t += (+x.paid||0); });
    salesOf(c).forEach(function(x){ t += (+x.paid||0); });
    return t;
  }
  function activeSubsOn(plName){
    var t = today();
    return (state.subscriptions || []).filter(function(x){
      return String(x.status||"") !== "cancelled" && String(x.end||"") >= t &&
        norm(platOf(x)).toLowerCase() === norm(plName).toLowerCase();
    });
  }
  function cashNow(){
    var t = 0;
    (state.sales || []).forEach(function(x){ t += (+x.paid||0); });
    (state.subscriptions || []).forEach(function(x){ t += (+x.paid||0); });
    (state.expenses || []).forEach(function(e){ t -= (+e.amount||0); });
    return t;
  }
  function daysLeft(d){ try{
      var a = new Date(today()+"T00:00:00"), b = new Date(String(d).slice(0,10)+"T00:00:00");
      return Math.round((b-a)/86400000);
    }catch(e){ return 0; } }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) لو عميل دفع المتأخر: يفضل عليه كام */
    if(/(لو|اذا|إذا)/.test(q) && /(دفع|سدد|حول)/.test(q) && /(المتاخر|المتأخر|الباقي|الباقى|اللي عليه|كل اللي عليه|المتبقي)/.test(q)){
      var cs = findAllCust(q);
      if(cs.length === 1 && !/\d{2,6}/.test(q)){
        var c = cs[0], owed = owedOf(c);
        if(owed <= 0) return c.name + " مفيش عليه أي باقي أصلاً ✅";
        return "لو " + c.name + " دفع اللي عليه (" + money(owed) + "):\n" +
          "• يفضل عليه 0 جنيه.\n" +
          "• الكاش في إيدك يبقى " + money(cashNow() + owed) + " بدل " + money(cashNow()) + ".\n" +
          "• إجمالي اللي اتحصل منه يبقى " + money(paidOf(c) + owed) + ".";
      }
    }

    /* ٢) تحصيل الاشتراكات بس (مش المبيعات) */
    if(/(اتحصل|محصل|تحصيل|دخل)/.test(q) && /(من الاشتراكات|الاشتراكات بس|اشتراكات بس)/.test(q) &&
       !/(السنه|السنة|سنوي|الشهر|شهر)/.test(q)){
      var totSubPaid = 0, linesSP = [];
      (state.subscriptions || []).forEach(function(s){
        var pd = +s.paid||0;
        if(pd <= 0) return;
        var cc = customers().filter(function(c){ return c.id === s.customerId; })[0];
        totSubPaid += pd;
        linesSP.push((cc ? cc.name : "عميل") + " — " + platOf(s) + " " + money(pd));
      });
      if(!totSubPaid) return "مفيش أي تحصيل مسجل على الاشتراكات لحد دلوقتي.";
      return "اللي اتحصل من الاشتراكات: " + money(totSubPaid) + ".\n• " + linesSP.join("\n• ") +
        "\n(دي مدفوعات الاشتراكات بس — مش المبيعات.)";
    }

    /* ٣) اللي هيستحق الأسبوع ده */
    if(/(الاسبوع|الأسبوع|7 ايام|٧ ايام)/.test(q) && /(هيتحصل|هيتحصّل|يستحق|هيخلص|تجديد|متاخر|متأخر)/.test(q)){
      var rowsW = [];
      (state.subscriptions || []).forEach(function(s){
        if(String(s.status||"") === "cancelled") return;
        var d = daysLeft(s.end);
        if(d < 0 || d > 7) return;
        var cc = customers().filter(function(c){ return c.id === s.customerId; })[0];
        rowsW.push({ name:(cc ? cc.name : "عميل"), plat:platOf(s), end:s.end, d:d, owed:Math.max(0, (+s.price||0) - (+s.paid||0)) });
      });
      var owedAll = 0, owedN = 0;
      customers().forEach(function(c){ var o = owedOf(c); if(o > 0){ owedAll += o; owedN++; } });
      var outW = "";
      if(rowsW.length){
        outW = "الأسبوع ده (" + rowsW.length + " اشتراك):\n• " + rowsW.map(function(r){
          return r.name + " — " + r.plat + " — " + (r.d === 0 ? "بينتهي النهاردة" : "فاضل " + r.d + " يوم") +
            " (" + fmtD(r.end) + ")" + (r.owed > 0 ? "، عليه " + money(r.owed) : "");
        }).join("\n• ");
      } else {
        var nextS = null;
        (state.subscriptions || []).forEach(function(s){
          if(String(s.status||"") === "cancelled") return;
          var d = daysLeft(s.end);
          if(d > 7 && (!nextS || d < nextS.d)) nextS = { d:d, end:s.end, s:s };
        });
        outW = "مفيش اشتراك بيخلص أو بيتجدد خلال 7 أيام من النهاردة" +
          (nextS ? ". أقرب واحد بعد " + nextS.d + " يوم (" + fmtD(nextS.end) + ")." : ".");
      }
      if(owedAll > 0) outW += "\nوفاضل على العملاء " + money(owedAll) + " من " + owedN + " عميل — يتخصم في أي وقت مش مرتبط بالأسبوع.";
      return outW;
    }

    /* ٤) تكلفة عميل جديد على منصة */
    if(/(عميل|واحد)\s*(جديد)?/.test(q) && /(يكلفني|هيكلفني|تكلفه|تكلفة|بيكلفني)/.test(q)){
      var pNew = findPlat(q);
      if(pNew){
        var plNew = planOf(pNew);
        if(plNew){
          var costNew = +plNew.cost||0, priceNew = +plNew.price||0;
          var cntNew = activeSubsOn(pNew.name).length;
          return "عميل جديد على " + pNew.name + ":\n" +
            "• يكلفك " + money(costNew) + " في الشهر (تكلفة الباقة).\n" +
            "• لو سعّرته زي السعر الحالي " + money(priceNew) + "، هامشك " + money(priceNew - costNew) + ".\n" +
            "• عندك " + cntNew + " عميل شغال على المنصة دلوقتي، فالتكلفة الشهرية تزيد " + money(costNew) + " والمكسب يزيد " + money(priceNew - costNew) + ".";
        }
      }
    }

    /* ٥) تكلفة كل منصة — نفس تعريف شاشة المالية: الاشتراك اللي شغال في الشهر،
          والحساب الرئيسي بيتحسب مرة واحدة بتكلفة تجديده. */
    if(/(تكلفه|تكلفة|بيكلفك|بتكلفك)/.test(q) && /(كل|جميع)\s*(ال)?(منصات|منصه|المنصات)/.test(q)){
      var mk = today().slice(0,7);
      var byPlat = {}, accDone = {}, order = [];
      function overlapMonth(st, en){
        if(!st && !en) return false;
        var s1 = String(st||"").slice(0,10), e1 = String(en||"").slice(0,10);
        if(s1 && s1.slice(0,7) === mk) return true;
        if(e1 && e1.slice(0,7) === mk) return true;
        return !!(s1 && e1 && s1 < mk + "-01" && e1 >= mk + "-01");
      }
      (state.subscriptions || []).forEach(function(sub){
        if(String(sub.status||"") === "cancelled") return;
        if(!overlapMonth(sub.start, sub.end)) return;
        var pn = platOf(sub);
        if(byPlat[pn] === undefined){ byPlat[pn] = 0; order.push(pn); }
        var acc = (state.accounts || []).filter(function(a){ return a.id === sub.accountId; })[0];
        if(acc && (+acc.renewalCost||0) > 0){
          if(!accDone[acc.id]){ accDone[acc.id] = 1; byPlat[pn] += (+acc.renewalCost||0); }
          return;
        }
        byPlat[pn] += (+sub.cost||0);
      });
      var totCost = 0, rowsCost = [];
      order.forEach(function(pn){ totCost += byPlat[pn]; rowsCost.push(pn + ": " + money(byPlat[pn]) + " في الشهر"); });
      if(rowsCost.length){
        return "تكلفة المنصات الشهر ده:\n• " + rowsCost.join("\n• ") +
          "\nإجمالي تكلفة الاشتراكات: " + money(totCost) + " (زي شاشة المالية: تجديد الحساب الرئيسي مرة واحدة + الاشتراكات اللي من غير حساب).";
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

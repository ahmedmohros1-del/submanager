/* app105: سعر تجديد عميل، أفضل عميل، دخل الاشتراكات الشهر ده،
   رفع سعر كل المنصات بنسبة، ومين عليه مبلغ معيّن.
   بيتحمّل بعد app104 وقبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app105) return;
  window.__app105 = 1;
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
  function billedOf(c){
    var t = 0;
    subsOf(c).forEach(function(x){ t += (+x.price||0); });
    salesOf(c).forEach(function(x){ t += (+x.amount||0); });
    return t;
  }
  function paidOf(c){
    var t = 0;
    subsOf(c).forEach(function(x){ t += (+x.paid||0); });
    salesOf(c).forEach(function(x){ t += (+x.paid||0); });
    return t;
  }
  function activeSubs(){
    var t = today();
    return (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled" && String(x.end||"") >= t; });
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) مين عليه مبلغ معيّن */
    var owedM = q.match(/(?:عليه|عليهم|علي|علية)\s*(\d{2,6})/);
    if(owedM && /(مين|كام|مين اللي)/.test(q) && !findCust(q) && !/رفعت|زودت|جدد/.test(q)){
      var amtW = parseInt(owedM[1],10);
      var rowsW = customers().map(function(c){ return { name:c.name, owed:owedOf(c) }; }).filter(function(r){ return r.owed > 0; });
      var exact = rowsW.filter(function(r){ return r.owed === amtW; });
      var over = rowsW.filter(function(r){ return r.owed > amtW; });
      if(exact.length) return "عليهم " + money(amtW) + " بالظبط: " + exact.map(function(r){ return r.name; }).join("، ") + ".";
      if(over.length) return "مفيش حد عليه " + money(amtW) + " بالظبط. اللي عليهم أكتر من كده:\n• " +
        over.sort(function(a,b){ return a.owed - b.owed; }).map(function(r){ return r.name + " — " + money(r.owed); }).join("\n• ");
      return "مفيش حد عليه " + money(amtW) + " أو أكتر. أعلى باقي عند " +
        (rowsW.length ? rowsW.sort(function(a,b){ return b.owed - a.owed; })[0].name + " — " + money(rowsW[0].owed) : "مفيش حد");
    }

    /* ٢) سعر تجديد عميل (سؤال مش أمر) */
    if(/(جدد|تجديد|هيجدد|تجدد)/.test(q) && !/(^|\s)(جدد|جددلي)\s*(لـ|ل)/.test(q) && !/\d+\s*(شهر|شهور|سنه|سنة)/.test(q) &&
       !/(يخسرني|هيخسرني|خساره|خسارة|مشي|مشدش|مش هجدد|هيخسر|خسران)/.test(q)){
      var cRen = findCust(q);
      if(cRen){
        var subsRen = subsOf(cRen);
        if(subsRen.length){
          var sRen = subsRen[0], priceRen = +sRen.price||0, costRen = +sRen.cost||0;
          var endRen = String(sRen.end||"");
          var ended = endRen && endRen < today();
          var owedRen = owedOf(cRen);
          return "لو " + cRen.name + " جدد " + platOf(sRen) + ":\n" +
            "• سعر التجديد: " + money(priceRen) + " في الشهر (تكلفتك " + money(costRen) + "، هامشك " + money(priceRen - costRen) + ").\n" +
            "• اشتراكه الحالي " + (ended ? "خلص " + fmtD(endRen) : "بينتهي " + fmtD(endRen)) + "." +
            (owedRen > 0 ? "\n• وعليه دلوقتي " + money(owedRen) + " — تتضاف على التجديد أو تتحصّل الأول." : "");
        }
        var owedOnly = owedOf(cRen);
        return cRen.name + " معندوش اشتراك مسجل أجدده" + (owedOnly > 0 ? " — بس عليه " + money(owedOnly) + " من مبيعات." : ".");
      }
    }

    /* ٣) أفضل عميل */
    if(/(افضل|احسن|اكبر|اهم)\s*(عميل|واحد)/.test(q)){
      var rowsB = customers().map(function(c){ return { c:c, billed:billedOf(c), paid:paidOf(c), owed:owedOf(c) }; })
        .filter(function(r){ return r.billed > 0; }).sort(function(a,b){ return b.billed - a.billed; });
      if(rowsB.length){
        var top = rowsB[0];
        return "أفضل عميل عندك: " + top.c.name + " — محسوب عليه " + money(top.billed) +
          " (دفع " + money(top.paid) + "، فاضل " + money(top.owed) + ").\n" +
          (rowsB.length > 1 ? "بعده: " + rowsB.slice(1,3).map(function(r){ return r.c.name + " " + money(r.billed); }).join("، ") + "." : "");
      }
      return "مفيش عملاء عليهم مبالغ مسجلة عشان أقول مين الأفضل.";
    }

    /* ٤) دخل الاشتراكات الشهر ده */
    if(/(دخل|ايراد|إيراد|مبيعات)\s*(الاشتراكات|الاشتراك)/.test(q) || (/(دخل|ايراد|إيراد)/.test(q) && /(من الاشتراكات|الاشتراكات)/.test(q))){
      var mk = today().slice(0,7);
      var rowsInc = [], totInc = 0;
      (state.subscriptions || []).forEach(function(s){
        if(String(s.status||"") === "cancelled") return;
        var st = String(s.start||"").slice(0,10), en = String(s.end||"").slice(0,10);
        var inMonth = (st && st.slice(0,7) === mk) || (en && en.slice(0,7) === mk) || (st && st < mk + "-01" && en && en >= mk + "-01");
        if(!inMonth) return;
        var cc = customers().filter(function(c){ return c.id === s.customerId; })[0];
        rowsInc.push((cc ? cc.name : "عميل") + " — " + platOf(s) + " " + money(+s.price||0));
        totInc += (+s.price||0);
      });
      if(rowsInc.length) return "دخل الاشتراكات المسجل في " + mk + ": " + money(totInc) + ".\n• " + rowsInc.join("\n• ");
      return "مفيش اشتراكات مسجلة على " + mk + ".";
    }

    /* ٥) رفع سعر كل المنصات بنسبة */
    var allM = q.match(/(\d{1,3})\s*(?:%|٪|في الميه|في المية|بالميه|بالمية)/);
    if(allM && /(كل|جميع)\s*(ال)?(منصات|منصه|المنصات)/.test(q) && /(رفع|زود|غلي|زياده|زيادة)/.test(q)){
      var pctAll = parseInt(allM[1],10);
      if(pctAll > 0 && pctAll < 200){
        var linesAll = [], oldTot = 0, newTot = 0;
        platforms().forEach(function(p){
          var pl = planOf(p);
          if(!pl) return;
          var op = +pl.price||0, cp = +pl.cost||0;
          var np = Math.round(op * (1 + pctAll/100));
          var cntP = activeSubs().filter(function(x){ return norm(platOf(x)).toLowerCase() === norm(p.name).toLowerCase(); }).length;
          oldTot += Math.max(0, op - cp) * cntP;
          newTot += Math.max(0, np - cp) * cntP;
          linesAll.push(p.name + ": " + money(op) + " ← " + money(np) + " (هامش " + money(op - cp) + " ← " + money(np - cp) + "، " + cntP + " عميل)");
        });
        if(linesAll.length) return "لو رفعت سعر كل المنصات " + pctAll + "%:\n• " + linesAll.join("\n• ") +
          "\nالمكسب الشهري من الاشتراكات الشغالة: " + money(newTot) + " بدل " + money(oldTot) + ".";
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

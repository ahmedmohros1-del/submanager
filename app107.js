/* app107: شهر مجاني وخسارته، دخل الاشتراكات في السنة، مين مش دافع،
   تحصيل عميل بصيغة «دخل الخزنة من»، الباقي على أكتر من عميل،
   واللي هيتحصل من الاشتراكات بس.
   بيتحمّل بعد app106 وقبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app107) return;
  window.__app107 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function today(){ try{ return (typeof todayStr === "function") ? todayStr() : new Date().toISOString().slice(0,10); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function fmtD(d){ try{ return (typeof fmtDate === "function") ? fmtDate(d) : String(d||"").slice(0,10); }catch(e){ return String(d||"").slice(0,10); } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function platforms(){ return (state && state.platforms) ? state.platforms : []; }
  function platOf(x){ var p = platforms().filter(function(pp){ return pp.id === x.platformId; })[0]; return (p && p.name) || x.platformName || ""; }
  function subsOf(c){ return (state.subscriptions || []).filter(function(x){ return x.customerId === c.id && String(x.status||"") !== "cancelled"; }); }
  function salesOf(c){ return (state.sales || []).filter(function(x){ return norm(x.customerName||"") === norm(c.name); }); }
  function findAllCust(q){
    var found = [];
    customers().forEach(function(c){ var n = norm(c.name); if(n && q.indexOf(n) >= 0) found.push(c); });
    return found;
  }
  function owedOf(c){
    var t = 0;
    subsOf(c).forEach(function(x){ t += Math.max(0, (+x.price||0) - (+x.paid||0)); });
    salesOf(c).forEach(function(x){ t += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
    return t;
  }
  function owedSubsOf(c){
    var t = 0;
    subsOf(c).forEach(function(x){ t += Math.max(0, (+x.price||0) - (+x.paid||0)); });
    return t;
  }
  function paidOf(c){
    var t = 0;
    subsOf(c).forEach(function(x){ t += (+x.paid||0); });
    salesOf(c).forEach(function(x){ t += (+x.paid||0); });
    return t;
  }
  function billedOf(c){
    var t = 0;
    subsOf(c).forEach(function(x){ t += (+x.price||0); });
    salesOf(c).forEach(function(x){ t += (+x.amount||0); });
    return t;
  }
  function activeSubs(){
    var t = today();
    return (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled" && String(x.end||"") >= t; });
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) شهر مجاني: خسارة الدخل وتكلفة الشهر لسه بتتدفع */
    if(/(شهر مجاني|شهر مجانا|مجانا|مجاناً|ببلاش|بالمجان|فري)/.test(q) && /(خسار|هخسر|تكلف|يخسرني|اخسر)/.test(q)){
      var subsFree = activeSubs();
      if(!subsFree.length) return "مفيش اشتراكات شغالة دلوقتي عشان أحسب شهر مجاني.";
      var revFree = 0, costFree = 0, perFree = [];
      subsFree.forEach(function(s){
        var cc = customers().filter(function(c){ return c.id === s.customerId; })[0];
        var priceFree = +s.price||0, costLineFree = +s.cost||0;
        revFree += priceFree; costFree += costLineFree;
        perFree.push((cc ? cc.name : "عميل") + " — تفوتك " + money(priceFree) + " وتدفع " + money(costLineFree));
      });
      var netFree = revFree - costFree;
      var oneSub = subsFree[0];
      var oneCust = customers().filter(function(c){ return c.id === oneSub.customerId; })[0];
      return "لو عرضت شهر مجاني:\n" +
        "• لكل العملاء الشغالين (" + subsFree.length + "): تفوتك إيرادات " + money(revFree) + " وتفضل تدفع تكلفة " + money(costFree) + "، يعني صافي الخسارة " + money(netFree) + ".\n" +
        "• " + perFree.join("\n• ") + "\n" +
        "• لو لعميل واحد بس (" + (oneCust ? oneCust.name : "عميل") + "): خسارتك " + money((+oneSub.price||0) - (+oneSub.cost||0)) + ".";
    }

    /* ٢) دخل الاشتراكات في السنة */
    if(/(السنه|السنة|سنوي|من اول السنه|من أول السنة)/.test(q) && /(دخل|ايراد|إيراد|كسبت|مبيعات)/.test(q) && /اشتراك/.test(q)){
      var y = today().slice(0,4), rowsY = [], totY = 0;
      (state.subscriptions || []).forEach(function(s){
        if(String(s.status||"") === "cancelled") return;
        var st = String(s.start||"").slice(0,10), en = String(s.end||"").slice(0,10);
        if((st && st.slice(0,4) === y) || (en && en.slice(0,4) === y)){
          var cc = customers().filter(function(c){ return c.id === s.customerId; })[0];
          rowsY.push((cc ? cc.name : "عميل") + " — " + platOf(s) + " " + money(+s.price||0));
          totY += (+s.price||0);
        }
      });
      if(rowsY.length) return "دخل الاشتراكات المسجل في سنة " + y + ": " + money(totY) + ".\n• " + rowsY.join("\n• ");
      return "مفيش اشتراكات مسجلة في سنة " + y + ".";
    }

    /* ٣) مين مش دافع / كام عميل مش دافع */
    if(/(مش|ما|لسه|لسة)\s*(دفع|دافع|دفعوا|سدد)/.test(q) && /(كام|مين|عدد)/.test(q)){
      var rowsNP = customers().map(function(c){ return { c:c, owed:owedOf(c), billed:billedOf(c) }; })
        .filter(function(r){ return r.owed > 0; }).sort(function(a,b){ return b.owed - a.owed; });
      if(!rowsNP.length) return "كل العملاء سددوا — مفيش حد عليه باقي ✅";
      var totNP = rowsNP.reduce(function(a,r){ return a + r.owed; }, 0);
      return rowsNP.length + " عميل لسه ما سددوش بالكامل:\n• " +
        rowsNP.map(function(r){ return r.c.name + " — فاضل " + money(r.owed) + " من " + money(r.billed); }).join("\n• ") +
        "\nالإجمالي " + money(totNP) + ".";
    }

    /* ٤) تحصيل عميل بصيغة «دخل الخزنة من» / «اتحصل من» */
    if(/(دخل|دخلت|وصل)\s*(?:لي|ل|في)?\s*(?:الخزنه|الخزنة)?\s*(?:من|لـ|ل)\s*([\u0600-\u06FF]{2,20})/.test(q) && !/(الشهر|شهر|السنة|النهاردة|النهارده|السنه)/.test(q) &&
       !/(لو|اذا|إذا)/.test(q) && !/\d{2,6}/.test(q)){
      var cIn = findAllCust(q);
      if(cIn.length === 1){
        var c1 = cIn[0], paid1 = paidOf(c1), billed1 = billedOf(c1), owed1 = owedOf(c1);
        if(billed1 > 0) return "اللي دخل من " + c1.name + ": " + money(paid1) + " من إجمالي " + money(billed1) +
          (owed1 > 0 ? "، وفاضل عليه " + money(owed1) : "، ومفيش عليه باقي ✅") + ".";
        return c1.name + " معندوش أي حركة مسجلة، فمفيش فلوس دخلت منه.";
      }
    }

    /* ٥) الباقي على أكتر من عميل */
    if(/(الباقي|الفاضل|فاضل|عليهم|علي)\s*(علي|على|لـ|ل)?/.test(q) && /(و|,|،)/.test(q) &&
       !/(لو|اذا|إذا)/.test(q) && !/\d{2,6}/.test(q)){
      var multi = findAllCust(q);
      if(multi.length >= 2 && !/(الشهر|شهر|السنة|النهاردة)/.test(q)){
        var rowsM = multi.map(function(c){ return { name:c.name, owed:owedOf(c) }; });
        var totM = rowsM.reduce(function(a,r){ return a + r.owed; }, 0);
        return "الباقي على " + multi.map(function(c){ return c.name; }).join(" و") + ":\n• " +
          rowsM.map(function(r){ return r.name + " — " + money(r.owed); }).join("\n• ") +
          "\nالإجمالي " + money(totM) + ".";
      }
    }

    /* ٦) اللي هيتحصل من الاشتراكات بس */
    if(/(هيتحصل|هيتحصّل|متبقي|فاضل)\s*(من)?\s*(الاشتراكات|الاشتراك)/.test(q) && !findAllCust(q).length){
      var rowsSub = customers().map(function(c){ return { name:c.name, owed:owedSubsOf(c) }; }).filter(function(r){ return r.owed > 0; });
      var totSub = rowsSub.reduce(function(a,r){ return a + r.owed; }, 0);
      if(!totSub) return "مفيش أي باقي على الاشتراكات — كله متسدد ✅";
      return "اللي هيتحصل من الاشتراكات: " + money(totSub) + ".\n• " +
        rowsSub.map(function(r){ return r.name + " — " + money(r.owed); }).join("\n• ");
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

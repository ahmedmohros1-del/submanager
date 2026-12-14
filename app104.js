/* app104: أرباح منصة معيّنة الشهر ده، آخر عميل دفع، لو جبت عملاء جداد على
   منصة، وتخفيض سعر منصة وأثره على الهامش.
   بيتحمّل بعد app103 وقبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app104) return;
  window.__app104 = 1;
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
  function custOf(x){ return customers().filter(function(c){ return c.id === x.customerId; })[0]; }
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
  function activeSubsOn(plName){
    var t = today();
    return (state.subscriptions || []).filter(function(x){
      return String(x.status||"") !== "cancelled" && String(x.end||"") >= t &&
        norm(platOf(x)).toLowerCase() === norm(plName).toLowerCase();
    });
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) أرباح منصة معيّنة (الشهر ده / عموماً) */
    if(/(ربح|ارباح|مكسب|هامش)/.test(q) && !/(لو|هيخسرني|رفعت|زودت|خفضت|نزلت)/.test(q) && !/(كام عميل|عدد العملاء)/.test(q)){
      var pPr = findPlat(q);
      if(pPr){
        var subsPr = activeSubsOn(pPr.name);
        var plPr = planOf(pPr);
        var billedPr = 0, costPr = 0, linesPr = [];
        subsPr.forEach(function(s){
          var pricePr = (+s.price||0), costLine = (+s.cost||0) || (plPr ? +plPr.cost||0 : 0);
          billedPr += pricePr; costPr += costLine;
          var cc = custOf(s);
          linesPr.push((cc ? cc.name : "عميل") + " — " + money(pricePr) + " (تكلفته " + money(costLine) + ")");
        });
        /* مبيعات مسجلة على نفس المنصة (من غير تكلفة مسجلة) */
        var salesPr = 0, salesNames = [];
        (state.sales || []).forEach(function(x){
          if(norm(x.service||"").toLowerCase().indexOf(norm(pPr.name).toLowerCase()) < 0) return;
          salesPr += (+x.amount||0); salesNames.push((x.customerName||"") + " " + money(+x.amount||0));
        });
        if(!subsPr.length && !salesPr) return "مفيش حركة مسجلة على " + pPr.name + " لحد دلوقتي.";
        var outPr = "أرباح " + pPr.name + " من الاشتراكات الشغالة:\n" +
          "• محسوب عليهم: " + money(billedPr) + " — تكلفتك: " + money(costPr) + " — الهامش: " + money(billedPr - costPr) + " في الشهر.\n" +
          (linesPr.length ? "• " + linesPr.join("\n• ") + "\n" : "");
        if(salesPr) outPr += "وفيه كمان مبيعات مسجلة على المنصة بـ " + money(salesPr) + " (" + salesNames.join("، ") + ") — دي من غير تكلفة مسجلة، فمش داخلة في الهامش.";
        return outPr;
      }
    }

    /* ٢) آخر عميل دفع */
    if(/(اخر|آخر)\s*(عميل)?\s*(دفع|سدد|حصل)/.test(q) || /(مين|مين)\s*(دفع)\s*(اخر|آخر)/.test(q)){
      var lastPay = null;
      (state.sales || []).forEach(function(x){
        if((+x.paid||0) <= 0 || !x.date) return;
        if(!lastPay || String(x.date) > String(lastPay.date)) lastPay = x;
      });
      if(lastPay) return "آخر عميل دفع: " + (lastPay.customerName||"") + " — " + money(+lastPay.paid||0) +
        " يوم " + fmtD(lastPay.date) + " (بيع " + (lastPay.service||"") + ").";
      return "مفيش أي دفع مسجل لحد دلوقتي.";
    }

    /* ٣) لو جبت عملاء جداد على منصة */
    var addM = q.match(/(?:جبت|جيب|زودت|ضفت|ضميت)\s*(\d{1,4})\s*(?:عميل|عميله|عملاء)/);
    if(addM && /(مكسب|ربح|دخل|يزيد|هيزيد)/.test(q)){
      var pAdd = findPlat(q), nAdd = parseInt(addM[1],10);
      if(pAdd && nAdd > 0){
        var plAdd = planOf(pAdd);
        if(plAdd){
          var mAdd = (+plAdd.price||0) - (+plAdd.cost||0);
          var curAdd = activeSubsOn(pAdd.name).length;
          return "لو جبت " + nAdd + " عملاء جداد على " + pAdd.name + ":\n" +
            "• هامش العميل عندك: " + money(mAdd) + " في الشهر.\n" +
            "• المكسب يزيد " + money(mAdd * nAdd) + " في الشهر، و" + money(mAdd * nAdd * 12) + " في السنة.\n" +
            "• عدد العملاء على المنصة يبقى " + (curAdd + nAdd) + " (دلوقتي " + curAdd + ").";
        }
      }
    }

    /* ٤) تخفيض سعر منصة وأثره على الهامش */
    if(/(خفضت|نزلت|قللت|نزّلت|هخفض|هنزل|هقلل)/.test(q) && /(سعر|بسعر)/.test(q) && !/(خصم|نسبه|نسبة|%|٪)/.test(q)){
      var pCut = findPlat(q), numCut = q.match(/(\d{1,6})/);
      if(pCut && numCut){
        var plCut = planOf(pCut), valCut = parseInt(numCut[1],10);
        if(plCut && valCut > 0){
          var oldPC = +plCut.price||0, costC = +plCut.cost||0;
          var absCut = /(خفضت|نزلت|قللت|نزّلت|هخفض|هنزل|هقلل)\s*(?:سعر)?\s*[^\d]{0,20}(لـ|ل|الي|إلي|إلى)\s*\d/.test(q);
          var newPC = absCut ? valCut : oldPC - valCut;
          if(newPC < 0) newPC = 0;
          var oldMC = Math.max(0, oldPC - costC), newMC = Math.max(0, newPC - costC);
          var cntC = activeSubsOn(pCut.name).length;
          var outC = "سعر " + pCut.name + (absCut ? " يبقى " + money(newPC) : " يقل " + money(oldPC - newPC) + " ويبقى " + money(newPC)) + ":\n" +
            "• الهامش للعميل: " + money(newMC) + " بدل " + money(oldMC) + " (" + money(newMC - oldMC) + ").\n" +
            "• عندك " + cntC + " عميل شغال على المنصة، فالمكسب الشهري " + money(newMC * cntC) + " بدل " + money(oldMC * cntC) + ".\n" +
            "• في السنة: " + money(newMC * cntC * 12) + " بدل " + money(oldMC * cntC * 12) + ".";
          if(newMC <= 0) outC += "\n⚠️ بالسعر ده مش بتكسب — تكلفتك " + money(costC) + ".";
          return outC;
        }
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

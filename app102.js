/* app102: فاضل كام يوم على اشتراك عميل، زيادة سعر منصة وأثرها على المكسب،
   أكتر منصة بتربح منها، عدد اللي دفعوا الشهر ده، تقرير عام عن المحل،
   وتحصيل النهاردة.
   بيتحمّل بعد app101 وقبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app102) return;
  window.__app102 = 1;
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
  function findCust(q){ var hit=null; customers().forEach(function(c){ var n=norm(c.name); if(!hit && n && q.indexOf(n)>=0) hit=c; }); return hit; }
  var aliases = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "نتفلیکس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami", "شاهدvip":"shahid" };
  function aliasKey(w){
    var ww = norm(w||"").replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
    if(!ww) return null;
    if(aliases[ww]) return aliases[ww];
    var hit=null;
    Object.keys(aliases).forEach(function(k){ if(!hit && ww.indexOf(k)>=0) hit=aliases[k]; });
    if(hit) return hit;
    var pl = platforms().filter(function(p){ return norm(p.name).toLowerCase() === ww.toLowerCase(); })[0];
    return pl ? norm(pl.name).toLowerCase() : null;
  }
  function findPlat(q){
    var ql = String(q).toLowerCase(), hit = null;
    platforms().forEach(function(p){
      var n = norm(p.name).toLowerCase();
      if(!hit && n && ql.indexOf(n) >= 0) hit = p;
    });
    if(hit) return hit;
    var toks = ql.split(/[^\u0600-\u06FFA-Za-z]+/).filter(Boolean);
    for(var i=0;i<toks.length && !hit;i++){
      var k = aliasKey(toks[i]);
      if(k) hit = platforms().filter(function(p){ return norm(p.name).toLowerCase().indexOf(k) >= 0 || k.indexOf(norm(p.name).toLowerCase()) >= 0; })[0] || null;
    }
    return hit;
  }
  function daysBetween(a,b){ try{ return Math.round((new Date(String(b).slice(0,10)+"T00:00:00") - new Date(String(a).slice(0,10)+"T00:00:00"))/86400000); }catch(e){ return 0; } }
  function monthName(){
    var m = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
    var d = new Date(today()+"T00:00:00");
    return m[d.getMonth()] + " " + d.getFullYear();
  }
  function activeSubs(){
    var t = today();
    return (state.subscriptions || []).filter(function(x){
      return String(x.status||"") !== "cancelled" && String(x.end||"") >= t;
    });
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) فاضل كام يوم على اشتراك عميل بعينه — قبل قاعدة «فاضل على منصة»
          اللي كانت بتاخد اسم العميل كأنه منصة وترد «مفيش فاضل». */
    var dayWords = /(يوم|ايام)/.test(q);
    var whenWords = /(فاضل|باقي|متبقي|هيخلص|بيخلص|ينتهي|تنتهي|امتي|امتي|خلاص)/.test(q);
    if(dayWords && whenWords && !/(دفع|سدد|مصروف|بيع|سجل|معايا من|عميل من)/.test(q)){
      var cD = findCust(q);
      if(cD){
        var listD = subsOf(cD);
        if(!listD.length) return cD.name + " معندوش اشتراكات مسجلة لسه.";
        var linesD = listD.map(function(s){
          var left = daysBetween(today(), s.end);
          var stateTxt = left > 0 ? "فاضل " + left + " يوم" : (left === 0 ? "بيخلص النهاردة" : "خلص من " + Math.abs(left) + " يوم");
          return cD.name + " — " + platOf(s) + ": ينتهي " + fmtD(s.end) + " (" + stateTxt + ")";
        });
        return linesD.join("\n");
      }
    }

    /* ٢) لو رفعت سعر منصة بمبلغ: ده زيادة على السعر الحالي، مش سعر جديد.
          (كان بيتقرا سعر مطلق فيطلع هامش 0.) */
    if(/(رفعت|زودت|غليت|عليت|هرفع|هزود|هغلي)/.test(q) && /(مكسب|هامش|اكسب|يزيد|هيزيد|الفرق|هكسب)/.test(q)){
      var pR = findPlat(q);
      var numR = q.match(/(\d{1,6})/);
      var absR = /(رفعت|زودت|غليت|عليت|هرفع|هزود)\s*(?:سعر)?\s*[^\d]{0,20}(لـ|ل|الي|إلي|إلى)\s*\d/.test(q);
      if(pR && numR && !absR){
        var plR = planOf(pR), incR = parseInt(numR[1],10);
        if(plR && incR > 0){
          var oldP = +plR.price||0, cstR = +plR.cost||0;
          var newP = oldP + incR;
          var cntR = activeSubs().filter(function(x){ return norm(platOf(x)).toLowerCase() === norm(pR.name).toLowerCase(); }).length;
          var oldM = Math.max(0, oldP - cstR), newM = Math.max(0, newP - cstR);
          return "لو رفعت سعر " + pR.name + " " + money(incR) + " (من " + money(oldP) + " لـ " + money(newP) + "):\n" +
            "• هامشك للعميل: " + money(newM) + " بدل " + money(oldM) + " (يزيد " + money(newM - oldM) + ").\n" +
            "• عندك " + cntR + " عميل على المنصة، فإجمالي المكسب الشهري " + money(newM * cntR) + " بدل " + money(oldM * cntR) + ".\n" +
            "• في السنة: " + money(newM * cntR * 12) + " بدل " + money(oldM * cntR * 12) + ".";
        }
      }
    }

    /* ٣) أكتر منصة بتربح منها */
    if(/(افضل|احسن|اكتر|أكثر)\s*(منصه|منصة|بلاتفورم|تطبيق)/.test(q) && /(ربح|مكسب|بتجيب|بيجيب|تجيب|بيحقق)/.test(q) && !/(رفعت|زودت|غليت|نزلت|لو)\b/.test(q)){
      var rowsP = [];
      platforms().forEach(function(p){
        var pl = planOf(p);
        if(!pl) return;
        var margin = (+pl.price||0) - (+pl.cost||0);
        var cnt = activeSubs().filter(function(x){ return norm(platOf(x)).toLowerCase() === norm(p.name).toLowerCase(); }).length;
        rowsP.push({ name:p.name, margin:margin, count:cnt, monthly:margin*cnt });
      });
      var withCust = rowsP.filter(function(r){ return r.count > 0; }).sort(function(a,b){ return b.monthly - a.monthly; });
      var noCust = rowsP.filter(function(r){ return r.count === 0 && r.margin > 0; });
      if(withCust.length){
        var best = withCust[0];
        var rest = withCust.slice(1).map(function(r){ return "• " + r.name + " — " + money(r.monthly) + " في الشهر من " + r.count + " عميل (هامش " + money(r.margin) + ")."; });
        noCust.forEach(function(r){ rest.push("• " + r.name + " — هامش " + money(r.margin) + " للعميل، بس مفيش عميل شغال عليه دلوقتي."); });
        return "أكتر منصة بتربح منها: " + best.name + " — " + money(best.monthly) + " في الشهر من " + best.count + " عميل (هامش " + money(best.margin) + " للعميل)." +
          (rest.length ? "\n" + rest.join("\n") : "") +
          "\n(المكسب محسوب من الاشتراكات الشغالة: سعر الاشتراك ناقص تكلفته.)";
      }
      if(noCust.length){
        return "مفيش منصة عليها عميل شغال دلوقتي عشان أحسب مكسبها.\n" +
          noCust.map(function(r){ return "• " + r.name + " — هامش " + money(r.margin) + " للعميل لو جبت حد عليها."; }).join("\n");
      }
    }

    /* ٤) كام عميل دفع الشهر ده — من المدفوع المسجل على مبيعات الشهر */
    if(/(كام|عدد|مين)\s*(عميل|عميله|عملاء)/.test(q) && /(دفع|دفعوا|سدد|حصل|حصّل|تحصيل)/.test(q) && /(الشهر|شهر)/.test(q) && !/(مش|ما)\s*دفع/.test(q)){
      var mPre = today().slice(0,7), byC = {}, totC = 0;
      (state.sales || []).forEach(function(x){
        if(String(x.date||"").slice(0,7) !== mPre) return;
        var pd = +x.paid||0;
        if(pd <= 0) return;
        byC[x.customerName] = (byC[x.customerName] || 0) + pd;
        totC += pd;
      });
      var namesC = Object.keys(byC);
      if(!namesC.length) return "مفيش عملاء مسجل عليهم دفع في " + monthName() + " لحد النهاردة.";
      return "في " + monthName() + " دفعوا " + namesC.length + " عملاء:\n" +
        namesC.map(function(n){ return "• " + n + " — " + money(byC[n]); }).join("\n") +
        "\nالإجمالي " + money(totC) + " (من المدفوع المسجل على مبيعات الشهر).";
    }

    /* ٥) تقرير عام عن المحل — مش تقرير النهاردة */
    if(/(تقرير|ملخص)/.test(q) && /(المحل|الشغل|المشروع|عام|كله|كلها|باختصار|عموما)/.test(q) &&
       !/(النهارده|النهاردة|اليوم|للعميل|لعميل|عملاء|حسابات|ضريبه|ضريبة)/.test(q)){
      var salesA = 0, paidA = 0, expA = 0;
      (state.sales || []).forEach(function(x){ salesA += (+x.amount||0); paidA += (+x.paid||0); });
      (state.expenses || []).forEach(function(e){ expA += (+e.amount||0); });
      var owedA = 0;
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        owedA += Math.max(0, (+x.price||0) - (+x.paid||0));
      });
      (state.sales || []).forEach(function(x){ owedA += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
      var subsA = activeSubs().length;
      var finishedA = (state.subscriptions || []).filter(function(x){
        return String(x.status||"") !== "cancelled" && String(x.end||"") < today();
      }).length;
      return "تقرير سريع عن المحل (" + customers().length + " عميل، " + platforms().length + " منصة):\n" +
        "• المبيعات المسجلة: " + money(salesA) + " — اتحصّل منها " + money(paidA) + ".\n" +
        "• فاضل على العملاء: " + money(owedA) + ".\n" +
        "• المصروفات: " + money(expA) + ".\n" +
        "• اشتراكات لسه شغالة: " + subsA + (finishedA ? " (و" + finishedA + " خلص مستني تجديد)" : "") + ".";
    }

    /* ٦) مقارنة الشهر ده بالشهر اللي فات — قبل قاعدة «الشهر اللي فات» اللي
          كانت بترد بنوفمبر لوحده وتقول مفيش حركة. */
    if(/(الفرق|قارن|مقارنه|مقارنة)/.test(q) && /(الشهر|شهر)/.test(q) &&
       /(اللي فات|الماضي|السابق|ده|الحالي)/.test(q) && /(مبيعات|دخل|ربح|مصروف|ايراد|إيراد|كسبت)/.test(q)){
      var dNow = new Date(today()+"T00:00:00");
      var yN = dNow.getFullYear(), mN = dNow.getMonth();
      var prevD = new Date(yN, mN-1, 1);
      var keyNow = yN + "-" + (mN < 9 ? "0" : "") + (mN+1);
      var keyPrev = prevD.getFullYear() + "-" + (prevD.getMonth() < 9 ? "0" : "") + (prevD.getMonth()+1);
      function monthAgg(pref){
        var sA = 0, eA = 0, n = 0;
        (state.sales || []).forEach(function(x){ if(String(x.date||"").slice(0,7) === pref){ sA += (+x.amount||0); n++; } });
        (state.expenses || []).forEach(function(x){ if(String(x.date||"").slice(0,7) === pref) eA += (+x.amount||0); });
        return { sales:sA, exp:eA, net:sA-eA, count:n };
      }
      var aN = monthAgg(keyNow), aP = monthAgg(keyPrev);
      var nameN = monthName(), nameP = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"][prevD.getMonth()] + " " + prevD.getFullYear();
      var diff = aN.net - aP.net;
      return "المقارنة:\n" +
        "• " + nameN + ": مبيعات " + money(aN.sales) + "، مصروفات " + money(aN.exp) + "، الصافي " + money(aN.net) + "." +
        (aN.count ? "" : " (مفيش مبيعات مسجلة)") + "\n" +
        "• " + nameP + ": مبيعات " + money(aP.sales) + "، مصروفات " + money(aP.exp) + "، الصافي " + money(aP.net) + "." +
        (aP.count ? "" : " (مفيش مبيعات مسجلة)") + "\n" +
        "• الفرق في الصافي: " + (diff >= 0 ? "+" : "-") + money(Math.abs(diff)) + " لصالح " + (diff >= 0 ? nameN : nameP) + ".";
    }

    /* ٧) تحصيل النهاردة: لو مفيش، بنقول آخر تحصيل مسجل بدل كلام عن الاشتراكات */
    if(/(حصلت|حصّلت|تحصيل|جمعت)\s*(كام|قد ايه|قدايه)?/.test(q) && /(النهارده|النهاردة|اليوم)/.test(q)){
      var td0 = today(), paidToday = 0, cntToday = 0;
      (state.sales || []).forEach(function(x){
        if(String(x.date||"").slice(0,10) !== td0) return;
        paidToday += (+x.paid||0);
        if((+x.paid||0) > 0) cntToday++;
      });
      if(cntToday) return "النهاردة (" + fmtD(td0) + ") اتحصّل " + money(paidToday) + " من " + cntToday + " حركة بيع.";
      var lastSale = null;
      (state.sales || []).forEach(function(x){
        if((+x.paid||0) <= 0 || !x.date) return;
        if(!lastSale || String(x.date) > String(lastSale.date)) lastSale = x;
      });
      return "مفيش تحصيل مسجل النهاردة (" + fmtD(td0) + ")." +
        (lastSale ? " آخر تحصيل: " + lastSale.customerName + " — " + money(+lastSale.paid||0) + " (" + fmtD(lastSale.date) + ")." : "");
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

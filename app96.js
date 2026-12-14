/* app96: مبيعات عميل معيّن، عميل من غير حركات، مدفوع زيادة، تقرير عملاء،
   زيادة مدة لعميل، خفض نسبة على كل المنصات، مقارنة منصتين،
   وآخر دفعة لكل عميل بتاريخها.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app96) return;
  window.__app96 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function fmtD(d){ try{ return (typeof fmtDate === "function") ? fmtDate(d) : String(d||""); }catch(e){ return String(d||""); } }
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
  function billedOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += (+x.price||0); });
    salesOf(c).forEach(function(x){ t += (+x.amount||0); });
    return t;
  }
  function paidOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += (+x.paid||0); });
    salesOf(c).forEach(function(x){ t += (+x.paid||0); });
    return t;
  }
  function findCust(q){ var hit=null; customers().forEach(function(c){ if(!hit && q.indexOf(norm(c.name))>=0) hit=c; }); return hit; }
  function daysLeft(s){
    try{ return Math.round((new Date(String(s).slice(0,10) + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000); }catch(e){ return 0; }
  }
  var AL = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function platKey(q){ var hit=null; Object.keys(AL).forEach(function(k){ if(!hit && q.indexOf(norm(k))>=0) hit=AL[k]; }); return hit; }
  function platformByKey(key){
    return (state.platforms || []).filter(function(pp){
      var n = norm(pp.name||"");
      return n.indexOf(key)>=0 || key.indexOf(n)>=0;
    })[0] || null;
  }
  function planOf(p){ return (p && p.plans && p.plans[0]) ? p.plans[0] : null; }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) مبيعات عميل معيّن */
    var salesM = q.match(/(?:مبيعاتي|مبيعات|بعته|بعت|اجمالي|إجمالي)\s*(?:من|ل|لـ)\s*([\u0600-\u06FF]{2,15})/);
    if(salesM && /(كام|اجمالي|إجمالي|مبيعات)/.test(q)){
      var cS = findCust(q);
      if(cS){
        var sl = salesOf(cS);
        var totS = 0, paidS = 0;
        sl.forEach(function(x){ totS += (+x.amount||0); paidS += (+x.paid||0); });
        if(!sl.length) return "مفيش مبيعات مسجلة باسم " + cS.name + ".";
        return "مبيعات " + cS.name + ":\n" +
          "• العدد: " + sl.length + " (" + sl.map(function(x){ return x.service + " " + money(+x.amount||0); }).join("، ") + ").\n" +
          "• الإجمالي: " + money(totS) + "، اتدفع منها " + money(paidS) + ".\n" +
          "• فاضل: " + money(totS - paidS) + ".";
      }
    }

    /* ٢) عميل من غير حركات */
    if(/(دفع|مدفوع|سدد)\s*كام/.test(q) && findCust(q)){
      var cN = findCust(q);
      var b = billedOf(cN), p = paidOf(cN);
      if(b <= 0) return cN.name + " معندوش أي حركات مسجلة (لا اشتراك ولا بيع)، فمفيش مدفوعات تتقال.";
      return cN.name + " دفع " + money(p) + " من " + money(b) +
        (b - p > 0 ? "، وفاضل عليه " + money(b - p) + "." : " — دافع كل حاجة ✅");
    }

    /* ٣) مدفوع زيادة */
    if(/(مدفوع|دفع)\s*(زياده|زيادة|اكتر|أكتر)/.test(q) && /(اشتراك|اشتراكات)/.test(q)){
      var over = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var diff = (+x.paid||0) - (+x.price||0);
        if(diff > 0){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          over.push((c ? c.name : "عميل") + " — " + platOf(x) + " مدفوع " + money(+x.paid||0) + " والسعر " + money(+x.price||0) + " (زيادة " + money(diff) + ")");
        }
      });
      if(over.length) return "في مدفوع زيادة (" + over.length + "):\n• " + over.join("\n• ");
      return "مفيش أي اشتراك مدفوع فيه زيادة عن سعره ✅";
    }

    /* ٤) تقرير عملاء */
    if(/(تقرير|كشف|قايم[هة])\s*(ال)?عملاء/.test(q)){
      var rows = [];
      customers().forEach(function(c){
        rows.push(c.name + " — محسوب " + money(billedOf(c)) + "، دفع " + money(paidOf(c)) + "، فاضل " + money(owedOf(c)) +
          (subOf(c).length ? " [" + subOf(c).map(function(x){ return platOf(x); }).join("، ") + "]" : " [من غير اشتراك]"));
      });
      if(rows.length) return "تقرير العملاء (" + rows.length + "):\n• " + rows.join("\n• ");
    }

    /* ٥) زيادة مدة لعميل */
    var addM = q.match(/(?:يزود|تزود|زود|أزود|ازود)\s*(?:له)?\s*(\d{1,2})?\s*(شهر|شهرين|شهور)/);
    if(addM && findCust(q) && typeof aiEmitAction === "function"){
      var cA = findCust(q);
      var sA = subOf(cA)[0];
      if(sA){
        var nMonths = addM[1] ? parseInt(addM[1],10) : (/شهرين/.test(q) ? 2 : 1);
        var base = new Date((sA.end && daysLeft(sA.end) >= 0 ? sA.end : today()) + "T00:00:00");
        base.setMonth(base.getMonth() + nMonths);
        var newEndA = base.toISOString().slice(0,10);
        try{ aiEmitAction({ type:"edit_subscription", customer:cA.name, platform:platOf(sA), end:newEndA }); }catch(e){}
        return "تمديد " + cA.name + " (" + platOf(sA) + ") " + nMonths + " شهر:\n" +
          "• النهاية من " + fmtD(sA.end) + " لـ " + fmtD(newEndA) + ".\n" +
          "• لو الزيادة دي بسعر، عدّله في البطاقة.\nأكّد البطاقة وأنا أمدده.";
      }
    }

    /* ٦) خفض نسبة على كل المنصات */
    var cutAll = q.match(/(?:خفضت|نزلت|نزّلت|قللت)\s*(?:سعر)?\s*(?:كل|جميع)\s*(?:ال)?منصات\s*(\d{1,3})\s*(?:[%\u066a]|في الماي[هة]|بالماي[هة])/);
    if(cutAll){
      var pctC = parseInt(cutAll[1],10);
      if(pctC > 0 && pctC < 100){
        var lostC = 0, linesC = [];
        (state.platforms || []).forEach(function(p){
          var pl = planOf(p);
          if(!pl) return;
          var oldP = +pl.price||0, newP = Math.round(oldP * (100 - pctC) / 100);
          var subsP = (state.subscriptions || []).filter(function(x){
            return String(x.status||"") !== "cancelled" && x.platformId === p.id;
          });
          var l = 0;
          subsP.forEach(function(x){ l += ((+x.price||0) - newP); });
          lostC += l;
          linesC.push("• " + p.name + ": " + money(oldP) + " → " + money(newP) + (subsP.length ? " (خسارة " + money(l) + " من " + subsP.length + " عميل)" : ""));
        });
        if(linesC.length) return "لو خفضت " + pctC + "% على كل المنصات:\n" + linesC.join("\n") +
          "\nإجمالي الخسارة الشهرية: " + money(lostC) + " (" + money(lostC * 12) + " في السنة).";
      }
    }

    /* ٧) مقارنة منصتين */
    if(/(قارن|مقارن[هة])\s*(بين)?/.test(q)){
      var keys = [];
      Object.keys(AL).forEach(function(k){ if(q.indexOf(norm(k)) >= 0 && keys.indexOf(AL[k]) < 0) keys.push(AL[k]); });
      if(keys.length >= 2){
        var out = [];
        keys.forEach(function(k){
          var p = platformByKey(k);
          var pl = planOf(p);
          if(!pl) return;
          var subs = (state.subscriptions || []).filter(function(x){
            return String(x.status||"") !== "cancelled" && norm(platOf(x)).indexOf(k) >= 0;
          });
          var m = (+pl.price||0) - (+pl.cost||0);
          out.push("• " + p.name + ": سعر " + money(+pl.price||0) + "، تكلفة " + money(+pl.cost||0) + "، هامش " + money(m) + "، وعملاء " + subs.length);
        });
        if(out.length >= 2) return "مقارنة المنصتين:\n" + out.join("\n") +
          "\nالفرق في الهامش: " + money(Math.abs((+planOf(platformByKey(keys[0])).price||0) - (+planOf(platformByKey(keys[0])).cost||0) - ((+planOf(platformByKey(keys[1])).price||0) - (+planOf(platformByKey(keys[1])).cost||0)))) + " لصالح الأعلى.";
      }
    }

    /* ٨) آخر دفعة لكل عميل بتاريخها */
    if(/(اخر|آخر)\s*(مرة|دفعة)\s*(دفع|امتى|إمتى|امتي)?/.test(q) || /(مين دفع اخر|مين دفع آخر)/.test(q)){
      var rowsL = [];
      customers().forEach(function(c){
        var last = null;
        salesOf(c).forEach(function(x){ if((+x.paid||0) > 0 && (!last || String(x.date||"") > String(last.date||""))) last = x; });
        if(last) rowsL.push(c.name + " — " + money(+last.paid||0) + " في " + fmtD(last.date));
      });
      if(rowsL.length) return "آخر دفعة لكل عميل:\n• " + rowsL.join("\n• ");
      return "مفيش دفعات مسجلة لسه.";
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

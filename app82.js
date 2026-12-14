/* app82: تكلفة تجديد حساب، مين مدفعش حاجة الشهر ده، فاضل كام يوم في الشهر،
   اسم الشهر بالعربي، تأثير زيادة سعر على عملاء المنصة، وعدد العملاء بصيغة مظبوطة.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app82) return;
  window.__app82 = 1;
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
  function findCust(q){ var hit=null; customers().forEach(function(c){ if(!hit && q.indexOf(norm(c.name))>=0) hit=c; }); return hit; }
  function daysLeft(s){
    try{
      var t = today();
      return Math.round((new Date(String(s).slice(0,10) + "T00:00:00") - new Date(t + "T00:00:00")) / 86400000);
    }catch(e){ return 0; }
  }
  var AL = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function platKey(q){ var hit=null; Object.keys(AL).forEach(function(k){ if(!hit && q.indexOf(norm(k))>=0) hit=AL[k]; }); return hit; }
  function platformByKey(key){
    return (state.platforms || []).filter(function(pp){
      var n = norm(pp.name||"");
      return n.indexOf(key)>=0 || key.indexOf(n)>=0;
    })[0] || null;
  }
  function planPrice(key){
    var p = platformByKey(key);
    if(!p || !p.plans || !p.plans.length) return 0;
    return +p.plans[0].price || 0;
  }
  var MONTHS = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  function monthName(ym){
    var p = String(ym||"").split("-");
    var m = parseInt(p[1],10);
    return (m>=1 && m<=12) ? (MONTHS[m-1] + " " + p[0]) : String(ym||"");
  }
  function arCount(n, one, two, many){
    if(n === 0) return "مفيش";
    if(n === 1) return one;
    if(n === 2) return two;
    return n + " " + many;
  }

  function answer(text){
    var q = norm(text).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) تكلفة تجديد حساب رئيسي (مش سعر الاشتراك) */
    if(/(تجديد|بيتجدد|تتجدد|يتجدد|هيتجدد)/.test(q) && /(بكام|بكا[مهة]|بيكلف|يكلف|تكلف[هة])/.test(q) && !findCust(q)){
      var keyR = platKey(q);
      var accs = (state.accounts || []).filter(function(a){
        if(!keyR) return true;
        return norm(a.platformName||"").indexOf(keyR) >= 0 || norm(a.name||"").indexOf(keyR) >= 0;
      });
      if(accs.length){
        var aR = accs[0];
        var rc = +aR.renewalCost || 0;
        if(rc > 0){
          return "تجديد " + (aR.name || "الحساب") + (aR.platformName ? " (" + aR.platformName + ")" : "") + " بيكلفك " + money(rc) + "." +
            (aR.end ? "\nبينتهي " + fmtD(aR.end) + " (" + (daysLeft(aR.end) >= 0 ? "باقي " + daysLeft(aR.end) + " يوم" : "خلص من " + Math.abs(daysLeft(aR.end)) + " يوم") + ")." : "");
        }
        return "مفيش تكلفة تجديد مسجلة لـ " + (aR.name || "الحساب ده") + " — تقدر تضيفها من شاشة الحسابات، وأنا أحسبها لك في التكلفة الشهرية.";
      }
    }

    /* ١ب) «سعر نتفلكس لخالد كام» — سعر منصة لعميل معيّن */
    if(/(سعر|بكام|بكا[مهة])/.test(q) && !/(يخسر|هيخسر|السنة|سنوي|خفضت|رفعت|غليت|غلي|زودت|دفع|مدفوع|فاضل)/.test(q)){
      var cP = findCust(q), keyP = platKey(q);
      if(cP && keyP){
        var sP = subOf(cP).filter(function(x){ return norm(platOf(x)).indexOf(keyP) >= 0; })[0];
        var priceP = sP ? (+sP.price||0) : planPrice(keyP);
        if(priceP > 0){
          return "سعر " + (sP ? platOf(sP) : keyP) + " لـ " + cP.name + ": " + money(priceP) +
            (sP ? " (باقي عليه " + money(Math.max(0, (+sP.price||0) - (+sP.paid||0))) + ")" : "") + ".\n" +
            "رد جاهز: «" + cP.name + "، سعر الاشتراك " + money(priceP) + "، وأي حاجة تحتاجها أنا موجود.»";
        }
      }
    }

    /* ٢) مين لسه مدفعش حاجة الشهر ده (دفع فعلي، مش اللي عليه فلوس) */
    if(/(مدفعش|مدفعوش|مش دافع|مش دافعين|لسه مدفع)/.test(q) && /(حاج[هة]|مليم|خالص|اي حاج[هة]|اى حاج[هة])/.test(q)){
      var t0 = today();
      var ym = t0.slice(0,7);
      var paidNow = [], noneNow = [];
      customers().forEach(function(c){
        var paid = 0;
        salesOf(c).forEach(function(x){ if(String(x.date||"").slice(0,7) === ym) paid += (+x.paid||0); });
        subOf(c).forEach(function(x){ if(String(x.start||"").slice(0,7) === ym) paid += (+x.paid||0); });
        if(paid > 0) paidNow.push({ n:c.name, p:paid });
        else noneNow.push({ n:c.name, o:owedOf(c) });
      });
      var owedAll = 0;
      customers().forEach(function(c){ owedAll += owedOf(c); });
      var head = noneNow.length
        ? "مدفعوش ولا مليم الشهر ده (" + noneNow.length + "): " + noneNow.map(function(x){ return x.n; }).join("، ") + "."
        : "مفيش حد مدفعش حاجة الشهر ده — كل العملاء دفعوا حاجة ✅";
      var paidLine = paidNow.length
        ? "\nاللي دفعوا الشهر ده: " + paidNow.map(function(x){ return x.n + " " + money(x.p); }).join("، ") + "."
        : "";
      return head + paidLine + (owedAll > 0 ? "\nولسه عليهم فلوس (مش نفس الحكاية): " + money(owedAll) + "." : "");
    }

    /* ٣) فاضل كام يوم في الشهر */
    if(/(فاضل|باقي|باقى|كام)\s*(كام|قد ايه|قدايه)?\s*(يوم|ايام)\s*(من|في)\s*(الشهر|الشهر ده)/.test(q) ||
       /(فاضل|باقي|باقى)\s*(كام|قد ايه)?\s*(من|في)\s*(الشهر|الشهر ده)/.test(q) ||
       /(باقي|فاضل)\s*(كام)?\s*(يوم)\s*(علي|على)\s*(اخر|آخر)\s*(الشهر)/.test(q)){
      var tt = today();
      var dd = new Date(tt + "T00:00:00");
      var last = new Date(dd.getFullYear(), dd.getMonth()+1, 0);
      var rem = Math.round((last - dd) / 86400000);
      var owedM = 0;
      customers().forEach(function(c){ owedM += owedOf(c); });
      return "فاضل " + rem + " يوم في " + monthName(tt.slice(0,7)) + " (لحد " + last.getDate() + ")." +
        (owedM > 0 ? "\nولسه محتاج تحصّل " + money(owedM) + " من العملاء." : "\nوكل فلوس العملاء متحصّلة ✅");
    }

    /* ٤) أحسن/أسوأ شهر — اسم الشهر بالعربي */
    if(/(احسن|أحسن|احلي|أحلى|أسوأ|اسوأ|اوحش|أوحش)\s*شهر/.test(q)){
      var byM = {};
      (state.sales || []).forEach(function(x){
        var m = String(x.date||"").slice(0,7);
        if(!m) return;
        byM[m] = (byM[m] || 0) + (+x.amount||0);
      });
      var ks = Object.keys(byM);
      if(ks.length){
        ks.sort(function(a,b){ return byM[b] - byM[a]; });
        var best = /(احسن|أحسن|احلي|أحلى)/.test(q);
        var k = best ? ks[0] : ks[ks.length-1];
        return (best ? "أحسن شهر: " : "أضعف شهر: ") + monthName(k) + " بمبيعات " + money(byM[k]) + "." +
          (ks.length > 1 ? "\n(المقارنة بين " + ks.length + " شهور مسجلة)" : "");
      }
    }

    /* ٥) لو غليت سعر منصة: مين بيتأثر */
    if(/(غليت|رفعت|زودت|غلي|زاد)\s*(سعر)?\s*([\u0600-\u06FF]{2,20})/.test(q) && /(يأثر|هيأثر|يتأثر|كام عميل|تأثير)/.test(q) && !/(هتزعل|يزعل|هيزعل)/.test(q)){
      var keyI = platKey(q);
      var numI = (q.match(/\d{1,5}/) || [])[0];
      if(keyI){
        var pI = platformByKey(keyI);
        var pname = (pI && pI.name) || keyI;
        var addI = numI ? parseInt(numI,10) : 0;
        var subsI = (state.subscriptions || []).filter(function(x){
          return String(x.status||"") !== "cancelled" && norm(platOf(x)).indexOf(keyI) >= 0;
        });
        if(subsI.length){
          var live = [], ended = [];
          subsI.forEach(function(x){
            var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
            if(!c) return;
            var row = { n:c.name, old:+x.price||0, now:(+x.price||0) + addI, d:daysLeft(x.end) };
            if(row.d >= 0) live.push(row); else ended.push(row);
          });
          var lines = [];
          if(live.length){
            lines.push("بيتأثروا دلوقتي (" + live.length + "): " + live.map(function(r){
              return r.n + " " + money(r.old) + " → " + money(r.now);
            }).join("، ") + ".");
          } else {
            lines.push("مفيش حد شغال في " + pname + " دلوقتي، فمفيش تحصيل هيتأثر فورًا.");
          }
          if(ended.length){
            lines.push("بس في ناس في " + pname + " اشتراكهم خلص (" + ended.map(function(r){
              return r.n + " خلص من " + Math.abs(r.d) + " يوم";
            }).join("، ") + ") — لو جددت لهم بالسعر الجديد يبقى " + ended.map(function(r){ return r.n + " " + money(r.now); }).join("، ") + ".");
          }
          return lines.join("\n");
        }
        return "مفيش اشتراكات مسجلة على " + pname + "، فمفيش حد هيتأثر بالزيادة.";
      }
    }

    /* ٦) كام عميل عندي — بصيغة عربية مظبوطة */
    if(/(كام|عدد)\s*(عميل|عميله|عملاء)(\s*(عندي|معايا|دلوقتي|دلوقت|شغال|النهارده|حاليا)){0,3}\s*\??$/.test(q) && !/(فلوس|عليه|عليهم|باقي|باقى|مدفوع|دفع|مين)/.test(q)){
      var all = customers().length;
      var actIds = {};
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(daysLeft(x.end) >= 0) actIds[x.customerId] = 1;
      });
      var actN = Object.keys(actIds).length;
      if(!all) return "مفيش عملاء مسجلين لسه. تحب نضيف أول عميل؟";
      if(!actN) return "عندك " + arCount(all, "عميل واحد", "عميلين", "عملاء") + "، ومفيش اشتراك شغال دلوقتي.";
      return "عندك " + arCount(all, "عميل واحد", "عميلين", "عملاء") + "، منهم " + arCount(actN, "واحد اشتراكه", "اتنين اشتراكهم", "اشتراكهم") + " شغال دلوقتي.";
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

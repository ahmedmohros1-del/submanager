/* app89: عميل بيجدد كل شهر، عميل عايز يلغي، مقارنة الشهر باللي فات،
   سعر أقل بـ X بدل Y، مصروف «بند مبلغ يوم»، عميل مش بيرد، وعملاء من غير اشتراك.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app89) return;
  window.__app89 = 1;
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
  function monthName(ym){
    var M = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
    var m = parseInt(String(ym||"").slice(5,7),10);
    return (m>=1&&m<=12) ? (M[m-1] + " " + String(ym).slice(0,4)) : String(ym||"");
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) مصروف بصيغة «مصروف إيجار ٥٠٠ يوم ١» */
    var exp2 = q.match(/(?:سجل|ضيف|حط|احسب)\s*(?:لي)?\s*(?:مصروف|مصاريف)\s+([\u0600-\u06FF]{2,15})\s+(\d{1,6})\s*(?:يوم|بتاريخ|في)\s+(\d{1,2})/);
    if(exp2 && typeof aiEmitAction === "function"){
      var titleE = exp2[1], amtE = parseInt(exp2[2],10), dayE = parseInt(exp2[3],10);
      if(amtE > 0 && dayE >= 1 && dayE <= 31){
        var dateE = today().slice(0,4) + "-" + today().slice(5,7) + "-" + String(dayE).padStart(2,"0");
        try{ aiEmitAction({ type:"add_expense", title:titleE, amount:amtE, date:dateE }); }catch(e){}
        return "مصروف جديد\nالاسم: " + titleE + "\nالمبلغ: " + money(amtE) + "\nالتاريخ: " + fmtD(dateE) +
          "\nأكّد البطاقة وأنا أسجله.";
      }
    }

    /* ٢) عميل عايز يلغي */
    if(/(يلغي|تلغي|الغي|إلغاء|يلغى|هيسيب|عايز يمشي)/.test(q) && findCust(q)){
      var cC = findCust(q);
      var odC = owedOf(cC);
      var sC = subOf(cC)[0];
      return "لو " + cC.name + " عايز يلغي:\n" +
        (odC > 0 ? "• حصّل " + money(odC) + " الأول قبل ما تلغي — لو ألغيته وهو عليه فلوس هتفضل معلقة عليه.\n" : "• مفيش عليه فلوس، فالإلغاء سهل.\n") +
        (sC ? "• اشتراكه: " + platOf(sC) + " شغال لحد " + fmtD(sC.end) + (daysLeft(sC.end) >= 0 ? " (باقي " + daysLeft(sC.end) + " يوم)" : "") + " — تقدر تلغيه من شاشة الاشتراكات.\n" : "") +
        "• اسأله الأول: عايز يقفل خالص ولا يوقف لحد آخر الشهر؟ لو هيقفل، الغي الاشتراك من الشاشة وأنا أحسبلك المتبقي.";
    }

    /* ٣) مقارنة الشهر ده باللي فات */
    if(/(الفرق|قارن|مقارنه|مقارنة)\s*(بين)?\s*.*(الشهر|شهور)/.test(q) && /(اللي فات|الماضي|اللى فات)/.test(q)){
      var fA = null, fB = null;
      try{ if(typeof aiFinanceFacts === "function") fA = aiFinanceFacts(); }catch(e){}
      var curSales = fA && fA.month ? (+fA.month.sales||0) : 0;
      var lastSales = fA && fA.last ? (+fA.last.sales||0) : 0;
      var d = today();
      var lm = new Date(d.slice(0,4), parseInt(d.slice(5,7),10) - 2, 1);
      var lastYm = lm.getFullYear() + "-" + String(lm.getMonth()+1).padStart(2,"0");
      if(fA && fA.last){
        var diff = curSales - lastSales;
        return "مقارنة المبيعات:\n• " + monthName(d.slice(0,7)) + ": " + money(curSales) + ".\n• " +
          monthName(lastYm) + ": " + money(lastSales) + ".\n• الفرق: " + (diff >= 0 ? "+" : "−") + money(Math.abs(diff)) +
          (lastSales > 0 ? " (" + (diff >= 0 ? "زيادة" : "نقص") + " " + Math.abs(Math.round(diff / lastSales * 100)) + "%)." : ".");
      }
      var sCur = 0, sLast = 0;
      (state.sales || []).forEach(function(x){
        var m = String(x.date||"").slice(0,7);
        if(m === d.slice(0,7)) sCur += (+x.amount||0);
        if(m === lastYm) sLast += (+x.amount||0);
      });
      var diff2 = sCur - sLast;
      return "مقارنة المبيعات:\n• " + monthName(d.slice(0,7)) + ": " + money(sCur) + ".\n• " +
        monthName(lastYm) + ": " + money(sLast) + ".\n• الفرق: " + (diff2 >= 0 ? "+" : "−") + money(Math.abs(diff2)) + ".";
    }

    /* ٤) سعر أقل بـ X بدل Y */
    var cheap = q.match(/(?:سعرت|خليت|نزلت|سعر)\s*([\u0600-\u06FF]{2,20})?\s*(?:بـ|ب)?\s*(\d{1,6})\s*(?:بدل|بدلاً من|عوض)\s*(\d{1,6})/);
    if(cheap && /(اخسر|أخسر|هخسر|خسار[هة]|الفرق)/.test(q)){
      var keyC = platKey(q);
      var newP = parseInt(cheap[2],10), oldP = parseInt(cheap[3],10);
      if(keyC && newP > 0 && oldP > newP){
        var subsC = (state.subscriptions || []).filter(function(x){
          return String(x.status||"") !== "cancelled" && norm(platOf(x)).indexOf(keyC) >= 0;
        });
        var lost = 0, lines = [];
        subsC.forEach(function(x){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          var p0 = +x.price||0;
          if(p0 > newP){ lost += (p0 - newP); lines.push((c ? c.name : "عميل") + " " + money(p0) + " → " + money(newP)); }
        });
        var pK = platformByKey(keyC);
        if(subsC.length){
          return "لو " + (pK ? pK.name : keyC) + " بقى " + money(newP) + " بدل " + money(oldP) + ":\n" +
            (lines.length ? "• " + lines.join("\n• ") + "\n" : "") +
            "• الخسارة " + money(lost) + " في الشهر (" + money(lost * 12) + " في السنة).";
        }
        return "مفيش اشتراكات شغالة على " + (pK ? pK.name : keyC) + " دلوقتي، فمفيش خسارة فورية. أي عميل جديد هيبقى " + money(newP) + " بدل " + money(oldP) + ".";
      }
    }

    /* ٥) عميل مش بيرد */
    if(/(مش بيرد|مش بترد|مش برد|مبيدردش|بيتجاهل)/.test(q)){
      var cN = findCust(q);
      var odN = cN ? owedOf(cN) : 0;
      if(cN){
        return "لو " + cN.name + " مش بيرد:\n" +
          "• ابعتله رسالة قصيرة واحدة: «ازيك " + cN.name + "، محتاج أعرف تجدد ولا أوقف الاشتراك؟» — من غير أرقام كتير في أول رسالة.\n" +
          (odN > 0 ? "• عليه " + money(odN) + "، فحدد ميعاد واضح للسداد في نفس الرسالة.\n" : "• مفيش عليه فلوس، فالضغط أقل — سيبها لحد آخر الشهر.\n") +
          "• لو مردش ٣ أيام، كلّمه بصوت. آخر حل: أوقف التجديد وابعتله إن الاشتراك هيتقفل.";
      }
      return "لو العميل مش بيرد: ابعت رسالة قصيرة واضحة بسؤال واحد، وحدد ميعاد للسداد، ولو مردش ٣ أيام كلّمه بصوت، وبعدها أوقف التجديد.";
    }

    /* ٦) عميل بيجدد كل شهر */
    if(/(بيجدد|بتجدد)\s*(كل شهر|شهريا|شهرياً)?/.test(q) || /(كام عميل.*يجدد)/.test(q)){
      var monthly = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var pl = null;
        (state.platforms || []).forEach(function(p){
          if(p.id === x.platformId) pl = (p.plans||[])[0];
        });
        if(pl && (pl.durUnit === "months" && (+pl.durValue||0) === 1)){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          if(c) monthly.push(c.name + " (" + platOf(x) + ")");
        }
      });
      if(monthly.length) return "عملاء بيجددوا كل شهر (" + monthly.length + "): " + monthly.join("، ") + ".";
      return "مفيش اشتراكات بخطة شهرية مسجلة دلوقتي.";
    }

    /* ٧) عملاء من غير اشتراك */
    if(/(ملوش|من غير|مفيش عنده|بدون)\s*(اشتراك|اشتراكات)/.test(q) && /(عميل|عملاء|كام)/.test(q)){
      var noSub = customers().filter(function(c){ return subOf(c).length === 0; });
      if(noSub.length){
        return "من غير اشتراك (" + noSub.length + "): " + noSub.map(function(c){
          var od = owedOf(c);
          return c.name + (od > 0 ? " (عليه " + money(od) + " من مبيعات)" : "");
        }).join("، ") + ".";
      }
      return "كل العملاء عندهم اشتراكات مسجلة ✅";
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

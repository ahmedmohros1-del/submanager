/* app75: ملخص النهاردة، اشتراكات هتخلص الشهر ده، دخل مستهدف -> كام عميل،
   دفعة أكبر من اللي عليه (زيادة/سلفة)، وخطة تحصيل النص.
   بيتحمّل بعد app74 ويلف sendChat. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app75) return;
  window.__app75 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;

  function norm(t){
    try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }
    catch(e){ return String(t||""); }
  }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function today(){ try{ return todayStr(); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function fmtD(d){ try{ return (typeof fmtDate === "function") ? fmtDate(d) : d; }catch(e){ return d; } }
  function daysTo(d){ try{ return diffDays(today(), d); }catch(e){ return 0; } }
  function platOf(x){
    var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0];
    return (p && p.name) || x.platformName || "";
  }
  function custOf(id){ return customers().filter(function(c){ return c.id === id; })[0]; }
  function subOf(c){
    return (state.subscriptions || []).filter(function(x){ return x.customerId === c.id && String(x.status||"") !== "cancelled"; });
  }
  function owedOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += Math.max(0, (+x.price||0) - (+x.paid||0)); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
    return t;
  }
  function nums(q){
    var out = [], m, re = /\d{1,7}/g;
    while((m = re.exec(q))) out.push(parseInt(m[0], 10));
    return out;
  }
  function monthStart(){ return today().slice(0, 8) + "01"; }
  function monthEnd(){
    var t = today(), y = parseInt(t.slice(0,4),10), m = parseInt(t.slice(5,7),10);
    var d = new Date(y, m, 0).getDate();
    return t.slice(0,8) + ("0" + d).slice(-2);
  }

  function answer(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q) return "";

    /* 1) ملخص النهاردة */
    if(/(ايه اللي حصل|إيه اللي حصل|اخبار النهاردة|أخبار النهاردة|ملخص النهاردة|ملخص اليوم|حصل ايه|ايه الجديد)/.test(q) && !/(اسبوع|أسبوع)/.test(q)){
      var t = today();
      var gotT = 0, namesT = [];
      (state.sales || []).forEach(function(x){
        if(String(x.date||"") === t && (+x.paid||0) > 0){ gotT += (+x.paid||0); namesT.push(x.customerName + " " + money(+x.paid||0)); }
      });
      (state.subscriptions || []).forEach(function(x){
        (x.history || []).forEach(function(h){ if(String(h.date||"") === t && (+h.price||0) > 0){ gotT += (+h.price||0); var cc = custOf(x.customerId); namesT.push(((cc && cc.name) || "عميل") + " " + money(+h.price||0)); } });
      });
      var expT = 0;
      (state.expenses || []).forEach(function(e){ if(String(e.date||"") === t) expT += (+e.amount||0); });
      var endT = (state.subscriptions || []).filter(function(x){ return String(x.end||"") === t && String(x.status||"") !== "cancelled"; });
      var lateT = customers().filter(function(c){ return owedOf(c) > 0; });
      return "ملخص النهاردة (" + fmtD(t) + "):\n" +
        "• اتحصل: " + money(gotT) + (namesT.length ? " — " + namesT.join("، ") : " — لسه مفيش دفعات") + "\n" +
        "• مصاريف النهاردة: " + money(expT) + "\n" +
        "• اشتراكات بتخلص النهاردة: " + (endT.length ? endT.map(function(x){ var c = custOf(x.customerId); return ((c && c.name) || "عميل") + " (" + platOf(x) + ")"; }).join("، ") : "مفيش") + "\n" +
        "• عليهم فلوس: " + (lateT.length ? lateT.map(function(c){ return c.name + " " + money(owedOf(c)); }).join("، ") : "مفيش") + "\n" +
        "لو عايز تفاصيل أي بند قولي.";
    }

    /* 2) اشتراكات بتخلص الشهر ده */
    if(/(كام|عدد)\s*(اشتراك|اشتراكات)/.test(q) && /(هيخلص|بتخلص|ينتهي|هينتهي)/.test(q) && /(الشهر ده|الشهر دا|هذا الشهر|الشهر)/.test(q) && !/(اسبوع|أسبوع)/.test(q)){
      var ms = monthStart(), me = monthEnd(), t2 = today();
      var inM = [], pastM = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var e = String(x.end||"");
        if(!e) return;
        if(e >= ms && e <= me){
          if(e >= t2) inM.push(x); else pastM.push(x);
        }
      });
      var lineM = function(x){
        var c = custOf(x.customerId);
        return "• " + ((c && c.name) || "عميل") + " — " + platOf(x) + " — " + fmtD(x.end) + " (" + (daysTo(x.end) >= 0 ? "باقي " + daysTo(x.end) + " يوم" : "خلص") + ")";
      };
      return "اشتراكات بتنتهي في الشهر ده (" + fmtD(ms) + " → " + fmtD(me) + "): " + (inM.length + pastM.length) + "\n" +
        (inM.length ? "• لسه جاي (" + inM.length + "):\n" + inM.map(function(x){ return "   " + lineM(x); }).join("\n") + "\n" : "") +
        (pastM.length ? "• خلص خلاص (" + pastM.length + "):\n" + pastM.map(function(x){ return "   " + lineM(x); }).join("\n") : "• مفيش حاجة خلصت خلاص") +
        "\nالمطلوب منك: تتابع اللي لسه جاي قبل ميعاده بيوم.";
    }

    /* 3) دخل مستهدف: «لو عايز اوصل لدخل ٥٠٠٠، محتاج كام عميل» */
    var tgt = q.match(/(?:اوصل|أوصل|يوصل|دخل|اكسب|أكسب)\s*(?:ل|ب|لـ|إلى)?\s*(\d{3,7})/);
    if(tgt && /(كام عميل|كام واحد|محتاج كام|عدد العملاء)/.test(q)){
      var goal = parseInt(tgt[1], 10);
      var prices = [];
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled" && (+x.price||0) > 0) prices.push(+x.price||0); });
      (state.sales || []).forEach(function(x){ if((+x.amount||0) > 0) prices.push(+x.amount||0); });
      var avg = prices.length ? Math.round(prices.reduce(function(a,b){ return a+b; }, 0) / prices.length) : 0;
      var fixed = 0;
      (state.expenses || []).forEach(function(e){ fixed += (+e.amount||0); });
      if(avg > 0){
        var need = Math.ceil((goal + fixed) / avg);
        var have = customers().length;
        return "عشان توصل لدخل " + money(goal) + " في الشهر:\n" +
          "• متوسط اللي بيدفعه العميل عندك: " + money(avg) + "\n" +
          "• مصاريفك المسجلة: " + money(fixed) + " (لازم تتغطى الأول)\n" +
          "• محتاج حوالي " + need + " عميل، وعندك " + have + " — يعني " + Math.max(0, need - have) + " عميل كمان.\n" +
          "أسرع طريق: حصّل المتأخرات الأول، وبعدها عميل جديد كل أسبوع.";
      }
    }

    /* 4) دفعة أكبر من اللي عليه: «دفع ٧٠٠ وهو عليه ٦٠٠، الزيادة تتحسب ازاي» */
    var over = q.match(/([\u0600-\u06FF]{2,15})\s*(?:دفع|دفعت|هيدفع)\s*(\d{2,7})[^0-9]{0,20}(\d{2,7})/);
    if(over && /(زياده|زيادة|اكتر|أكتر|الفرق|فايض|سلفه|سلفة)/.test(q)){
      var cO = null;
      customers().forEach(function(c){ if(!cO && q.indexOf(norm(c.name)) >= 0) cO = c; });
      if(cO){
        var amtO = parseInt(over[2], 10), claimO = parseInt(over[3], 10);
        var realO = owedOf(cO);
        var base = Math.min(claimO, realO);
        var extra = Math.max(0, amtO - base);
        return "خلي بالك: " + cO.name + " عليه " + money(realO) + (claimO !== realO ? " بس، مش " + money(claimO) : " بالظبط") + ".\n" +
          "• سجّل " + money(base) + " بس — ده اللي عليه فعلاً، وسجّل الزيادة كسلفة مش كدفعة.\n" +
          (extra > 0 ? "• الزيادة " + money(extra) + " متسجلهاش كدفعة، وإلا الحساب هيبان إنه دافع أكتر من المطلوب.\n" : "") +
          "• الأحسن: اكتب ملاحظة على العميل «دفع زيادة " + money(extra) + " تتحسب على الشهر الجاي»، وأول ما يجي التجديد اخصمها.\n" +
          "قولي «" + cO.name + " دفع " + base + "» وأنا أعملك البطاقة بالمبلغ الصح.";
      }
    }

    /* 5) خطة تحصيل النص: «لو حصّلت نص اللي عليهم هيفضل كام ومين الاول» */
    if(/(نص|نصف)/.test(q) && /(حصلت|حصّلت|هحصل|تحصيل|دفعوا|هيدفعوا)/.test(q) && /(عليهم|على العملاء|المتأخرات)/.test(q)){
      var debtors = customers().map(function(c){ return { c:c, o:owedOf(c) }; }).filter(function(x){ return x.o > 0; })
        .sort(function(a, b){ return b.o - a.o; });
      var totD = 0;
      debtors.forEach(function(x){ totD += x.o; });
      if(totD > 0){
        var halfD = Math.round(totD / 2);
        return "إجمالي اللي عليهم: " + money(totD) + ".\n" +
          "لو حصّلت النص: يدخل " + money(halfD) + "، ويفضل " + money(totD - halfD) + ".\n" +
          "ابدأ بـ " + debtors[0].c.name + " (" + money(debtors[0].o) + ") — أكبر مبلغ، وبعده " +
          (debtors[1] ? debtors[1].c.name + " (" + money(debtors[1].o) + ")" : "مفيش حد تاني") + ".\n" +
          "خطة عملية: كلم الاتنين النهاردة، وخد وعد بميعاد محدد، وسجّله ملاحظة على العميل.";
      }
    }
    return "";
  }

  window.sendChat = function(text){
    try{
      var a = answer(text);
      if(a){
        chatMessages.push({ who:"user", text:String(text||"") });
        var inp = document.getElementById("chatInput"); if(inp) inp.value = "";
        if(typeof aiSayBot === "function") aiSayBot(a, "local");
        else chatMessages.push({ who:"bot", text:a, source:"local" });
        if(typeof renderChatMessages === "function") renderChatMessages();
        return;
      }
    }catch(e){}
    return chain.apply(this, arguments);
  };
})();

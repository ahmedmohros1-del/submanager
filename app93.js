/* app93: دخل الاشتراكات، مين اشترك الشهر ده، مقارنة المصاريف بالربح،
   عملاء دفعوا نص، مبلغ مؤجل، تاريخ أكبر مصروف، بيع بدفعة صفر،
   وعرض سعر بأسعاره الحقيقية.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app93) return;
  window.__app93 = 1;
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
  var AL = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function platKey(q){ var hit=null; Object.keys(AL).forEach(function(k){ if(!hit && q.indexOf(norm(k))>=0) hit=AL[k]; }); return hit; }
  function platformByKey(key){
    return (state.platforms || []).filter(function(pp){
      var n = norm(pp.name||"");
      return n.indexOf(key)>=0 || key.indexOf(n)>=0;
    })[0] || null;
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) بيع بدفعة صفر */
    if(/(سجل|ضيف|احسب|اعمل)\s*(?:لي)?\s*(?:بيع|بيعه|بيعة)/.test(q) && /دفع\s*0|دفع\s*صفر/.test(q) && typeof aiEmitAction === "function"){
      var cZ = findCust(q);
      var numsZ = (q.match(/\d{1,6}/g) || []).map(function(x){ return parseInt(x,10); });
      if(cZ && numsZ.length){
        var keyZ = platKey(q);
        var pZ = keyZ ? platformByKey(keyZ) : null;
        var svcZ = pZ ? pZ.name : "بيع";
        try{ aiEmitAction({ type:"add_sale", service:svcZ, customer:cZ.name, amount:numsZ[0], paidAmount:0 }); }catch(e){}
        return "بيع جديد\nالخدمة: " + svcZ + "\nالعميل: " + cZ.name + "\nالمبلغ: " + money(numsZ[0]) +
          "\nالمدفوع: 0 جنيه\nالباقي: " + money(numsZ[0]) + "\nأكّد البطاقة وأنا أسجله كله باقي عليه.";
      }
    }

    /* ٢) دخل الاشتراكات لوحده */
    if(/(الفلوس|الدخل|الايراد|الإيراد|المتحصل|اللي جات|اللي دخل)\s*(اللي)?\s*(جات|دخل|اتحصّل)?\s*(من)?\s*(الاشتراكات|اشتراكات)\s*(بس|لوحدها|فقط)?/.test(q) && /(بس|لوحدها|فقط|كام)/.test(q)){
      var subPaid = 0, subBilled = 0;
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        subPaid += (+x.paid||0); subBilled += (+x.price||0);
      });
      return "دخل الاشتراكات لوحده:\n" +
        "• اللي اتحصّل من الاشتراكات: " + money(subPaid) + ".\n" +
        "• إجمالي قيمة الاشتراكات: " + money(subBilled) + ".\n" +
        "• فاضل منها: " + money(subBilled - subPaid) + ".";
    }

    /* ٣) مين اشترك الشهر ده */
    if(/(مين|كام واحد|كام عميل)\s*(اشترك|جدد|بيشترك)\s*(الشهر|الشهر ده)/.test(q)){
      var ym = today().slice(0,7);
      var rows = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.start||"").slice(0,7) !== ym) return;
        var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
        rows.push((c ? c.name : "عميل") + " — " + platOf(x) + " " + money(+x.price||0));
      });
      if(rows.length) return "اشتركوا الشهر ده (" + rows.length + "):\n• " + rows.join("\n• ");
      return "مفيش اشتراكات مسجلة بدأت الشهر ده (" + ym + ").";
    }

    /* ٤) المصاريف أعلى من الربح؟ */
    if(/(مصاريف|مصروفات|تكاليف)\s*(الشهر)?\s*(اعلي|أعلى|اكتر|أكتر|زياده|زيادة)\s*(من)?\s*(الربح|المكسب|الدخل|المبيعات)/.test(q) || /(الربح|المكسب)\s*(اقل|أقل|اغلب|أغطى|يغطي)\s*(من)?\s*(المصاريف)/.test(q)){
      var f = null;
      try{ if(typeof aiFinanceFacts === "function") f = aiFinanceFacts(); }catch(e){}
      if(f && f.month){
        var salesQ = +f.month.sales||0, expQ = +f.month.expenses||0, costQ = +f.month.cost||0;
        var outQ = expQ + costQ;
        return "مصاريفك الشهر ده " + money(outQ) + " (" + money(expQ) + " مصروفات + " + money(costQ) + " تكلفة اشتراكات).\n" +
          (salesQ > outQ
            ? "لأ، المبيعات " + money(salesQ) + " أعلى — فاضل " + money(salesQ - outQ) + " صافي."
            : "أيوه، الخارج " + money(outQ) + " أكتر من المبيعات " + money(salesQ) + " — ناقص " + money(outQ - salesQ) + ".");
      }
    }

    /* ٥) عملاء دفعوا نص */
    if(/(دافع|دفعوا|مدفعين)\s*(نص|نصف)/.test(q) && /(كام|مين|عميل|عملاء)/.test(q)){
      var partial = [], noneP = [], full = [];
      customers().forEach(function(c){
        var billed = 0, paid = 0;
        subOf(c).forEach(function(x){ billed += (+x.price||0); paid += (+x.paid||0); });
        salesOf(c).forEach(function(x){ billed += (+x.amount||0); paid += (+x.paid||0); });
        if(billed <= 0) return;
        if(paid <= 0) noneP.push(c.name);
        else if(paid < billed) partial.push(c.name + " (" + money(paid) + " من " + money(billed) + ")");
        else full.push(c.name);
      });
      return "دفعوا جزء (" + partial.length + "): " + (partial.length ? partial.join("، ") : "مفيش") + ".\n" +
        "مدفعوش حاجة (" + noneP.length + "): " + (noneP.length ? noneP.join("، ") : "مفيش") + ".\n" +
        "دفعوا كل حاجة (" + full.length + "): " + (full.length ? full.join("، ") : "مفيش") + ".";
    }

    /* ٦) مبلغ مؤجل */
    var defM = q.match(/([\u0600-\u06FF]{2,15})?\s*(?:مأجل|ماجل|أجل|اجل|مؤجل)\s*(\d{1,6})/);
    if(defM && /(يفضل|هيفضل|كام|الباقي|الباقى)/.test(q)){
      var cD = findCust(q) || (defM[1] ? findCust(defM[1]) : null);
      if(cD){
        var odD = owedOf(cD);
        var defAmt = parseInt(defM[2],10);
        if(odD <= 0) return cD.name + " مش عليه أي فلوس، فمفيش حاجة تتأجل ✅";
        var now = Math.max(0, odD - defAmt);
        return "لو " + cD.name + " أجّل " + money(defAmt) + ":\n" +
          "• إجمالي اللي عليه: " + money(odD) + ".\n" +
          "• مستحق دلوقتي: " + money(now) + ".\n" +
          "• مؤجل: " + money(Math.min(defAmt, odD)) + ".\n" +
          "سجّلها كملاحظة على العميل عشان متتنسيش.";
      }
    }

    /* ٧) أكبر مصروف إمتى */
    if(/(اكبر|أكبر|اعلي|أعلى)\s*مصروف/.test(q) && /(امتى|إمتى|امتي|تاريخ|وقت)/.test(q)){
      var big = null;
      (state.expenses || []).forEach(function(e){
        var a = +e.amount||0;
        if(!big || a > big.amount) big = { title:e.title||"مصروف", amount:a, date:e.date };
      });
      if(big) return "أكبر مصروف عندك: " + big.title + " " + money(big.amount) + " بتاريخ " + fmtD(big.date) + ".";
      return "مفيش مصاريف مسجلة لسه.";
    }

    /* ٨) عرض سعر بأسعاره */
    if(/(عرض|رسال[هة])\s*(سعر|اسعار|أسعار)/.test(q) && /(منصتين|المنصات|عملاء)/.test(q)){
      var lines = [];
      (state.platforms || []).forEach(function(p){
        var pl = (p.plans||[])[0];
        if(pl) lines.push("• " + p.name + ": " + money(+pl.price||0) + " في الشهر");
      });
      if(lines.length){
        return "عرض جاهز للنسخ:\n«أهلاً بيك 👋 دي أسعارنا:\n" + lines.join("\n") + "\nالأسعار شاملة الحساب جاهز، والدفع شهري. تحب تبدأ بإيه؟»";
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

/* app88: تفصيل المصاريف، أثر تخفيض المصاريف على الربح، قايمة المنصات بأسعارها،
   إلغاء آخر بطاقة، تكلفة التجديد السنوية، عملاء من غير رقم،
   وتسجيل عميل جديد باسمه الأصلي (من غير ما الهمزات والتاء تتغير).
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app88) return;
  window.__app88 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function today(){ try{ return (typeof todayStr === "function") ? todayStr() : new Date().toISOString().slice(0,10); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function platOf(x){ var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0]; return (p && p.name) || x.platformName || ""; }
  function monthName(ym){
    var M = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
    var m = parseInt(String(ym||"").slice(5,7),10);
    return (m>=1&&m<=12) ? (M[m-1] + " " + String(ym).slice(0,4)) : String(ym||"");
  }

  function answer(text){
    var raw = String(text||"");
    var q = norm(raw).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) تسجيل عميل جديد بالاسم الأصلي زي ما كتبه */
    var addC = q.match(/(?:ضيف|اضف|أضف|سجل|اعمل)\s*(?:لي)?\s*عميل\s*(?:جديد)?\s*(?:اسمه|باسم|اسم)?\s*([\u0600-\u06FF]{2,20})/);
    if(addC && typeof aiEmitAction === "function"){
      var rawDigits = (raw.replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).match(/\d{8,15}/) || [])[0] || "";
      var origName = "";
      try{
        var rawM = raw.match(/(?:اسمه|باسم|اسم)\s*([\u0600-\u06FF]{2,20})/);
        if(rawM) origName = rawM[1];
      }catch(e){}
      if(!origName) origName = addC[1];
      origName = origName.replace(/[\u064B-\u0652]/g,"").trim();
      if(origName){
        try{ aiEmitAction({ type:"add_customer", name:origName, phone:rawDigits }); }catch(e){}
        return "عميل جديد\nالاسم: " + origName + (rawDigits ? "\nالواتساب: " + rawDigits : "") + "\nأكّد البطاقة وأنا أسجله.";
      }
    }

    /* ٢) تفصيل المصاريف الشهر ده */
    if(/(مصاريفي|مصاريف|مصروفات|مصروفي|مصروفى|صرفت)\s*(الشهر|الشهر ده)?\s*(بالتفصيل|بند بند|تفصيل)/.test(q) ||
       /(تفصيل|بالتفصيل)\s*(المصاريف|مصاريفي|مصروفي)/.test(q)){
      var ym = today().slice(0,7);
      var byCat = {}, tot = 0;
      (state.expenses || []).forEach(function(e){
        if(String(e.date||"").slice(0,7) !== ym) return;
        var cat = e.category || e.title || "بدون بند";
        byCat[cat] = (byCat[cat] || 0) + (+e.amount||0);
        tot += (+e.amount||0);
      });
      var cats = Object.keys(byCat);
      if(!cats.length) return "مفيش مصاريف مسجلة في " + monthName(ym) + ".";
      cats.sort(function(a,b){ return byCat[b] - byCat[a]; });
      return "مصاريف " + monthName(ym) + " بالتفصيل:\n" +
        cats.map(function(k){ return "• " + k + ": " + money(byCat[k]); }).join("\n") +
        "\nالإجمالي: " + money(tot) + ".";
    }

    /* ٣) أثر تخفيض المصاريف على الربح */
    var cutExp = q.match(/(?:قللت|خفضت|نزلت|وفرت)\s*(?:المصاريف|المصروفات)?\s*(\d{1,6})/);
    if(cutExp && /(الربح|ربحي|هيبقى|يبقى)/.test(q)){
      var cut = parseInt(cutExp[1],10);
      var ym2 = today().slice(0,7);
      var salesM = 0, paidM = 0, expM = 0, costM = 0;
      (state.sales || []).forEach(function(x){ if(String(x.date||"").slice(0,7) === ym2){ salesM += (+x.amount||0); paidM += (+x.paid||0); } });
      (state.expenses || []).forEach(function(e){ if(String(e.date||"").slice(0,7) === ym2) expM += (+e.amount||0); });
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") costM += (+x.cost||0); });
      var profitNow = salesM - expM - costM;
      try{
        if(typeof aiFinanceFacts === "function"){
          var fF = aiFinanceFacts();
          if(fF && fF.month){
            if(fF.month.profit != null) profitNow = +fF.month.profit;
            if(fF.month.sales != null) salesM = +fF.month.sales;
            if(fF.month.expenses != null) expM = +fF.month.expenses;
            if(fF.month.cost != null) costM = +fF.month.cost;
          }
        }
      }catch(e){}
      return "الشهر ده: مبيعات " + money(salesM) + " − مصاريف " + money(expM) + " − تكلفة اشتراكات " + money(costM) +
        " = ربح " + money(profitNow) + ".\n" +
        "لو قللت المصاريف " + money(cut) + ": الربح يبقى " + money(profitNow + cut) + " (+" + money(cut) + ")." +
        (expM > 0 && cut > expM ? "\n(ملاحظة: " + money(cut) + " أكبر من مصاريفك المسجلة " + money(expM) + "، فالتخفيض ده مش واقعي.)" : "");
    }

    /* ٤) قايمة المنصات وأسعارها */
    if((/(كام منص[هة]|منصاتي|المنصات)\s*(وكل|وكام|بكام)?/.test(q) || /(كل منص[هة] بكام|منصاتي كلها)/.test(q)) && !/(رفعت|زودت|غليت|نزلت|نزّلت|خصم|نسب[هة]|يأثر|يتأثر)/.test(q)){
      var rows = [];
      (state.platforms || []).forEach(function(p){
        var pl = (p.plans || [])[0];
        if(!pl) return;
        rows.push("• " + p.name + ": " + money(+pl.price||0) + (pl.cost ? " (بتكلفك " + money(+pl.cost||0) + ")" : "") + (pl.seats ? " — " + pl.seats + " مقاعد" : ""));
      });
      if(rows.length) return "عندك " + rows.length + " منصة:\n" + rows.join("\n");
      return "مفيش منصات مسجلة لسه.";
    }

    /* ٥) إلغاء آخر بطاقة */
    if(/(الغي|ألغي|الغاء|إلغاء|امسح|شيل)\s*(آخر|اخر|ال)\s*بطاق[هة]/.test(q) || /(الغي البطاق[هة]|الغيها)/.test(q)){
      var had = false;
      try{
        if(typeof aiPendingAdd !== "undefined" && aiPendingAdd){ aiPendingAdd = null; had = true; }
        if(typeof aiPendingPay !== "undefined" && aiPendingPay){ aiPendingPay = null; had = true; }
        if(typeof window.__smPendingActions !== "undefined" && window.__smPendingActions){ window.__smPendingActions = null; had = true; }
        if(typeof renderChatMessages === "function") renderChatMessages();
        if(typeof persist === "function") persist();
      }catch(e){}
      return had ? "ألغيت البطاقة اللي كانت مستنية تأكيد — مفيش حاجة اتسجلت." : "مفيش بطاقة مستنية تأكيد دلوقتي عشان ألغيها.";
    }

    /* ٦) تكلفة التجديد في السنة */
    if(/(في السن[هة]|سنوي|سنويا|سنوياً|السنة كلها)/.test(q) && /(تجديد|الحسابات)/.test(q) && !/(لو|مشد|مشي|خسر|هيخسرني)/.test(q)){
      var accY = 0;
      (state.accounts || []).forEach(function(a){ if(String(a.status||"active") !== "archived") accY += (+a.renewalCost||0); });
      var subsY = 0;
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") subsY += (+x.cost||0); });
      return "تكلفة التجديد في السنة:\n" +
        "• الحسابات الرئيسية: " + money(accY * 12) + " (" + money(accY) + " × 12).\n" +
        "• تكلفة الاشتراكات: " + money(subsY * 12) + ".\n" +
        "• الإجمالي: " + money((accY + subsY) * 12) + " في السنة.";
    }

    /* ٧) عملاء من غير رقم */
    if(/(من غير رقم|مش عليها رقم|مفيهاش رقم|بدون رقم|نمرهم)/.test(q)){
      var noPh = customers().filter(function(c){ return !String(c.phone||"").trim(); });
      if(!noPh.length) return "كل عملائك عندهم أرقام مسجلة ✅ (" + customers().length + " عميل).";
      return "عملاء من غير رقم (" + noPh.length + "): " + noPh.map(function(c){ return c.name; }).join("، ") + ".";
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

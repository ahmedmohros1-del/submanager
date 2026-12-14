/* app99: سؤال «دفع قبل كده ولا لأ» من غير بطاقة، اسم العميل كامل،
   تكلفة منصة عليك، مكسب على سعر مقترح، عملاء مطلوبين لهدف،
   مين هيفضل بعد سداد، تفاصيل حساب، ومين دفع أكتر من مبلغ.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app99) return;
  window.__app99 = 1;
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
  function paidOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += (+x.paid||0); });
    salesOf(c).forEach(function(x){ t += (+x.paid||0); });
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
  function planOf(p){ return (p && p.plans && p.plans[0]) ? p.plans[0] : null; }

  function answer(text){
    var raw = String(text||"");
    var q = norm(raw).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) «دفع قبل كده ولا لأ» — سؤال، مش دفعة */
    if(/(قبل كده|قبل كدا|من قبل|ولا لأ|ولا لا|صح ولا|ولا ايه)/.test(q) && /(دفع|سدد|حول)/.test(q)){
      var cQ = findCust(q);
      if(cQ){
        var pQ = paidOf(cQ);
        var amtQ = (q.match(/(\d{1,6})/) || [])[1];
        if(pQ > 0) return "أيوه " + cQ.name + " دفع " + money(pQ) + " إجمالي" +
          (amtQ ? "، فمبلغ " + money(parseInt(amtQ,10)) + " داخل في اللي دفعه." : "") +
          (owedOf(cQ) > 0 ? " ولسه عليه " + money(owedOf(cQ)) + "." : " ودافع كل حاجة ✅");
        return "لأ، مفيش أي دفعة مسجلة لـ " + cQ.name + (owedOf(cQ) > 0 ? "، وعليه " + money(owedOf(cQ)) + "." : ".");
      }
    }

    /* ٢) تسجيل عميل جديد بالاسم الكامل */
    var newC = raw.match(/(?:باسم|اسمه|اسم)\s+([\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+){0,2})/);
    if(newC && /(ضيف|اضف|أضف|سجل|اعمل)/.test(q) && /عميل/.test(q) && typeof aiEmitAction === "function"){
      var fullName = newC[1].replace(/[\u064B-\u0652]/g,"").trim();
      var firstWord = fullName.split(/\s+/)[0];
      var exists = customers().filter(function(c){ return norm(c.name) === norm(firstWord); })[0];
      var digits = (raw.replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).match(/\d{8,15}/) || [])[0] || "";
      if(exists){
        return "في عميل مسجل اسمه «" + exists.name + "» بالفعل" +
          (exists.phone ? " (رقمه " + exists.phone + ")" : "") + ".\n" +
          "لو ده شخص مختلف اكتب «ضيف عميل باسم " + fullName + " تاني» وأنا أسجله، أو قولي اسم عائلة مختلف.";
      }
      if(fullName){
        try{ aiEmitAction({ type:"add_customer", name:fullName, phone:digits }); }catch(e){}
        return "عميل جديد\nالاسم: " + fullName + (digits ? "\nالواتساب: " + digits : "") + "\nأكّد البطاقة وأنا أسجله.";
      }
    }

    /* ٣) تكلفة منصة عليك */
    if(/(دفعته|بدفع|تكلفتي|بتكلفني|بيكلفني)\s*(?:ل|لـ|علي|على)?\s*([\u0600-\u06FF]{2,20})?/.test(q) && platKey(q) && /(دفعته|تكلف|بيكلف)/.test(q)){
      var keyT = platKey(q);
      var pT = platformByKey(keyT);
      var plT = planOf(pT);
      if(plT){
        var costT = +plT.cost||0;
        var accT = 0;
        (state.accounts || []).forEach(function(a){ if(norm(a.platformName||"").indexOf(keyT) >= 0) accT += (+a.renewalCost||0); });
        return "اللي بتدفعه لـ " + pT.name + ":\n" +
          "• تكلفة الاشتراكات: " + money(costT) + " في الشهر.\n" +
          (accT ? "• تجديد الحساب: " + money(accT) + ".\n" : "") +
          "• الإجمالي: " + money(costT + accT) + " في الشهر (" + money((costT + accT) * 12) + " في السنة).";
      }
    }

    /* ٤) مكسبي لو سعرت بسعر معيّن */
    var priceM = q.match(/(?:سعرت|خليت|بعت|سعر)\s*([\u0600-\u06FF]{2,20})?\s*(\d{1,6})/);
    if(priceM && /(مكسبي|مكسب|هامش|اكسب|أكسب)/.test(q) && platKey(q)){
      var keyH = platKey(q), pH = platformByKey(keyH), plH = planOf(pH);
      var newP = parseInt(priceM[2],10);
      if(plH && newP > 0){
        var cH = +plH.cost||0;
        var subsH = (state.subscriptions || []).filter(function(x){
          return String(x.status||"") !== "cancelled" && norm(platOf(x)).indexOf(keyH) >= 0;
        });
        return "لو سعّرت " + pH.name + " بـ " + money(newP) + ":\n" +
          "• هامشك للعميل: " + money(newP - cH) + " (" + Math.round((newP - cH) / newP * 100) + "%).\n" +
          "• عندك " + subsH.length + " عميل على المنصة، فإجمالي المكسب " + money((newP - cH) * subsH.length) + " في الشهر.\n" +
          "• في السنة: " + money((newP - cH) * subsH.length * 12) + ".";
      }
    }

    /* ٥) محتاج كام عميل لهدف */
    var targetM = q.match(/(?:اكسب|أكسب|اوصل|أوصل|هدف)\s*(?:لـ|ل)?\s*(\d{2,7})/);
    if(targetM && /(كام عميل|محتاج)/.test(q)){
      var target = parseInt(targetM[1],10);
      var margins = [];
      (state.platforms || []).forEach(function(p){
        var pl = planOf(p);
        if(pl) margins.push((+pl.price||0) - (+pl.cost||0));
      });
      if(margins.length && target > 0){
        var avgM = Math.round(margins.reduce(function(a,x){ return a + x; }, 0) / margins.length);
        if(avgM > 0){
          var need = Math.ceil(target / avgM);
          return "لو هدفك تكسب " + money(target) + " في الشهر:\n" +
            "• متوسط هامش العميل عندك " + money(avgM) + ".\n" +
            "• محتاج حوالي " + need + " عميل، وعندك دلوقتي " + customers().length + ".\n" +
            "• يعني ناقصك " + Math.max(0, need - customers().length) + " عميل.";
        }
      }
    }

    /* ٦) مين هيفضل بعد ما عميل يسدد */
    var afterM = q.match(/لو\s*([\u0600-\u06FF]{2,15})\s*(?:دفع|سدد)\s*(?:المتا[أا]?خر|اللي عليه|الباقي|الباقى)/);
    if(afterM && /(مين يفضل|مين هيفضل|يفضل مين)/.test(q)){
      var cA = findCust(q);
      if(cA){
        var rest = [];
        customers().forEach(function(c){
          if(c.id === cA.id) return;
          var o = owedOf(c);
          if(o > 0) rest.push(c.name + " " + money(o));
        });
        return "لو " + cA.name + " سدّد اللي عليه (" + money(owedOf(cA)) + "):\n" +
          (rest.length ? "يفضل: " + rest.join("، ") + "." : "يبقى مفيش حد عليه فلوس ✅");
      }
    }

    /* ٧) تفاصيل حساب رئيسي */
    if(/(تفاصيل|معلومات)\s*(حساب|الحساب)/.test(q) && platKey(q)){
      var keyD = platKey(q);
      var accs = (state.accounts || []).filter(function(a){
        return norm(a.platformName||"").indexOf(keyD) >= 0 || norm(a.name||"").indexOf(keyD) >= 0;
      });
      if(accs.length){
        var aD = accs[0];
        return "تفاصيل حساب " + (aD.name || "رئيسي") + (aD.platformName ? " (" + aD.platformName + ")" : "") + ":\n" +
          "• تكلفة التجديد: " + money(+aD.renewalCost||0) + ".\n" +
          "• بينتهي: " + fmtD(aD.end) + ".\n" +
          (aD.seats ? "• المقاعد: " + aD.seats + ".\n" : "") +
          (aD.email ? "• الإيميل: " + aD.email + "\n" : "");
      }
      return "مفيش حساب رئيسي مسجل على " + keyD + ".";
    }

    /* ٨) مين دفع أكتر من مبلغ */
    var moreM = q.match(/(?:دفع|دفعوا)\s*(اكتر|أكتر)\s*من\s*(\d{1,6})/);
    if(moreM && /(مين|كام)/.test(q)){
      var lim = parseInt(moreM[2],10);
      var ym = today().slice(0,7);
      var rows = [];
      customers().forEach(function(c){
        var p = 0;
        salesOf(c).forEach(function(x){ if(String(x.date||"").slice(0,7) === ym) p += (+x.paid||0); });
        if(p > lim) rows.push(c.name + " " + money(p));
      });
      if(rows.length) return "دفعوا أكتر من " + money(lim) + " الشهر ده: " + rows.join("، ") + ".";
      var top = 0, topN = "";
      customers().forEach(function(c){
        var p = 0;
        salesOf(c).forEach(function(x){ if(String(x.date||"").slice(0,7) === ym) p += (+x.paid||0); });
        if(p > top){ top = p; topN = c.name; }
      });
      return "مفيش حد دفع أكتر من " + money(lim) + " الشهر ده" + (topN ? ". أعلى دفع: " + topN + " بـ " + money(top) + "." : ".");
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

/* app72: دفعتين في رسالة واحدة (بطرق دفع مختلفة)، رفع السعر مش تغييره (وحساب سنوي)،
   خسارة عميل سنويًا، مقارنة وفاء العملاء، متوسط أوضح، وعنوان المصروف نضيف.
   بيتحمّل بعد app71 ويلف sendChat. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app72) return;
  window.__app72 = 1;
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
  var aliases = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function aliasFor(w){
    var ww = norm(w || "").replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
    if(!ww) return null;
    if(aliases[ww]) return aliases[ww];
    var hit = null;
    Object.keys(aliases).forEach(function(k){ if(!hit && (k.indexOf(ww) === 0 || ww.indexOf(k) === 0)) hit = aliases[k]; });
    return hit;
  }
  function findCust(t){
    var hit = null, w = norm(t || "");
    customers().forEach(function(c){ if(!hit && w && (norm(c.name) === w || w.indexOf(norm(c.name)) >= 0)) hit = c; });
    return hit;
  }
  function platOf(x){
    var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0];
    return (p && p.name) || x.platformName || "";
  }
  function subRem(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){
      if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += Math.max(0, (+x.price||0) - (+x.paid||0));
    });
    return t;
  }
  function saleRem(c){
    var t = 0;
    (state.sales || []).forEach(function(x){
      if(norm(x.customerName||"") === norm(c.name)) t += Math.max(0, (+x.amount||0) - (+x.paid||0));
    });
    return t;
  }
  function owedOf(c){ return subRem(c) + saleRem(c); }
  function paidOf(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){ if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.paid||0); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.paid||0); });
    return t;
  }
  function billedOf(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){ if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.price||0); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.amount||0); });
    return t;
  }
  function monthlyRecurring(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){
      if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.price||0);
    });
    return t;
  }
  function monthlyCost(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){
      if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.cost||0);
    });
    return t;
  }
  /* كل الأرقام في الرسالة بالترتيب */
  function nums(q){
    var out = [], m, re = /\d{1,7}/g;
    while((m = re.exec(q))) out.push({ v:parseInt(m[0], 10), i:m.index });
    return out;
  }
  /* كل عميل اتذكر في الرسالة، ورقمه اللي بعده (لو فيه) */
  function nameAmounts(q){
    var out = [], re = /([\u0600-\u06FF]{2,15})\s*(?:دفع|دفعت|سدد|سددت|حولت|دفعلي|ادفع)\s*(\d{1,7})/g, m;
    while((m = re.exec(q))){
      var c = findCust(m[1]);
      if(c && !out.some(function(o){ return o.c.id === c.id; })) out.push({ c:c, amount:parseInt(m[2], 10) });
    }
    return out;
  }
  /* بطاقة دفع لعميل: اشتراك الأول وبعدين بيع، بنفس منطق باقي التطبيق */
  function emitPay(c, amt){
    var sR = subRem(c), xR = saleRem(c);
    if(sR <= 0 && xR <= 0) return 0;
    if(sR > 0 && xR > 0 && amt >= sR + xR){
      try{ aiEmitAction({ type:"record_payment", customer:c.name, amount:sR }); }catch(e){}
      try{ aiEmitAction({ type:"sale_payment", customer:c.name, amount:xR }); }catch(e){}
      return sR + xR;
    }
    if(sR > 0){
      var a1 = Math.min(amt, sR);
      try{ aiEmitAction({ type:"record_payment", customer:c.name, amount:a1 }); }catch(e){}
      var rest = amt - a1;
      if(rest > 0 && xR > 0){
        try{ aiEmitAction({ type:"sale_payment", customer:c.name, amount:Math.min(rest, xR) }); }catch(e){}
      }
      return amt;
    }
    try{ aiEmitAction({ type:"sale_payment", customer:c.name, amount:Math.min(amt, xR) }); }catch(e){}
    return Math.min(amt, xR);
  }

  var STOP_EXP = /(^|\s)(سجل|تسجل|اسجل|أسجل|سجللي|سجلي|ضيف|اضف|أضف|مصروف|مصاريف|صرفت|دفعت|جنيه|جنية|جنيها|جنيهاً|ج\.م|على|علي|في|بـ|ب|النهارده|النهاردة|اليوم|امبارح|الشهر|شهر|ده|دي|الاسبوع|الأسبوع|الجاي|الجاية|بكره|بكرة|كمان|من|عشان|عايز|عاوز|محتاج|ممكن|لو|سمحت)(\s|$)/g;

  function answer(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q) return "";

    /* 1) مصروف: عنوان نضيف (من غير «جنيه» و«الشهر ده») */
    var expVerb = /(^|\s)(سجل|سجللي|سجلي|ضيف|اضف|أضف|صرفت|دفعت مصروف|مصروف)(\s|$)/.test(q) || /^مصروف/.test(q);
    if(expVerb && /(مصروف|مصاريف|صرفت)/.test(q) && !/(الغي|الغى|امسح|احذف|شيل|عدل|غير)/.test(q) && typeof aiEmitAction === "function"){
      var nsE = nums(q);
      if(nsE.length === 1){
        var amtE = nsE[0].v;
        var titleE = q.replace(/\d+/g, " ");
        for(var ti = 0; ti < 6; ti++){
          var nxt = titleE.replace(STOP_EXP, " ").replace(/\s+/g, " ").trim();
          if(nxt === titleE) break;
          titleE = nxt;
        }
        if(titleE && titleE.length <= 40){
          try{ aiEmitAction({ type:"add_expense", title:titleE, amount:amtE, date:today() }); }catch(e){}
          return "أسجّل مصروف " + titleE + " بـ " + money(amtE) + "؟ البطاقة جاهزة فوق — أكّدها ويتسجل النهاردة.";
        }
      }
    }

    /* 2) خسارة عميل سنويًا: «لو خالد مشدش التجديد، هيخسرني كام في السنة» */
    if(/(?:مشدش|مش\s*(?:هي|ه|رح)?\s*(?:شد|جدد|يجدد|هجدد)|مش\s*هيكمل|مش\s*هيكمل\s*معايا|هيسيب|ساب\s*ني|سابني|بطل\s*يدفع)/.test(q) && /(خسر|خسار[هة]|خاسر)/.test(q) && /(كام|قد ايه|قدايه|احسب)/.test(q)){
      var cL = null;
      customers().forEach(function(c){ if(!cL && q.indexOf(norm(c.name)) >= 0) cL = c; });
      if(cL){
        var recL = monthlyRecurring(cL), costL = monthlyCost(cL);
        var yearRev = recL * 12, yearProfit = (recL - costL) * 12;
        var salesL = 0;
        (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(cL.name)) salesL += (+x.amount||0); });
        if(recL > 0){
          return "لو " + cL.name + " مشدّش التجديد، تخسر في السنة " + money(yearRev) + " دخل متكرر" +
            (yearProfit > 0 ? " (ومكسبك الصافي اللي بيروح " + money(yearProfit) + ")" : "") + ".\n" +
            "يعني " + money(recL) + " في الشهر" + (salesL > 0 ? "، غير مبيعات زي " + money(salesL) + " اللي كانت بتتكرر" : "") + ".\n" +
            "أرخص حل: عرض تجديد مبكر بخصم شهر بدل ما تخسره.";
        }
        var oneL = billedOf(cL);
        return "لو " + cL.name + " سابك، تفقد " + money(oneL) + " في الشهر — " + money(oneL * 12) + " في السنة لو كان بيكررها.";
      }
    }

    /* 3) رفع السعر (زيادة) وحسابه سنويًا: «رفعت سعر نتفلكس ٥٠ جنيه ... يزيد كام في السنة» */
    var incM = q.match(/(?:رفعت|زودت|زوّدت|زود|عليت|كبرت|رفع)\s*(?:سعر)?\s*([\u0600-\u06FF\w]{2,20})\s*(?:بـ|ب)?\s*(\d{2,6})/);
    if(incM && /(يزيد|هيزيد|يزود|هيزود|الزياده|الزيادة|زياده|زيادة|دخل)/.test(q)){
      var keyI = aliasFor(incM[1]) || norm(incM[1]).replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
      var addI = parseInt(incM[2], 10);
      var onI = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(platOf(x).toLowerCase().indexOf(keyI) < 0) return;
        var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
        onI.push({ n:(cc && cc.name) || "عميل", price:(+x.price||0) });
      });
      (state.sales || []).forEach(function(x){
        var svcL = String(x.service||"").toLowerCase();
        if(svcL.indexOf(keyI) < 0) return;
        if(onI.some(function(o){ return o.n === x.customerName; })) return;
        onI.push({ n:x.customerName || "عميل", price:(+x.amount||0) });
      });
      if(onI.length){
        var perMonthI = addI * onI.length;
        return "لو زوّدت " + money(addI) + " على سعر " + incM[1] + " لكل عميل عليه (" + onI.length + "):\n" +
          "• في الشهر: +" + money(perMonthI) + "\n" +
          "• في السنة: +" + money(perMonthI * 12) + "\n" +
          onI.map(function(o){ return "• " + o.n + ": من " + money(o.price) + " لـ " + money(o.price + addI); }).join("\n") +
          "\nخليها زيادة صغيرة أول شهر وشوف مين قال لأ قبل ما تعمّمها.";
      }
      var namesI = [];
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) namesI.push(c.name); });
      if(namesI.length){
        return "مفيش حد من " + namesI.join(" و ") + " على " + incM[1] + " في السجلات، فالزيادة دي مش هتزوّد دخلك من غير عميل جديد عليه.\n" +
          "لو عايز أحسبها على عميل معين، قولي اسمه والمنصة.";
      }
    }

    /* 4) مقارنة وفاء العملاء: «مين أكتر عميل وفي» */
    if(/(اكتر|أكتر|احسن|أحسن|افضل|أفضل)\s*عميل/.test(q) && /(وفي|مخلص|منتظم|محترم|بيدفع في معاده|التزام)/.test(q)){
      var relI = customers().map(function(c){ var b = billedOf(c), p = paidOf(c); return { n:c.name, p:p, b:b, ratio: b ? p / b : 0 }; })
        .filter(function(x){ return x.b > 0; }).sort(function(a, b){ return b.ratio - a.ratio; });
      if(relI.length){
        var topI = relI[0];
        var lagI = relI[relI.length - 1];
        return "أكتر عميل وفي في السداد: " + topI.n + " — دفع " + money(topI.p) + " من " + money(topI.b) + " (" + Math.round(topI.ratio * 100) + "%).\n" +
          relI.map(function(x){ return "• " + x.n + ": " + Math.round(x.ratio * 100) + "%"; }).join("\n") +
          (relI.length > 1 ? "\nأقل واحد التزامًا: " + lagI.n + " (" + Math.round(lagI.ratio * 100) + "%) — ابدأ بيه في التحصيل." : "");
      }
    }

    /* 5) متوسط أوضح: على كل العملاء وعلى اللي عندهم سجلات */
    if(/متوسط|المعدل|في المتوسط/.test(q) && /(عميل|العملاء|العملا|بيدفع)/.test(q)){
      var csA = customers();
      if(csA.length){
        var allPaid = 0, allBilled = 0, withRec = 0;
        csA.forEach(function(c){ var p = paidOf(c), b = billedOf(c); allPaid += p; allBilled += b; if(b > 0) withRec++; });
        var perAll = Math.round(allPaid / csA.length);
        var perRec = withRec ? Math.round(allPaid / withRec) : 0;
        return "المتوسط على كل عملائك (" + csA.length + " عملاء): " + money(perAll) + " لكل عميل.\n" +
          (withRec ? "واللي عندهم سجلات (" + withRec + "): " + money(perRec) + " لكل واحد.\n" : "") +
          "إجمالي اللي اتحصّل: " + money(allPaid) + " من " + money(allBilled) + ".";
      }
    }

    /* 6) دفعتين في رسالة واحدة: أكتر من عميل، أو عميل واحد بأكتر من مبلغ */
    var na = nameAmounts(q);
    var wantsTotal = /(اجمالي|إجمالي|المجموع|مجموع|كام|دخل|النهارده|النهاردة|اليوم)/.test(q);
    if(na.length >= 2){
      var partsP = [], totP = 0, noneP = [];
      na.forEach(function(o){
        var owedNow = owedOf(o.c);
        var took = emitPay(o.c, o.amount);
        if(took > 0){ partsP.push(o.c.name + ": " + money(o.amount) + " (كان عليه " + money(owedNow) + ")"); totP += o.amount; }
        else noneP.push(o.c.name + ": مفيش أي باقي عليها/عليه، فمش هيتسجل حاجة");
      });
      var headP = partsP.length ? "جهزت البطاقات فوق (لسه مستنية تنفيذك):\n" + partsP.map(function(s){ return "• " + s; }).join("\n") : "مفيش بطاقة اتجهزت.";
      return headP +
        (partsP.length ? "\nالإجمالي " + money(totP) + " النهاردة — دوس تنفيذ على كل بطاقة ويتسجلوا في نفس اليوم." : "") +
        (noneP.length ? "\n" + noneP.join("\n") : "");
    }
    if(na.length === 1 && wantsTotal){
      var nsAll = nums(q).map(function(o){ return o.v; });
      if(nsAll.length >= 2){
        var sumA = 0;
        nsAll.forEach(function(v){ sumA += v; });
        var cP = na[0].c;
        return "المجموع " + money(sumA) + " (" + nsAll.map(function(v){ return money(v); }).join(" + ") + ").\n" +
          "و" + cP.name + " عليه " + money(owedOf(cP)) + " دلوقتي. لو عايز أسجل الدفعات قولي «" + cP.name + " دفع " + nsAll[0] + "» وأنا أعملك بطاقة.";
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

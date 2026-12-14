/* أسئلة عن عميل بالوصف: «اللي مش دافع خالص»، «مين معندوش اشتراك»،
   «العميل اللي دفع ٣٠٠ مين»، «أغلى عميل عندي». آخر ملف بيلفّ sendChat. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app68) return;
  window.__app68 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){
    try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }
    catch(e){ return String(t||""); }
  }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function customers(){ return (typeof state !== "undefined" && state && state.customers) ? state.customers : []; }
  function owedOf(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){
      if(x.customerId === c.id && String(x.status||"") !== "cancelled")
        t += Math.max(0, (+x.price||0) - (+x.paid||0));
    });
    (state.sales || []).forEach(function(x){
      if(norm(x.customerName || "") === norm(c.name)) t += Math.max(0, (+x.amount||0) - (+x.paid||0));
    });
    return t;
  }
  function paidOf(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){
      if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.paid||0);
    });
    (state.sales || []).forEach(function(x){
      if(norm(x.customerName || "") === norm(c.name)) t += (+x.paid||0);
    });
    return t;
  }
  /* «امبارح» بس — «امسح» مش امبارح */
  function YEST(x){ return /امبارح/.test(x) || /(^|[\s،])امس(?=[\s؟،.!]|$)/.test(x); }
  function finTotals(){
    try{
      var t = (typeof todayStr === "function") ? todayStr() : "";
      if(typeof financeTotals === "function")
        return { month: financeTotals({ from:t.slice(0,8)+"01", to:t, label:"الشهر" }), today:t };
    }catch(e){}
    return null;
  }
  function emit(act){ try{ if(typeof aiEmitAction === "function") aiEmitAction(act); }catch(e){} }
  function answer(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q) return "";
    /* حشو في أول الكلام: «طب خالد دفع كام» = «خالد دفع كام» */
    q = q.replace(/^(طب|طيب|تمام|ماشي|بص|يعني|وبعدين|كمان|خلاص|اه|آه)\s+/, "");
    /* «ولو رفعته ١٠٠ يبقى كام؟» بعد الكلام عن عميل */
    var incM = q.match(/ولو\s*(?:رفعت|زودت|زودتها|رفعتها|رفعته|زودته)\s*(?:سعرها|سعره|بـ)?\s*(\d{1,5})/);
    if(incM){
      var lastInc = null;
      for(var miI = (typeof chatMessages !== "undefined" && chatMessages ? chatMessages.length - 1 : -1); miI >= 0 && !lastInc; miI--){
        var mtI = String((chatMessages[miI] && chatMessages[miI].text) || "");
        if(!mtI) continue;
        var mnI = norm(mtI);
        customers().forEach(function(c){ if(!lastInc && mnI.indexOf(norm(c.name)) >= 0) lastInc = c; });
      }
      if(lastInc){
        var sI = (state.subscriptions || []).filter(function(x){
          return x.customerId === lastInc.id && String(x.status||"") !== "cancelled";
        })[0];
        if(sI){
          var npI = (+sI.price||0) + parseInt(incM[1], 10);
          return lastInc.name + ": يبقى " + money(npI) + " بدل " + money(sI.price) + "، وفاضل عليه " + money(Math.max(0, npI - (+sI.paid||0))) + ".";
        }
        var billedI = paidOf(lastInc) + owedOf(lastInc);
        return lastInc.name + ": يبقى " + money(billedI + parseInt(incM[1], 10)) + " بدل " + money(billedI) + ".";
      }
    }

    /* «ابعتلي تحذير للعميل اللي هيخلص قريب» */
    if(/(تحذير|إنذار|انذار|تنبيه)/.test(q) && /(هيخلص|قرب|قريب|ينتهي)/.test(q)){
      var tW = (typeof todayStr === "function") ? todayStr() : "";
      var soon = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled" || !x.end) return;
        var cW2 = customers().filter(function(c){ return c.id === x.customerId; })[0];
        soon.push({ n:(cW2 && cW2.name) || "عميل", p:x.platformName || "اشتراك", end:x.end,
          d:(typeof diffDays === "function" ? diffDays(tW, x.end) : 0) });
      });
      soon.sort(function(a,b){ return a.d - b.d; });
      var due = soon.filter(function(r){ return r.d <= 7; });
      if(due.length){
        return "محتاجين تحذير:\n" + due.map(function(r){
          return "• " + r.n + " — " + r.p + " — " + (r.d < 0 ? "خلص من " + Math.abs(r.d) + " يوم" : "باقي " + r.d + " يوم");
        }).join("\n") + "\nابعتلهم رسالة قصيرة بالتاريخ وقولي أوافق وأنا أجهزلك النص.";
      }
      if(soon.length){
        var r0 = soon[0];
        return "مفيش حد هيخلص في ٧ أيام. أقرب واحد: " + r0.n + " — " + r0.p + " — " +
          (r0.d < 0 ? "خلص من " + Math.abs(r0.d) + " يوم" : "باقي " + r0.d + " يوم") + "، يستاهل متابعة.";
      }
      return "مفيش اشتراكات مسجلة بتاريخ انتهاء أتابعه.";
    }

    /* «فاضل على الناس كلها كام ولو حصّلت نصه» */
    if(/(فاضل|متبقي|متبقى)\s*(علي|على)\s*(الناس|العملاء|الكل)/.test(q) || /(اجمالي|إجمالي)\s*(اللي عليهم|المتبقي|المتبقى)/.test(q)){
      var owedAll2 = 0;
      customers().forEach(function(c){ owedAll2 += owedOf(c); });
      var cashNow = 0;
      (state.sales || []).forEach(function(x){ cashNow += (+x.paid||0); });
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"")!=="cancelled") cashNow += (+x.paid||0); });
      (state.expenses || []).forEach(function(x){ cashNow -= (+x.amount||0); });
      var half = Math.round(owedAll2 / 2);
      return "فاضل على العملاء " + money(owedAll2) + "." +
        (/نص|نصف/.test(q) ? "\nلو حصّلت نصه (" + money(half) + ")، الكاش يبقى " + money(cashNow + half) + "." : "");
    }

    /* «مين دفع أكتر ومين أرخص واحد بيدفعلي» */
    if(/(دفع|بيدفع)\s*(اكتر|أكتر|اكثر)/.test(q) || /(ارخص|أرخص)\s*(واحد|عميل)\s*بيدفع/.test(q)){
      var byPaid = customers().map(function(c){ return { n:c.name, p:paidOf(c), b:paidOf(c)+owedOf(c) }; });
      var topPaid = byPaid.slice().sort(function(a,b){ return b.p - a.p; })[0];
      var lowBill = byPaid.filter(function(r){ return r.b > 0; }).sort(function(a,b){ return a.b - b.b; })[0];
      if(topPaid && lowBill)
        return "أكتر واحد دفع: " + topPaid.n + " (" + money(topPaid.p) + ").\n" +
          "أرخص واحد بيدفعلك: " + lowBill.n + " (" + money(lowBill.b) + " في الشهر).";
    }

    /* «لو رفعت سعر سارة ٥٠ جنيه» */
    var raiseM = q.match(/لو\s+رفعت\s+سعر\s+([\u0600-\u06FF]{2,15})\s+(\d{1,5})/);
    if(raiseM){
      var cRaise = null;
      customers().forEach(function(c){ if(norm(c.name) === norm(raiseM[1])) cRaise = c; });
      if(cRaise){
        var sR = (state.subscriptions || []).filter(function(x){
          return x.customerId === cRaise.id && String(x.status||"") !== "cancelled";
        })[0];
        if(sR){
          var newPrice = (+sR.price||0) + parseInt(raiseM[2], 10);
          return cRaise.name + ": السعر يبقى " + money(newPrice) + " بدل " + money(sR.price) +
            "، وفاضل عليه " + money(Math.max(0, newPrice - (+sR.paid||0))) + " بدل " +
            money(Math.max(0, (+sR.price||0) - (+sR.paid||0))) + ".";
        }
      }
    }

    /* «مصاريفي نسبة من مبيعاتي» */
    if(/نسب(ة|ه)/.test(q) && /(مصاريف|مصروفات)/.test(q)){
      var fN = finTotals();
      if(fN && fN.month && (+fN.month.sales||0) > 0){
        var pct = Math.round(((+fN.month.expTotal||0) / (+fN.month.sales||0)) * 100);
        return "مصاريفك " + money(fN.month.expTotal) + " من مبيعات " + money(fN.month.sales) + " = " + pct + "% من المبيعات.";
      }
    }

    /* «واقف فين من ناحية الفلوس داخل أكتر ولا خارج» */
    if(/(واقف فين|داخل اكتر|داخل أكتر|خارج اكتر|خارج أكتر)/.test(q) && /(فلوس|الشهر)/.test(q)){
      var fS = finTotals();
      if(fS && fS.month){
        var inM = (+fS.month.paid||0), outM = (+fS.month.expTotal||0) + (+fS.month.costTotal||0);
        return "الشهر ده: داخل " + money(inM) + "، خارج " + money(outM) + "، الصافي " + money(inM - outM) +
          " — يعني انت " + (inM >= outM ? "كسبان" : "خسران") + " " + money(Math.abs(inM - outM)) + " لحد دلوقتي.";
      }
    }

    /* «لو كل عميل دفع اللي عليه صافي كسبي كام» */
    if(/لو\s*كل\s*عميل\s*دفع/.test(q)){
      var owedT = 0;
      customers().forEach(function(c){ owedT += owedOf(c); });
      var fP = finTotals();
      if(fP && fP.month){
        var profitAll = (+fP.month.profit||0) + owedT;
        return "لو الكل دفع: الربح يبقى " + money(profitAll) + " (ربح دلوقتي " + money(fP.month.profit) +
          " + " + money(owedT) + " اللي عند العملاء).";
      }
    }

    /* «مين أحسن عميل ومين اللي بيوجعلي دماغي» */
    if(/(احسن|أحسن)\s*عميل/.test(q) && /(وجعلي|بيوجعلي|اسوأ|أسوأ|تعبني)/.test(q)){
      var scored = customers().map(function(c){
        return { n:c.name, profit:(paidOf(c)+owedOf(c)) - (function(){ var t=0; (state.subscriptions||[]).forEach(function(x){ if(x.customerId===c.id && String(x.status||"")!=="cancelled") t += (+x.cost||0); }); return t; })(), owed:owedOf(c) };
      });
      if(scored.length){
        var bestC = scored.slice().sort(function(a,b){ return b.profit - a.profit; })[0];
        var worstC = scored.slice().sort(function(a,b){ return b.owed - a.owed; })[0];
        return "أحسن عميل: " + bestC.n + " — مكسب " + money(bestC.profit) + ".\n" +
          "اللي بيوجعلك دماغك: " + worstC.n + " — عليه " + money(worstC.owed) + " متأخر.";
      }
    }

    /* «آخر مرة دخلتلي فلوس ومين دفع» */
    if(/(اخر|آخر)\s*مر(ة|ه)/.test(q) && /(دخلت|دخل|دفع|فلوس)/.test(q)){
      var pays0 = [];
      (state.sales || []).forEach(function(x){ if((+x.paid||0) > 0 && x.date) pays0.push({ d:x.date, who:x.customerName || "عميل", amt:+x.paid||0, k:"بيع" }); });
      (state.subscriptions || []).forEach(function(x){
        if((+x.paid||0) > 0 && x.start) pays0.push({ d:x.start, who:(customers().filter(function(c){ return c.id === x.customerId; })[0]||{}).name || "عميل", amt:+x.paid||0, k:"اشتراك" });
      });
      pays0.sort(function(a,b){ return a.d < b.d ? 1 : -1; });
      if(pays0.length){
        var p0 = pays0[0];
        return "آخر فلوس دخلت: " + money(p0.amt) + " من " + p0.who + " (" + p0.k + ") في " +
          (typeof fmtDate === "function" ? fmtDate(p0.d) : p0.d) + ".";
      }
      return "مفيش دفعات مسجلة لسه.";
    }
    /* «فكرني لما اشتراك محمود يخلص» — ميعاد + كام يوم فاضل */
    if(/(فكرني|فكرنى|ذكرني|ذكرنى|نبهني|نبهنى)/.test(q) && /(يخلص|هيخلص|ينتهي|ينتهى|يخلص|قبل ما)/.test(q)){
      var cRem = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0 && (!cRem || c.name.length > cRem.name.length)) cRem = c; });
      if(cRem){
        var sRem = (state.subscriptions || []).filter(function(x){
          return x.customerId === cRem.id && String(x.status||"") !== "cancelled";
        }).sort(function(a,b){ return String(a.end||"").localeCompare(String(b.end||"")); })[0];
        if(sRem && sRem.end){
          var dt = "";
          try{ dt = (typeof daysText === "function") ? daysText(sRem.end) : ""; }catch(e){}
          var fdt = (typeof fmtDate === "function") ? fmtDate(sRem.end) : sRem.end;
          return "تمام، هفكّرك. " + cRem.name + " — " + (sRem.platformName || "اشتراك") + " لحد " + fdt +
            (dt ? " (" + dt + ")" : "") + ".\nهتلاقي التذكير في التذكيرات، وتقدر تصدّره للتقويم من حساباتي.";
        }
        return cRem.name + " مفيش عنده اشتراك شغال بتاريخ انتهاء أسجّل عليه تذكير.";
      }
    }

    /* أسئلة إنجليزي بسيطة */
    if(/^\s*how many customers/.test(q)) return "عندك " + customers().length + " عميل.";
    if(/^\s*(how much|total)\s*(is\s*)?(owed|due)/.test(q) || /^\s*how much do (they|people) owe/.test(q)){
      var owedAll = 0; customers().forEach(function(c){ owedAll += owedOf(c); });
      return "عليهم " + money(owedAll) + ".";
    }
    if(/^\s*how much did i (make|earn)/.test(q)){
      var fq2 = finTotals();
      return fq2 && fq2.month ? "ربح الشهر " + money(fq2.month.profit) + "." : "لسه مفيش أرقام.";
    }

    /* «أشتري حساب نتفلكس جديد بكام وهل يستاهل لو عندي ٣ عملاء» */
    if(/(اشتري|أشتري|اجيب|أجيب|افتح|أفتح)\s*(حساب|اكاونت|أكاونت)/.test(q) && /(يستاهل|بكام|ينفع|احسن|أحسن|ولا لا)/.test(q)){
      var platW = "";
      ["نتفلكس","netflix","شاهد","سبوتيفاي","spotify","يوتيوب","youtube","شاهد vip"].forEach(function(k){
        if(!platW && q.indexOf(k) >= 0) platW = k;
      });
      var keysW = [];
      ["نتفلكس","netflix","شاهد","سبوتيفاي","spotify","يوتيوب","youtube"].forEach(function(k){
        if(q.indexOf(k) >= 0) keysW.push(norm(k));
      });
      function sumAcc(list){ var c = 0, s2 = 0; list.forEach(function(a){ c += (+a.renewalCost||0); s2 += (+a.seats||0); }); return {c:c, s:s2}; }
      var matched = (state.accounts || []).filter(function(a){
        var nmA = norm(a.name || "");
        return keysW.some(function(k){ return nmA.indexOf(k) >= 0; });
      });
      var aggW = sumAcc(matched.length ? matched : (state.accounts || []));
      var costW = aggW.c, seatsW = aggW.s;
      var prices = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; })
        .map(function(x){ return +x.price || 0; }).filter(function(v){ return v > 0; });
      var avgW = prices.length ? Math.round(prices.reduce(function(a,b){ return a + b; }, 0) / prices.length) : 0;
      var seatsFree = 0;
      (state.accounts || []).forEach(function(a){
        var used = (state.subscriptions || []).filter(function(x){ return x.accountId === a.id && String(x.status||"") !== "cancelled"; }).length;
        seatsFree += Math.max(0, (+a.seats || 0) - used);
      });
      var line = "الحساب اللي عندك تكلفته " + money(costW) + " في الشهر";
      if(seatsW) line += " وبيشيل " + seatsW + " عميل";
      line += "، ومتوسط سعرك للعميل " + money(avgW) + ".\n";
      if(costW === 0)
        return line + "مفيش حساب مسجل بالاسم ده، فمش عارف تكلفته الحقيقية. سجّل الحساب وتكلفته وأنا أحسبها بالظبط.";
      var need = avgW ? Math.ceil(costW / avgW) : 0;
      return line + "عشان يغطي نفسه محتاج " + need + " عميل على الأقل. عندك " + seatsFree + " مكان فاضي؛ " +
        (seatsFree >= need
          ? "يعني تقدر تشغّله على عملاء عندك من غير حساب جديد."
          : "لو هتجيب حساب جديد، لازم تجيب " + (need - seatsFree) + " عميل زيادة عشان تكسب منه.");
    }

    /* «طب اجدده ولا اسيبه؟» بعد الكلام عن عميل */
    if(/(اجدده|أجدده|اجددها|أجددها|اجدد|أجدد|اسيبه|أسيبه|اسيبها|أسيبه)/.test(q) && /(ولا|أو|او)/.test(q)){
      var lastR = null;
      for(var mr = (typeof chatMessages !== "undefined" && chatMessages ? chatMessages.length - 1 : -1); mr >= 0 && !lastR; mr--){
        var mtr = String((chatMessages[mr] && chatMessages[mr].text) || "");
        if(!mtr) continue;
        var mnr = norm(mtr);
        customers().forEach(function(c){ if(!lastR && mnr.indexOf(norm(c.name)) >= 0) lastR = c; });
      }
      if(lastR){
        var sr = (state.subscriptions || []).filter(function(x){
          return x.customerId === lastR.id && String(x.status||"") !== "cancelled";
        }).sort(function(a,b){ return String(a.end||"").localeCompare(String(b.end||"")); })[0];
        if(!sr){
          var lastSale = (state.sales || []).filter(function(x){ return norm(x.customerName || "") === norm(lastR.name); })
            .sort(function(a,b){ return String(a.date||"").localeCompare(String(b.date||"")); }).pop();
          return lastR.name + " معندوش اشتراك شغال أجدده" +
            (lastSale ? "، وآخر بيع له " + money(lastSale.amount) + " في " + (typeof fmtDate === "function" ? fmtDate(lastSale.date) : lastSale.date) : "") +
            ". لو عايز أشغّله قولي المنصة والسعر.";
        }
        if(sr){
          var costR = (+sr.cost||0), priceR = (+sr.price||0);
          var dtR = (typeof fmtDate === "function") ? fmtDate(sr.end) : sr.end;
          var margin = priceR - costR;
          return lastR.name + " — " + (sr.platformName || "اشتراك") + " لحد " + dtR + "، سعره " + money(priceR) +
            " وتكلفته " + money(costR) + ".\n" +
            (margin > 0 ? "جدّده: مكسبك منه " + money(margin) + " في الشهر." : "سيبه: مفيش مكسب فيه (سعره " + money(priceR) + " وتكلفته " + money(costR) + ").");
        }
      }
    }

    /* «وكام دفع من إجمالي» بعد الكلام عن عميل = مدفوعاته هو */
    if(/(كام|قد ايه|قدايه)\s*(هو\s*)?(دفع|اتدفع|دفعوا|دفعت)/.test(q) && /(اجمالي|إجمالي|حسابه|حسابها|عليه)/.test(q)){
      var lastP68 = null;
      for(var mi2 = (typeof chatMessages !== "undefined" && chatMessages ? chatMessages.length - 1 : -1); mi2 >= 0 && !lastP68; mi2--){
        var mt2 = String((chatMessages[mi2] && chatMessages[mi2].text) || "");
        if(!mt2) continue;
        var mn2 = norm(mt2);
        customers().forEach(function(c){ if(!lastP68 && mn2.indexOf(norm(c.name)) >= 0) lastP68 = c; });
      }
      if(lastP68){
        var pd = paidOf(lastP68), od = owedOf(lastP68);
        return lastP68.name + " دفع " + money(pd) + " من " + money(pd + od) + (od > 0 ? "، وفاضل عليه " + money(od) + "." : " — دافع كل حاجة ✅");
      }
    }

    /* «لو خالد دفع نص اللي عليه» */
    var halfM = q.match(/لو\s+([\u0600-\u06FF]{2,15})\s+دفع\s+(نص|نصف|تلت|ثلث)/);
    if(halfM){
      var cHalf = null;
      customers().forEach(function(c){ if(norm(c.name) === norm(halfM[1])) cHalf = c; });
      if(cHalf){
        var owH = owedOf(cHalf);
        var frac = /نص|نصف/.test(halfM[2]) ? 0.5 : (1/3);
        var payH = Math.round(owH * frac);
        return "لو " + cHalf.name + " دفع " + money(payH) + " (نص اللي عليه " + money(owH) + ")، يفضل عليه " + money(owH - payH) + ".";
      }
    }

    /* «مين أرخص عميل ومين أغلى واحد» */
    if(/(ارخص|أرخص)/.test(q) && /(اغلي|أغلى|اعلي|أعلى)/.test(q)){
      var rowsC = customers().map(function(c){ return { n: c.name, v: paidOf(c) + owedOf(c) }; })
        .filter(function(r){ return r.v > 0; }).sort(function(a,b){ return a.v - b.v; });
      if(rowsC.length){
        return "أرخص عميل: " + rowsC[0].n + " (" + money(rowsC[0].v) + ")، وأغلى عميل: " +
          rowsC[rowsC.length-1].n + " (" + money(rowsC[rowsC.length-1].v) + ").";
      }
    }

    /* «مصاريف الشهر كام والأكبر فيها إيه» */
    if(/(مصاريف|مصروفات)/.test(q) && /(الشهر|شهر)/.test(q) && /(اكبر|أكبر|اكتر|أكتر|كام)/.test(q)){
      var mth0 = (typeof todayStr === "function") ? todayStr().slice(0,7) : "";
      var exps = (state.expenses || []).filter(function(x){ return String(x.date||"").slice(0,7) === mth0; });
      if(exps.length){
        var tot = exps.reduce(function(a,x){ return a + (+x.amount||0); }, 0);
        var top = exps.slice().sort(function(a,b){ return (+b.amount||0) - (+a.amount||0); })[0];
        return "مصاريف الشهر " + money(tot) + " في " + exps.length + " بند. أكبر واحد: " +
          (top.title || "مصروف") + " — " + money(top.amount) + ".";
      }
      return "مفيش مصاريف مسجلة الشهر ده.";
    }

    /* «ملخص سطر لكل عميل» */
    if(/(ملخص|سطر)/.test(q) && /(كل عميل|لكل عميل|العملاء)/.test(q)){
      var linesC = customers().map(function(c){
        var p = paidOf(c), o = owedOf(c);
        return "• " + c.name + " — بيدفع " + money(p + o) + "، دفع " + money(p) + "، فاضل " + money(o);
      });
      if(linesC.length) return "ملخص العملاء:\n" + linesC.join("\n");
    }

    /* «اللي مش دافع خالص» */
    if(/(مش دافع|مدفعش|مش دافعين)\s*(خالص|حاجه|حاجة)?/.test(q) && /(مين|اللي)/.test(q)){
      var nonePaid = customers().filter(function(c){ return owedOf(c) > 0 && paidOf(c) === 0; });
      if(nonePaid.length)
        return "اللي مدفعوش حاجة خالص:\n" + nonePaid.map(function(c){ return "• " + c.name + " — " + money(owedOf(c)); }).join("\n");
      var worst = customers().map(function(c){ return { c: c, o: owedOf(c) }; })
        .filter(function(r){ return r.o > 0; }).sort(function(a,b){ return b.o - a.o; })[0];
      return "مفيش حد مش دافع خالص — كل اللي عليهم فلوس دفعوا جزء." +
        (worst ? "\nأكبر واحد لسه عليه: " + worst.c.name + " " + money(worst.o) + "، ولو سيبته هتخسر الدخل ده وتفضل واقف على تحصيله." : "");
    }

    /* «[حشو] خالد دفع كام» — بعد شيل الحشو */
    var dm68 = q.match(/^(?:العميل|العميله|الاستاذ|المهندس|مدام|مستر)?\s*([\u0600-\u06FF\w]{2,20}(?:\s+[\u0600-\u06FF\w]{2,20}){0,2})\s+دفع\s+(كام|قد ايه|قدايه|اد ايه)/);
    if(dm68){
      var w68 = norm(dm68[1]).split(" ");
      var c68 = null;
      for(var wi68 = w68.length; wi68 >= 1 && !c68; wi68--){
        var try68 = w68.slice(0, wi68).join(" ");
        c68 = customers().filter(function(c){
          return norm(c.name) === try68 || norm(c.name).indexOf(try68) === 0;
        })[0];
      }
      if(c68){
        var pd68 = paidOf(c68), ow68 = owedOf(c68);
        return c68.name + " دفع " + money(pd68) + " من " + money(pd68 + ow68) +
          (ow68 > 0 ? "، وفاضل عليه " + money(ow68) + "." : " — دافع كل حاجة ✅");
      }
    }

    /* ٠٠) مصروف بتاريخ قديم: «سجل مصروف ٥٠ نت امبارح» */
    if(/(سجل|ضيف|اضف|أضف)/.test(q) && YEST(q) && /\d/.test(q)){
      var mB = q.match(/(\d{1,6})(?!\d)\s*(.*)$/);
      if(mB){
        var amtB = parseInt(mB[1], 10);
        var ttlB = (mB[2] || "").replace(/امبارح|(?:^|\s)امس(?=\s|$)/g, " ").split(/\s+/).filter(function(w){
          return w && !/^(و|كمان|سجل|سجللي|مصروف)$/.test(w);
        }).join(" ").trim();
        var canonB = "";
        try{ canonB = (typeof aiMatchService === "function") ? aiMatchService(ttlB) : ""; }catch(e){}
        var yB = (typeof addDays === "function" && typeof todayStr === "function") ? addDays(todayStr(), -1) : null;
        if(yB){
          emit({ type:"add_expense", title: canonB || ttlB || "مصروف", amount:amtB, date:yB });
          return "هسجل مصروف «" + (canonB || ttlB || "مصروف") + "» " + money(amtB) +
            " بتاريخ " + (typeof fmtDate === "function" ? fmtDate(yB) : yB) + ".\nأكد البطاقة وأنا أسجله.";
        }
      }
    }

    /* ٤٧) «النهاردة ولا امبارح أكتر» */
    if(/(النهارده|النهاردة|اليوم)\s*(ولا|و)\s*(امبارح|أمس)/.test(q) && /(اكتر|أكتر)/.test(q)){
      var t47 = (typeof todayStr === "function") ? todayStr() : "";
      var y47 = (typeof addDays === "function") ? addDays(t47, -1) : t47;
      function sumDay(d){ var t2 = 0; (state.sales || []).forEach(function(x){ if(x.date === d) t2 += (+x.amount||0); }); return t2; }
      var td47 = sumDay(t47), yd47 = sumDay(y47);
      return "النهاردة " + money(td47) + "، وامبارح " + money(yd47) + " — " +
        (td47 === yd47 ? "زي بعض." : (td47 > yd47 ? "النهاردة أكتر بـ " + money(td47 - yd47) : "امبارح أكتر بـ " + money(yd47 - td47)));
    }

    /* ٠١) «امبارح بعت ايه» */
    if(YEST(q) && /(بعت|مبيعات|بيع|دخل)/.test(q)){
      var y = (typeof addDays === "function" && typeof todayStr === "function") ? addDays(todayStr(), -1) : null;
      if(y){
        var ySales = (state.sales || []).filter(function(x){ return x.date === y; });
        if(!ySales.length) return "مفيش بيع مسجل امبارح (" + (typeof fmtDate === "function" ? fmtDate(y) : y) + ").";
        var yTot = ySales.reduce(function(a,x){ return a + (+x.amount||0); }, 0);
        return "بيع امبارح (" + ySales.length + "):\n" + ySales.slice(0,8).map(function(x){
          return "• " + (x.customerName || "عميل") + " — " + (x.service || "بيع") + " — " + money(x.amount);
        }).join("\n") + "\nالإجمالي " + money(yTot) + ".";
      }
    }

    /* ٠٢) «الأسبوع الجاي كام تجديد» */
    if(/(الاسبوع الجاي|الأسبوع الجاي|الاسبوع القادم|الأسبوع القادم)/.test(q) && /(تجديد|هيخلص|ينتهي|اشتراك)/.test(q)){
      var t0 = (typeof todayStr === "function") ? todayStr() : "";
      var from0 = (typeof addDays === "function") ? addDays(t0, 7) : t0;
      var to0 = (typeof addDays === "function") ? addDays(t0, 14) : t0;
      var due0 = (state.subscriptions || []).filter(function(x){
        return x && x.end && String(x.status||"") !== "cancelled" && x.end >= from0 && x.end <= to0;
      });
      if(!due0.length) return "مفيش تجديد الأسبوع الجاي (" + (typeof fmtDate === "function" ? fmtDate(from0) : from0) + " → " + (typeof fmtDate === "function" ? fmtDate(to0) : to0) + ").";
      return "تجديدات الأسبوع الجاي (" + due0.length + "):\n" + due0.map(function(x){
        var c = customers().filter(function(y2){ return y2.id === x.customerId; })[0];
        return "• " + ((c && c.name) || "عميل") + " — " + (typeof fmtDate === "function" ? fmtDate(x.end) : x.end);
      }).join("\n");
    }

    /* ٠٣) دفع زيادة عن المطلوب */
    var overM = q.match(/دفع\s*(\d{2,6})\s*(?:وهو|و)\s*عليه\s*(\d{2,6})/);
    if(overM && /(زيادة|الزياده|فين|تروح|أعمل|اعمل)/.test(q)){
      var paidO = parseInt(overM[1],10), dueO = parseInt(overM[2],10);
      var extraO = paidO - dueO;
      if(extraO > 0)
        return "الزيادة " + money(extraO) + ". خيارين: تسجلها دفعة مقدمة لـ" +
          "الشهر الجاي (وتتخصم من أول فاتورة)، أو ترجّعها للعميل. سجّل الدفعة بالمبلغ الفعلي (" + money(paidO) +
          ") والنظام هيفضل له رصيد " + money(extraO) + ".";
    }

    /* ٠٤) أول الشهر الجاي */
    if(/(اول|أول)\s*(الشهر|شهر)\s*(الجاي|القادم)/.test(q)){
      var tN = (typeof todayStr === "function") ? todayStr() : "";
      var yN = parseInt(tN.slice(0,4),10), mN = parseInt(tN.slice(5,7),10);
      var nmY = (mN === 12) ? (yN+1) : yN, nmM = (mN === 12) ? 1 : (mN+1);
      var firstNext = nmY + "-" + (nmM < 10 ? "0"+nmM : nmM) + "-01";
      return "أول الشهر الجاي: " + (typeof fmtDate === "function" ? fmtDate(firstNext) : firstNext) + ".";
    }

    /* ٠٥) توقّع سنوي */
    if(/(السنة كلها|السنه كلها|سنة كاملة|سنوي|سنويا|في السنة)/.test(q) && /(هكسب|الدخل|ربح|مكسب)/.test(q)){
      var fY = finTotals();
      if(fY && fY.month){
        var pr = +fY.month.profit||0;
        return "لو الدخل ثابت زي الشهر ده: ربح " + money(pr) + " × 12 = " + money(pr*12) + " في السنة.";
      }
    }

    /* ٠٦) «نسيت أسجل امبارح» */
    if(/(نسيت|فاتني|مش سجلت)/.test(q) && /(امبارح|أمس|قبل|قديم)/.test(q)){
      return "تقدر تسجله بتاريخ امبارح: من شاشة المبيعات أو المصاريف غيّر التاريخ،" +
        "\nأو قولي «سجل مصروف ٥٠ نت امبارح» وأنا أعمله بتاريخه الصح.";
    }

    /* ٠٧) «X مشترك في كام منصة» */
    var multiM = q.match(/^(.{2,20})\s+مشترك في كام منصه|مشترك في كام منصه/);
    if(/مشترك في كام منصه|مشترك في كام منصة|على كام منصه|على كام منصة/.test(q)){
      var whoM = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) whoM = c; });
      if(whoM){
        var platsM = (state.subscriptions || []).filter(function(x){
          return x.customerId === whoM.id && String(x.status||"") !== "cancelled";
        }).map(function(x){ return (typeof subPlatformName === "function" ? subPlatformName(x) : "") || "اشتراك"; });
        return whoM.name + " مشترك في " + platsM.length + " منصة" +
          (platsM.length ? ": " + platsM.join("، ") : ".");
      }
    }

    /* ٠٧ب) «الاشتراك اللي بدأ قبل ١٠ ديسمبر» */
    if(/(بدا|بدأ|بدات|بدأت|اشترك)/.test(q) && /(قبل|بعد|من|لحد)/.test(q) && /(ديسمبر|يناير|فبراير|مارس|ابريل|أبريل|مايو|يونيو|يوليو|اغسطس|أغسطس|سبتمبر|اكتوبر|أكتوبر|نوفمبر|\d{1,2}\s*\/)/.test(q)){
      var tB2 = (typeof todayStr === "function") ? todayStr() : "";
      var mM2 = q.match(/(\d{1,2})\s*(ديسمبر|يناير|فبراير|مارس|ابريل|أبريل|مايو|يونيو|يوليو|اغسطس|أغسطس|سبتمبر|اكتوبر|أكتوبر|نوفمبر)/);
      if(mM2){
        var map2 = {"يناير":"01","فبراير":"02","مارس":"03","ابريل":"04","أبريل":"04","مايو":"05","يونيو":"06","يوليو":"07","اغسطس":"08","أغسطس":"08","سبتمبر":"09","اكتوبر":"10","أكتوبر":"10","نوفمبر":"11","ديسمبر":"12"};
        var d2 = mM2[1].length === 1 ? "0"+mM2[1] : mM2[1];
        var cut = tB2.slice(0,4) + "-" + map2[mM2[2]] + "-" + d2;
        var before = /قبل/.test(q);
        var sel2 = (state.subscriptions || []).filter(function(x){
          if(!x.start || String(x.status||"") === "cancelled") return false;
          return before ? x.start < cut : x.start > cut;
        });
        if(!sel2.length) return "مفيش اشتراك " + (before ? "بدأ قبل " : "بدأ بعد ") + (typeof fmtDate === "function" ? fmtDate(cut) : cut) + ".";
        return "اشتراكات " + (before ? "بدأت قبل " : "بدأت بعد ") + (typeof fmtDate === "function" ? fmtDate(cut) : cut) + " (" + sel2.length + "):\n" +
          sel2.map(function(x){
            var c = customers().filter(function(y4){ return y4.id === x.customerId; })[0];
            return "• " + ((c && c.name) || "عميل") + " — بدأ " + (typeof fmtDate === "function" ? fmtDate(x.start) : x.start);
          }).join("\n");
      }
    }

    /* ٠٨) «اللي هتخلص قبل نهاية الشهر» / «قبل ١٠ ديسمبر» */
    if(/(هتخلص|هينتهي|هتتجدد)/.test(q) && /(قبل|قبل نهاية|لحد|حتى)/.test(q)){
      var t8 = (typeof todayStr === "function") ? todayStr() : "";
      var endMonth = t8.slice(0,8) + "31";
      var dM = q.match(/(\d{1,2})\s*(ديسمبر|يناير|فبراير|مارس|ابريل|أبريل|مايو|يونيو|يوليو|اغسطس|أغسطس|سبتمبر|اكتوبر|أكتوبر|نوفمبر)/);
      var limit8 = endMonth;
      if(dM){
        var mm = {"يناير":"01","فبراير":"02","مارس":"03","ابريل":"04","أبريل":"04","مايو":"05","يونيو":"06","يوليو":"07","اغسطس":"08","أغسطس":"08","سبتمبر":"09","اكتوبر":"10","أكتوبر":"10","نوفمبر":"11","ديسمبر":"12"}[dM[2]];
        var dd = dM[1].length === 1 ? "0"+dM[1] : dM[1];
        limit8 = t8.slice(0,4) + "-" + mm + "-" + dd;
      }
      var due8 = (state.subscriptions || []).filter(function(x){
        return x && x.end && String(x.status||"") !== "cancelled" && x.end >= t8 && x.end <= limit8;
      }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
      if(!due8.length) return "مفيش اشتراك هيخلص قبل " + (typeof fmtDate === "function" ? fmtDate(limit8) : limit8) + ".";
      return "هيخلص قبل " + (typeof fmtDate === "function" ? fmtDate(limit8) : limit8) + " (" + due8.length + "):\n" +
        due8.map(function(x){
          var c = customers().filter(function(y3){ return y3.id === x.customerId; })[0];
          return "• " + ((c && c.name) || "عميل") + " — " + (typeof fmtDate === "function" ? fmtDate(x.end) : x.end);
        }).join("\n");
    }

    /* ٠٩) آخر N أيام: كل اللي حصل */
    if(/(اخر|آخر)\s*(\d{1,2})\s*(ايام|أيام|يوم)/.test(q)){
      var n9 = parseInt((q.match(/(?:اخر|آخر)\s*(\d{1,2})/)||[])[1], 10) || 3;
      var t9 = (typeof todayStr === "function") ? todayStr() : "";
      var from9 = (typeof addDays === "function") ? addDays(t9, -n9) : t9;
      var lines9 = [];
      (state.sales || []).forEach(function(x){
        if(x.date && x.date >= from9 && x.date <= t9)
          lines9.push("• بيع: " + (x.customerName || "عميل") + " — " + money(x.amount) + " (" + (typeof fmtDate === "function" ? fmtDate(x.date) : x.date) + ")");
      });
      (state.expenses || []).forEach(function(x){
        if(x.date && x.date >= from9 && x.date <= t9)
          lines9.push("• مصروف: " + (x.title || "مصروف") + " — " + money(x.amount) + " (" + (typeof fmtDate === "function" ? fmtDate(x.date) : x.date) + ")");
      });
      if(!lines9.length) return "مفيش حركات مسجلة في آخر " + n9 + " يوم.";
      return "آخر " + n9 + " يوم (" + lines9.length + " حركة):\n" + lines9.slice(0,10).join("\n");
    }

    /* ٠١٠) «X دفع كل حاجة؟» */
    var allM = q.match(/(.{2,20})\s+دفع(?:ت)?\s+(كل حاجه|كل حاجة|كله|الكل)/);
    if(allM){
      var who10 = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) who10 = c; });
      if(who10){
        var ow10 = owedOf(who10), pd10 = paidOf(who10);
        return ow10 <= 0
          ? who10.name + " دفع كل حاجة ✅ (دفع " + money(pd10) + ")."
          : "لأ، " + who10.name + " دفع " + money(pd10) + " وفاضل عليه " + money(ow10) + ".";
      }
    }

    /* ٠١١) «مين دفع آخر دفعة» */
    if(/(مين)\s*دفع\s*(اخر|آخر)\s*(دفعه|دفعة)/.test(q)){
      var lastP = null;
      (state.sales || []).forEach(function(x){
        if((+x.paid||0) > 0 && x.date && (!lastP || x.date > lastP.date))
          lastP = { date:x.date, who:x.customerName || "عميل", amount:+x.paid||0, kind:"بيع" };
      });
      (state.subscriptions || []).forEach(function(x){
        if((+x.paid||0) > 0 && x.start && (!lastP || x.start > lastP.date))
          lastP = { date:x.start, who:(customers().filter(function(c){ return c.id === x.customerId; })[0]||{}).name || "عميل", amount:+x.paid||0, kind:"اشتراك" };
      });
      if(lastP) return "آخر دفعة: " + lastP.who + " — " + money(lastP.amount) + " (" + lastP.kind + "، " +
        (typeof fmtDate === "function" ? fmtDate(lastP.date) : lastP.date) + ").";
      return "مفيش دفعات مسجلة لسه.";
    }

    /* ٠١٢) «لو جددت لكل اللي خلص، هيتحصل كام» */
    if(/(جددت|تجديد)\s*(لكل|للي|لل)/.test(q) && /(هيتحصل|كام|يبقى)/.test(q)){
      var t12 = (typeof todayStr === "function") ? todayStr() : "";
      var exp12 = (state.subscriptions || []).filter(function(x){
        return String(x.status||"") !== "cancelled" && x.end && x.end < t12;
      });
      var sum12 = exp12.reduce(function(a,x){ return a + (+x.price||0); }, 0);
      if(!exp12.length) return "مفيش اشتراكات خلصت عشان تتجدد ✅";
      return "لو جددت " + exp12.length + " اشتراك خلص: هيتحصل " + money(sum12) + " في الشهر.";
    }

    /* ١٢ب) «مين أقدم عميل عندي» */
    if(/(اقدم|أقدم|اول|أول)\s*(عميل|زبون)/.test(q)){
      var oldest = null;
      customers().forEach(function(c){
        var starts = (state.subscriptions || []).filter(function(x){ return x.customerId === c.id && x.start; })
          .map(function(x){ return x.start; }).sort();
        var first = starts[0] || c.createdAt || c.created || null;
        if(first && (!oldest || first < oldest.date)) oldest = { c:c, date:first };
      });
      if(oldest) return "أقدم عميل عندك: " + oldest.c.name + " (من " +
        (typeof fmtDate === "function" ? fmtDate(oldest.date) : oldest.date) + ").";
      return "مفيش تواريخ بدايات مسجلة عشان أحدد الأقدم.";
    }

    /* ٤٩-ب) تجديد بسعر = التكلفة: رأي */
    if(/(خلص|انتهى|خلصت)/.test(q) && /(اجدد|أجدد|جدد|ولا لا|رأيك|رايك)/.test(q) && /(تكلفتي|التكلفة|بتدفع)/.test(q)){
      var pr49 = (q.match(/(\d{2,5})/g) || []).map(function(x){ return parseInt(x,10); });
      if(pr49.length >= 2 && pr49[0] === pr49[1])
        return "لو بتدفع " + money(pr49[0]) + " وتكلفتك " + money(pr49[1]) + "، يبقى مفيش مكسب خالص — شغال ببلاش.\n" +
          "رأيي: جدّدها بسعر " + money(Math.round(pr49[0] * 1.5)) + " على الأقل، ولو رفضت سيبها؛ مفيش معنى تجدد بخسارة.";
    }

    /* ٥٠) رسالة طويلة فيها أكتر من طلب: نجاوب اللي بنعرفه كلهم */
    var asks = 0;
    if(/(مبيعاتي|مبيعات)/.test(q)) asks++;
    if(/(مين عليه|عليهم فلوس|المتأخرين)/.test(q)) asks++;
    if(/(ربحت|مكسبي|الربح)/.test(q)) asks++;
    if(/(كام عميل|عدد العملاء)/.test(q)) asks++;
    if(asks >= 2){
      var f50 = finTotals();
      var out50 = [];
      if(/(مبيعاتي|مبيعات)/.test(q) && f50 && f50.month)
        out50.push("• مبيعات الشهر: " + money(f50.month.sales) + " (اتحصّل " + money(f50.month.paid) + ")");
      if(/(مين عليه|عليهم فلوس|المتأخرين)/.test(q)){
        var owed50 = [];
        customers().forEach(function(c){ var o = owedOf(c); if(o > 0) owed50.push(c.name + " " + money(o)); });
        out50.push("• عليهم فلوس: " + (owed50.length ? owed50.join("، ") : "مفيش"));
      }
      if(/(ربحت|مكسبي|الربح)/.test(q) && f50 && f50.month)
        out50.push("• ربح الشهر: " + money(f50.month.profit));
      if(/(كام عميل|عدد العملاء)/.test(q))
        out50.push("• عملاء: " + customers().length);
      if(/(لو كلهم دفعوا|لو دفعوا كلهم)/.test(q) && f50 && f50.month)
        out50.push("• لو الكل دفع: الخزنة " + money((+f50.month.paid||0)+(+f50.month.owed||0)));
      if(out50.length) return "اللي سألت عنه:\n" + out50.join("\n");
    }

    /* ٥١) عميل بيأخر: قرار */
    if(/(بيأخر|بياخر|مبيدفعش|مش بيدفع)/.test(q) && /(اسيبه|أسيبه|اكلمه|أكلمه|قرار|ولا)/.test(q)){
      var who51 = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) who51 = c; });
      if(who51){
        var ow51 = owedOf(who51), pd51 = paidOf(who51);
        return who51.name + ": دفع " + money(pd51) + " وفاضل " + money(ow51) + ".\n" +
          (ow51 > 0
            ? "القرار: كلّمه مرة واحدة برسالة قصيرة بمبلغ محدد وميعاد، ولو مردّش في ٣ أيام ابعته لآخر مرة وبعدها وقّف الخدمة — التأخير المتكرر بياكل ربحك."
            : "مدفعش عليه حاجة، فمفيش سبب تقلقه.");
      }
    }

    /* ٥٢) هدف زيادة دخل بمبلغ */
    if(/(ازود|أزود|زياده|زيادة)\s*(دخلي|الدخل)/.test(q) && /(\d{2,5})/.test(q)){
      var need52 = parseInt((q.match(/(\d{2,5})(?!\d)/)||[])[1], 10);
      var avg52 = 0, cnt52 = 0;
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        avg52 += (+x.price||0); cnt52++;
      });
      avg52 = cnt52 ? Math.round(avg52 / cnt52) : 0;
      var newCust52 = avg52 ? Math.ceil(need52 / avg52) : 0;
      var free52 = 0;
      (state.accounts || []).forEach(function(a){
        var used52 = (state.subscriptions || []).filter(function(x){
          return x.accountId === a.id && String(x.status||"") !== "cancelled";
        }).length;
        if((+a.seats||0) > used52) free52 += (+a.seats||0) - used52;
      });
      return "عشان تزوّد " + money(need52) + " في الشهر:\n" +
        "• " + newCust52 + " عميل جديد بمتوسط " + money(avg52) + "، أو\n" +
        "• ترفع سعر " + (avg52 ? Math.ceil(need52/avg52) : 0) + " عميل شغال.\n" +
        "عندك " + free52 + " مكان فاضي — لو مليتهم بـ " + money(avg52) + " تجيب " + money(free52*avg52) + ".";
    }

    /* ٥٣) حركات النهاردة + الكاش (مصروف/دفع في نفس الرسالة) */
    if(/(النهارده|النهاردة|اليوم)/.test(q) && /(دفعت|دفع)\s*\d/.test(q) && /(الكاش|في ايدي|في إيدي)/.test(q)){
      var paidS53 = 0, paidSub53 = 0, exp53 = 0;
      (state.sales || []).forEach(function(x){ paidS53 += (+x.paid||0); });
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"")==="cancelled") return; paidSub53 += (+x.paid||0); });
      (state.expenses || []).forEach(function(x){ exp53 += (+x.amount||0); });
      var inHand53 = paidS53 + paidSub53 - exp53;
      var nums53 = (q.match(/\d{1,6}/g) || []).map(function(x){ return parseInt(x,10); });
      var expense53 = 0, income53 = 0;
      nums53.forEach(function(v, i){
        var before = q.slice(0, q.indexOf(String(v)));
        var ctx = q.slice(Math.max(0, q.indexOf(String(v)) - 14), q.indexOf(String(v)) + 14);
        if(/دفعت|مصروف|صرفت|مواصلات|نت|اكل|أكل/.test(ctx)) expense53 += v;
        else if(/دفع/.test(ctx)) income53 += v;
      });
      var net53 = income53 - expense53;
      return "الكاش في إيدك دلوقتي " + money(inHand53) + ".\n" +
        "لو سجلت اللي قلته: مصاريف " + money(expense53) + " − داخل " + money(income53) +
        " = " + (net53 >= 0 ? "زيادة " + money(net53) : "نقص " + money(-net53)) +
        "، فيبقى الكاش " + money(inHand53 + net53) + ".\n" +
        "أقول «سجلهم» وأنا أعمل البطاقات وأحفظهم؟";
    }

    /* ٥٤) عميل بيدفع أقل من تكلفته */
    if(/(اقل|أقل)\s*من\s*(تكلفته|التكلفه|التكلفة)/.test(q)){
      var cost54 = 0;
      (state.accounts || []).forEach(function(a){ cost54 += (+a.renewalCost||0); });
      var bad54 = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if((+x.price||0) < cost54){
          var c54 = customers().filter(function(c){ return c.id === x.customerId; })[0];
          bad54.push(((c54 && c54.name) || "عميل") + " — " + money(x.price) + " (التكلفة " + money(cost54) + ")");
        }
      });
      if(!bad54.length) return "مفيش عميل بيدفع أقل من التكلفة (" + money(cost54) + ") ✅";
      return "عملاء تحت التكلفة:\n• " + bad54.join("\n• ");
    }

    /* ٥٥) كسبان ولا خسران لكل عميل */
    if(/(كسبان|خسران|مكسب|خسارة)\s*(ولا|في كل عميل|لكل عميل)/.test(q) || /(كل عميل لوحده)/.test(q)){
      var cost55 = 0;
      (state.accounts || []).forEach(function(a){ cost55 += (+a.renewalCost||0); });
      var lines55 = customers().map(function(c){
        var rev = owedOf(c) + paidOf(c);
        var net = rev - cost55;
        return "• " + c.name + ": دخل " + money(rev) + " − تكلفة " + money(cost55) + " = " +
          (net >= 0 ? "مكسب " + money(net) : "خسارة " + money(-net));
      });
      if(!lines55.length) return "مفيش عملاء لسه.";
      return "كل عميل لوحده:\n" + lines55.join("\n");
    }

    /* ٤٤) نفي: «مش عايز أعرف المبيعات، المصاريف بس» */
    if(/(مش|ماب|ما)\s*(عايز|عاوز|محتاج)/.test(q) && /(مصاريف|مصروف)/.test(q)){
      var f44 = finTotals();
      if(f44 && f44.month)
        return "المصاريف بس: " + money(f44.month.expTotal) + " مصروفات + " +
          money(f44.month.costTotal) + " تكلفة اشتراكات = " + money((+f44.month.expTotal||0)+(+f44.month.costTotal||0)) + ".";
    }

    /* ٤٥) «مين عليه أكتر من X» */
    if(/(اكتر|أكتر|فوق|اكثر)\s*من\s*(\d{2,6})/.test(q)){
      var lim45 = parseInt((q.match(/(?:اكتر|أكتر|فوق|اكثر)\s*من\s*(\d{2,6})/)||[])[1], 10);
      var hits45 = [];
      customers().forEach(function(c){
        var ow = owedOf(c);
        if(ow > lim45) hits45.push({ name:c.name, owed:ow });
      });
      if(!hits45.length) return "مفيش حد عليه أكتر من " + money(lim45) + ".";
      return "اللي عليهم أكتر من " + money(lim45) + " (" + hits45.length + "):\n" +
        hits45.map(function(x){ return "• " + x.name + " — " + money(x.owed); }).join("\n");
    }

    /* ٤٦) «كل اللي دفعوا النهاردة» */
    if(/(اللي|مين)\s*دفعوا\s*(النهارده|النهاردة|اليوم)/.test(q)){
      var t46 = (typeof todayStr === "function") ? todayStr() : "";
      var paid46 = [];
      (state.sales || []).forEach(function(x){
        if(x.date === t46 && (+x.paid||0) > 0) paid46.push({ who:x.customerName || "عميل", amt:+x.paid||0 });
      });
      (state.subscriptions || []).forEach(function(x){
        if(x.start === t46 && (+x.paid||0) > 0){
          var c46 = customers().filter(function(c){ return c.id === x.customerId; })[0];
          paid46.push({ who:(c46 && c46.name) || "عميل", amt:+x.paid||0 });
        }
      });
      if(!paid46.length) return "مفيش حد دفع النهاردة (0).";
      var tot46 = paid46.reduce(function(a,x){ return a + x.amt; }, 0);
      return "دفعوا النهاردة (" + paid46.length + "):\n" +
        paid46.map(function(x){ return "• " + x.who + " — " + money(x.amt); }).join("\n") +
        "\nالإجمالي " + money(tot46) + ".";
    }

    /* ٤٨) «دفع ٠» / دفع صفر */
    if(/دفع\s*0\b|دفع\s*صفر/.test(q)){
      var who48 = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) who48 = c; });
      return (who48 ? who48.name + ": " : "") + "مفيش دفعة تتسجل بمبلغ 0 — لو العميل مدفعش، سيبها من غير تسجيل. " +
        (who48 ? "وفاضل عليه " + money(owedOf(who48)) + "." : "");
    }

    /* ٤٩) «دفع X بدل Y» */
    var insteadM = q.match(/دفع\s*(\d{2,6})\s*بدل\s*(\d{2,6})/);
    if(insteadM){
      var pay49 = parseInt(insteadM[1], 10), was49 = parseInt(insteadM[2], 10);
      var who49 = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) who49 = c; });
      var owed49 = who49 ? owedOf(who49) : 0;
      var rem49 = who49 ? Math.max(0, owed49 - pay49) : null;
      return "لو دفع " + money(pay49) + " بدل " + money(was49) + ": " +
        (who49 ? "الباقي عليه يبقى " + money(rem49) + ". " : "") +
        "الفرق " + money(Math.abs(was49 - pay49)) + " هيفضل مستحق عليه.";
    }

    /* ٣٧) «مين مأخر عني» */
    if(/(متاخر|مأخر|ماخر|مأخرين|متأخرين)\s*(عني|عنى|في الدفع)?/.test(q) && /(مين|قوليلي|اللي)/.test(q)){
      var late37 = [];
      customers().forEach(function(c){
        var ow = owedOf(c);
        if(ow > 0) late37.push({ name:c.name, owed:ow });
      });
      if(!late37.length) return "مفيش حد متأخر عنك ✅";
      late37.sort(function(a,b){ return b.owed - a.owed; });
      return "المتأخرين (" + late37.length + "):\n" + late37.map(function(x){
        return "• " + x.name + " — " + money(x.owed);
      }).join("\n");
    }

    /* ٣٨) «لو كل الناس دفعت، الخزنة تبقى كام» */
    if(/(لو)\s*(كل)\s*(الناس|العملاء|الزباين)\s*(دفعوا|دفعت|سددوا)/.test(q) || /(الخزنه|الخزنة)\s*(تبقى|هتبقى)/.test(q)){
      var f38 = finTotals();
      if(f38 && f38.month){
        var paid38 = +f38.month.paid||0, owed38 = +f38.month.owed||0;
        return "لو كل الناس دفعت: الخزنة تبقى " + money(paid38 + owed38) +
          " (المتحصّل " + money(paid38) + " + المعلّق " + money(owed38) + ").";
      }
    }

    /* ٣٩) «بعت امتى آخر مرة» */
    if(/(بعت|بيع)\s*(امتي|امتى|اخر مرة|آخر مرة)/.test(q) || /(اخر|آخر)\s*(مره|مرة)\s*(بعت|بيع)/.test(q)){
      var lastS = null;
      (state.sales || []).forEach(function(x){
        if(x.date && (!lastS || x.date > lastS.date)) lastS = x;
      });
      if(lastS) return "آخر بيع: " + (typeof fmtDate === "function" ? fmtDate(lastS.date) : lastS.date) +
        " — " + (lastS.customerName || "عميل") + " (" + (lastS.service || "بيع") + ") " + money(lastS.amount) + ".";
      return "مفيش بيع مسجل لسه.";
    }

    /* ٤٠) «أكتر حاجة بتاكل فلوس» */
    if(/(بتاكل|بتاخد|بتمتص)\s*(مني)?\s*(فلوس|مصاريف)?/.test(q) || /(اكتر|أكتر|اكبر|أكبر)\s*(مصروف|بند)/.test(q)){
      var byTitle40 = {};
      (state.expenses || []).forEach(function(x){
        var k = x.title || "مصروف";
        byTitle40[k] = (byTitle40[k] || 0) + (+x.amount||0);
      });
      var keys40 = Object.keys(byTitle40);
      if(!keys40.length) return "مفيش مصاريف مسجلة لسه.";
      keys40.sort(function(a,b){ return byTitle40[b] - byTitle40[a]; });
      var top40 = keys40[0];
      return "أكتر حاجة بتاكل منك: " + top40 + " — " + money(byTitle40[top40]) +
        (keys40.length > 1 ? " (بعدها " + keys40[1] + " بـ " + money(byTitle40[keys40[1]]) + ")" : "") + ".";
    }

    /* ٤١) «مين أقل عميل بيدفع» */
    if(/(اقل|أقل)\s*عميل/.test(q)){
      var min41 = null;
      customers().forEach(function(c){
        var billed = owedOf(c) + paidOf(c);
        if(!min41 || billed < min41.v) min41 = { name:c.name, v:billed };
      });
      if(min41) return "أقل عميل: " + min41.name + " بإجمالي " + money(min41.v) + ".";
    }

    /* ٤٢) زيادة سعر مبلغ ثابت على منصة */
    if(/(زودت|زوّدت|رفعت)\s*سعر/.test(q) && /(\d{2,5})\s*(جنيه)?/.test(q) && !/%|بالميه|بالمية/.test(q)){
      var inc42 = parseInt((q.match(/(\d{2,5})(?!\d)/)||[])[1], 10);
      var plat42 = "";
      try{ plat42 = (typeof aiMatchService === "function") ? aiMatchService(q) : ""; }catch(e){}
      var aff42 = [], tot42 = 0;
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var pn42 = (typeof subPlatformName === "function") ? subPlatformName(x) : (x.platformName||"");
        if(plat42 && norm(pn42).indexOf(norm(plat42)) < 0) return;
        aff42.push({ pn:pn42, price:(+x.price||0) });
        tot42 += inc42;
      });
      if(aff42.length){
        return "لو زودت " + money(inc42) + (plat42 ? " على " + plat42 : "") + ": " +
          aff42.length + " اشتراك هيتأثر، والدخل يزيد " + money(tot42) + " في الشهر (" + money(tot42*12) + " في السنة)." +
          "\n" + aff42.slice(0,5).map(function(x){ return "• " + x.pn + ": " + money(x.price) + " → " + money(x.price + inc42); }).join("\n");
      }
      return "مفيش اشتراك شغال" + (plat42 ? " على " + plat42 : "") + " عشان أحسب الزيادة.";
    }

    /* ٤٣) اشتراك عميل معيّن: بكام وهيخلص امتى */
    if(/الاشتراك/.test(q) && /(بكام|سعره|هيخلص|قريب)/.test(q)){
      var who43 = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) who43 = c; });
      if(who43){
        var subs43 = (state.subscriptions || []).filter(function(x){
          return x.customerId === who43.id && String(x.status||"") !== "cancelled";
        });
        if(subs43.length){
          var x43 = subs43[0];
          return who43.name + ": " + ((typeof subPlatformName === "function" ? subPlatformName(x43) : "") || "اشتراك") +
            " — " + money(x43.price) + " — ينتهي " + (typeof fmtDate === "function" ? fmtDate(x43.end) : x43.end) +
            (owedOf(who43) > 0 ? " — فاضل عليه " + money(owedOf(who43)) : " — دافع ✅");
        }
        return who43.name + " معندوش اشتراك شغال" + (owedOf(who43) > 0 ? "، بس عليه " + money(owedOf(who43)) + " من مبيعات." : ".");
      }
    }

    /* ٣١) «ليا كام عند الناس» */
    if(/(ليا|عندي)\s*(كام|قد ايه|قدايه)?\s*(عند|على)\s*(الناس|العملاء|الزباين)/.test(q) ||
       /(فلوسي عند|اللي ليا عند)/.test(q)){
      var owed31 = 0, people31 = 0;
      customers().forEach(function(c){
        var ow31 = owedOf(c);
        if(ow31 > 0){ owed31 += ow31; people31++; }
      });
      return "ليك عند الناس " + money(owed31) + " على " + people31 + " عميل" +
        (owed31 ? " — ده غير المبيعات اللي اتحصّلت." : ".");
    }

    /* ٣٢) «اديني رقم واحد أعمل عليه» */
    if(/(رقم واحد|حاجه واحده|حاجة واحدة|اول حاجه|أول حاجة)\s*(اعمل|أعمل)?/.test(q)){
      var top32 = null;
      customers().forEach(function(c){
        var ow32 = owedOf(c);
        if(ow32 > 0 && (!top32 || ow32 > top32.owed)) top32 = { name:c.name, owed:ow32 };
      });
      if(top32) return "الرقم اللي تبدأ بيه: " + money(top32.owed) + " على " + top32.name + " — حصّلها النهاردة.";
      return "مفيش مديونيات. الرقم اللي تراقبه: صافي ربح الشهر — اسألني «مكسبي كام».";
    }

    /* ٣٣) «لو وقفت اشتراك X» */
    if(/(وقفت|قفلت|الغيت|ألغيت|سيبت)\s*(اشتراك|حساب)/.test(q) || /لو\s*(وقفت|قفلت)\s*\S+\s*(الاشتراك)?/.test(q)){
      var who33 = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) who33 = c; });
      if(who33){
        var subs33 = (state.subscriptions || []).filter(function(x){
          return x.customerId === who33.id && String(x.status||"") !== "cancelled";
        });
        var rev33 = subs33.reduce(function(a,x){ return a + (+x.price||0); }, 0);
        var cost33 = 0;
        (state.accounts || []).forEach(function(a){ cost33 += (+a.renewalCost||0); });
        return "لو وقفت اشتراك " + who33.name + ": الدخل ينقص " + money(rev33) +
          " في الشهر، والتكلفة تقل " + money(cost33) + "، فصافي الخسارة " + money(Math.max(0, rev33 - cost33)) + ".";
      }
    }

    /* ٣٤) «دفع النص، الباقي امتى» */
    if(/(دفع|دفعت)\s*(النص|نص)/.test(q) && /(الباقي|امتي|امتى|فاضل)/.test(q)){
      var who34 = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) who34 = c; });
      if(who34){
        var sub34 = (state.subscriptions || []).filter(function(x){
          return x.customerId === who34.id && String(x.status||"") !== "cancelled";
        })[0];
        var rem34 = owedOf(who34);
        return who34.name + " فاضل عليه " + money(rem34) +
          (sub34 && sub34.end ? "، والاشتراك بينتهي " + (typeof fmtDate === "function" ? fmtDate(sub34.end) : sub34.end) +
            " — الأفضل تحصّل الباقي قبل التاريخ ده." : ".");
      }
    }

    /* ٣٥) «عايز أزود N عملاء» */
    if(/(ازود|أزود|جيب|اجيب|أجيب)\s*(\d+)?\s*(عملاء|عميل)/.test(q) && /(ممكن|ينفع|الشهر)/.test(q)){
      var addN = parseInt((q.match(/(\d+)\s*(عملاء|عميل)/)||[])[1], 10) || 1;
      var free35 = 0;
      (state.accounts || []).forEach(function(a){
        var used35 = (state.subscriptions || []).filter(function(x){
          return x.accountId === a.id && String(x.status||"") !== "cancelled";
        }).length;
        if((+a.seats||0) > used35) free35 += (+a.seats||0) - used35;
      });
      var avg35 = 0;
      (state.subscriptions || []).forEach(function(x){ avg35 += (+x.price||0); });
      var cnt35 = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; }).length || 1;
      avg35 = Math.round(avg35 / cnt35);
      return "ممكن لو عندك أماكن: فاضي " + free35 + " مكان. " + addN + " عميل × " + money(avg35) +
        " = " + money(addN * avg35) + " دخل زيادة في الشهر." +
        (free35 < addN ? "\nمحتاج " + (addN - free35) + " مكان زيادة (حساب جديد أو أماكن في حساب موجود)." : "");
    }

    /* ٣٦) «العميل اللي دفع ٢٠٠ مين» — بالدفعة مش بالإجمالي */
    if(/(اللي|مين)\s*دفع\s*(\d{2,6})/.test(q) && /مين/.test(q)){
      var want36 = parseInt((q.match(/دفع\s*(\d{2,6})/)||[])[1], 10);
      var hits36 = [];
      (state.sales || []).forEach(function(x){
        if(Math.abs((+x.paid||0) - want36) < 1) hits36.push(x.customerName || "عميل");
      });
      (state.subscriptions || []).forEach(function(x){
        if(Math.abs((+x.paid||0) - want36) < 1){
          var c36 = customers().filter(function(c){ return c.id === x.customerId; })[0];
          if(c36) hits36.push(c36.name);
        }
      });
      hits36 = hits36.filter(function(v,i,a){ return a.indexOf(v) === i; });
      if(hits36.length) return "اللي دفع " + money(want36) + ": " + hits36.join("، ") + ".";
      return "مفيش دفعة مسجلة بمبلغ " + money(want36) + ".";
    }

    /* ٢٢) الكاش النهارده */
    if(/(الكاش|كاش|فلوس في ايدي|معايا كام)/.test(q) && /(النهارده|النهاردة|اليوم|دلوقتي)/.test(q)){
      var t22 = (typeof todayStr === "function") ? todayStr() : "";
      var paid22 = 0, exp22 = 0;
      (state.sales || []).forEach(function(x){ if(x.date === t22) paid22 += (+x.paid||0); });
      (state.subscriptions || []).forEach(function(x){ if(x.start === t22) paid22 += (+x.paid||0); });
      (state.expenses || []).forEach(function(x){ if(x.date === t22) exp22 += (+x.amount||0); });
      return "كاش النهاردة: دخل " + money(paid22) + " − مصروفات " + money(exp22) +
        " = " + money(paid22 - exp22) + " صافي في إيدك.";
    }

    /* ٢٣) آخر N دفعات */
    if(!/(امسح|احذف|شيل|الغي|ألغي|الغى)/.test(q) && (/(اخر|آخر)\s*(\d+)\s*(دفعات|دفعه|دفعة|مدفوعات)/.test(q) || /(اخر|آخر)\s*(دفعه|دفعة|مدفوعات)/.test(q))){
      var n23 = parseInt((q.match(/(?:اخر|آخر)\s*(\d+)/)||[])[1], 10) || 3;
      var pays23 = [];
      (state.sales || []).forEach(function(x){
        if((+x.paid||0) > 0 && x.date) pays23.push({ d:x.date, who:x.customerName || "عميل", amt:+x.paid||0, kind:"بيع" });
      });
      (state.subscriptions || []).forEach(function(x){
        if((+x.paid||0) > 0 && x.start) pays23.push({ d:x.start, who:(customers().filter(function(c){ return c.id === x.customerId; })[0]||{}).name || "عميل", amt:+x.paid||0, kind:"اشتراك" });
      });
      pays23.sort(function(a,b){ return a.d < b.d ? 1 : -1; });
      if(!pays23.length) return "مفيش دفعات مسجلة لسه.";
      return "آخر " + Math.min(n23, pays23.length) + " دفعة:\n" + pays23.slice(0, n23).map(function(x){
        return "• " + x.who + " — " + money(x.amt) + " (" + x.kind + "، " + (typeof fmtDate === "function" ? fmtDate(x.d) : x.d) + ")";
      }).join("\n");
    }

    /* ٢٤) «هيخلص قبل يوم ٢٠» */
    if(/(هيخلص|هينتهي|هتخلص)/.test(q) && /(قبل|يوم|لحد)\s*(\d{1,2})/.test(q)){
      var d24 = parseInt((q.match(/(?:قبل|يوم|لحد)\s*(\d{1,2})/)||[])[1], 10);
      var t24 = (typeof todayStr === "function") ? todayStr() : "";
      var lim24 = t24.slice(0,8) + (d24 < 10 ? "0"+d24 : d24);
      var due24 = (state.subscriptions || []).filter(function(x){
        return x && x.end && String(x.status||"") !== "cancelled" && x.end >= t24 && x.end <= lim24;
      }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
      if(!due24.length) return "مفيش اشتراك هيخلص قبل " + (typeof fmtDate === "function" ? fmtDate(lim24) : lim24) + ".";
      return "هيخلص قبل " + (typeof fmtDate === "function" ? fmtDate(lim24) : lim24) + " (" + due24.length + "):\n" +
        due24.map(function(x){
          var c = customers().filter(function(y5){ return y5.id === x.customerId; })[0];
          return "• " + ((c && c.name) || "عميل") + " — " + (typeof fmtDate === "function" ? fmtDate(x.end) : x.end);
        }).join("\n");
    }

    /* ٢٥) النت واقع / التطبيق أوفلاين */
    if(/(النت واقع|مفيش نت|الشبكه واقعه|الشبكة واقعة|النت فصل|بدون نت)/.test(q)){
      return "التطبيق شغال من غير نت: البيع والمصروف والعميل بيتسجلوا على جهازك عادي." +
        "\nاللي محتاج نت هو البوت الذكي (الردود دي)، ولما النت يرجع كل حاجة زي ما هي.";
    }

    /* ٢٦) تقرير ضريبة */
    if(/(ضريبه|ضريبة|ضرايب|tax)/.test(q)){
      var t26 = (typeof todayStr === "function") ? todayStr() : "";
      var y26 = t26.slice(0,4);
      try{
        if(typeof financeTotals === "function"){
          var f26 = financeTotals({ from:y26+"-01-01", to:t26, label:"السنة" });
          return "للمحاسب/الضريبة (من 1 يناير لحد " + (typeof fmtDate === "function" ? fmtDate(t26) : t26) + "):\n" +
            "• إجمالي المبيعات " + money(f26.sales) + "\n" +
            "• المصروفات " + money(f26.expTotal) + "\n" +
            "• تكلفة الاشتراكات " + money(f26.costTotal) + "\n" +
            "• صافي الربح " + money(f26.profit) + "\n" +
            "تقدر تصدّر التفاصيل من شاشة المالية (نسخة احتياطية) وتسلمها للمحاسب.";
        }
      }catch(e){}
    }

    /* ٢٧) استرداد مبلغ لعميل */
    if(/(رجع|أرجع|ارجع|استرداد|رديت)\s*(مبلغ|فلوس)?/.test(q) && /(عميل|لعميل|استرداد)/.test(q)){
      var who27 = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) who27 = c; });
      return "الاسترداد بيتسجل مصروف باسم «استرداد" + (who27 ? " " + who27.name : "") + "» بالمبلغ — كده الربح يفضل مظبوط." +
        "\nلو المبلغ جزء من بيع، الأفضل تعدّل البيع نفسه من بطاقته (تقلل المبلغ) عشان التقارير تفضل مطابقة." +
        (who27 ? "\n" + who27.name + " عليه دلوقتي " + money(owedOf(who27)) + "." : "");
    }

    /* ٢٨) طلب تخفيض */
    if(/(تخفيض|خصم|ينزل السعر|يقلل السعر)/.test(q)){
      var who28 = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) who28 = c; });
      var cost28 = 0;
      (state.accounts || []).forEach(function(a){ cost28 += (+a.renewalCost||0); });
      if(who28){
        var sub28 = (state.subscriptions || []).filter(function(x){
          return x.customerId === who28.id && String(x.status||"") !== "cancelled";
        })[0];
        var price28 = sub28 ? (+sub28.price||0) : 0;
        var floor28 = Math.max(0, price28 - cost28);
        return who28.name + " بيدفع " + money(price28) + "، وتكلفتك " + money(cost28) +
          ".\nأقل سعر تقدر تنزل له من غير خسارة: " + money(floor28) +
          ".\nلو هتوافق، خلّي التخفيض مقابل التزام (دفع ٣ شهور مقدمًا) مش مجاملة.";
      }
      return "قبل ما توافق على تخفيض: اعرف تكلفتك. التكلفة الشهرية المسجلة " + money(cost28) +
        " — أي سعر فوقها مكسب.";
    }

    /* ٢٩) حساب جديد ولا أستنى */
    if(/(حساب جديد|افتح حساب|أفتح حساب)/.test(q) && /(ولا|استنى|أستنى|احسن|أحسن)/.test(q)){
      var free29 = 0;
      (state.accounts || []).forEach(function(a){
        var used29 = (state.subscriptions || []).filter(function(x){
          return x.accountId === a.id && String(x.status||"") !== "cancelled";
        }).length;
        if((+a.seats||0) > used29) free29 += (+a.seats||0) - used29;
      });
      return free29 > 0
        ? "استنى: عندك " + free29 + " مكان فاضي في حساباتك. املاها الأول — كل مكان فاضي فلوس ضايعة، والحساب الجديد تكلفة زيادة."
        : "مفيش أماكن فاضية عندك، فحساب جديد مبرر — بس احسب تكلفته على الربح قبل ما تفتحه.";
    }

    /* ٣٠) نسيان التسجيل */
    if(/(بنسى|بنسي|نسيان|مش فاكر اسجل)/.test(q)){
      return "أسهل طريقة: سجّل بعد كل عملية على طول بصوت أو رسالة قصيرة («خالد دفع ٢٠٠»)." +
        "\nوفي آخر اليوم: اسألني «كاش النهاردة كام» — لو الرقم مش مطابق للي في إيدك، يبقى فيه حركة ناقصة.";
    }

    /* ١٨) هدف دخل: «عايز أوصل ٣٠٠٠، ناقصني كام» */
    if(/(اوصل|أوصل|هدف|عايز دخل)/.test(q) && /(\d{3,6})/.test(q)){
      var target = parseInt((q.match(/(\d{3,6})(?!\d)/)||[])[1], 10);
      var f18 = finTotals();
      if(f18 && f18.month && target){
        var cur18 = +f18.month.sales||0, gap18 = target - cur18;
        var owed18 = +f18.month.owed||0;
        if(gap18 <= 0) return "وصلت للهدف: مبيعاتك " + money(cur18) + " والهدف " + money(target) + " ✅";
        return "الهدف " + money(target) + "، ومبيعاتك " + money(cur18) + "، ناقصك " + money(gap18) + ".\n" +
          (owed18 >= gap18
            ? "لو حصّلت اللي عند العملاء (" + money(owed18) + ") توصل للهدف."
            : "تحصيل اللي عند العملاء (" + money(owed18) + ") يوصل " + money(cur18 + owed18) +
              "، وفاضل " + money(gap18 - owed18) + " بعملاء جداد.");
      }
    }

    /* ١٩) «ضفت عميلين جداد بـ X» — عدد + دخل */
    if(/(ضفت|زودت|جبت)\s*(\d+)?\s*(عميل|عميلين|عملاء)/.test(q) && /\d/.test(q)){
      var nums19 = (q.match(/\d{1,6}/g) || []).map(function(x){ return parseInt(x, 10); });
      var count19 = 1;
      if(/عميلين|اتنين|2\s*عميل/.test(q)) count19 = 2;
      else if(nums19.length >= 2) count19 = nums19[0];
      var price19 = nums19[nums19.length - 1];
      var f19 = finTotals();
      var curS = f19 && f19.month ? (+f19.month.sales||0) : 0;
      return "لو ضفت " + count19 + " عميل بـ " + money(price19) + " للواحد: دخل زيادة " +
        money(count19 * price19) + " في الشهر، وإجمالي المبيعات يبقى " + money(curS + count19*price19) +
        " بدل " + money(curS) + "، وعملاءك يبقوا " + (customers().length + count19) + ".";
    }

    /* ٢٠) «متأخر في الدفع من امتى» */
    if(/(متاخر|متأخر|متاخره|متأخرة)/.test(q) && /(من امتي|من امتى|امتي|امتى)/.test(q)){
      var who20 = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) who20 = c; });
      var list20 = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(who20 && x.customerId !== who20.id) return;
        if((+x.price||0) - (+x.paid||0) > 0 && x.start) list20.push({ d:x.start, who:(customers().filter(function(c){ return c.id === x.customerId; })[0]||{}).name || "عميل" });
      });
      if(!list20.length) return "مفيش تأخير مسجل" + (who20 ? " على " + who20.name : "") + " ✅";
      list20.sort(function(a,b){ return a.d < b.d ? -1 : 1; });
      var first = list20[0];
      return "أقدم تأخير: " + first.who + " من " + (typeof fmtDate === "function" ? fmtDate(first.d) : first.d) +
        " (" + list20.length + " حالة تأخير).";
    }

    /* ٢١) تقرير الحسابات */
    if(/(تقرير|ملخص)\s*(عن|علي)?\s*(الحسابات|حسابات)/.test(q) || /(الحسابات|حساباتي)\s*(كله|كلها|باختصار)/.test(q)){
      var accs = (state.accounts || []);
      if(!accs.length) return "مفيش حسابات مسجلة لسه.";
      var lines21 = accs.slice(0, 8).map(function(a){
        var used = (state.subscriptions || []).filter(function(x){
          return x.accountId === a.id && String(x.status||"") !== "cancelled";
        }).length;
        return "• " + (a.name || "حساب") + ": " + used + " من " + (+a.seats||0) + " مكان" +
          (a.renewalCost ? " — تجديد " + money(a.renewalCost) : "") +
          (a.end ? " — ينتهي " + (typeof fmtDate === "function" ? fmtDate(a.end) : a.end) : "");
      });
      return "الحسابات (" + accs.length + "):\n" + lines21.join("\n");
    }

    /* ١٣) «X دفع كام مرة» / «كام مرة سجلت بيع لـX» */
    if(/(كام|كم)\s*مره|كام\s*مرة/.test(q)){
      var who13 = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) who13 = c; });
      if(who13){
        var sales13 = (state.sales || []).filter(function(x){ return norm(x.customerName||"") === norm(who13.name); });
        var subs13 = (state.subscriptions || []).filter(function(x){ return x.customerId === who13.id && String(x.status||"") !== "cancelled"; });
        if(/(بيع|بعت)/.test(q))
          return who13.name + ": " + sales13.length + " بيع مسجل" +
            (sales13.length ? " بإجمالي " + money(sales13.reduce(function(a,x){ return a + (+x.amount||0); },0)) : "") + ".";
        var paidCount = sales13.filter(function(x){ return (+x.paid||0) > 0; }).length +
                        subs13.filter(function(x){ return (+x.paid||0) > 0; }).length;
        return who13.name + " دفع " + paidCount + " مرة، بإجمالي " + money(paidOf(who13)) + "، وفاضل " + money(owedOf(who13)) + ".";
      }
    }

    /* ١٤) مقارنة بين عميلين */
    if(/(قارن|مقارنه|مقارنة|الفرق بين)/.test(q)){
      var found14 = [];
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) found14.push(c); });
      if(found14.length >= 2){
        var a14 = found14[0], b14 = found14[1];
        var rows14 = [a14, b14].map(function(c){
          var billed = owedOf(c) + paidOf(c);
          return "• " + c.name + ": إجمالي " + money(billed) + " — دفع " + money(paidOf(c)) + " — فاضل " + money(owedOf(c));
        });
        var better = (owedOf(a14) + paidOf(a14)) >= (owedOf(b14) + paidOf(b14)) ? a14.name : b14.name;
        return "مقارنة:\n" + rows14.join("\n") + "\nالأحسن: " + better + ".";
      }
    }

    /* ١٥) مصاريف بند معيّن شهر بشهر */
    var cat15 = q.match(/(?:مصاريف|مصروف)\s+(?:ال)?([\u0600-\u06FF]{3,20})/);
    if(cat15 && /(الشهر ده|الشهر اللي فات|الشهر الماضي|شهر)/.test(q) &&
       !/(اكبر|أكبر|اعلي|أعلى|اكتر|أكتر)/.test(q) &&
       !/^(شهر|الشهر|ده|النهارده|النهاردة|اليوم|سنه|السنه)$/.test(norm(cat15[1]))){
      var word15 = norm(cat15[1]);
      var t15 = (typeof todayStr === "function") ? todayStr() : "";
      var curFrom15 = t15.slice(0,8) + "01";
      var prevEnd15 = (typeof addDays === "function") ? addDays(curFrom15, -1) : curFrom15;
      var prevFrom15 = prevEnd15.slice(0,8) + "01";
      function sumCat(fromD, toD){
        var tot = 0;
        (state.expenses || []).forEach(function(x){
          if(!x.date || x.date < fromD || x.date > toD) return;
          var hay = norm((x.title||"") + " " + (x.category||""));
          if(hay.indexOf(word15) >= 0) tot += (+x.amount||0);
        });
        return tot;
      }
      var curC = sumCat(curFrom15, t15), prevC = sumCat(prevFrom15, prevEnd15);
      var diffC = curC - prevC;
      return "مصاريف «" + cat15[1] + "»: " + money(prevC) + " الشهر اللي فات → " + money(curC) +
        " الشهر ده (" + (diffC >= 0 ? "زيادة " : "نقص ") + money(Math.abs(diffC)) + ").";
    }

    /* ١٦) عميلين دفعوا كل اللي عليهم */
    if(/(دفعوا|سددوا)\s*(كل)?\s*(اللي عليهم|حسابهم)/.test(q)){
      var found16 = [];
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) found16.push(c); });
      var owed16 = found16.reduce(function(a,c){ return a + owedOf(c); }, 0);
      if(found16.length && owed16 > 0){
        var f16 = finTotals();
        var paid16 = f16 && f16.month ? (+f16.month.paid||0) : 0;
        return "لو " + found16.map(function(c){ return c.name; }).join(" و") + " دفعوا: هيتحصل " +
          money(owed16) + "، ويبقى إجمالي المتحصّل " + money(paid16 + owed16) + " بدل " + money(paid16) + ".";
      }
    }

    /* ١٧) منصة جديدة: تكلفة وسعر */
    if(/(منصه جديده|منصة جديدة|منصه جديد|منصة جديد)/.test(q) && /\d/.test(q)){
      var nums17 = (q.match(/\d{2,6}/g) || []).map(function(x){ return parseInt(x, 10); });
      if(nums17.length >= 2){
        var cost17 = Math.min(nums17[0], nums17[1]);
        var price17 = Math.max(nums17[0], nums17[1]);
        return "منصة جديدة: سعر " + money(price17) + " وتكلفة " + money(cost17) +
          " = مكسب " + money(price17 - cost17) + " للعميل في الشهر (" +
          (price17 ? Math.round((price17-cost17)/price17*100) : 0) + "% هامش).";
      }
    }

    /* ٠أ) أحسن/أسوأ شهر */
    if(/(احسن شهر|أحسن شهر|احلي شهر|أسوأ شهر|اسوأ شهر|اوحش شهر|أوحش شهر)/.test(q)){
      var byMonth = {};
      var monthsSeen = {};
      (state.sales || []).forEach(function(x){ if(x.date) monthsSeen[String(x.date).slice(0,7)] = 1; });
      (state.subscriptions || []).forEach(function(x){ if(x.start) monthsSeen[String(x.start).slice(0,7)] = 1; });
      Object.keys(monthsSeen).forEach(function(m){
        if(typeof financeTotals !== "function") return;
        try{
          var from = m + "-01";
          var to = m + "-31";
          var f = financeTotals({ from:from, to:to, label:m });
          byMonth[m] = +f.sales || 0;
        }catch(e){}
      });
      var keys = Object.keys(byMonth);
      if(!keys.length) return "مفيش مبيعات مسجلة لسه عشان أقارن الشهور.";
      keys.sort(function(a,b){ return byMonth[b] - byMonth[a]; });
      var best = /(احسن|أحسن|احلي)/.test(q);
      var k = best ? keys[0] : keys[keys.length-1];
      return (best ? "أحسن شهر: " : "أضعف شهر: ") + k + " بمبيعات " + money(byMonth[k]) +
        (keys.length > 1 ? "\n(المقارنة بين " + keys.length + " شهور مسجلة)" : "");
    }

    /* ٠ب) عميل بيشتكي — نصيحة عملية */
    if(/(بيشتكي|زعلان|متضايق|شاكي|شكوى|مش راضي)/.test(q)){
      var who = "";
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) who = c.name; });
      return "ردك على الشكوى: اسمع للآخر من غير ما تدافع، واعتذر عن الإزعاج مش عن الحق." +
        (who ? "\nلو " + who + " عنده باقي فلوس، متخلطش الشكوى بالتحصيل في نفس المكالمة." : "") +
        "\nوبعدها حل واحد محدد بميعاد: «هعمل كذا النهاردة وهكلمك بكره» — والالتزام أهم من الاعتذار.";
    }

    /* ٠ج) رفع سعر منصة: مين هيتأثر وكام الفرق */
    if(/(رفعت|ازود|أزود|زياده|زيادة)\s*(سعر)?/.test(q) && /%|بالميه|بالمية|جنيه/.test(q)){
      var platQ = "";
      try{ platQ = (typeof aiMatchService === "function") ? aiMatchService(q) : ""; }catch(e){}
      var pctM = q.match(/(\d{1,3})\s*(%|بالميه|بالمية)/);
      var addM = q.match(/(\d{2,5})\s*جنيه/);
      var affected = [], delta = 0;
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var pn = (typeof subPlatformName === "function") ? subPlatformName(x) : (x.platformName||"");
        if(platQ && norm(pn).indexOf(norm(platQ)) < 0) return;
        var price = +x.price||0;
        var inc = pctM ? Math.round(price * parseInt(pctM[1],10) / 100) : (addM ? parseInt(addM[1],10) : 0);
        if(inc > 0){ delta += inc; affected.push({ pn:pn, price:price, inc:inc }); }
      });
      if(!affected.length && platQ){
        /* مفيش اشتراك على المنصة دي — بنحسب على كل الشغال ونقولها صريح */
        var allAff = [], allDelta = 0;
        (state.subscriptions || []).forEach(function(x){
          if(String(x.status||"") === "cancelled") return;
          var pr = +x.price||0;
          var inc2 = pctM ? Math.round(pr * parseInt(pctM[1],10) / 100) : (addM ? parseInt(addM[1],10) : 0);
          if(inc2 > 0){ allDelta += inc2; allAff.push({ pn:(typeof subPlatformName === "function" ? subPlatformName(x) : ""), price:pr, inc:inc2 }); }
        });
        if(!allAff.length) return "مفيش اشتراكات شغالة عندك دلوقتي عشان أحسب عليها.";
        return "مفيش اشتراكات شغالة على " + platQ + " دلوقتي، فمفيش حد هيتأثر منها." +
          "\nعلى الاشتراكات الشغالة (" + allAff.length + "): الدخل يزيد " + money(allDelta) + " في الشهر — " +
          allAff.slice(0,4).map(function(x){ return x.pn + ": " + money(x.price) + " → " + money(x.price + x.inc); }).join("، ") + ".";
      }
      return "لو رفعت السعر" + (platQ ? " على " + platQ : "") + ": " +
        affected.length + " اشتراك هيتأثر، والدخل يزيد " + money(delta) + " في الشهر.\n" +
        affected.slice(0,6).map(function(x){
          return "• " + x.pn + ": " + money(x.price) + " → " + money(x.price + x.inc);
        }).join("\n") + "\nابدأ بالجداد، والقدامى بإشعار قبلها بأسبوع.";
    }

    /* ٠د) لو عميل ساب الخدمة: الدخل ينقص كام */
    if(/(ساب|سيب|مشى|وقف|الغي|ألغي|الغى)/.test(q) && /(الخدمة|الاشتراك|الشغل|الدخل)/.test(q)){
      var whoC = null;
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) whoC = c; });
      if(whoC){
        var monthly = 0;
        (state.subscriptions || []).forEach(function(x){
          if(x.customerId === whoC.id && String(x.status||"") !== "cancelled") monthly += (+x.price||0);
        });
        if(!monthly){
          (state.sales || []).forEach(function(x){
            if(norm(x.customerName||"") === norm(whoC.name)) monthly += (+x.amount||0);
          });
        }
        return "لو " + whoC.name + " ساب: الدخل الشهري ينقص " + money(monthly) +
          "، والسنوي " + money(monthly * 12) + ".";
      }
    }

    /* ٠هـ) «محتاج X، هل دخلي يكفي» */
    if(/(محتاج|مصاريفي|عايز)\s*(\d{2,6})/.test(q) && /(يكفي|كفايه|كفاية|هل)/.test(q)){
      var need = parseInt((q.match(/(\d{2,6})(?!\d)/)||[])[1], 10);
      var f3 = finTotals();
      if(f3 && f3.month && need){
        var profit3 = +f3.month.profit||0, paid3 = +f3.month.paid||0;
        var canFromProfit = profit3 >= need;
        return "محتاج " + money(need) + "، والربح الشهر ده " + money(profit3) +
          " والمتحصّل " + money(paid3) + ".\n" +
          (canFromProfit ? "الربح يكفي ✅" : "الربح مش كافي — الفرق " + money(need - profit3) +
            (paid3 >= need ? "، بس لو حصّلت اللي عند العملاء تكفي." : "، ولازم تحصّل " + money(Math.max(0, need - paid3)) + " من العملاء."));
      }
    }

    /* ٠و) رسائل تذكير لكل اللي عليهم فلوس */
    if(/(رسالة|رساله|اكتبلي|اكتب لي)/.test(q) && /(تذكير|تفكير|فكره|فكرة|تحصيل)/.test(q) && /(عليهم|مدفعوش|فلوس)/.test(q)){
      var owedL = [];
      customers().forEach(function(c){
        var ow = owedOf(c);
        if(ow > 0) owedL.push({ name:c.name, owed:ow });
      });
      if(!owedL.length) return "مفيش حد عليه فلوس — مفيش رسائل مطلوبة ✅";
      owedL.sort(function(a,b){ return b.owed - a.owed; });
      return "جاهزة للنسخ — " + owedL.length + " رسالة:\n" + owedL.slice(0,6).map(function(x){
        return "• " + x.name + ": «مساء الخير " + x.name + " 👋 تذكير بسيط إن فاضل " + money(x.owed) +
          ". لو تحب نظبطها على أول الشهر قولي وأنا أظبطها معاك.»";
      }).join("\n");
    }

    /* ١) «لو ملت الأماكن الفاضية بعملاء بـ X» — توقّع دخل */
    if(/(مليت|ملت|ملات|املا|أملا|ملأ|املأ)/.test(q) && /(مكان|اماكن|أماكن|فاضي)/.test(q) && /\d/.test(q)){
      var price = parseInt((q.match(/(\d{2,6})(?!\d)/) || [])[0], 10);
      var free = 0;
      (state.accounts || []).forEach(function(a){
        var seats = +(a.seats||0);
        if(!seats) return;
        var used = (state.subscriptions || []).filter(function(x){
          return x.accountId === a.id && String(x.status||"") !== "cancelled";
        }).length;
        if(seats > used) free += (seats - used);
      });
      if(free && price){
        var f0 = finTotals();
        var cur = f0 && f0.month ? (+f0.month.sales||0) : 0;
        return "عندك " + free + " مكان فاضي. لو مليتهم بـ " + money(price) + " للواحد: دخل زيادة " +
          money(free * price) + " في الشهر، ويبقى إجمالي المبيعات " + money(cur + free*price) + " بدل " + money(cur) + ".";
      }
      return "مفيش أماكن فاضية مسجلة دلوقتي.";
    }

    /* ٢) «لو خالد دفع كل اللي عليه» — تحصيل متوقّع */
    if(/(لو)\s+\S+\s+دفع\s+(كل|اللي عليه)/.test(q) || (/دفع كل اللي عليه/.test(q))){
      var f1 = finTotals();
      if(f1 && f1.month){
        var paid1 = +f1.month.paid||0, owed1 = +f1.month.owed||0;
        return "لو اتحصّل كل اللي على العملاء: المتحصّل يبقى " + money(paid1 + owed1) +
          " بدل " + money(paid1) + "، ومفيش باقي على حد.";
      }
    }

    /* ٣) مقارنة المصاريف بالشهر اللي فات */
    if(/(المصاريف|مصاريفي|صرفت)/.test(q) && /(زادت|قلت|اكتر|أكتر|اقل|أقل|مقارنة|قارن|الشهر اللي فات|الشهر الماضي)/.test(q)){
      try{
        var t3 = (typeof todayStr === "function") ? todayStr() : "";
        var curFrom = t3.slice(0,8) + "01";
        var prevEnd = (typeof addDays === "function") ? addDays(curFrom, -1) : curFrom;
        var prevFrom = prevEnd.slice(0,8) + "01";
        if(typeof financeTotals === "function"){
          var fPrev = financeTotals({ from:prevFrom, to:prevEnd, label:"الشهر اللي فات" });
          var fCur = financeTotals({ from:curFrom, to:t3, label:"الشهر ده" });
          var d = (+fCur.expTotal||0) - (+fPrev.expTotal||0);
          return "المصاريف: " + money(fPrev.expTotal) + " الشهر اللي فات → " + money(fCur.expTotal) +
            " الشهر ده (" + (d >= 0 ? "زيادة " : "نقص ") + money(Math.abs(d)) + ").";
        }
      }catch(e){}
    }

    /* ٤) سؤال + أمر في رسالة واحدة: «كام مبيعاتي وكمان سجل مصروف ٧٠ نت» */
    var bothM = q.match(/(?:سجل|سجللي|ضيف|اضف)\s*(?:مصروف)?\s*(\d{1,6})\s*([\u0600-\u06FF]{2,20})?/);
    if(bothM && /(كام|قد ايه|قدايه)/.test(q)){
      var amt = parseInt(bothM[1], 10);
      var ttl = (bothM[2] || "مصروف").replace(/^(و|كمان)$/, "");
      var canon = "";
      try{ canon = (typeof aiMatchService === "function") ? aiMatchService(ttl) : ""; }catch(e){}
      emit({ type:"add_expense", title: canon || ttl || "مصروف", amount: amt });
      var f2 = finTotals();
      var salesTxt = "";
      if(f2 && f2.month) salesTxt = "مبيعات الشهر ده " + money(f2.month.sales) + "، اتحصل منها " + money(f2.month.paid) + ".";
      return (salesTxt ? salesTxt + "\n" : "") + "وجهزت مصروف «" + (canon || ttl || "مصروف") + "» " + money(amt) + " — أكد البطاقة.";
    }


    if(!/(مش دافع|مدفعش|لسه مدفع|مش دفع|معندوش اشتراك|مفيش عنده اشتراك|من غير اشتراك|مش مشترك|اغلي عميل|أغلى عميل|اعلي عميل|أعلى عميل|اكبر عميل|أكبر عميل|مين دفع|اللي دفع)/.test(q)) return "";
    if(/(ضيف|اضف|أضف|سجل|سجللي|منصه|منصة|سعر|بكام)/.test(q)) return "";
    var pm = q.match(/دفع\s*(\d{1,6})(?!\d)/);
    if(pm && /مين/.test(q)){
      var want = parseInt(pm[1], 10);
      var hits = customers().filter(function(c){ return Math.abs(paidOf(c) - want) < 1; });
      if(hits.length) return "اللي دفع " + money(want) + ": " + hits.map(function(c){ return c.name; }).join("، ") + ".";
      return "مفيش عميل دفع " + money(want) + " بالظبط.";
    }
    if(/(اغلي|أغلى|اعلي|أعلى|اكبر|أكبر)\s*عميل/.test(q)){
      var best = null;
      customers().forEach(function(c){
        var v = owedOf(c) + paidOf(c);
        if(!best || v > best.v) best = { c:c, v:v };
      });
      if(best) return "أغلى عميل عندك: " + best.c.name + " بإجمالي " + money(best.v) +
        "، وفاضل عليه " + money(owedOf(best.c)) + ".";
      return "مفيش عملاء لسه.";
    }
    if(/(معندوش اشتراك|مفيش عنده اشتراك|من غير اشتراك|مش مشترك)/.test(q)){
      var noSub = customers().filter(function(c){
        return !(state.subscriptions || []).some(function(x){
          return x.customerId === c.id && String(x.status||"") !== "cancelled";
        });
      });
      if(!noSub.length) return "كل العملاء عندهم اشتراكات ✅";
      return "من غير اشتراك (" + noSub.length + "):\n" + noSub.map(function(c){
        var ow = owedOf(c);
        return "• " + c.name + (ow > 0 ? " — عليه " + money(ow) + " من مبيعات" : "");
      }).join("\n");
    }
    if(/(مش دافع|مدفعش|لسه مدفع|مش دفع|مش دافعين)/.test(q)){
      var partial = [], nonePaid = [];
      customers().forEach(function(c){
        var ow = owedOf(c), pd = paidOf(c);
        if(ow <= 0) return;
        if(pd <= 0) nonePaid.push({ name:c.name, owed:ow });
        else partial.push({ name:c.name, owed:ow, paid:pd });
      });
      if(/خالص|تماما|ابدا/.test(q)){
        if(!nonePaid.length) return "مفيش حد مش دافع خالص — كل اللي عليهم فلوس دفعوا جزء.";
        return "مش دافع خالص (" + nonePaid.length + "):\n" +
          nonePaid.map(function(x){ return "• " + x.name + " — " + money(x.owed); }).join("\n");
      }
      var out = [];
      if(partial.length) out.push("دفعوا جزء (" + partial.length + "):\n" + partial.map(function(x){
        return "• " + x.name + " — فاضل " + money(x.owed) + " (دفع " + money(x.paid) + ")";
      }).join("\n"));
      if(nonePaid.length) out.push("مش دفعوا خالص (" + nonePaid.length + "):\n" + nonePaid.map(function(x){
        return "• " + x.name + " — " + money(x.owed);
      }).join("\n"));
      return out.length ? out.join("\n") : "مفيش حد عليه باقي ✅";
    }
    return "";
  }
  /* بعض الصيغ اليومية بتفهم غلط: بنصلح النص ونبعته للمسار اللي بيعرف يعمل البطاقة،
     وبنسيب فقاعة المستخدم بنصه الأصلي زي ما كتبه. */
  function rewriteForCard(t){
    var n = norm(t).replace(/\s+/g, " ").trim();
    /* «ضيف عميل اسمه هدى ورقمها ٠١٢...» = «ضيف عميل هدى 012...» */
    var pm68 = n.match(/^(?:ضيف|ضيفلي|اضف|أضف|اضيف|سجل)\s*(?:لي\s*)?عميل\s*(?:اسمه|اسمها|باسم|اسم)\s+(.{2,40})$/);
    if(pm68){
      var rest = pm68[1];
      var ph = rest.match(/(?:و)?\s*(?:رقمه|رقمها|موبايله|موبايلها|تليفونه|تليفونها|واتسابه|واتسابها|الرقم)\s*(\d{5,15})/);
      var nm = rest.split(/\s*(?:و)?\s*(?:رقمه|رقمها|موبايله|موبايلها|تليفونه|تليفونها|واتسابه|واتسابها|الرقم)\s*\d/)[0].trim();
      nm = nm.replace(/\s+/g, " ").trim();
      if(nm) return "عميل جديد اسمه " + nm + (ph ? " " + ph[1] : "");
    }
    /* «خالد دفع كل اللي عليه» = دفعة بالمبلغ الباقي */
    var fm68 = n.match(/^(.{2,25}?)\s*دفع\s*كل\s*(?:اللي|اللى|الـ)?\s*عليه/);
    if(fm68){
      var cf68 = null;
      customers().forEach(function(c){ if(norm(c.name) === fm68[1].trim() || norm(c.name).indexOf(fm68[1].trim()) === 0) cf68 = c; });
      if(cf68){
        var owf = owedOf(cf68);
        if(owf > 0) return cf68.name + " دفع " + owf;
      }
    }
    /* أكتر من مصروف في رسالة واحدة = بطاقة لكل واحد */
    var expItems = [];
    var expVerb = /(صرفت|مصروف|صرف|دفعت)/.test(n) && !/(هيجيب|هيجيبوا|دخل|ايراد|إيراد|ربح)/.test(n);
    (expVerb ? n.split(/\s+و/) : []).forEach(function(seg){
      seg = seg.trim();
      if(!seg) return;
      if(/دفع(?!ت)/.test(seg) && !/صرفت|مصروف|صرف/.test(seg)) return;  /* دفعة داخل مش مصروف */
      var mm = seg.match(/(\d{1,6})\s+([^\d]{2,15}?)(?=\s|$)/);
      if(mm && !/دفع|دفعة/.test(mm[2])) expItems.push("صرفت " + mm[1] + " " + mm[2].trim());
    });
    if(expItems.length >= 2) return expItems.join(" و");
    /* «سجل مصروف ٨٠ نت وخالد دفع ١٠٠» = سجّل المصروف الأول */
    var xm68 = n.match(/(?:^|\s)(?:مصروف|صرفت|صرف)\s*(\d{1,6})\s+([^\d]{2,20}?)(?=\s+و|\s*$)/);
    if(xm68 && /دفع\s*\d/.test(n) && !/^\s*(?:دفعت|صرفت)/.test(n))
      return "صرفت " + xm68[1] + " " + xm68[2].trim();
    /* «مش عايز أسجل حاجة، عايز أعرف بس كام مبيعات النهاردة» = اسأل الجزء التاني بس */
    if(/(مش|لا)\s*(عايز|عاوز|محتاج)\s*(اسجل|أسجل|اسجلها)/.test(n)){
      var tail68 = n.replace(/(مش|لا)\s*(عايز|عاوز|محتاج)\s*(اسجل|أسجل|اسجلها)\s*(حاجه|حاجة)?/g, " ")
        .replace(/\s+/g, " ").trim();
      if(tail68 && /(كام|قد ايه|قدايه|يعني)/.test(tail68)) return tail68;
    }
    /* «ياسمين اشتركت في سبوتيفاي شهر بـ ١٢٠» = اشتراك جديد */
    var sm68 = n.match(/^(.{2,20}?)\s*(?:اشتركت|اشترك|شترك|مشترك)\s*(?:في|ف|علي|على)?\s*(.{2,20}?)\s*(شهرين|شهر|سنه|سنة|سنتين|3 شهور|٣ شهور)?\s*(?:بـ|ب)?\s*(\d{1,6})\s*(?:جنيه|جنية)?$/);
    if(sm68){
      var pn68 = sm68[1].trim().replace(/^(و|يا)\s+/, "");
      var pl68 = sm68[2].trim();
      if(pn68 && pl68 && pl68 !== pn68)
        return "سجل اشتراك ل" + pn68 + " " + pl68 + " " + (sm68[3] || "شهر") + " بـ " + sm68[4];
    }
    /* «بعت لسارة نتفلكس ٤٠٠ وخدت منها ١٥٠» = بيع بدفعة */
    var bs68 = n.match(/^(?:بعت|بعتلي|بعتلها|عملت بيع)\s*(?:ل|لـ)?\s*([\u0600-\u06FF]{2,15})\s+(.{2,20}?)\s*(\d{1,6})(?:\s*جنيه)?(?:.*?(?:خدت|استلمت|دفع|دفعت)\s*(?:منها|منه|منهم)?\s*(\d{1,6}))?/);
    if(bs68 && bs68[4]){
      var cbs = null;
      customers().forEach(function(c){ if(norm(c.name) === norm(bs68[1])) cbs = c; });
      if(cbs) return "سجل بيع " + bs68[3] + " ل" + cbs.name + " " + bs68[2].trim() + " دفع " + bs68[4];
    }
    /* «دفع ١٥٠» لوحده: ناخد آخر عميل اتكلمنا عنه */
    var nm68 = n.match(/^(?:دفع|دفعت|سدد|استلمت)\s*(\d{1,6})\s*(?:جنيه|جنية)?$/);
    if(nm68 && typeof chatMessages !== "undefined" && chatMessages){
      var lastC68 = null;
      for(var mi = chatMessages.length - 1; mi >= 0 && !lastC68; mi--){
        var mt = String((chatMessages[mi] && chatMessages[mi].text) || "");
        if(!mt) continue;
        var mn = norm(mt);
        customers().forEach(function(c){
          if(!lastC68 && mn.indexOf(norm(c.name)) >= 0) lastC68 = c;
        });
      }
      if(lastC68) return lastC68.name + " دفع " + nm68[1];
    }
    /* «اشتريت نت بـ ١٢٠» = مصروف */
    var bm = n.match(/^(?:اشتريت|شريت|جبت)\s+(.{2,30}?)\s*(?:بـ|ب|بـ\s*)?\s*(\d{1,6})\s*(?:جنيه|جنية)?$/);
    if(bm && !/(عميل|اشتراك|باقة)/.test(n))
      return "صرفت " + bm[2] + " " + bm[1];
    return null;
  }
  /* بعد أي بطاقة: لو الرسالة فيها سؤال (كاش/ربح/أعداد)، نضيف سطر محسوب */
  function afterChain(text, beforeLen){
    try{
      var made = chatMessages.slice(beforeLen).some(function(m){ return m && m.action; });
      if(!made) return;
        var nt = norm(text);
        if((/(الكاش|في ايدي|في إيدي|فاضل)/.test(nt) && /(ربحت|مكسب|صافي|ربح)/.test(nt)) ||
           (/كام عميل|عدد العملاء|كام اشتراك/.test(nt) && /(مصروف|صرفت|دفع)/.test(nt))){
          var paid0 = 0, exp0 = 0;
          (state.sales || []).forEach(function(x){ paid0 += (+x.paid||0); });
          (state.subscriptions || []).forEach(function(x){ if(String(x.status||"")!=="cancelled") paid0 += (+x.paid||0); });
          (state.expenses || []).forEach(function(x){ exp0 += (+x.amount||0); });
          var addExp = 0, addInc = 0;
          (nt.match(/\d{1,6}/g) || []).forEach(function(v){
            var idx = nt.indexOf(v);
            var pre = nt.slice(Math.max(0, idx - 12), idx);
            if(/دفع\s*$/.test(pre)) addInc += parseInt(v, 10);
            else if(/صرفت|مصروف|مواصلات|نت|اكل|أكل|بقاله|كهربا|صرف/.test(pre)) addExp += parseInt(v, 10);
          });
          var cashAfter = paid0 + addInc - exp0 - addExp;
          var extraTxt = "بعد ما تسجل الحركات دي: الكاش يبقى " + money(cashAfter) +
               " (داخل " + money(addInc) + " − مصاريف " + money(addExp) + ")، " +
               "وصافي النهاردة " + money((addInc - addExp)) + " قبل تكاليف الحسابات.";
          if(/كام عميل|عدد العملاء/.test(nt)) extraTxt += "\nعندك " + customers().length + " عميل.";
          if(/كام اشتراك|عدد الاشتراكات/.test(nt)){
            var act = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; }).length;
            extraTxt += " و" + act + " اشتراك شغال.";
          }
          if(addInc > 0) extraTxt += "\nالدفعة (" + money(addInc) + ") لسه محتاجة بطاقة — قولي على إيه وأنا أسجلها.";
          chatMessages.push({ who:"bot", source:"local", text: extraTxt });
          if(typeof renderChatMessages === "function") renderChatMessages();
        }
    }catch(e){}
  }
  window.sendChat = function(text){
    try{
      var rw = rewriteForCard(text);
      if(rw){
        /* بنبعت النص المصلَّح للمسار، وبعد ما يرد بنرجّع فقاعة المستخدم لنصه الأصلي */
        var beforeLen = chatMessages.length;
        var extraArgs = Array.prototype.slice.call(arguments, 1);
        var res = chain.apply(this, [rw].concat(extraArgs));
        for(var di = beforeLen; di < chatMessages.length; di++){
          if(chatMessages[di] && chatMessages[di].who === "user" && chatMessages[di].text === rw){
            chatMessages[di].text = String(text || ""); break;
          }
        }
        /* دفعة جوّه رسالة فيها مصاريف: بطاقة دفعة لوحدها */
        try{
          var ntP = norm(text);
          if(/(صرفت|مصروف)/.test(ntP) && /دفع(?!ت)\s*\d/.test(ntP)){
            var pmC = ntP.match(/([\u0600-\u06FF]{2,15})\s+دفع(?!ت)\s*(\d{1,6})/);
            var platC = "";
            ["نتفلكس","netflix","شاهد","سبوتيفاي","spotify","يوتيوب","youtube"].forEach(function(k){
              if(!platC && ntP.indexOf(k) >= 0) platC = k;
            });
            if(pmC){
              var cPay = null;
              var nmPay = norm(pmC[1]).replace(/^و/, "").trim();
              customers().forEach(function(c){ if(norm(c.name) === nmPay || norm(c.name).indexOf(nmPay) === 0) cPay = c; });
              var amtP = parseInt(pmC[2], 10);
              if(cPay && amtP > 0){
                var sPay = (state.subscriptions || []).filter(function(x){
                  if(x.customerId !== cPay.id) return false;
                  if(String(x.status||"") === "cancelled") return false;
                  return ((+x.price||0) - (+x.paid||0)) > 0;
                })[0];
                if(sPay){
                  var beforeLeft = Math.max(0, (+sPay.price||0) - (+sPay.paid||0));
                  var applied = Math.min(amtP, beforeLeft);
                  var actP = { type:"record_payment", subId:sPay.id, amount:amtP, customerName:cPay.name,
                    prevPrice:(+sPay.price||0), prevPaid:(+sPay.paid||0), prevStatus:(sPay.status||"active") };
                  chatMessages.push({ who:"bot", source:"local",
                    text:"أسجّل دفعة؟\nالعميل: " + cPay.name + "\nالمبلغ: " + money(amtP) +
                      "\nالباقي قبل: " + money(beforeLeft) + " — وبعد: " + money(beforeLeft - applied),
                    action:actP, rawAction:actP,
                    actionId:(typeof uid === "function") ? uid() : String(Date.now()),
                    actionState:"pending", confirmLabel:"سجل الدفعة" });
                  if(typeof renderChatMessages === "function") renderChatMessages();
                }
              }
            }
          }
        }catch(e){}
        afterChain(text, beforeLen);
        if(typeof renderChatMessages === "function") renderChatMessages();
        return res;
      }
    }catch(e){}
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
    var beforeLen2 = chatMessages.length;
    var res2 = chain.apply(this, arguments);
    afterChain(text, beforeLen2);
    return res2;
  };
})();

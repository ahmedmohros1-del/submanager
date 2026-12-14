/* ردود الجهاز لأسئلة يومية اتأكد إنها بتغلط (قائمة أحمد التانية):
   تحية/شكر أطول، عميل مش موجود في سؤال انتهاء، النفي في سؤال الانتهاء،
   ونسبة التحصيل + بند مصروف بالاسم. بيحمل قبل app49 فبيبقى احتياطي
   بعد الموديل، والتحيات بتتجاوب محلياً زي الأصل. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app67) return;
  window.__app67 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  /* ذاكرة آخر قائمة في الشات (عناصرها وعدد اللي اتقال منها) */
  var listState = null;
  var comboActions = [];
  window.__smListState = function(){ return listState; };
  function norm(t){
    try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }
    catch(e){ return String(t||""); }
  }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function fmt(d){ try{ return (typeof window.fmtDate === "function") ? window.fmtDate(d) : d; }catch(e){ return d; } }
  function fuzzy(t){
    try{ return norm(t).replace(/(.)\1+/g, "$1"); }catch(e){ return String(t||""); }
  }
  /* أرقام بالكلام المصري → أرقام: «خمسمية» 500، «مية وخمسين» 150، «الف وخمسمية» 1500 */
  var NUMW = {
    "صفر":0,"واحد":1,"واحده":1,"اتنين":2,"اثنين":2,"تلاته":3,"ثلاثه":3,"اربعه":4,"أربعه":4,
    "خمسه":5,"سته":6,"سبعه":7,"تمانيه":8,"تمانية":8,"تسعه":9,"عشره":10,
    "عشرين":20,"تلاتين":30,"ثلاثين":30,"اربعين":40,"أربعين":40,"خمسين":50,"ستين":60,
    "سبعين":70,"تمانين":80,"تسعين":90,
    "ميه":100,"مية":100,"مائه":100,"مائة":100,"ميتين":200,"مئتين":200,
    "تلتميه":300,"تلتمية":300,"ثلاثميه":300,"ثلاثمية":300,"ربعميه":400,"ربعمية":400,
    "خمسميه":500,"خمسمية":500,"خمسمائه":500,"خمسمائة":500,
    "ستميه":600,"ستميه":600,"ستمائة":600,"سبعميه":700,"سبعمية":700,
    "تمنميه":800,"تمنمية":800,"تسعميه":900,"تسعمية":900,
    "الف":1000,"ألف":1000,"الفين":2000,"ألفين":2000,"مليون":1000000
  };
  function expandNums(t){
    try{
      var toks = String(t||"").split(/\s+/);
      var out = [], i = 0;
      while(i < toks.length){
        var w = toks[i].replace(/^و/, "");
        if(NUMW[w] == null && /^ب/.test(w) && NUMW[w.slice(1)] != null) w = w.slice(1);
        if(NUMW[w] != null && NUMW[w] > 2){
          var val = NUMW[w];
          var j = i + 1;
          while(j < toks.length && /^و/.test(toks[j])){
            var nw = toks[j].replace(/^و/, "");
            if(NUMW[nw] != null && NUMW[nw] < val){ val += NUMW[nw]; j++; }
            else break;
          }
          out.push(String(val));
          i = j;
        } else { out.push(toks[i]); i++; }
      }
      return out.join(" ");
    }catch(e){ return t; }
  }
  function customers(){ return (typeof state !== "undefined" && state && state.customers) ? state.customers : []; }
  function answer(text){
    var q = expandNums(norm(text).replace(/\s+/g," ").trim());
    if(!q) return "";
    /* ١ب١) أسئلة عن عميل بالوصف */
    (function(){
      /* قائمة العملاء اللي عليهم باقي / مش دافعين / من غير اشتراك / أغلى عميل */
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
      function billedOf(c){ return owedOf(c) + paidOf(c); }
      if(!/(مين|قوليلي|اسمه|أسماء|اسماء|هما)/.test(q)) return "";

      /* «العميل اللي دفع ٣٠٠ مين» */
      var pm = q.match(/دفع\s*(\d{1,6})(?!\d)/);
      if(pm && /مين/.test(q)){
        var want = parseInt(pm[1], 10);
        var hitsP = (customers() || []).filter(function(c){ return Math.abs(paidOf(c) - want) < 1; });
        if(hitsP.length) return "اللي دفع " + money(want) + ": " + hitsP.map(function(c){ return c.name; }).join("، ") + ".";
        return "مفيش عميل دفع " + money(want) + " بالظبط.";
      }

      /* «أغلى عميل عندي» */
      if(/(اغلي|أغلى|اعلى|أعلى|اكبر|أكبر)\s*عميل/.test(q)){
        var best = null;
        (customers() || []).forEach(function(c){
          var v = billedOf(c);
          if(!best || v > best.v) best = { c:c, v:v };
        });
        if(best) return "أغلى عميل عندك: " + best.c.name + " بإجمالي " + money(best.v) +
          "، وفاضل عليه " + money(owedOf(best.c)) + ".";
        return "مفيش عملاء لسه.";
      }

      /* «اللي معندوش اشتراك» */
      if(/(معندوش اشتراك|مفيش عنده اشتراك|من غير اشتراك|مش مشترك)/.test(q)){
        var noSub = (customers() || []).filter(function(c){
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

      /* «اللي اشتراكه شغال بس مش دافع كامل» / «اللي مش دافع خالص» */
      if(/(مش دافع|مدفعش|لسه مدفع|مش دفع|مش دافع كامل|مش دافعين)/.test(q)){
        var partial = [], nonePaid = [];
        (customers() || []).forEach(function(c){
          var ow = owedOf(c), pd = paidOf(c);
          if(ow <= 0) return;
          if(pd <= 0) nonePaid.push({ name:c.name, owed:ow });
          else partial.push({ name:c.name, owed:ow, paid:pd });
        });
        if(/خالص|تماماً|ابدا|أبدا/.test(q)){
          if(!nonePaid.length) return "مفيش حد مش دافع خالص — كل اللي عليهم فلوس دفعوا جزء.";
          return "مش دافع خالص (" + nonePaid.length + "):\n" +
            nonePaid.map(function(x){ return "• " + x.name + " — " + money(x.owed); }).join("\n");
        }
        var outP = [];
        if(partial.length) outP.push("دفعوا جزء (" + partial.length + "):\n" + partial.map(function(x){
          return "• " + x.name + " — فاضل " + money(x.owed) + " (دفع " + money(x.paid) + ")";
        }).join("\n"));
        if(nonePaid.length) outP.push("مش دفعوا خالص (" + nonePaid.length + "):\n" + nonePaid.map(function(x){
          return "• " + x.name + " — " + money(x.owed);
        }).join("\n"));
        return outP.length ? outP.join("\n") : "مفيش حد عليه باقي ✅";
      }
      return "";
    })();


    /* ١) تحية أو شكر أو تأكيد قصير */
    if(/^(السلام عليكم|سلام عليكم|وعليكم السلام|صباح الخير|مساء الخير|اهلا|أهلا|هاي|هلا)(\s|$)/.test(q) ||
       /^(السلام عليكم ورحمه الله وبركاته|السلام عليكم ورحمة الله وبركاته)$/.test(q))
      return "وعليكم السلام ورحمة الله وبركاته يا أحمد 🙌 تحب أعمل إيه؟";
    /* «تمام» لوحدها بس — «تمام سجّل الدفعة» أمر مش تأكيد */
    if(/^(تمام|ماشي|اوك|أوك|أوكي|اوكي|حاضر|خلاص|تم)\s*[.!✅]*$/.test(q))
      return "تمام ✅ لو محتاج حاجة أنا هنا.";
    if(/^(شكرا|شكراً|متشكر|تسلم|ربنا يكرمك)(\s|$)/.test(q) && q.split(" ").length <= 3)
      return "العفو يا أحمد 🙌";

    /* ١ل) متابعة دفع: «وكمان ١٠٠» بعد بطاقة دفع */
    var contM = q.match(/^(?:و\s*)?(?:كمان|وكمان|وزياده|وكذا|و)\s*(\d{1,6})(?!\d)\s*$/);
    if(contM){
      var lastPay = null;
      for(var ci = chatMessages.length - 1; ci >= 0; ci--){
        var cm = chatMessages[ci];
        if(cm && cm.action && cm.action.type === "record_payment"){ lastPay = cm.action; break; }
      }
      if(lastPay){
        comboActions = [{ type:"record_payment", customer:lastPay.customerName || lastPay.customer,
          platform:lastPay.platformName || lastPay.platform, amount:parseInt(contM[1], 10) }];
        return "تمام، هسجل كمان " + money(parseInt(contM[1], 10)) + " على " +
          (lastPay.platformName || lastPay.platform || "نفس الاشتراك") + " لـ" +
          (lastPay.customerName || lastPay.customer || "العميل") + ".\nأكد تحت وأنا أسجلها.";
      }
    }

    /* ١م) عميل عنده مبيعات ومفيش اشتراكات: «محمود بيخلص امتي» */
    if(/(هيخلص|بيخلص|هتخلص|ينتهي|تنتهي|امتي|امتى)/.test(q) && /(اشتراك|اشتراكات)/.test(q) === false){
      var custN = null;
      (customers() || []).some(function(c){ if(q.indexOf(norm(c.name)) >= 0){ custN = c; return true; } return false; });
      if(custN){
        var subsN = (state.subscriptions || []).filter(function(x){
          return x.customerId === custN.id && String(x.status||"") !== "cancelled";
        });
        if(!subsN.length){
          var salesN = (state.sales || []).filter(function(x){
            return norm(x.customerName || "") === norm(custN.name);
          });
          var owedN = salesN.reduce(function(a,x){ return a + Math.max(0, (+x.amount||0) - (+x.paid||0)); }, 0);
          if(salesN.length)
            return custN.name + " معندوش اشتراكات، عنده " + salesN.length + " بيع بس" +
              (owedN > 0 ? "، وفاضل عليه " + money(owedN) + " من مبيعات." : " ودفعهم كله ✅") +
              "\nلو عايز تعملّه اشتراك قولي المنصة والسعر.";
        }
      }
    }

    /* ١ن) متابعة عدد: «ولو ضفت واحد جديد يبقوا كام» */
    if(/(لو|ولو)\s*(ضفت|زودت|اضفت|أضفت)\s*(واحد|عميل|عميلين|اتنين)/.test(q) && /(يبقوا|هيبقوا|يبقى|كام)/.test(q)){
      var cntNow = customers().length;
      return "عندك " + cntNow + " عميل دلوقتي، ولو ضفت واحد يبقوا " + (cntNow + 1) + ".";
    }

    /* ١س) «لو كل واحد دفع نص اللي عليه» — توقّع تحصيل */
    if(/(لو|ولو)\s*(كل\s*(واحد|اللي|ال)?|الكل)/.test(q) && /(نص|نصف)/.test(q) && /(دفع|يدفع|سدّد|سدد)/.test(q)){
      var owedAll = 0, owedPeople = {};
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var r = Math.max(0, (+x.price||0) - (+x.paid||0));
        if(r > 0) owedAll += r;
      });
      (state.sales || []).forEach(function(x){
        owedAll += Math.max(0, (+x.amount||0) - (+x.paid||0));
      });
      var half = Math.round(owedAll / 2);
      return "لو كل واحد دفع نص اللي عليه: هتتحصل " + money(half) +
        " ويفضل " + money(owedAll - half) + " (الإجمالي " + money(owedAll) + ").";
    }

    /* ١ع) قائمة عليهم فلوس مرتبة: «من الأكتر للأقل» */
    if(/(عليهم|مدفعوش|مدفوعش|باقي)/.test(q) && /(ترتيب|الاكتر|الأكتر|الاكبر|الأكبر|اقل|أقل)/.test(q)){
      var owedBy = {};
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var r = Math.max(0, (+x.price||0) - (+x.paid||0));
        if(r > 0){
          var c = (customers() || []).filter(function(y){ return y.id === x.customerId; })[0];
          var nm = (c && c.name) || "عميل";
          owedBy[nm] = (owedBy[nm] || 0) + r;
        }
      });
      (state.sales || []).forEach(function(x){
        var r = Math.max(0, (+x.amount||0) - (+x.paid||0));
        if(r > 0){
          var nm2 = x.customerName || "عميل";
          owedBy[nm2] = (owedBy[nm2] || 0) + r;
        }
      });
      var arrO = Object.keys(owedBy).map(function(k){ return { name:k, owed:owedBy[k] }; })
        .sort(function(a,b){ return b.owed - a.owed; });
      if(!arrO.length) return "مفيش حد عليه فلوس ✅";
      var totO = arrO.reduce(function(a,x){ return a + x.owed; }, 0);
      return "مرتبين من الأكتر للأقل:\n" + arrO.map(function(x){
        return "• " + x.name + " — " + money(x.owed);
      }).join("\n") + "\nالإجمالي " + money(totO) + ".";
    }

    /* ١ف) سفر/غياب: «مسافر أسبوع، أعمل إيه» */
    if(/(مسافر|هسافر|اسافر|أسافر|سفر|اجازه|أجازة|اجازة|غايب)/.test(q) && /(اسبوع|أسبوع|شهر|يوم|ايام|أيام|كم يوم)/.test(q)){
      try{
        var tTr = (typeof todayStr === "function") ? todayStr() : "";
        var toTr = (typeof addDays === "function") ? addDays(tTr, 7) : tTr;
        var dueTr = (state.subscriptions || []).filter(function(x){
          return x && x.end && String(x.status||"") !== "cancelled" && x.end >= tTr && x.end <= toTr;
        }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
        var unpaidTr = (state.subscriptions || []).filter(function(x){
          return String(x.status||"") !== "cancelled" && ((+x.price||0) - (+x.paid||0)) > 0;
        }).length;
        var outTr = "قبل ما تسافر:";
        outTr += "\n• " + (dueTr.length
          ? dueTr.length + " اشتراك هيخلص وانت مسافر: " + dueTr.slice(0,5).map(function(x){
              var c = (customers() || []).filter(function(y){ return y.id === x.customerId; })[0];
              return ((c && c.name) || "عميل") + " " + (typeof fmtDate === "function" ? fmtDate(x.end) : x.end);
            }).join("، ")
          : "مفيش اشتراك هيخلص خلال الأسبوع");
        outTr += "\n• " + (unpaidTr ? unpaidTr + " اشتراك لسه عليه فلوس — حصّلها قبل السفر" : "كل الاشتراكات مدفوعة ✅");
        outTr += "\n• سجّل مصاريف السفر أول ما ترجع عشان الربح يفضل مظبوط.";
        return outTr;
      }catch(e){}
    }

    /* ١ص) عدد عملاء × سعر للواحد: «٣ عملاء نتفلكس بـ ٢٥٠ للواحد» */
    if(/(جبت|هجيب|زودت|ضفت|جايلي|هييجي)/.test(q) && /(للواحد|للفرد|كل واحد|الواحد)/.test(q)){
      var numsP = q.match(/\d{1,6}/g) || [];
      if(numsP.length >= 2){
        var cntP = parseInt(numsP[0], 10), priceP = parseInt(numsP[1], 10);
        var platP = "";
        try{ platP = (typeof aiMatchService === "function") ? aiMatchService(q) : ""; }catch(e){}
        if(cntP > 0 && priceP > 0){
          var totP = cntP * priceP;
          return cntP + " عميل" + (platP ? " على " + platP : "") + " بـ " + money(priceP) +
            " للواحد = " + money(totP) + " في الشهر" +
            (/(هكسب|مكسبي|ربحي|صافي)/.test(q) ? " قبل أي تكلفة." : ".");
        }
      }
    }

    /* ١ق) «ليه الربح قليل» — شرح بالأرقام مش تكرار */
    if(/(ليه|لماذا|اشرحلي|اشرح لى)/.test(q) && /(الربح|المكسب|قليل|اقل|أقل)/.test(q)){
      try{
        var tQ = (typeof todayStr === "function") ? todayStr() : "";
        var fQ = (typeof financeTotals === "function")
          ? financeTotals({ from:tQ.slice(0,8)+"01", to:tQ, label:"الشهر" }) : null;
        if(fQ){
          var salesQ = +fQ.sales||0, costQ = (+fQ.expTotal||0) + (+fQ.costTotal||0);
          var pctQ = salesQ ? Math.round(costQ / salesQ * 100) : 0;
          var topQ = null;
          (state.expenses || []).forEach(function(x){
            if(!topQ || (+x.amount||0) > (+topQ.amount||0)) topQ = x;
          });
          return "الربح " + money(fQ.profit) + " من مبيعات " + money(salesQ) + "، يعني التكاليف والمصاريف واخدة " +
            pctQ + "% من المبيعات (" + money(costQ) + ")." +
            (topQ ? "\nأكبر بند مصاريف: " + (topQ.title || "مصروف") + " بـ " + money(topQ.amount) + "." : "") +
            "\nلو عايز الربح يعلى: قلل أكبر بند مصاريف أو حصّل اللي عند العملاء (" + money(
              (state.subscriptions||[]).reduce(function(a,x){ return a + Math.max(0,(+x.price||0)-(+x.paid||0)); },0) +
              (state.sales||[]).reduce(function(a,x){ return a + Math.max(0,(+x.amount||0)-(+x.paid||0)); },0)
            ) + ").";
        }
      }catch(e){}
    }

    /* ١ر) «مين مش هجددلهم / محتاج اقفلهم» + «بيجدد ولا بيسيبني» */
    if(/(مش هجددلهم|مش هجدد|مش هيدفع|هيسيبني|بيسيبني|اقفلهم|اقفله|اسيبه|مش بتجيب|مش بيجيب|مش مربح|مش مربحة|اقفل الاشتراكات|أقفل الاشتراكات)/.test(q)){
      var tR2 = (typeof todayStr === "function") ? todayStr() : "";
      var expR = (state.subscriptions || []).filter(function(x){
        return String(x.status||"") !== "cancelled" && x.end && x.end < tR2;
      });
      if(/(بيجدد|بيسيبني|بيسيبوا)/.test(q)){
        var actR = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; });
        var liveR = actR.filter(function(x){ return !x.end || x.end >= tR2; });
        return "من " + actR.length + " اشتراك مسجل: " + liveR.length + " لسه شغال، و" +
          expR.length + " خلص ومتجددش (دول اللي بيسيبوك).";
      }
      if(!expR.length) return "مفيش عميل محتاج تقفله — كل الاشتراكات لسه شغالة ✅";
      return "دول خلصوا ومتجددوش، قرارهم عندك:\n" + expR.slice(0,8).map(function(x){
        var c = (customers() || []).filter(function(y){ return y.id === x.customerId; })[0];
        return "• " + ((c && c.name) || "عميل") + " — " +
          ((typeof subPlatformName === "function" ? subPlatformName(x) : "") || "اشتراك") + " — خلص " +
          (typeof fmtDate === "function" ? fmtDate(x.end) : x.end);
      }).join("\n") + "\nابدأ بالأقدم، وابعت تذكير قبل ما تلغي.";
    }

    /* ١ت) «اعمل ايه / اديني ٣ حاجات» — خطة من بياناته الحقيقية */
    if(/(اعمل ايه|أعمل ايه|تعمل ايه|تنصحني|انصحني|خطه|خطة|حاجات اعملها|ابدأ منين|ابدأ بإيه|ازود عميل ولا|أزود عميل ولا|ولا اجدد|ولا أجدد|احسن ازود|أحسن أزود)/.test(q)){
      try{
        var tP2 = (typeof todayStr === "function") ? todayStr() : "";
        var owedP = {};
        (state.subscriptions || []).forEach(function(x){
          if(String(x.status||"") === "cancelled") return;
          var r = Math.max(0, (+x.price||0) - (+x.paid||0));
          if(r > 0){
            var c = (customers() || []).filter(function(y){ return y.id === x.customerId; })[0];
            var nm = (c && c.name) || "عميل";
            owedP[nm] = (owedP[nm] || 0) + r;
          }
        });
        (state.sales || []).forEach(function(x){
          var r = Math.max(0, (+x.amount||0) - (+x.paid||0));
          if(r > 0){ var nm2 = x.customerName || "عميل"; owedP[nm2] = (owedP[nm2] || 0) + r; }
        });
        var topOwed = Object.keys(owedP).map(function(k){ return { name:k, owed:owedP[k] }; })
          .sort(function(a,b){ return b.owed - a.owed; })[0];
        var dueP = (state.subscriptions || []).filter(function(x){
          return String(x.status||"") !== "cancelled" && x.end && x.end < tP2;
        }).sort(function(a,b){ return a.end < b.end ? -1 : 1; })[0];
        var steps = [];
        if(topOwed) steps.push("حصّل من " + topOwed.name + " (" + money(topOwed.owed) + ") — ده أكبر مبلغ عندك.");
        if(dueP){
          var cD = (customers() || []).filter(function(y){ return y.id === dueP.customerId; })[0];
          steps.push("جدد أو اقفل اشتراك " + ((cD && cD.name) || "عميل") + " (" +
            ((typeof subPlatformName === "function" ? subPlatformName(dueP) : "") || "اشتراك") + ") — خلص " +
            (typeof fmtDate === "function" ? fmtDate(dueP.end) : dueP.end) + ".");
        }
        var topExpP = null;
        (state.expenses || []).forEach(function(x){ if(!topExpP || (+x.amount||0) > (+topExpP.amount||0)) topExpP = x; });
        if(topExpP) steps.push("راجع " + (topExpP.title || "مصروف") + " (" + money(topExpP.amount) + ") — أكبر بند مصاريف، شوف تقدر تقلله.");
        if(steps.length < 3) steps.push("سجّل كل مصروف ودفعة النهاردة قبل ما تنام — الأرقام تفضل مظبوطة.");
        return "الخطة بالترتيب:\n" + steps.slice(0,3).map(function(x,i){ return (i+1) + ") " + x; }).join("\n");
      }catch(e){}
    }

    /* ١ث) سؤال افتراضي «لو دفعت كذا» — يتجاوب من غير أي بطاقة */
    var hypM = null;
    if(!/(^|\s)بيع(\s|$)/.test(q)){
      hypM = q.match(/(?:لو|اذا|إذا)\s*(?:صرفت|دفعت\s*(?:مصاريف|مصروف)|سجلت\s*(?:مصروف|مصاريف)|حطيت\s*مصروف)\s*(.+)$/);
      /* «دفعت ايجار المحل ٣٠٠٠ ... هيأثر على الربح ازاي» = سؤال توقّع كمان */
      if(!hypM && /(هي[اأ]ثر|هت[اأ]ثر|[اأ]ثر على|هيو[اأ]ثر)/.test(q) && /(الربح|المكسب|صافي)/.test(q))
        hypM = q.match(/دفعت\s+(.+)$/);
    }
    if(hypM && /\d/.test(q)){
      var hyNums = (hypM[1].match(/\d{1,6}/g) || []).map(function(x){ return parseInt(x, 10); });
      if(hyNums.length){
        try{
          var tH = (typeof todayStr === "function") ? todayStr() : "";
          var fH = (typeof financeTotals === "function")
            ? financeTotals({ from:tH.slice(0,8)+"01", to:tH, label:"الشهر" }) : null;
          if(fH){
            var addH = hyNums.reduce(function(a,x){ return a + x; }, 0);
            var newExpH = (+fH.expTotal||0) + addH;
            var newProfH = (+fH.sales||0) - newExpH - (+fH.costTotal||0);
            return "لو صرفت " + money(addH) + " زيادة: المصروفات تبقى " + money(newExpH) +
              " والربح يبقى " + money(newProfH) + " بدل " + money(fH.profit) + ".\n(لسه مسجلتش حاجة — قولي «سجل» لو عايز أسجلها فعلاً.)";
          }
        }catch(e){}
      }
    }

    /* ١خ) «هاتلي أكبر ٣ مبالغ وناوينها» */
    if(/(اكبر|أكبر|اكتر|أكتر|اعلى|أعلى)\s*(\d+)?\s*(مبالغ|مبلغ|مديونيات|فلوس)/.test(q)){
      var wantN = parseInt((q.match(/(?:اكبر|أكبر|اكتر|أكتر|اعلى|أعلى)\s*(\d+)/)||[])[1], 10) || 3;
      var owedX = {};
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var r = Math.max(0, (+x.price||0) - (+x.paid||0));
        if(r > 0){
          var c = (customers() || []).filter(function(y){ return y.id === x.customerId; })[0];
          var nm = (c && c.name) || "عميل";
          owedX[nm] = (owedX[nm] || 0) + r;
        }
      });
      (state.sales || []).forEach(function(x){
        var r = Math.max(0, (+x.amount||0) - (+x.paid||0));
        if(r > 0){ var nm2 = x.customerName || "عميل"; owedX[nm2] = (owedX[nm2] || 0) + r; }
      });
      var topX = Object.keys(owedX).map(function(k){ return { name:k, owed:owedX[k] }; })
        .sort(function(a,b){ return b.owed - a.owed; }).slice(0, wantN);
      if(!topX.length) return "مفيش مبالغ على حد دلوقتي ✅";
      return "أكبر " + topX.length + " مبالغ عندك:\n" + topX.map(function(x, i){
        return (i+1) + ") " + x.name + " — " + money(x.owed);
      }).join("\n");
    }

    /* ١ذ) بيع من غير منصة: «سجل بيع لسارة ٣٠٠ ودفعت ١٠٠...» */
    if(/(سجل|ضيف|اضف|أضف)\s*بيع/.test(q) && /\d/.test(q) && !/مصروف|مصاريف/.test(q)){
      var svcY = "";
      try{ svcY = (typeof aiMatchService === "function") ? aiMatchService(q) : ""; }catch(e){}
      if(svcY){
        /* الخدمة معروفة: بطاقة بيع + حساب الفاضل */
        var custY2 = (q.match(/بيع\s*(?:لـ|ل)?\s*([\u0600-\u06FF]{2,20})/) || [])[1] || "";
        var paidY2 = (q.match(/(?:دفعت|دفع|مدفوع)\s*(\d{1,6})/) || [])[1];
        var numsY2 = (q.match(/\d{1,6}/g) || []).map(function(x){ return parseInt(x, 10); });
        var paidV = paidY2 ? parseInt(paidY2, 10) : 0;
        var amtV = null;
        for(var ni = 0; ni < numsY2.length; ni++){
          if(numsY2[ni] !== paidV){ amtV = numsY2[ni]; break; }
        }
        if(amtV){
          var sAct2 = { type:"add_sale", service:svcY, amount:amtV, paidAmount:paidV };
          if(custY2) sAct2.customer = custY2;
          comboActions = [sAct2];
          return "هسجل بيع " + svcY + (custY2 ? " لـ" + custY2 : "") + " بـ " + money(amtV) +
            " (دفع " + money(paidV) + ").\nفاضل عليه " + money(Math.max(0, amtV - paidV)) +
            ".\nأكد تحت وأنا أسجله.";
        }
      }
      if(!svcY){
        var custY = (q.match(/بيع\s*(?:لـ|ل)?\s*([\u0600-\u06FF]{2,20})/) || [])[1] || "";
        var paidY = (q.match(/(?:دفعت|دفع|مدفوع)\s*(\d{1,6})/) || [])[1];
        var numsY = (q.match(/\d{1,6}/g) || []).map(function(x){ return parseInt(x, 10); });
        var amtY = numsY[0] || null;
        var paidYY = paidY ? parseInt(paidY, 10) : 0;
        if(amtY && custY){
          var remY = Math.max(0, amtY - paidYY);
          var extra = numsY.length > 1 ? numsY[numsY.length - 1] : null;
          var txtY = "البيع محتاج منصة — اكتب المنصة (نتفلكس/شاهد/سبوتيفاي) وأنا أسجله لـ" + custY + ".";
          txtY += "\nلو سجلته بـ " + money(amtY) + " ودفع " + money(paidYY) + "، فاضل " + money(remY);
          if(extra != null && extra < amtY) txtY += "، ولو دفع " + money(extra) + " كمان يبقى فاضل " + money(Math.max(0, remY - extra));
          return txtY + ".";
        }
      }
    }

    /* ١ض) «وهما مين» بعد سؤال عدد */
    if(/^(و\s*)?(هما مين|مين هما|مين العملاء|اسماء العملاء|أسماء العملاء|قولي اسمائهم|قولي أسماءهم)\s*[?؟]?$/.test(q)){
      var cl = (customers() || []);
      if(!cl.length) return "مفيش عملاء مسجلين لسه.";
      return "العملاء (" + cl.length + "):\n" + cl.slice(0, 12).map(function(c){
        return "• " + c.name + (c.phone ? " — " + c.phone : "");
      }).join("\n");
    }

    /* ١ظ) «كل عميل ومعاه ايه» — ملخص لكل عميل */
    if(/(كل عميل|كل العملاء|كل واحد ومعاه|معاه ايه|معاه إيه)/.test(q) && !/(كام|عدد)/.test(q)){
      var cl2 = (customers() || []);
      if(!cl2.length) return "مفيش عملاء مسجلين لسه.";
      var linesC = cl2.slice(0, 12).map(function(c){
        var subsC = (state.subscriptions || []).filter(function(x){
          return x.customerId === c.id && String(x.status||"") !== "cancelled";
        });
        var owedC = subsC.reduce(function(a,x){ return a + Math.max(0, (+x.price||0)-(+x.paid||0)); }, 0);
        (state.sales || []).forEach(function(x){
          if(norm(x.customerName || "") === norm(c.name)) owedC += Math.max(0, (+x.amount||0)-(+x.paid||0));
        });
        var plats = subsC.map(function(x){
          return (typeof subPlatformName === "function" ? subPlatformName(x) : "") || "اشتراك";
        }).join("، ");
        return "• " + c.name + ": " + (plats || "مفيش اشتراك") +
          (owedC > 0 ? " — عليه " + money(owedC) : " — دافع ✅");
      });
      return "ملخص العملاء (" + cl2.length + "):\n" + linesC.join("\n");
    }

    /* ١غ) «فين الفلوس اللي مش عارف اوصلها» = اللي لسه عند العملاء */
    if(/(مش عارف اوصلها|مش عارف أوصلها|مش لاقيها|مش واصلها|متأخر|متأخرة)/.test(q)){
      var owedG = 0, peopleG = {};
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var r = Math.max(0, (+x.price||0)-(+x.paid||0));
        if(r > 0){
          var c = (customers() || []).filter(function(y){ return y.id === x.customerId; })[0];
          var nm = (c && c.name) || "عميل";
          peopleG[nm] = (peopleG[nm] || 0) + r; owedG += r;
        }
      });
      (state.sales || []).forEach(function(x){
        var r = Math.max(0, (+x.amount||0)-(+x.paid||0));
        if(r > 0){ var nm2 = x.customerName || "عميل"; peopleG[nm2] = (peopleG[nm2] || 0) + r; owedG += r; }
      });
      if(!owedG) return "مفيش فلوس معلّقة — كل اللي ليك متحصّل ✅";
      var arrG = Object.keys(peopleG).map(function(k){ return { name:k, owed:peopleG[k] }; })
        .sort(function(a,b){ return b.owed - a.owed; });
      return "الفلوس المعلّقة عند العملاء " + money(owedG) + ":\n" + arrG.map(function(x){
        return "• " + x.name + " — " + money(x.owed);
      }).join("\n") + "\nابدأ بالأكبر.";
    }

    /* ١أ٢) «افترض إني زودت شهر» — تاريخ متوقّع */
    if(/(افترض|لو)\s*(اني|أني|انى)?\s*(زودت|جددت|مددت)/.test(q) && /(شهر|شهرين|سنه|سنة|اسبوع)/.test(q)){
      var custZ = null;
      (customers() || []).some(function(c){ if(q.indexOf(norm(c.name)) >= 0){ custZ = c; return true; } return false; });
      var addM = /(شهرين)/.test(q) ? 60 : (/(سنه|سنة)/.test(q) ? 365 : (/(اسبوع)/.test(q) ? 7 : 30));
      if(custZ){
        var subZ = (state.subscriptions || []).filter(function(x){
          return x.customerId === custZ.id && String(x.status||"") !== "cancelled";
        })[0];
        if(subZ && subZ.end && typeof addDays === "function"){
          var newEnd = addDays(subZ.end, addM);
          return "لو زوّدت " + custZ.name + " " + (addM === 60 ? "شهرين" : (addM === 365 ? "سنة" : (addM === 7 ? "أسبوع" : "شهر"))) +
            ": الاشتراك (كان خلص " + (typeof fmtDate === "function" ? fmtDate(subZ.end) : subZ.end) + ") هيبقى يخلص " +
            (typeof fmtDate === "function" ? fmtDate(newEnd) : newEnd) + ".";
        }
      }
    }

    /* ١أ٣) «خالد ومحمود نفس الرقم؟» */
    if(/(نفس الرقم|نفس رقم|نفس التليفون|نفس الموبايل)/.test(q)){
      var foundZ = [];
      (customers() || []).forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) foundZ.push(c); });
      if(foundZ.length >= 2){
        var aZ = foundZ[0], bZ = foundZ[1];
        var sameZ = String(aZ.phone || "") === String(bZ.phone || "") && aZ.phone;
        return (sameZ ? "أيوه، " : "لأ، ") + aZ.name + " رقمه " + (aZ.phone || "مش مسجل") +
          " و" + bZ.name + " رقمه " + (bZ.phone || "مش مسجل") + ".";
      }
    }

    /* ١أ٤) «وكمان ٥٠ مواصلات» بعد مصروف — مصروف إضافي */
    if(/^(و\s*)?(كمان|وكمان)\s*\d{1,6}\s*[\u0600-\u06FF]/.test(q)){
      var mE2 = q.match(/(\d{1,6})\s*([\u0600-\u06FF\s]{2,25})$/);
      if(mE2){
        var amtE2 = parseInt(mE2[1], 10);
        var titleE2 = mE2[2].split(/\s+/).filter(function(w){
          return w && !/^(و|كمان|سجل|سجللي|وكمان)$/.test(w);
        }).join(" ").trim();
        var canonE2 = "";
        try{ canonE2 = (typeof aiMatchService === "function") ? aiMatchService(titleE2) : ""; }catch(e){}
        comboActions = [{ type:"add_expense", title: canonE2 || titleE2 || "مصروف", amount: amtE2 }];
        return "هسجل مصروف «" + (canonE2 || titleE2 || "مصروف") + "» " + money(amtE2) + ".\nأكد تحت وأنا أسجله.";
      }
    }

    /* ١أ٥) «كام عميل دفع وكام لسه» */
    if(/(كام|كم)\s*(عميل|واحد)\s*(دفع|مدفع|سدد)/.test(q) && /(لسه|لسا|مش دفع|مدفعش)/.test(q)){
      var paidC = 0, unpaidC = 0;
      (customers() || []).forEach(function(c){
        var subsP2 = (state.subscriptions || []).filter(function(x){
          return x.customerId === c.id && String(x.status||"") !== "cancelled";
        });
        var owedP2 = subsP2.reduce(function(a,x){ return a + Math.max(0, (+x.price||0)-(+x.paid||0)); }, 0);
        (state.sales || []).forEach(function(x){
          if(norm(x.customerName || "") === norm(c.name)) owedP2 += Math.max(0, (+x.amount||0)-(+x.paid||0));
        });
        if(owedP2 > 0) unpaidC++; else paidC++;
      });
      return "دفعوا كامل: " + paidC + " عميل. لسه عليهم: " + unpaidC + " عميل.";
    }

    /* ١أ٦) «كسبت ولا خسرت» — حكم صريح */
    if(/(كسبت|كسبان|خسرت|خسران)/.test(q) && /(^|\s)(ولا|ام|أم)(\s|$)|مش عارف|مش متأكد/.test(q)){
      try{
        var tV = (typeof todayStr === "function") ? todayStr() : "";
        var fV = (typeof financeTotals === "function")
          ? financeTotals({ from:tV.slice(0,8)+"01", to:tV, label:"الشهر" }) : null;
        if(fV){
          var pV = +fV.profit || 0;
          return (pV >= 0 ? "كسبت " : "خسرت ") + money(Math.abs(pV)) + " الشهر ده." +
            "\nمبيعات " + money(fV.sales) + " − مصروفات " + money(fV.expTotal) +
            " − تكلفة اشتراكات " + money(fV.costTotal) + " = " + money(pV) + ".";
        }
      }catch(e){}
    }

    /* ١أ٧) تأكيد رقم مبيعات: «بعت بـ ١٥٠٠ صح؟» */
    if(/(بعت|مبيعاتي|مبيعات|دخل|كسبت)\s*(ب|بـ)?\s*(\d{2,7})(?!\d)/.test(q) && /(صح|ولا|مش متأكد|مش عارف|؟|\?)/.test(q)){
      var claimed = parseInt((q.match(/(\d{2,7})(?!\d)/g) || []).pop(), 10);
      try{
        var tS = (typeof todayStr === "function") ? todayStr() : "";
        var fS = (typeof financeTotals === "function")
          ? financeTotals({ from:tS.slice(0,8)+"01", to:tS, label:"الشهر" }) : null;
        if(fS && claimed){
          var realS = +fS.sales || 0;
          var same = Math.abs(claimed - realS) < 1;
          return (same ? "أيوه صح، " : "لأ مش بالظبط، ") + "مبيعات الشهر ده " + money(realS) +
            (same ? "." : " مش " + money(claimed) + ".") +
            "\n(اتحصل منها " + money(fS.paid) + "، والباقي على العملاء " + money(fS.owed) + ".)";
        }
      }catch(e){}
    }

    /* ١أ٨) «لو سبت الشغل» — توفير التكاليف مقابل خسارة الربح */
    if(/(لو|اذا|إذا)\s*(سبت|وقفت|بطلت|بطّلت|قفلت|سيب)/.test(q)){
      try{
        var tQ2 = (typeof todayStr === "function") ? todayStr() : "";
        var fQ2 = (typeof financeTotals === "function")
          ? financeTotals({ from:tQ2.slice(0,8)+"01", to:tQ2, label:"الشهر" }) : null;
        if(fQ2){
          var costsQ2 = (+fQ2.expTotal||0) + (+fQ2.costTotal||0);
          return "لو وقفت الشهر ده: توفّر " + money(costsQ2) + " مصاريف وتكاليف، " +
            "وتخسر ربح " + money(fQ2.profit) + "، ويفضل " + money(fQ2.owed) + " عند العملاء لازم تحصّلها الأول.";
        }
      }catch(e){}
    }

    /* ١ح) حساب بسيط بالكلام: «١٥٠٠ ناقص ٩٠٠ زائد ١٥٠» */
    if(/(ناقص|زائد|زايد|ضيف|طرح|يساوي|تساوي)/.test(q) && (q.match(/\d{1,7}/g)||[]).length >= 2 &&
       !/(مصروف|مصاريف|بيع|عميل|اشتراك|مبيعات)/.test(q)){
      var toksA = q.match(/\d{1,7}|ناقص|زائد|زايد|ضيف|طرح/g) || [];
      var accA = null, opA = "+";
      toksA.forEach(function(t){
        if(/^\d+$/.test(t)){
          var v = parseInt(t, 10);
          if(accA == null) accA = v; else accA = (opA === "-" ? accA - v : accA + v);
        } else if(/ناقص|طرح/.test(t)) opA = "-";
        else opA = "+";
      });
      if(accA != null) return "الحساب: " + money(accA) + ".";
    }

    /* ١و) أكتر من مصروف في رسالة واحدة: «مصروف ٤٥ مواصلات و ٦٠ نت» */
    if(/(مصروف|مصاريف)/.test(q) && (q.match(/\d{1,6}/g)||[]).length >= 2 &&
       !/(^|\s)بيع(\s|$)/.test(q)){
      var segsE = q.split(/\s+و\s+|\s+و(?=[\u0600-\u06FF])/);
      var foundE = [];
      segsE.forEach(function(sg){
        var mE = sg.match(/(\d{1,6})(?!\d)\s*(.*)$/);
        if(!mE) return;
        var amtE = parseInt(mE[1], 10);
        var titleE = (mE[2] || "").replace(/(قولي|قوللي|مجموع|مصاريف|مصروف|اليوم|النهارده|النهاردة|علي|على|سجل|سجللي)/g, " ").replace(/\s+/g," ").trim();
        if(!titleE) return;
        var canonE = "";
        try{ canonE = (typeof aiMatchService === "function") ? aiMatchService(titleE) : ""; }catch(e){}
        foundE.push({ title: canonE || titleE.slice(0, 20), amount: amtE });
      });
      if(foundE.length >= 2){
        var sumE = foundE.reduce(function(a,x){ return a + x.amount; }, 0);
        comboActions = foundE.map(function(x){ return { type:"add_expense", title:x.title, amount:x.amount }; });
        var todayE = 0;
        try{
          var tE = (typeof todayStr === "function") ? todayStr() : "";
          todayE = (state.expenses || []).filter(function(x){ return x && x.date === tE; })
            .reduce(function(a,x){ return a + (+x.amount||0); }, 0);
        }catch(e){}
        return "هسجل " + foundE.length + " مصروف: " +
          foundE.map(function(x){ return "«" + x.title + "» " + money(x.amount); }).join(" و") +
          ".\nإجمالي مصاريف النهاردة بعدهم " + money(todayE + sumE) + ".\nأكد تحت وأنا أسجلهم على طول.";
      }
    }

    /* ١ط) «العميل اللي معاه نتفلكس فاضل عليه كام» من غير اسم */
    if(/(فاضل|باقي|عليه|عليهم)/.test(q) && !/^(مين)/.test(q)){
      var platR = "";
      try{ platR = (typeof aiMatchService === "function") ? aiMatchService(q) : ""; }catch(e){}
      var namedR = (customers() || []).some(function(c){
        return q.indexOf(norm(c.name)) >= 0;
      });
      if(platR && !namedR){
        var rowsR = [];
        (state.subscriptions || []).forEach(function(x){
          if(String(x.status||"") === "cancelled") return;
          var pn = (typeof subPlatformName === "function") ? subPlatformName(x) : (x.platformName || "");
          if(norm(pn) !== norm(platR) && norm(pn).indexOf(norm(platR)) < 0) return;
          var rem = (+x.price||0) - (+x.paid||0);
          if(rem > 0) rowsR.push({ name:(customers().filter(function(c){ return c.id === x.customerId; })[0]||{}).name || "عميل", rem:rem });
        });
        (state.sales || []).forEach(function(x){
          if(norm(x.service||"") !== norm(platR) && norm(x.service||"").indexOf(norm(platR)) < 0) return;
          var rem2 = (+x.amount||0) - (+x.paid||0);
          if(rem2 > 0) rowsR.push({ name:x.customerName || "عميل", rem:rem2 });
        });
        if(rowsR.length){
          var totR = rowsR.reduce(function(a,x){ return a + x.rem; }, 0);
          return "على " + platR + " فاضل " + money(totR) + ":\n" +
            rowsR.map(function(x){ return "• " + x.name + " — " + money(x.rem); }).join("\n");
        }
        return "مفيش باقي على " + platR + " لحد دلوقتي.";
      }
    }

    /* ١ي) حالة دفع عميل: «خالد دافع ولا لسه» / «باقي عليه ٢٠٠ صح؟» */
    if((/(دافع|لسه|صح)/.test(q) || (/ولا/.test(q) && (q.match(/\d{1,6}/g)||[]).length >= 2)) &&
       !/(^|\s)(بيع|مصروف)(\s|$)/.test(q) &&
       (/(صح|لسه)/.test(q) || (/ولا/.test(q) && (q.match(/\d{1,6}/g)||[]).length >= 2) ||
        !/دفع\s*\d{1,6}|\d{1,6}\s*(جنيه)?\s*دفع/.test(q)) &&
       !/(هيخلص|هتخلص|خلص|امتي|امتى|جدد|هيكلفني|تكلفني|يكلفني)/.test(q) &&
       /* «خالد دفع ٢٠٠ امبارح على شاهد والباقي عليه ٤٠٠ صح؟» = تسجيل دفعة مش سؤال تأكيد */
       !/(دفع|دفعت|سدد|استلمت)\s*\d{1,6}\s*(جنيه|جنية)?\s*(امبارح|النهارده|النهاردة|اليوم|على|فى|في)/.test(q)){
      var custS = null;
      var qf = fuzzy(q);
      (customers() || []).some(function(c){
        if(q.indexOf(norm(c.name)) >= 0 || qf.indexOf(fuzzy(c.name)) >= 0){ custS = c; return true; }
        return false;
      });
      if(custS){
        var subsS = (state.subscriptions || []).filter(function(x){
          return x.customerId === custS.id && String(x.status||"") !== "cancelled";
        });
        var salesS = (state.sales || []).filter(function(x){
          return norm(x.customerName || "") === norm(custS.name);
        });
        var billedS = subsS.reduce(function(a,x){ return a + (+x.price||0); }, 0) +
                      salesS.reduce(function(a,x){ return a + (+x.amount||0); }, 0);
        var paidS = subsS.reduce(function(a,x){ return a + (+x.paid||0); }, 0) +
                    salesS.reduce(function(a,x){ return a + (+x.paid||0); }, 0);
        var remS = Math.max(0, billedS - paidS);
        /* «دفع ٥٠٠ ولا ٣٠٠؟» = أي رقم هو المسجل */
        if(/ولا/.test(q) && (q.match(/\d{1,6}/g)||[]).length >= 2){
          var twoN = q.match(/\d{1,6}/g).map(function(x){ return parseInt(x, 10); });
          var hitN = twoN.filter(function(v){ return Math.abs(v - paidS) < 1; })[0];
          var missN = twoN.filter(function(v){ return Math.abs(v - paidS) >= 1; })[0];
          if(hitN != null)
            return "المسجل إن " + custS.name + " دفع " + money(hitN) + " من " + money(billedS) +
              (missN != null ? "، مش " + money(missN) : "") +
              ". وفاضل عليه " + money(remS) + ".";
          return "المسجل إن " + custS.name + " دفع " + money(paidS) + " من " + money(billedS) +
            "، وفاضل عليه " + money(remS) + ".";
        }
        var asked = (q.match(/(\d{1,6})(?!\d)/)||[])[1];
        if(asked != null){
          var okS = Math.abs(parseInt(asked,10) - remS) < 1;
          return (okS ? "أيوه صح، " : "لأ مش بالظبط، ") + custS.name + " عليه " + money(remS) +
            " (دفع " + money(paidS) + " من " + money(billedS) + ").";
        }
        if(remS <= 0) return custS.name + " دافع كل حاجة ✅ (" + money(paidS) + " من " + money(billedS) + ").";
        return custS.name + " دفع " + money(paidS) + " من " + money(billedS) +
          "، وفاضل عليه " + money(remS) + " لسه.";
      }
    }

    /* ١ك) مجموع عملاء جداد بمبالغ: «٣ عملاء: شاهد ١٠٠ ونتفلكس ٢٠٠ وسبوتيفاي ٥٠» */
    if(/(عملاء|عملاء جداد|عملاء جدد|عملاء جدد|جداد|جدد)/.test(q) && (q.match(/\d{1,6}/g)||[]).length >= 3){
      var pairsK = [];
      q.split(/\s+و\s+|\s+و(?=[\u0600-\u06FF])|،/).forEach(function(sg){
        var mK = sg.match(/(\d{1,6})(?!\d)/);
        if(!mK) return;
        var amtK = parseInt(mK[1], 10);
        var platK = "";
        try{ platK = (typeof aiMatchService === "function") ? aiMatchService(sg) : ""; }catch(e){}
        /* الرقم اللي بعديه «عملاء» هو عدد العملاء مش سعر */
        if(!platK) return;
        pairsK.push({ plat: platK, amount: amtK });
      });
      if(pairsK.length >= 3){
        var sumK = pairsK.reduce(function(a,x){ return a + x.amount; }, 0);
        return "مجموع اللي هيجيبوه في الشهر " + money(sumK) + " (" +
          pairsK.map(function(x){ return x.plat + " " + x.amount; }).join(" + ") + ").";
      }
    }

    /* ١ج) رسالة فيها أكتر من طلب: مصروف + بيع + سؤال في الآخر.
       قبل كده كانت بتاخد أول رقم كأنه المبلغ وتسأل «السعر كام؟» أو «المدة قد إيه؟»
       وتسيب الطلب كله من غير تنفيذ. */
    var hasExp = /(مصروف|مصاريف)/.test(q);
    var hasSale = /(^|\s)بيع(\s|$)|بيعه(\s|$)/.test(q);
    var hasAsk = /(كام|مين|قد ايه|قدايه|ايه رايك|ازاي)/.test(q);
    if(hasExp && /\d/.test(q) && (hasSale || (hasAsk && q.split(" ").length > 5))){
      var expM = q.match(/(?:مصروف|مصاريف)\s+(?:ال)?([\u0600-\u06FF]{2,20})?\s*(\d{1,6})(?!\d)/);
      var expTitle = "", expAmt = null;
      if(expM){
        expAmt = parseInt(expM[2], 10);
        var rawTitle = (expM[1] || "").replace(/^(و|ثم|بعدين|وكمان)$/, "");
        expTitle = rawTitle || "مصروف";
        try{
          var canon = (typeof aiMatchService === "function") ? aiMatchService(rawTitle) : "";
          if(canon) expTitle = canon;
        }catch(e){}
      }
      var saleCust = "", saleSvc = "", saleAmt = null;
      if(hasSale){
        var seg = q.match(/بيع\s+([^\d]{1,60}?)\s*(\d{1,6})(?!\d)/);
        if(seg){
          saleAmt = parseInt(seg[2], 10);
          var toks = seg[1].split(/\s+/).filter(function(w){ return w && !/^(و|ضيف|اضف|أضف|سجل|سجللي|كمان|وكمان)$/.test(w); });
          var custToks = [], svcToks = [];
          toks.forEach(function(w, i){
            if(i === 0 && /^ل./.test(w)) custToks.push(w.replace(/^ل/, ""));
            else svcToks.push(w);
          });
          saleCust = custToks.join(" ").trim();
          saleSvc = svcToks.join(" ").trim();
          try{
            var canonSvc = (typeof aiMatchService === "function") ? aiMatchService(saleSvc || saleCust) : "";
            if(canonSvc) saleSvc = canonSvc;
          }catch(e){}
          if(!saleSvc) saleSvc = saleCust;
        }
      }
      if(expAmt != null || saleAmt != null){
        var asked = "";
        var qm = q.match(/(?:و)?(?:قولي|قوللي|قولى)\s+(.+)$/);
        if(qm) asked = qm[1];
        else {
          var qm2 = q.match(/((?:و)?(?:كام|مين|قد ايه|قدايه)\s.+)$/);
          if(qm2) asked = qm2[1];
        }
        asked = String(asked || "").replace(/^(و)/, "").trim();
        var ans = "";
        if(asked){
          if(/(مكسبي|ربحي|كسبت|كسبان|صافي|الربح)/.test(asked)){
            try{
              var t0x = (typeof todayStr === "function") ? todayStr() : "";
              var ftx = (typeof financeTotals === "function") ? financeTotals({ from:t0x, to:t0x, label:"النهاردة" }) : null;
              if(ftx){
                var base = +ftx.profit || 0;
                var proj = base + (saleAmt || 0) - (expAmt || 0);
                ans = "مكسبك النهارده دلوقتي " + money(base) + "، وبعد ما أسجلهم هيبقى " + money(proj) + ".";
              }
            }catch(e){}
          } else if(/(كام عميل|عدد العملاء|عملائي)/.test(asked)){
            var cn = customers().length;
            ans = "عندك " + cn + (cn === 1 ? " عميل." : (cn === 2 ? " عميلين." : " عملاء."));
          }
          if(!ans){
            try{ ans = answer(asked) || ""; }catch(e){ ans = ""; }
          }
        }
        var items = [];
        if(expAmt != null) items.push("مصروف «" + expTitle + "» " + money(expAmt));
        if(saleAmt != null) items.push("بيع لـ" + (saleCust || "العميل") + " على " + saleSvc + " بـ " + money(saleAmt));
        var head = "هسجل " + items.join(" و") + ".";
        comboActions = [];
        if(expAmt != null) comboActions.push({ type:"add_expense", title:expTitle, amount:expAmt });
        if(saleAmt != null){
          var sAct = { type:"add_sale", service:saleSvc, amount:saleAmt, paidAmount:0 };
          if(saleCust) sAct.customer = saleCust;
          comboActions.push(sAct);
        }
        return head + (ans ? "\n" + ans : "") + "\nأكد تحت وأنا أسجلهم على طول.";
      }
    }

    /* ٣) نفي: «كام عميل مش هيخلص بكره» */
    if(/(^|\s)(مش|لا|مش هيخلص|مش هتخلص)(\s|$)/.test(q) && /(هيخلص|هتخلص|ينتهي|تنتهي)/.test(q) &&
       /(بكره|بكرة|النهارده|النهاردة|الاسبوع|الشهر|خلال)/.test(q)){
      var rng = null;
      try{ rng = (typeof parseChatDate === "function") ? parseChatDate(q) : null; }catch(e){}
      if(rng && !rng.invalid && rng.from && rng.to){
        var inside = (state.subscriptions || []).filter(function(s){ return s && s.end && s.end >= rng.from && s.end <= rng.to; });
        var all = (state.subscriptions || []).filter(function(s){ return s && s.end; });
        var outside = all.length - inside.length;
        return "اللي ميعادهم مش " + rng.label + ": " + outside + " اشتراك (من إجمالي " + all.length + ").";
      }
    }

    /* ١هـ) «الاشتراكات اللي هتخلص الأسبوع الجاي»: قائمة بالفترة الجاية */
    if(/(هتخلص|هيخلص|هينتهي|تنتهي|ينتهي)/.test(q) &&
       /(الاسبوع|اسبوع|الشهر|شهر|الجاي|بكره|بكرة|قريب|خلال|الايام)/.test(q) &&
       !/(^|\s)(مش|لا)(\s|$)/.test(q)){
      try{
        var rngF = (typeof parseChatDate === "function") ? parseChatDate(q) : null;
        if(rngF && !rngF.invalid && rngF.from && rngF.to){
          var listF = (state.subscriptions || []).filter(function(x){
            return x && x.end && String(x.status || "") !== "cancelled" && x.end >= rngF.from && x.end <= rngF.to;
          }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
          if(!listF.length) return "مفيش اشتراك هيخلص " + rngF.label + ".";
          return "هيخلص " + rngF.label + " (" + listF.length + "):\n" + listF.slice(0, 10).map(function(x){
            var c = (customers() || []).filter(function(y){ return y.id === x.customerId; })[0];
            var plat = (typeof subPlatformName === "function") ? subPlatformName(x) : (x.platformName || "");
            return "• " + ((c && c.name) || "عميل") + " — " + (plat || "اشتراك") + " — " +
              (typeof fmtDate === "function" ? fmtDate(x.end) : x.end);
          }).join("\n");
        }
      }catch(e){}
    }

    /* ٢) سؤال انتهاء باسم عميل مش موجود */
    if(/(هيخلص|هتخلص|ينتهي|تنتهي|موعد|ميعاد|انتهاء)/.test(q)){
      var words = q.replace(/(اللي|اللى)\s*(اسمه|اسمها|اسمو)|(العميل|العميله)\s+(اللي\s+)?(اسمه|اسمها)?/g, " ").split(" ").filter(function(w){
        return w.length > 1 && !/^(مين|امتي|امتى|كام|كم|عدد|قد|ايه|إيه|هيخلص|هتخلص|ينتهي|تنتهي|موعد|ميعاد|انتهاء|اشتراك|اشتراكات|عندي|النهارده|النهاردة|بكره|بكرة|قريب|خلال|اسبوع|أسبوع|شهر|يوم|ايام|أيام|مش|هو|هي|فيه|في|\d+)$/.test(w);
      });
      var named = words.filter(function(w){
        return customers().some(function(c){ return norm(c.name).indexOf(norm(w)) === 0 || norm(w).indexOf(norm(c.name)) === 0; });
      })[0];
      if(words.length && !named){
        return "مفيش عميل عندي اسمه «" + words[0] + "». تحب أشوفلك مين هيخلص قريب؟";
      }
    }

    /* ٣ب) متابعة «والنهارده؟» بعد كلام عن فترة */
    if(/^(والنهارده|والنهاردة|واليوم|والشهر|والشهر ده|واسبوع|والاسبوع)(\s|\?|؟|$)/.test(q)){
      try{
        var t0 = (typeof todayStr === "function") ? todayStr() : "";
        var ft = (typeof financeTotals === "function")
          ? financeTotals({ from:t0, to:t0, label:"النهاردة" })
          : null;
        if(ft){
          return "النهاردة: مبيعات " + money(ft.sales) + "، اتحصل " + money(ft.paid) +
            "، مصروفات " + money(ft.expTotal) + "، وتكلفة اشتراكات " + money(ft.costTotal) +
            "، فالصافي " + money(ft.profit) + ".";
        }
      }catch(e){}
    }

    /* ٣ج) «ودفع كام؟» بعد قائمة أو رقم */
    if(/^و?\s*(دفع|دفعوا|اتدفع|المدفوع)\s*(كام|قد ايه|قدايه)/.test(q) ||
       /^(ودفعوا كام|ودفعوا قد ايه)$/.test(q)){
      try{
        var rows2 = (typeof financeSalesRows === "function") ? financeSalesRows() : (state.sales || []);
        var tot2 = rows2.reduce(function(a,r){ return a + (+r.amount||0); }, 0);
        var pd2 = rows2.reduce(function(a,r){ return a + (+r.paid||0); }, 0);
        return "إجمالي اللي اتدفع " + money(pd2) + " من " + money(tot2) +
          "، والباقي " + money(tot2 - pd2) + " (كل الفترة).";
      }catch(e){}
    }

    /* ٣هـ) «وبعده؟» بعد قائمة: العنصر اللي بعد اللي اتقال */
    if(/^(و?\s*(بعده|بعدها|اللي بعده|اللي بعدها|وطب اللي بعده|وطب بعده)(\s|\?|؟|$))/.test(q)){
      var lst = listState;
      if(lst && lst.items && lst.items.length){
        if(lst.shown < lst.items.length){
          var item = lst.items[lst.shown];
          lst.shown++;
          /* مفيش تكرار لنفس العنصر حتى لو الحالة اتعادت */
          while(lst.lastItem === item && lst.shown < lst.items.length){
            item = lst.items[lst.shown];
            lst.shown++;
          }
          if(lst.lastItem === item) return "مفيش عناصر تانية في آخر قائمة (" + lst.items.length + " عنصر).";
          lst.lastItem = item;
          return item + "\n(باقي " + (lst.items.length - lst.shown) + " من " + lst.items.length + ")";
        }
        return "مفيش عناصر تانية في آخر قائمة (" + lst.items.length + " عنصر).";
      }
      return "مفيش قائمة قبلها أرد منها. اسألني «مين عليه فلوس» أو «اللي هيخلص قريب».";
    }

    /* ٣د) «نفذتها؟» — حالة البطاقة الأخيرة من الشات نفسه */
    if(/(نفذت|نفّذت|اتنفذ|اتنفّذ|تم التنفيذ|نفذتها ولا لا)/.test(q) ||
       (/عملتها/.test(q) && q.split(" ").length <= 4 && !/كام|بيع|مبيعات|مصروف/.test(q))){
      try{
        var lastCard = null;
        for(var ci = chatMessages.length - 1; ci >= 0; ci--){
          if(chatMessages[ci] && chatMessages[ci].action){ lastCard = chatMessages[ci]; break; }
        }
        if(!lastCard) return "مفيش بطاقة اتطلبت في الشات ده لسه.";
        var what = String(lastCard.preparedSummary || lastCard.text || "").split("\n")[0].replace(/[؟?]/g, "");
        if(lastCard.actionState === "done") return "أيوه، «" + what + "» اتنفذت ✅";
        if(lastCard.actionState === "cancelled") return "لأ، «" + what + "» اتلغت.";
        return "لسه مستنية تأكيدك — «" + what + "». دوس تنفيذ أو إلغاء.";
      }catch(e){}
    }

    /* ٣م) «إيه اللي محتاج أجدد» */
    if(/(محتاج|لازم|عايز)\s*(اجدد|أجدد|جدد|نجدد)/.test(q) || /(ايه|إيه)\s*(اللي|اللى)\s*(محتاج|لازم)\s*(اجدد|أجدد)/.test(q)){
      var td0 = (typeof todayStr === "function") ? todayStr() : "";
      var need = (state.subscriptions || []).filter(function(x){
        if(!x || !x.end || String(x.status||"") === "cancelled") return false;
        var d = (typeof diffDays === "function") ? diffDays(td0, x.end) : 0;
        return d <= 7;
      }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
      if(!need.length) return "مفيش اشتراك محتاج تجديد دلوقتي (مفيش حاجة خلصت أو هتخلص في 7 أيام).";
      return "محتاج تجدد " + need.length + ":\n" + need.map(function(x){
        var c = (customers() || []).filter(function(y){ return y.id === x.customerId; })[0];
        var d2 = (typeof diffDays === "function") ? diffDays(td0, x.end) : 0;
        return "• " + ((c && c.name) || "عميل") + " — " + ((typeof subPlatformName === "function" ? subPlatformName(x) : "") || "اشتراك") +
          " — " + (d2 < 0 ? "خلص من " + Math.abs(d2) + " يوم" : (d2 === 0 ? "بيخلص النهاردة" : "فاضل " + d2 + " يوم")) +
          " (" + fmt(x.end) + ")";
      }).join("\n");
    }

    /* ٣ل) «حساب فلان على منصة هيخلص امتى» — الحساب الرئيسي مش اشتراك العميل،
       ولازم يحترم المنصة لو اتقالت، ويسأل لو فيه أكتر من حساب بنفس الاسم. */
    if(/(حساب|حسابات)/.test(q) && /(هيخلص|هتخلص|ينتهي|تنتهي|امتي|امتى|فاضل|موعد|ميعاد)/.test(q)){
      var accs = (state.accounts || []).filter(function(a){ return a && a.status !== "paused"; });
      if(accs.length){
        var platName = "";
        try{
          if(typeof platformInQuestion === "function"){
            var pobj = platformInQuestion(q);
            if(pobj && pobj.name) platName = norm(pobj.name);
          }
          if(!platName && typeof aiMatchService === "function") platName = norm(aiMatchService(q) || "");
        }catch(e){}
        var named = accs.filter(function(a){ return a.name && q.indexOf(norm(a.name)) >= 0; });
        if(!named.length) named = accs.slice();
        var byPlat = platName ? named.filter(function(a){
          var an = norm(a.platformName || (typeof accountPlatformName === "function" ? accountPlatformName(a) : "") || "");
          return an && (an.indexOf(platName) >= 0 || platName.indexOf(an) >= 0);
        }) : named;
        if(byPlat.length === 1){
          var A = byPlat[0];
          var dEnd = A.end ? Math.max(0, Math.round(((typeof parseDate === "function" ? parseDate(A.end) : new Date(A.end)) - (typeof parseDate === "function" ? parseDate((typeof todayStr === "function" ? todayStr() : A.end)) : new Date())) / 86400000)) : null;
          var platA = A.platformName || (typeof accountPlatformName === "function" ? accountPlatformName(A) : "");
          return "حساب " + A.name + " (" + platA + ") هيخلص " + fmt(A.end) +
            (dEnd != null ? " (باقي " + dEnd + " يوم)" : "") + ".";
        }
        if(byPlat.length > 1){
          return "فيه " + byPlat.length + " حساب باسم «" + (byPlat[0].name || "") + "» — على أنهي منصة؟ " +
            byPlat.map(function(a){ return (a.platformName || accountPlatformName(a) || "") + " (هيخلص " + fmt(a.end) + ")"; }).join(" ولا ") + "؟";
        }
      }
    }

    /* ٣و) «رقم فلان كام» */
    if(/^رقم\s+/.test(q) || /(رقم|تليفون|موبايل)\s+(\S+)\s+(كام|ايه|إيه)/.test(q)){
      var who = (q.match(/^رقم\s+(\S+)/) || q.match(/(?:رقم|تليفون|موبايل)\s+(\S+)/) || [])[1] || "";
      who = norm(who);
      if(who){
        var hitC = null;
        (customers() || []).forEach(function(c){
          var cn = norm(c.name);
          if(!hitC && cn && (cn === who || cn.indexOf(who) === 0 || cn.split(" ").indexOf(who) >= 0)) hitC = c;
        });
        if(hitC) return "رقم " + hitC.name + ": " + (hitC.phone || "مش مسجل");
        return "مفيش عميل عندي اسمه «" + who + "».";
      }
    }

    /* ٣ز) «أعلى مصروف» */
    if(/(اعلي|أعلى|اكبر|أكبر)\s*(مصروف|مصاريف)/.test(q)){
      var todayX = (typeof todayStr === "function") ? todayStr() : "";
      var monthX = todayX.slice(0,7);
      var wantMonth = /(الشهر|شهر)/.test(q) && !/(النهارده|النهاردة|اليوم)/.test(q);
      var expX = (state.expenses || []).filter(function(e){
        return e && e.date && (wantMonth ? String(e.date).slice(0,7) === monthX : e.date === todayX);
      });
      if(!expX.length) return "مفيش مصاريف مسجلة " + (wantMonth ? "الشهر ده" : "النهاردة") + ".";
      expX.sort(function(a,b){ return (+b.amount||0) - (+a.amount||0); });
      var top = expX[0];
      return "أعلى مصروف " + (wantMonth ? "الشهر ده" : "النهاردة") + ": " + (top.title || "مصروف") +
        " — " + money(top.amount) + " (" + (typeof fmtDate === "function" ? fmtDate(top.date) : top.date) + ").";
    }

    /* ٣ح) «فاضل في الشهر كام يوم» */
    if(/فاضل\s*(في|ف)\s*(ال)?شهر\s*(كام|قد ايه|قدايه)?/.test(q) || /(باقي|فاضل)\s*كام\s*يوم\s*(في|ف)\s*(ال)?شهر/.test(q)){
      var td = new Date();
      var lastDay = new Date(td.getFullYear(), td.getMonth()+1, 0).getDate();
      var left = lastDay - td.getDate();
      return "فاضل في الشهر " + left + " يوم (النهاردة " + td.getDate() + " من " + lastDay + ").";
    }

    /* ٣ط) «مين اشترك أمس/النهاردة» */
    if(/مين\s+(اشترك|سجل|ضاف)/.test(q)){
      var target = null;
      try{
        var rng2 = (typeof parseChatDate === "function") ? parseChatDate(q) : null;
        target = rng2 && rng2.from ? rng2.from : null;
      }catch(e){}
      if(!target){
        var tnow = (typeof todayStr === "function") ? todayStr() : "";
        target = /امس|أمس/.test(q) ? (typeof addDays === "function" ? addDays(tnow,-1) : tnow) : tnow;
      }
      var subsX = (state.subscriptions || []).filter(function(x){ return x && (x.start === target); });
      if(!subsX.length) return "مفيش حد اشترك يوم " + (typeof fmtDate === "function" ? fmtDate(target) : target) + ".";
      return "اللي اشتركوا يوم " + fmtDate(target) + " (" + subsX.length + "):\n" + subsX.map(function(x){
        var c = (customers() || []).filter(function(y){ return y.id === x.customerId; })[0];
        return "• " + ((c && c.name) || "عميل") + " — " + ((typeof subPlatformName === "function" ? subPlatformName(x) : "") || "اشتراك");
      }).join("\n");
    }

    /* ٣ي) «تكلفتها عليا كام» بعد أسعار الباقات */
    if(/(تكلفتها|تكلفة|تكلفني|تكلفنى)/.test(q) && /(كام|قد ايه|قدايه)/.test(q) && !/مصروف/.test(q)){
      try{
        var tday = (typeof todayStr === "function") ? todayStr() : "";
        var ftc = (typeof financeTotals === "function") ? financeTotals({ from:tday.slice(0,8)+"01", to:tday, label:"الشهر" }) : null;
        if(ftc) return "تكلفة اشتراكات الشهر ده " + money(ftc.costTotal) + "، والمبيعات " + money(ftc.sales) + "، فالصافي " + money(ftc.profit) + ".";
      }catch(e){}
    }

    /* ٣ك) «لو ضفت عميل على منصة هيكلفني كام» */
    if(/(لو|اذا|إذا)\s*(ضفت|زودت|أضفت)\s*عميل/.test(q) && /(يكلفني|هيكلفني|تكلفة|تكلفني|هكسب)/.test(q)){
      var platX = "";
      try{ platX = (typeof aiMatchService === "function") ? aiMatchService(q) : ""; }catch(e){}
      if(platX){
        var plans = (state.plans || []).filter(function(pl){
          return norm(pl.platformName || "") === norm(platX) || norm(pl.name || "").indexOf(norm(platX)) >= 0;
        });
        var pl0 = plans[0];
        if(pl0){
          var pr = +pl0.price || 0, cs = +pl0.cost || 0;
          return "لو ضفت عميل على " + platX + ": الباقة " + (pl0.name || "") + " بسعر " + money(pr) +
            " وتكلفتها عليك " + money(cs) + "، يعني مكسبك " + money(pr - cs) + " للعميل.";
        }
        /* مفيش باقة مسجلة، بس السعر في الرسالة: بنحسب على السعر ده */
        var numsX = q.match(/\d{1,6}/g) || [];
        var priceX = numsX.length ? parseInt(numsX[numsX.length - 1], 10) : null;
        if(priceX){
          var costX = 0, costKnown = false;
          (state.accounts || []).forEach(function(ac){
            if(norm(ac.platformName || "") === norm(platX) && ac.renewalCost != null){
              costX += +ac.renewalCost || 0; costKnown = true;
            }
          });
          return "لو زودت عميل على " + platX + " بـ " + money(priceX) + " في الشهر: " +
            (costKnown ? "تكلفتها عليك " + money(costX) + "، فمكسبك " + money(priceX - costX) + " للعميل في الشهر."
                       : "مفيش تكلفة مسجلة للمنصة دي، فمكسبك " + money(priceX) + " في الشهر لحد ما تسجل تكلفتها.");
        }
        return "مفيش باقة مسجلة لـ " + platX + " لسه — ضيفها من الإعدادات وأنا أحسبها.";
      }
    }

    /* ٤) نسبة التحصيل */
    if(/(نسبه|نسبة)\s*(ال)?تحصيل/.test(q)){
      try{
        var rows = (typeof financeSalesRows === "function") ? financeSalesRows() : (state.sales || []);
        var tot = rows.reduce(function(a,r){ return a + (+r.amount||0); }, 0);
        var pd = rows.reduce(function(a,r){ return a + (+r.paid||0); }, 0);
        var pct = tot ? Math.round((pd/tot)*1000)/10 : 0;
        return "نسبة التحصيل " + pct + "% — اتحصل " + money(pd) + " من " + money(tot) + "، والباقي " + money(tot-pd) + ".";
      }catch(e){}
    }

    /* ٥) مصروف بند معيّن: «مصاريف الإعلانات كام» */
    var em = q.match(/(?:مصاريف|مصروفات|مصروف)\s+(?:ال)?([\u0600-\u06FF]{3,20})/);
    if(em && /(كام|قد ايه|قدايه|اجمالي|إجمالي)/.test(q)){
      var word = norm(em[1]);
      var hits = (state.expenses || []).filter(function(x){
        return norm(x.title || "").indexOf(word) >= 0 || norm(x.category || "").indexOf(word) >= 0;
      });
      if(hits.length){
        var sum = hits.reduce(function(a,x){ return a + (+x.amount||0); }, 0);
        return "مصاريف " + em[1] + ": " + money(sum) + " في " + hits.length + " بند.";
      }
    }
    return "";
  }
  window.sendChat = function(text){
    /* «طب نفّذ اللي قلت عليه» بعد ما ظهرت البطاقات: تأكيد كل المعلّق */
    try{
      var rawT = String(text || "");
      var qq = norm(rawT).replace(/\s+/g, " ").trim();
      if(/^(طب |طيب |تمام |ماشي |ايوه |أيوه )?(نفذ|نفّذ|أكد|اكد|وافق|اعملهم|اعملها|سجلهم)\s*(اللي|كل اللي|اللي قلت( عليه| عليها)?|البطاقات|البطاقتين|كله|دلوقتي|البطاقة|البطاقه)?\s*[.!]?$/.test(qq)){
        var pend = [];
        for(var pi = chatMessages.length - 1; pi >= 0; pi--){
          var pm = chatMessages[pi];
          if(pm && pm.action && pm.actionState === "pending") pend.push(pm);
        }
        if(pend.length){
          chatMessages.push({ who:"user", text:rawT });
          var inp0 = document.getElementById("chatInput"); if(inp0) inp0.value = "";
          var done = 0;
          pend.reverse().forEach(function(pm){
            try{ if(typeof confirmChatAction === "function"){ confirmChatAction(pm.actionId); done++; } }catch(e){}
          });
          var okMsg = done ? "تمام، سجلت " + done + (done === 1 ? " حاجة" : " حاجات") + " ✅" : "مش قدرت أنفّذ، جرّب من البطاقة نفسها.";
          if(typeof aiSayBot === "function") aiSayBot(okMsg, "local");
          else chatMessages.push({ who:"bot", text:okMsg, source:"local" });
          if(typeof renderChatMessages === "function") renderChatMessages();
          return;
        }
      }
    }catch(e){}
    try{
      var a = answer(text);
      if(a){
        var t = String(text||"");
        chatMessages.push({ who:"user", text:t });
        var inp = document.getElementById("chatInput"); if(inp) inp.value = "";
        if(typeof aiSayBot === "function") aiSayBot(a, "local");
        else { chatMessages.push({ who:"bot", text:a, source:"local" }); }
        if(typeof renderChatMessages === "function") renderChatMessages();
        if(comboActions.length){
          var acts = comboActions.slice();
          comboActions = [];
          acts.forEach(function(act){
            try{ if(typeof aiEmitAction === "function") aiEmitAction(act); }catch(e){}
          });
        }
        return;
      }
    }catch(e){}
    var r = chain.apply(this, arguments);
    try{
      var lastBot = null;
      for(var bi = chatMessages.length - 1; bi >= 0; bi--){
        var mm = chatMessages[bi];
        if(mm && mm.who === "bot" && !mm.thinking && !mm.action){ lastBot = mm; break; }
      }
      if(lastBot){
        var lines = String(lastBot.text || "").split("\n").filter(function(l){ return /^•/.test(l.trim()); });
        listState = (lines.length >= 2) ? { items: lines, shown: Math.min(2, lines.length) } : null;
      }
    }catch(e){}
    return r;
  };
})();

/* app73: مكسب منصة، أقرب انتهاء، تاريخ النهاردة وباقي الشهر، مصاريف مرتبة،
   رد على طلب تأجيل، رسالة اعتذار، عنوان مصروف أنضف، وتوقع بعميل جديد بسعره.
   بيتحمّل بعد app72 ويلف sendChat. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app73) return;
  window.__app73 = 1;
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
  function plusDays(d, n){
    try{ if(typeof window.addDays === "function") return window.addDays(d, n); }catch(e){}
    var parts = String(d).split("-");
    var dt = new Date(parseInt(parts[0],10), parseInt(parts[1],10) - 1, parseInt(parts[2],10));
    dt.setDate(dt.getDate() + n);
    var mm = dt.getMonth() + 1, dd = dt.getDate();
    return dt.getFullYear() + "-" + ("0" + mm).slice(-2) + "-" + ("0" + dd).slice(-2);
  }
  function fmtN(n){ try{ return money(n); }catch(e){ return n; } }
  var aliases = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function aliasFor(w){
    var ww = norm(w || "").replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
    if(!ww) return null;
    if(aliases[ww]) return aliases[ww];
    var hit = null;
    Object.keys(aliases).forEach(function(k){ if(!hit && (k.indexOf(ww) === 0 || ww.indexOf(k) === 0)) hit = aliases[k]; });
    return hit;
  }
  function platOf(x){
    var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0];
    return (p && p.name) || x.platformName || "";
  }
  function findCust(t){
    var hit = null, w = norm(t || "");
    customers().forEach(function(c){ if(!hit && w && (norm(c.name) === w || w.indexOf(norm(c.name)) >= 0)) hit = c; });
    return hit;
  }
  function owedOf(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){
      if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += Math.max(0, (+x.price||0) - (+x.paid||0));
    });
    (state.sales || []).forEach(function(x){
      if(norm(x.customerName||"") === norm(c.name)) t += Math.max(0, (+x.amount||0) - (+x.paid||0));
    });
    return t;
  }
  function nums(q){
    var out = [], m, re = /\d{1,7}/g;
    while((m = re.exec(q))) out.push(parseInt(m[0], 10));
    return out;
  }

  var STOP_EXP = /(^|\s)(سجل|تسجل|اسجل|أسجل|سجللي|سجلي|سجله|سجلها|سجلهم|ضيف|اضف|أضف|مصروف|مصاريف|صرفت|دفعت|جنيه|جنية|جنيها|جنيهاً|ج\.م|على|علي|في|بـ|ب|النهارده|النهاردة|اليوم|امبارح|الشهر|شهر|ده|دي|الاسبوع|الأسبوع|الجاي|الجاية|بكره|بكرة|كمان|برضه|بقى|خلاص|من|عشان|عايز|عاوز|محتاج|ممكن|لو|سمحت|انا|أنا|كان|كانت)(\s|$)/g;

  function answer(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q) return "";

    /* 1) مصروف بعنوان نضيف */
    var expVerb = /(^|\s)(سجل|سجللي|سجلي|سجله|ضيف|اضف|أضف|صرفت)(\s|$)/.test(q) || /^مصروف/.test(q) || /سجله\s*مصروف|سجلها\s*مصروف/.test(q);
    if(expVerb && /(مصروف|مصاريف|صرفت)/.test(q) && !/(الغي|الغى|امسح|احذف|شيل|عدل|غير)/.test(q) && typeof aiEmitAction === "function"){
      var nsE = nums(q);
      if(nsE.length === 1){
        var amtE = nsE[0];
        var titleE = q.replace(/\d+/g, " ");
        for(var ti = 0; ti < 8; ti++){
          var nxt = titleE.replace(STOP_EXP, " ").replace(/\s+/g, " ").trim();
          if(nxt === titleE) break;
          titleE = nxt;
        }
        if(titleE && titleE.length <= 40 && titleE.length >= 2){
          try{ aiEmitAction({ type:"add_expense", title:titleE, amount:amtE, date:today() }); }catch(e){}
          return "أسجّل مصروف " + titleE + " بـ " + money(amtE) + "؟ البطاقة جاهزة فوق — أكّدها ويتسجل النهاردة.";
        }
      }
    }

    /* 2) مكسب منصة: «كسبت كام من نتفلكس الشهر ده» */
    if(/(كسبت|مكسب|مكسبي|ربحت|صافي|كسبان)/.test(q) && /(كام|قد ايه|قدايه|احسب)/.test(q) && !/(عميل|العملاء|العملا)/.test(q)){
      var keyP = null, labelP = null;
      Object.keys(aliases).forEach(function(k){ if(!keyP && q.indexOf(norm(k)) >= 0){ keyP = aliases[k]; labelP = k; } });
      if(!keyP){
        (state.platforms || []).forEach(function(pp){
          if(keyP) return;
          var nm = norm(pp.name || "");
          if(nm && q.indexOf(nm) >= 0){ keyP = nm; labelP = pp.name; }
        });
      }
      if(keyP){
        var revP = 0, costP = 0, rowsP = [];
        (state.subscriptions || []).forEach(function(x){
          if(String(x.status||"") === "cancelled") return;
          if(platOf(x).toLowerCase().indexOf(keyP) < 0) return;
          var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
          revP += (+x.price||0); costP += (+x.cost||0);
          rowsP.push("• " + ((cc && cc.name) || "عميل") + ": " + money(+x.price||0) + " (تكلفتك " + money(+x.cost||0) + ")");
        });
        (state.sales || []).forEach(function(x){
          var svcL = String(x.service||"").toLowerCase();
          if(svcL.indexOf(keyP) < 0) return;
          revP += (+x.amount||0);
          rowsP.push("• بيع لـ " + (x.customerName || "عميل") + ": " + money(+x.amount||0));
        });
        if(revP > 0){
          return "مكسبك من " + (labelP || keyP) + ": " + money(revP - costP) + " (دخل " + money(revP) + " − تكلفة " + money(costP) + ").\n" +
            rowsP.join("\n") +
            (revP - costP > 0 ? "\nأحسن منصة تكسب منها نسبيًا: " + Math.round((revP - costP) / revP * 100) + "% من الدخل." : "");
        }
        return "مفيش دخل مسجل على " + (labelP || keyP) + " لسه، فمفيش مكسب أحسبه.";
      }
    }

    /* 3) أقرب اشتراك للانتهاء */
    if(/(اقرب|أقرب|قريب)\s*(واحد|عميل|حد|اشتراك)?\s*(للانتهاء|لانتهاء|من الانتهاء|هيخلص|ينتهي)|مين\s*(هيخلص|هينتهي)\s*(الاول|قرب)/.test(q)){
      var allN = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled" && x.end; });
      var t0N = today();
      var subsN = allN.filter(function(x){ return String(x.end) >= t0N; });
      if(!subsN.length) subsN = allN;
      if(subsN.length){
        subsN.sort(function(a, b){ return String(a.end) < String(b.end) ? -1 : 1; });
        var nearN = subsN[0];
        var cN = customers().filter(function(c){ return c.id === nearN.customerId; })[0];
        var dN = daysTo(nearN.end);
        return "أقرب واحد للانتهاء: " + ((cN && cN.name) || "عميل") + " — " + platOf(nearN) + "، بينتهي " + fmtD(nearN.end) +
          (dN >= 0 ? " (باقي " + dN + " يوم)" : " (خلص من " + Math.abs(dN) + " يوم)") + ".\n" +
          "عليه " + money(Math.max(0, (+nearN.price||0) - (+nearN.paid||0))) + "، فكلمه قبل الميعاد بيوم.";
      }
      return "مفيش اشتراكات مسجلة عندك لسه.";
    }

    /* 4) تاريخ النهاردة وباقي الشهر */
    if(/(كام في الشهر|كام النهاردة|تاريخ النهاردة|انهي يوم|انهى يوم|باقي كام يوم|فاضل كام يوم|باقي في الشهر)/.test(q)){
      var tD = today();
      var dd = parseInt(tD.slice(8, 10), 10), mm = parseInt(tD.slice(5, 7), 10), yy = tD.slice(0, 4);
      var lastD = new Date(parseInt(yy, 10), mm, 0).getDate();
      var left = lastD - dd;
      var monthName = fmtD(tD).replace(/\s*\d{4}\s*$/, "").replace(/^\s*\d{1,2}\s*/, "").trim();
      return "النهاردة " + fmtD(tD) + " (اليوم " + dd + " من الشهر).\n" +
        "فاضل " + left + " يوم على آخر الشهر (" + lastD + " " + (monthName || "الشهر") + ").";
    }

    /* 5) مصاريف مرتبة من الأكبر للأصغر */
    if(/(مصاريف|مصروفات|مصروف)/.test(q) && /(مرتب|مرتبه|مرتبة|بالترتيب|من الاكبر|الاكبر للاصغر|الاكبر للأصغر|كلها|كلهم|قايمه|قائمة)/.test(q) && !/(الغي|امسح|احذف)/.test(q)){
      var exps = (state.expenses || []).slice();
      if(exps.length){
        exps.sort(function(a, b){ return (+b.amount||0) - (+a.amount||0); });
        var totE = 0;
        exps.forEach(function(e){ totE += (+e.amount||0); });
        return "مصاريفك من الأكبر للأصغر (" + exps.length + "):\n" +
          exps.map(function(e, i){ return (i + 1) + ") " + (e.title || "مصروف") + " — " + money(+e.amount||0) + " — " + fmtD(e.date); }).join("\n") +
          "\nالإجمالي " + money(totE) + ".";
      }
      return "مفيش مصاريف مسجلة لسه.";
    }

    /* 6) رد على طلب تأجيل: «خالد طلب ياجل الدفعة لأسبوع، اكتبلي رد» */
    if(/(ياجل|يأجل|تاجيل|تأجيل|يأخر|ياخر|يأجلها|ياجلها|يستني|يستنى)/.test(q) && /(اكتبلي|اكتب|رد|ارد|اقوله|اقولها|رساله|رسالة)/.test(q)){
      var cD = null;
      customers().forEach(function(c){ if(!cD && q.indexOf(norm(c.name)) >= 0) cD = c; });
      if(cD){
        var oweD = owedOf(cD);
        var wk = /(اسبوع|أسبوع|جمعه|جمعة)/.test(q) ? 7 : (/شهر/.test(q) ? 30 : 7);
        var newD = plusDays(today(), wk);
        return "جاهزة للنسخ — رد على طلب التأجيل:\n«" + cD.name + "، تمام، مش مشكلة. فاضل عليك " + money(oweD) +
          " وهأجلهالك " + (wk === 7 ? "أسبوع" : wk + " يوم") + " لحد " + fmtD(newD) +
          ". أنا بس بحسبها في السجلات، فلو ظرفك اتحسن قبل كده قولي وأنا أأكد الدفع على طول. شكرًا لتفهمك 🙏»\n" +
          "لو عايز تحسمها: التأجيل مرة أسهل من التأجيل المتكرر — لو بقى عادة، اربطه بموعد محدد.";
      }
    }

    /* 7) رسالة اعتذار */
    if(/(اعتذار|اعتذر|اسف|آسف)/.test(q) && /(اكتبلي|اكتب|رساله|رسالة|عايز)/.test(q) && !/(كل العملاء|للعملاء|للجميع|لكل)/.test(q)){
      var cA = null;
      customers().forEach(function(c){ if(!cA && q.indexOf(norm(c.name)) >= 0) cA = c; });
      return "جاهزة للنسخ — رسالة اعتذار" + (cA ? " لـ " + cA.name : "") + ":\n" +
        "«" + (cA ? cA.name + "، " : "") + "آسف على التأخير في الرد عليك، ومكانش قصدي. أنا شايف رسالتك ومحتاجك، والموضوع مش هيتكرر.\n" +
        "لو في حاجة مستعجلة قولي وأنا أخلصها النهاردة، وأي حاجة تانية أنا موجود في أي وقت. شكرًا لصبرك 🙏»";
    }

    /* 7ب) سؤال «ينفع يدفع كل شهرين بدل شهر» ورد عليه */
    if(/(كل شهرين|شهرين بدل|كل شهرين بدل|يدفع كل شهرين|دفع كل شهرين)/.test(q) && /(ارد|رد|اكتبلي|اكتب|اقوله|اقولها|ازاي|إزاي|ينفع)/.test(q)){
      var cT = null;
      customers().forEach(function(c){ if(!cT && q.indexOf(norm(c.name)) >= 0) cT = c; });
      if(cT){
        var subT = (state.subscriptions || []).filter(function(x){ return x.customerId === cT.id && String(x.status||"") !== "cancelled"; })[0];
        var monthlyT = subT ? (+subT.price||0) : 0;
        var owedT = owedOf(cT);
        return "ينفع، بس بشرطين تحميهم في السجلات:\n" +
          "• المبلغ يبقى " + money(monthlyT * 2) + " كل شهرين (مش " + money(monthlyT) + " كل شهر) — يعني نفس الإجمالي على السنة.\n" +
          "• الميعاد ثابت كل شهرين من نفس اليوم (" + (subT ? fmtD(subT.end) : "بداية الشهر") + ").\n" +
          "رد جاهز: «" + cT.name + "، تمام ينفع تدفع كل شهرين — المبلغ " + money(monthlyT * 2) +
          " كل شهرين، وأول ميعاد " + fmtD(plusDays(today(), 60)) + ". عندك دلوقتي " + money(owedT) + " لسه، فبنبدأ بيهم. أي ظرف طارئ قولي وأنا أظبطها معاك.»\n" +
          "ملاحظة: ده اتفاق دفع مش تغيير في السجلات — لحد ما توافق، الفواتير بتفضل شهرية.";
      }
    }

    /* 8) توقع بعميل جديد بسعره */
    if(/(لو|اذا|إذا)\s*(جبت|ضميت|زودت|دخلت)\s*(عميل|واحد|٢ عميل|عميلين)/.test(q) && /(كام|هيبقى|هيبقي|يبقى)/.test(q)){
      var nsN = nums(q);
      var priceN = nsN.length ? nsN[0] : 0;
      if(priceN > 0){
        var recNow = 0;
        (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") recNow += (+x.price||0); });
        return "لو جبت عميل جديد بـ " + money(priceN) + " في الشهر:\n" +
          "• العملاء: " + customers().length + " → " + (customers().length + 1) + "\n" +
          "• الدخل الشهري المتكرر: " + money(recNow) + " → " + money(recNow + priceN) + "\n" +
          "• في السنة: +" + money(priceN * 12) + " لو فضل معاك.";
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

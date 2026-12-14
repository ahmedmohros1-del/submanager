/* app74: نص دفعة قدام، رفع سعر لعميل معيّن، صافي الشهر، رد على طلب إلغاء،
   مصروف بتاريخ بكرة/امبارح، تحصيل النهاردة لو دفع، ورسالة تهنئة.
   بيتحمّل بعد app73 ويلف sendChat. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app74) return;
  window.__app74 = 1;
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
  function plusDays(d, n){
    try{ if(typeof window.addDays === "function") return window.addDays(d, n); }catch(e){}
    var p = String(d).split("-");
    var dt = new Date(parseInt(p[0],10), parseInt(p[1],10) - 1, parseInt(p[2],10));
    dt.setDate(dt.getDate() + n);
    return dt.getFullYear() + "-" + ("0" + (dt.getMonth()+1)).slice(-2) + "-" + ("0" + dt.getDate()).slice(-2);
  }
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
  function namedCusts(q){
    var out = [];
    customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) out.push(c); });
    return out;
  }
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
  var STOP_EXP = /(^|\s)(سجل|تسجل|اسجل|أسجل|سجللي|سجلي|سجله|سجلها|سجلهم|ضيف|اضف|أضف|مصروف|مصاريف|صرفت|دفعت|جنيه|جنية|جنيها|جنيهاً|ج\.م|على|علي|في|بـ|ب|النهارده|النهاردة|اليوم|امبارح|بكره|بكرة|بعد|الشهر|شهر|ده|دي|الاسبوع|الأسبوع|الجاي|الجاية|كمان|برضه|بقى|خلاص|من|عشان|عايز|عاوز|محتاج|ممكن|لو|سمحت|انا|أنا|كان|كانت)(\s|$)/g;

  function monthRange(){
    var t = today();
    return { from: t.slice(0, 8) + "01", to: t, t: t };
  }

  function answer(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q) return "";

    /* 1) مصروف بتاريخ بكرة/امبارح */
    var expVerb = /(^|\s)(سجل|سجللي|سجلي|سجله|ضيف|اضف|أضف|صرفت)(\s|$)/.test(q) || /سجله\s*مصروف|سجلها\s*مصروف/.test(q);
    if(expVerb && /(مصروف|مصاريف|صرفت)/.test(q) && !/(الغي|الغى|امسح|احذف|شيل|عدل|غير)/.test(q) && typeof aiEmitAction === "function"){
      var nsE = nums(q);
      if(nsE.length === 1){
        var amtE = nsE[0];
        var dateE = today(), whenE = "النهاردة";
        if(/بعد بكره|بعد بكرة/.test(q)){ dateE = plusDays(today(), 2); whenE = fmtD(dateE); }
        else if(/بكره|بكرة/.test(q)){ dateE = plusDays(today(), 1); whenE = fmtD(dateE); }
        else if(/امبارح/.test(q)){ dateE = plusDays(today(), -1); whenE = fmtD(dateE); }
        var titleE = q.replace(/\d+/g, " ");
        for(var ti = 0; ti < 8; ti++){
          var nxt = titleE.replace(STOP_EXP, " ").replace(/\s+/g, " ").trim();
          if(nxt === titleE) break;
          titleE = nxt;
        }
        if(titleE && titleE.length <= 40 && titleE.length >= 2){
          try{ aiEmitAction({ type:"add_expense", title:titleE, amount:amtE, date:dateE }); }catch(e){}
          return "أسجّل مصروف " + titleE + " بـ " + money(amtE) + " بتاريخ " + whenE + "؟ البطاقة جاهزة فوق — أكّدها ويتسجل.";
        }
      }
    }

    /* 2) نص دفعة قدام: «لو محمود دفع النص بكره، فاضل عليه كام» */
    if(/(يدفع|دفع|هيدفع|تدفع)\s*(النص|نصف)/.test(q) && !/(مشي|ساب|راح)/.test(q)){
      var cH = null;
      customers().forEach(function(c){ if(!cH && q.indexOf(norm(c.name)) >= 0) cH = c; });
      if(cH){
        var owH = owedOf(cH);
        var halfH = Math.round(owH / 2);
        return "لو " + cH.name + " دفع النص (" + money(halfH) + ") من " + money(owH) + ":\n" +
          "• يبقى فاضل عليه " + money(owH - halfH) + ".\n" +
          "• والتحصيل يبقى " + money(halfH) + " النهاردة" + (/بكره|بكرة/.test(q) ? " لبكرة" : "") + ".\n" +
          "أول ما يدفع فعلاً قولي «" + cH.name + " دفع " + halfH + "» وأنا أعملك البطاقة.";
      }
    }

    /* 3) رفع سعر لعميل معيّن: «لو رفعت سعر سبوتيفاي ٢٠، سارة هتدفع كام» */
    var incC = q.match(/(?:رفعت|زودت|زوّدت|زود|عليت|كبرت|رفع)\s*(?:سعر)?\s*([\u0600-\u06FF\w]{2,20})\s*(?:بـ|ب)?\s*(\d{2,6})/);
    if(incC && /(هتدفع|هيدفع|تدفع|يدفع|هيبقي|هيبقى|يبقي|يبقى|السعر)/.test(q) && !/(مين|هيوافق|هيتأثر|هيزعل)/.test(q)){
      var keyC = aliasFor(incC[1]) || norm(incC[1]).replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
      var addC = parseInt(incC[2], 10);
      var named = namedCusts(q).filter(function(c){
        return subOf(c).some(function(x){ return platOf(x).toLowerCase().indexOf(keyC) >= 0; });
      });
      var targets = [];
      if(named.length){
        named.forEach(function(c){
          var s = subOf(c).filter(function(x){ return platOf(x).toLowerCase().indexOf(keyC) >= 0; })[0];
          targets.push({ n:c.name, old:(+s.price||0), paid:(+s.paid||0) });
        });
      } else {
        (state.subscriptions || []).forEach(function(x){
          if(String(x.status||"") === "cancelled") return;
          if(platOf(x).toLowerCase().indexOf(keyC) < 0) return;
          var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
          targets.push({ n:(cc && cc.name) || "عميل", old:(+x.price||0), paid:(+x.paid||0) });
        });
      }
      if(targets.length){
        var totAfter = 0;
        targets.forEach(function(x){ totAfter += x.old + addC; });
        return "بعد زيادة " + money(addC) + " على " + incC[1] + ":\n" +
          targets.map(function(x){ return "• " + x.n + ": " + money(x.old) + " → " + money(x.old + addC) + (x.paid > 0 ? " (دفع " + money(x.paid) + " بالفعل، فالفارق يتحسب في التجديد)" : ""); }).join("\n") +
          "\nإجمالي الشهر بعد الزيادة: " + money(totAfter) + ".\n" +
          "الزيادة دي مش هتتسجل لوحدها — لازم تغيّر سعر الخطة في المنصة أو تجدد بالسعر الجديد.";
      }
    }

    /* 4) صافي الشهر بعد المصاريف */
    if(/(صافي|صافى|ربح|مكسب)/.test(q) && /(الشهر|النهاردة|الفترة)/.test(q) && !/(منصة|نتفلكس|سبوتيفاي|شاهد)/.test(q)){
      var mr = monthRange();
      var collected = 0, billed = 0;
      (state.sales || []).forEach(function(x){
        if(String(x.date||"") < mr.from || String(x.date||"") > mr.to) return;
        billed += (+x.amount||0); collected += (+x.paid||0);
      });
      (state.subscriptions || []).forEach(function(x){
        if(String(x.start||"") < mr.from || String(x.start||"") > mr.to) return;
        billed += (+x.price||0); collected += (+x.paid||0);
      });
      var expM = 0;
      (state.expenses || []).forEach(function(e){ if(String(e.date||"") >= mr.from && String(e.date||"") <= mr.to) expM += (+e.amount||0); });
      var netM = collected - expM;
      return "صافي الشهر (من أول الشهر لحد " + fmtD(mr.t) + "):\n" +
        "• اللي اتحصّل: " + money(collected) + " من " + money(billed) + " مستحق\n" +
        "• المصاريف: " + money(expM) + "\n" +
        "• الصافي في إيدك: " + money(netM) + (netM < 0 ? " (مصاريف أكتر من التحصيل — حصّل المتأخرات)" : "") + "\n" +
        "• ولو حصّلت الباقي كله: " + money(billed - expM) + ".";
    }

    /* 5) رد على طلب إلغاء */
    if(/(يلغي|يلغى|هيلغي|هيلغى|الغاء|إلغاء|مش عايز يكمل|مش عاوز يكمل|عايز يسيب|عاوز يسيب)/.test(q) && /(ارد|رد|اكتبلي|اكتب|اقوله|اقولها|ازاي|إزاي)/.test(q)){
      var cQ = null;
      customers().forEach(function(c){ if(!cQ && q.indexOf(norm(c.name)) >= 0) cQ = c; });
      if(cQ){
        var sQ = subOf(cQ)[0];
        return "جاهزة للنسخ — رد على طلب إلغاء:\n«" + cQ.name + "، تمام، قرارك محترم وأنا مش هزعل. قبل ما نقفل، حابب أفهم إيه اللي مش عاجبك — السعر، الخدمة، ولا حاجة في الحساب؟\n" +
          "لو المشكلة السعر: أقدر أوقفه شهر بدل الإلغاء، أو أنزّلك على خطة أرخص.\n" +
          "ولو مصمم: هوقف الاشتراك " + (sQ ? fmtD(sQ.end) : "آخر الشهر") + " ومش هتتحاسب على اللي جاي، وأي مبلغ متبقي " + money(owedOf(cQ)) + " بيتسدد في ميعاده.\n" +
          "شكرًا إنك كنت معايا 🙏»\n" +
          "نصيحة: اسأله الأول عن السبب — أغلب الإلغاءات سببها حاجة صغيرة بتتحل في مكالمة.";
      }
    }

    /* 6) تحصيل النهاردة لو دفع: «لو سارة دفعت ١٠٠ النهاردة، اتحصل كام» */
    var hypM = q.match(/لو\s*([\u0600-\u06FF]{2,15})\s*(?:دفع|دفعت|هيدفع)\s*(\d{1,7})[^0-9]{0,12}(?:النهاردة|النهارده|اليوم)/);
    if(hypM && /(اتحصل|دخل|معايا|الخزنة|الخزنه)/.test(q)){
      var amtH = parseInt(hypM[2], 10);
      var gotToday = 0;
      (state.sales || []).forEach(function(x){ if(String(x.date||"") === today()) gotToday += (+x.paid||0); });
      (state.subscriptions || []).forEach(function(x){
        (x.history || []).forEach(function(h){ if(String(h.date||"") === today()) gotToday += (+h.price||0); });
      });
      var cHyp = findCust(hypM[1]);
      var nmHyp = (cHyp && cHyp.name) || norm(hypM[1]);
      return "اللي اتحصل النهاردة لحد دلوقتي: " + money(gotToday) + ".\n" +
        "لو " + nmHyp + " دفع " + money(amtH) + " النهاردة، يبقى الإجمالي " + money(gotToday + amtH) + ".\n" +
        "قولي «" + nmHyp + " دفع " + amtH + "» وأنا أعملك البطاقة.";
    }

    /* 7) رسالة تهنئة */
    if(/(تهني|تهنئ|مبروك|اهنئ|أهنئ|هنئ)/.test(q) && /(اكتبلي|اكتب|رساله|رسالة|عايز)/.test(q)){
      var cW = null;
      customers().forEach(function(c){ if(!cW && q.indexOf(norm(c.name)) >= 0) cW = c; });
      if(cW){
        var sW = subOf(cW)[0];
        return "جاهزة للنسخ — رسالة تهنئة" + (sW ? "" : "") + ":\n«" +
          (cW.name ? cW.name + "، " : "") + "مبروك 🎉 اشتراكك" + (sW ? " في " + platOf(sW) : "") + " بقى شغال رسمي، وأنا متابع معاك أي حاجة تحتاجها.\n" +
          "لو في أي مشكلة في الحساب كلمني على طول، وأي تجديد هبلغك قبلها بيوم. أهلاً بيك معانا 🙏»";
      }
      return "جاهزة للنسخ — رسالة تهنئة بعميل جديد:\n«مبروك 🎉 اشتراكك بقى شغال، وأنا متابع معاك. أي حاجة تحتاجها كلمني على طول، وأي تجديد هبلغك قبلها بيوم.»";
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

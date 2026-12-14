/* app70: أسئلة يومية عادية كمان — تفصيل مصاريف بالبند، من امتى العميل معايا،
   مين دفع النهاردة، التزامات الشهر لو وقفت، ملخص جاهز للإرسال، أسعار السوق،
   والشهر اللي فات. بيتحمّل بعد app69 ويلف sendChat. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app70) return;
  window.__app70 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){
    try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }
    catch(e){ return String(t||""); }
  }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  var aliases = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function aliasFor(w){
    var ww = norm(w || "").replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
    if(!ww) return null;
    if(aliases[ww]) return aliases[ww];
    var hit = null;
    Object.keys(aliases).forEach(function(k){ if(!hit && (k.indexOf(ww) === 0 || ww.indexOf(k) === 0)) hit = aliases[k]; });
    return hit;
  }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function today(){ try{ return todayStr(); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function ymd(d){
    var m = d.getMonth() + 1, dd = d.getDate();
    return d.getFullYear() + "-" + ("0" + m).slice(-2) + "-" + ("0" + dd).slice(-2);
  }
  function fmtD(d){ try{ return (typeof fmtDate === "function") ? fmtDate(d) : d; }catch(e){ return d; } }
  function findCust(t){
    var hit = null;
    var w = norm(t || "");
    customers().forEach(function(c){ if(!hit && w && (norm(c.name) === w || w.indexOf(norm(c.name)) >= 0)) hit = c; });
    return hit;
  }
  function billed(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){ if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.price||0); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.amount||0); });
    return t;
  }
  function paidOf(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){ if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.paid||0); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.paid||0); });
    return t;
  }
  function owedOf(c){ return Math.max(0, billed(c) - paidOf(c)); }
  function platOf(x){
    var n = x && x.platformName;
    if(!n && x){ var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0]; n = (p && p.name) || ""; }
    return String(n || "اشتراك");
  }
  function totalsFor(from, to, label){
    try{ if(typeof financeTotals === "function") return financeTotals({ from:from, to:to, label:label }); }catch(e){}
    return null;
  }
  function answer(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q) return "";
    /* نقل مكان في الحساب */
    if(/(ياخد|تاخد|واخد)\s*مكان\s*([\u0600-\u06FF]{2,15})/.test(q)){
      var seatM = q.match(/([\u0600-\u06FF]{2,15})\s*(?:عايز|عايزة|محتاج|محتاجة)?\s*(?:ياخد|تاخد|واخد)\s*مكان\s*([\u0600-\u06FF]{2,15})/);
      if(seatM){
        var cNew = findCust(seatM[1]), cOld = findCust(seatM[2]);
        if(cNew && cOld){
          var oldSub = (state.subscriptions || []).filter(function(x){ return x.customerId === cOld.id && String(x.status||"") !== "cancelled"; })[0];
          var newSub = (state.subscriptions || []).filter(function(x){ return x.customerId === cNew.id && String(x.status||"") !== "cancelled"; })[0];
          if(oldSub && !oldSub.accountId) return cOld.name + " مش مربوطة بحساب أصلاً، فمفيش مكان بيتنقل. " + (newSub ? cNew.name + " عنده " + platOf(newSub) + " بالفعل." : "لو تحب أسجل " + cNew.name + " على حسابك، قولي وأنا أعملك بطاقة.");
          if(!oldSub) return cOld.name + " مفيهوش اشتراك شغال، فمفيش مكان يتنقل منه. الحساب فاضي " + (function(){
            var free = 0;
            (state.accounts || []).forEach(function(a){ var used = (state.subscriptions || []).filter(function(x){ return x.accountId === a.id && String(x.status||"") !== "cancelled"; }).length; free += Math.max(0, (+a.seats||0) - used); });
            return free;
          })() + " مكان.";
          return "النقل نفسه من شاشة الاشتراكات: افتح اشتراك " + cOld.name + " وغيّر الحساب/العميل. عندي " + cOld.name + " على " + platOf(oldSub) + " و" + cNew.name + (newSub ? " على " + platOf(newSub) : " مش على أي اشتراك") + ".";
        }
      }
    }
    /* لو عميل ساب: كام عميل يفضل */
    var leaveM = q.match(/لو\s*([\u0600-\u06FF]{2,15})\s*(?:ساب|سابني|مشي|مشى|راح)/);
    if(leaveM && /(كام\s*عميل|يبقي\s*كام|هيبقي\s*كام|يفضل\s*كام)/.test(q)){
      var cLv = findCust(leaveM[1]);
      if(cLv) return "لو " + cLv.name + " ساب: يفضل عندك " + Math.max(0, customers().length - 1) + " عميل بدل " + customers().length +
        "، ودخلك ينقص " + money(billed(cLv)) + ".";
    }
    /* دخل من عميل: «امبارح دخلت ٤٠٠ من محمد» */
    var incM = q.match(/(?:دخلت|دخل|جالي|جالي من|استلمت|خدت)\s*(\d{2,6})[^0-9]{0,12}(?:من|علي|على)\s*([\u0600-\u06FF]{2,15})/);
    if(!incM) incM = q.match(/(\d{2,6})\s*(?:دخلوا|جالي)\s*(?:من)\s*([\u0600-\u06FF]{2,15})/);
    if(incM && typeof aiEmitAction === "function" && !/مصروف/.test(q)){
      var amtInc = parseInt(incM[1], 10);
      var nmInc = norm(incM[2]).replace(/[^\u0600-\u06FF]+$/, "");
      var cInc = findCust(nmInc) || null;
      var dateInc = today();
      if(/امبارح|البارحه/.test(q)){ var dInc = new Date(today() + "T00:00:00"); dInc.setDate(dInc.getDate() - 1); dateInc = ymd(dInc); }
      try{
        aiEmitAction({ type:"add_sale", customer:(cInc && cInc.name) || nmInc, service:"دخل", amount:amtInc, paidAmount:amtInc, date:dateInc });
      }catch(e){}
      return "دخل " + money(amtInc) + " من " + ((cInc && cInc.name) || nmInc) + " بتاريخ " + fmtD(dateInc) + " — سجلته كبيع مدفوع كامل، أكّد البطاقة فوق.";
    }
    /* أرخص / أغلى اشتراك */
    if(/(ارخص|أرخص|اقل|أقل|اغلى|أغلى|اكتر|أكتر)\s*(اشتراك|باقه|باقة|سعر)/.test(q)){
      var allPlans = [];
      (state.platforms || []).forEach(function(p){
        (p.plans || []).forEach(function(pl){ allPlans.push({ n:p.name, plan:(pl.name || "شهري"), price:(+pl.price||0) }); });
      });
      if(!allPlans.length) return "مفيش أسعار مسجلة عندك لسه.";
      var wantMax = /(اغلى|أغلى|اكتر|أكتر)/.test(q);
      allPlans.sort(function(a,b){ return wantMax ? b.price - a.price : a.price - b.price; });
      return (wantMax ? "أغلى" : "أرخص") + " اشتراك عندك: " + allPlans[0].n + " " + allPlans[0].plan + " بـ " + money(allPlans[0].price) +
        ".\nالأسعار كلها: " + allPlans.map(function(x){ return x.n + " " + money(x.price); }).join("، ") + ".";
    }
    /* آخر مرة حصّلت امتى */
    if(/(اخر|آخر)\s*مر[هة]\s*(حصّلت|حصلت|قبضت|استلمت)/.test(q)){
      var lastPaid = "";
      (state.sales || []).forEach(function(x){ if((+x.paid||0) > 0 && x.date && x.date > lastPaid) lastPaid = x.date; });
      (state.subscriptions || []).forEach(function(x){ (x.history || []).forEach(function(h){ if((+h.paid||0) > 0 && h.date && h.date > lastPaid) lastPaid = h.date; }); });
      if(!lastPaid) return "مفيش أي تحصيل مسجل عندي لسه.";
      var daysSince = 0;
      try{ daysSince = Math.round((new Date(today() + "T00:00:00") - new Date(lastPaid + "T00:00:00")) / 86400000); }catch(e){}
      return "آخر تحصيل مسجل: " + fmtD(lastPaid) + " — بقاله " + daysSince + " يوم.";
    }
    /* رسالة شكر */
    if(/(شكر|تحي[هة]|اشكر|أشكر)/.test(q) && /(رسال|اكتبلي|اكتب لي)/.test(q)){
      var cTh = null;
      customers().forEach(function(c){ if(!cTh && q.indexOf(norm(c.name)) >= 0) cTh = c; });
      if(cTh) return "جاهزة للنسخ — شكر لـ " + cTh.name + ":\n«شكراً " + cTh.name + " 🙏 التعامل معاك مريح، ولو في أي حاجة محتاجها في اشتراكك قولي وأنا ظابطها على طول.»";
    }
    /* تنبيه قبل ما حساب يخلص */
    if(/(تنبيه|فكرني|نبهني|افتكرني)/.test(q) && /(يخلص|هيخلص|ينتهي|ينتهى)/.test(q)){
      var accSoon = (state.accounts || []).filter(function(a){ return a.end; }).map(function(a){
        var d = 999; try{ d = Math.round((new Date(a.end + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000); }catch(e){}
        return { n:(a.name || a.platformName || "حساب"), p:(a.platformName || ""), end:a.end, d:d };
      }).sort(function(a,b){ return a.d - b.d; })[0];
      return "التنبيه نفسه مش بيتبعت من الشات. أسرع طريقة: حساباتي ← «تصدير للتقويم» بينزّل ملف فيه تنبيه قبل ٣ أيام وقبل يوم، وتستورده في تقويم جوجل." +
        (accSoon ? "\nأقرب حساب: " + accSoon.n + " (" + accSoon.p + ") بينتهي " + fmtD(accSoon.end) + " — باقي " + Math.max(0, accSoon.d) + " يوم." : "");
    }
    /* المصاريف الثابتة في الشهر */
    if(/(مصاريفي|مصاريف|مصروفات)\s*(?:ال)?(ثابت[هة]|شهري[هة]|اساسي[هة]|أساسي[هة])/.test(q)){
      var accCost2 = 0, subsCost2 = 0;
      (state.accounts || []).forEach(function(a){ accCost2 += (+a.renewalCost||0); });
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") subsCost2 += (+x.cost||0); });
      return "المصاريف الثابتة في الشهر:\n• تجديد الحسابات: " + money(accCost2) +
        "\n• تكلفة الاشتراكات: " + money(subsCost2) +
        "\n• الإجمالي: " + money(accCost2 + subsCost2) + " في الشهر (" + money((accCost2 + subsCost2) * 12) + " في السنة).";
    }
    /* دفعتين في رسالة واحدة */
    var twoPays = q.match(/([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(\d{1,6})[^0-9]{0,10}(امبارح|البارحه)[^0-9]{0,15}(\d{1,6})/);
    if(twoPays && typeof aiEmitAction === "function"){
      var cTp = findCust(twoPays[1]);
      if(cTp){
        var a1 = parseInt(twoPays[2], 10), a2 = parseInt(twoPays[4], 10);
        var dY2 = new Date(today() + "T00:00:00"); dY2.setDate(dY2.getDate() - 1);
        try{
          aiEmitAction({ type:"record_payment", customer:cTp.name, amount:a1 });
          aiEmitAction({ type:"record_payment", customer:cTp.name, amount:a2 });
        }catch(e){}
        return "عملتلك بطاقتين لـ " + cTp.name + ": " + money(a1) + " و" + money(a2) + " = " + money(a1 + a2) +
          ". أكّد الاتنين. (الدفعة الأولى كانت " + fmtD(ymd(dY2)) + "، فلو عايز تاريخها يتسجل صح قولي وأنا أسجلها لوحدها بتاريخها.)";
      }
    }
    /* عميل مش هيدفع الشهر ده */
    if(/(مش فاضي|مش فاضى|مش قادر|مش هيدفع|هيأجل|هياجل|هيأجلها|مش هيدفعلي)\s*(?:يدفع|الدفع|يدفعلي)?/.test(q) && /(دفع|الدفع)/.test(q)){
      var cNp2 = null;
      customers().forEach(function(c){ if(!cNp2 && q.indexOf(norm(c.name)) >= 0) cNp2 = c; });
      if(cNp2){
        var owNp = owedOf(cNp2);
        return cNp2.name + " مش هيدفع الشهر ده — عليه " + money(owNp) + ".\n" +
          "الأنضف: قسّمها «" + (owNp >= 200 ? money(Math.round(owNp/2)) + " النهاردة و" + money(owNp - Math.round(owNp/2)) + " الشهر الجاي" : "على قسطين") + "» واكتبها ملاحظة على العميل،\n" +
          "ولو مفيش استجابة، اوقف الخدمة قبل ما تكمل عليه. تحب أسجل الملاحظة؟";
      }
    }
    /* اشتراكات مش متسجلة على حساب */
    if(/(اشتراكات|اشتراك)\s*(اللي|الي)?\s*(مش|غير)\s*(متسجل[هة]|مسجل|مربوط|علي حساب|على حساب)/.test(q)){
      var orphan = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled" && !x.accountId; });
      if(!orphan.length) return "كل الاشتراكات الشغالة مربوطة على حسابات ✅";
      return "اشتراكات من غير حساب (" + orphan.length + "):\n" + orphan.map(function(x){
        var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
        return "• " + ((cc && cc.name) || "عميل") + " — " + platOf(x) + " — " + money(x.price);
      }).join("\n") + "\nاربطها بحساب من شاشة الحسابات عشان تعرف الأماكن الفاضية.";
    }
    /* سعر لشخصين على نفس الحساب */
    if(/(سعر|بكام|تكلف[هة])/.test(q) && /(شخصين|اتنين|٢|2)\s*(علي|على|في)?\s*(نفس)?\s*(الحساب|حساب)/.test(q)){
      var plW = null;
      Object.keys(aliases).forEach(function(k){ if(!plW && q.indexOf(k) >= 0) plW = aliases[k]; });
      if(!plW){
        q.split(/[^\u0600-\u06FF\w]+/).forEach(function(w){ if(!plW && w){ var a = aliasFor(w); if(a) plW = a; } });
      }
      var plS = plW ? (state.platforms || []).filter(function(p){ return String(p.name||"").toLowerCase().indexOf(plW) >= 0; })[0] : null;
      if(plS && plS.plans && plS.plans.length){
        var plan0 = plS.plans[0];
        var seats0 = (+plan0.seats||0) || 1;
        var perSeat = Math.round((+plan0.price||0) / seats0);
        return plS.name + ": الباقة " + money(plan0.price) + " على " + seats0 + " أماكن، يعني " + money(perSeat) +
          " للشخص. شخصين = " + money(perSeat * 2) + " (والتكلفة عليك " + money(plan0.cost) + " للحساب كله).";
      }
    }
    /* مزاج حلو */
    if(/(مبسوط|الحمد لله|ربنا يكرم|ماشي كويس|الشغل ماشي|تمام كده)/.test(q) && !/(\?|كام|مين|ازاي|إزاي)/.test(q)){
      var tM = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      return "ربنا يزيدك يا أحمد 🙌 " + (tM ? "الشهر ده ربحك " + money(tM.profit) + " والمحصّل " + money(tM.paid) + "." : "") +
        " لو حابب، أقدر أقولك أسرع حاجة تكسب منها الأسبوع ده.";
    }
    /* إغلاق كلام ودّي */
    if(/^(النهارده فاتت علي خير|النهاردة فاتت على خير|تسلم|شكرا|شكرًا|ميرسي|تمام كده|خلاص كده|ده كفايه|ده كفاية)/.test(q) || /(فاتت علي خير|فاتت على خير)/.test(q)){
      return "تسلم يا أحمد 🙌 لو احتجت أي رقم أو أي حاجة تتسجل، أنا هنا.";
    }
    /* سؤال إزاي أسجل حاجة */
    if(/(ازاي|إزاي|كيف)\s*(اسجل|أسجل|اضيف|أضيف|احسب|أحسب)/.test(q)){
      return "من الشات: «صرفت ٢٠٠ نت» أو «سجل بيع نتفلكس ٤٠٠ لخالد دفع ٢٠٠» وأنا أعملك بطاقة تأكيد.\n" +
        "أو من الشاشات: المصاريف ← إضافة مصروف، المبيعات ← إضافة بيع.\n" +
        "أي مصروف شخصي (نت البيت، موبايل) سجله كمصروف عادي، بس سمّيه باسم واضح عشان تفرقه عن مصاريف الشغل.";
    }
    /* تحقق من دفعة امبارح */
    var yPayM = q.match(/دفع(?!ت)\s*(\d{1,6})[^0-9]{0,12}(امبارح|امبارحه|البارحه)/);
    if(yPayM && /(صح|بص|اتأكد|اتاكد|مظبوط|كده)/.test(q)){
      var cYp = null;
      customers().forEach(function(c){ if(!cYp && q.indexOf(norm(c.name)) >= 0) cYp = c; });
      var amtY = parseInt(yPayM[1], 10);
      var dYp = new Date(today() + "T00:00:00"); dYp.setDate(dYp.getDate() - 1);
      var yStr = ymd(dYp);
      var paidYp = 0, det = [];
      (state.sales || []).forEach(function(x){ if(String(x.date||"") === yStr && (!cYp || norm(x.customerName||"") === norm(cYp.name)) && (+x.paid||0) > 0){ paidYp += (+x.paid||0); det.push((x.customerName||"") + " " + money(x.paid)); } });
      (state.subscriptions || []).forEach(function(x){
        if(cYp && x.customerId !== cYp.id) return;
        (x.history || []).forEach(function(h){ if(String(h.date||"") === yStr && (+h.paid||0) > 0){ paidYp += (+h.paid||0); var cc = customers().filter(function(c){ return c.id === x.customerId; })[0]; det.push(((cc && cc.name) || "عميل") + " " + money(h.paid)); } });
      });
      return "المسجل امبارح (" + fmtD(yStr) + "): " + money(paidYp) + (det.length ? " — " + det.join("، ") : "") + ".\n" +
        (paidYp === amtY ? "أيوه، " + money(amtY) + " مطابق للمسجل ✅" : "مش مطابق للـ" + money(amtY) + " اللي بتقوله، فمش هسجل حاجة على الكلام.");
    }
    /* بيع بدفع نص المبلغ */
    var halfM = q.match(/([\u0600-\u06FF]{2,15})\s*(?:اشتري|اشترى|اشترت|شتري|شترى|باع|باعت|اشترك)\s*(?:لي|لى)?\s*([\u0600-\u06FF\w]{2,20})?\s*(?:شهرين|شهر|\d+\s*شهور)?\s*(?:بـ|ب|بسعر)?\s*(\d{2,6})\s*و?\s*دفع\s*(نص|نصف|نصهم|نصفهم)/);
    if(halfM && typeof aiEmitAction === "function"){
      var cH = findCust(halfM[1]);
      var amtH = parseInt(halfM[3], 10);
      var paidH = Math.round(amtH / 2);
      var plH = halfM[2] ? aliasFor(halfM[2]) : null;
      var svcH = "اشتراك";
      if(plH){ var plObjH = (state.platforms || []).filter(function(pp){ return String(pp.name||"").toLowerCase().indexOf(plH) >= 0; })[0]; svcH = (plObjH && plObjH.name) || halfM[2]; }
      else if(halfM[2]) svcH = halfM[2];
      try{ aiEmitAction({ type:"add_sale", customer:(cH && cH.name) || halfM[1], service:svcH, amount:amtH, paidAmount:paidH, date:today() }); }catch(e){}
      return "أسجّله: " + amtH + " جنيه، مدفوع " + paidH + " (النص)، والباقي " + (amtH - paidH) + " — أكّد البطاقة فوق.";
    }
    /* صافي الكسب من عميل */
    var netM = q.match(/(?:صافي|ربحي|مكسبي|كسبي)\s*(?:من|بتاع)\s*([\u0600-\u06FF]{2,15})/);
    if(netM){
      var cNt = findCust(netM[1]);
      if(cNt){
        var revN = 0, costN = 0;
        (state.subscriptions || []).forEach(function(x){ if(x.customerId === cNt.id && String(x.status||"") !== "cancelled"){ revN += (+x.price||0); costN += (+x.cost||0); } });
        var saleRev = 0;
        (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(cNt.name)) saleRev += (+x.amount||0); });
        if(!revN && !saleRev) return "مفيش حركات مسجلة مع " + cNt.name + " لسه، فمفيش كسب يتحسب.";
        return "صافي الكسب من " + cNt.name + ":\n• اشتراكات: " + money(revN) + " − تكلفة " + money(costN) + " = " + money(revN - costN) +
          (saleRev ? "\n• مبيعات: " + money(saleRev) : "") +
          "\n• الإجمالي: " + money((revN - costN) + saleRev) + (owedOf(cNt) > 0 ? " (ولسه عليه " + money(owedOf(cNt)) + ")" : "");
      }
    }
    /* عملاء جدد الأسبوع ده */
    if(/(الاسبوع|الأسبوع)\s*(ده|هذا)\s*(كام|قد ايه|قدايه)\s*(عميل|عملاء)\s*(جديد|جدد|جديدين)/.test(q) || /كام\s*(عميل|عميل جديد)\s*(جديد|جدد)/.test(q)){
      var cutoff = new Date(today() + "T00:00:00"); cutoff.setDate(cutoff.getDate() - 7);
      var cutStr = ymd(cutoff);
      var newOnes = [];
      customers().forEach(function(c){
        var first = "";
        (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name) && x.date && (!first || x.date < first)) first = x.date; });
        (state.subscriptions || []).forEach(function(x){ if(x.customerId === c.id && x.start && (!first || x.start < first)) first = x.start; });
        if(first && first >= cutStr) newOnes.push(c.name + " (" + fmtD(first) + ")");
      });
      if(!newOnes.length) return "مفيش عميل جديد في آخر ٧ أيام — عندك " + customers().length + " عميل إجمالي.";
      return "عملاء جداد آخر ٧ أيام (" + newOnes.length + "):\n" + newOnes.map(function(n2){ return "• " + n2; }).join("\n");
    }
    /* توقع بعد ٣ شهور */
    if(/بعد\s*(\d{1,2})\s*(شهور|شهر)/.test(q) && /(هبقى|هكون|هوصل|الدنيا مشيت|هكسب)/.test(q)){
      var monthsAhead = parseInt(q.match(/بعد\s*(\d{1,2})/)[1], 10) || 3;
      var t3 = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      if(t3){
        var perMonthProfit = (+t3.profit||0);
        var owed3 = 0; customers().forEach(function(c){ owed3 += owedOf(c); });
        return "لو الدنيا مشيت زي الشهر ده لمدة " + monthsAhead + " شهور:\n" +
          "• ربح متوقع " + money(perMonthProfit * monthsAhead) + " (" + money(perMonthProfit) + " في الشهر)\n" +
          "• لو حصّلت اللي عند العملاء كمان: + " + money(owed3) + "\n" +
          "• يعني الإجمالي المتوقع " + money(perMonthProfit * monthsAhead + owed3) + " — بشرط مفيش مصاريف جديدة.";
      }
    }
    /* اعتذار جماعي */
    if(/(اعتذار|رسال[هة] اعتذار)/.test(q) && /(كل العملاء|للعملاء|للجميع|لكل)/.test(q)){
      var withSubs = customers().filter(function(c){
        return (state.subscriptions || []).some(function(x){ return x.customerId === c.id && String(x.status||"") !== "cancelled"; }) ||
               (state.sales || []).some(function(x){ return norm(x.customerName||"") === norm(c.name); });
      });
      if(!withSubs.length) return "مفيش عملاء مسجلين أبعتلهم حاجة.";
      return "جاهزة للنسخ — رسالة لكل عميل باسمه:\n" + withSubs.map(function(c){
        return "• " + c.name + ": «أهلاً " + c.name + "، اعتذار عن أي تأخير حصل مننا. لو في أي حاجة مش مظبوطة عندك قولي وأنا أحلها على طول.»";
      }).join("\n");
    }

    /* دفعة أكبر من باقي الاشتراك ومعاه باقي مبيعات */
    var payBig = q.match(/([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(\d{1,6})/);
    if(payBig && !/(علي|على)\s*(البيع|المبيعات)/.test(q)){
      var cPb = findCust(payBig[1]);
      if(cPb){
        var subRem = 0, saleRem = 0;
        (state.subscriptions || []).forEach(function(x){ if(x.customerId === cPb.id && String(x.status||"") !== "cancelled") subRem += Math.max(0, (+x.price||0) - (+x.paid||0)); });
        (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(cPb.name)) saleRem += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
        var amtPb = parseInt(payBig[2], 10);
        if(subRem > 0 && saleRem > 0 && amtPb >= subRem + saleRem && typeof aiEmitAction === "function"){
          var subFull = (state.subscriptions || []).filter(function(x){ return x.customerId === cPb.id && String(x.status||"") !== "cancelled" && Math.max(0, (+x.price||0) - (+x.paid||0)) > 0; })[0];
          try{
            if(subFull){
              aiEmitAction({ type:"record_payment", customer:cPb.name, platform:platOf(subFull), amount:subRem });
            }
            aiEmitAction({ type:"sale_payment", customer:cPb.name, amount:saleRem });
          }catch(e){}
          return cPb.name + " عليه " + money(subRem + saleRem) + " — عملتلك بطاقتين: " + money(subRem) + " على الاشتراك و" + money(saleRem) + " على البيع. أكّد الاتنين ويبقى دافع كل حاجة ✅";
        }
        if(subRem > 0 && saleRem > 0 && amtPb > subRem){
          return cPb.name + " عليه " + money(subRem + saleRem) + " بالظبط: " + money(subRem) + " اشتراك و" + money(saleRem) + " مبيعات.\n" +
            "الدفعة " + money(amtPb) + " أكبر من باقي الاشتراك لوحده، فمش هينفع تتسجل على الاشتراك بس.\n" +
            "قولي: «دفعة على البيع " + money(saleRem) + "» للباقي، وأنا أسجل الاشتراك لوحده.";
        }
      }
    }
    /* تحقق من كلام العميل: «بيقولي انه دفع ٣٠٠ امبارح» */
    var claimM = q.match(/(?:بيقولي|بيقول|قالي|قالى|بيقلي|بيقولى)\s*(?:انه|إنه|ان|أن)\s*دفع(?!ت)\s*(\d{1,6})/);
    if(claimM && /(بص|اتأكد|اتاكد|صح|راجع|كده)/.test(q)){
      var cCl = null;
      customers().forEach(function(c){ if(!cCl && q.indexOf(norm(c.name)) >= 0) cCl = c; });
      if(cCl){
        var pdCl = paidOf(cCl), owCl = owedOf(cCl);
        var yD = ""; try{ var dY2 = new Date(today() + "T00:00:00"); dY2.setDate(dY2.getDate()-1); yD = ymd(dY2); }catch(e){}
        var paidY = 0;
        (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(cCl.name) && String(x.date||"") === yD) paidY += (+x.paid||0); });
        (state.subscriptions || []).forEach(function(x){
          if(x.customerId !== cCl.id) return;
          (x.history || []).forEach(function(h){ if(String(h.date||"") === yD) paidY += (+h.paid||0); });
        });
        return "اللي مسجل عندي: " + cCl.name + " دفع " + money(pdCl) + " إجمالي، وفاضل " + money(owCl) +
          ". امبارح (" + fmtD(yD) + ") مسجل " + money(paidY) + ".\n" +
          (paidY >= (+claimM[1]||0) ? "كلامه مطابق للمسجل ✅" : "كلامه مش مطابق — اللي مسجل امبارح " + money(paidY) + " بس، فمتسجلش دفعة على كلامه قبل ما تتأكد.");
      }
    }
    /* لو خالد دفع X بكره */
    var projPay = q.match(/لو\s*([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(\d{1,6})/);
    if(projPay && /(بكره|بكرة|الشهر الجاي|الشهر القادم|هيبقي|هيبقى)/.test(q)){
      var cPp = findCust(projPay[1]);
      if(cPp){
        var owPp = owedOf(cPp), amtPp = parseInt(projPay[2], 10);
        var after = Math.max(0, owPp - amtPp);
        return "لو " + cPp.name + " دفع " + money(amtPp) + ": كان عليه " + money(owPp) + "، ويبقى فاضل " + money(after) +
          (after === 0 ? " — يبقى دافع كل حاجة ✅" : "") + ".";
      }
    }
    /* الاشتراكات اللي بتخسر فيها */
    if(/(الاشتراكات|اشتراكات)\s*(اللي|الي)\s*(بتخسر|خسران|مش مكسباني|بتبقى خسار[هة])/.test(q) || /(بتخسر)\s*(فيها|فيهم)/.test(q)){
      var loss = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var ccL = customers().filter(function(c){ return c.id === x.customerId; })[0];
        var margin = (+x.price||0) - (+x.cost||0);
        if(margin < 0 || (+x.paid||0) < (+x.price||0)) loss.push({ n:(ccL && ccL.name) || "عميل", p:platOf(x), m:margin, left:Math.max(0, (+x.price||0) - (+x.paid||0)) });
      });
      if(!loss.length) return "مفيش اشتراك خسران دلوقتي — كل الاشتراكات الشغالة بتكسب ✅";
      return "اشتراكات محتاجة مراجعة (" + loss.length + "):\n" + loss.map(function(x){
        return "• " + x.n + " — " + x.p + " — مكسب " + money(x.m) + (x.left > 0 ? "، ولسه فاضل " + money(x.left) : "");
      }).join("\n");
    }
    /* حساباتي في سطرين */
    if(/(حساباتي|ارقامي|أرقامي|ملخص سريع|صور[هة] سريع[هة])/.test(q) && /(كلها|سطر|بسرعة|سريع)/.test(q)){
      var tQ = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      var owQ = 0; customers().forEach(function(c){ owQ += owedOf(c); });
      if(tQ) return "السطر الأول: مبيعات " + money(tQ.sales) + " — محصّل " + money(tQ.paid) + " — مصاريف " + money(tQ.expTotal) + " — ربح " + money(tQ.profit) + ".\n" +
        "السطر التاني: " + customers().length + " عميل، ولسه عندهم " + money(owQ) + ".";
    }
    /* قايمة قبل السفر */
    if(/(هسافر|مسافر|سفر)/.test(q) && /(قايم|قائم|ليست|اعمللي|باللي)/.test(q)){
      var owedT = customers().map(function(c){ return { n:c.name, o:owedOf(c) }; }).filter(function(x){ return x.o > 0; }).sort(function(a,b){ return b.o - a.o; });
      var dueT = (state.subscriptions || []).filter(function(x){
        if(String(x.status||"") === "cancelled") return false;
        var d = 999; try{ d = Math.round((new Date(x.end + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000); }catch(e){}
        return d <= 10;
      }).map(function(x){
        var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
        return ((cc && cc.name) || "عميل") + " — " + platOf(x);
      });
      var lines = [];
      if(owedT.length) lines.push("حصّل قبل السفر: " + owedT.map(function(x){ return x.n + " (" + money(x.o) + ")"; }).join("، "));
      if(dueT.length) lines.push("هيخلص خلال ١٠ يوم: " + dueT.join("، "));
      lines.push("قول لأي عميل جديد إنك مسافر وامتى ترجع، وسجّل أي مصاريف سفر أول ما ترجع.");
      return "قايمة قبل السفر:\n" + lines.map(function(l, i){ return (i+1) + ") " + l; }).join("\n");
    }
    /* مصاريفي أكتر من دخلي */
    if(/(مصاريفي|المصاريف|مصروفي)\s*(اكتر|أكتر|اقل|أقل|زيادة|اكبر|أكبر)\s*من\s*(دخلي|دخلى|الدخل|ايرادي|إيرادي)/.test(q)){
      var tX = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      if(tX){
        var exX = (+tX.expTotal||0) + (+tX.costTotal||0), inX = (+tX.sales||0);
        return "الشهر ده: دخل " + money(inX) + " ومصاريف (مع تكلفة الاشتراكات) " + money(exX) + " — " +
          (exX > inX ? "المصاريف أكتر من الدخل، يعني بتشتغل بخسارة." : "الدخل أكتر بـ " + money(inX - exX) + " ✅");
      }
    }
    /* تحقق: «سارة اشتركت في نتفلكس؟» */
    var chkPl = q.match(/([\u0600-\u06FF]{2,15})\s*(?:اشتركت|مشترك|عاملة اشتراك|عندها اشتراك)\s*(?:في|علي|على)?\s*([\u0600-\u06FF\w]{2,20})/);
    if(chkPl && /(صح|بص|متأكد|متاكد|كده)/.test(q)){
      var cV = findCust(chkPl[1]);
      if(cV){
        var askP = norm(chkPl[2]);
        var askKey = null;
        Object.keys(aliases).forEach(function(k){ if(!askKey && (k.indexOf(askP) === 0 || askP.indexOf(k) === 0)) askKey = aliases[k]; });
        if(!askKey) askKey = askP;
        var mine = (state.subscriptions || []).filter(function(x){ return x.customerId === cV.id && String(x.status||"") !== "cancelled"; });
        var onIt = mine.filter(function(x){ return platOf(x).toLowerCase().indexOf(askKey) >= 0; });
        if(onIt.length) return "أيوه، " + cV.name + " على " + platOf(onIt[0]) + " — بدأ " + fmtD(onIt[0].start) + " وبينتهي " + fmtD(onIt[0].end) + ".";
        return "لأ، " + cV.name + " مش على " + chkPl[2] + " في المسجل عندي" + (mine.length ? " — هي على " + mine.map(function(x){ return platOf(x); }).join(" و ") + " بس." : ".");
      }
    }
    /* بقالي كام يوم مشوفتش عميل */
    var sinceSee = q.match(/بقال[يى]\s*(\d{0,3})\s*(?:يوم)?\s*(?:مشوفتش|مكلمتش|ماكلمتش|متواصلتش)\s*([\u0600-\u06FF]{2,15})/);
    if(!sinceSee) sinceSee = q.match(/(?:مشوفتش|مكلمتش|ماكلمتش)\s*([\u0600-\u06FF]{2,15})/);
    if(sinceSee){
      var nameSee = sinceSee[2] || sinceSee[1];
      var cSee = findCust(nameSee);
      if(cSee){
        var lastD = "";
        (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(cSee.name) && x.date && x.date > lastD) lastD = x.date; });
        (state.subscriptions || []).forEach(function(x){
          if(x.customerId !== cSee.id) return;
          if(x.start && x.start > lastD) lastD = x.start;
          (x.history || []).forEach(function(h){ if(h.date && h.date > lastD) lastD = h.date; });
        });
        if(lastD){
          var daysSee = 0;
          try{ daysSee = Math.round((new Date(today() + "T00:00:00") - new Date(lastD + "T00:00:00")) / 86400000); }catch(e){}
          return "آخر حركة مسجلة مع " + cSee.name + " كانت " + fmtD(lastD) + " — يعني بقالك " + daysSee + " يوم. ولسه عليه " + money(owedOf(cSee)) + ".";
        }
        return "مفيش حركات مسجلة مع " + cSee.name + " لسه، فمش عارف أحسب آخر مرة.";
      }
    }
    /* فرق بين المسجل وكلام العميل */
    var diffM = q.match(/([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(\d{1,6})[^0-9]{0,25}(?:كتبلي|قالي|بيقول|بيقلي)[^0-9]{0,20}(\d{1,6})/);
    if(diffM){
      var cDf = findCust(diffM[1]);
      if(cDf){
        var said = parseInt(diffM[3], 10), real = parseInt(diffM[2], 10);
        var diff = Math.abs(said - real);
        return "المسجل عندي: " + cDf.name + " دفع " + money(real) + " (إجمالي " + money(paidOf(cDf)) + " وفاضل " + money(owedOf(cDf)) + ").\n" +
          "اللي هو بيقوله: " + money(said) + " — الفرق " + money(diff) + ".\n" +
          "المسجل هو اللي بيتحسب، ومش هسجل حاجة على كلامه؛ لو عايز تثبت الدفعة قولي «" + cDf.name + " دفع " + money(diff) + "» وأنا أعملك بطاقة.";
      }
    }
    /* لو كل عميل دفع X زيادة */
    var perM = q.match(/لو\s*(?:كل\s*عميل|الكل|كلهم)\s*دفع(?!ت)\s*(\d{1,6})/);
    if(perM && /(هكسب|اكسب|أكسب|هيبقي|هيبقى|الزيادة|زياده)/.test(q)){
      var extra = parseInt(perM[1], 10);
      var nC = customers().length;
      var tY = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      if(nC > 0 && extra > 0){
        return "لو كل عميل دفع " + money(extra) + " زيادة: " + nC + " عميل × " + money(extra) + " = " + money(extra * nC) +
          " زيادة في الشهر" + (tY ? "، والمحصّل يبقى " + money((+tY.paid||0) + extra * nC) + " بدل " + money(+tY.paid||0) : "") + ".";
      }
    }
    /* قايمة أسعار للعملاء */
    if(/(قايم|قائم|ليست)[ةه]?\s*(اسعار|أسعار)|(اسعار|أسعار)\s*(ابعت|أبعت|للعملاء|جاهزة)/.test(q)){
      var pls = (state.platforms || []).filter(function(p){ return p.active !== false; });
      if(!pls.length) return "مفيش منصات وأسعار مسجلة عندك لسه.";
      var lines = [];
      pls.forEach(function(p){
        (p.plans || []).forEach(function(pl){
          lines.push("• " + p.name + " — " + (pl.name || "شهري") + ": " + money(pl.price));
        });
        if(!(p.plans || []).length) lines.push("• " + p.name + " — السعر مش مسجل");
      });
      return "قايمة أسعار جاهزة للنسخ:\n" + lines.join("\n") + "\n(الأسعار دي من اللي مسجله عندك، عدّلها لو غيّرت.)";
    }
    /* عميل عايز يخش على منصة: ينفع؟ */
    if(/(تخش|تشترك|يدخل|يشترك)/.test(q) && /(ينفع|ممكن|متاح|فيه مكان)/.test(q)){
      var cJ = null;
      customers().forEach(function(c){ if(!cJ && q.indexOf(norm(c.name)) >= 0) cJ = c; });
      var pjWordM = q.match(/(?:تخش|تشترك|يدخل|يشترك)\s*(?:علي|على|في)?\s*(?:حساب|اشتراك)?\s*([\u0600-\u06FF]{2,20}|[A-Za-z]{2,20})/);
      if(cJ && pjWordM){
        var pjWord = norm(pjWordM[1]).replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
        var pjKey = null;
        Object.keys(aliases).forEach(function(k){ if(!pjKey && (k.indexOf(pjWord) === 0 || pjWord.indexOf(k) === 0)) pjKey = aliases[k]; });
        if(!pjKey) pjKey = pjWord;
        var pj = (state.platforms || []).filter(function(p){ return String(p.name||"").toLowerCase().indexOf(pjKey) >= 0; })[0];
        var hasIt = (state.subscriptions || []).some(function(x){ return x.customerId === cJ.id && String(x.status||"") !== "cancelled" && platOf(x).toLowerCase().indexOf(pjKey) >= 0; });
        if(hasIt) return "أيوه، " + cJ.name + " أصلاً على " + (pj ? pj.name : pjWordM[1]) + " — مش محتاجة اشتراك جديد.";
        var freeSeats = 0;
        (state.accounts || []).forEach(function(a){
          if(String(a.platformName||"").toLowerCase().indexOf(pjKey) >= 0){
            var used = (state.subscriptions || []).filter(function(x){ return x.accountId === a.id && String(x.status||"") !== "cancelled"; }).length;
            freeSeats += Math.max(0, (+a.seats||0) - used);
          }
        });
        var priceTxt = (pj && pj.plans && pj.plans[0]) ? money(pj.plans[0].price) : "سعر مش مسجل";
        return cJ.name + " مش على " + (pj ? pj.name : pjWordM[1]) + " دلوقتي. " +
          (freeSeats > 0 ? "فيه " + freeSeats + " مكان فاضي على حسابك، فتنفع على طول. " : "مفيش مكان فاضي على الحساب، فهتحتاج حساب تاني. ") +
          "السعر " + priceTxt + ".";
      }
    }
    /* متابعة بكره */
    var followM = q.match(/([\u0600-\u06FF]{2,15})\s*(?:مش رد|مردش|مكلمنيش|مجاليش|مش بيرد)/);
    if(followM && /(متابع[هة]|بكره|بكرة|فكرني|افتكرني)/.test(q)){
      var cF = findCust(followM[1]);
      if(cF){
        var noteF = "متابعة بكره (" + fmtD(today()) + ") — مش بيرد";
        cF.notes = (String(cF.notes || "") ? String(cF.notes || "") + " | " : "") + noteF;
        try{ if(typeof persist === "function") persist(); if(typeof render === "function") render(); }catch(e){}
        return "سجلت متابعة على " + cF.name + ": «" + noteF + "». " +
          (owedOf(cF) > 0 ? "وهو عليه " + money(owedOf(cF)) + "، فالمكالمة الجاية تبقى عن الفلوس دي." : "ومش عليه أي باقي دلوقتي.");
      }
    }
    /* اشرحلي ببساطة */
    if(/(مش فاهم|مش فاهمة|اشرحلي|اشرح لي|وضحلي|ببساطة|ببساطه)/.test(q) && /(ارقام|أرقام|حسابات|فلوس|الدنيا)/.test(q)){
      var tZ = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      var owZ = 0; customers().forEach(function(c){ owZ += owedOf(c); });
      if(tZ) return "ببساطة: بعت بـ " + money(tZ.sales) + " الشهر ده.\n" +
        "منها اتقبض " + money(tZ.paid) + "، وفاضل عند الناس " + money(owZ) + ".\n" +
        "صرفت " + money(tZ.expTotal) + " وتكلفة الاشتراكات " + money(tZ.costTotal) + "، فكسبت " + money(tZ.profit) + ".\n" +
        "يعني كل ١٠٠ جنيه بتبيعها، بيفضل معاك " + (tZ.sales ? Math.round(tZ.profit / tZ.sales * 100) : 0) + " جنيه.";
    }
    /* مصاريف الشهر بالبند */
    if(/(مصاريف|مصروفات)/.test(q) && /(بند|بنود|بالبند|على ايه|علي ايه|تفصيل|كل بند)/.test(q)){
      var mExp = (state.expenses || []).filter(function(x){ return String(x.date||"").slice(0,7) === today().slice(0,7); });
      if(!mExp.length) return "مفيش مصاريف مسجلة الشهر ده لسه.";
      var byCat = {};
      mExp.forEach(function(x){ var k = x.category || x.title || "غير مصنف"; byCat[k] = (byCat[k] || 0) + (+x.amount||0); });
      var rows = Object.keys(byCat).sort(function(a,b){ return byCat[b] - byCat[a]; });
      var sumExp = 0; rows.forEach(function(k){ sumExp += byCat[k]; });
      return "مصاريف الشهر (" + money(sumExp) + ") بالبند:\n" + rows.map(function(k){
        return "• " + k + ": " + money(byCat[k]);
      }).join("\n");
    }

    /* مين دفع النهاردة */
    if(/(مين|حد|فيه حد)\s*(دفع|سدد)/.test(q) && /(النهاردة|النهارده|اليوم)/.test(q)){
      var t0 = today(), pays = [];
      (state.sales || []).forEach(function(x){ if(String(x.date||"") === t0 && (+x.paid||0) > 0) pays.push(x.customerName + " — " + money(x.paid)); });
      (state.subscriptions || []).forEach(function(x){
        (x.history || []).forEach(function(h){ if(String(h.date||"") === t0 && (+h.paid||0) > 0){
          var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
          pays.push(((cc && cc.name) || "عميل") + " — " + money(h.paid));
        } });
      });
      if(!pays.length) return "محدش دفع النهاردة لسه.";
      return "دفعوا النهاردة (" + pays.length + "):\n" + pays.map(function(p){ return "• " + p; }).join("\n");
    }

    /* العميل بقاله قد ايه معايا */
    var sinceM = q.match(/([\u0600-\u06FF]{2,15})\s*(?:بقاله|بقى|معايا|من امتي|من امتى)/);
    if(sinceM && /(بقاله|من امتي|من امتى|قد ايه|قدايه)/.test(q)){
      var cS = findCust(sinceM[1]);
      if(cS){
        var dates = [];
        (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(cS.name) && x.date) dates.push(x.date); });
        (state.subscriptions || []).forEach(function(x){ if(x.customerId === cS.id && x.start) dates.push(x.start); });
        dates.sort();
        if(dates.length){
          var d0 = dates[0], days = 0;
          try{ days = Math.round((new Date(today() + "T00:00:00") - new Date(d0 + "T00:00:00")) / 86400000); }catch(e){}
          return cS.name + " معاك من " + fmtD(d0) + " (بقاله " + days + " يوم)، وإجمالي اللي دفعه " + money(paidOf(cS)) + " وفاضل " + money(owedOf(cS)) + ".";
        }
        return cS.name + " مسجل عندك بس مفيهوش حركات لسه.";
      }
    }

    /* التزامات الشهر لو وقفت */
    if(/(لو|إذا|اذا)\s*(وقفت|سبت|قفلت)/.test(q) && /(هيوقف|هيقف|كام|التزام|الشهر)/.test(q)){
      var costSubs = 0, seats = 0;
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled"){ costSubs += (+x.cost||0); seats += (+x.price||0); } });
      var accCost = 0;
      (state.accounts || []).forEach(function(a){ accCost += (+a.renewalCost||0); });
      var tL = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      return "لو وقفت الشهر ده: بتوفر " + money(costSubs + accCost + (tL ? (+tL.expTotal||0) : 0)) +
        " (تكلفة اشتراكات " + money(costSubs) + " + حسابات " + money(accCost) + " + مصاريف " + money(tL ? (+tL.expTotal||0) : 0) + ")" +
        "، وتخسر دخل " + money(seats) + " من الاشتراكات الشغالة.";
    }

    /* ملخص جاهز للإرسال */
    if(/(ملخص|تقرير)/.test(q) && /(ابعته|أبعته|للارسال|للإرسال|جاهز|اكتبلي)/.test(q)){
      var tS = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      var owedS = 0; customers().forEach(function(c){ owedS += owedOf(c); });
      return "ملخص جاهز للنسخ:\n«ملخص الشهر: مبيعات " + money(tS ? tS.sales : 0) + "، محصّل " + money(tS ? tS.paid : 0) +
        "، مصاريف " + money(tS ? tS.expTotal : 0) + "، الربح " + money(tS ? tS.profit : 0) +
        "، ولسه عند العملاء " + money(owedS) + ".»";
    }

    /* سعر السوق */
    if(/(سعر السوق|بكام في السوق|بكام بره|بكام برة|السوق بكام)/.test(q)){
      return "أسعار السوق مش عندي — أنا بعرف أسعارك اللي مسجلها بس. قولي سعر السوق وأنا أقارنه باللي بتدفعه وتشوف تكسب فيه ولا لا.";
    }

    /* الشهر اللي فات */
    if(/(الشهر اللي فات|الشهر الماضي|الشهر اللي عدى|الشهر اللي مضى)/.test(q) && /(عملت|كسبت|مبيعات|دخل|ربح|كام)/.test(q)){
      var d = new Date(today() + "T00:00:00");
      d.setDate(1); d.setMonth(d.getMonth() - 1);
      var from = ymd(d);
      var d2 = new Date(from + "T00:00:00"); d2.setMonth(d2.getMonth() + 1); d2.setDate(0);
      var to = ymd(d2);
      var tP = totalsFor(from, to, "الشهر اللي فات");
      if(tP) return "الشهر اللي فات: مبيعات " + money(tP.sales) + "، اتحصّل " + money(tP.paid) + "، مصاريف " + money(tP.expTotal) + "، الربح " + money(tP.profit) + ".";
    }

    /* امسح ملاحظة عميل */
    var delNote = q.match(/(?:امسح|احذف|أحذف|شيل)\s*(?:ال)?ملاحظ(?:ة|ه)\s*(?:ال)?([\u0600-\u06FF]{2,15})?/);
    if(delNote){
      var cN = delNote[1] ? findCust(delNote[1]) : null;
      if(cN && String(cN.notes || "").trim()){
        cN.notes = "";
        try{ if(typeof persist === "function") persist(); if(typeof render === "function") render(); }catch(e){}
        return "مسحت ملاحظات " + cN.name + ".";
      }
      if(cN) return cN.name + " مفيهوش ملاحظات أصلاً.";
    }
    return "";
  }
  /* مصروف بتاريخ نسبي: «صرفت ٢٠٠ على الصيانة امبارح» */
  function relExpense(t){
    var n = norm(t).replace(/\s+/g, " ").trim();
    if(!/(صرفت|سجلت|سجل مصروف|مصروف)/.test(n)) return false;
    var dm = n.match(/(امبارح|امبارحه|البارحه|النهاردة|النهارده|اليوم|قبل يومين)/);
    if(!dm) return false;
    var amts = n.match(/\d{2,6}/g) || [];
    if(amts.length !== 1) return false;
    var amount = parseInt(amts[0], 10);
    if(!amount) return false;
    var dateStr = today();
    if(/امبارح|البارحه/.test(dm[1])){
      var d = new Date(today() + "T00:00:00"); d.setDate(d.getDate() - 1); dateStr = ymd(d);
    } else if(/قبل يومين/.test(dm[1])){
      var d2 = new Date(today() + "T00:00:00"); d2.setDate(d2.getDate() - 2); dateStr = ymd(d2);
    }
    var title = n.replace(/(امبارح|امبارحه|البارحه|النهاردة|النهارده|اليوم|قبل يومين)/g, " ")
      .replace(/(صرفت|سجلت|سجل|مصروف|علي|على|في|جنيه|ده|دى|دي|يتحسب|ازاي|إزاي)/g, " ")
      .replace(/(?:و)?\s*(?:انا|أنا|وانا|وأنا)\s+\S+.*$/, " ")
      .replace(/\s*(سجله|سجلها|سجلهالي|سجل)\s*$/, " ")
      .replace(/\s+ه\s*$/, " ")
      .replace(/\s+ة\s*$/, " ")
      .replace(/\d{1,6}/g, " ").replace(/\s+/g, " ").trim();
    if(!title) title = "مصروف";
    if(typeof aiEmitAction !== "function") return false;
    try{ aiEmitAction({ type:"add_expense", title:title, amount:amount, date:dateStr }); }catch(e){ return false; }
    var line = "سجلته بتاريخ " + fmtD(dateStr) + " — أكّد البطاقة فوق. المصروف بيتحسب في مصاريف الشهر، والربح بينقص بيه.";
    if(typeof aiSayBot === "function") aiSayBot(line, "local");
    else chatMessages.push({ who:"bot", text:line, source:"local" });
    if(typeof renderChatMessages === "function") renderChatMessages();
    return true;
  }
  /* أمر + سؤال في نفس الرسالة: «امبارح صرفت ٢٠٠ على الصيانة، ده يتحسب ازاي» */
  function splitAsk(t){
    var n = norm(t).replace(/\s+/g, " ").trim();
    var head = "", tail = "";
    var m = n.match(/^(.*?(?:صرفت|سجلت|سجل مصروف|دفعت|بعت)\s*\d[^،,]*)[،,]\s*(.+)$/);
    if(m){ head = m[1]; tail = m[2]; }
    if(!head){
      var qm = n.match(/(ده يتحسب|دي تتحسب|ده هيتحسب|ده بيتحسب|ده يعني ايه|ده يتحسب ازاي|ده رايك|ده رأيك)/);
      if(qm){ head = n.slice(0, qm.index); tail = n.slice(qm.index); }
    }
    head = String(head || "").replace(/[،,\s]+$/, "").trim();
    tail = String(tail || "").trim();
    if(!head || !tail) return null;
    if(!/(صرفت|سجلت|سجل مصروف|دفعت|بعت)\s*\d/.test(head)) return null;
    if(!/(ازاي|إزاي|يتحسب|هيتحسب|يعني|رأيك|رايك|صح ولا)/.test(tail)) return null;
    return { head:head, tail:tail };
  }
  function subRewrite(t){
    var n = norm(t).replace(/\s+/g, " ").trim();
    var m = n.match(/([\u0600-\u06FF]{2,15})\s*(?:عايز[هة]?|محتاج[هة]?|عاوز[هة]?)\s*(?:تشترك|يشترك|تسجل|يسجل|تخش)\s*(?:في|علي|على)?\s*([\u0600-\u06FF\w]{2,20})/);
    if(!m) return null;
    var c = findCust(m[1]);
    if(!c) return null;
    var key = aliasFor(m[2]) || norm(m[2]).replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
    var pl = (state.platforms || []).filter(function(p){ return String(p.name||"").toLowerCase().indexOf(key) >= 0; })[0];
    if(!pl) return null;
    var price = (pl.plans && pl.plans[0]) ? (+pl.plans[0].price||0) : 0;
    if(!price) return null;
    return "سجل اشتراك ل" + c.name + " " + pl.name + " شهر " + price;
  }
  window.sendChat = function(text){
    try{
      var sr = subRewrite(text);
      if(sr){
        var bR = chatMessages.length;
        chain.apply(this, [sr]);
        for(var iR = bR; iR < chatMessages.length; iR++){
          if(chatMessages[iR] && chatMessages[iR].who === "user" && chatMessages[iR].text === sr){ chatMessages[iR].text = String(text||""); break; }
        }
        if(typeof renderChatMessages === "function") renderChatMessages();
        return;
      }
    }catch(e){}
    try{
      if(relExpense(text)) return;
    }catch(e){}
    try{
      var sp = splitAsk(text);
      if(sp){
        var b0 = chatMessages.length;
        chain.apply(this, [sp.head]);
        for(var k = b0; k < chatMessages.length; k++){
          if(chatMessages[k] && chatMessages[k].who === "user" && chatMessages[k].text === sp.head){ chatMessages[k].text = String(text || ""); break; }
        }
        var seg = chatMessages.slice(b0), hasCard = false;
        for(var j = 0; j < seg.length; j++){ if(seg[j] && seg[j].action) hasCard = true; }
        var msg = hasCard
          ? "سجلته في البطاقة فوق — أكّدها. والمصروف بيتحسب في مصاريف الشهر، فالربح بينقص بيه على طول."
          : "مش قدرت أسجله كأمر. اكتبه لوحده: «صرفت ٢٠٠ صيانة امبارح» وأنا أسجله.";
        if(typeof aiSayBot === "function") aiSayBot(msg, "local");
        else chatMessages.push({ who:"bot", text:msg, source:"local" });
        if(typeof renderChatMessages === "function") renderChatMessages();
        return;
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
    return chain.apply(this, arguments);
  };
})();

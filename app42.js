/* تذكيرات جوّه التطبيق: بتتحسب من بياناته على الجهاز، وبتوصل لما التطبيق يفتح. */
(function(){
  if(typeof window === "undefined") return;
  /* تحميل الملف تاني (تحديث داخلي) ما يلفش viewHome مرة
     تانية فتتكرر لوحة التذكيرات في الرئيسية */
  if(window.__reminders42) return;
  window.__reminders42 = 1;
  function num2(v){ return Number(v) || 0; }
  function dayDiff(a, b){
    try{
      /* تواريخ سليمة بصيغة YYYY-MM-DD: فرق حسابي من غير إنشاء
         Date لكل اشتراك (كانت آلاف الـ Date مع كل فتح رئيسية).
         الصيغة غير السليمة ترجع لطريقة parseDate زي ما كانت،
         والتاريخ التالف NaN زي ما كان بالظبط */
      if(typeof _validYmd === "function" && _validYmd(a) && _validYmd(b))
        return diffDays(b, a);
      var d1 = (typeof parseDate === "function") ? parseDate(a) : null;
      var d2 = (typeof parseDate === "function") ? parseDate(b) : null;
      if(!d1 || !d2) return NaN;
      var d = Math.round((d1 - d2) / 86400000);
      return isFinite(d) ? d : NaN;
    }catch(e){ return NaN; }
  }
  function items(){
    var today = (typeof todayStr === "function") ? todayStr() : "";
    /* فرق كل تاريخ عن النهاردة مرة واحدة: تواريخ الانتهاء
       بتتكرر بين آلاف الاشتراكات في نفس الفتحة */
    var diffCache = Object.create(null);
    function diffFromToday(d){
      if(diffCache[d] === undefined) diffCache[d] = dayDiff(d, today);
      return diffCache[d];
    }
    /* فهرس عملاء مرة واحدة بدل بحث خطي لكل اشتراك، ومن غير
       prototype عشان معرّف «__proto__» ما يبوّظش الفهرس */
    var custById = Object.create(null), platById = Object.create(null);
    (state.customers || []).forEach(function(x){ custById[x.id] = x; });
    (state.platforms || []).forEach(function(x){ platById[x.id] = x; });
    /* اللوحة هي كارت الرئيسية الواحد للاشتراكات اللي هتخلص
       والمنتهية والفلوس القديمة، بزرار تجديد لكل اشتراك:
       كارت «هتخلص خلال 5 أيام» المنفصل كان بيكرر نفس
       الاشتراك اللي في التذكيرات. العرض أول 80 والعدد الكلي
       في العنوان، والإشعار أول 3 متأخرات. الترتيب: بيخلص
       قريب (الأقرب الأول)، بعده اللي خلص، بعده الفلوس
       القديمة، والتعادل بترتيب الظهور الأصلي */
    var totalCount = 0, overCount = 0, seq = 0;
    var soonTop = [], overTop = [], debtTop = [];
    var seenSub = Object.create(null);
    function keepTop(list, cand, before){
      var i = list.length;
      while(i > 0 && before(cand, list[i - 1])) i--;
      if(i >= 80) return;
      list.splice(i, 0, cand);
      if(list.length > 80) list.length = 80;
    }
    (state.subscriptions || []).forEach(function(s){
      if(String(s.status || "") === "cancelled") return;
      /* نفس الاشتراك ما يتكررش في التذكيرات */
      if(s.id && seenSub[s.id]) return;
      if(s.id) seenSub[s.id] = true;
      /* اشتراك لسه هيبدأ مش «بيخلص قريب» حتى لو مدته قصيرة */
      var startDiff = s.start ? diffFromToday(s.start) : NaN;
      if(isFinite(startDiff) && startDiff > 0) return;
      var d = diffFromToday(s.end);
      if(!isFinite(d) || d > 5) return;
      var c = custById[s.customerId] || null;
      /* نفس subPlatformName بس من الفهرس بدل بحث خطي لكل اشتراك */
      var platRec = platById[s.platformId] || null;
      var plat = platRec ? platRec.name : (s.platformName || "منصة");
      totalCount++;
      var cand = { kind: d < 0 ? "over" : "soon", d: d, idx: seq++,
        plat: plat || "خدمة", custName: c ? c.name : null,
        subId: s.id, end: s.end };
      if(d < 0){
        overCount++;
        keepTop(overTop, cand, function(a, b){
          return a.d !== b.d ? a.d > b.d : a.idx < b.idx; });
      } else {
        keepTop(soonTop, cand, function(a, b){
          return a.d !== b.d ? a.d < b.d : a.idx < b.idx; });
      }
    });
    /* من غير prototype: عميل اسمه «__proto__» أو «constructor»
       دينه يتحسب زي أي عميل */
    var debts = Object.create(null);
    (state.sales || []).forEach(function(x){
      /* بيع ملغي: الباقي مش دين، فمفيش تذكير فلوس قديمة عليه */
      if(String(x.status || "") === "cancelled") return;
      var r = Math.max(0, num2(x.amount) - num2(x.paid));
      if(!x.customerName || r <= 0) return;
      var age = x.date ? -diffFromToday(x.date) : 0;
      if(!isFinite(age) || age < 14) return;
      debts[x.customerName] = (debts[x.customerName] || 0) + r;
    });
    var seenDebtSub = Object.create(null);
    (state.subscriptions || []).forEach(function(s){
      if(String(s.status || "") === "cancelled") return;
      if(s.id && seenDebtSub[s.id]) return;
      if(s.id) seenDebtSub[s.id] = true;
      var c = custById[s.customerId] || null;
      var r = Math.max(0, num2(s.price) - num2(s.paid));
      if(!c || r <= 0) return;
      /* عمر الدين من آخر فترة (تجديد امبارح مش فلوس قديمة
         لمجرد إن الاشتراك الأصلي بدأ من زمان) */
      var debtDate = s.start || "";
      (s.history || []).forEach(function(h){
        if(h && String(h.type || "").trim() !== "دفع" && h.date &&
           h.date > debtDate) debtDate = h.date;
      });
      var age = debtDate ? -diffFromToday(debtDate) : 0;
      if(!isFinite(age) || age < 14) return;
      debts[c.name] = (debts[c.name] || 0) + r;
    });
    Object.keys(debts).forEach(function(n){
      totalCount++; overCount++;
      keepTop(debtTop, { kind: "over", d: -14, debt: true,
        idx: seq++, name: n, amount: debts[n] },
        function(a, b){ return a.idx < b.idx; });
    });
    /* النص يتبني للمعروض بس: أول 80 للوحة وأول 3 متأخرات
       للإشعار */
    function build(cand){
      if(cand._built) return cand._built;
      var item = { kind: cand.kind, d: cand.d };
      if(cand.debt){
        item.debt = true;
        item.text = "فلوس قديمة على " + cand.name + ": " +
          money(cand.amount);
      } else {
        item.text = "اشتراك " + cand.plat +
          (cand.custName ? " لـ " + cand.custName : "") +
          (cand.d < 0 ? " خلص من " + daysCountText(cand.d)
            : (cand.d === 0 ? " بيخلص النهاردة"
              : " بيخلص بعد " + daysCountText(cand.d)));
        item.subId = cand.subId;
        item.end = cand.end;
        item.plat = cand.plat;
        item.custName = cand.custName;
      }
      cand._built = item;
      return item;
    }
    var out = soonTop.concat(overTop, debtTop).slice(0, 80).map(build);
    out.totalCount = totalCount;
    out.overCount = overCount;
    out.overTop = overTop.concat(debtTop).slice(0, 3).map(build);
    return out;
  }
  function notifyIfDue(){
    try{
      var list = items();
      var over = list.overTop ||
        list.filter(function(x){ return x.kind === "over"; });
      if(!over.length) return;
      var today = (typeof todayStr === "function") ? todayStr() : "";
      var key = "sm_reminder_day";
      if(localStorage.getItem(key) === today) return;
      if(typeof Notification === "undefined" || Notification.permission !== "granted") return;
      var body = over.slice(0, 3).map(function(x){ return x.text; }).join(" • ");
      var opts = { body: body, tag: "sm-daily", dir: "rtl", lang: "ar" };
      if(navigator.serviceWorker && navigator.serviceWorker.ready){
        navigator.serviceWorker.ready.then(function(reg){
          try{ reg.showNotification("ملخص المتأخرات", opts); }catch(e){}
        }).catch(function(){});
      } else {
        try{ new Notification("ملخص المتأخرات", opts); }catch(e){}
      }
      localStorage.setItem(key, today);
    }catch(e){}
  }
  window.SM_reminders = { items: items, notifyIfDue: notifyIfDue };
  var homeOrig = window.viewHome;
  if(typeof homeOrig === "function" && !homeOrig.__reminders42){
    var homeWrapped = function(){
      var html = homeOrig.apply(this, arguments);
      try{ return (window.SM_remindersHtml ? window.SM_remindersHtml.panel(items()) : '') + html; }catch(e){ return html; }
    };
    homeWrapped.__reminders42 = 1;
    window.viewHome = homeWrapped;
  }
  /* كارت «⏰ تذكيرات» في الإعدادات اتشال بطلب أحمد 2026-12-16؛
     لوحة التذكيرات في الرئيسية والإشعارات المفعّلة قبل كده زي ما هي. */
  if(typeof document !== "undefined"){
    if(document.readyState === "complete") setTimeout(notifyIfDue, 1500);
    else window.addEventListener("load", function(){ setTimeout(notifyIfDue, 1500); });
  }
})();

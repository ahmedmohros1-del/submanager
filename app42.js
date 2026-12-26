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
  /* نتيجة التذكيرات بتتكاش لنفس نسخة البيانات واليوم:
     كل رسم رئيسية ما يعيدش مسح كل الاشتراكات والمبيعات.
     أي حفظ/تطبيع بيحرّك dataVersion فيبطلها، والقفل
     بيمسحها بـclearCache من app1 */
  var _itemsCache = null;
  function items(){
    var today = (typeof todayStr === "function") ? todayStr() : "";
    var capNow = (typeof listShowAll !== "undefined" && listShowAll &&
      listShowAll.reminders) ? Infinity : 80;
    var verNow = (typeof dataVersion !== "undefined")
      ? dataVersion : 0;
    var fpNow = ((state && state.customers) || []).length + "," +
      ((state && state.subscriptions) || []).length + "," +
      ((state && state.sales) || []).length + "," +
      ((state && state.platforms) || []).length;
    if(_itemsCache && _itemsCache.ver === verNow &&
       _itemsCache.stateRef === state &&
       _itemsCache.today === today &&
       _itemsCache.cap === capNow &&
       _itemsCache.fp === fpNow)
      return _itemsCache.out;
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
    /* أول 80 افتراضياً و«عرض الكل» زي باقي القوائم، عشان
       المنتهي ما يفضلش مدفون ورا اللي بيخلص قريب */
    var cap = (typeof listShowAll !== "undefined" && listShowAll &&
      listShowAll.reminders) ? Infinity : 80;
    function keepTop(list, cand, before){
      var i = list.length;
      while(i > 0 && before(cand, list[i - 1])) i--;
      if(i >= cap) return;
      list.splice(i, 0, cand);
      if(list.length > cap) list.length = cap;
    }
    (state.subscriptions || []).forEach(function(s){
      if(String(s.status || "") === "cancelled") return;
      /* نفس الاشتراك ما يتكررش في التذكيرات */
      if(s.id && seenSub[s.id]) return;
      if(s.id) seenSub[s.id] = true;
      /* اشتراك لسه هيبدأ مش «بيخلص قريب» حتى لو مدته قصيرة */
      var startDiff = s.start ? diffFromToday(s.start) : NaN;
      var d = diffFromToday(s.end);
      if(isFinite(startDiff) && startDiff > 0) return;
      if(!isFinite(d) || d > 5) return;
      var c = custById[s.customerId] || null;
      /* نفس subPlatformName بس من الفهرس بدل بحث خطي لكل اشتراك */
      var platRec = platById[s.platformId] || null;
      var plat = platRec ? platRec.name : (s.platformName || "منصة");
      totalCount++;
      var cand = { kind: d < 0 ? "over" : "soon", d: d, idx: seq++,
        plat: plat || "خدمة",
        custName: c ? c.name : (s.customerName || null),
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
    /* الدين بيتجمع بمعرّف العميل مش باسمه: عميلين بنفس الاسم
       ما يندمجوش، واللي اسمه اتغير دينه يفضل سطر واحد باسمه
       الحالي. من غير prototype: معرّف «__proto__» يتحسب زي
       أي عميل، والترتيب ترتيب أول ظهور */
    var debtRows = [], debtByKey = Object.create(null);
    function addDebt(key, name, amount){
      var row = debtByKey[key];
      if(!row){
        row = { name: name, amount: 0 };
        debtByKey[key] = row;
        debtRows.push(row);
      }
      if(name) row.name = name;
      row.amount += amount;
    }
    /* بيع قديم من غير معرّف: الاسم يربطه بعميله بس لو الاسم
       وحيد، زي saleBelongsToCustomer، والمكرر ما بنخمّنش صاحبه */
    var custByUniqueName = Object.create(null);
    (state.customers || []).forEach(function(c, ci){
      var q = typeof normalizeText === "function"
        ? normalizeText(c.name || "")
        : String(c.name || "").trim().toLowerCase();
      if(!q) return;
      custByUniqueName[q] = custByUniqueName[q] === undefined
        ? { c: c, i: ci } : null;
    });
    (state.sales || []).forEach(function(x, xi){
      /* بيع ملغي: الباقي مش دين، فمفيش تذكير فلوس قديمة عليه */
      if(String(x.status || "") === "cancelled") return;
      var r = Math.max(0, num2(x.amount) - num2(x.paid));
      /* باقي أقل من نص قرش صفر زي باقي التطبيق، مش دين وهمي
         بيظهر «0 جنيه» */
      if(r <= 0.005) return;
      var age = x.date ? -diffFromToday(x.date) : 0;
      if(!isFinite(age) || age < 14) return;
      var saleCust = x.customerId ? custById[x.customerId] : null;
      if(saleCust){
        addDebt("id:" + x.customerId, saleCust.name, r);
      }else if(x.customerId){
        /* عميل اتحذف: الدين يفضل بمعرّفه وباسم البيع المحفوظ */
        if(x.customerName)
          addDebt("id:" + x.customerId, x.customerName, r);
      }else if(x.customerName){
        var q = typeof normalizeText === "function"
          ? normalizeText(x.customerName)
          : String(x.customerName).trim().toLowerCase();
        var unique = q ? custByUniqueName[q] : null;
        if(unique)
          addDebt(unique.c.id ? "id:" + unique.c.id
            : "cust:" + unique.i, unique.c.name, r);
        else addDebt("sale:" + (x.id || ("#" + xi)),
          x.customerName, r);
      }
    });
    var seenDebtSub = Object.create(null);
    (state.subscriptions || []).forEach(function(s){
      if(String(s.status || "") === "cancelled") return;
      if(s.id && seenDebtSub[s.id]) return;
      if(s.id) seenDebtSub[s.id] = true;
      var c = custById[s.customerId] || null;
      var r = Math.max(0, num2(s.price) - num2(s.paid));
      if(r <= 0.005) return;
      if(!c && !s.customerName) return;
      /* عمر الدين من أقدم فترة لسه عليها باقي فعلاً: باقي كل
         فترة من سعرها ومدفوعها هي، ومدفوع فترة التجديد ما
         يتوزعش على الدين القديم فيصفّر عمره ويخفي التذكير.
         اللي يتوزع على الأقدم حركات «دفع» بس، وزيادة مدفوع
         فترة عن سعرها (دفع الدين القديم مع التجديد أو رصيد
         مرحّل)، وأي مدفوع في الاشتراك مش في السجل */
      var debtDate = s.start || "";
      var periods = [], payMoves = 0, historyPaid = 0;
      (s.history || []).forEach(function(h, hi){
        if(!h) return;
        var hPaid = Math.max(0, num2(h.paid));
        historyPaid += hPaid;
        if(String(h.type || "").trim() === "دفع"){
          payMoves += hPaid;
        }else if(h.date){
          periods.push({ date: h.date, idx: hi,
            remaining: Math.max(0, num2(h.price)) - hPaid });
        }
      });
      periods.sort(function(a, b){
        return a.date < b.date ? -1
          : (a.date > b.date ? 1 : a.idx - b.idx);
      });
      if(periods.length){
        var pool = payMoves +
          Math.max(0, num2(s.paid) - historyPaid);
        periods.forEach(function(p){
          if(p.remaining < 0){
            pool += -p.remaining;
            p.remaining = 0;
          }
        });
        for(var pi = 0; pi < periods.length && pool > 0; pi++){
          var take = Math.min(pool,
            Math.max(0, periods[pi].remaining));
          periods[pi].remaining -= take;
          pool -= take;
        }
        debtDate = periods[periods.length - 1].date;
        for(var pj = 0; pj < periods.length; pj++){
          if(periods[pj].remaining > 0.005){
            debtDate = periods[pj].date;
            break;
          }
        }
      }
      var age = debtDate ? -diffFromToday(debtDate) : 0;
      if(!isFinite(age) || age < 14) return;
      addDebt(s.customerId ? "id:" + s.customerId
        : "name:" + (typeof normalizeText === "function"
            ? normalizeText(s.customerName || "")
            : String(s.customerName || "").trim().toLowerCase()),
        c ? c.name : s.customerName, r);
    });
    debtRows.forEach(function(row){
      totalCount++; overCount++;
      keepTop(debtTop, { kind: "over", d: -14, debt: true,
        idx: seq++, name: row.name, amount: row.amount },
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
    var out = soonTop.concat(overTop, debtTop)
      .slice(0, cap === Infinity ? undefined : cap).map(build);
    out.totalCount = totalCount;
    out.overCount = overCount;
    out.overTop = overTop.concat(debtTop).slice(0, 3).map(build);
    _itemsCache = { ver:verNow, stateRef:state, today:today,
      cap:capNow, fp:fpNow, out:out };
    return out;
  }
  var notifyInFlight = false;
  function notifyIfDue(listOpt){
    try{
      /* لسه مقفول وبيكتب كلمة المرور: ما فيش بيانات ولا
         تعليم لليوم، والمحاولة بتحصل تاني مع أول رئيسية
         بعد الفتح بدل مرة واحدة بعد تحميل الصفحة */
      if(typeof state === "undefined" || !state) return;
      var today = (typeof todayStr === "function") ? todayStr() : "";
      var key = "sm_reminder_day";
      if(localStorage.getItem(key) === today) return;
      if(typeof Notification === "undefined" || Notification.permission !== "granted") return;
      if(notifyInFlight) return;
      var list = listOpt || items();
      var over = list.overTop ||
        list.filter(function(x){ return x.kind === "over"; });
      if(!over.length) return;
      var body = over.slice(0, 3).map(function(x){ return x.text; }).join(" • ");
      var opts = { body: body, tag: "sm-daily", dir: "rtl", lang: "ar" };
      /* اليوم يتعلم بعد نجاح العرض بس: عرض فشل ما يمنعش
         إعادة المحاولة في نفس اليوم */
      function markSent(){
        notifyInFlight = false;
        try{ localStorage.setItem(key, today); }catch(e){}
      }
      function markFailed(){ notifyInFlight = false; }
      notifyInFlight = true;
      if(navigator.serviceWorker && navigator.serviceWorker.ready){
        navigator.serviceWorker.ready.then(function(reg){
          return reg.showNotification("ملخص المتأخرات", opts);
        }).then(markSent).catch(markFailed);
      } else {
        try{
          new Notification("ملخص المتأخرات", opts);
          markSent();
        }catch(e){ markFailed(); }
      }
    }catch(e){ notifyInFlight = false; }
  }
  window.SM_reminders = { items: items, notifyIfDue: notifyIfDue,
    clearCache: function(){ _itemsCache = null; } };
  var homeOrig = window.viewHome;
  if(typeof homeOrig === "function" && !homeOrig.__reminders42){
    var homeWrapped = function(){
      var html = homeOrig.apply(this, arguments);
      try{
        var reminderItems = items();
        /* أول رئيسية بعد فتح القفل هي لحظة الإشعار، حتى لو
           كتابة كلمة المرور خدت أكتر من مهلة التحميل */
        notifyIfDue(reminderItems);
        return (window.SM_remindersHtml
          ? window.SM_remindersHtml.panel(reminderItems) : '') + html;
      }catch(e){ return html; }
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

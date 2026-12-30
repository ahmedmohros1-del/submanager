/* ---------- المالية: المبيعات والمصروفات والربح ----------
   الأرقام التلاتة بتتحسب من مكان واحد (financeTotals) عشان
   المبيعات ناقص المصروفات يساوي الربح في كل شاشة بنفس الفترة. */
var financePeriod = "month";

function financeRange(key){
  var today = todayStr();
  if(key === "last"){
    var firstThis = today.slice(0, 8) + "01";
    var d = parseDate(firstThis);
    var prevFirst = dateStr(new Date(d.getFullYear(), d.getMonth() - 1, 1));
    var prevEnd = addDays(firstThis, -1);
    return { from: prevFirst, to: prevEnd, label: "الشهر اللي فات" };
  }
  return { from: today.slice(0, 8) + "01", to: endOfMonthStr(today), label: "الشهر ده" };
}
function findSale(id){
  var list = state.sales || [];
  for(var i = 0; i < list.length; i++)
    if(list[i].id === id) return list[i];
  return null;
}
/* تاريخ داخل فترة المالية: تحقق حسابي للصيغة السليمة بدل
   إنشاء Date لكل سطر وفترة في كل حساب مالية */
var _financeDateValidCache = {};
function financeInRange(range, d){
  if(!range.from) return true;
  if(!d || d < range.from || d > range.to) return false;
  /* صلاحية التاريخ بتتكرر لنفس التواريخ آلاف المرات في
     حساب المالية الواحد، فبتتخزن بدل فحصها كل مرة */
  var valid = _financeDateValidCache[d];
  if(valid === undefined){
    if(Object.keys(_financeDateValidCache).length > 5000)
      _financeDateValidCache = {};
    valid = _validYmd(d) || !!parseDate(d);
    _financeDateValidCache[d] = valid;
  }
  return valid;
}
function financePlatById(){
  var map = Object.create(null);
  (state.platforms || []).forEach(function(p){ map[p.id] = p; });
  return map;
}
function financePlatName(platById, s){
  var p = platById[s.platformId] || null;
  return p ? p.name : (s.platformName || "منصة");
}
/* فترات اشتراك من ذاكرة حساب المالية الواحد: المبيعات
   والتكلفة بيستخدموا نفس الفترات بدل حسابها مرتين.
   الذاكرة عمرها حساب واحد بس، فأي تعديل بعدها يتحسب من جديد */
function financePeriodsCached(cache, s, platById){
  if(!cache) return financePeriods(s, platById);
  var hit = cache.get(s);
  if(!hit){
    hit = financePeriods(s, platById);
    cache.set(s, hit);
  }
  return hit;
}
/* expenseAmount معرّفة مرة واحدة في app1.js (قص على صفر) */
function financeSubCost(s, platById){
  if(num(s.cost) > 0) return num(s.cost);
  var pl = platById ? (platById[s.platformId] || null)
    : findPlatform(s.platformId);
  var plan = null, plans = pl ? (pl.plans || []) : [];
  for(var i = 0; i < plans.length; i++)
    if(plans[i].id === s.planId){ plan = plans[i]; break; }
  return plan ? Math.max(0, num(plan.cost)) : 0;
}
/* فترات الاشتراك: كل سطر إنشاء/تجديد في السجل فترة لوحدها بسعرها
   وتكلفتها، وسطور «دفع» مش فترات. لو مفيش سطور فترات أصلاً
   (بيانات قديمة أو دفع بس) الفترة الوحيدة هي الاشتراك نفسه من بدايته،
   عشان ميختفيش من المالية. */
function financePeriods(s, platById){
  var hist = s.history || [], out = [], fallbackCost = null;
  for(var i = 0; i < hist.length; i++){
    var h = hist[i];
    if(String(h.type || "").trim() === "دفع") continue;
    /* تكلفة الاشتراك الاحتياطية تتحسب مرة، مش لكل فترة
       ناقصها تكلفة مسجلة */
    if(h.cost == null && fallbackCost === null)
      fallbackCost = financeSubCost(s, platById);
    out.push({ date:h.date || "", type:h.type || "",
      platformName:h.platformName || "",
      index:out.length,
      price:Math.max(0, num(h.price)),
      cost:(h.cost != null ? Math.max(0, num(h.cost)) : fallbackCost),
      /* accountId:null صريحة معناها فترة من غير حساب رئيسي،
         وغياب الحقل أصلاً (بيانات قديمة) بس هو اللي يرجع
         لحساب الاشتراك الحالي في حساب التكلفة */
      accountId:(h.accountId === undefined ? undefined
        : (h.accountId || null)),
      accountCost:(h.accountCost != null ? num(h.accountCost) : null),
      accountCostSet:!!h.accountCostSet,
      paid:Math.max(0, num(h.paid)) });
  }
  if(out.length) return out;
  /* اشتراك من غير بداية (بيانات قديمة/استيراد): فترة من غير
     تاريخ، فباقيه يتحسب في «الباقي على العملاء» لكل الفترات
     من غير ما يزوّد مبيعات أي فترة محددة (تاريخ فاضي بره أي
     مدى)، بدل ما يختفي دينه من المالية خالص */
  return [{ date:s.start || "", type:"", platformName:s.platformName || "",
    index:-1, price:Math.max(0, num(s.price)),
    cost:financeSubCost(s, platById), paid:Math.max(0, num(s.paid)) }];
}
/* كل سطر بيع: اللي اتسجل بإيده + اللي جاي من الاشتراكات والتجديدات
   (نفس سجل الاشتراك، من غير سطور الدفع عشان متتحسبش مرتين). */
function financeSalesRows(periodsCache, platById, range, owedBox){
  var rows = [];
  platById = platById || financePlatById();
  /* فترة محددة (الشهر ده مثلاً): سطور بره الفترة ما تتبنيش
     ولا تترتب، بس باقيها بيتحسب في owedBox عشان «الباقي على
     العملاء» يفضل لكل الفترات زي ما كان بالظبط */
  var ranged = !!(range && range.from);
  function keepRow(date, amount, paid, makeRow){
    /* رصيد دفع زيادة على سطر (بيع يدوي مدفوع أكتر من مبلغه
       من استيراد/مزامنة) مش دين سالب يخصم من باقي عملاء
       تانيين: كل سطر باقيه بصفر على الأقل زي كارت العميل */
    if(owedBox) owedBox.sum += Math.max(0, amount - paid);
    if(!ranged || financeInRange(range, date)) rows.push(makeRow());
  }
  /* فهرس مرة واحدة بدل بحث خطي عن العميل/الحساب لكل اشتراك */
  var custById = Object.create(null), accIds = Object.create(null);
  (state.customers || []).forEach(function(c){ custById[c.id] = c; });
  (state.accounts || []).forEach(function(a){ accIds[a.id] = true; });
  (state.sales || []).forEach(function(s){
    /* بيع ملغي: اللي اتدفع بس هو الدخل، والباقي مش دين على حد */
    var cancelledSale = String(s.status || "") === "cancelled";
    var saleAmount = cancelledSale ? Math.max(0, num(s.paid))
      : Math.max(0, num(s.amount));
    var salePaid = Math.max(0, num(s.paid));
    keepRow(s.date || "", saleAmount, salePaid, function(){
      return { kind:"manual", id:s.id, date:s.date || "",
        customer:s.customerName || "", customerId:s.customerId || "",
        service:s.service || "",
        platform:s.service || "", cancelled:cancelledSale,
        amount:saleAmount, paid:salePaid, cost:0, notes:s.notes || "" };
    });
  });
  (state.subscriptions || []).forEach(function(s){
    var cust = custById[s.customerId] || null;
    var name = cust ? cust.name : (s.customerName || "");
    var plat = financePlatName(platById, s);
    /* اشتراك ملغي: اللي اتدفع بيفضل دخل مسجل والباقي مش مستحق،
       وتكلفة فتراته بتتحسب معاه في financeCostBreakdown، فالربح
       يبقى المدفوع ناقص التكلفة — لا ربح وهمي ولا دين وهمي. */
    var cancelled = String(s.status || "") === "cancelled";
    var periods = financePeriodsCached(periodsCache, s, platById);
    if(!periods.length) return;
    /* المدفوع الكلي على عمر الاشتراك: مجموع مدفوعات السجل (إنشاء
       وتجديدات ودفعات منفصلة). ولو السجل ناقص (بيانات قديمة المدفوع
       فيها على الاشتراك بس) بنستنتج الحد الأدنى من المستحق الحالي،
       عشان تجديد مدفوع بعد فترة مدفوعة ميعملش دين وهمي، ودفع
       المتأخرات كلها ميختفيش. التوزيع على الفترات بالأقدم الأول. */
    var histCash = 0, hasHistory = !!(s.history && s.history.length);
    (s.history || []).forEach(function(h){ histCash += Math.max(0, num(h.paid)); });
    if(!hasHistory) histCash = Math.max(0, num(s.paid));
    var rowAmounts = periods.map(function(per){
      /* فترة واحدة بس: سعر الاشتراك الحالي هو المستحق (التجديد بيضيف
         الباقي القديم على السعر)، فلازم السطر يطابق رصيد العميل. */
      return periods.length === 1 ? Math.max(0, num(s.price)) : per.price;
    });
    var totalAmounts = rowAmounts.reduce(function(a, b){ return a + b; }, 0);
    var cash;
    if(cancelled){
      cash = Math.max(histCash, Math.min(Math.max(0, num(s.paid)), totalAmounts));
    } else {
      var currentOwed = Math.max(0, num(s.price) - num(s.paid));
      cash = Math.max(histCash, totalAmounts - currentOwed, 0);
    }
    var remainingCash = cash;
    periods.forEach(function(per, idx){
      var rowPaid = Math.min(rowAmounts[idx], remainingCash);
      remainingCash -= rowPaid;
      var rowAmount = cancelled ? rowPaid : rowAmounts[idx];
      if(cancelled && idx === periods.length - 1 && remainingCash > 0){
        /* دفع زيادة عن السعر واتلغى: الزيادة دخل محفوظ مش دين */
        rowAmount += remainingCash;
        rowPaid += remainingCash;
        remainingCash = 0;
      }
      /* نفس قاعدة financeCostBreakdown: null صريحة فترة من غير
         حساب، والغياب بس (بيانات قديمة) يرجع لحساب الاشتراك */
      var onAccount = per.accountId === undefined
        ? !!(s.accountId && accIds[s.accountId]) : !!per.accountId;
      keepRow(per.date, rowAmount, rowPaid, function(){
        return { kind:"sub", id:s.id + "-" + per.index, date:per.date,
          customer:name, customerId:s.customerId || "",
          /* مبيعات الفترة على منصتها وقتها (لقطة السجل)، مش
             منصة الاشتراك الحالية بعد نقله */
          service:(per.platformName || plat) +
            (per.type ? " · " + per.type : ""),
          platform:per.platformName || plat,
          cancelled:cancelled, accountId:s.accountId || null,
          amount:rowAmount, paid:rowPaid,
          /* تكلفة الحساب الرئيسي بتتحسب مرة في الشهر للحساب كله في
             financeCostBreakdown، مش على كل سطر؛ سطر من غير حساب
             تكلفته هي تكلفة فترته. */
          cost:(onAccount ? 0 : per.cost), notes:"" };
      });
    });
  });
  return rows.sort(function(a, b){
    if(a.date === b.date) return 0;
    return a.date < b.date ? 1 : -1;
  });
}
/* تكلفة الاشتراكات = الفلوس اللي بتخرج فعلاً، وبتتحسب مع كل فترة:
   - اشتراك من غير حساب رئيسي: تكلفة كل فترة (إنشاء وكل تجديد) لوحدها.
   - اشتراك على حساب رئيسي: تكلفة تجديد الحساب مرة واحدة في كل شهر
     فيه فترة اشتراك على الحساب، مهما كان عدد العملاء/الأماكن في الشهر.
   - حساب من غير تكلفة تجديد مسجلة: أعلى تكلفة فترة عليه في الشهر مرة
     واحدة، واسمه بيروح في fallbackAccounts عشان الشاشة تنبّه عليه.
   - الملغي داخل في التكلفة زي ما مدفوعه داخل في الدخل (اتساق).
   - accountId لحساب مش موجود: بيتحسب كاشتراك من غير حساب، مش مرتين. */
/* مصدر دفعات واحد بتاريخ كل دفعة: سجل الاشتراكات + salePayLog
   للمبيعات اليدوية. مدفوع البيع اللي مش في السجل (دفعة وقت البيع
   أو بيانات قديمة) بيتحسب بتاريخ البيع نفسه، والباقي بس — عشان
   دفعة النهاردة على بيع قديم تظهر، وبيع النهاردة بدفعة قديمة
   ميظهرش كأنه دفع النهاردة، ومفيش مبلغ بيتحسب مرتين. */
function paymentEntries(){
  var out = [];
  /* من غير prototype: معرّف «constructor» من استيراد ما يرجعش
     من Object.prototype ويبوّظ الربط */
  var custById = Object.create(null), saleById = Object.create(null),
    platById = financePlatById();
  (state.customers || []).forEach(function(c){ custById[c.id] = c; });
  (state.sales || []).forEach(function(x){ saleById[x.id] = x; });
  (state.subscriptions || []).forEach(function(s){
    var cust = custById[s.customerId] || null;
    var name = cust ? cust.name : (s.customerName || "");
    var what = financePlatName(platById, s);
    var hist = s.history || [];
    var subEntries = [];
    if(hist.length){
      hist.forEach(function(h){
        var amt = Math.max(0, num(h && h.paid));
        if(!(amt > 0)) return;
        /* الدفعات المسجلة بتاريخ قبضها تظهر في يومها، والباقي
           (بيانات قديمة من غير سجل قبض) بتاريخ الفترة زي ما كان */
        var logged = 0;
        (Array.isArray(h.payLog) ? h.payLog : []).forEach(function(p){
          var pa = Math.max(0, num(p && p.amount));
          if(pa > 0 && p.date){
            logged += pa;
            subEntries.push({ date:p.date, amount:pa, customer:name, what:what,
              kind:"sub",
              cancelled:String(s.status || "") === "cancelled" });
          }
        });
        var residual = Math.max(0, amt - logged);
        if(residual > 0) subEntries.push({ date:(h && h.date) || "",
          amount:residual, customer:name, what:what, kind:"sub",
          cancelled:String(s.status || "") === "cancelled" });
      });
    } else if(num(s.paid) > 0){
      subEntries.push({ date:s.start || "", amount:Math.max(0, num(s.paid)),
        customer:name, what:what, kind:"sub",
        cancelled:String(s.status || "") === "cancelled" });
    }
    /* بيانات قديمة مدفوعها أكبر من سعر فتراتها (سعر اتخفّض بعد
       الدفع): التحصيل يتقص عند مجموع أسعار الفترات زي المالية،
       والزيادة ما تظهرش دخلاً. الملغي زيادته دخل محفوظ فتفضل */
    if(String(s.status || "") !== "cancelled"){
      /* مجموع أسعار الفترات مباشرة، من غير بناء فترات كاملة
         لكل اشتراك: سطور غير «دفع» بس، ولو مفيش فترات أصلاً
         سعر الاشتراك نفسه لو له بداية (نفس financePeriods) */
      var cap = 0, capPeriods = 0;
      (s.history || []).forEach(function(h){
        if(String(h.type || "").trim() === "دفع") return;
        capPeriods++;
        cap += Math.max(0, num(h.price));
      });
      if(!capPeriods) cap = s.start ? Math.max(0, num(s.price)) : 0;
      var total = subEntries.reduce(function(a, x){ return a + x.amount; }, 0);
      /* مفيش فترة ولا بداية أصلاً: السقف مش معروف، والدفعة
         المسجلة فلوس دخلت فعلاً فتفضل. إنما فترة سعرها صفر
         سقفها صفر فعلاً والزيادة ما تظهرش دخلاً */
      var excess = (!capPeriods && !s.start) ? 0 : total - cap;
      for(var ei = subEntries.length - 1; ei >= 0 && excess > 0; ei--){
        var cut = Math.min(excess, subEntries[ei].amount);
        subEntries[ei].amount -= cut; excess -= cut;
      }
      subEntries = subEntries.filter(function(x){ return x.amount > 0; });
    }
    subEntries.forEach(function(x){ out.push(x); });
  });
  var loggedBySale = Object.create(null);
  (Array.isArray(state.salePayLog) ? state.salePayLog : []).forEach(function(l){
    if(!l || !(num(l.amount) > 0)) return;
    var sale = saleById[l.saleId] || null;
    if(!sale) return;
    loggedBySale[l.saleId] = (loggedBySale[l.saleId] || 0) + num(l.amount);
    out.push({ date:l.date || "", amount:num(l.amount),
      customer:(sale && sale.customerName) || l.customer || "",
      what:(sale && sale.service) || "بيع", kind:"sale",
      cancelled:!!(sale && String(sale.status || "") === "cancelled") });
  });
  (state.sales || []).forEach(function(s){
    var residual = Math.max(0, num(s.paid) - (loggedBySale[s.id] || 0));
    if(residual > 0) out.push({ date:s.date || "", amount:residual,
      customer:s.customerName || "", what:s.service || "بيع", kind:"sale",
      cancelled:String(s.status || "") === "cancelled" });
  });
  return out.sort(function(a, b){
    return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0);
  });
}
/* مطابقة اسم خدمة بحدود اسم كامل: «Net» مش «Netflix»، و«Netflix»
   بتطابق «Netflix شهري» (الاسم كلمات كاملة في أول الخدمة). */
function financeCostBreakdown(range, onlyAccountId, periodsCache, platById){
  range = range || financeRange(financePeriod);
  platById = platById || financePlatById();
  function inRange(d){ return financeInRange(range, d); }
  var accountMonths = Object.create(null), standalone = 0,
    byService = Object.create(null);
  var accById = Object.create(null);
  (state.accounts || []).forEach(function(a){ accById[a.id] = a; });
  function addServiceCost(name, amount){
    if(!amount) return;
    byService[name] = (byService[name] || 0) + amount;
  }
  (state.subscriptions || []).forEach(function(s){
    var plat = financePlatName(platById, s);
    var acc = s.accountId ? (accById[s.accountId] || null) : null;
    financePeriodsCached(periodsCache, s, platById).forEach(function(per){
      if(!inRange(per.date)) return;
      /* فترة متسجل عليها حسابها وتكلفته وقتها تفضل كده حتى لو
         الحساب اتعدّل أو اتمسح بعدين، فتكلفة الشهور القديمة
         ما تتغيرش بأثر رجعي */
      /* فترة accountId بتاعها null صراحة كانت من غير حساب
         وقتها، فما تتحسبش على حساب الاشتراك الحالي بأثر
         رجعي؛ الغياب (undefined، بيانات قديمة) بس يرجع له */
      var perAccId = per.accountId === undefined
        ? (acc ? acc.id : null) : per.accountId;
      if(perAccId){
        if(onlyAccountId && perAccId !== onlyAccountId) return;
        var monthKey = String(per.date || "").slice(0, 7) || "بدون-تاريخ";
        var key = perAccId + "|" + monthKey;
        /* حساب الفترة نفسها مش حساب الاشتراك الحالي: فترة قديمة
           على حساب قديم تتحسب بتكلفته هو حتى لو الاشتراك اتنقل */
        var perAcc = accById[perAccId] || null;
        /* تكلفة الفترة على منصة فترتها (لقطة السجل، وإلا منصة
           الاشتراك زي مبيعاتها): نقل الحساب أو الاشتراك لمنصة
           تانية بعدين ما يجرّش تكلفة شهر قديم للمنصة الجديدة
           ويسيب مبيعاته على القديمة */
        var bucket = accountMonths[key] ||
          (accountMonths[key] = { account:perAcc,
            platform:per.platformName ||
              (perAcc ? accountPlatformName(perAcc) : plat),
            highest:0, snapshot:null, snapshotSet:false, snapshotDate:"" });
        bucket.highest = Math.max(bucket.highest, per.cost);
        if(per.accountCost != null){
          /* لقطة صفر من غير علامة معناها «مش معروف»، فما تمسحش
             لقطة صريحة في نفس الشهر حتى لو تاريخها أحدث؛
             واللقطة الصريحة تكسب صفر مش معروف حتى لو أقدم */
          var bucketMeaningful = bucket.snapshot != null &&
            (bucket.snapshotSet || bucket.snapshot > 0);
          var perMeaningless = !per.accountCostSet &&
            !(per.accountCost > 0);
          if(!(perMeaningless && bucketMeaningful) &&
             (per.date >= bucket.snapshotDate ||
              (!bucketMeaningful && !perMeaningless))){
            bucket.snapshot = per.accountCost;
            bucket.snapshotSet = !!per.accountCostSet;
            bucket.snapshotDate = per.date;
          }
        }
      } else if(!onlyAccountId) {
        standalone += per.cost;
        addServiceCost(per.platformName || plat, per.cost);
      }
    });
  });
  var accountCost = 0, fallbackAccounts = [];
  Object.keys(accountMonths).forEach(function(key){
    var bucket = accountMonths[key], acc = bucket.account, cost;
    if(bucket.snapshot != null &&
       (bucket.snapshot > 0 || bucket.snapshotSet)){
      /* لقطة صفر مقصودة (حساب مجاني) تكلفة صفر فعلاً،
         وصفر قديم من غير علامة يفضل fallback زي ما كان */
      cost = bucket.snapshot;
    } else if(acc && (num(acc.renewalCost) > 0 || acc.renewalCostSet)){
      cost = num(acc.renewalCost);
    } else {
      cost = bucket.highest;
      if(acc && fallbackAccounts.indexOf(acc.name) < 0)
        fallbackAccounts.push(acc.name);
    }
    accountCost += cost;
    /* التكلفة على منصة فترة الاشتراك نفسها: حساب اتنقلت منصته
       بعدين ما يجرّش تكلفة فترات المنصة القديمة للجديدة */
    addServiceCost(bucket.platform, cost);
  });
  return { accountCost:accountCost, standaloneCost:standalone,
    fallbackAccounts:fallbackAccounts, byService:byService,
    total:accountCost + standalone };
}
/* كاش حساب المالية: الرسم بيتكرر (تنقل ورجوع وتحديث شاشة)
   والحساب من الصفر على كل الاشتراكات وفتراتها والمبيعات
   والمصروفات كان بيكلّف مئات المللي ثانية مع بيانات كبيرة.
   المفتاح الفترة (من/لحد/العنوان) + اليوم + عدّاد نسخة
   البيانات من app1 (بيزيد مع كل حفظ وكل تطبيع كامل عند
   الفتح/الاستيراد/تطبيق المزامنة) + هوية كائن الحالة نفسه
   (استبدال الحالة بالاستيراد أو التراجع يبطل الكاش حتى لو
   العدّاد ما اتحركش). أي تغيير بيانات بيعدي على حفظ أو
   تطبيع، فالناتج المخزن هو نفسه اللي الحساب من الصفر
   كان هيرجّعه بالظبط. الكاش بيتمسح مع القفل في app1 لأنه
   فيه أسماء العملاء ومبالغهم. وبصمة أطوال رخيصة (أعداد
   السجلات وفترات الاشتراكات وباقات المنصات) حارس إضافي:
   تبديل أو إضافة أو حذف مجموعة من غير ما يعدي على حفظ
   يبطل الكاش برضه */
var _financeTotalsCache = null;
function _financeDataFingerprint(){
  if(!state) return "";
  var hist = 0, plans = 0, subs = state.subscriptions || [],
      plats = state.platforms || [];
  for(var i = 0; i < subs.length; i++)
    hist += (subs[i] && subs[i].history) ? subs[i].history.length : 0;
  for(var j = 0; j < plats.length; j++)
    plans += (plats[j] && plats[j].plans) ? plats[j].plans.length : 0;
  return (state.customers || []).length + "," +
    (state.accounts || []).length + "," + subs.length + "," +
    hist + "," + (state.sales || []).length + "," +
    (state.expenses || []).length + "," + plats.length + "," + plans;
}
function financeTotals(range){
  range = range || financeRange(financePeriod);
  var ver = (typeof dataVersion !== "undefined") ? dataVersion : 0;
  var day = todayStr();
  var fp = _financeDataFingerprint();
  if(!_financeTotalsCache || _financeTotalsCache.ver !== ver ||
     _financeTotalsCache.day !== day ||
     _financeTotalsCache.stateRef !== state ||
     _financeTotalsCache.fp !== fp)
    _financeTotalsCache = { ver:ver, day:day, stateRef:state, fp:fp,
      map:Object.create(null),
      periods:(typeof Map === "function") ? new Map() : null };
  var key = (range.from || "") + "|" + (range.to || "") + "|" +
    (range.label || "");
  var hit = _financeTotalsCache.map[key];
  if(hit) return hit;
  var out = financeTotalsCompute(range, _financeTotalsCache.periods);
  _financeTotalsCache.map[key] = out;
  return out;
}
function financeTotalsCompute(range, sharedPeriods){
  range = range || financeRange(financePeriod);
  function inRange(d){ return financeInRange(range, d); }
  /* ذاكرة فترات الاشتراكات بتفضل مع كاش المالية لنفس نسخة
     البيانات (بتتبطل معاه عند أي حفظ/تطبيع/قفل): تبديل
     الفترة ما يعيدش بناء فترات كل اشتراك من الصفر */
  var periodsCache = sharedPeriods ||
    ((typeof Map === "function") ? new Map() : null);
  var platById = financePlatById();
  /* سطور الفترة المطلوبة بس بتتبني وتترتب، وإجمالي الباقي
     لكل الفترات بيتحسب في نفس اللفة من غير سطور وسيطة */
  var owedBox = { sum:0 };
  var rows = financeSalesRows(periodsCache, platById, range, owedBox);
  var owedAll = Math.max(0, owedBox.sum);
  var sales = 0, paid = 0;
  rows.forEach(function(r){ sales += r.amount; paid += r.paid; });
  /* مصروف من غير تاريخ صالح (استيراد/مزامنة) كان بيختفي من
     كل الفترات للأبد وما يوصلش له تعديل ولا حذف: بيظهر في
     القائمة آخرها، بس ما يدخلش في مجموع أي فترة ولا الربح
     لحد ما تاريخه يتصلح من التعديل */
  function expDateValid(d){
    return !!d && (_validYmd(d) || !!parseDate(d));
  }
  var expenses = (state.expenses || []).filter(function(e){
    return inRange(e.date) || !expDateValid(e.date);
  }).slice().sort(function(a, b){
    var av = expDateValid(a.date), bv = expDateValid(b.date);
    if(av !== bv) return av ? -1 : 1;
    if(a.date === b.date) return 0;
    return a.date < b.date ? 1 : -1;
  });
  var expTotal = expenses.reduce(function(sum, e){
    return inRange(e.date) ? sum + expenseAmount(e) : sum;
  }, 0);
  /* التكلفة اتشالت بطلب أحمد: المالية مبيعات ومصروفات وباقي
     على العملاء، والربح = المبيعات ناقص المصروفات بس. قيم
     تكلفة قديمة في البيانات متجاهلة ومش بتتحسب */
  var costBreak = { total:0, byService:{}, fallbackAccounts:[] };
  var costTotal = 0;
  var serviceMap = Object.create(null), canonCache = Object.create(null);
  function serviceKey(name){
    var raw = name || "خدمة";
    if(canonCache[raw] === undefined)
      canonCache[raw] = (typeof canonicalPlatformName === "function")
        ? canonicalPlatformName(raw) : raw;
    return canonCache[raw];
  }
  rows.forEach(function(r){
    var key = serviceKey(r.platform || r.service || "خدمة");
    var entry = serviceMap[key] ||
      (serviceMap[key] = { service:key, sales:0, cost:0, profit:0 });
    entry.sales += r.amount;
  });
  var byService = Object.keys(serviceMap).map(function(key){
    var entry = serviceMap[key];
    entry.profit = entry.sales;
    return entry;
  }).sort(function(a, b){ return b.profit - a.profit; });
  return { range: range, rows: rows, sales: sales, paid: paid,
    owed: Math.max(0, sales - paid), owedAll: owedAll, expenses: expenses,
    expTotal: expTotal, costRaw: costTotal, providerLike: 0,
    costBreak: costBreak, costTotal: costTotal, byService: byService,
    profit: sales - expTotal };
}
function financePeriodBar(){
  var opts = [["month", "الشهر ده"], ["last", "الشهر اللي فات"]];
  return '<div class="period-mode" role="group" aria-label="الفترة" style="margin:0 0 9px">' +
    opts.map(function(o){
      return '<button type="button" class="period-mode-btn' +
        (financePeriod === o[0] ? " active" : "") + '" data-action="finance-period" data-period="' +
        o[0] + '">' + o[1] + "</button>";
    }).join("") + "</div>";
}
function financeSaleRow(r){
  /* باقي كسر قرش من تقريب: مش دين يبان ولا زرار دفع يظهر */
  var owed = Math.max(0, r.amount - r.paid);
  if(owed <= 0.005) owed = 0;
  var manual = r.kind === "manual";
  return '<div class="card">' +
    '<div class="entity-head"><div class="entity-text">' +
      '<div class="title-line">' + esc(r.service || "بيع") + "</div>" +
      /* سطر تفاصيل كارت بيع الاشتراك اتشال بطلب أحمد؛ البيع
         اليدوي يفضل باين عميله وتاريخه عشان يتعرف ويتعدل */
      (manual ? '<div class="meta">' + esc(r.customer || "من غير عميل") +
        " • " + esc(fmtDate(r.date)) + "</div>" : "") +
    "</div>" +
    '<div class="b" style="overflow-wrap:anywhere;min-width:0;text-align:end">' + esc(money(r.amount)) + "</div></div>" +
    /* سطر المدفوع/الباقي يبان بس لما فيه باقي فعلاً؛ المتسدد
       بالكامل مبلغه باين في الكارت والسطر تكرار (طلب أحمد) */
    (owed > 0 ? '<div class="meta">مدفوع ' + esc(money(r.paid)) +
      ' • <span style="color:var(--red);font-weight:700">الباقي ' + esc(money(owed)) + "</span></div>" : "") +
    (r.notes ? '<div class="meta">📝 ' + esc(r.notes) + "</div>" : "") +
    (manual ? '<div class="actions">' +
      (owed > 0 ? '<button class="btn btn-sm btn-primary" type="button" data-action="pay-sale" data-id="' + esc(r.id) + '" aria-label="تسجيل دفع بيع ' + esc(r.service || "بيع") + (r.customer ? " — " + esc(r.customer) : "") + '">تسجيل دفع</button>' : "") +
      '<button class="btn btn-sm btn-danger" type="button" data-action="delete-sale" data-id="' + esc(r.id) + '" aria-label="حذف بيع ' + esc(r.service || "بيع") + (r.customer ? " — " + esc(r.customer) : "") + '">حذف</button>' +
      "</div>" : "") +
  "</div>";
}
/* البيع اليدوي بس، من غير سطور الاشتراكات: المالية مبيعاتها
   رقم فقط بطلب أحمد، والضغط على عنوانها بيفتح القائمة دي
   عشان البيع اللي مش مربوط بعميل يفضل يوصل له تعديل ودفع وحذف */
function manualSalesModal(){
  var rows = (state.sales || []).slice().sort(function(a, b){
    var ad = validDateStr(a.date), bd = validDateStr(b.date);
    return ad < bd ? 1 : (ad > bd ? -1 : 0);
  }).map(function(s){
    var cancelledSale = String(s.status || "") === "cancelled";
    return { kind:"manual", id:s.id, date:s.date || "",
      customer:s.customerName || "", customerId:s.customerId || "",
      service:s.service || "", platform:s.service || "",
      cancelled:cancelledSale,
      amount:cancelledSale ? Math.max(0, num(s.paid))
        : Math.max(0, num(s.amount)),
      paid:Math.max(0, num(s.paid)), cost:0, notes:s.notes || "" };
  });
  var capped = listCap(rows, "manualSales");
  openModal("بيع يدوي", rows.length
    ? capped.rows.map(function(r){ return financeSaleRow(r); }).join("") +
        capped.more
    : '<p class="meta">مفيش بيع يدوي</p>', true);
}
function financeExpenseRow(e){
  return '<div class="card">' +
    '<div class="entity-head"><div class="entity-text">' +
      '<div class="title-line">' + esc(e.title || e.name || "مصروف") + "</div>" +
      '<div class="meta">' + esc(fmtDate(e.date)) + (e.category ? " • " + esc(e.category) : "") + "</div>" +
    "</div>" +
    '<div class="b" style="overflow-wrap:anywhere;min-width:0;text-align:end">' + esc(money(expenseAmount(e))) + "</div></div>" +
    (e.notes ? '<div class="meta">📝 ' + esc(e.notes) + "</div>" : "") +
    '<div class="actions"><button class="btn btn-sm" type="button" data-action="edit-expense" data-id="' + esc(e.id) + '" aria-label="تعديل مصروف ' + esc(e.title || e.name || "مصروف") + '">تعديل</button>' +
    '<button class="btn btn-sm btn-danger" type="button" data-action="delete-expense" data-id="' + esc(e.id) + '" aria-label="حذف مصروف ' + esc(e.title || e.name || "مصروف") + '">حذف</button></div>' +
  "</div>";
}
/* آخر حساب مالية اتعرض: بحث المصروفات بيحدّث قائمة المصروفات
   بس من نفس الحساب المعروض، بدل إعادة حساب المالية كلها
   ورسم الشاشة مع كل حرف. أي تغيير بيانات بيرسم الشاشة كاملة
   أصلاً وبيحدّث الحساب ده */
var financeViewTotals = null, financeViewPeriod = "";
/* فهرس بحث المصروفات لكل نسخة بيانات: الترتيب ونص كل
   مصروف ومبلغه جاهزين، فكل حرف بحث ما يعيدش فرز الكل
   وبناء نصوصه وتعبيره النمطي من الصفر. بيتمسح مع القفل */
var _expSearchIndex = null;
function expenseSearchRows(){
  var ver = (typeof dataVersion !== "undefined") ? dataVersion : 0;
  var fp = (state.expenses || []).length;
  if(_expSearchIndex && _expSearchIndex.ver === ver &&
     _expSearchIndex.stateRef === state &&
     _expSearchIndex.fp === fp)
    return _expSearchIndex.rows;
  var rows = (state.expenses || []).slice().sort(function(a, b){
    var ad = validDateStr(a.date), bd = validDateStr(b.date);
    return ad < bd ? 1 : (ad > bd ? -1 : 0);
  }).map(function(x){
    var text = (x.title || x.name || "") + " " + (x.category || "") +
      " " + (x.notes || "");
    return { x:x, amount:expenseAmount(x),
      textLatin: latinDigits(text).replace(/٫/g, ".").replace(/٬/g, "")
        .replace(/(\d)[, \u00A0](?=\d{3}(?:\D|$))/g, "$1"),
      hay: text + " " + (x.date || "") + " " + expenseAmount(x),
      hayNorm: typeof _searchHay === "function"
        ? _searchHay(text + " " + (x.date || "") + " " +
            expenseAmount(x)) : "" };
  });
  _expSearchIndex = { ver:ver, stateRef:state, fp:fp, rows:rows };
  return rows;
}
function financeExpensesHtml(t, out){
  var expQuery = (typeof expSearch === "string") ? expSearch : "";
  /* فاصلة عشرية عربية («١٢٫٥») وفاصلة آلاف عربية زي
     الأرقام العربية نفسها، وإلا بحث المبلغ ما يلاقيش مصروفه */
  var expNumQuery = latinDigits(expQuery.trim())
    .replace(/٫/g, ".").replace(/٬/g, "");
  /* بحث مبلغ بفاصلة/مسافة آلاف («1,500» أو «1 500») أو فاصلة
     عشرية («12,5»): يتحول لرقم صافي زي num، وإلا ما يلاقيش
     مصروفه. النص كله لازم يكون رقم، مش رقم وكلام */
  if(/^(?:\d{1,3}(?:[, \u00A0]\d{3})+(?:\.\d+)?|\d+,\d+|\d{1,3}(?:\.\d{3})+,\d+)$/
      .test(expNumQuery))
    expNumQuery = String(num(expNumQuery));
  /* بحث المصروفات يوصل لكل المصروفات، مش فترة الشاشة بس:
     مصروف بره النهاردة/الشهر ده/الشهر اللي فات كان ما
     يوصلش له تعديل ولا حذف. من غير بحث القائمة والمجموع
     للفترة زي ما هما بالظبط (قرار المالية) */
  var expWhole = /^\d+(\.\d+)?$/.test(expNumQuery)
    ? new RegExp("(^|[^0-9.])" +
        expNumQuery.replace(".", "\\.") + "([^0-9.]|$)") : null;
  var shownExp = !expQuery.trim() ? t.expenses
    : expenseSearchRows().filter(function(r){
    var x = r.x;
    if(expWhole){
      if(r.amount === Number(expNumQuery)) return true;
      /* مبلغ مكتوب في العنوان بفاصلة/مسافة آلاف («1,500»)
         يطابق بحث 1500 زي ما هو مكتوب (في الفهرس) */
      if(expWhole.test(r.textLatin)) return true;
      return String(x.date || "").split("-").indexOf(
        expNumQuery.length === 1 ? "0" + expNumQuery : expNumQuery) >= 0;
    }
    return typeof searchMatch !== "function" ||
      searchMatch(r.hay, expQuery, r.hayNorm || undefined);
  }).map(function(r){ return r.x; });
  if(out) out.count = shownExp.length;
  /* مصروفات صفر في الفترة ومن غير بحث: مفيش كارت فاضي،
     العنوان وزرار «＋ مصروف» كفاية. البحث شغال على الكل */
  if(!t.expenses.length && !expQuery.trim()) return "";
  if(!shownExp.length) return '<div class="empty"><p>مفيش نتائج</p></div>';
  var cappedExp = listCap(shownExp, "expenses");
  return cappedExp.rows.map(financeExpenseRow).join("") + cappedExp.more;
}
function viewFinance(){
  /* فترتا «آخر 7 أيام» و«كل الفترة» اتشالوا بطلب أحمد؛
     لو الفترة الحالية واحدة منهم ترجع للشهر ده بأمان */
  if(["today", "month", "last"].indexOf(financePeriod) < 0)
    financePeriod = "month";
  var t = financeTotals();
  financeViewTotals = t;
  financeViewPeriod = financePeriod;
  var html = '<div class="finance-view">' + financePeriodBar();
  html += '<div class="card">' +
    '<div class="counts" style="margin:0">' +
      '<div class="count-box"><div class="num">' + esc(money(t.sales)) + '</div><div class="lbl">المبيعات</div></div>' +
      '<div class="count-box"><div class="num">' + esc(money(t.expTotal)) + '</div><div class="lbl">المصروفات</div></div>' +
      '<div class="count-box"><div class="num" style="color:' + (t.profit < 0 ? "var(--red)" : "var(--brand)") + '">' +
        esc(money(t.profit)) + '</div><div class="lbl">الربح</div></div>' +
      '<div class="count-box"><div class="num">' + esc(money(t.owedAll)) + '</div><div class="lbl">الباقي على العملاء</div></div>' +
    "</div>" +
  "</div>";

  /* بطلب أحمد: سطر المبيعات رجع لشكله القديم «المبيعات (N)»
     بنفس مكانه وشكله، بس الرقم عدد بيعات الفترة كلها
     (اشتراكات وتجديدات وبيع يدوي) من نفس سطور حساب المربع
     فوق، فما يبانش «(0)» والمبيعات 100 جنيه. سطر بمبلغ صفر
     مش بيعة، ومن غير قائمة اشتراكات بالأسماء. زرار «＋ بيع»
     زي ما هو، والبيع اليدوي له زراره الصغير لما يكون موجود
     عشان يفضل يوصل له تعديل ودفع وحذف */
  var salesCount = t.rows.filter(function(r){
    return r.amount > 0;
  }).length;
  var manualCount = (state.sales || []).length;
  html += '<div class="section-head">' +
    '<h2>المبيعات (' + salesCount + ')</h2>' +
    '<span style="display:flex;gap:8px">' +
    (manualCount ? '<button class="btn btn-sm" type="button" data-action="manual-sales">بيع يدوي (' +
      manualCount + ')</button>' : '') +
    '<button class="btn btn-sm btn-primary" type="button" data-action="add-sale">＋ بيع</button></span></div>';

  var expOut = {};
  var expHtml = financeExpensesHtml(t, expOut);
  var expQuery0 = (typeof expSearch === "string") ? expSearch : "";
  html += '<div class="section-head"><h2 id="expCount">المصروفات (' +
    (expQuery0.trim() ? expOut.count : t.expenses.length) + ')</h2>' +
    '<button class="btn btn-sm btn-primary" type="button" data-action="add-expense">＋ مصروف</button></div>';
  /* بحث المصروفات بالاسم والتصنيف والملاحظة، بنفس شكل بحث
     العملاء والحسابات، عشان مصروف قديم يتلاقى من غير لف.
     بحث برقم بس («150») بيطابق المبلغ بالظبط أو رقم كامل،
     مش جزء من 1500 (في financeExpensesHtml) */
  var expQuery = (typeof expSearch === "string") ? expSearch : "";
  /* خانة البحث تظهر لو فيه أي مصروف أصلاً، حتى لو بره
     الفترة المعروضة، عشان يتلاقى ويتعدل أو يتمسح */
  if(t.expenses.length || (state.expenses || []).length || expQuery)
    html += '<input class="search" id="expSearch" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="بحث المصروفات" placeholder="بحث…" value="' + esc(expQuery) + '">';
  html += '<div id="expResults">' + expHtml + "</div>";
  return html + "</div>";
}
/* اقتراحات العملاء بسقف 50 معروضة: 5000 عميل كانوا بيتبنوا
   كلهم في القائمة مع فتح فورم البيع. الخانة نص حر والقائمة
   هي وسيلة الاختيار الوحيدة، فالكتابة بتعيد بناء المطابق
   بس (نفس السقف) وأي عميل لسه بيتلاقى بالكتابة */
var _custNormCache = Object.create(null), _custNormCacheSize = 0;
function customerDatalistOptions(query){
  var q = normalizeText(query || "");
  var seen = Object.create(null), out = [];
  var list = state.customers || [];
  for(var i = 0; i < list.length && out.length < 50; i++){
    var name = list[i] && list[i].name;
    if(!name || seen[name]) continue;
    seen[name] = true;
    if(q){
      var norm = _custNormCache[name];
      if(norm === undefined){
        if(_custNormCacheSize > 10000){
          _custNormCache = Object.create(null); _custNormCacheSize = 0;
        }
        _custNormCacheSize++;
        norm = _custNormCache[name] = normalizeText(name);
      }
      /* الاسم المعكوس («محمد احمد») يقترح صاحبه زي منتقي
         الاشتراك، وإلا البيع يتحفظ نصاً حراً وباقيه ما
         يظهرش على كارت العميل */
      if(norm.indexOf(q) < 0 &&
         !(typeof searchMatch === "function" &&
           searchMatch(name, query))) continue;
    }
    out.push('<option value="' + esc(name) + '"></option>');
  }
  return out.join("");
}
function customerDatalist(){
  return '<datalist id="custNames">' +
    customerDatalistOptions("") + "</datalist>";
}
document.addEventListener("input", function(ev){
  var t = ev.target;
  if(!t || (t.id !== "saCustomer" && t.id !== "esCustomer")) return;
  var dl = document.getElementById("custNames");
  if(dl) dl.innerHTML = customerDatalistOptions(t.value);
});
function saleForm(){
  openModal("بيع جديد",
    '<form data-form="sale">' +
      '<div class="field"><label for="saService">الخدمة أو الباقة</label>' +
        '<input id="saService" name="service" type="text" maxlength="200" list="platList" required></div>' +
      platformSuggestions() +
      '<div class="field"><label for="saCustomer">العميل</label>' +
        '<input id="saCustomer" name="customerName" type="text" maxlength="200" list="custNames"></div>' +
      customerDatalist() +
      '<div class="grid2">' +
        '<div class="field"><label for="saAmount">المبلغ</label>' +
          '<input id="saAmount" name="amount" type="text" required inputmode="decimal"></div>' +
        '<div class="field"><label for="saPaid">المدفوع</label>' +
          '<input id="saPaid" name="paid" type="text" inputmode="decimal" value="0"></div>' +
      "</div>" +
      '<div class="field"><label for="saDate">التاريخ</label>' +
        '<input id="saDate" name="date" type="date" value="' + esc(todayStr()) + '"></div>' +
      '<div class="field"><label for="saNotes">ملاحظة</label>' +
        '<textarea id="saNotes" name="notes" maxlength="1000"></textarea></div>' +
      '<button class="btn btn-primary btn-big" type="submit">سجّل البيع</button>' +
    "</form>");
}
function salePaymentForm(sale){
  var owed = Math.round(
    Math.max(0, num(sale.amount) - num(sale.paid)) * 100) / 100;
  openModal("تسجيل دفع",
    '<p class="meta">' + esc(sale.service) + (sale.customerName ? " — " + esc(sale.customerName) : "") +
      " • الباقي " + esc(money(owed)) + "</p>" +
    '<form data-form="sale-payment" data-id="' + esc(sale.id) + '">' +
      '<div class="field"><label for="spAmount">المبلغ المدفوع</label>' +
        '<input id="spAmount" name="amount" type="text" inputmode="decimal" required value="' + esc(owed) + '"></div>' +
      '<button class="btn btn-primary btn-big" type="submit">سجّل الدفع</button>' +
    "</form>");
}
function expenseForm(exp){
  var isEdit = !!exp;
  exp = exp || {};
  openModal(isEdit ? "تعديل المصروف" : "مصروف جديد",
    '<form data-form="expense" data-id="' + esc(exp.id || "") + '">' +
      '<div class="field"><label for="exTitle">اسم المصروف</label>' +
        '<input id="exTitle" name="title" type="text" maxlength="200" required value="' +
        esc(expenseTitle(exp)) + '"></div>' +
      '<div class="grid2">' +
        '<div class="field"><label for="exAmount">المبلغ</label>' +
          '<input id="exAmount" name="amount" type="text" required inputmode="decimal" value="' +
          esc(isEdit ? expenseAmount(exp) : "") + '"></div>' +
        '<div class="field"><label for="exDate">التاريخ</label>' +
          '<input id="exDate" name="date" type="date" value="' +
          esc(validDateStr(exp.date) ? exp.date : todayStr()) + '"></div>' +
      "</div>" +
      '<div class="field"><label for="exCategory">التصنيف</label>' +
        '<input id="exCategory" name="category" type="text" maxlength="100" value="' +
        esc(exp.category || "") + '"></div>' +
      '<div class="field"><label for="exNotes">ملاحظة</label>' +
        '<textarea id="exNotes" name="notes" maxlength="1000">' + esc(exp.notes || "") + '</textarea></div>' +
      '<button class="btn btn-primary btn-big" type="submit">' +
        (isEdit ? "حفظ التعديل" : "سجّل المصروف") + '</button>' +
    "</form>");
}


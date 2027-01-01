/* ---------- الشاشات ---------- */
var VIEW_TITLES = { home:"الرئيسية", accounts:"حساباتي", customers:"عملائي", renewals:"التجديدات", finance:"المالية", settings:"الإعدادات" };
/* طلب تجديد معلّق مدفوع لعميل مش موجود في النسخة
   المستوردة: الطلب مشفر بباسورد العميل فبعد تبديل
   الحالة مش هيتفك ولا يبان، فيختفي بصمت رغم إنه
   مدفوع. لقطته بتتنقل ليتامى المستوردة زي لقطة حذف
   العميل من الواجهة، فتبان في «التجديدات» غير
   صالحة لحد ما أحمد يرفضها، والعميل ما يرجعش */
function carryOrphanRenewalsOnImport(prevState, importedState,
    liveList){
  if(!importedState || typeof importedState !== "object") return;
  var importedCustIds = Object.create(null);
  (importedState.customers || []).forEach(function(c){
    if(c && c.id != null) importedCustIds[c.id] = true;
  });
  var prevPending = [];
  if(Array.isArray(liveList))
    prevPending = prevPending.concat(liveList);
  if(prevState && Array.isArray(prevState.orphanRenewals))
    prevPending = prevPending.concat(prevState.orphanRenewals);
  var orphanSnaps = [];
  prevPending.forEach(function(e){
    if(!e || !e.id || !e.customerId ||
       importedCustIds[e.customerId] ||
       orphanSnaps.some(function(x){ return x.id === e.id; }))
      return;
    var prevCust = prevState &&
      (prevState.customers || []).filter(function(c){
        return c && c.id === e.customerId; })[0];
    var prevSub = prevState &&
      (prevState.subscriptions || []).filter(function(x){
        return x && x.id === e.sid; })[0];
    orphanSnaps.push({
      id:e.id, customerId:e.customerId, sid:e.sid,
      name:e.name || (prevCust && prevCust.name) || "",
      phone:e.phone || (prevCust && prevCust.phone) || "",
      password:e.password ||
        (prevCust &&
         typeof portalNormalizePassword === "function" &&
         typeof portalPasswordValid === "function" &&
         portalPasswordValid(prevCust.portalPassword)
          ? portalNormalizePassword(prevCust.portalPassword)
          : ""),
      platform:e.platform || (prevSub
        ? subPlatformName(prevSub) : ""),
      plan:e.plan || (prevSub ? subPlanName(prevSub) : ""),
      months:e.months, price:e.price,
      fullPrice:e.fullPrice || 0, at:e.at || 0,
      payMethod:e.payMethod || "",
      payerPhone:e.payerPhone || "",
      payTo:e.payTo || "" });
  });
  if(!orphanSnaps.length) return;
  if(!Array.isArray(importedState.orphanRenewals))
    importedState.orphanRenewals = [];
  orphanSnaps.forEach(function(snap){
    importedState.orphanRenewals =
      importedState.orphanRenewals
        .filter(function(x){ return !x || x.id !== snap.id; });
    importedState.orphanRenewals.push(snap);
  });
}
var _lastRenderView = null;
var _settingsDrafts = null;
function render(){
  if(!state) return;
  /* رسم جاي من المزامنة وانت بتكتب ما يقطعش الكتابة: أي
     خانة مركّزة جوه #view (بحث أو إعدادات: كلمة مرور
     جديدة، اسم جهاز، طرق دفع…) تتحفظ قيمتها ومؤشرها
     وترجع بعد الرسم، مش خانات البحث بس. خانات الاختيار
     والملفات بره: حالتها من البيانات المرسومة نفسها.
     وتغيير الشاشة ما ينقلش قيمة لخانة بنفس الاسم هناك */
  var typing = null, keptFields = null, keptPwOpen = false,
      keptPwFields = null;
  var focusBtn = null;
  try{
    var act = document.activeElement;
    var viewEl = $("#view");
    var tag = act && String(act.tagName || "").toUpperCase();
    var type = String((act && act.type) || "").toLowerCase();
    if(act && act.id && _lastRenderView === currentView &&
       (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") &&
       ["checkbox","radio","file","button","submit","hidden"]
         .indexOf(type) < 0 &&
       (!viewEl || !viewEl.contains || viewEl.contains(act)))
      typing = { id:act.id, value:act.value,
        start:act.selectionStart, end:act.selectionEnd };
    /* خانات الإعدادات غير المركّزة ما تضيعش مع رسم المزامنة:
       طرق الدفع وكلمات المرور اللي اتكتبت ولسه ما اتحفظتش
       تفضل، واللي ما اتلمسش ياخد قيمة الرسم الجديد عشان
       تحديث جهاز تاني يبان. التمييز بقيمة الخانة الافتراضية
       المرسومة (defaultValue/defaultChecked) */
    /* زرار مركّز (طي/فترة/عرض الكل) ما يضيعش تركيزه مع
       إعادة الرسم، الكيبورد يكمل من نفس مكانه */
    if(act && act.getAttribute && viewEl && viewEl.contains &&
       viewEl.contains(act) &&
       (act.getAttribute("data-action") ||
        (tag === "A" && act.getAttribute("href")) ||
        ((type === "submit") && act.form &&
         act.form.getAttribute &&
         act.form.getAttribute("data-form")))){
      var actForm = act.form ||
        (act.closest ? act.closest("form") : null);
      focusBtn = { action:act.getAttribute("data-action"),
        id:act.getAttribute("data-id"),
        period:act.getAttribute("data-period"),
        platform:act.getAttribute("data-platform"),
        choice:act.getAttribute("data-choice"),
        view:act.getAttribute("data-view"),
        href:tag === "A" ? act.getAttribute("href") : null,
        label:act.getAttribute("aria-label") ||
          String(act.textContent || "").trim(),
        formKind:actForm && actForm.getAttribute
          ? actForm.getAttribute("data-form") : null,
        formId:actForm && actForm.getAttribute
          ? actForm.getAttribute("data-id") : null };
    }
    if(_lastRenderView === "settings" && viewEl &&
       viewEl.querySelectorAll){
      keptFields = [];
      $all("input[id], textarea[id], select[id]", viewEl)
        .forEach(function(el){
          /* خانات كلمة المرور ما تتخزنش مسودة أبداً: ما ترجعش
             بعد قفل أو استيراد أو تنقل بين الشاشات. بس رسم
             مزامنة لنفس شاشة الإعدادات وهي مفتوحة ما يمسحش
             اللي اتكتب فيها ولسه ما اتبعتش: تتحفظ في الذاكرة
             للرسم ده بس */
          if(el.id === "curPw" || el.id === "newPw" ||
             el.id === "newPw2"){
            if(currentView === "settings" &&
               el.value !== el.defaultValue){
              if(!keptPwFields) keptPwFields = [];
              keptPwFields.push({ id:el.id, value:el.value });
            }
            return;
          }
          var t = String(el.type || "").toLowerCase();
          if(["file","button","submit","hidden"].indexOf(t) >= 0)
            return;
          if(t === "checkbox" || t === "radio"){
            if(el.checked !== el.defaultChecked)
              keptFields.push({ id:el.id, checked:el.checked });
          } else if(el.tagName === "SELECT"){
            var opt = el.options && el.selectedIndex >= 0
              ? el.options[el.selectedIndex] : null;
            if(opt && !opt.defaultSelected)
              keptFields.push({ id:el.id, value:el.value });
          } else if(el.value !== el.defaultValue){
            keptFields.push({ id:el.id, value:el.value });
          }
        });
      var pwForm = document.getElementById("changePwForm");
      keptPwOpen = !!(pwForm && pwForm.style.display !== "none");
      /* مسودة إعدادات ما اتحفظتش وداس تبويب بالغلط: تفضل
         محفوظة وترجع لما يرجع للإعدادات، ما تضيعش بصمت */
      if(currentView !== "settings"){
        _settingsDrafts = keptFields.length ? keptFields : null;
        keptFields = null; keptPwOpen = false;
      }
    }else if(currentView === "settings" && _settingsDrafts){
      keptFields = _settingsDrafts; _settingsDrafts = null;
    }
  }catch(e){}
  _lastRenderView = currentView;
  $("#pageTitle").textContent = VIEW_TITLES[currentView] || "KYVARA";
  $("#gearBtn").classList.toggle("active", currentView === "settings");
  $all("#bottomNav button").forEach(function(b){
    var isCur = b.getAttribute("data-view") === currentView;
    b.classList.toggle("active", isCur);
    if(isCur) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  /* شارة التجديدات تتحدث مع كل رسم (وصول/تأكيد/رفض/تنقل)
     من غير ما تلمس الشاشة أو خانة البحث اللي بيكتب فيها */
  if(typeof portalUpdateRenewalsBadge === "function")
    portalUpdateRenewalsBadge();
  var html = "";
  if(currentView === "home") html = viewHome();
  else if(currentView === "accounts") html = viewAccounts();
  else if(currentView === "customers") html = viewCustomers();
  else if(currentView === "renewals") html = viewRenewals();
  else if(currentView === "finance") html = viewFinance();
  else if(currentView === "settings") html = viewSettings();
  $("#view").innerHTML = html;
  if(currentView === "settings" && typeof refreshLatestVersion === "function") refreshLatestVersion();
  bindSearch();
  if(keptFields) keptFields.forEach(function(k){
    var el = document.getElementById(k.id);
    if(!el) return;
    if(k.checked !== undefined) el.checked = k.checked;
    else el.value = k.value;
  });
  if(keptPwOpen){
    var pwForm2 = document.getElementById("changePwForm");
    if(pwForm2) pwForm2.style.display = "";
  }
  if(keptPwFields && currentView === "settings")
    keptPwFields.forEach(function(k){
      var el = document.getElementById(k.id);
      if(el) el.value = k.value;
    });
  if(focusBtn && !typing){
    var btns = $all("#view [data-action], #view a[href], " +
      "#view button[type=submit], #view input[type=submit]");
    for(var bi = 0; bi < btns.length; bi++){
      var cand = btns[bi];
      var candForm = cand.form ||
        (cand.closest ? cand.closest("form") : null);
      var candLabel = cand.getAttribute("aria-label") ||
        String(cand.textContent || "").trim();
      var match = focusBtn.action
        ? cand.getAttribute("data-action") === focusBtn.action &&
          cand.getAttribute("data-id") === focusBtn.id &&
          cand.getAttribute("data-period") === focusBtn.period &&
          cand.getAttribute("data-platform") === focusBtn.platform &&
          cand.getAttribute("data-choice") === focusBtn.choice &&
          cand.getAttribute("data-view") === focusBtn.view
        : focusBtn.href
        ? cand.getAttribute("href") === focusBtn.href &&
          candLabel === focusBtn.label
        : !!focusBtn.formKind && !!candForm &&
          candForm.getAttribute &&
          candForm.getAttribute("data-form") === focusBtn.formKind &&
          candForm.getAttribute("data-id") === focusBtn.formId;
      if(match){
        /* استرجاع التركيز بعد رسم مزامنة ما يحرّكش الصفحة
           من مكانها، وويب فيو قديم ما يعرفش الاختيار يرجع
           للتركيز العادي */
        try{ cand.focus({ preventScroll:true }); }
        catch(e){ try{ cand.focus(); }catch(e2){} }
        break;
      }
    }
  }
  if(typing){
    var el = document.getElementById(typing.id);
    if(el){
      if(el.value !== typing.value) el.value = typing.value;
      try{ el.focus({ preventScroll:true }); }
      catch(e){ try{ el.focus(); }catch(e2){} }
      try{ el.setSelectionRange(typing.start, typing.end); }catch(e){}
    }
  }
}
/* «عرض الكل» لسياق العرض الحالي بس: تغيير البحث أو الفترة
   أو الشاشة يرجّع القائمة لأول 80، بدل ما تفضل آلاف الكروت
   تترسم مع كل تحديث لحد قفل التطبيق */
function resetListShowAll(keys){
  if(typeof listShowAll === "undefined" || !listShowAll) return;
  if(!keys){ listShowAll = {}; return; }
  keys.forEach(function(k){
    if(k.slice(-1) === "*"){
      var prefix = k.slice(0, -1);
      Object.keys(listShowAll).forEach(function(x){
        if(x.indexOf(prefix) === 0) delete listShowAll[x];
      });
    } else delete listShowAll[k];
  });
}
var _viewScroll = {};
function goto(view, fromPop){
  /* اسم شاشة قديم/مجهول في سجل الرجوع (شاشة اتسمّت أو
     اتشالت في تحديث) ما يطلعش شاشة فاضية: يقع على
     الرئيسية */
  if(!Object.prototype.hasOwnProperty.call(VIEW_TITLES, view))
    view = "home";
  if(view === currentView && $("#view") && $("#view").innerHTML){
    if(!fromPop) window.scrollTo(0,0);
    return;
  }
  /* مكان تمرير الشاشة اللي سايبينها يتحفظ، والرجوع بزر
     الرجوع يرجّعه بدل أول القائمة؛ التنقل العادي من
     التبويبات يبدأ من فوق زي ما كان */
  try{ _viewScroll[currentView] =
    window.scrollY || document.documentElement.scrollTop || 0;
  }catch(e){}
  resetListShowAll();
  currentView = view; render();
  /* ظهور هادي لمحتوى الشاشة الجديدة بس عند التنقل بين
     التبويبات، مش مع كل رسم مزامنة أو بحث */
  try{
    var viewEl2 = $("#view");
    if(viewEl2 && viewEl2.classList){
      viewEl2.classList.remove("view-in");
      void viewEl2.offsetWidth;
      viewEl2.classList.add("view-in");
    }
  }catch(e){}
  if(typeof syncNavHeight === "function") syncNavHeight();
  window.scrollTo(0, fromPop ? (_viewScroll[view] || 0) : 0);
  if(!fromPop){
    try{ history.pushState({ sdView:view, sdSeq:++_histSeq }, "");
    _histPos = _histSeq; }catch(e){}
  }
}
/* عدّي نص الليل والتطبيق مفتوح: الشارات وفترة المالية
   بتاعة إمبارح ما تفضلش لحد ما يتنقل. فحص خفيف كل نص
   دقيقة وعند الرجوع للتطبيق، والرسم بيستنى لو نافذة
   مفتوحة عشان ما يمسحش اللي بيكتبه فيها، وبيتعمل أول
   ما تقفل في الفحص اللي بعده */
var _daySeen = todayStr();
function dayRolloverCheck(){
  var today = todayStr();
  if(today === _daySeen) return;
  if(!state){ _daySeen = today; return; }
  var modal = $("#modalRoot");
  if(modal && modal.innerHTML) return;
  _daySeen = today;
  render();
}
var _dayTimer = setInterval(dayRolloverCheck, 30000);
if(_dayTimer && _dayTimer.unref) _dayTimer.unref();
document.addEventListener("visibilitychange", function(){
  if(!document.hidden) dayRolloverCheck();
});
if(typeof window !== "undefined" && window.addEventListener){
  window.addEventListener("focus", dayRolloverCheck);
  window.addEventListener("pageshow", dayRolloverCheck);
}
var searchTimer = null;
function bindSearch(){
  /* الكتابة فورية: الحرف بيظهر في الخانة على طول، والبحث بيستنى
     لحظة بعد آخر حرف وبيحدّث النتائج بس من غير ما يلمس الخانة
     أو الكيبورد أو يعيد رسم الشاشة كلها */
  function debounced(id, set){
    return function(ev){
      /* سقف 100 حرف لكلمة البحث: لصق نص ضخم في الخانة كان
         بيجمّد الشاشة ثواني في تجهيز البحث والمطابقة، وأي
         بحث حقيقي (اسم/رقم/تاريخ) أقصر من كده بكتير */
      set(String(ev.target.value || "").slice(0, 100));
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function(){ refreshKeepFocus(id); }, 150);
    };
  }
  var a = $("#accSearch");
  if(a) a.addEventListener("input", debounced("accSearch", function(v){
    accSearch = v; resetListShowAll(["accounts"]);
  }));
  var c = $("#custSearch");
  if(c) c.addEventListener("input", debounced("custSearch", function(v){
    custSearch = v; resetListShowAll(["customers", "custSubs-*", "custSales-*"]);
  }));
  var r = $("#renewSearch");
  if(r) r.addEventListener("input", debounced("renewSearch", function(v){
    renewSearch = v; resetListShowAll(["renewalsPending"]);
  }));
  var x = $("#expSearch");
  if(x) x.addEventListener("input", debounced("expSearch", function(v){
    expSearch = v; resetListShowAll(["expenses"]);
  }));
}
/* الموبايل: الشريط السفلي يختفي والكيبورد مفتوح بدل ما
   يطفو فوقه، وارتفاعه الفعلي (خط نظام كبير) يتحسب فآخر
   المحتوى ما يتغطاش، وزرار بحث الكيبورد يقفل الكيبورد
   ويبين النتائج بدل ما يسيبه مغطيها */
function syncNavHeight(){
  try{
    var nav = document.getElementById("bottomNav");
    if(nav && nav.offsetHeight)
      document.documentElement.style.setProperty(
        "--nav-h", nav.offsetHeight + "px");
  }catch(e){}
}
if(typeof document !== "undefined" && document.addEventListener){
  /* خانات الكيبورد بس: القائمة المنسدلة ومنتقي التاريخ
     والوقت واللون مفيهومش كيبورد، فالشريط السفلي ما
     يختفيش وحشوة الجسم ما تنهارش وهم مركزين */
  function kbField(t){
    var tag = t && String(t.tagName || "").toUpperCase();
    var type = String((t && t.type) || "").toLowerCase();
    return tag === "TEXTAREA" || (tag === "INPUT" &&
      ["checkbox","radio","file","button","submit","hidden",
       "reset","image","date","time","month","week",
       "datetime-local","color","range"].indexOf(type) < 0);
  }
  document.addEventListener("focusin", function(ev){
    if(kbField(ev.target))
      document.body.classList.add("kb-open");
  });
  document.addEventListener("focusout", function(ev){
    var t = ev.target;
    setTimeout(function(){
      if(!kbField(document.activeElement))
        document.body.classList.remove("kb-open");
    }, 60);
  });
  /* قفل الكيبورد بزر الرجوع أو السحب أو الرجوع من الخلفية
     ممكن يسيب الخانة مركّزة من غير focusout، فالشريط
     السفلي كان يفضل مختفي. ارتفاع الشاشة هو الشاهد:
     رجع لطوله الكامل يبقى الكيبورد قفل، وانكمش جامد
     والخانة مركّزة يبقى فتح (حتى لو التركيز ما اتغيرش) */
  var _kbMaxH = 0, _kbW = 0, _kbShrunk = false, _kbLastH = 0;
  function kbViewportCheck(){
    try{
      var vv = (typeof window !== "undefined" &&
        window.visualViewport) ? window.visualViewport : null;
      var h = vv ? vv.height
        : (typeof window !== "undefined" ? window.innerHeight : 0);
      var w = vv ? vv.width
        : (typeof window !== "undefined" ? window.innerWidth : 0);
      if(!h) return;
      if(w && _kbW && Math.abs(w - _kbW) > 40){
        /* تدوير الشاشة: الطول الكامل اتغير، نبدأ من جديد */
        _kbMaxH = h; _kbW = w; _kbShrunk = false; _kbLastH = h;
        if(!kbField(document.activeElement))
          document.body.classList.remove("kb-open");
        return;
      }
      if(w) _kbW = w;
      /* أول قياس والكيبورد مفتوح أصلاً: الطول الكامل ما
         اتسجلش، بس نمو مفاجئ كبير بعده يعني الكيبورد قفل */
      if(_kbLastH && h - _kbLastH > 120 &&
         document.body.classList.contains("kb-open")){
        _kbShrunk = false;
        document.body.classList.remove("kb-open");
      }
      _kbLastH = h;
      if(h > _kbMaxH) _kbMaxH = h;
      if(_kbMaxH - h > 120){
        _kbShrunk = true;
        if(kbField(document.activeElement))
          document.body.classList.add("kb-open");
      } else if(_kbShrunk && _kbMaxH - h < 80){
        /* ما نمسحش إلا لو شفنا الانكماش فعلاً قبلها:
           كيبورد بيغطي من غير ما يصغّر الشاشة ما يخليش
           أي resize عابر يرجّع الشريط فوقه */
        _kbShrunk = false;
        document.body.classList.remove("kb-open");
      }
    }catch(e){}
  }
  function kbClearIfIdle(){
    if(!kbField(document.activeElement))
      document.body.classList.remove("kb-open");
    /* مزامنة قياس الارتفاع دايماً، عشان نمو قديم ما
       يتفسرش بعدين إنه قفل كيبورد وهو لسه مفتوح */
    kbViewportCheck();
  }
  document.addEventListener("visibilitychange", function(){
    if(!document.hidden) kbClearIfIdle();
  });
  var _kbWin = (typeof window !== "undefined") ? window : null;
  if(_kbWin && _kbWin.addEventListener){
    _kbWin.addEventListener("resize", kbViewportCheck);
    _kbWin.addEventListener("orientationchange", kbViewportCheck);
    _kbWin.addEventListener("pageshow", kbClearIfIdle);
    _kbWin.addEventListener("focus", kbClearIfIdle);
    if(_kbWin.visualViewport &&
       _kbWin.visualViewport.addEventListener)
      _kbWin.visualViewport.addEventListener(
        "resize", kbViewportCheck);
  }
  document.addEventListener("keydown", function(ev){
    var t = ev.target;
    if((ev.key === "Enter" || ev.keyCode === 13) && t &&
       ((t.classList && t.classList.contains("search")) ||
        t.id === "sbCustomerSearch")){
      ev.preventDefault();
      if(t.blur) t.blur();
    }
  });
}
if(typeof window !== "undefined" && window.addEventListener){
  window.addEventListener("resize", syncNavHeight);
  window.addEventListener("orientationchange", syncNavHeight);
}
function refreshKeepFocus(id){
  /* بحث العملاء: النتائج بس اللي تتحدث، خانة البحث والكيبورد
     ما يتلمسوش فالحروف ما تتأخرش وهي بتتكتب */
  if(id === "custSearch" && currentView === "customers"){
    var box = document.getElementById("custResults");
    if(box && typeof customerResultsHtml === "function"){
      var out = {};
      box.innerHTML = customerResultsHtml(out);
      /* العدّاد فوق يبقى عدد النتائج وانت بتبحث، مش كل العملاء:
         «عملائي (1)» فوق «مفيش نتائج» كانت بتلخبط. العدد من
         نفس تصفية النتائج، مش تصفية تانية مع كل حرف */
      var cnt = document.getElementById("custCount");
      if(cnt) cnt.textContent = "عملائي (" +
        (custSearch ? out.count : state.customers.length) + ")";
      return;
    }
  }
  /* بحث المصروفات: قائمة المصروفات بس تتحدث من حساب المالية
     المعروض أصلاً، من غير إعادة حساب المالية ورسم الشاشة
     كلها مع كل حرف */
  if(id === "expSearch" && currentView === "finance" &&
     typeof financeExpensesHtml === "function" &&
     typeof financeViewTotals !== "undefined" && financeViewTotals &&
     financeViewPeriod === financePeriod){
    var expBox = document.getElementById("expResults");
    if(expBox){
      var expOut = {};
      expBox.innerHTML = financeExpensesHtml(financeViewTotals, expOut);
      /* العدد فوق يبقى عدد النتائج وانت بتبحث زي عملائي */
      var expCnt = document.getElementById("expCount");
      if(expCnt) expCnt.textContent = "المصروفات (" +
        (expSearch && expSearch.trim()
          ? expOut.count : financeViewTotals.expenses.length) + ")";
      return;
    }
  }
  /* بحث الحسابات: النتائج والعدد بس، زي العملاء، فخانة
     البحث والكيبورد والمؤشر ما يتهزوش مع كل حرف */
  if(id === "accSearch" && currentView === "accounts" &&
     typeof accountResultsHtml === "function"){
    var accBox = document.getElementById("accResults");
    if(accBox){
      var accOut = {};
      accBox.innerHTML = accountResultsHtml(accOut);
      var accCnt = document.getElementById("accCount");
      if(accCnt) accCnt.textContent = "حساباتي (" +
        (accSearch ? accOut.count : state.accounts.length) + ")";
      return;
    }
  }
  /* بحث التجديدات: خانة البحث نفسها تفضل مكانها بنفس
     العقدة والتركيز، وباقي الشاشة بس يتبدل بنتائج البحث.
     لو مفيش تجديدات أصلاً والبحث اتمسح، الشاشة ترجع
     لفراغها من غير خانة بحث بالرسم الكامل تحت */
  if(id === "renewSearch" && currentView === "renewals"){
    var renewInput = document.getElementById("renewSearch");
    var viewBox = document.getElementById("view");
    if(renewInput && viewBox && viewBox.contains &&
       viewBox.contains(renewInput) &&
       typeof document.createElement === "function"){
      var renewTmp = document.createElement("div");
      renewTmp.innerHTML = viewRenewals();
      var renewNewInput = renewTmp.querySelector
        ? renewTmp.querySelector("#renewSearch") : null;
      if(renewNewInput){
        if(renewNewInput.parentNode)
          renewNewInput.parentNode.removeChild(renewNewInput);
        var renewKids = Array.prototype.slice.call(
          viewBox.childNodes || []);
        renewKids.forEach(function(node){
          if(node !== renewInput) viewBox.removeChild(node);
        });
        while(renewTmp.firstChild)
          viewBox.appendChild(renewTmp.firstChild);
        if(typeof portalUpdateRenewalsBadge === "function")
          portalUpdateRenewalsBadge();
        return;
      }
    }
  }
  var old = document.getElementById(id);
  var selStart = old ? old.selectionStart : null;
  var selEnd = old ? old.selectionEnd : null;
  render();
  /* نافذة اتفتحت والمؤقّت شغال: النتائج تتحدث بس، التركيز
     ما يتسرقش لخانة البحث ورا النافذة */
  var modalRoot = document.getElementById("modalRoot");
  if(modalRoot && modalRoot.innerHTML) return;
  var el = document.getElementById(id);
  if(el){
    try{ el.focus({ preventScroll:true }); }
    catch(e){ try{ el.focus(); }catch(e2){} }
    try{
      el.setSelectionRange(selStart == null ? el.value.length : selStart,
        selEnd == null ? el.value.length : selEnd);
    }catch(e){}
  }
}
/* فهرس بحث خفيف في الذاكرة: تطبيع كل عميل مرة واحدة بدل كل حرف،
   وتجهيز كلمة البحث مرة واحدة بدل تكرارها مع كل عميل.
   الكتابة في الخانة لازم تفضل فورية على أندرويد 9. */
var _searchHayCache = (typeof Map === "function") ? new Map() : null;
var _searchPrepCache = { raw:null, cc:null, q:"", tokens:[], dates:[], digits:"", wants:null, aliases:[], aliasPairs:[], noMatch:false };
function _searchSep(t){ return t.replace(/[-\/_\\|•·~]+/g, " ")
  .replace(/\s+/g, " ").trim(); }
function _searchCountryCode(){
  return (typeof cleanCountryCode === "function")
    ? cleanCountryCode(
        (state && state.settings && state.settings.countryCode) || "20")
    : "20";
}
function _searchPrep(query){
  /* نفس سقف خانات البحث هنا كمان، فأي كلمة بحث جاية من أي
     مكان تاني (مش خانة مربوطة بـbindSearch) ما تجمّدش
     المطابقة بلصق ضخم */
  var raw = String(query == null ? "" : query).slice(0, 100);
  /* كود الدولة جزء من مفتاح الذاكرة: تغييره في الإعدادات
     بيغيّر صيغة أرقام الهاتف الموحدة، فالنتيجة القديمة ما
     تفضلش محفوظة لنفس كلمة البحث */
  var ccKey = _searchCountryCode();
  if(_searchPrepCache.raw === raw && _searchPrepCache.cc === ccKey)
    return _searchPrepCache;
  /* تاريخ كامل في البحث («02-01-2027» أو «2027-01-02»،
     بأرقام عربية كمان لأن normalizeText بيحوّلها) بيتاخد
     كوحدة واحدة قبل تفكيك الشرطات لمسافات: التفكيك كان
     بيخلي «02» تلاقي نفسها جوه «2027» و«01» في أي تاريخ
     في نفس الشهر، فبحث تاريخ كامل يرجّع حسابات ومصروفات
     مش بتاعته. التاريخ بيتمسح من كلمة البحث وباقي الكلمات
     (اسم/منصة) بتتطابق زي ما هي، والمطابقة نفسها في
     searchMatch على التاريخ الكامل بصيغتيه */
  var dates = [];
  /* الاستخراج من الخام بعد تحويل الأرقام العربية بس:
     normalizeText نفسه بيحوّل الشرطات لمسافات، فالتاريخ
     بيتمسح قبل ما يعدي عليه وباقي الكلمات تتطبع عادي */
  var rawLatin = (typeof latinDigits === "function")
    ? latinDigits(raw) : raw;
  /* التاريخ الكامل الأول، وبعده شهر-سنة، وإلا شهر-سنة
     ياكل «12-2026» من جوه تاريخ كامل «05-12-2026» */
  rawLatin = rawLatin.replace(
    /(^|[^\d])(\d{1,2})[-\/_](\d{1,2})[-\/_](\d{4})(?!\d)|(^|[^\d])(\d{4})[-\/_](\d{1,2})[-\/_](\d{1,2})(?!\d)/g,
    function(m, pre1, d1, m1, y1, pre2, y2, m2, d2){
      var d = +(d1 || d2), mo = +(m1 || m2), y = +(y1 || y2);
      var dim = [31, (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 29 : 28,
        31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
      if(d < 1 || mo < 1 || mo > 12 || d > dim) return m;
      function p2(n){ return (n < 10 ? "0" : "") + n; }
      dates.push({ dmy:p2(d) + " " + p2(mo) + " " + y,
        ymd:y + " " + p2(mo) + " " + p2(d),
        dmyRaw:d + " " + mo + " " + y,
        ymdRaw:y + " " + mo + " " + d });
      return (pre1 || pre2 || "") + " ";
    });
  /* شهر-سنة («12-2026» أو «2026-12») وحدة واحدة زي التاريخ
     الكامل: التفكيك كان بيخلي «12» تلاقي يوم 12 في شهر تاني
     و«2026» تلاقي سنته، فبحث ديسمبر يرجّع نوفمبر */
  rawLatin = rawLatin.replace(
    /(^|[^\d])(\d{1,2})[-\/_](\d{4})(?!\d)|(^|[^\d])(\d{4})[-\/_](\d{1,2})(?!\d)/g,
    function(m, pre1, m1, y1, pre2, y2, m2){
      var mo = +(m1 || m2), y = +(y1 || y2);
      if(mo < 1 || mo > 12 || y < 100) return m;
      function p2(n){ return (n < 10 ? "0" : "") + n; }
      dates.push({ dmy:p2(mo) + " " + y, ymd:y + " " + p2(mo),
        dmyRaw:mo + " " + y, ymdRaw:y + " " + mo });
      return (pre1 || pre2 || "") + " ";
    });
  var rawNorm = normalizeText(rawLatin);
  /* فواصل زي الشرطة والسلاش والأندرسكور زي المسافة في البحث بس:
     «عبد-الرحمن» تلاقي «عبد الرحمن» والعكس، من غير ما نلمس
     تطبيع النص العام اللي البحث والتواريخ معتمدين عليه */
  var q = _searchSep(rawNorm);
  /* «ال» التعريف في كلمة البحث ما تمنعش المطابقة: «المحمد»
     تلاقي «محمد» زي ما «محمد» بتلاقي «المحمد» أصلاً. القص
     في تجهيز البحث بس مش في التطبيع العام، فمطابقة الأسماء
     والمنصات بره البحث ما تتغيرش، والكلمات القصيرة (3 حروف
     أو أقل، زي «ال» نفسها) ما تتقصش */
  /* القص بس لو الباقي 4 حروف أو أكتر («المحمد» ← «محمد»):
     أسماء «ال» أصلية فيها زي «آلاء» و«إلهام» و«الله» قصها
     كان بيجيب عملاء ملهمش علاقة («أسماء» و«مهام» و«سله») */
  if(q) q = q.split(" ").map(function(t){
    return t.length >= 6 && t.indexOf("ال") === 0 ? t.slice(2) : t;
  }).join(" ");
  var digits = q.replace(/\D/g, "");
  /* آخر 5 أو 6 أرقام من الرقم لوحدها تلاقي صاحبه حتى لو
     الرقم محفوظ بمسافات («0101 234 5678»): المطابقة على
     آخر الرقم الموحد بس، مش أي حتة منه، فما تفيضش نتائج.
     الأرقام لازم تكون في كلمات رقمية صريحة، مش حتة من كلمة */
  var suffix = null;
  if(digits.length >= 5 && digits.length <= 6 &&
     q.split(" ").every(function(t){
       return /^\+?\d+$/.test(t) || !/\d/.test(t); }))
    suffix = digits;
  /* بادئة دولية صريحة قصيرة أثناء الكتابة («+2» لحد
     «+201098» أو «00201»): الرقم المحفوظ محلياً ما فيهوش
     «+20» فالمطابقة النصية كانت ترجع «مفيش نتائج» لحد ما
     الأرقام توصل 7، و5-6 أرقام منها كانت تتفسر لاحقة رقم
     مش بادئته. البادئة دي تتطابق على أول الرقم الموحد في
     searchMatch، وتلغي تفسير اللاحقة لنفس الأرقام */
  var intlPrefix = null;
  var qToks = q ? q.split(" ") : [];
  if(qToks.length && qToks.every(function(t){
       return /^\+?\d+$/.test(t); }) &&
     (qToks[0].charAt(0) === "+" ||
      qToks[0].indexOf("00") === 0)){
    var pd = qToks[0].indexOf("00") === 0
      ? digits.slice(2) : digits;
    if(pd.length >= 1 && pd.length < 7) intlPrefix = pd;
  }else{
    var intlToks = qToks.filter(function(t){
      return /^\+\d+$/.test(t); });
    if(intlToks.length === 1 && digits.length < 7 &&
       intlToks[0].length - 1 < 7)
      intlPrefix = intlToks[0].slice(1);
  }
  if(intlPrefix) suffix = null;
  var wants = null;
  if(digits.length >= 7 && typeof canonicalPhone === "function"){
    wants = [canonicalPhone(digits)];
    var ccSearch = ccKey;
    if(digits.indexOf(ccSearch) === 0 &&
       digits.length < ccSearch.length + 10)
      wants.push("0" + digits.slice(ccSearch.length));
    if(digits.charAt(0) === "0" && digits.length >= 8)
      wants.push(digits.slice(1));
  }
  var aliases = [], aliasPairs = [];
  /* المرادف كلمة كاملة في البحث زي platformNameMatchesAlias:
     «ابل» جوه «قابل» و«كانفا» جوه «كانفاس» مش مرادف، والحرف
     الباقي كان بيتلاقى في أي حتة فيرجّع عميل ملوش علاقة.
     «ال» لازقة في أول الكلمة («الابل») حدود مقبولة */
  function aliasInQuery(src){
    var from = 0, at;
    while((at = q.indexOf(src, from)) >= 0){
      var before = at ? q.charAt(at - 1) : "";
      var after = q.charAt(at + src.length);
      var alBefore = at >= 2 && q.slice(at - 2, at) === "ال" &&
        (at === 2 || q.charAt(at - 3) === " ");
      if((before === "" || before === " " || alBefore) &&
         (after === "" || after === " ")) return true;
      from = at + 1;
    }
    return false;
  }
  if(q) PLATFORM_ALIASES.forEach(function(pair){
    if(aliasInQuery(pair[0])){
      aliases.push(pair[1]);
      aliasPairs.push({ src:pair[0], alt:pair[1] });
    }
    if(aliasInQuery(pair[1])){
      aliases.push(pair[0]);
      aliasPairs.push({ src:pair[1], alt:pair[0] });
    }
  });
  /* بداية المرادف أثناء الكتابة («نتف» من نتفليكس، «يوتيو»
     من يوتيوب، «ديزن» من ديزني) تلاقي المنصة زي اقتراحات
     المنصات بالظبط، بدل «مفيش نتائج» لحد ما الكلمة تكمل.
     3 حروف أقل حاجة والمرادف نفسه أول كلمته 4 حروف فأكتر،
     فالمرادفات القصيرة (ابل/تود/osn) وحرفين ما يعملوش
     ضوضاء. الكلمة لازم تكون كلمة بحث كاملة بداية مرادف،
     مش حتة من نص كلمة («قابل» مش ابل)، و«ال» لازقة في
     أولها حدود مقبولة زي المرادف الكامل */
  if(q){
    var seenPair = Object.create(null);
    aliasPairs.forEach(function(p){
      seenPair[p.src + "\n" + p.alt] = true; });
    q.split(" ").forEach(function(tok){
      var bare = tok.length >= 5 && tok.indexOf("ال") === 0
        ? tok.slice(2) : tok;
      if(bare.length < 3) return;
      PLATFORM_ALIASES.forEach(function(pair){
        for(var side = 0; side < 2; side++){
          var alias = pair[side], alt = pair[1 - side];
          if(alias.length <= bare.length ||
             alias.split(" ")[0].length < 4 ||
             alias.indexOf(bare) !== 0) continue;
          var key = tok + "\n" + alt;
          if(seenPair[key]) continue;
          seenPair[key] = true;
          aliases.push(alt);
          aliasPairs.push({ src:tok, alt:alt });
        }
      });
    });
    /* «disney plus» مكتوبة حروف تلاقي Disney+ المسجلة
       بـ+ لازقة، والعكس «disney+» تلاقي المكتوبة حروف:
       plus/بلس بعد اسم هي نفس علامة + في أي منصة
       (Disney+/Apple TV+/Paramount+...)، في تجهيز البحث
       بس من غير لمس تطبيع النص العام ولا أسماء المنصات */
    var qToksPlus = q.split(" ");
    qToksPlus.forEach(function(tok, i){
      if((tok === "plus" || tok === "بلس") && i > 0){
        aliasPairs.push({ src:qToksPlus[i - 1] + " " + tok,
          alt:qToksPlus[i - 1] + "+" });
        if(i > 1) aliasPairs.push({
          src:qToksPlus[i - 2] + " " + qToksPlus[i - 1] +
            " " + tok,
          alt:qToksPlus[i - 2] + " " + qToksPlus[i - 1] + "+" });
      }
      if(tok.length > 1 && tok.charAt(tok.length - 1) === "+"){
        aliasPairs.push({ src:tok,
          alt:tok.slice(0, -1) + " plus" });
        aliasPairs.push({ src:tok,
          alt:tok.slice(0, -1) + " بلس" });
      }
    });
  }
  _searchPrepCache = { raw:raw, cc:ccKey, q:q,
    tokens:q ? q.split(" ") : [], dates:dates,
    digits:digits, wants:wants, suffix:suffix,
    intlPrefix:intlPrefix,
    aliases:aliases, aliasPairs:aliasPairs,
    /* بحث علامات ترقيم بس («.»/«؟؟») بيبقى فاضي بعد
       التطبيع، فكان بيطابق الكل كأن مفيش بحث: النص
       الأصلي غير الفاضي اللي بقى فاضي = مفيش نتائج،
       والفاضي/المسافات بس هو اللي يرجّع الكل */
    noMatch:!q && !dates.length && raw.trim() !== "" };
  return _searchPrepCache;
}
/* إخلاء نص الكاش الأقدم بدل مسحه كله: المسح الكلي فوق 3000
   عميل كان بيخلي كل بحث يعيد تطبيع كل الأسماء من الصفر
   فيقفز الوقت أكتر من الضعف فجأة */
function _searchCacheTrim(cache){
  if(cache.size <= 6000) return;
  var drop = cache.size - 3000, it = cache.keys(), step;
  while(drop-- > 0 && !(step = it.next()).done)
    cache.delete(step.value);
}
function _searchHay(haystack){
  var key = String(haystack == null ? "" : haystack);
  if(_searchHayCache){
    var hit = _searchHayCache.get(key);
    if(hit != null) return hit;
    _searchCacheTrim(_searchHayCache);
  }
  /* عازلات اتجاه التاريخ (fmtDate) بتتشال في البحث بس،
     وإلا لازقة في أول/آخر رقم التاريخ وتمنع مطابقة
     التاريخ الكامل كوحدة بحدود كلمات */
  var h = _searchSep(normalizeText(key)
    .replace(/[\u2066-\u2069]/g, ""));
  if(_searchHayCache) _searchHayCache.set(key, h);
  return h;
}
var _searchPhoneCache = (typeof Map === "function") ? new Map() : null;
function _searchPhones(h){
  /* الصيغة الموحدة للرقم معتمدة على كود الدولة، فهو جزء من
     مفتاح الذاكرة زي تجهيز كلمة البحث بالظبط */
  var key = _searchCountryCode() + "\n" + h;
  if(_searchPhoneCache){
    var hit = _searchPhoneCache.get(key);
    if(hit) return hit;
    _searchCacheTrim(_searchPhoneCache);
  }
  var out = [];
  /* التواريخ في نص البحث (04 01 2027 و2027 01 04) مش أرقام
     هاتف: لصق مجموعاتها كان بيخلي بحث 6 أرقام زي 012027
     يطابق حساب لمجرد تاريخ انتهائه. التاريخ نفسه بيتمطابق
     كوحدة في searchMatch، فشيله هنا ما بيأثرش على بحثه */
  var hNoDates = h.replace(
    /\b\d{1,2} \d{1,2} (?:19|20)\d{2}\b|\b(?:19|20)\d{2} \d{1,2} \d{1,2}\b/g,
    " ");
  (hNoDates.match(/\+?\d(?:[\d\s-]*\d)?/g) || []).forEach(function(p){
    /* الرقم بمسافات وبعده كلمة مرور في نفس نص البحث: التسلسل
       الأقصى بيبلع كلمة المرور، فكل نهاية مجموعة أرقام مرشح
       لوحده وآخر أرقام الرقم نفسه تفضل قابلة للمطابقة */
    var joined = "";
    p.split(/[\s-]+/).forEach(function(g){
      joined += g.replace(/\D/g, "");
      if(joined.length >= 7) out.push(canonicalPhone(joined));
    });
  });
  if(_searchPhoneCache) _searchPhoneCache.set(key, out);
  return out;
}
function searchMatch(haystack, query, preparedHay){
  var prep = _searchPrep(query);
  if(prep.noMatch) return false;
  var q = prep.q;
  /* نص مطبّع جاهز من فهرس البحث: ما نبحثش في ذاكرة
     النصوص بمفتاح طويل مع كل عميل وكل حرف */
  var h = typeof preparedHay === "string" ? preparedHay
    : _searchHay(haystack);
  /* التاريخ الكامل لازم يبقى موجود كوحدة بصيغة يوم شهر سنة
     أو سنة شهر يوم (الشرطات بقت مسافات في النصين)، وبحدود
     كلمات عشان «02 01 2027» ما تلاقيش نفسها حتة من أرقام
     أطول. باقي كلمات البحث بتكمل مطابقة عادية تحت */
  if(prep.dates && prep.dates.length){
    var padded = " " + h + " ";
    var dateOk = prep.dates.every(function(dt){
      return padded.indexOf(" " + dt.dmy + " ") >= 0 ||
        padded.indexOf(" " + dt.ymd + " ") >= 0 ||
        padded.indexOf(" " + dt.dmyRaw + " ") >= 0 ||
        padded.indexOf(" " + dt.ymdRaw + " ") >= 0;
    });
    if(!dateOk) return false;
    if(!q) return true;
  }else if(!q) return true;
  /* رقم مكتوب بمجموعات («0100 000 0000»): كل مجموعة لوحدها
     حتة من أرقام عملاء تانيين، فالمطابقة النصية للمجموعات
     كانت ترجّع الكل. كلمتين رقميتين فأكتر في البحث = كل
     كلمة رقمية لازم تقع على حدود أرقام (اللي قبلها وبعدها
     مش رقم)، ومطابقة الهاتف الموحدة تحت هي الحاسمة للرقم
     الكامل. كلمة رقمية واحدة تفضل بحثاً جزئياً زي ما هي */
  var digitToks = prep.tokens.filter(function(t){
    return /^\d+$/.test(t); });
  function boundedInHay(needle){
    var from = 0, at;
    while((at = h.indexOf(needle, from)) >= 0){
      var b = at ? h.charAt(at - 1) : "",
          a = h.charAt(at + needle.length);
      if(!/\d/.test(b) && !/\d/.test(a)) return true;
      from = at + 1;
    }
    return false;
  }
  function tokInHay(t){
    return (digitToks.length >= 2 && /^\d+$/.test(t))
      ? boundedInHay(t) : h.indexOf(t) >= 0;
  }
  if(digitToks.length >= 2 ? boundedInHay(q)
     : h.indexOf(q) >= 0) return true;
  /* مرادف المنصة بيغطي اسم المنصة بس، مش باقي كلمات البحث:
     «نتفليكس family» لازم تلاقي family كمان، زي «netflix family»
     بالظبط. كل مرادف يتشال من كلمة البحث والباقي يتطابق،
     ومرادفين في نفس البحث يتغطوا واحد ورا التاني */
  var matchSeen = {};
  function matchRest(rest){
    rest = rest.replace(/\s+/g, " ").trim();
    if(!rest) return true;
    if(matchSeen[rest]) return false;
    matchSeen[rest] = true;
    /* «الحسن/السيد» (ال + 3 حروف) تلاقي «حسن/سيد» ككلمة
       كاملة بس، من غير قص يجيب نتائج وهمية من نص كلمة
       («الهام» ما تلاقيش «مهام») */
    if(rest.split(" ").every(function(t){
      return tokInHay(t) ||
        (t.length === 5 && t.indexOf("ال") === 0 &&
         (" " + h + " ").indexOf(" " + t.slice(2) + " ") >= 0);
    })) return true;
    return (prep.aliasPairs || []).some(function(pair){
      var at = rest.indexOf(pair.src);
      return at >= 0 && h.indexOf(pair.alt) >= 0 &&
        matchRest(rest.slice(0, at) + " " +
          rest.slice(at + pair.src.length));
    });
  }
  /* بحث الهاتف بصيغة موحدة: 010… يلاقي +2010…، والمسافات
     والشرطات في الرقم المحفوظ أو في البحث ما تكسّرش المطابقة،
     وآخر أرقام الرقم لوحدها تلاقيه برضه. الرقم بيغطي أجزاء
     الرقم بس: «سارة 010…» ما تلاقيش محمد لمجرد إن الرقم رقمه،
     وباقي الكلمات (اسم أو مرادف منصة) لازم تتطابق هي كمان */
  try{
    if(prep.wants || prep.suffix || prep.intlPrefix){
      var phoneHit = _searchPhones(h).some(function(canon){
        if(prep.intlPrefix){
          /* البادئة الدولية على أول الرقم الموحد: الرقم
             المحلي الموحد يبدأ بصفر بدل كود الدولة
             («+20109» = «0109…»)، وبادئة أقصر من كود
             الدولة نفسه («+2») تطابق أرقام الدولة المحلية،
             والرقم الأجنبي الموحد يفضل بصيغته الدولية */
          var ip = prep.intlPrefix, ccP = prep.cc || "20";
          if(canon.indexOf(ip) === 0) return true;
          if(ip.indexOf(ccP) === 0)
            return canon.indexOf(
              "0" + ip.slice(ccP.length)) === 0;
          if(ccP.indexOf(ip) === 0)
            return canon.charAt(0) === "0";
          return false;
        }
        if(prep.suffix &&
           canon.slice(-prep.suffix.length) === prep.suffix)
          return true;
        return !!prep.wants && (prep.wants.some(function(w){
          return canon === w || canon.indexOf(w) >= 0;
        }) || canon.indexOf(prep.digits) >= 0);
      });
      if(phoneHit){
        var rest = q.split(" ").map(function(t){
          if(/^\+?\d+$/.test(t) &&
             (t.replace(/\D/g, "").length >= 3 || t.charAt(0) === "+" ||
              t.replace(/\D/g, "") === prep.cc ||
              t.replace(/\D/g, "") === "00" + prep.cc))
            return "";
          return t.replace(/\d{7,}/g, "");
        }).join(" ");
        if(matchRest(rest)) return true;
      }
    }
  }catch(e){}
  /* طريق سريع: كل كلمات البحث موجودة بنفسها (الحالة
     الغالبة) من غير تقسيم وبناء خريطة مع كل سجل؛ واللي
     ناقصه كلمة يكمل على matchRest ببدائلها (ال/مرادف) */
  if(prep.tokens.length && prep.tokens.every(function(t){
       return tokInHay(t); })) return true;
  if(matchRest(q)) return true;
  /* الاسم بمسافة ومن غيرها واحد: بحث بكلمة واحدة ملزقة
     يلاقي الاسم المكتوب كلمتين والعكس */
  if(q.length >= 4 && !/\d/.test(q)){
    var joinedQ = q.replace(/\s+/g, "");
    if(h.replace(/\s+/g, "").indexOf(joinedQ) >= 0)
      return true;
  }
  return false;
}

/* رقم واتساب شكله ناقص أو زايد رقم؟ القياس على الرقم قبل
   ما normalizePhone يزوّد كود الدولة: «123456» كان بيبقى
   20123456 وطوله 8 فيعدي فحص الطول ويتحفظ بصمت، والمصري
   الناقص رقم من غير صفر («101234567») بيبقى 11 ويعدي برضه.
   الصيغة المحلية المعروفة لكود الدولة المضبوط: صفر + رقم
   مشترك بطوله المعروف، أو رقم المشترك لوحده، أو كود الدولة
   + رقم المشترك. الصريح دولياً (+ أو 00) بكود دولة عربية
   معروفة بيتقاس على طول مشتركها هي زي المحلي بالظبط:
   «+20» ورقم ناقص كان بيعدي ويفتح واتساب لرقم غلط،
   والإعفاء للكود غير المعروف بس (طوله الدولي 8-15).
   رقم دولة
   عربية معروفة من غير + بيتقاس على طول مشتركها هي */
var PHONE_SUBSCRIBER_LEN = { "20":[10], "966":[9], "971":[9],
  "965":[8], "974":[8], "973":[8], "968":[8], "962":[9],
  "961":[7,8], "964":[10], "963":[9], "970":[9], "967":[9],
  "218":[9], "213":[9], "216":[8], "212":[9], "249":[9],
  "222":[8], "252":[7,8,9], "253":[8], "269":[7] };
function customerPhoneSuspicious(raw){
  var text = String(raw == null ? "" : raw).trim()
    .replace(/[\u200B-\u200F\uFEFF\u2060-\u2069\u061C\u00AD\u202A-\u202E\u206A-\u206F]/g, "");
  if(!text) return false;
  /* امتداد داخلي (ext/x/تحويلة + رقم) مش جزء من رقم واتساب:
     أرقامه كانت بتتلزق في الرقم فيروح لرقم غلط، فالرقم
     مشبوه والزرار يختفي لحد ما يتصلح */
  if(/(?:ext\.?|extension|تحويلة|داخلي)\s*[:#]?\s*\d/i.test(text) ||
     /\d\s*x\s*\d/i.test(text)) return true;
  var digits = phoneDigitsOnly(text);
  if(!digits) return true;
  var explicitIntl = text.charAt(0) === "+" ||
    digits.indexOf("00") === 0;
  if(explicitIntl){
    /* 000 قبل كود الدولة: كود الدولة عمره ما يبدأ بصفر،
       والتطبيع كان يحوّلها لرقم تاني بصمت */
    if(digits.indexOf("000") === 0) return true;
    var intl = digits.indexOf("00") === 0
      ? digits.slice(2) : digits;
    var codes = Object.keys(PHONE_SUBSCRIBER_LEN)
      .sort(function(a, b){ return b.length - a.length; });
    for(var ci = 0; ci < codes.length; ci++){
      if(intl.indexOf(codes[ci]) === 0){
        var irest = intl.slice(codes[ci].length);
        if(irest.charAt(0) === "0") irest = irest.slice(1);
        return PHONE_SUBSCRIBER_LEN[codes[ci]]
          .indexOf(irest.length) < 0;
      }
    }
    var norm = normalizePhone(text);
    return norm.length < 8 || norm.length > 15;
  }
  var cc = cleanCountryCode(
    (state && state.settings && state.settings.countryCode) || "20");
  var lens = PHONE_SUBSCRIBER_LEN[cc] || null;
  function lenOk(n, list){
    return list ? list.indexOf(n) >= 0 : n >= 7 && n <= 10;
  }
  /* محلي بصفر البداية: 010… / 055… */
  if(digits.charAt(0) === "0")
    return !lenOk(digits.length - 1, lens);
  /* رقم المشترك لوحده بطوله المعروف (المصري بيبدأ بـ1):
     بيتفحص قبل تفسير أول أرقامه ككود دولة، فمحلي كويتي
     8 أرقام بيبدأ بـ965 ما يبقاش دولي ناقص */
  if(lenOk(digits.length, lens) &&
     (cc !== "20" || digits.charAt(0) === "1"))
    return false;
  /* كود الدولة المضبوط + رقم المشترك، بصفر محلي بعده أو لا */
  if(digits.indexOf(cc) === 0){
    var rest = digits.slice(cc.length);
    if(rest.charAt(0) === "0") rest = rest.slice(1);
    return !lenOk(rest.length, lens);
  }
  /* كود دولة عربية معروفة تانية من غير + */
  var known = Object.keys(PHONE_SUBSCRIBER_LEN);
  for(var i = 0; i < known.length; i++){
    if(known[i] === cc) continue;
    if(digits.indexOf(known[i]) === 0){
      var krest = digits.slice(known[i].length);
      if(krest.charAt(0) === "0") krest = krest.slice(1);
      if(krest.length >= 6 && krest.length <= 11)
        return !lenOk(krest.length, PHONE_SUBSCRIBER_LEN[known[i]]);
    }
  }
  /* كود دولة غير عربية معروف من غير + (ألماني 49، إيطالي 39
     بصفره جزء من الرقم، أمريكي 1، بريطاني 44): نفس أكواد
     تطبيق العميل، والباقي 7-11 رقماً. من غيرها زر واتساب
     كان بيختفي لعميل غير عربي ورقم طلب التجديد بييجي
     دولياً بلا + أصلاً */
  var extra = ["233","234","254","255","351","352","353","354",
    "356","358","359","370","371","372","374","375","380","381",
    "382","385","386","387","389","420","421","593","880","886",
    "977","992","993","994","995","996","998","27","30","31",
    "32","33","34","36","39","40","41","43","44","45","46","47",
    "48","49","51","52","54","55","56","57","61","62","63","64",
    "65","66","81","82","84","86","90","91","92","94","98",
    "1","7"];
  for(var j = 0; j < extra.length; j++){
    if(digits.indexOf(extra[j]) === 0){
      var erest = digits.slice(extra[j].length);
      if(erest.length >= 7 && erest.length <= 11 &&
         digits.length <= 15 &&
         (extra[j] === "39" || erest.charAt(0) !== "0"))
        return false;
    }
  }
  return true;
}

/* ---------- تنبيه الاشتراكات اللي هتخلص قريب ----------
   القاعدة واحدة للشاشة: أي اشتراك شغال باقي له من 0 لـ 5 أيام.
   الملغي واللي خلص خلاص مش داخلين. */
var EXPIRY_SOON_DAYS = 5;
/* مرتّب عربي واحد يعاد استخدامه: localeCompare بيبني مرتّب
   جديد مع كل مقارنة، وده تقيل في فرز مئات العملاء */
var _arCollator = null;
try{
  if(typeof Intl !== "undefined" && Intl.Collator)
    _arCollator = new Intl.Collator("ar", { numeric:true });
}catch(e){}
function _arCompare(a, b){
  return _arCollator ? _arCollator.compare(a, b)
    : String(a).localeCompare(String(b), "ar");
}
function subsExpiringSoon(){
  var out = [], today = todayStr();
  var limit = addDays(today, EXPIRY_SOON_DAYS);
  /* فهرس عملاء ومنصات مرة واحدة، والمقارنة النصية للتواريخ
     السليمة بدل حساب فرق لكل اشتراك في البيانات كلها */
  var custById = Object.create(null), platById = Object.create(null);
  (state.customers || []).forEach(function(c){ custById[c.id] = c; });
  (state.platforms || []).forEach(function(p){ platById[p.id] = p; });
  (state.subscriptions || []).forEach(function(s){
    if(String(s.status || "") === "cancelled") return;
    if(!_validYmd(s.end) && !parseDate(s.end)) return;
    /* اشتراك لسه مبدأش مش «هيخلص قريب» حتى لو مدته قصيرة،
       بس نهاية قبل بداية ما تستبعدش المنتهي/القريب */
    if((_validYmd(s.start) || parseDate(s.start)) && s.start > today &&
       String(s.start) <= String(s.end))
      return;
    var d;
    if(_validYmd(s.end)){
      if(s.end < today || s.end > limit) return;
      d = diffDays(today, s.end);
    }else{
      d = diffDays(today, s.end);
      if(!isFinite(d) || d < 0 || d > EXPIRY_SOON_DAYS) return;
    }
    var cust = custById[s.customerId] || null;
    var plat = platById[s.platformId] || null;
    out.push({ sub:s, days:d, customer:cust ? cust.name : (s.customerName || "عميل"),
      service:plat ? plat.name : (s.platformName || "منصة") });
  });
  return out.sort(function(a,b){
    return (a.days - b.days) ||
      _arCompare(String(a.customer), String(b.customer));
  });
}
function expirySoonCard(){
  var rows = subsExpiringSoon();
  if(!rows.length) return "";
  /* زي باقي القوائم الكبيرة: أول 80 بس وزر «عرض الكل»، عشان
     مئات الاشتراكات اللي هتخلص ما تعلّقش فتح الرئيسية.
     العدد في العنوان هو الكل زي ما هو */
  var capped = listCap(rows, "expiry");
  return '<div class="card alert-card bad">' +
    '<div class="title-line">⏰ اشتراكات هتخلص خلال ' + EXPIRY_SOON_DAYS + ' أيام (' + rows.length + ')</div>' +
    capped.rows.map(function(r){
      /* سطرين بس على موبايل 360: الاسم والخدمة مع الشارة، وبعدهم
         التاريخ وزر التجديد — من غير ما الكلام يتقطع. */
      return '<div style="padding:10px 0;border-top:1px solid var(--line)">' +
        '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">' +
          '<strong style="min-width:0">' + esc(r.customer) + ' — ' + esc(r.service) + '</strong>' +
          '<span class="badge badge-red" style="flex:none">' +
            esc(r.days === 0 ? "هيخلص النهاردة" :
              r.days === 1 ? "فاضل يوم" :
              r.days === 2 ? "فاضل يومين" : "فاضل " + r.days + " أيام") + '</span>' +
        '</div>' +
        '<div class="meta" style="margin:4px 0 0">هيخلص ' + esc(fmtDate(r.sub.end)) + '</div>' +
        '<button class="btn btn-sm btn-primary" type="button" style="margin-top:8px;width:100%" ' +
          'data-action="renew-sub" data-id="' + esc(r.sub.id) + '">تجديد</button>' +
      '</div>';
    }).join("") + capped.more +
  "</div>";
}

/* ---------- تذكير النسخة الاحتياطية ----------
   بيفكر مرة في اليوم بالكتير، ومبيغطيش الشاشة ولا بيمنع أي حاجة.
   بيظهر لو معملتش نسخة خالص، أو آخر نسخة بقالها 7 أيام أو أكتر. */
var BACKUP_REMIND_DAYS = 7;
function backupReminderState(){
  if(!state || !state.settings) return null;
  var t = todayStr();
  if(String(state.settings.backupDismissedOn || "") === t) return null;
  var last = String(state.settings.lastBackupAt || "");
  if(!last) return { never:true, days:null };
  var days = diffDays(last, t);
  if(days >= BACKUP_REMIND_DAYS) return { never:false, days:days };
  return null;
}
function checkBackupPressure(){
  var el = document.getElementById("backupPressure");
  if(!el) return;
  try{
    if(!navigator.storage || typeof navigator.storage.estimate !== "function") return;
    navigator.storage.estimate().then(function(est){
      var q = est && est.quota, u = est && est.usage;
      if(!q || !u || q <= 0 || (u / q) < 0.9) return;
      var node = document.getElementById("backupPressure");
      if(!node) return;
      node.textContent = "والمساحة على الموبايل شبه خلصت (" +
        Math.round((u / q) * 100) + "٪ مستخدمة).";
      node.style.display = "";
    }).catch(function(){});
  }catch(e){}
}
/* كارت «نسخة احتياطية» في الرئيسية اتشال بطلب أحمد 2026-12-16.
   وظيفة النسخة الاحتياطية نفسها لسه في الإعدادات (تصدير/استيراد). */
function backupReminderCard(){ return ""; }
function viewRenewals(){
  if(typeof portalRenewalsViewHtml === "function")
    return portalRenewalsViewHtml();
  return '<div class="empty">مفيش طلبات تجديد</div>';
}
function viewHome(){
  /* تنبيه الحسابات: تاريخ سليم، وهيخلص خلال أسبوع أو خلص من أسبوع
     بالكتير. المنتهي من زمان والتاريخ التالف مش «هيخلص قريب». */
  /* فرق الأيام يتحسب مرة لكل حساب ويعاد استخدامه في الفرز
     والتنبيه، بدل حسابه في كل مقارنة فرز */
  var today = todayStr(), alertRows = [];
  state.accounts.forEach(function(a){
    if(a.status === "paused") return;
    if(!_validYmd(a.end) && !parseDate(a.end)) return;
    var d = diffDays(today, a.end);
    if(d >= -7 && d <= 7) alertRows.push({ a:a, d:d });
  });
  alertRows.sort(function(x, y){ return x.d - y.d; });
  var alerts = alertRows.map(function(x){ return x.a; });
  var hasExpired = alertRows.some(function(x){ return x.d < 0; });

  /* طلبات التجديد ليها مكانها الخاص في تبويب «التجديدات»
     (طلب أحمد)، مش كارت فوق الرئيسية. والاشتراكات اللي
     هتخلص باينة في لوحة التذكيرات بزرار تجديد، من غير
     كارت تاني يكرر نفس الاشتراك */
  var html = "";
  if(alerts.length){
    var cappedAlerts = listCap(alerts, "homeAccounts");
    /* العنوان على حسب اللي جوه فعلاً: المنتهي خلاص مش
       «هيخلص قريب»، والمخلوط يتقال الاتنين */
    var soonCount = alertRows.filter(function(x){ return x.d >= 0; }).length;
    var alertTitle = !soonCount ? "⚠️ حسابات خلصت"
      : (hasExpired ? "⚠️ حسابات خلصت وهتخلص قريب"
        : "⚠️ حسابات هتخلص قريب");
    html += '<div class="card alert-card'+(hasExpired?" bad":"")+'">'+
      '<div class="title-line">'+alertTitle+' ('+alerts.length+')</div>'+
      cappedAlerts.rows.map(function(a){
        var platName = accountPlatformName(a);
        return '<div class="alert-line"><span class="entity-head">'+platformTile(platName,true)+
          '<span class="entity-text">'+esc(platName)+" — "+esc(a.name)+"</span></span>"+
          daysBadge(a.end)+"</div>";
      }).join("")+cappedAlerts.more+
    "</div>";
  }
  html +=
  '<div class="counts counts-home">'+
    '<button class="count-box" type="button" data-action="nav" data-view="accounts">'+
      '<div class="num">'+state.accounts.length+'</div><div class="lbl">👑 حساباتي</div></button>'+
    '<button class="count-box" type="button" data-action="nav" data-view="customers">'+
      '<div class="num">'+state.customers.length+'</div><div class="lbl">👥 عملائي</div></button>'+
  "</div>"+
  /* اختيار 1 (أحمد 2026-12-20): نفس ترتيب الرئيسية، بس
     زرارات الإضافة والتقويم متجمعة تحت بعض في مجموعة واحدة */
  '<div class="big-btns">'+
    '<button class="btn btn-primary btn-big" type="button" data-action="add-account">＋ حساب رئيسي</button>'+
    '<button class="btn btn-big" type="button" data-action="add-customer">＋ عميل</button>'+
    '<button class="btn btn-big" type="button" data-action="add-sub">＋ اشتراك</button>'+
    '<button class="btn btn-gcal btn-big" type="button" data-action="export-ics">📅 تقويم جوجل</button>'+
  "</div>";
  return html;
}

function accountCard(a, usedOverride){
  var used = usedOverride != null ? usedOverride : accountOccupancy(a.id, null);
  var platName = accountPlatformName(a);
  var occ = a.seats
    ? used + "/" + a.seats + " مكان" + (used >= a.seats ? " — ممتلئ" : "")
    : used + " عميل عليه";
  return '<div class="card">'+
    '<div class="entity-head">'+platformTile(platName)+
    '<div class="entity-text"><div class="title-line">'+esc(platName)+" — "+esc(a.name)+" "+daysBadge(a.end)+
      (a.status==="paused" ? ' <span class="badge badge-gray">موقوف</span>' : "")+"</div>"+
    '<div class="meta">هيخلص <strong>'+esc(fmtDate(a.end))+"</strong> • "+esc(occ)+"</div></div></div>"+
    (a.email ? '<div class="meta" dir="ltr" style="text-align:right">'+esc(a.email)+"</div>" : "")+
    (a.notes ? '<div class="meta">📝 '+esc(a.notes)+"</div>" : "")+
    '<div class="actions">'+
      /* زي تصدير التقويم الجماعي: الموقوف والمنتهي والتاريخ التالف
         ما يتبعتلهمش حدث تقويم (المنتهي حدثه عدّى، والتالف رابطه
         بتواريخ فاضية) */
      (a.status !== "paused" && validDateStr(a.end) &&
       a.end >= todayStr() && a.end < "9999-12-31"
        ? '<a class="btn btn-sm btn-gcal" href="'+esc(googleCalendarUrl(a, used))+'" target="_blank" rel="noopener" aria-label="تقويم جوجل لحساب '+esc(platName)+" — "+esc(a.name)+'">📅 تقويم جوجل</a>'
        : "")+
      '<button class="btn btn-sm" type="button" data-action="edit-account" data-id="'+esc(a.id)+'" aria-label="تعديل حساب '+esc(platName)+" — "+esc(a.name)+'">تعديل</button>'+
      '<button class="btn btn-sm btn-danger" type="button" data-action="delete-account" data-id="'+esc(a.id)+'" aria-label="حذف حساب '+esc(platName)+" — "+esc(a.name)+'">حذف</button>'+
    "</div></div>";
}
var listShowAll = {};
function listCap(list, key){
  /* القوائم الكبيرة بتترندر أول 80 بس عشان الشاشة ما تعلّقش،
     وزر «عرض الكل» بيجيب الباقي. البحث بيوصل لأي حد على طول. */
  if(list.length <= 80 || listShowAll[key]) return { rows:list, more:"" };
  return { rows:list.slice(0, 80),
    more:'<button class="btn btn-block" type="button" data-action="show-all" data-id="' +
      esc(key) + '">عرض الكل (' + list.length + ')</button>' };
}
function viewAccounts(){
  /* النتائج لوحدها زي العملاء: البحث يحدّثها بس من غير
     ما يعيد رسم الشاشة ويبدّل خانة البحث تحت الكيبورد */
  var out = {};
  var results = accountResultsHtml(out);
  return '<input class="search" id="accSearch" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="بحث الحسابات" placeholder="بحث…" value="'+esc(accSearch)+'">'+
  '<div class="section-head"><h2 id="accCount">حساباتي ('+
  (accSearch ? out.count : state.accounts.length)+')</h2>'+
  '<button class="btn btn-sm btn-primary" type="button" data-action="add-account">＋ حساب رئيسي</button></div>'+
  '<div id="accResults">'+results+'</div>';
}
function accountResultsHtml(out){
  var accToday = todayStr();
  /* الإشغال بيتحسب مرة واحدة لكل الحسابات، مش لف على كل
     الاشتراكات لكل حساب، وبيتستخدم في البحث والكروت مع بعض */
  var occMap = Object.create(null);
  state.subscriptions.forEach(function(x){
    /* غير ملغي وانتهاء صالح ولسه ما خلصش، بيوم النهاردة محسوب
       مرة واحدة للشاشة كلها. اللي لسه هيبدأ في المستقبل مش
       شاغل مكان دلوقتي، وبداية تالفة أو فاضية ما تمنعش العدّ */
    if(x.accountId && String(x.status || "") !== "cancelled" &&
       !(_validYmd(x.start) && x.start > accToday) &&
       ((_validYmd(x.end) && x.end >= accToday) ||
        (!_validYmd(x.end) && subActive(x))))
      occMap[x.accountId] = (occMap[x.accountId] || 0) + 1;
  });
  var list = (accSearch ? state.accounts.filter(function(a){
    /* الحالة وتاريخ الانتهاء والإشغال زي ما بيظهروا في الكارت
       («موقوف»/«شغال»/«منتهي» و«2/2 مكان — ممتلئ»): الموقوف
       المنتهي حالتين مع بعض فبحث «منتهي» يلاقيه زي «موقوف» */
    var used = occMap[a.id] || 0;
    var occ = a.seats
      ? used + "/" + a.seats + " مكان" + (used >= a.seats ? " ممتلئ" : "")
      : used + " عميل عليه";
    var expired = validDateValue(a.end) && a.end < accToday;
    return searchMatch(accountPlatformName(a)+" "+a.name+" "+
      (a.email||"")+" "+(a.notes||"")+" "+
      (a.status === "paused" ? "موقوف" + (expired ? " منتهي" : "")
        : (expired ? "منتهي" : "شغال"))+" "+occ+" "+
      fmtDate(a.end)+" "+(a.end||"")+" هيخلص "+daysText(a.end),
      accSearch);
  }) : state.accounts.slice())
  /* الشغال الأقرب انتهاءً الأول، وبعده الموقوف، والمنتهي
     آخر حاجة (الأحدث الأول): الترتيب بالانتهاء بس كان بيحط
     المنتهي القديم فوق والشغال يختفي ورا سقف العرض */
  .sort(function(a, b){
    function grp(x){
      var end = validDateValue(x.end);
      if(!end || end < accToday) return 2;
      return x.status === "paused" ? 1 : 0;
    }
    var ga = grp(a), gb = grp(b);
    if(ga !== gb) return ga - gb;
    var ea = validDateValue(a.end), eb = validDateValue(b.end);
    if(ea === eb) return 0;
    if(!ea) return 1;
    if(!eb) return -1;
    return ga === 2 ? (ea > eb ? -1 : 1) : (ea < eb ? -1 : 1);
  });
  if(out) out.count = list.length;
  var html = "";
  if(!state.accounts.length){
    html += '<div class="empty"><div style="font-size:34px;line-height:1.2">👑</div><p>مفيش حسابات</p></div>';
  } else if(!list.length){
    html += '<div class="empty"><p>مفيش نتائج</p></div>';
  } else {
    var cappedAcc = listCap(list, "accounts");
    html += cappedAcc.rows.map(function(a){ return accountCard(a, occMap[a.id] || 0); }).join("") + cappedAcc.more;
  }
  return html;
}

/* أزرار الكارت مخففة: المهم بس باين، والباقي ورا «⋯».
   حالة الفتح في الذاكرة بس، مش في البيانات. */
/* من غير prototype: معرّف «constructor» من استيراد ما يبانش
   مفتوح من نفسه ولا يبوّظ خرائط العرض */
var openSubActions = Object.create(null),
  openCustomerActions = Object.create(null);
function subLine(customer, s){
  /* كسر قرش ناقص من تقريب: مدفوع، مش «لسه مدفعش» */
  var paid = num(s.paid) >= num(s.price) - 0.005;
  /* سعر اتخفّض بعد الدفع: الزيادة عن مجموع أسعار الفترات باينة
     كفرق واضح بدل حالة مالية ملخبطة، والمدفوع المسجل ما بيتمسحش.
     مدفوع تجديد شامل دين قديم مش زيادة لأن مجموع الفترات بيغطيه */
  var excessPaid = 0;
  if(String(s.status || "") !== "cancelled"){
    var totP = 0, totPaid = 0, hasPeriod = false;
    (s.history || []).forEach(function(h){
      if(String(h.type || "").trim() !== "دفع"){
        hasPeriod = true;
        totP += Math.max(0, num(h.price));
      }
      totPaid += Math.max(0, num(h.paid));
    });
    /* سجل دفعات بس (من غير فترات): المستحق هو سعر الاشتراك
       نفسه زي المالية، وإلا مدفوع يساوي السعر كان بيبان
       «دفع زيادة» بالمبلغ كله */
    if(!hasPeriod){
      totP = num(s.price);
      totPaid = Math.max(totPaid, num(s.paid));
    }
    excessPaid = Math.max(0, totPaid - totP);
  }
  var acc = s.accountId ? findAccount(s.accountId) : null;
  var wa = customer.phone ? waRenewLink(customer, s) : "";
  var cancelled = s.status === "cancelled";
  /* الباقي المستحق على الاشتراك نفسه: زرار تسجيل الدفع بيظهر
     على سطره طول ما فيه باقي، والملغي باقيه مش مستحق */
  var subOwed = cancelled ? 0 : Math.max(0, num(s.price) - num(s.paid));
  if(subOwed <= 0.005) subOwed = 0;
  var platName = subPlatformName(s), today = todayStr();
  var endValid = _validYmd(s.end) || !!parseDate(s.end);
  var daysLeft = endValid ? diffDays(today, s.end) : null;
  return '<div class="sub-line"><div class="entity-head">'+platformTile(platName,true)+
    /* شارة واحدة بس: daysBadge بتقول «باقي كذا يوم»، وشارة
       «فاضل» التانية كانت تكرار لنفس الرقم */
    '<div class="entity-text"><div class="sub-title">'+esc(platName)+" "+(cancelled ? "" : daysBadge(s.end, s.start))+
      (cancelled ? ' <span class="badge badge-gray">ملغي</span>' : "")+"</div>"+
    '<div class="meta">هيخلص <strong>'+esc(fmtDate(s.end))+"</strong>"+
      (acc ? " • "+esc(acc.name) : "")+
      /* سعر الفترة، مش الإجمالي اللي فيه دين قديم مرحّل؛
         والباقي باين لوحده لما يفرق عن سعر الفترة */
      ' • <span class="money">'+esc(money(subPeriodPrice(s)))+"</span> • "+
      (subOwed > 0 && num(s.price) !== subPeriodPrice(s)
        ? '<span class="badge badge-red">الباقي ' +
          esc(money(subOwed)) + '</span> • ' : "")+
      (cancelled ? "" : paid ? '<span class="badge badge-green">دفع ✅</span>' : '<span class="badge badge-red">لسه مدفعش</span>')+
      (excessPaid > 0.005 ? ' <span class="badge badge-amber">دفع زيادة ' +
        esc(money(excessPaid)) + '</span>' : "")+
    "</div></div></div>"+
    (s.notes ? '<div class="meta">📝 '+esc(s.notes)+"</div>" : "")+
    '<div class="actions">'+
      (!cancelled && wa ? '<a class="btn btn-sm btn-wa" href="'+esc(wa)+'" target="_blank" rel="noopener" aria-label="واتساب '+esc(customer.name)+" — "+esc(platName)+'">واتساب</a>' : "") +
      (subOwed > 0 ? '<button class="btn btn-sm btn-primary" type="button" data-action="pay-sub" data-id="'+esc(s.id)+'" aria-label="تسجيل دفع اشتراك '+esc(platName)+'">تسجيل دفع</button>' : "")+
      (!cancelled ? '<button class="btn btn-sm btn-primary" type="button" data-action="renew-sub" data-id="'+esc(s.id)+'" aria-label="تجديد اشتراك '+esc(platName)+'">تجديد</button>' : "")+
      '<button class="btn btn-sm" type="button" data-action="toggle-sub-actions" data-id="'+esc(s.id)+'" aria-expanded="'+(!!openSubActions[s.id])+'" aria-label="باقي إجراءات اشتراك '+esc(platName)+'">⋯</button>'+
      (openSubActions[s.id]
        ? (!cancelled ? '<button class="btn btn-sm" type="button" data-action="cancel-sub" data-id="'+esc(s.id)+'" aria-label="إلغاء اشتراك '+esc(platName)+'">إلغاء الاشتراك</button>' : "")+
          '<button class="btn btn-sm" type="button" data-action="edit-sub" data-id="'+esc(s.id)+'" aria-label="تعديل اشتراك '+esc(platName)+'">تعديل</button>'+
          '<button class="btn btn-sm btn-danger" type="button" data-action="delete-sub" data-id="'+esc(s.id)+'" aria-label="حذف اشتراك '+esc(platName)+'">حذف</button>'
        : "")+
    "</div></div>";
}
/* كل عميل سطر مضغوط واحد (الاسم والرقم وملخص صغير)، والضغط
   عليه يفتح تفاصيله كاملة وضغطة تانية تقفلها — كروت العملاء
   كانت كبيرة ومليانة أزرار. مفيش فتح تلقائي حتى لو النتيجة
   عميل واحد: أخو أحمد كان يفتح التطبيق يلاقي خانة العميل
   مفتوحة (بلاغ 2026-12-31). حالة الفتح في ذاكرة الجهاز ده
   بس، مش في البيانات ولا المزامنة. */
var openCustomers = Object.create(null);
/* فهرس بحث العملاء بيتبني مرة لكل نسخة بيانات (عدّاد
   dataVersion بيزيد مع كل حفظ وتطبيع): نص بحث كل عميل
   وكلمته المطبّعة والترتيب العربي جاهزين، فكل حرف بحث
   وضغطة فتح/قفل ما يعيدوش بناء منصات كل عميل وفرز الكل
   من الصفر. النتائج وترتيبها زي الحساب المباشر بالظبط،
   والكاش بيتمسح مع القفل في app1 */
var _custSearchIndex = null;
var _custNameIndexCache = null;
function customerSearchIndex(){
  var ver = (typeof dataVersion !== "undefined") ? dataVersion : 0;
  var fp = (state.customers || []).length + "," +
    (state.subscriptions || []).length + "," +
    (state.platforms || []).length;
  /* اليوم جزء من مفتاح الكاش: كلمة الحالة (شغال/منتهي)
     بتتغير بعد نص الليل والتطبيق مفتوح من غير أي حفظ،
     فمن غيره بحث «منتهي» يفضل على حالة إمبارح */
  var indexDay = todayStr();
  if(_custSearchIndex && _custSearchIndex.ver === ver &&
     _custSearchIndex.stateRef === state &&
     _custSearchIndex.fp === fp &&
     _custSearchIndex.day === indexDay)
    return _custSearchIndex.rows;
  /* بحث بالمنصة: منصات اشتراكات العميل (الاسم الحالي
     ولقطة الاشتراك واسم الباقة) جزء من نص بحثه */
  var platById2 = Object.create(null),
    platsByCustomer = Object.create(null);
  (state.platforms || []).forEach(function(p){
    platById2[p.id] = p; });
  var custToday = todayStr();
  (state.subscriptions || []).forEach(function(x){
    if(!x.customerId) return;
    var rec = platById2[x.platformId] || null;
    /* حالة الاشتراك زي ما بتبان على الكارت (ملغي/منتهي/شغال)
       جزء من نص بحث العميل، زي بحث الحسابات بالظبط: بحث
       «ملغي» كان بيجيب صفر رغم الشارة على الكارت */
    var statusWord = String(x.status || "") === "cancelled"
      ? "ملغي"
      : (validDateValue(x.end) && x.end < custToday
        ? "منتهي" : "شغال");
    var names = (rec ? rec.name : "") + " " +
      (x.platformName || "") + " " + (x.planName || "") +
      " " + statusWord;
    platsByCustomer[x.customerId] =
      (platsByCustomer[x.customerId] || "") + " " + names;
  });
  var rows = (state.customers || []).map(function(c){
    return { c:c,
      pw: typeof portalNormalizePassword === "function"
        ? portalNormalizePassword(c.portalPassword)
        : c.portalPassword,
      hay: c.name+" "+(c.phone||"")+" "+
        (c.portalPassword||"")+" "+(c.notes||"")+" "+
        (platsByCustomer[c.id] || "") };
  }).map(function(r){
    r.hayNorm = typeof _searchHay === "function"
      ? _searchHay(r.hay) : r.hay;
    return r;
  }).sort(function(a,b){ return _arCompare(a.c.name, b.c.name); });
  _custSearchIndex = { ver:ver, stateRef:state, fp:fp,
    day:indexDay, rows:rows };
  return rows;
}
function customerListFiltered(){
  /* كلمة مرور كاملة (نص البحث بعد قص المسافات من الطرفين
     يساويها بالظبط) تطابق صاحبها بس: بحث جزئي أو رقم شبهها
     كان بيجيب عملاء تانيين جنب صاحبها. لو مفيش صاحب ليها،
     البحث العادي زي ما هو وبيشمل كلمة المرور برضه */
  var rows = customerSearchIndex();
  var passwordQuery = custSearch ? String(custSearch).trim() : "";
  if(passwordQuery && typeof portalNormalizePassword === "function")
    passwordQuery = portalNormalizePassword(passwordQuery);
  if(passwordQuery){
    var owners = rows.filter(function(r){
      return r.pw === passwordQuery;
    }).map(function(r){ return r.c; });
    if(owners.length) return owners;
  }
  if(custSearch)
    return rows.filter(function(r){
      return searchMatch(r.hay, custSearch, r.hayNorm);
    }).map(function(r){ return r.c; });
  return rows.map(function(r){ return r.c; });
}
function toggleCustomer(id){
  var cur = !!openCustomers[id];
  openCustomers[id] = !cur;
  render();
}
function subCountText(n){
  if(!n) return "مفيش اشتراكات";
  if(n === 1) return "اشتراك واحد";
  if(n === 2) return "اشتراكين";
  if(n >= 11) return n + " اشتراك";
  return n + " اشتراكات";
}
function viewCustomers(){
  /* التصفية مرة واحدة: العدد والنتائج من نفس القائمة،
     بدل تصفية وفرز العملاء مرتين في كل رسم للشاشة */
  var out = {};
  var results = customerResultsHtml(out);
  return '<input class="search" id="custSearch" type="search" aria-label="بحث العملاء" autocomplete="off" '+
  'autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" '+
  'placeholder="بحث بالاسم أو الرقم أو كلمة المرور…" value="'+esc(custSearch)+'">'+
  '<div class="section-head"><h2 id="custCount">عملائي ('+
  (custSearch ? out.count : state.customers.length)+')</h2>'+
  '<button class="btn btn-sm btn-primary" type="button" data-action="add-customer">＋ عميل</button></div>'+
  '<div id="custResults">'+results+'</div>';
}
function customerResultsHtml(out){
  var list = customerListFiltered();
  if(out) out.count = list.length;
  var html = "";
  if(!state.customers.length){
    html += '<div class="empty"><div style="font-size:34px;line-height:1.2">👥</div><p>مفيش عملاء</p></div>';
  } else if(!list.length){
    html += '<div class="empty"><p>مفيش نتائج</p></div>';
  } else {
    /* الحساب للنتائج المعروضة بس (أول 80)، مش لكل العملاء:
       البحث مع عملاء كتير ما يوقفش الشاشة */
    var cappedCust = listCap(list, "customers");
    var shownIds = Object.create(null);
    cappedCust.rows.forEach(function(c){ shownIds[c.id] = true; });
    var subsByCustomer = Object.create(null),
      owedByCustomer = Object.create(null);
    state.subscriptions.forEach(function(x){
      if(!shownIds[x.customerId]) return;
      (subsByCustomer[x.customerId] = subsByCustomer[x.customerId] || []).push(x);
      if(String(x.status || "") !== "cancelled")
        owedByCustomer[x.customerId] = (owedByCustomer[x.customerId] || 0) +
          Math.max(0, num(x.price) - num(x.paid));
    });
    /* باقي البيع اليدوي دين على العميل زيه زي باقي الاشتراك،
       وبيتجمع مرة واحدة برضه. البيع القديم من غير معرّف بيتربط
       بالاسم الوحيد بس، والاسم المكرر ما بنخمّنش صاحبه */
    /* فهرس الأسماء بيتبني بس لو فيه بيع قديم من غير معرّف
       محتاجه فعلاً، مش مع كل حرف بحث */
    var saleIndex = null;
    /* فهرس أسماء العملاء مخزّن لكل نسخة بيانات: بيع قديم
       واحد من غير معرّف كان بيبنيه من الصفر (تطبيع كل
       عميل) مع كل تحديث بحث */
    function custNameIndex(){
      var ver = (typeof dataVersion !== "undefined")
        ? dataVersion : 0;
      var fp = (state.customers || []).length;
      if(_custNameIndexCache &&
         _custNameIndexCache.ver === ver &&
         _custNameIndexCache.stateRef === state &&
         _custNameIndexCache.fp === fp)
        return _custNameIndexCache;
      _custNameIndexCache = { ver:ver, stateRef:state, fp:fp,
        saleIndex:saleNameIndex(state.customers) };
      return _custNameIndexCache;
    }
    /* البيع اليدوي للعملاء المعروضين بيتجمع مع حساب الباقي في
       نفس اللفة، عشان يظهر في كارت العميل المفتوح ويتعدل
       ويتدفع ويتمسح من مكانه بدل ما يضيع بره المالية */
    var salesByCustomer = Object.create(null);
    (state.sales || []).forEach(function(x){
      var cid = x.customerId;
      if(!cid){
        if(!saleIndex) saleIndex = custNameIndex().saleIndex;
        cid = saleNameIndexLookup(saleIndex, x.customerName || "");
      }
      if(!cid || !shownIds[cid]) return;
      (salesByCustomer[cid] = salesByCustomer[cid] || []).push(x);
      if(String(x.status || "") === "cancelled") return;
      var rest = Math.max(0, num(x.amount) - num(x.paid));
      if(rest)
        owedByCustomer[cid] = (owedByCustomer[cid] || 0) + rest;
    });
    var today = todayStr();
    html += cappedCust.rows.map(function(c){
      var subs = (subsByCustomer[c.id] || []).slice()
        .sort(compareSubsForDisplay);
      var open = !!openCustomers[c.id];
      var owed = owedByCustomer[c.id] || 0;
      var nearest = null;
      for(var i=0;i<subs.length;i++){
        if(String(subs[i].status || "") !== "cancelled" &&
           ((_validYmd(subs[i].end) && subs[i].end >= today) ||
            (!_validYmd(subs[i].end) && subActive(subs[i]) &&
             parseDate(subs[i].end) && subs[i].end >= today))){
          nearest = subs[i]; break;
        }
      }
      var summary = subCountText(subs.length) +
        (owed > 0.005 ? ' • <span class="badge badge-red">الباقي عليه ' +
            esc(money(owed)) + '</span>'
          : nearest ? (nearest.start && nearest.start > today
              ? " • " + esc(daysText(nearest.end, nearest.start))
              : " • أقرب انتهاء " + esc(daysText(nearest.end))) : "");
      var head = '<button type="button" data-action="toggle-customer" data-id="'+esc(c.id)+'" aria-expanded="'+(!!open)+'"'+
        ' style="display:block;width:100%;background:none;border:none;padding:0;margin:0;'+
        'font:inherit;color:inherit;text-align:right;cursor:pointer">'+
        '<span class="entity-head">'+customerAvatar(c.name)+
        '<span class="entity-text"><span class="title-line" style="display:block">'+esc(c.name)+"</span>"+
        (c.phone ? '<span class="meta" dir="ltr" style="display:block;text-align:right">'+esc(c.phone)+"</span>" : "")+
        '<span class="meta" style="display:block">'+summary+"</span>"+
        (open && c.notes ? '<span class="meta" style="display:block">📝 '+esc(c.notes)+"</span>" : "")+
        '</span><span>'+(open ? "▾" : "▸")+"</span></span></button>";
      if(!open) return '<div class="card">'+head+"</div>";
      /* كلمة المرور تحت اسم العميل بره زرار فتح/قفل الكارت،
         عشان الضغط عليها يعدّلها في مكانها من غير ما يقفل الكارت */
      return '<div class="card">'+head+
        (typeof portalPasswordLineHtml === "function"
          ? '<div style="padding-inline-start:52px">' +
            portalPasswordLineHtml(c) + "</div>" : "")+
        (subs.length ? (function(){
            var cappedSubs = listCap(subs, "custSubs-" + c.id);
            return cappedSubs.rows.map(function(s){
              return subLine(c, s);
            }).join("") + cappedSubs.more;
          })()
                     : '<p class="meta" style="margin:8px 0 0">مفيش اشتراكات</p>')+
        (function(){
          var mySales = (salesByCustomer[c.id] || []).slice()
            .sort(function(a,b){
              var ad = validDateStr(a.date), bd = validDateStr(b.date);
              return ad < bd ? 1 : (ad > bd ? -1 : 0);
            });
          if(!mySales.length) return "";
          var cappedSales = listCap(mySales, "custSales-" + c.id);
          return '<p class="meta" style="margin:8px 0 0">بيع يدوي</p>' +
            cappedSales.rows.map(function(x){
              var saleCancelled = String(x.status || "") === "cancelled";
              var owedSale = saleCancelled ? 0
                : Math.max(0, num(x.amount) - num(x.paid));
              if(owedSale <= 0.005) owedSale = 0;
              return '<div class="entity-head" style="padding:8px 0;border-top:1px solid var(--line)">' +
                '<div class="entity-text"><strong>' + esc(x.service || "بيع") + '</strong>' +
                (owedSale > 0 ? '<div class="meta"><span style="color:var(--red);font-weight:700">الباقي ' +
                  esc(money(owedSale)) + '</span></div>' : "") +
                '</div><div class="b" style="overflow-wrap:anywhere;min-width:0;text-align:end">' +
                /* بيع ملغي: اللي اتدفع بس هو اللي يبان، مش مبلغه
                   الأصلي كأنه دخل كامل زي المالية بالظبط */
                esc(money(saleCancelled ? Math.max(0, num(x.paid))
                  : num(x.amount))) + '</div></div>' +
                '<div class="actions">' +
                (owedSale > 0 ? '<button class="btn btn-sm btn-primary" type="button" data-action="pay-sale" data-id="' + esc(x.id) + '" aria-label="تسجيل دفع بيع ' + esc(x.service || "بيع") + '">تسجيل دفع</button>' : "") +
                '<button class="btn btn-sm" type="button" data-action="edit-sale" data-id="' + esc(x.id) + '" aria-label="تعديل بيع ' + esc(x.service || "بيع") + '">تعديل</button>' +
                '<button class="btn btn-sm btn-danger" type="button" data-action="delete-sale" data-id="' + esc(x.id) + '" aria-label="حذف بيع ' + esc(x.service || "بيع") + '">حذف</button>' +
                '</div>';
            }).join("") + cappedSales.more;
        })()+
        '<div class="actions">'+
          '<button class="btn btn-sm btn-primary" type="button" data-action="add-sub" data-id="'+esc(c.id)+'" aria-label="إضافة اشتراك لـ'+esc(c.name)+'">＋ اشتراك</button>'+
          '<button class="btn btn-sm" type="button" data-action="toggle-customer-actions" data-id="'+esc(c.id)+'" aria-expanded="'+(!!openCustomerActions[c.id])+'" aria-label="باقي إجراءات '+esc(c.name)+'">⋯</button>'+
          (openCustomerActions[c.id]
            ? '<button class="btn btn-sm" type="button" data-action="edit-customer" data-id="'+esc(c.id)+'" aria-label="تعديل '+esc(c.name)+'">تعديل</button>'+
              '<button class="btn btn-sm btn-danger" type="button" data-action="delete-customer" data-id="'+esc(c.id)+'" aria-label="حذف '+esc(c.name)+'">حذف</button>'
            : "")+
        "</div></div>";
    }).join("") + cappedCust.more;
  }
  return html;
}

/* ---------- المنصات والباقات ----------
   الباقة هي اللي فيها السعر اللي بيتقال للعميل والتكلفة اللي بتتدفع
   للمزوّد. من غير شاشة هنا، الباقة بتتعمل لوحدها ومينفعش تتعدل. */
/* كل منصة سطر مضغوط واحد (الاسم وعدد الباقات)، والضغط عليها
   يفتح باقاتها تحتها وضغطة تانية تقفلها — القائمة كانت طويلة
   ومكررة. مفيش فتح تلقائي حتى لو منصة واحدة، وحالة الفتح
   في ذاكرة الجهاز ده بس، مش في البيانات ولا المزامنة. */
var openPlatforms = Object.create(null);
function togglePlatformPlans(id){
  var plats = state.platforms || [];
  var cur = !!openPlatforms[id];
  openPlatforms[id] = !cur;
  render();
}
function planCountText(n){
  if(!n) return "مفيش باقات";
  if(n === 1) return "باقة واحدة";
  if(n === 2) return "باقتين";
  if(n >= 11) return n + " باقة";
  return n + " باقات";
}
/* ترتيب الباقات بالمدة (شهر، 3، 6، سنة) في أي عرض،
   وباقات الأيام آخراً زي فرز الزرع والدمج: إعادة إضافة
   «شهر» بعد حذفها كانت بتقعد آخر القائمة لأن الإضافة
   بتتزق في الآخر من غير فرز. الفرز على نسخة للعرض،
   والتعادل بترتيب التخزين الأصلي */
function sortPlansByDur(plans){
  return (plans || []).map(function(pn, i){
    return { pn:pn, i:i };
  }).sort(function(a, b){
    var am = a.pn.durUnit === "days" ? 9999 : num(a.pn.durValue);
    var bm = b.pn.durUnit === "days" ? 9999 : num(b.pn.durValue);
    return (am - bm) || (a.i - b.i);
  }).map(function(x){ return x.pn; });
}
function planRowsHtml(){
  var plats = state.platforms || [];
  if(!plats.length)
    return '<p class="meta">مفيش منصات لسه.</p>';
  return plats.map(function(pl){
    /* الرسم ما يزرعش باقات ولا يعدّل البيانات: التهيئة في
       normalizeState (طريق الحفظ) مرة واحدة */
    var plans = sortPlansByDur(pl.plans || []);
    var open = !!openPlatforms[pl.id];
    var head = '<button class="btn btn-block" type="button" data-action="toggle-platform" data-id="' +
      esc(pl.id) + '" aria-expanded="' + (!!open) + '" style="justify-content:space-between;text-align:right;margin-bottom:8px">' +
      '<span><strong>' + esc(pl.name) + '</strong> ' +
      '<span class="meta">' + planCountText(plans.length) + '</span></span>' +
      '<span>' + (open ? "▾" : "▸") + '</span></button>';
    if(!open) return '<div>' + head + '</div>';
    var rows = plans.map(function(pn){
      return '<div class="entity-head" style="padding:8px 0;border-top:1px solid var(--line)">' +
        '<div class="entity-text"><strong>' + esc(pn.name || "باقة") + '</strong>' +
        '<div class="meta">' + esc(planDurLabel(pn)) + ' • ' +
        (num(pn.price) > 0 ? 'السعر ' + esc(money(num(pn.price)))
          : 'من غير سعر') + '</div></div>' +
        '<button class="btn btn-sm" type="button" data-action="edit-plan" data-id="' +
        esc(pn.id || "") + '" data-platform="' + esc(pl.id) +
        '" aria-label="تعديل باقة ' + esc(pl.name) + " " +
        esc(pn.name || "باقة") + '">تعديل</button></div>';
    }).join("") || '<p class="meta">مفيش باقات لسه.</p>';
    return '<div style="margin-bottom:14px">' + head + rows +
      '<div class="entity-head" style="padding:8px 0"><div class="entity-text"></div>' +
      '<button class="btn btn-sm" type="button" data-action="add-plan" data-platform="' +
      esc(pl.id) + '" aria-label="إضافة باقة ' + esc(pl.name) + '">＋ باقة</button>' +
      '<button class="btn btn-sm" type="button" data-action="rename-platform" data-id="' +
      esc(pl.id) + '" aria-label="تعديل اسم ' + esc(pl.name) + '">تعديل الاسم</button>' +
      '<button class="btn btn-sm btn-danger" type="button" data-action="delete-platform" data-id="' +
      esc(pl.id) + '" aria-label="حذف منصة ' + esc(pl.name) + '">حذف المنصة</button></div></div>';
  }).join("");
}
/* إعادة تسمية منصة بنفس الاسم الجديد في كل حتة: المنصة
   نفسها واشتراكاتها وحساباتها (المربوطة بمعرّف واللي من
   غير معرّف واسمها مكتوب زي القديم)، ولقطات فتراتها في
   المالية، والبيع اليدوي اللي خدمته بتبدأ باسمها القديم
   أو مرادفها. تغيير حالة الحروف بس (Netflix ← netflix)
   بيتنفذ زي ما اتكتب، مش بيضيع في التطبيع. بترجع الاسم
   القديم لو اتغير فعلاً، وفاضية لو مفيش تغيير */
function renamePlatformRecord(platRec, typedPlatform){
  var typed = String(typedPlatform || "").trim();
  if(!platRec || !typed) return "";
  var newName = normalizeText(platRec.name) === normalizeText(typed)
    ? typed : canonicalPlatformName(typed);
  if(platRec.name === newName) return "";
  var oldPlatName = platRec.name;
  platRec.name = newName;
  state.subscriptions.forEach(function(s){
    var onPlatform = s.platformId === platRec.id ||
      (!s.platformId && samePlatformName(s.platformName || "",
        oldPlatName));
    if(!onPlatform) return;
    s.platformName = platRec.name;
    (s.history || []).forEach(function(h){
      if(h && h.platformName &&
         samePlatformName(h.platformName, oldPlatName))
        h.platformName = platRec.name;
    });
  });
  state.accounts.forEach(function(a){
    if(a.platformId === platRec.id ||
       (!a.platformId && samePlatformName(a.platformName || "",
         oldPlatName)))
      a.platformName = platRec.name;
  });
  var oldPlatNorm = normalizeText(oldPlatName);
  var salePrefixes = [oldPlatNorm];
  PLATFORM_ALIASES.forEach(function(pair){
    if(platformNameMatchesAlias(oldPlatNorm, pair)){
      if(salePrefixes.indexOf(pair[0]) < 0)
        salePrefixes.push(pair[0]);
      if(salePrefixes.indexOf(pair[1]) < 0)
        salePrefixes.push(pair[1]);
    }
  });
  var otherPlatNorms = (state.platforms || [])
    .filter(function(p){ return p.id !== platRec.id; })
    .map(function(p){ return normalizeText(p.name || ""); })
    .filter(Boolean);
  (state.sales || []).forEach(function(x){
    var svc = normalizeText(x.service || "");
    if(!svc) return;
    var matched = "";
    salePrefixes.forEach(function(pre){
      if(pre && (svc === pre ||
         svc.indexOf(pre + " ") === 0) &&
         pre.length > matched.length) matched = pre;
    });
    if(!matched) return;
    if(otherPlatNorms.some(function(pre){
         return pre.length > matched.length &&
           (svc === pre || svc.indexOf(pre + " ") === 0);
       })) return;
    if(svc === matched){ x.service = platRec.name; return; }
    var rest = svc.slice(matched.length + 1);
    if(matched === oldPlatNorm){
      var restWords = String(x.service || "").trim()
        .split(/\s+/).slice(matched.split(" ").length);
      x.service = platRec.name + " " +
        (restWords.length ? restWords.join(" ") : rest);
      return;
    }
    (platRec.plans || []).forEach(function(pn){
      if(pn && pn.name && rest === normalizeText(pn.name))
        x.service = platRec.name + " " + pn.name;
    });
  });
  return oldPlatName;
}
function planForm(platformId, planId){
  var plat = platformId ? findPlatform(platformId) : null;
  var plan = null;
  if(plat && planId)
    (plat.plans || []).forEach(function(x){ if(x.id === planId) plan = x; });
  var isEdit = !!plan;
  /* المدة 4 علامات بس (طلب أحمد): شهر و3 و6 شهور وسنة، يعلّم
     على واحدة ويكتب السعر، واسم الباقة يتولد من المدة. باقة
     قديمة بمدة بره الأربع مدد علامتها الحالية بتظهر معاهم
     معلّمة، فتعديل سعرها ما يضيّعش مدتها */
  var planMonths = plan && plan.durUnit !== "days" ?
    num(plan.durValue) : 0;
  var isStandard = STANDARD_PLANS.some(function(d){
    return d.months === planMonths; });
  var durChips = STANDARD_PLANS.map(function(d){
    var on = isEdit ? (isStandard && planMonths === d.months)
      : d.months === 1;
    return '<label class="plan-dur' + (on ? " on" : "") + '">' +
      '<input type="radio" name="durMonths" value="' + d.months +
      '" required' + (on ? " checked" : "") + '>' +
      esc(d.name) + '</label>';
  }).join("");
  if(isEdit && !isStandard)
    durChips += '<label class="plan-dur on">' +
      '<input type="radio" name="durMonths" value="keep" required checked>' +
      esc(planDurLabel(plan)) + '</label>';
  openModal(isEdit ? "تعديل الباقة" : "منصة أو باقة جديدة",
    '<form data-form="plan" data-platform-id="' + esc(plat ? plat.id : "") +
      '" data-plan-id="' + esc(plan ? plan.id : "") + '">' +
    '<div class="field"><label for="plPlatform">المنصة</label>' +
      '<input id="plPlatform" name="platform" type="text" maxlength="200" required list="platList" value="' +
      esc(plat ? plat.name : "") + '">' +
      platformSuggestions() + '</div>' +
    '<div class="field"><label>المدة</label>' +
      '<div class="plan-durs">' + durChips + '</div></div>' +
    '<div class="field"><label for="plPrice">السعر للعميل</label>' +
      '<input id="plPrice" name="price" type="text" inputmode="decimal" value="' +
      esc(plan && num(plan.price) > 0 ? num(plan.price) : "") + '"></div>' +
    '<button class="btn btn-primary btn-big" type="submit">' + (isEdit ? "حفظ" : "ضيف الباقة") + '</button>' +
    "</form>");
  var durInputs = document.querySelectorAll(
    'form[data-form="plan"] input[name="durMonths"]');
  Array.prototype.forEach.call(durInputs, function(inp){
    inp.addEventListener("change", function(){
      Array.prototype.forEach.call(durInputs, function(x){
        if(x.parentNode && x.parentNode.classList)
          x.parentNode.classList.toggle("on", !!x.checked);
      });
    });
  });
}
function settingsHead(icon, title, sub){
  return '<div class="settings-head"><span class="settings-ico">' + icon + '</span>' +
    '<div><div class="title-line">' + title + '</div>' +
    (sub ? '<p class="meta">' + sub + '</p>' : '') + '</div></div>';
}
/* تنظيم الإعدادات (طلب أحمد 2026-12-24): كل مجموعة عنوان
   يضغط عليه تظهر تفاصيله ويضغط تاني تتقفل. أول مجموعة بس
   مفتوحة عند الدخول. جسم القسم بيترسم دايماً وبيتخفى بس،
   فالمسودات المكتوبة ما تضيعش مع القفل والفتح ولا مع رسم
   المزامنة، وحالة الفتح بتفضل وانت رايح وراجع للشاشة */
var _settingsOpen = { portal:true };
function resetSettingsOpen(){ _settingsOpen = { portal:true }; }
function settingsSection(key, icon, title, body){
  var open = !!_settingsOpen[key];
  return '<div class="card settings-card">' +
    '<button class="settings-toggle" type="button" ' +
    'data-action="toggle-settings-section" data-id="' + key + '" ' +
    'aria-expanded="' + (open ? "true" : "false") + '">' +
    '<span class="settings-ico">' + icon + '</span>' +
    '<span class="title-line">' + title + '</span>' +
    '<span class="settings-arrow" aria-hidden="true">' +
    (open ? "▾" : "◂") + '</span></button>' +
    '<div class="settings-body" data-settings-body="' + key + '"' +
    (open ? "" : " hidden") + '>' + body + '</div></div>';
}
function toggleSettingsSection(key, btn){
  _settingsOpen[key] = !_settingsOpen[key];
  var open = !!_settingsOpen[key];
  /* تبديل في مكانه من غير رسم كامل: اللي مكتوب في الخانات
     يفضل زي ما هو بالحرف، والتركيز ما يضيعش */
  if(btn){
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    var arrow = btn.querySelector
      ? btn.querySelector(".settings-arrow") : null;
    if(arrow) arrow.textContent = open ? "▾" : "◂";
    var card = btn.parentNode;
    var body = card && card.querySelector
      ? card.querySelector("[data-settings-body]") : null;
    if(body){
      if(open){
        body.removeAttribute("hidden");
        /* ظهور هادي للقسم اللي اتفتح دلوقتي بس */
        try{
          if(body.classList){
            body.classList.remove("acc-in");
            void body.offsetWidth;
            body.classList.add("acc-in");
          }
        }catch(e){}
      } else body.setAttribute("hidden", "");
    }
  }
}
/* خانات تغيير كلمة المرور مخفية ورا زرار (طلب أحمد): الضغط
   يظهرها، وضغطة تانية أو إلغاء يخفيها ويمسح اللي اتكتب فيها */
/* عدّاد إلغاء تغيير كلمة المرور: قفل النموذج (إلغاء)
   أثناء اشتقاق PBKDF2 بيزوّده، والتغيير الشغال بيقارن
   نسخته قبل تبديل سجل الخزنة وقبل رسالة النجاح، فالإلغاء
   يلغي فعلاً ما يبانش ملغي والتغيير يكمل من وراه */
var changePwGen = 0;
function toggleChangePasswordForm(force){
  var form = document.getElementById("changePwForm");
  if(!form) return;
  var open = force != null ? !!force : form.style.display === "none";
  var focusWasInside = !open && form.contains &&
    document.activeElement && form.contains(document.activeElement);
  form.style.display = open ? "" : "none";
  if(!open){
    changePwGen++;
    ["curPw","newPw","newPw2"].forEach(function(id){
      var inp = document.getElementById(id);
      if(inp) inp.value = "";
    });
    var err = document.getElementById("pwError");
    if(err) err.innerHTML = "";
    /* «إلغاء» كان مركّزاً جوه النموذج اللي اختفى: التركيز
       يرجع لزرار فتح النموذج بدل ما يقع على body */
    if(focusWasInside && document.querySelector){
      var toggleBtn = document.querySelector(
        '[data-action="toggle-change-password"]');
      if(toggleBtn && toggleBtn.focus){
        try{ toggleBtn.focus(); }catch(e){}
      }
    }
  } else {
    var first = document.getElementById("curPw");
    if(first && first.focus) first.focus();
  }
}
function viewSettings(){
  var s = state.settings;
  /* طرق الدفع والمزامنة فوق (اللي بيحتاجهم على طول)،
     والمنصات والباقات تحتهم، وباقي الأقسام بترتيبها زي ما هي */
  return ''+

  (typeof portalCardHtml === "function" ? portalCardHtml() : "")+

  (typeof syncCardHtml === "function" ? syncCardHtml() : "")+

  settingsSection("platforms","📦","المنصات والباقات",
    planRowsHtml()+
    '<button class="btn btn-block" type="button" data-action="add-plan" style="margin-top:6px">＋ منصة أو باقة جديدة</button>')+

  settingsSection("security","🔒","الأمان والقفل",
    '<form data-form="settings">'+
      '<div class="field"><label for="setCountry">كود الدولة</label>'+
      '<input id="setCountry" name="countryCode" type="tel" dir="ltr" autocomplete="tel-country-code" inputmode="numeric"  value="'+esc(s.countryCode||"20")+'"></div>'+
      '<button class="btn btn-primary btn-block" type="submit">حفظ</button>'+
    "</form>"+
    '<hr class="settings-divider">'+
    '<button class="btn btn-block" type="button" data-action="toggle-change-password">تغيير كلمة المرور</button>'+
    '<form data-form="change-password" id="changePwForm" style="display:none;margin-top:12px">'+
      '<div class="field"><label for="curPw">كلمة المرور الحالية</label>'+
      '<input id="curPw" autocapitalize="off" autocorrect="off" spellcheck="false" name="current" type="text" dir="ltr" autocomplete="current-password" required></div>'+
      '<div class="field"><label for="newPw">الجديدة</label>'+
      '<input id="newPw" autocapitalize="off" autocorrect="off" spellcheck="false" name="next" type="text" dir="ltr" autocomplete="new-password" required minlength="6"></div>'+
      '<div class="field"><label for="newPw2">تأكيد الجديدة</label>'+
      '<input id="newPw2" autocapitalize="off" autocorrect="off" spellcheck="false" name="next2" type="text" dir="ltr" autocomplete="new-password" required></div>'+
      '<div id="pwError" role="alert"></div>'+
      '<button class="btn btn-primary btn-block" type="submit">غيّر كلمة المرور</button>'+
      '<button class="btn btn-block" type="button" data-action="cancel-change-password" style="margin-top:8px">إلغاء</button>'+
    "</form>"+
    '<button class="btn btn-block" type="button" data-action="lock" style="margin-top:12px">🔒 اقفل التطبيق</button>')+

  settingsSection("backup","💾","نسخة احتياطية",
    '<p class="meta">آخر نسخة: '+
      (s && s.lastBackupAt ? esc(fmtDate(s.lastBackupAt)) : "—")+'</p>'+
    '<div class="settings-actions">'+
      '<button class="btn btn-primary" type="button" data-action="export-backup">تصدير</button>'+
      '<button class="btn" type="button" data-action="import-backup">استيراد</button>'+
    "</div>")+

  settingsSection("about","ℹ️","حول التطبيق",
    '<p class="meta" id="appVersion" style="margin-top:12px">'+
      esc(typeof appVersionText === "function" ? appVersionText() : "")+'</p>'+
    '<p class="meta" id="swStatus"'+
      ((typeof swStatusText === "function" && swStatusText()) ? "" : ' style="display:none"')+'>'+
      esc(typeof swStatusText === "function" ? swStatusText() : "")+'</p>');
}

/* ---------- النماذج القصيرة ---------- */
function accountForm(acc){
  var isEdit = !!acc;
  acc = acc || { name:"", end:addMonths(todayStr(),1), seats:5, renewalCost:"", notes:"" };
  var platName = isEdit ? accountPlatformName(acc) : "";
  openModal(isEdit ? "تعديل الحساب" : "حساب رئيسي جديد",
  '<form data-form="account" data-id="'+esc(acc.id||"")+'">'+
    '<div class="field"><label for="acPlatform">المنصة</label>'+
    '<input id="acPlatform" name="platform" type="text" list="platList" maxlength="200" required value="'+esc(platName)+'">'+
    platformSuggestions()+"</div>"+
    '<div class="field"><label for="acName">اسم الحساب</label>'+
    '<input id="acName" name="name" type="text" maxlength="200" required value="'+esc(acc.name)+'"></div>'+
    '<div class="field"><label for="acEmail">البريد الإلكتروني</label>'+
    '<input id="acEmail" name="email" type="email" dir="ltr" maxlength="254" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false"  value="'+esc(acc.email||"")+'"></div>'+
    '<div class="field"><label for="acEnd">تاريخ الانتهاء</label>'+
    '<input id="acEnd" name="end" type="date" required value="'+esc(acc.end)+'"></div>'+
    '<div class="field"><label for="acSeats">عدد الأماكن</label>'+
    '<input id="acSeats" name="seats" type="text" inputmode="numeric" value="'+esc(acc.seats==null?"":acc.seats)+'" placeholder="5"></div>'+
    '<div class="field"><label for="acStatus">الحالة</label>'+
    '<select id="acStatus" name="status">'+
      '<option value="active"'+(acc.status!=="paused"?" selected":"")+'>شغال</option>'+
      '<option value="paused"'+(acc.status==="paused"?" selected":"")+'>موقوف</option>'+
    "</select></div>"+
    '<div class="field"><label for="acNotes">ملاحظة</label>'+
    '<textarea id="acNotes" name="notes" maxlength="1000">'+esc(acc.notes||"")+'</textarea></div>'+
    '<button class="btn btn-primary btn-big" type="submit">'+(isEdit?"حفظ":"ضيف الحساب")+"</button>"+
  "</form>");
}
function customerForm(c){
  var isEdit = !!c;
  c = c || { name:"", phone:"" };
  openModal(isEdit ? "تعديل العميل" : "عميل جديد",
  '<form data-form="customer" data-id="'+esc(c.id||"")+'"'+
    (isEdit ? ' data-orig-name="'+esc(c.name||"")+
      '" data-orig-phone="'+esc(c.phone||"")+'"' : "")+'>'+
    '<div class="field"><label for="cuName">اسم العميل</label>'+
    '<input id="cuName" name="name" type="text" maxlength="200" required value="'+esc(c.name)+'"></div>'+
    '<div class="field"><label for="cuPhone">رقم الواتساب</label>'+
    '<input id="cuPhone" name="phone" type="tel" dir="ltr" maxlength="32" autocomplete="tel"  value="'+esc(c.phone||"")+'"></div>'+
    '<button class="btn btn-primary btn-big" type="submit">'+(isEdit?"حفظ":"ضيف العميل")+"</button>"+
  "</form>");
}
function accountOptionsFor(platformName, selectedId, excludeSubId){
  var typed = String(platformName || "").trim();
  var today = todayStr();
  /* مطابقة المنصة بنفس قواعد samePlatformName، بس التطبيع
     والاسم الرسمي يتحسبوا مرة لكل اسم مختلف في النداء ده:
     القائمة دي بتتبني مع كل حرف بيتكتب في خانة المنصة،
     وcanonicalPlatformName بيلف على كل الحسابات كل مرة */
  var normCache = Object.create(null),
    canonCache = Object.create(null);
  function normOf(n){
    if(normCache[n] === undefined) normCache[n] = normalizeText(n || "");
    return normCache[n];
  }
  function canonNormOf(n){
    if(canonCache[n] === undefined)
      canonCache[n] = normalizeText(canonicalPlatformName(n));
    return canonCache[n];
  }
  function samePlat(a, b){
    var na = normOf(a), nb = normOf(b);
    if(!na || !nb) return false;
    if(na === nb) return true;
    if(canonNormOf(a) === canonNormOf(b)) return true;
    return (typeof PLATFORM_ALIASES !== "undefined" ? PLATFORM_ALIASES : [])
      .some(function(pair){
        return (na === pair[0] || na === pair[1]) &&
               (nb === pair[0] || nb === pair[1]);
      });
  }
  var platById = Object.create(null);
  (state.platforms || []).forEach(function(p){ platById[p.id] = p; });
  var editingSub = excludeSubId ? findSub(excludeSubId) : null;
  var list = state.accounts.filter(function(a){
    /* الحساب المختار يفضل ظاهر طول ما المنصة المكتوبة هي منصته
       (أو لسه فاضية)؛ لو اتكتبت منصة تانية يتشال من القائمة عشان
       اشتراك Spotify ما يفضلش قاعد على حساب Netflix.
       استثناء: اشتراك قائم وصل مربوطاً بحساب منصة مختلفة
       (استيراد/مزامنة) ومنصته المكتوبة لسه منصته هو — اختياره
       يفضل ظاهر ومختار بدل فكّه بصمت مع أي تعديل تاني،
       وتغيير المنصة المكتوبة بيفكّه زي ما كان */
    var platRec = platById[a.platformId] || null;
    var matches = samePlat(
      platRec ? platRec.name : (a.platformName || "منصة"), typed);
    var keepMismatch = a.id === selectedId && !!excludeSubId &&
      (!editingSub || samePlat(subPlatformName(editingSub), typed));
    /* الحساب اللي خلص ما يظهرش لاشتراك جديد عشان ما يقعدش
       على حساب منتهي من غير ما يبان؛ والمختار أصلاً في تعديل
       اشتراك قائم يفضل ظاهر ومكتوب إنه خلص */
    var expired = validDateStr(a.end) && a.end < today;
    return (matches || keepMismatch ||
        (a.id === selectedId && !typed)) &&
      (a.status !== "paused" || a.id === selectedId) &&
      (!expired || a.id === selectedId);
  }).sort(function(a,b){
    var ea = validDateValue(a.end), eb = validDateValue(b.end);
    if(!ea && !eb) return 0;
    if(!ea) return 1;
    if(!eb) return -1;
    return ea < eb ? -1 : (ea > eb ? 1 : 0);
  });
  /* سقف عرض أول 80 حساب (الأقرب انتهاءً زي ترتيب القائمة):
     آلاف الحسابات على منصة واحدة كانت بتتبني كلها خيارات مع
     كل حرف بيتكتب في خانة المنصة. المختار الحالي يفضل ظاهر
     ومختار دايماً حتى لو بره أول 80، عشان اختياره ما يضيعش
     ولا يتفك بصمت */
  var shown = list.slice(0, 80);
  if(selectedId && !shown.some(function(a){
       return a.id === selectedId; })){
    var selAcc = list.filter(function(a){
      return a.id === selectedId; })[0];
    if(selAcc) shown.push(selAcc);
  }
  /* الإشغال مرة واحدة للحسابات المعروضة بس، مش لف على كل
     الاشتراكات لكل حساب */
  var occMap = Object.create(null);
  if(shown.length){
    var wanted = Object.create(null);
    shown.forEach(function(a){ wanted[a.id] = true; });
    (state.subscriptions || []).forEach(function(x){
      if(!x.accountId || !wanted[x.accountId] ||
         x.id === (excludeSubId || null)) return;
      /* اللي لسه هيبدأ في المستقبل مش شاغل مكان دلوقتي، وبداية
         تالفة أو فاضية ما تمنعش العدّ طول ما الانتهاء لسه جاي */
      if(String(x.status || "") !== "cancelled" &&
         !(_validYmd(x.start) && x.start > today) &&
         ((_validYmd(x.end) && x.end >= today) ||
          (!_validYmd(x.end) && subActive(x))))
        occMap[x.accountId] = (occMap[x.accountId] || 0) + 1;
    });
  }
  var html = '<option value="">من غير حساب رئيسي</option>';
  var accLabels = shown.map(function(a){
    var used = occMap[a.id] || 0;
    var occ = a.seats ? "مشغول "+used+" من "+a.seats : used+" عميل عليه";
    var endLabel = (validDateStr(a.end) && a.end < today)
      ? "خلص يوم " : "هيخلص ";
    return a.name+" ("+occ+" • "+
      (a.status === "paused" ? "موقوف • " : "")+
      endLabel+fmtDate(a.end)+")";
  });
  /* حسابان بنفس الاسم والإشغال والانتهاء كانوا بيظهروا سطرين
     متطابقين في القائمة، فممكن العميل يقعد على الحساب الغلط.
     التمييز بالبريد/الملاحظة لما السطر يتكرر بس، ولو لسه
     متطابقين يترقموا زي الباقات المكررة */
  var accLabelCounts = Object.create(null);
  accLabels.forEach(function(label){
    accLabelCounts[label] = (accLabelCounts[label] || 0) + 1;
  });
  accLabels = accLabels.map(function(label, i){
    if(accLabelCounts[label] < 2) return label;
    var a = shown[i], extra = [];
    if(a.email) extra.push(String(a.email));
    if(a.notes) extra.push(String(a.notes));
    return extra.length ? label+" — "+extra.join(" • ") : label;
  });
  accLabelCounts = Object.create(null);
  accLabels.forEach(function(label){
    accLabelCounts[label] = (accLabelCounts[label] || 0) + 1;
  });
  var accLabelSeen = Object.create(null);
  accLabels = accLabels.map(function(label){
    if(accLabelCounts[label] < 2) return label;
    accLabelSeen[label] = (accLabelSeen[label] || 0) + 1;
    return label+" — نسخة "+accLabelSeen[label];
  });
  html += shown.map(function(a, i){
    return '<option value="'+esc(a.id)+'"'+
      (a.id===selectedId?" selected":"")+">"+
      esc(accLabels[i])+"</option>";
  }).join("");
  /* اشتراك قاعد على حساب رئيسي اتحذف: اختياره يفضل ظاهر
     ومختار، وإلا أي تعديل على الاشتراك كان بيفك الربط بصمت
     ويمسح لقطة تكلفة الحساب من ماليته. فك الربط باختيار
     «من غير حساب رئيسي» صراحة لسه شغال */
  if(selectedId && !findAccount(selectedId))
    html += '<option value="'+esc(selectedId)+'" selected>' +
      "حساب رئيسي محذوف — محفوظ زي ما هو</option>";
  return html;
}
/* تثبيت تكلفة الحساب على فترات اشتراكاته اللي لسه من غير لقطة،
   قبل تعديل تكلفته أو مسحه، عشان الشهور القديمة ما تتغيرش */
/* لقطة تكلفة الحساب لفترة: قيمة محددة بس (صفر مقصود داخل)،
   والحقل الفاضي لقطته null عشان المالية ترجع لتكلفة الفترة */
function accountCostSnapshot(acc){
  if(!acc) return { cost:null, set:false };
  if(num(acc.renewalCost) > 0 || acc.renewalCostSet)
    return { cost:num(acc.renewalCost), set:true };
  return { cost:null, set:false };
}
function stampAccountPeriods(acc){
  if(!acc) return;
  var snap = accountCostSnapshot(acc);
  function periodCost(x, h){
    if(h && h.cost != null) return Math.max(0, num(h.cost));
    return (typeof financeSubCost === "function")
      ? financeSubCost(x) : Math.max(0, num(x.cost));
  }
  /* اشتراك قديم من غير سجل فترات: المالية بتحسبه فترة واحدة من
     بدايته على حسابه. قبل تعديل/مسح الحساب الفترة دي تتكتب
     صراحة بنفس أرقامها، وإلا فك الربط بيحوّل تكلفة الحساب
     الشهرية لتكلفة اشتراك مستقلة ومالية الشهر تتغير */
  state.subscriptions.forEach(function(x){
    var hasPeriod = (x.history || []).some(function(h){
      return String(h.type || "").trim() !== "دفع";
    });
    if(hasPeriod || x.accountId !== acc.id) return;
    var histPaid = (x.history || []).reduce(function(t, h){
      return t + Math.max(0, num(h.paid));
    }, 0);
    if(!Array.isArray(x.history)) x.history = [];
    x.history.push({ type:"إنشاء",
      date:validDateStr(x.start) ? x.start : "",
      price:Math.max(0, num(x.price)), cost:periodCost(x, null),
      paid:Math.max(0, num(x.paid) - histPaid),
      accountId:acc.id, accountCost:null, accountCostSet:false,
      platformName:subPlatformName(x) });
  });
  /* اللي المالية شايفاه دلوقتي لكل شهر: لقطة صريحة لو موجودة،
     وإلا تكلفة الحساب الحالية لو محددة، وإلا أعلى تكلفة فترة.
     التثبيت بنفس الرقم ده، فأول مرة تتكتب تكلفة للحساب أو
     حذفه أو نقله ما يعيدش كتابة شهور فاتت، ولقطة صريحة قديمة
     ما يغطيش عليها ختم فترة أحدث في نفس الشهر */
  var months = Object.create(null);
  state.subscriptions.forEach(function(x){
    (x.history || []).forEach(function(h){
      if(String(h.type || "").trim() === "دفع") return;
      /* غياب الحقل بس (فترة قديمة) يرجع لحساب الاشتراك؛
         null الصريحة فترة مستقلة قصداً، وتحويلها لحساب
         كان بيبدّل تكلفتها لتكلفة الحساب بأثر رجعي */
      if(h.accountId === undefined && x.accountId === acc.id)
        h.accountId = acc.id;
      if(h.accountId !== acc.id) return;
      if(!h.platformName &&
         samePlatformName(subPlatformName(x), accountPlatformName(acc)))
        h.platformName = subPlatformName(x);
      var mk = String(h.date || "").slice(0, 7);
      var b = months[mk] ||
        (months[mk] = { highest:0, snap:null, snapDate:"" });
      b.highest = Math.max(b.highest, periodCost(x, h));
      if(h.accountCost != null &&
         (h.accountCostSet || num(h.accountCost) > 0) &&
         String(h.date || "") >= b.snapDate){
        b.snap = num(h.accountCost);
        b.snapDate = String(h.date || "");
      }
    });
  });
  state.subscriptions.forEach(function(x){
    (x.history || []).forEach(function(h){
      if(String(h.type || "").trim() === "دفع") return;
      if(h.accountId !== acc.id) return;
      if(h.accountCost != null &&
         (h.accountCostSet || num(h.accountCost) > 0)) return;
      var b = months[String(h.date || "").slice(0, 7)] ||
        { highest:0, snap:null };
      h.accountCost = b.snap != null ? b.snap
        : (snap.set ? snap.cost : b.highest);
      h.accountCostSet = true;
    });
  });
}
/* تثبيت تكلفة فترات باقة قبل تعديل تكلفتها أو حذفها: فترة قديمة
   تكلفتها مش مسجلة (null) كانت بتاخد تكلفة الباقة الحالية في
   المالية، فتعديل النهاردة يعيد كتابة مالية شهور فاتت وحذف
   الباقة يمسحها. اللقطة هي اللي المالية كانت شايفاها فعلاً */
function stampPlanPeriodCosts(plat, plan, oldName, oldCost){
  if(!plat || !plan) return;
  state.subscriptions.forEach(function(s){
    var onPlatform = s.platformId === plat.id ||
      (!s.platformId && samePlatformName(s.platformName || "", plat.name));
    var onPlan = s.planId ? s.planId === plan.id
      : normalizeText(s.planName || "") === normalizeText(oldName || "");
    if(!onPlatform || !onPlan) return;
    /* اشتراك من غير سجل فترات تكلفته جاية من الباقة الحية:
       فترته تتكتب صراحة قبل تعديل/حذف الباقة، وإلا تكلفتها
       تتمسح من مالية شهرها مع الباقة */
    var hasPeriod = (s.history || []).some(function(h){
      return String(h.type || "").trim() !== "دفع";
    });
    if(!hasPeriod){
      var histPaid = (s.history || []).reduce(function(t, h){
        return t + Math.max(0, num(h.paid));
      }, 0);
      var acc = s.accountId ? findAccount(s.accountId) : null;
      var accSnap = accountCostSnapshot(acc);
      if(!Array.isArray(s.history)) s.history = [];
      s.history.push({ type:"إنشاء",
        date:validDateStr(s.start) ? s.start : "",
        price:Math.max(0, num(s.price)),
        cost:num(s.cost) > 0 ? num(s.cost) : num(oldCost),
        paid:Math.max(0, num(s.paid) - histPaid),
        accountId:s.accountId || null,
        accountCost:accSnap.cost, accountCostSet:accSnap.set,
        platformName:plat.name });
      return;
    }
    (s.history || []).forEach(function(h){
      if(String(h.type || "").trim() === "دفع") return;
      if(h.cost == null)
        h.cost = num(s.cost) > 0 ? num(s.cost) : num(oldCost);
    });
  });
}
function planOptionsFor(platformName, selectedId, selectedName){
  var typed = canonicalPlatformName(String(platformName || "").trim());
  /* منصات مكررة بالاسم (استيراد/مزامنة): باقاتهم كلهم في القائمة،
     ومنصة الباقة المختارة الأول، عشان باقة اشتراك قائم ما تختفيش
     من التعديل ويتنقل لغيرها بصمت */
  var plats = state.platforms.filter(function(p){
    return samePlatformName(p.name, typed);
  });
  plats.sort(function(a, b){
    var aHas = (a.plans || []).some(function(x){ return x.id === selectedId; });
    var bHas = (b.plans || []).some(function(x){ return x.id === selectedId; });
    return aHas === bHas ? 0 : (aHas ? -1 : 1);
  });
  var seenPlan = Object.create(null), plans = [];
  plats.forEach(function(p){
    (p.plans || []).forEach(function(pn){
      if(seenPlan[pn.id]) return;
      seenPlan[pn.id] = true; plans.push(pn);
    });
  });
  /* باقتين بنفس المدة (استيراد/مزامنة) اسمهم وسعرهم ممكن
     يبقوا زي بعض بالظبط: ترقيم «نسخة N» للمكررين بس عشان
     الاختيار يتعرف، والباقة الوحيدة بمدتها زي ما هي */
  plans = sortPlansByDur(plans);
  var durCounts = Object.create(null), durSeen = Object.create(null);
  plans.forEach(function(pn){
    var dk = (pn.durUnit === "days" ? "d" : "m") + "|" + num(pn.durValue);
    durCounts[dk] = (durCounts[dk] || 0) + 1;
  });
  var html = '<option value="">من غير باقة محددة</option>';
  html += plans.map(function(pn){
    var dk = (pn.durUnit === "days" ? "d" : "m") + "|" + num(pn.durValue);
    var dupSuffix = "";
    if(durCounts[dk] > 1){
      durSeen[dk] = (durSeen[dk] || 0) + 1;
      dupSuffix = " — نسخة " + durSeen[dk];
    }
    return '<option value="' + esc(pn.id) + '"' +
      (pn.id === selectedId ? " selected" : "") + ">" +
      esc(pn.name) + " (السعر " + esc(money(num(pn.price))) + ")" +
      esc(dupSuffix) + "</option>";
  }).join("");
  /* اشتراك على باقة اتحذفت: اختياره يفضل ظاهر ومختار، وإلا أي
     تعديل كان بيفك الباقة بصمت. فكها باختيار «من غير باقة
     محددة» صراحة لسه شغال */
  if(selectedId && !seenPlan[selectedId])
    html += '<option value="' + esc(selectedId) + '" selected>' +
      esc(selectedName || "باقة") + " (محذوفة — محفوظة زي ما هي)</option>";
  return html;
}
/* طلبات التجديد المعلّقة المدفوعة اللي لسه باينة في
   «التجديدات»: تعديلات وحذف وتصفير سعر ممكن يبوّظوها
   بصمت، فالحارس والتنبيهات بيعدّوها من مكان واحد */
function pendingRenewalEntries(){
  return (typeof portalRenewalsList !== "undefined" &&
    Array.isArray(portalRenewalsList))
    ? portalRenewalsList.filter(function(e){ return !!e; }) : [];
}
function pendingRenewalsForSub(sid){
  return pendingRenewalEntries().filter(function(e){
    return e.sid === sid; });
}
function pendingRenewalsForCustomer(customerId){
  return pendingRenewalEntries().filter(function(e){
    return e.customerId === customerId; });
}
function pendingRenewalSub(entry){
  return (state.subscriptions || []).filter(function(x){
    return x.id === entry.sid; })[0] || null;
}
function pendingRenewalSubDurMonths(sub){
  if(typeof portalSubDurMonths === "function")
    return portalSubDurMonths(sub);
  if(!sub || sub.durUnit === "days") return 0;
  var m = num(sub.durValue);
  return m >= 1 && Math.floor(m) === m ? m : 0;
}
function pendingRenewalOnPlatform(sub, plat){
  return !!sub && !!plat &&
    (sub.platformId === plat.id ||
     (!sub.platformId &&
      samePlatformName(sub.platformName || "", plat.name || "")));
}
/* طلب معلّق هيبقى غير صالح لو باقته اتحذفت أو سعرها
   اتصفّر: مدته هي مدة الباقة واشتراكه على منصتها،
   فمفيش باقة مسعّرة يتأكد عليها (خيارات التجديد من
   الباقات المسعّرة بس، من غير رجوع لسعر فترة قديمة —
   حتى لو مدة الطلب هي مدة اشتراكه الحالية). باقة تانية
   مسعّرة بنفس المدة على المنصة بتكفي الطلب فما بيتحسبش.
   الطلب اللي اشتراكه اتحذف/اتلغى أو بقى لعميل تاني
   غير صالح أصلاً */
function pendingRenewalsBlockingPlan(plat, plan){
  if(!plat || !plan || plan.durUnit === "days") return [];
  var months = num(plan.durValue);
  if(!(months >= 1) || Math.floor(months) !== months) return [];
  var otherPriced = (plat.plans || []).some(function(pn){
    return pn && pn.id !== plan.id && pn.durUnit !== "days" &&
      num(pn.durValue) === months &&
      Math.round(num(pn.price) * 100) / 100 > 0;
  });
  if(otherPriced) return [];
  return pendingRenewalEntries().filter(function(entry){
    if(num(entry.months) !== months) return false;
    var sub = pendingRenewalSub(entry);
    return !!sub && sub.customerId === entry.customerId &&
      String(sub.status || "") !== "cancelled" &&
      pendingRenewalOnPlatform(sub, plat);
  });
}
/* نفس المنطق لحذف المنصة كلها: أي طلب معلّق على منصة
   الاشتراك هيبقى من غير باقة مسعّرة يتأكد عليها */
function pendingRenewalsBlockingPlatform(plat){
  if(!plat) return [];
  return pendingRenewalEntries().filter(function(entry){
    var months = num(entry.months);
    if(!(months >= 1) || Math.floor(months) !== months)
      return false;
    var sub = pendingRenewalSub(entry);
    return !!sub && sub.customerId === entry.customerId &&
      String(sub.status || "") !== "cancelled" &&
      pendingRenewalOnPlatform(sub, plat);
  });
}
function subForm(sub, presetCustomerId){
  var isEdit = !!sub;
  /* تعديل اشتراك قائم عميله اتحذف ومفيش عملاء أصلاً يفتح برضه،
     عشان الاشتراك ما يبقاش مقفول على تعديله */
  if(!state.customers.length && !isEdit){
    openModal("اشتراك جديد",
      '<div class="empty"><p>ضيف عميل الأول.</p>'+
      '<button class="btn btn-primary btn-big" type="button" data-action="add-customer">＋ عميل</button></div>');
    return;
  }
  /* من غير عميل مختار جاهز الخانة فاضية لحد ما يختار من البحث،
     بدل أول عميل في القائمة يتسجل عليه الاشتراك بالغلط.
     عميل واحد بس هو المختار جاهز لأنه مفيش غيره */
  var customerId = sub ? sub.customerId
    : (presetCustomerId ||
       (state.customers.length === 1 ? state.customers[0].id : ""));
  var presetCustomer = customerId ? findCustomer(customerId) : null;
  if(!sub && customerId && !presetCustomer) customerId = "";
  var customerLabel = presetCustomer ? presetCustomer.name
    : (sub && customerId
       ? (sub.customerName || "عميل") + " (محذوف — محفوظ زي ما هو)"
       : "");
  var platName = sub ? subPlatformName(sub) : "";
  var start = sub ? sub.start : todayStr();
  var end = sub ? sub.end : addMonths(start, 1);
  var price = sub ? sub.price : "";
  /* اشتراك بسعر صفر مدفوعه صفر مش «دفع»: العلامة المتعلّمة من
     نفسها كانت بتخترع دفع كامل لو السعر اترفع في نفس التعديل */
  var paid = sub ? (num(sub.price) > 0 && num(sub.paid) >= num(sub.price)) : true;
  openModal(isEdit ? "تعديل الاشتراك" : "اشتراك جديد",
  '<form data-form="sub" data-id="'+esc(sub?sub.id:"")+'">'+
    /* خانة عميل قابلة للبحث بدل قائمة كل العملاء: يكتب الاسم
       أو الرقم فتظهر النتائج تحتها ويختار منها، والاختيار
       محفوظ في خانة مخفية. اشتراك عميله اتحذف اختياره يفضل
       ظاهر ومختار زي ما كان، ونقله لعميل موجود باختياره
       صراحة من البحث لسه شغال */
    '<div class="field"><label for="sbCustomerSearch">العميل</label>'+
    '<input id="sbCustomerSearch" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search" '+
      'role="combobox" aria-expanded="false" aria-controls="sbCustomerResults" '+
      'placeholder="اكتب الاسم أو الرقم…" value="'+esc(customerLabel)+'">'+
    '<input id="sbCustomer" name="customerId" type="hidden" value="'+
      esc(customerId || "")+'">'+
    '<div id="sbCustomerResults" aria-live="polite"></div></div>'+
    '<div class="field"><label for="sbPlatform">المنصة</label>'+
    '<input id="sbPlatform" name="platform" type="text" maxlength="200" list="platList" required value="'+esc(platName)+'">'+
    platformSuggestions()+"</div>"+
    '<div class="field"><label for="sbPlan">الباقة</label>'+
    '<select id="sbPlan" name="planId">'+
      planOptionsFor(platName, sub?sub.planId:null,
        sub?sub.planName:null)+
    "</select></div>"+
    '<div class="field"><label for="sbAccount">الحساب الرئيسي</label>'+
    '<select id="sbAccount" name="accountId">'+
      accountOptionsFor(platName, sub?sub.accountId:null, sub?sub.id:null)+
    "</select></div>"+
    '<div class="grid2">'+
      '<div class="field"><label for="sbStart">تاريخ البداية</label>'+
      '<input id="sbStart" name="start" type="date" required value="'+esc(start)+'"></div>'+
      '<div class="field"><label for="sbEnd">تاريخ الانتهاء</label>'+
      '<input id="sbEnd" name="end" type="date" required value="'+esc(end)+'"></div>'+
    "</div>"+
    '<div class="field"><label>المدة</label><div class="dur-row">'+
      '<button type="button" data-action="dur" data-months="1">شهر</button>'+
      '<button type="button" data-action="dur" data-months="3">3 شهور</button>'+
      '<button type="button" data-action="dur" data-months="6">6 شهور</button>'+
      '<button type="button" data-action="dur" data-months="12">سنة</button>'+
    "</div></div>"+
    '<div class="field"><label for="sbPrice">' +
    (sub && num(sub.price) !== subPeriodPrice(sub)
      ? "السعر (الفترة + الباقي القديم)" : "السعر") +
    ' ('+esc((state.settings.currency)||"جنيه")+')</label>'+
    '<input id="sbPrice" name="price" type="text" inputmode="decimal" required value="'+esc(price)+'"></div>'+
    '<div class="field"><label class="check-label"><input type="checkbox" id="sbPaid" name="paid"'+(paid?" checked":"")+"> دفع ✅</label></div>"+
    '<div id="seatWarn"></div>'+
    '<button class="btn btn-primary btn-big" type="submit" id="subSubmitBtn">'+(isEdit?"حفظ":"ضيف الاشتراك")+"</button>"+
  "</form>");
  /* بحث العميل: الكتابة ما بتلمسش الخانة ولا المؤشر، النتائج
     بس اللي بتتحدث تحتها. تعديل النص بعد اختيار بيلغي
     الاختيار لحد ما يختار تاني، إلا لو النص بقى اسم أو رقم
     عميل واحد بالظبط فيتختار لوحده من غير ضغطة */
  var custSearchIn = $("#sbCustomerSearch"), custIdIn = $("#sbCustomer"),
      custResults = $("#sbCustomerResults");
  if(custSearchIn && custIdIn && custResults){
    var selectedCustLabel = custSearchIn.value.trim();
    var custSearchTimer = null;
    var pickCustomer = function(c){
      if(custSearchTimer){
        clearTimeout(custSearchTimer); custSearchTimer = null;
      }
      custIdIn.value = c.id;
      selectedCustLabel = c.name;
      custSearchIn.value = c.name;
      custResults.innerHTML = "";
      custSearchIn.setAttribute("aria-expanded", "false");
      /* زرار النتيجة المركّز اتمسح: التركيز يرجع لخانة
         بحث العميل بدل ما يقع على body */
      if(custSearchIn.focus){
        try{ custSearchIn.focus(); }catch(e){}
      }
    };
    var renderCustResults = function(){
      var q = custSearchIn.value.trim();
      if(!q || q === selectedCustLabel){
        custResults.innerHTML = "";
        custSearchIn.setAttribute("aria-expanded", "false");
        return;
      }
      custSearchIn.setAttribute("aria-expanded", "true");
      var matches = state.customers.filter(function(c){
        return searchMatch(c.name + " " + (c.phone || ""), q);
      }).sort(function(a, b){ return _arCompare(a.name, b.name); });
      if(!matches.length){
        custResults.innerHTML = '<p class="meta" style="margin-top:6px">' +
          "مفيش عميل بالاسم أو الرقم ده</p>";
        return;
      }
      /* عميلين بنفس الاسم ونفس الرقم: الزرارين كانوا زي
         بعض بالظبط. المكرر بس بيزيد عليه اشتراكاته وباقيه
         وباسورده (ظاهر لأحمد أصلاً) عشان يفرّق بينهم */
      var dupKeys = Object.create(null), dupInfo = Object.create(null);
      matches.forEach(function(c){
        var k = c.name + "|" + (c.phone || "");
        dupKeys[k] = (dupKeys[k] || 0) + 1;
      });
      var shownMatches = matches.slice(0, 8);
      if(shownMatches.some(function(c){
           return dupKeys[c.name + "|" + (c.phone || "")] > 1; })){
        var wantIds = Object.create(null);
        shownMatches.forEach(function(c){ wantIds[c.id] = true; });
        (state.subscriptions || []).forEach(function(s){
          if(!wantIds[s.customerId]) return;
          var info = dupInfo[s.customerId] ||
            (dupInfo[s.customerId] = { subs:0, owed:0 });
          info.subs++;
          if(String(s.status || "") !== "cancelled")
            info.owed += Math.max(0, num(s.price) - num(s.paid));
        });
      }
      custResults.innerHTML = shownMatches.map(function(c){
        var isDup = dupKeys[c.name + "|" + (c.phone || "")] > 1;
        var info = dupInfo[c.id] || { subs:0, owed:0 };
        return '<button class="btn btn-block" type="button" ' +
          'data-customer-pick="' + esc(c.id) + '" ' +
          'style="margin-top:6px;text-align:right">' + esc(c.name) +
          (c.phone ? ' <span class="meta" dir="ltr">' +
            esc(c.phone) + "</span>" : "") +
          (isDup ? ' <span class="meta">اشتراكات ' + info.subs +
            (info.owed > 0.005
              ? " • الباقي " + esc(money(info.owed)) : "") +
            (c.portalPassword
              ? ' • <span dir="ltr">' + esc(c.portalPassword) +
                "</span>" : "") + "</span>" : "") +
          "</button>";
      }).join("") + (matches.length > 8
        ? '<p class="meta" style="margin-top:6px">فيه ' +
          matches.length + " نتيجة</p>"
        : "");
      Array.prototype.forEach.call(
        custResults.querySelectorAll("[data-customer-pick]"),
        function(btn){
          btn.addEventListener("click", function(){
            var c = findCustomer(
              btn.getAttribute("data-customer-pick"));
            if(c) pickCustomer(c);
          });
        });
    };
    /* البحث نفسه (مطابقة تامة + نتائج) بيشتغل بعد ما يقف
       عن الكتابة 150 مللي ثانية زي باقي خانات البحث: كان
       بيتلف على كل العملاء ويتطبع اسم كل واحد مع كل حرف.
       إلغاء الاختيار القديم بيحصل فوراً مع أول حرف مختلف،
       فإرسال النموذج قبل ما المؤقّت يخلص ما يسجّلش على
       العميل اللي كان مختار قبل التعديل */
    var runCustSearch = function(){
      custSearchTimer = null;
      if(custSearchIn.isConnected === false) return;
      var q = custSearchIn.value.trim();
      if(q === selectedCustLabel){ renderCustResults(); return; }
      var qNorm = normalizeText(q), qPhone = normalizePhone(q);
      var exact = state.customers.filter(function(c){
        if(normalizeText(c.name) === qNorm) return true;
        return qPhone.length >= 8 && qPhone.length <= 15 &&
          normalizePhone(c.phone) === qPhone;
      });
      if(exact.length === 1){
        custIdIn.value = exact[0].id;
        selectedCustLabel = q;
        custResults.innerHTML = "";
        custSearchIn.setAttribute("aria-expanded", "false");
        return;
      }
      renderCustResults();
    };
    custSearchIn.addEventListener("keydown", function(ev){
      if(ev.key !== "Enter" && ev.keyCode !== 13) return;
      /* Enter والبحث المؤجل لسه ما اشتغلش: يشتغل دلوقتي
         الأول عشان المطابقة التامة أو أول نتيجة يتلاقوا */
      if(custSearchTimer){
        clearTimeout(custSearchTimer);
        runCustSearch();
      }
      /* Enter أثناء النتائج معروضة يختار أول نتيجة، مش
         يبعت النموذج ويطلع «اختار العميل» */
      var first = custResults.querySelector("[data-customer-pick]");
      if(first){
        if(ev.preventDefault) ev.preventDefault();
        first.click();
      }else if(!custIdIn.value){
        if(ev.preventDefault) ev.preventDefault();
      }
    });
    custSearchIn.addEventListener("input", function(){
      var q = custSearchIn.value.trim();
      if(custSearchTimer){
        clearTimeout(custSearchTimer); custSearchTimer = null;
      }
      if(q === selectedCustLabel){ renderCustResults(); return; }
      custIdIn.value = "";
      custSearchTimer = setTimeout(runCustSearch, 150);
    });
  }
  var platIn = $("#sbPlatform"), accSel = $("#sbAccount"),
      planSel = $("#sbPlan"), priceIn2 = $("#sbPrice"),
      paidIn = $("#sbPaid");
  /* اشتراك مدفوع بالكامل علامته متعلّمة من نفسها: لو
     السعر اترفع فوق المدفوع فعلاً العلامة تتشال لوحدها،
     وإلا الحفظ يطلع باقي والعلامة بتقول دفع. ولو أحمد
     علّمها بنفسه بعدها ده تسديد للفرق زي المدفوع جزئياً،
     ورفع السعر تاني بعد تعليمته يشيلها من جديد. رجوع
     السعر لحد المدفوع بيرجّع العلامة اللي اتشالت لوحدها
     بس، مش اللي شالها بإيده */
  var paidWasFull = !!(sub && num(sub.price) > 0 &&
    num(sub.paid) >= num(sub.price));
  var paidAutoOff = false;
  var paidCheckedPrice = sub ? num(sub.price) : 0;
  function syncPaidMark(){
    if(!paidIn || !paidWasFull || !priceIn2) return;
    var p = num(priceIn2.value);
    if(p > num(sub.paid) + 0.005 &&
       p > paidCheckedPrice + 0.005 && paidIn.checked){
      paidIn.checked = false;
      paidAutoOff = true;
      if(paidIn.form && paidIn.form.dataset)
        paidIn.form.dataset.paidRechecked = "";
    }else if(p <= num(sub.paid) + 0.005 && paidAutoOff){
      paidIn.checked = true;
      paidAutoOff = false;
    }
  }
  if(paidIn) paidIn.addEventListener("change", function(){
    paidAutoOff = false;
    paidCheckedPrice = priceIn2 ? num(priceIn2.value) : 0;
    if(paidIn.form && paidIn.form.dataset)
      paidIn.form.dataset.paidRechecked =
        paidIn.checked ? "1" : "";
  });
  platIn.addEventListener("input", function(){
    var keep = accSel.value;
    accSel.innerHTML = accountOptionsFor(platIn.value, keep, sub?sub.id:null);
    if(accSel.value !== keep) accSel.value = "";
    if(planSel){
      var keepPlan = planSel.value;
      /* الباقة المحذوفة تفضل بس طول ما المنصة المكتوبة هي
         منصة الاشتراك؛ تغيير المنصة بيفكها زي أي باقة */
      planSel.innerHTML = planOptionsFor(platIn.value, keepPlan,
        sub && keepPlan === sub.planId &&
        samePlatformName(platIn.value, platName) ? sub.planName : null);
      if(planSel.value !== keepPlan) planSel.value = "";
    }
    checkSeatWarn(sub?sub.id:null);
  });
  /* سعر عدّله المستخدم بإيده بعد اختيار الباقة ما يتسحقش
     باختيار باقة تانية: السعر التلقائي هو اللي جاي من باقة
     (أو فاضي)، وأي كتابة مختلفة عنه تعديل يدوي يثبت */
  var planPriceAuto = null, priceManual = false;
  function findChosenPlan(planId){
    var found = null;
    (state.platforms || []).forEach(function(p){
      if(found || !samePlatformName(p.name, platIn.value)) return;
      (p.plans || []).forEach(function(x){
        if(x.id === planId) found = x;
      });
    });
    return found;
  }
  if(priceIn2){
    var initPlan = planSel && planSel.value
      ? findChosenPlan(planSel.value) : null;
    if(initPlan && num(priceIn2.value) === num(initPlan.price))
      planPriceAuto = String(priceIn2.value);
    else if(String(priceIn2.value).trim())
      priceManual = true;
    priceIn2.addEventListener("input", function(){
      priceManual = String(priceIn2.value).trim() !== "" &&
        String(priceIn2.value) !== planPriceAuto;
      if(!String(priceIn2.value).trim()) priceManual = false;
      syncPaidMark();
    });
  }
  if(planSel) planSel.addEventListener("change", function(){
    if(!planSel.value) return;
    var pn = findChosenPlan(planSel.value);
    if(!pn) return;
    /* الانتهاء يمشي مع مدة الباقة من تاريخ البداية */
    var startEl = $("#sbStart"), endEl = $("#sbEnd");
    if(startEl && endEl && validDateStr(startEl.value)){
      endEl.value = pn.durUnit === "days"
        ? addDays(startEl.value,
            Math.max(1, Math.round(num(pn.durValue))))
        : Math.round(num(pn.durValue)) === num(pn.durValue)
          ? addMonths(startEl.value,
              Math.max(1, Math.round(num(pn.durValue))))
          : addDays(startEl.value,
              Math.max(1, Math.round(num(pn.durValue) * 30)));
      checkSeatWarn(sub?sub.id:null);
    }
    if(priceIn2 && !priceManual){
      priceIn2.value = num(pn.price) > 0 ? pn.price : "";
      planPriceAuto = String(priceIn2.value);
      syncPaidMark();
    }
  });
  accSel.addEventListener("change", function(){ checkSeatWarn(sub?sub.id:null); });
  var startIn2 = $("#sbStart"), endIn2 = $("#sbEnd");
  if(startIn2) startIn2.addEventListener("change", function(){ checkSeatWarn(sub?sub.id:null); });
  if(endIn2) endIn2.addEventListener("change", function(){ checkSeatWarn(sub?sub.id:null); });
  checkSeatWarn(sub?sub.id:null);
}
/* تسجيل دفع على اشتراك عليه باقي: نفس شكل تسجيل دفع البيع
   اليدوي، والمبلغ متعبّي بالباقي كله ويقدر يقلّله لدفعة جزئية */
function subPaymentForm(sub){
  if(!sub) return;
  if(String(sub.status || "") === "cancelled"){
    toast("الاشتراك ده ملغي، الباقي مش مستحق");
    return;
  }
  /* التقريب لخانتين: الباقي الخام كان بيبان في الخانة
     30.349999999999994 من جمع كسور */
  var owed = Math.round(
    Math.max(0, num(sub.price) - num(sub.paid)) * 100) / 100;
  if(owed <= 0.005){
    toast("الاشتراك ده مدفوع بالكامل");
    return;
  }
  var cust = findCustomer(sub.customerId);
  openModal("تسجيل دفع",
    '<p class="meta">' + esc(subPlatformName(sub)) +
      (cust ? " — " + esc(cust.name) : "") +
      " • الباقي " + esc(money(owed)) + "</p>" +
    '<form data-form="sub-payment" data-id="' + esc(sub.id) + '">' +
      '<div class="field"><label for="spSubAmount">المبلغ المدفوع</label>' +
        '<input id="spSubAmount" name="amount" type="text" inputmode="decimal" required value="' + esc(owed) + '"></div>' +
      '<button class="btn btn-primary btn-big" type="submit">سجّل الدفع</button>' +
    "</form>");
}
function checkSeatWarn(editingId){
  var warn = $("#seatWarn"), accSel = $("#sbAccount");
  if(!warn || !accSel) return;
  warn.innerHTML = "";
  if(!accSel.value) return;
  var acc = findAccount(accSel.value);
  if(!acc) return;
  var msgs = [];
  var startIn = $("#sbStart"), endIn = $("#sbEnd");
  var seatPeak = acc.seats
    ? accountSeatPeak(acc.id, editingId,
        startIn && startIn.value ? startIn.value : todayStr(),
        endIn && endIn.value ? endIn.value : todayStr())
    : 0;
  if(acc.seats && seatPeak >= acc.seats)
    msgs.push("⚠️ الحساب ده ممتلئ في فترة الاشتراك ("+seatPeak+" من "+
      acc.seats+"). لو متأكد إن فيه مكان، كمّل عادي.");
  if(endIn && validDateStr(acc.end) && validDateStr(endIn.value) &&
     acc.end < endIn.value)
    msgs.push("⚠️ الحساب الرئيسي «"+esc(acc.name)+"» بيخلص يوم "+
      esc(fmtDate(acc.end))+"، قبل ما الاشتراك ده يخلص يوم "+
      esc(fmtDate(endIn.value))+" — جدّد الحساب أو قصّر الاشتراك.");
  warn.innerHTML = msgs.map(function(m){
    return '<div class="warn-box">'+m+"</div>";
  }).join("");
}
/* المدفوع عند التجديد: كلي أو جزئي أو صفر، بس مش سالب ومش أكبر
   من الإجمالي المستحق (سعر التجديد + الباقي القديم − رصيد
   الدفع الزيادة المرحّل، فالمستحق مينفعش يبقى سالب). */
function validateRenewPaid(raw, totalDue){
  var text = String(raw == null ? "" : raw).trim();
  if(!text) return { ok:false, error:"اكتب المدفوع، حتى لو صفر" };
  /* نفس حارس باقي خانات الفلوس: «1_500» و«abc150» و«150 جنيه»
     ما تتقراش أول رقم وتتسجل بصمت، والأرقام العريضة تتقبل
     زي باقي الخانات بالظبط */
  if(typeof moneyTooBig === "function" && moneyTooBig(text))
    return { ok:false, error:"المدفوع كبير قوي، راجعه" };
  if(typeof moneyTextOk === "function" && !moneyTextOk(text))
    return { ok:false, error:"المدفوع لازم يكون رقم" };
  var paid = num(text);
  var due = Math.max(0, num(totalDue));
  if(paid < 0) return { ok:false, error:"المدفوع مينفعش يكون سالب" };
  if(paid > due + 0.001)
    return { ok:false, error:"المدفوع أكبر من الإجمالي المستحق (" +
      money(due) + ")، راجعه" };
  return { ok:true, paid:Math.min(paid, due) };
}
/* سعر الفترة الحالية: من آخر فترة في السجل، مش sub.price:
   بعد تجديد عليه باقي sub.price بقت سعر الفترة + الدين
   المرحّل، فاستخدامها سعراً للتجديد اللي بعده بيحسب الدين
   مرتين. من غير سجل فترات، sub.price هو سعر الفترة نفسه */
function subPeriodPrice(sub){
  var price = num(sub && sub.price);
  var hist = (sub && sub.history) || [];
  for(var i = hist.length - 1; i >= 0; i--){
    if(String(hist[i].type || "").trim() !== "دفع"){
      price = num(hist[i].price);
      break;
    }
  }
  return Math.max(0, price);
}
/* نهاية تجديد بعدد شهور: التمديد من نهاية الاشتراك الحالي
   لو لسه شغال، ومن النهاردة لو منتهي، وبنفس يوم البداية
   المثبّت بتاع نموذج التجديد */
function renewalEndForMonths(sub, months){
  var today = todayStr();
  /* منتهي وبيتجدد من النهاردة: شهور كاملة من النهاردة، مش
     مثبّت على يوم بداية قديم يقصّر الشهر المدفوع (تجديد شهر
     يوم 20 بيوم تثبيت 5 كان بيخلص بعد 16 يوم بس). الشغال
     وبيتمدّد من نهايته يفضل مثبّت على يوم بدايته زي ما كان */
  /* يوم الانتهاء نفسه الاشتراك لسه شغال («هيخلص النهاردة»)،
     فالتجديد يمتد من نهايته بيوم التثبيت، مش من النهاردة
     فيضيع يوم التثبيت (31 ← 28) وينقص العميل أيام */
  if(!(sub.end >= today))
    return addMonths(today, Math.round(num(months)));
  return addMonthsAnchored(sub.end, Math.round(num(months)),
    subAnchorDay(sub));
}
/* قلب التجديد نفسه، مشترك بين نموذج التجديد اليدوي وتأكيد
   طلب تجديد العميل: نفس التمديد والمالية والدين من غير عدّ
   مزدوج. التحذيرات (حساب موقوف/ممتلئ/بيخلص) مسؤولية اللي
   بينادي، وهنا الحسابات والتسجيل بس. المدفوع نقدي صريح:
   رصيد الدفع الزيادة المرحّل بيخصم من المستحق ويفضل مرحّل
   لو زاد عن سعر التجديد، وسجل الحركة بياخد النقدي بس عشان
   الرصيد اتسجل دخلاً في فترته الأصلية */
function applyRenewal(rs, rEnd, rPrice, rPaidAmount, paymentId){
  if(!rs) return { ok:false, error:"الاشتراك مش موجود" };
  if(String(rs.status || "") === "cancelled")
    return { ok:false,
      error:"الاشتراك ده ملغي" };
  rPrice = num(rPrice); rPaidAmount = num(rPaidAmount);
  if(!validDateStr(rEnd) || rEnd <= todayStr() || rEnd <= rs.end)
    return { ok:false, error:"التجديد لازم يخلص بعد " +
      fmtDate(rs.end) + " وبعد النهاردة، راجع التاريخ" };
  /* نهاية عبثية (سنة مكتوبة غلط): التجديد أقصاه 10 سنين من
     النهاردة، ويترفض بنفس طريق الخطأ بدل ما يتسجل */
  if(rEnd > addMonths(todayStr(), 120))
    return { ok:false,
      error:"تاريخ الانتهاء بعيد قوي، راجعه" };
  if(rPrice < 0) return { ok:false, error:"السعر مينفعش يكون سالب" };
  if(rPaidAmount < 0)
    return { ok:false, error:"المدفوع مينفعش يكون سالب" };
  var prevOwed = Math.max(0, num(rs.price) - num(rs.paid));
  var prevCredit = Math.max(0, num(rs.paid) - num(rs.price));
  /* المدفوع النقدي مش أكبر من سعر التجديد + الباقي القديم.
     الرصيد المرحّل ما يتخصمش هنا: تأكيد طلب تجديد العميل
     بيمرّر سعر التجديد كامل نقداً، ورفضه أو قصّه كان هيكسر
     التأكيد أو يضيّع نقدي اتدفع فعلاً والرصيد يفضل مرحّل.
     النموذج اليدوي أشد (بيخصم الرصيد) في validateRenewPaid */
  var renewDue = Math.max(0, rPrice + prevOwed);
  if(rPaidAmount > renewDue + 0.001)
    return { ok:false, error:"المدفوع أكبر من الإجمالي المستحق (" +
      money(renewDue) + ")، راجعه" };
  var renewBase = rs.end > todayStr() ? rs.end : todayStr();
  var renewFromToday = !(rs.end >= todayStr());
  var renewDur = inferDuration(renewBase, rEnd);
  /* تجديد شهري مثبّت على يوم البداية (31 يناير ← 28 فبراير ←
     31 مارس): نهاية النموذج شهر مثبّت مش 31 يوم، فتتخزن شهر
     عشان النموذج الجاي يعرض 30 أبريل مش 1 مايو */
  if(rs.durUnit === "months" &&
     typeof addMonthsAnchored === "function"){
    /* تجديد من النهاردة بعد انتهاء: التثبيت الجديد يوم
       النهاردة، مش يوم البداية القديم */
    var renewAnchor = renewFromToday
      ? parseDate(todayStr()).getDate()
      : subAnchorDay(rs);
    if(renewAnchor)
      for(var rk = 1; rk <= 1200; rk++)
        if(addMonthsAnchored(renewBase, rk, renewAnchor) === rEnd){
          renewDur = { durValue:rk, durUnit:"months" };
          break;
        }
  }
  /* اشتراك قديم من غير سجل فترات (أو دفعات بس): المالية
     كانت بتحسبه فترة واحدة من بدايته، والتجديد لوحده كان
     بيخلي الفترة الأصلية تختفي من شهرها. الفترة تتكتب
     صراحة بنفس أرقامها قبل التجديد، والمدفوع ناقص دفعات
     السجل عشان ما يتحسبش مرتين */
  var renewHasPeriod = (rs.history || []).some(function(h){
    return String(h.type || "").trim() !== "دفع";
  });
  /* من غير بداية صالحة برضه تتكتب بتاريخ فاضي زي تسجيل
     الدفع: اشتراك قديم بلا بداية كان بيضيّع مبيعات فترته
     الأولى ومدفوعها من المالية بعد التجديد */
  if(!renewHasPeriod){
    var renewHistPaid = (rs.history || []).reduce(function(t, h){
      return t + Math.max(0, num(h.paid));
    }, 0);
    if(!Array.isArray(rs.history)) rs.history = [];
    rs.history.push({ type:"إنشاء",
      date:validDateStr(rs.start) ? rs.start : "",
      price:Math.max(0, num(rs.price)),
      cost:(typeof financeSubCost === "function")
        ? financeSubCost(rs) : Math.max(0, num(rs.cost)),
      paid:Math.max(0, num(rs.paid) - renewHistPaid),
      accountId:rs.accountId || null,
      accountCost:null, accountCostSet:false,
      platformName:subPlatformName(rs) });
  }
  var renewPlan = null;
  var renewPlat = findPlatform(rs.platformId);
  if(renewPlat) (renewPlat.plans || []).forEach(function(pl){
    if(pl.id === rs.planId) renewPlan = pl;
  });
  if(renewPlan) rs.cost = num(renewPlan.cost);
  rs.end = rEnd;
  rs.durValue = renewDur.durValue; rs.durUnit = renewDur.durUnit;
  rs.price = rPrice + prevOwed;
  rs.paid = rPaidAmount + prevCredit;
  rs.status = "active";
  if(!rs.history) rs.history = [];
  if(renewFromToday)
    rs.anchorDay = parseDate(todayStr()).getDate();
  else if(!num(rs.anchorDay))
    rs.anchorDay = subAnchorDay({ start:rs.start, end:renewBase }) ||
      null;
  var renewAcc = rs.accountId ? findAccount(rs.accountId) : null;
  /* حساب رئيسي اتحذف والاشتراك لسه مربوط بيه: التجديد كان
     بيفك الربط في سجل الفترة الجديدة ويمسح لقطة تكلفة الحساب
     فتكلفة الفترة تختفي من المالية. الربط يفضل زي ما هو
     واللقطة تتاخد من آخر فترة على نفس الحساب، زي التعديل */
  var renewSnap = accountCostSnapshot(renewAcc);
  if(!renewAcc && rs.accountId){
    for(var rhi = rs.history.length - 1; rhi >= 0; rhi--){
      var rh = rs.history[rhi];
      if(rh && rh.accountId === rs.accountId &&
         rh.accountCost != null){
        renewSnap = { cost:num(rh.accountCost),
          set:!!rh.accountCostSet };
        break;
      }
    }
  }
  /* تاريخ الفترة بداية فترتها (نهاية الاشتراك لو التجديد
     مبكر)، وتاريخ القبض النهاردة في payLog: المالية
     استحقاقية، ففترة الشهر الجاي ما تظهرش في مالية النهاردة */
  /* نهاية الفترة تتسجل معاها: دمج المزامنة بيعرف منها إن
     النسخة دي عدّت التجديد فعلاً، فتقصير النهاية بعده ما
     يرجعش لنهاية التجديد لما يقابل نسخة قديمة */
  rs.history.push({ type:"تجديد", date:renewBase, end:rEnd,
    price:rPrice,
    cost:num(rs.cost),
    platformName: subPlatformName(rs),
    accountId: renewAcc ? renewAcc.id : (rs.accountId || null),
    accountCost: renewSnap.cost,
    accountCostSet: renewSnap.set,
    paid:rPaidAmount,
    /* معرّف حتمي لنفس التجديد: تأكيد نفس الطلب أو نفس
       التجديد اليدوي من جهازين قبل المزامنة ما يتحسبش
       قبضين عند الدمج. طلب العميل بيمرّر معرّف طلبه،
       واليدوي بيشتق من الاشتراك والفترة والمبلغ واليوم */
    payLog:rPaidAmount > 0 ? [{ id:paymentId ||
      ("renewal:" + rs.id + ":" + renewBase + ":" + rEnd +
       ":" + rPrice + ":" + rPaidAmount + ":" + todayStr()),
      date:todayStr(), amount:rPaidAmount }] : [] });
  if(rs.customerId && typeof openCustomers !== "undefined")
    openCustomers[rs.customerId] = true;
  return { ok:true, end:rs.end, price:rPrice, paid:rPaidAmount };
}
function renewForm(sub){
  if(String(sub.status || "") === "cancelled"){
    toast("الاشتراك ده ملغي");
    return;
  }
  var months = 1, fracDays = 0;
  if(sub.durUnit === "months" && num(sub.durValue) > 0){
    if(Math.floor(num(sub.durValue)) === num(sub.durValue))
      months = num(sub.durValue);
    else
      /* مدة كسرية (نص شهر): الافتراضي طول فترتها الفعلية
         بالأيام، مش شهر كامل مقرب بسعر النص، وأحمد يقدر
         يعدّل التاريخ في النموذج زي ما هو */
      fracDays = (validDateStr(sub.start) &&
          validDateStr(sub.end) &&
          diffDays(sub.start, sub.end) > 0)
        ? diffDays(sub.start, sub.end)
        : Math.max(1, Math.round(num(sub.durValue) * 30));
  }
  var base = sub.end > todayStr() ? sub.end : todayStr();
  var newEnd = sub.durUnit === "days" && num(sub.durValue) > 0
    ? addDays(base, Math.round(num(sub.durValue)))
    : fracDays ? addDays(base, fracDays)
    : renewalEndForMonths(sub, months);
  var cust = findCustomer(sub.customerId);
  var renewAcc0 = sub.accountId ? findAccount(sub.accountId) : null;
  /* اشتراك منتهي تجديده بياخد مكان من جديد: لو الحساب ممتلئ
     بغيره، التحذير يظهر هنا وعند الحفظ أول ضغطة، زي الاشتراك
     الجديد. الشغال أصلاً مكانه محجوز فمفيش تحذير زيادة */
  var renewSeatPeak = renewAcc0 && renewAcc0.seats
    ? accountSeatPeak(renewAcc0.id, sub.id, base, newEnd) : 0;
  var renewFullWarn = renewAcc0 && renewAcc0.seats &&
    renewSeatPeak >= renewAcc0.seats
    ? '<div class="warn-box">⚠️ الحساب الرئيسي «' + esc(renewAcc0.name) +
      '» ممتلئ في فترة التجديد (' + renewSeatPeak + ' من ' +
      renewAcc0.seats +
      ') — الحساب ممتلئ، انقل الاشتراك أو وسّع الحساب.</div>'
    : "";
  var renewWarn = renewFullWarn + (renewAcc0 && renewAcc0.status === "paused"
    ? '<div class="warn-box">⚠️ الحساب الرئيسي «' + esc(renewAcc0.name) +
      '» موقوف دلوقتي، شغّله أو انقل الاشتراك.</div>'
    : (renewAcc0 && validDateStr(renewAcc0.end) && renewAcc0.end < todayStr()
      ? '<div class="warn-box">⚠️ الحساب الرئيسي «' + esc(renewAcc0.name) +
        '» خلص يوم ' + esc(fmtDate(renewAcc0.end)) +
        ' — جدّد الحساب أو انقل الاشتراك.</div>'
      : (renewAcc0 && validDateStr(renewAcc0.end) && renewAcc0.end < newEnd
        ? '<div class="warn-box">⚠️ الحساب الرئيسي «' + esc(renewAcc0.name) +
          '» بيخلص يوم ' + esc(fmtDate(renewAcc0.end)) +
          '، قبل ما التجديد ده يخلص يوم ' + esc(fmtDate(newEnd)) +
          ' — جدّد الحساب نفسه أو قصّر التجديد.</div>' : "")));
  var prevOwed = Math.max(0, num(sub.price) - num(sub.paid));
  /* دفع زيادة عن السعر (سعر اتخفّض بعد الدفع مثلاً) رصيد
     للعميل يخصم من مستحق التجديد، مش بيضيع */
  var prevCredit = Math.max(0, num(sub.paid) - num(sub.price));
  var renewDefaultPrice = subPeriodPrice(sub);
  var totalDue = Math.round(Math.max(0,
    renewDefaultPrice + prevOwed - prevCredit) * 100) / 100;
  function renewDueNote(total){
    return "الإجمالي المستحق: " + money(total) +
      (prevOwed > 0 ? " (السعر + باقي قديم " + money(prevOwed) + ")"
        : prevCredit > 0
          ? " (السعر − رصيد دفع زيادة " + money(prevCredit) + ")"
          : "") + ".";
  }
  openModal("تجديد اشتراك " +
    (cust ? cust.name : (sub.customerName || "")),
  '<form data-form="renew" data-id="'+esc(sub.id)+'">'+
    '<p style="margin-top:0">'+esc(subPlatformName(sub))+" — كان هيخلص "+esc(fmtDate(sub.end))+"</p>"+
    renewWarn+
    '<div class="field"><label for="rnEnd">تاريخ الانتهاء الجديد</label>'+
    '<input id="rnEnd" name="end" type="date" required value="'+esc(newEnd)+'"></div>'+
    '<div class="field"><label for="rnPrice">السعر ('+esc((state.settings.currency)||"جنيه")+')</label>'+
    '<input id="rnPrice" name="price" type="text" inputmode="decimal" required value="'+esc(Math.round(renewDefaultPrice*100)/100)+'"></div>'+
    '<div class="field"><label for="rnPaid">مدفوع ('+esc((state.settings.currency)||"جنيه")+')</label>'+
    '<input id="rnPaid" name="paidAmount" type="text" inputmode="decimal" required value="'+esc(totalDue)+'">'+
    '<p class="meta" id="rnDue" style="margin:6px 0 0">'+esc(renewDueNote(totalDue))+
      "</p></div>"+
    '<button class="btn btn-primary btn-big" type="submit">جدّد</button>'+
  "</form>");
  var priceIn = $("#rnPrice"), paidIn = $("#rnPaid"), dueEl = $("#rnDue");
  if(priceIn && paidIn && dueEl){
    var lastTotal = totalDue;
    priceIn.addEventListener("input", function(){
      var newTotal = Math.round(Math.max(0,
        Math.max(0, num(priceIn.value)) + prevOwed -
        prevCredit) * 100) / 100;
      /* لو كان ناوي يدفع كله، المدفوع بيتحرك مع الإجمالي الجديد.
         ولو كاتب مبلغ جزئي بنفسه مبيتلمسش. */
      if(Math.abs(num(paidIn.value) - lastTotal) < 0.001)
        paidIn.value = newTotal;
      lastTotal = newTotal;
      dueEl.textContent = renewDueNote(newTotal);
    });
  }
}

/* ---------- نسخة احتياطية ---------- */
var backupSavePending = false;
var backupExportBusy = false;
var backupPrevAt = "";
var backupExportGen = 0;
function cancelPendingBackupForImport(){
  if(backupSavePending || backupExportBusy){
    window.__sdBackupCancelled = true;
    backupExportGen++;
  }
  backupSavePending = false;
  backupExportBusy = false;
  clearBackupStored();
}
function clearBackupStored(){
  backupPrevAt = "";
  try{
    localStorage.removeItem("socialdeals-backup-prev");
    localStorage.removeItem("socialdeals-backup-result");
  }catch(e){}
}
window.__sdFileSaved = function(status, kind){
  if(typeof fileSavePendingKind !== "undefined")
    fileSavePendingKind = "";
  /* رد حفظ تقويم (ICS) ما يلمسش تاريخ النسخة الاحتياطية */
  if(kind === "ics"){
    if(status === "saved") toast("نزل الملف ✅");
    else if(status === "cancelled") toast("ما اتحفظش الملف");
    else if(status === "failed") toast("تعذّر حفظ الملف");
    return;
  }
  /* قفل يدوي ألغى التصدير: رد أندرويد المتأخر ما يكملوش،
     ونتيجة الإلغاء المحفوظة ترجّع تاريخ آخر نسخة عند الدخول */
  if(window.__sdBackupCancelled){
    backupSavePending = false;
    backupExportBusy = false;
    return;
  }
  var wasPending = backupSavePending;
  backupSavePending = false;
  /* أي رد من أندرويد (حفظ/إلغاء/فشل) بيحرر حارس التصدير،
     حتى لو التطبيق اتقفل في النص والرد وصل بعده */
  backupExportBusy = false;
  var storedPrev = null;
  try{ storedPrev = localStorage.getItem("socialdeals-backup-prev"); }
  catch(e){}
  /* رد وهمي (إلغاء من غير حفظ شغال ولا نسخة سابقة محفوظة):
     يتجاهل خالص، ما يرجّعش تاريخ ولا يطلع رسالة */
  if(!wasPending && storedPrev == null){
    backupPrevAt = "";
    return;
  }
  var prev = storedPrev != null ? storedPrev : backupPrevAt;
  if(!state || !state.settings){
    /* الرد وصل والتطبيق مقفول: النتيجة والتاريخ اللي قبلها
       يفضلوا محفوظين ويتنفذوا عند الدخول، بدل ما يضيعوا
       وتاريخ النهاردة يفضل مختوم على نسخة ما اتحفظتش */
    try{
      localStorage.setItem("socialdeals-backup-prev", prev || "");
      localStorage.setItem("socialdeals-backup-result",
        String(status || ""));
    }catch(e){}
    backupPrevAt = prev || "";
    return;
  }
  if(status !== "saved" && status !== "cancelled" &&
     status !== "failed"){
    backupPrevAt = "";
    return;
  }
  clearBackupStored();
  if(status === "saved"){
    state.settings.lastBackupAt = todayStr();
    state.settings.backupDismissedOn = "";
    saveAndRender("نزلت النسخة ✅");
  }else{
    /* الإلغاء/الفشل يرجّع تاريخ آخر نسخة للي كان، فالتذكير
       ما يقفش على نسخة مش موجودة */
    state.settings.lastBackupAt =
      typeof validDateStr === "function" ? validDateStr(prev) : "";
    saveAndRender(status === "cancelled"
      ? "ما اتحفظتش النسخة" : "تعذّر حفظ النسخة");
  }
};
/* تنفيذ رد حفظ وصل والتطبيق مقفول، عند الدخول قبل أول رسم:
   إلغاء/فشل يرجّع تاريخ آخر نسخة المحفوظ قبل التصدير، وحفظ
   ناجح يسيب التاريخ المختوم زي ما هو. من غير نتيجة محفوظة
   (تصدير لسه شغال مثلاً) ما يلمسش حاجة */
function applyBackupResultOnEnter(){
  window.__sdBackupCancelled = false;
  if(!state || !state.settings) return;
  var result = null, prev = null;
  try{
    result = localStorage.getItem("socialdeals-backup-result");
    prev = localStorage.getItem("socialdeals-backup-prev");
  }catch(e){}
  if(result == null) return;
  clearBackupStored();
  backupSavePending = false;
  backupExportBusy = false;
  /* نتيجة تالفة في التخزين ما تتكتبش في البيانات */
  if(result !== "saved" && result !== "cancelled" &&
     result !== "failed") return;
  if(result === "saved") return;
  state.settings.lastBackupAt =
    typeof validDateStr === "function" ? validDateStr(prev) : "";
  persist().catch(function(){});
  toast(result === "cancelled"
    ? "ما اتحفظتش النسخة" : "تعذّر حفظ النسخة");
}
function exportBackup(confirmedBig){
  if(!state || !state.settings) return;
  /* نسخة أكبر من حد الاستيراد (64MB) مش هتتستورد تاني:
     يتعرف قبل ما يعتمد عليها */
  if(!confirmedBig && vaultRecord &&
     String(vaultRecord.data || "").length >
       64 * 1024 * 1024 - 8192){
    openConfirm("النسخة كبيرة قوي",
      "النسخة دي أكبر من حد الاستيراد، " +
      "مش هينفع تستوردها تاني. كمّل التصدير برضه؟", "كمّل",
      function(){ exportBackup(true); });
    return;
  }
  /* ضغطة تانية أثناء الحفظ كانت بتكتب تاريخ النهاردة فوق
     تاريخ النسخة اللي قبلها، فالإلغاء بعدها يرجّع النهاردة
     والتذكير يقف على نسخة مش موجودة: تصدير واحد بس لحد ما
     الحفظ يخلص أو يتلغي أو يفشل */
  if(backupExportBusy || backupSavePending ||
     (typeof fileSavePendingKind !== "undefined" &&
      fileSavePendingKind)){
    toast("فيه ملف بيتحفظ، استنى");
    return;
  }
  backupExportBusy = true;
  var exportGen = ++backupExportGen;
  window.__sdBackupCancelled = false;
  var exportState = state;
  backupPrevAt = state.settings.lastBackupAt || "";
  try{
    localStorage.setItem("socialdeals-backup-prev", backupPrevAt);
  }catch(e){}
  /* التاريخ يتختم قبل التصدير عشان الملف نفسه شايل تاريخ
     النهاردة، لكنه بيترجع لو الحفظ اتلغى أو فشل، ورسالة
     النجاح ما بتظهرش غير بعد تأكيد الكتابة على أندرويد */
  state.settings.lastBackupAt = todayStr();
  state.settings.backupDismissedOn = "";
  persist().then(function(){
    /* اتقفل يدوياً والحفظ شغال: الملف ما ينزلش بعد القفل،
       ونتيجة الإلغاء المحفوظة ترجّع التاريخ عند الدخول */
    if(window.__sdBackupCancelled || state !== exportState){
      backupSavePending = false;
      backupExportBusy = false;
      return;
    }
    var payload = { app:"SocialDeals", type:"encrypted-backup", version:1,
      exportedAt:new Date().toISOString(), vault:vaultRecord };
    var androidSave = false;
    try{
      androidSave = !!(window.AndroidBridge &&
        typeof AndroidBridge.saveFile === "function");
    }catch(e){}
    backupSavePending = androidSave;
    var downloadStarted = downloadFile(
      JSON.stringify(payload, null, 2),
      "kyvara-backup-" + todayStr() + ".json",
      "application/json");
    if(!downloadStarted){
      backupSavePending = false;
      backupExportBusy = false;
      if(state && state.settings){
        state.settings.lastBackupAt = backupPrevAt;
        persist().catch(function(){});
      }
      clearBackupStored();
      return;
    }
    if(androidSave){
      /* الحارس يفضل مقفول لحد ما أندرويد يرد في __sdFileSaved
         بحفظ أو إلغاء أو فشل. ولو الرد ما وصلش خالص (جسر
         الحفظ وقع قبل ما ينده) مؤقّت أمان بيعتبره فشل
         ويرجّع تاريخ آخر نسخة بدل ما التصدير يعلّق للأبد
         والتاريخ يفضل مختوم على نسخة مش موجودة */
      setTimeout(function(){
        if(exportGen === backupExportGen && backupSavePending &&
           !window.__sdBackupCancelled)
          window.__sdFileSaved("failed");
      }, 5 * 60 * 1000);
      toast("اختار مكان الحفظ");
    }else{
      backupExportBusy = false;
      clearBackupStored();
      saveAndRender("نزلت النسخة ✅");
    }
  }).catch(function(){
    backupSavePending = false;
    backupExportBusy = false;
    /* مقفول: نتيجة الإلغاء المحفوظة تفضل عشان التاريخ يرجع
       عند الدخول، وما تتمسحش هنا */
    if(window.__sdBackupCancelled || state !== exportState)
      return;
    if(state && state.settings){
      state.settings.lastBackupAt = backupPrevAt;
      /* التاريخ المختوم اتكتب على الجهاز قبل ما التنزيل
         يوقع: الرجوع لازم يتكتب هو كمان، وإلا القرص يفضل
         شايل النهاردة على نسخة ما نزلتش */
      persist().catch(function(){});
    }
    clearBackupStored();
    toast("معرفتش أعمل النسخة، حاول تاني");
  });
}
/* فحص ملف النسخة قبل أي حاجة: الشكل والنسخة والسجل المشفر.
   ده فحص منطقي بس؛ التأكيد الحقيقي إنها سليمة بييجي من تجربة
   فك تشفيرها بكلمة مرورها قبل ما نبدّل البيانات الحالية. */
function parseBackupFile(text){
  var parsed;
  /* ملف اتحفظ من محرر ويندوز أوله BOM: تتجرد قبل القراءة،
     وإلا نسخة سليمة تترفض كأنها تالفة */
  try{ parsed = JSON.parse(String(text).replace(/^\uFEFF/, "")); }
  catch(e){
    return { ok:false, error:"الملف ده مش نسخة احتياطية سليمة" };
  }
  if(!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    return { ok:false, error:"الملف ده مش نسخة احتياطية سليمة" };
  if((parsed.app && parsed.app !== "SocialDeals" && parsed.app !== ["Sub","Manager"].join("")) ||
     (parsed.type && parsed.type !== "encrypted-backup") ||
     (parsed.version != null && parsed.version !== 1))
    return { ok:false, error:"الملف ده مش نسخة احتياطية" };
  var raw = parsed.vault ? parsed.vault : parsed;
  if(!validateVaultRecord(raw))
    return { ok:false, error:"الملف ده مش نسخة احتياطية سليمة" };
  /* الحقول المعروفة بس: حقل غريب ضخم في ملف تالف ما
     يدخلش سجل الخزنة ويتقل كل حفظ بعد الاستيراد */
  var v = {};
  ["v","kdf","iterations","salt","wrappedKey","iv","data"].forEach(
    function(k){
      if(raw[k] !== undefined) v[k] = raw[k];
    });
  /* تاريخا إنشاء/تحديث الخزنة نص قصير بس: قيمة ضخمة أو
     مش نص من ملف تالف ما تدخلش السجل وتتخزن مع كل حفظ */
  ["createdAt","updatedAt"].forEach(function(k){
    if(typeof raw[k] === "string" && raw[k].length <= 40)
      v[k] = raw[k];
  });
  return { ok:true, vault:v, exportedAt:String(parsed.exportedAt || "") };
}
var pendingImport = null, importBusy = false, importSafetyTimer = null;
var importReading = false;
function endImportPick(){
  if(importSafetyTimer){ clearTimeout(importSafetyTimer); importSafetyTimer = null; }
  setImporting(false);
}
function startImport(){
  if(importBusy || pendingImport || importReading){
    toast("فيه استيراد شغال");
    return;
  }
  setImporting(true);
  var input = $("#importFile");
  input.value = "";
  input.click();
  /* لو المنتقي اتلغى، علم الاستيراد لازم يرجع false عشان القفل
     التلقائي يشتغل؛ ولو حدث الرجوع ضاع، مؤقّت أمان بيصفّره */
  setTimeout(function(){
    window.addEventListener("focus", function onFocus(){
      window.removeEventListener("focus", onFocus);
      setTimeout(function(){ if(!input.files.length) endImportPick(); }, 600);
    });
  }, 300);
  if(importSafetyTimer) clearTimeout(importSafetyTimer);
  importSafetyTimer = setTimeout(endImportPick, 10 * 60 * 1000);
}
function openImportPassword(){
  openModal("كلمة مرور النسخة",
    '<form data-form="import-password">' +
      '<div class="field"><label for="importPw">كلمة مرور النسخة</label>' +
      '<input id="importPw" name="password" type="text" dir="ltr" ' +
        'autocapitalize="off" autocorrect="off" spellcheck="false" ' +
        'autocomplete="current-password" required></div>' +
      '<div id="importError" role="alert"></div>' +
      '<button class="btn btn-primary btn-big" type="submit">اتأكد واستورد</button>' +
    "</form>" +
    '<button class="btn btn-block" type="button" data-action="cancel-import" ' +
      'style="margin-top:12px">إلغاء</button>');
}
$("#importFile").addEventListener("change", function(){
  var file = this.files && this.files[0];
  endImportPick();
  if(!file) return;
  /* ملف أول لسه بيقرا: اختيار تاني ما يبدّلش التأكيد */
  if(importReading){ toast("فيه استيراد شغال"); return; }
  if(file.size > 64 * 1024 * 1024){
    toast("الملف ده مش نسخة احتياطية");
    return;
  }
  importReading = true;
  var reader = new FileReader();
  reader.onload = function(){
    importReading = false;
    /* نسخة اتحفظت UTF-16 من محرر ويندوز تتقرا زي ما هي */
    var text = "";
    try{
      var bytes = new Uint8Array(reader.result);
      var enc = "utf-8";
      if(bytes.length > 1 && bytes[0] === 0xFF && bytes[1] === 0xFE)
        enc = "utf-16le";
      else if(bytes.length > 1 && bytes[0] === 0xFE &&
              bytes[1] === 0xFF) enc = "utf-16be";
      text = new TextDecoder(enc).decode(bytes);
    }catch(e){ text = ""; }
    var checked = parseBackupFile(text);
    if(!checked.ok){ toast(checked.error); return; }
    /* تاريخ التصدير بالتوقيت المحلي، مش تاريخ UTC */
    var expDate = checked.exportedAt
      ? new Date(checked.exportedAt) : null;
    var when = expDate && isFinite(expDate.getTime())
      ? " تاريخها " + fmtDate(dateStr(expDate)) + "." : "";
    openConfirm("استيراد نسخة احتياطية",
      "بيانات الجهاز هتتبدل بالنسخة دي." +
        when + " الدخول بعدها بكلمة مرور النسخة دي" +
        " متأكد؟",
      "كمّل",
      function(){
        pendingImport = { vault:checked.vault };
        openImportPassword();
      });
  };
  reader.onerror = function(){
    importReading = false;
    toast("معرفتش أقرا الملف، حاول تاني");
  };
  /* إلغاء القراءة من النظام: من غير onabort العلم يفضل
     مرفوع والاستيراد يبان شغال للأبد */
  reader.onabort = reader.onerror;
  reader.readAsArrayBuffer(file);
});

/* ---------- الضغطات ---------- */
document.addEventListener("click", function(ev){
  if(ev.target.classList && ev.target.classList.contains("modal-back")){
    if(typeof modalTapGuarded === "function" && modalTapGuarded()) return;
    pendingImport = null; closeModal(); return;
  }
  var el = ev.target.closest ? ev.target.closest("[data-action]") : null;
  if(!el) return;
  var action = el.getAttribute("data-action");
  var id = el.getAttribute("data-id");
  switch(action){
    case "nav": closeModal(true); goto(el.getAttribute("data-view")); break;
    case "show-all": {
      listShowAll[id] = true;
      /* قائمة البيع اليدوي في نافذة: «عرض الكل» يعيد فتحها
         كاملة بدل رسم الشاشة وراها والنافذة تفضل مقصوصة */
      if(id === "manualSales" && typeof manualSalesModal === "function")
        manualSalesModal();
      else render();
      break;
    }
    case "lock": lockApp(); break;
    case "toggle-settings-section": toggleSettingsSection(id, el); break;
    case "toggle-change-password": toggleChangePasswordForm(); break;
    case "cancel-change-password": toggleChangePasswordForm(false); break;
    case "close-modal":
      if(typeof modalTapGuarded === "function" && modalTapGuarded()) break;
      pendingImport = null; closeModal(); break;
    case "confirm-ok": {
      if(typeof modalTapGuarded === "function" && modalTapGuarded()) break;
      var cb = confirmCallback;
      /* تأكيد فوق قائمة البيع اليدوي (حذف بيع منها):
         نقفل التأكيد بس ونرجع للقائمة، والحفظ يحدّثها
         مكانها؛ قفل الكل كان بيضيّع القائمة */
      var underTop = modalStack.length
        ? modalStack[modalStack.length - 1].node : null;
      if(underTop && underTop.querySelector &&
         underTop.querySelector('[data-action="pay-sale"],' +
           '[data-action="delete-sale"]'))
        closeModal();
      else closeModal(true);
      if(cb) cb();
      break;
    }
    case "skip-customer-phone": {
      /* زي «رجوع»: ضغطة تانية سريعة وقعت على «تخطي» في
         تنبيه لسه فاتح ما تحفظش العميل من غير رقم بصمت */
      if(typeof modalTapGuarded === "function" && modalTapGuarded()) break;
      /* «تخطي» في تنبيه الرقم: نقفل التنبيه بس ونرجع لنموذج
         العميل اللي تحته بخاناته، ونحفظه من غير رقم */
      closeModal();
      if(typeof _modalOpenedAt !== "undefined") _modalOpenedAt = 0;
      var skipForm = document.querySelector('form[data-form="customer"]');
      if(skipForm){
        skipForm.dataset.skipPhone = "1";
        if(skipForm.requestSubmit) skipForm.requestSubmit();
        else skipForm.dispatchEvent(new Event("submit",
          { bubbles:true, cancelable:true }));
      }
      break;
    }
    case "export-ics": exportIcs(); break;
    case "test-alarm": exportTestAlarm(); break;
    case "export-backup": exportBackup(); break;
    case "dismiss-backup": {
      if(state && state.settings){
        state.settings.backupDismissedOn = todayStr();
        saveAndRender("تمام، هفكرك تاني بكرة");
      }
      break;
    }
    case "import-backup": startImport(); break;
    case "cancel-import":
      /* زي إغلاق النافذة: ضغطة تانية سريعة بعد فتح نافذة
         كلمة مرور النسخة ما تلغيش الاستيراد بصمت */
      if(typeof modalTapGuarded === "function" && modalTapGuarded()) break;
      pendingImport = null; closeModal(); break;
    case "retry-init": initVault(); break;
    case "dur": {
      var startIn = $("#sbStart"), endIn = $("#sbEnd");
      if(startIn && endIn && startIn.value)
        endIn.value = addMonths(startIn.value, parseInt(el.getAttribute("data-months"),10) || 1);
      break;
    }
    case "toggle-platform": togglePlatformPlans(id); break;
    case "toggle-customer": toggleCustomer(id); break;
    case "toggle-sub-actions": openSubActions[id] = !openSubActions[id]; render(); break;
    case "toggle-customer-actions": openCustomerActions[id] = !openCustomerActions[id]; render(); break;
    case "add-plan": planForm(el.getAttribute("data-platform"), null); break;
    case "edit-plan": planForm(el.getAttribute("data-platform"), el.getAttribute("data-id")); break;
    case "add-account": accountForm(null); break;
    case "edit-account": accountForm(findAccount(id)); break;
    case "delete-account": {
      var a = findAccount(id);
      /* التأكيد يقول عدد الاشتراكات الشغالة/الجاية اللي هتتفك
         من الحساب، مش كلام عام يخفي إن فيه عملاء شغالين عليه */
      var aActive = a ? state.subscriptions.filter(function(x){
        return x.accountId === id && subActive(x);
      }).length : 0;
      if(a) openConfirm("حذف الحساب",
        "حساب «"+a.name+"» هيتمسح. " +
        (aActive > 0
          ? "عليه " + aActive + " اشتراك شغال/جاي هيتفك من الحساب. "
          : "") +
        "متأكد؟",
        "احذف",
        function(){
          /* إعادة فحص وقت التنفيذ: الحساب أو عدد الشغالين
             عليه ممكن يتغير والمزامنة شغالة ونافذة التأكيد
             مفتوحة، فالحذف ما يعديش بتحذير قديم */
          var a2 = findAccount(id);
          if(!a2){ toast("الحساب ده مش موجود"); render(); return; }
          var aActive2 = state.subscriptions.filter(function(x){
            return x.accountId === id && subActive(x);
          }).length;
          if(aActive2 !== aActive){
            toast("الحساب اتغير وعليه " + aActive2 +
              " اشتراك شغال دلوقتي، احذف تاني لو متأكد");
            render(); return;
          }
          stampAccountPeriods(a2);
          state.accounts = state.accounts.filter(function(x){ return x.id !== id; });
          state.subscriptions.forEach(function(x){ if(x.accountId === id) x.accountId = null; });
          saveAndRender("اتمسح الحساب");
        });
      break;
    }
    case "add-customer": customerForm(null); break;
    case "edit-customer": customerForm(findCustomer(id)); break;
    case "delete-customer": {
      var c = findCustomer(id);
      /* حارس الحذف يتحسب بنفس الطريقة وقت فتح التأكيد ووقت
         تنفيذه: اشتراك أو دين يوصل بالمزامنة والنافذة مفتوحة
         ما يتمسحش مع العميل من غير ما يبان */
      var custDeleteGuard = function(cust){
        var subs = state.subscriptions.filter(function(x){
          return x.customerId === cust.id; });
        var owed = subs.reduce(function(sum, x){
          return x.status === "cancelled" ? sum
            : sum + Math.max(0, num(x.price) - num(x.paid));
        }, 0);
        /* باقي بيع يدوي على العميل دين زيه زي باقي الاشتراك،
           فحذفه ما يعديش والفلوس لسه عليه (البيع الملغي مش دين) */
        owed += (state.sales || []).reduce(function(sum, x){
          return (String(x.status || "") === "cancelled" ||
            !saleBelongsToCustomer(x, cust)) ? sum
            : sum + Math.max(0, num(x.amount) - num(x.paid));
        }, 0);
        return { subs:subs, active:subs.filter(subActive).length,
          owed:owed };
      };
      var custGuardMsg = function(cust, g){
        /* نفس حد العرض: كسر قرش ما يمنعش الحذف ولا يتقال
           الباقي 0، والباقي الحقيقي بس هو اللي يبان */
        var owedShown = g.owed > 0.005;
        toast(cust.name + ": مسجل " +
          (g.active > 0 ? g.active + " اشتراك شغال" : "") +
          (g.active > 0 && owedShown ? " و" : "") +
          (owedShown ? "الباقي " + money(g.owed) : "") +
          "، سوّي الباقي الأول");
      };
      /* طلبات تجديد معلّقة مدفوعة للعميل: الحذف ما يخفيهاش
         بصمت، التأكيد ينبّه ولقطتها بتتحفظ فتبان في
         «التجديدات» غير صالحة (العميل اتحذف) لحد الرفض */
      var custPendingRenewals = function(custId){
        var live = (typeof portalRenewalsList !== "undefined" &&
          Array.isArray(portalRenewalsList))
          ? portalRenewalsList.filter(function(e){
              return e && e.customerId === custId; }) : [];
        var orphans = (Array.isArray(state.orphanRenewals)
          ? state.orphanRenewals : []).filter(function(e){
            return e && e.customerId === custId &&
              !live.some(function(x){ return x.id === e.id; }); });
        return live.concat(orphans);
      };
      var custCredit = function(cust){
        return state.subscriptions.reduce(function(sum, x){
          return x.customerId === cust.id &&
            String(x.status || "") !== "cancelled"
            ? sum + Math.max(0, num(x.paid) - num(x.price)) : sum;
        }, 0) + (state.sales || []).reduce(function(sum, x){
          return String(x.status || "") !== "cancelled" &&
            saleBelongsToCustomer(x, cust)
            ? sum + Math.max(0, num(x.paid) - num(x.amount)) : sum;
        }, 0);
      };
      var cSubs = [], cPending = [], cCredit = 0, cSubIds = "";
      if(c){
        /* رصيد دفع زيادة هيضيع مع الحذف: يبان في التأكيد
           زي الدين، مش يختفي بصمت */
        cCredit = custCredit(c);
        cPending = custPendingRenewals(c.id);
        var cGuard = custDeleteGuard(c);
        cSubs = cGuard.subs;
        cSubIds = cSubs.map(function(x){ return x.id; })
          .sort().join(",");
        if(cGuard.active > 0 || cGuard.owed > 0.005){
          custGuardMsg(c, cGuard);
          break;
        }
      }
      if(c) openConfirm("حذف العميل",
        "العميل «"+c.name+"» هيتمسح" +
          (cSubs.length ? " واشتراكاته هتتمسح معاه" +
            " وسجل ماليته هيتمسح" : "") +
          (cCredit > 0.005
            ? ". عنده رصيد دفع زيادة " + money(cCredit) +
              " هيضيع مع الحذف"
            : "") +
          (cPending.length
            ? ". عنده " + cPending.length +
              " طلب تجديد معلّق مدفوع هيبان في «التجديدات»" +
              " كطلب غير صالح لحد ما ترفضه"
            : "") +
          ". متأكد؟",
        "احذف",
        function(){
          var c2 = findCustomer(id);
          if(!c2){ toast("العميل ده مش موجود"); render(); return; }
          var g2 = custDeleteGuard(c2);
          if(g2.active > 0 || g2.owed > 0.005){
            custGuardMsg(c2, g2); render(); return;
          }
          /* طلب تجديد معلّق وصل والمزامنة شغالة ونافذة التأكيد
             مفتوحة: ما يتمسحش العميل بتحذير قديم */
          var pending2 = custPendingRenewals(c2.id);
          if(pending2.length !== cPending.length){
            toast("العميل عنده " + pending2.length +
              " طلب تجديد معلّق مدفوع، احذف تاني لو متأكد");
            render(); return;
          }
          /* اشتراك أو رصيد دفع زيادة وصل بالمزامنة ونافذة
             التأكيد مفتوحة: نص التأكيد اللي شافه أحمد ما
             كانش شاملهم، فالحذف يقف ويتعاد من الأول بدل
             ما يمسحهم بصمت */
          var subIds2 = g2.subs.map(function(x){ return x.id; })
            .sort().join(",");
          if(subIds2 !== cSubIds ||
             Math.abs(custCredit(c2) - cCredit) > 0.005){
            toast("العميل اتغير وعنده " + g2.subs.length +
              " اشتراك دلوقتي، احذف تاني لو متأكد");
            render(); return;
          }
          /* لقطة الطلبات المعلّقة قبل الحذف: الطلب نفسه مشفر
             بباسورد العميل فمش هيتفك بعد حذفه، واللقطة هي اللي
             بتخليه باين في «التجديدات» لحد ما أحمد يرفضه */
          if(pending2.length){
            if(!Array.isArray(state.orphanRenewals))
              state.orphanRenewals = [];
            pending2.forEach(function(e){
              var sub0 = state.subscriptions.filter(function(x){
                return x.id === e.sid; })[0];
              var snap = {
                id:e.id, customerId:e.customerId, sid:e.sid,
                name:e.name || c2.name || "",
                phone:e.phone || c2.phone || "",
                password:e.password ||
                  (typeof portalNormalizePassword === "function" &&
                   typeof portalPasswordValid === "function" &&
                   portalPasswordValid(c2.portalPassword)
                    ? portalNormalizePassword(c2.portalPassword)
                    : ""),
                platform:e.platform || (sub0
                  ? subPlatformName(sub0) : ""),
                plan:e.plan || (sub0 ? subPlanName(sub0) : ""),
                months:e.months, price:e.price,
                fullPrice:e.fullPrice || 0, at:e.at || 0,
                payMethod:e.payMethod || "",
                payerPhone:e.payerPhone || "",
                payTo:e.payTo || "" };
              state.orphanRenewals = state.orphanRenewals
                .filter(function(x){ return !x || x.id !== e.id; });
              state.orphanRenewals.push(snap);
            });
          }
          /* بيعه اليدوي يفضل في المالية باسمه، ومربوط بمعرّفه
             المحذوف عشان عميل جديد بنفس الاسم ما يرثوش */
          (state.sales || []).forEach(function(x){
            if(!x.customerId && saleBelongsToCustomer(x, c2))
              x.customerId = c2.id;
          });
          state.customers = state.customers.filter(function(x){ return x.id !== id; });
          /* اشتراكات العميل تتمسح معاه، وإلا فضلت يتيمة في
             المالية ومش ظاهرة في أي شاشة */
          state.subscriptions = state.subscriptions.filter(function(x){
            return x.customerId !== id;
          });
          /* سجل قرارات تجديده يتمسح معاه: خانة «تم تجديدهم»
             ما تفضلش عارضة اسم ورقم وباسورد عميل اتمسح */
          if(Array.isArray(state.renewalLog))
            state.renewalLog = state.renewalLog.filter(function(r){
              return !r || r.customerId !== id;
            });
          if(Array.isArray(state.pwNoticeLog))
            state.pwNoticeLog = state.pwNoticeLog.filter(function(r){
              return !r || r.customerId !== id;
            });
          saveAndRender("اتمسح العميل");
        });
      break;
    }
    case "add-sub": subForm(null, id || null); break;
    case "edit-sub": subForm(findSub(id), null); break;
    case "pay-sub": { var psb = findSub(id); if(psb) subPaymentForm(psb); break; }
    case "renew-sub": { var s = findSub(id); if(s) renewForm(s); break; }
    case "cancel-sub": {
      var cs = findSub(id);
      if(cs && cs.status !== "cancelled"){
        var ccust = findCustomer(cs.customerId);
        var cremain = Math.max(0, num(cs.price) - num(cs.paid));
        var cpend = pendingRenewalsForSub(cs.id).length;
        openConfirm("إلغاء الاشتراك",
          "اشتراك "+(ccust?ccust.name:"")+" في "+subPlatformName(cs)+
          " هيتلغي"+
          (cremain > 0 ? "، والباقي "+money(cremain)+" مش هيتحسب عليه." : ".")+
          (cpend ? " عنده " + cpend +
            " طلب تجديد معلّق مدفوع هيبان غير صالح في «التجديدات»." : "")+
          " متأكد؟",
          "الغي الاشتراك",
          function(){
            var cs2 = findSub(id);
            if(!cs2 || cs2.status === "cancelled"){
              toast("الاشتراك ده مش موجود أو ملغي أصلاً");
              render(); return;
            }
            if(pendingRenewalsForSub(id).length !== cpend){
              toast("الاشتراك عنده " +
                pendingRenewalsForSub(id).length +
                " طلب تجديد معلّق مدفوع، الغيه تاني لو متأكد");
              render(); return;
            }
            /* تجديد/تعديل وصل بالمزامنة والنافذة مفتوحة: التحذير
               اللي اتعرض بقى قديم، فالإلغاء يقف زي الحذف بالظبط
               (النهاية/السعر/المدفوع/العميل/المنصة) مش الباقي بس —
               تجديد مدفوع بالكامل ما بيغيّرش الباقي */
            var ccust2 = findCustomer(cs2.customerId);
            if((ccust2 ? ccust2.name : "") !== (ccust ? ccust.name : "") ||
               subPlatformName(cs2) !== subPlatformName(cs) ||
               num(cs2.price) !== num(cs.price) ||
               num(cs2.paid) !== num(cs.paid) ||
               (cs2.end || "") !== (cs.end || "") ||
               Math.max(0, num(cs2.price) - num(cs2.paid)) !== cremain){
              toast("الاشتراك اتغير وباقيه دلوقتي " +
                money(Math.max(0, num(cs2.price) - num(cs2.paid))) +
                " — راجعه والغيه تاني لو متأكد");
              render(); return;
            }
            cs2.status = "cancelled";
            saveAndRender("اتلغى الاشتراك");
          });
      }
      break;
    }
    case "add-sale": saleForm(); break;
    case "add-expense": expenseForm(); break;
    case "edit-expense": {
      var ee = state.expenses.filter(function(x){ return x.id === id; })[0];
      if(ee) expenseForm(ee);
      break;
    }
    case "finance-period": {
      financePeriod = el.getAttribute("data-period") || "month";
      resetListShowAll(["sales", "expenses"]);
      render(); window.scrollTo(0, 0);
      break;
    }
    case "manual-sales": {
      if(typeof manualSalesModal === "function") manualSalesModal();
      break;
    }
    case "pay-sale": {
      var sale = findSale(id);
      if(sale && String(sale.status || "") === "cancelled")
        toast("البيع ده ملغي، الباقي مش مستحق");
      else if(sale) salePaymentForm(sale);
      break;
    }
    case "delete-sale": {
      var ds = findSale(id);
      if(ds) openConfirm("حذف البيع",
        "بيع «"+ds.service+"» لـ "+(ds.customerName||"عميل")+" هيتمسح. متأكد؟",
        "احذف",
        function(){
          var ds2 = findSale(id);
          if(!ds2){ toast("البيع ده مش موجود"); render(); return; }
          if(ds2.service !== ds.service ||
             (ds2.customerName || "") !== (ds.customerName || "") ||
             num(ds2.amount) !== num(ds.amount) ||
             num(ds2.paid) !== num(ds.paid)){
            toast("البيع اتغير، احذفه تاني لو متأكد");
            render(); return;
          }
          state.sales = state.sales.filter(function(x){ return x.id !== id; });
          /* دفعات البيع المسجلة بتاريخها تتمسح معاه، وإلا فضلت
             تتحسب دخلاً في «مين دفع» بعد ما البيع نفسه اتمسح */
          if(Array.isArray(state.salePayLog))
            state.salePayLog = state.salePayLog.filter(function(x){
              return x.saleId !== id;
            });
          saveAndRender("اتمسح البيع");
        });
      break;
    }
    case "delete-expense": {
      var de = state.expenses.filter(function(x){ return x.id === id; })[0];
      if(de) openConfirm("حذف المصروف",
        "المصروف «"+(de.title || de.name || "")+"» هيتمسح. متأكد؟",
        "احذف",
        function(){
          var de2 = state.expenses.filter(function(x){
            return x.id === id; })[0];
          if(!de2){ toast("المصروف ده مش موجود"); render(); return; }
          if((de2.title || de2.name || "") !==
               (de.title || de.name || "") ||
             expenseAmount(de2) !== expenseAmount(de) ||
             (de2.date || "") !== (de.date || "")){
            toast("المصروف اتغير، احذفه تاني لو متأكد");
            render(); return;
          }
          state.expenses = state.expenses.filter(function(x){ return x.id !== id; });
          saveAndRender("اتمسح المصروف");
        });
      break;
    }
    case "delete-sub": {
      var s2 = findSub(id);
      if(s2){
        var cust = findCustomer(s2.customerId);
        var dpend = pendingRenewalsForSub(s2.id).length;
        var dremain = s2.status === "cancelled" ? 0 :
          Math.max(0, num(s2.price) - num(s2.paid));
        var dfin = num(s2.paid) > 0.005 || dremain > 0.005 ||
          (s2.history || []).some(function(h){
            return num(h && h.paid) > 0.005; });
        openConfirm("حذف الاشتراك",
          "اشتراك "+(cust?cust.name:"")+" في "+subPlatformName(s2)+" هيتمسح"+
          (dfin ? " وسجل ماليته هيتمسح" : "")+
          (dremain > 0.005 ?
            "، والباقي "+money(dremain)+" مش هيبقى مستحق" : "")+
          (dpend ? ". عنده " + dpend +
            " طلب تجديد معلّق مدفوع هيبان غير صالح في «التجديدات»" : "")+
          ". متأكد؟",
          "احذف",
          function(){
            var s3 = findSub(id);
            if(!s3){ toast("الاشتراك ده مش موجود"); render(); return; }
            var cust3 = findCustomer(s3.customerId);
            if(pendingRenewalsForSub(id).length !== dpend){
              toast("الاشتراك عنده " +
                pendingRenewalsForSub(id).length +
                " طلب تجديد معلّق مدفوع، احذفه تاني لو متأكد");
              render(); return;
            }
            if((cust3 ? cust3.name : "") !== (cust ? cust.name : "") ||
               subPlatformName(s3) !== subPlatformName(s2) ||
               num(s3.price) !== num(s2.price) ||
               num(s3.paid) !== num(s2.paid) ||
               (s3.end || "") !== (s2.end || "")){
              toast("الاشتراك اتغير، احذفه تاني لو متأكد");
              render(); return;
            }
            state.subscriptions = state.subscriptions.filter(function(x){ return x.id !== id; });
            saveAndRender("اتمسح الاشتراك");
          });
      }
      break;
    }
  }
});

/* ---------- النماذج ---------- */
document.addEventListener("submit", function(ev){
  var form = ev.target;
  var kind = form.getAttribute("data-form");
  if(!kind) return;
  ev.preventDefault();
  /* ضغطة تانية وقعت على حفظ نافذة لسه فاتحة: تتجاهل،
     والنموذج يفضل مفتوح لضغطة مقصودة بعد لحظة */
  if(form.closest && form.closest(".modal") &&
     typeof modalTapGuarded === "function" && modalTapGuarded())
    return;
  var fd = new FormData(form);
  var id = form.getAttribute("data-id");
  var submitBtn = form.querySelector('[type="submit"]');
  var submitWasFocused = false;
  function busy(on){
    if(on && submitBtn && document.activeElement === submitBtn)
      submitWasFocused = true;
    if(submitBtn) submitBtn.disabled = on;
  }
  /* منع التنفيذ المزدوج في كل النماذج: ضغطة تانية أو Enter أثناء
     الحفظ مبيعملوش نسخة تانية ولا تجديد مضاعف. */
  var guarded = ["setup","unlock","import-password","account","customer","sub","renew","plan",
    "settings","change-password","sale","expense","sale-payment","sub-payment"].indexOf(kind) >= 0;
  if(guarded){
    if(form.dataset.submitting === "1") return;
    form.dataset.submitting = "1";
    busy(true);
  }
  function release(){
    if(guarded){
      delete form.dataset.submitting; busy(false);
      /* الزرار كان مركّزاً واتعطّل: التركيز يرجع له لو
         النموذج لسه موجود (تحذير/خطأ)، مش لو اتقفل */
      if(submitWasFocused && submitBtn && submitBtn.focus &&
         form.isConnected !== false &&
         (!document.contains || document.contains(form))){
        try{ submitBtn.focus(); }catch(e){}
      }
      submitWasFocused = false;
    }
  }
  function save(msg, after){
    return saveAndRender(msg).then(function(ok){
      release();
      /* سياق الحفظ راح أثناء الحفظ (قفل/إغلاق/نافذة جديدة):
         البيانات اتحفظت ورسالتها ظهرت، بس الانتقال/النموذج
         اللي بعد الحفظ ما يفرضش نفسه على مكان المستخدم */
      if(ok && after && !lastSaveContextStale && state) after();
      return ok;
    });
  }

  if(kind === "import-password"){
    if(!pendingImport){ release(); closeModal(); return; }
    var importVault = pendingImport.vault;
    /* قفل يدوي أثناء فك التشفير/الكتابة بيلغي الاستيراد:
       العدّاد بيتقارن بعد الفك وقبل تبديل الحالة وقبل
       الكتابة وقبل الدخول، فما يدخلش من غير كلمة مرور */
    var importLockGen = (typeof lockGeneration !== "undefined")
      ? lockGeneration : 0;
    function importLocked(){
      return typeof lockGeneration !== "undefined" &&
        lockGeneration !== importLockGen;
    }
    function importUserCancelled(){
      return !pendingImport || pendingImport.vault !== importVault;
    }
    function finishImport(opened){
      if(importLocked()) throw new Error("import-cancelled");
      /* «إلغاء» أثناء فك التشفير يلغي فعلاً، مش يبان إنه
         اتلغى والاستيراد يكمل ويبدّل البيانات */
      if(importUserCancelled())
        throw new Error("import-user-cancelled");
      if(importBusy) throw new Error("import-busy");
      /* نسخة متداخلة بعمق عبثي: JSON.parse يقبلها وstringify
         يوقع RangeError بعد تبديل الحالة، فتترفض قبل أي تبديل */
      JSON.stringify(opened.state);
      importBusy = true;
      /* الحالة المستوردة تتظبط الأول (تطبيع + كلمة الدخول +
         إعادة ضبط المزامنة لاختيار أول انضمام)، وبعدين تتكتب
         مرة واحدة. كتابة النسخة الخام الأول كانت بتسيب على
         الجهاز syncJoined القديم وبصمات الأساس، فلو التطبيق
         اتقفل قبل أي حفظ تاني الفتحة الجاية تدمج صامتاً.
         الكتابة بتتسلسل مع أي حفظ شغال، ولو فشلت الحالة
         الحالية بترجع زي ما كانت */
      var prev = { state:state, dataKey:dataKey,
        vaultRecord:vaultRecord, lastPersistedJson:lastPersistedJson,
        vaultLoaded:vaultLoaded, vaultLoadError:vaultLoadError };
      vaultGeneration++;
      try{
        vaultRecord = importVault;
        vaultLoaded = true; vaultLoadError = false;
        dataKey = opened.key;
        state = opened.state;
        normalizeState();
        /* استيراد نسخة أقدم بلا أسعار ما يمسحش أسعار
           الباقات الحالية: المسعّرة بتتنقل للمستوردة */
        if(prev.state && typeof carryPricedPlans === "function")
          carryPricedPlans(prev.state.platforms, state.platforms);
        /* ذاكرة مستندات البوابة المنشورة من الجهاز ده قبل
           الاستيراد بتتنقل للمستوردة: النشر بيمسح المعروف
           بس وبيحمي المجهول (ممكن يكون عميل جهاز تاني)،
           فمن غير النقل مستند عميل ما قبل الاستيراد يفضل
           على السيرفر للأبد ويدخل البوابة ببياناته القديمة
           رغم إن الاستيراد شاله محلياً. ذاكرة الجهاز الحالي
           تكسب عند تعارض نفس المعرف لأن بصمتها هي آخر ما
           نشره الجهاز ده فعلاً، وذاكرة النسخة المستوردة
           تملأ المعرفات اللي الجهاز ما يعرفهاش بس */
        var prevKnown = prev.state && prev.state._sync &&
          prev.state._sync.portalKnownDocs;
        if(prevKnown && typeof prevKnown === "object" &&
           !Array.isArray(prevKnown)){
          if(!state._sync || typeof state._sync !== "object" ||
             Array.isArray(state._sync)) state._sync = {};
          var mergedKnown = {};
          var importedKnown = state._sync.portalKnownDocs;
          if(importedKnown && typeof importedKnown === "object" &&
             !Array.isArray(importedKnown))
            Object.keys(importedKnown).forEach(function(id){
              mergedKnown[id] = importedKnown[id];
            });
          Object.keys(prevKnown).forEach(function(id){
            var entry = prevKnown[id];
            mergedKnown[id] = entry && typeof entry === "object"
              ? Object.assign({}, entry) : entry;
          });
          /* الدمج نفسه ممكن يعدي سقف التطبيع (5000+5000):
             قص الأقدم بنفس قاعدة app1 */
          var mergedIds = Object.keys(mergedKnown);
          if(mergedIds.length > 5000){
            mergedIds.sort(function(x, y){
              var ex = mergedKnown[x], ey = mergedKnown[y];
              return num(ex && (ex.u || ex.at)) -
                num(ey && (ey.u || ey.at));
            });
            mergedIds.slice(0, mergedIds.length - 5000)
              .forEach(function(id){ delete mergedKnown[id]; });
          }
          state._sync.portalKnownDocs = mergedKnown;
        }
        carryOrphanRenewalsOnImport(prev.state, state,
          (typeof portalRenewalsList !== "undefined" &&
           Array.isArray(portalRenewalsList))
            ? portalRenewalsList : []);
      }catch(normalizeErr){
        /* التطبيع وقع بعد التبديل (تداخل عميق مثلاً): الحالة
           الحالية ترجع زي ما كانت فعلاً قبل رسالة الرفض */
        vaultGeneration++;
        state = prev.state; dataKey = prev.dataKey;
        vaultRecord = prev.vaultRecord;
        lastPersistedJson = prev.lastPersistedJson;
        vaultLoaded = prev.vaultLoaded;
        vaultLoadError = prev.vaultLoadError;
        throw normalizeErr;
      }
      if(typeof syncUseLoginPassword === "function")
        syncUseLoginPassword(opened.password ||
          String(fd.get("password") || ""));
      if(typeof syncResetAfterImport === "function")
        syncResetAfterImport();
      var snapshot = JSON.stringify(state);
      var job = persistChain.then(function(){
        if(importLocked()) throw new Error("import-cancelled");
        if(importUserCancelled())
          throw new Error("import-user-cancelled");
        var iv = crypto.getRandomValues(new Uint8Array(12));
        return crypto.subtle.encrypt({ name:"AES-GCM", iv:iv },
          opened.key, new TextEncoder().encode(snapshot))
        .then(function(cipher){
          var next = {};
          Object.keys(importVault).forEach(function(k){
            next[k] = importVault[k];
          });
          next.iv = b64encode(iv.buffer);
          next.data = b64encode(cipher);
          next.updatedAt = new Date().toISOString();
          if(importUserCancelled())
            throw new Error("import-user-cancelled");
          return idbPut(VAULT_KEY, next).then(function(){
            /* «إلغاء» وصل والكتابة شغالة وخلصت: الكتابة
               تتراجع للسجل اللي قبلها (أو تتمسح لو مفيش
               سجل قبلها) قبل ما الاستيراد يعلن نفسه، فما
               يبانش ملغي والبيانات اتبدلت على الجهاز.
               القفل اليدوي سلوكه زي ما هو: المكتوب يفضل
               مقفولاً بكلمة مرور النسخة */
            if(importUserCancelled() && !importLocked()){
              var rollback = prev.vaultRecord
                ? idbPut(VAULT_KEY, prev.vaultRecord)
                : (typeof idbDelete === "function"
                    ? idbDelete(VAULT_KEY) : Promise.resolve());
              return rollback.then(function(){
                if(prev.vaultRecord){
                  if(typeof setVaultMarker === "function")
                    setVaultMarker(prev.vaultRecord);
                }else{
                  try{ localStorage.removeItem(
                    "socialdeals-vault-marker"); }catch(e){}
                }
                throw new Error("import-user-cancelled");
              }, function(){
                throw new Error("import-write-failed");
              });
            }
            vaultRecord = next;
            /* علامة الخزنة تتحدث مع كتابة الاستيراد على
               طول، فحفظ تبويب قديم بعدها يشوف السجل اتغير
               وما يمسحش المستورد */
            if(typeof setVaultMarker === "function")
              setVaultMarker(next);
            if(typeof vaultWrapOf === "function")
              lastKnownWrap = vaultWrapOf(next);
          });
        });
      });
      persistChain = job.catch(function(){});
      return job.then(function(){
        pendingImport = null;
        importBusy = false;
        _settingsDrafts = null;
        /* حفظ نسخة من قبل الاستيراد لسه معلّق: رده
           المتأخر يتلغي أثره وما يلمسش تاريخ النسخة
           المستوردة، وحارس مكان الحفظ يفضل لحد الرد */
        cancelPendingBackupForImport();
        release();
        /* اتقفل أثناء الكتابة والنسخة اتكتبت على الجهاز:
           تفضل مقفولة وتتفتح بكلمة مرورها، ما تدخلش لوحدها
           ولا النص الصريح يرجع للذاكرة */
        if(importLocked()){
          state = null; dataKey = null;
          lastPersistedJson = null;
          closeModal(true); showAuth();
          return;
        }
        lastPersistedJson = snapshot;
        closeModal(true); enterApp();
        if(typeof syncNow === "function" &&
           typeof syncEnabled === "function" && syncEnabled())
          syncNow();
        toast("تمام ✅");
      }, function(err){
        vaultGeneration++;
        if(err && err.message === "import-user-cancelled" &&
           !importLocked()){
          /* إلغاء المستخدم قبل الكتابة: البيانات الحالية
             ترجع زي ما هي والتطبيق يفضل مفتوح */
          state = prev.state; dataKey = prev.dataKey;
          vaultRecord = prev.vaultRecord;
          lastPersistedJson = prev.lastPersistedJson;
          vaultLoaded = prev.vaultLoaded;
          vaultLoadError = prev.vaultLoadError;
          throw err;
        }
        if(importLocked() ||
           (err && err.message === "import-cancelled")){
          /* الكتابة ما حصلتش: سجل الجهاز هو القديم، والحالة
             تفضل مقفولة زي ما القفل سابها، ما ترجعش مفتوحة */
          state = null; dataKey = null;
          vaultRecord = prev.vaultRecord;
          lastPersistedJson = null;
          vaultLoaded = prev.vaultLoaded;
          vaultLoadError = prev.vaultLoadError;
          throw new Error("import-cancelled");
        }
        state = prev.state; dataKey = prev.dataKey;
        vaultRecord = prev.vaultRecord;
        lastPersistedJson = prev.lastPersistedJson;
        vaultLoaded = prev.vaultLoaded;
        vaultLoadError = prev.vaultLoadError;
        throw new Error("import-write-failed");
      });
    }
    decryptVaultRecord(importVault, String(fd.get("password") || ""))
    .then(function(opened){
      /* نسخة قديمة بدورات PBKDF2 قليلة: تترفع للمستوى
         الحالي مع الاستيراد، ما تفضلش ضعيفة للأبد */
      if(num(importVault.iterations || PBKDF2_ITER) < PBKDF2_ITER &&
         typeof wrapDataKey === "function")
        return wrapDataKey(opened.password ||
            String(fd.get("password") || ""),
          opened.key).then(function(w){
          importVault = Object.assign({}, importVault,
            { salt:w.salt, wrappedKey:w.wrappedKey,
              iterations:PBKDF2_ITER });
          if(pendingImport) pendingImport.vault = importVault;
          return finishImport(opened);
        });
      return finishImport(opened);
    }).catch(function(err){
      importBusy = false;
      release();
      if(err && err.message === "import-user-cancelled"){
        pendingImport = null;
        closeModal(true); render();
        toast("اتلغى الاستيراد، بياناتك زي ما هي");
        return;
      }
      if(err && err.message === "import-cancelled"){
        pendingImport = null;
        closeModal(true); showAuth();
        return;
      }
      var box = $("#importError");
      var text = err && err.message === "import-write-failed"
        ? "ما اتكتبتش النسخة، بياناتك زي ما هي"
        : "كلمة المرور غلط أو النسخة تالفة، بياناتك زي ما هي";
      if(box) box.innerHTML = '<div class="error-box">' + esc(text) + "</div>";
      else toast(text);
    });
    return;
  }
  if(kind === "setup"){
    if(pendingImport || importBusy){
      release(); authError("فيه استيراد شغال."); return;
    }
    var pw = ownPasswordNorm(String(fd.get("password")||"")),
        pw2 = ownPasswordNorm(String(fd.get("password2")||""));
    if(Array.from(pw).length < 6){ release(); authError("كلمة المرور 6 حروف على الأقل"); return; }
    if(Array.from(pw).length > 128){ release(); authError("كلمة المرور 128 حرف على الأكثر"); return; }
    if(!pw.trim()){ release(); authError("كلمة المرور مينفعش تكون مسافات بس."); return; }
    if(pw !== pw2){ release(); authError("الكلمتين مش زي بعض."); return; }
    setupVault(pw).then(function(){
        clearBackupStored(); release(); enterApp(); toast("تمام ✅"); })
      .catch(function(){ release(); authError("حصلت مشكلة، حاول تاني."); });
    return;
  }
  if(kind === "unlock"){
    if(pendingImport || importBusy){
      release(); authError("فيه استيراد شغال."); return;
    }
    var nowMs = Date.now();
    if(window.__unlockWaitUntil && nowMs < window.__unlockWaitUntil){
      release();
      authError("محاولات غلط كتير، استنى " +
        Math.ceil((window.__unlockWaitUntil - nowMs) / 1000) +
        " ثانية وحاول تاني.");
      return;
    }
    unlockVault(String(fd.get("password")||"")).then(function(){
      window.__unlockFails = 0; window.__unlockWaitUntil = 0;
      release(); enterApp();
    })
      .catch(function(err){
        release(); dataKey = null; state = null;
        window.__unlockFails = (window.__unlockFails || 0) + 1;
        if(window.__unlockFails >= 3)
          window.__unlockWaitUntil = Date.now() +
            Math.min(60000, 5000 * Math.pow(2, window.__unlockFails - 3));
        authError(err && err.message === "corrupt-data"
          ? "البيانات المحفوظة تالفة"
          : "كلمة المرور غلط.");
      });
    return;
  }
  if(!state){ release(); return; }

  if(kind === "account"){
    /* حساب اتحذف والنموذج مفتوح: الحفظ ما ينجحش كذباً
       ولا يعمل منصة جديدة من ورا أحمد */
    if(id && !findAccount(id)){
      release(); toast("السجل ده مش موجود"); return;
    }
    var platTyped = stripBidiControls(fd.get("platform")).trim();
    var accName = stripBidiControls(fd.get("name")).trim();
    var accEnd = String(fd.get("end")||"");
    var seatsRaw = String(fd.get("seats")||"").trim();
    /* عدد أماكن صحيح مكتوب كرقم بس: «5-3» و«5/2» و«5e2»
       كانت num بتقرأ أولها 5 أو 500 وتسجلها بصمت */
    var seatsText = latinDigits(seatsRaw);
    var seatsVal = seatsRaw && /^\d+$/.test(seatsText)
      ? parseInt(seatsText, 10) : null;
    /* التكلفة اتشالت من الواجهة (طلب أحمد): قيمة قديمة محفوظة
       تفضل زي ما هي في البيانات ومتجاهلة، مش بتتمسح ولا تتحسب */
    var accPrevCost = id ? findAccount(id) : null;
    var renewalCost = accPrevCost ? num(accPrevCost.renewalCost) : 0;
    var renewalCostSet = accPrevCost ? !!accPrevCost.renewalCostSet : false;
    if(!platTyped || !accName || !validDateStr(accEnd) ||
        !normalizeText(platTyped) || !normalizeText(accName)){
      release(); toast("اكتب المنصة والحساب وتاريخ الانتهاء"); return;
    }
    /* نهاية عبثية بعيدة (سنة مكتوبة غلط) زي سقف التجديد:
       أقصاها 10 سنين من النهاردة، إلا لو هي نفس نهاية حساب
       قائم ما اتغيرتش في التعديل */
    if(accEnd > addMonths(todayStr(), 120) &&
        !(accPrevCost && accPrevCost.end === accEnd)){
      release();
      toast("تاريخ الانتهاء بعيد قوي، راجعه");
      return;
    }
    if(seatsRaw && (seatsVal == null || seatsVal < 1 || seatsVal > 1000)){
      release(); toast("عدد الأماكن لازم يكون رقم صحيح"); return;
    }
    var accEmail = String(fd.get("email")||"").trim();
    if(accEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(accEmail)){
      release(); toast("البريد الإلكتروني مش مظبوط"); return;
    }
    /* حساب رئيسي مطابق لحساب موجود في كل حاجة (منصة واسم
       وبريد وانتهاء وأماكن وحالة وملاحظة): أول ضغطة تنبّه
       والتانية تحفظ لو قصدُه حسابين زي بعض فعلاً */
    var accStatus = fd.get("status") === "paused"
      ? "paused" : "active";
    var accNotes = String(fd.get("notes")||"").trim();
    var dupAcc = (state.accounts || []).filter(function(x){
      return x.id !== id &&
        samePlatformName(accountPlatformName(x), platTyped) &&
        normalizeText(x.name) === normalizeText(accName) &&
        String(x.email || "").trim().toLowerCase() ===
          accEmail.toLowerCase() &&
        (x.end || "") === accEnd &&
        (x.seats == null ? null : num(x.seats)) === seatsVal &&
        (x.status === "paused" ? "paused" : "active") === accStatus &&
        String(x.notes || "").trim() === accNotes;
    })[0];
    if(dupAcc && !warnBeforeSave(form,
        "dup-account|" + dupAcc.id + "|" + platTyped + "|" +
          accName + "|" + accEmail + "|" + accEnd + "|" +
          seatsVal + "|" + accStatus + "|" + accNotes,
        "فيه حساب رئيسي مطابق بالظبط: «" + dupAcc.name +
          "» على " + accountPlatformName(dupAcc) +
          " وبيخلص " + fmtDate(dupAcc.end),
        "حفظ", "احفظ")){
      release(); return;
    }
    /* تقليل الأماكن تحت أعلى عدد شاغلين في نفس الوقت، دلوقتي
       أو في المستقبل، بيخلي «مشغول 3 من 1»؛ بيترفض لو الرقم
       بيقل فعلاً، ولو البيانات جاية كده أصلاً تعديل باقي
       الحقول أو زيادة الأماكن ما يتعطّلش */
    if(id && seatsVal != null){
      var accBefore = findAccount(id);
      var seatPeak = accountSeatPeak(id, null, todayStr(), "9999-12-31");
      if(accBefore && seatsVal < seatPeak &&
         (accBefore.seats == null || seatsVal < accBefore.seats)){
        release();
        toast("الحساب عليه " + seatPeak +
          " اشتراك في نفس الوقت، الأماكن مينفعش تبقى " + seatsVal);
        return;
      }
    }
    /* تقصير نهاية الحساب قبل اشتراكات شغالة عليه: أول ضغطة
       تحذّر بعددها وآخر نهاية، والتانية تحفظ لو متأكد */
    if(id){
      var accShort = findAccount(id);
      if(accShort && accShort.end !== accEnd){
        var affected = state.subscriptions.filter(function(x){
          return x.accountId === id &&
            String(x.status || "") !== "cancelled" &&
            validDateStr(x.end) && x.end > accEnd && x.end >= todayStr();
        });
        if(affected.length){
          var latestEnd = affected.map(function(x){ return x.end; })
            .sort().pop();
          /* التأكيد مربوط بالحساب ونهايته الجديدة وعدد المتأثرين،
             فتغيير أي واحد فيهم يرجّع التحذير من جديد */
          var accEndKey = id + "|" + accEnd + "|" +
            affected.length + "|" + latestEnd;
           if(warnConfirmedReady(form,
                "accountEndConfirmed", accEndKey)){
            /* اتأكدت لنفس الحالة بالظبط: كمّل الحفظ */
           } else {
          toast("⚠️ الحساب هيخلص يوم " + fmtDate(accEnd) + "، وعليه " +
            affected.length + " اشتراك بيخلص بعده (آخرهم " +
            fmtDate(latestEnd) + ") — لو متأكد، اضغط حفظ تاني");
          if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
          release();
          return;
          }
        }
      }
    }
    /* غلطة حرف في منصة حساب قائم كانت تنقله لمنصة جديدة
       وتفك اشتراكاته بتنبيه بعد التنفيذ بس: أول ضغطة تحذّر
       بعدد اللي هيتفك، والتانية تحفظ */
    if(id){
      var accMove = findAccount(id);
      var accMoveName = accMove ? accountPlatformName(accMove) : "";
      if(accMove && accMoveName &&
         !samePlatformName(accMoveName, platTyped)){
        var accMoveUnlink = state.subscriptions.filter(function(x){
          return x.accountId === id &&
            !samePlatformName(subPlatformName(x), platTyped);
        }).length;
        var accMoveNew = !(state.platforms || []).some(function(p){
          return samePlatformName(p.name, platTyped); });
        if(!warnBeforeSave(form,
            "acc-plat|" + id + "|" + accMoveName + "|" + platTyped +
              "|" + accMoveUnlink,
            "الحساب هيتنقل من «" + accMoveName + "» لـ«" + platTyped +
              "»" + (accMoveNew ? " (منصة جديدة هتتعمل)" : "") +
              (accMoveUnlink
                ? " و" + accMoveUnlink +
                  " اشتراك هيتفك من الحساب"
                : ""),
            "حفظ", "احفظ")){
          release(); return;
        }
      }
    }
    /* تعديل حساب على منصة مكررة بالاسم ما ينقلوش للأولى بصمت */
    var accExisting = id ? findAccount(id) : null;
    var accPlatExisting = accExisting
      ? findPlatform(accExisting.platformId) : null;
    var plat = (accPlatExisting &&
      samePlatformName(accPlatExisting.name, platTyped))
      ? accPlatExisting : ensurePlatform(platTyped);
    plat.active = true;
    /* منصة جديدة باقاتها الجاهزة من ensurePlatform، ومنصة
       اتحذفت كل باقاتها تفضل من غير باقات */
    var data = {
      platformId: plat.id, platformName: plat.name,
      name: accName, email: accEmail, end: accEnd, seats: seatsVal,
      status: accStatus,
      renewalCost: renewalCost, renewalCostSet: renewalCostSet, notes: accNotes
    };
    if(id){
      var acc = findAccount(id);
      var unlinked = 0;
      if(acc){
        if(num(acc.renewalCost) !== renewalCost ||
           !!acc.renewalCostSet !== renewalCostSet ||
           acc.platformId !== plat.id)
          /* نقل المنصة بيفك اشتراكات القديمة: لقطة تكلفتها
             تتثبت قبل الفك، وإلا فترتها فضلت من غير لقطة
             وتكلفتها اتحسبت على المنصة الجديدة */
          stampAccountPeriods(acc);
        Object.keys(data).forEach(function(k){ acc[k] = data[k]; });
        /* منصة الحساب اتغيرت: اشتراكات المنصة القديمة تتفك منه
           (زي حذف الحساب) بدل ما تفضل شاغلة مكان على منصة تانية */
        state.subscriptions.forEach(function(x){
          if(x.accountId === acc.id &&
             !samePlatformName(subPlatformName(x), plat.name)){
            x.accountId = null; unlinked++;
          }
        });
      }
      save("اتحفظ ✅" + (unlinked ?
        " و" + unlinked + " اشتراك اتفك من الحساب" : ""))
        .then(function(ok){
          if(!ok) delete form.dataset.accountEndConfirmed;
        });
    } else {
      data.id = uid(); data.start = "";
      data.createdAt = new Date().toISOString();
      state.accounts.push(data);
      save("اتضاف الحساب ✅ هيخلص " + fmtDate(data.end),
        function(){ goto("accounts"); });
    }
    return;
  }
  if(kind === "plan"){
    var planPlatformId = form.getAttribute("data-platform-id") || "";
    var planIdAttr = form.getAttribute("data-plan-id") || "";
    /* باقة أو منصتها اتحذفت والنموذج مفتوح: الحفظ ما يرجّعش
       الباقة ولا يعمل منصة جديدة من ورا أحمد */
    if(planPlatformId && !findPlatform(planPlatformId)){
      release(); toast("السجل ده مش موجود"); return;
    }
    if(planIdAttr && !(state.platforms || []).some(function(p){
         return (!planPlatformId || p.id === planPlatformId) &&
           (p.plans || []).some(function(x){
             return x.id === planIdAttr; });
       })){
      release(); toast("السجل ده مش موجود"); return;
    }
    var typedPlatform = stripBidiControls(fd.get("platform")).trim();
    var planPrice = num(fd.get("price"));
    /* المدة من العلامات الأربع بس، واسم الباقة يتولد منها.
       «keep» معناها باقة قديمة بمدة بره الأربع مدد وعلّم على
       مدتها الحالية، فتفضل زي ما هي */
    var durRaw = String(fd.get("durMonths")||"");
    var keepDur = durRaw === "keep";
    var planMonths = keepDur ? 0 : Math.round(num(durRaw));
    var durDef = STANDARD_PLANS.filter(function(d){
      return d.months === planMonths; })[0];
    var planName = durDef ? durDef.name : "";
    if(!typedPlatform || !normalizeText(typedPlatform)){
      release(); toast("اكتب اسم المنصة"); return;
    }
    if(planPrice < 0){
      release(); toast("السعر مينفعش يكون سالب"); return;
    }
    if(moneyTooBig(fd.get("price"))){
      release(); toast("سعر الباقة كبير قوي، راجعه"); return;
    }
    if(!moneyTextOk(fd.get("price"))){
      release(); toast("اكتب سعر الباقة برقم"); return;
    }
    /* سعر ضخم (صفر زيادة غالباً) يقف ويسأل قبل الحفظ،
       وتعديل باقة سعرها ضخم أصلاً من غير تغييره ما يتعطّلش */
    var planOldPrice = null;
    if(planIdAttr) (state.platforms || []).forEach(function(p){
      (p.plans || []).forEach(function(x){
        if(x.id === planIdAttr) planOldPrice = num(x.price);
      });
    });
    var planWarn = bigAmountWarnings(
      planOldPrice != null && planPrice === planOldPrice
        ? [] : [["سعر الباقة", planPrice]]);
    if(planWarn.length && !warnBeforeSave(form,
        "plan|" + (planIdAttr || "") + "|" + typedPlatform + "|" + durRaw + "|" + planPrice, planWarn.join("، "), "حفظ", "احفظ")){
      release(); return;
    }
    if((!keepDur && !durDef) || (keepDur && !planIdAttr)){
      release(); toast("علّم على مدة الباقة"); return;
    }
    var platRec = planPlatformId ? findPlatform(planPlatformId) : null;
    /* تعديل اسم المنصة بيعدّل نفس المنصة، مش بيعمل منصة جديدة.
       إنما باقة جديدة مكتوب لها منصة تانية = منصة جديدة. */
    if(platRec && !planIdAttr &&
       normalizeText(platRec.name) !== normalizeText(typedPlatform))
      platRec = null;
    /* إعادة تسمية منصة لاسم منصة تانية موجودة بتعمل منصتين بنفس
       الاسم وبيتلخبط الربط، فبتترفض قبل أي تعديل */
    if(platRec && planIdAttr &&
       normalizeText(platRec.name) !== normalizeText(typedPlatform) &&
       state.platforms.some(function(p){
         return p.id !== platRec.id &&
           samePlatformName(p.name, typedPlatform);
       })){
      release();
      toast("فيه منصة اسمها «" + typedPlatform + "» موجودة أصلاً، اختار اسم تاني");
      return;
    }
    /* نفس المدة لنفس المنصة ما تتكررش: إضافة باقة بمدة موجودة
       بتعدّل سعر الموجودة نفسها بدل نسخة تانية تلخبط، وتعديل
       باقة لمدة باقة تانية بيترفض عشان ما يضيّعش واحدة فيهم.
       واسم متولد من المدة لو خبط في باقة قديمة بنفس الاسم
       ومدة مختلفة بيترفض قبل أي تعديل */
    var dupPlanPlat = platRec || state.platforms.filter(function(p){
      return normalizeText(p.name) ===
        normalizeText(canonicalPlatformName(typedPlatform));
    })[0];
    if(keepDur && !(dupPlanPlat && (dupPlanPlat.plans || []).some(
        function(x){ return x.id === planIdAttr; }))){
      release(); toast("الباقة دي مش موجودة، علّم على مدة"); return;
    }
    var sameDurPlan = null;
    if(dupPlanPlat && durDef)
      (dupPlanPlat.plans || []).forEach(function(x){
        if(!sameDurPlan && x.durUnit !== "days" &&
           num(x.durValue) === planMonths)
          sameDurPlan = x;
      });
    /* باقتين بنفس المدة وصلوا باستيراد/مزامنة: تعديل سعر
       واحدة منهم بمدتها الحالية نفسها لازم يعدي، وإلا سعرها
       ما يتعدلش أبداً. تغييرها لمدة باقة تانية لسه مرفوض */
    var editingPlanRec = null;
    if(planIdAttr && dupPlanPlat)
      (dupPlanPlat.plans || []).forEach(function(x){
        if(x.id === planIdAttr) editingPlanRec = x;
      });
    var sameDurAsCurrent = !!(editingPlanRec && durDef &&
      editingPlanRec.durUnit !== "days" &&
      num(editingPlanRec.durValue) === planMonths);
    if(planIdAttr && sameDurPlan && sameDurPlan.id !== planIdAttr &&
       !sameDurAsCurrent){
      release();
      toast("فيه باقة «" + planName + "» في المنصة دي أصلاً، عدّل سعرها من مكانها");
      return;
    }
    if(dupPlanPlat && !keepDur && !sameDurAsCurrent &&
       (dupPlanPlat.plans || []).some(function(x){
      return x.id !== planIdAttr &&
        (!sameDurPlan || x.id !== sameDurPlan.id) &&
        normalizeText(x.name) === normalizeText(planName);
    })){
      release();
      toast("فيه باقة اسمها «" + planName + "» بمدة مختلفة في المنصة دي");
      return;
    }
    /* تغيير مدة باقة عليها اشتراك شغال أو طلب تجديد معلّق:
       اسم الباقة بيتمشى على الاشتراكات وطلب التجديد بمدته
       القديمة ما يلاقيش باقته فيبقى غير صالح. يقف زي حذف
       الباقة، وتعديل السعر بس بنفس المدة يعدي عادي */
    if(planIdAttr && editingPlanRec && !keepDur && durDef &&
       (editingPlanRec.durUnit === "days" ||
        num(editingPlanRec.durValue) !== planMonths)){
      var oldPlanNameGuard = editingPlanRec.name || "";
      var durUsed = (state.subscriptions || []).some(function(s){
        if(String(s.status || "") === "cancelled") return false;
        if(validDateStr(s.end) && s.end < todayStr()) return false;
        if(s.planId) return s.planId === planIdAttr &&
          (!s.platformId || !dupPlanPlat ||
           s.platformId === dupPlanPlat.id);
        var samePlatGuard = s.platformId && dupPlanPlat
          ? s.platformId === dupPlanPlat.id
          : samePlatformName(s.platformName || "",
              dupPlanPlat ? dupPlanPlat.name : typedPlatform);
        return samePlatGuard &&
          normalizeText(s.planName || "") ===
            normalizeText(oldPlanNameGuard);
      });
      var durPending = !durUsed &&
        typeof portalRenewalsList !== "undefined" &&
        Array.isArray(portalRenewalsList) &&
        portalRenewalsList.some(function(entry){
          if(num(entry.months) !==
             (editingPlanRec.durUnit === "days"
               ? -1 : num(editingPlanRec.durValue))) return false;
          var psub = (state.subscriptions || []).filter(
            function(x){ return x.id === entry.sid; })[0];
          if(!psub) return false;
          return dupPlanPlat
            ? (psub.platformId === dupPlanPlat.id ||
               (!psub.platformId && samePlatformName(
                 psub.platformName || "", dupPlanPlat.name)))
            : false;
        });
      if(durUsed || durPending){
        release();
        toast(durUsed
          ? "الباقة عليها اشتراك شغال، مدتها ما تتغيرش"
          : "فيه طلب تجديد معلّق، مدة الباقة ما تتغيرش دلوقتي");
        return;
      }
    }
    /* تصفير سعر باقة عليها طلب تجديد معلّق مدفوع بمدتها:
       الطلب يبقى غير صالح بصمت، فيقف زي تغيير مدتها
       بالظبط لحد ما الطلب يتحسم. تعديل السعر لرقم غير
       الصفر يعدي زي ما كان */
    var zeroTargetPlan = editingPlanRec || sameDurPlan;
    if(zeroTargetPlan && dupPlanPlat &&
       Math.round(planPrice * 100) / 100 === 0 &&
       Math.round(num(zeroTargetPlan.price) * 100) / 100 > 0 &&
       (keepDur || (durDef &&
         zeroTargetPlan.durUnit !== "days" &&
         num(zeroTargetPlan.durValue) === planMonths))){
      var zeroPending = pendingRenewalsBlockingPlan(
        dupPlanPlat, zeroTargetPlan);
      if(zeroPending.length){
        release();
        toast("فيه " + zeroPending.length +
          " طلب تجديد معلّق على الباقة دي، سعرها ما يتصفرش دلوقتي");
        return;
      }
    }
    var oldPlatName = "";
    if(platRec && platRec.name !== typedPlatform)
      oldPlatName = renamePlatformRecord(platRec, typedPlatform);
    if(!platRec) platRec = ensurePlatform(typedPlatform);
    var planRec = null;
    if(planIdAttr)
      (platRec.plans || []).forEach(function(x){ if(x.id === planIdAttr) planRec = x; });
    /* إضافة بمدة موجودة (ومنها الباقات الجاهزة) تعدّل الموجودة */
    if(!planRec && durDef)
      (platRec.plans || []).forEach(function(x){
        if(!planRec && x.durUnit !== "days" &&
           num(x.durValue) === planMonths) planRec = x;
      });
    var planExisted = !!planRec;
    if(keepDur && !planRec){
      release(); toast("الباقة دي مش موجودة، علّم على مدة"); return;
    }
    if(!planRec){
      planRec = { id:uid(), name:planName, durValue:planMonths,
        durUnit:"months", price:planPrice, cost:0, seats:null };
      if(!Array.isArray(platRec.plans)) platRec.plans = [];
      platRec.plans.push(planRec);
    }
    var planOldName = planRec.name;
    /* التكلفة اتشالت (طلب أحمد): قيمة قديمة على الباقة تفضل
       في البيانات متجاهلة، والسعر بس اللي يتعدل. و«keep»
       ما تلمسش اسم الباقة القديمة ولا مدتها */
    if(keepDur) planName = planRec.name;
    else {
      planRec.name = planName;
      planRec.durValue = planMonths;
      planRec.durUnit = "months";
    }
    planRec.price = planPrice;
    /* ختم تعديل الباقة نفسها: تصفير أو تعديل مقصود يكسب
       في دمج المزامنة، ونسخة قديمة بصفر ما تمسحش السعر.
       وإعادة إضافة مدة اتحذفت قبل كده تمسح شاهد حذفها */
    var planStamp = typeof syncNowMs === "function"
      ? syncNowMs() : Date.now();
    if(num(planRec._pu) >= planStamp)
      planStamp = num(planRec._pu) + 1;
    if(platRec.deletedPlans){
      var delStamp = Math.max(
        num(platRec.deletedPlans[planRec.id]),
        num(platRec.deletedPlans["dur:" + planDurKey(planRec)]));
      if(delStamp >= planStamp) planStamp = delStamp + 1;
    }
    planRec._pu = planStamp;
    if(platRec.deletedPlans){
      delete platRec.deletedPlans[planRec.id];
      delete platRec.deletedPlans["dur:" + planDurKey(planRec)];
      if(!Object.keys(platRec.deletedPlans).length)
        delete platRec.deletedPlans;
    }
    /* إعادة تسمية الباقة تمشي على البيع اليدوي اللي خدمته
       «المنصة + اسم الباقة القديم» (باسم المنصة الحالي أو
       القديم أو مرادفها)، وإلا ربح المنصة يتقسم سطرين في
       المالية: سطر للبيع بتكلفة صفر وسطر للاشتراكات */
    if(planExisted &&
       normalizeText(planOldName) !== normalizeText(planName)){
      var salePrefixes = [normalizeText(platRec.name)];
      if(typeof oldPlatName !== "undefined" && oldPlatName &&
         salePrefixes.indexOf(normalizeText(oldPlatName)) < 0)
        salePrefixes.push(normalizeText(oldPlatName));
      PLATFORM_ALIASES.forEach(function(pair){
        if(salePrefixes.some(function(pre){
             return platformNameMatchesAlias(pre, pair); })){
          if(salePrefixes.indexOf(pair[0]) < 0)
            salePrefixes.push(pair[0]);
          if(salePrefixes.indexOf(pair[1]) < 0)
            salePrefixes.push(pair[1]);
        }
      });
      var oldServiceNorms = salePrefixes.map(function(pre){
        return pre + " " + normalizeText(planOldName); });
      (state.sales || []).forEach(function(x){
        if(oldServiceNorms.indexOf(
             normalizeText(x.service || "")) >= 0)
          x.service = platRec.name + " " + planName;
      });
    }
    /* الاشتراكات اللي على الباقة دي: اسم الباقة يتحدّث،
       وسعر العميل يفضل زي ما هو */
    state.subscriptions.forEach(function(s){
      var onPlatform = s.platformId === platRec.id ||
        (!s.platformId && samePlatformName(s.platformName || "", platRec.name));
      var onPlan = s.planId ? s.planId === planRec.id
        : (normalizeText(s.planName || "") ===
             normalizeText(planOldName) ||
           normalizeText(s.planName || "") ===
             normalizeText(planRec.name));
      if(onPlatform && onPlan) s.planName = planRec.name;
    });
    /* الإضافة/تعديل المدة يعيد فرز باقات المنصة بالمدة
       في التخزين نفسه، فكل العروض تلاقيها مرتبة */
    if(Array.isArray(platRec.plans))
      platRec.plans = sortPlansByDur(platRec.plans);
    openPlatforms[platRec.id] = true;
    save("اتحفظت الباقة ✅");
    return;
  }
  if(kind === "customer"){
    if(id && !findCustomer(id)){
      release(); toast("السجل ده مش موجود"); return;
    }
    var cdata = {
      name: stripBidiControls(fd.get("name")).trim(),
      phone: String(fd.get("phone")||"").trim()
    };
    /* اسم تطويل/تشكيل/شرطات بس تطبيعه فارغ: ما يتحفظش
       عميل بلا اسم ظاهر بحثه يطابق الكل */
    if(!normalizeText(cdata.name)){
      release(); toast("اكتب اسم العميل"); return; }
    /* رقم التليفون مكتوب جوه الاسم (لصق الاسم والرقم مع بعض):
       الاسم حاجة والرقم حاجة، فالرقم يروح لخانة الواتساب والاسم
       يفضل نضيف. الاسم اللي فيه رقم صغير («محمد 2») ما يتلمسش،
       ولو خانة الرقم فيها رقم تاني مختلف الحفظ يقف عشان أحمد
       يختار الصح بنفسه بدل ما رقم يضيع بصمت. */
    /* كل الأرقام اللي في الاسم، مش أول واحد بس: رقمين مختلفين
       في الاسم كان الأول يروح لخانته والتاني يفضل محفوظ جوه
       الاسم نفسه. نفس الرقم مكرر يتنضف عادي، ورقمين مختلفين
       الحفظ يقف عشان أحمد يختار الصح بدل ما رقم يضيع. */
    /* الرقم الملزوق بمسافات أو شرطات أو نقط أو أقواس
       («0100.000.0009» أو «(0100) 000-0009» أو «01099 999999» أو
       «+20 109 999 9999») رقم صحيح برضه ويتنقل لخانته، مش
       يفضل محفوظ جوه الاسم عشان شكله مفصول. */
    /* الرقم الدولي الصريح (+966… أو 00966…) والرقم المحلي
       لدولة كودها مضبوط في الإعدادات (055… وكود الدولة 966)
       بيتنقلوا لخانتهم زي المصري بالظبط، بدل ما يتحفظوا جوه
       الاسم وخانة الواتساب تفضل فاضية */
    var ccNow = cleanCountryCode(
      (state.settings || {}).countryCode || "20");
    /* الرقم ملزوق في الاسم من غير مسافة («محمد0100…» من
       لصق سطرين اتشال سطرهم الجديد، أو «محمد:0100…» أو
       «محمد (0100…)» أو «محمد-0100…») بيتنقل لخانته زي
       المفصول بمسافة بالظبط: الحد قبل الرقم أي حرف مش
       رقم، وبيتحفظ ويرجع في الاستبدال عشان آخر حرف من
       الاسم ما يتاكلش، واللي بعد الرقم مش رقم تاني */
    var phoneRe = new RegExp(
      "(^|[^0-9٠-٩۰-۹０-９+])(?:رقمه|رقمها|الرقم|رقم|واتسابه|واتسابها|واتساب|" +
      "تليفونه|تليفونها|تليفون|موبايله|موبايلها|موبايل)?[\\s:：\\-]*(" +
      /* البادئة نفسها ممكن تكون بأرقام عربية/فارسية/عريضة
         («٠١٠…» جوه الاسم) زي باقي الرقم، وإلا الرقم يفضل
         محفوظ جوه الاسم وخانة الواتساب فاضية */
      "(?:\\+[2٢۲２][0٠۰０]|[0٠۰０]{2}[2٢۲２][0٠۰０])[ .()\-]*[1١۱１](?:[ .()\-]*[0-9٠-٩۰-۹０-９]){9}" +
      "|[0٠۰０][1١۱１](?:[ .()\-]*[0-9٠-٩۰-۹０-９]){9}" +
      /* كود مصر العاري (20100…) والمشترك العاري من غير صفر
         (100…) جوه الاسم بيتنقلوا لخانتهم زي +20 و01 بالظبط،
         بس لو بادئة موبايل مصري صالحة فعلاً (010/011/012/015)
         وحدودهم واضحة: قبلهم مش رقم (شرط البادئة فوق) وبعدهم
         مش رقم (النظرة السالبة تحت)، فتاريخ أو مبلغ أو رقم
         طلب شبه الرقم ما يتلقطش إلا لو رقم موبايل صالح */
      (ccNow === "20"
        ? "|[2٢۲２][0٠۰０][ .()\-]*[1١۱１][0٠۰０1١۱１2٢۲２5٥۵５](?:[ .()\-]*[0-9٠-٩۰-۹０-９]){8}" +
          "|[1١۱１][0٠۰０1١۱１2٢۲２5٥۵５](?:[ .()\-]*[0-9٠-٩۰-۹０-９]){8}"
        : "") +
      "|(?:\\+|[0٠۰０]{2})(?:[ .()\-]*[0-9٠-٩۰-۹０-９]){8,15}" +
      (ccNow !== "20" ? "|[0٠۰０](?:[ .()\-]*[0-9٠-٩۰-۹０-９]){7,10}" : "") +
      ")(?![0-9٠-٩۰-۹０-９])", "g");
    var phonesInName = [], phoneMatch;
    while((phoneMatch = phoneRe.exec(cdata.name)) !== null){
      var pd = canonicalPhone(phoneMatch[2]
        .replace(/[٠-٩]/g, function(ch){
          return String(ch.charCodeAt(0) - 0x0660); })
        .replace(/[۰-۹]/g, function(ch){
          return String(ch.charCodeAt(0) - 0x06F0); })
        .replace(/[０-９]/g, function(ch){
          return String(ch.charCodeAt(0) - 0xFF10); }));
      if(phonesInName.indexOf(pd) < 0) phonesInName.push(pd);
    }
    if(phonesInName.length > 1){
      release();
      toast("الاسم فيه رقمين " + phonesInName.join(" و") +
        " — شيل اللي مش صح منهم");
      return;
    }
    if(phonesInName.length){
      var nameOnly = cdata.name.replace(phoneRe,
          function(m, prefix){ return prefix + " "; })
        .replace(/\(\s*\)/g, " ")
        .replace(/\s+/g, " ").trim()
        .replace(/^[\s:：\-–—()\[\]{}،,;؛\/\\|]+/, "")
        .replace(/[\s:：\-–—()\[\]{}،,;؛\/\\|]+$/, "");
      if(!nameOnly){
        release();
        toast("اكتب اسم العميل، الرقم مكانه خانة الواتساب");
        return;
      }
      var phoneDigits = phonesInName[0];
      if(cdata.phone && canonicalPhone(cdata.phone) !== phoneDigits){
        release();
        toast("الاسم فيه رقم " + phoneDigits +
          " فيه رقمين، شيل اللي مش صح");
        return;
      }
      cdata.name = nameOnly;
      if(!cdata.phone) cdata.phone = phoneDigits;
    }
    /* رقم شبه تليفون مصري بس ناقص أو زايد رقم («0109999999»)
       كان بيتحفظ جوه الاسم أو في خانة الواتساب بصمت، وبعدين
       الواتساب ما يشتغلش والرقم ضايع جوه الاسم. أول ضغطة
       تحذّر بالرقم نفسه، والتانية تحفظ لو أحمد متأكد إنه
       مقصود كده، وتغيير الرقم بعد التحذير يحذّر من جديد. */
    if(cleanCountryCode((state.settings || {}).countryCode || "20") === "20"){
      var nearPhone = function(text){
        var latin = String(text || "")
          .replace(/[٠-٩]/g, function(ch){
            return String(ch.charCodeAt(0) - 0x0660); })
          .replace(/[۰-۹]/g, function(ch){
            return String(ch.charCodeAt(0) - 0x06F0); })
          .replace(/[０-９]/g, function(ch){
            return String(ch.charCodeAt(0) - 0xFF10); });
        var seqs = latin.match(/\+?\d(?:[ .-]?\d)*/g) || [];
        for(var si = 0; si < seqs.length; si++){
          var d = seqs[si].replace(/\D/g, "");
          if(/^01\d{7,8}$/.test(d) || /^01\d{10,11}$/.test(d) ||
             /^201\d{7,8}$/.test(d) || /^201\d{10}$/.test(d) ||
             /^00201\d{7,8}$/.test(d) || /^00201\d{10}$/.test(d))
            return seqs[si].trim();
        }
        return "";
      };
      var nearInName = nearPhone(cdata.name);
      var nearInField = nearInName ? "" : nearPhone(cdata.phone);
      var nearFound = nearInName || nearInField;
      if(nearFound &&
         !warnConfirmedReady(form, "nearPhoneConfirmed", nearFound)){
        /* نفس الرقم هيعدي على فحص الرقم المشبوه تحت: تأكيد
           واحد يكفي، ما يطلبش «اضغط حفظ تاني» مرتين لنفس
           الرقم فيحتاج الحفظ 3 ضغطات */
        if(nearInField)
          warnConfirmedReady(form, "badPhoneConfirmed",
             cdata.phone);
        release();
        toast("⚠️ الرقم «" + nearFound + "» شكله ناقص أو زايد رقم — " +
          (nearInName
            ? "اكتبه في خانة الواتساب"
            : "راجع رقم الواتساب قبل الحفظ") +
          "، اضغط حفظ تاني لو متأكد");
        if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
        return;
      }
    }
    /* رقم واتساب مستحيل أو ناقص («123» أو «123456» أو مصري
       ناقص رقم) كان بيتحفظ بصمت وبعدين الواتساب ما يشتغلش
       والعميل ما يوصلش: القياس على الرقم قبل تزويد كود
       الدولة (customerPhoneSuspicious)، أول ضغطة تحذّر
       والتانية تحفظ لو مقصود، زي الرقم الناقص فوق */
    if(cdata.phone){
      if(customerPhoneSuspicious(cdata.phone)){
        if(!warnConfirmedReady(form, "badPhoneConfirmed", cdata.phone)){
          release();
          toast("⚠️ رقم الواتساب «" + cdata.phone +
            "» شكله غلط — راجعه، اضغط حفظ تاني لو متأكد");
          if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
          return;
        }
      }
    }
    /* بند ٢١: نفس الاسم مرتين بيقسّم بيانات العميل على سجلين،
       في الإضافة وفي التعديل على حد سواء */
    {
      var dupC = state.customers.some(function(c){
        return c.id !== id &&
          nameMatchKey(c.name) === nameMatchKey(cdata.name);
      });
      if(dupC){
        release();
        toast("فيه عميل اسمه «" + cdata.name + "» موجود أصلاً، عدّله من مكانه.");
        return;
      }
    }
    /* الدخول برقم الواتساب وكلمة المرور معاً: تعديل رقم عميل
       لرقم عميل تاني بنفس كلمة المرور كان بيخلي واحد منهم
       ما يتنشرش وما يعرفش يدخل، فالحفظ يقف قبل أي تعديل */
    var custPhoneNorm = cdata.phone ? normalizePhone(cdata.phone) : "";
    var custPwValid = function(v){
      return typeof portalPasswordValid === "function"
        ? portalPasswordValid(v)
        : typeof v === "string" &&
            Array.from(v).length >= 10 &&
            Array.from(v).length <= 64;
    };
    /* المقارنة بالمطبّع زي النشر والدخول بالظبط: كلمة بأرقام
       عربية وكلمة بأرقام إنجليزية نفس كلمة المرور، فالتصادم
       ما يعديش من فحص النموذج ويوقف نشر العميلين بصمت */
    var custPwNorm = function(v){
      return typeof portalNormalizePassword === "function"
        ? portalNormalizePassword(v) : String(v == null ? "" : v);
    };
    if(id && custPhoneNorm){
      var editingCust = findCustomer(id);
      if(editingCust && custPwValid(editingCust.portalPassword) &&
         state.customers.some(function(x){
           return x.id !== id &&
             normalizePhone(x.phone) === custPhoneNorm &&
             custPwNorm(x.portalPassword) ===
               custPwNorm(editingCust.portalPassword);
         })){
        release();
        toast("فيه عميل تاني بنفس الرقم وكلمة المرور");
        return;
      }
    }
    /* رقم الواتساب مسجل لعميل تاني (بأي صيغة: 01 أو +20 أو
       أرقام عربية، المقارنة بالصيغة الموحدة): أول ضغطة تنبّه
       باسم العميل التاني، والتانية تحفظ لو قصدُه نفس الرقم
       لعميلين، وتغيير الرقم بعد التنبيه ينبّه من جديد */
    if(custPhoneNorm && custPhoneNorm.length >= 8 &&
       custPhoneNorm.length <= 15){
      var dupPhoneOwners = state.customers.filter(function(x){
        return x.id !== id &&
          normalizePhone(x.phone) === custPhoneNorm;
      });
      if(dupPhoneOwners.length){
        var dupPhoneKey = custPhoneNorm + "|" +
          dupPhoneOwners.map(function(x){ return x.id; }).join(",");
        if(!warnConfirmedReady(form, "dupPhoneConfirmed", dupPhoneKey)){
          release();
          toast("⚠️ الرقم ده مسجل لعميل تاني: «" +
            dupPhoneOwners.map(function(x){ return x.name; })
              .join("» و«") +
            "» — اضغط حفظ تاني لو قصدك نفس الرقم لعميلين");
          if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
          return;
        }
      }
    }
    /* عميل عنده طلب تجديد معلّق مدفوع وتعديل رقمه: الطلب
       مربوط برقمه الحالي، وتغيير الرقم ممكن يخفيه من
       «التجديدات» لحد ما الرقم يرجع. أول ضغطة تنبّه
       والتانية تحفظ، وتغيير الرقم بعد التنبيه ينبّه من
       جديد. نفس الرقم بصيغة تانية مش تغيير فما ينبّهش */
    if(id){
      var pendPhoneCust = findCustomer(id);
      var pendPhoneEntries = pendPhoneCust
        ? pendingRenewalsForCustomer(id) : [];
      var origPhoneVal = form.dataset.origPhone !== undefined
        ? form.dataset.origPhone
        : (pendPhoneCust ? pendPhoneCust.phone : "");
      if(pendPhoneEntries.length && pendPhoneCust &&
         cdata.phone !== origPhoneVal &&
         normalizePhone(cdata.phone) !==
           normalizePhone(pendPhoneCust.phone)){
        var pendPhoneKey = id + "|" +
          normalizePhone(pendPhoneCust.phone) + "|" +
          normalizePhone(cdata.phone) + "|" +
          pendPhoneEntries.map(function(e){
            return e.id; }).join(",");
        if(!warnConfirmedReady(form, "pendingPhoneConfirmed", pendPhoneKey)){
          release();
          toast("⚠️ العميل عنده " + pendPhoneEntries.length +
            " طلب تجديد معلّق مدفوع، وتغيير الرقم ممكن يخفي طلب التجديد المعلّق، اضغط حفظ تاني لو متأكد");
          if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
          return;
        }
      }
    }
    /* عميل جديد من غير رقم واتساب: الرقم لازم، ولو أحمد ضغط
       «تخطي» يتعمل عادي من غير رقم. من غير تخطي الحفظ يقف
       والنموذج يفضل زي ما هو تحت التنبيه. تعديل عميل قائم
       ما يتلمسش. */
    /* مسح رقم عميل قائم: نفس وقفة التخطي، وإلا المسح
       بالغلط يقطع دخوله ويخفي طلباته المعلقة بصمت */
    var clearingPhone = id && !cdata.phone &&
      form.dataset.origPhone;
    if((!id && !cdata.phone || clearingPhone) &&
       form.dataset.skipPhone !== "1"){
      release();
      /* أحمد: «خلي دي رقم الواتساب وتحتّها تخطي» — عنوان
         وزر تخطي تحته على طول، من غير جملة شرح */
      openModal("رقم الواتساب",
        '<div class="actions">' +
          '<button class="btn btn-primary" type="button" ' +
            'data-action="skip-customer-phone">تخطي</button>' +
          '<button class="btn" type="button" ' +
            'data-action="close-modal">رجوع</button>' +
        "</div>");
      return;
    }
    if(id){
      var c = findCustomer(id);
      if(c){
        var oldName = c.name;
        var oldPhone = c.phone;
        /* خانة ما اتلمستش في النموذج وقيمتها اتغيرت
           بالمزامنة وهو مفتوح: الجديد يفضل، ما يرجعش
           القديم بصمت فوق تعديل الجهاز التاني */
        Object.keys(cdata).forEach(function(k){
          var orig = k === "name" ? form.dataset.origName
            : k === "phone" ? form.dataset.origPhone : undefined;
          if(orig !== undefined && cdata[k] === orig &&
             c[k] !== orig) return;
          c[k] = cdata[k];
        });
        /* رقم اتغير فعلاً في الحفظ ده: الرقم السابق يفضل
           مرشح فك داخلي 7 أيام فطلب تجديد مدفوع اتبعت بيه
           ولسه ما اتعالجش يبان ويتأكد، مش يختفي */
        if(typeof portalRememberPrevPhone === "function")
          portalRememberPrevPhone(c, oldPhone, c.phone);
        state.subscriptions.forEach(function(x){
          if(x.customerId === c.id) x.customerName = c.name;
        });
        /* بيع قديم بلا معرّف واسمه معكوس/من غير مسافة يتبع
           التسمية زي ما saleBelongsToCustomer بيحسبه ديناً
           عليه، بشرط ما فيش عميل تاني بيطابق اسم البيع */
        (state.sales || []).forEach(function(x){
          if(x.customerId === c.id ||
             (!x.customerId &&
              saleNameMatch(x.customerName, oldName) &&
              !state.customers.some(function(o){
                return o.id !== c.id &&
                  saleNameMatch(x.customerName, o.name);
              }))){
            x.customerName = c.name;
            x.customerId = c.id;
          }
        });
      }
      if(c) openCustomers[c.id] = true;
      save("اتحفظ ✅");
    } else {
      cdata.id = uid(); cdata.notes = "";
      /* كلمة مرور متابعة من أول لحظة، ما تستناش تطبيع تحميل جاي.
         ولو الرقم مستخدم لعميل تاني، الكلمة المتولدة ما تخبطش
         في كلمته وإلا واحد منهم ما يعرفش يدخل */
      if(typeof portalNewPassword === "function"){
        cdata.portalPassword = portalNewPassword();
        var pwClash = function(){
          return !!custPhoneNorm && state.customers.some(function(x){
            return normalizePhone(x.phone) === custPhoneNorm &&
              custPwNorm(x.portalPassword) ===
                custPwNorm(cdata.portalPassword);
          });
        };
        var pwTries = 0;
        while(pwClash() && pwTries++ < 100)
          cdata.portalPassword = portalNewPassword();
        if(pwClash()){
          release();
          toast("ما اتولدتش كلمة مرور، حاول تاني");
          return;
        }
      }
      state.customers.push(cdata);
      openCustomers[cdata.id] = true;
      /* العميل الجديد يفتح فورم اشتراكه على طول والعميل مختار
         جاهز، بدل ما يدور عليه في العملاء عشان يضيف اشتراكه */
      save("اتضاف العميل ✅", function(){
        goto("customers");
        subForm(null, cdata.id);
      });
    }
    return;
  }
  if(kind === "sub"){
    if(id && !findSub(id)){
      release(); toast("السجل ده مش موجود"); return;
    }
    var customer = findCustomer(String(fd.get("customerId")));
    /* تعديل اشتراك عميله اتحذف واختياره لسه زي ما هو: يفضل
       باسمه المحفوظ بدل ما الحفظ يقف أو يتنقل لعميل تاني */
    var keepDeletedCustomer = !customer && id &&
      findSub(id) && findSub(id).customerId ===
        String(fd.get("customerId"));
    if(!customer && !keepDeletedCustomer){
      release();
      toast("اختار العميل من النتائج تحت");
      return;
    }
    var subPlatTyped = stripBidiControls(fd.get("platform")).trim();
    var price = num(fd.get("price"));
    var isPaid = !!fd.get("paid");
    var start = String(fd.get("start")||""), end = String(fd.get("end")||"");
    if(!subPlatTyped || !normalizeText(subPlatTyped) ||
        !validDateStr(start) || !validDateStr(end)){
      release(); toast("اكتب المنصة والتواريخ"); return;
    }
    if(end < start){ release(); toast("تاريخ الانتهاء قبل البداية، راجعه"); return; }
    if(end === start){ release(); toast("تاريخ الانتهاء لازم بعد البداية"); return; }
    if(price < 0){ release(); toast("السعر مينفعش يكون سالب"); return; }
    if(moneyTooBig(fd.get("price"))){
      release(); toast("سعر الاشتراك كبير قوي، راجعه"); return;
    }
    if(!moneyTextOk(fd.get("price"))){
      release(); toast("اكتب سعر الاشتراك برقم"); return;
    }
    var existingSub = id ? findSub(id) : null;
    if(end > addMonths(todayStr(), 120) &&
        !(existingSub && existingSub.end === end)){
      release();
      toast("تاريخ الانتهاء بعيد قوي، راجعه");
      return;
    }
    /* بداية من أكتر من 10 سنين (غلطة سنة زي 1026 غالباً):
       أول ضغطة تحذّر والتانية تحفظ، وتعديل اشتراك قديم
       بنفس بدايته ما يتعطّلش */
    if(start < addMonths(todayStr(), -120) &&
        !(existingSub && existingSub.start === start) &&
        !warnConfirmedReady(form, "oldDateConfirmed",
          "sub|" + (id || "") + "|" + start + "|" + end)){
      toast("⚠️ تاريخ بداية الاشتراك " + fmtDate(start) +
        " قديم قوي، اضغط حفظ تاني لو متأكد");
      if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
      release();
      return;
    }
    var subWarn = bigAmountWarnings(
      existingSub && price === num(existingSub.price)
        ? [] : [["سعر الاشتراك", price]]);
    if(subWarn.length && !warnBeforeSave(form,
        "sub|" + (id || "") + "|" + (customer ? customer.id : String(fd.get("customerId") || "")) + "|" + subPlatTyped + "|" + start + "|" + end + "|" + price + "|" + (isPaid ? 1 : 0), subWarn.join("، "), "حفظ", "احفظ")){
      release(); return;
    }
    /* اشتراك عنده طلب تجديد معلّق مدفوع وتعديله بيغيّر
       منصته أو بينقله لعميل تاني: الطلب ممكن يبقى غير
       صالح أو يتسعّر بباقة المنصة الجديدة. أول ضغطة
       تنبّه والتانية تحفظ، وأي تغيير بعد التنبيه ينبّه
       من جديد. تعديلات تانية على نفس الاشتراك تعدي
       عادي من غير تنبيه */
    if(existingSub){
      var pendSubEntries = pendingRenewalsForSub(existingSub.id);
      var pendPlatChanged = !samePlatformName(
        subPlatformName(existingSub), subPlatTyped);
      var pendCustChanged = !!customer &&
        existingSub.customerId !== customer.id;
      if(pendSubEntries.length &&
         (pendPlatChanged || pendCustChanged)){
        var pendSubKey = existingSub.id + "|" +
          existingSub.customerId + "|" +
          (customer ? customer.id : "") + "|" +
          subPlatformName(existingSub) + "|" + subPlatTyped +
          "|" + pendSubEntries.map(function(e){
            return e.id; }).join(",");
        if(!warnConfirmedReady(form, "pendingSubConfirmed", pendSubKey)){
          release();
          toast("⚠️ الاشتراك عنده " + pendSubEntries.length +
            " طلب تجديد معلّق مدفوع، و" +
            (pendCustChanged && pendPlatChanged
              ? "النقل وتغيير المنصة هيأثروا على طلب التجديد المعلّق"
              : pendCustChanged
                ? "النقل هيخلي طلب التجديد المعلّق غير صالح"
                : "تغيير المنصة هيأثر على طلب التجديد المعلّق") +
            " — لو متأكد اضغط حفظ تاني");
          if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
          return;
        }
      }
    }
    /* تعديل بداية/نهاية اشتراك اتجدد بيكسر ترتيب فتراته:
       بداية بعد فترة تجديد تنقل الإنشاء لشهر بعدها، ونهاية
       قبل تاريخ آخر فترة تخلي المالية تعرض تجديداً بعد
       الانتهاء. أول ضغطة تحذّر والتانية تحفظ */
    if(existingSub && (start !== existingSub.start ||
        end !== existingSub.end)){
      var periodDates = (existingSub.history || [])
        .filter(function(h){
          return String(h.type || "").trim() !== "دفع" &&
            validDateStr(h.date); })
        .map(function(h){ return h.date; }).sort();
      var laterPeriods = periodDates.slice(1);
      var dateWarn = [];
      if(laterPeriods.length && start > laterPeriods[0])
        dateWarn.push("البداية " + fmtDate(start) +
          " بعد فترة تجديد بتاريخ " + fmtDate(laterPeriods[0]));
      if(periodDates.length &&
         end < periodDates[periodDates.length - 1])
        dateWarn.push("النهاية " + fmtDate(end) +
          " قبل تاريخ آخر فترة " +
          fmtDate(periodDates[periodDates.length - 1]));
      if(dateWarn.length && !warnBeforeSave(form,
          "sub-dates|" + existingSub.id + "|" + start + "|" + end,
          dateWarn.join("، ") +
            "، فترتيب الفترات والمالية هيتلخبطوا",
          "حفظ", "احفظ")){
        release(); return;
      }
    }
    var accId = String(fd.get("accountId")||"");
    var acc2 = accId ? findAccount(accId) : null;
    /* منصة مكررة بالاسم (استيراد): تعديل اشتراك قائم أو اختيار
       حساب عليها ما ينقلش الاشتراك لأول منصة بنفس الاسم بصمت */
    var plat2 = null;
    var existingPlat = existingSub
      ? findPlatform(existingSub.platformId) : null;
    if(existingPlat && samePlatformName(existingPlat.name, subPlatTyped))
      plat2 = existingPlat;
    if(!plat2 && acc2){
      var accPlat2 = findPlatform(acc2.platformId);
      if(accPlat2 && samePlatformName(accPlat2.name, subPlatTyped))
        plat2 = accPlat2;
    }
    var plat2WasNew = !plat2 && !(state.platforms || []).some(
      function(p){ return samePlatformName(p.name, subPlatTyped); });
    if(!plat2) plat2 = ensurePlatform(subPlatTyped);
    plat2.active = true;
    /* اختيار «من غير باقة محددة» يثبت في الجديد والتعديل:
       اشتراك بلا باقة ما يتربطش بأول باقة لوحده، ومنصة
       اتحذفت كل باقاتها ما ترجعلهاش باقة. الاستثناء الوحيد
       منصة لسه متعملة في الحفظ ده بباقاتها الجاهزة، فأول
       باقة فيها هي باقة الاشتراك زي ما كان */
    var plan = null;
    var chosenPlanId = String(fd.get("planId") || "");
    if(chosenPlanId){
      (plat2.plans || []).forEach(function(pl){
        if(pl.id === chosenPlanId) plan = pl;
      });
      if(!plan) state.platforms.forEach(function(p){
        if(plan || !samePlatformName(p.name, subPlatTyped)) return;
        (p.plans || []).forEach(function(pl){
          if(pl.id === chosenPlanId){ plan = pl; plat2 = p; }
        });
      });
    }
    if(!plan && chosenPlanId && existingSub &&
       existingSub.platformId === plat2.id)
      (plat2.plans || []).forEach(function(pl){
        if(pl.id === existingSub.planId) plan = pl;
      });
    if(!plan && !existingSub && plat2WasNew)
      plan = ensurePlan(plat2);
    /* حساب منصة تانية ما يتربطش بالاشتراك حتى لو كان مربوط قبل
       تغيير المنصة في التعديل؛ المرادفات (نتفليكس/Netflix) نفس المنصة.
       استثناء: اشتراك قائم وصل مربوطاً بحساب منصة مختلفة
       ومنصته ما اتغيرتش في التعديل ده — الربط يفضل زي ما هو
       بدل فكّه بصمت، وتغيير المنصة أو اختيار حساب تاني بيفكّه */
    if(acc2 && !samePlatformName(accountPlatformName(acc2), plat2.name) &&
       !(existingSub && existingSub.accountId === acc2.id &&
         samePlatformName(subPlatformName(existingSub), plat2.name)))
      acc2 = null;
    /* حساب موقوف ما يظهرش لاشتراك جديد أصلاً؛ لو وصل هنا من
       شاشة قديمة أو مزامنة، أول ضغطة تحذّر والتانية تحفظ زي
       المنتهي والممتلئ، والاشتراك القائم عليه تعديله ما يتعطّلش */
    /* كل تأكيد تحذير مربوط بالحساب نفسه وقيمته: تبديل الحساب
       في نفس الفورم يرجّع التحذير، مش يعدّي بتأكيد حساب تاني */
    if(acc2 && acc2.status === "paused" &&
       (!existingSub || existingSub.accountId !== acc2.id) &&
       !warnConfirmedReady(form, "pausedConfirmed", acc2.id)){
      toast("⚠️ حساب «" + acc2.name + "» موقوف دلوقتي" +
        " — لو متأكد إنه اشتغل، اضغط حفظ تاني");
      if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
      release();
      return;
    }
    /* حساب خلص (اتقفلت الشاشة وهو شغال أو اتغيّر من جهاز تاني):
       أول ضغطة تحذّر، والتانية تحفظ لو متأكد؛ والاشتراك القائم
       عليه أصلاً تعديله ما يتعطّلش */
    if(acc2 && validDateStr(acc2.end) && acc2.end < todayStr() &&
       (!existingSub || existingSub.accountId !== acc2.id) &&
       !warnConfirmedReady(form, "expiredConfirmed", acc2.id + "|" + acc2.end)){
      toast("⚠️ حساب «" + acc2.name + "» خلص يوم " + fmtDate(acc2.end) +
        " — اضغط حفظ تاني لو متأكد");
      if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
      release();
      return;
    }
    /* الاشتراك بيخلص بعد الحساب الرئيسي: أول ضغطة تحذّر
       والتانية تحفظ. تعديل اشتراك قائم بنفس نهايته ما يتعطّلش،
       والحساب المنتهي أصلاً تحذيره اللي فوق كفاية لربط جديد */
    if(acc2 && validDateStr(acc2.end) && acc2.end < end &&
       (acc2.end >= todayStr() ||
        (existingSub && existingSub.accountId === acc2.id)) &&
       !(existingSub && existingSub.accountId === acc2.id &&
         existingSub.end === end) &&
       !warnConfirmedReady(form, "accountEndConfirmed", acc2.id + "|" + acc2.end + "|" + end)){
      toast("⚠️ حساب «" + acc2.name + "» بيخلص يوم " +
        fmtDate(acc2.end) + "، قبل الاشتراك ما يخلص يوم " +
        fmtDate(end) + " — لو متأكد إنه هيتجدّد، اضغط حفظ تاني");
      if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
      release();
      return;
    }
    // حساب ممتلئ في فترة الاشتراك: أول ضغطة تحذّر، والتانية تحفظ
    var subSeatPeak = acc2 && acc2.seats
      ? accountSeatPeak(acc2.id, id || null, start, end) : 0;
    var subSeatKey = acc2 ? acc2.id + "|" + acc2.seats + "|" +
      start + "|" + end + "|" + subSeatPeak : "";
    if(acc2 && acc2.seats && subSeatPeak >= acc2.seats &&
       !warnConfirmedReady(form, "seatConfirmed", subSeatKey)){
      checkSeatWarn(id || null);
      if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
      release();
      return;
    }
    var subDur = inferDuration(start, end);
    if(id){
      var s = existingSub;
      if(s){
        var oldPrice = num(s.price), oldPaid = num(s.paid);
        var wasPaidFull = oldPaid >= oldPrice && oldPrice > 0;
        /* المنصة اتحذفت واتعملت تاني بنفس الاسم: المعرّف جديد
           لكنها نفس المنصة عند أحمد، فتعديل الاشتراك ما يفكش
           ربط باقته/حسابه المحذوفين بصمت لمجرد تغير المعرّف */
        var platformChanged = s.platformId !== plat2.id &&
          !(typeof samePlatformName === "function" &&
            samePlatformName(s.platformName || "", plat2.name || ""));
        /* باقة محذوفة واختيارها لسه زي ما هو على نفس المنصة:
           الربط والاسم والتكلفة يفضلوا، مش يتفكوا بصمت */
        var keepDeletedPlan = !plan && chosenPlanId &&
          s.planId === chosenPlanId && !platformChanged;
        var planChanged = !keepDeletedPlan &&
          (s.planId || "") !== (plan ? plan.id : "");
        /* فك الباقة على نفس المنصة بيخلي التكلفة المسجلة زي ما
           هي، وتغيير المنصة من غير باقة تكلفته صفر لحد ما تتحدد */
        var editPlanCost = plan ? num(plan.cost)
          : (platformChanged ? 0 : num(s.cost));
        if(customer){
          s.customerId = customer.id; s.customerName = customer.name;
        }
        s.platformId = plat2.id; s.platformName = plat2.name;
        if(!keepDeletedPlan){
          s.planId = plan ? plan.id : null;
          s.planName = plan ? plan.name : "";
        }
        if(platformChanged || planChanged) s.cost = editPlanCost;
        /* يوم التثبيت ومدة الفترة ما يتكتبوش من عمر الاشتراك
           كله مع أي تعديل: تجديد متأخر ثبّت يوم جديد (البداية
           5 والتجديد من 20) والتعديل كان بيرجّع التثبيت لـ5
           فيقصّر الشهر المدفوع، وشهري اتجدد مرتين كان بيبقى
           مدته 3 شهور فيتجدد 3 بسعر شهر. النهاية زي ما هي:
           التثبيت والمدة زي ما هما. النهاية اتغيرت في اشتراك
           اتجدد قبل كده: المدة تفضل وباقة مختلفة صريحة بس هي
           اللي تغيّرها، والتثبيت يمشي مع يوم النهاية الجديد
           إلا لو هي نهاية شهر مقصوصة من التثبيت القديم
           (31 يناير ← 28 فبراير) فيفضل 31. فترة واحدة بس:
           المدة من بدايتها لنهايتها زي ما كانت */
        var oldEndEdit = s.end, oldAnchorEdit = num(s.anchorDay);
        var oldDurValueEdit = num(s.durValue),
          oldDurUnitEdit = s.durUnit;
        var hasRenewalEdit = (s.history || []).some(function(h){
          return String(h.type || "").trim() === "تجديد"; });
        var lastPeriodDateEdit = "";
        (s.history || []).forEach(function(h){
          if(String(h.type || "").trim() !== "دفع" &&
             validDateStr(h.date)) lastPeriodDateEdit = h.date; });
        s.start = start; s.end = end; s.price = price;
        if(end === oldEndEdit){
          s.anchorDay = oldAnchorEdit ||
            subAnchorDay({ start:start, end:end }) || null;
          if(oldDurValueEdit > 0 &&
             (oldDurUnitEdit === "months" ||
              oldDurUnitEdit === "days")){
            s.durValue = oldDurValueEdit;
            s.durUnit = oldDurUnitEdit;
          }else{
            s.durValue = subDur.durValue; s.durUnit = subDur.durUnit;
          }
        }else{
          var endDayEdit = parseDate(end)
            ? parseDate(end).getDate() : 0;
          var endLastDayEdit = parseDate(end)
            ? new Date(parseDate(end).getFullYear(),
                parseDate(end).getMonth() + 1, 0).getDate() : 0;
          s.anchorDay = oldAnchorEdit && endDayEdit &&
              endDayEdit === Math.min(oldAnchorEdit, endLastDayEdit)
            ? oldAnchorEdit
            : (endDayEdit || oldAnchorEdit || null);
          if(planChanged && plan && num(plan.durValue) > 0 &&
             (plan.durUnit === "months" || plan.durUnit === "days")){
            s.durValue = num(plan.durValue);
            s.durUnit = plan.durUnit;
          }else if(hasRenewalEdit && oldDurValueEdit > 0 &&
             (oldDurUnitEdit === "months" ||
              oldDurUnitEdit === "days")){
            s.durValue = oldDurValueEdit;
            s.durUnit = oldDurUnitEdit;
          }else{
            var durBaseEdit = lastPeriodDateEdit &&
                lastPeriodDateEdit < end &&
                lastPeriodDateEdit >= start
              ? lastPeriodDateEdit : start;
            var editDur = inferDuration(durBaseEdit, end);
            s.durValue = editDur.durValue;
            s.durUnit = editDur.durUnit;
          }
        }
        /* حساب رئيسي محذوف واختياره لسه زي ما هو: الربط ولقطة
           تكلفته يفضلوا، مش يتفكوا بصمت مع أي تعديل تاني.
           تغيير المنصة أو اختيار «من غير حساب» بيفك فعلاً */
        var keepDeletedAcc = !acc2 && accId &&
          s.accountId === accId && !platformChanged;
        var oldAccountId = s.accountId || null;
        s.accountId = acc2 ? acc2.id : (keepDeletedAcc ? accId : null);
        /* تعديل اشتراك ملغي ما يرجّعوش شغال من ورا أحمد:
           الحالة تفضل ملغي زي ما هي لحد ما يضيف اشتراك جديد */
        /* المدفوع هو اللي اتدفع فعلاً: تعديل السعر ما بيكتبش
           مدفوع جديد من الهوا ولا بيمسح المسجل. علامة «دفع»
           بتسدّد الكل لو اتعلّمت دلوقتي على اشتراك ماكانش
           مدفوع بالكامل، أو لو السعر اترفع فوق المدفوع
           والعلامة اتشالت لوحدها وأحمد علّمها بنفسه بعدها
           (paidRechecked من النموذج). العلامة اللي فضلت
           متعلّمة من نفسها ما بتخترعش دفع، والتسديد ما
           بينقصش مدفوع مسجل أبداً */
        s.paid = (isPaid && (!wasPaidFull ||
          (form.dataset.paidRechecked === "1" &&
           price > oldPaid)))
          ? Math.max(oldPaid, price) : oldPaid;
        if(s.history && s.history.length){
          var last = null;
          for(var hi=s.history.length-1; hi>=0; hi--)
            if(String(s.history[hi].type || "").trim() !== "دفع"){
              last = s.history[hi]; break;
            }
          /* تاريخ آخر فترة قبل أي تحريك: نقل الحساب النهاردة
             ما يعيدش كتابة فترة بدأت قبل النهاردة */
          var lastOrigDate = last ? String(last.date || "") : "";
          /* تاريخ البداية هو تاريخ فترة الإنشاء في المالية:
             تعديله يحرّك الفترة معاه، وفترات التجديد بتفضل
             بتواريخها زي ما هي */
          for(var fi=0; fi<s.history.length; fi++){
            if(String(s.history[fi].type || "").trim() !== "دفع"){
              if(String(s.history[fi].type || "").trim() === "إنشاء")
                s.history[fi].date = start;
              break;
            }
          }
          if(last){
            /* فرق السعر والمدفوع بس، عشان الدفعات المنفصلة
               متتحسبش مرتين في الدخل. تخفيض السعر بأكتر من سعر
               آخر فترة بيكمّل على الفترات اللي قبلها بالعكس،
               بدل ما يقف عند صفر ويسيب مجموع الفترات أكبر من
               السعر الجديد فالمالية تخترع مدفوع ما اتدفعش */
            var priceDelta = price - oldPrice;
            if(priceDelta >= 0){
              last.price = num(last.price) + priceDelta;
            } else {
              var priceCut = -priceDelta;
              /* السعر الكلي أكبر من سعر آخر فترة = فيه دين
                 قديم مرحّل جواه: الخفض لحد الدين ده مسامحة
                 في القديم، فيتخصم من الفترات الأقدم الأول
                 وسعر الفترة الحالية ما يتلمسش، وإلا سعر
                 التجديد الافتراضي الجاي ينزل بلا سبب. اللي
                 يزيد عن الدين القديم بس يمشي بالعكس زي قبل */
              var carriedOld = Math.max(0,
                oldPrice - Math.max(0, num(last.price)));
              var oldCut = Math.min(priceCut, carriedOld);
              for(var oi=0; oi<s.history.length && oldCut>0; oi++){
                if(s.history[oi] === last) continue;
                if(String(s.history[oi].type || "").trim() === "دفع")
                  continue;
                var cutOld = Math.min(
                  Math.max(0, num(s.history[oi].price)), oldCut);
                s.history[oi].price =
                  Math.max(0, num(s.history[oi].price)) - cutOld;
                oldCut -= cutOld; priceCut -= cutOld;
              }
              for(var ci=s.history.length-1; ci>=0 && priceCut>0; ci--){
                if(String(s.history[ci].type || "").trim() === "دفع")
                  continue;
                var cutHere = Math.min(
                  Math.max(0, num(s.history[ci].price)), priceCut);
                s.history[ci].price =
                  Math.max(0, num(s.history[ci].price)) - cutHere;
                priceCut -= cutHere;
              }
            }
            last.paid = Math.max(0, num(last.paid) + (num(s.paid) - oldPaid));
            /* تسوية الباقي النهاردة تتسجل بتاريخ قبضها، مش بتاريخ
               فترة الإنشاء/التجديد القديمة */
            if(num(s.paid) > oldPaid){
              if(!Array.isArray(last.payLog)) last.payLog = [];
              last.payLog.push({ id:uid(), date:todayStr(),
                amount:num(s.paid) - oldPaid });
            }
            if(platformChanged || planChanged) last.cost = editPlanCost;
            if((oldAccountId || null) !== (s.accountId || null) &&
               lastOrigDate && lastOrigDate < todayStr()){
              /* نقل لحساب تاني النهاردة: فترة بدأت قبل النهاردة
                 تفضل على حسابها وتكلفتها وقتها، والحساب الجديد
                 يبدأ من الفترة الجاية. فترة قديمة من غير حقل
                 حساب تتثبت على الحساب القديم صراحة، وإلا
                 المالية كانت هتنسبها للحساب الجديد بأثر رجعي */
              if(last.accountId === undefined){
                last.accountId = oldAccountId;
                if(last.accountCost == null && oldAccountId){
                  var oldSnap = accountCostSnapshot(
                    findAccount(oldAccountId));
                  last.accountCost = oldSnap.cost;
                  last.accountCostSet = oldSnap.set;
                }
              }
            } else {
              last.accountId = acc2 ? acc2.id
                : (keepDeletedAcc ? accId : null);
              if(!keepDeletedAcc){
                var editSnap = accountCostSnapshot(acc2);
                last.accountCost = editSnap.cost;
                last.accountCostSet = editSnap.set;
              }
            }
          }
        }
      }
      if(customer) openCustomers[customer.id] = true;
      save("اتحفظ ✅").then(function(ok){
        if(!ok){ delete form.dataset.seatConfirmed;
          delete form.dataset.expiredConfirmed;
          delete form.dataset.accountEndConfirmed;
          delete form.dataset.pausedConfirmed; }
      });
    } else {
      state.subscriptions.push({
        id: uid(), customerId: customer.id, customerName: customer.name,
        platformId: plat2.id, platformName: plat2.name,
        planId: plan ? plan.id : null,
        planName: plan ? plan.name : "",
        durValue: subDur.durValue, durUnit: subDur.durUnit,
        start: start, end: end, price: price,
        cost: plan ? num(plan.cost) : 0,
        paid: isPaid ? price : 0, status: "active",
        /* يوم التثبيت بنفس استنتاج subAnchorDay: يوم البداية
           بس لو النهاية مقصوصة لآخر شهر أقصر، غير كده يوم
           النهاية اليدوية نفسها، وإلا التجديد يقصّر الفترة */
        anchorDay: subAnchorDay({ start:start, end:end }) || null,
        accountId: acc2 ? acc2.id : null, ref: "", notes: "",
        createdAt: new Date().toISOString(),
        history: [{ type:"إنشاء", date:start, price:price,
          cost:plan ? num(plan.cost) : 0,
          platformName: plat2.name,
          accountId: acc2 ? acc2.id : null,
          accountCost: accountCostSnapshot(acc2).cost,
          accountCostSet: accountCostSnapshot(acc2).set,
          paid:isPaid?price:0,
          payLog:isPaid&&price>0?[{id:uid(),date:todayStr(),amount:price}]:[] }]
      });
      openCustomers[customer.id] = true;
      save("اتضاف الاشتراك ✅ هيخلص " + fmtDate(end),
        function(){ goto("customers"); }).then(function(ok){
        if(!ok){ delete form.dataset.seatConfirmed;
          delete form.dataset.expiredConfirmed;
          delete form.dataset.accountEndConfirmed;
          delete form.dataset.pausedConfirmed; }
      });
    }
    return;
  }
  if(kind === "renew"){
    var rs = findSub(id);
    if(!rs){ release(); return; }
    /* ملغي ما يتجدّدش من ورا أحمد (شاشة قديمة أو إلغاء من جهاز
       تاني والمزامنة وصلت): التجديد كان بيرجّعه شغال وبيحسب
       باقي الملغي كأنه دين */
    if(String(rs.status || "") === "cancelled"){
      release();
      toast("الاشتراك ده ملغي");
      return;
    }
    var rPrice = num(fd.get("price"));
    var rEnd = String(fd.get("end") || "");
    if(!validDateStr(rEnd) || rEnd <= todayStr() || rEnd <= rs.end){
      release();
      toast("التجديد لازم يخلص بعد " + fmtDate(rs.end) + " وبعد النهاردة، راجع التاريخ");
      return;
    }
    if(rPrice < 0){ release(); toast("السعر مينفعش يكون سالب"); return; }
    var prevOwedCheck = Math.max(0, num(rs.price) - num(rs.paid));
    /* رصيد الدفع الزيادة يخصم من مستحق التجديد، فالمدفوع
       النقدي المطلوب أقل بسعر التجديد بقدر الرصيد */
    var prevCreditCheck = Math.max(0, num(rs.paid) - num(rs.price));
    var paidCheck = validateRenewPaid(fd.get("paidAmount"),
      Math.max(0, rPrice + prevOwedCheck - prevCreditCheck));
    if(!paidCheck.ok){ release(); toast(paidCheck.error); return; }
    var rPaidAmount = paidCheck.paid;
    if(moneyTooBig(fd.get("price"))){
      release(); toast("سعر التجديد كبير قوي، راجعه"); return;
    }
    if(!moneyTextOk(fd.get("price"))){
      release(); toast("اكتب سعر التجديد برقم"); return;
    }
    var renewWarn = bigAmountWarnings(
      [["سعر التجديد", rPrice], ["المدفوع", rPaidAmount]]);
    if(renewWarn.length && !warnBeforeSave(form,
        "renew|" + rs.id + "|" + rEnd + "|" + rPrice + "|" + rPaidAmount,
        renewWarn.join("، "), "تجديد", "جدّد")){
      release(); return;
    }
    /* التجديد على حساب رئيسي موقوف: النافذة بتحذّر، بس الحفظ
       كان بيعدي من أول ضغطة بعكس الممتلئ ونهاية الحساب — أول
       ضغطة تحذّر والتانية تجدّد زيهم */
    var renewPausedAcc = rs.accountId ? findAccount(rs.accountId) : null;
    if(renewPausedAcc && renewPausedAcc.status === "paused" &&
       !warnConfirmedReady(form, "pausedConfirmed", renewPausedAcc.id)){
      toast("⚠️ حساب «" + renewPausedAcc.name +
        "» موقوف دلوقتي، اضغط تجديد تاني لو اشتغل");
      if(submitBtn) submitBtn.textContent = "جدّد رغم كده";
      release();
      return;
    }
    /* تجديد منتهي على حساب ممتلئ بغيره بياخد مكان فوق الأماكن:
       أول ضغطة تحذّر والتانية تجدّد، زي الاشتراك الجديد */
    var renewSeatAcc = rs.accountId ? findAccount(rs.accountId) : null;
    var renewBase0 = rs.end > todayStr() ? rs.end : todayStr();
    var renewSeatPeak = renewSeatAcc && renewSeatAcc.seats
      ? accountSeatPeak(renewSeatAcc.id, rs.id, renewBase0, rEnd) : 0;
    var renewSeatKey = renewSeatAcc ? renewSeatAcc.id + "|" +
      renewSeatAcc.seats + "|" + renewBase0 + "|" + rEnd + "|" +
      renewSeatPeak : "";
    if(renewSeatAcc && renewSeatAcc.seats &&
       renewSeatPeak >= renewSeatAcc.seats &&
       !warnConfirmedReady(form, "seatConfirmed", renewSeatKey)){
      toast("⚠️ حساب «" + renewSeatAcc.name +
        "» ممتلئ في فترة التجديد (" + renewSeatPeak + " من " +
        renewSeatAcc.seats +
        ") — اضغط تجديد تاني لو فيه مكان");
      if(submitBtn) submitBtn.textContent = "جدّد رغم كده";
      release();
      return;
    }
    /* التجديد بيعدّي نهاية الحساب الرئيسي: أول ضغطة تحذّر
       والتانية تجدّد، زي تحذيرات الاشتراك الجديد */
    var renewAccWarn = rs.accountId ? findAccount(rs.accountId) : null;
    if(renewAccWarn && validDateStr(renewAccWarn.end) &&
       renewAccWarn.end < rEnd &&
       !warnConfirmedReady(form, "accountEndConfirmed", renewAccWarn.id + "|" + renewAccWarn.end + "|" + rEnd)){
      toast("⚠️ حساب «" + renewAccWarn.name + "» بيخلص يوم " +
        fmtDate(renewAccWarn.end) + "، قبل التجديد ما يخلص يوم " +
        fmtDate(rEnd) + " — اضغط تجديد تاني لو متأكد");
      if(submitBtn) submitBtn.textContent = "جدّد رغم كده";
      release();
      return;
    }
    var renewResult = applyRenewal(rs, rEnd, rPrice, rPaidAmount);
    if(!renewResult.ok){ release(); toast(renewResult.error); return; }
    save("اتجدّد ✅ هيخلص " + fmtDate(rs.end)).then(function(ok){
      if(!ok){ delete form.dataset.accountEndConfirmed;
        delete form.dataset.seatConfirmed;
        delete form.dataset.pausedConfirmed; }
    });
    return;
  }
  if(kind === "settings"){
    state.settings.countryCode = cleanCountryCode(fd.get("countryCode") || "20");
    var ccInput = document.getElementById("setCountry");
    if(ccInput) ccInput.value = state.settings.countryCode;
    state.settings.autoLockMinutes = 0;
    save("اتحفظت الإعدادات ✅", function(){ resetIdle(); });
    return;
  }
  if(kind === "change-password"){
    var current = String(fd.get("current")||""),
        next = ownPasswordNorm(String(fd.get("next")||"")),
        next2 = ownPasswordNorm(String(fd.get("next2")||""));
    var err = $("#pwError");
    function pwErr(m){ if(err) err.innerHTML = '<div class="error-box">'+esc(m)+"</div>"; }
    if(Array.from(next).length < 6){ release(); pwErr("الجديدة 6 حروف على الأقل"); return; }
    if(Array.from(next).length > 128){ release(); pwErr("الجديدة 128 حرف على الأكثر"); return; }
    if(!next.trim()){ release(); pwErr("الجديدة مينفعش تكون مسافات بس."); return; }
    if(next !== next2){ release(); pwErr("الكلمتين الجداد مش زي بعض."); return; }
    var oldSalt = vaultRecord.salt, oldWrapped = vaultRecord.wrappedKey,
        oldIter = vaultRecord.iterations,
        oldSyncPw = state.settings ? state.settings.syncPassword : "";
    /* قفل يدوي أثناء تغيير كلمة المرور بيلغيه: العدّاد بيتقارن
       قبل تبديل سجل الخزنة وقبل رسالة النجاح، فما يحصلش نجاح
       وهمي وكلمة المرور على الجهاز لسه القديمة */
    var pwLockGen = (typeof lockGeneration !== "undefined")
      ? lockGeneration : 0;
    function pwLocked(){
      return typeof lockGeneration !== "undefined" &&
        lockGeneration !== pwLockGen;
    }
    var pwGen = changePwGen;
    function pwCancelled(){ return changePwGen !== pwGen; }
    /* الحالية بصورتها الخام أولاً (خزنة قديمة بمسافة طرفية
       تفضل شغالة)، وبعدها المطبّعة زي فتح القفل بالظبط */
    function tryCurrent(pw){
      return deriveKek(pw, b64decode(vaultRecord.salt),
        vaultRecord.iterations).then(function(kek){
        return crypto.subtle.unwrapKey("raw",
          b64decode(vaultRecord.wrappedKey), kek, "AES-KW",
          {name:"AES-GCM", length:256}, true,
          ["encrypt","decrypt"]);
      });
    }
    tryCurrent(current).catch(function(err){
      var norm = ownPasswordNorm(current);
      if(norm === current) throw err;
      return tryCurrent(norm);
    }).then(function(){ return wrapDataKey(next); }, function(){
      throw new Error("wrong-current");
    }).then(function(w){
      return persistChain.then(function(){
        if(pwLocked() || !state) throw new Error("pw-locked");
        if(pwCancelled()) throw new Error("pw-cancelled");
        vaultRecord.salt = w.salt;
        vaultRecord.wrappedKey = w.wrappedKey;
        vaultRecord.iterations = PBKDF2_ITER;
        /* كلمة المزامنة بتتحدث مع كلمة الدخول في نفس الحفظ */
        if(typeof syncUseLoginPassword === "function")
          syncUseLoginPassword(next);
        /* اتقفل بعد تبديل السجل وقبل الحفظ: persist من غير
           حالة بيرجع ناجح من غير ما يكتب، فده مش نجاح —
           السجل يرجع للقديم والتغيير يتلغي */
        if(pwLocked() || !state){
          vaultRecord.salt = oldSalt;
          vaultRecord.wrappedKey = oldWrapped;
          vaultRecord.iterations = oldIter;
          throw new Error("pw-locked");
        }
        return persist();
      });
    }).then(function(){
      /* اتقفل والحفظ شغال واكتمل على الجهاز: ما فيش رسالة
         نجاح ولا رسم والتطبيق مقفول */
      if(pwLocked() || !state){ release(); return; }
      /* اتلغى بعد تبديل السجل والحفظ ما لحقش يقف: القديمة
         ترجع وتتحفظ، فالإلغاء يفضل إلغاء مش نجاح صامت */
      if(pwCancelled()){
        vaultRecord.salt = oldSalt;
        vaultRecord.wrappedKey = oldWrapped;
        vaultRecord.iterations = oldIter;
        if(state.settings) state.settings.syncPassword = oldSyncPw;
        return persist().then(function(){ release(); },
          function(){
            release();
            toast("ما اتلغاش التغيير، الجديدة شغالة");
          });
      }
      /* نجاح التغيير يقفل النموذج ويمسح خاناته قبل الرسم،
         فحفظ الخانات غير المحفوظة ما يرجّعش كلمات المرور */
      toggleChangePasswordForm(false);
      release(); render();
      if(typeof syncStop === "function" && typeof syncStart === "function"){
        try{ syncStop(); syncStart(); }catch(e){}
      }
      toast("اتغيّرت كلمة المرور ✅ " +
        "خلّي الموحدة زيها واعمل نسخة احتياطية");
    }).catch(function(e){
      release();
      if(e && e.message === "pw-cancelled"){
        /* اتلغى قبل أي كتابة: القديمة لسه شغالة والنموذج
           مقفول أصلاً، مفيش خطأ يتعرض */
        return;
      }
      if(e && e.message === "pw-locked"){
        /* اتلغى بالقفل قبل أي كتابة: القديمة لسه شغالة،
           ومفيش نموذج يتعرض عليه خطأ والتطبيق مقفول */
        return;
      }
      if(e && e.message === "wrong-current"){
        pwErr("كلمة المرور الحالية غلط.");
      } else {
        /* الحفظ فشل: كلمة المرور القديمة لسه هي الشغالة */
        vaultRecord.salt = oldSalt;
        vaultRecord.wrappedKey = oldWrapped;
        vaultRecord.iterations = oldIter;
        if(state && state.settings)
          state.settings.syncPassword = oldSyncPw;
        pwErr("ما اتحفظتش كلمة المرور الجديدة، القديمة شغالة");
      }
    });
    return;
  }
  if(kind === "sale"){
    var sAmt = num(fd.get("amount"));
    var sPaid = num(fd.get("paid"));
    var sDate = String(fd.get("date") || "");
    if(!validDateStr(sDate)) sDate = todayStr();
    var sCust = stripBidiControls(fd.get("customerName")).trim();
    /* اسم منصة مكتوب بصيغة تانية (netflix) يتحفظ بصيغته
       المسجلة، فربح الخدمة ما يتقسمش سطرين في المالية */
    var sService = canonicalPlatformName(
      stripBidiControls(fd.get("service")).trim());
    if(!sService){ release(); toast("اكتب اسم الخدمة أو الباقة"); return; }
    if(moneyTooBig(fd.get("amount")) || moneyTooBig(fd.get("paid"))){
      release(); toast("المبلغ كبير قوي، راجعه"); return;
    }
    if(!moneyTextOk(fd.get("amount")) || !moneyTextOk(fd.get("paid"))){
      release(); toast("اكتب المبلغ والمدفوع بأرقام"); return;
    }
    if(!(sAmt > 0)){ release(); toast("اكتب مبلغ البيع"); return; }
    if(sPaid < 0){
      release(); toast("المدفوع مينفعش يكون سالب"); return;
    }
    /* دفع زيادة عن مبلغ البيع كان بيقصّ عند المبلغ والزيادة
       تضيع بصمت: أول ضغطة تقول الزيادة كام ومش هتتسجل،
       والتانية تسجّل بالمبلغ زي ما كان */
    var saleWarn = bigAmountWarnings(
      [["مبلغ البيع", sAmt], ["المدفوع", sPaid]]);
    if(sPaid > sAmt)
      saleWarn.push("المدفوع " + money(sPaid) +
        " أكبر من مبلغ البيع " + money(sAmt) + "، والزيادة " +
        money(sPaid - sAmt) + " مش هتتسجل");
    if(saleWarn.length && !warnBeforeSave(form,
        "sale|" + sDate + "|" + sCust + "|" + sService + "|" + sAmt + "|" + sPaid + "|" + String(fd.get("notes") || "").trim(),
        saleWarn.join("، "), "تسجيل", "سجّل")){
      release(); return;
    }
    if(sPaid > sAmt) sPaid = sAmt;
    /* تاريخ بيع لسه مجاش (غلطة سنة/شهر غالباً): الباقي كان
       بيتحسب دين من دلوقتي والدفعة بتظهر في يوم مستقبلي — أول
       ضغطة تحذّر بنفس التاريخ، وتغيير التاريخ يحذّر من جديد */
    if(sDate > todayStr() && !warnConfirmedReady(form, "futureConfirmed", sDate + "|" + sCust + "|" + sService + "|" + sAmt + "|" + sPaid)){
      toast("⚠️ تاريخ البيع " + fmtDate(sDate) +
        " التاريخ لسه مجاش، اضغط تسجيل تاني لو متأكد");
      if(submitBtn) submitBtn.textContent = "سجّل رغم كده";
      release();
      return;
    }
    /* وتاريخ من أكتر من 10 سنين (غلطة سنة) زي المستقبلي */
    if(sDate < addMonths(todayStr(), -120) &&
        !warnConfirmedReady(form, "oldDateConfirmed", sDate + "|" + sCust + "|" + sService + "|" + sAmt + "|" + sPaid)){
      toast("⚠️ تاريخ البيع " + fmtDate(sDate) +
        " قديم قوي، اضغط تسجيل تاني لو متأكد");
      if(submitBtn) submitBtn.textContent = "سجّل رغم كده";
      release();
      return;
    }
    state.sales.push({
      id: uid(), date: sDate, customerName: sCust,
      customerId: saleCustomerIdFor(sCust), service: sService,
      amount: sAmt, paid: sPaid, notes: String(fd.get("notes") || "").trim(),
      createdAt: new Date().toISOString()
    });
    save("اتسجل البيع ✅", function(){ goto("finance"); });
    return;
  }
  if(kind === "sub-payment"){
    var psub = findSub(id);
    if(!psub){ release(); return; }
    if(String(psub.status || "") === "cancelled"){
      release(); toast("الاشتراك ده ملغي، الباقي مش مستحق"); return;
    }
    var subAddPay = num(fd.get("amount"));
    if(moneyTooBig(fd.get("amount"))){
      release(); toast("المبلغ كبير قوي، راجعه"); return;
    }
    if(!moneyTextOk(fd.get("amount"))){
      release(); toast("اكتب المبلغ المدفوع برقم"); return;
    }
    if(!(subAddPay > 0)){ release(); toast("اكتب المبلغ المدفوع"); return; }
    var subOwedBefore = Math.max(0, num(psub.price) - num(psub.paid));
    if(subOwedBefore <= 0.005){
      release(); toast("الاشتراك ده مدفوع بالكامل"); return;
    }
    /* نفس تحذيرات تسجيل دفع البيع: 7 أرقام أول ضغطة تحذّر
       والتانية تسجّل، والزيادة عن الباقي ما تتسجلش */
    var subPayWarn = bigAmountWarnings(
      [["المبلغ المدفوع", subAddPay]]);
    if(subPayWarn.length && !warnBeforeSave(form,
        "sub-payment|" + psub.id + "|" + subAddPay + "|" + subOwedBefore, subPayWarn.join("، "),
        "تسجيل", "سجّل")){
      release(); return;
    }
    var subRecorded = Math.min(subAddPay, subOwedBefore);
    /* اشتراك قديم من غير سجل فترات (أو دفعات بس): فترته
       الأصلية تتكتب صراحة بنفس أرقامها قبل الدفعة، زي
       التجديد، وإلا مدفوعه القديم يختفي من المالية */
    var subPayHasPeriod = (psub.history || []).some(function(h){
      return String(h.type || "").trim() !== "دفع";
    });
    if(!subPayHasPeriod){
      var subHistPaid = (psub.history || []).reduce(function(t, h){
        return t + Math.max(0, num(h.paid));
      }, 0);
      if(!Array.isArray(psub.history)) psub.history = [];
      psub.history.push({ type:"إنشاء",
        date:validDateStr(psub.start) ? psub.start : "",
        price:Math.max(0, num(psub.price)),
        cost:(typeof financeSubCost === "function")
          ? financeSubCost(psub) : Math.max(0, num(psub.cost)),
        paid:Math.max(0, num(psub.paid) - subHistPaid),
        accountId:psub.accountId || null,
        accountCost:null, accountCostSet:false,
        platformName:subPlatformName(psub) });
    }
    /* الدفعة على آخر فترة وبتاريخ قبضها النهاردة، زي تسوية
       الباقي من تعديل الاشتراك، فتظهر في «مين دفع النهاردة»
       بتاريخ الدفع مش بتاريخ الفترة القديمة */
    var subLastPeriod = null;
    (psub.history || []).forEach(function(h){
      if(String(h.type || "").trim() !== "دفع") subLastPeriod = h;
    });
    if(subLastPeriod){
      subLastPeriod.paid =
        Math.max(0, num(subLastPeriod.paid)) + subRecorded;
      if(!Array.isArray(subLastPeriod.payLog))
        subLastPeriod.payLog = [];
      subLastPeriod.payLog.push({ id:uid(), date:todayStr(),
        amount:subRecorded });
    }
    psub.paid = num(psub.paid) + subRecorded;
    if(psub.customerId) openCustomers[psub.customerId] = true;
    save(subAddPay > subOwedBefore
      ? "اتسجل الدفع ✅ " + money(subOwedBefore) + " بس، ده الباقي كله"
      : subRecorded >= subOwedBefore - 0.005
        ? "اتسجل الدفع ✅ خلاص مفيش باقي"
        : "اتسجل الدفع ✅ الباقي " +
          money(subOwedBefore - subRecorded));
    return;
  }
  if(kind === "sale-payment"){
    var ps = findSale(id);
    if(!ps){ release(); return; }
    /* بيع اتلغى والنموذج مفتوح: الدفع ما يزوّدش المدفوع
       ولا الدخل، الباقي مش مستحق */
    if(String(ps.status || "") === "cancelled"){
      release(); toast("البيع ده ملغي، الباقي مش مستحق"); return;
    }
    if(num(ps.amount) - num(ps.paid) <= 0){
      release(); toast("البيع ده مدفوع بالكامل، مفيش باقي"); return;
    }
    var addPay = num(fd.get("amount"));
    if(moneyTooBig(fd.get("amount"))){
      release(); toast("المبلغ كبير قوي، راجعه"); return;
    }
    if(!moneyTextOk(fd.get("amount"))){
      release(); toast("اكتب المبلغ المدفوع برقم"); return;
    }
    if(!(addPay > 0)){ release(); toast("اكتب المبلغ المدفوع"); return; }
    var payWarn = bigAmountWarnings([["المبلغ المدفوع", addPay]]);
    if(payWarn.length && !warnBeforeSave(form,
        "sale-payment|" + ps.id + "|" + addPay + "|" + num(ps.amount) + "|" + num(ps.paid), payWarn.join("، "),
        "تسجيل", "سجّل")){
      release(); return;
    }
    var paidBefore = num(ps.paid);
    var owedBefore = Math.max(0, num(ps.amount) - paidBefore);
    ps.paid = Math.min(num(ps.amount), paidBefore + addPay);
    /* الدفعة تتسجل بتاريخها، فتظهر في «مين دفع
       النهاردة» بتاريخ الدفع مش بتاريخ البيع القديم */
    if(ps.paid > paidBefore){
      if(!Array.isArray(state.salePayLog)) state.salePayLog = [];
      state.salePayLog.push({ id:uid(), saleId:ps.id,
        amount:ps.paid - paidBefore, date:todayStr(),
        customer:ps.customerName || "" });
    }
    save(addPay > owedBefore
      ? "اتسجل الدفع ✅ " + money(owedBefore) + " بس، ده الباقي كله"
      : "اتسجل الدفع ✅");
    return;
  }
  if(kind === "expense"){
    var eAmt = num(fd.get("amount"));
    var eDate = String(fd.get("date") || "");
    if(!validDateStr(eDate)) eDate = todayStr();
    var eTitle = stripBidiControls(fd.get("title")).trim();
    if(!eTitle){ release(); toast("اكتب اسم المصروف"); return; }
    if(moneyTooBig(fd.get("amount"))){
      release(); toast("مبلغ المصروف كبير قوي، راجعه"); return;
    }
    if(!moneyTextOk(fd.get("amount"))){
      release(); toast("اكتب مبلغ المصروف برقم"); return;
    }
    if(!(eAmt > 0)){ release(); toast("اكتب مبلغ المصروف"); return; }
    var expOldRec = id ? (state.expenses || []).filter(
      function(x){ return x.id === id; })[0] : null;
    var expWarn = bigAmountWarnings(
      expOldRec && eAmt === expenseAmount(expOldRec)
        ? [] : [["مبلغ المصروف", eAmt]]);
    if(expWarn.length && !warnBeforeSave(form,
        "expense|" + (id || "") + "|" + eDate + "|" + eTitle + "|" + String(fd.get("category") || "").trim() + "|" + eAmt + "|" + String(fd.get("notes") || "").trim(), expWarn.join("، "), "حفظ", "احفظ")){
      release(); return;
    }
    /* مصروف بتاريخ لسه مجاش: زي البيع، تحذير أول ضغطة بنفس
       التاريخ عشان غلطة تاريخ ما تخفيش المصروف عن شهره */
    if(eDate > todayStr() && !warnConfirmedReady(form, "futureConfirmed", eDate + "|" + (id || "") + "|" + eTitle + "|" + eAmt)){
      toast("⚠️ تاريخ المصروف " + fmtDate(eDate) +
        " التاريخ لسه مجاش، اضغط حفظ تاني لو متأكد");
      if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
      release();
      return;
    }
    /* وتاريخ من أكتر من 10 سنين (غلطة سنة) زي المستقبلي،
       وتعديل مصروف قديم بنفس تاريخه ما يتعطّلش */
    if(eDate < addMonths(todayStr(), -120) &&
        !(expOldRec && expOldRec.date === eDate) &&
        !warnConfirmedReady(form, "oldDateConfirmed", eDate + "|" + (id || "") + "|" + eTitle + "|" + eAmt)){
      toast("⚠️ تاريخ المصروف " + fmtDate(eDate) +
        " قديم قوي، اضغط حفظ تاني لو متأكد");
      if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
      release();
      return;
    }
    var eData = {
      title: eTitle, category: stripBidiControls(fd.get("category")).trim(),
      date: eDate, amount: eAmt, notes: String(fd.get("notes") || "").trim()
    };
    if(id){
      /* تعديل مصروف قائم يعدّل نفس السجل، مش يعمل مصروف تاني
         ويضاعف المصروفات في المالية */
      var eOld = state.expenses.filter(function(x){ return x.id === id; })[0];
      if(!eOld){ release(); toast("المصروف ده مش موجود"); return; }
      Object.keys(eData).forEach(function(k){ eOld[k] = eData[k]; });
      delete eOld.name; delete eOld.cost; delete eOld.price;
      save("اتعدّل المصروف ✅", function(){ goto("finance"); });
      return;
    }
    eData.id = uid();
    eData.createdAt = new Date().toISOString();
    state.expenses.push(eData);
    save("اتسجل المصروف ✅", function(){ goto("finance"); });
    return;
  }
});

/* ---------- البداية ---------- */
function initVault(){
  vaultLoaded = false; vaultLoadError = false;
  showAuth();
  idbGet(VAULT_KEY).then(function(record){
    if(record && !validateVaultRecord(record)){
      /* فيه سجل محفوظ بس شكله تالف: ده مش جهاز جديد، وممنوع
         نعرض إنشاء كلمة سر جديدة فوقه */
      vaultRecord = null;
      vaultLoaded = true; vaultLoadError = true;
      showAuth();
      return;
    }
    vaultRecord = record;
    if(typeof vaultWrapOf === "function")
      lastKnownWrap = vaultWrapOf(record);
    vaultLoaded = true; vaultLoadError = false;
    /* لو فيه جلسة محفوظة (التطبيق كان شغال في الخلفية والنظام قتل
       عمليته) بندخل على طول من غير كلمة مرور؛ غير كده شاشة الدخول */
    if(record && typeof trySessionRestore === "function"){
      trySessionRestore().then(function(ok){
        if(ok) enterApp();
        else showAuth();
      }).catch(function(){ showAuth(); });
    } else {
      showAuth();
    }
  }).catch(function(){
    vaultRecord = null;
    vaultLoaded = true; vaultLoadError = true;
    showAuth();
  });
}
initVault();

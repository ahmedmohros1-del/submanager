/* تعديل البيع وحذف الباقة — الاتنين كانوا ناقصين في المراجعة (قرار أحمد).
   تعديل البيع: الخدمة والعميل والمبلغ والمدفوع والتاريخ، وبعد الحفظ
   الشاشة والمساعد بياخدوا أرقامهم من نفس المصدر (financeTotals) فمفيش
   فرق بينهم. حذف الباقة: بيترفض برسالة واضحة طول ما فيه اشتراك شغال
   عليها، وبيسأل تأكيد قبل الحذف. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__edit59) return;
  window.__edit59 = 1;
  function norm(t){
    return (typeof normalizeText === "function")
      ? normalizeText(t || "") : String(t || "").toLowerCase();
  }
  function findSale(id){
    return (state.sales || []).filter(function(x){ return x.id === id; })[0] || null;
  }
  function findPlan(platformId, planId){
    var plat = (state.platforms || []).filter(function(p){ return p.id === platformId; })[0];
    if(!plat) return null;
    var plan = (plat.plans || []).filter(function(x){ return x.id === planId; })[0];
    return plan ? { plat:plat, plan:plan } : null;
  }

  /* ---------- زرار «تعديل» على سطور البيع اليدوية ---------- */
  var rowOrig = window.financeSaleRow;
  if(typeof rowOrig === "function"){
    var rowNew = function(r){
      var html = rowOrig.apply(this, arguments);
      try{
        if(r && r.kind === "manual" && r.id){
          var btn = '<button class="btn btn-sm" type="button" data-action="edit-sale" data-id="' +
            esc(r.id) + '" aria-label="تعديل بيع ' +
            esc(r.service || "بيع") +
            (r.customer ? " — " + esc(r.customer) : "") +
            '">تعديل</button>';
          var marker = '<div class="actions">';
          var at = html.indexOf(marker);
          if(at >= 0) html = html.slice(0, at + marker.length) + btn + html.slice(at + marker.length);
        }
      }catch(e){}
      return html;
    };
    rowNew.__edit59 = 1;
    window.financeSaleRow = rowNew;
  }

  /* ---------- زرار «حذف» جنب كل باقة ---------- */
  var plansOrig = window.planRowsHtml;
  if(typeof plansOrig === "function"){
    var plansNew = function(){
      var html = plansOrig.apply(this, arguments);
      try{
        html = html.replace(/(<button class="btn btn-sm" type="button" data-action="edit-plan" data-id="([^"]*)" data-platform="([^"]*)" aria-label="تعديل باقة ([^"]*)">تعديل<\/button>)/g,
          function(all, whole, planId, platId, planLabel){
            return whole + '<button class="btn btn-sm btn-danger" type="button" data-action="delete-plan" data-id="' +
              planId + '" data-platform="' + platId +
              '" aria-label="حذف باقة ' + planLabel + '">حذف</button>';
          });
      }catch(e){}
      return html;
    };
    plansNew.__edit59 = 1;
    window.planRowsHtml = plansNew;
  }

  /* ---------- فورم تعديل البيع ---------- */
  function editSaleForm(id){
    var sale = findSale(id);
    if(!sale){ toast("البيع ده مش موجود"); return; }
    openModal("تعديل البيع",
      '<form data-form="edit-sale" data-id="' + esc(id) + '">' +
        '<div class="field"><label for="esService">الخدمة أو الباقة</label>' +
          '<input id="esService" name="service" type="text" maxlength="200" list="platList" required value="' + esc(sale.service || "") + '">' +
          (typeof platformSuggestions === "function"
            ? platformSuggestions() : "") + '</div>' +
        '<div class="field"><label for="esCustomer">العميل</label>' +
          '<input id="esCustomer" name="customerName" type="text" maxlength="200" list="custNames" value="' + esc(sale.customerName || "") + '">' +
          (typeof customerDatalist === "function"
            ? customerDatalist() : "") + '</div>' +
        '<div class="grid2">' +
          '<div class="field"><label for="esAmount">المبلغ</label>' +
            '<input id="esAmount" name="amount" type="text" required inputmode="decimal" value="' + esc(num(sale.amount)) + '"></div>' +
          '<div class="field"><label for="esPaid">المدفوع</label>' +
            '<input id="esPaid" name="paid" type="text" inputmode="decimal" value="' + esc(num(sale.paid)) + '"></div>' +
        "</div>" +
        '<div class="field"><label for="esDate">التاريخ</label>' +
          '<input id="esDate" name="date" type="date" value="' + esc(sale.date || todayStr()) + '"></div>' +
        '<button class="btn btn-primary btn-big" type="submit">حفظ التعديل</button>' +
      "</form>");
  }

  /* ---------- حذف الباقة ---------- */
  function askDeletePlan(platformId, planId){
    var found = findPlan(platformId, planId);
    if(!found){ toast("الباقة دي مش موجودة"); return; }
    var plan = found.plan, plat = found.plat;
    /* حارس الاستخدام يتحسب وقت فتح التأكيد ووقت تنفيذه */
    function planUsedBy(platRec, planRec){
    var pn = norm(planRec.name || "");
    return (state.subscriptions || []).filter(function(s){
      if(String(s.status || "") === "cancelled") return false;
      /* المنتهي مش شغال على الباقة: تكلفته محفوظة في سجله، فحذفها
         ما يبوّظش ماليته، زي الملغي بالظبط */
      if(validDateStr(s.end) && s.end < todayStr()) return false;
      if(s.planId)
        return s.planId === planId &&
          (!s.platformId || s.platformId === platformId);
      var sn = norm(s.planName || "");
      /* الاسم بالظبط بس: باقة «شهري» مش مستخدمة عشان اشتراك على
         باقة تانية اسمها «شهري بريميوم» */
      /* اشتراك من استيراد من غير platformId بس اسم منصته وباقته
         مكتوبين: الباقة مستخدمة عنده برضه، فحذفها يقف زيه زي
         اللي مربوط بمعرّف بالظبط */
      var samePlat = s.platformId ? s.platformId === platformId
        : (typeof samePlatformName === "function"
            ? samePlatformName(s.platformName || "", platRec.name || "")
            : norm(s.platformName || "") === norm(platRec.name || ""));
      return samePlat && pn && sn && sn === pn;
    });
    }
    var used = planUsedBy(plat, plan);
    if(used.length){
      openModal("مش هينفع نحذف الباقة",
        "<p>باقة «" + esc(plan.name || "باقة") + "» مستخدمة في " + used.length +
        " اشتراك شغال على " + esc(plat.name || "المنصة") + ". " +
        "غيّر باقتهم أو ألغيهم الأول.</p>" +
        '<div class="actions"><button class="btn" type="button" data-action="close-modal">تمام</button></div>');
      return;
    }
    /* طلب تجديد معلّق مدفوع بمدة الباقة: حذفها يخليه
       غير صالح بصمت، فيقف الحذف لحد ما الطلب يتحسم */
    var pendingPlan = typeof pendingRenewalsBlockingPlan === "function"
      ? pendingRenewalsBlockingPlan(plat, plan) : [];
    if(pendingPlan.length){
      openModal("مش هينفع نحذف الباقة",
        "<p>فيه " + pendingPlan.length +
        " طلب تجديد معلّق مدفوع على مدة باقة «" +
        esc(plan.name || "باقة") + "» على " +
        esc(plat.name || "المنصة") +
        "، احسم الطلب الأول وبعدها احذفها.</p>" +
        '<div class="actions"><button class="btn" type="button" data-action="close-modal">تمام</button></div>');
      return;
    }
    openConfirm("حذف الباقة",
      "باقة «" + (plan.name || "باقة") + "» هتتشال من " + (plat.name || "المنصة") + ". متأكد؟",
      "احذف", function(){
        var found2 = findPlan(platformId, planId);
        if(!found2){ toast("الباقة دي مش موجودة"); render(); return; }
        plat = found2.plat; plan = found2.plan;
        if(planUsedBy(plat, plan).length){
          toast("الباقة مستخدمة في اشتراك شغال، ما اتحذفتش");
          render(); return;
        }
        /* إعادة فحص وقت التنفيذ: طلب معلّق وصل ونافذة
           التأكيد مفتوحة ما يبوّظش بحذف اتوافق عليه قبله */
        var pendingPlan2 =
          typeof pendingRenewalsBlockingPlan === "function"
            ? pendingRenewalsBlockingPlan(plat, plan) : [];
        if(pendingPlan2.length){
          toast("فيه " + pendingPlan2.length +
            " طلب تجديد معلّق على الباقة دي، ما اتحذفتش");
          render(); return;
        }
        /* لقطة قبل الحذف والتثبيت: لو الحفظ فشل الباقة
           والفترات المثبتة يرجعوا زي ما كانوا، وإلا أي حفظ
           بعد كده كان هيثبّت حذف اتقال إنه فشل */
        var plansBefore = (plat.plans || []).slice();
        var seededBefore = plat.standardPlansSeeded;
        var deletedBefore = plat.deletedPlans
          ? JSON.parse(JSON.stringify(plat.deletedPlans)) : null;
        var subsBefore = JSON.parse(JSON.stringify(
          state.subscriptions || []));
        /* فترات قديمة من غير تكلفة مسجلة تتثبت قبل الحذف،
           وإلا تكلفتها في المالية تتمسح مع الباقة */
        if(typeof stampPlanPeriodCosts === "function")
          stampPlanPeriodCosts(plat, plan, plan.name, plan.cost);
        var idx = (plat.plans || []).indexOf(plan);
        if(idx >= 0) plat.plans.splice(idx, 1);
        /* حذف آخر باقة يثبت: الباقات الجاهزة ما تتزرعش تاني.
           وشاهد حذف بمعرّف الباقة ومدتها يثبت الحذف المقصود
           في دمج المزامنة، فنسخة قديمة مسعّرة ما ترجّعهاش —
           وإعادة إضافتها بعد كده بتمسح الشاهد في الحفظ */
        plat.standardPlansSeeded = true;
        if(!plat.deletedPlans ||
           typeof plat.deletedPlans !== "object" ||
           Array.isArray(plat.deletedPlans)) plat.deletedPlans = {};
        var deletedAt = typeof syncNowMs === "function"
          ? syncNowMs() : Date.now();
        if(num(plan._pu) >= deletedAt)
          deletedAt = num(plan._pu) + 1;
        var prevDel = Math.max(
          num(plat.deletedPlans[plan.id]),
          num(plat.deletedPlans["dur:" + planDurKey(plan)]));
        if(prevDel >= deletedAt) deletedAt = prevDel + 1;
        plat.deletedPlans[plan.id] = deletedAt;
        plat.deletedPlans["dur:" + planDurKey(plan)] = deletedAt;
        persist().then(function(){
          render();
          toast("اتشالت الباقة ✅");
        }, function(){
          plat.plans = plansBefore;
          plat.standardPlansSeeded = seededBefore;
          if(deletedBefore) plat.deletedPlans = deletedBefore;
          else delete plat.deletedPlans;
          state.subscriptions = subsBefore;
          render();
          toast("معرفتش أحذف الباقة، حاول تاني");
        });
      });
  }

  /* ---------- حذف منصة وتعديل اسمها ---------- */
  function findPlatformRec(id){
    return (state.platforms || []).filter(function(p){
      return p.id === id; })[0] || null;
  }
  function platformActiveSubs(plat){
    return (state.subscriptions || []).filter(function(s){
      if(String(s.status || "") === "cancelled") return false;
      if(typeof validDateStr === "function" &&
         validDateStr(s.end) && s.end < todayStr()) return false;
      return s.platformId === plat.id ||
        (!s.platformId && typeof samePlatformName === "function" &&
         samePlatformName(s.platformName || "", plat.name || ""));
    });
  }
  function askDeletePlatform(id){
    var plat = findPlatformRec(id);
    if(!plat){ toast("المنصة دي مش موجودة"); return; }
    var used = platformActiveSubs(plat);
    if(used.length){
      openModal("مش هينفع نحذف المنصة",
        "<p>منصة «" + esc(plat.name || "منصة") + "» عليها " +
        used.length + " اشتراك شغال. " +
        "انقلهم أو ألغيهم الأول.</p>" +
        '<div class="actions"><button class="btn" type="button" data-action="close-modal">تمام</button></div>');
      return;
    }
    /* طلب تجديد معلّق مدفوع على المنصة ومدته مختلفة عن
       مدة اشتراكه: حذف المنصة يخليه غير صالح بصمت،
       فيقف الحذف لحد ما الطلب يتحسم */
    /* حسابات رئيسية على المنصة: حذفها كان يسيبها يتيمة
       وتعيد إنشاء المنصة بباقات صفرية عند تعديلها */
    var platAccounts = (state.accounts || []).filter(function(a){
      return a.platformId === plat.id ||
        (!a.platformId && typeof samePlatformName === "function" &&
         samePlatformName(a.platformName || "", plat.name || ""));
    });
    if(platAccounts.length){
      openModal("مش هينفع نحذف المنصة",
        "<p>منصة «" + esc(plat.name || "منصة") + "» عليها " +
        platAccounts.length + " حساب رئيسي. " +
        "انقلهم أو احذفهم الأول.</p>" +
        '<div class="actions"><button class="btn" type="button" data-action="close-modal">تمام</button></div>');
      return;
    }
    var pendingPlat =
      typeof pendingRenewalsBlockingPlatform === "function"
        ? pendingRenewalsBlockingPlatform(plat) : [];
    if(pendingPlat.length){
      openModal("مش هينفع نحذف المنصة",
        "<p>فيه " + pendingPlat.length +
        " طلب تجديد معلّق مدفوع على منصة «" +
        esc(plat.name || "منصة") +
        "» بمدة مختلفة، احسم الطلب الأول وبعدها احذفها.</p>" +
        '<div class="actions"><button class="btn" type="button" data-action="close-modal">تمام</button></div>');
      return;
    }
    openConfirm("حذف المنصة",
      "منصة «" + (plat.name || "منصة") +
      "» وباقاتها هيتشالوا. متأكد؟",
      "احذف", function(){
        var plat2 = findPlatformRec(id);
        if(!plat2){ toast("المنصة دي مش موجودة"); render(); return; }
        if(platformActiveSubs(plat2).length){
          toast("المنصة عليها اشتراك شغال، ما اتحذفتش");
          render(); return;
        }
        if((state.accounts || []).some(function(a){
             return a.platformId === plat2.id ||
               (!a.platformId &&
                typeof samePlatformName === "function" &&
                samePlatformName(a.platformName || "",
                  plat2.name || ""));
           })){
          toast("المنصة عليها حساب رئيسي، ما اتحذفتش");
          render(); return;
        }
        var pendingPlat2 =
          typeof pendingRenewalsBlockingPlatform === "function"
            ? pendingRenewalsBlockingPlatform(plat2) : [];
        if(pendingPlat2.length){
          toast("فيه " + pendingPlat2.length +
            " طلب تجديد معلّق على المنصة دي، ما اتحذفتش");
          render(); return;
        }
        /* فترات قديمة تكلفتها من الباقة تتثبت قبل الحذف */
        (plat2.plans || []).slice().forEach(function(pn){
          if(typeof stampPlanPeriodCosts === "function")
            stampPlanPeriodCosts(plat2, pn, pn.name, pn.cost);
        });
        state.platforms = (state.platforms || []).filter(
          function(p){ return p.id !== id; });
        if(typeof saveAndRender === "function")
          saveAndRender("اتشالت المنصة ✅");
        else { persist(); render(); }
      });
  }
  function renamePlatformForm(id){
    var plat = findPlatformRec(id);
    if(!plat){ toast("المنصة دي مش موجودة"); return; }
    openModal("تعديل اسم المنصة",
      '<form data-form="rename-platform" data-id="' + esc(id) + '">' +
        '<div class="field"><label for="rpName">اسم المنصة</label>' +
          '<input id="rpName" name="platform" type="text" maxlength="200" required value="' +
          esc(plat.name || "") + '"></div>' +
        '<button class="btn btn-primary btn-big" type="submit">حفظ</button>' +
      "</form>");
  }

  /* ---------- الضغطات ---------- */
  document.addEventListener("click", function(ev){
    var el = ev.target && ev.target.closest ? ev.target.closest("[data-action]") : null;
    if(!el) return;
    var action = el.getAttribute("data-action");
    if(action === "edit-sale") editSaleForm(el.getAttribute("data-id"));
    else if(action === "delete-plan") askDeletePlan(el.getAttribute("data-platform"), el.getAttribute("data-id"));
    else if(action === "delete-platform") askDeletePlatform(el.getAttribute("data-id"));
    else if(action === "rename-platform") renamePlatformForm(el.getAttribute("data-id"));
  });

  /* ---------- حفظ تعديل البيع ---------- */
  document.addEventListener("submit", function(ev){
    var form = ev.target;
    var formKind59 = form && form.getAttribute
      ? form.getAttribute("data-form") : null;
    if(formKind59 !== "rename-platform" &&
       formKind59 !== "edit-sale") return;
    ev.preventDefault();
    /* زي النماذج الرئيسية: ضغطة تانية وقعت على حفظ نافذة
       لسه فاتحة تتجاهل، والنموذج يفضل لضغطة مقصودة */
    if(form.closest && form.closest(".modal") &&
       typeof modalTapGuarded === "function" && modalTapGuarded())
      return;
    if(formKind59 === "rename-platform"){
      if(form.dataset.submitting === "1") return;
      var platR = findPlatformRec(form.getAttribute("data-id"));
      if(!platR){ closeModal(); toast("المنصة دي مش موجودة"); return; }
      var typedR = String(new FormData(form).get("platform") || "")
        .trim();
      if(!typedR || (typeof normalizeText === "function" &&
          !normalizeText(typedR))){
        toast("اكتب اسم المنصة"); return;
      }
      if(typeof normalizeText === "function" &&
         normalizeText(platR.name) !== normalizeText(typedR) &&
         (state.platforms || []).some(function(p){
           return p.id !== platR.id &&
             typeof samePlatformName === "function" &&
             samePlatformName(p.name, typedR);
         })){
        toast("فيه منصة اسمها «" + typedR +
          "» موجودة أصلاً، اختار اسم تاني");
        return;
      }
      /* منع إرسال مزدوج زي باقي النماذج: يتحط بعد التحقق
         عشان رسالة خطأ ما تقفلش المحاولة اللي بعدها */
      form.dataset.submitting = "1";
      var renameBtn = form.querySelector('[type="submit"]');
      var renameWasFocused = !!renameBtn &&
        document.activeElement === renameBtn;
      if(renameBtn) renameBtn.disabled = true;
      function renameRelease(){
        delete form.dataset.submitting;
        if(renameBtn) renameBtn.disabled = false;
        if(renameWasFocused && renameBtn && renameBtn.focus &&
           form.isConnected !== false &&
           (!document.contains || document.contains(form))){
          try{ renameBtn.focus(); }catch(e){}
        }
        renameWasFocused = false;
      }
      if(typeof renamePlatformRecord === "function")
        renamePlatformRecord(platR, typedR);
      else platR.name = typedR;
      if(typeof saveAndRender === "function")
        saveAndRender("اتحفظ ✅").then(renameRelease, renameRelease);
      else { persist(); closeModal(true); render(); renameRelease(); }
      return;
    }
    if(form.dataset.submitting === "1") return;
    var id = form.getAttribute("data-id");
    var sale = findSale(id);
    if(!sale){ closeModal(); toast("البيع ده مش موجود"); return; }
    var fd = new FormData(form);
    var service = (typeof canonicalPlatformName === "function")
      ? canonicalPlatformName(stripBidiControls(fd.get("service")).trim())
      : stripBidiControls(fd.get("service")).trim();
    var cust = stripBidiControls(fd.get("customerName")).trim();
    var amount = num(fd.get("amount"));
    var paid = num(fd.get("paid"));
    var date = String(fd.get("date") || "").trim();
    if(typeof validDateStr === "function" && !validDateStr(date)) date = todayStr();
    if(!date) date = todayStr();
    if(!service){ toast("اكتب اسم الخدمة أو الباقة"); return; }
    if(typeof moneyTooBig === "function" &&
       (moneyTooBig(fd.get("amount")) ||
        moneyTooBig(fd.get("paid")))){
      toast("المبلغ كبير قوي، راجعه"); return;
    }
    if(typeof moneyTextOk === "function" &&
       (!moneyTextOk(fd.get("amount")) ||
        !moneyTextOk(fd.get("paid")))){
      toast("اكتب المبلغ والمدفوع بأرقام"); return;
    }
    if(!(amount > 0)){ toast("اكتب مبلغ البيع"); return; }
    if(paid < 0){ toast("المدفوع مينفعش يكون سالب"); return; }
    /* دفع زيادة كان بيقصّ عند المبلغ والزيادة تضيع بصمت،
       والمبلغ الضخم (صفر زيادة) كان بيعدي: أول ضغطة تحذّر
       بالسبب والتانية تحفظ. بيع ملغي مدفوعه أكبر من مبلغه
       الزيادة دخل محفوظ في المالية، فلا قص ولا تحذير زيادة */
    var editWarn = (typeof bigAmountWarnings === "function")
      ? bigAmountWarnings([
          amount === num(sale.amount) ? null
            : ["مبلغ البيع", amount],
          paid === num(sale.paid) ? null : ["المدفوع", paid]])
      : [];
    if(paid > amount && String(sale.status || "") !== "cancelled")
      editWarn.push("المدفوع " + money(paid) +
        " أكبر من مبلغ البيع " + money(amount) +
        "، والزيادة " + money(paid - amount) + " مش هتتسجل");
    if(editWarn.length && typeof warnBeforeSave === "function" &&
       !warnBeforeSave(form, "edit-sale|" + sale.id + "|" + date + "|" + cust + "|" + service + "|" + amount + "|" + paid,
         editWarn.join("، "), "حفظ", "احفظ"))
      return;
    if(paid > amount && String(sale.status || "") !== "cancelled")
      paid = amount;
    /* تعديل البيع لتاريخ لسه مجاش: تحذير أول ضغطة بنفس التاريخ
       زي تسجيل بيع جديد، عشان البيع ما يختفيش من مالية شهره
       بغلطة تاريخ */
    if(date > todayStr() && !warnConfirmedReady(form, "futureConfirmed", date + "|" + sale.id + "|" + cust + "|" + service + "|" + amount + "|" + paid)){
      toast("⚠️ تاريخ البيع " + fmtDate(date) +
        " التاريخ لسه مجاش، اضغط حفظ تاني لو متأكد");
      return;
    }
    /* منع إرسال مزدوج زي باقي النماذج: بعد كل التحقق
       والتحذيرات، قبل أي تعديل أو حفظ */
    form.dataset.submitting = "1";
    var editBtn = form.querySelector('[type="submit"]');
    var editWasFocused = !!editBtn &&
      document.activeElement === editBtn;
    if(editBtn) editBtn.disabled = true;
    var editModalAtSave = null;
    try{ var mrEdit = document.getElementById("modalRoot");
      editModalAtSave = mrEdit ? mrEdit.firstChild : null; }catch(e){}
    /* لقطة قبل أي تعديل: لو الحفظ فشل البيع وسجل دفعاته
       يرجعوا زي ما كانوا، وإلا أي حفظ بعد كده كان هيثبّت
       تعديل اتقال إنه فشل */
    var saleBefore = JSON.parse(JSON.stringify(sale));
    var payLogBefore = JSON.parse(JSON.stringify(
      Array.isArray(state.salePayLog) ? state.salePayLog : []));
    /* سجل الدفعات يمشي مع تعديل المدفوع: الزيادة دفعة النهاردة
       (مش بتاريخ البيع القديم)، والنقصان بيقلّل أحدث دفعات
       مسجلة الأول عشان «مين دفع» ما يحسبش أكتر من المدفوع */
    var paidBefore = Number(sale.paid) || 0;
    if(!Array.isArray(state.salePayLog)) state.salePayLog = [];
    if(paid > paidBefore){
      state.salePayLog.push({ id: (typeof uid === "function") ? uid() : String(Date.now()),
        saleId: sale.id, amount: paid - paidBefore, date: todayStr(),
        customer: cust });
    } else if(paid < paidBefore){
      /* القص من الأحدث تاريخاً، مش آخر المصفوفة: سجل واصل
         بالمزامنة/الاستيراد ممكن يكون مش مرتب زمنياً */
      var logged = state.salePayLog
        .filter(function(x){ return x.saleId === sale.id; })
        .slice().sort(function(a, b){
          return String(a.date || "") < String(b.date || "") ? -1 :
            (String(a.date || "") > String(b.date || "") ? 1 : 0);
        });
      var loggedSum = logged.reduce(function(t, x){ return t + (Number(x.amount) || 0); }, 0);
      /* الجزء غير المسجل من المدفوع (دفعة وقت البيع) هو
         الأقدم بتاريخ البيع، فبيفضل والقص يقع على أحدث
         المسجل فعلاً، مش يختفي القديم ويتضخم النهاردة */
      var unlogged = Math.max(0, paidBefore - loggedSum);
      var excess = loggedSum -
        Math.max(0, paid - Math.min(unlogged, paid));
      for(var li = logged.length - 1; li >= 0 && excess > 0; li--){
        var cut = Math.min(Number(logged[li].amount) || 0, excess);
        logged[li].amount = (Number(logged[li].amount) || 0) - cut;
        excess -= cut;
      }
      state.salePayLog = state.salePayLog.filter(function(x){
        return x.saleId !== sale.id || (Number(x.amount) || 0) > 0;
      });
    }
    state.salePayLog.forEach(function(x){
      if(x.saleId === sale.id) x.customer = cust;
    });
    sale.service = service;
    /* الربط بالمعرّف يمشي مع الاسم، عشان عميل اتحذف واتضاف
       بنفس الاسم ما يرثش البيع. بس الاسم زي ما هو والربط
       موجود أصلاً: يفضل، وإلا اسم مكرر لعميلين كان بيضيّع
       الربط لمجرد تعديل الخدمة */
    var linkedCust = sale.customerId
      ? (state.customers || []).filter(function(c){
          return c.id === sale.customerId; })[0] : null;
    var keepCustomerId = !!(linkedCust &&
      norm(cust) === norm(sale.customerName) &&
      norm(linkedCust.name) === norm(cust));
    sale.customerName = cust;
    if(!keepCustomerId)
      sale.customerId = (typeof saleCustomerIdFor === "function")
        ? saleCustomerIdFor(cust) : (sale.customerId || "");
    sale.amount = amount;
    sale.paid = paid;
    sale.date = date;
    /* نفس تطبيع باقي الحفظات (تقريب خانتين وسقف مبلغ)
       قبل الكتابة، مش persist الخام على طول */
    if(typeof normalizeState === "function") normalizeState();
    persist().then(function(){
      delete form.dataset.submitting;
      if(editBtn) editBtn.disabled = false;
      /* نافذة اتفتحت أثناء الحفظ ما تتقفلش باكتماله */
      var mrEditNow = null;
      try{ mrEditNow = document.getElementById("modalRoot"); }catch(e){}
      if(editModalAtSave && mrEditNow &&
         mrEditNow.firstChild === editModalAtSave) closeModal(true);
      render();
      toast("اتعدّل البيع ✅");
    }, function(){
      delete form.dataset.submitting;
      if(editBtn) editBtn.disabled = false;
      if(editWasFocused && editBtn && editBtn.focus &&
         form.isConnected !== false &&
         (!document.contains || document.contains(form))){
        try{ editBtn.focus(); }catch(e){}
      }
      Object.keys(sale).forEach(function(k){
        if(!(k in saleBefore)) delete sale[k];
      });
      Object.keys(saleBefore).forEach(function(k){
        sale[k] = saleBefore[k];
      });
      state.salePayLog = payLogBefore;
      render();
      toast("معرفتش أحفظ التعديل، حاول تاني");
    });
  });
})();

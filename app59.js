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
            esc(r.id) + '">تعديل</button>';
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
        html = html.replace(/(<button class="btn btn-sm" type="button" data-action="edit-plan" data-id="([^"]*)" data-platform="([^"]*)">تعديل<\/button>)/g,
          function(all, whole, planId, platId){
            return whole + '<button class="btn btn-sm btn-danger" type="button" data-action="delete-plan" data-id="' +
              planId + '" data-platform="' + platId + '">حذف</button>';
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
          '<input id="esService" name="service" type="text" list="platList" required value="' + esc(sale.service || "") + '">' +
          (typeof platformSuggestions === "function"
            ? platformSuggestions() : "") + '</div>' +
        '<div class="field"><label for="esCustomer">العميل</label>' +
          '<input id="esCustomer" name="customerName" type="text" list="custNames" value="' + esc(sale.customerName || "") + '">' +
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
        "غيّر باقتهم أو ألغيهم الأول، وبعدها اقدر أحذفها.</p>" +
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
          toast("الباقة بقت مستخدمة في اشتراك شغال — ما اتحذفتش");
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
        var deletedAt = Date.now();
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

  /* ---------- الضغطات ---------- */
  document.addEventListener("click", function(ev){
    var el = ev.target && ev.target.closest ? ev.target.closest("[data-action]") : null;
    if(!el) return;
    var action = el.getAttribute("data-action");
    if(action === "edit-sale") editSaleForm(el.getAttribute("data-id"));
    else if(action === "delete-plan") askDeletePlan(el.getAttribute("data-platform"), el.getAttribute("data-id"));
  });

  /* ---------- حفظ تعديل البيع ---------- */
  document.addEventListener("submit", function(ev){
    var form = ev.target;
    if(!form || form.getAttribute("data-form") !== "edit-sale") return;
    ev.preventDefault();
    var id = form.getAttribute("data-id");
    var sale = findSale(id);
    if(!sale){ closeModal(); toast("البيع ده مش موجود"); return; }
    var fd = new FormData(form);
    var service = (typeof canonicalPlatformName === "function")
      ? canonicalPlatformName(String(fd.get("service") || "").trim())
      : String(fd.get("service") || "").trim();
    var cust = String(fd.get("customerName") || "").trim();
    var amount = num(fd.get("amount"));
    var paid = num(fd.get("paid"));
    var date = String(fd.get("date") || "").trim();
    if(typeof validDateStr === "function" && !validDateStr(date)) date = todayStr();
    if(!date) date = todayStr();
    if(!service){ toast("اكتب اسم الخدمة أو الباقة"); return; }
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
       !warnBeforeSave(form, "edit-sale|" + amount + "|" + paid,
         editWarn.join("، "), "حفظ", "احفظ"))
      return;
    if(paid > amount && String(sale.status || "") !== "cancelled")
      paid = amount;
    /* تعديل البيع لتاريخ لسه مجاش: تحذير أول ضغطة بنفس التاريخ
       زي تسجيل بيع جديد، عشان البيع ما يختفيش من مالية شهره
       بغلطة تاريخ */
    if(date > todayStr() && form.dataset.futureConfirmed !== date){
      form.dataset.futureConfirmed = date;
      toast("⚠️ تاريخ البيع " + fmtDate(date) +
        " لسه مجاش (في المستقبل) — لو متأكد اضغط حفظ تاني");
      return;
    }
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
      var excess = loggedSum - paid;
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
    persist().then(function(){
      closeModal(true);
      render();
      toast("اتعدّل البيع ✅");
    }, function(){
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

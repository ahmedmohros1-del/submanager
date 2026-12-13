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
    return (typeof normalizeChatText === "function")
      ? normalizeChatText(t || "") : String(t || "").toLowerCase();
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
          '<input id="esService" name="service" type="text" list="platList" required value="' + esc(sale.service || "") + '"></div>' +
        '<div class="field"><label for="esCustomer">العميل (اختياري)</label>' +
          '<input id="esCustomer" name="customerName" type="text" list="custNames" value="' + esc(sale.customerName || "") + '"></div>' +
        '<div class="grid2">' +
          '<div class="field"><label for="esAmount">المبلغ</label>' +
            '<input id="esAmount" name="amount" type="number" min="0" step="any" required inputmode="decimal" value="' + esc(num(sale.amount)) + '"></div>' +
          '<div class="field"><label for="esPaid">المدفوع</label>' +
            '<input id="esPaid" name="paid" type="number" min="0" step="any" inputmode="decimal" value="' + esc(num(sale.paid)) + '"></div>' +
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
    var pn = norm(plan.name || "");
    var used = (state.subscriptions || []).filter(function(s){
      if(String(s.status || "") === "cancelled") return false;
      if(s.planId && s.planId === planId) return true;
      var sn = norm(s.planName || "");
      return s.platformId === platformId && pn && sn && (sn === pn || sn.indexOf(pn) >= 0);
    });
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
        var idx = (plat.plans || []).indexOf(plan);
        if(idx >= 0) plat.plans.splice(idx, 1);
        persist().then(function(){
          render();
          toast("اتشالت الباقة ✅");
        }).catch(function(){ toast("معرفتش أحذف الباقة، حاول تاني"); });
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
    var service = String(fd.get("service") || "").trim();
    var cust = String(fd.get("customerName") || "").trim();
    var amount = Number(fd.get("amount"));
    var paid = Number(fd.get("paid"));
    var date = String(fd.get("date") || "").trim() || todayStr();
    if(!service){ toast("اكتب اسم الخدمة أو الباقة"); return; }
    if(!(amount > 0)){ toast("اكتب مبلغ البيع"); return; }
    if(!(paid >= 0)) paid = 0;
    if(paid > amount) paid = amount;
    sale.service = service;
    sale.customerName = cust;
    sale.amount = amount;
    sale.paid = paid;
    sale.date = date;
    persist().then(function(){
      closeModal();
      render();
      toast("اتعدّل البيع ✅");
    }).catch(function(){ toast("معرفتش أحفظ التعديل، حاول تاني"); });
  });
})();

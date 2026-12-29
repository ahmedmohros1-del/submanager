/* HTML لوحة التذكيرات في الرئيسية (كارت إعدادات التذكيرات اتشال 2026-12-16). */
(function(){
  if(typeof window === "undefined") return;
  window.SM_remindersHtml = {
    panel: function(list){
      try{
        if(!list || !list.length) return "";
        /* القائمة فيها أول 6 بس والعدد الكلي معاها */
        var total = typeof list.totalCount === "number"
          ? list.totalCount : list.length;
        var over = typeof list.overCount === "number"
          ? list.overCount
          : list.filter(function(x){ return x.kind === "over"; }).length;
        var shown = list;
        return '<div class="card alert-card' + (over ? " bad" : "") + '">' +
          '<div class="title-line">⏰ تذكيرات (' + total + ')</div>' +
          shown.map(function(x){
            if(!x.subId)
              return '<div class="alert-line">' + esc(x.text) + '</div>';
            var badge = x.d < 0
              ? "خلص من " + (typeof daysCountText === "function"
                  ? daysCountText(Math.abs(x.d))
                  : Math.abs(x.d) + " يوم")
              : x.d === 0 ? "هيخلص النهاردة"
              : x.d === 1 ? "فاضل يوم"
              : x.d === 2 ? "فاضل يومين"
              : "فاضل " + x.d + " أيام";
            return '<div style="padding:10px 0;border-top:1px solid var(--line)">' +
              '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">' +
                '<strong style="min-width:0">' +
                  esc(x.custName || "عميل") + " — " +
                  esc(x.plat || "منصة") + '</strong>' +
                '<span class="badge badge-red" style="flex:none">' +
                  esc(badge) + '</span></div>' +
              '<div class="meta" style="margin:4px 0 0">' +
                (x.d < 0 ? "خلص " : "هيخلص ") +
                esc(typeof fmtDate === "function"
                  ? fmtDate(x.end) : x.end) + '</div>' +
              '<button class="btn btn-sm btn-primary" type="button" ' +
                'style="margin-top:8px;width:100%" ' +
                'data-action="renew-sub" data-id="' +
                esc(x.subId) + '" aria-label="تجديد اشتراك ' +
                esc(x.custName || "عميل") + " — " +
                esc(x.plat || "منصة") + '">تجديد</button></div>';
          }).join("") +
          (total > shown.length
            ? '<button class="btn btn-block" type="button" ' +
              'data-action="show-all" data-id="reminders" ' +
              'style="margin-top:8px">عرض الكل (' + total +
              ')</button>'
            : (total > 80
              ? '<button class="btn btn-block" type="button" ' +
                'data-action="reminders-less" ' +
                'style="margin-top:8px">عرض أقل</button>' : "")) +
          '</div>';
      }catch(e){ return ""; }

    }
  };
  document.addEventListener("click", function(ev){
    var el = ev.target && ev.target.closest
      ? ev.target.closest('[data-action="reminders-less"]') : null;
    if(!el) return;
    if(typeof listShowAll !== "undefined" && listShowAll)
      delete listShowAll.reminders;
    if(typeof render === "function") render();
    window.scrollTo(0, 0);
  });
})();

/* HTML لوحة التذكيرات وبلوك الإعدادات. */
(function(){
  if(typeof window === "undefined") return;
  window.SM_remindersHtml = {
    panel: function(list){
      try{
        if(!list || !list.length) return "";
        var over = list.filter(function(x){ return x.kind === "over"; }).length;
        var shown = list.slice(0, 6);
        return '<div class="card alert-card' + (over ? " bad" : "") + '">' +
          '<div class="title-line">⏰ تذكيرات (' + list.length + ')</div>' +
          shown.map(function(x){ return '<div class="alert-line">' + esc(x.text) + '</div>'; }).join("") +
          (list.length > shown.length ? '<p class="meta" style="margin:6px 0 0">وفيه ' + (list.length - shown.length) + ' كمان.</p>' : "") +
          '<p class="meta" style="margin:6px 0 0">التذكير ده جوّه التطبيق: بيوصلك لما تفتحه. لو التطبيق مقفول مش هيوصل في وقته.</p>' +
          '</div>';
      }catch(e){ return ""; }
    },
    settings: function(perm){
      var label = perm === "granted" ? "الإشعارات مفعّلة ✅" :
        (perm === "denied" ? "الإشعارات مرفوضة من المتصفح — فعّلها من إعدادات الموقع" :
          (perm === "unsupported" ? "المتصفح ده مش بيدعم الإشعارات" : "فعّل إشعارات التذكير"));
      return '<div class="card"><div class="title-line">⏰ تذكيرات</div>' +
        '<p class="meta" style="margin:6px 0 0">اشتراك بيخلص أو خلص، وعميل عليه فلوس قديمة.</p>' +
        '<p class="meta" style="margin:6px 0 0">بتوصلك لما تفتح التطبيق. لو التطبيق مقفول مش هيوصل في وقته — للوقت المضمون استخدم تصدير التقويم (.ics).</p>' +
        '<button type="button" class="btn btn-sm" data-action="sm-enable-reminders" style="margin-top:8px">' + esc(label) + '</button>' +
        '</div>';
    }
  };
})();

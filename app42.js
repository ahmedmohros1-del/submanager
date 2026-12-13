/* تذكيرات جوّه التطبيق: بتتحسب من بياناته على الجهاز، وبتوصل لما التطبيق يفتح. */
(function(){
  if(typeof window === "undefined") return;
  function num2(v){ return Number(v) || 0; }
  function dayDiff(a, b){
    try{
      var d1 = new Date(a + "T00:00:00"), d2 = new Date(b + "T00:00:00");
      return Math.round((d1 - d2) / 86400000);
    }catch(e){ return 0; }
  }
  function items(){
    var out = [];
    var today = (typeof todayStr === "function") ? todayStr() : "";
    (state.subscriptions || []).forEach(function(s){
      if(String(s.status || "") === "cancelled") return;
      var d = dayDiff(s.end, today);
      if(d > 3) return;
      var c = (state.customers || []).filter(function(x){ return x.id === s.customerId; })[0];
      var plat = s.planName || "";
      try{ if(typeof subPlatformName === "function") plat = subPlatformName(s); }catch(e){}
      out.push({ kind: d < 0 ? "over" : "soon", d: d,
        text: "اشتراك " + (plat || "خدمة") + (c ? " لـ " + c.name : "") +
          (d < 0 ? " خلص من " + Math.abs(d) + " يوم" : (d === 0 ? " بيخلص النهاردة" : " بيخلص بعد " + d + " يوم")) });
    });
    var debts = {};
    (state.sales || []).forEach(function(x){
      var r = Math.max(0, num2(x.amount) - num2(x.paid));
      if(!x.customerName || r <= 0) return;
      var age = x.date ? -dayDiff(x.date, today) : 0;
      if(age < 14) return;
      debts[x.customerName] = (debts[x.customerName] || 0) + r;
    });
    (state.subscriptions || []).forEach(function(s){
      if(String(s.status || "") === "cancelled") return;
      var c = (state.customers || []).filter(function(x){ return x.id === s.customerId; })[0];
      var r = Math.max(0, num2(s.price) - num2(s.paid));
      if(!c || r <= 0) return;
      var age = s.start ? -dayDiff(s.start, today) : 0;
      if(age < 14) return;
      debts[c.name] = (debts[c.name] || 0) + r;
    });
    Object.keys(debts).forEach(function(n){
      out.push({ kind: "over", d: -14, text: "فلوس قديمة على " + n + ": " + money(debts[n]) });
    });
    return out;
  }
  function notifyIfDue(){
    try{
      var list = items();
      var over = list.filter(function(x){ return x.kind === "over"; });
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
  if(typeof homeOrig === "function"){
    window.viewHome = function(){
      var html = homeOrig.apply(this, arguments);
      try{ return (window.SM_remindersHtml ? window.SM_remindersHtml.panel(items()) : '') + html; }catch(e){ return html; }
    };
  }
  var setOrig = window.viewSettings;
  if(typeof setOrig === "function"){
    window.viewSettings = function(){
      var html = setOrig.apply(this, arguments);
      var perm = "unsupported";
      try{ if(typeof Notification !== "undefined") perm = Notification.permission; }catch(e){}
      try{ return (window.SM_remindersHtml ? window.SM_remindersHtml.settings(perm) : '') + html; }catch(e){ return html; }
    };
  }
  document.addEventListener("click", function(ev){
    var el = ev.target && ev.target.closest ? ev.target.closest('[data-action="sm-enable-reminders"]') : null;
    if(!el) return;
    try{
      if(typeof Notification === "undefined") return;
      Notification.requestPermission().then(function(){
        if(typeof render === "function") render();
        notifyIfDue();
      });
    }catch(e){}
  });
  if(typeof document !== "undefined"){
    if(document.readyState === "complete") setTimeout(notifyIfDue, 1500);
    else window.addEventListener("load", function(){ setTimeout(notifyIfDue, 1500); });
  }
})();

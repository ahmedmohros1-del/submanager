/* شاشة المالية: فترتين زيادة (النهاردة، آخر 7 أيام) وسطر بيوضّح
   المحصّل والباقي في نفس الفترة. الحسابات نفسها بتاعة financeTotals
   زي ما هي — بنغيّر المدى والبطاقة بس. */
(function(){
  if(typeof window === "undefined") return;
  var rangeOrig = window.financeRange;
  var barOrig = window.financePeriodBar;
  var viewOrig = window.viewFinance;
  if(typeof rangeOrig !== "function" || typeof viewOrig !== "function") return;
  if(window.financeRange.__fin2) return;
  function shift(day, delta){
    try{
      var d = new Date(day + "T00:00:00");
      d.setDate(d.getDate() + delta);
      var m = d.getMonth() + 1, dd = d.getDate();
      return d.getFullYear() + "-" + (m < 10 ? "0" + m : m) + "-" + (dd < 10 ? "0" + dd : dd);
    }catch(e){ return day; }
  }
  var newRange = function(key){
    var today = (typeof todayStr === "function") ? todayStr() : "";
    if(key === "today") return { from:today, to:today, label:"النهاردة" };
    if(key === "week") return { from:shift(today, -6), to:today, label:"آخر 7 أيام" };
    return rangeOrig.apply(this, arguments);
  };
  newRange.__fin2 = 1;
  window.financeRange = newRange;
  if(typeof barOrig === "function"){
    var newBar = function(){
      var opts = [["today","النهاردة"],["week","آخر 7 أيام"],["month","الشهر ده"],["last","الشهر اللي فات"],["all","كل الفترة"]];
      var cur = (typeof financePeriod !== "undefined") ? financePeriod : "month";
      return '<div class="chat-mode" role="group" aria-label="الفترة" style="margin:0 0 12px;flex-wrap:wrap">' +
        opts.map(function(o){
          return '<button type="button" class="chat-mode-btn' + (cur === o[0] ? " active" : "") +
            '" data-action="finance-period" data-period="' + o[0] + '">' + o[1] + "</button>";
        }).join("") + "</div>";
    };
    newBar.__fin2 = 1;
    window.financePeriodBar = newBar;
  }
  var newView = function(){
    var html = viewOrig.apply(this, arguments);
    try{
      var t = (typeof financeTotals === "function") ? financeTotals() : null;
      if(t && html && html.indexOf('data-fin2') < 0){
        var line = '<div class="card" data-fin2="1"><div class="meta">' +
          'المحصّل في الفترة ' + (typeof money === "function" ? money(t.paid) : t.paid) +
          ' • الباقي على العملاء ' + (typeof money === "function" ? money(t.owed) : t.owed) +
          ' • عدد المبيعات ' + t.rows.length +
          '</div></div>';
        var marker = '<div class="section-head"><h2>المبيعات';
        var at = html.indexOf(marker);
        if(at > 0) html = html.slice(0, at) + line + html.slice(at);
      }
    }catch(e){}
    return html;
  };
  newView.__fin2 = 1;
  window.viewFinance = newView;
})();

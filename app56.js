/* شاشة المالية: فترة «النهاردة» زيادة. «آخر 7 أيام» و«كل
   الفترة» اتشالوا بطلب أحمد. الحسابات نفسها بتاعة
   financeTotals زي ما هي — بنغيّر المدى بس. */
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
    return rangeOrig.apply(this, arguments);
  };
  newRange.__fin2 = 1;
  window.financeRange = newRange;
  if(typeof barOrig === "function"){
    var newBar = function(){
      var opts = [["today","النهاردة"],["month","الشهر ده"],["last","الشهر اللي فات"]];
      var cur = (typeof financePeriod !== "undefined") ? financePeriod : "month";
      return '<div class="period-mode" role="group" aria-label="الفترة" style="margin:0 0 9px">' +
        opts.map(function(o){
          return '<button type="button" class="period-mode-btn' + (cur === o[0] ? " active" : "") +
            '" data-action="finance-period" data-period="' + o[0] +
            '" aria-pressed="' + (cur === o[0]) + '">' + o[1] + "</button>";
        }).join("") + "</div>";
    };
    newBar.__fin2 = 1;
    window.financePeriodBar = newBar;
  }
})();

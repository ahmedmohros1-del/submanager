/* «ربحت كام في نوفمبر» كان بيجاوب على الشهر الحالي. دلوقتي اسم الشهر
   بيتحوّل لمدى الشهر ده، والأرقام بتتقرأ من نفس حسابات شاشة المالية. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  var MONTHS = ["يناير","فبراير","مارس","ابريل","مايو","يونيو","يوليو","اغسطس",
    "سبتمبر","اكتوبر","نوفمبر","ديسمبر"];
  var NAMES = {
    sales: /(مبيعات|بعت|دخل)/,
    profit: /(ربح|مكسب|كسبت|صافي)/,
    expenses: /(مصروف|مصاريف|صرفت)/
  };

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function monthIndex(q){
    for(var i = 0; i < MONTHS.length; i++){
      if(q.indexOf(MONTHS[i]) >= 0) return i;
    }
    return -1;
  }
  function rangeFor(mi, q){
    var today = (typeof todayStr === "function") ? todayStr() : "";
    if(!today) return null;
    var year = parseInt(today.slice(0, 4), 10);
    var m = mi + 1;
    var first = today.slice(0, 4) + "-" + (m < 10 ? "0" + m : m) + "-01";
    /* لو الشهر لسه مجاش في السنة دي، يبقى المقصود السنة اللي فاتت */
    if(first > today) first = (year - 1) + first.slice(4);
    if(/السنه اللي فاتت|العام اللي فات|سنه فاتت/.test(q)) first = (year - 1) + first.slice(4);
    var parts = first.split("-");
    var last = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10), 0);
    var to = last.getFullYear() + "-" + ("0" + (last.getMonth() + 1)).slice(-2) + "-" +
      ("0" + last.getDate()).slice(-2);
    return { from: first, to: to, label: MONTHS[mi] + " " + parts[0] };
  }
  function answer(text){
    if(typeof financeTotals !== "function") return "";
    var q = norm(text);
    var mi = monthIndex(q);
    if(mi < 0) return "";
    if(/عميل|عميله|عليه|عليها/.test(q)) return "";
    var kind = NAMES.profit.test(q) ? "profit" : (NAMES.expenses.test(q) ? "expenses" : (NAMES.sales.test(q) ? "sales" : ""));
    if(!kind) return "";
    var range = rangeFor(mi, q);
    if(!range) return "";
    var t = financeTotals(range);
    var mny = (typeof money === "function") ? money : function(v){ return Math.round(v) + " جنيه"; };
    if(kind === "profit") return "ربح " + range.label + ": " + mny(t.profit) + "، من مبيعات " + mny(t.sales) + " ومصروفات " + mny(t.expTotal) + " وتكلفة اشتراكات " + mny(t.costTotal) + ".";
    if(kind === "expenses") return "مصروفات " + range.label + ": " + mny(t.expTotal) + "، وتكلفة الاشتراكات " + mny(t.costTotal) + ".";
    return "مبيعات " + range.label + ": " + mny(t.sales) + "، اتدفع منها " + mny(t.paid) + (t.owed > 0 ? " والباقي على العملاء " + mny(t.owed) : "") + ".";
  }

  window.sendChat = function(text){
    try{
      var out = answer(text);
      if(out){
        chatMessages.push({ who: "bot", text: out });
        if(typeof renderChatMessages === "function") renderChatMessages();
        return;
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

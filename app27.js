/* سؤالين يوميين مكانوش بيتجاوبوا:
   «النهارده كام» كان بيرد كأنه سؤال عن اشتراكات بتخلص النهارده،
   و«أكبر مصروف عندي إيه» كان بيرد بإجمالي المصروفات. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function pushBot(text){
    chatMessages.push({ who: "bot", text: text });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function mny(v){ return (typeof money === "function") ? money(v) : (v + " جنيه"); }

  function dateAnswer(text){
    var q = norm(text);
    var asksDate = /^(النهارده|انهارده|اليوم)\s+كام\s*[؟?]?$/.test(q) ||
      /(تاريخ\s+النهارده|كام\s+التاريخ|النهارده\s+تاريخ\s+كام)/.test(q);
    if(!asksDate) return "";
    if(typeof todayStr !== "function" || typeof fmtDate !== "function") return "";
    var t = todayStr();
    var days = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
    var d = null;
    try{ d = (typeof parseDate === "function") ? parseDate(t) : new Date(t); }catch(e){ d = new Date(t); }
    return "النهارده " + days[d.getDay()] + " " + fmtDate(t) + ".";
  }

  function biggestExpenseAnswer(text){
    var q = norm(text);
    if(!/(اكبر|اكثر|أكبر|أكثر)/.test(q)) return "";
    if(!/(مصروف|مصاريف|صرفت)/.test(q)) return "";
    if(!/(ايه|إيه|كام|مين)/.test(q)) return "";
    var list = (state.expenses || []).slice();
    if(!list.length) return "مفيش مصروفات مسجلة لسه.";
    list.sort(function(a, b){
      var av = (typeof expenseAmount === "function") ? expenseAmount(a) : Number(a.amount || 0);
      var bv = (typeof expenseAmount === "function") ? expenseAmount(b) : Number(b.amount || 0);
      return bv - av;
    });
    var top = list[0];
    var amount = (typeof expenseAmount === "function") ? expenseAmount(top) : Number(top.amount || 0);
    return "أكبر مصروف: " + (top.title || "مصروف") + " — " + mny(amount) +
      (top.date && typeof fmtDate === "function" ? " (تاريخه " + fmtDate(top.date) + ")" : "") + ".";
  }

  window.sendChat = function(text){
    try{
      var d = dateAnswer(text);
      if(d){ pushBot(d); return; }
    }catch(e){}
    try{
      var b = biggestExpenseAnswer(text);
      if(b){ pushBot(b); return; }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

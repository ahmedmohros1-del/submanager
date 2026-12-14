/* app90: المستحق خلال عدد أيام (اشتراكات + حسابات)، حكم على الشهر من الأرقام،
   الدفع الزيادة، تجديد اللي خلص، ودخل السنة بمداها.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app90) return;
  window.__app90 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function fmtD(d){ try{ return (typeof fmtDate === "function") ? fmtDate(d) : String(d||""); }catch(e){ return String(d||""); } }
  function today(){ try{ return (typeof todayStr === "function") ? todayStr() : new Date().toISOString().slice(0,10); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function subOf(c){ return (state.subscriptions || []).filter(function(x){ return x.customerId === c.id && String(x.status||"") !== "cancelled"; }); }
  function platOf(x){ var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0]; return (p && p.name) || x.platformName || ""; }
  function salesOf(c){ return (state.sales || []).filter(function(x){ return norm(x.customerName||"") === norm(c.name); }); }
  function owedOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += Math.max(0, (+x.price||0) - (+x.paid||0)); });
    salesOf(c).forEach(function(x){ t += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
    return t;
  }
  function daysLeft(s){
    try{ return Math.round((new Date(String(s).slice(0,10) + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000); }catch(e){ return 0; }
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) المستحق خلال عدد أيام: اشتراكات + حسابات */
    var inDays = q.match(/(?:فاضلها|فاضل|خلال|قرب|قربوا|باقي|باقى)\s*(?:ل|على|في|خلال)?\s*(\d{1,3})\s*(?:يوم|ايام)/) ||
                 q.match(/(\d{1,3})\s*(?:يوم|ايام)\s*(?:الجاي|الجايين|الجايين|القادمه|القادمة)/);
    if(inDays && /(اشتراك|اشتراكات|حساب|حسابات|هيخلص|بتخلص|تجديد)/.test(q)){
      var lim = parseInt(inDays[1],10);
      if(lim > 0){
        var items = [];
        (state.subscriptions || []).forEach(function(x){
          if(String(x.status||"") === "cancelled") return;
          var d = daysLeft(x.end);
          if(d >= 0 && d <= lim){
            var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
            items.push({ d:d, txt:(c ? c.name : "عميل") + " — " + platOf(x) + " بيخلص " + fmtD(x.end) + " (باقي " + d + " يوم)" });
          }
        });
        (state.accounts || []).forEach(function(a){
          if(String(a.status||"active") === "archived") return;
          var d = daysLeft(a.end);
          if(d >= 0 && d <= lim){
            items.push({ d:d, txt:"حساب " + (a.name || "رئيسي") + (a.platformName ? " (" + a.platformName + ")" : "") + " بيتجدد " + fmtD(a.end) + " (باقي " + d + " يوم)" });
          }
        });
        items.sort(function(a,b){ return a.d - b.d; });
        if(items.length) return "المستحق خلال " + lim + " يوم:\n• " + items.map(function(x){ return x.txt; }).join("\n• ");
        return "مفيش حاجة مستحقة خلال " + lim + " يوم — لا اشتراك بيخلص ولا حساب بيتجدد.";
      }
    }

    /* ٢) رأي في الشهر من الأرقام */
    if(/(رأيك|رايك|عامله ايه|عامل ايه|ماشي ازاي|ماشية ازاي|تقييم)\s*(في)?\s*(شغلي|الشغل|الشهر)/.test(q) || /(شغلي ماشي ازاي|الشهر ده ماشي)/.test(q)){
      var f = null;
      try{ if(typeof aiFinanceFacts === "function") f = aiFinanceFacts(); }catch(e){}
      var salesM = f && f.month ? (+f.month.sales||0) : 0;
      var profitM = f && f.month ? (+f.month.profit||0) : 0;
      var owedT = 0, owedN = 0;
      customers().forEach(function(c){ var o = owedOf(c); if(o > 0){ owedT += o; owedN++; } });
      var ending = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var d = daysLeft(x.end);
        if(d < 0){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          ending.push((c ? c.name : "عميل") + " (" + platOf(x) + ")");
        }
      });
      var lines = [];
      lines.push("الشهر ده: مبيعات " + money(salesM) + " وربح " + money(profitM) + ".");
      if(owedT > 0) lines.push("عندك " + money(owedT) + " عند " + owedN + " عميل — دي أسرع فلوس تقدر تجيبها.");
      if(ending.length) lines.push("في اشتراكات خلصت ومتجددتش: " + ending.join("، ") + " — جددها أو اقفلها.");
      if(!owedT && !ending.length) lines.push("مفيش متأخرات ولا اشتراكات واقفة — تمام.");
      return "تقييمي من أرقامك:\n• " + lines.join("\n• ");
    }

    /* ٣) الدفع الزيادة عن اللي عليه */
    if(/(زياده|زيادة|اكتر|أكتر|أكثر)\s*(\d{1,6})?\s*(عن|من)\s*(اللي|اللى)\s*(عليه|عليهم)/.test(q)){
      return "لو عميل دفع أكتر من اللي عليه، الزيادة متتسجلش كأنها سداد — خليها رصيد له عندك:\n" +
        "• سجّل الدفعة بقيمة اللي عليه بس، والزيادة قولها في الملاحظة: «دفع زيادة ١٠٠ رصيد للشهر الجاي».\n" +
        "• أو استخدمها كدفعة مقدمة على الشهر الجاي وقت التجديد.\n" +
        "التطبيق مابيسجلش رصيد سالب لوحده، فلو سجلت الزيادة كسداد هيبان إنه دفع أكتر وهو لسه هيجيله تجديد.";
    }

    /* ٤) تجديد اللي خلص */
    if(/(جدد|أجدد|اجدد)\s*(كل)?\s*(ال)?(اشتراكات|اشتراك)/.test(q) && /(خلص|خلصت|متجددش|واقف)/.test(q)){
      var done = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(daysLeft(x.end) < 0){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          done.push({ n:(c ? c.name : "عميل"), p:platOf(x), price:+x.price||0, d:Math.abs(daysLeft(x.end)) });
        }
      });
      if(!done.length) return "مفيش اشتراكات خلصت ومحتاجة تجديد ✅";
      return "اللي محتاج تجديد (" + done.length + "):\n" +
        done.map(function(x){ return "• " + x.n + " — " + x.p + " " + money(x.price) + " (خلص من " + x.d + " يوم)"; }).join("\n") +
        "\nمش هجدد من نفسي — اكتبلي «جدد " + done[0].n + " شهر» وأنا أعملك بطاقة التجديد بالسعر اللي تحدده.";
    }

    /* ٥) دخل السنة */
    if(/(السنة|السنه)\s*(كلها|دي|الحالية)?/.test(q) && /(دخل|مبيعات|كسبت|ربح|ايراد|إيراد)/.test(q) && !/(رفعت|زودت|غليت|نزلت|نزّلت|خفضت|خصم|نسب[هة]|مشد|مشي|هيخسرني|لو\s)/.test(q)){
      var y = today().slice(0,4);
      var salesY = 0, paidY = 0, expY = 0;
      (state.sales || []).forEach(function(x){
        if(String(x.date||"").slice(0,4) !== y) return;
        salesY += (+x.amount||0); paidY += (+x.paid||0);
      });
      (state.expenses || []).forEach(function(e){ if(String(e.date||"").slice(0,4) === y) expY += (+e.amount||0); });
      var costY = 0;
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") costY += (+x.cost||0) * 12; });
      return "سنة " + y + " (من 1 يناير لحد " + fmtD(today()) + "):\n" +
        "• المبيعات: " + money(salesY) + "، اتحصّل منها " + money(paidY) + ".\n" +
        "• المصروفات المسجلة: " + money(expY) + ".\n" +
        "• تكلفة الاشتراكات التقديرية للسنة: " + money(costY) + ".\n" +
        "• الصافي التقديري: " + money(salesY - expY - costY) + ".";
    }

    return "";
  }

  window.sendChat = function(text){
    try{
      var a = answer(text);
      if(a){
        chatMessages.push({ who:"bot", text:a, source:"local" });
        if(typeof renderChatMessages === "function") renderChatMessages();
        if(typeof persist === "function") persist();
        return;
      }
    }catch(e){}
    return chain.apply(this, arguments);
  };
})();

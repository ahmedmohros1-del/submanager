/* دفعة تالتة من الأسئلة اليومية: الفلوس اللي في إيده، أحسن عميل، عدد
   التجديدات، كشف حساب لعميل، مين عليه فلوس، وأسئلة الإعدادات
   (الوضع الليلي، الإشعارات، حساباتي، التطبيق بطيء). كلها قراءة. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function" || orig.__daily3) return;
  function norm(t){
    return (typeof normalizeChatText === "function")
      ? normalizeChatText(t || "") : String(t || "").toLowerCase();
  }
  function say(text){
    if(typeof aiSayBot === "function"){ aiSayBot(text, "local"); return; }
    chatMessages.push({ who:"bot", text:text });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function n(v){ return Number(v) || 0; }
  function plat(s){
    try{ if(typeof subPlatformName === "function") return subPlatformName(s); }catch(e){}
    return s.planName || "خدمة";
  }
  function fdate(s){
    try{ if(typeof fmtDate === "function") return fmtDate(s); }catch(e){}
    return s || "";
  }
  function moneyOf(v){
    try{ if(typeof money === "function") return money(v); }catch(e){}
    return String(v);
  }
  function customerInText(q){
    try{
      var best = null, len = 0;
      (state.customers || []).forEach(function(c){
        var nm = norm(c.name || "");
        if(nm.length < 3) return;
        if(q.indexOf(nm) >= 0 && nm.length > len){ best = c; len = nm.length; }
      });
      if(best) return best;
      var learned = (state.learn && state.learn.customers) ? state.learn.customers : {};
      Object.keys(learned).forEach(function(k){
        if(k.length < 3 || k.length <= len) return;
        if(q.indexOf(k) >= 0){
          var c = (typeof findCustomer === "function") ? findCustomer(learned[k]) : null;
          if(c){ best = c; len = k.length; }
        }
      });
      return best;
    }catch(e){ return null; }
  }
  function cashAnswer(){
    var salesPaid = 0, subPaid = 0, exp = 0;
    (state.sales || []).forEach(function(x){ salesPaid += n(x.paid); });
    (state.subscriptions || []).forEach(function(s){
      if(String(s.status || "") === "cancelled") return;
      subPaid += n(s.paid);
    });
    (state.expenses || []).forEach(function(x){ exp += n(x.amount); });
    var owedSales = 0, owedSubs = 0;
    (state.sales || []).forEach(function(x){ owedSales += Math.max(0, n(x.amount) - n(x.paid)); });
    (state.subscriptions || []).forEach(function(s){
      if(String(s.status || "") === "cancelled") return;
      owedSubs += Math.max(0, n(s.price) - n(s.paid));
    });
    var inHand = salesPaid + subPaid - exp;
    var owed = owedSales + owedSubs;
    if(!salesPaid && !subPaid && !exp && !owed)
      return "لسه مفيش فلوس مسجلة. أول بيع أو مصروف هيتحسب هنا على طول.";
    return "الفلوس اللي في إيدك تقريبًا " + moneyOf(inHand) +
      " (محصّل " + moneyOf(salesPaid + subPaid) + " − مصروفات " + moneyOf(exp) + ")" +
      "\nوليك عند العملاء " + moneyOf(owed) +
      (owed ? " (" + moneyOf(owedSales) + " مبيعات و" + moneyOf(owedSubs) + " اشتراكات)" : "");
  }
  function topCustomer(){
    var by = {}, best = "", bestVal = 0;
    (state.sales || []).forEach(function(x){
      var k = x.customerName || "";
      if(!k) return;
      by[k] = (by[k] || 0) + n(x.amount);
    });
    (state.subscriptions || []).forEach(function(s){
      if(String(s.status || "") === "cancelled") return;
      var c = (state.customers || []).filter(function(x){ return x.id === s.customerId; })[0];
      if(!c) return;
      by[c.name] = (by[c.name] || 0) + n(s.price);
    });
    Object.keys(by).forEach(function(k){ if(by[k] > bestVal){ bestVal = by[k]; best = k; } });
    if(!best) return "لسه مفيش عملاء بحركة فلوس.";
    return "أحسن عميل عندك: " + best + " بـ " + moneyOf(bestVal) +
      " (مبيعات + اشتراكات مسجلة).";
  }
  function statement(c){
    var subs = (state.subscriptions || []).filter(function(s){
      return s.customerId === c.id && String(s.status || "") !== "cancelled";
    });
    var sales = (state.sales || []).filter(function(x){ return x.customerName === c.name; });
    if(!subs.length && !sales.length) return (c.name || "العميل") + " مش عليه أي حركة مسجلة.";
    var lines = [], total = 0, paid = 0;
    subs.forEach(function(s){
      var due = Math.max(0, n(s.price) - n(s.paid));
      total += n(s.price); paid += n(s.paid);
      lines.push("• " + plat(s) + " — " + moneyOf(n(s.price)) +
        " (مدفوع " + moneyOf(n(s.paid)) + (due ? "، باقي " + moneyOf(due) : "") + ")" +
        (s.end ? " — ينتهي " + fdate(s.end) : ""));
    });
    sales.forEach(function(x){
      var due = Math.max(0, n(x.amount) - n(x.paid));
      total += n(x.amount); paid += n(x.paid);
      lines.push("• بيع " + (x.service || "") + " — " + moneyOf(n(x.amount)) +
        " (مدفوع " + moneyOf(n(x.paid)) + (due ? "، باقي " + moneyOf(due) : "") + ")" +
        (x.date ? " — " + fdate(x.date) : ""));
    });
    return "كشف حساب " + (c.name || "") + ":\n" + lines.join("\n") +
      "\nالإجمالي " + moneyOf(total) + "، اتدفع " + moneyOf(paid) +
      "، الباقي " + moneyOf(Math.max(0, total - paid));
  }
  function owesList(){
    var by = {};
    (state.sales || []).forEach(function(x){
      var r = Math.max(0, n(x.amount) - n(x.paid));
      if(!x.customerName || r <= 0) return;
      by[x.customerName] = (by[x.customerName] || 0) + r;
    });
    (state.subscriptions || []).forEach(function(s){
      if(String(s.status || "") === "cancelled") return;
      var c = (state.customers || []).filter(function(x){ return x.id === s.customerId; })[0];
      if(!c) return;
      var r = Math.max(0, n(s.price) - n(s.paid));
      if(r <= 0) return;
      by[c.name] = (by[c.name] || 0) + r;
    });
    var keys = Object.keys(by);
    if(!keys.length) return "محدش عليه فلوس دلوقتي — كله متسدد ✅";
    var total = 0;
    keys.forEach(function(k){ total += by[k]; });
    return "اللي عليهم فلوس دلوقتي:\n" +
      keys.map(function(k){ return "• " + k + ": " + moneyOf(by[k]); }).join("\n") +
      "\nالإجمالي " + moneyOf(total);
  }
  function reply(q){
    /* الفلوس اللي في إيده */
    if(/(فلوسي|فلوسى|في الخزنه|في الخزينة|الخزنه|معايا كام|معايا اد ايه|كاش في ايديه|الفلوس اللي في ايدي|فلوس في ايدي)/.test(q))
      return cashAnswer();
    /* أحسن عميل */
    if(/(احسن عميل|أحسن عميل|اكبر عميل|أكبر عميل|اكتر عميل|أكتر عميل|احلى عميل)/.test(q))
      return topCustomer();
    /* عدد التجديدات */
    if(/(كام مره جدد|كام مرة جدد|عدد التجديدات|جدد كام مره|جدد كام مرة)/.test(q)){
      var c = customerInText(q);
      if(!c) return "لأي عميل؟ اكتب الاسم وأنا أقولك.";
      var subs = (state.subscriptions || []).filter(function(s){ return s.customerId === c.id; });
      if(!subs.length) return (c.name || "العميل") + " معندوش اشتراكات مسجلة.";
      return "أنا مش بسجّل عدد مرات التجديد، بس ده اللي عندي عن " + c.name + ":\n" +
        subs.map(function(s){
          return "• " + plat(s) + " — من " + fdate(s.start) + " لـ " + fdate(s.end) +
            " (" + (String(s.status || "") === "cancelled" ? "ملغي" : "شغال") + ")";
        }).join("\n");
    }
    /* كشف حساب / تقرير لعميل */
    if(/(كشف حساب|تقرير للعميل|تقرير لعميل|حساب العميل|مطالبه|مطالبة)/.test(q)){
      var cc = customerInText(q);
      if(!cc) return "كشف حساب مين؟ اكتب اسم العميل وأنا أطلعلك التفاصيل.";
      return statement(cc);
    }
    /* مين عليه فلوس / أقبض من مين */
    if(/(مين عليه فلوس|مين عليهم فلوس|اقبض من مين|أقبض من مين|مين لسه مدفعش|مين مدفعش)/.test(q))
      return owesList();
    /* الوضع الليلي */
    if(/(الوضع الليلي|وضع ليلي|دارك مود|dark mode)/.test(q))
      return "مفيش زرار وضع ليلي جوه التطبيق — بيتبع إعداد جهازك تلقائيًا. " +
        "لو جهازك على الوضع الليلي، التطبيق بيمشي معاه.";
    /* الإشعارات */
    if(/(فعل الاشعارات|فعّل الإشعارات|الاشعارات|الإشعارات|اشعارات التذكير)/.test(q))
      return "من الإعدادات ⚙️ → قسم التذكيرات → دوس «تفعيل الإشعارات» ووافق على إذن المتصفح. " +
        "بعدها بيجيلك ملخص المتأخرات مرة واحدة في اليوم لما تفتح التطبيق.";
    /* حساباتي */
    if(/(اشوف حساباتي|أشوف حساباتي|فين حساباتي|شاشه حساباتي|شاشة حساباتي|الحسابات الرئيسيه)/.test(q))
      return "من تحت: تبويب «حساباتي» 👑 — فيه الحسابات الرئيسية، ومنه «＋ حساب رئيسي» لإضافة واحد جديد.";
    /* التطبيق بطيء */
    if(/(التطبيق بطيء|بطيء|بيقعد كتير|بياخد وقت|بيهنج)/.test(q))
      return "جرّب: اقفل التطبيقات التانية، وحدّث الصفحة، وامسح كاش المتصفح. " +
        "لو لسه بطيء قولي عند أنهي شاشة بالظبط (الرئيسية؟ المالية؟) وأنا أبص معاك.";
    return "";
  }
  var wrapped = function(text){
    try{
      var q = norm(text);
      if(q && typeof state !== "undefined" && state){
        var out = reply(q);
        if(out){
          try{
            chatMessages.push({ who:"user", text:String(text || "") });
            var input = document.getElementById("chatInput");
            if(input) input.value = "";
            if(typeof renderChatMessages === "function") renderChatMessages();
            if(input) input.focus();
          }catch(e){}
          say(out);
          return;
        }
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
  wrapped.__daily3 = 1;
  window.sendChat = wrapped;
})();

/* دفعة تانية من الأسئلة اليومية: سلام آخر اليوم، «انت شغال امتى»،
   مكسب النهاردة، ملخص الشهر، عملاء جدد، خصم، النت والشاشة، ونصيحة.
   كلها قراءة أو رد كلام — مفيش أي تغيير في الفلوس. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function" || orig.__daily2) return;
  function norm(t){
    return (typeof normalizeChatText === "function")
      ? normalizeChatText(t || "") : String(t || "").toLowerCase();
  }
  function say(text){
    if(typeof aiSayBot === "function"){ aiSayBot(text, "local"); return; }
    chatMessages.push({ who:"bot", text:text });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function pick(list){
    try{ if(typeof rotateReply === "function") return rotateReply(list, "daily2"); }catch(e){}
    return list[Math.floor(Math.random() * list.length)];
  }
  function n(v){ return Number(v) || 0; }
  function todayS(){ return (typeof todayStr === "function") ? todayStr() : ""; }
  function monthKey(d){ return String(d || "").slice(0, 7); }
  /* أرقام اليوم من نفس مصدر شاشة المالية (financeTotals) عشان الشات
     والشاشة ما يختلفوش: بتحسب سطور الاشتراكات والتجديدات وتكلفة
     الحسابات الرئيسية ومنع الحساب المزدوج. */
  function dayProfit(day){
    var t = null;
    try{ if(typeof financeTotals === "function") t = financeTotals({ from:day, to:day, label:"يوم" }); }catch(e){ t = null; }
    if(t) return { sales:t.sales, paid:t.paid, exp:t.expTotal, cost:t.costTotal, profit:t.profit };
    var sales = 0, paid = 0, exp = 0;
    (state.sales || []).forEach(function(x){
      if(x.date !== day) return;
      sales += n(x.amount); paid += n(x.paid);
    });
    (state.expenses || []).forEach(function(x){ if(x.date === day) exp += n(x.amount); });
    return { sales:sales, paid:paid, exp:exp, cost:0, profit:sales - exp };
  }
  function monthSummary(){
    var mk = monthKey(todayS());
    var sales = 0, paid = 0, exp = 0, cnt = 0, top = {}, topName = "", topVal = 0;
    (state.sales || []).forEach(function(x){
      if(monthKey(x.date) !== mk) return;
      cnt++;
      sales += n(x.amount); paid += n(x.paid);
      var who = x.customerName || "بدون اسم";
      top[who] = (top[who] || 0) + n(x.amount);
    });
    (state.expenses || []).forEach(function(x){ if(monthKey(x.date) === mk) exp += n(x.amount); });
    /* نفس أرقام شاشة المالية بالظبط */
    var ft = null;
    try{ if(typeof financeTotals === "function") ft = financeTotals({ from:mk + "-01", to:mk + "-31", label:"شهر" }); }catch(e){ ft = null; }
    /* أكتر عميل من نفس سطور شاشة المالية (بتشمل سطور الاشتراكات) */
    if(ft && ft.rows && ft.rows.length){
      top = {};
      ft.rows.forEach(function(r){
        var k = r.customer || "";
        if(!k) return;
        top[k] = (top[k] || 0) + (Number(r.amount) || 0);
      });
      topVal = 0; topName = "";
    }
    Object.keys(top).forEach(function(k){ if(top[k] > topVal){ topVal = top[k]; topName = k; } });
    var newCust = (state.customers || []).filter(function(c){
      return c.createdAt && monthKey(String(c.createdAt).slice(0, 10)) === mk;
    }).length;
    var activeSubs = (state.subscriptions || []).filter(function(s){
      return (typeof subActive === "function") ? subActive(s)
        : (String(s.status || "") !== "cancelled" && String(s.end || "") >= todayS());
    }).length;
    if(!cnt && !exp) return "الشهر ده لسه مفيهوش حركة مسجّلة: مفيش مبيعات ولا مصاريف.";
    var fSales = ft ? ft.sales : sales, fPaid = ft ? ft.paid : paid;
    var fExp = ft ? ft.expTotal : exp, fCost = ft ? ft.costTotal : 0;
    var fProfit = ft ? ft.profit : (sales - exp);
    var out = "ملخص الشهر (" + mk + "):\n" +
      "• " + (ft ? ft.rows.length : cnt) + " سطر بإجمالي " + money(fSales) + " (اتحصّل منها " + money(fPaid) + ")" +
        (ft && ft.rows.length > cnt ? " — منهم " + money(fSales - sales) + " سطر اشتراك، و" + cnt + " بيع مسجل بـ " + money(sales) : "") + "\n" +
      "• مصروفات " + money(fExp) + (fCost ? " + تكلفة اشتراكات " + money(fCost) : "") + "\n" +
      "• الربح " + money(fProfit);
    if(topName) out += "\n• أكتر عميل: " + topName + " بـ " + money(topVal);
    out += "\n• " + newCust + " عميل جديد، و" + activeSubs + " اشتراك شغال";
    return out;
  }
  function newCustomersThisMonth(){
    var mk = monthKey(todayS());
    var list = (state.customers || []).filter(function(c){
      return c.createdAt && monthKey(String(c.createdAt).slice(0, 10)) === mk;
    });
    if(!list.length) return "مفيش عميل جديد اتضاف الشهر ده. تحب نضيف واحد؟";
    return list.length + " عميل جديد الشهر ده: " +
      list.slice(0, 6).map(function(c){ return c.name; }).join("، ") +
      (list.length > 6 ? " وغيرهم" : "");
  }
  function reply(q){
    /* سلام آخر اليوم */
    if(/(تصبح على خير|تصبح علي خير|يلا تصبح على خير|سلام بقى|انا ماشي)/.test(q))
      return pick([
        "تصبح على خير يا أحمد 🌙 بكرة نبدأ نضيف اللي فاضل.",
        "خير يا أحمد، وارتاح. شغلك محفوظ على جهازك."
      ]);
    /* متاح امتى */
    if(/(شغال امتى|شغال امتي|موجود امتى|موجود امتي|هتكون معايا|هتكون موجود|بتفتح امتى|بتشتغل امتى)/.test(q))
      return "أنا معاك على جهازك في أي وقت — مفيش مواعيد ولا انتظار. " +
        "بس البوت الذكي (لو مفعّل مفتاح) محتاج نت؛ باقي التطبيق شغال من غيره.";
    /* مكسب النهاردة */
    if(/(مكسبي|ربحي|كسبت|كسبان)\s*(النهارده|النهاردة|اليوم)?\s*(كام|قد ايه|قد ايه)/.test(q) ||
       /(مكسب|ربح)\s+(النهارده|النهاردة|اليوم)/.test(q)){
      var p = dayProfit(todayS());
      if(!p.sales && !p.exp) return "النهاردة لسه مفيش مبيعات ولا مصاريف مسجلة (0 جنيه مبيعات و0 جنيه مصاريف).";
      return "مكسب النهاردة:\n• مبيعات " + money(p.sales) + " (اتحصّل منها " + money(p.paid) + ")" +
        "\n• مصروفات " + money(p.exp) + "\n• الصافي " + money(p.profit);
    }
    /* ملخص الشهر */
    if(/(تلخصلي الشهر|ملخص الشهر|تقرير الشهر|الشهر ده عامل ايه|الشهر عامل ايه|ملخص شهر)/.test(q))
      return monthSummary();
    /* عملاء جدد */
    if(/(كام|عدد)\s*عميل\s*(جديد|جدد)/.test(q) || /عميل جديد الشهر/.test(q))
      return newCustomersThisMonth();
    /* خصم */
    if(/(خصم|تخفيض|اخفض السعر|انزل بالسعر)/.test(q))
      return "مفيش زرار خصم مخصوص، بس تقدر تسجّل البيع بالمبلغ اللي انت عايزه — " +
        "أو تعدّل البيع من بطاقته بعد ما تسجله. قولي اسم العميل والمبلغ الجديد وأنا أعملك بطاقة.";
    /* النت */
    if(/(النت قطع|مفيش نت|من غير نت|بدون نت|الشبكه وقعت|الشبكة وقعت)/.test(q))
      return "التطبيق شغال على جهازك من غير نت — البيع والمصروف والعميل بيتسجّلوا عادي. " +
        "اللي محتاج نت هو البوت الذكي بس، ولو النت قطع مش هيطلع رد خالص — كل الردود من الموديل.";
    /* الشاشة/التطبيق */
    if(/(الشاشه مش شغاله|الشاشة مش شغالة|مش بيفتح|واقف|بيعلّق|بيعلك|الزرار مش شغال)/.test(q))
      return "جرّب الأول تقفل التطبيق وتفتحه تاني، ولو لسه: حدّث الصفحة (اسحب لتحت)، " +
        "وبعدها امسح كاش المتصفح. بياناتك محفوظة على جهازك ومش هتضيع.";
    /* نصيحة */
    if(/^(قولي نصيحه|نصيحه|عندك نصيحه|اديني نصيحه|قولي نصيحة|نصيحة)/.test(q))
      return pick([
        "أقوى حاجة في شغلك إنك تعرف مين عليه فلوس من غير ما تفتح دفتر: ابعتله رسالة واحدة الأسبوع ده.",
        "قبل ما تزوّد عميل جديد، اقفل حساب قديم واقبضه — الفلوس القديمة هي اللي بتوقف الشغل.",
        "سجّل البيع ساعة ما يحصل، مش آخر اليوم. اللي بيتأجل بيتنسى.",
        "خلّي سعرك مكتوب ومعلوم، والخصم يبقى استثناء مش قاعدة."
      ]);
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
  wrapped.__daily2 = 1;
  window.sendChat = wrapped;
})();

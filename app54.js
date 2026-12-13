/* دفعة رابعة: أسئلة «إيه اللي حصل النهاردة»، مقارنة الشهر باللي فات،
   مين محتاج متابعة، الاشتراكات اللي عليها باقي، رسالة لكل اللي عليهم
   فلوس، إزاي بيتحسب الربح، خطة الشهر الجاي، وضع الشغل، ملخص عميل،
   الشغل من الموبايل، وتوقّع لو رفع السعر. كلها قراءة وحساب — مفيش أي
   تعديل على البيانات ولا فلوس بتتحرك. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function" || orig.__daily4) return;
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
  function m(v){ try{ return (typeof money === "function") ? money(v) : String(v); }catch(e){ return String(v); } }
  function fd(v){ try{ return (typeof fmtDate === "function") ? fmtDate(v) : String(v || ""); }catch(e){ return String(v || ""); } }
  function plat(s){
    try{ if(typeof subPlatformName === "function") return subPlatformName(s); }catch(e){}
    return s.planName || "خدمة";
  }
  function todayS(){ return (typeof todayStr === "function") ? todayStr() : ""; }
  function mk(d){ return String(d || "").slice(0, 7); }
  function dayDiff(a, b){
    try{
      return Math.round((new Date(a + "T00:00:00") - new Date(b + "T00:00:00")) / 86400000);
    }catch(e){ return 0; }
  }
  function custOf(s){
    return (state.customers || []).filter(function(c){ return c.id === s.customerId; })[0] || null;
  }
  function activeSubs(){
    return (state.subscriptions || []).filter(function(s){ return String(s.status || "") !== "cancelled"; });
  }
  function customerInText(q){
    try{
      /* «محمود عليه كام؟»: «عليه» فيها «علي» فكانت بتختار «محمود علي».
         بنشيل ضمائر «على» من النص قبل مطابقة الأسماء. */
      q = String(q || "").replace(/عليه|عليها|عليهم|علينا|عليك|علية/g, " ٱ ");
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
  function fromFinance(from, to){
    try{
      if(typeof financeTotals !== "function") return null;
      var t = financeTotals({ from:from, to:to, label:"فترة" });
      return { sales:t.sales, paid:t.paid, cnt:t.rows.length, exp:t.expTotal, cost:t.costTotal, net:t.profit };
    }catch(e){ return null; }
  }
  function dayStats(day){
    var f = fromFinance(day, day);
    if(f) return f;
    var sales = 0, paid = 0, cnt = 0, exp = 0;
    (state.sales || []).forEach(function(x){
      if(x.date !== day) return;
      cnt++; sales += n(x.amount); paid += n(x.paid);
    });
    (state.expenses || []).forEach(function(x){ if(x.date === day) exp += n(x.amount); });
    return { sales:sales, paid:paid, cnt:cnt, exp:exp, cost:0, net:sales - exp };
  }
  function monthStats(month){
    var f = fromFinance(month + "-01", month + "-31");
    if(f) return f;
    var sales = 0, paid = 0, cnt = 0, exp = 0;
    (state.sales || []).forEach(function(x){
      if(mk(x.date) !== month) return;
      cnt++; sales += n(x.amount); paid += n(x.paid);
    });
    (state.expenses || []).forEach(function(x){ if(mk(x.date) === month) exp += n(x.amount); });
    return { sales:sales, paid:paid, cnt:cnt, exp:exp, cost:0, net:sales - exp };
  }
  function prevMonth(key){
    var y = Number(key.slice(0, 4)), mo = Number(key.slice(5, 7)) - 1;
    if(mo === 0){ y--; mo = 12; }
    return y + "-" + (mo < 10 ? "0" + mo : mo);
  }
  function owes(){
    var by = {};
    (state.sales || []).forEach(function(x){
      var r = Math.max(0, n(x.amount) - n(x.paid));
      if(!x.customerName || r <= 0) return;
      by[x.customerName] = (by[x.customerName] || 0) + r;
    });
    activeSubs().forEach(function(s){
      var c = custOf(s);
      if(!c) return;
      var r = Math.max(0, n(s.price) - n(s.paid));
      if(r <= 0) return;
      by[c.name] = (by[c.name] || 0) + r;
    });
    return by;
  }
  function todayRecap(){
    var d = todayS(), t = dayStats(d);
    var newCust = (state.customers || []).filter(function(c){
      return c.createdAt && String(c.createdAt).slice(0, 10) === d;
    }).length;
    if(!t.cnt && !t.exp && !newCust)
      return "النهاردة لسه مفيش حركة مسجلة. تحب نسجل بيع أو مصروف دلوقتي؟";
    var out = "النهاردة (" + fd(d) + "):";
    out += "\n• " + (t.cnt ? t.cnt + " بيع بإجمالي " + m(t.sales) + " (اتحصّل " + m(t.paid) + ")" : "مفيش مبيعات");
    out += "\n• مصروفات " + m(t.exp);
    if(newCust) out += "\n• " + newCust + " عميل جديد";
    return out;
  }
  function compareMonths(){
    var cur = mk(todayS()), prev = prevMonth(cur);
    var a = monthStats(cur), b = monthStats(prev);
    if(!a.sales && !a.exp && !b.sales && !b.exp)
      return "مفيش حركة في الشهر ده ولا اللي فات، فمفيش مقارنة لسه.";
    function delta(x, y, label){
      var diff = x - y;
      var dir = diff > 0 ? "زيادة" : (diff < 0 ? "نقص" : "زي ما هو");
      return label + ": " + m(y) + " → " + m(x) +
        (diff ? " (" + dir + " " + m(Math.abs(diff)) + ")" : " (" + dir + ")");
    }
    return "مقارنة " + prev + " بـ " + cur + ":\n" +
      "• " + delta(a.sales, b.sales, "المبيعات") + "\n" +
      "• " + delta(a.paid, b.paid, "المحصّل") + "\n" +
      "• " + delta(a.exp, b.exp, "المصروفات") + "\n" +
      "• " + delta(a.net, b.net, "الصافي");
  }
  function needsFollowUp(){
    var today = todayS(), lines = [];
    activeSubs().forEach(function(s){
      var d = dayDiff(s.end, today);
      var c = custOf(s);
      if(d <= 2 && d >= -30)
        lines.push("• " + (c ? c.name : "عميل") + " — " + plat(s) +
          (d < 0 ? " خلص من " + Math.abs(d) + " يوم" : (d === 0 ? " بيخلص النهاردة" : " بيخلص بعد " + d + " يوم")));
    });
    var oldDebt = [];
    (state.sales || []).forEach(function(x){
      var r = Math.max(0, n(x.amount) - n(x.paid));
      if(!x.customerName || r <= 0) return;
      if(x.date && -dayDiff(x.date, today) >= 14)
        oldDebt.push(x.customerName + " (" + m(r) + ")");
    });
    if(oldDebt.length) lines.push("• فلوس قديمة على: " + oldDebt.slice(0, 4).join("، "));
    (state.customers || []).forEach(function(c){
      var has = activeSubs().some(function(s){ return s.customerId === c.id; });
      if(!has) lines.push("• " + c.name + " معندوش اشتراك شغال — فرصة تجديد");
    });
    if(!lines.length) return "مفيش حد محتاج متابعة دلوقتي — كله متظبط ✅";
    return "محتاجين متابعة:\n" + lines.slice(0, 8).join("\n");
  }
  function unpaidSubs(){
    var list = activeSubs().filter(function(s){ return Math.max(0, n(s.price) - n(s.paid)) > 0; });
    if(!list.length) return "كل الاشتراكات الشغالة متسددة ✅";
    var total = 0;
    list.forEach(function(s){ total += Math.max(0, n(s.price) - n(s.paid)); });
    return "اشتراكات عليها باقي:\n" + list.map(function(s){
      var c = custOf(s);
      return "• " + (c ? c.name : "عميل") + " — " + plat(s) + ": باقي " +
        m(Math.max(0, n(s.price) - n(s.paid))) + " (ينتهي " + fd(s.end) + ")";
    }).join("\n") + "\nالإجمالي " + m(total);
  }
  function messageAllDebtors(){
    var by = owes(), keys = Object.keys(by);
    if(!keys.length) return "محدش عليه فلوس، فمفيش رسائل تتبعت ✅";
    var parts = keys.slice(0, 5).map(function(k){
      return "— لـ " + k + ":\nمساء الخير يا " + k + " 👋\nتذكير بسيط: باقي عليك " +
        m(by[k]) + " من اشتراكاتك. لو تحب نجدد أو نظبط الدفع قولي.";
    });
    return "جاهزة للنسخ — رسالة لكل واحد:\n" + parts.join("\n\n") +
      (keys.length > 5 ? "\n(وفيه " + (keys.length - 5) + " كمان)" : "");
  }
  function profitHow(){
    return "الربح عندي = المبيعات − المصروفات (وتكلفة تجديد الحسابات الرئيسية).\n" +
      "المحصّل مش ربح: اللي لسه على العملاء بيتحسب «ليك عند العملاء» لحد ما يقبض.\n" +
      "اسألني «مكسبي النهاردة كام» أو «ممكن تلخصلي الشهر» وأنا أحسبها بالظبط.";
  }
  function planNextMonth(){
    var by = owes(), keys = Object.keys(by), today = todayS();
    var soon = activeSubs().filter(function(s){
      var d = dayDiff(s.end, today);
      return d >= 0 && d <= 30;
    });
    var lines = [];
    if(keys.length) lines.push("• اقبض " + keys.slice(0, 3).map(function(k){ return k + " (" + m(by[k]) + ")"; }).join("، ") + " قبل أي حاجة جديدة");
    if(soon.length) lines.push("• " + soon.length + " اشتراك بيتجدد خلال الشهر — جهّز رسايل التجديد بدري");
    (state.customers || []).forEach(function(c){
      var has = activeSubs().some(function(s){ return s.customerId === c.id; });
      if(!has) lines.push("• " + c.name + " مش عليه اشتراك شغال — كلمه");
    });
    if(!lines.length) lines.push("• مفيش مستحقات ولا تجديدات قريبة — دي فرصة تزوّد عميلين جداد");
    return "خطة الشهر الجاي:\n" + lines.slice(0, 5).join("\n");
  }
  function statusSnapshot(){
    var cur = mk(todayS()), a = monthStats(cur), by = owes();
    var owed = 0; Object.keys(by).forEach(function(k){ owed += by[k]; });
    return "وضع الشغل:\n" +
      "• الشهر ده: " + a.cnt + " بيع بـ " + m(a.sales) + "، اتحصّل " + m(a.paid) + "\n" +
      "• مصروفات " + m(a.exp) + "، الصافي " + m(a.sales - a.exp) + "\n" +
      "• " + activeSubs().length + " اشتراك شغال، و" + (state.customers || []).length + " عميل\n" +
      "• ليك عند العملاء " + m(owed) + (Object.keys(by).length ? " (" + Object.keys(by).length + " عميل)" : "");
  }
  function customerSummary(c){
    var subs = (state.subscriptions || []).filter(function(s){ return s.customerId === c.id; });
    var sales = (state.sales || []).filter(function(x){ return x.customerName === c.name; });
    if(!subs.length && !sales.length) return (c.name || "العميل") + " مش عليه أي حركة مسجلة لسه.";
    var due = 0;
    subs.forEach(function(s){ if(String(s.status || "") !== "cancelled") due += Math.max(0, n(s.price) - n(s.paid)); });
    sales.forEach(function(x){ due += Math.max(0, n(x.amount) - n(x.paid)); });
    var out = (c.name || "العميل") + (c.phone ? " — " + c.phone : "") + ":\n";
    subs.forEach(function(s){
      out += "• " + plat(s) + " — " + (String(s.status || "") === "cancelled" ? "ملغي" : "شغال") +
        " — ينتهي " + fd(s.end) + (Math.max(0, n(s.price) - n(s.paid)) > 0 ? " — باقي " + m(Math.max(0, n(s.price) - n(s.paid))) : " — متسدد") + "\n";
    });
    if(sales.length) out += "• " + sales.length + " بيع مسجل بإجمالي " + m(sales.reduce(function(a2, x){ return a2 + n(x.amount); }, 0)) + "\n";
    out += "الباقي عليه: " + m(due);
    return out;
  }
  function raiseProjection(q){
    var mm = q.match(/(\d{1,5})/);
    var num = mm ? Number(mm[1]) : 0;
    if(!num) return "رفع السعر بكام؟ اكتب الرقم وأنا أحسبها.";
    var subs = activeSubs();
    if(!subs.length) return "مفيش اشتراكات شغالة أحسب عليها لسه.";
    var monthly = subs.reduce(function(a, s){ return a + n(s.price); }, 0);
    var isPct = /(%|٪|في الميه|بالميه|في المئة|بالمئة)/.test(q);
    var extra = 0;
    if(isPct){
      /* نسبة: كل اشتراك بيزيد بنسبته من سعره */
      subs.forEach(function(s){ extra += Math.round(n(s.price) * num / 100); });
    } else {
      extra = num * subs.length;
    }
    var after = monthly + extra;
    var avgOld = monthly / subs.length, avgNew = after / subs.length;
    /* تكلفة الاشتراكات جزء من الحسبة: رفع السعر مش ربح صافي لوحده */
    var costNow = 0;
    try{
      if(typeof financeTotals === "function" && typeof todayStr === "function"){
        var t0 = todayStr();
        var ft = financeTotals({ from: t0.slice(0,8) + "01", to: t0, label: "الشهر" });
        costNow = ft && ft.costTotal ? ft.costTotal : 0;
      }
    }catch(e){ costNow = 0; }
    var netOld = monthly - costNow, netNew = after - costNow;
    return "لو رفعت السعر " + (isPct ? num + "٪" : m(num)) + " على " + subs.length + " اشتراك شغال:\n" +
      "• الدخل الشهري من " + m(monthly) + " لـ " + m(after) +
      "\n• فرق " + m(extra) + " في الشهر (" + m(extra * 12) + " في السنة لو كلهم كملوا)" +
      "\n• يعني بدل ما الاشتراك بيدخل " + m(Math.round(avgOld)) + " هيدخل " + m(Math.round(avgNew)) +
      "\n• صافي بعد تكلفة الاشتراكات: من " + m(netOld) + " لـ " + m(netNew) +
      (netNew < 0 ? " (لسه خسارة)" : "");
  }
  function reply(q){
    /* إيه اللي حصل النهاردة */
    if(/(النهارده|اليوم)\s*(عملت|عملنا|حصل)\s*(ايه|إيه)/.test(q) ||
       /^(ملخص النهارده|ملخص اليوم|اخبار النهارده|أخبار النهارده|ايه اللي عملته النهارده)/.test(q))
      return todayRecap();
    /* مقارنة شهرين */
    if(/(قارن|مقارنه|الفرق)\s*(بين)?\s*.*شهر/.test(q) || /الشهر ده والشهر اللي فات/.test(q))
      return compareMonths();
    /* مين محتاج متابعة */
    if(/(مين محتاج متابعه|مين محتاج متابعة|مين لازم اتابعه|مين ورايا|مين محتاج مكالمه)/.test(q))
      return needsFollowUp();
    /* اشتراكات عليها باقي */
    if(/اشتراكات?\s*(اللي|اللى)?\s*(مش مدفوعه|مش مدفوعة|عليها باقي|متاخره|متأخرة)/.test(q) ||
       /(مش مدفوعه|مش مدفوعة)\s*(اشتراكات|اشتراك)/.test(q))
      return unpaidSubs();
    /* رسالة لكل اللي عليهم فلوس */
    if(/رسال[هة]\s*(لكل|للناس|للعملاء|للي عليهم)/.test(q) || /رسايل للعملاء/.test(q))
      return messageAllDebtors();
    /* إزاي بيتحسب الربح */
    if(/(ازاي|إزاي|ازاى)\s*(احسب|بحسب|بيتحسب|بيتحدد)\s*(الربح|المكسب)/.test(q))
      return profitHow();
    /* خطة الشهر الجاي */
    if(/(خطه|خطة)\s*(الشهر الجاي|الشهر القادم|للشهر الجاي)/.test(q))
      return planNextMonth();
    /* وضع الشغل */
    if(/(وضع الشغل|حاله الشغل|حالة الشغل|الشغل عامل ايه|عايز اعرف وضعي|اخبار الشغل)/.test(q))
      return statusSnapshot();
    /* ملخص عميل */
    if(/(ملخص|تقرير|كشف)\s*(للعميل|لعميل|عن العميل)/.test(q) || /ملخص للعميل/.test(q)){
      var c = customerInText(q);
      if(!c) return "ملخص مين؟ اكتب اسم العميل.";
      return customerSummary(c);
    }
    /* الشغل من الموبايل */
    if(/(من الموبايل|على الموبايل|اشغل من الموبايل|افتحه من الموبايل)/.test(q))
      return "افتح نفس اللينك من متصفح الموبايل، وبعدها من قائمة المتصفح اختار «إضافة إلى الشاشة الرئيسية» — " +
        "هيفتح زي تطبيق، وبيشتغل من غير نت كمان.";
    /* لو رفعت السعر */
    if(/(لو رفعت السعر|لو زودت السعر|لو زوّدت السعر|لو رفعت سعري|لو رفعت سعر|لو غيرت السعر)/.test(q))
      return raiseProjection(q);
    /* زهقان من الشغل */
    if(/(زهقان من الشغل|زهقت من الشغل|مليت من الشغل|تعبت من الشغل)/.test(q))
      return "طبيعي، الشغل اللي بيتكرر كل يوم بيهدّ. جرّب حاجة واحدة صغيرة: اقفل حساب واحد واخد فلوسه، " +
        "هتحس إنك مشيت خطوة. تحب أقولك أقرب واحد؟";
    /* مين زاد عندي */
    if(/(مين زاد عندي|مين جديد عندي|مين اتضاف عندي)/.test(q)){
      var cur = mk(todayS());
      var list = (state.customers || []).filter(function(c){
        return c.createdAt && mk(String(c.createdAt).slice(0, 10)) === cur;
      });
      return list.length ? list.length + " عميل جديد الشهر ده: " + list.map(function(c){ return c.name; }).join("، ")
        : "مفيش عميل جديد الشهر ده لسه.";
    }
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
  wrapped.__daily4 = 1;
  window.sendChat = wrapped;
})();

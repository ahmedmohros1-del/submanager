/* دفعة خامسة: فترات زمنية أوسع (امبارح، الأسبوع، شهر بالاسم)، آخر عميل
   اتضاف، هل العميل دفع، عدد الحسابات الرئيسية، سعر منصة، وإدخال إنجليزي
   بيرجّعه للعربي بأمان. كلها قراءة — مفيش أي تعديل. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function" || orig.__daily5) return;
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
  function todayS(){ return (typeof todayStr === "function") ? todayStr() : ""; }
  function plat(s){
    try{ if(typeof subPlatformName === "function") return subPlatformName(s); }catch(e){}
    return s.planName || "خدمة";
  }
  function shiftDay(day, delta){
    try{
      var d = new Date(day + "T00:00:00");
      d.setDate(d.getDate() + delta);
      var mm = d.getMonth() + 1, dd = d.getDate();
      return d.getFullYear() + "-" + (mm < 10 ? "0" + mm : mm) + "-" + (dd < 10 ? "0" + dd : dd);
    }catch(e){ return day; }
  }
  function stats(fromDay, toDay){
    var sales = 0, paid = 0, cnt = 0, exp = 0;
    (state.sales || []).forEach(function(x){
      if(!x.date || x.date < fromDay || x.date > toDay) return;
      cnt++; sales += n(x.amount); paid += n(x.paid);
    });
    (state.expenses || []).forEach(function(x){
      if(!x.date || x.date < fromDay || x.date > toDay) return;
      exp += n(x.amount);
    });
    return { sales:sales, paid:paid, cnt:cnt, exp:exp, net:sales - exp };
  }
  function lineFor(label, s){
    if(!s.cnt && !s.exp) return label + ": مفيش حركة مسجلة";
    return label + ": " + (s.cnt ? s.cnt + " بيع بـ " + m(s.sales) + " (اتحصّل " + m(s.paid) + ")" : "مفيش مبيعات") +
      "، مصروفات " + m(s.exp) + "، الصافي " + m(s.net);
  }
  var MONTHS = ["يناير","فبراير","مارس","ابريل","مايو","يونيو","يوليو","اغسطس","سبتمبر","اكتوبر","نوفمبر","ديسمبر"];
  function monthOfName(q){
    for(var i = 0; i < MONTHS.length; i++){
      if(q.indexOf(MONTHS[i]) >= 0) return { key:(new Date().getFullYear()) + "-" + (i + 1 < 10 ? "0" + (i + 1) : (i + 1)), name:MONTHS[i] };
    }
    return null;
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
  function paidStatus(c){
    var subs = (state.subscriptions || []).filter(function(s){
      return s.customerId === c.id && String(s.status || "") !== "cancelled";
    });
    var sales = (state.sales || []).filter(function(x){ return x.customerName === c.name; });
    var total = 0, paid = 0;
    subs.forEach(function(s){ total += n(s.price); paid += n(s.paid); });
    sales.forEach(function(x){ total += n(x.amount); paid += n(x.paid); });
    if(!total) return (c.name || "العميل") + " مش عليه أي مبلغ مسجل.";
    var due = Math.max(0, total - paid);
    if(due <= 0) return (c.name || "العميل") + " دفع كل حاجة ✅ (دفع " + m(paid) + " من " + m(total) + ")";
    return (c.name || "العميل") + (paid > 0 ? " دفع " + m(paid) + " من " + m(total) : " لسه مدفعش حاجة من " + m(total)) +
      "، وفاضل عليه " + m(due);
  }
  function lastCustomer(){
    var list = (state.customers || []).slice();
    if(!list.length) return "لسه مفيش عملاء مسجلين.";
    var withDate = list.filter(function(c){ return c.createdAt; });
    var c = null;
    if(withDate.length){
      withDate.sort(function(a, b){ return String(a.createdAt) < String(b.createdAt) ? 1 : -1; });
      c = withDate[0];
    } else {
      c = list[list.length - 1];
    }
    var subs = (state.subscriptions || []).filter(function(s){ return s.customerId === c.id; });
    return "آخر عميل اتضاف: " + (c.name || "") + (c.phone ? " — " + c.phone : "") +
      (c.createdAt ? " (اتضاف " + fd(String(c.createdAt).slice(0, 10)) + ")" : "") +
      (subs.length ? "\nعليه " + subs.length + " اشتراك: " + subs.map(function(s){ return plat(s); }).join("، ") : "\nمعندوش اشتراكات لسه");
  }
  function accountsCount(){
    var list = (state.accounts || []);
    if(!list.length) return "مفيش حسابات رئيسية مسجلة. تضيف واحد من «حساباتي».";
    var today = todayS();
    var soon = list.filter(function(a){
      if(!a.end) return false;
      var d = Math.round((new Date(a.end + "T00:00:00") - new Date(today + "T00:00:00")) / 86400000);
      return d >= 0 && d <= 7;
    });
    return "عندك " + list.length + " حساب رئيسي" +
      (soon.length ? "، منهم " + soon.length + " هيخلص خلال أسبوع: " +
        soon.map(function(a){ return (a.platformName || a.name) + " (" + fd(a.end) + ")"; }).join("، ") : "") +
      "\nأقرب واحد: " + (function(){
        var withEnd = list.filter(function(a){ return a.end; });
        if(!withEnd.length) return "مفيش تواريخ مسجلة";
        withEnd.sort(function(a, b){ return a.end < b.end ? -1 : 1; });
        return (withEnd[0].platformName || withEnd[0].name) + " — " + fd(withEnd[0].end);
      })();
  }
  function platformPrice(q){
    var subs = (state.subscriptions || []).filter(function(s){ return String(s.status || "") !== "cancelled"; });
    var hit = [];
    /* اسم الخدمة زي ما أحمد كتبه بالعربي (نتفليكس) لازم يتقابل مع
       اسم المنصة المخزّن (Netflix) — aiMatchService هي اللي بتعمل ده */
    var canon = "";
    try{ if(typeof aiMatchService === "function") canon = aiMatchService(q) || ""; }catch(e){ canon = ""; }
    var targets = [];
    if(canon) targets.push(norm(canon));
    (state.platforms || []).forEach(function(p){
      var nm = norm(p.name || "");
      if(nm.length >= 3 && q.indexOf(nm) >= 0) targets.push(nm);
    });
    hit = subs.filter(function(s){
      var nm = norm(plat(s));
      if(!nm) return false;
      if(q.indexOf(nm) >= 0) return true;
      return targets.some(function(t){ return t && (nm.indexOf(t) >= 0 || t.indexOf(nm) >= 0); });
    });
    if(!hit.length)
      return canon ? ("مفيش اشتراكات شغالة على " + canon + " عندك دلوقتي.") : "";
    var prices = hit.map(function(s){ return n(s.price); }).filter(function(x){ return x > 0; });
    var avg = prices.length ? Math.round(prices.reduce(function(a, b){ return a + b; }, 0) / prices.length) : 0;
    return plat(hit[0]) + " عندك " + hit.length + " اشتراك شغال" +
      (prices.length ? "، سعره " + m(avg) + " في المتوسط" : "") +
      (hit.length > 1 ? " (أقل " + m(Math.min.apply(null, prices)) + " وأعلى " + m(Math.max.apply(null, prices)) + ")" : "");
  }
  function reply(q){
    /* امبارح */
    if(/(امبارح|امس|امبارحه)\s*(عملت|عملنا|حصل|كان)\s*(ايه|إيه)/.test(q) || /^(ملخص امبارح|ملخص امس)/.test(q)){
      var y = shiftDay(todayS(), -1);
      return lineFor("امبارح (" + fd(y) + ")", stats(y, y));
    }
    /* ملخص الأسبوع */
    if(/(ملخص الاسبوع|ملخص الأسبوع|الاسبوع ده عملت ايه|الأسبوع ده عملت ايه|الاسبوع ده كان عامل ايه)/.test(q)){
      var to = todayS(), from = shiftDay(to, -6);
      return lineFor("آخر 7 أيام (" + fd(from) + " → " + fd(to) + ")", stats(from, to));
    }
    /* شهر بالاسم */
    var mo = monthOfName(q);
    if(mo && /(شهر|كان|عامل|ملخص|مبيعات|مصاريف|ربح)/.test(q)){
      var from2 = mo.key + "-01", to2 = mo.key + "-31";
      return lineFor("شهر " + mo.name + " (" + mo.key + ")", stats(from2, to2));
    }
    /* آخر عميل */
    if(/(اخر عميل|آخر عميل|اخر حد ضفت|آخر حد ضفت|اخر عميل اتضاف)/.test(q))
      return lastCustomer();
    /* هل العميل دفع */
    if(/(دفع ولا|دفع ولا لا|دفع ولا لسه|لسه مدفعش ولا|مدفعش ولا)/.test(q) ||
       /(دفع ولا لأ)/.test(q)){
      var c1 = customerInText(q);
      if(!c1) return "مين العميل؟ اكتب اسمه.";
      return paidStatus(c1);
    }
    /* عدد الحسابات الرئيسية */
    /* الملاحظة المهمة: normalizeChatText بتحوّل «رئيسي» لـ «رييسي» */
    if(/(كام حساب رييسي|كام حساب رئيسي|كام حساب اساسي|عدد الحسابات الرييسيه|الحسابات الرييسيه عندي)/.test(q))
      return accountsCount();
    /* سعر منصة */
    if(/(بكم|بكام|سعر)\s+/.test(q) || /سعر (نتفليكس|شاهد|يوتيوب|سبوتيفاي)/.test(q)){
      var pp = platformPrice(q);
      if(pp) return pp;
    }
    /* إدخال إنجليزي: بنطلب العربي بدل ما نخمّن */
    if(/^[a-z0-9\s\.\,\!\?\-\+\%\$]+$/i.test(q) && /[a-z]{3,}/i.test(q)){
      if(/(sale|sold|sell|payment|paid|expense|add|record|how|what|show|total)/i.test(q))
        return "أنا بفهم العربي أحسن. اكتبها بالعامية زي ما بتقولها: «بعت نتفليكس ٥٠٠ لخالد دفع ٢٠٠» " +
          "أو «سجل مصروف إعلانات ٣٠٠» وأنا أعملك بطاقة تأكيد على طول.";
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
  wrapped.__daily5 = 1;
  window.sendChat = wrapped;
})();

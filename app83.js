/* app83: لو عميل مشي/وقف، لو العملاء زادوا، دفعة من عميل مش عليه حاجة،
   أرخص/أغلى منصة، بيدفع كل شهر امتى، وعدد الحسابات الرئيسية بتكلفة تجديدها.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app83) return;
  window.__app83 = 1;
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
  function monthlyOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += (+x.price||0); });
    return t;
  }
  function findCust(q){ var hit=null; customers().forEach(function(c){ if(!hit && q.indexOf(norm(c.name))>=0) hit=c; }); return hit; }
  function daysLeft(s){
    try{ return Math.round((new Date(String(s).slice(0,10) + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000); }catch(e){ return 0; }
  }
  function arCount(n, one, two, many){
    if(n === 0) return "مفيش";
    if(n === 1) return one;
    if(n === 2) return two;
    return n + " " + many;
  }
  function avgPrice(){
    var subs = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; });
    if(!subs.length) return 0;
    return Math.round(subs.reduce(function(a,x){ return a + (+x.price||0); }, 0) / subs.length);
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) لو عميل مشي / وقف اشتراكه: الدخل اللي يروح */
    var churn = q.match(/(?:لو)\s*([\u0600-\u06FF]{2,15})\s*(?:مشي|مشيت|سبني|سابني|وقف|وقفت|بطل|بطّل|سافر|سافرت|سافرت\s*الشهر)/);
    if(churn && !/دفع|مدفوع/.test(q)){
      var cC = findCust(q);
      if(cC){
        var mC = monthlyOf(cC);
        var oC = owedOf(cC);
        var subsC = subOf(cC);
        var subsTxt = subsC.length ? subsC.map(function(x){
          return platOf(x) + " " + money(+x.price||0) + (daysLeft(x.end) < 0 ? " (خلص من " + Math.abs(daysLeft(x.end)) + " يوم)" : " (شغال لحد " + fmtD(x.end) + ")");
        }).join("، ") : "مفيش اشتراك مسجل";
        return "لو " + cC.name + " وقف/مشي:\n" +
          "• الاشتراك: " + subsTxt + ".\n" +
          "• الدخل الشهري اللي تروحه: " + money(mC) + "." +
          (oC > 0 ? "\n• بس لسه عليه " + money(oC) + " — دي تتحصّل منه قبل ما يمشي." : "");
      }
    }

    /* ٢) لو العملاء زادوا كام */
    var grow = q.match(/(?:زادوا|زياده|زيادة|جبت|زودت|ضفت)\s*(?:لي)?\s*(\d{1,4})\s*(?:عميل|عملا|عملاء)/) ||
               q.match(/(\d{1,4})\s*(?:عميل|عملاء)\s*(?:جداد|جدد|زياده|زيادة)/) ||
               q.match(/(?:عميل|عملا|عملاء)\s*(?:زادوا|زاد|يزيدوا|هيزيدوا)\s*(\d{1,4})/) ||
               q.match(/(?:عميل|عملا|عملاء)\s*(?:بقوا|هيبقوا|يبقوا)\s*(\d{1,4})/);
    if(grow && /(هيبقى|يبقى|كام|الدخل|العدد|هيزيد)/.test(q)){
      var addG = parseInt(grow[1], 10) || 0;
      var nowG = customers().length;
      var avgG = avgPrice();
      if(addG > 0){
        return "لو زاد " + arCount(addG, "عميل واحد", "عميلين", "عملاء") + ":\n" +
          "• عدد العملاء يبقى " + (nowG + addG) + ".\n" +
          (avgG > 0 ? "• وبمتوسط سعر " + money(avgG) + " للعميل، الدخل الشهري يزيد " + money(avgG * addG) + "." : "• سجّل أسعار الاشتراكات وأنا أحسب الدخل الزيادة.");
      }
    }

    /* ٣) دفعة من عميل مش عليه أي فلوس: نسأل قبل ما نسجل */
    var payAny = q.match(/([\u0600-\u06FF]{2,15})\s*(?:دفع|دفعت|سدد|حول|ادفع)\s*(\d{1,6})/);
    if(payAny && !/(لو|من)\s/.test(q.slice(0, q.indexOf(payAny[1]))) && !/(سجل|سجّل|بيع|اشتراك جديد|جديد)/.test(q)){
      var cP = findCust(q);
      if(cP && owedOf(cP) === 0){
        return cP.name + " مش عليه أي فلوس مسجلة دلوقتي (الباقي عليه 0).\n" +
          "الـ " + money(parseInt(payAny[2],10)) + " دي عبارة عن إيه؟ لو بيع جديد اكتب «سجل بيع … لـ" + cP.name + " دفع " + payAny[2] + "» وأنا أعملك بطاقة، ولو دفعة مقدمة قولي وأنا أسجلها كدفعة.";
      }
    }

    /* ٤) أرخص / أغلى منصة */
    if(/(ارخص|أرخص|اغلى|أغلى|اقل|أقل|اعلى|أعلى)\s*(منص[هة]|منصات)/.test(q)){
      var plans = [];
      (state.platforms || []).forEach(function(p){
        ((p.plans) || []).forEach(function(pl){ plans.push({ n:p.name, price:+pl.price||0, cost:+pl.cost||0 }); });
      });
      if(plans.length){
        plans.sort(function(a,b){ return a.price - b.price; });
        var wantMax = /(اغلى|أغلى|اعلى|أعلى)/.test(q);
        var pick = wantMax ? plans[plans.length-1] : plans[0];
        return (wantMax ? "أغلى" : "أرخص") + " منصة عندك: " + pick.n + " بـ " + money(pick.price) +
          (pick.cost ? " (بتكلفك " + money(pick.cost) + ")" : "") + ".\n" +
          "المقارنة: " + plans.map(function(x){ return x.n + " " + money(x.price); }).join("، ") + ".";
      }
    }

    /* ٥) بيدفع كل شهر امتى */
    if(/(بيدفع|بتدفع|بيدفعوا)\s*(كل شهر|شهريا|شهرياً)?\s*(امتى|إمتى|امتي|فين وقت)/.test(q)){
      var cW = findCust(q);
      if(cW){
        var lastW = null;
        salesOf(cW).forEach(function(x){
          if(!lastW || String(x.date||"") > String(lastW.date||"")) lastW = x;
        });
        var subW = subOf(cW)[0];
        var parts = [];
        if(lastW) parts.push("آخر دفعة مسجلة: " + money(+lastW.paid||0) + " من " + money(+lastW.amount||0) + " في " + fmtD(lastW.date) + ".");
        if(subW){
          var dW = daysLeft(subW.end);
          parts.push("اشتراكه " + platOf(subW) + (dW >= 0 ? " شغال لحد " + fmtD(subW.end) + " (باقي " + dW + " يوم)" : " خلص " + fmtD(subW.end) + " من " + Math.abs(dW) + " يوم") + ".");
        }
        if(owedOf(cW) > 0) parts.push("وفاضل عليه " + money(owedOf(cW)) + ".");
        if(parts.length) return cW.name + ":\n• " + parts.join("\n• ");
        return "مفيش دفعات مسجلة لـ " + cW.name + " لسه.";
      }
    }

    /* ٦) كام حساب رئيسي وبيتجددوا بكام */
    if(/(كام|عدد)\s*(حساب|حسابات)\s*(رئيسي|رئيسيه|رئيسية)?/.test(q) && /(بكام|يتجدد|بتتجدد|بيكلف|تكلف[هة]|كام)/.test(q)){
      var accs6 = (state.accounts || []).filter(function(a){ return String(a.status||"active") !== "archived"; });
      if(accs6.length){
        var tot6 = 0;
        accs6.forEach(function(a){ tot6 += (+a.renewalCost||0); });
        return "عندك " + arCount(accs6.length, "حساب رئيسي واحد", "حسابين رئيسيين", "حسابات رئيسية") + ":\n" +
          accs6.map(function(a){ return "• " + (a.name || "حساب") + (a.platformName ? " (" + a.platformName + ")" : "") + " — تجديده " + money(+a.renewalCost||0) + (a.end ? "، بينتهي " + fmtD(a.end) : ""); }).join("\n") +
          "\nإجمالي تجديد الحسابات: " + money(tot6) + " في الشهر.";
      }
    }

    /* ٧) لو كل العملاء دفعوا اللي عليهم: الكاش يبقى كام */
    if(/لو\s*(كل|جميع|الكلام)\s*(العملاء|عملايي|عملائي|العملا)\s*دفعوا/.test(q) || /لو\s*الكل\s*دفع/.test(q)){
      var owedAll = 0;
      customers().forEach(function(c){ owedAll += owedOf(c); });
      var collected = 0, spent = 0;
      (state.sales || []).forEach(function(x){ collected += (+x.paid||0); });
      (state.subscriptions || []).forEach(function(x){ collected += (+x.paid||0); });
      (state.expenses || []).forEach(function(e){ spent += (+e.amount||0); });
      var cashNow = collected - spent;
      return "لو كل العملاء دفعوا اللي عليهم:\n" +
        "• اللي هيتحصّل: " + money(owedAll) + ".\n" +
        "• الفلوس اللي في إيدك دلوقتي: " + money(cashNow) + ".\n" +
        "• يبقى معاك: " + money(cashNow + owedAll) + ".";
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

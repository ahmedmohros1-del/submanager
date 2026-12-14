/* app85: عملاء جداد الشهر ده، زيادة الدخل من رفع سعر، حالة تأخير عميل،
   هل الفلوس تكفي تجديد الحساب، أسوأ عميل في الدفع، عدد عملاء منصة،
   ومنع عمل بطاقة عميل غلط لما المطلوب رسالة/عرض.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app85) return;
  window.__app85 = 1;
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
  function paidOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += (+x.paid||0); });
    salesOf(c).forEach(function(x){ t += (+x.paid||0); });
    return t;
  }
  function findCust(q){ var hit=null; customers().forEach(function(c){ if(!hit && q.indexOf(norm(c.name))>=0) hit=c; }); return hit; }
  function daysLeft(s){
    try{ return Math.round((new Date(String(s).slice(0,10) + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000); }catch(e){ return 0; }
  }
  var AL = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function platKey(q){ var hit=null; Object.keys(AL).forEach(function(k){ if(!hit && q.indexOf(norm(k))>=0) hit=AL[k]; }); return hit; }
  function platformByKey(key){
    return (state.platforms || []).filter(function(pp){
      var n = norm(pp.name||"");
      return n.indexOf(key)>=0 || key.indexOf(n)>=0;
    })[0] || null;
  }
  function arCount(n, one, two, many){
    if(n === 0) return "مفيش";
    if(n === 1) return one;
    if(n === 2) return two;
    return n + " " + many;
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) رسالة أو عرض جاهز — مش بطاقة عميل جديد */
    if(/(اكتب|اكتبلي|اكتب لي|جهز|جهزلي|اعمل|عملي)\s*(?:لي)?\s*(رسال[هة]|عرض|تيمبلت|قالب|مسج)/.test(q) && /(لعميل جديد|عميل جديد|عملاء جداد|عملاء جدد|عرض سعر)/.test(q) && !findCust(q) && !/(تذكير|متابع[هة]|ترحيب|مدفعوش|مدفعش|عليهم|باقي|باقى|فاتور[هة]|جدد|تجديد)/.test(q)){
      if(/(عرض|رسال[هة])\s*(لعميل جديد|للعملاء الجداد|ترحيب|تعريف)/.test(q) || /(عرض|رسال[هة])/.test(q)){
        return "عرض جاهز للنسخ:\n«أهلاً بيك 👋 إحنا بنظبط اشتراكات المنصات (نتفلكس، سبوتيفاي، شاهد) بسعر أوفر من السعر الرسمي، وبنسلّم الحساب جاهز على طول.\nلو حابب تعرف الأسعار المتاحة دلوقتي قولي وأنا أبعتلك التفاصيل.»\nعدّل السعر أو اسم المنصة اللي تحب تذكرها وأنا أظبطهالك.";
      }
    }

    /* ٢) عملاء جداد الشهر ده */
    if((/(عميل|عملاء)\s*(جالي|جاليي|جداد|جدد)\s*(الشهر|الشهر ده)/.test(q) || /(كام عميل جديد|عملاء جداد الشهر|عملاء جدد الشهر)/.test(q)) && !/(ضيف|اضف|أضف|سجل|اسمه|رقمه|رقم )/.test(q)){
      var ymN = today().slice(0,7);
      var withDate = customers().filter(function(c){ return c.createdAt && String(c.createdAt).slice(0,7) === ymN; });
      var haveDates = customers().filter(function(c){ return !!c.createdAt; }).length;
      if(!haveDates){
        return "مفيش تواريخ إضافة مسجلة للعملاء عندك، فمش عارف أقولك مين جالك الشهر ده بالظبط.\n" +
          "إجمالي عملائك دلوقتي: " + arCount(customers().length, "عميل واحد", "عميلين", "عملاء") + ".";
      }
      return "عملاء جداد الشهر ده (" + ymN + "): " + withDate.length +
        (withDate.length ? "\n• " + withDate.map(function(c){ return c.name; }).join("\n• ") : "") +
        "\nوإجمالي عملائك: " + customers().length + ".";
    }

    /* ٣) لو رفعت سعر منصة لسعر معيّن: الزيادة الإجمالية */
    var rise = q.match(/(?:رفعت|زودت|غليت|خليت)\s*(?:سعر)?\s*([\u0600-\u06FF]{2,20})?\s*(?:ل|لـ|الى|إلى)?\s*(\d{1,6})/);
    if(rise && /(الدخل|المكسب|الزياده|الزيادة|هيزيد|يزيد)/.test(q)){
      var keyR = platKey(q);
      var newPrice = parseInt(rise[2],10);
      if(keyR && newPrice > 0){
        var subsR = (state.subscriptions || []).filter(function(x){
          return String(x.status||"") !== "cancelled" && norm(platOf(x)).indexOf(keyR) >= 0;
        });
        var isInc = /(جنيه)?\s*(علي|على|لكل|علي كل|على كل)/.test(q) || !/(لـ|الى|إلى|بقى|خليه)\s*$/.test(q.slice(0, q.indexOf(String(newPrice))));
        if(isInc){
          var pInc = platformByKey(keyR);
          var curInc = pInc && pInc.plans && pInc.plans[0] ? (+pInc.plans[0].price||0) : 0;
          if(curInc > 0) newPrice = curInc + newPrice;
        }
        var gain = 0, lines = [];
        subsR.forEach(function(x){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          var oldP = +x.price||0;
          if(newPrice > oldP){ gain += (newPrice - oldP); lines.push((c ? c.name : "عميل") + " " + money(oldP) + " → " + money(newPrice)); }
        });
        var pR = platformByKey(keyR);
        if(!subsR.length && pR && pR.plans && pR.plans[0]){
          var dR = newPrice - (+pR.plans[0].price||0);
          return "مفيش اشتراكات شغالة على " + pR.name + " دلوقتي. لو السعر بقى " + money(newPrice) +
            " بدل " + money(+pR.plans[0].price||0) + "، كل عميل جديد يزيد " + money(dR) + " في الشهر.";
        }
        if(subsR.length){
          return "لو " + (pR ? pR.name : keyR) + " بقى " + money(newPrice) + ":\n" +
            (lines.length ? "• " + lines.join("\n• ") + "\n• الدخل يزيد " + money(gain) + " في الشهر (" + money(gain * 12) + " في السنة)." : "• السعر الجديد مش أعلى من الحالي، فمفيش زيادة.");
        }
      }
    }

    /* ٤) عميل متأخر ولا لأ */
    if(/(متا[أا]?خر|متاخر|مش متاخر|منتظم)/.test(q) && /(ولا|لو|هو|فين|لأ|لا)/.test(q)){
      var cD = findCust(q);
      if(cD){
        var lateSub = null;
        subOf(cD).forEach(function(x){ if(daysLeft(x.end) < 0) lateSub = x; });
        var odD = owedOf(cD);
        if(lateSub){
          return "أيوه " + cD.name + " متأخر: اشتراك " + platOf(lateSub) + " خلص " + fmtD(lateSub.end) + " (من " + Math.abs(daysLeft(lateSub.end)) + " يوم)" +
            (odD > 0 ? "، وعليه " + money(odD) + "." : ".");
        }
        var nx = subOf(cD)[0];
        return "لأ، " + cD.name + " مش متأخر" +
          (nx ? ": اشتراكه " + platOf(nx) + " شغال لحد " + fmtD(nx.end) + " (باقي " + daysLeft(nx.end) + " يوم)" : "") +
          (odD > 0 ? "، بس لسه عليه " + money(odD) + " من الاشتراك/المبيعات." : "، ودافع كل حاجة ✅");
      }
    }

    /* ٥) الفلوس تكفي تجديد الحساب؟ */
    if(/(تكفي|هتكفي|يكفي|مكفي[هة]?)/.test(q) && /(تجديد|اجدد|أجدد|هجدد|دفع)/.test(q)){
      var collected = 0, spent = 0;
      (state.sales || []).forEach(function(x){ collected += (+x.paid||0); });
      (state.subscriptions || []).forEach(function(x){ collected += (+x.paid||0); });
      (state.expenses || []).forEach(function(e){ spent += (+e.amount||0); });
      var cash = collected - spent;
      var accs = (state.accounts || []).filter(function(a){ return String(a.status||"active") !== "archived"; });
      var need = 0;
      accs.forEach(function(a){ need += (+a.renewalCost||0); });
      if(need > 0){
        return "الفلوس اللي في إيدك: " + money(cash) + "، وتجديد الحسابات بيكلف " + money(need) + ".\n" +
          (cash >= need ? "أيوه تكفي — يفضل معاك " + money(cash - need) + " بعد التجديد." : "لأ مش تكفي — ناقصك " + money(need - cash) + ". تحصيل اللي عند العملاء يحلّها.");
      }
      return "مفيش تكلفة تجديد مسجلة للحسابات، فمش محتاج تدفع حاجة دلوقتي. الفلوس اللي في إيدك: " + money(cash) + ".";
    }

    /* ٦) أسوأ عميل في الدفع */
    if(/(اسوا|أسوأ|اوحش|أوحش|اقل|أقل)\s*عميل/.test(q) && /(دفع|مدفع|سداد)/.test(q)){
      var worst = null;
      customers().forEach(function(c){
        var od = owedOf(c), pd = paidOf(c);
        if(od <= 0) return;
        var score = od - pd;
        if(!worst || score > worst.score) worst = { c:c, score:score, od:od, pd:pd };
      });
      if(worst){
        return "أسوأ عميل في الدفع: " + worst.c.name + " — عليه " + money(worst.od) + " ودافع " + money(worst.pd) + " بس." +
          (subOf(worst.c).length ? "\nاشتراكه: " + platOf(subOf(worst.c)[0]) + "." : "");
      }
      return "مفيش عميل متأخر في الدفع دلوقتي — الكل دافع ✅";
    }

    /* ٧) كام عميل عندي في منصة معيّنة */
    if(/(كام|عدد)\s*(عميل|عميله|عملاء)/.test(q) && platKey(q) && !/(غليت|رفعت|نزلت|نزّلت|زودت|يأثر|هيأثر|يتأثر|تأثير|خصم|نسبه|نسبة)/.test(q)){
      var keyP = platKey(q);
      var pP = platformByKey(keyP);
      var listP = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(norm(platOf(x)).indexOf(keyP) < 0) return;
        var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
        if(c && !listP.some(function(n){ return n === c.name; })) listP.push(c.name);
      });
      var pname = (pP && pP.name) || keyP;
      if(listP.length){
        return "عندك " + arCount(listP.length, "عميل واحد", "عميلين", "عملاء") + " في " + pname + ": " + listP.join("، ") + ".";
      }
      return "مفيش عملاء مسجلين في " + pname + " دلوقتي.";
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

/* app94: الإيراد المتكرر، أثر إلغاء عميل على الدخل، توقع منصة زيادة،
   مين عنده أكتر من اشتراك، متأخر أكتر من شهر، جدول دفعات الأسبوع الجاي،
   واقتراح أسعار.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app94) return;
  window.__app94 = 1;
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
  function findCust(q){ var hit=null; customers().forEach(function(c){ if(!hit && q.indexOf(norm(c.name))>=0) hit=c; }); return hit; }
  function daysLeft(s){
    try{ return Math.round((new Date(String(s).slice(0,10) + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000); }catch(e){ return 0; }
  }
  function planOf(p){ return (p && p.plans && p.plans[0]) ? p.plans[0] : null; }
  function activeSubs(){
    return (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; });
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) الإيراد المتكرر الشهري */
    if(/(ايراد|إيراد)\s*(متكرر|ثابت)|(المتكرر)\s*(الشهري|الشهرى)|mrr/.test(q)){
      var mrr = 0, rows = [];
      activeSubs().forEach(function(x){
        mrr += (+x.price||0);
        var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
        rows.push((c ? c.name : "عميل") + " " + money(+x.price||0));
      });
      var costR = 0;
      activeSubs().forEach(function(x){ costR += (+x.cost||0); });
      if(!mrr) return "مفيش إيراد متكرر مسجل — مفيش اشتراكات شغالة.";
      return "الإيراد المتكرر الشهري (MRR): " + money(mrr) + ".\n" +
        "• التفصيل: " + rows.join("، ") + ".\n" +
        "• تكلفته عليك: " + money(costR) + "، فالصافي المتكرر " + money(mrr - costR) + ".\n" +
        "• في السنة: " + money(mrr * 12) + ".";
    }

    /* ٢) أثر إلغاء عميل على الدخل */
    var cancelM = q.match(/لو\s*(?:الغيت|ألغيت|الغت|ألغت|قفلت|سبت|سابت)\s*([\u0600-\u06FF]{2,15})/);
    if(cancelM && /(الدخل|ينزل|يقل|كام|هيقل)/.test(q)){
      var cC = findCust(q) || findCust(cancelM[1] || "");
      if(cC){
        var mC = 0;
        subOf(cC).forEach(function(x){ mC += (+x.price||0); });
        var odC = owedOf(cC);
        var mrrAll = 0;
        activeSubs().forEach(function(x){ mrrAll += (+x.price||0); });
        return "لو ألغيت " + cC.name + ":\n" +
          "• الدخل الشهري ينزل " + money(mC) + " (من " + money(mrrAll) + " لـ " + money(mrrAll - mC) + ").\n" +
          "• في السنة: " + money(mC * 12) + ".\n" +
          (odC > 0 ? "• بس عليه " + money(odC) + " — حصّلهم قبل ما تلغي." : "• ومفيش عليه فلوس، فالإلغاء نضيف.");
      }
    }

    /* ٣) توقع لو زودت منصة */
    if(/(لو|اذا|إذا)\s*(زودت|ضفت|جبت)\s*(منص[هة]|منصات)/.test(q) && /(الدخل|يبقى|هيبقى|كام)/.test(q)){
      var prices = [];
      (state.platforms || []).forEach(function(p){
        var pl = planOf(p);
        if(pl) prices.push(+pl.price||0);
      });
      if(prices.length){
        var avg = Math.round(prices.reduce(function(a,x){ return a + x; }, 0) / prices.length);
        var mrrNow = 0;
        activeSubs().forEach(function(x){ mrrNow += (+x.price||0); });
        return "لو زودت منصة جديدة:\n" +
          "• دخلك الشهري الحالي " + money(mrrNow) + ".\n" +
          "• متوسط سعر منصاتك " + money(avg) + " للعميل.\n" +
          "• كل عميل جديد على المنصة الجديدة يزيد " + money(avg) + " في الشهر — قولي السعر والتكلفة وأنا أحسب الهامش بدقة.";
      }
    }

    /* ٤) مين عنده أكتر من اشتراك */
    if(/(اكتر|أكتر)\s*من\s*(اشتراك|واحد|اشتراكين)/.test(q) && /(مين|عملاء|عميل)/.test(q)){
      var multi = [];
      customers().forEach(function(c){
        var n = subOf(c).length;
        if(n > 1) multi.push(c.name + " (" + n + " اشتراك: " + subOf(c).map(function(x){ return platOf(x); }).join("، ") + ")");
      });
      if(multi.length) return "عندهم أكتر من اشتراك (" + multi.length + "): " + multi.join("، ") + ".";
      return "مفيش عميل عنده أكتر من اشتراك واحد دلوقتي.";
    }

    /* ٥) متأخر أكتر من شهر */
    if(/(متا[أا]?خر|متاخر)\s*(اكتر|أكتر|اكثر)?\s*من\s*(شهر|30 يوم|٣٠ يوم)/.test(q)){
      var late30 = [];
      customers().forEach(function(c){
        var worst = 0;
        subOf(c).forEach(function(x){
          var d = daysLeft(x.end);
          if(d < 0 && Math.abs(d) > worst) worst = Math.abs(d);
        });
        salesOf(c).forEach(function(x){
          if((+x.amount||0) - (+x.paid||0) > 0 && x.date){
            var dd = Math.abs(daysLeft(x.date));
            if(dd > worst) worst = dd;
          }
        });
        if(worst >= 30 && owedOf(c) > 0) late30.push(c.name + " (" + worst + " يوم، عليه " + money(owedOf(c)) + ")");
      });
      if(late30.length) return "متأخرين أكتر من شهر (" + late30.length + "): " + late30.join("، ") + ".";
      return "مفيش عميل متأخر أكتر من شهر ✅ — أقدم تأخير عندك أقل من كده.";
    }

    /* ٦) جدول دفعات الأسبوع الجاي */
    if(/(جدول|مواعيد)\s*(ال)?دفعات/.test(q) || /(الاسبوع الجاي|الأسبوع الجاي)\s*(فيه|دفعات|مستحق)/.test(q)){
      var start = new Date(today() + "T00:00:00");
      var end = new Date(start.getTime() + 7 * 86400000);
      var items = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var e = String(x.end||"").slice(0,10);
        if(e >= today() && e <= end.toISOString().slice(0,10)){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          var due = Math.max(0, (+x.price||0) - (+x.paid||0));
          items.push(fmtD(e) + ": " + (c ? c.name : "عميل") + " — " + platOf(x) + " " + money(due || (+x.price||0)));
        }
      });
      if(items.length) return "جدول دفعات الأسبوع الجاي:\n• " + items.join("\n• ");
      return "مفيش دفعات أو تجديدات مستحقة الأسبوع الجاي. اللي عليه فلوس دلوقتي: " +
        (function(){ var t = 0; customers().forEach(function(c){ t += owedOf(c); }); return money(t); })() + " — تقدر تحصّلها في أي وقت.";
    }

    /* ٧) اقتراح أسعار */
    if(/(اقترح|اقتراح|سوجر|سعر مناسب|تسعير)\s*(لي|لى)?\s*(اسعار|أسعار)?/.test(q) && /(منصات|منصتي|سعر|تسعير)/.test(q)){
      var rows = [];
      (state.platforms || []).forEach(function(p){
        var pl = planOf(p);
        if(!pl) return;
        var co = +pl.cost||0, pr = +pl.price||0;
        var at60 = Math.round(co / 0.4);
        rows.push(p.name + ": تكلفتك " + money(co) + "، سعرك " + money(pr) + "، ولو عايز هامش 60% يبقى " + money(at60));
      });
      if(rows.length) return "اقتراح تسعير:\n• " + rows.join("\n• ");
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

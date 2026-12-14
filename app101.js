/* app101: متوسط عمر الاشتراك، مبيعات السنة من غير توقّع، باقي على الاشتراكات،
   لو عميل دفع مين يفضل، عرض شهرين بسعر شهر، اللي دفعته للمزودين الشهر ده،
   فلوس في السوق، وعدد عملاء كل منصة.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app101) return;
  window.__app101 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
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
  function daysBetween(a,b){
    try{ return Math.round((new Date(String(b).slice(0,10) + "T00:00:00") - new Date(String(a).slice(0,10) + "T00:00:00")) / 86400000); }catch(e){ return 0; }
  }
  function planOf(p){ return (p && p.plans && p.plans[0]) ? p.plans[0] : null; }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) متوسط عمر الاشتراك */
    if(/(متوسط)\s*(عمر|مدة)\s*(الاشتراك|الاشتراكات)/.test(q)){
      var ages = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(x.start) ages.push(Math.abs(daysBetween(x.start, today())));
      });
      if(ages.length){
        var avgAge = Math.round(ages.reduce(function(a,x){ return a + x; }, 0) / ages.length);
        return "متوسط عمر الاشتراك عندك: " + avgAge + " يوم (حوالي " + Math.max(1, Math.round(avgAge / 30)) + " شهر).\n" +
          "• محسوب على " + ages.length + " اشتراك مسجل.";
      }
      return "مفيش اشتراكات مسجلة بتواريخ بداية عشان أحسب العمر.";
    }

    /* ٢) مبيعات السنة بدون توقّع سنوي */
    if(/(من اول السن[هة]|من أول السنة|السنة كلها|من بدايه السن[هة])/.test(q) && /(مبيعات|دخل|ايراد|إيراد|كسبت)/.test(q) && !/(رفعت|زودت|غليت|نزلت|نزّلت|خفضت|خصم|نسب[هة]|مشد|مشي|هيخسرني|لو)/.test(q)){
      var y = today().slice(0,4);
      var salesY = 0, paidY = 0, expY = 0;
      (state.sales || []).forEach(function(x){
        if(String(x.date||"").slice(0,4) !== y) return;
        salesY += (+x.amount||0); paidY += (+x.paid||0);
      });
      (state.expenses || []).forEach(function(e){ if(String(e.date||"").slice(0,4) === y) expY += (+e.amount||0); });
      return "سنة " + y + " من 1 يناير لحد " + today() + " (المسجل فعلاً):\n" +
        "• المبيعات: " + money(salesY) + ".\n" +
        "• اتحصّل منها: " + money(paidY) + ".\n" +
        "• المصروفات: " + money(expY) + ".\n" +
        "• الفرق (مبيعات − مصروفات): " + money(salesY - expY) + ".\n" +
        "(من غير أي حساب تقديري لتكلفة الشهور الجاية.)";
    }

    /* ٣) اشتراكات عليها باقي أكتر من مبلغ */
    var owedM = q.match(/(باقي|باقى|عليها)\s*(اكتر|أكتر|فوق)\s*من\s*(\d{1,6})/);
    if(owedM && /(اشتراك|اشتراكات)/.test(q)){
      var limO = parseInt(owedM[3],10);
      var rowsO = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var rest = Math.max(0, (+x.price||0) - (+x.paid||0));
        if(rest > limO){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          rowsO.push((c ? c.name : "عميل") + " — " + platOf(x) + " فاضل " + money(rest));
        }
      });
      if(rowsO.length) return "اشتراكات عليها باقي أكتر من " + money(limO) + " (" + rowsO.length + "):\n• " + rowsO.join("\n• ");
      return "مفيش اشتراك عليه باقي أكتر من " + money(limO) + ".";
    }

    /* ٤) لو عميل دفع، مين يفضل */
    var payQ = q.match(/لو\s*([\u0600-\u06FF]{2,15})\s*(?:دفع|سدد)/);
    if(payQ && /(يفضل|هيفضل|يبقى)/.test(q) && /(كام|مين|علي)/.test(q)){
      var cP = findCust(q);
      if(cP){
        var others = [];
        customers().forEach(function(c){
          if(c.id === cP.id) return;
          var o = owedOf(c);
          if(o > 0) others.push(c.name + " " + money(o));
        });
        var odP = owedOf(cP);
        var mentionOther = customers().some(function(c){ return c.id !== cP.id && q.indexOf(norm(c.name)) >= 0; });
        return "لو " + cP.name + " دفع اللي عليه (" + money(odP) + "):\n" +
          "• " + cP.name + ": يفضل 0.\n" +
          (others.length ? "• الباقي عليهم: " + others.join("، ") + "." : "• ومفيش حد تاني عليه فلوس.");
      }
    }

    /* ٥) عرض شهرين بسعر شهر */
    if(/(شهرين)\s*(بسعر|بتمن|بسعر)\s*(شهر)/.test(q) || /(عرض)\s*(شهرين)/.test(q)){
      var subs = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; });
      var lossO = 0;
      subs.forEach(function(x){ lossO += Math.round((+x.price||0) / 2); });
      return "عرض «شهرين بسعر شهر» معناه خصم 50%:\n" +
        "• على " + subs.length + " عميل حالي: تخسر " + money(lossO) + " في الدورة دي.\n" +
        "• وده بيوفر للعميل نص السعر، فاستخدمه لجذب عميل جديد أو تجديد متأخر، مش لكل العملاء." +
        (subs.length ? "\n• لو عملته لعميل واحد بس (" + subs[0].customerId + "): الخسارة " + money(Math.round((+subs[0].price||0) / 2)) + " مرة واحدة." : "");
    }

    /* ٦) اللي دفعته للمزودين الشهر ده */
    if(/(دفعته|دفعت)\s*(الشهر ده)?\s*(للمزودين|للمزوّدين|للمزود|للمزوّد)/.test(q) || /(للمزودين|للمزوّدين)\s*الشهر/.test(q)){
      var subC = 0, accC = 0;
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") subC += (+x.cost||0); });
      (state.accounts || []).forEach(function(a){ if(String(a.status||"active") !== "archived") accC += (+a.renewalCost||0); });
      return "اللي بتدفعه للمزودين الشهر ده: " + money(subC + accC) + ".\n" +
        "• تكلفة الاشتراكات: " + money(subC) + ".\n" +
        "• تجديد الحسابات: " + money(accC) + ".";
    }

    /* ٧) فلوس في السوق */
    if(/(فلوس|مبالغ)\s*(لسه|لسة)?\s*(في السوق|عند الناس|بره|مع العملاء)/.test(q)){
      var tot = 0, n = 0, rowsS = [];
      customers().forEach(function(c){
        var o = owedOf(c);
        if(o > 0){ tot += o; n++; rowsS.push(c.name + " " + money(o)); }
      });
      if(tot > 0) return "فلوس في السوق: " + money(tot) + " عند " + n + " عميل.\n• " + rowsS.join("\n• ");
      return "مفيش فلوس في السوق — كل حاجة متحصّلة ✅";
    }

    /* ٨) عدد عملاء كل منصة */
    if(/(كل منص[هة]|كل واحد[هة])\s*(عليها|فيها)?\s*(كام عميل|كام مشترك)?/.test(q) && /(منص[هة]|منصات)/.test(q)){
      var out = [];
      (state.platforms || []).forEach(function(p){
        var cnt = (state.subscriptions || []).filter(function(x){
          return String(x.status||"") !== "cancelled" && x.platformId === p.id;
        }).length;
        var pl = planOf(p);
        out.push("• " + p.name + ": " + cnt + " عميل" + (pl ? " — سعر " + money(+pl.price||0) : ""));
      });
      if(out.length) return "منصاتك وعملاء كل واحدة:\n" + out.join("\n");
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

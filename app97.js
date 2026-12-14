/* app97: لو عميل دفع مبلغ (توقع الكاش)، «سجل إن X دفع» ببطاقة،
   قايمة الاشتراكات بأسعارها، مشترك من غير ما يدفع، اللي بيخلص الشهر ده،
   اللي هيوقف الشهر ده، أهم ٣ أرقام، وأكبر بند بياكل فلوس.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app97) return;
  window.__app97 = 1;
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
  function cashNow(){
    var c = 0, e = 0;
    (state.sales || []).forEach(function(x){ c += (+x.paid||0); });
    (state.subscriptions || []).forEach(function(x){ c += (+x.paid||0); });
    (state.expenses || []).forEach(function(x){ e += (+x.amount||0); });
    return c - e;
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) «سجل إن فلان دفع X» -> بطاقة دفعة */
    var recM = q.match(/(?:سجل|سجّل|احسب|اعمل)\s*(?:إن|ان|انه|أنه)?\s*([\u0600-\u06FF]{2,15})\s*(?:دفع|دفعت|سدد|حول)\s*(\d{1,6})/);
    if(recM && typeof aiEmitAction === "function"){
      var cR = findCust(q);
      var amtR = parseInt(recM[2],10);
      if(cR && amtR > 0 && owedOf(cR) > 0){
        try{ aiEmitAction({ type:"record_payment", customer:cR.name, amount:amtR }); }catch(e){}
        return "تسجيل دفعة\nالعميل: " + cR.name + "\nالمبلغ: " + money(amtR) +
          "\nالباقي قبل: " + money(owedOf(cR)) + " — وبعد: " + money(Math.max(0, owedOf(cR) - amtR)) +
          "\nأكّد البطاقة وأنا أسجلها.";
      }
      if(cR && amtR > 0 && owedOf(cR) <= 0){
        return cR.name + " مش عليه أي فلوس، فمش هسجل دفعة مش مرتبطة بحاجة.\n" +
          "لو الـ " + money(amtR) + " دي دفعة مقدمة على الشهر الجاي، سجّلها ملاحظة على العميل: «دفعة مقدمة " + money(amtR) + "»، وأنا أحسبها في التجديد الجاي.";
      }
    }

    /* ٢) لو عميل دفع مبلغ: الكاش يبقى كام */
    var hypoM = q.match(/لو\s*([\u0600-\u06FF]{2,15})\s*(?:دفع|سدد|حول)\s*(\d{1,6})/);
    if(hypoM && /(هيبقى معايا|يبقى معايا|هيبقى معاك|كام|الكاش|الخزنه|الخزنة)/.test(q)){
      var cH = findCust(q);
      var amtH = parseInt(hypoM[2],10);
      if(cH && amtH > 0){
        var cashH = cashNow();
        var odH = owedOf(cH);
        return "لو " + cH.name + " دفع " + money(amtH) + ":\n" +
          "• الكاش في إيدك يبقى " + money(cashH + amtH) + " (كان " + money(cashH) + ").\n" +
          (odH > 0 ? "• ويفضل عليه " + money(Math.max(0, odH - amtH)) + " من " + money(odH) + "." : "• وهو مش عليه حاجة أصلاً، فالدفعة تبقى رصيد له.") +
          "\nقولي «" + cH.name + " دفع " + amtH + "» وأنا أعملك البطاقة.";
      }
    }

    /* ٣) قايمة كل الاشتراكات بأسعارها */
    if((/(كل|جميع)\s*الاشتراكات\s*(اللي عندي|بتاعتي|عندي)?\s*(بكام|وأسعارها|بسعرها)?/.test(q) || /(الاشتراكات اللي عندي بكام)/.test(q)) && !/(جدد|أجدد|اجدد|خلص|متجددش|تجديد|هتتجدد)/.test(q)){
      var rows = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
        rows.push((c ? c.name : "عميل") + " — " + platOf(x) + " " + money(+x.price||0) + " (دفع " + money(+x.paid||0) + ")");
      });
      if(rows.length){
        var tot = 0;
        (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") tot += (+x.price||0); });
        return "اشتراكاتك (" + rows.length + ") بإجمالي " + money(tot) + ":\n• " + rows.join("\n• ");
      }
      return "مفيش اشتراكات مسجلة.";
    }

    /* ٤) مشترك من غير ما يدفع */
    if(/(مشترك|عنده اشتراك)\s*(من غير|ومدفعش|ولا دفع|بدون)\s*(ما)?\s*(يدفع|دفع|حاجه|حاجة)/.test(q) || /(مشترك ومدفعش)/.test(q)){
      var noPay = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if((+x.paid||0) <= 0){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          noPay.push((c ? c.name : "عميل") + " — " + platOf(x) + " " + money(+x.price||0));
        }
      });
      if(noPay.length) return "مشتركين ومدفعوش حاجة (" + noPay.length + "):\n• " + noPay.join("\n• ");
      return "كل المشتركين دفعوا جزء على الأقل ✅";
    }

    /* ٥) اللي بيخلص الشهر ده */
    if(/(بيخلص|بتخلص|بينتهي|بتنتهي)\s*(الشهر ده|الشهر دا|هذا الشهر)/.test(q)){
      var ym = today().slice(0,7);
      var items = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(String(x.end||"").slice(0,7) === ym){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          items.push((c ? c.name : "عميل") + " — " + platOf(x) + " " + fmtD(x.end));
        }
      });
      (state.accounts || []).forEach(function(a){
        if(String(a.end||"").slice(0,7) === ym) items.push("حساب " + (a.name || "رئيسي") + " " + fmtD(a.end));
      });
      if(items.length) return "بيخلص الشهر ده (" + items.length + "):\n• " + items.join("\n• ");
      return "مفيش حاجة بتخلص الشهر ده.";
    }

    /* ٦) اللي هيوقف الشهر ده (دخل يروح) */
    if(/(هيوقف|هتقف|هيخسر|هيقل)\s*(الشهر ده|الشهر دا)?/.test(q) && /(الشهر|الدخل)/.test(q)){
      var loss = 0, names = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var d = daysLeft(x.end);
        if(d < 0){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          loss += (+x.price||0);
          names.push((c ? c.name : "عميل") + " (" + platOf(x) + ")");
        }
      });
      if(loss > 0) return "اللي واقف دلوقتي: " + names.join("، ") + " — الدخل المعلق " + money(loss) + " في الشهر لو مجددوش.";
      return "مفيش اشتراك واقف دلوقتي — كل الاشتراكات شغالة ✅";
    }

    /* ٧) أهم ٣ أرقام */
    if(/(اهم|أهم)\s*(\d)?\s*(ارقام|أرقام)/.test(q)){
      var f = null;
      try{ if(typeof aiFinanceFacts === "function") f = aiFinanceFacts(); }catch(e){}
      var owedT = 0, owedN = 0, mrr = 0;
      customers().forEach(function(c){ var o = owedOf(c); if(o > 0){ owedT += o; owedN++; } });
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") mrr += (+x.price||0); });
      return "أهم ٣ أرقام:\n" +
        "1) ربح الشهر: " + money(f && f.month ? (+f.month.profit||0) : 0) + ".\n" +
        "2) عند العملاء: " + money(owedT) + " من " + owedN + " عميل.\n" +
        "3) الإيراد المتكرر: " + money(mrr) + " في الشهر.";
    }

    /* ٨) أكبر بند بياكل فلوس */
    if(/(بياكل|ياكل|يأكل)\s*(فلوسي|من فلوسي|مصاريف)/.test(q) || /(اكبر|أكبر)\s*(بند|مصروف)/.test(q)){
      var byCat = {}, fixedAcc = 0, fixedSub = 0;
      (state.expenses || []).forEach(function(e){
        var k = e.category || e.title || "بدون بند";
        byCat[k] = (byCat[k] || 0) + (+e.amount||0);
      });
      (state.accounts || []).forEach(function(a){ fixedAcc += (+a.renewalCost||0); });
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") fixedSub += (+x.cost||0); });
      var ks = Object.keys(byCat);
      ks.sort(function(a,b){ return byCat[b] - byCat[a]; });
      var lines = [];
      if(ks.length) lines.push("أكبر بند مصاريف: " + ks[0] + " " + money(byCat[ks[0]]) + (ks[1] ? " (وبعده " + ks[1] + " " + money(byCat[ks[1]]) + ")" : ""));
      lines.push("تكلفة ثابتة: اشتراكات " + money(fixedSub) + " + حسابات " + money(fixedAcc) + " = " + money(fixedSub + fixedAcc) + " في الشهر.");
      return lines.join("\n");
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

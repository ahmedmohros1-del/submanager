/* app81: سعر منصة لعميل معيّن، اشتراك جديد يحسب على الباقي، التكلفة الشهرية،
   أرقام سريعة، وتوقع بعميلين بسعرهم. بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app81) return;
  window.__app81 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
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
  var AL = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function platKey(q){ var hit=null; Object.keys(AL).forEach(function(k){ if(!hit && q.indexOf(norm(k))>=0) hit=AL[k]; }); return hit; }
  function planPrice(key){
    var p = (state.platforms || []).filter(function(pp){ return norm(pp.name||"").indexOf(key)>=0 || key.indexOf(norm(pp.name||""))>=0; })[0];
    if(!p || !p.plans || !p.plans.length) return 0;
    return +p.plans[0].price || 0;
  }

  function answer(text){
    var q = norm(text).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) سعر منصة لعميل معيّن + رد جاهز */
    if(/(بيسال|بيسأل|سأل|سالت|سألت)\s*(عن)?\s*(سعر|بكام)/.test(q)){
      var cS = findCust(q);
      var keyS = platKey(q);
      if(cS){
        var sS = subOf(cS).filter(function(x){ return !keyS || platOf(x).toLowerCase().indexOf(keyS)>=0; })[0];
        var priceS = sS ? (+sS.price||0) : (keyS ? planPrice(keyS) : 0);
        if(priceS > 0){
          return "سعر " + (keyS ? (sS ? platOf(sS) : keyS) : "اشتراكه") + " لـ " + cS.name + ": " + money(priceS) +
            (sS ? " (باقي عليه " + money(Math.max(0,(+sS.price||0)-(+sS.paid||0))) + ")" : "") + ".\n" +
            "رد جاهز: «" + cS.name + "، سعر الاشتراك " + money(priceS) + "، وأي حاجة تحتاجها أنا موجود.»";
        }
      }
    }

    /* ٢) لو عميل اشترك في منصة: يبقى عليه كام */
    var newSubM = q.match(/([\u0600-\u06FF]{2,15})\s*(?:اشترك|يشترك|هيشترك|يعمل اشتراك)\s*(?:في|على)?\s*([\u0600-\u06FF\w]{2,20})/);
    if(newSubM && /(يبقى عليه|هيبقى عليه|كام|فاضل)/.test(q)){
      var cN = findCust(newSubM[1]);
      var keyN = platKey(q) || AL[norm(newSubM[2])] || null;
      var priceN = keyN ? planPrice(keyN) : 0;
      if(cN && priceN > 0){
        var nowN = owedOf(cN);
        return "لو " + cN.name + " اشترك في " + newSubM[2] + ":\n" +
          "• الاشتراك: " + money(priceN) + "\n" +
          "• عليه دلوقتي: " + money(nowN) + "\n" +
          "• يبقى إجمالي اللي عليه: " + money(nowN + priceN);
      }
    }

    /* ٣) التكلفة الشهرية */
    if(/(اجمالي|إجمالي|كل)\s*(التكلف[هة]|تكلفتي|المصاريف الثابت[هة])|(التكلف[هة] الشهري[هة]|تكلفتي الشهري[هة])/.test(q)){
      var accCost = 0;
      (state.accounts || []).forEach(function(a){ if(String(a.status||"active") !== "archived") accCost += (+a.renewalCost||0); });
      var subCost = 0;
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") subCost += (+x.cost||0); });
      var expCost = 0;
      (state.expenses || []).forEach(function(e){ expCost += (+e.amount||0); });
      return "التكلفة الشهرية الثابتة:\n" +
        "• تجديد الحسابات الرئيسية: " + money(accCost) + "\n" +
        "• تكلفة الاشتراكات (اللي بتدفعه للمزوّد): " + money(subCost) + "\n" +
        "• الإجمالي: " + money(accCost + subCost) + " في الشهر." +
        (expCost ? "\nومصاريف مسجلة الشهر ده: " + money(expCost) + " — يبقى الخارج كله " + money(accCost + subCost + expCost) + "." : "");
    }

    /* ٤) أرقام سريعة */
    if(/(ارقام|أرقام)\s*(مهم[هة]|سريع[هة]|بسرع[هة])|(ملخص|مختصر)\s*(سريع)?\s*(لشغلي|للشغل)/.test(q)){
      var salesT = 0, paidT = 0;
      (state.sales || []).forEach(function(x){ salesT += (+x.amount||0); paidT += (+x.paid||0); });
      var owedT = 0;
      customers().forEach(function(c){ owedT += owedOf(c); });
      var expT = 0;
      (state.expenses || []).forEach(function(e){ expT += (+e.amount||0); });
      return "أرقامك بسرعة:\n" +
        "• مبيعات: " + money(salesT) + " — اتحصّل " + money(paidT) + "\n" +
        "• لسه عند العملاء: " + money(owedT) + "\n" +
        "• مصاريف: " + money(expT) + " — الصافي " + money(paidT - expT) + "\n" +
        "• عملاء: " + customers().length + " — اشتراكات: " + (state.subscriptions||[]).length;
    }

    /* ٥) توقع بعميلين بسعرهم */
    var twoM = q.match(/(?:زودت|جبت|ضفت|هجيب)\s*(\d{1,2})\s*عميل\s*(?:بـ|ب|بسعر)?\s*(\d{2,6})/);
    if(twoM && /(الدخل|يبقى|هيبقى|كام)/.test(q)){
      var nT = parseInt(twoM[1],10), prT = parseInt(twoM[2],10);
      var recT = 0;
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") recT += (+x.price||0); });
      return "لو زودت " + nT + " عميل بـ " + money(prT) + " للواحد:\n" +
        "• زيادة الدخل: " + money(nT * prT) + " في الشهر (" + money(nT * prT * 12) + " في السنة)\n" +
        "• الدخل المتكرر يبقى: " + money(recT) + " → " + money(recT + nT * prT) + "\n" +
        "• العملاء: " + customers().length + " → " + (customers().length + nT);
    }
    return "";
  }
  window.sendChat = function(text){
    try{
      var a = answer(text);
      if(a){
        chatMessages.push({ who:"user", text:String(text||"") });
        var inp = document.getElementById("chatInput"); if(inp) inp.value = "";
        if(typeof aiSayBot === "function") aiSayBot(a, "local");
        else chatMessages.push({ who:"bot", text:a, source:"local" });
        if(typeof renderChatMessages === "function") renderChatMessages();
        return;
      }
    }catch(e){}
    return chain.apply(this, arguments);
  };
})();

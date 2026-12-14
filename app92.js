/* app92: كسبان ولا خسران (إجمالي الشهر)، سداد نص اللي عليه، مشترك من امتى،
   التجديد التلقائي، وملخص أرقام جاهز.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app92) return;
  window.__app92 = 1;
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
  var AL = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function platKey(q){ var hit=null; Object.keys(AL).forEach(function(k){ if(!hit && q.indexOf(norm(k))>=0) hit=AL[k]; }); return hit; }
  function monthName(ym){
    var M = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
    var m = parseInt(String(ym||"").slice(5,7),10);
    return (m>=1&&m<=12) ? (M[m-1] + " " + String(ym).slice(0,4)) : String(ym||"");
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) كسبان ولا خسران — إجمالي الشهر من أرقام التطبيق */
    if(/(كسبان|خسران|كسبت|خسرت|ربحان|مكسب ولا|خساره ولا|كسب ولا خسر)/.test(q) && /(الشهر|شهر)/.test(q) && !platKey(q)){
      var f = null;
      try{ if(typeof aiFinanceFacts === "function") f = aiFinanceFacts(); }catch(e){}
      if(f && f.month){
        var p = +f.month.profit || 0;
        return (p >= 0 ? "كسبان " : "خسران ") + money(Math.abs(p)) + " الشهر ده (" + monthName(today().slice(0,7)) + ").\n" +
          "• مبيعات: " + money(+f.month.sales||0) + ".\n" +
          "• مصروفات: " + money(+f.month.expenses||0) + ".\n" +
          "• تكلفة اشتراكات: " + money(+f.month.cost||0) + ".\n" +
          "• الصافي: " + (p >= 0 ? "+" : "−") + money(Math.abs(p)) + ".";
      }
    }

    /* ٢) سداد نص اللي عليه */
    if(/(نص|نصف|النص)\s*(اللي|اللى)?\s*(عليه|عليهم|المبلغ|الباقي|الباقى)/.test(q) && findCust(q)){
      var cH = findCust(q);
      var odH = owedOf(cH);
      if(odH <= 0) return cH.name + " مش عليه أي فلوس، فمفيش نص تدفعه ✅";
      var half = Math.round(odH / 2);
      return "لو " + cH.name + " سدّد النص:\n" +
        "• عليه دلوقتي: " + money(odH) + ".\n" +
        "• النص: " + money(half) + ".\n" +
        "• يفضل عليه: " + money(odH - half) + ".\n" +
        "اكتب «" + cH.name + " دفع " + half + "» وأنا أعملك بطاقة الدفعة.";
    }

    /* ٣) مشترك من امتى */
    if(/(مشترك|عضو|عميل)\s*(من|منين)\s*(امتى|إمتى|امتي|وقت)/.test(q) && findCust(q)){
      var cS = findCust(q);
      var subsS = subOf(cS);
      if(!subsS.length) return cS.name + " معندوش اشتراكات مسجلة، فمفيش تاريخ اشتراك.";
      var sS = subsS[0];
      var dur = sS.start ? Math.abs(daysLeft(sS.start)) : 0;
      return cS.name + " مشترك في " + platOf(sS) + " من " + fmtD(sS.start) +
        (dur ? " (بقاله " + dur + " يوم)" : "") +
        "، واشتراكه " + (daysLeft(sS.end) >= 0 ? "شغال لحد " + fmtD(sS.end) : "خلص " + fmtD(sS.end)) + ".";
    }

    /* ٤) التجديد التلقائي */
    if(/(تلقاي|اتوماتيك|أوتوماتيك|لوحده|من نفسه)/.test(q) && /(تجديد|يتجدد|هيتجدد|تتجدد|هتتجدد|بتتجدد)/.test(q)){
      var up = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
        up.push((c ? c.name : "عميل") + " — " + platOf(x) + " " + (daysLeft(x.end) >= 0 ? "لحد " + fmtD(x.end) : "خلص " + fmtD(x.end)));
      });
      (state.accounts || []).forEach(function(a){
        if(String(a.status||"active") === "archived") return;
        up.push("حساب " + (a.name || "رئيسي") + (a.platformName ? " (" + a.platformName + ")" : "") + " — بيتجدد " + fmtD(a.end));
      });
      return "مفيش تجديد تلقائي في التطبيق — كل تجديد بيتسجل لما تحدده أنت، عشان محدش يتحاسب من غير علمك.\n" +
        (up.length ? "اللي محتاج تجديد:\n• " + up.join("\n• ") : "ومفيش اشتراكات أو حسابات مسجلة.");
    }

    /* ٥) ملخص أرقام جاهز */
    if(/(ملخص|ملخّص)\s*(ال)?(ارقام|أرقام|حسابات)|ابعتلي ملخص/.test(q)){
      var fS = null;
      try{ if(typeof aiFinanceFacts === "function") fS = aiFinanceFacts(); }catch(e){}
      var salesS = fS && fS.month ? (+fS.month.sales||0) : 0;
      var profitS = fS && fS.month ? (+fS.month.profit||0) : 0;
      var owedS = 0, owedN = 0, cashS = 0, spentS = 0;
      customers().forEach(function(c){ var o = owedOf(c); if(o > 0){ owedS += o; owedN++; } });
      (state.sales || []).forEach(function(x){ cashS += (+x.paid||0); });
      (state.subscriptions || []).forEach(function(x){ cashS += (+x.paid||0); });
      (state.expenses || []).forEach(function(e){ spentS += (+e.amount||0); });
      return "ملخص " + monthName(today().slice(0,7)) + ":\n" +
        "• مبيعات الشهر: " + money(salesS) + ".\n" +
        "• الربح: " + money(profitS) + ".\n" +
        "• كاش في إيدك: " + money(cashS - spentS) + ".\n" +
        "• عند العملاء: " + money(owedS) + " من " + owedN + " عميل.\n" +
        "• عدد العملاء: " + customers().length + ".";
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

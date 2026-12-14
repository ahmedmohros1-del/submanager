/* app100: بيع بتاريخ «امبارح/قبل كذا»، ربح الشهر اللي فات، من أول الشهر لحد النهاردة،
   متوسط الدخل اليومي، وتاريخ الدفعة بكرة.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app100) return;
  window.__app100 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function fmtD(d){ try{ return (typeof fmtDate === "function") ? fmtDate(d) : String(d||""); }catch(e){ return String(d||""); } }
  function today(){ try{ return (typeof todayStr === "function") ? todayStr() : new Date().toISOString().slice(0,10); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function platOf(x){ var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0]; return (p && p.name) || x.platformName || ""; }
  function findCust(q){ var hit=null; customers().forEach(function(c){ if(!hit && q.indexOf(norm(c.name))>=0) hit=c; }); return hit; }
  function ymd(d){ return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0"); }
  function yesterday(){ var d = new Date(today() + "T00:00:00"); d.setDate(d.getDate()-1); return ymd(d); }
  function monthName(ym){
    var M = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
    var m = parseInt(String(ym||"").slice(5,7),10);
    return (m>=1&&m<=12) ? (M[m-1] + " " + String(ym).slice(0,4)) : String(ym||"");
  }
  function rangeTotals(from, to){
    var sales = 0, paid = 0, exp = 0;
    (state.sales || []).forEach(function(x){
      var d = String(x.date||"").slice(0,10);
      if(d >= from && d <= to){ sales += (+x.amount||0); paid += (+x.paid||0); }
    });
    (state.expenses || []).forEach(function(e){
      var d = String(e.date||"").slice(0,10);
      if(d >= from && d <= to) exp += (+e.amount||0);
    });
    return { sales:sales, paid:paid, exp:exp };
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) بيع بتاريخ «امبارح» أو «قبل كذا» */
    if(/(سجل|ضيف|احسب)\s*(?:لي)?\s*(?:بيع|بيعه|بيعة)/.test(q) && /(امبارح|البارحه|البارحة|قبل|يوم)/.test(q) && typeof aiEmitAction === "function"){
      var cS = findCust(q);
      var numsS = (q.match(/\d{1,6}/g) || []).map(function(x){ return parseInt(x,10); });
      if(cS && numsS.length){
        var dateS = /امبارح|البارحه|البارحة/.test(q) ? yesterday() : today();
        var dM = q.match(/يوم\s*(\d{1,2})/);
        if(dM){
          var day = parseInt(dM[1],10);
          if(day >= 1 && day <= 31) dateS = today().slice(0,4) + "-" + today().slice(5,7) + "-" + String(day).padStart(2,"0");
        }
        var keyS = platKeySafe(q);
        var serviceS = keyS ? keyS : "بيع";
        var amountS = numsS[0];
        var paidS = 0;
        var payM = q.match(/(?:دفع|دفعت|سدد)\s*(\d{1,6})/);
        if(payM) paidS = parseInt(payM[1],10);
        else if(numsS.length > 1) paidS = numsS[1];
        if(paidS > amountS) paidS = amountS;
        try{ aiEmitAction({ type:"add_sale", service:serviceS, customer:cS.name, amount:amountS, paidAmount:paidS, date:dateS }); }catch(e){}
        return "بيع جديد\nالخدمة: " + serviceS + "\nالعميل: " + cS.name + "\nالمبلغ: " + money(amountS) +
          "\nالمدفوع: " + money(paidS) + (amountS - paidS > 0 ? "\nالباقي: " + money(amountS - paidS) : "") +
          "\nالتاريخ: " + fmtD(dateS) + "\nأكّد البطاقة وأنا أسجله.";
      }
    }

    /* ٢) ربح الشهر اللي فات */
    if(/(الشهر اللي فات|الشهر الماضي|الشهر اللي عدى|الشهر اللي مضى)/.test(q) && /(كسبت|كسبان|ربح|خسرت|مبيعات)/.test(q)){
      var d = new Date(today() + "T00:00:00");
      var from = new Date(d.getFullYear(), d.getMonth()-1, 1);
      var to = new Date(d.getFullYear(), d.getMonth(), 0);
      var t = rangeTotals(ymd(from), ymd(to));
      var costL = 0;
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") costL += (+x.cost||0); });
      if(t.sales === 0 && t.exp === 0){
        return "شهر " + monthName(ymd(from).slice(0,7)) + ": مفيش أي حركة مسجلة، فمفيش ربح ولا خسارة تتحسب.";
      }
      var profitL = t.sales - t.exp - costL;
      return "شهر " + monthName(ymd(from).slice(0,7)) + ":\n" +
        "• مبيعات: " + money(t.sales) + "، اتحصّل منها " + money(t.paid) + ".\n" +
        "• مصروفات: " + money(t.exp) + ".\n" +
        "• تكلفة اشتراكات: " + money(costL) + ".\n" +
        "• " + (profitL >= 0 ? "كسبان " : "خسران ") + money(Math.abs(profitL)) + ".";
    }

    /* ٣) من أول الشهر لحد النهاردة */
    if(/(من اول الشهر|من أول الشهر|من بدايه الشهر|من بداية الشهر)/.test(q) && !/(مين|مش دفع|مدفعوش|مدفعش|لسه مدفع)/.test(q)){
      var fromM = today().slice(0,8) + "01";
      var tM = rangeTotals(fromM, today());
      return "من أول " + monthName(today().slice(0,7)) + " لحد النهاردة:\n" +
        "• مبيعات: " + money(tM.sales) + ".\n" +
        "• اتحصّل: " + money(tM.paid) + ".\n" +
        "• مصروفات: " + money(tM.exp) + ".\n" +
        "• فاضل يتحصّل: " + money(Math.max(0, tM.sales - tM.paid)) + ".";
    }

    /* ٤) متوسط الدخل اليومي */
    if(/(متوسط)\s*(الدخل|الايراد|الإيراد|المبيعات)\s*(اليومي|في اليوم)/.test(q)){
      var day = parseInt(today().slice(8,10),10);
      var tD = rangeTotals(today().slice(0,8) + "01", today());
      var avg = day > 0 ? Math.round(tD.sales / day) : 0;
      return "متوسط دخلك اليومي في " + monthName(today().slice(0,7)) + ": " + money(avg) + ".\n" +
        "• المبيعات " + money(tD.sales) + " على " + day + " يوم.\n" +
        "• المحصّل اليومي في المتوسط: " + money(day > 0 ? Math.round(tD.paid / day) : 0) + ".";
    }

    /* ٥) الدفعة بتاريخ بكرة */
    if(/(بكرة|بكره|غدا|غداً)/.test(q) && /(دفع|دفعة)/.test(q)){
      var cW = findCust(q);
      if(/(وعد|سجلي|سجل|هيدفع|هتدفع|قال)/.test(q)){
        return (cW ? cW.name + ": " : "") + "الوعد نفسه مش دفعة، فمش هسجله كدفعة.\n" +
          "• سجّله ملاحظة على العميل: «وعد يدفع بكرة» عشان متنساه.\n" +
          "• وبكرة لما تقبض فعلاً اكتب «" + (cW ? cW.name + " " : "") + "دفع …» وأنا أسجلها بتاريخها.";
      }
      return "الدفعة بتتسجل بتاريخ يوم ما تقبضها فعلاً، والتطبيق مش بيقبل تاريخ في المستقبل.\n" +
        "لو العميل وعد يدفع بكرة: سجّل ملاحظة على العميل النهاردة، وبكرة لما تقبض اكتب «دفع …» وأنا أسجلها بتاريخها الصح.";
    }

    return "";
  }

  function platKeySafe(q){
    var AL = { "نتفلكس":"Netflix", "نيتفلكس":"Netflix", "سبوتيفاي":"Spotify", "سبوتفاي":"Spotify", "شاهد":"شاهد", "يوتيوب":"YouTube", "انغامي":"أنغامي" };
    var hit = null;
    Object.keys(AL).forEach(function(k){ if(!hit && q.indexOf(norm(k)) >= 0) hit = AL[k]; });
    if(hit) return hit;
    var svc = q.match(/(?:ل|لـ|على|علي)\s*([\u0600-\u06FF]{3,20})/);
    return svc ? svc[1] : null;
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

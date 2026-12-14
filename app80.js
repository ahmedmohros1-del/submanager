/* app80: باقي أيام اشتراك عميل، تجديد من النهاردة تخلص امتى، فاتورة لعميل
   عليه مبيعات بس، قايمة العملاء بأرقامهم، أقل واحد دفع الشهر ده،
   و«دفع ٣٠٠ من ٦٠٠ فاضل كام». بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app80) return;
  window.__app80 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function today(){ try{ return todayStr(); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function fmtD(d){ try{ return (typeof fmtDate === "function") ? fmtDate(d) : d; }catch(e){ return d; } }
  function daysTo(d){ try{ return diffDays(today(), d); }catch(e){ return 0; } }
  function plusMonths(d, n){
    var p = String(d).split("-");
    var dt = new Date(parseInt(p[0],10), parseInt(p[1],10) - 1, parseInt(p[2],10));
    dt.setMonth(dt.getMonth() + n);
    return dt.getFullYear() + "-" + ("0" + (dt.getMonth()+1)).slice(-2) + "-" + ("0" + dt.getDate()).slice(-2);
  }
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
  function monthStart(){ return today().slice(0,8) + "01"; }

  function answer(text){
    var q = norm(text).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) باقي كام يوم في اشتراك عميل */
    if(/(فاضل|باقي)\s*كام\s*يوم/.test(q) && /(اشتراك|في اشتراكه|في اشتراكها)/.test(q)){
      var cD = findCust(q);
      if(cD){
        var sD = subOf(cD)[0];
        if(sD && sD.end){
          var dD = daysTo(sD.end);
          return cD.name + " — " + platOf(sD) + " بينتهي " + fmtD(sD.end) + "، " +
            (dD >= 0 ? "فاضل " + dD + " يوم." : "خلص من " + Math.abs(dD) + " يوم ومحتاج تجديد.");
        }
        return cD.name + " مش عليه اشتراك مسجل دلوقتي.";
      }
    }

    /* ٢) لو جددت النهاردة، يخلص امتى */
    if(/(جددت|هجدد|اجدد|أجدد)/.test(q) && /(تخلص|ينتهي|هينتهي|امتى|إمتى)/.test(q)){
      var cR = findCust(q);
      var monthsR = /شهرين/.test(q) ? 2 : (/سنه|سنة/.test(q) ? 12 : 1);
      var nmR = cR ? cR.name : "";
      var endR = plusMonths(today(), monthsR);
      return "لو التجديد من النهاردة (" + fmtD(today()) + ")" + (nmR ? " لـ " + nmR : "") + ":\n" +
        "• المدة: " + (monthsR === 2 ? "شهرين" : monthsR + " شهر") + "\n" +
        "• يخلص " + fmtD(endR) + "\n" +
        (cR ? "• عليه دلوقتي " + money(owedOf(cR)) : "");
    }

    /* ٣) فاتورة لعميل (حتى لو عليه مبيعات بس) */
    if(/(فاتوره|فاتورة)/.test(q)){
      var cI = findCust(q);
      if(cI){
        var lines = [];
        subOf(cI).forEach(function(x){ lines.push("• " + platOf(x) + ": " + money(+x.price||0) + " (مدفوع " + money(+x.paid||0) + "، باقي " + money(Math.max(0,(+x.price||0)-(+x.paid||0))) + ")"); });
        salesOf(cI).forEach(function(x){ lines.push("• بيع " + (x.service||"") + ": " + money(+x.amount||0) + " (مدفوع " + money(+x.paid||0) + "، باقي " + money(Math.max(0,(+x.amount||0)-(+x.paid||0))) + ")"); });
        if(!lines.length) return cI.name + " مش عليه أي حاجة مسجلة، فمفيش فاتورة أطلعها.";
        return "فاتورة " + cI.name + ":\n" + lines.join("\n") + "\nالإجمالي المستحق: " + money(owedOf(cI));
      }
    }

    /* ٤) قايمة العملاء بأرقامهم */
    if(/(عملائ[يى]|عملا[يي]|عملاء|العملاء|قايمه العملاء|قائمه العملاء)/.test(q) && /(كلهم|كل العملاء|أرقام|ارقام|ورقم|ورقمهم)/.test(q)){
      var cs = customers();
      if(!cs.length) return "مفيش عملاء مسجلين لسه.";
      return "عملاءك (" + cs.length + "):\n" + cs.map(function(c){
        return "• " + c.name + (c.phone ? " — " + c.phone : " — من غير رقم") + (owedOf(c) > 0 ? " — فاضل " + money(owedOf(c)) : " — دافع ✅");
      }).join("\n");
    }

    /* ٥) أقل واحد دفع الشهر ده */
    if(/(مين|أقل|اقل)\s*(دفع|سدد)\s*(أقل|اقل)?/.test(q) || /(أقل|اقل)\s*واحد\s*دفع/.test(q)){
      var ms = monthStart(), t = today(), paidRows = [];
      (state.sales || []).forEach(function(x){
        if(String(x.date||"") >= ms && String(x.date||"") <= t && (+x.paid||0) > 0) paidRows.push({ n:x.customerName || "عميل", p:(+x.paid||0) });
      });
      if(paidRows.length){
        paidRows.sort(function(a,b){ return a.p - b.p; });
        return "أقل واحد دفع الشهر ده: " + paidRows[0].n + " — " + money(paidRows[0].p) + ".\n" +
          paidRows.map(function(r){ return "• " + r.n + ": " + money(r.p); }).join("\n");
      }
      return "مفيش دفعات مسجلة الشهر ده لسه.";
    }

    /* ٥ب) رفع سعر لمنصة وذكر عميل: يبقى الجواب عليه هو */
    var incM = q.match(/(?:رفعت|زودت|زوّدت|زود|عليت)\s*(?:سعر)?\s*([\u0600-\u06FF\w]{2,20})\s*(?:بـ|ب)?\s*(\d{2,6})/);
    if(incM && /(يزعل|هتزعل|يزيد|هيزيد|هيدفع|هتدفع|كام)/.test(q)){
      var cInc = findCust(q);
      var addI = parseInt(incM[2],10);
      var AL = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
      var platI = AL[norm(incM[1])] || norm(incM[1]);
      if(cInc){
        var sI = subOf(cInc).filter(function(x){ return platOf(x).toLowerCase().indexOf(platI) >= 0 || platI.indexOf(platOf(x).toLowerCase()) >= 0; })[0];
        if(sI){
          var newI = (+sI.price||0) + addI;
          return "لو زوّدت " + money(addI) + " على سعر " + platOf(sI) + ":\n" +
            "• " + cInc.name + ": من " + money(+sI.price||0) + " لـ " + money(newI) + ".\n" +
            "• الزيادة على السنة: +" + money(addI * 12) + ".\n" +
            "نصيحة: بلّغه قبل التجديد بيوم وقول السبب — الزيادة من غير سبب هي اللي بتزعّل.";
        }
      }
    }

    /* ٦) «لو خالد دفع ٣٠٠ من ٦٠٠، فاضل كام» */
    var fromM = q.match(/([\u0600-\u06FF]{2,15})\s*دفع\s*(\d{2,7})\s*من\s*(\d{2,7})/);
    if(fromM && /(فاضل|باقي|كام)/.test(q)){
      var cF = findCust(fromM[1]);
      var paidF = parseInt(fromM[2],10), totF = parseInt(fromM[3],10);
      var remF = Math.max(0, totF - paidF);
      return (cF ? cF.name + ": " : "") + "دفع " + money(paidF) + " من " + money(totF) + "، فاضل " + money(remF) + "." +
        (cF ? "\nوعليه في السجلات دلوقتي " + money(owedOf(cF)) + "." : "");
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

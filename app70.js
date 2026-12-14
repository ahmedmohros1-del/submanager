/* app70: أسئلة يومية عادية كمان — تفصيل مصاريف بالبند، من امتى العميل معايا،
   مين دفع النهاردة، التزامات الشهر لو وقفت، ملخص جاهز للإرسال، أسعار السوق،
   والشهر اللي فات. بيتحمّل بعد app69 ويلف sendChat. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app70) return;
  window.__app70 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){
    try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }
    catch(e){ return String(t||""); }
  }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function today(){ try{ return todayStr(); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function ymd(d){
    var m = d.getMonth() + 1, dd = d.getDate();
    return d.getFullYear() + "-" + ("0" + m).slice(-2) + "-" + ("0" + dd).slice(-2);
  }
  function fmtD(d){ try{ return (typeof fmtDate === "function") ? fmtDate(d) : d; }catch(e){ return d; } }
  function findCust(t){
    var hit = null;
    var w = norm(t || "");
    customers().forEach(function(c){ if(!hit && w && (norm(c.name) === w || w.indexOf(norm(c.name)) >= 0)) hit = c; });
    return hit;
  }
  function billed(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){ if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.price||0); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.amount||0); });
    return t;
  }
  function paidOf(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){ if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.paid||0); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.paid||0); });
    return t;
  }
  function owedOf(c){ return Math.max(0, billed(c) - paidOf(c)); }
  function platOf(x){
    var n = x && x.platformName;
    if(!n && x){ var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0]; n = (p && p.name) || ""; }
    return String(n || "اشتراك");
  }
  function totalsFor(from, to, label){
    try{ if(typeof financeTotals === "function") return financeTotals({ from:from, to:to, label:label }); }catch(e){}
    return null;
  }
  function answer(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q) return "";

    /* دفعة أكبر من باقي الاشتراك ومعاه باقي مبيعات */
    var payBig = q.match(/([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(\d{1,6})/);
    if(payBig && !/(علي|على)\s*(البيع|المبيعات)/.test(q)){
      var cPb = findCust(payBig[1]);
      if(cPb){
        var subRem = 0, saleRem = 0;
        (state.subscriptions || []).forEach(function(x){ if(x.customerId === cPb.id && String(x.status||"") !== "cancelled") subRem += Math.max(0, (+x.price||0) - (+x.paid||0)); });
        (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(cPb.name)) saleRem += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
        var amtPb = parseInt(payBig[2], 10);
        if(subRem > 0 && saleRem > 0 && amtPb > subRem){
          return cPb.name + " عليه " + money(subRem + saleRem) + " بالظبط: " + money(subRem) + " اشتراك و" + money(saleRem) + " مبيعات.\n" +
            "الدفعة " + money(amtPb) + " أكبر من باقي الاشتراك لوحده، فمش هينفع تتسجل على الاشتراك بس.\n" +
            "قولي: «دفعة على البيع " + money(saleRem) + "» للباقي، وأنا أسجل الاشتراك لوحده.";
        }
      }
    }
    /* تحقق من كلام العميل: «بيقولي انه دفع ٣٠٠ امبارح» */
    var claimM = q.match(/(?:بيقولي|بيقول|قالي|قالى|بيقلي|بيقولى)\s*(?:انه|إنه|ان|أن)\s*دفع(?!ت)\s*(\d{1,6})/);
    if(claimM && /(بص|اتأكد|اتاكد|صح|راجع|كده)/.test(q)){
      var cCl = null;
      customers().forEach(function(c){ if(!cCl && q.indexOf(norm(c.name)) >= 0) cCl = c; });
      if(cCl){
        var pdCl = paidOf(cCl), owCl = owedOf(cCl);
        var yD = ""; try{ var dY2 = new Date(today() + "T00:00:00"); dY2.setDate(dY2.getDate()-1); yD = ymd(dY2); }catch(e){}
        var paidY = 0;
        (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(cCl.name) && String(x.date||"") === yD) paidY += (+x.paid||0); });
        (state.subscriptions || []).forEach(function(x){
          if(x.customerId !== cCl.id) return;
          (x.history || []).forEach(function(h){ if(String(h.date||"") === yD) paidY += (+h.paid||0); });
        });
        return "اللي مسجل عندي: " + cCl.name + " دفع " + money(pdCl) + " إجمالي، وفاضل " + money(owCl) +
          ". امبارح (" + fmtD(yD) + ") مسجل " + money(paidY) + ".\n" +
          (paidY >= (+claimM[1]||0) ? "كلامه مطابق للمسجل ✅" : "كلامه مش مطابق — اللي مسجل امبارح " + money(paidY) + " بس، فمتسجلش دفعة على كلامه قبل ما تتأكد.");
      }
    }
    /* لو خالد دفع X بكره */
    var projPay = q.match(/لو\s*([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(\d{1,6})/);
    if(projPay && /(بكره|بكرة|الشهر الجاي|الشهر القادم|هيبقي|هيبقى)/.test(q)){
      var cPp = findCust(projPay[1]);
      if(cPp){
        var owPp = owedOf(cPp), amtPp = parseInt(projPay[2], 10);
        var after = Math.max(0, owPp - amtPp);
        return "لو " + cPp.name + " دفع " + money(amtPp) + ": كان عليه " + money(owPp) + "، ويبقى فاضل " + money(after) +
          (after === 0 ? " — يبقى دافع كل حاجة ✅" : "") + ".";
      }
    }
    /* الاشتراكات اللي بتخسر فيها */
    if(/(الاشتراكات|اشتراكات)\s*(اللي|الي)\s*(بتخسر|خسران|مش مكسباني|بتبقى خسارة)/.test(q) || /(بتخسر)\s*(فيها|فيهم)/.test(q)){
      var loss = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var ccL = customers().filter(function(c){ return c.id === x.customerId; })[0];
        var margin = (+x.price||0) - (+x.cost||0);
        if(margin < 0 || (+x.paid||0) < (+x.price||0)) loss.push({ n:(ccL && ccL.name) || "عميل", p:platOf(x), m:margin, left:Math.max(0, (+x.price||0) - (+x.paid||0)) });
      });
      if(!loss.length) return "مفيش اشتراك خسران دلوقتي — كل الاشتراكات الشغالة بتكسب ✅";
      return "اشتراكات محتاجة مراجعة (" + loss.length + "):\n" + loss.map(function(x){
        return "• " + x.n + " — " + x.p + " — مكسب " + money(x.m) + (x.left > 0 ? "، ولسه فاضل " + money(x.left) : "");
      }).join("\n");
    }
    /* حساباتي في سطرين */
    if(/(حساباتي|ارقامي|أرقامي|ملخص سريع|صوره سريعة|صورة سريعة)/.test(q) && /(كلها|سطر|بسرعة|سريع)/.test(q)){
      var tQ = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      var owQ = 0; customers().forEach(function(c){ owQ += owedOf(c); });
      if(tQ) return "السطر الأول: مبيعات " + money(tQ.sales) + " — محصّل " + money(tQ.paid) + " — مصاريف " + money(tQ.expTotal) + " — ربح " + money(tQ.profit) + ".\n" +
        "السطر التاني: " + customers().length + " عميل، ولسه عندهم " + money(owQ) + ".";
    }
    /* قايمة قبل السفر */
    if(/(هسافر|مسافر|سفر)/.test(q) && /(قايم|قائم|ليست|اعمللي|باللي)/.test(q)){
      var owedT = customers().map(function(c){ return { n:c.name, o:owedOf(c) }; }).filter(function(x){ return x.o > 0; }).sort(function(a,b){ return b.o - a.o; });
      var dueT = (state.subscriptions || []).filter(function(x){
        if(String(x.status||"") === "cancelled") return false;
        var d = 999; try{ d = Math.round((new Date(x.end + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000); }catch(e){}
        return d <= 10;
      }).map(function(x){
        var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
        return ((cc && cc.name) || "عميل") + " — " + platOf(x);
      });
      var lines = [];
      if(owedT.length) lines.push("حصّل قبل السفر: " + owedT.map(function(x){ return x.n + " (" + money(x.o) + ")"; }).join("، "));
      if(dueT.length) lines.push("هيخلص خلال ١٠ يوم: " + dueT.join("، "));
      lines.push("قول لأي عميل جديد إنك مسافر وامتى ترجع، وسجّل أي مصاريف سفر أول ما ترجع.");
      return "قايمة قبل السفر:\n" + lines.map(function(l, i){ return (i+1) + ") " + l; }).join("\n");
    }
    /* مصاريف الشهر بالبند */
    if(/(مصاريف|مصروفات)/.test(q) && /(بند|بنود|بالبند|على ايه|علي ايه|تفصيل|كل بند)/.test(q)){
      var mExp = (state.expenses || []).filter(function(x){ return String(x.date||"").slice(0,7) === today().slice(0,7); });
      if(!mExp.length) return "مفيش مصاريف مسجلة الشهر ده لسه.";
      var byCat = {};
      mExp.forEach(function(x){ var k = x.category || x.title || "غير مصنف"; byCat[k] = (byCat[k] || 0) + (+x.amount||0); });
      var rows = Object.keys(byCat).sort(function(a,b){ return byCat[b] - byCat[a]; });
      var sumExp = 0; rows.forEach(function(k){ sumExp += byCat[k]; });
      return "مصاريف الشهر (" + money(sumExp) + ") بالبند:\n" + rows.map(function(k){
        return "• " + k + ": " + money(byCat[k]);
      }).join("\n");
    }

    /* مين دفع النهاردة */
    if(/(مين|حد|فيه حد)\s*(دفع|سدد)/.test(q) && /(النهاردة|النهارده|اليوم)/.test(q)){
      var t0 = today(), pays = [];
      (state.sales || []).forEach(function(x){ if(String(x.date||"") === t0 && (+x.paid||0) > 0) pays.push(x.customerName + " — " + money(x.paid)); });
      (state.subscriptions || []).forEach(function(x){
        (x.history || []).forEach(function(h){ if(String(h.date||"") === t0 && (+h.paid||0) > 0){
          var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
          pays.push(((cc && cc.name) || "عميل") + " — " + money(h.paid));
        } });
      });
      if(!pays.length) return "محدش دفع النهاردة لسه.";
      return "دفعوا النهاردة (" + pays.length + "):\n" + pays.map(function(p){ return "• " + p; }).join("\n");
    }

    /* العميل بقاله قد ايه معايا */
    var sinceM = q.match(/([\u0600-\u06FF]{2,15})\s*(?:بقاله|بقى|معايا|من امتي|من امتى)/);
    if(sinceM && /(بقاله|من امتي|من امتى|قد ايه|قدايه)/.test(q)){
      var cS = findCust(sinceM[1]);
      if(cS){
        var dates = [];
        (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(cS.name) && x.date) dates.push(x.date); });
        (state.subscriptions || []).forEach(function(x){ if(x.customerId === cS.id && x.start) dates.push(x.start); });
        dates.sort();
        if(dates.length){
          var d0 = dates[0], days = 0;
          try{ days = Math.round((new Date(today() + "T00:00:00") - new Date(d0 + "T00:00:00")) / 86400000); }catch(e){}
          return cS.name + " معاك من " + fmtD(d0) + " (بقاله " + days + " يوم)، وإجمالي اللي دفعه " + money(paidOf(cS)) + " وفاضل " + money(owedOf(cS)) + ".";
        }
        return cS.name + " مسجل عندك بس مفيهوش حركات لسه.";
      }
    }

    /* التزامات الشهر لو وقفت */
    if(/(لو|إذا|اذا)\s*(وقفت|سبت|قفلت)/.test(q) && /(هيوقف|هيقف|كام|التزام|الشهر)/.test(q)){
      var costSubs = 0, seats = 0;
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled"){ costSubs += (+x.cost||0); seats += (+x.price||0); } });
      var accCost = 0;
      (state.accounts || []).forEach(function(a){ accCost += (+a.renewalCost||0); });
      var tL = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      return "لو وقفت الشهر ده: بتوفر " + money(costSubs + accCost + (tL ? (+tL.expTotal||0) : 0)) +
        " (تكلفة اشتراكات " + money(costSubs) + " + حسابات " + money(accCost) + " + مصاريف " + money(tL ? (+tL.expTotal||0) : 0) + ")" +
        "، وتخسر دخل " + money(seats) + " من الاشتراكات الشغالة.";
    }

    /* ملخص جاهز للإرسال */
    if(/(ملخص|تقرير)/.test(q) && /(ابعته|أبعته|للارسال|للإرسال|جاهز|اكتبلي)/.test(q)){
      var tS = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      var owedS = 0; customers().forEach(function(c){ owedS += owedOf(c); });
      return "ملخص جاهز للنسخ:\n«ملخص الشهر: مبيعات " + money(tS ? tS.sales : 0) + "، محصّل " + money(tS ? tS.paid : 0) +
        "، مصاريف " + money(tS ? tS.expTotal : 0) + "، الربح " + money(tS ? tS.profit : 0) +
        "، ولسه عند العملاء " + money(owedS) + ".»";
    }

    /* سعر السوق */
    if(/(سعر السوق|بكام في السوق|بكام بره|بكام برة|السوق بكام)/.test(q)){
      return "أسعار السوق مش عندي — أنا بعرف أسعارك اللي مسجلها بس. قولي سعر السوق وأنا أقارنه باللي بتدفعه وتشوف تكسب فيه ولا لا.";
    }

    /* الشهر اللي فات */
    if(/(الشهر اللي فات|الشهر الماضي|الشهر اللي عدى|الشهر اللي مضى)/.test(q) && /(عملت|كسبت|مبيعات|دخل|ربح|كام)/.test(q)){
      var d = new Date(today() + "T00:00:00");
      d.setDate(1); d.setMonth(d.getMonth() - 1);
      var from = ymd(d);
      var d2 = new Date(from + "T00:00:00"); d2.setMonth(d2.getMonth() + 1); d2.setDate(0);
      var to = ymd(d2);
      var tP = totalsFor(from, to, "الشهر اللي فات");
      if(tP) return "الشهر اللي فات: مبيعات " + money(tP.sales) + "، اتحصّل " + money(tP.paid) + "، مصاريف " + money(tP.expTotal) + "، الربح " + money(tP.profit) + ".";
    }

    /* امسح ملاحظة عميل */
    var delNote = q.match(/(?:امسح|احذف|أحذف|شيل)\s*(?:ال)?ملاحظ(?:ة|ه)\s*(?:ال)?([\u0600-\u06FF]{2,15})?/);
    if(delNote){
      var cN = delNote[1] ? findCust(delNote[1]) : null;
      if(cN && String(cN.notes || "").trim()){
        cN.notes = "";
        try{ if(typeof persist === "function") persist(); if(typeof render === "function") render(); }catch(e){}
        return "مسحت ملاحظات " + cN.name + ".";
      }
      if(cN) return cN.name + " مفيهوش ملاحظات أصلاً.";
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

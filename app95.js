/* app95: كسبت من عميل معيّن، تكلفة المزوّدين، خصم لكل العملاء، هامش كل عميل،
   نسبة زيادة على عميل واحد، مهام النهاردة، أسوأ شهر، مين بيدفع في الوقت،
   وتجديد شهر لعميل.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app95) return;
  window.__app95 = 1;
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
  function billedOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += (+x.price||0); });
    salesOf(c).forEach(function(x){ t += (+x.amount||0); });
    return t;
  }
  function costOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += (+x.cost||0); });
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

    /* ١) كسبت من عميل معيّن */
    var fromC = q.match(/(?:كسبت|ربحت|طلعلي|طلع لي|مكسبي)\s*(?:من|منه)\s*([\u0600-\u06FF]{2,15})/);
    if(fromC && !platKey(q)){
      var cW = findCust(q);
      if(cW){
        var billW = billedOf(cW), costW = costOf(cW);
        return "من " + cW.name + ":\n" +
          "• إجمالي اللي اتحسب عليه: " + money(billW) + ".\n" +
          "• تكلفتك عليه: " + money(costW) + ".\n" +
          "• مكسبك منه: " + money(billW - costW) + ".\n" +
          (owedOf(cW) > 0 ? "• لسه عليه " + money(owedOf(cW)) + " — المكسب ده يتحقق لما يدفع." : "• ودافع كل حاجة ✅");
      }
    }

    /* ٢) تكلفة المزوّدين */
    if(/(دفعته|دفعت|بيدفع|تكلفه|تكلفة)\s*(للمزودين|للمزود|للموردين|للموزع)/.test(q) || /(تكلفة المزودين|تكلفة المزوّدين)/.test(q)){
      var subCost = 0, accCost = 0;
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") subCost += (+x.cost||0); });
      (state.accounts || []).forEach(function(a){ if(String(a.status||"active") !== "archived") accCost += (+a.renewalCost||0); });
      return "اللي بتدفعه للمزوّدين في الشهر:\n" +
        "• تكلفة الاشتراكات: " + money(subCost) + ".\n" +
        "• تجديد الحسابات: " + money(accCost) + ".\n" +
        "• الإجمالي: " + money(subCost + accCost) + " في الشهر (" + money((subCost + accCost) * 12) + " في السنة).";
    }

    /* ٣) خصم نسبة لكل العملاء */
    var discAll = q.match(/(?:خصم|تخفيض)\s*(\d{1,3})\s*(?:[%\u066a]|في الماي[هة]|بالماي[هة])/);
    if(discAll && /(كل|جميع)\s*(العملاء|العملا)/.test(q)){
      var pctD = parseInt(discAll[1],10);
      if(pctD > 0 && pctD < 100){
        var lostD = 0, cntD = 0;
        (state.subscriptions || []).forEach(function(x){
          if(String(x.status||"") === "cancelled") return;
          lostD += Math.round((+x.price||0) * pctD / 100);
          cntD++;
        });
        return "لو عملت خصم " + pctD + "% على كل العملاء:\n" +
          "• الخسارة " + money(lostD) + " في الشهر (" + money(lostD * 12) + " في السنة) على " + cntD + " اشتراك.\n" +
          "• دخلك الشهري ينزل من " + money((function(){ var t=0; (state.subscriptions||[]).forEach(function(x){ if(String(x.status||"")!=="cancelled") t+=(+x.price||0); }); return t; })()) + " لـ " +
          money((function(){ var t=0; (state.subscriptions||[]).forEach(function(x){ if(String(x.status||"")!=="cancelled") t+=Math.round((+x.price||0)*(100-pctD)/100); }); return t; })()) + ".";
      }
    }

    /* ٤) هامش كل عميل */
    if(/هامش\s*(كل|جميع)\s*عميل/.test(q) || /(هامش|مكسب)\s*كل\s*عميل/.test(q)){
      var rows = [];
      customers().forEach(function(c){
        var b = billedOf(c), co = costOf(c);
        if(b <= 0) return;
        rows.push(c.name + ": " + money(b - co) + " (من " + money(b) + " − تكلفة " + money(co) + ")");
      });
      if(rows.length) return "هامش كل عميل:\n• " + rows.join("\n• ");
      return "مفيش حركات مسجلة لسه عشان أحسب هامش كل عميل.";
    }

    /* ٥) زيادة نسبة على عميل واحد */
    var pctOne = q.match(/(?:رفعت|زودت|غليت)\s*(?:سعر)?\s*([\u0600-\u06FF]{2,20})?\s*(\d{1,3})\s*(?:[%\u066a]|في الماي[هة]|بالماي[هة])/);
    if(pctOne && /(علي|على)\s*[\u0600-\u06FF]{2,15}/.test(q) && findCust(q)){
      var cO = findCust(q);
      var pctO = parseInt(pctOne[2],10);
      var sO = subOf(cO)[0];
      if(sO && pctO > 0){
        var oldO = +sO.price||0, newO = Math.round(oldO * (100 + pctO) / 100);
        return "لو زوّدت " + pctO + "% على " + cO.name + " بس (" + platOf(sO) + "):\n" +
          "• السعر من " + money(oldO) + " لـ " + money(newO) + " (+" + money(newO - oldO) + ").\n" +
          "• على الاشتراك الجاي بس، والدخل السنوي يزيد " + money((newO - oldO) * 12) + " لو فضل معاك سنة.";
      }
    }

    /* ٦) مهام النهاردة */
    if(/(محتاج|لازم|عايز)\s*(?:اعمل|أعمل|اعمله|أعمله|اعمل ايه|أعمل إيه)/.test(q) && /(النهاردة|النهارده|اليوم)/.test(q) || /(مهام|تودو|todo)\s*(النهاردة|النهارده)/.test(q)){
      var tasks = [];
      var owedT = 0, owedN = 0;
      customers().forEach(function(c){ var o = owedOf(c); if(o > 0){ owedT += o; owedN++; } });
      if(owedT > 0) tasks.push("حصّل " + money(owedT) + " من " + owedN + " عميل (خالد ومحمود الأهم).");
      var ending = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var d = daysLeft(x.end);
        if(d < 0){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          ending.push((c ? c.name : "عميل") + " (" + platOf(x) + ")");
        }
      });
      if(ending.length) tasks.push("قرر في " + ending.join("، ") + ": تجديد ولا إيقاف.");
      (state.accounts || []).forEach(function(a){
        var d = daysLeft(a.end);
        if(d >= 0 && d <= 5) tasks.push("جهّز تجديد " + (a.name || "الحساب") + " — باقي " + d + " يوم.");
      });
      if(!tasks.length) tasks.push("مفيش حاجة مستعجلة النهاردة — راجع أرقامك وابعت عرض لعميل جديد.");
      return "مهام النهاردة:\n• " + tasks.join("\n• ");
    }

    /* ٧) أسوأ / أحسن شهر (بصيغة التطبيع) */
    if(/(اسوا|أسوأ|احسن|أحسن|احلي|أحلى|اوحش|أوحش)\s*شهر/.test(q)){
      var byM = {};
      (state.sales || []).forEach(function(x){
        var m = String(x.date||"").slice(0,7);
        if(m) byM[m] = (byM[m] || 0) + (+x.amount||0);
      });
      var ks = Object.keys(byM);
      if(ks.length){
        ks.sort(function(a,b){ return byM[b] - byM[a]; });
        var wantBest = /(احسن|أحسن|احلي|أحلى)/.test(q);
        var k = wantBest ? ks[0] : ks[ks.length-1];
        return (wantBest ? "أحسن شهر: " : "أضعف شهر: ") + monthName(k) + " بمبيعات " + money(byM[k]) + "." +
          (ks.length > 1 ? "\n(المقارنة بين " + ks.length + " شهور مسجلة)" : "");
      }
    }

    /* ٨) مين بيدفع في الوقت */
    if(/(بيدفع|بيدفعوا)\s*(في الوقت|على الوقت|في معاده|بمنتظم)/.test(q) || /(منتظم|ملتزم)\s*(في الدفع|بيدفع)/.test(q)){
      var full = [], late = [];
      customers().forEach(function(c){
        var b = billedOf(c);
        if(b <= 0) return;
        if(owedOf(c) <= 0) full.push(c.name);
        else late.push(c.name + " (" + money(owedOf(c)) + " عليه)");
      });
      return "بيدفعوا كل حاجة في وقتها: " + (full.length ? full.join("، ") : "مفيش") + ".\n" +
        "لسه عليهم: " + (late.length ? late.join("، ") : "مفيش") + ".";
    }

    /* ٩) جدد لعميل شهر */
    var renewM = q.match(/(?:جدد|جددل|أجدد|اجدد)\s*(?:لي|ل)?\s*([\u0600-\u06FF]{2,15})\s*(?:شهر|شهرين)/);
    if(renewM && findCust(q) && typeof aiEmitAction === "function"){
      var cR = findCust(q);
      var sR = subOf(cR)[0];
      if(sR){
        var base = new Date((sR.end && daysLeft(sR.end) >= 0 ? sR.end : today()) + "T00:00:00");
        base.setMonth(base.getMonth() + 1);
        var newEnd = base.toISOString().slice(0,10);
        try{ aiEmitAction({ type:"edit_subscription", customer:cR.name, platform:platOf(sR), end:newEnd }); }catch(e){}
        return "تجديد " + cR.name + " — " + platOf(sR) + ":\n" +
          "• نهاية الاشتراك من " + fmtD(sR.end) + " لـ " + fmtD(newEnd) + ".\n" +
          "• السعر الحالي " + money(+sR.price||0) + " — عدّله في البطاقة لو غيّرته.\n" +
          "أكّد البطاقة وأنا أجدده.";
      }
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

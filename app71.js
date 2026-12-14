/* app71: أسئلة يومية عادية — تجديد شهرين، تأثير تغيير سعر، قايمة عملاء بأرقامهم،
   حذف آخر بيع، نص الدفعة، أكثر منصة مطلوبة، متابعة، مصروف وسط كلام، والمتأخرات.
   بيتحمّل بعد app70 ويلف sendChat. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app71) return;
  window.__app71 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){
    try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }
    catch(e){ return String(t||""); }
  }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  var aliases = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function aliasFor(w){
    var ww = norm(w || "").replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
    if(!ww) return null;
    if(aliases[ww]) return aliases[ww];
    var hit = null;
    Object.keys(aliases).forEach(function(k){ if(!hit && (k.indexOf(ww) === 0 || ww.indexOf(k) === 0)) hit = aliases[k]; });
    return hit;
  }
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

    /* تجديد لشهور معينة: «خالد عايز يجدد شهرين احسبله» */
    var renM = q.match(/([\u0600-\u06FF]{2,15})\s*(?:عايز|عاوز|محتاج|هو)?\s*(?:يجدد|أجدد|اجدد|جدد|يجددله)\s*(\d{1,2}|شهرين|شهر|تلات شهور|٣ شهور)?/);
    if(renM && /(احسب|كام|يبقي|هيبقي|هيبقى|عايز يجدد|هيجدد)/.test(q)){
      var cRen = findCust(renM[1]);
      if(cRen){
        var months = 1;
        if(/شهرين/.test(q)) months = 2;
        else {
          var nm = q.match(/(\d{1,2})\s*(?:شهور|شهر)/);
          if(nm) months = parseInt(nm[1], 10);
        }
        var subRen = (state.subscriptions || []).filter(function(x){ return x.customerId === cRen.id && String(x.status||"") !== "cancelled"; })[0];
        var monthly = subRen ? (+subRen.price||0) : billed(cRen);
        var costM = subRen ? (+subRen.cost||0) : 0;
        return "تجديد " + cRen.name + " لمدة " + months + " " + (months === 1 ? "شهر" : "شهور") + ":\n" +
          "• المطلوب منه: " + money(monthly * months) + "\n" +
          "• تكلفتك: " + money(costM * months) + "\n" +
          "• مكسبك: " + money((monthly - costM) * months) +
          (subRen ? "\n• اشتراكه الحالي بينتهي " + fmtD(subRen.end) : "");
      }
    }

    /* تغيير سعر منصة: مين هيتأثر */
    var chgPrice = q.match(/(?:لو\s*)?(?:غيرت|خليت|رفعت)\s*(?:سعر)?\s*([\u0600-\u06FF\w]{2,20})\s*(?:ل|الي|إلى|بـ)?\s*(\d{2,6})/);
    if(chgPrice && /(مين|هيوافق|هيتأثر|هيزعل|كام)/.test(q)){
      var keyC = aliasFor(chgPrice[1]) || norm(chgPrice[1]).replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
      var newPrice = parseInt(chgPrice[2], 10);
      var affected = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(platOf(x).toLowerCase().indexOf(keyC) < 0) return;
        var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
        affected.push({ n:(cc && cc.name) || "عميل", old:(+x.price||0), paid:(+x.paid||0) });
      });
      if(affected.length){
        return "لو سعر " + chgPrice[1] + " بقى " + money(newPrice) + " (" + affected.length + " عميل):\n" +
          affected.map(function(x){
            return "• " + x.n + ": من " + money(x.old) + " لـ " + money(newPrice) + " (" + (newPrice >= x.old ? "+" : "") + money(newPrice - x.old) + ")" +
              (x.paid > 0 ? " — دفع " + money(x.paid) + " بالفعل" : "");
          }).join("\n") + "\nأسهل واحد هيوافق: اللي دافع أكتر، وأصعب واحد: اللي لسه مدفعش.";
      }
      return "مفيش عميل شغال على " + chgPrice[1] + " دلوقتي، فالسعر الجديد مش بيأثر على حد.";
    }

    /* قايمة عملاء بأرقامهم */
    if(/(قايم|قائم|ليست)[هة]?\s*(عملاء|العملا|بأرقام|بالارقام|بالأرقام)|(ارقام|أرقام)\s*(العملاء|العملا)|كل\s*عميل\s*(?:و|ب)?(?:رقمه|رقمها|ارقامه|أرقامه)/.test(q)){
      var cs = customers();
      if(!cs.length) return "مفيش عملاء مسجلين لسه.";
      return "عملاءك (" + cs.length + "):\n" + cs.map(function(c){
        return "• " + c.name + (c.phone ? " — " + c.phone : " — من غير رقم") + (owedOf(c) > 0 ? " — فاضل " + money(owedOf(c)) : " — دافع ✅");
      }).join("\n");
    }

    /* حذف آخر بيع */
    if(/(?:امسح|احذف|أحذف|شيل)\s*(?:اخر|آخر)\s*(?:بيع|عملي[هة])/.test(q) && typeof aiEmitAction === "function"){
      try{ aiEmitAction({ type:"delete_sale", latest:true }); }catch(e){}
      return "بطاقة حذف آخر بيع جاهزة فوق — أكّدها وأنا أشيله.";
    }

    /* دفع شهرين قدام */
    var aheadM = q.match(/([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(شهرين|(\d{1,2})\s*(?:شهور|شهر))\s*(?:قدام|مقدم|مقدما|مقدماً)?/);
    if(aheadM && /(قدام|مقدم|مقدماً|مقدما)/.test(q)){
      var cAh = findCust(aheadM[1]);
      if(cAh){
        var mAh = /شهرين/.test(aheadM[2]) ? 2 : (parseInt(aheadM[3], 10) || 1);
        var subAh = (state.subscriptions || []).filter(function(x){ return x.customerId === cAh.id && String(x.status||"") !== "cancelled"; })[0];
        var monAh = subAh ? (+subAh.price||0) : 0;
        if(monAh > 0){
          return "لو " + cAh.name + " دفع " + mAh + " " + (mAh === 2 ? "شهرين" : "شهور") + " قدام: " + money(monAh * mAh) +
            " (" + money(monAh) + " في الشهر).\nده يغطي لحد " + fmtD((function(){
              var d = new Date(today() + "T00:00:00"); d.setMonth(d.getMonth() + mAh); return ymd(d);
            })()) + "، وبعد كده يبقى عليه " + money(monAh) + " للشهر اللي بعده.";
        }
      }
    }
    /* نص اللي عليه */
    var halfOwed = q.match(/(?:لو\s*)?([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(?:نص|نصف)/);
    if(halfOwed){
      var cHalf = findCust(halfOwed[1]);
      if(cHalf){
        var owH = owedOf(cHalf);
        return "لو " + cHalf.name + " دفع النص (" + money(Math.round(owH / 2)) + "): يبقى فاضل " + money(owH - Math.round(owH / 2)) + " من " + money(owH) + ".";
      }
    }

    /* أكتر منصة بيطلبها الناس */
    if(/(اكتر|أكتر|اشهر|أشهر)\s*(منص[هة]|باق[هة])\s*(بيطلب|مطلوب|الناس)/.test(q) || /(اكتر|أكتر)\s*منص[هة]/.test(q)){
      var cntPlat = {};
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var k = platOf(x); cntPlat[k] = (cntPlat[k] || 0) + 1;
      });
      var keysP = Object.keys(cntPlat).sort(function(a,b){ return cntPlat[b] - cntPlat[a]; });
      if(!keysP.length) return "مفيش اشتراكات مسجلة لسه، فمش عارف الأكثر طلباً.";
      return "أكتر منصة مطلوبة عندك: " + keysP[0] + " (" + cntPlat[keysP[0]] + " عميل).\n" +
        keysP.map(function(k){ return "• " + k + ": " + cntPlat[k]; }).join("\n");
    }

    /* متابعة عميل بكره */
    var folM = q.match(/(?:فكرني|نبهني|افتكرني)\s*(?:اني|إني)?\s*(?:اتابع|أتابع|اكلم|أكلم)\s*([\u0600-\u06FF]{2,15})/);
    if(!folM) folM = q.match(/(?:اتابع|أتابع|اكلم|أكلم)\s*([\u0600-\u06FF]{2,15})/);
    if(folM && /(بكره|بكرة|فكرني|نبهني|متابع[هة])/.test(q)){
      var cFol = findCust(folM[1]);
      if(cFol){
        var noteFol = "متابعة بكره — اتكلمت معاه " + fmtD(today());
        cFol.notes = (String(cFol.notes || "") ? String(cFol.notes || "") + " | " : "") + noteFol;
        try{ if(typeof persist === "function") persist(); if(typeof render === "function") render(); }catch(e){}
        return "سجلت متابعة على " + cFol.name + ". " + (owedOf(cFol) > 0 ? "وعليه " + money(owedOf(cFol)) + "." : "ومش عليه باقي.");
      }
    }

    /* كام واحد دفع المتأخرات */
    if(/(كام|مين)\s*(واحد|عميل)?\s*(دفع|سدد)\s*(المتأخرات|المتاخرات|كل حاج[هة]|اللي عليه)/.test(q)){
      var settled = customers().filter(function(c){ return billed(c) > 0 && owedOf(c) === 0; });
      if(!settled.length) return "مفيش حد سدد كل حاجة لسه.";
      return "سددوا كل حاجة (" + settled.length + "):\n" + settled.map(function(c){ return "• " + c.name + " — " + money(paidOf(c)); }).join("\n");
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

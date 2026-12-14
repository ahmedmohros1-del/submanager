/* app79: تجديد لشهور بسعرها، عدد اللي دافع كل حاجة، وعدد العملاء لو وقفت
   الاشتراكات. بيتحمّل قبل app77 عشان يبقى جوه مسار الجهاز. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app79) return;
  window.__app79 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function fmtD(d){ try{ return (typeof fmtDate === "function") ? fmtDate(d) : d; }catch(e){ return d; } }
  function subOf(c){ return (state.subscriptions || []).filter(function(x){ return x.customerId === c.id && String(x.status||"") !== "cancelled"; }); }
  function platOf(x){ var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0]; return (p && p.name) || x.platformName || ""; }
  function owedOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += Math.max(0, (+x.price||0) - (+x.paid||0)); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
    return t;
  }
  function billedOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += (+x.price||0); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.amount||0); });
    return t;
  }
  function paidOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += (+x.paid||0); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.paid||0); });
    return t;
  }
  function answer(text){
    var q = norm(text).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) تجديد لشهور بسعره: «سارة اشتراكها خلص، عايز أجدده شهرين بكام» */
    if(/(اجدد|أجدد|جدد|هجدد)\w*/.test(q) && /(شهرين|(\d{1,2})\s*(?:شهور|شهر)|سنه|سنة)/.test(q) && /(بكام|كام|قد ايه)/.test(q)){
      var cR = null;
      customers().forEach(function(c){ if(!cR && q.indexOf(norm(c.name)) >= 0) cR = c; });
      var monthsR = /شهرين/.test(q) ? 2 : (/سنه|سنة/.test(q) ? 12 : (q.match(/(\d{1,2})\s*(?:شهور|شهر)/) ? parseInt(q.match(/(\d{1,2})\s*(?:شهور|شهر)/)[1],10) : 1));
      if(cR){
        var subR = subOf(cR)[0];
        var priceR = subR ? (+subR.price||0) : 0;
        if(priceR > 0){
          return "تجديد " + cR.name + " لمدة " + monthsR + " " + (monthsR === 2 ? "شهرين" : "شهور") + ":\n" +
            "• السعر: " + money(priceR) + " في الشهر × " + monthsR + " = " + money(priceR * monthsR) + "\n" +
            "• عليه دلوقتي: " + money(owedOf(cR)) + "\n" +
            (subR ? "• اشتراكه الحالي بينتهي " + fmtD(subR.end) + "\n" : "") +
            "لو موافق اكتب «جدد ل" + cR.name + " " + monthsR + " شهور» وأنا أعملك بطاقة التجديد.";
        }
      }
    }

    /* ٢) عدد اللي دافع كل حاجة */
    if(/(كام|عدد)\s*(واحد|عميل|ناس|حد)?\s*(دافع|سدد|مسدد)\s*(كل حاج[هة]|كل اللي عليه|اللي عليه)/.test(q)){
      var settled = customers().filter(function(c){ return billedOf(c) > 0 && owedOf(c) === 0; });
      var partly = customers().filter(function(c){ return billedOf(c) > 0 && owedOf(c) > 0; });
      return "دافع كل حاجة: " + settled.length + (settled.length ? " (" + settled.map(function(c){ return c.name; }).join("، ") + ")" : "") + ".\n" +
        "لسه عليهم باقي: " + partly.length + (partly.length ? " (" + partly.map(function(c){ return c.name + " " + money(owedOf(c)); }).join("، ") + ")" : "") + ".";
    }

    /* ٣) لو وقفت الاشتراكات: العملاء بيفضلوا */
    if(/(لو|اذا|إذا)\s*وقفت\s*(الاشتراكات|كل الاشتراكات|الشغل)/.test(q) && /(كام عميل|العملاء|هيبقى عندي)/.test(q)){
      return "لو وقفت الاشتراكات: العملاء بيفضلوا في السجل (" + customers().length + " عميل)، " +
        "اللي بيتوقف هو الاشتراكات نفسها مش الناس.\n" +
        "ولو حبيت تحتفظ بيهم: اكتب ملاحظة على كل واحد إن الخدمة موقوفة، وأول ما ترجع كلمه.";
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

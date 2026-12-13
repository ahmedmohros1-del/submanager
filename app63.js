/* صياغات يومية كانت بتتوه: «امتى آخر مرة سجلت بيع»، «الاشتراك اللي خلص
   أجدد ولا لأ»، «أسعار الباقات»، «حسن دفع كام»، ومتابعة «امتى هيخلص»
   بعد الكلام عن حساب رئيسي. كلها بتتجاوب من البيانات نفسها، ومفيش أي
   كتابة هنا. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app63) return;
  window.__app63 = 1;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;
  function norm(t){ return (typeof normalizeChatText === "function") ? normalizeChatText(t) : String(t || ""); }
  function say(text){
    chatMessages.push({ who:"bot", text:text, source:"local" });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function lastBotText(){
    for(var i = chatMessages.length - 1; i >= 0; i--){
      var m = chatMessages[i];
      if(m && m.who === "bot" && !m.thinking && m.text) return String(m.text);
    }
    return "";
  }
  function answer(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q || typeof state === "undefined" || !state) return "";

    /* ١) آخر بيع: التاريخ والمبلغ من السجلات */
    if(!/(امسح|احذف|شيل|مسح|حذف|الغي|ألغي)/.test(q) &&
       (/(امتي|امتى|اخر|آخر)\s+(مره|مرة)?\s*(سجلت|سجل|مسجل)?\s*(بيع|بيعه|بيعة)/.test(q) ||
        /اخر بيعه|اخر بيع|اخر عمليه بيع/.test(q))){
      var sales = (typeof financeSalesRows === "function" ? financeSalesRows() : (state.sales || []))
        .filter(function(r){ return r && r.date; })
        .sort(function(a,b){ return a.date < b.date ? 1 : -1; });
      if(!sales.length) return "مفيش مبيعات مسجلة لسه.";
      var last = sales[0];
      return "آخر بيع مسجل يوم " + (typeof fmtDate === "function" ? fmtDate(last.date) : last.date) +
        " — " + (last.customer || "من غير اسم") + " — " + (last.service || "") +
        " — " + (typeof money === "function" ? money(last.amount) : last.amount) + ".";
    }

    /* ٢) الاشتراكات اللي خلصت ومتجددتش */
    if(/(خلص|خلصوا|منتهي|منتهيه)/.test(q) && /(اجدد|أجدد|جددت|متجددش|مجددش|ولا لا)/.test(q) &&
       !/(^|\s)(جدد|جددلي|جدد له|جدد لها|عايز اجدد لمحمود)(\s|$)/.test(q)){
      var t = (typeof todayStr === "function") ? todayStr() : "";
      var expired = (state.subscriptions || []).filter(function(s){
        return String(s.status || "") !== "cancelled" && s.end && s.end < t;
      }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
      if(!expired.length) return "مفيش اشتراكات خلصت ومتجددتش دلوقتي.";
      return "فيه " + expired.length + " اشتراك خلص ومتجددش:\n" + expired.slice(0, 10).map(function(s){
        var c = (state.customers || []).filter(function(x){ return x.id === s.customerId; })[0];
        var plat = (typeof subPlatformName === "function") ? subPlatformName(s) : (s.platformName || "");
        return "• " + (c ? c.name : "عميل") + " — " + plat + " — خلص " +
          (typeof fmtDate === "function" ? fmtDate(s.end) : s.end);
      }).join("\n");
    }

    /* ٣) أسعار الباقات */
    if(/(باقات|باقه|باقة)/.test(q) && /(سعر|اسعار|بكام|كام)/.test(q)){
      var lines = [];
      (state.platforms || []).forEach(function(p){
        (p.plans || []).forEach(function(pl){
          lines.push("• " + p.name + " — " + (pl.name || "باقة") + ": " +
            (typeof money === "function" ? money(pl.price) : pl.price) +
            (pl.cost ? " (تكلفتها " + (typeof money === "function" ? money(pl.cost) : pl.cost) + ")" : ""));
        });
      });
      if(!lines.length) return "مفيش باقات مسجلة لسه — ضيفها من الإعدادات.";
      return "أسعار الباقات عندك:\n" + lines.slice(0, 15).join("\n");
    }

    /* ٤) «فلان دفع كام» لعميل معروف: من بياناته حتى لو صفر */
    var dm = q.match(/^([^\s]{2,20})\s+دفع\s+(كام|قد ايه|قدايه|اد ايه)/);
    if(dm && typeof customerPaidAnswer === "function"){
      var cname = dm[1];
      var cust = (state.customers || []).filter(function(c){
        return norm(c.name) === norm(cname) || norm(c.name).indexOf(norm(cname)) === 0;
      })[0];
      if(cust) return customerPaidAnswer(cust);
      return "مفيش عميل عندي اسمه «" + cname + "». تحب أشوفلك قايمة العملاء؟";
    }

    /* ٥) متابعة ميعاد بعد الكلام عن حساب رئيسي */
    if(/(هيخلص|ينتهي|امتي|امتى|فاضل كام يوم)/.test(q) && q.split(" ").length <= 4){
      var prev = lastBotText();
      var am = prev.match(/حساب\s+([^()\n]{2,40})\s*\(([^)]+)\)/);
      if(am){
        var accName = norm(am[1]).trim();
        var acc = (state.accounts || []).filter(function(a){
          return norm(a.name) === accName || norm(a.name).indexOf(accName) >= 0;
        })[0];
        if(acc){
          var dd = "";
          try{ dd = (typeof daysText === "function") ? daysText(acc.end) : ""; }catch(e){}
          return acc.name + " هيخلص " + (typeof fmtDate === "function" ? fmtDate(acc.end) : acc.end) +
            (dd ? " (" + dd + ")" : "") + ".";
        }
      }
    }
    return "";
  }
  window.sendChat = function(text){
    try{
      var a = answer(text);
      if(a){ say(a); return; }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

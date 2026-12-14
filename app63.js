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

    /* ١ب) «كام بيع عملت النهاردة / الشهر» — عدد وإجمالي من سجلات البيع */
    if(/كام\s+(بيع|بيعه|بيعة|عمليه بيع|عمليات بيع)/.test(q) ||
       /كام\s*(مره|مرة|مرات)\s*(بيع|بعت|بيعت)/.test(q) ||
       /(عدد|اجمالي|إجمالي)\s*(ال)?(مبيعات|بيوع)/.test(q)){
      var tToday = (typeof todayStr === "function") ? todayStr() : "";
      var allRows = (typeof financeSalesRows === "function" ? financeSalesRows() : (state.sales || []))
        .filter(function(r){ return r && r.date; });
      var hasToday = /(النهارده|النهاردة|اليوم|دلوقتي)/.test(q);
      var hasMonth = /(الشهر|شهر|شهري)/.test(q);
      var byMonth = hasMonth && !hasToday;
      /* لو السؤال حدد منصة، نعدّ مبيعاتها هي بس */
      var platQ = "";
      try{ platQ = (typeof aiMatchService === "function") ? (aiMatchService(q) || "") : ""; }catch(e){}
      /* منصة من غير فترة = كل الفترة، مش النهاردة */
      var allTime = !!platQ && !hasMonth && !hasToday;
      var sel;
      if(allTime) sel = allRows;
      else if(byMonth) sel = allRows.filter(function(r){ return String(r.date).slice(0,7) === tToday.slice(0,7); });
      else sel = allRows.filter(function(r){ return r.date === tToday; });
      if(platQ){
        sel = sel.filter(function(r){
          return norm(r.service || "") === norm(platQ) || norm(r.service || "").indexOf(norm(platQ)) >= 0;
        });
      }
      var n = sel.length;
      var tot = sel.reduce(function(a, r){ return a + (typeof num === "function" ? num(r.amount) : (+r.amount||0)); }, 0);
      var pd = sel.reduce(function(a, r){ return a + (typeof num === "function" ? num(r.paid) : (+r.paid||0)); }, 0);
      var when = allTime ? "لحد دلوقتي" : (byMonth ? "الشهر ده" : "النهاردة");
      if(!n) return "مفيش أي بيع مسجل " + (platQ ? "على " + platQ + " " : "") + when + " (0).";
      var countTxt = n === 1 ? "بيع واحد" : (n === 2 ? "بيعين" : n + (n >= 3 && n <= 10 ? " مبيعات" : " بيع"));
      return (platQ ? "على " + platQ + " " : "") + when + " عملت " + countTxt + " بإجمالي " +
        (typeof money === "function" ? money(tot) : tot) + "، اتدفع منها " +
        (typeof money === "function" ? money(pd) : pd) + " والباقي " +
        (typeof money === "function" ? money(tot - pd) : (tot - pd)) + ".";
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
    /* «العميل أحمد دفع كام» / «أحمد محمد دفع كام» / «خالد دفع كام» */
    var qd = q.replace(/(اللي|اللى)\s+(اسمه|اسمها)\s+/g, " ").replace(/\s+/g, " ");
    var dm = qd.match(/^(?:العميل|العميله|الاستاذ|المهندس|مدام|مستر|المهندسه)?\s*([\u0600-\u06FF\w]{2,20}(?:\s+[\u0600-\u06FF\w]{2,20}){0,2})\s+دفع\s+(كام|قد ايه|قدايه|اد ايه)/);
    if(dm && typeof customerPaidAnswer === "function"){
      var cname = dm[1];
      var words = norm(cname).split(" ");
      var cust = null;
      for(var wi = words.length; wi >= 1 && !cust; wi--){
        var tryName = words.slice(0, wi).join(" ");
        cust = (state.customers || []).filter(function(c){
          return norm(c.name) === tryName || norm(c.name).indexOf(tryName) === 0;
        })[0];
      }
      cname = cust ? cust.name : cname;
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
    /* ٦) «ناقصلي كام من X» = باقي العميل */
    var dm2 = q.match(/(ناقصلي|ناقص|فاضل|باقي)\s+(كام|قد ايه|قدايه)\s+(من|علي|على)\s+([^\s]{2,20})/);
    if(dm2 && typeof customerDebtAnswer === "function"){
      var cn2 = dm2[4];
      var cu2 = (state.customers || []).filter(function(c){
        return norm(c.name) === norm(cn2) || norm(c.name).indexOf(norm(cn2)) === 0;
      })[0];
      if(cu2) return customerDebtAnswer(cu2);
    }

    /* ٧) «ولو دفع X» بعد جواب فيه باقي: نحسب الباقي الجديد */
    var wm = q.match(/ولو\s+(?:هو\s+)?دفع\s+(\d{1,6})/);
    if(wm){
      var prevT = lastBotText();
      var rm = prevT.match(/(?:فاضل|باقي)\s+عليه\s+([\d,]+(?:\.\d+)?)/) ||
               prevT.match(/عليه\s+([\d,]+(?:\.\d+)?)/);
      if(rm){
        var owedNow = parseFloat(String(rm[1]).replace(/,/g, ""));
        var paid = parseInt(wm[1], 10);
        if(isFinite(owedNow)){
          var after = Math.max(0, owedNow - paid);
          return "لو دفع " + (typeof money === "function" ? money(paid) : paid) + "، يبقى فاضل عليه " +
            (typeof money === "function" ? money(after) : after) +
            (after === 0 ? " — يعني خلص حسابه ✅" : "") + ".";
        }
      }
    }

    /* ٨) «بقاله قد إيه مشترك» */
    var sm = q.match(/^([^\s]{2,20})\s+بقاله\s+(قد ايه|قدايه|كام)\s+(مشترك|مشتركه|مشتركين)/);
    if(sm){
      var cu3 = (state.customers || []).filter(function(c){ return norm(c.name) === norm(sm[1]); })[0];
      if(cu3){
        var subs3 = (state.subscriptions || []).filter(function(x){
          return x.customerId === cu3.id && String(x.status || "") !== "cancelled";
        }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
        if(!subs3.length) return cu3.name + " معندوش اشتراكات مسجلة.";
        return subs3.map(function(x){
          var start = x.start || "";
          var days = "";
          try{
            if(start && typeof parseDate === "function"){
              days = Math.max(0, Math.round((parseDate(todayStr()) - parseDate(start)) / 86400000));
            }
          }catch(e){}
          return cu3.name + " مشترك في " + (typeof subPlatformName === "function" ? subPlatformName(x) : "") +
            (days !== "" ? " من " + days + " يوم" : "") + "، وهيخلص " +
            (typeof fmtDate === "function" ? fmtDate(x.end) : x.end) +
            " (" + (typeof daysText === "function" ? daysText(x.end) : "") + ").";
        }).join("\n");
      }
    }

    /* ٩) مصاريف النهاردة */
    if(/(مصروفي|مصاريفي|صرفت|مصاريف)\s*(النهارده|النهاردة)?\s*(كام|قد ايه|قدايه)/.test(q) &&
       /(النهارده|النهاردة)/.test(q)){
      var t2 = todayStr();
      var todayExp = (state.expenses || []).filter(function(e){ return e && e.date === t2; });
      var sum = todayExp.reduce(function(a,e){ return a + Number(e.amount || 0); }, 0);
      if(!todayExp.length) return "مفيش مصاريف مسجلة النهاردة (0 جنيه).";
      return "مصاريف النهاردة " + (typeof money === "function" ? money(sum) : sum) +
        " من " + todayExp.length + " مصروف: " +
        todayExp.slice(0, 5).map(function(e){ return (e.title || "مصروف"); }).join("، ") + ".";
    }

    /* ١٠) كلام عام عن النت/الشبكة: رد إنساني قصير */
    if(/(النت|الشبكه|الشبكة|الموبايل)\s*(عندي\s*)?(وحش|بطيء|ضعيف|قطيع)/.test(q))
      return "النت الوحش بيضيّع وقت الشغل. لو محتاج حاجة مني دلوقتي قولها وأنا أجهّزها، وتفتحها لما النت يرجع.";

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

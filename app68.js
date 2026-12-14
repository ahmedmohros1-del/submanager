/* أسئلة عن عميل بالوصف: «اللي مش دافع خالص»، «مين معندوش اشتراك»،
   «العميل اللي دفع ٣٠٠ مين»، «أغلى عميل عندي». آخر ملف بيلفّ sendChat. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app68) return;
  window.__app68 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){
    try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }
    catch(e){ return String(t||""); }
  }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function customers(){ return (typeof state !== "undefined" && state && state.customers) ? state.customers : []; }
  function owedOf(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){
      if(x.customerId === c.id && String(x.status||"") !== "cancelled")
        t += Math.max(0, (+x.price||0) - (+x.paid||0));
    });
    (state.sales || []).forEach(function(x){
      if(norm(x.customerName || "") === norm(c.name)) t += Math.max(0, (+x.amount||0) - (+x.paid||0));
    });
    return t;
  }
  function paidOf(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){
      if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.paid||0);
    });
    (state.sales || []).forEach(function(x){
      if(norm(x.customerName || "") === norm(c.name)) t += (+x.paid||0);
    });
    return t;
  }
  function finTotals(){
    try{
      var t = (typeof todayStr === "function") ? todayStr() : "";
      if(typeof financeTotals === "function")
        return { month: financeTotals({ from:t.slice(0,8)+"01", to:t, label:"الشهر" }), today:t };
    }catch(e){}
    return null;
  }
  function emit(act){ try{ if(typeof aiEmitAction === "function") aiEmitAction(act); }catch(e){} }
  function answer(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q) return "";
    /* ١) «لو ملت الأماكن الفاضية بعملاء بـ X» — توقّع دخل */
    if(/(مليت|ملت|ملات|املا|أملا|ملأ|املأ)/.test(q) && /(مكان|اماكن|أماكن|فاضي)/.test(q) && /\d/.test(q)){
      var price = parseInt((q.match(/(\d{2,6})(?!\d)/) || [])[0], 10);
      var free = 0;
      (state.accounts || []).forEach(function(a){
        var seats = +(a.seats||0);
        if(!seats) return;
        var used = (state.subscriptions || []).filter(function(x){
          return x.accountId === a.id && String(x.status||"") !== "cancelled";
        }).length;
        if(seats > used) free += (seats - used);
      });
      if(free && price){
        var f0 = finTotals();
        var cur = f0 && f0.month ? (+f0.month.sales||0) : 0;
        return "عندك " + free + " مكان فاضي. لو مليتهم بـ " + money(price) + " للواحد: دخل زيادة " +
          money(free * price) + " في الشهر، ويبقى إجمالي المبيعات " + money(cur + free*price) + " بدل " + money(cur) + ".";
      }
      return "مفيش أماكن فاضية مسجلة دلوقتي.";
    }

    /* ٢) «لو خالد دفع كل اللي عليه» — تحصيل متوقّع */
    if(/(لو)\s+\S+\s+دفع\s+(كل|اللي عليه)/.test(q) || (/دفع كل اللي عليه/.test(q))){
      var f1 = finTotals();
      if(f1 && f1.month){
        var paid1 = +f1.month.paid||0, owed1 = +f1.month.owed||0;
        return "لو اتحصّل كل اللي على العملاء: المتحصّل يبقى " + money(paid1 + owed1) +
          " بدل " + money(paid1) + "، ومفيش باقي على حد.";
      }
    }

    /* ٣) مقارنة المصاريف بالشهر اللي فات */
    if(/(المصاريف|مصاريفي|صرفت)/.test(q) && /(زادت|قلت|اكتر|أكتر|اقل|أقل|مقارنة|قارن|الشهر اللي فات|الشهر الماضي)/.test(q)){
      try{
        var t3 = (typeof todayStr === "function") ? todayStr() : "";
        var curFrom = t3.slice(0,8) + "01";
        var prevEnd = (typeof addDays === "function") ? addDays(curFrom, -1) : curFrom;
        var prevFrom = prevEnd.slice(0,8) + "01";
        if(typeof financeTotals === "function"){
          var fPrev = financeTotals({ from:prevFrom, to:prevEnd, label:"الشهر اللي فات" });
          var fCur = financeTotals({ from:curFrom, to:t3, label:"الشهر ده" });
          var d = (+fCur.expTotal||0) - (+fPrev.expTotal||0);
          return "المصاريف: " + money(fPrev.expTotal) + " الشهر اللي فات → " + money(fCur.expTotal) +
            " الشهر ده (" + (d >= 0 ? "زيادة " : "نقص ") + money(Math.abs(d)) + ").";
        }
      }catch(e){}
    }

    /* ٤) سؤال + أمر في رسالة واحدة: «كام مبيعاتي وكمان سجل مصروف ٧٠ نت» */
    var bothM = q.match(/(?:سجل|سجللي|ضيف|اضف)\s*(?:مصروف)?\s*(\d{1,6})\s*([\u0600-\u06FF]{2,20})?/);
    if(bothM && /(كام|قد ايه|قدايه)/.test(q)){
      var amt = parseInt(bothM[1], 10);
      var ttl = (bothM[2] || "مصروف").replace(/^(و|كمان)$/, "");
      var canon = "";
      try{ canon = (typeof aiMatchService === "function") ? aiMatchService(ttl) : ""; }catch(e){}
      emit({ type:"add_expense", title: canon || ttl || "مصروف", amount: amt });
      var f2 = finTotals();
      var salesTxt = "";
      if(f2 && f2.month) salesTxt = "مبيعات الشهر ده " + money(f2.month.sales) + "، اتحصل منها " + money(f2.month.paid) + ".";
      return (salesTxt ? salesTxt + "\n" : "") + "وجهزت مصروف «" + (canon || ttl || "مصروف") + "» " + money(amt) + " — أكد البطاقة.";
    }


    if(!/(مش دافع|مدفعش|لسه مدفع|مش دفع|معندوش اشتراك|مفيش عنده اشتراك|من غير اشتراك|مش مشترك|اغلي عميل|أغلى عميل|اعلي عميل|أعلى عميل|اكبر عميل|أكبر عميل|مين دفع|اللي دفع)/.test(q)) return "";
    if(/(ضيف|اضف|أضف|سجل|سجللي|منصه|منصة|سعر|بكام)/.test(q)) return "";
    var pm = q.match(/دفع\s*(\d{1,6})(?!\d)/);
    if(pm && /مين/.test(q)){
      var want = parseInt(pm[1], 10);
      var hits = customers().filter(function(c){ return Math.abs(paidOf(c) - want) < 1; });
      if(hits.length) return "اللي دفع " + money(want) + ": " + hits.map(function(c){ return c.name; }).join("، ") + ".";
      return "مفيش عميل دفع " + money(want) + " بالظبط.";
    }
    if(/(اغلي|أغلى|اعلي|أعلى|اكبر|أكبر)\s*عميل/.test(q)){
      var best = null;
      customers().forEach(function(c){
        var v = owedOf(c) + paidOf(c);
        if(!best || v > best.v) best = { c:c, v:v };
      });
      if(best) return "أغلى عميل عندك: " + best.c.name + " بإجمالي " + money(best.v) +
        "، وفاضل عليه " + money(owedOf(best.c)) + ".";
      return "مفيش عملاء لسه.";
    }
    if(/(معندوش اشتراك|مفيش عنده اشتراك|من غير اشتراك|مش مشترك)/.test(q)){
      var noSub = customers().filter(function(c){
        return !(state.subscriptions || []).some(function(x){
          return x.customerId === c.id && String(x.status||"") !== "cancelled";
        });
      });
      if(!noSub.length) return "كل العملاء عندهم اشتراكات ✅";
      return "من غير اشتراك (" + noSub.length + "):\n" + noSub.map(function(c){
        var ow = owedOf(c);
        return "• " + c.name + (ow > 0 ? " — عليه " + money(ow) + " من مبيعات" : "");
      }).join("\n");
    }
    if(/(مش دافع|مدفعش|لسه مدفع|مش دفع|مش دافعين)/.test(q)){
      var partial = [], nonePaid = [];
      customers().forEach(function(c){
        var ow = owedOf(c), pd = paidOf(c);
        if(ow <= 0) return;
        if(pd <= 0) nonePaid.push({ name:c.name, owed:ow });
        else partial.push({ name:c.name, owed:ow, paid:pd });
      });
      if(/خالص|تماما|ابدا/.test(q)){
        if(!nonePaid.length) return "مفيش حد مش دافع خالص — كل اللي عليهم فلوس دفعوا جزء.";
        return "مش دافع خالص (" + nonePaid.length + "):\n" +
          nonePaid.map(function(x){ return "• " + x.name + " — " + money(x.owed); }).join("\n");
      }
      var out = [];
      if(partial.length) out.push("دفعوا جزء (" + partial.length + "):\n" + partial.map(function(x){
        return "• " + x.name + " — فاضل " + money(x.owed) + " (دفع " + money(x.paid) + ")";
      }).join("\n"));
      if(nonePaid.length) out.push("مش دفعوا خالص (" + nonePaid.length + "):\n" + nonePaid.map(function(x){
        return "• " + x.name + " — " + money(x.owed);
      }).join("\n"));
      return out.length ? out.join("\n") : "مفيش حد عليه باقي ✅";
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

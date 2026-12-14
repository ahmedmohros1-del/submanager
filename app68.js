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
  function answer(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q) return "";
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

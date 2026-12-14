/* app103: إجمالي اللي لسه هيتحصل، أرخص عميل، زيادة سعر منصة بنداء عادي
   (من غير «مكسبي»)، وخصم بنسبة على عميل.
   بيتحمّل بعد app102 وقبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app103) return;
  window.__app103 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function today(){ try{ return (typeof todayStr === "function") ? todayStr() : new Date().toISOString().slice(0,10); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function platforms(){ return (state && state.platforms) ? state.platforms : []; }
  function platOf(x){ var p = platforms().filter(function(pp){ return pp.id === x.platformId; })[0]; return (p && p.name) || x.platformName || ""; }
  function planOf(p){ return (p && p.plans && p.plans[0]) ? p.plans[0] : null; }
  function subsOf(c){ return (state.subscriptions || []).filter(function(x){ return x.customerId === c.id && String(x.status||"") !== "cancelled"; }); }
  function salesOf(c){ return (state.sales || []).filter(function(x){ return norm(x.customerName||"") === norm(c.name); }); }
  function findCust(q){ var hit=null; customers().forEach(function(c){ var n=norm(c.name); if(!hit && n && q.indexOf(n)>=0) hit=c; }); return hit; }
  var aliases = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function aliasKey(w){
    var ww = norm(w||"").replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
    if(!ww) return null;
    if(aliases[ww]) return aliases[ww];
    var hit=null;
    Object.keys(aliases).forEach(function(k){ if(!hit && ww.indexOf(k)>=0) hit=aliases[k]; });
    return hit || ww.toLowerCase();
  }
  function findPlat(q){
    var ql = String(q).toLowerCase(), hit = null;
    platforms().forEach(function(p){ var n = norm(p.name).toLowerCase(); if(!hit && n && ql.indexOf(n) >= 0) hit = p; });
    if(hit) return hit;
    var toks = ql.split(/[^\u0600-\u06FFA-Za-z]+/).filter(Boolean);
    for(var i=0;i<toks.length && !hit;i++){
      var k = aliasKey(toks[i]);
      if(k) hit = platforms().filter(function(p){ var n=norm(p.name).toLowerCase(); return n.indexOf(k) >= 0 || k.indexOf(n) >= 0; })[0] || null;
    }
    return hit;
  }
  function activeSubs(){
    var t = today();
    return (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled" && String(x.end||"") >= t; });
  }
  function owedOf(c){
    var t = 0;
    subsOf(c).forEach(function(x){ t += Math.max(0, (+x.price||0) - (+x.paid||0)); });
    salesOf(c).forEach(function(x){ t += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
    return t;
  }
  function billedOf(c){
    var t = 0;
    subsOf(c).forEach(function(x){ t += (+x.price||0); });
    salesOf(c).forEach(function(x){ t += (+x.amount||0); });
    return t;
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) خصم بنسبة على عميل معيّن */
    var discM = q.match(/(?:خصم|تخفيض|نزل)\s*(?:بنسبه|بنسبة|بـ|ب)?\s*(\d{1,3})\s*(?:%|٪|في الميه|في المية|بالميه|بالمية)?/);
    if(discM && /(خصم|تخفيض)/.test(q) && !/(رفعت|زودت|غليت)/.test(q)){
      var cDis = findCust(q);
      var pct = parseInt(discM[1],10);
      if(cDis && pct > 0 && pct <= 100){
        var subsDis = subsOf(cDis);
        if(subsDis.length){
          var sD = subsDis[0];
          var priceD = +sD.price||0, costD = +sD.cost||0;
          var cutD = Math.round(priceD * pct / 100);
          var newD = priceD - cutD;
          var oldM = priceD - costD, newM = newD - costD;
          var line = "خصم " + pct + "% لـ" + cDis.name + " على " + platOf(sD) + ":\n" +
            "• السعر: " + money(priceD) + " ← " + money(newD) + " (خصم " + money(cutD) + ").\n" +
            "• هامشك: " + money(newM) + " بدل " + money(oldM) + " (يقل " + money(oldM - newM) + ").\n" +
            "• في السنة: " + money(newM * 12) + " بدل " + money(oldM * 12) + ".";
          if(newM <= 0) line += "\n⚠️ بالسعر ده مش بتكسب: تكلفتك " + money(costD) + ".";
          return line;
        }
        var owedD = owedOf(cDis);
        return cDis.name + " معندوش اشتراك مسجل أخصم منه" + (owedD > 0 ? " — بس عليه باقي " + money(owedD) + "." : ".");
      }
    }

    /* ٢) زيادة سعر منصة بنداء عادي (من غير «مكسبي») — أثر الزيادة على السعر والهامش */
    if(/(زود|زودت|ارفع|رفعت|غليت|عليت|هزود)\s*(?:سعر)?/.test(q) && !/(مكسب|هامش|اكسب|يزيد|هيزيد|الفرق|هكسب)/.test(q)){
      var pInc = findPlat(q);
      var numInc = q.match(/(\d{1,6})/);
      if(pInc && numInc){
        var plInc = planOf(pInc), valInc = parseInt(numInc[1],10);
        if(plInc && valInc > 0){
          var oldP2 = +plInc.price||0, cost2 = +plInc.cost||0;
          var absInc = /(زود|زودت|ارفع|رفعت|غليت|عليت|هزود)\s*(?:سعر)?\s*[^\d]{0,20}(لـ|ل|الي|إلي|إلى)\s*\d/.test(q);
          var newP2 = absInc ? valInc : oldP2 + valInc;
          var cnt2 = activeSubs().filter(function(x){ return norm(platOf(x)).toLowerCase() === norm(pInc.name).toLowerCase(); }).length;
          var oldM2 = Math.max(0, oldP2 - cost2), newM2 = Math.max(0, newP2 - cost2);
          return "سعر " + pInc.name + (absInc ? " يبقى " + money(newP2) : " يزيد " + money(newP2 - oldP2) + " ويبقى " + money(newP2)) + ":\n" +
            "• الهامش للعميل: " + money(newM2) + " بدل " + money(oldM2) + " (" + (newM2 >= oldM2 ? "+" : "") + money(newM2 - oldM2) + ").\n" +
            "• عندك " + cnt2 + " عميل شغال على المنصة، فالمكسب الشهري " + money(newM2 * cnt2) + " بدل " + money(oldM2 * cnt2) + ".\n" +
            "• في السنة: " + money(newM2 * cnt2 * 12) + " بدل " + money(oldM2 * cnt2 * 12) + "." +
            (absInc ? "" : "\n(حسبتها زيادة على السعر الحالي — لو قصدك سعر جديد خالص قولي «السعر يبقى كذا».)");
        }
      }
    }

    /* ٣) إجمالي اللي لسه هيتحصل */
    if(/(هيتحصل|هيتحصل|هيتحصّل|تحصيل|هيتبقي|هيتبقى)/.test(q) && /(اجمالي|كام|كل|لسه|فاضل|باقي)/.test(q) &&
       !findCust(q) && !findPlat(q) && !/(مين|عميل معين|حد معين)/.test(q)){
      var rowsO = customers().map(function(c){ return { name:c.name, owed:owedOf(c) }; }).filter(function(r){ return r.owed > 0; }).sort(function(a,b){ return b.owed - a.owed; });
      var totO = rowsO.reduce(function(a,r){ return a + r.owed; }, 0);
      if(!totO) return "مفيش أي مبلغ لسه على العملاء — كله محصّل ✅";
      return "لسه هيتحصل " + money(totO) + " من " + rowsO.length + " عميل:\n" +
        rowsO.map(function(r){ return "• " + r.name + " — " + money(r.owed); }).join("\n");
    }

    /* ٤) أرخص عميل */
    if(/(ارخص|اقل)\s*(عميل|واحد|حد)/.test(q) && !findPlat(q)){
      var rowsC = customers().map(function(c){ return { c:c, billed:billedOf(c) }; }).filter(function(r){ return r.billed > 0; }).sort(function(a,b){ return a.billed - b.billed; });
      if(rowsC.length){
        var cheap = rowsC[0];
        var cheapSub = subsOf(cheap.c)[0];
        var extra = "";
        if(cheapSub){
          var mMargin = (+cheapSub.price||0) - (+cheapSub.cost||0);
          extra = " — " + platOf(cheapSub) + " بـ " + money(+cheapSub.price||0) + " (هامشك " + money(mMargin) + ")";
        }
        return "أرخص عميل عندك: " + cheap.c.name + extra + ".\n" +
          "إجمالي اللي اتحسب عليه: " + money(cheap.billed) + ".\n" +
          (rowsC.length > 1 ? "وبعده: " + rowsC.slice(1,3).map(function(r){ return r.c.name + " " + money(r.billed); }).join("، ") + "." : "");
      }
      return "مفيش عملاء عليهم مبالغ مسجلة عشان أقول مين الأرخص.";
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

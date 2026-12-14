/* app106: تحويل عميل من منصة لمنصة، تحصيل عميل معيّن، أفضل عميل لو حد مشي،
   وحركة النهاردة (إيه اللي فاتني).
   بيتحمّل بعد app105 وقبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app106) return;
  window.__app106 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function today(){ try{ return (typeof todayStr === "function") ? todayStr() : new Date().toISOString().slice(0,10); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function fmtD(d){ try{ return (typeof fmtDate === "function") ? fmtDate(d) : String(d||"").slice(0,10); }catch(e){ return String(d||"").slice(0,10); } }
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
  function allPlatsIn(q){
    var ql = String(q).toLowerCase(), found = [];
    platforms().forEach(function(p){
      var n = norm(p.name).toLowerCase();
      if(n && ql.indexOf(n) >= 0 && found.indexOf(p) < 0) found.push(p);
    });
    if(found.length) return found;
    var toks = ql.split(/[^\u0600-\u06FFA-Za-z]+/).filter(Boolean);
    toks.forEach(function(t){
      var k = aliasKey(t);
      if(!k) return;
      platforms().forEach(function(p){
        var n = norm(p.name).toLowerCase();
        if((n.indexOf(k) >= 0 || k.indexOf(n) >= 0) && found.indexOf(p) < 0) found.push(p);
      });
    });
    return found;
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
  function paidOf(c){
    var t = 0;
    subsOf(c).forEach(function(x){ t += (+x.paid||0); });
    salesOf(c).forEach(function(x){ t += (+x.paid||0); });
    return t;
  }
  function activeSubsOn(plName){
    var t = today();
    return (state.subscriptions || []).filter(function(x){
      return String(x.status||"") !== "cancelled" && String(x.end||"") >= t &&
        norm(platOf(x)).toLowerCase() === norm(plName).toLowerCase();
    });
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) تحويل عميل من منصة لمنصة */
    if(/(حول|هحول|نقل|هنقل|احول|أحول)/.test(q)){
      var cSw = findCust(q);
      var plsSw = allPlatsIn(q);
      if(cSw && plsSw.length >= 2){
        var fromPl = plsSw[0], toPl = plsSw[1];
        var fromPlan = planOf(fromPl), toPlan = planOf(toPl);
        if(fromPlan && toPlan){
          var mFrom = (+fromPlan.price||0) - (+fromPlan.cost||0);
          var mTo = (+toPlan.price||0) - (+toPlan.cost||0);
          var diff = mTo - mFrom;
          var owedSw = owedOf(cSw);
          return "لو حولت " + cSw.name + " من " + fromPl.name + " لـ " + toPl.name + ":\n" +
            "• " + fromPl.name + ": سعر " + money(+fromPlan.price||0) + "، تكلفة " + money(+fromPlan.cost||0) + "، هامش " + money(mFrom) + ".\n" +
            "• " + toPl.name + ": سعر " + money(+toPlan.price||0) + "، تكلفة " + money(+toPlan.cost||0) + "، هامش " + money(mTo) + ".\n" +
            "• الهامش " + (diff >= 0 ? "يزيد " : "يقل ") + money(Math.abs(diff)) + " في الشهر (" + (diff >= 0 ? "+" : "-") + money(Math.abs(diff) * 12) + " في السنة)." +
            (owedSw > 0 ? "\n• عليه دلوقتي " + money(owedSw) + " — تتسوّى قبل التحويل." : "");
        }
      }
    }

    /* ٢) تحصيل عميل معيّن */
    var fromM = q.match(/(?:من|لـ|ل)\s*([\u0600-\u06FF]{2,20})/);
    if(/(حصل|حصّل|اتحصل|محصل|دفع)/.test(q) && /(كام|قد ايه|قدايه)/.test(q) && fromM){
      var cCol = findCust(q);
      if(cCol && !/(الشهر|شهر|النهاردة|النهارده|السنة|كل)/.test(q) && !/(لو|اذا|إذا)/.test(q) && !/\d{2,6}/.test(q)){
        var paidC = paidOf(cCol), billedC = billedOf(cCol), owedC = owedOf(cCol);
        if(billedC > 0){
          var linesCol = [];
          subsOf(cCol).forEach(function(s){ if((+s.paid||0) > 0) linesCol.push(platOf(s) + " " + money(+s.paid||0)); });
          salesOf(cCol).forEach(function(x){ if((+x.paid||0) > 0) linesCol.push((x.service||"بيع") + " " + money(+x.paid||0) + " (" + fmtD(x.date) + ")"); });
          return cCol.name + ": اتحصل منه " + money(paidC) + " من إجمالي " + money(billedC) +
            (owedC > 0 ? "، وفاضل عليه " + money(owedC) : "، ومفيش عليه باقي ✅") + "." +
            (linesCol.length ? "\n• " + linesCol.join("\n• ") : "");
        }
        return cCol.name + " معندوش أي حركة مسجلة، فمفيش تحصيل يتقال.";
      }
    }

    /* ٣) أفضل عميل لو حد معيّن مشي */
    var stopM = q.match(/(?:لو|اذا|إذا)\s*([\u0600-\u06FF]{2,20})\s*(?:وقف|مشي|مشى|ساب|انسحب)/);
    if(stopM && /(احسن|افضل|أفضل|أحسن)\s*(عميل|واحد)/.test(q)){
      var cOut = findCust(q);
      if(cOut){
        var rowsNo = customers().filter(function(c){ return c.id !== cOut.id; })
          .map(function(c){ return { c:c, billed:billedOf(c), paid:paidOf(c) }; })
          .filter(function(r){ return r.billed > 0; })
          .sort(function(a,b){ return (b.billed - a.billed) || (b.paid - a.paid); });
        if(rowsNo.length){
          var bestNo = rowsNo[0];
          return "لو " + cOut.name + " وقف: أفضل عميل يبقى " + bestNo.c.name + " — محسوب عليه " + money(bestNo.billed) +
            " (دفع " + money(bestNo.paid) + ")." +
            (rowsNo.length > 1 ? "\nوبعده: " + rowsNo.slice(1,3).map(function(r){ return r.c.name + " " + money(r.billed); }).join("، ") + "." : "");
        }
        return "لو " + cOut.name + " وقف، مفيش عميل تاني عليه مبالغ مسجلة.";
      }
    }

    /* ٤) مين دفع أكتر / أقل الشهر ده — كانت القاعدة بترد بالأقل لما تسأل عن الأكتر */
    if(/(مين|اكتر|أكتر|اقل|أقل)\s*(واحد\s*)?(دفع|سدد|حصل)/.test(q) && /(الشهر|شهر)/.test(q)){
      var mkP = today().slice(0,7), byP = {}, totP = 0;
      (state.sales || []).forEach(function(x){
        if(String(x.date||"").slice(0,7) !== mkP) return;
        var pd = +x.paid||0;
        if(pd <= 0) return;
        byP[x.customerName] = (byP[x.customerName] || 0) + pd;
        totP += pd;
      });
      var namesP = Object.keys(byP);
      if(namesP.length){
        namesP.sort(function(a,b){ return byP[b] - byP[a]; });
        var wantMin = /(اقل|أقل)/.test(q) && !/(اكتر|أكتر)/.test(q);
        var pickName = wantMin ? namesP[namesP.length-1] : namesP[0];
        return (wantMin ? "أقل واحد دفع" : "أكتر واحد دفع") + " الشهر ده: " + pickName + " — " + money(byP[pickName]) + ".\n" +
          "• " + namesP.map(function(n){ return n + ": " + money(byP[n]); }).join("\n• ") +
          "\nالإجمالي " + money(totP) + " (من المدفوع المسجل على مبيعات الشهر).";
      }
      return "مفيش دفعات مسجلة الشهر ده لسه.";
    }

    /* ٥) حركة النهاردة: إيه اللي فاتني */
    if(/(فاتني|فاتنى|حصل النهارده|حصل النهاردة|حركه النهارده|حركة النهاردة|اخبار النهارده|أخبار النهاردة)/.test(q)){
      var td = today(), salesT = 0, paidT = 0, expT = 0, cntT = 0;
      (state.sales || []).forEach(function(x){ if(String(x.date||"").slice(0,10) === td){ salesT += (+x.amount||0); paidT += (+x.paid||0); cntT++; } });
      (state.expenses || []).forEach(function(e){ if(String(e.date||"").slice(0,10) === td) expT += (+e.amount||0); });
      var owedT = 0, owedN = 0;
      customers().forEach(function(c){ var o = owedOf(c); if(o > 0){ owedT += o; owedN++; } });
      var outT = "حركة النهاردة (" + fmtD(td) + "):\n" +
        "• مبيعات: " + (cntT ? money(salesT) + " في " + cntT + " حركة (اتحصّل " + money(paidT) + ")" : "مفيش") + ".\n" +
        "• مصروفات: " + (expT ? money(expT) : "مفيش") + ".";
      if(owedT > 0) outT += "\n• لسه محتاج تحصّل " + money(owedT) + " من " + owedN + " عميل.";
      return outT;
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

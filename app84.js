/* app84: هامش منصة، أعلى منصة مكسب، خصم نسبة من السعر، مصروف بتاريخ،
   بحث بالرقم، أجندة بكرة، الفلوس المتأخرة، ونصايح مبنية على الأرقام.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app84) return;
  window.__app84 = 1;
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
  function findCust(q){ var hit=null; customers().forEach(function(c){ if(!hit && q.indexOf(norm(c.name))>=0) hit=c; }); return hit; }
  function daysLeft(s){
    try{ return Math.round((new Date(String(s).slice(0,10) + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000); }catch(e){ return 0; }
  }
  var AL = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function platKey(q){ var hit=null; Object.keys(AL).forEach(function(k){ if(!hit && q.indexOf(norm(k))>=0) hit=AL[k]; }); return hit; }
  function platformByKey(key){
    return (state.platforms || []).filter(function(pp){
      var n = norm(pp.name||"");
      return n.indexOf(key)>=0 || key.indexOf(n)>=0;
    })[0] || null;
  }
  function planOf(p){ return (p && p.plans && p.plans[0]) ? p.plans[0] : null; }
  var MONTHS = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  function monthIdx(txt){
    var hit = -1;
    MONTHS.forEach(function(m,i){ if(hit < 0 && norm(txt||"").indexOf(norm(m)) >= 0) hit = i; });
    return hit;
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) الهامش: سعر المنصة ناقص تكلفتها */
    if(/(هامش|بكسب كام من|مكسبي من|بربح كام)/.test(q)){
      var keyH = platKey(q);
      if(keyH){
        var pH = platformByKey(keyH);
        var plH = planOf(pH);
        if(plH){
          var priceH = +plH.price||0, costH = +plH.cost||0;
          var subsH = (state.subscriptions || []).filter(function(x){
            return String(x.status||"") !== "cancelled" && norm(platOf(x)).indexOf(keyH) >= 0;
          });
          var totMargin = 0;
          subsH.forEach(function(x){ totMargin += Math.max(0, (+x.price||0) - (+x.cost||0)); });
          return "هامش " + pH.name + " للعميل الواحد: " + money(priceH - costH) + " (" + money(priceH) + " − " + money(costH) + ")." +
            (subsH.length ? "\nوعندك " + subsH.length + " اشتراك عليه، إجمالي الهامش " + money(totMargin) + " في الشهر." : "\nمفيش اشتراكات شغالة عليه دلوقتي.");
        }
      }
    }

    /* ٢) أعلى منصة مكسب */
    if(/(اعلي|أعلى|اكتر|أكتر)\s*(منص[هة]|منصات)\s*(بتكسبني|بتربحني|مكسب|بيكسبني)/.test(q) || /(بتكسبني|بتربحني)\s*اكتر/.test(q)){
      var rows = [];
      (state.platforms || []).forEach(function(p){
        var pl = planOf(p);
        if(pl) rows.push({ n:p.name, m:(+pl.price||0) - (+pl.cost||0), price:+pl.price||0, cost:+pl.cost||0 });
      });
      if(rows.length){
        rows.sort(function(a,b){ return b.m - a.m; });
        return "أعلى منصة مكسب: " + rows[0].n + " بهامش " + money(rows[0].m) + " للعميل (" +
          money(rows[0].price) + " − " + money(rows[0].cost) + ").\n" +
          "المقارنة: " + rows.map(function(r){ return r.n + " " + money(r.m); }).join("، ") + ".";
      }
    }

    /* ٣) خصم نسبة من سعر منصة: الخسارة الشهرية */
    var cutPct = q.match(/(?:نزلت|نزل|نزّلت|خفضت|قللت|خصم)\s*(?:سعر)?\s*([\u0600-\u06FF]{2,20})?\s*(\d{1,3})\s*(?:[%\u066a]|في الماي[هة]|بالماي[هة]|في المي[هة])/);
    if(cutPct && /(اخسر|أخسر|خسار[هة]|هيقل|ينزل|الفرق)/.test(q)){
      var keyC = platKey(q);
      var pct = parseInt(cutPct[2],10);
      if(keyC && pct > 0 && pct <= 100){
        var subsC = (state.subscriptions || []).filter(function(x){
          return String(x.status||"") !== "cancelled" && norm(platOf(x)).indexOf(keyC) >= 0;
        });
        if(subsC.length){
          var lost = 0, lines = [];
          subsC.forEach(function(x){
            var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
            var oldP = +x.price||0, newP = Math.round(oldP * (100 - pct) / 100);
            lost += (oldP - newP);
            lines.push((c ? c.name : "عميل") + " " + money(oldP) + " → " + money(newP));
          });
          return "لو نزّلت " + pct + "% على " + keyC + ":\n• " + lines.join("\n• ") +
            "\n• الخسارة الشهرية: " + money(lost) + " (" + money(lost * 12) + " في السنة).";
        }
        var pP = platformByKey(keyC), plP = planOf(pP);
        if(plP){
          var pr = +plP.price||0, np = Math.round(pr * (100 - pct) / 100);
          return "لو نزّلت " + pct + "% على " + pP.name + ": السعر يبقى " + money(np) + " بدل " + money(pr) +
            "، والهامش يبقى " + money(np - (+plP.cost||0)) + ". مفيش اشتراكات شغالة عليه دلوقتي.";
        }
      }
    }

    /* ٤) مصروف بتاريخ محدد */
    var expM = q.match(/(?:سجل|ضيف|حط|احسب)\s*(?:لي)?\s*(?:مصروف|مصاريف)\s*(\d{1,6})\s*([\u0600-\u06FF\w ]{0,20}?)\s*(?:يوم|بتاريخ|في)\s*(\d{1,2})(?:\s*([\u0600-\u06FF]{3,10}))?/);
    if(expM && typeof aiEmitAction === "function"){
      var amtE = parseInt(expM[1],10);
      var titleE = String(expM[2]||"").trim() || "مصروف";
      var dayE = parseInt(expM[3],10);
      var miE = expM[4] ? monthIdx(expM[4]) : parseInt(today().slice(5,7),10) - 1;
      if(miE < 0) miE = parseInt(today().slice(5,7),10) - 1;
      if(amtE > 0 && dayE >= 1 && dayE <= 31){
        var yE = today().slice(0,4);
        var dateE = yE + "-" + String(miE+1).padStart(2,"0") + "-" + String(dayE).padStart(2,"0");
        try{ aiEmitAction({ type:"add_expense", title:titleE, amount:amtE, date:dateE }); }catch(e){}
        return "عملتلك بطاقة مصروف: " + titleE + " " + money(amtE) + " بتاريخ " + fmtD(dateE) + ". أكّدها وأنا أسجلها.";
      }
    }

    /* ٥) البحث برقم التليفون */
    var digits = (q.match(/\d{8,15}/) || [])[0];
    if(digits && /(دوّر|دور|ابحث|بتاع|صاحب|رقمه|رقم |مين)/.test(q) && !findCust(q) && !/(ضيف|اضف|أضف|سجل|جديد|اسمه|عميل جديد)/.test(q)){
      var norm9 = digits.slice(-9);
      var hitC = customers().filter(function(c){
        var ph = String(c.phone||"").replace(/\D/g,"");
        return ph && ph.slice(-9) === norm9;
      })[0];
      if(hitC){
        return "الرقم " + digits + " لـ " + hitC.name + "." +
          (hitC.phone ? "\nالواتساب المسجل: " + hitC.phone : "") +
          (owedOf(hitC) > 0 ? "\nعليه " + money(owedOf(hitC)) + "." : "\nودافع كل حاجة ✅");
      }
      return "مفيش عميل مسجل بالرقم " + digits + ". لو عايز تضيفه اكتب «ضيف عميل اسمه … رقمه " + digits + "» وأنا أعملك بطاقة.";
    }

    /* ٦) أجندة بكرة */
    if(/(بكرة|بكره|غدا|غداً)/.test(q) && /(عندي|فيه|ايه|إيه|مستحق|هيخلص|هيتجدد)/.test(q)){
      var tB = today();
      var dB = new Date(tB + "T00:00:00"); dB.setDate(dB.getDate() + 1);
      var tom = dB.toISOString().slice(0,10);
      var items = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(String(x.end||"").slice(0,10) === tom){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          items.push((c ? c.name : "عميل") + " — " + platOf(x) + " بيخلص بكرة");
        }
      });
      (state.accounts || []).forEach(function(a){
        if(String(a.end||"").slice(0,10) === tom) items.push("حساب " + (a.name || "رئيسي") + " بيتجدد بكرة");
      });
      if(items.length) return "بكرة (" + fmtD(tom) + "):\n• " + items.join("\n• ");
      return "مفيش حاجة مستحقة بكرة (" + fmtD(tom) + ") — لا اشتراك بيخلص ولا حساب بيتجدد.";
    }

    /* ٧) الفلوس المتأخرة */
    if(/متا[أا]?خر/.test(q) && /(فلوس|دفع|داخل|علي|لاسه|لسه|مستحق)/.test(q)){
      var late = [];
      customers().forEach(function(c){
        var od = owedOf(c);
        if(od <= 0) return;
        var worst = 0;
        subOf(c).forEach(function(x){
          var d = daysLeft(x.end);
          if(d < 0 && Math.abs(d) > worst) worst = Math.abs(d);
        });
        late.push({ n:c.name, o:od, d:worst });
      });
      if(!late.length) return "مفيش فلوس متأخرة — كل اللي عليهم فلوس لسه في ميعادهم ✅";
      var totLate = 0; late.forEach(function(x){ totLate += x.o; });
      return "فلوس متأخرة (" + late.length + "):\n" + late.map(function(x){
        return "• " + x.n + " — " + money(x.o) + (x.d ? " (اشتراكه خلص من " + x.d + " يوم)" : "");
      }).join("\n") + "\nالإجمالي " + money(totLate) + ".";
    }

    /* ٨) نصايح مبنية على الأرقام */
    if(/(نصايح|نصيح[هة])/.test(q) && /(اكسب|أكسب|زياده|زيادة|دخل|فلوس)/.test(q)){
      var out = [];
      var best = null;
      (state.platforms || []).forEach(function(p){
        var pl = planOf(p);
        if(!pl) return;
        var m = (+pl.price||0) - (+pl.cost||0);
        if(!best || m > best.m) best = { n:p.name, m:m };
      });
      if(best) out.push("أعلى هامش عندك: " + best.n + " (" + money(best.m) + " للعميل) — ركّز عليه.");
      var owedT = 0, owedN = 0;
      customers().forEach(function(c){ var o = owedOf(c); if(o > 0){ owedT += o; owedN++; } });
      if(owedT > 0) out.push("عندك " + money(owedT) + " عند " + owedN + " عميل — تحصيلها أسرع مكسب من عميل جديد.");
      var soonest = null;
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var d = daysLeft(x.end);
        if(d >= 0 && (!soonest || d < soonest.d)){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          soonest = { d:d, n:(c ? c.name : "عميل"), p:platOf(x) };
        }
      });
      if(soonest) out.push("أقرب تجديد: " + soonest.n + " (" + soonest.p + ") بعد " + soonest.d + " يوم — كلّمه قبلها.");
      if(out.length) return "نصايح من أرقامك:\n• " + out.join("\n• ");
    }

    /* ٩) كام عميل ومين فيهم عليه فلوس */
    if(/(كام|عدد)\s*(عميل|عميله|عملاء)/.test(q) && /(مين|فيهم)\s*(عليه|عليهم|مديون|باقي|فلوس)/.test(q)){
      var allN = customers().length, owedL = [];
      customers().forEach(function(c){ var o = owedOf(c); if(o > 0) owedL.push({ n:c.name, o:o }); });
      var totO = 0; owedL.forEach(function(x){ totO += x.o; });
      return "عندك " + allN + " عميل، منهم " + owedL.length + " عليهم فلوس:\n" +
        (owedL.length ? owedL.map(function(x){ return "• " + x.n + " — " + money(x.o); }).join("\n") + "\nالإجمالي " + money(totO) + "." : "مفيش حد عليه فلوس ✅");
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

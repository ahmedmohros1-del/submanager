/* app91: تحويل بين عملاء (مرفوض بأدب)، المستحق على منصة بعميل واحد لكل سطر،
   مكسب عميل جديد على منصة، إقفال حساب بعد السداد، مراجعة الأسعار،
   خطة الشهر الجاي، وعميل عايز منصتين.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app91) return;
  window.__app91 = 1;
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
  function owedBreak(c){
    var s = 0, x = 0;
    subOf(c).forEach(function(v){ s += Math.max(0, (+v.price||0) - (+v.paid||0)); });
    salesOf(c).forEach(function(v){ x += Math.max(0, (+v.amount||0) - (+v.paid||0)); });
    return { sub:s, sale:x, tot:s+x };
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

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) تحويل بين عميلين — مش دفعة */
    if(/(حوّل|حول|تحويل)\s*(\d{1,6})?\s*(?:من)\s*([\u0600-\u06FF]{2,15})\s*(?:ل|لـ|الى|إلى)\s*([\u0600-\u06FF]{2,15})/.test(q)){
      var mT = q.match(/(حوّل|حول|تحويل)\s*(\d{1,6})?\s*(?:من)\s*([\u0600-\u06FF]{2,15})\s*(?:ل|لـ|الى|إلى)\s*([\u0600-\u06FF]{2,15})/);
      var fromC = findCust(mT[3] || ""), toC = findCust(mT[4] || "");
      return "مفيش تحويل بين العملاء في التطبيق — الفلوس دي مش بتتحرك بين حسابين لوحدها." +
        (fromC && toC ? "\nلو " + fromC.name + " دفع لـ " + toC.name + " فعلاً: سجّل دفعة لـ " + fromC.name + "، وسجّل بيع أو دفعة لـ " + toC.name + " بالمبلغ، عشان كل حساب يفضل مظبوط." : "") +
        "\nقولي المبلغ ومين دفع لمين وأنا أعملك البطاقات.";
    }

    /* ٢) المستحق على منصة: عميل واحد لكل سطر */
    if(/(باقي|فاضل|مستحق|عليه)\s*(كام)?\s*(على|في|علي)\s*([\u0600-\u06FF]{2,20})/.test(q) && platKey(q) && !findCust(q)){
      var keyO = platKey(q);
      var pO = platformByKey(keyO);
      var rows = [], totO = 0;
      customers().forEach(function(c){
        var br = owedBreak(c);
        var subPart = 0, salePart = 0;
        subOf(c).forEach(function(x){ if(norm(platOf(x)).indexOf(keyO) >= 0) subPart += Math.max(0, (+x.price||0) - (+x.paid||0)); });
        salesOf(c).forEach(function(x){ if(norm(x.service||"").indexOf(keyO) >= 0) salePart += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
        var t = subPart + salePart;
        if(t > 0){ rows.push(c.name + " — " + money(t) + (subPart && salePart ? " (" + money(subPart) + " اشتراك + " + money(salePart) + " مبيعات)" : "")); totO += t; }
      });
      var pname = (pO && pO.name) || keyO;
      if(rows.length) return "على " + pname + " فاضل " + money(totO) + ":\n• " + rows.join("\n• ");
      return "مفيش فلوس فاضلة على " + pname + " دلوقتي ✅";
    }

    /* ٣) مكسب عميل جديد على منصة */
    if(/(عميل جديد|عميل جديده|حد جديد)\s*(على|في)?/.test(q) && /(اكسب|أكسب|مكسب|هامش)/.test(q) && platKey(q)){
      var keyN = platKey(q), pN = platformByKey(keyN), plN = planOf(pN);
      if(plN){
        var pr = +plN.price||0, co = +plN.cost||0;
        return "عميل جديد على " + pN.name + ":\n" +
          "• تبيعه بـ " + money(pr) + " وتكلفتك " + money(co) + "، فمكسبك " + money(pr - co) + " في الشهر (" + (pr ? Math.round((pr-co)/pr*100) : 0) + "%).\n" +
          "• في السنة: " + money((pr - co) * 12) + ".";
      }
    }

    /* ٤) دفع وقفل الحساب */
    if(/(دفع|دفعت)\s*(\d{1,6})/.test(q) && /(اقفل|أقفل|قفل|خلص|خالص|سددت|يتقفل)/.test(q)){
      var cQ = findCust(q);
      var mQ = q.match(/(?:دفع|دفعت)\s*(\d{1,6})/);
      if(cQ && mQ){
        var amtQ = parseInt(mQ[1],10);
        var odQ = owedOf(cQ);
        if(odQ === 0) return cQ.name + " مش عليه أي فلوس، فمفيش حاجة تتقفل ✅";
        if(amtQ >= odQ){
          return "لو " + cQ.name + " دفع " + money(amtQ) + " وهو عليه " + money(odQ) + ": يبقى سدّد كل حاجة، وفاضل له " + money(amtQ - odQ) + " رصيد." +
            "\nاكتب «" + cQ.name + " دفع " + amtQ + "» وأنا أعملك بطاقة الدفعة، وبعد ما تأكدها الحساب يبقى مقفول.";
        }
        try{ if(typeof aiEmitAction === "function") aiEmitAction({ type:"record_payment", customer:cQ.name, amount:amtQ }); }catch(e){}
        return "دفع " + money(amtQ) + " مش هيقفل حساب " + cQ.name + ": عليه " + money(odQ) + "، وبعد الدفعة يفضل " + money(odQ - amtQ) + "." +
          "\nعملتلك بطاقة الدفعة بالمبلغ ده — أكّدها وأنا أسجلها.";
      }
    }

    /* ٥) مراجعة الأسعار */
    if(/(السعر|الاسعار|الأسعار|سعري)\s*(اللي|بتاعي|باخده|بعته)?.*(مناسب|كويس|عالي|واطي|مراجع[هة]|راجع)/.test(q) || /(راجع|مراجعة)\s*(ال)?اسعار/.test(q)){
      var rowsP = [];
      (state.platforms || []).forEach(function(p){
        var pl = planOf(p);
        if(!pl) return;
        var pr = +pl.price||0, co = +pl.cost||0;
        var margin = pr - co;
        var pctM = pr ? Math.round(margin / pr * 100) : 0;
        rowsP.push({ n:p.name, pr:pr, co:co, m:margin, pct:pctM });
      });
      if(rowsP.length){
        rowsP.sort(function(a,b){ return a.pct - b.pct; });
        var low = rowsP.filter(function(r){ return r.pct < 40; });
        return "مراجعة أسعارك:\n" + rowsP.map(function(r){
          return "• " + r.n + ": " + money(r.pr) + " − تكلفة " + money(r.co) + " = هامش " + money(r.m) + " (" + r.pct + "%)";
        }).join("\n") + (low.length ? "\n⚠️ " + low[0].n + " أضعف هامش عندك — لو السوق بيسمح، ارفعه شوية." : "\nكل المنصات هامشها معقول.");
      }
    }

    /* ٦) خطة الشهر الجاي */
    if(/(الشهر الجاي|الشهر القادم|الشهر اللي جاي)/.test(q) && /(خطه|خطة|اعمل|عملي|أعمل|هنعمل|نجهز)/.test(q)){
      var dNow = new Date(today() + "T00:00:00");
      var nextM = new Date(dNow.getFullYear(), dNow.getMonth()+1, 1);
      var nextYm = nextM.getFullYear() + "-" + String(nextM.getMonth()+1).padStart(2,"0");
      var renew = [], owedT = 0, owedN = 0;
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(String(x.end||"").slice(0,7) === nextYm){
          var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
          renew.push((c ? c.name : "عميل") + " (" + platOf(x) + ") " + money(+x.price||0));
        }
      });
      customers().forEach(function(c){ var o = owedOf(c); if(o > 0){ owedT += o; owedN++; } });
      var lines = [];
      if(owedT > 0) lines.push("حصّل " + money(owedT) + " من " + owedN + " عميل (أول أسبوع).");
      if(renew.length) lines.push("جدّد " + renew.length + " اشتراك بينتهي الشهر الجاي: " + renew.join("، ") + ".");
      else lines.push("مفيش اشتراكات مسجلة بتنتهي الشهر الجاي.");
      lines.push("راجع مصاريفك الثابتة، وشوف منصة جديدة لو عندك وقت.");
      return "خطة الشهر الجاي (" + nextYm + "):\n• " + lines.join("\n• ");
    }

    /* ٧) عميل عايز منصتين */
    if(/(منصتين|منصتان|اكتر من منص[هة])/.test(q) && findCust(q) && /(بكام|كام|سعر|يشترك)/.test(q)){
      var cTwo = findCust(q);
      var prices = [];
      (state.platforms || []).forEach(function(p){
        var pl = planOf(p);
        if(pl) prices.push({ n:p.name, price:+pl.price||0 });
      });
      if(prices.length >= 2){
        var sum2 = prices.reduce(function(a,x){ return a + x.price; }, 0);
        var od2 = owedOf(cTwo);
        return "لو " + cTwo.name + " اشترك في منصتين:\n" +
          "• " + prices.map(function(x){ return x.n + " " + money(x.price); }).join(" + ") + " = " + money(sum2) + " في الشهر.\n" +
          (od2 > 0 ? "• وفاضل عليه " + money(od2) + "، فيبقى إجمالي اللي عليه " + money(od2 + sum2) + ".\n" : "") +
          "قولي المنصتين وأنا أعملك بطاقة الاشتراك بالسعر اللي تحدده.";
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

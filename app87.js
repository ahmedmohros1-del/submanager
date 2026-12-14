/* app87: تسجيل بيع لعميل معروف باسمه الصح، تفصيل اللي عند العملاء (مبيعات/اشتراكات)،
   زيادة نسبة على كل المنصات، نواقص البيانات، وسعر البيع المناسب.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app87) return;
  window.__app87 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function subOf(c){ return (state.subscriptions || []).filter(function(x){ return x.customerId === c.id && String(x.status||"") !== "cancelled"; }); }
  function platOf(x){ var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0]; return (p && p.name) || x.platformName || ""; }
  function salesOf(c){ return (state.sales || []).filter(function(x){ return norm(x.customerName||"") === norm(c.name); }); }
  function findCust(q){ var hit=null; customers().forEach(function(c){ if(!hit && q.indexOf(norm(c.name))>=0) hit=c; }); return hit; }
  var AL = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function platKey(q){ var hit=null; Object.keys(AL).forEach(function(k){ if(!hit && q.indexOf(norm(k))>=0) hit=AL[k]; }); return hit; }
  function platformByKey(key){
    return (state.platforms || []).filter(function(pp){
      var n = norm(pp.name||"");
      return n.indexOf(key)>=0 || key.indexOf(n)>=0;
    })[0] || null;
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) تسجيل بيع لعميل معروف — الاسم من قايمة العملاء مش من نص الجملة */
    if(/(سجل|ضيف|احسب|اعمل)\s*(?:لي)?\s*(?:بيع|بيعه|بيعة)/.test(q) && typeof aiEmitAction === "function"){
      var cS = findCust(q);
      if(cS){
        var numsS = (q.match(/\d{1,6}/g) || []).map(function(x){ return parseInt(x,10); });
        if(numsS.length){
          var keyS = platKey(q);
          var pS = keyS ? platformByKey(keyS) : null;
          var serviceS = pS ? pS.name : "";
          if(!serviceS){
            var svM = q.match(/(?:علي|على)\s*([\u0600-\u06FF]{3,20})/);
            serviceS = svM ? svM[1] : "";
          }
          if(serviceS){
            var amountS = numsS[0];
            var paidS = 0;
            var dM = q.match(/(?:دفع|دفعت|سدد)\s*(\d{1,6})/);
            if(dM) paidS = parseInt(dM[1],10);
            else if(numsS.length > 1) paidS = numsS[1];
            if(paidS > amountS) paidS = amountS;
            try{ aiEmitAction({ type:"add_sale", service:serviceS, customer:cS.name, amount:amountS, paidAmount:paidS }); }catch(e){}
            return "بيع جديد\nالخدمة: " + serviceS + "\nالعميل: " + cS.name +
              "\nالمبلغ: " + money(amountS) + "\nالمدفوع: " + money(paidS) +
              (amountS - paidS > 0 ? "\nالباقي: " + money(amountS - paidS) : "\nمتسدد بالكامل") +
              "\nأكّد البطاقة وأنا أسجلها.";
          }
        }
      }
    }

    /* ٢) تفصيل اللي عند العملاء: مبيعات ولا اشتراكات */
    if(/(عند العملاء|عليهم|اللي ليهم|مستحق)\s*.*(مبيعات|اشتراكات)/.test(q) || /(مبيعات ولا اشتراكات|اشتراكات ولا مبيعات)/.test(q)){
      var owedSales = 0, owedSubs = 0;
      customers().forEach(function(c){
        salesOf(c).forEach(function(x){ owedSales += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
        subOf(c).forEach(function(x){ owedSubs += Math.max(0, (+x.price||0) - (+x.paid||0)); });
      });
      return "اللي عند العملاء: " + money(owedSales + owedSubs) + " — منها:\n" +
        "• مبيعات: " + money(owedSales) + ".\n" +
        "• اشتراكات: " + money(owedSubs) + ".";
    }

    /* ٣) زيادة نسبة على كل المنصات */
    var pctAll = q.match(/(?:رفعت|زودت|غليت|زود|زياده|زيادة)\s*(?:سعر)?\s*(?:كل|جميع)\s*(?:ال)?منصات\s*(\d{1,3})\s*(?:[%\u066a]|في الماي[هة]|بالماي[هة])/);
    if(pctAll){
      var pct = parseInt(pctAll[1],10);
      if(pct > 0 && pct <= 200){
        var lines = [], gainAll = 0;
        (state.platforms || []).forEach(function(p){
          var pl = (p.plans || [])[0];
          if(!pl) return;
          var oldP = +pl.price||0, newP = Math.round(oldP * (100 + pct) / 100);
          var subsP = (state.subscriptions || []).filter(function(x){
            return String(x.status||"") !== "cancelled" && x.platformId === p.id;
          });
          var g = 0;
          subsP.forEach(function(x){ g += (newP - (+x.price||0)); });
          gainAll += g;
          lines.push("• " + p.name + ": " + money(oldP) + " → " + money(newP) + (subsP.length ? " (زيادة " + money(g) + " من " + subsP.length + " عميل)" : " (مفيش عملاء دلوقتي)"));
        });
        if(lines.length){
          return "لو زوّدت " + pct + "% على كل المنصات:\n" + lines.join("\n") +
            "\nالدخل يزيد " + money(gainAll) + " في الشهر (" + money(gainAll * 12) + " في السنة).";
        }
      }
    }

    /* ٤) نواقص البيانات */
    if(/(ناقص|ناقصه|ناقصة|مش مكتمل|مكتمل)\s*(في)?\s*(بياناتي|البيانات|ملفي)/.test(q) || /(البيانات ناقصه|نواقص البيانات)/.test(q)){
      var gaps = [];
      var noPhone = customers().filter(function(c){ return !c.phone; });
      if(noPhone.length) gaps.push("عملاء من غير رقم: " + noPhone.map(function(c){ return c.name; }).join("، "));
      var plNoCost = (state.platforms || []).filter(function(p){ var pl = (p.plans||[])[0]; return pl && !(+pl.cost||0); });
      if(plNoCost.length) gaps.push("منصات من غير تكلفة مسجلة: " + plNoCost.map(function(p){ return p.name; }).join("، "));
      var accNoCost = (state.accounts || []).filter(function(a){ return !(+a.renewalCost||0); });
      if(accNoCost.length) gaps.push("حسابات من غير تكلفة تجديد: " + accNoCost.map(function(a){ return a.name || "حساب"; }).join("، "));
      var subsNoEnd = (state.subscriptions || []).filter(function(x){ return !x.end; });
      if(subsNoEnd.length) gaps.push(subsNoEnd.length + " اشتراك من غير تاريخ انتهاء");
      var salesNoCust = (state.sales || []).filter(function(x){ return !x.customerName; });
      if(salesNoCust.length) gaps.push(salesNoCust.length + " بيعة من غير اسم عميل");
      if(!gaps.length) return "بياناتك مكتملة: كل عميل له رقم، وكل منصة لها سعر وتكلفة، وكل اشتراك له تاريخ انتهاء ✅";
      return "نواقص في بياناتك (" + gaps.length + "):\n• " + gaps.join("\n• ") +
        "\nكمّلها من الشاشات أو قولي وأنا أسجّلها.";
    }

    /* ٥) سعر البيع المناسب */
    if(/(سعر البيع المناسب|السعر المناسب|بكام أبيعه|سعره كام|أحط سعر كام|احط سعر كام)/.test(q)){
      var keyP = platKey(q);
      if(keyP){
        var pP = platformByKey(keyP);
        var plP = pP && (pP.plans || [])[0];
        if(plP){
          var costP = +plP.cost||0, curP = +plP.price||0;
          if(costP > 0){
            var at50 = Math.round(costP / 0.5);
            var at60 = Math.round(costP / 0.4);
            return "سعر البيع المناسب لـ " + pP.name + ":\n" +
              "• تكلفتك: " + money(costP) + "، وسعرك الحالي: " + money(curP) + " (هامش " + (curP - costP) + " جنيه = " + Math.round((curP - costP) / curP * 100) + "%).\n" +
              "• لو عايز هامش 50%: " + money(at50) + ".\n" +
              "• لو عايز هامش 60%: " + money(at60) + ".\n" +
              "• أقل سعر يقبل الخسارة الصفرية: " + money(costP) + " — وأقل من كده خسارة.";
          }
          return "مفيش تكلفة مسجلة لـ " + pP.name + "، فمش عارف أحسب السعر المناسب. سجّل التكلفة الأول.";
        }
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

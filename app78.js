/* app78: عميل جديد يشترك من أول رسالة (اسم + منصة + مدة + سعر + دفع)،
   رسالة ترحيب باسم العميل، ومين دفع جزء من اللي عليه.
   بيتحمّل بعد app75 ويلف sendChat. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app78) return;
  window.__app78 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;

  function norm(t){
    try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }
    catch(e){ return String(t||""); }
  }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function findCust(t){
    var hit = null, w = norm(t || "");
    customers().forEach(function(c){ if(!hit && w && (norm(c.name) === w || w.indexOf(norm(c.name)) >= 0)) hit = c; });
    return hit;
  }
  function subOf(c){
    return (state.subscriptions || []).filter(function(x){ return x.customerId === c.id && String(x.status||"") !== "cancelled"; });
  }
  function paidOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += (+x.paid||0); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.paid||0); });
    return t;
  }
  function billedOf(c){
    var t = 0;
    subOf(c).forEach(function(x){ t += (+x.price||0); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.amount||0); });
    return t;
  }
  var PLATS = { "نتفلكس":"Netflix", "نيتفلكس":"Netflix", "سبوتيفاي":"Spotify", "سبوتفاي":"Spotify", "شاهد":"شاهد", "يوتيوب":"YouTube", "انغامي":"Anghami", "تود":"TOD" };
  function platName(q){
    var hit = null;
    Object.keys(PLATS).forEach(function(k){ if(!hit && q.indexOf(norm(k)) >= 0) hit = PLATS[k]; });
    if(hit) return hit;
    (state.platforms || []).forEach(function(pp){
      if(hit) return;
      var nm = norm(pp.name || "");
      if(nm && q.indexOf(nm) >= 0) hit = pp.name;
    });
    return hit;
  }

  function answer(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q) return "";

    /* 1) عميل جديد يشترك من أول رسالة */
    var subIntent = /(يشترك|تشترك|يعمل اشتراك|هيعمل اشتراك|اشتراك جديد|عايز اشتراك|عاوز اشتراك)/.test(q);
    if(subIntent && typeof aiEmitAction === "function"){
      var platS = platName(q);
      var priceM = q.match(/(?:بـ|ب|سعر|بسعر)\s*(\d{2,7})/) || q.match(/(\d{2,7})\s*(?:جنيه|جنية)/);
      var paidM = q.match(/(?:دفع|دفعت|مدفوع)\s*(\d{2,7})/);
      var monthsS = /(شهرين)/.test(q) ? 2 : (/شهر/.test(q) ? 1 : 0);
      if(platS && priceM){
        var priceS = parseInt(priceM[1], 10);
        var paidS = paidM ? parseInt(paidM[1], 10) : null;
        if(paidS != null && paidS > priceS) paidS = priceS;
        /* اسم العميل: اللي قبل الفعل، أو اللي قبل «عايز/عاوز» */
        var nameS = null;
        var nmM = q.match(/(?:^|\s)([\u0600-\u06FF]{3,15})\s*(?:عايز|عاوز|محتاج|هو|هي)?\s*(?:يشترك|تشترك|يعمل اشتراك|هيعمل اشتراك)/);
        if(nmM) nameS = nmM[1].replace(/^(و|ل)/, "").trim();
        if(nameS){
          var known = findCust(nameS);
          if(known) nameS = known.name;
          if(known){
            try{ aiEmitAction({ type:"add_subscription", customer:known.name, platform:platS,
              price:priceS, paidAmount:paidS == null ? 0 : paidS, months:monthsS || 1 }); }catch(e){}
            return "جهزت بطاقة اشتراك " + known.name + " على " + platS + (monthsS === 2 ? " (شهرين)" : " (شهر)") +
              " — السعر " + money(priceS) + (paidS != null ? " والمدفوع " + money(paidS) + " والباقي " + money(priceS - paidS) : "") +
              ". دوس تنفيذ عشان تتسجل.";
          }
          var actS = { type:"add_subscription", customer:nameS, customerPhone:"", isNewCustomer:true,
            platform:platS, price:priceS, paidAmount:paidS == null ? 0 : paidS, months:monthsS || 1 };
          try{ aiEmitAction(actS); }catch(e){}
          return "جهزت بطاقة " + nameS + " على " + platS + (monthsS === 2 ? " (شهرين)" : " (شهر)") +
            " — السعر " + money(priceS) + (paidS != null ? " والمدفوع " + money(paidS) + " والباقي " + money(priceS - paidS) : "") +
            ".\n" + nameS + " مش مسجل عندك لسه، فالبطاقة دي بتضيفه وتضيف الاشتراك مع بعض — دوس تنفيذ.";
        }
      }
    }

    /* 2) رسالة ترحيب/تهنئة باسم العميل (حتى لو مش مسجل) */
    if(/(ترحيب|رحب|أرحب|اهلا بيك|أهلاً بيك)/.test(q) && /(اكتبلي|اكتب|رساله|رسالة|عايز)/.test(q)){
      var cW = null;
      customers().forEach(function(c){ if(!cW && q.indexOf(norm(c.name)) >= 0) cW = c; });
      var nameW = cW ? cW.name : null;
      if(!nameW){
        var wM = q.match(/(?:لـ|ل)\s*([\u0600-\u06FF]{3,15})\s*$/);
        if(wM) nameW = wM[1].trim();
      }
      if(nameW){
        return "جاهزة للنسخ — ترحيب بـ " + nameW + ":\n«أهلاً " + nameW + " 🙏 أنا أحمد، بظبط اشتراكاتك وأتابعها معاك.\n" +
          "الاشتراك بيبدأ من يوم الدفع، وأي تجديد ببلغك قبلها بيوم. لو في أي مشكلة في الحساب كلمني على طول وأنا أحلها. أهلاً بيك معانا.»";
      }
      return "جاهزة للنسخ — ترحيب بعميل جديد:\n«أهلاً بيك 🙏 أنا أحمد، بظبط اشتراكاتك وأتابعها معاك. الاشتراك بيبدأ من يوم الدفع، وأي مشكلة كلمني على طول وأنا أحلها.»";
    }

    /* 3) مين دفع جزء من اللي عليه */
    if(/(دفع|دفعوا|مدفوع|سدد)\s*(نص|جزء|بعض)\b/.test(q) && !/(حصلت|حصّلت|هحصل|تحصيل|هيفضل|يفضل|هيبقى|يبقى)/.test(q)){
      var part = customers().map(function(c){ var b = billedOf(c), p = paidOf(c); return { n:c.name, b:b, p:p }; })
        .filter(function(x){ return x.b > 0 && x.p > 0 && x.p < x.b; });
      if(part.length){
        return "اللي دفعوا جزء من اللي عليهم (" + part.length + "):\n" +
          part.map(function(x){ return "• " + x.n + ": دفع " + money(x.p) + " من " + money(x.b) + " — فاضل " + money(x.b - x.p); }).join("\n");
      }
      return "مفيش حد دفع جزء ونصّ تاني لسه — يا مسدد بالكامل يا مدفعش.";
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

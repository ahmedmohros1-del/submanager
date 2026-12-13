/* ردود الجهاز لأسئلة يومية اتأكد إنها بتغلط (قائمة أحمد التانية):
   تحية/شكر أطول، عميل مش موجود في سؤال انتهاء، النفي في سؤال الانتهاء،
   ونسبة التحصيل + بند مصروف بالاسم. بيحمل قبل app49 فبيبقى احتياطي
   بعد الموديل، والتحيات بتتجاوب محلياً زي الأصل. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app67) return;
  window.__app67 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  /* ذاكرة آخر قائمة في الشات (عناصرها وعدد اللي اتقال منها) */
  var listState = null;
  function norm(t){
    try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }
    catch(e){ return String(t||""); }
  }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function fmt(d){ try{ return (typeof window.fmtDate === "function") ? window.fmtDate(d) : d; }catch(e){ return d; } }
  function customers(){ return (typeof state !== "undefined" && state && state.customers) ? state.customers : []; }
  function answer(text){
    var q = norm(text).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) تحية أو شكر أو تأكيد قصير */
    if(/^(السلام عليكم|سلام عليكم|وعليكم السلام|صباح الخير|مساء الخير|اهلا|أهلا|هاي|هلا)(\s|$)/.test(q) ||
       /^(السلام عليكم ورحمه الله وبركاته|السلام عليكم ورحمة الله وبركاته)$/.test(q))
      return "وعليكم السلام ورحمة الله وبركاته يا أحمد 🙌 تحب أعمل إيه؟";
    if(/^(تمام|ماشي|اوك|أوك|أوكي|اوكي|حاضر|خلاص)(\s|$)/.test(q) && q.split(" ").length <= 3)
      return "تمام ✅ لو محتاج حاجة أنا هنا.";
    if(/^(شكرا|شكراً|متشكر|تسلم|ربنا يكرمك)(\s|$)/.test(q) && q.split(" ").length <= 3)
      return "العفو يا أحمد 🙌";

    /* ٣) نفي: «كام عميل مش هيخلص بكره» */
    if(/(مش|مش هيخلص|مش هتخلص|لا)/.test(q) && /(هيخلص|هتخلص|ينتهي|تنتهي)/.test(q) &&
       /(بكره|بكرة|النهارده|النهاردة|الاسبوع|الشهر|خلال)/.test(q)){
      var rng = null;
      try{ rng = (typeof parseChatDate === "function") ? parseChatDate(q) : null; }catch(e){}
      if(rng && !rng.invalid && rng.from && rng.to){
        var inside = (state.subscriptions || []).filter(function(s){ return s && s.end && s.end >= rng.from && s.end <= rng.to; });
        var all = (state.subscriptions || []).filter(function(s){ return s && s.end; });
        var outside = all.length - inside.length;
        return "اللي ميعادهم مش " + rng.label + ": " + outside + " اشتراك (من إجمالي " + all.length + ").";
      }
    }

    /* ٢) سؤال انتهاء باسم عميل مش موجود */
    if(/(هيخلص|هتخلص|ينتهي|تنتهي|موعد|ميعاد|انتهاء)/.test(q)){
      var words = q.split(" ").filter(function(w){
        return w.length > 1 && !/^(مين|امتي|امتى|كام|كم|عدد|قد|ايه|إيه|هيخلص|هتخلص|ينتهي|تنتهي|موعد|ميعاد|انتهاء|اشتراك|اشتراكات|عندي|النهارده|النهاردة|بكره|بكرة|قريب|خلال|اسبوع|أسبوع|شهر|يوم|ايام|أيام|مش|هو|هي|فيه|في|\d+)$/.test(w);
      });
      var named = words.filter(function(w){
        return customers().some(function(c){ return norm(c.name).indexOf(norm(w)) === 0 || norm(w).indexOf(norm(c.name)) === 0; });
      })[0];
      if(words.length && !named){
        return "مفيش عميل عندي اسمه «" + words[0] + "». تحب أشوفلك مين هيخلص قريب؟";
      }
    }

    /* ٣ب) متابعة «والنهارده؟» بعد كلام عن فترة */
    if(/^(والنهارده|والنهاردة|واليوم|والشهر|والشهر ده|واسبوع|والاسبوع)(\s|\?|؟|$)/.test(q)){
      try{
        var t0 = (typeof todayStr === "function") ? todayStr() : "";
        var ft = (typeof financeTotals === "function")
          ? financeTotals({ from:t0, to:t0, label:"النهاردة" })
          : null;
        if(ft){
          return "النهاردة: مبيعات " + money(ft.sales) + "، اتحصل " + money(ft.paid) +
            "، مصروفات " + money(ft.expTotal) + "، وتكلفة اشتراكات " + money(ft.costTotal) +
            "، فالصافي " + money(ft.profit) + ".";
        }
      }catch(e){}
    }

    /* ٣ج) «ودفع كام؟» بعد قائمة أو رقم */
    if(/^و?\s*(دفع|دفعوا|اتدفع|المدفوع)\s*(كام|قد ايه|قدايه)/.test(q) ||
       /^(ودفعوا كام|ودفعوا قد ايه)$/.test(q)){
      try{
        var rows2 = (typeof financeSalesRows === "function") ? financeSalesRows() : (state.sales || []);
        var tot2 = rows2.reduce(function(a,r){ return a + (+r.amount||0); }, 0);
        var pd2 = rows2.reduce(function(a,r){ return a + (+r.paid||0); }, 0);
        return "إجمالي اللي اتدفع " + money(pd2) + " من " + money(tot2) +
          "، والباقي " + money(tot2 - pd2) + " (كل الفترة).";
      }catch(e){}
    }

    /* ٣هـ) «وبعده؟» بعد قائمة: العنصر اللي بعد اللي اتقال */
    if(/^(و?\s*(بعده|بعدها|اللي بعده|اللي بعدها|وطب اللي بعده|وطب بعده|والباقي|وكمان)(\s|\?|؟|$))/.test(q)){
      var lst = listState;
      if(lst && lst.items && lst.items.length){
        if(lst.shown < lst.items.length){
          var item = lst.items[lst.shown];
          lst.shown++;
          /* مفيش تكرار لنفس العنصر حتى لو الحالة اتعادت */
          while(lst.lastItem === item && lst.shown < lst.items.length){
            item = lst.items[lst.shown];
            lst.shown++;
          }
          if(lst.lastItem === item) return "مفيش عناصر تانية في آخر قائمة (" + lst.items.length + " عنصر).";
          lst.lastItem = item;
          return item + "\n(باقي " + (lst.items.length - lst.shown) + " من " + lst.items.length + ")";
        }
        return "مفيش عناصر تانية في آخر قائمة (" + lst.items.length + " عنصر).";
      }
      return "مفيش قائمة قبلها أرد منها. اسألني «مين عليه فلوس» أو «اللي هيخلص قريب».";
    }

    /* ٣د) «نفذتها؟» — حالة البطاقة الأخيرة من الشات نفسه */
    if(/(نفذت|نفّذت|اتنفذ|اتنفّذ|تم التنفيذ|عملتها|نفذتها ولا لا)/.test(q)){
      try{
        var lastCard = null;
        for(var ci = chatMessages.length - 1; ci >= 0; ci--){
          if(chatMessages[ci] && chatMessages[ci].action){ lastCard = chatMessages[ci]; break; }
        }
        if(!lastCard) return "مفيش بطاقة اتطلبت في الشات ده لسه.";
        var what = String(lastCard.preparedSummary || lastCard.text || "").split("\n")[0].replace(/[؟?]/g, "");
        if(lastCard.actionState === "done") return "أيوه، «" + what + "» اتنفذت ✅";
        if(lastCard.actionState === "cancelled") return "لأ، «" + what + "» اتلغت.";
        return "لسه مستنية تأكيدك — «" + what + "». دوس تنفيذ أو إلغاء.";
      }catch(e){}
    }

    /* ٤) نسبة التحصيل */
    if(/(نسبه|نسبة)\s*(ال)?تحصيل/.test(q)){
      try{
        var rows = (typeof financeSalesRows === "function") ? financeSalesRows() : (state.sales || []);
        var tot = rows.reduce(function(a,r){ return a + (+r.amount||0); }, 0);
        var pd = rows.reduce(function(a,r){ return a + (+r.paid||0); }, 0);
        var pct = tot ? Math.round((pd/tot)*1000)/10 : 0;
        return "نسبة التحصيل " + pct + "% — اتحصل " + money(pd) + " من " + money(tot) + "، والباقي " + money(tot-pd) + ".";
      }catch(e){}
    }

    /* ٥) مصروف بند معيّن: «مصاريف الإعلانات كام» */
    var em = q.match(/(?:مصاريف|مصروفات|مصروف)\s+(?:ال)?([\u0600-\u06FF]{3,20})/);
    if(em && /(كام|قد ايه|قدايه|اجمالي|إجمالي)/.test(q)){
      var word = norm(em[1]);
      var hits = (state.expenses || []).filter(function(x){
        return norm(x.title || "").indexOf(word) >= 0 || norm(x.category || "").indexOf(word) >= 0;
      });
      if(hits.length){
        var sum = hits.reduce(function(a,x){ return a + (+x.amount||0); }, 0);
        return "مصاريف " + em[1] + ": " + money(sum) + " في " + hits.length + " بند.";
      }
    }
    return "";
  }
  window.sendChat = function(text){
    try{
      var a = answer(text);
      if(a){
        var t = String(text||"");
        chatMessages.push({ who:"user", text:t });
        var inp = document.getElementById("chatInput"); if(inp) inp.value = "";
        if(typeof aiSayBot === "function") aiSayBot(a, "local");
        else { chatMessages.push({ who:"bot", text:a, source:"local" }); }
        if(typeof renderChatMessages === "function") renderChatMessages();
        return;
      }
    }catch(e){}
    var r = chain.apply(this, arguments);
    try{
      var lastBot = null;
      for(var bi = chatMessages.length - 1; bi >= 0; bi--){
        var mm = chatMessages[bi];
        if(mm && mm.who === "bot" && !mm.thinking && !mm.action){ lastBot = mm; break; }
      }
      if(lastBot){
        var lines = String(lastBot.text || "").split("\n").filter(function(l){ return /^•/.test(l.trim()); });
        listState = (lines.length >= 2) ? { items: lines, shown: Math.min(2, lines.length) } : null;
      }
    }catch(e){}
    return r;
  };
})();

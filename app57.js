/* المساعد: شرح الشاشات والأزرار، توضيح الأسئلة الغامضة، الاعتراف بعدم
   المعرفة، متابعة سؤال بعد سؤال، ومطابقة اسم العميل لو فيه غلطة كتابة.
   ومفيش أي حذف جماعي من الشات: بيطلب تأكيد واضح وبيقول الطريق. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function" || orig.__assist) return;
  function norm(t){
    return (typeof normalizeChatText === "function")
      ? normalizeChatText(t || "") : String(t || "").toLowerCase();
  }
  function say(text){
    if(typeof aiSayBot === "function"){ aiSayBot(text, "local"); return; }
    chatMessages.push({ who:"bot", text:text });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function n(v){ return Number(v) || 0; }
  function m(v){ try{ return (typeof money === "function") ? money(v) : String(v); }catch(e){ return String(v); } }

  var SCREENS = {
    home: "الرئيسية: فيها التذكيرات (اشتراك قرب يخلص أو فلوس قديمة)، الحسابات اللي هتخلص قريب، وتحذير النسخة الاحتياطية، وأزرار سريعة: ＋ حساب رئيسي، ＋ عميل، و«ابعت مواعيد الحسابات لتقويم جوجل».",
    accounts: "حساباتي: الحسابات الرئيسية (مثال: حساب Netflix عائلي). بتشوف فيه الأماكن المشغولة والفاضية، وتاريخ الانتهاء، وتكلفة التجديد، ومنه «＋ حساب رئيسي» تضيف واحد جديد.",
    customers: "عملائي: كل عميل ببياناته واشتراكاته والباقي عليه. من كل عميل تقدر تضيف اشتراك، تعدّل، تحذف، أو تجدد.",
    finance: "المالية: بطاقة الربح (مبيعات − مصروفات − تكلفة الاشتراكات)، وبعدها سطور المبيعات بسعرها ومدفوعها والباقي، وسطور المصروفات. فوق فيه فلتر الفترة: النهاردة، آخر 7 أيام، الشهر ده، الشهر اللي فات، كل الفترة.",
    settings: "الإعدادات: التذكيرات والإشعارات، القفل التلقائي، كود الدولة للواتساب، المنصات والباقات، البوت الذكي (مفتاح Gemini أو Groq)، النسخة الاحتياطية (تصدير/استيراد)، وتغيير الباسورد."
  };
  var BUTTONS = [
    ["حساب رييسي", "زرار «＋ حساب رئيسي» بيفتح فورم الحساب الرئيسي: المنصة، الاسم، الإيميل، عدد الأماكن، تاريخ البداية والانتهاء، وتكلفة التجديد. تكلفة التجديد هي اللي بتتحسب في المالية مرة واحدة للحساب."],
    ["＋ عميل", "زرار «＋ عميل» بيفتح فورم عميل جديد: الاسم ورقم الواتساب. بعد ما تضيفه تقدر تضيفله اشتراك."],
    ["بيع", "زرار «＋ بيع» بيسجّل بيع: الخدمة أو الباقة، العميل (اختياري)، المبلغ، المدفوع، والتاريخ. الباقي بيتحسب لوحده."],
    ["مصروف", "زرار «＋ مصروف» بيسجّل مصروف: الاسم، التصنيف، المبلغ، والتاريخ. المصروف بيقلّل الربح في المالية."],
    ["باقه", "زرار «＋ باقة» بيضيف باقة لمنصة: اسمها وسعرها، وبتستخدمها وقت إضافة اشتراك."],
    ["تقويم", "«ابعت مواعيد الحسابات لتقويم جوجل» بينزّل ملف تقويم فيه تواريخ انتهاء حساباتك الرئيسية."],
    ["نسخه احتياطيه", "«نسخة احتياطية» بتصدّر ملف JSON فيه كل بياناتك، و«استيراد» بيرجّعها على أي جهاز بنفس الباسورد."],
    ["اشعارات", "«تفعيل الإشعارات» بيطلب إذن المتصفح، وبعدها بيجيلك ملخص المتأخرات مرة واحدة في اليوم لما تفتح التطبيق."],
    ["بوت الذكي", "قسم «البوت الذكي» في الإعدادات: بتحط فيه مفتاح Gemini أو Groq، وتختار المزوّد. من غير مفتاح البوت بيجاوب من الجهاز ويقولك إن الرد منه."]
  ];
  function owesTotal(){
    var by = {}, total = 0;
    (state.sales || []).forEach(function(x){
      var r = Math.max(0, n(x.amount) - n(x.paid));
      if(!x.customerName || r <= 0) return;
      by[x.customerName] = (by[x.customerName] || 0) + r;
    });
    (state.subscriptions || []).forEach(function(s){
      if(String(s.status || "") === "cancelled") return;
      var c = (state.customers || []).filter(function(x){ return x.id === s.customerId; })[0];
      if(!c) return;
      var r = Math.max(0, n(s.price) - n(s.paid));
      if(r <= 0) return;
      by[c.name] = (by[c.name] || 0) + r;
    });
    Object.keys(by).forEach(function(k){ total += by[k]; });
    return { by:by, total:total };
  }
  /* أقرب اسم عميل لو الاسم مكتوب بغلطة (خلاد/خالد) */
  function closestCustomer(q){
    function dist(a, b){
      a = a || ""; b = b || "";
      var d = [], i, j;
      for(i = 0; i <= a.length; i++){ d[i] = [i]; }
      for(j = 0; j <= b.length; j++){ d[0][j] = j; }
      for(i = 1; i <= a.length; i++)
        for(j = 1; j <= b.length; j++)
          d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1,
            d[i-1][j-1] + (a.charAt(i-1) === b.charAt(j-1) ? 0 : 1));
      return d[a.length][b.length];
    }
    var STOP = ["مين","عليه","عليهم","فلوس","كام","الاجمالي","اجمالي","مدفعش","دفع","عميل","العميل","على","اللي","لسه","قد","ايه"];
    var words = q.split(/[^ء-يa-z0-9]+/).filter(function(w){ return w.length >= 3 && STOP.indexOf(w) < 0; });
    var best = null, bestScore = 99;
    (state.customers || []).forEach(function(c){
      var nm = norm(c.name || "");
      if(!nm) return;
      words.forEach(function(w){
        var sc = dist(w, nm);
        if(sc < bestScore && sc <= 2){ bestScore = sc; best = c; }
      });
    });
    return bestScore <= 2 ? { customer:best, score:bestScore } : null;
  }
  function reply(q){
    /* شرح شاشة */
    if(/(شاشه|شاشة|صفحه|صفحة)\s*(حساباتي|الرئيسيه|عملائي|الماليه|الاعدادات)/.test(q)){
      if(/حساباتي/.test(q)) return SCREENS.accounts;
      if(/الرييسيه|الرئيسيه/.test(q)) return SCREENS.home;
      if(/عملائي/.test(q)) return SCREENS.customers;
      if(/الماليه/.test(q)) return SCREENS.finance;
      if(/الاعدادات/.test(q)) return SCREENS.settings;
    }
    if(/(الماليه فيها ايه|الماليه فيها ايه|شاشه الماليه|الماليه بتعمل ايه)/.test(q)) return SCREENS.finance;
    if(/(الاعدادات فيها ايه|شاشه الاعدادات|الاعدادات بتعمل ايه)/.test(q)) return SCREENS.settings;
    if(/(الرييسيه فيها ايه|شاشه الرييسيه|الرئيسيه بتعمل ايه)/.test(q)) return SCREENS.home;
    if(/(عملائي بتعمل ايه|شاشه عملائي)/.test(q)) return SCREENS.customers;
    /* شرح زرار */
    if(/(زرار|زر|button)/.test(q)){
      for(var i = 0; i < BUTTONS.length; i++){
        if(q.indexOf(BUTTONS[i][0]) >= 0) return BUTTONS[i][1];
      }
    }
    /* إجمالي المديونية كمتابعة */
    if(/^(وكام الاجمالي|وكام الإجمالي|والاجمالي كام|والإجمالي كام|وكام المجموع|والكل كام|اجمالي كام)/.test(q)){
      var t = owesTotal();
      if(!t.total) return "محدش عليه فلوس دلوقتي — كله متسدد ✅";
      return "إجمالي اللي على العملاء " + m(t.total) + " على " +
        Object.keys(t.by).length + " عميل: " +
        Object.keys(t.by).map(function(k){ return k + " " + m(t.by[k]); }).join("، ");
    }
    /* «امسحه» من غير حاجة محددة */
    if(/^(امسحه|احذفه|امسحها|احذفها|امسح ده|احذف ده|امسح هذا)$/.test(q))
      return "أمسح إيه بالظبط؟ قولي اسم الحاجة (مصروف/بيع/عميل) أو افتح البطاقة اللي عايز تمسحها ودوس حذف.";
    /* حذف جماعي: مرفوض من الشات وبيطلب تأكيد واضح */
    /* «امسح كل المصروفات» مش هنا: ده له مسار بيسأل تأكيد ويسمّي العدد
       والإجمالي (قرار أحمد). الحارس ده للبيانات كلها بس. */
    if(/(امسح|احذف)\s*(كل|جميع)\s*(المبيعات|العملاء|البيانات|الحاجات|حاجه)/.test(q) ||
       /(امسح كل حاجه|امسح كل حاجة|امسح كل البيانات)/.test(q))
      return "مسح كل البيانات مش بحله من الشات — محتاج تأكيد واضح منك لكل سطر. " +
        "تقدر تمسح سطر سطر من المالية (زرار «حذف») أو من بطاقة كل عميل. " +
        "وقبل أي حاجة كبيرة: اعمل نسخة احتياطية من الإعدادات.";
    /* اسم عميل بغلطة كتابة: لازم السؤال يكون عن عميل معيّن، ومش سؤال
       عام زي «مين عليه فلوس» أو «مين مدفعش». */
    if(/^(كام فلوس علي|كام فلوس على|كام علي|كام على|علي|على)\s/.test(q) || /(عليه|عليها)\s*(كام|قد ايه)/.test(q)){
      /* لو الاسم مكتوب صح عندنا، نسيب المسار العادي يجاوب — الحارس ده
         للحالات اللي الاسم فيها مش موجود خالص (غلطة كتابة). */
      var exactHit = false;
      (state.customers || []).forEach(function(cc){
        var nm2 = norm(cc.name || "");
        if(nm2 && nm2.length >= 3 && q.indexOf(nm2) >= 0) exactHit = true;
      });
      if(exactHit) return "";
      var c = closestCustomer(q);
      if(c && c.customer){
        var by = owesTotal().by;
        var nm = c.customer.name || "";
        var due = by[nm] || 0;
        return "مفيش عميل بالاسم ده بالظبط — تقصد " + nm + "؟ " +
          (due > 0 ? "عليه " + m(due) + " لسه." : "ومفيش عليه باقي (0 جنيه) ✅");
      }
    }
    /* أسئلة بره شغل التطبيق: اعتراف صريح */
    if(/(رييس الجمهوريه|رييس مصر|رييس امريكا|الجو|الطقس|مباراه|مباراة|فيلم|اغنيه|أغنية|الدولار|الذهب)/.test(q))
      return "ده مش من شغل التطبيق، وأنا متخصص في عملاءك وفلوسك واشتراكاتك. " +
        "لو عندك سؤال في الشغل أنا معاك.";
    return "";
  }
  var wrapped = function(text){
    try{
      var q = norm(text);
      if(q && typeof state !== "undefined" && state){
        var out = reply(q);
        if(out){
          try{
            chatMessages.push({ who:"user", text:String(text || "") });
            var input = document.getElementById("chatInput");
            if(input) input.value = "";
            if(typeof renderChatMessages === "function") renderChatMessages();
            if(input) input.focus();
          }catch(e){}
          say(out);
          return;
        }
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
  wrapped.__assist = 1;
  window.sendChat = wrapped;
})();

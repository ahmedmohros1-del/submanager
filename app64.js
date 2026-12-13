/* رسالة واحدة فيها كل حاجة: «ضيف العميل دا احمد محمد محسن رقم
   01275573346 منصه سبوتيفاي لمده شهر دفع 53». بدل ما كل كلمة تتحوّل
   لنية لوحدها، هنا بنقرا الرسالة كلها ونجمّع منها الوقائع (اسم، رقم،
   منصة، مدة، مدفوع، سعر) بأي ترتيب، ونسأل بس عن اللي ناقص فعلاً.
   مفيش أي كتابة هنا: كل حاجة بتطلع بطاقة تأكيد. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app64) return;
  window.__app64 = 1;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;
  function norm(t){
    var s = (typeof normalizeChatText === "function") ? normalizeChatText(String(t || "")) : String(t || "");
    return s.replace(/[إأآ]/g, "ا")
      .replace(/[،,.!?:;؛؟\u060C\u061B]/g, " ")
      .replace(/\s+/g, " ").trim();
  }
  var FILLER = ["ضيف","ضيفلي","اضف","اضيف","سجل","سجللي","اعمل","عميل","جديد","دا","ده","دي","العميل",
    "اسمه","اسمها","رقم","رقمه","تليفونه","موبايله","واتساب","الواتساب","منصه","منصة","اشتراك",
    "اشتراكه","علي","على","في","من","لمده","لمدة","مده","مدة","دفع","دفعت","مدفوع","بـ","ب","بسعر",
    "بمبلغ","مبلغ","سعر","جنيه","جنية","ج","و","كمان","عايز","محتاج","ممكن","لو","سمحت","فضلك"];
  function tokens(s){ return s.split(/\s+/).filter(Boolean); }
  /* استخراج الوقائع من الرسالة كلها */
  function parse(text){
    var q = norm(text);
    var f = {};
    var m;
    if((m = q.match(/01\d{9}/))){ f.phone = m[0]; }
    var rest = q.replace(/01\d{9}/g, " ");
    if((m = rest.match(/(?:دفع|دفعت|مدفوع)\s*(\d{1,6})(?!\d)/))){
      f.paid = parseInt(m[1], 10);
      rest = rest.replace(m[0], " ");
    }
    if((m = rest.match(/(?:بـ|ب|بسعر|بمبلغ|مبلغ|سعر)\s*(\d{1,6})(?!\d)/))){
      f.price = parseInt(m[1], 10);
      rest = rest.replace(m[0], " ");
    }
    /* المدة: نفس منطق التطبيق الموجود */
    var dur = {};
    try{ dur = (typeof aiAddFields === "function") ? aiAddFields(rest) : {}; }catch(e){ dur = {}; }
    if(dur.months){ f.months = dur.months; }
    if(dur.days){ f.days = dur.days; }
    if(f.price == null && f.paid != null){
      var rem = rest.match(/(?:الباقي|باقي|متبقي|فاضل)\s*(\d{1,6})(?!\d)/);
      if(rem) f.price = f.paid + parseInt(rem[1], 10);
    }
    if(!f.price && dur.amount && f.paid == null){ f.price = dur.amount; }
    /* الخدمة */
    var svc = "";
    try{ svc = (typeof aiMatchService === "function") ? aiMatchService(rest) : ""; }catch(e){ svc = ""; }
    if(!svc){
      /* منصة مش معروفة للتطبيق: «منصة OSN» — ناخد الاسم زي ما هو */
      var mm = rest.match(/(?:منصه|منصة|اشتراك في|مشترك في|اشتراك)\s+([A-Za-z][A-Za-z0-9+ ]{1,20}|[\u0600-\u06FF]+)/);
      if(mm){
        svc = mm[1].trim();
        if(/^[A-Za-z][A-Za-z0-9+]*$/.test(svc) && svc.length <= 5) svc = svc.toUpperCase();
      }
    }
    if(svc) f.service = svc;
    /* الاسم: من بعد «العميل/اسمه/ضيف» لحد أول علامة تانية */
    var words = tokens(rest), nameWords = [], started = false;
    var skipW = {}, breakW = {};
    ["ضيف","ضيفلي","اضف","اضيف","سجل","سجللي","اعمل","دا","ده","دي","العميل","عميل","جديد",
     "اسمه","اسمها","كمان","عايز","محتاج","ممكن","لو","سمحت","فضلك","و"].forEach(function(w){ skipW[w] = 1; });
    ["رقم","رقمه","تليفونه","موبايله","واتساب","الواتساب","منصه","اشتراك","اشتراكه","علي","في",
     "لمده","مده","دفع","دفعت","مدفوع","بـ","بسعر","بمبلغ","مبلغ","سعر","جنيه","جنية",
     "بقاله","بقالها","بقالي","منذ","قبل","لسه","عندي","عندنا","من","علي","في",
     "اشترك","اشتركت","مشترك","مسجل","خد","عامل","بيدفع","عايز","محتاج"].forEach(function(w){ breakW[norm(w)] = 1; });
    try{
      (typeof aiKnownServiceNames === "function" ? aiKnownServiceNames() : []).forEach(function(n){
        breakW[norm(n)] = 1;
      });
    }catch(e){}
    /* لو فيه «العميل/اسمه/للعميل» في أي مكان، الاسم يبدأ من بعده —
       لأن الرسالة الطويلة بتحط الاسم في النص مش في الأول */
    var trig = -1;
    for(var t = 0; t < words.length; t++){
      if(/^(العميل|عميل|للعميل|اسمه|اسمها)$/.test(norm(words[t]))){ trig = t; }
    }
    if(trig >= 0){
      for(var j = trig + 1; j < words.length; j++){
        var wj = words[j], wjn = norm(wj);
        if(skipW[wjn]) continue;
        if(/^(علي|في|من)$/.test(wjn)){
          var nx = words[j + 1] ? norm(words[j + 1]) : "";
          var nxIsSvc = false;
          try{ nxIsSvc = !!(nx && typeof aiMatchService === "function" && aiMatchService(nx)); }catch(e){}
          if(nxIsSvc || !nx) break;   /* «علي شاهد» = منصة، «ساره علي» = اسم */
        } else if(breakW[wjn] || /^\d+$/.test(wjn)) break;
        nameWords.push(wj);
        if(nameWords.length >= 5) break;
      }
    }
    if(nameWords.length) return finish(f, nameWords);
    for(var i = 0; i < words.length; i++){
      var w = words[i], wn = norm(w);
      if(!started){
        if(skipW[wn] || /^(ضيف|اضف|اضيف|سجل)$/.test(wn)){ started = true; }
        continue;
      }
      if(skipW[wn]) continue;
      if(breakW[wn] || /^\d+$/.test(wn)) break;
      nameWords.push(w);
      if(nameWords.length >= 5) break;
    }
    return finish(f, nameWords);
    function finish(f, arr){
      if(arr.length) f.name = arr.join(" ");
      return f;
    }
    return f;
  }
  window.__app64parse = parse;
  function looksRich(q){
    if(!q || q.split(" ").length < 4) return false;
    var hasPhone = /01\d{9}/.test(q);
    var hasAdd = /(ضيف|اضف|اضيف|سجل|اشترك|مسجل|عميل|اشتراك)/.test(q);
    return hasPhone && hasAdd;
  }
  window.sendChat = function(text){
    try{
      var q = norm(text);
      if(!looksRich(q)) return orig.apply(this, arguments);
      var f = parse(text);
      if(!f.name){
        if(f.service || f.months || f.paid != null){
          try{
            aiPendingAdd = { fields:{ phone:f.phone || "", service:f.service,
              months:f.months || undefined, days:f.days || undefined,
              paid:f.paid, price:f.price }, mode:"subscription", asked:"الاسم" };
          }catch(e){}
          var mn = { who:"bot", text:"تمام" +
            (f.service ? "، الاشتراك على " + f.service : "") +
            (f.phone ? " والرقم " + f.phone : "") +
            (f.price != null ? " والسعر " + f.price + " جنيه" : "") +
            ". اسم العميل إيه؟" };
          chatMessages.push(mn);
          if(typeof renderChatMessages === "function") renderChatMessages();
          return;
        }
        return orig.apply(this, arguments);
      }
      /* عميل + اشتراك مع بعض */
      if(f.service || f.months || f.days || f.paid != null){
        if(!f.service){
          aiEmitAction({ type:"add_customer", name:f.name, phone:f.phone || "", force:false });
          var m1 = { who:"bot", text:"تمام، " + f.name + " ضفته. الاشتراك على أنهي منصة؟" };
          chatMessages.push(m1);
          if(typeof renderChatMessages === "function") renderChatMessages();
          return;
        }
        if(f.price == null){
          /* السعر ناقص: نسأل عليه بس، والباقي محفوظ */
          aiEmitAction({ type:"add_customer", name:f.name, phone:f.phone || "", force:false });
          try{
            aiPendingAdd = { fields:{ name:f.name, phone:f.phone || "", service:f.service,
              months:f.months || undefined, days:f.days || undefined, paid:f.paid },
              mode:"subscription", asked:"السعر" };
          }catch(e){}
          var durTxt = f.months === 1 ? "شهر" : (f.months ? f.months + " شهور" : (f.days ? f.days + " يوم" : ""));
          var m2 = { who:"bot", text:"تمام، سجلت " + f.name + " على " + f.service +
            (durTxt ? " (" + durTxt + ")" : "") +
            (f.paid != null ? " ودفع " + f.paid + " جنيه" : "") + ". السعر الإجمالي كام؟" };
          chatMessages.push(m2);
          if(typeof renderChatMessages === "function") renderChatMessages();
          return;
        }
        var act = { type:"add_subscription", customer:f.name, isNewCustomer:!customerExists(f.name),
          customerPhone:f.phone || "", platform:f.service, price:f.price,
          paidAmount:f.paid == null ? 0 : f.paid };
        if(f.months) act.months = f.months;
        if(f.days) act.days = f.days;
        aiEmitAction({ type:"add_customer", name:f.name, phone:f.phone || "", force:false });
        aiEmitAction(act);
        return;
      }
      /* عميل بس */
      aiEmitAction({ type:"add_customer", name:f.name, phone:f.phone || "", force:false });
      return;
    }catch(e){}
    return orig.apply(this, arguments);
  };
  function customerExists(name){
    try{
      return (state.customers || []).some(function(c){
        return norm(c.name) === norm(name);
      });
    }catch(e){ return false; }
  }
})();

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
    var shortPhone = false;
    if(!f.phone && (m = q.match(/(?:رقم|رقمه|تليفونه|تليفون|موبايله|موبايل|واتساب)\s*(\d{3,10})(?!\d)/))){
      f.phone = m[1];
      shortPhone = true;
      q = q.replace(m[0], " ");
    }
    var rest = q.replace(/01\d{9}/g, " ");
    if(shortPhone) rest = rest.replace(f.phone, " ");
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
    if(!svc){
      var lw = rest.match(/\b([A-Za-z][A-Za-z0-9+]{1,14})\b/);
      if(lw){
        var cand = lw[1];
        if(!/^(the|and|for|with|month|months|year|days)$/i.test(cand)){
          svc = (cand.length <= 5) ? cand.toUpperCase() : cand;
        }
      }
    }
    if(svc) f.service = svc;
    /* الاسم: من بعد «العميل/اسمه/ضيف» لحد أول علامة تانية */
    var words = tokens(rest), nameWords = [], started = false;
    var skipW = {}, breakW = {};
    ["ضيف","ضيفلي","اضف","اضيف","سجل","سجللي","اعمل","دا","ده","دي","العميل","عميل","جديد",
     "اسمه","اسمها","كمان","عايز","محتاج","ممكن","لو","سمحت","فضلك","و",
     "عميلين","اتنين","تاني","والتاني","الثاني","اول","الاول"].forEach(function(w){ skipW[w] = 1; });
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
  /* رسالة فيها أكتر من عميل: بنقسّمها عند الأرقام. الاسم بيبقى آخر كلام
     قبل الرقم، والوقائع (منصة/مدة/دفع/سعر) أول كلام بعد الرقم. */
  function splitMulti(q){
    var phones = q.match(/01\d{9}/g) || [];
    if(phones.length < 2) return null;
    var parts = [], cur = q;
    phones.forEach(function(ph){
      var i = cur.indexOf(ph);
      parts.push(cur.slice(0, i));
      cur = cur.slice(i + ph.length);
    });
    parts.push(cur);
    var skipW = {}, breakW = {};
    ["ضيف","اضف","اضيف","سجل","دا","ده","دي","العميل","عميل","جديد","اسمه","اسمها","كمان","و",
     "عايز","محتاج","ممكن","لو","سمحت","فضلك","عميلين","اتنين","تاني","والتاني","الثاني","اول",
     "الاول"].forEach(function(w){ skipW[norm(w)] = 1; });
    ["رقم","رقمه","تليفونه","موبايله","واتساب","منصه","اشتراك","لمده","مده",
     "دفع","دفعت","مدفوع","بـ","بسعر","بمبلغ","مبلغ","سعر","جنيه","جنية","بقاله","بقالها",
     "اشترك","مشترك","خد","باقي","الباقي"].forEach(function(w){ breakW[norm(w)] = 1; });
    function tailName(txt){
      var ws = tokens(txt), out = [];
      for(var i = ws.length - 1; i >= 0 && out.length < 4; i--){
        var wn = norm(ws[i]);
        if(skipW[wn]) { if(out.length) break; else continue; }
        if(breakW[wn] || /^\d+$/.test(wn)) break;
        out.unshift(ws[i]);
      }
      out = out.filter(function(w){
        var wn = norm(w);
        return !skipW[wn] && !/^(والتاني|التاني|تاني|عميلين|اتنين|الاول|اول)$/.test(wn);
      }).map(function(w){ return w.replace(/^و(?=[\u0600-\u06FF]{2,})/, ""); });
      var restTxt = txt;
      if(out.length) restTxt = txt.slice(0, txt.lastIndexOf(out[0]));
      return { name: out.join(" "), rest: restTxt };
    }
    var segs = [];
    for(var i = 0; i < phones.length; i++){
      var tn = tailName(parts[i]);
      var factsTxt = (i + 1 < parts.length) ? tailName(parts[i + 1]).rest : parts[parts.length - 1];
      var f = parse(tn.name + " " + factsTxt + " " + phones[i]);
      f.name = tn.name;
      f.phone = phones[i];
      segs.push(f);
    }
    return segs;
  }
  window.__app64multi = splitMulti;
  function looksRich(q){
    if(!q || q.split(" ").length < 4) return false;
    var hasPhone = /01\d{9}/.test(q) ||
      /(?:رقم|رقمه|تليفونه|تليفون|موبايله|موبايل|واتساب)\s*\d{3,10}(?!\d)/.test(q);
    var hasAdd = /(ضيف|اضف|اضيف|سجل|اشترك|مسجل|عميل|اشتراك)/.test(q);
    return hasPhone && hasAdd;
  }
  /* «بيفكر…» عالقة (طلب موديل اتعلّق أو اتقطع) كانت بتقفل الإرسال:
     أي رسالة جديدة بترفض وتفضل في خانة الكتابة. بنفكّها لو عدّى وقت
     معقول من غير أي تحديث. */
  function clearStuckThinking(){
    try{
      if(typeof chatMessages === "undefined" || !chatMessages) return;
      var now = Date.now(), stale = false, think = [];
      chatMessages.forEach(function(m){
        if(m && m.thinking){
          think.push(m);
          if(!m.__t0) m.__t0 = now;
          if(now - m.__t0 > 40000) stale = true;
        }
      });
      if(!think.length){
        if(typeof chatBusy !== "undefined" && chatBusy){
          chatBusy = false;
          if(typeof setChatBusy === "function") setChatBusy(false);
        }
        return;
      }
      if(!stale) return;
      chatMessages = chatMessages.filter(function(m){
        if(!m || !m.thinking) return true;
        return String(m.text || "").trim() !== "" && String(m.text || "").indexOf("بيفكر") < 0;
      });
      if(typeof chatBusy !== "undefined") chatBusy = false;
      if(typeof setChatBusy === "function") setChatBusy(false);
      if(typeof renderChatMessages === "function") renderChatMessages();
    }catch(e){}
  }
  window.__smClearStuck = clearStuckThinking;
  /* لما app64 بيجاوب بنفسه، لازم يعمل نفس اللي sendChat الأصلي بيعمله:
     يضيف رسالة المستخدم في الشات ويفضّي خانة الكتابة. */
  function startUser(t){
    try{
      if(window.__smNoUserEcho) return;
      chatMessages.push({ who:"user", text:String(t || "") });
      var inp = document.getElementById("chatInput");
      if(inp) inp.value = "";
      if(typeof renderChatMessages === "function") renderChatMessages();
    }catch(e){}
  }
  window.sendChat = function(text){
    try{ clearStuckThinking(); }catch(e){}
    try{
      var q = norm(text);
      /* نفي الإضافة: «مش عايز أضيف حاجة، بس قولي كام عميل عندي» —
         مينفعش يتعمل عميل من جملة فيها نفي. بنجاوب السؤال بس. */
      if(/(مش عايز|مش عاوز|مش محتاج|مش هضيف|مش هسجل|بلاش|متبلاش|مفيش داعي)\s*(أضيف|اضيف|تضيف|نسجل|تسجل|أسجل|اسجل)/.test(q)){
        startUser(text);
        var negReply = "";
        if(/كام عميل|عدد العملاء|كام واحد/.test(q)){
          var nc = (state.customers || []).length;
          negReply = "عندك " + (nc === 1 ? "عميل واحد" : (nc === 2 ? "عميلين" : nc + (nc >= 3 && nc <= 10 ? " عملاء" : " عميل")));
        } else {
          negReply = "تمام، مش هسجل حاجة. تحب تعرف إيه؟";
        }
        chatMessages.push({ who:"bot", text:negReply });
        if(typeof renderChatMessages === "function") renderChatMessages();
        return;
      }
      /* «عايز أمسح عميل» من غير اسم: نسأل عن الاسم محلياً بدل رسالة
         «محتاج البوت الذكي» — المسح نفسه بيتم ببطاقة تأكيد على الجهاز. */
      if(/^(عايز|عاوز|محتاج|ممكن|نفسي|خليني|عايزه)?\s*(امسح|احذف|احدف|شيل|الغي)\s*(عميل|اشتراك|مصروف|حساب|حاجه)?\s*$/.test(q)){
        startUser(text);
        var dq = { who:"bot", text:"تحب أمسح مين؟ اكتب اسم العميل أو الاشتراك وأنا أطلعلك بطاقة تأكيد قبل أي مسح." };
        chatMessages.push(dq);
        if(typeof renderChatMessages === "function") renderChatMessages();
        return;
      }
      /* رسالة جديدة فيها أمر إضافة صريح = طلب جديد، مش إجابة على سؤال
         قديم. بنمسح أي نية معلّقة عشان ميتسرّبش من رسالة فاتت. */
      if(/^(ضيف|اضيف|أضيف|اضف|أضف|سجل|سجللي|احدف|امسح|احذف)\s/.test(q) ||
         /^(عايز|عاوز|محتاج|ممكن)\s+(اضيف|أضيف|اسجل|أسجل|تضيف|تسجل)/.test(q)){
        try{
          if(typeof aiPendingAdd !== "undefined") aiPendingAdd = null;
          if(typeof aiPendingPay !== "undefined") aiPendingPay = null;
          if(typeof aiPendingSale !== "undefined") aiPendingSale = null;
          if(typeof chatAsk !== "undefined") chatAsk = null;
        }catch(e){}
      }
      /* «سجل بيع لخالد شاهد 500 دفع 200» — بيع خدمة (جديدة أو قديمة) لعميل.
         التطبيق كان بيتعامل معاها كدفعة على اشتراك، ولو العميل مش عنده
         الخدمة دي كان يسأل «الدفعة على إيه؟» بدل ما يطلع بطاقة بيع. */
      /* لو الرسالة فيها مصروف كمان أو سؤال في الآخر، مش بناخدها كأمر بيع
         لوحده — البند بيسيبها للمسار اللي بيجاوب السؤال ويسجّل الاتنين. */
      if(/(^|\s)بيع(\s|$)/.test(q) && /\d/.test(q) && !/مصروف|مصاريف/.test(q)){
        var sm = q.match(/(?:^|\s)ل(?:ـ)?\s*([\u0600-\u06FF]+(?:\s+[\u0600-\u06FF]+)?)(?=\s|$)/);
        var svc = "";
        try{ svc = (typeof aiMatchService === "function") ? aiMatchService(q) : ""; }catch(e){}
        var paidM = q.match(/(?:دفع|دفعت|مدفوع)\s*(\d{1,6})(?!\d)/);
        var paid = paidM ? parseInt(paidM[1], 10) : null;
        var restNums = q.replace(paidM ? paidM[0] : "", " ").match(/\d{1,6}/g) || [];
        var amount = restNums.length ? parseInt(restNums[0], 10) : null;
        var custName = sm ? sm[1].trim().replace(/^ل/, "") : "";
        if(custName && svc && norm(custName).indexOf(norm(svc)) === 0) custName = "";
        if(svc && amount){
          startUser(text);
          var saleAct = { type:"add_sale", service:svc, amount:amount, paidAmount:paid == null ? 0 : paid };
          if(custName) saleAct.customer = custName;
          aiEmitAction(saleAct);
          return;
        }
      }
      if(!looksRich(q)) return orig.apply(this, arguments);
      var multi = null;
      try{ multi = splitMulti(q); }catch(e){ multi = null; }
      if(multi && multi.length >= 2){
        var good = multi.filter(function(x){
          return x.name && x.name.split(" ").length <= 4 && x.service && x.price != null;
        });
        if(good.length < 2 || good.length !== multi.length){
          startUser(text);
          var mq = { who:"bot", text:"الرسالة فيها " + multi.length + " أرقام — أسجل كل عميل لوحده. أبدأ بمين؟ اكتب اسمه ورقمه." };
          chatMessages.push(mq);
          if(typeof renderChatMessages === "function") renderChatMessages();
          return;
        }
        if(good.length < 2 || good.length !== multi.length){
          var mq = { who:"bot", text:"الرسالة فيها " + multi.length + " أرقام — أسجل كل عميل لوحده. أبدأ بمين؟ اكتب اسمه ورقمه." };
          chatMessages.push(mq);
          if(typeof renderChatMessages === "function") renderChatMessages();
          return;
        }
        if(good.length >= 2 && good.length === multi.length){
          startUser(text);
          good.forEach(function(x){
            aiEmitAction({ type:"add_customer", name:x.name, phone:x.phone || "", force:longerVariant(x.name) });
            if(x.service && x.price != null){
              var a = { type:"add_subscription", customer:x.name, isNewCustomer:!customerExists(x.name),
                customerPhone:x.phone || "", platform:x.service, price:x.price,
                paidAmount:x.paid == null ? 0 : x.paid };
              if(x.months) a.months = x.months;
              if(x.days) a.days = x.days;
              aiEmitAction(a);
            }
          });
          return;
        }
      }
      var f = parse(text);
      if(!f.name){
        if(f.service || f.months || f.paid != null){
          startUser(text);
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
        startUser(text);
        if(!f.service){
          aiEmitAction({ type:"add_customer", name:f.name, phone:f.phone || "", force:false });
          var m1 = { who:"bot", text:"تمام، جهزت بطاقة إضافة " + f.name + " (لسه مستنية تنفيذك). الاشتراك على أنهي منصة؟" };
          chatMessages.push(m1);
          if(typeof renderChatMessages === "function") renderChatMessages();
          return;
        }
        if(f.price == null){
          /* السعر ناقص: نسأل عليه بس، والباقي محفوظ */
          aiEmitAction({ type:"add_customer", name:f.name, phone:f.phone || "", force:longerVariant(f.name) });
          try{
            aiPendingAdd = { fields:{ name:f.name, phone:f.phone || "", service:f.service,
              months:f.months || undefined, days:f.days || undefined, paid:f.paid },
              mode:"subscription", asked:"السعر" };
          }catch(e){}
          var durTxt = f.months === 1 ? "شهر" : (f.months ? f.months + " شهور" : (f.days ? f.days + " يوم" : ""));
          var m2 = { who:"bot", text:"تمام، جهزت بطاقة " + f.name + " على " + f.service +
            (durTxt ? " (" + durTxt + ")" : "") + " — لسه مستنية تنفيذك.\n" +
            (f.paid != null ? "والدفع " + f.paid + " جنيه هيتحفظ على الاشتراك كمدفوع. " : "") + "سعر الاشتراك كله كام؟" };
          chatMessages.push(m2);
          if(typeof renderChatMessages === "function") renderChatMessages();
          return;
        }
        var act = { type:"add_subscription", customer:f.name, isNewCustomer:!customerExists(f.name),
          customerPhone:f.phone || "", platform:f.service, price:f.price,
          paidAmount:f.paid == null ? 0 : f.paid };
        if(f.months) act.months = f.months;
        if(f.days) act.days = f.days;
        aiEmitAction({ type:"add_customer", name:f.name, phone:f.phone || "", force:longerVariant(f.name) });
        aiEmitAction(act);
        return;
      }
      /* عميل بس */
      startUser(text);
      aiEmitAction({ type:"add_customer", name:f.name, phone:f.phone || "", force:longerVariant(f.name) });
      return;
    }catch(e){}
    return orig.apply(this, arguments);
  };
  /* «ساره» موجود ووصل «ساره علي»: الاسم الأطول = عميل تاني، مش نفس الحد
     اللي بنسأل عليه. بنمرّره force عشان ميسألش، والبطاقة بتوضّح الاسم. */
  function longerVariant(name){
    var nn = norm(name);
    try{
      return (state.customers || []).some(function(c){
        var cn = norm(c.name);
        return cn && cn !== nn && nn.indexOf(cn + " ") === 0;
      });
    }catch(e){ return false; }
  }
  function customerExists(name){
    try{
      return (state.customers || []).some(function(c){
        return norm(c.name) === norm(name);
      });
    }catch(e){ return false; }
  }
})();

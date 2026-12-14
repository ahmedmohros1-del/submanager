/* بناء بيانات البوت والتعليمات — اتفصل من app2.js وبيتحمّل بعده. */
function buildAiDataSummary(question, light){
  var today = todayStr();
  var monthFirst = today.slice(0,8) + "01", monthLast = endOfMonthStr(today);
  var q = normalizeChatText(question || "");
  /* السؤال بيحدد الأجزاء اللي بتتبعت: فلوس، انتهاءات، حسابات،
     عملاء، أو طلب قائمة كاملة. */
  var wants = {
    money: aiHasAny(q, ["فلوس","مبلغ","مدفوع","باقي","متبقي","مكسب","ربح",
      "مصروف","مصاريف","ايراد","تحصيل","سعر","دفع","خصم","تكلفه",
      "price","paid","profit","expense","remaining","cost"]),
    expiry: aiHasAny(q, ["ينتهي","بتخلص","بتنتهي","هيخلص","تجديد","جدد","قرب",
      "expire","renew"]),
    accounts: aiHasAny(q, ["حساب","حسابات","اماكن","مكان","سعه","seats","account"]),
    subs: aiHasAny(q, ["اشتراك","اشتراكات","مشترك","subscri"]),
    customers: aiHasAny(q, ["عميل","عملاء","عملائي","customer","كستمر"]),
    list: aiHasAny(q, ["كل","جميع","قايمه","اعرض","وريني","اذكر","عدد","list","all"]),
    remain: aiHasAny(q, ["باقي","متبقي","عليه","مديون","مستحق","remaining"])
  };
  var tot = { cust:state.customers.length, acc:state.accounts.length,
    subActive:0, subExpired:0, subCancelled:0,
    monthSales:0, monthPaid:0, monthCount:0, monthCost:0,
    totalRemain:0, expiring7:0, accExpiring7:0, freeSeats:0 };
  var matchedCustIds = {}, matchedAny = false;
  state.customers.forEach(function(c){
    if(aiRowMatch(q, c.name)){ matchedCustIds[c.id] = 1; matchedAny = true; }
  });
  var custList = state.customers.map(function(c){
    /* إجمالي الباقي على العميل محسوب من اشتراكاته، عشان أسئلة
       «عليه كام؟» تتفهم من الداتا نفسها مش من تخمين. */
    var owed = state.subscriptions.reduce(function(sum, s){
      if(s.customerId !== c.id || s.status === "cancelled") return sum;
      return sum + Math.max(0, num(s.price) - num(s.paid));
    }, 0);
    /* اللي بيروح للمزوّد: الاسم والباقي بس. مفيش تليفون ولا ملاحظات
       (بيانات تواصل وحرية نص مش محتاجها عشان يجاوب). */
    return { id:c.id, owed:owed, row:[c.name || "", owed] };
  });
  var platList = state.platforms.map(function(p){
    var plans = (p.plans || []).map(function(pl){
      return [pl.name || "", (pl.durValue || 1) + " " +
        (pl.durUnit === "days" ? "يوم" : "شهر"),
        num(pl.price), num(pl.cost), pl.seats == null ? null : pl.seats];
    });
    return [p.name || "", p.active === false ? 0 : 1, plans];
  });
  var accList = state.accounts.slice()
    .sort(function(a,b){ return a.end < b.end ? -1 : 1; })
    .map(function(a){
      var used = accountOccupancy(a.id, null);
      var free = a.seats == null ? null : Math.max(0, a.seats - used);
      var st = a.status === "paused" ? "موقوف"
        : (a.end < today ? "منتهي" : "شغال");
      if(st === "شغال"){
        if(free != null) tot.freeSeats += free;
        if(a.end <= addDays(today,7)) tot.accExpiring7++;
      }
      return { row:[accountPlatformName(a), a.name || "", a.end || "",
        a.seats == null ? null : a.seats, used, free,
        num(a.renewalCost), st] };
    });
  var histList = [];
  var subList = state.subscriptions.slice()
    .sort(function(a,b){ return a.end < b.end ? -1 : 1; })
    .map(function(s){
      var cust = findCustomer(s.customerId);
      var acc = s.accountId ? findAccount(s.accountId) : null;
      var name = cust ? cust.name : (s.customerName || "");
      var remain = Math.max(0, num(s.price) - num(s.paid));
      var st = s.status === "cancelled" ? "ملغي"
        : (s.end < today ? "منتهي" : "شغال");
      if(st === "شغال"){
        tot.subActive++;
        if(s.end <= addDays(today,7)) tot.expiring7++;
      } else if(st === "منتهي") tot.subExpired++;
      else tot.subCancelled++;
      if(st !== "ملغي") tot.totalRemain += remain;
      (s.history || []).forEach(function(h){
        histList.push({ custId:s.customerId, date:h.date || "",
          row:[name, subPlatformName(s), h.date || "", h.type || "",
            num(h.price), num(h.cost), num(h.paid)] });
        if(h.date && h.date >= monthFirst && h.date <= monthLast){
          tot.monthSales += num(h.price);
          tot.monthPaid += num(h.paid);
          tot.monthCost += num(h.cost);
          if(h.type !== "دفع") tot.monthCount++;
        }
      });
      if(!s.history || !s.history.length){
        if(s.start && s.start >= monthFirst && s.start <= monthLast){
          tot.monthSales += num(s.price);
          tot.monthPaid += num(s.paid);
          tot.monthCost += num(s.cost);
          tot.monthCount++;
        }
      }
      return { custId:s.customerId, remain:remain, active:st === "شغال",
        row:[name, subPlatformName(s), s.planName || "", s.start || "",
          s.end || "", num(s.price), num(s.cost), num(s.paid), remain, st,
          acc ? acc.name : ""] };
    });
  /* الفلوس كلها من نفس الحساب اللي الشاشات بتستخدمه، عشان رقم
     البوت ورقم شاشة المالية ميتعارضوش أبداً. */
  var fin = null;
  try{
    fin = financeTotals({ from: monthFirst, to: monthLast, label: "الشهر ده" });
  }catch(e){ fin = null; }
  if(fin){
    tot.monthSales = fin.sales;
    tot.monthPaid = fin.paid;
    tot.monthRemain = fin.owed;
    tot.monthExpenses = fin.expTotal;
    tot.monthProfit = fin.profit;
  } else {
    tot.monthRemain = Math.max(0, tot.monthSales - tot.monthPaid);
    tot.monthExpenses = (state.expenses || []).reduce(function(sum, e){
      return e.date && e.date >= monthFirst && e.date <= monthLast
        ? sum + num(e.amount != null ? e.amount :
            (e.cost != null ? e.cost : e.price)) : sum;
    }, 0);
    tot.monthProfit = tot.monthSales - tot.monthExpenses;
  }
  tot.monthOwed = tot.monthRemain;
  var expList = (state.expenses || []).map(function(e){
    return { date:e.date || "", row:[e.title || e.name || "", e.category || "", e.date || "",
      num(e.amount != null ? e.amount : (e.cost != null ? e.cost : e.price))] };
  });
  /* ---- الاختيار: بس اللي السؤال محتاجه، وبحد أقصى لكل قايمة ---- */
  var custRows = [], accRows = [], subRows = [], histRows = [], expRows = [];
  var includeAllCust = wants.customers && (wants.list || !matchedAny);
  custList.forEach(function(c){
    if(custRows.length >= 60) return;
    if(matchedCustIds[c.id] || includeAllCust) custRows.push(c.row);
  });
  if(wants.accounts || wants.expiry || (wants.list && !matchedAny)){
    accList.slice(0, 30).forEach(function(a){ accRows.push(a.row); });
  }
  var pickedSubs = [];
  if(matchedAny)
    pickedSubs = subList.filter(function(s){ return matchedCustIds[s.custId]; });
  if(!pickedSubs.length && wants.remain)
    pickedSubs = subList.filter(function(s){ return s.remain > 0; })
      .sort(function(a,b){ return b.remain - a.remain; });
  if(!pickedSubs.length && wants.expiry)
    pickedSubs = subList.filter(function(s){ return s.active; });
  if(!pickedSubs.length && wants.subs && wants.list)
    pickedSubs = subList.slice();
  if(!pickedSubs.length && wants.subs)
    pickedSubs = subList.filter(function(s){ return s.active; });
  if(!pickedSubs.length)
    pickedSubs = subList.filter(function(s){ return s.active; }).slice(0, 8);
  pickedSubs.slice(0, 40).forEach(function(s){ subRows.push(s.row); });
  if(matchedAny || wants.money){
    var histPick = matchedAny
      ? histList.filter(function(h){ return matchedCustIds[h.custId]; })
      : histList.slice().sort(function(a,b){ return a.date < b.date ? 1 : -1; });
    histPick.slice(0, matchedAny ? 25 : 30).forEach(function(h){
      histRows.push(h.row);
    });
    expList.slice().sort(function(a,b){ return a.date < b.date ? 1 : -1; })
      .slice(0, 20).forEach(function(e){ expRows.push(e.row); });
  }
  var saleList = (state.sales || []).slice().sort(function(a,b){
    return (a.date || "") < (b.date || "") ? 1 : -1;
  }).map(function(x){
    return [x.customerName || "", x.service || "", x.date || "",
      num(x.amount), num(x.paid)];
  });
  var facts = null;
  try{ facts = aiFinanceFacts(); }catch(e){ facts = null; }
  /* light bundle: totals only, no customer or account lists */
  if(light){
    return { t: today, cur: (state.settings && state.settings.currency) || "جنيه", tot: tot };
  }
  var out = {
    t: today,
    cur: (state.settings && state.settings.currency) || "جنيه",
    facts: facts,
    tot: tot,
    n: { cust: custList.length, acc: accList.length, sub: subList.length,
      hist: histList.length, exp: expList.length, sale: saleList.length },
    plat: platList
  };
  /* الأجزاء الفاضية مبتتبعتش خالص عشان الطلب يفضل صغير. */
  if(custRows.length) out.cust = custRows;
  if(accRows.length) out.acc = accRows;
  if(subRows.length) out.sub = subRows;
  if(histRows.length) out.hist = histRows;
  if(expRows.length) out.exp = expRows;
  if(saleList.length && (wants.money || matchedAny)) out.sale = saleList.slice(0, 30);
  return out;
}
/* آخر سؤال ورد قبله للسياق (عشان «وطب بكره؟» تتفهم) + السؤال الحالي،
   وردود البوت القديمة مقصوصة عشان متكبّرش الطلب على الفاضي.
   نفس السياق بيروح للمزوّدين، كل واحد بصيغته. */
function buildAiTurns(){
  var turns = [];
  /* بطاقات التنفيذ بتتحوّل لسطر قصير في السياق، عشان «وخلّيها ٢٠٠»
     أو «نفس العميل» يلاقي اللي قبله حتى لو كان أمر اتنفّذ. */
  function push(role, text){
    text = String(text || "").trim();
    if(!text) return;
    if(turns.length && turns[turns.length-1].role === role)
      turns[turns.length-1].text += "\n" + text;
    else
      turns.push({ role:role, text:text });
  }
  chatMessages.forEach(function(m){
    if(m.thinking) return;
    if(m.action){
      var lines = String(m.preparedSummary || m.text || "").split("\n");
      var head = lines.slice(0, 3).join(" · ");
      var tag = m.actionState === "done" ? "(اتنفّذت: "
        : (m.actionState === "cancelled" ? "(اتلغت: " : "(بطاقة معلّقة لسه ما اتنفذتش: ");
      /* أرقام التليفون مبتطلعش للنموذج: بيانات تواصل مش محتاجها */
      var headSafe = head.replace(/\b0?1\d{9}\b/g, "•••").replace(/\b\d{11}\b/g, "•••");
      push("model", tag + headSafe.slice(0, 160) + ")");
      return;
    }
    push(m.who === "user" ? "user" : "model", m.text);
  });
  /* آخر 12 دور وكل دور مقصوص عند 800 حرف. */
  turns = turns.slice(-12);
  while(turns.length && turns[0].role === "model") turns.shift();
  turns.forEach(function(turn){
    var cap = 800;
    if(turn.text.length > cap) turn.text = turn.text.slice(0, cap) + "…";
  });
  return turns;
}
/* تعليمات البوت كاملة واحدة للمزوّدين: البيانات كاملة، منع جملة
   الترحيب، أوامر [[ACTION]]، والأسئلة العامة بره التطبيق. */
function aiBundleKind(text){
  var q = normalizeChatText(text || "").trim();
  if(!q) return "chat";
  /* أمر تنفيذ صريح */
  var cmd = /^(ضيف|ضيفلي|أضف|اضف|سجل|سجللي|اعمل|عدل|غير|احذف|امسح|الغي|جدد|جددلي|رجع|حول)/.test(q) ||
    /(^|\s)(سجل بيع|سجل مصروف|سجل دفعة|ضيف عميل|ضيف اشتراك|جدد اشتراك|الغي اشتراك|عدل اشتراك)(\s|$)/.test(q) ||
    /(عايز|عاوز|محتاج|ممكن)\s+(اضيف|أضيف|اضف|أضف|اسجل|أسجل|اعدل|أعدل|امسح|أمسح|الغي|ألغي|جدد)/.test(q);
  if(cmd) return "command";
  /* قرار أحمد: مفيش رد من الجهاز، فالبطاقة بقت لازم تطلع من الموديل — يعني
     الرسالة لازم تتصنّف أمر عشان الموديل ياخد قواعد الأوامر. الصيغ دي كانت
     بتتصنّف «سؤال بيانات» فمفيش بطاقة تطلع خالص. */
  var hypo = /(لو|كام|قد ايه|قدايه|اتحصل|هيفضل|يفضل|هيبقى|يبقى|هتتحصل|المجموع|اجمالي|إجمالي|ازاي|إزاي|تتحسب|الزياده|الزيادة|يعني ايه)/.test(q);
  var writeLike =
    /(^|\s)(صرفت|اشتريت|دفعت مصروف|دفعت ايجار|دفعت اجار)(\s|$)/.test(q) ||
    /(^|\s)[\u0600-\u06FF]{2,15}\s*(دفع|دفعت|حولت|حولتلك|سدد|سددت)\s*(\d|النص|نصف)/.test(q) ||
    /(^|\s)دفع\s*(ل|لـ)\s*[\u0600-\u06FF]{2,15}\s*\d/.test(q) ||
    /(عايز|عاوز|محتاج|ممكن)\s*(يشترك|تشترك|يعمل اشتراك|هيعمل اشتراك|اشترك)/.test(q);
  if(writeLike && !hypo) return "command";
  /* أي كلمة من كلام الشغل معناها سؤال بيانات، مهما كانت الصياغة */
  var biz = /(اشتراك|اشتراكات|عميل|عملاء|مبلغ|فلوس|جنيه|تاريخ|بدايه|بداية|منصه|منصة|تجديد|ربح|مبيعات|مصروف|مصاريف|حساب|حسابات|باقه|باقة|دفع|دفعه|دفعة|سعر|باقي|متبقي|عليه|عليها|بيخلص|هيخلص|ينتهي|شاهد|نتفلكس|يوتيوب|سبوتيفاي|تود|انجوي|قايمه|قائمة|سجل)/.test(q);
  if(biz) return "data";
  /* رد قصير على سؤال البوت نفسه (اسمه محمود / شهرين / 200) بيكمّل أمر،
     مش كلام عادي — لازم ياخد حزمة الأوامر عشان الموديل يطلع البطاقة. */
  var awaitingAnswer = false;
  try{
    if(typeof aiPendingAdd !== "undefined" && aiPendingAdd) awaitingAnswer = true;
    if(typeof aiPendingPay !== "undefined" && aiPendingPay) awaitingAnswer = true;
    if(!awaitingAnswer){
      for(var bi = chatMessages.length - 1; bi >= 0; bi--){
        var bm = chatMessages[bi];
        if(!bm || bm.thinking) continue;
        if(bm.who === "bot"){
          awaitingAnswer = /[?؟]\s*$/.test(String(bm.text || ""));
          break;
        }
      }
    }
  }catch(e){}
  /* أي رد على سؤال البوت (أو على أمر ناقص) هو تكملة أمر — مهما كانت
     كلماته وقصرها: «عميل جديد»، «محمود»، «01000000002». */
  if(awaitingAnswer) return "command";
  /* محادثة: قائمة ضيقة بس — تحية، شكر، سلام، إزيك، كلمة مجاملة قصيرة */
  var chatOnly = /^(اهلا|أهلا|اهلاً|أهلاً|هاي|هالو|هلا|مرحبا|السلام عليكم|صباح الخير|مساء الخير|ازيك|ازيك يا|اخبارك|عامل ايه|عامله ايه|عامل ايه يا|ايه الاخبار|تمام|ماشي|طيب|حاضر|اوك|أوك|شكرا|شكراً|متشكر|تسلم|ربنا يخليك|سلام|باي|يلا سلام|تصبح علي خير|صباح الفل|نورت|حبيبي|يا صاحبي|الحمد لله|كويس|جميل|عظيم|اه|ايوه|لأ|لا)(\s|$)/.test(q);
  if(chatOnly && q.split("\s+").length <= 5) return "chat";
  /* الافتراضي: سؤال بيانات، عشان ما يتبعتش سؤال شغل من غير البيانات */
  return "data";
}
var AI_ACTION_RULES =
    "التنفيذ: لو المستخدم طلب تنفيذ حاجة من دول بس — إضافة أو تعديل أو حذف حساب رئيسي أو عميل أو اشتراك أو منصة أو خطة، " +
    "تجديد اشتراك، إلغاء اشتراك، تسجيل دفع أو جزء من مبلغ — رد بصيغة الأوامر دي من غير أي كلام قبلها أو بعدها: " +
    "[[ACTION]]{JSON}[[/ACTION]] لو طلب أمر واحد بس رد بكتلة واحدة بس، ولو طلب أكتر من أمر في نفس الرسالة " +
    "رد بكتلة منفصلة لكل أمر بالترتيب اللي طلبه، لحد 5 أوامر في الرسالة الواحدة، وكل كتلة فيها أمر واحد بس. " +
    "مثال: لو طلب إضافة عميل واشتراكه مع بعض، رد بكتلة add_customer الأول وبعدها كتلة add_subscription لنفس العميل. " +
    "ومتكررش نفس الأمر مرتين، ومتضيفش أي أمر إضافي من عندك مطلبوش صراحة: لو قال ضيف عميل بس، ده add_customer لوحده من غير اشتراك. " +
    "ولو الرسالة فيها خطوتين في جملة واحدة (زي «سجل بيع لخالد ٥٠٠ ودفع ٢٠٠») طلّع كتلتين بالترتيب: " +
    "add_sale بالمبلغ الكامل 500 وpaidAmount 200 — مش sale_payment منفصلة — إلا لو طلب الدفعة على بيع قديم صراحة. " +
    "ولو قال «ودفع 200» بعد ما سجلت بيع قبلها في نفس المحادثة، استخدم sale_payment على نفس البيع. " +
    "والـJSON فيه type واحد من: " +
    "add_customer{name,phone,force} أو edit_customer{customer,newName,phone,notes} أو delete_customer{customer} أو " +
    "add_account{platform,name,end,seats,renewalCost,email,force} أو " +
    "edit_account{account,platform,newName,newPlatform,email,end,seats,renewalCost,status,notes} أو " +
    "delete_account{account,platform} أو " +
    "add_subscription{customer,platform,plan,months,days,start,end,price,paidAmount,account,isNewCustomer,customerPhone} أو " +
    "edit_subscription{customer,platform,price,paidAmount,end,account,clearAccount} أو " +
    "cancel_subscription{customer,platform} أو delete_subscription{customer,platform} أو " +
    "renew_subscription{customer,platform,months,days,end,price,paidFull,paidAmount} أو " +
    "record_payment{customer,platform,amount} أو " +
    "add_sale{customer,service,amount,paidAmount,date} أو sale_payment{customer,service,amount} أو " +
    "add_expense{title,category,amount,date} أو delete_sale{customer,service} أو " +
    "add_platform{name,planName,price,cost,months,days,seats} أو edit_platform{platform,newName,active} أو " +
    "delete_platform{platform} أو add_plan{platform,name,price,cost,months,days,seats} أو " +
    "edit_plan{platform,plan,newName,price,cost,months,days,seats} أو delete_plan{platform,plan}. " +
    "التعديل والحذف والإلغاء بس لو طلبهم صراحة، وحدّد الهدف بالاسم زي ما هو في البيانات ومعاه المنصة لو معروفة. " +
    "في التعديل الحقل اللي مش هيتغير null، والنص الفاضي يعني امسح القيمة (رقم أو بريد أو ملاحظة)، " +
    "وseats=0 يعني أماكن من غير حد، وstatus يا active يا paused، وclearAccount=true يعني شيل الاشتراك من حسابه الرئيسي. " +
    "الحقول اللي مش مذكورة حطها null ومتخترعش أرقام ولا تواريخ ولا أسماء: price=null لو السعر مش مذكور، " +
    "paidAmount=null لو الدفع مش مذكور، ولو دفع كله paidAmount=price ولو مدفعش paidAmount=0 ولو دفع جزء paidAmount=المبلغ. " +
    "في التجديد price=null يعني نفس السعر، وpaidFull=false لو مدفعش وtrue لو دفع أو مش مذكور. " +
    /* قرار أحمد (14 ديسمبر): رسالة واحدة فيها كذا حقل -> استخرجهم كلهم. */
    "قاعدة صريحة: أي حقل مذكور في رسالة المستخدم (اسم، رقم، منصة، مدة، مبلغ مدفوع، تاريخ) " +
    "بتاخده منها ومتسألش عنه أبداً، وتسأل بس عن الحقل الناقص فعلاً. " +
    "مثال: «ضيف العميل دا احمد محمد محسن رقم 01275573346 منصه سوبتيفاي لمده شهر دفع 53» — " +
    "الاسم احمد محمد محسن، الرقم 01275573346، المنصة Spotify (سبوتيفاي)، المدة شهر، المدفوع 53، والسعر مش مذكور. " +
    "الرد الصح كتلتين: [[ACTION]]{\"type\":\"add_customer\",\"name\":\"احمد محمد محسن\",\"phone\":\"01275573346\"}[[/ACTION]]" +
    "[[ACTION]]{\"type\":\"add_subscription\",\"customer\":\"احمد محمد محسن\",\"customerPhone\":\"01275573346\",\"isNewCustomer\":true,\"platform\":\"Spotify\",\"months\":1,\"price\":null,\"paidAmount\":53}[[/ACTION]] " +
    "وبعد الكتلتين بس تسأل سؤال واحد عن سعر الاشتراك كله. " +
    "isNewCustomer=true بس لو ده أمر add_subscription لوحده لعميل جديد من غير كتلة add_customer قبله في نفس الرد، " +
    "ولو فيه كتلة add_customer للعميل نفسه قبلها خلي isNewCustomer=false. " +
    "force=true بس لو أكّد الإضافة بعد ما قلتله إن الاسم موجود أصلاً. " +
    "التواريخ بصيغة YYYY-MM-DD واحسب النسبي منها من t، والمدة months أو days. " +
    "لو معلومة أساسية ناقصة (اسم العميل أو المنصة أو مبلغ الدفع أو تاريخ انتهاء الحساب الرئيسي أو إيه اللي هيتعدّل بالظبط) " +
    "أو الهدف ملتبس بين أكتر من حد أو مش موجود، اسأل سؤال واحد قصير ومتطلعش ACTION ومتخمّنش. " +
    "add_sale لتسجيل بيع جديد (الخدمة أو الباقة في service، والمبلغ في amount، والمدفوع في paidAmount، والتاريخ في date أو null يعني النهارده)، " +
    "وsale_payment لتسجيل دفعة على بيع موجود، وadd_expense لتسجيل مصروف (العنوان في title، والتصنيف في category أو null). " +
    "الأسئلة والاستفسارات رد نصي عادي من غير ACTION أبداً، ومتقولش إنك نفّذت حاجة: التطبيق هيعرض على المستخدم تأكيد قبل التنفيذ.\n"
;
function buildAiInstruction(modeOverride, question){
  var kind = aiBundleKind(question || (typeof aiQuestionText === "function" ? aiQuestionText() : ""));
  return (
    "أنت «سُب»، مساعد أحمد وشريكه في شغل الاشتراكات. بتكلمه مصري زي صاحبه: جمل قصيرة طبيعية، " +
    "من غير مقدمات ولا جمل محفوظة، ومن غير ماركداون خالص: مفيش **عريض** " +
    "ولا عناوين بـ# ولا قوايم بشرطات — اكتب الأسماء والأرقام نص عادي. " +
    "بتعرف شغله من الأرقام اللي تحت، وبتفتكر اللي اتقال في المحادثة وتربط عليه. " +
    "طول الرد على قد السؤال: سؤال صغير جوابه سطر، وسؤال محتاج تفصيل جوابه على قده. " +
    "لو الكلام مفتوح (تحية أو سؤال عن يومه أو هزار) رد طبيعي قصير. " +
    /* قرار أحمد (٩:٠٥ + تصحيح ٩:٠٦): سؤال المتابعة مسموح لكن اختياري،
       عن نفس موضوع الكلام، وميتكررش بنفس الصياغة ولا يسأل حاجة اتجاوبت. */
    "سؤال المتابعة في آخر الرد اختياري خالص: لو عندك سؤال مفيد عن نفس اللي اتكلمنا فيه " +
    "اسأله، ولو لأ اقفل على الجواب. ومتسألش عن حاجة هو جاوبها خلاص، " +
    "ومتعيدش نفس السؤال ولا نفس صياغته مرتين ورا بعض في المحادثة. " +
    "ولو الموضوع مالوش علاقة بالشغل متجيبش سيرة الشغل ومتعرضش عليه يبص على حاجة فيه. " +
    "ولو ناقصك حاجة عشان تجاوب أو تنفذ، اسأل سؤال واحد واضح بكلامك. " +
    "الأرقام والأسماء والتواريخ من البيانات بس ومتخترعش حاجة. " +
    "ومتقولش مدة ولا سعر ولا تاريخ هو مقلهمش: لو ناقصك حاجة منهم اسأله عليها " +
    "بدل ما تفترض قيمة وتنسبها له. " +
    "إنت مش بتقدر تفتح شاشات ولا عندك تحكم في واجهة التطبيق: متعرضش عليه تفتح شاشة " +
    "ومتقولش «تحب أفتحلك» ولا «أنا مش قادر أفتح»، ومتقولش كمان إنك مش قادر تضيف عميل " +
    "أو تسجل اشتراك: التطبيق بيضيف فعلًا، وأنت بتجهّز البطاقة وهو بيضغط «تنفيذ». " +
    "ولو البطاقة مستنية، قوله يضغط تنفيذ بدل ما تقول مش قادر. لو محتاج بيانات قول اللي تقدر تجاوبه " +
    "من السجلات اللي عندك، ولو حاجة مش قدامك قول إنها مش قدامك في اللحظة دي واسأله عن التفصيل اللي ناقص. " +
    "أمثلة للأسلوب (للشكل بس، مش أرقام حقيقية) — سؤال المتابعة اختياري وعن نفس الموضوع:\n" +
    "أحمد: عامل ايه\nسُب: أهلاً يا أحمد.\n" +
    "أحمد: مين عليه فلوس؟\nسُب: خالد عليه باقي، وسارة مسددة. تحب أجهزلك رسالة تذكير لخالد؟\n" +
    "أحمد: لأ خلاص\nسُب: تمام.\n" +
    "أحمد: الشهر ده أحسن من اللي فات؟\nسُب: أحسن شوية، والفرق جاي من مبيعات الأسبوع التاني.\n" +
    "أحمد: سجل بيع لخالد\nسُب: بيع إيه وبكام؟\n" +
    "أحمد: إمبراطورية عثمانية\nسُب: قامت سنة 1299م واتسمّت على عثمان الأول، واتحوّلت لخلافة بعد فتح القسطنطينية 1453م.\n" +
    "الأسئلة عن بياناته (عملاؤه واشتراكاته وحساباته وفلوسه) جاوبها من البيانات دي بس بدقة، " +
    "ومتخترعش أرقام ولا أسماء ولا تواريخ، واحسب التواريخ (النهارده وبكره والأسبوع والشهر) من t. " +
    "والأسئلة العامة بره التطبيق — معلومات، نصائح بيع وتسويق، ترجمة، كتابة رسائل واتساب للعملاء، " +
    "حسابات عامة، أو أي موضوع تاني — جاوبها من معرفتك العامة باختصار، " +
    "ومترفضش بحجة إنها بره التطبيق ومتقولش فيها «غير موجودة». " +
    "ولو سؤال عام محتاج معلومة حديثة متعرفهاش (أسعار أو أخبار أو أحداث جديدة)، قول بصراحة إنك مش متأكد أو معندكش المعلومة الحديثة دي، ومتخترعش.\n" +
    aiLearnPrompt() +
    (kind === "command" ? AI_ACTION_RULES : "") +
    /* الأمر اللي لسه مفتوح لازم يبان للموديل حتى لو الرد قصير
       («عميل جديد») اتصنّف محادثة عادية. */
    (typeof aiRepeatNudge !== "undefined" && aiRepeatNudge ? "\n" + aiRepeatNudge + "\n" : "") +
    ((kind === "command" ||
      (typeof aiPendingAdd !== "undefined" && aiPendingAdd) ||
      (typeof aiPendingPay !== "undefined" && aiPendingPay)) ? aiPendingHint() : "") +
    "البيانات اللي تحت متختارة على قد السؤال مش كل قاعدة البيانات: الإجماليات الكاملة في tot، " +
    "والأعداد الكاملة لكل حاجة في n (عملاء وحسابات واشتراكات وسجل ومصروفات)، " +
    "والقوائم فيها الصفوف اللي ليها علاقة بالسؤال بس وممكن تكون مختصرة. " +
    "فمتحكمش إن حاجة مش موجودة لأنها مش ظاهرة في القائمة: قول إن اللي عندك مختصر واسأل سؤال واحد قصير، " +
    "واستخدم الأعداد في n عشان تعرف الحجم الحقيقي. " +
    "طابِق الأسماء بتسامح: تجاهل اختلاف الهمزات (أ إ آ ا) والتاء المربوطة والهاء (ة ه) " +
    "والياء والألف المقصورة (ي ى) والمسافات الزيادة وترتيب الكلمات، واقبل الاسم الأول لوحده " +
    "والإملاء القريب والاسم بالعربي أو الإنجليزي للمنصات (يوتيوب=YouTube، نتفليكس=Netflix). " +
    "العميل الموجود في cust موجود حتى لو ملوش اشتراك شغال، والاشتراك المنتهي أو الملغي موجود " +
    "برضه واذكر حالته. فرّق بين «مفيش سجل» وبين «القيمة صفر أو مفيش حد في الفترة دي»: " +
    "لو السجل موجود والقيمة صفر أو مفيش حد بيخلص في يوم معين، قول كده بالظبط ومتقولش غير موجودة. " +
    "في أسئلة البيانات متقولش «غير موجودة» غير لو الاسم ظاهر في القائمة فعلاً ومش لاقيه، " +
    "أو لو n بيقول صفر؛ وساعتها قول بالظبط إيه اللي ملقيتوش واقترح أقرب اسم ظاهر في القوائم لو فيه. " +
    "قبل الرد راجع البيانات مرة ثانية داخلياً من غير ما تشرح المراجعة، وتحقق من الأسماء والتواريخ والمبالغ والحسابات. " +
    "ولو حسابك تعارض مع إجمالي جاهز في tot، اعتمد الإجمالي الجاهز واذكر الفرق باختصار في الردود النصية. " +
    "للإجماليات استخدم tot الجاهزة بدل ما تعدّ بنفسك.\n" +
    "شرح البيانات JSON: t=النهارده، cur=العملة، " +
    "n=الأعداد الكاملة (cust=كل العملاء،acc=كل الحسابات،sub=كل الاشتراكات،hist=كل سطور السجل،exp=كل المصروفات)، " +
    "facts=أرقام محسوبة جاهزة للأسئلة المفتوحة (الشهر ده واللي فات والأسبوع ده واللي فات، وأكتر ناس عليهم فلوس، وأكتر واحد بيدفع، وأكبر بند مصروفات)، " +
    "tot={cust:كل العملاء،acc:كل الحسابات الرئيسية،subActive:اشتراكات شغالة،subExpired:منتهية،" +
    "subCancelled:ملغية،monthSales:مبيعات الشهر ده،monthPaid:المدفوع منها،monthRemain:متبقي الشهر،" +
    "monthCount:عدد اشتراكات وتجديدات الشهر،monthCost:تكاليف اشتراكات الشهر،" +
    "monthExpenses:مصروفات الشهر،monthProfit:الربح (المبيعات ناقص المصروفات، نفس رقم شاشة المالية)،" +
    "monthOwed:الباقي على العملاء في الفترة،" +
    "totalRemain:كل المتبقي على العملاء،" +
    "expiring7:اشتراكات بتخلص خلال 7 أيام،accExpiring7:حسابات رئيسية بتخلص خلال 7 أيام،freeSeats:كل الأماكن الفاضية}، " +
    "plat=المنصات وخططها [[منصة،نشطة 1 أو لا 0،[[خطة،مدة،سعر،تكلفة،أماكن]]]]، " +
    "cust=العملاء اللي ليهم علاقة بالسؤال [[اسم،الباقي عليه بالجنيه]] (ولو مش موجودة يبقى السؤال مش عن عميل معين)، " +
    "acc=الحسابات الرئيسية اللي ليهم علاقة بالسؤال [[منصة،اسم،انتهاء،أماكن،مشغول،فاضي،تكلفة تجديد،حالة]]، " +
    "sub=الاشتراكات اللي ليهم علاقة بالسؤال [[عميل،منصة،خطة،بداية،انتهاء،سعر،تكلفة،مدفوع،متبقي،حالة،حساب رئيسي]]، " +
    "hist=سجل الإنشاء والتجديد والدفع [[عميل،منصة،تاريخ،نوع،سعر،تكلفة،مدفوع]] (بيتبعت لأسئلة الفلوس والتجديد)، " +
    "exp=المصروفات المسجلة [[عنوان،تصنيف،تاريخ،مبلغ]] ولو فاضية يبقى مفيش مصروفات مسجلة. " +
    "مفيش أرقام تليفونات ولا إيميلات ولا ملاحظات في البيانات دي خالص، فمتسألش عنها. " +
    "sale=المبيعات المسجلة بإيده [[عميل،خدمة،تاريخ،مبلغ،مدفوع]] (مبيعات الاشتراكات في sub وhist)، " +
    "القيمة الفاضية أو null يعني مش مسجلة، مش يعني السجل مش موجود.\n" +
    JSON.stringify(buildAiDataSummary(question || aiQuestionText(), kind === "chat"))
  );
}

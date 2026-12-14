/* ---------- أوامر تنفيذية من الشات (بتأكيد إلزامي) ----------
   الذكاء بيرد بصيغة منظمة مخفية، والصفحة تتحقق منها وتربط الأسماء
   بالبيانات الحقيقية وتعرض بطاقة تأكيد. مفيش أي تنفيذ قبل ما
   المستخدم يضغط «تنفيذ» بنفسه، والتجهيز نفسه مبيغيّرش أي بيانات. */
function actionText(v, max){ return String(v == null ? "" : v).trim().slice(0, max || 80); }
function actionNum(v){
  if(v == null || v === "") return null;
  var n = parseFloat(v);
  return isFinite(n) ? n : null;
}
function validDateStr(v){
  var s = actionText(v, 10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  var p = s.split("-");
  return makeDateStr(+p[0], +p[1], +p[2]) === s ? s : "";
}
function actionQuestion(text){ return { ok:false, text:text }; }
/* القيم المنطقية من النموذج لازم تكون boolean حقيقية: نص "false"
   ميتعاملش كأنه تأكيد. */
function actionBool(v, fallback){
  if(v === true) return true;
  if(v === false) return false;
  return !!fallback;
}
function actionInt(v){
  var n = actionNum(v);
  return n != null && Math.round(n) === n ? n : null;
}
/* مطابقة اسم بتسامح: تطابق كامل، ثم بداية الاسم، ثم كل الكلمات،
   ثم الاسم الأول. لو أكتر من حد بنفس القوة يبقى ملتبس ونسأل. */
function matchByName(list, query, nameFn){
  var q = normalizeChatText(query);
  if(!q) return {};
  var qTokens = q.split(" ");
  var best = [], bestScore = 0;
  list.forEach(function(item){
    var name = normalizeChatText(nameFn(item));
    if(!name) return;
    var tokens = name.split(" ");
    var score = 0;
    if(name === q) score = 100;
    else if(name.indexOf(q) === 0 || q.indexOf(name) === 0) score = 80;
    else if(qTokens.every(function(t){ return tokens.indexOf(t) >= 0; })) score = 70;
    else if(tokens[0] === qTokens[0] && qTokens.length === 1) score = 50;
    if(score > bestScore){ bestScore = score; best = [item]; }
    else if(score && score === bestScore) best.push(item);
  });
  if(!bestScore) return {};
  return best.length === 1 ? { item:best[0] } : { ambiguous:best };
}
function matchCustomerForAction(name){
  if(!name) return { question:"اسم العميل إيه؟" };
  var r = matchByName(state.customers, name, function(c){ return c.name; });
  if(r.item) return { customer:r.item };
  if(r.ambiguous)
    return { question:"تقصد مين بالظبط؟ " +
      r.ambiguous.map(function(c){ return c.name; }).join(" ولا ") + "؟" };
  return { question:"مش لاقي عميل اسمه «" + name + "» عندك. الاسم مكتوب إزاي بالظبط؟" };
}
function matchPlatformForAction(name, allowNew){
  if(!name) return { question:"منصة إيه؟" };
  var r = matchByName(state.platforms, name, function(p){ return p.name; });
  if(r.item) return { platform:r.item, name:r.item.name };
  if(r.ambiguous)
    return { question:"تقصد أنهي منصة؟ " +
      r.ambiguous.map(function(p){ return p.name; }).join(" ولا ") + "؟" };
  var q = normalizeChatText(name);
  var aliasHits = [];
  PLATFORM_ALIASES.forEach(function(pair){
    if(q !== pair[0] && q !== pair[1]) return;
    state.platforms.forEach(function(p){
      if(normalizeChatText(p.name).indexOf(pair[1]) >= 0 &&
         aliasHits.indexOf(p) < 0) aliasHits.push(p);
    });
  });
  if(aliasHits.length === 1) return { platform:aliasHits[0], name:aliasHits[0].name };
  if(aliasHits.length > 1)
    return { question:"تقصد أنهي منصة؟ " +
      aliasHits.map(function(p){ return p.name; }).join(" ولا ") + "؟" };
  if(allowNew) return { platform:null, name:name };
  return { question:"مش لاقي منصة اسمها «" + name + "» عندك. اسمها إيه بالظبط؟" };
}
function customerSubsForAction(customer, platformName){
  return state.subscriptions.filter(function(s){
    if(s.customerId !== customer.id || s.status === "cancelled") return false;
    if(platformName &&
       normalizeChatText(subPlatformName(s)) !== normalizeChatText(platformName))
      return false;
    return true;
  }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
}
function subStatusText(s){
  return s.status === "cancelled" ? "ملغي" : (s.end < todayStr() ? "منتهي" : "شغال");
}
/* مطابقة حساب رئيسي بالاسم، ولو الاسم مش مذكور والمنصة عليها حساب
   واحد بس يبقى هو، ولو أكتر من واحد نسأل. وبيتقبل الاسم مسبوق
   بالمنصة زي «يوتيوب فاميلي 1». */
function matchAccountForAction(name, platformName){
  var list = state.accounts;
  if(platformName)
    list = list.filter(function(x){
      return normalizeChatText(accountPlatformName(x)) ===
        normalizeChatText(platformName);
    });
  function label(x){ return accountPlatformName(x) + " — " + x.name; }
  if(!name){
    if(list.length === 1) return { account:list[0] };
    if(!list.length)
      return { question: platformName
        ? "مش لاقي حساب رئيسي في " + platformName + "."
        : "اسم الحساب الرئيسي إيه؟" };
    return { question:"تقصد أنهي حساب رئيسي؟ " +
      list.map(label).join(" ولا ") + "؟" };
  }
  var r = matchByName(list, name, function(x){ return x.name; });
  if(!r.item && !r.ambiguous)
    r = matchByName(list, name, label);
  if(r.item) return { account:r.item };
  if(r.ambiguous)
    return { question:"تقصد أنهي حساب رئيسي؟ " +
      r.ambiguous.map(label).join(" ولا ") + "؟" };
  return { question:"مش لاقي حساب رئيسي اسمه «" + name + "»" +
    (platformName ? " في " + platformName : "") + ". اسمه إيه بالظبط؟" };
}
/* اختيار اشتراك عميل لأمر تعديل/إلغاء/حذف: لو أكتر من واحد يبقى
   ملتبس ونسأل، إلا الإلغاء لو فيه واحد شغال بس فهو المقصود. */
function matchSubForAction(customer, platformName, includeCancelled, verb){
  var subs = state.subscriptions.filter(function(s){
    if(s.customerId !== customer.id) return false;
    if(!includeCancelled && s.status === "cancelled") return false;
    if(platformName &&
       normalizeChatText(subPlatformName(s)) !== normalizeChatText(platformName))
      return false;
    return true;
  }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
  if(!subs.length)
    return { question: customer.name + " معندوش اشتراك" +
      (platformName ? " في " + platformName : "") + " " + verb + "." };
  if(subs.length > 1 && !includeCancelled){
    var active = subs.filter(subActive);
    if(active.length === 1) subs = active;
  }
  if(subs.length > 1)
    return { question: customer.name + " عنده أكتر من اشتراك، " + verb +
      " أنهي؟ " + subs.map(function(s){
        return subPlatformName(s) + " (هيخلص " + fmtDate(s.end) +
          "، " + subStatusText(s) + ")";
      }).join(" ولا ") + "؟" };
  return { sub:subs[0] };
}
function matchPlanForAction(platform, name){
  var plans = platform.plans || [];
  if(!plans.length)
    return { question:"منصة " + platform.name + " معندهاش خطط مسجلة." };
  if(!name){
    if(plans.length === 1) return { plan:plans[0] };
    return { question:"تقصد أنهي خطة في " + platform.name + "؟ " +
      plans.map(function(pl){ return pl.name; }).join(" ولا ") + "؟" };
  }
  var r = matchByName(plans, name, function(pl){ return pl.name; });
  if(r.item) return { plan:r.item };
  if(r.ambiguous)
    return { question:"تقصد أنهي خطة في " + platform.name + "؟ " +
      r.ambiguous.map(function(pl){ return pl.name; }).join(" ولا ") + "؟" };
  return { question:"مش لاقي خطة اسمها «" + name + "» في " +
    platform.name + ". اسمها إيه بالظبط؟" };
}
/* لقطة الحقول قبل ما البطاقة تظهر: لو البيانات اتغيرت بعدها،
   التنفيذ بيقف بدل ما يشتغل على حاجة غير اللي المستخدم شافها. */
function snapshotOf(obj, fields){
  var o = {};
  fields.forEach(function(f){ o[f] = obj[f] == null ? null : obj[f]; });
  return o;
}
function assertUnchanged(obj, prev){
  if(!prev) return;
  for(var k in prev){
    var cur = obj[k] == null ? null : obj[k];
    var same = typeof prev[k] === "number"
      ? num(cur) === prev[k] : cur === prev[k];
    if(!same)
      throw new Error("البيانات دي اتغيّرت من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب الأمر تاني.");
  }
}
function idsOf(list){
  return list.map(function(x){ return x.id; }).sort().join(",");
}
/* دفع على بيع مفتوح: دالة مستقلة عشان مسار «دفع» يستخدمها لما العميل
   يكون دافع اشتراكه بالكامل وعليه باقي بيع. */
function prepareSalePayment(a, type){
  var spService = actionText(a.service, 120);
  var spCust = actionText(a.customer, 120);
  var spAmount = actionNum(a.amount);
  if(spAmount == null || spAmount <= 0) return actionQuestion("الدفع بكام؟");
  var openSales = (state.sales || []).filter(function(x){
    var owed = Math.max(0, num(x.amount) - num(x.paid));
    if(owed <= 0) return false;
    if(spService && normalizeChatText(x.service || "").indexOf(normalizeChatText(spService)) < 0 &&
       normalizeChatText(spService).indexOf(normalizeChatText(x.service || "")) < 0) return false;
    if(spCust && normalizeChatText(x.customerName || "") !== normalizeChatText(spCust)) return false;
    return true;
  });
  if(!openSales.length)
    return actionQuestion("مفيش بيع مسجل بالوصف ده عليه باقي. تحب أدوّر باسم العميل زي ما هو مكتوب عندك؟");
  if(openSales.length > 1)
    return actionQuestion("فيه أكتر من بيع عليه باقي، الدفعة دي لأنهي واحد؟ " +
      openSales.slice(0, 3).map(function(x){
        return (x.service || "") + (x.customerName ? " لـ " + x.customerName : "") +
          " (باقي " + money(num(x.amount) - num(x.paid)) + ")";
      }).join(" ولا ") + "؟");
  var spSale = openSales[0];
  var spRemain = Math.max(0, num(spSale.amount) - num(spSale.paid));
  var spApplied = Math.min(spAmount, spRemain);
  return { ok:true,
    action:{ type:(type || "sale_payment"), saleId:spSale.id, service:spSale.service || "",
      customerName:spSale.customerName || "", amount:spApplied,
      prevAmount:num(spSale.amount), prevPaid:num(spSale.paid) },
    summary:"دفعة على بيع\nالخدمة: " + (spSale.service || "") +
      (spSale.customerName ? "\nالعميل: " + spSale.customerName : "") +
      "\nالمبلغ: " + money(spApplied) +
      (spAmount > spRemain ? " (أكبر من الباقي، فهيتسجل الباقي بس)" : "") +
      "\nالباقي قبل: " + money(spRemain) +
      " — وبعد: " + money(spRemain - spApplied) };
}
function prepareChatAction(a){
  if(!a || typeof a !== "object") return actionQuestion("معرفتش أنفّذ ده، قوله تاني بوضوح.");
  var type = actionText(a.type, 40);

  if(type === "add_customer"){
    var cName = actionText(a.name);
    if(!cName) return actionQuestion("اسم العميل إيه؟");
    var phone = actionText(a.phone, 30);
    var dupCust = state.customers.some(function(c){
      return normalizeChatText(c.name) === normalizeChatText(cName);
    });
    if(dupCust && !actionBool(a.force, false))
      return actionQuestion("فيه عميل اسمه «" + cName + "» موجود أصلاً. أضيفه تاني ولا تقصد الموجود؟");
    return { ok:true,
      action:{ type:type, name:cName, phone:phone, force:actionBool(a.force, false) },
      summary:"عميل جديد\nالاسم: " + cName +
        "\nالواتساب: " + (phone || "من غير رقم") };
  }

  if(type === "add_account"){
    var accPlat = matchPlatformForAction(actionText(a.platform), true);
    if(accPlat.question) return actionQuestion(accPlat.question);
    var accName = actionText(a.name);
    if(!accName) return actionQuestion("اسم الحساب الرئيسي إيه؟");
    var accEnd = validDateStr(a.end);
    if(!accEnd) return actionQuestion("الحساب الرئيسي هيخلص إمتى؟");
    var seats = a.seats == null ? 5 : actionInt(a.seats);
    if(seats == null) return actionQuestion("عدد الأماكن كام؟");
    if(seats < 1 || seats > 1000) return actionQuestion("عدد الأماكن كام؟");
    var renewalCost = actionNum(a.renewalCost);
    renewalCost = renewalCost == null ? 0 : renewalCost;
    if(renewalCost < 0) return actionQuestion("تكلفة التجديد كام؟");
    var email = actionText(a.email, 120);
    if(email && email.indexOf("@") < 0) return actionQuestion("البريد الإلكتروني إيه بالظبط؟");
    var dupAcc = state.accounts.some(function(x){
      return normalizeChatText(accountPlatformName(x)) === normalizeChatText(accPlat.name) &&
        normalizeChatText(x.name) === normalizeChatText(accName);
    });
    if(dupAcc && !actionBool(a.force, false))
      return actionQuestion("فيه حساب رئيسي اسمه «" + accName + "» في " + accPlat.name +
        " موجود أصلاً. أضيفه تاني ولا تقصد الموجود؟");
    return { ok:true,
      action:{ type:type, platformName:accPlat.name, name:accName, end:accEnd,
        seats:seats, renewalCost:renewalCost, email:email, force:actionBool(a.force, false) },
      summary:"حساب رئيسي جديد\nالمنصة: " + accPlat.name + "\nالاسم: " + accName +
        "\nهيخلص: " + fmtDate(accEnd) + "\nالأماكن: " + seats +
        "\nتكلفة التجديد: " + (renewalCost > 0 ? money(renewalCost) : "مش مذكورة") +
        (email ? "\nالبريد: " + email : "") };
  }

  if(type === "add_subscription"){
    var custName = actionText(a.customer);
    if(!custName) return actionQuestion("اشتراك لمين؟ اسم العميل إيه؟");
    var customer = null, createCustomer = null;
    if(actionBool(a.isNewCustomer, false)){
      /* العميل موجود بنفس الاسم: بنربط الاشتراك بيه على طول بدل ما نسأل
         سؤال من الجهاز (قرار أحمد: مفيش كلام من الجهاز، والبطاقة هي اللي
         بتوضح العميل قبل التنفيذ). */
      var existC = state.customers.filter(function(c){
        return normalizeChatText(c.name) === normalizeChatText(custName);
      })[0];
      if(existC) customer = existC;
      else createCustomer = { name:custName, phone:actionText(a.customerPhone, 30) };
    } else {
      var cm = matchCustomerForAction(custName);
      if(cm.question) return actionQuestion(cm.question);
      customer = cm.customer;
    }
    var plat = matchPlatformForAction(actionText(a.platform), true);
    if(plat.question) return actionQuestion(plat.question);
    var plan = null, planName = actionText(a.plan);
    if(plat.platform && plat.platform.plans && plat.platform.plans.length){
      if(planName){
        var pr = matchByName(plat.platform.plans, planName, function(pl){ return pl.name; });
        if(pr.item) plan = pr.item;
        else if(pr.ambiguous)
          return actionQuestion("تقصد أنهي خطة؟ " +
            pr.ambiguous.map(function(pl){ return pl.name; }).join(" ولا ") + "؟");
        else return actionQuestion("مش لاقي خطة اسمها «" + planName + "» في " +
          plat.name + ". اسمها إيه بالظبط؟");
      } else plan = plat.platform.plans[0];
    }
    if(plan) planName = plan.name;
    var price = actionNum(a.price);
    /* قرار أحمد: مفيش قيمة من عندنا. سعر الخطة مش بديل عن السعر اللي
       قاله — لو السعر مش مذكور بنسأل عليه بس. */
    if(price == null) return actionQuestion("سعر الاشتراك كله كام؟");
    if(price < 0) return actionQuestion("سعر الاشتراك كله كام؟");
    var paidAmount = actionNum(a.paidAmount);
    if(paidAmount != null && paidAmount < 0) return actionQuestion("دفع كام؟");
    /* مفيش دفعة مذكورة؟ يبقى لسه عليه السعر كامل. الافتراض القديم
       (مدفوع بالكامل) كان بيضيّع فلوس على أحمد من غير ما يقول. */
    paidAmount = paidAmount == null ? 0 : Math.min(paidAmount, price);
    var start = validDateStr(a.start) || todayStr();
    var months = a.months == null ? null : actionInt(a.months);
    var days = a.days == null ? null : actionInt(a.days);
    if(a.months != null && a.days != null)
      return actionQuestion("الاشتراك مدته قد إيه بالظبط؟");
    if(a.months != null && (months == null || months < 1 || months > 60))
      return actionQuestion("الاشتراك مدته قد إيه؟");
    if(a.days != null && (days == null || days < 1 || days > 3660))
      return actionQuestion("الاشتراك مدته قد إيه؟");
    var end = validDateStr(a.end);
    var durValue, durUnit;
    if(end){
      if(months){ durUnit = "months"; durValue = Math.round(months); }
      else if(days){ durUnit = "days"; durValue = Math.round(days); }
      else {
        var inferred = inferDuration(start, end);
        durValue = inferred.durValue; durUnit = inferred.durUnit;
      }
    } else if(days){
      durUnit = "days"; durValue = Math.round(days);
      end = addDays(start, durValue);
    } else if(months){
      durUnit = "months"; durValue = Math.round(months);
      end = addMonths(start, durValue);
    } else if(plan && plan.durUnit === "days" && num(plan.durValue) > 0){
      durUnit = "days"; durValue = Math.round(num(plan.durValue));
      end = addDays(start, durValue);
    } else if(plan && num(plan.durValue) > 0){
      durUnit = plan.durUnit === "days" ? "days" : "months";
      durValue = Math.round(num(plan.durValue));
      end = durUnit === "days" ? addDays(start, durValue) : addMonths(start, durValue);
    } else {
      /* مفيش مدة من أحمد ولا من الباقة: منخمّنش شهر من عندنا. بنسأل. */
      return actionQuestion("الاشتراك مدته قد إيه؟ (شهر، 3 شهور، سنة…)");
    }
    if(end <= start) return actionQuestion("تاريخ الانتهاء لازم يكون بعد البداية، هيخلص إمتى بالظبط؟");
    var account = null;
    var accountName = actionText(a.account);
    if(accountName){
      var accList = state.accounts.filter(function(x){
        return normalizeChatText(accountPlatformName(x)) ===
          normalizeChatText(plat.name);
      });
      var ar = matchByName(accList, accountName, function(x){ return x.name; });
      if(ar.item) account = ar.item;
      else if(ar.ambiguous)
        return actionQuestion("تقصد أنهي حساب رئيسي؟ " +
          ar.ambiguous.map(function(x){ return x.name; }).join(" ولا ") + "؟");
      else return actionQuestion("مش لاقي حساب رئيسي اسمه «" + accountName +
        "» في " + plat.name + ". اسمه إيه بالظبط؟");
    }
    var remain = Math.max(0, price - paidAmount);
    var subCost = plan ? num(plan.cost) : 0;
    var warnedFull = !!(account && account.seats &&
      accountOccupancy(account.id, null) >= account.seats);
    /* اسم الخطة «شهري» ميتعرضش لما المدة اللي أحمد قالها مختلفة:
       البطاقة لازم تقول المدة اللي هو قالها بالظبط. */
    var genericPlan = /^(شهري|اشتراك|باقة|باقه)$/.test(String(planName || "").trim());
    var durMismatch = genericPlan && !(durUnit === "months" && durValue === 1);
    var durText = durUnit === "days"
      ? (durValue === 1 ? "يوم" : durValue + " يوم")
      : (durValue === 1 ? "شهر" : durValue === 2 ? "شهرين"
        : durValue === 12 ? "سنة" : durValue + " شهور");
    var summary = "اشتراك جديد\nالعميل: " + custName +
      (createCustomer ? " (عميل جديد)" : "") +
      (createCustomer && createCustomer.phone ?
        "\nالواتساب: " + createCustomer.phone : "") +
      "\nالمنصة: " + plat.name + (planName && !durMismatch ? " — " + planName : "") +
      "\nالمدة: " + durText +
      "\nمن " + fmtDate(start) + " لحد " + fmtDate(end) +
      "\nالسعر: " + money(price) + " — المدفوع: " + money(paidAmount) +
      " — الباقي: " + money(remain) +
      (subCost > 0 ? "\nالتكلفة: " + money(subCost) : "") +
      "\nالحساب الرئيسي: " + (account ? account.name : "من غير حساب رئيسي");
    if(warnedFull)
      summary += "\n⚠️ الحساب ده ممتلئ (" + account.seats + " من " + account.seats + ")";
    return { ok:true,
      action:{ type:type, customerId:customer ? customer.id : null,
        customerName:custName, createCustomer:createCustomer,
        platformName:plat.name, planId:plan ? plan.id : null,
        planName:planName || "اشتراك", start:start, end:end,
        durValue:durValue, durUnit:durUnit, price:price, paidAmount:paidAmount,
        cost:subCost, warnedFull:warnedFull,
        accountId:account ? account.id : null },
      summary:summary };
  }

  if(type === "renew_subscription"){
    var rm = matchCustomerForAction(actionText(a.customer));
    if(rm.question) return actionQuestion(rm.question);
    var rPlatName = "";
    if(actionText(a.platform)){
      var rp = matchPlatformForAction(actionText(a.platform), false);
      if(rp.question) return actionQuestion(rp.question);
      rPlatName = rp.name;
    }
    var rSubs = customerSubsForAction(rm.customer, rPlatName || null);
    if(!rSubs.length)
      return actionQuestion(rm.customer.name + " معندوش اشتراك" +
        (rPlatName ? " في " + rPlatName : "") + " أجدّده.");
    if(rSubs.length > 1){
      var activeSubs = rSubs.filter(subActive);
      if(activeSubs.length === 1) rSubs = activeSubs;
    }
    if(rSubs.length > 1)
      return actionQuestion(rm.customer.name + " عنده أكتر من اشتراك، أجدّد أنهي؟ " +
        rSubs.map(function(s){
          return subPlatformName(s) + " (هيخلص " + fmtDate(s.end) + ")";
        }).join(" ولا ") + "؟");
    var sub = rSubs[0];
    var rPrice = actionNum(a.price);
    if(rPrice == null) rPrice = num(sub.price);
    if(rPrice < 0) return actionQuestion("التجديد بكام؟");
    var prevOwed = Math.max(0, num(sub.price) - num(sub.paid));
    var rMonths = a.months == null ? null : actionInt(a.months);
    var rDays = a.days == null ? null : actionInt(a.days);
    if(a.months != null && a.days != null)
      return actionQuestion("أجدّد لمدة قد إيه بالظبط؟");
    if(a.months != null && (rMonths == null || rMonths < 1 || rMonths > 60))
      return actionQuestion("أجدّد لمدة قد إيه؟");
    if(a.days != null && (rDays == null || rDays < 1 || rDays > 3660))
      return actionQuestion("أجدّد لمدة قد إيه؟");
    var rEnd = validDateStr(a.end);
    var renewBase = sub.end > todayStr() ? sub.end : todayStr();
    if(!rEnd){
      var base = renewBase;
      if(rDays) rEnd = addDays(base, Math.round(rDays));
      else if(rMonths) rEnd = addMonths(base, Math.round(rMonths));
      else if(sub.durUnit === "days" && num(sub.durValue) > 0)
        rEnd = addDays(base, Math.round(num(sub.durValue)));
      else rEnd = addMonths(base,
        sub.durUnit === "months" && num(sub.durValue) > 0
          ? Math.round(num(sub.durValue)) : 1);
    }
    if(rEnd <= todayStr() || rEnd <= sub.end)
      return actionQuestion("التجديد لازم يخلص بعد " + fmtDate(sub.end) +
        "، هيخلص إمتى بالظبط؟");
    var totalDue = rPrice + prevOwed;
    var rPaidAmount = actionNum(a.paidAmount);
    if(rPaidAmount != null && rPaidAmount < 0) return actionQuestion("دفع كام؟");
    /* التجديد من غير ما حد يقول «دفع» = لسه عليه، مش مدفوع بالكامل */
    var paidFull = actionBool(a.paidFull, false);
    if(rPaidAmount != null){
      rPaidAmount = Math.min(rPaidAmount, totalDue);
      paidFull = rPaidAmount >= totalDue;
    } else rPaidAmount = paidFull ? totalDue : 0;
    var renewDur = inferDuration(renewBase, rEnd);
    var renewPlan = null;
    var renewPlat = findPlatform(sub.platformId);
    if(renewPlat) (renewPlat.plans || []).forEach(function(pl){
      if(pl.id === sub.planId) renewPlan = pl;
    });
    var renewCost = renewPlan ? num(renewPlan.cost) : num(sub.cost);
    return { ok:true,
      action:{ type:type, subId:sub.id, customerName:rm.customer.name,
        platformName:subPlatformName(sub), end:rEnd, price:rPrice,
        durValue:renewDur.durValue, durUnit:renewDur.durUnit, cost:renewCost,
        paidFull:paidFull, paidAmount:rPaidAmount,
        prevEnd:sub.end, prevPrice:num(sub.price), prevPaid:num(sub.paid),
        prevStatus:sub.status || "active" },
      summary:"تجديد اشتراك\nالعميل: " + rm.customer.name +
        "\nالمنصة: " + subPlatformName(sub) +
        "\nكان هيخلص " + fmtDate(sub.end) + " وهيخلص " + fmtDate(rEnd) +
        "\nسعر التجديد: " + money(rPrice) +
        (prevOwed > 0 ? " + باقي قديم " + money(prevOwed) : "") +
        "\nالإجمالي المستحق: " + money(totalDue) +
        " — المدفوع: " + money(rPaidAmount) +
        " — الباقي: " + money(Math.max(0, totalDue - rPaidAmount)) };
  }

  if(type === "delete_sale"){
    var delService = actionText(a.service, 120);
    var delCust = actionText(a.customer, 120);
    if(actionBool(a.latest, false) && !delService && !delCust){
      var allSales = (state.sales || []).slice().sort(function(x, y){
        return (y.date || "") < (x.date || "") ? -1 : 1;
      });
      if(!allSales.length) return actionQuestion("مفيش مبيعات مسجلة أمسحها.");
      var lastSale = allSales[0];
      return { ok:true, danger:true, confirmLabel:"امسح",
        action:{ type:type, saleId:lastSale.id, prevAmount:num(lastSale.amount),
          prevPaid:num(lastSale.paid) },
        summary:"حذف آخر بيع\nالخدمة: " + (lastSale.service || "") +
          (lastSale.customerName ? "\nالعميل: " + lastSale.customerName : "") +
          "\nالمبلغ: " + money(lastSale.amount) +
          "\nالتاريخ: " + fmtDate(lastSale.date) };
    }
    var delCands = (state.sales || []).filter(function(x){
      if(delService){
        var ns = normalizeChatText(delService), xs = normalizeChatText(x.service || "");
        if(xs.indexOf(ns) < 0 && ns.indexOf(xs) < 0) return false;
      }
      if(delCust && normalizeChatText(x.customerName || "") !== normalizeChatText(delCust)) return false;
      return true;
    });
    if(!delCands.length)
      return actionQuestion("مفيش بيع مسجل بالوصف ده. تحب أقولك آخر المبيعات المسجلة؟");
    if(delCands.length > 1)
      return actionQuestion("فيه أكتر من بيع بالوصف ده، أنهي واحد أمسحه؟ " +
        delCands.slice(0, 3).map(function(x){
          return (x.service || "") + (x.customerName ? " لـ " + x.customerName : "") +
            " (" + money(x.amount) + " يوم " + fmtDate(x.date) + ")";
        }).join(" ولا ") + "؟");
    var delSale = delCands[0];
    return { ok:true, danger:true, confirmLabel:"امسح",
      action:{ type:type, saleId:delSale.id, prevAmount:num(delSale.amount),
        prevPaid:num(delSale.paid) },
      summary:"حذف بيع\nالخدمة: " + (delSale.service || "") +
        (delSale.customerName ? "\nالعميل: " + delSale.customerName : "") +
        "\nالمبلغ: " + money(delSale.amount) +
        "\nالتاريخ: " + fmtDate(delSale.date) };
  }
  if(type === "edit_sale"){
    var edSaleCust = actionText(a.customer, 120);
    var edSaleSvc = actionText(a.service, 120);
    var edSaleAmt = num(a.amount);
    var edSaleCands = (state.sales || []).filter(function(x){
      if(edSaleCust && normalizeChatText(x.customerName || "") !== normalizeChatText(edSaleCust)) return false;
      if(edSaleSvc){
        var ns = normalizeChatText(edSaleSvc), xs = normalizeChatText(x.service || "");
        if(xs.indexOf(ns) < 0 && ns.indexOf(xs) < 0) return false;
      }
      return true;
    }).sort(function(x, y){ return (y.date || "") < (x.date || "") ? -1 : 1; });
    if(!edSaleCands.length)
      return actionQuestion("مفيش بيع مسجل بالوصف ده. تحب أقولك آخر المبيعات؟");
    if(!edSaleAmt) return actionQuestion("المبلغ الجديد كام؟");
    var edSale = edSaleCands[0];
    return { ok:true, action:{ type:"edit_sale", saleId:edSale.id,
        customer:edSale.customerName || "", service:edSale.service || "",
        amount:edSaleAmt, prevAmount:num(edSale.amount), date:edSale.date },
      summary:"تعديل بيع\nالخدمة: " + (edSale.service || "") +
        (edSale.customerName ? "\nالعميل: " + edSale.customerName : "") +
        "\nمن " + money(edSale.amount) + " لـ " + money(edSaleAmt) };
  }
  if(type === "delete_expense"){
    var delExpTitle = normalizeChatText(actionText(a.title));
    if(!delExpTitle) return actionQuestion("المصروف اللي أمسحه اسمه إيه؟");
    var expHits = (state.expenses || []).filter(function(e){
      var t = normalizeChatText(e.title || "");
      var c = normalizeChatText(e.category || "");
      return t === delExpTitle || c === delExpTitle ||
        t.indexOf(delExpTitle) >= 0 || delExpTitle.indexOf(t) >= 0;
    });
    if(!expHits.length) return actionQuestion("مفيش مصروف بالاسم ده. اسمه إيه بالظبط؟");
    if(expHits.length > 1){
      /* أكتر من مصروف بنفس الاسم: بنمسح الأحدث وبنقول ده في البطاقة */
      expHits = expHits.slice().sort(function(x, y){ return (y.date || "") < (x.date || "") ? -1 : 1; });
    }
    var delExp = expHits[0];
    return { ok:true, action:{ type:"delete_expense", expenseId:delExp.id,
        title:delExp.title, amount:num(delExp.amount), date:delExp.date,
        prevAmount:num(delExp.amount) },
      summary:"حذف مصروف\n" + (delExp.title || "") +
        (delExp.category ? " (" + delExp.category + ")" : "") +
        "\nالمبلغ: " + money(delExp.amount) + "\nالتاريخ: " + fmtDate(delExp.date) +
        (expHits.length > 1 ? "\n⚠️ فيه " + expHits.length + " مصروف بنفس الاسم، هيمسح الأحدث." : "") };
  }
  if(type === "edit_expense"){
    var edExpTitle = normalizeChatText(actionText(a.title));
    if(!edExpTitle) return actionQuestion("المصروف اللي أعدّله اسمه إيه؟");
    var edHits = (state.expenses || []).filter(function(e){
      var t = normalizeChatText(e.title || "");
      var c = normalizeChatText(e.category || "");
      return t === edExpTitle || c === edExpTitle ||
        t.indexOf(edExpTitle) >= 0 || edExpTitle.indexOf(t) >= 0;
    });
    if(!edHits.length) return actionQuestion("مفيش مصروف بالاسم ده. اسمه إيه بالظبط؟");
    edHits = edHits.slice().sort(function(x, y){ return (y.date || "") < (x.date || "") ? -1 : 1; });
    var edExp = edHits[0];
    var edNew = num(a.amount);
    if(!edNew) return actionQuestion("المبلغ الجديد كام؟");
    return { ok:true, action:{ type:"edit_expense", expenseId:edExp.id,
        title:edExp.title, amount:edNew, prevAmount:num(edExp.amount),
        date:edExp.date },
      summary:"تعديل مصروف\n" + (edExp.title || "") +
        (edExp.category ? " (" + edExp.category + ")" : "") +
        "\nمن " + money(edExp.amount) + " لـ " + money(edNew) +
        "\nالتاريخ: " + fmtDate(edExp.date) };
  }
  if(type === "add_expense"){
    var expTitle = actionText(a.title, 120);
    if(!expTitle) return actionQuestion("المصروف ده اسمه إيه؟");
    var expAmount = actionNum(a.amount);
    if(expAmount == null || expAmount <= 0) return actionQuestion("المصروف بمبلغ كام؟");
    var expDate = todayStr();
    if(actionText(a.date)){
      expDate = validDateStr(a.date);
      if(!expDate) return actionQuestion("تاريخ المصروف مش مفهوم، اكتبه زي 2026-12-12؟");
      if(expDate > todayStr())
        return actionQuestion("تاريخ المصروف في المستقبل، أصرفه النهارده ولا في يوم فات؟");
    }
    var expCat = actionText(a.category, 60);
    return { ok:true,
      action:{ type:type, title:expTitle, category:expCat,
        amount:expAmount, date:expDate },
      summary:"مصروف جديد\nالاسم: " + expTitle +
        (expCat ? "\nالتصنيف: " + expCat : "") +
        "\nالمبلغ: " + money(expAmount) +
        "\nالتاريخ: " + fmtDate(expDate) };
  }
  if(type === "add_sale"){
    var saleService = actionText(a.service, 120);
    if(!saleService) return actionQuestion("البيع ده لخدمة أو باقة إيه؟");
    var saleAmount = actionNum(a.amount);
    if(saleAmount == null || saleAmount <= 0) return actionQuestion("البيع بمبلغ كام؟");
    var salePaid = actionNum(a.paidAmount);
    if(salePaid == null || salePaid < 0) salePaid = 0;
    if(salePaid > saleAmount) salePaid = saleAmount;
    var saleDate = todayStr();
    if(actionText(a.date)){
      saleDate = validDateStr(a.date);
      if(!saleDate) return actionQuestion("تاريخ البيع مش مفهوم، اكتبه زي 2026-12-12؟");
      if(saleDate > todayStr())
        return actionQuestion("التاريخ ده لسه في المستقبل، البيع اتسجل النهارده ولا في يوم فات؟");
    }
    var saleCust = actionText(a.customer, 120);
    var saleRemain = Math.max(0, saleAmount - salePaid);
    return { ok:true,
      action:{ type:type, service:saleService, customerName:saleCust,
        amount:saleAmount, paid:salePaid, date:saleDate },
      summary:"بيع جديد\nالخدمة: " + saleService +
        (saleCust ? "\nالعميل: " + saleCust : "") +
        "\nالمبلغ: " + money(saleAmount) +
        "\nالمدفوع: " + money(salePaid) +
        (saleRemain > 0 ? "\nالباقي: " + money(saleRemain) : "\nمتسدد بالكامل") +
        "\nالتاريخ: " + fmtDate(saleDate) };
  }
  if(type === "sale_payment") return prepareSalePayment(a, type);
  if(type === "record_payment"){
    var pm = matchCustomerForAction(actionText(a.customer));
    if(pm.question) return actionQuestion(pm.question);
    var amount = actionNum(a.amount);
    if(amount == null || amount <= 0) return actionQuestion("دفع كام؟");
    var pPlatName = "";
    if(actionText(a.platform)){
      var pp = matchPlatformForAction(actionText(a.platform), false);
      if(pp.question) return actionQuestion(pp.question);
      pPlatName = pp.name;
    }
    var pSubs = customerSubsForAction(pm.customer, pPlatName || null)
      .filter(function(s){ return num(s.price) - num(s.paid) > 0; });
    /* باقي مبيعات للعميل نفسه: الاشتراك ممكن يكون مدفوع بالكامل والبيع
       لسه مفتوح، والدفعة لازم تتحسب على البيع مش تترفض. */
    var paySales = (state.sales || []).filter(function(x){
      if(Math.max(0, num(x.amount) - num(x.paid)) <= 0) return false;
      return normalizeChatText(x.customerName || "") === normalizeChatText(pm.customer.name);
    });
    var payTarget = actionText(a.payTarget, 20);
    if(!pSubs.length && !paySales.length)
      return actionQuestion(pm.customer.name + " مش عليه باقي" +
        (pPlatName ? " في " + pPlatName : "") + "، دافع كله ✅");
    if(!pSubs.length)
      return prepareSalePayment({ customer:pm.customer.name, amount:amount }, "sale_payment");
    /* عنده اشتراك وباقي مبيعات: الافتراضي إن الدفعة على الاشتراك،
       وبنقولها في البطاقة نفسها — مش بنوقّف الدفعة بسؤال. */
    var payDefaultNote = "";
    if(paySales.length && payTarget !== "sub" && payTarget !== "sale" && pSubs.length){
      var saleOwed0 = paySales.reduce(function(t,x){ return t + Math.max(0, num(x.amount) - num(x.paid)); }, 0);
      payDefaultNote = "\nحسبتها على الاشتراك. لو كانت على البيع (باقي " + money(saleOwed0) +
        ") الغي البطاقة واكتب «دفعة على البيع».";
    }
    if(payTarget === "sale")
      return prepareSalePayment({ customer:pm.customer.name, amount:amount }, "sale_payment");
    if(pSubs.length > 1)
      return actionQuestion(pm.customer.name + " عليه باقي في أكتر من اشتراك، الدفع ده لأنهي؟ " +
        pSubs.map(function(s){
          return subPlatformName(s) + " (باقي " +
            money(num(s.price) - num(s.paid)) + ")";
        }).join(" ولا ") + "؟");
    var pSub = pSubs[0];
    var pRemain = Math.max(0, num(pSub.price) - num(pSub.paid));
    var applied = Math.min(amount, pRemain);
    return { ok:true,
      action:{ type:type, subId:pSub.id, customerName:pm.customer.name,
        platformName:subPlatformName(pSub), amount:applied,
        prevPrice:num(pSub.price), prevPaid:num(pSub.paid),
        prevStatus:pSub.status || "active" },
      summary:"تسجيل دفعة\nالعميل: " + pm.customer.name +
        "\nالمنصة: " + subPlatformName(pSub) +
        "\nالمبلغ: " + money(applied) +
        (amount > pRemain ? " (أكبر من الباقي، فهيتسجل الباقي بس)" : "") +
        "\nالباقي قبل: " + money(pRemain) +
        " — وبعد: " + money(pRemain - applied) + payDefaultNote };
  }

  if(type === "edit_account" || type === "delete_account"){
    var eaPlatName = "";
    if(actionText(a.platform)){
      var eap = matchPlatformForAction(actionText(a.platform), false);
      if(eap.question) return actionQuestion(eap.question);
      eaPlatName = eap.name;
    }
    var eam = matchAccountForAction(actionText(a.account), eaPlatName || null);
    if(eam.question) return actionQuestion(eam.question);
    var acc = eam.account;
    var accPrev = snapshotOf(acc,
      ["name","email","end","seats","renewalCost","status","notes",
       "platformId","platformName"]);
    if(type === "delete_account"){
      var linked = state.subscriptions.filter(function(s){
        return s.accountId === acc.id;
      });
      var linkedActive = linked.filter(subActive).length;
      return { ok:true, danger:true, confirmLabel:"تنفيذ الحذف",
        action:{ type:type, accountId:acc.id, prev:accPrev,
          prevLinked:idsOf(linked) },
        summary:"⚠️ حذف حساب رئيسي\nالمنصة: " +
          accountPlatformName(acc) + " — الاسم: " + acc.name +
          "\nهيخلص: " + fmtDate(acc.end) + "\n" +
          (linked.length
            ? "عليه " + linkedActive + " عميل شغال (" + linked.length +
              " اشتراك مرتبط إجمالاً). اشتراكات العملاء اللي عليه هتفضل زي ما هي بس من غير حساب رئيسي."
            : "مفيش عملاء عليه.") };
    }
    var accUpd = {}, accChanges = [];
    var targetPlatName = accountPlatformName(acc);
    if(a.newPlatform != null && actionText(a.newPlatform)){
      var np = matchPlatformForAction(actionText(a.newPlatform), true);
      if(np.question) return actionQuestion(np.question);
      if(normalizeChatText(np.name) !==
         normalizeChatText(accountPlatformName(acc))){
        accUpd.platformName = np.name;
        targetPlatName = np.name;
        accChanges.push("المنصة من «" + accountPlatformName(acc) +
          "» لـ «" + np.name + "»");
      }
    }
    if(a.newName != null){
      var accNewName = actionText(a.newName);
      if(!accNewName) return actionQuestion("الاسم الجديد إيه؟");
      if(accNewName !== acc.name){
        var dupEditAcc = state.accounts.some(function(x){
          return x.id !== acc.id &&
            normalizeChatText(accountPlatformName(x)) ===
              normalizeChatText(targetPlatName) &&
            normalizeChatText(x.name) === normalizeChatText(accNewName);
        });
        if(dupEditAcc)
          return actionQuestion("فيه حساب رئيسي اسمه «" + accNewName +
            "» في " + targetPlatName + " موجود أصلاً. اختار اسم تاني؟");
        accUpd.name = accNewName;
        accChanges.push("الاسم من «" + acc.name + "» لـ «" + accNewName + "»");
      }
    }
    if(a.email != null){
      var accEmail = actionText(a.email, 120);
      if(accEmail && accEmail.indexOf("@") < 0)
        return actionQuestion("البريد الإلكتروني إيه بالظبط؟");
      if(accEmail !== (acc.email || "")){
        accUpd.email = accEmail;
        accChanges.push(accEmail
          ? "البريد يبقى " + accEmail : "مسح البريد الإلكتروني");
      }
    }
    if(a.end != null){
      var accNewEnd = validDateStr(a.end);
      if(!accNewEnd) return actionQuestion("هيخلص إمتى بالظبط؟");
      if(accNewEnd !== acc.end){
        accUpd.end = accNewEnd;
        accChanges.push("الانتهاء من " + fmtDate(acc.end) +
          " لـ " + fmtDate(accNewEnd));
      }
    }
    if(a.seats != null){
      var accSeats = actionInt(a.seats);
      if(accSeats == null || accSeats < 0 || accSeats > 1000)
        return actionQuestion("عدد الأماكن كام؟");
      var seatsVal = accSeats === 0 ? null : accSeats;
      if(seatsVal !== (acc.seats == null ? null : acc.seats)){
        accUpd.seats = seatsVal;
        accChanges.push(seatsVal == null
          ? "الأماكن تبقى من غير حد"
          : "الأماكن من " + (acc.seats == null ? "غير محدودة" : acc.seats) +
            " لـ " + seatsVal);
      }
    }
    if(a.renewalCost != null){
      var accCost = actionNum(a.renewalCost);
      if(accCost == null || accCost < 0)
        return actionQuestion("تكلفة التجديد كام؟");
      if(accCost !== num(acc.renewalCost)){
        accUpd.renewalCost = accCost;
        accChanges.push("تكلفة التجديد من " + money(acc.renewalCost) +
          " لـ " + money(accCost));
      }
    }
    if(a.status != null){
      var accStatus = actionText(a.status, 20);
      if(accStatus !== "active" && accStatus !== "paused")
        return actionQuestion("أخلي الحساب شغال ولا موقوف؟");
      if(accStatus !== (acc.status || "active")){
        accUpd.status = accStatus;
        accChanges.push(accStatus === "paused"
          ? "الحالة تبقى موقوف" : "الحالة تبقى شغال");
      }
    }
    if(a.notes != null){
      var accNotes = actionText(a.notes, 500);
      if(accNotes !== (acc.notes || "")){
        accUpd.notes = accNotes;
        accChanges.push(accNotes
          ? "الملاحظة تبقى «" + accNotes + "»" : "مسح الملاحظة");
      }
    }
    if(!accChanges.length)
      return actionQuestion("أغيّر إيه في حساب «" + acc.name + "» بالظبط؟");
    var accSummary = "أعدّل حساب رئيسي؟\nالمنصة: " +
      accountPlatformName(acc) + " — الاسم: " + acc.name + "\n" +
      accChanges.join("\n");
    if(accUpd.seats != null &&
       accountOccupancy(acc.id, null) > accUpd.seats)
      accSummary += "\n⚠️ الأماكن الجديدة أقل من المشغول دلوقتي (" +
        accountOccupancy(acc.id, null) + ")";
    return { ok:true,
      action:{ type:type, accountId:acc.id, updates:accUpd, prev:accPrev },
      summary:accSummary };
  }

  if(type === "edit_customer" || type === "delete_customer"){
    var ecm = matchCustomerForAction(actionText(a.customer));
    if(ecm.question) return actionQuestion(ecm.question);
    var cust = ecm.customer;
    if(type === "delete_customer"){
      var custSubs = state.subscriptions.filter(function(s){
        return s.customerId === cust.id;
      });
      var custActive = custSubs.filter(subActive).length;
      var custOwed = custSubs.reduce(function(sum, s){
        return s.status === "cancelled" ? sum
          : sum + Math.max(0, num(s.price) - num(s.paid));
      }, 0);
      /* عميل عنده اشتراك شغال أو باقي مبيتمسحش: اشتراكاته كانت هتفضل
         يتيمة من غير ما تظهر في قائمة العملاء ولا يقدر يعدّلها. */
      if(custActive > 0 || custOwed > 0)
        return actionQuestion(cust.name + " عنده " +
          (custActive > 0 ? custActive + " اشتراك شغال" : "") +
          (custActive > 0 && custOwed > 0 ? " و" : "") +
          (custOwed > 0 ? "باقي عليه " + money(custOwed) : "") +
          "، فمش هينفع يتمسح دلوقتي. الغي اشتراكاته أو امسحها الأول، وبعدين امسحه.");
      return { ok:true, danger:true, confirmLabel:"تنفيذ الحذف",
        action:{ type:type, customerId:cust.id,
          prev:snapshotOf(cust, ["name","phone","notes"]),
          prevSubs:idsOf(custSubs) },
        summary:"⚠️ حذف عميل\nالاسم: " + cust.name +
          (cust.phone ? "\nالواتساب: " + cust.phone : "") + "\n" +
          (custSubs.length
            ? "عنده " + custSubs.length + " اشتراك (منهم " + custActive +
              " شغال). هيتمسح من قائمة العملاء، واشتراكاته هتفضل مسجلة باسمه زي الحذف اليدوي."
            : "معندوش اشتراكات.") +
          (custOwed > 0 ? "\nوعليه باقي " + money(custOwed) + "." : "") };
    }
    var custUpd = {}, custChanges = [];
    if(a.newName != null){
      var custNewName = actionText(a.newName);
      if(!custNewName) return actionQuestion("الاسم الجديد إيه؟");
      if(custNewName !== cust.name){
        var dupEditCust = state.customers.some(function(c){
          return c.id !== cust.id &&
            normalizeChatText(c.name) === normalizeChatText(custNewName);
        });
        if(dupEditCust)
          return actionQuestion("فيه عميل اسمه «" + custNewName +
            "» موجود أصلاً. اختار اسم تاني؟");
        custUpd.name = custNewName;
        custChanges.push("الاسم من «" + cust.name + "» لـ «" +
          custNewName + "»");
      }
    }
    if(a.phone != null){
      var custPhone = actionText(a.phone, 30);
      if(custPhone !== (cust.phone || "")){
        custUpd.phone = custPhone;
        custChanges.push(custPhone
          ? "رقم الواتساب يبقى " + custPhone : "مسح رقم الواتساب");
      }
    }
    if(a.notes != null){
      var custNotes = actionText(a.notes, 500);
      if(custNotes !== (cust.notes || "")){
        custUpd.notes = custNotes;
        custChanges.push(custNotes
          ? "الملاحظة تبقى «" + custNotes + "»" : "مسح الملاحظة");
      }
    }
    if(!custChanges.length)
      return actionQuestion("أغيّر إيه في العميل «" + cust.name + "» بالظبط؟");
    return { ok:true,
      action:{ type:type, customerId:cust.id, updates:custUpd,
        prev:snapshotOf(cust, ["name","phone","notes"]) },
      summary:"تعديل عميل\nالاسم: " + cust.name + "\n" +
        custChanges.join("\n") };
  }

  if(type === "edit_subscription" || type === "cancel_subscription" ||
     type === "delete_subscription"){
    var esm = matchCustomerForAction(actionText(a.customer));
    if(esm.question) return actionQuestion(esm.question);
    var esPlatName = "";
    if(actionText(a.platform)){
      var esp = matchPlatformForAction(actionText(a.platform), false);
      if(esp.question) return actionQuestion(esp.question);
      esPlatName = esp.name;
    }
    var verb = type === "edit_subscription" ? "أعدّله"
      : (type === "cancel_subscription" ? "ألغيه" : "أمسحه");
    var esr = matchSubForAction(esm.customer, esPlatName || null,
      type !== "cancel_subscription", verb);
    if(esr.question){
      if(type === "cancel_subscription"){
        var alreadyCancelled = state.subscriptions.some(function(s){
          return s.customerId === esm.customer.id &&
            s.status === "cancelled" &&
            (!esPlatName || normalizeChatText(subPlatformName(s)) ===
              normalizeChatText(esPlatName));
        });
        if(alreadyCancelled)
          return actionQuestion("اشتراك " + esm.customer.name +
            (esPlatName ? " في " + esPlatName : "") + " ملغي أصلاً.");
      }
      return actionQuestion(esr.question);
    }
    var esub = esr.sub;
    var esubPrev = snapshotOf(esub,
      ["customerId","price","paid","end","status","accountId"]);
    var esubRemain = Math.max(0, num(esub.price) - num(esub.paid));
    var esubHead = "العميل: " + esm.customer.name +
      "\nالمنصة: " + subPlatformName(esub) +
      "\nهيخلص: " + fmtDate(esub.end) + " (" + subStatusText(esub) + ")" +
      "\nالسعر: " + money(esub.price) + " — المدفوع: " +
      money(esub.paid) + " — الباقي: " + money(esubRemain);
    if(type === "delete_subscription"){
      var histCount = (esub.history || []).length;
      return { ok:true, danger:true, confirmLabel:"تنفيذ الحذف",
        action:{ type:type, subId:esub.id, prev:esubPrev,
          prevHist:histCount },
        summary:"⚠️ حذف اشتراك\n" + esubHead +
          "\nهيتمسح بسجل إنشائه وتجديداته ودفعاته (" + histCount +
          " حركة) ومش هيرجع." };
    }
    if(type === "cancel_subscription"){
      return { ok:true, danger:true, confirmLabel:"تنفيذ الإلغاء",
        action:{ type:type, subId:esub.id, prev:esubPrev },
        summary:"⚠️ إلغاء اشتراك\n" + esubHead +
          "\nهيبقى ملغي ومكانه على الحساب الرئيسي هيفضى" +
          (esubRemain > 0
            ? "، والباقي " + money(esubRemain) + " مش هيتحسب عليه."
            : ".") };
    }
    var subUpd = {}, subChanges = [];
    if(a.price != null){
      var newPrice = actionNum(a.price);
      if(newPrice == null || newPrice < 0)
        return actionQuestion("السعر الجديد كام؟");
      if(newPrice !== num(esub.price)){
        subUpd.price = newPrice;
        subChanges.push("السعر من " + money(esub.price) +
          " لـ " + money(newPrice));
      }
    }
    var finalPrice = subUpd.price != null ? subUpd.price : num(esub.price);
    if(a.paidAmount != null){
      var newPaid = actionNum(a.paidAmount);
      if(newPaid == null || newPaid < 0)
        return actionQuestion("المدفوع يبقى كام؟");
      newPaid = Math.min(newPaid, finalPrice);
      if(newPaid !== num(esub.paid)){
        subUpd.paid = newPaid;
        subChanges.push("المدفوع من " + money(esub.paid) +
          " لـ " + money(newPaid));
      }
    } else if(subUpd.price != null && num(esub.paid) > finalPrice){
      subUpd.paid = finalPrice;
      subChanges.push("المدفوع ينزل لـ " + money(finalPrice) +
        " عشان ميبقاش أكبر من السعر");
    }
    if(a.end != null){
      var newEnd = validDateStr(a.end);
      if(!newEnd) return actionQuestion("هيخلص إمتى بالظبط؟");
      if(newEnd < esub.start)
        return actionQuestion("تاريخ الانتهاء قبل بداية الاشتراك (" +
          fmtDate(esub.start) + ")، هيخلص إمتى بالظبط؟");
      if(newEnd !== esub.end){
        subUpd.end = newEnd;
        subChanges.push("الانتهاء من " + fmtDate(esub.end) +
          " لـ " + fmtDate(newEnd));
      }
    }
    var newAccount = null;
    if(actionBool(a.clearAccount, false) ||
       (a.account != null && !actionText(a.account))){
      if(esub.accountId){
        subUpd.accountId = null;
        subChanges.push("يتشال من حسابه الرئيسي");
      }
    } else if(a.account != null){
      var subAccList = state.accounts.filter(function(x){
        return normalizeChatText(accountPlatformName(x)) ===
          normalizeChatText(subPlatformName(esub));
      });
      var sar = matchByName(subAccList, actionText(a.account),
        function(x){ return x.name; });
      if(sar.ambiguous)
        return actionQuestion("تقصد أنهي حساب رئيسي؟ " +
          sar.ambiguous.map(function(x){ return x.name; }).join(" ولا ") + "؟");
      if(!sar.item)
        return actionQuestion("مش لاقي حساب رئيسي اسمه «" +
          actionText(a.account) + "» في " + subPlatformName(esub) +
          ". اسمه إيه بالظبط؟");
      newAccount = sar.item;
      if(newAccount.id !== (esub.accountId || null)){
        subUpd.accountId = newAccount.id;
        subChanges.push("يتنقل لحساب «" + newAccount.name + "»");
      }
    }
    if(!subChanges.length)
      return actionQuestion("أغيّر إيه في اشتراك " + esm.customer.name +
        " في " + subPlatformName(esub) + " بالظبط؟");
    var subSummary = "أعدّل اشتراك؟\n" + esubHead + "\n" +
      subChanges.join("\n");
    if(esub.status === "cancelled")
      subSummary += "\n⚠️ الاشتراك ملغي، والتعديل هيرجّعه شغال زي التعديل اليدوي.";
    var editWarnedFull = !!(newAccount && newAccount.seats &&
      accountOccupancy(newAccount.id, esub.id) >= newAccount.seats);
    if(editWarnedFull)
      subSummary += "\n⚠️ الحساب ده ممتلئ (" + newAccount.seats +
        " من " + newAccount.seats + ")";
    return { ok:true,
      action:{ type:type, subId:esub.id, updates:subUpd, prev:esubPrev,
        warnedFull:editWarnedFull },
      summary:subSummary };
  }

  if(type === "add_platform" || type === "edit_platform" ||
     type === "delete_platform" || type === "add_plan" ||
     type === "edit_plan" || type === "delete_plan"){
    function planFields(src){
      var price = actionNum(src.price);
      if(price != null && price < 0) return { question:"السعر كام؟" };
      var cost = actionNum(src.cost);
      if(cost != null && cost < 0) return { question:"التكلفة كام؟" };
      var months = src.months == null ? null : actionInt(src.months);
      var days = src.days == null ? null : actionInt(src.days);
      if(src.months != null && src.days != null)
        return { question:"المدة قد إيه بالظبط؟" };
      if(src.months != null && (months == null || months < 1 || months > 60))
        return { question:"المدة قد إيه؟" };
      if(src.days != null && (days == null || days < 1 || days > 3660))
        return { question:"المدة قد إيه؟" };
      var seats = src.seats == null ? null : actionInt(src.seats);
      if(src.seats != null && (seats == null || seats < 0 || seats > 1000))
        return { question:"عدد الأماكن كام؟" };
      return { price:price, cost:cost, months:months, days:days,
        seats:seats === 0 ? null : seats, seatsGiven:src.seats != null };
    }
    if(type === "add_platform"){
      var platName = actionText(a.name);
      if(!platName) return actionQuestion("اسم المنصة إيه؟");
      var dupPlat = state.platforms.some(function(p){
        return normalizeChatText(p.name) === normalizeChatText(platName);
      });
      if(dupPlat)
        return actionQuestion("منصة «" + platName + "» موجودة أصلاً عندك.");
      var pf = planFields(a);
      if(pf.question) return actionQuestion(pf.question);
      var newPlanName = actionText(a.planName) || "اشتراك";
      return { ok:true,
        action:{ type:type, name:platName, planName:newPlanName,
          price:pf.price == null ? 0 : pf.price,
          cost:pf.cost == null ? 0 : pf.cost,
          durValue:pf.days || pf.months || 1,
          durUnit:pf.days ? "days" : "months",
          seats:pf.seats },
        summary:"منصة جديدة\nالمنصة: " + platName +
          "\nالخطة: " + newPlanName +
          "\nالسعر: " + (pf.price != null ? money(pf.price) : "مش مذكور") +
          "\nالمدة: " + (pf.days ? pf.days + " يوم"
            : (pf.months || 1) + " شهر") };
    }
    var pm2 = matchPlatformForAction(actionText(a.platform), false);
    if(pm2.question) return actionQuestion(pm2.question);
    var plat2 = pm2.platform;
    if(type === "delete_platform"){
      var platAccs = state.accounts.filter(function(x){
        return x.platformId === plat2.id ||
          normalizeChatText(accountPlatformName(x)) ===
            normalizeChatText(plat2.name);
      });
      var platSubs = state.subscriptions.filter(function(s){
        return s.platformId === plat2.id ||
          normalizeChatText(subPlatformName(s)) ===
            normalizeChatText(plat2.name);
      });
      return { ok:true, danger:true, confirmLabel:"تنفيذ الحذف",
        action:{ type:type, platformId:plat2.id,
          prev:snapshotOf(plat2, ["name","active"]),
          prevPlans:idsOf(plat2.plans || []),
          prevAccs:idsOf(platAccs), prevSubs:idsOf(platSubs) },
        summary:"⚠️ حذف منصة\nالمنصة: " + plat2.name +
          "\nخططها (" + (plat2.plans || []).length + ") هتتمسح معاها. " +
          (platAccs.length || platSubs.length
            ? "عليها " + platAccs.length + " حساب رئيسي و" +
              platSubs.length + " اشتراك، ودول هيفضلوا زي ما هم باسم المنصة."
            : "مفيش حسابات ولا اشتراكات عليها.") };
    }
    if(type === "edit_platform"){
      var platUpd = {}, platChanges = [];
      if(a.newName != null){
        var platNewName = actionText(a.newName);
        if(!platNewName) return actionQuestion("الاسم الجديد إيه؟");
        if(platNewName !== plat2.name){
          var dupPlatName = state.platforms.some(function(p){
            return p.id !== plat2.id &&
              normalizeChatText(p.name) ===
                normalizeChatText(platNewName);
          });
          if(dupPlatName)
            return actionQuestion("فيه منصة اسمها «" + platNewName +
              "» موجودة أصلاً. اختار اسم تاني؟");
          platUpd.name = platNewName;
          platChanges.push("الاسم من «" + plat2.name + "» لـ «" +
            platNewName + "»");
        }
      }
      if(a.active === true || a.active === false){
        if(a.active !== (plat2.active !== false)){
          platUpd.active = a.active;
          platChanges.push(a.active
            ? "تبقى نشطة" : "تبقى مش نشطة");
        }
      }
      if(!platChanges.length)
        return actionQuestion("أغيّر إيه في منصة «" + plat2.name +
          "» بالظبط؟");
      return { ok:true,
        action:{ type:type, platformId:plat2.id, updates:platUpd,
          prev:snapshotOf(plat2, ["name","active"]) },
        summary:"تعديل منصة\nالمنصة: " + plat2.name + "\n" +
          platChanges.join("\n") };
    }
    if(type === "add_plan"){
      var addPlanName = actionText(a.name);
      if(!addPlanName) return actionQuestion("اسم الخطة إيه؟");
      var dupPlan = (plat2.plans || []).some(function(pl){
        return normalizeChatText(pl.name) ===
          normalizeChatText(addPlanName);
      });
      if(dupPlan)
        return actionQuestion("فيه خطة اسمها «" + addPlanName +
          "» في " + plat2.name + " موجودة أصلاً.");
      var apf = planFields(a);
      if(apf.question) return actionQuestion(apf.question);
      if(apf.price == null) return actionQuestion("بكام الخطة؟");
      return { ok:true,
        action:{ type:type, platformId:plat2.id, name:addPlanName,
          price:apf.price, cost:apf.cost == null ? 0 : apf.cost,
          durValue:apf.days || apf.months || 1,
          durUnit:apf.days ? "days" : "months", seats:apf.seats },
        summary:"خطة جديدة\nالمنصة: " + plat2.name +
          "\nالخطة: " + addPlanName +
          "\nالسعر: " + money(apf.price) +
          "\nالمدة: " + (apf.days ? apf.days + " يوم"
            : (apf.months || 1) + " شهر") };
    }
    var plm = matchPlanForAction(plat2, actionText(a.plan));
    if(plm.question) return actionQuestion(plm.question);
    var plan2 = plm.plan;
    var planPrev = snapshotOf(plan2,
      ["name","price","cost","durValue","durUnit","seats"]);
    if(type === "delete_plan"){
      var planSubs = state.subscriptions.filter(function(s){
        return s.planId === plan2.id;
      });
      return { ok:true, danger:true, confirmLabel:"تنفيذ الحذف",
        action:{ type:type, platformId:plat2.id, planId:plan2.id,
          prev:planPrev, prevSubs:idsOf(planSubs) },
        summary:"⚠️ حذف خطة\nالمنصة: " + plat2.name +
          "\nالخطة: " + plan2.name + " — السعر: " + money(plan2.price) +
          "\n" + (planSubs.length
            ? "فيه " + planSubs.length +
              " اشتراك عليها، وهيفضلوا زي ما هم باسم الخطة."
            : "مفيش اشتراكات عليها.") };
    }
    var epf = planFields(a);
    if(epf.question) return actionQuestion(epf.question);
    var planUpd = {}, planChanges = [];
    if(a.newName != null){
      var planNewName = actionText(a.newName);
      if(!planNewName) return actionQuestion("الاسم الجديد إيه؟");
      if(planNewName !== plan2.name){
        var dupPlanName = (plat2.plans || []).some(function(pl){
          return pl.id !== plan2.id &&
            normalizeChatText(pl.name) ===
              normalizeChatText(planNewName);
        });
        if(dupPlanName)
          return actionQuestion("فيه خطة اسمها «" + planNewName +
            "» في " + plat2.name + " موجودة أصلاً. اختار اسم تاني؟");
        planUpd.name = planNewName;
        planChanges.push("الاسم من «" + plan2.name + "» لـ «" +
          planNewName + "»");
      }
    }
    if(epf.price != null && epf.price !== num(plan2.price)){
      planUpd.price = epf.price;
      planChanges.push("السعر من " + money(plan2.price) +
        " لـ " + money(epf.price));
    }
    if(epf.cost != null && epf.cost !== num(plan2.cost)){
      planUpd.cost = epf.cost;
      planChanges.push("التكلفة من " + money(plan2.cost) +
        " لـ " + money(epf.cost));
    }
    if(epf.days || epf.months){
      var ndv = epf.days || epf.months;
      var ndu = epf.days ? "days" : "months";
      if(ndv !== num(plan2.durValue) || ndu !== plan2.durUnit){
        planUpd.durValue = ndv; planUpd.durUnit = ndu;
        planChanges.push("المدة تبقى " +
          (ndu === "days" ? ndv + " يوم" : ndv + " شهر"));
      }
    }
    if(epf.seatsGiven &&
       epf.seats !== (plan2.seats == null ? null : plan2.seats)){
      planUpd.seats = epf.seats;
      planChanges.push(epf.seats == null
        ? "الأماكن تبقى من غير حد" : "الأماكن تبقى " + epf.seats);
    }
    if(!planChanges.length)
      return actionQuestion("أغيّر إيه في خطة «" + plan2.name +
        "» في " + plat2.name + " بالظبط؟");
    return { ok:true,
      action:{ type:type, platformId:plat2.id, planId:plan2.id,
        updates:planUpd, prev:planPrev },
      summary:"تعديل خطة\nالمنصة: " + plat2.name +
        "\nالخطة: " + plan2.name + "\n" + planChanges.join("\n") };
  }

  return actionQuestion("معرفتش أنفّذ ده، قوله تاني بوضوح.");
}
function executeChatAction(action){
  if(action.type === "add_customer"){
    /* نفس العميل اتنفّذ قبل كده (بطاقة الاشتراك ضافته، أو دوس تنفيذ مرتين):
       مفيش داعي نرفض — نقوله موجود خلاص. */
    var sameC = state.customers.filter(function(c){
      return normalizeChatText(c.name) === normalizeChatText(action.name);
    });
    var samePhoneC = sameC.filter(function(c){
      var a = String(c.phone || "").replace(/\D/g, "");
      var b = String(action.phone || "").replace(/\D/g, "");
      return !a || !b || a === b;
    });
    if(samePhoneC.length && !action.force)
      return "العميل «" + action.name + "» موجود بالفعل ✅ — مفيش حاجة تانية تتعمل.";
    if(sameC.length && !action.force)
      throw new Error("فيه عميل بنفس الاسم موجود أصلاً برقم تاني، فمنفّذتش حاجة.");
    state.customers.push({ id:uid(), name:action.name, phone:action.phone, notes:"" });
    return "اتضاف العميل «" + action.name + "» ✅";
  }
  if(action.type === "add_account"){
    var plat = ensurePlatform(action.platformName);
    ensurePlan(plat);
    var dupAcc = state.accounts.some(function(x){
      return normalizeChatText(accountPlatformName(x)) ===
          normalizeChatText(plat.name) &&
        normalizeChatText(x.name) === normalizeChatText(action.name);
    });
    if(dupAcc && !action.force)
      throw new Error("فيه حساب رئيسي بنفس الاسم موجود أصلاً، فمنفّذتش حاجة.");
    state.accounts.push({ id:uid(), platformId:plat.id, platformName:plat.name,
      name:action.name, email:action.email || "", start:"", end:action.end,
      seats:action.seats, renewalCost:action.renewalCost, notes:"",
      status:"active", createdAt:new Date().toISOString() });
    return "اتضاف الحساب الرئيسي «" + action.name + "» ✅ هيخلص " + fmtDate(action.end);
  }
  if(action.type === "add_subscription"){
    var customer = null;
    if(action.createCustomer){
      var dupNew = state.customers.some(function(c){
        return normalizeChatText(c.name) ===
          normalizeChatText(action.createCustomer.name);
      });
      if(dupNew){
        /* العميل اتضاف من بطاقة العميل اللي فوق (أو من تنفيذ سابق) —
           نربط الاشتراك بيه بدل ما نرفض، بشرط نفس الرقم. */
        var dupPhoneOk = state.customers.filter(function(c){
          if(normalizeChatText(c.name) !== normalizeChatText(action.createCustomer.name)) return false;
          var a = String(c.phone || "").replace(/\D/g, "");
          var b = String(action.createCustomer.phone || "").replace(/\D/g, "");
          return !a || !b || a === b;
        });
        if(!dupPhoneOk.length)
          throw new Error("فيه عميل بنفس الاسم برقم تاني، فمنفّذتش حاجة عشان ميبقاش مكرر.");
        customer = dupPhoneOk[0];
      } else {
        customer = { id:uid(), name:action.createCustomer.name,
          phone:action.createCustomer.phone || "", notes:"" };
        state.customers.push(customer);
      }
    } else {
      customer = findCustomer(action.customerId);
      if(!customer) throw new Error("العميل ده مش موجود دلوقتي، فمنفّذتش حاجة.");
      var dupSub = state.subscriptions.some(function(s){
        return s.customerId === customer.id && s.status !== "cancelled" &&
          normalizeChatText(subPlatformName(s)) ===
            normalizeChatText(action.platformName) &&
          s.start === action.start && s.end === action.end &&
          num(s.price) === num(action.price) &&
          (s.accountId || null) === (action.accountId || null);
      });
      if(dupSub)
        throw new Error("الاشتراك ده موجود أصلاً بنفس البيانات، فمنفّذتش حاجة عشان ميبقاش مكرر.");
    }
    var sPlat = ensurePlatform(action.platformName);
    var plan = null;
    (sPlat.plans || []).forEach(function(pl){
      if(action.planId && pl.id === action.planId) plan = pl;
    });
    if(!plan) plan = ensurePlan(sPlat);
    var account = action.accountId ? findAccount(action.accountId) : null;
    if(action.accountId && !account)
      throw new Error("الحساب الرئيسي ده مش موجود دلوقتي، فمنفّذتش حاجة.");
    if(account && normalizeChatText(accountPlatformName(account)) !==
        normalizeChatText(sPlat.name))
      throw new Error("الحساب الرئيسي ده اتغيّر، فمنفّذتش حاجة. اطلب الأمر تاني.");
    if(account && account.seats && !action.warnedFull &&
       accountOccupancy(account.id, null) >= account.seats)
      throw new Error("الحساب ده بقى ممتلئ من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب الأمر تاني.");
    state.subscriptions.push({
      id:uid(), customerId:customer.id, customerName:customer.name,
      platformId:sPlat.id, platformName:sPlat.name,
      planId:plan.id, planName:action.planName || plan.name,
      durValue:action.durValue, durUnit:action.durUnit,
      start:action.start, end:action.end, price:action.price,
      cost:num(action.cost),
      paid:action.paidAmount, status:"active",
      accountId:account ? account.id : null, ref:"", notes:"",
      createdAt:new Date().toISOString(),
      history:[{ type:"إنشاء", date:action.start, price:action.price,
        cost:num(action.cost), paid:action.paidAmount }]
    });
    return "اتضاف اشتراك " + customer.name + " في " + sPlat.name +
      " ✅ هيخلص " + fmtDate(action.end);
  }
  if(action.type === "renew_subscription"){
    var sub = findSub(action.subId);
    if(!sub) throw new Error("الاشتراك ده مش موجود دلوقتي، فمنفّذتش حاجة.");
    if(action.prevEnd !== undefined &&
       (sub.end !== action.prevEnd || num(sub.price) !== num(action.prevPrice) ||
        num(sub.paid) !== num(action.prevPaid) ||
        (sub.status || "active") !== action.prevStatus))
      throw new Error("الاشتراك ده اتغيّر من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب التجديد تاني.");
    var prevOwed = Math.max(0, num(sub.price) - num(sub.paid));
    sub.end = action.end;
    if(action.durValue){ sub.durValue = action.durValue; sub.durUnit = action.durUnit; }
    if(action.cost != null) sub.cost = num(action.cost);
    sub.price = action.price + prevOwed;
    sub.paid = action.paidFull ? sub.price
      : Math.max(0, Math.min(num(action.paidAmount), sub.price));
    sub.status = "active";
    if(!sub.history) sub.history = [];
    sub.history.push({ type:"تجديد", date:todayStr(), price:action.price,
      cost:num(sub.cost), paid:sub.paid });
    return "اتجدّد اشتراك " + action.customerName + " في " + action.platformName +
      " ✅ هيخلص " + fmtDate(sub.end);
  }
  if(action.type === "delete_sale"){
    var goneSale = (state.sales || []).filter(function(x){ return x.id === action.saleId; })[0];
    if(!goneSale) throw new Error("البيع ده مش موجود دلوقتي، فمنفّذتش حاجة.");
    if(num(goneSale.amount) !== num(action.prevAmount) ||
       num(goneSale.paid) !== num(action.prevPaid))
      throw new Error("البيع ده اتغيّر من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب الحذف تاني.");
    state.sales = state.sales.filter(function(x){ return x.id !== action.saleId; });
    return "اتمسح البيع ✅";
  }
  if(action.type === "delete_expense"){
    var goneExp = (state.expenses || []).filter(function(e){ return e.id === action.expenseId; })[0];
    if(!goneExp) throw new Error("المصروف ده مش موجود دلوقتي، اطلب الحذف تاني.");
    if(num(goneExp.amount) !== num(action.prevAmount))
      throw new Error("المصروف ده اتغيّر من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب الحذف تاني.");
    state.expenses = state.expenses.filter(function(e){ return e.id !== action.expenseId; });
    return "اتمسح مصروف " + (goneExp.title || "") + " ✅";
  }
  if(action.type === "edit_sale"){
    var edSaleNow = (state.sales || []).filter(function(x){ return x.id === action.saleId; })[0];
    if(!edSaleNow) throw new Error("البيع ده مش موجود دلوقتي، اطلب التعديل تاني.");
    if(num(edSaleNow.amount) !== num(action.prevAmount))
      throw new Error("البيع ده اتغيّر من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب التعديل تاني.");
    edSaleNow.amount = num(action.amount);
    return "اتعدّل بيع " + (edSaleNow.service || "") +
      (edSaleNow.customerName ? " لـ " + edSaleNow.customerName : "") +
      " لـ " + money(edSaleNow.amount) + " ✅";
  }
  if(action.type === "edit_expense"){
    var edExpNow = (state.expenses || []).filter(function(e){ return e.id === action.expenseId; })[0];
    if(!edExpNow) throw new Error("المصروف ده مش موجود دلوقتي، اطلب التعديل تاني.");
    if(num(edExpNow.amount) !== num(action.prevAmount))
      throw new Error("المصروف ده اتغيّر من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب التعديل تاني.");
    edExpNow.amount = num(action.amount);
    return "اتعدّل مصروف " + (edExpNow.title || "") + " لـ " + money(edExpNow.amount) + " ✅";
  }
  if(action.type === "add_expense"){
    if(!state.expenses) state.expenses = [];
    state.expenses.push({
      id: uid(), title: action.title, category: action.category || "",
      date: action.date, amount: num(action.amount), notes: ""
    });
    return "اتسجل مصروف " + action.title + " بمبلغ " + money(action.amount) + " ✅";
  }
  if(action.type === "add_sale"){
    if(!state.sales) state.sales = [];
    state.sales.push({
      id: uid(), date: action.date, customerName: action.customerName || "",
      service: action.service, amount: num(action.amount),
      paid: Math.min(num(action.paid), num(action.amount)),
      notes: "", createdAt: new Date().toISOString()
    });
    return "اتسجل بيع " + action.service + " بمبلغ " + money(action.amount) + " ✅" +
      (num(action.amount) - num(action.paid) > 0
        ? " والباقي " + money(num(action.amount) - num(action.paid)) + "."
        : " ومتسدد بالكامل.");
  }
  if(action.type === "sale_payment"){
    var paySale = (state.sales || []).filter(function(x){ return x.id === action.saleId; })[0];
    if(!paySale) throw new Error("البيع ده مش موجود دلوقتي، فمنفّذتش حاجة.");
    if(num(paySale.amount) !== num(action.prevAmount) ||
       num(paySale.paid) !== num(action.prevPaid))
      throw new Error("البيع ده اتغيّر من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب الدفع تاني.");
    var payRemain = Math.max(0, num(paySale.amount) - num(paySale.paid));
    if(payRemain <= 0) throw new Error("البيع ده متسدد بالكامل، مفيش باقي.");
    var payApplied = Math.min(num(action.amount), payRemain);
    paySale.paid = num(paySale.paid) + payApplied;
    return "اتسجّل دفع " + money(payApplied) + " ✅" +
      (payRemain - payApplied > 0
        ? " ولسه باقي " + money(payRemain - payApplied) + "."
        : " وكده البيع دفع كله ✅");
  }
  if(action.type === "record_payment"){
    var pSub = findSub(action.subId);
    if(!pSub) throw new Error("الاشتراك ده مش موجود دلوقتي، فمنفّذتش حاجة.");
    if(action.prevPrice !== undefined &&
       (num(pSub.price) !== num(action.prevPrice) ||
        num(pSub.paid) !== num(action.prevPaid) ||
        (pSub.status || "active") !== action.prevStatus))
      throw new Error("الاشتراك ده اتغيّر من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب تسجيل الدفع تاني.");
    var remain = Math.max(0, num(pSub.price) - num(pSub.paid));
    if(remain <= 0) throw new Error("ده دفع كله خلاص، مفيش باقي.");
    var applied = Math.min(num(action.amount), remain);
    pSub.paid = num(pSub.paid) + applied;
    if(!pSub.history) pSub.history = [];
    pSub.history.push({ type:"دفع", date:todayStr(), price:0, cost:0, paid:applied });
    var left = remain - applied;
    return "اتسجّل دفع " + money(applied) + " من " + action.customerName + " ✅" +
      (left > 0 ? " ولسه باقي " + money(left) + "." : " وكده دفع كله ✅");
  }
  if(action.type === "edit_account" || action.type === "delete_account"){
    var acc = findAccount(action.accountId);
    if(!acc) throw new Error("الحساب الرئيسي ده مش موجود دلوقتي، فمنفّذتش حاجة.");
    assertUnchanged(acc, action.prev);
    if(action.type === "delete_account"){
      var linkedNow = state.subscriptions.filter(function(s){
        return s.accountId === acc.id;
      });
      if(idsOf(linkedNow) !== action.prevLinked)
        throw new Error("العملاء اللي على الحساب ده اتغيّروا من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب الحذف تاني.");
      /* نفس الحذف اليدوي: الحساب يتمسح والاشتراكات تفضل من غيره. */
      state.accounts = state.accounts.filter(function(x){
        return x.id !== acc.id;
      });
      state.subscriptions.forEach(function(s){
        if(s.accountId === acc.id) s.accountId = null;
      });
      return "اتمسح الحساب الرئيسي «" + acc.name + "» ✅";
    }
    var accUpd = action.updates || {};
    /* اسم أو منصة اتغيروا: التكرار بيتراجع وقت التنفيذ برضه، عشان
       حساب بنفس الاسم ممكن يكون اتضاف بعد ما البطاقة ظهرت. */
    if(accUpd.name || accUpd.platformName){
      var finalAccName = accUpd.name || acc.name;
      var finalPlatName = accUpd.platformName || accountPlatformName(acc);
      var dupAccEdit = state.accounts.some(function(x){
        return x.id !== acc.id &&
          normalizeChatText(accountPlatformName(x)) ===
            normalizeChatText(finalPlatName) &&
          normalizeChatText(x.name) === normalizeChatText(finalAccName);
      });
      if(dupAccEdit)
        throw new Error("فيه حساب رئيسي بنفس الاسم موجود أصلاً، فمنفّذتش حاجة.");
    }
    if(accUpd.platformName){
      var newPlat = ensurePlatform(accUpd.platformName);
      ensurePlan(newPlat);
      acc.platformId = newPlat.id;
      acc.platformName = newPlat.name;
    }
    ["name","email","end","seats","renewalCost","status","notes"]
      .forEach(function(k){
        if(k in accUpd) acc[k] = accUpd[k];
      });
    return "اتعدّل الحساب الرئيسي «" + acc.name + "» ✅";
  }
  if(action.type === "edit_customer" || action.type === "delete_customer"){
    var cust = findCustomer(action.customerId);
    if(!cust) throw new Error("العميل ده مش موجود دلوقتي، فمنفّذتش حاجة.");
    assertUnchanged(cust, action.prev);
    if(action.type === "delete_customer"){
      var custSubsNow = state.subscriptions.filter(function(s){
        return s.customerId === cust.id;
      });
      if(idsOf(custSubsNow) !== action.prevSubs)
        throw new Error("اشتراكات العميل ده اتغيّرت من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب الحذف تاني.");
      /* نفس الاشتراكات ممكن تكون اتجددت أو بقى عليها باقي بعد
         البطاقة، فالحظر بيتراجع وقت التنفيذ زي وقت التجهيز. */
      var custActiveNow = custSubsNow.filter(subActive).length;
      var custOwedNow = custSubsNow.reduce(function(sum, s){
        return s.status === "cancelled" ? sum
          : sum + Math.max(0, num(s.price) - num(s.paid));
      }, 0);
      if(custActiveNow > 0 || custOwedNow > 0)
        throw new Error(cust.name + " بقى عنده اشتراك شغال أو باقي عليه فلوس، فمنفّذتش الحذف. الغي اشتراكاته أو امسحها الأول.");
      /* نفس الحذف اليدوي: العميل يتمسح من القائمة واشتراكاته تفضل. */
      state.customers = state.customers.filter(function(c){
        return c.id !== cust.id;
      });
      return "اتمسح العميل «" + cust.name + "» ✅";
    }
    var custUpd = action.updates || {};
    if(custUpd.name && state.customers.some(function(c){
      return c.id !== cust.id &&
        normalizeChatText(c.name) === normalizeChatText(custUpd.name);
    }))
      throw new Error("فيه عميل بنفس الاسم موجود أصلاً، فمنفّذتش حاجة.");
    ["name","phone","notes"].forEach(function(k){
      if(k in custUpd) cust[k] = custUpd[k];
    });
    if(custUpd.name)
      state.subscriptions.forEach(function(s){
        if(s.customerId === cust.id) s.customerName = cust.name;
      });
    return "اتعدّل العميل «" + cust.name + "» ✅";
  }
  if(action.type === "edit_subscription" ||
     action.type === "cancel_subscription" ||
     action.type === "delete_subscription"){
    var esub = findSub(action.subId);
    if(!esub) throw new Error("الاشتراك ده مش موجود دلوقتي، فمنفّذتش حاجة.");
    assertUnchanged(esub, action.prev);
    var esubCust = findCustomer(esub.customerId);
    var esubCustName = esubCust ? esubCust.name
      : (esub.customerName || "العميل");
    if(action.type === "delete_subscription"){
      if((esub.history || []).length !== action.prevHist)
        throw new Error("الاشتراك ده اتغيّر من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب الحذف تاني.");
      state.subscriptions = state.subscriptions.filter(function(s){
        return s.id !== esub.id;
      });
      return "اتمسح اشتراك " + esubCustName + " في " +
        subPlatformName(esub) + " ✅";
    }
    if(action.type === "cancel_subscription"){
      if(esub.status === "cancelled")
        throw new Error("الاشتراك ده ملغي أصلاً، فمنفّذتش حاجة.");
      esub.status = "cancelled";
      return "اتلغى اشتراك " + esubCustName + " في " +
        subPlatformName(esub) + " ✅";
    }
    var subUpd = action.updates || {};
    if(subUpd.accountId){
      var targetAcc = findAccount(subUpd.accountId);
      if(!targetAcc)
        throw new Error("الحساب الرئيسي ده مش موجود دلوقتي، فمنفّذتش حاجة.");
      if(normalizeChatText(accountPlatformName(targetAcc)) !==
         normalizeChatText(subPlatformName(esub)))
        throw new Error("الحساب الرئيسي ده اتغيّر، فمنفّذتش حاجة. اطلب الأمر تاني.");
      if(targetAcc.seats && !action.warnedFull &&
         accountOccupancy(targetAcc.id, esub.id) >= targetAcc.seats)
        throw new Error("الحساب ده بقى ممتلئ من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب الأمر تاني.");
    }
    var oldPrice = num(esub.price), oldPaid = num(esub.paid);
    ["price","paid","end","accountId"].forEach(function(k){
      if(k in subUpd) esub[k] = subUpd[k];
    });
    if("end" in subUpd && esub.start){
      var editDur = inferDuration(esub.start, esub.end);
      esub.durValue = editDur.durValue; esub.durUnit = editDur.durUnit;
    }
    /* نفس التعديل اليدوي: تعديل اشتراك ملغي بيرجّعه شغال. وآخر حركة
       إنشاء/تجديد في السجل بتتعدّل بفرق السعر والمدفوع بس، عشان
       الدفعات المسجلة لوحدها متتحسبش مرتين في الدخل. */
    if(esub.status === "cancelled") esub.status = "active";
    if(("price" in subUpd || "paid" in subUpd) &&
       esub.history && esub.history.length){
      for(var hi = esub.history.length - 1; hi >= 0; hi--){
        if(esub.history[hi].type !== "دفع"){
          esub.history[hi].price = Math.max(0,
            num(esub.history[hi].price) + (num(esub.price) - oldPrice));
          esub.history[hi].paid = Math.max(0,
            num(esub.history[hi].paid) + (num(esub.paid) - oldPaid));
          break;
        }
      }
    }
    return "اتعدّل اشتراك " + esubCustName + " في " +
      subPlatformName(esub) + " ✅ هيخلص " + fmtDate(esub.end);
  }
  if(action.type === "add_platform"){
    var dupPlatNow = state.platforms.some(function(p){
      return normalizeChatText(p.name) ===
        normalizeChatText(action.name);
    });
    if(dupPlatNow)
      throw new Error("المنصة دي موجودة أصلاً، فمنفّذتش حاجة.");
    var addedPlat = ensurePlatform(action.name);
    addedPlat.plans = [{ id:uid(), name:action.planName,
      durValue:action.durValue, durUnit:action.durUnit,
      price:action.price, cost:action.cost, seats:action.seats }];
    return "اتضافت منصة «" + addedPlat.name + "» ✅";
  }
  if(action.type === "edit_platform" || action.type === "delete_platform" ||
     action.type === "add_plan" || action.type === "edit_plan" ||
     action.type === "delete_plan"){
    var plat = findPlatform(action.platformId);
    if(!plat) throw new Error("المنصة دي مش موجودة دلوقتي، فمنفّذتش حاجة.");
    if(action.type === "delete_platform"){
      assertUnchanged(plat, action.prev);
      var platAccsNow = state.accounts.filter(function(x){
        return x.platformId === plat.id ||
          normalizeChatText(accountPlatformName(x)) ===
            normalizeChatText(plat.name);
      });
      var platSubsNow = state.subscriptions.filter(function(s){
        return s.platformId === plat.id ||
          normalizeChatText(subPlatformName(s)) ===
            normalizeChatText(plat.name);
      });
      if(idsOf(plat.plans || []) !== action.prevPlans ||
         idsOf(platAccsNow) !== action.prevAccs ||
         idsOf(platSubsNow) !== action.prevSubs)
        throw new Error("حسابات أو اشتراكات المنصة دي اتغيّرت من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب الحذف تاني.");
      state.platforms = state.platforms.filter(function(p){
        return p.id !== plat.id;
      });
      return "اتمسحت منصة «" + plat.name + "» ✅";
    }
    if(action.type === "edit_platform"){
      assertUnchanged(plat, action.prev);
      var platUpd = action.updates || {};
      if(platUpd.name){
        var dupPlatEdit = state.platforms.some(function(p){
          return p.id !== plat.id &&
            normalizeChatText(p.name) ===
              normalizeChatText(platUpd.name);
        });
        if(dupPlatEdit)
          throw new Error("فيه منصة بنفس الاسم موجودة أصلاً، فمنفّذتش حاجة.");
        var oldPlatName = plat.name;
        plat.name = platUpd.name;
        state.accounts.forEach(function(x){
          if(x.platformId === plat.id ||
             (!findPlatform(x.platformId) &&
              normalizeChatText(x.platformName) ===
                normalizeChatText(oldPlatName)))
            x.platformName = plat.name;
        });
        state.subscriptions.forEach(function(s){
          if(s.platformId === plat.id ||
             (!findPlatform(s.platformId) &&
              normalizeChatText(s.platformName) ===
                normalizeChatText(oldPlatName)))
            s.platformName = plat.name;
        });
      }
      if("active" in platUpd) plat.active = platUpd.active;
      return "اتعدّلت منصة «" + plat.name + "» ✅";
    }
    if(action.type === "add_plan"){
      var dupPlanNow = (plat.plans || []).some(function(pl){
        return normalizeChatText(pl.name) ===
          normalizeChatText(action.name);
      });
      if(dupPlanNow)
        throw new Error("الخطة دي موجودة أصلاً في المنصة، فمنفّذتش حاجة.");
      if(!Array.isArray(plat.plans)) plat.plans = [];
      plat.plans.push({ id:uid(), name:action.name,
        durValue:action.durValue, durUnit:action.durUnit,
        price:action.price, cost:action.cost, seats:action.seats });
      return "اتضافت خطة «" + action.name + "» في " + plat.name + " ✅";
    }
    var plan = null;
    (plat.plans || []).forEach(function(pl){
      if(pl.id === action.planId) plan = pl;
    });
    if(!plan) throw new Error("الخطة دي مش موجودة دلوقتي، فمنفّذتش حاجة.");
    assertUnchanged(plan, action.prev);
    if(action.type === "delete_plan"){
      var planSubsNow = state.subscriptions.filter(function(s){
        return s.planId === plan.id;
      });
      if(idsOf(planSubsNow) !== action.prevSubs)
        throw new Error("اشتراكات الخطة دي اتغيّرت من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب الحذف تاني.");
      plat.plans = plat.plans.filter(function(pl){
        return pl.id !== plan.id;
      });
      return "اتمسحت خطة «" + plan.name + "» من " + plat.name + " ✅";
    }
    var planUpd = action.updates || {};
    if(planUpd.name && (plat.plans || []).some(function(pl){
      return pl.id !== plan.id &&
        normalizeChatText(pl.name) === normalizeChatText(planUpd.name);
    }))
      throw new Error("فيه خطة بنفس الاسم موجودة أصلاً في المنصة، فمنفّذتش حاجة.");
    ["name","price","cost","durValue","durUnit","seats"]
      .forEach(function(k){
        if(k in planUpd) plan[k] = planUpd[k];
      });
    if(planUpd.name)
      state.subscriptions.forEach(function(s){
        if(s.planId === plan.id) s.planName = plan.name;
      });
    return "اتعدّلت خطة «" + plan.name + "» في " + plat.name + " ✅";
  }
  throw new Error("معرفتش أنفّذ ده.");
}
function findChatActionMessage(actionId){
  for(var i=0;i<chatMessages.length;i++)
    if(chatMessages[i].actionId === actionId) return chatMessages[i];
  return null;
}
/* أوامر الرسالة الواحدة ممكن تعتمد على بعض (عميل ثم اشتراكه مثلاً):
   التابع مبيتنفذش قبل اللي قبله، ولو اللي قبله اتلغى أو فشل
   التابع بيتمنع نهائياً بدل ما يتنفذ على بيانات ناقصة. */
function chatActionDependencyState(msg){
  var deps = (msg && msg.dependsOn) || [];
  var pending = false, blocked = false;
  deps.forEach(function(id){
    var dep = findChatActionMessage(id);
    if(!dep || dep.actionState === "cancelled" ||
       dep.actionState === "blocked") blocked = true;
    else if(dep.actionState !== "done") pending = true;
  });
  return { pending:pending, blocked:blocked };
}
function blockChatDependents(actionId){
  chatMessages.slice().forEach(function(m){
    if(m.actionState !== "pending" || !m.dependsOn ||
       m.dependsOn.indexOf(actionId) < 0) return;
    m.actionState = "blocked";
    m.text += "\n⚠️ مش هينفع يتنفذ عشان الأمر اللي قبله متنفّذش.";
    blockChatDependents(m.actionId);
  });
}
function confirmChatAction(actionId){
  var msg = findChatActionMessage(actionId);
  /* أثناء سؤال شغال مفيش تنفيذ، عشان البيانات متتغيرش تحت الطلب.
     والضغط مرتين آمن: الحالة بتتغير لـ working قبل أي حاجة. */
  if(!msg || msg.actionState !== "pending" || !state || chatBusy) return;
  var depState = chatActionDependencyState(msg);
  if(depState.blocked){
    msg.actionState = "blocked";
    msg.text += "\n⚠️ مش هينفع يتنفذ عشان الأمر اللي قبله متنفّذش.";
    blockChatDependents(msg.actionId);
    renderChatMessages();
    return;
  }
  if(depState.pending) return;
  /* بطاقتين متطابقتين مش ورا بعض: لو واحدة منهم اتنفذت، التانية متتنفذش
     تاني — كانت ممكن تتأكد مرتين وتعني كتابة مكررة. */
  try{
    var keyOf = function(a){
      if(!a || !a.type) return "";
      return [a.type, a.customer || a.name || a.customerName || "", a.platformName || a.service || "",
        a.amount != null ? a.amount : (a.price != null ? a.price : ""),
        a.date || a.start || "", a.paid != null ? a.paid : (a.paidAmount != null ? a.paidAmount : "")].join("|");
    };
    var myKey = keyOf(msg.action);
    var alreadyDone = (typeof chatMessages !== "undefined" ? chatMessages : []).some(function(x){
      return x && x !== msg && x.action && x.actionState === "done" && keyOf(x.action) === myKey;
    });
    if(myKey && alreadyDone){
      msg.actionState = "cancelled";
      msg.text += "\n⚠️ فيه بطاقة زيها اتنفذت خلاص، فمش هتتنفذ تاني.";
      renderChatMessages();
      return;
    }
  }catch(e){}
  msg.actionState = "working";
  renderChatMessages();
  var generation = chatGeneration;
  var before = JSON.stringify(state);
  var actionToExecute = msg.action;
  if(msg.dependsOn && msg.dependsOn.length && msg.rawAction){
    /* البطاقة التابعة اتجهزت على نسخة محاكاة فيها الأمر اللي قبلها
       متنفذ، فمعرّفاتها الداخلية من المحاكاة. بعد تنفيذ اللي قبلها
       بنعيد تجهيزها على البيانات الحقيقية، وبنفس الملخص اللي شافه
       المستخدم بالظبط، وإلا مننفّذش. */
    var reprep = null;
    try{ reprep = prepareChatAction(msg.rawAction); }catch(e){ reprep = null; }
    if(!reprep || !reprep.ok || reprep.summary !== msg.preparedSummary){
      msg.actionState = "blocked";
      msg.text += "\n⚠️ مش هينفع يتنفذ دلوقتي: " +
        (reprep && !reprep.ok ? reprep.text
          : "البيانات اتغيرت من ساعة ما البطاقة ظهرت، اطلب الأمر تاني.");
      blockChatDependents(msg.actionId);
      renderChatMessages();
      return;
    }
    actionToExecute = reprep.action;
    msg.action = reprep.action;
  }
  var success;
  setChatBusy(true);
  try{ success = executeChatAction(actionToExecute); }
  catch(e){
    setChatBusy(false);
    try{ state = JSON.parse(before); normalizeState(); }catch(err){}
    msg.actionState = "cancelled";
    msg.text += "\n" + (e && e.message ? e.message : "معرفتش أنفّذ ده.");
    blockChatDependents(msg.actionId);
    renderChatMessages();
    return;
  }
  persist().then(function(){
    if(generation !== chatGeneration) return;
    setChatBusy(false);
    msg.actionState = "done";
    msg.text += "\n✅ اتنفّذ";
    render();
    chatMessages.push({ who:"bot", text:success });
    renderChatMessages();
  }).catch(function(){
    if(generation !== chatGeneration || !state) return;
    setChatBusy(false);
    /* الحفظ فشل يبقى التنفيذ نفسه بيتلغي من الذاكرة، مش يتقال
       «اتنفّذ» وهو ممكن يضيع مع أول قفل. */
    try{ state = JSON.parse(before); normalizeState(); }catch(err){}
    msg.actionState = "cancelled";
    msg.text += "\n⚠️ معرفتش أحفظ، فمنفّذتش حاجة. حاول تاني.";
    blockChatDependents(msg.actionId);
    render();
    renderChatMessages();
  });
}
function cancelChatAction(actionId){
  var msg = findChatActionMessage(actionId);
  if(!msg || msg.actionState !== "pending") return;
  msg.actionState = "cancelled";
  msg.text += "\nاتلغى — مفيش حاجة اتغيرت.";
  if(typeof caseLogCancel === "function") caseLogCancel(msg);
  blockChatDependents(actionId);
  renderChatMessages();
}
/* رد الذكاء: كل كتلة [[ACTION]] بتتحول لبطاقة تأكيد مستقلة
   بالترتيب (لحد 5)، وأي رد من غير أوامر نص عادي زي ما هو.
   قبل كده أي رد فيه أكتر من كتلة كان بيترفض كله بجملة «قولي أمر
   واحد في المرة»، فحتى «ضيف عميل» كان بيقف لو النموذج بعت معاه
   كتلة تانية أو كرر نفس الكتلة. */
function parseChatActionBlocks(text){
  var blocks = [], pos = 0, lower = text.toLowerCase();
  while(pos < text.length){
    var open = lower.indexOf("[[action]]", pos);
    var strayClose = lower.indexOf("[[/action]]", pos);
    if(strayClose >= 0 && (open < 0 || strayClose < open)){
      blocks.push({ malformed:true });
      pos = strayClose + 11;
      continue;
    }
    if(open < 0) break;
    var contentStart = open + 10;
    var close = lower.indexOf("[[/action]]", contentStart);
    var nextOpen = lower.indexOf("[[action]]", contentStart);
    if(close < 0 || (nextOpen >= 0 && nextOpen < close)){
      /* كتلة مش مقفولة: بتتعلّم مشوّهة واللي بعدها بيتحلّل عادي. */
      blocks.push({ malformed:true });
      pos = contentStart;
      continue;
    }
    blocks.push({ content:text.slice(contentStart, close) });
    pos = close + 11;
  }
  return blocks;
}
function stableActionKey(value){
  if(Array.isArray(value))
    return "[" + value.map(stableActionKey).join(",") + "]";
  if(value && typeof value === "object")
    return "{" + Object.keys(value).sort().map(function(k){
      return JSON.stringify(k) + ":" + stableActionKey(value[k]);
    }).join(",") + "}";
  return JSON.stringify(value);
}
function actionEntityKey(kind, value){
  var v = normalizeChatText(actionText(value, 160));
  return v ? kind + ":" + v : "";
}
function pushEntityKey(list, key){
  if(key && list.indexOf(key) < 0) list.push(key);
}
/* مفاتيح اللي الأمر بيخلقه أو بيغيّره، ومفاتيح اللي الأمر محتاجه
   موجود قبله. تقاطعهم بيحدد التبعية بدقة (عميل ثم اشتراكه مثلاً)
   من غير ما نربط أوامر مستقلة ببعض. */
function chatActionProducerKeys(raw){
  var keys = [], type = actionText(raw.type, 40);
  if(type === "add_customer")
    pushEntityKey(keys, actionEntityKey("customer", raw.name));
  else if(type === "edit_customer" || type === "delete_customer"){
    pushEntityKey(keys, actionEntityKey("customer", raw.customer));
    pushEntityKey(keys, actionEntityKey("customer", raw.newName));
  } else if(type === "add_account"){
    pushEntityKey(keys, actionEntityKey("account", raw.name));
    pushEntityKey(keys, actionEntityKey("account",
      actionText(raw.platform) + "|" + actionText(raw.name)));
  } else if(type === "edit_account" || type === "delete_account"){
    pushEntityKey(keys, actionEntityKey("account", raw.account));
    pushEntityKey(keys, actionEntityKey("account",
      actionText(raw.platform) + "|" + actionText(raw.account)));
    pushEntityKey(keys, actionEntityKey("account", raw.newName));
    pushEntityKey(keys, actionEntityKey("account",
      actionText(raw.newPlatform || raw.platform) + "|" +
      actionText(raw.newName)));
  } else if(type === "add_platform")
    pushEntityKey(keys, actionEntityKey("platform", raw.name));
  else if(type === "edit_platform" || type === "delete_platform"){
    pushEntityKey(keys, actionEntityKey("platform", raw.platform));
    pushEntityKey(keys, actionEntityKey("platform", raw.newName));
  } else if(type === "add_plan"){
    pushEntityKey(keys, actionEntityKey("plan", raw.name));
    pushEntityKey(keys, actionEntityKey("plan",
      actionText(raw.platform) + "|" + actionText(raw.name)));
  } else if(type === "edit_plan" || type === "delete_plan"){
    pushEntityKey(keys, actionEntityKey("plan", raw.plan));
    pushEntityKey(keys, actionEntityKey("plan",
      actionText(raw.platform) + "|" + actionText(raw.plan)));
    pushEntityKey(keys, actionEntityKey("plan", raw.newName));
    pushEntityKey(keys, actionEntityKey("plan",
      actionText(raw.platform) + "|" + actionText(raw.newName)));
  } else if(type === "delete_sale"){
    pushEntityKey(keys, actionEntityKey("sale",
      actionText(raw.service) + "|" + actionText(raw.customer)));
  } else if(type === "delete_expense" || type === "add_expense" || type === "edit_expense"){
    pushEntityKey(keys, actionEntityKey("expense", actionText(raw.title)));
  } else if(type === "add_sale"){
    pushEntityKey(keys, actionEntityKey("sale",
      actionText(raw.service) + "|" + actionText(raw.customer)));
  } else if(type === "sale_payment"){
    pushEntityKey(keys, actionEntityKey("sale",
      actionText(raw.service) + "|" + actionText(raw.customer)));
  } else if(type === "add_subscription" ||
            type === "edit_subscription" ||
            type === "cancel_subscription" ||
            type === "delete_subscription" ||
            type === "renew_subscription" ||
            type === "record_payment"){
    pushEntityKey(keys, actionEntityKey("subscription",
      actionText(raw.customer) + "|" + actionText(raw.platform)));
    if(type === "add_subscription" &&
       actionBool(raw.isNewCustomer, false))
      pushEntityKey(keys, actionEntityKey("customer", raw.customer));
  }
  return keys;
}
function chatActionConsumerKeys(raw){
  var keys = [], type = actionText(raw.type, 40);
  if(type === "add_customer")
    pushEntityKey(keys, actionEntityKey("customer", raw.name));
  if(type === "add_account"){
    pushEntityKey(keys, actionEntityKey("account", raw.name));
    pushEntityKey(keys, actionEntityKey("account",
      actionText(raw.platform) + "|" + actionText(raw.name)));
  }
  if(type === "add_platform")
    pushEntityKey(keys, actionEntityKey("platform", raw.name));
  if(type === "add_plan"){
    pushEntityKey(keys, actionEntityKey("plan", raw.name));
    pushEntityKey(keys, actionEntityKey("plan",
      actionText(raw.platform) + "|" + actionText(raw.name)));
  }
  if(actionText(raw.customer)){
    pushEntityKey(keys, actionEntityKey("customer", raw.customer));
    if(type === "edit_subscription" || type === "cancel_subscription" ||
       type === "delete_subscription" || type === "renew_subscription" ||
       type === "record_payment")
      pushEntityKey(keys, actionEntityKey("subscription",
        actionText(raw.customer) + "|" + actionText(raw.platform)));
  }
  if(actionText(raw.account)){
    pushEntityKey(keys, actionEntityKey("account", raw.account));
    pushEntityKey(keys, actionEntityKey("account",
      actionText(raw.platform) + "|" + actionText(raw.account)));
  }
  if(actionText(raw.platform))
    pushEntityKey(keys, actionEntityKey("platform", raw.platform));
  if(actionText(raw.plan)){
    pushEntityKey(keys, actionEntityKey("plan", raw.plan));
    pushEntityKey(keys, actionEntityKey("plan",
      actionText(raw.platform) + "|" + actionText(raw.plan)));
  }
  return keys;
}
/* البطاقة المجهّزة بتشاور على معرّفات من نسخة المحاكاة؟ يبقى
   معتمدة على أمر قبلها حتى لو المفاتيح ملقطتهاش. */
function chatActionUsesSimulatedIds(action, original){
  function missing(id, list){
    return !!id && !list.some(function(x){ return x.id === id; });
  }
  if(missing(action.customerId, original.customers)) return true;
  if(missing(action.accountId, original.accounts)) return true;
  if(missing(action.subId, original.subscriptions)) return true;
  if(missing(action.platformId, original.platforms)) return true;
  if(action.updates &&
     missing(action.updates.accountId, original.accounts)) return true;
  if(action.planId){
    var planFound = original.platforms.some(function(p){
      return (p.plans || []).some(function(pl){
        return pl.id === action.planId;
      });
    });
    if(!planFound) return true;
  }
  return false;
}
function stripRawActionJson(text){
  var s = String(text || "");
  /* أسوار الماركداون وأي JSON بشكل أمر مبتظهرش للمستخدم أبداً. */
  s = s.replace(/```[a-zA-Z]*\s*[\s\S]*?```/g, " ");
  s = s.replace(/\[\[ACTION\]\][\s\S]*?\[\/ACTION\]\]/gi, " ");
  s = s.replace(/\{\s*"type"\s*:\s*"[a-z_]+"[\s\S]*?\}/gi, " ");
  return s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
function processBotReply(msg, raw){
  var text = String(raw || "");
  var blocks = parseChatActionBlocks(text);
  if(!blocks.length){
    var shown = stripRawActionJson(raw);
    /* لو اللي فاضل بعد الشيل فاضي (رد JSON بس)، بنسأل سؤال محدد
       بدل ما نعرض JSON خام أو رسالة «الرد مش مفهوم». */
    if(!shown) { msg.text = aiClarifyText(raw); return; }
    msg.text = cleanGeminiText(shown);
    return;
  }
  var excess = Math.max(0, blocks.length - 5);
  blocks = blocks.slice(0, 5);
  var original = state;
  /* الأوامر بتتجهز بالترتيب على نسخة محاكاة من البيانات، وكل أمر
     سليم بيتنفذ في المحاكاة بس عشان اللي بعده يشوف أثره (العميل
     الجديد مثلاً). البيانات الحقيقية مبتتلمسش غير بتنفيذ المستخدم
     لكل بطاقة بنفسه. */
  var simState = JSON.parse(JSON.stringify(original));
  var results = [], producers = [], lastKey = "";
  try{
    blocks.forEach(function(block){
      if(block.malformed){
        lastKey = "";
        results.push({ who:"bot", text: aiClarifyText(raw) });
        return;
      }
      var parsed = null;
      try{ parsed = JSON.parse(block.content.trim()); }
      catch(e){ parsed = null; }
      if(!parsed || typeof parsed !== "object" ||
         Array.isArray(parsed)){
        lastKey = "";
        results.push({ who:"bot", text: aiClarifyText(raw) });
        return;
      }
      /* نفس الكتلة مكررة ورا بعضها من النموذج = أمر واحد بس. */
      var dedupeKey = stableActionKey(parsed);
      if(dedupeKey === lastKey) return;
      lastKey = dedupeKey;
      /* عميل واشتراكه في نفس الرد: الاشتراك بيتربط بالعميل اللي
         هيتضاف في الكتلة اللي قبله، مش بيخلق عميل تاني. */
      if(actionText(parsed.type, 40) === "add_subscription" &&
         actionBool(parsed.isNewCustomer, false)){
        var custKey = actionEntityKey("customer", parsed.customer);
        var createdBefore = producers.some(function(p){
          return p.keys.indexOf(custKey) >= 0;
        });
        if(createdBefore){
          parsed = JSON.parse(JSON.stringify(parsed));
          parsed.isNewCustomer = false;
        }
      }
      state = original;
      var alone = null;
      try{ alone = prepareChatAction(parsed); }
      catch(e){ alone = actionQuestion("معرفتش أنفّذ ده، قوله تاني بوضوح."); }
      state = simState;
      var prep = null;
      try{ prep = prepareChatAction(parsed); }
      catch(e){ prep = actionQuestion("معرفتش أنفّذ ده، قوله تاني بوضوح."); }
      if(!prep.ok){
        results.push({ who:"bot", text:prep.text });
        return;
      }
      var consumerKeys = chatActionConsumerKeys(parsed);
      var dependsOn = [];
      producers.forEach(function(p){
        var hit = p.keys.some(function(k){
          return consumerKeys.indexOf(k) >= 0;
        });
        if(hit) dependsOn.push(p.actionId);
      });
      var needsSequence = !alone.ok ||
        alone.summary !== prep.summary ||
        chatActionUsesSimulatedIds(prep.action, original);
      if(needsSequence && !dependsOn.length && producers.length)
        dependsOn = producers.map(function(p){ return p.actionId; });
      var beforeSim = JSON.stringify(simState);
      try{ executeChatAction(prep.action); }
      catch(e){
        simState = JSON.parse(beforeSim);
        state = simState;
        results.push({ who:"bot",
          text:(e && e.message) || "معرفتش أنفّذ ده، قوله تاني بوضوح." });
        return;
      }
      /* نفس البطاقة لو مستنية تنفيذ بالفعل: منعملش نسخة تانية (رسالة
         مكررة من المستخدم أو إعادة توليد). */
      var dupPending = false;
      try{
        dupPending = chatMessages.some(function(m){
          if(!m || !m.action || m.actionState !== "pending" || m === msg) return false;
          if(m.action.type !== prep.action.type) return false;
          var k1 = String(m.action.customerName || m.action.name || m.action.accountName || "");
          var k2 = String(prep.action.customerName || prep.action.name || prep.action.accountName || "");
          if(normalizeChatText(k1) !== normalizeChatText(k2)) return false;
          if((m.action.platformName || "") !== (prep.action.platformName || "")) return false;
          return true;
        });
      }catch(e){ dupPending = false; }
      if(dupPending){ try{ window.__smCardSuppressed = true; }catch(e){} return; }
      var card = { who:"bot", text:prep.summary, action:prep.action,
        actionState:"pending", actionId:uid(), rawAction:parsed,
        preparedSummary:prep.summary };
      if(dependsOn.length) card.dependsOn = dependsOn;
      if(prep.danger) card.danger = true;
      if(prep.confirmLabel) card.confirmLabel = prep.confirmLabel;
      results.push(card);
      producers.push({ actionId:card.actionId,
        keys:chatActionProducerKeys(parsed) });
    });
  } finally {
    state = original;
  }
  if(excess)
    results.push({ who:"bot",
      text:"جهّزت أول 5 أوامر بس، والباقي (" + excess +
        ") قوله تاني بعد دول." });
  if(!results.length) results.push({ who:"bot", text:"تمام." });
  /* أول نتيجة بتاخد مكان رسالة «بيفكر…» والباقي بيتحط بعدها
     بالترتيب في نفس المحادثة. */
  var first = results[0];
  ["action","actionState","actionId","danger","confirmLabel",
   "dependsOn","rawAction","preparedSummary"].forEach(function(k){
    delete msg[k];
  });
  Object.keys(first).forEach(function(k){ msg[k] = first[k]; });
  if(results.length > 1){
    var idx = chatMessages.indexOf(msg);
    if(idx >= 0)
      chatMessages.splice.apply(chatMessages,
        [idx + 1, 0].concat(results.slice(1)));
  }
  }

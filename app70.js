/* KYVARA — متابعة العميل لاشتراكه من تطبيق KYVARA Plus.
   العميل يدخل برقم الواتساب الدولي وكلمة مروره الخاصة معاً،
   ويقدر يغيّر كلمة مروره من تطبيقه فالتغيير يظهر عند أحمد
   وفريقه بالمزامنة. التطبيق بينشر نسخة صغيرة لكل عميل في
   مجموعة portal في Firebase: الاسم والاشتراكات (منصة وبداية
   وانتهاء وحالة وباقي عليه) بس، من غير كلمة المرور ولا تكلفة
   ولا ربح ولا بيانات أي عميل تاني. معرف المستند PBKDF2 بطيء
   من الرقم الدولي + كلمة المرور، فاللي معاه الرقم من غير
   كلمة المرور ما يوصلش لحاجة، وقواعد Firestore بتسمح بقراءة
   مستند واحد بمعرفه بس وتمنع سرد المجموعة. الكتابة والحذف
   والسرد للحساب الموحد بس. طلبات تغيير كلمة المرور بتيجي
   مشفرة في مجموعة pwchanges وطلبات التجديد مشفرة في
   مجموعة renewals، وبيتعالجوا هنا قبل النشر. المستند
   المنشور فيه كمان طرق دفع التجديد وخيارات باقات المنصة
   عشان العميل يجدّد من تطبيقه وأحمد يأكد الدفع من هنا. */
"use strict";

var portalToggleBusy = false;
var portalPasswordSaveBusy = false;
var portalS = { lastFingerprint:"", statusText:"", busy:false, rerun:false,
  lastCustomerCount:0, lastCheckAt:0, docIdsDirty:false,
  retryTimer:null, failRetries:0, lastIdValidateAt:0,
  pwChangeBusy:false, lastPwChangeAt:0,
  renewalBusy:false, lastRenewalAt:0,
  lastInputFingerprint:"", publishFailCount:0,
  publishBackoffUntil:0, conflictUntil:0 };

function portalEnabled(){
  return !!(state && state.settings && state.settings.portalEnabled !== false);
}
/* كلمة مرور ابتدائية لعميل جديد/ناقص: 10 حروف بالظبط،
   عشوائية قوية (كبير وصغير ورقم، من غير حروف ملخبطه
   زي 0/O و1/l/I)، وأحمد أو العميل يغيّرها بعد كدا لأي
   نص 10-64، والمسافات جواها مسموحة */
function portalNewPassword(){
  var sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ",
              "abcdefghjkmnpqrstuvwxyz",
              "23456789"];
  var all = sets.join("");
  function pick(chars){
    var limit = 256 - (256 % chars.length), b = new Uint8Array(1);
    do{
      if(window.crypto && crypto.getRandomValues)
        crypto.getRandomValues(b);
      else b[0] = Math.floor(Math.random() * 256);
    }while(b[0] >= limit);
    return chars[b[0] % chars.length];
  }
  var out = [pick(sets[0]), pick(sets[1]), pick(sets[2])];
  while(out.length < 10) out.push(pick(all));
  function randBelow(n){
    var limit = 256 - (256 % n), b = new Uint8Array(1);
    do{
      if(window.crypto && crypto.getRandomValues)
        crypto.getRandomValues(b);
      else b[0] = Math.floor(Math.random() * 256);
    }while(b[0] >= limit);
    return b[0] % n;
  }
  for(var i = out.length - 1; i > 0; i--){
    var j = randBelow(i + 1), t = out[i];
    out[i] = out[j]; out[j] = t;
  }
  return out.join("");
}
function portalPasswordValid(v){
  /* الصلاحية على الصورة المطبّعة اللي العميل بيدخل بيها
     فعلاً: مسافات فقط أو قصير بعد قص الطرفين ما يعديش
     فيتنشر باسورد فاضي والعميل ما يقدرش يدخل */
  if(typeof v !== "string") return false;
  var n = Array.from(portalNormalizePassword(v)).length;
  return n >= 10 && n <= 64;
}
/* نفس تطبيع تطبيق العميل بالظبط: أي رقم عربي/فارسي/عريض
   في أي مكان في الكلمة يبقى إنجليزي، فاللي أحمد يكتبه
   بأرقام عربية (حتى وسط حروف) العميل يقدر يدخل بيه */
/* طلب تجديد مدفوع اتبعت بالباسورد القديم وبعده العميل
   غيّر باسورده، أو سرد التجديدات فشل في جولة التغيير:
   الكلمة السابقة تفضل مرشح فك داخلي 7 أيام بس، ما
   تتنشرش وما تفتحش دخول العميل */
function portalRememberPrevPassword(c, prev, next){
  var oldPw = portalNormalizePassword(prev);
  var newPw = portalNormalizePassword(next);
  if(c && portalPasswordValid(oldPw) && oldPw !== newPw){
    c.portalPrevPassword = oldPw;
    c.portalPrevPasswordUntil =
      (typeof syncNowMs === "function" ? syncNowMs() : Date.now()) +
      7 * 24 * 3600 * 1000;
  }
}
/* طلب تجديد مدفوع اتبعت برقم الواتساب القديم وبعده أحمد
   غيّر رقم العميل: الرقم السابق يفضل مرشح فك داخلي 7 أيام
   بس زي الكلمة السابقة، ما يتنشرش وما يفتحش دخول العميل،
   فالطلب يبان في «التجديدات» ويتأكد أو يترفض بدل ما
   يختفي لحد مهلة الاحتفاظ ويتمسح */
function portalRememberPrevPhone(c, prev, next){
  var oldPhone = normalizePhone(prev);
  var newPhone = normalizePhone(next);
  if(c && /^\d{8,15}$/.test(oldPhone) && oldPhone !== newPhone){
    c.portalPrevPhone = oldPhone;
    c.portalPrevPhoneUntil =
      (typeof syncNowMs === "function" ? syncNowMs() : Date.now()) +
      7 * 24 * 3600 * 1000;
  }
}
function portalPrevPhoneOf(c){
  var prev = String((c && c.portalPrevPhone) || "");
  var until = num(c && c.portalPrevPhoneUntil);
  var now = typeof syncNowMs === "function" ? syncNowMs() : Date.now();
  return /^\d{8,15}$/.test(prev) && until > now &&
    until <= now + 8 * 24 * 3600 * 1000 ? prev : "";
}
function portalPrevPasswordOf(c){
  var prev = portalNormalizePassword(c && c.portalPrevPassword);
  var until = num(c && c.portalPrevPasswordUntil);
  var now = typeof syncNowMs === "function" ? syncNowMs() : Date.now();
  return portalPasswordValid(prev) && until > now &&
    until <= now + 8 * 24 * 3600 * 1000 ? prev : "";
}
function portalNormalizePassword(raw){
  if(typeof raw === "number" && isFinite(raw)) raw = String(raw);
  if(typeof raw !== "string") return "";
  return raw.trim().replace(/[\u200B-\u200F\uFEFF\u2060-\u2069\u061C\u00AD\u202A-\u202E\u206A-\u206F]/g, "")
    .replace(/[\u00A0\u202F\u2009]/g, " ")
    .replace(/[٠-٩۰-۹０-９]/g, function(d){
    var sets = ["٠١٢٣٤٥٦٧٨٩", "۰۱۲۳۴۵۶۷۸۹", "０１２３４５６７８９"];
    for(var i = 0; i < sets.length; i++){
      var at = sets[i].indexOf(d);
      if(at >= 0) return String(at);
    }
    return d;
  });
}
/* رقم دفع يكتبه أحمد: أرقامه العربية/الفارسية تبقى إنجليزية
   والمسافات والشرطات تتشال من الرقم. عنوان إنستاباي النصي
   (حروف و@) يفضل زي ما هو بشرطاته، التطبيع للأرقام بس */
function portalNormalizePayNumber(raw){
  var text = String(raw == null ? "" : raw).trim()
    .replace(/[\u200B-\u200F\uFEFF\u2060-\u2069\u061C\u00AD\u202A-\u202E\u206A-\u206F\r\n]/g, "")
    .replace(/[٠-٩۰-۹０-９]/g, function(d){
      return portalNormalizePassword(d);
    });
  /* القوس في الأول والنقط والشرطة المائلة صيغ رقم معروفة:
     (0122) 0765169 و0122.076.5169 يتنضفوا زي الشرطة،
     وعنوان إنستاباي النصي (@ وحروف) يفضل زي ما هو */
  if(/^[0-9+()][0-9\s\-().\/]*$/.test(text))
    text = text.replace(/[\s\-().\/]/g, "");
  return text;
}
/* طرق دفع التجديد اللي العميل يشوفها في تطبيقه: قيم ابتدائية
   هنا بس، وأحمد يعدّلها من الإعدادات فتتزامن مع الفريق
   وتتنشر في مستند كل عميل. الخانة الناقصة/التالفة ترجع
   للابتدائية، والفاضية قصداً (أحمد مسحها) تفضل فاضية */
var portalPayDefaults = { payName:"مكرم",
  payInstapay:"01220765169", payWallet:"01124263297",
  forgotContact:"" };
/* رقم أو لينك «نسيت كلمة المرور» اللي أحمد بيحطه بنفسه:
   لينك http/https (أو نطاق زي facebook.com/… يبقى https)
   أو رقم موبايل/واتساب. أي حاجة تانية (javascript: وغيره)
   ترجع فاضية فما تتنشرش ولا تتفتح عند العميل */
function portalNormalizeForgotContact(raw){
  var text = String(raw == null ? "" : raw).trim()
    .replace(/[\u200B-\u200F\uFEFF\u2060-\u2069\u061C\u00AD\u202A-\u202E\u206A-\u206F\r\n\t]/g, "");
  if(!text || text.length > 500) return "";
  if(/^https?:\/\//i.test(text)){
    /* مسافة أو تنصيص في المسار = لينك مكسور بيودّي العميل
       لصفحة غلط؛ يترفض هنا فيطلع تحذير «مش مظبوطة» وقت
       الحفظ، زي صيغة النطاق العاري بالظبط */
    if(/[\s"'<>`]/.test(text)) return "";
    var host = text.replace(/^https?:\/\//i, "")
      .split(/[\/?#]/)[0];
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/i.test(host)
      ? text : "";
  }
  if(/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s"'<>`]*)?$/i.test(text) &&
     !/^[0-9.]+$/.test(text))
    return "https://" + text;
  var num = portalNormalizePayNumber(text);
  return (/^01\d{9}$/.test(num) ||
    /^\+[1-9]\d{7,14}$/.test(num) ||
    /^00[1-9]\d{7,13}$/.test(num) ||
    /^[1-9]\d{9,14}$/.test(num)) ? num : "";
}
function portalPaySettings(){
  if(!state) return { name:"", instapay:"", wallet:"",
    contact:"" };
  if(!state.settings || typeof state.settings !== "object" ||
     Array.isArray(state.settings)) state.settings = {};
  ["payName", "payInstapay", "payWallet",
   "forgotContact"].forEach(function(k){
    if(typeof state.settings[k] !== "string")
      state.settings[k] = portalPayDefaults[k];
  });
  /* قيمة جاية من مزامنة/استيراد تتنشر مطبّعة زي ما أحمد
     بيحفظها من الإعدادات بالظبط (أرقام عربية ومسافات
     وشرطات)، مش خام. واللي بعد التطبيع أطول من حد النشر
     64 تتفرّغ بدل ما تتقص بصمت: رقم ناقص العميل يحوّل
     عليه أخطر من غياب الرقم، والغياب بيبان لأحمد في
     الإعدادات فيصلحه، أما المقصوص فبيبان سليم وهو غلط */
  function payNumber(v){
    var n = portalNormalizePayNumber(v);
    return n.length <= 64 ? n : "";
  }
  return { name:portalText(String(state.settings.payName)
      .replace(/[\u200B-\u200F\uFEFF\u2060-\u2069\u061C\u00AD\u202A-\u202E\u206A-\u206F\r\n]/g, ""), 100),
    instapay:payNumber(state.settings.payInstapay),
    wallet:payNumber(state.settings.payWallet),
    contact:portalNormalizeForgotContact(
      state.settings.forgotContact) };
}
/* مدة الاشتراك بالشهور لو مدته شهرية أصلاً، وصفر لو بالأيام:
   طلب التجديد بالشهور بس، فالمدة اليومية ما تتقربش لشهور،
   والمدة الكسرية (نص شهر) ما تتقربش لشهر كامل بسعر النص:
   شهر صحيح بس هو اللي يتنشر ويتأكد، والكسري يفضل تجديده
   يدوياً عند أحمد زي مدة الأيام بالظبط */
function portalDurIsDays(v){
  return String(v == null ? "" : v).trim().toLowerCase() === "days";
}
function portalSubDurMonths(x){
  if(!x || portalDurIsDays(x.durUnit)) return 0;
  var m = num(x.durValue);
  return m >= 1 && m <= 1200 && Math.floor(m) === m ? m : 0;
}
/* سعر صالح للتجديد: مقرب لقرشين ومقفول عند حد. الصفر
   والسالب واللي يقرب لصفر مش سعر أصلاً فيرجع صفر علامة
   على غيابه، والمتصل يتصرف من غير ما ينشر/يأكد بصفر */
function portalValidPrice(v){
  var p = Math.min(1e15, Math.round(num(v) * 100) / 100);
  return p > 0 ? p : 0;
}
/* سعر فترة الاشتراك الحالي لو صالح، وصفر لو مش موجود */
function portalSubPeriodPrice(x){
  return portalValidPrice(typeof subPeriodPrice === "function"
    ? subPeriodPrice(x) : num(x && x.price));
}
/* رصيد دفع زيادة مرحّل على اشتراك بعينه، زي النموذج اليدوي
   بالظبط: المدفوع فوق السعر رصيد للعميل يخصم من تجديد نفس
   الاشتراك، والملغي ما لوش رصيد (فلوسه دخل ثابت) */
function portalSubCredit(x){
  if(!x || x.status === "cancelled") return 0;
  return Math.max(0, Math.round(Math.min(
    Math.max(0, num(x.paid) - num(x.price)), 1e15) * 100) / 100);
}
/* النقدي المطلوب فعلاً لتجديد بسعر كامل: السعر ناقص الرصيد
   المرحّل، بحد أدنى صفر (الرصيد غطّى السعر = تجديد من غير
   دفع، والباقي من الرصيد يفضل مرحّل بعد التأكيد). الباقي
   القديم مش داخل هنا زي ما كان: يفضل ديناً بعد التجديد */
function portalRenewalCashFor(sub, fullPrice){
  return Math.max(0, Math.round(
    (num(fullPrice) - portalSubCredit(sub)) * 100) / 100);
}
/* نهاية تجديد بعدد شهور قابلة للتأكيد فعلاً: applyRenewal
   بيرفض نهاية أبعد من النهاردة+120 شهر (حارس غلطة سنة في
   النموذج اليدوي)، فخيار نهايته أبعد من كدا ما يتنشرش ولا
   يتأكد، بدل ما العميل يدفع لتجديد مستحيل. الحساب من نهاية
   الاشتراك الحالية لو شغال، زي التأكيد بالظبط */
/* نتيجة فحص النهاية بتتكرر لكل خيار لكل اشتراك في بناء
   النشر (عشرات الآلاف بنفس النهاية والمدة)، فبتتخزن
   بمفتاح مدخلاتها كلها: النهاية والبداية ويوم التثبيت
   والمدة، وبتتصفر كل دقيقة فعبور نص الليل ما يخليهاش
   قديمة. القيمة بوليان بس، فمفيش بيانات بتتخزن */
var portalRenewalEndOkCache = { bucket:0, map:Object.create(null) };
function portalRenewalEndOk(sub, months){
  if(!sub || typeof renewalEndForMonths !== "function" ||
     typeof addMonths !== "function" ||
     typeof todayStr !== "function") return true;
  /* الباكت بساعة الجهاز لوحدها ما بيشوفش تصحيح خادم حرّك
     «النهاردة» في نفس الدقيقة، فالنهاردة المصححة جزء منه */
  var bucket = Math.floor(Date.now() / 60000) + "|" + todayStr();
  if(portalRenewalEndOkCache.bucket !== bucket){
    portalRenewalEndOkCache.bucket = bucket;
    portalRenewalEndOkCache.map = Object.create(null);
  }
  var cacheKey = String(sub.end || "") + "|" +
    String(sub.start || "") + "|" + num(sub.anchorDay) + "|" +
    num(months);
  if(cacheKey in portalRenewalEndOkCache.map)
    return portalRenewalEndOkCache.map[cacheKey];
  var result = portalRenewalEndOkCompute(sub, months);
  if(Object.keys(portalRenewalEndOkCache.map).length < 5000)
    portalRenewalEndOkCache.map[cacheKey] = result;
  return result;
}
function portalRenewalEndOkCompute(sub, months){
  try{
    var end = renewalEndForMonths(sub, months);
    /* applyRenewal بيشترط كمان النهاية الجديدة بعد نهاية
       الاشتراك الحالية، ونهاية حالية تالفة الصيغة بتخلي
       التأكيد مستحيلاً: الخيار ما يتنشرش أصلاً بدل ما
       العميل يدفع لتجديد ما يتأكدش */
    if(sub.end && !/^\d{4}-\d{2}-\d{2}$/.test(String(sub.end)))
      return false;
    return typeof end === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(end) &&
      end > todayStr() && end > String(sub.end || "") &&
      end <= addMonths(todayStr(), 120);
  }catch(e){ return false; }
}
/* خيارات تجديد منصة: باقاتها الشهرية المسعّرة بس (مدة وسعر،
   من غير تكلفة ولا اسم باقة)، مرتبة بالمدة وبعدها السعر.
   الباقة الافتراضية بسعر صفر ما تتنشرش: العميل كان بيشوف
   «شهر 0 جنيه» ويطلب تجديداً بصفر */
function portalPlatformOptions(plat){
  var out = [];
  ((plat && plat.plans) || []).forEach(function(pn){
    if(!pn || portalDurIsDays(pn.durUnit)) return;
    /* باقة كسرية المدة (نص شهر بسعره) ما تتنشرش شهراً كاملاً
       بنفس السعر: مدة صحيحة بس، زي باقة الأيام المستبعدة */
    var m = num(pn.durValue);
    var p = portalValidPrice(pn.price);
    if(m < 1 || m > 1200 || Math.floor(m) !== m || !p) return;
    out.push({ m:m, p:p });
  });
  out.sort(function(a, b){ return (a.m - b.m) || (a.p - b.p); });
  return out.slice(0, 50);
}
function portalSubPlatform(x, platById){
  if(platById) return platById[x.platformId] || null;
  if(typeof findPlatform === "function")
    return findPlatform(x.platformId);
  return (state.platforms || []).filter(function(pl){
    return pl.id === x.platformId; })[0] || null;
}
/* خيارات اشتراك بعينه: خيارات منصته المسعّرة بس، بقرار
   أحمد 2026-12-24 «التجديد يفضل مربوط بالسعر والباقات
   اللي أنا عاملها»: مدة الاشتراك الحالية ما تتضافش بسعر
   فترتها القديم لو باقتها صفر أو اتحذفت أو المنصة اتحذفت */
function portalMergeSubOption(options, x, forPublish){
  /* معرّف اشتراك أطول من حد طلب التجديد (100 حرف): ما
     يتنشرش خيار تجديد له أصلاً، بدل معرّف مقصوص العميل
     يبعت بيه طلب مدفوع ما يطابقش اشتراكاً ويتمسح بصمت.
     والملغي ما لوش تجديد أصلاً فما يتنشرلوش خيار */
  if(String((x && x.id) || "").length > 100) return [];
  if(x && String(x.status || "") === "cancelled") return [];
  var out = (options || []).slice();
  /* عند النشر خيار واحد لكل مدة بس: باقتان نفس المدة
     بسعرين كانوا بيتنشروا كلهم والعميل يشوف الأرخص،
     فيدفع لباقة مش باقته. اللي يتنشر سعر باقة اشتراكه
     نفسه (planId) لو مدتها هي المدة دي وسعرها الحالي
     بين الخيارات. مدة أسعارها متعددة ومفيش ما يحدد
     باقة العميل فيها ما تتنشرش أصلاً بدل نشر الأرخص
     مضللاً: تجديدها يفضل يدوياً عند أحمد لحد ما يصلح
     الباقات المكررة. الحالات العادية زي ما هي: باقة
     واحدة للمدة تتنشر بسعرها الحالي */
  if(forPublish && out.length > 1){
    var byDur = Object.create(null), durOrder = [];
    out.forEach(function(o){
      if(!byDur[o.m]){ byDur[o.m] = []; durOrder.push(o.m); }
      if(!byDur[o.m].some(function(x){ return x.p === o.p; }))
        byDur[o.m].push(o);
    });
    var ownPlan = null, ownPlanChecked = false;
    var deduped = [];
    durOrder.forEach(function(m){
      var group = byDur[m];
      if(group.length === 1){ deduped.push(group[0]); return; }
      if(!ownPlanChecked){
        ownPlanChecked = true;
        var plat = x.planId ? portalSubPlatform(x, null) : null;
        ownPlan = plat && (plat.plans || []).filter(function(pn){
          return pn && pn.id === x.planId &&
            !portalDurIsDays(pn.durUnit) &&
            portalValidPrice(pn.price);
        })[0] || null;
      }
      var pick = null;
      if(ownPlan && num(ownPlan.durValue) === m)
        pick = group.filter(function(o){
          return o.p === portalValidPrice(ownPlan.price);
        })[0] || null;
      if(pick) deduped.push(pick);
    });
    out = deduped;
  }
  /* اللي يتنشر للعميل: مدد نهايتها قابلة للتأكيد بس، وبسعر
     النقدي بعد خصم رصيده المرحّل (p) والسعر الكامل جنبه
     (f) بس لو اختلفوا، فتأكيد أحمد يسجّل الفترة بسعرها
     الكامل والنقدي اللي اتدفع فعلاً، والرصيد الزيادة عن
     السعر يفضل مرحّل. من غير رصيد الشكل زي ما كان {m,p} */
  return out.filter(function(o){
    return portalRenewalEndOk(x, o.m);
  }).map(function(o){
    var cash = portalRenewalCashFor(x, o.p);
    return cash === o.p ? { m:o.m, p:o.p }
      : { m:o.m, p:cash, f:o.p };
  });
}
function portalSubOptions(x, platById){
  /* نفس إزالة تكرار المدة بتاعة النشر: باقتان نفس المدة
     بسعرين (استيراد/مزامنة) التأكيد يقبل سعر باقة العميل
     نفسه بس اللي شافه منشوراً، ولو باقته مش معروفة وسط
     المكررين المدة ما تتأكدش أصلاً زي ما ما اتنشرتش */
  return portalMergeSubOption(
    portalPlatformOptions(portalSubPlatform(x, platById)), x, true);
}
/* شروط تجديد حالية لمدة من بيانات أحمد دلوقتي، أو null لو
   المدة مش متاحة: {price:السعر الكامل, cash:النقدي بعد خصم
   الرصيد المرحّل بحد أدنى صفر, credit:الرصيد}. الخيار من
   باقات المنصة المسعّرة بس، والسعر الحالي وقت التأكيد
   هو اللي يتسجل بقرار أحمد 2026-12-24. مطابقة طلب
   العميل: نقدي وكامل معاً الأول، وبعدها
   الكامل لوحده (رصيده اتغير بعد الطلب)، وبعدها النقدي
   لوحده (طلب قديم من غير سعر كامل)، وغير كدا باقة
   الاشتراك نفسه لو مسعّرة وبعدها أرخص خيار، فالسعر
   الملعوب فيه ما يعديش. مدة نهايتها أبعد من سقف التأكيد
   أو اشتراك معرّفه أطول من حد الطلب: null، فما تتنشرش
   ولا تتأكد. النقدي صفر صالح (الرصيد غطّى السعر) */
function portalRenewalTermsFor(sub, months, requestedCash,
    requestedFull){
  if(!sub || String(sub.id || "").length > 100) return null;
  if(String(sub.status || "") === "cancelled") return null;
  /* مدة الطلب شهر صحيح بس: الكسري ما يتقربش لشهر يتأكد
     بسعر مدة تانية، زي ما الباقة الكسرية ما بتتنشرش أصلاً */
  months = num(months);
  if(months < 1 || months > 1200 || Math.floor(months) !== months)
    return null;
  if(!portalRenewalEndOk(sub, months)) return null;
  var matches = portalSubOptions(sub, null).filter(function(o){
    return o.m === months; });
  function fullOf(o){ return o.f != null ? o.f : o.p; }
  var full = 0;
  if(matches.length){
    var wantedCash = requestedCash != null &&
      isFinite(num(requestedCash))
      ? Math.round(num(requestedCash) * 100) / 100 : null;
    var wantedFull = requestedFull != null &&
      isFinite(num(requestedFull)) && num(requestedFull) > 0
      ? Math.round(num(requestedFull) * 100) / 100 : null;
    var pick = null, i;
    for(i = 0; i < matches.length && !pick; i++)
      if((wantedFull == null || fullOf(matches[i]) === wantedFull) &&
         (wantedCash == null || matches[i].p === wantedCash) &&
         (wantedFull != null || wantedCash != null))
        pick = matches[i];
    for(i = 0; i < matches.length && !pick; i++)
      if(wantedFull != null && fullOf(matches[i]) === wantedFull)
        pick = matches[i];
    for(i = 0; i < matches.length && !pick; i++)
      if(wantedCash != null && matches[i].p === wantedCash)
        pick = matches[i];
    if(!pick){
      var plat = portalSubPlatform(sub, null);
      var own = plat && (plat.plans || []).filter(function(pn){
        return pn.id === sub.planId && !portalDurIsDays(pn.durUnit) &&
          num(pn.durValue) === months &&
          portalValidPrice(pn.price);
      })[0];
      var ownFull = own ? portalValidPrice(own.price) : 0;
      for(i = 0; i < matches.length && !pick; i++)
        if(ownFull && fullOf(matches[i]) === ownFull)
          pick = matches[i];
      if(!pick) pick = matches[0];
    }
    full = fullOf(pick);
  }
  if(!(full > 0)) return null;
  return { price:full, cash:portalRenewalCashFor(sub, full),
    credit:portalSubCredit(sub) };
}
/* النقدي الحالي لمدة تجديد (بعد خصم الرصيد)، أو null لو
   المدة مش متاحة. صفر يعني الرصيد غطّى السعر كله */
function portalRenewalPriceFor(sub, months, requestedPrice,
    requestedFull){
  var terms = portalRenewalTermsFor(sub, months, requestedPrice,
    requestedFull);
  return terms ? terms.cash : null;
}
/* معرف مستند العميل: PBKDF2 بطيء (310 ألف دورة) من الرقم
   الدولي + كلمة المرور، فتعداد كلمات المرور بطلبات قراءة
   يبقى مكلف جداً على المهاجم، والدخول الشرعي بياخد أقل من
   ثانية. الحساب نفسه ما اتضعفش، بس نتيجته بتتخزن: في
   الذاكرة للنشر المتكرر، وفي الخزنة المشفرة (state._sync)
   عشان فتح التطبيق من جديد ما يعيدش PBKDF2 لكل عميل من
   الأول. مفتاح التخزين «الرقم|كلمة المرور»، والمعرف مش سر
   زيادة عن كلمة المرور نفسها اللي أصلاً محفوظة في نفس
   الخزنة، ومش بيطلع في بيانات العميل المنشورة ولا في
   المزامنة. */
var portalDocIdCache = {};
/* سقف للذاكرة: مفاتيحها فيها الرقم وكلمة المرور، فما تكبرش
   بلا حد مع عملاء كتير/تغييرات كتير؛ المحفوظ في الخزنة
   بيخلي إعادة البناء رخيصة بعد المسح */
function portalDocIdCachePut(key, value){
  if(!portalDocIdCache[key] &&
     Object.keys(portalDocIdCache).length >= 500)
    portalDocIdCache = {};
  portalDocIdCache[key] = value;
  return value;
}
var portalDocIdActive = 0, portalDocIdQueue = [];
/* القفل يمسح طابور حساب المعرفات: حسابات لسه ما بدأتش
   مفاتيحها فيها رقم العميل وكلمة مروره، فما تفضلش في
   الذاكرة ولا تبدأ بعد القفل. الشغالة فعلاً بتكمل حسابها
   بس نتيجتها ما تتكتبش في كاش/خزنة بعد القفل (حراس
   الهوية تحت) */
function portalDocIdClearQueue(){
  var queued = portalDocIdQueue;
  portalDocIdQueue = [];
  queued.forEach(function(entry){
    entry.reject(new Error("portal-docid-locked"));
  });
}
function portalDocIdStored(){
  if(!state) return null;
  if(!state._sync || typeof state._sync !== "object" ||
     Array.isArray(state._sync)) state._sync = {};
  if(!state._sync.portalDocIds ||
     typeof state._sync.portalDocIds !== "object" ||
     Array.isArray(state._sync.portalDocIds))
    state._sync.portalDocIds = {};
  return state._sync.portalDocIds;
}
function portalComputeDocId(phone, password){
  /* معرفات جديدة كتير مرة واحدة: 4 حسابات PBKDF2 بالتوازي
     بالكتير، عشان الموبايل ما يختنقش ذاكرة ومعالج وهو بينشر */
  var stateAtStart = state;
  var p = new Promise(function(resolve, reject){
    portalDocIdQueue.push({ reject:reject, start:function(){
      portalDocIdActive++;
      crypto.subtle.importKey("raw",
        new TextEncoder().encode(
          "socialdeals-portal-v2|" + phone + "|" + password),
        "PBKDF2", false, ["deriveBits"]).then(function(key){
        return crypto.subtle.deriveBits({ name:"PBKDF2",
          salt:new TextEncoder().encode("socialdeals-portal-v2"),
          iterations:310000, hash:"SHA-256" }, key, 256);
      }).then(function(buf){
        var id = Array.prototype.map.call(new Uint8Array(buf),
          function(b){
            return (b < 16 ? "0" : "") + b.toString(16);
          }).join("");
        /* اتقفل أو اتستوردت حالة تانية أثناء الحساب:
           المعرف ما يتكتبش في خزنة مش بتاعة الحساب ده */
        var map = state && state === stateAtStart
          ? portalDocIdStored() : null;
        var storeKey = phone + "|" + password;
        if(map && map[storeKey] !== id){
          map[storeKey] = id;
          portalS.docIdsDirty = true;
        }
        resolve(id);
      }, reject).then(function(){
        portalDocIdActive--;
        var next = portalDocIdQueue.shift();
        if(next) next.start();
      });
    }});
    if(portalDocIdActive < 4){
      var start = portalDocIdQueue.shift();
      if(start) start.start();
    }
  });
  return p;
}
function portalDocId(phone, password){
  var storeKey = phone + "|" + password;
  if(portalDocIdCache[storeKey]) return portalDocIdCache[storeKey];
  var stored = portalDocIdStored();
  if(stored && /^[0-9a-f]{64}$/.test(String(stored[storeKey] || ""))){
    return portalDocIdCachePut(storeKey,
      Promise.resolve(stored[storeKey]));
  }
  var p = portalComputeDocId(phone, password);
  /* نداء بعد القفل (مفيش حالة) ما يخزنش مفتاحاً فيه
     رقم العميل وكلمة مروره في كاش الذاكرة */
  if(state) portalDocIdCachePut(storeKey, p);
  p.then(null, function(){
    if(portalDocIdCache[storeKey] === p)
      delete portalDocIdCache[storeKey];
  });
  return p;
}
/* معرف محفوظ شكله hex سليم بس قيمته غلط (نسخة تالفة) كان
   بيخلي النشر يكتب مستنداً غلط والدخول بالرقم وكلمة المرور
   يفشل للأبد. إعادة حساب كل المعرفات كل نشر بترجع بطء
   PBKDF2، فبنراجع معرفاً واحداً بالتناوب كل 10 دقائق */
function portalValidateOneStoredId(keys){
  var stored = portalDocIdStored();
  if(!stored || !keys.length) return Promise.resolve();
  if(Date.now() - portalS.lastIdValidateAt < 10 * 60 * 1000)
    return Promise.resolve();
  var candidates = keys.filter(function(key){
    return /^[0-9a-f]{64}$/.test(String(stored[key] || "")) &&
      !portalDocIdCache[key];
  }).sort();
  if(!candidates.length) return Promise.resolve();
  var cursor = Math.floor(num(state._sync.portalDocIdCursor)) || 0;
  var key = candidates[Math.abs(cursor) % candidates.length];
  state._sync.portalDocIdCursor = cursor + 1;
  portalS.lastIdValidateAt = Date.now();
  var before = stored[key];
  var cut = key.indexOf("|");
  /* المراجعة في الخلفية: النشر الحالي ما يستناش PBKDF2،
     ولو المعرف طلع غلط البصمة بتتمسح فالنشر الجاي يكتب
     الصح ويمسح الغلط المعروف */
  var cacheAtStart = portalDocIdCache, stateAtStart = state;
  portalComputeDocId(key.slice(0, cut), key.slice(cut + 1))
    .then(function(id){
    /* مراجعة خلفية خلصت بعد القفل/الاستيراد ما ترجعش
       مفتاح الرقم وكلمة المرور لكاش الذاكرة ولا تعدّل
       بصمة نشر حالة مش بتاعتها */
    if(!state || state !== stateAtStart ||
       portalDocIdCache !== cacheAtStart) return;
    portalDocIdCachePut(key, Promise.resolve(id));
    if(id !== before){
      portalS.lastFingerprint = "";
      portalS.lastInputFingerprint = "";
      portalS.lastCheckAt = 0;
      portalPersistLocalMeta();
    }
  }, function(){});
  return Promise.resolve();
}
function portalCustomerKey(c){
  var text = "socialdeals-portal-customer-v1|" + String(c && c.id || "");
  function hash(seed){
    var h = seed;
    for(var i = 0; i < text.length; i++){
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= h >>> 16; h = Math.imul(h, 2246822519);
    h ^= h >>> 13; h = Math.imul(h, 3266489917);
    h ^= h >>> 16;
    return ("0000000" + (h >>> 0).toString(16)).slice(-8);
  }
  return hash(2166136261) + hash(4242424242);
}
/* نسخة المتابعة لعميل واحد: اللي العميل محتاج يشوفه بس.
   اشتراكات العميل وفهارس المنصات/الباقات ممكن تيجي جاهزة
   من النشر الجماعي، بدل لف على كل الاشتراكات لكل عميل */
function portalText(v, max){
  /* عوازل الاتجاه ما تتنشرش في أي نص (عملة/منصة/خطة):
     كانت بتعدي في العملة وتقلب عرض السعر عند العميل،
     وحروف تحكم C0 والسطر الجديد زي التطبيع بالظبط */
  return Array.from(String(v == null ? "" : v)
    .replace(/[\u202A-\u202E\u2066-\u2069\u206A-\u206F\u061C]/g, "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\u0000-\u001F\u007F]/g, ""))
    .slice(0, max).join("");
}
function portalRemaining(x){
  if(!x || x.status === "cancelled") return 0;
  return Math.max(0, Math.round(Math.min(
    Math.max(0, num(x.price) - num(x.paid)), 1e15) * 100) / 100);
}
/* باقي بيع يدوي دين على العميل زي باقي الاشتراك وكارت العميل
   والمالية بالظبط: الملغي مش دين، والربط بالمعرّف، والقديم
   من غير معرّف بالاسم الوحيد بس من غير تخمين صاحب الاسم
   المكرر. النشر الجماعي بيبعت المجموع جاهز من فهرس واحد،
   والنداء المفرد بيحسبه من مبيعات الحالة */
function portalSaleRemaining(x){
  if(!x || String(x.status || "") === "cancelled") return 0;
  return Math.max(0, Math.round(Math.min(
    Math.max(0, num(x.amount) - num(x.paid)), 1e15) * 100) / 100);
}
function portalSalesBalanceFor(c){
  var sum = 0;
  (state.sales || []).forEach(function(x){
    var rest = portalSaleRemaining(x);
    if(!rest) return;
    var belongs = typeof saleBelongsToCustomer === "function"
      ? saleBelongsToCustomer(x, c)
      : x.customerId === c.id;
    if(belongs) sum += rest;
  });
  return sum;
}
/* قرارات تجديد عميل واحد للنشر في مستنده: أحدث 20 قرار
   (موافقة/رفض) بمعرّف الطلب، فالعميل يشوف «طلبك اتجدد»
   بالتاريخ الجديد أو «طلبك اترفض» أول ما يفتح حتى لو
   التطبيق كان مقفول وقت القرار، وتطبيقه بيخزن محلياً إنه
   شافها فما تتكررش. من غير باسورد ولا سعر ولا دفع */
function portalNoticesFor(customerId, logList){
  /* ساعة جهاز غلط لقدام: قرارات مستقبلية ما تزحمش القرار
     الحقيقي بره أحدث 20، فالوقت الفعّال مقصوص عند دلوقتي
     المصححة + هامش صغير في الترتيب والمنشور معاً */
  var cap = (typeof syncNowMs === "function"
    ? syncNowMs() : Date.now()) + 5 * 60 * 1000;
  /* قرار اتسجل بساعة جهاز متأخرة: وقته المنشور ما يبقاش
     قبل وقت الطلب نفسه، وإلا علامة «طلبك وصل» عند العميل
     (وقتها وقت إرساله) ما تتمسحش بالقرار ويضل الزرار
     مقفولاً. القرار حصل بعد الطلب أكيد، فالفعّال أكبر
     الوقتين ومقصوص عند السقف زي ما هو */
  function effAt(r){
    return Math.min(Math.max(num(r.decidedAt),
      num(r.requestedAt) ? num(r.requestedAt) + 1 : 0), cap);
  }
  /* المستقبلي بزيادة عن الهامش يترتب بعد الحقيقي مش قبله،
     وإلا 20 قراراً من ساعة غلط يزحموا قرار النهاردة بره */
  function sortAt(r){
    var at = num(r.decidedAt);
    return at > cap ? 0 : Math.max(at,
      num(r.requestedAt) ? num(r.requestedAt) + 1 : 0);
  }
  var rows = (logList || (state && state.renewalLog) || [])
    .filter(function(r){
      return r && r.customerId === customerId &&
        (r.status === "approved" || r.status === "rejected") && r.id;
    });
  /* رسائل تغيير الباسورد المطبقة بتتنشر مع قرارات التجديد
     بنفس آلية المرة الواحدة عند العميل */
  if(!logList && state && Array.isArray(state.pwNoticeLog))
    rows = rows.concat(state.pwNoticeLog.filter(function(r){
      return r && r.customerId === customerId && r.id;
    }).map(function(r){
      return { id:r.id,
        status:r.status === "pwno" ? "pwno" : "pw",
        decidedAt:r.decidedAt,
        requestedAt:num(r.requestedAt) || 0 };
    }));
  /* نفس الطلب بسجلين (سباق جهازين/استيراد): الموافقة هي
     اللي اتنفذت فعلاً فهي اللي تتنشر، والرفض ما يغطيش
     عليها عند العميل */
  var byNoticeId = Object.create(null);
  rows.forEach(function(r){
    var cur = byNoticeId[r.id];
    if(!cur || (r.status === "approved" &&
       cur.status !== "approved") ||
       (r.status === cur.status &&
        num(r.decidedAt) > num(cur.decidedAt)))
      byNoticeId[r.id] = r;
  });
  rows = Object.keys(byNoticeId).map(function(id){
    return byNoticeId[id]; });
  return rows.sort(function(a, b){
      return (sortAt(b) - sortAt(a)) ||
        (String(a.id) < String(b.id) ? -1 : 1);
    }).slice(0, 20).map(function(r){
      var notice = { id:portalText(r.id, 100),
        s:r.status === "approved" ? "ok" :
          r.status === "pw" ? "pw" :
          r.status === "pwno" ? "pwno" : "no",
        platform:portalText(r.platform, 100),
        plan:num(r.months) > 0
          ? portalRenewalMonthsText(num(r.months))
          : portalText(r.plan, 100),
        sid:portalText(r.sid, 500),
        at:Math.max(0, Math.round(effAt(r))) };
      if(r.status === "approved" && r.newEnd)
        notice.end = portalText(r.newEnd, 20);
      return notice;
    });
}
function portalCustomerData(c, subsList, platById, planNameByKey,
    salesBalance, noticesList){
  var unsorted = (subsList || (state.subscriptions || [])
    .filter(function(x){ return x.customerId === c.id; })).slice();
  /* الشغال الأقرب انتهاءً الأول وبعده المنتهي والملغي،
     زي عرض كارت العميل: الأبعد انتهاءً الأول كان بيحط
     الأقرب آخر القائمة وممكن يزحمه بره سقف النشر.
     مفاتيح الترتيب (مجموعة وانتهاء ومعرّف) بتتحسب مرة
     لكل اشتراك بدل ما المقارن يحسب تاريخ النهاردة
     ويتحقق من التاريخين مع كل مقارنة، ونفس ترتيب
     compareSubsForDisplay بالظبط */
  var sorted;
  if(typeof compareSubsForDisplay === "function" &&
     typeof subDisplayGroup === "function" &&
     typeof validDateValue === "function" &&
     typeof todayStr === "function"){
    var sortToday = todayStr();
    sorted = unsorted.map(function(x){
      return { x:x, g:subDisplayGroup(x, sortToday),
        e:validDateValue(x && x.end),
        i:String((x && x.id) || "") };
    }).sort(function(a, b){
      if(a.g !== b.g) return a.g - b.g;
      if(a.e !== b.e){
        if(!a.e) return 1;
        if(!b.e) return -1;
        return a.g === 0 ? (a.e < b.e ? -1 : 1)
          : (a.e > b.e ? -1 : 1);
      }
      return a.i < b.i ? -1 : (a.i > b.i ? 1 : 0);
    }).map(function(d){ return d.x; });
  }else{
    sorted = unsorted.sort(function(a, b){
      return String(a.end || "") < String(b.end || "") ? -1 : 1;
    });
  }
  /* أحدث 50 اشتراك، وبعده أحدث اشتراكات عليها باقي لحد
     100 إجمالاً. قبل كدا 8000 اشتراك قديم بدين أو اسم
     600 ألف حرف كانوا بيعدّوا حد مستند Firestore 1MiB
     ويوقفوا دفعة نشر كل العملاء. إجمالي الباقي بيتحسب من
     كل الاشتراكات وبيتنشر لوحده، فاللي اتقص من القائمة
     دينه ما بيختفيش من الإجمالي */
  /* النشط الأول: 50 ملغي أحدث انتهاءً ما يزحموش اشتراكاً
     نشطاً بره القائمة فيختفي من تطبيق العميل وهو شغال.
     نفس السقوف: 50 أساسي وبعده اللي عليه باقي لحد 100،
     والعرض يفضل مرتباً بالانتهاء زي ما هو */
  /* مجموعة بدل indexOf لكل اشتراك: عميل عنده آلاف
     الاشتراكات كان كل واحد يلف على المختارين كلهم */
  var picked = [], pickedSet = typeof Set !== "undefined"
    ? new Set() : null;
  function pick(x){ picked.push(x); if(pickedSet) pickedSet.add(x); }
  function isPicked(x){
    return pickedSet ? pickedSet.has(x) : picked.indexOf(x) >= 0;
  }
  sorted.forEach(function(x){
    if(picked.length < 50 && x.status !== "cancelled")
      pick(x);
  });
  sorted.forEach(function(x){
    if(picked.length < 50 && !isPicked(x))
      pick(x);
  });
  sorted.forEach(function(x){
    if(picked.length < 100 && !isPicked(x) &&
       portalRemaining(x) > 0) pick(x);
  });
  picked = sorted.filter(isPicked);
  var balance = 0, creditTotal = 0;
  sorted.forEach(function(x){
    balance += portalRemaining(x);
    creditTotal += portalSubCredit(x);
  });
  creditTotal = Math.min(1e15,
    Math.round(creditTotal * 100) / 100);
  balance += typeof salesBalance === "number" && isFinite(salesBalance)
    ? Math.max(0, salesBalance) : portalSalesBalanceFor(c);
  balance = Math.min(1e15, Math.round(balance * 100) / 100);
  /* خيارات باقات كل منصة المسعّرة بس مرة واحدة لمستند
     العميل: مفيش خيار بسعر فترة قديم بره باقات أحمد */
  var optionsByPlat = Object.create(null);
  var subs = picked.map(function(x){
    var plat = platById ? (platById[x.platformId] || null)
      : portalSubPlatform(x, null);
    var platKey = String(x.platformId || "");
    if(!optionsByPlat[platKey])
      optionsByPlat[platKey] = portalPlatformOptions(plat);
    var rowCredit = portalSubCredit(x);
    var rowOptions = portalMergeSubOption(
      optionsByPlat[platKey], x, true);
    var row = {
      platform: portalText(platById
        ? (plat ? plat.name : (x.platformName || "منصة"))
        : subPlatformName(x), 100),
      plan: portalText(planNameByKey
        ? (planNameByKey[x.platformId + "|" + x.planId] ||
           x.planName || "")
        : subPlanName(x), 100),
      start: portalText(x.start || "", 20),
      end: portalText(x.end || "", 20),
      status: x.status === "cancelled" ? "cancelled" : "active",
      remaining: portalRemaining(x),
      /* للتجديد من تطبيق العميل: معرّف الاشتراك وسعر فترته
         ومدته بالشهور وخيارات باقات منصته الحالية. من غير
         تكلفة ولا ربح ولا كلمة مرور زي باقي المستند */
      /* معرّف أطول من حد طلب التجديد ما يتنشرش مقصوصاً:
         فاضي فزر التجديد ما يظهرش لطلب مستحيل المطابقة.
         ومفيش خيار قابل للتأكيد (options فاضية صراحة):
         sid والمدة والسعر صفر/فاضيين، فتطبيق عميل أقدم
         ما يرجّعش خياراً من dur/price ويدفّع العميل
         لتجديد مستحيل تأكيده */
      sid: !rowOptions.length ||
          String(x.id || "").length > 500 ? ""
        : portalText(x.id, 500),
      price: rowOptions.length
        ? Math.min(1e15, Math.max(0, Math.round(
            (typeof subPeriodPrice === "function"
              ? subPeriodPrice(x) : num(x.price)) * 100) / 100))
        : 0,
      dur: rowOptions.length ? portalSubDurMonths(x) : 0,
      options: rowOptions
    };
    /* رصيد العميل على الاشتراك ده بس لو موجود، من غير حشو */
    if(rowCredit > 0) row.credit = rowCredit;
    /* يوم تثبيت النهاية عشان تاريخ «بعد التجديد» عند العميل
       يطابق تأكيد أحمد (31 بتفضل 31 بعد فبراير) */
    var anchorDay = typeof subAnchorDay === "function"
      ? subAnchorDay(x) : Math.floor(num(x.anchorDay));
    if(anchorDay >= 1 && anchorDay <= 31) row.anchorDay = anchorDay;
    return row;
  });
  var data = {
    name: portalText(c.name, 200),
    cid: portalCustomerKey(c),
    currency: portalText((state.settings && state.settings.currency) ||
      "جنيه", 20),
    balance: balance,
    pay: portalPaySettings(),
    subs: subs
  };
  if(creditTotal > 0) data.credit = creditTotal;
  var notices = noticesList || portalNoticesFor(c.id);
  if(notices.length) data.notices = notices;
  /* طول المستند بيتحسب مرة واحدة وينقص بطول كل سطر
     بيقع وفاصلته، بدل إعادة تحويل المستند كله لنص مع
     كل سطر يقع. الناتج نفس شرط الحلقة القديمة بالظبط */
  var dataLen = JSON.stringify(data).length;
  while(data.subs.length > 1 && dataLen > 850000){
    dataLen -= JSON.stringify(
      data.subs[data.subs.length - 1]).length + 1;
    data.subs.pop();
  }
  return data;
}
/* المستندات المطلوب نشرها دلوقتي: معرف المستند -> البيانات.
   لكل عميل عنده رقم دولي صالح وكلمة مرور صالحة مستند واحد
   بمعرف الرقم+كلمة المرور. نفس الرقم+نفس كلمة المرور
   لعميلين: المستند ما يتنشرش أصلاً (والمصالحة تمسح أي نسخة
   قديمة منه) عشان ما حدش يشوف بيانات غيره، لحد ما كلمة
   مرور واحد فيهم تتغير. عميل من غير رقم صالح ما يتنشرش.
   والإيقاف = مجموعة فاضية، فالمصالحة تحت بتمسح كل المنشور
   قبل كدا. */
function portalDesiredDocs(){
  if(!portalEnabled()){
    portalS.lastCustomerCount = 0;
    /* المتابعة موقوفة: كاش المستندات ما يفضلش بمفاتيح
       رقم|باسورد وبيانات العملاء */
    portalS.docCache = {};
    return Promise.resolve({});
  }
  var jobs = [], entries = [], byKey = Object.create(null);
  (state.customers || []).forEach(function(c){
    var phone = normalizePhone(c.phone);
    if(!phone || phone.length < 8 || phone.length > 15) return;
    if(!portalPasswordValid(c.portalPassword)) return;
    /* كلمة محفوظة بأرقام عربية تتنشر بصورتها الإنجليزية
       المطبعة، وهي اللي العميل بيدخل بيها من تطبيقه */
    var password = portalNormalizePassword(c.portalPassword);
    var entry = { c:c, phone:phone, password:password,
      key:phone + "|" + password };
    entries.push(entry);
    (byKey[entry.key] = byKey[entry.key] || []).push(entry);
  });
  /* عميلان بنفس الرقم+الباسورد (استيراد/مزامنة، النموذج
     بيمنعها): استبعاد الاتنين كان بيقفل دخول العميل بصمت.
     هما هوية دخول واحدة أصلاً، فبيتنشر مستند واحد بأولهم
     واشتراكات/إشعارات/باقي الاتنين معاً لحد ما أحمد يصلح
     التكرار بنفسه، من غير تغيير باسورد حد بصمت */
  var publishable = entries.filter(function(e){
    return byKey[e.key][0] === e;
  });
  publishable.forEach(function(e){
    e.twinIds = byKey[e.key].map(function(x){ return x.c.id; });
  });
  /* عميل اتحذف وطلب تجديده المعلّق اترفض بعد حذفه: مستند
     إشعار بس (من غير اشتراكات) لفترة الاحتفاظ، عشان رسالة
     «طلب التجديد اترفض» توصله بدل ما تختفي مع حذفه. عميل
     حي بنفس الرقم+الباسورد بيكسب والمستند يبقى بتاعه */
  var liveCustIds = Object.create(null);
  (state.customers || []).forEach(function(c){
    liveCustIds[c.id] = true; });
  var ghostByKey = Object.create(null);
  (state.renewalLog || []).forEach(function(r){
    if(!r || r.status !== "rejected" || !r.customerId ||
       liveCustIds[r.customerId]) return;
    if(!(num(r.decidedAt) > 0) ||
       portalNowTrusted() - num(r.decidedAt) > PORTAL_KEEP_MS) return;
    var gPhone = normalizePhone(r.phone);
    if(!gPhone || gPhone.length < 8 || gPhone.length > 15) return;
    if(!portalPasswordValid(r.password)) return;
    var gPw = portalNormalizePassword(r.password);
    var gKey = gPhone + "|" + gPw;
    if(byKey[gKey]) return;
    var cur = ghostByKey[gKey];
    if(cur && num(cur.r.decidedAt) >= num(r.decidedAt)) return;
    ghostByKey[gKey] = { r:r, phone:gPhone, password:gPw,
      key:gKey };
  });
  Object.keys(ghostByKey).forEach(function(gKey){
    var g = ghostByKey[gKey];
    publishable.push({
      c:{ id:g.r.customerId, name:g.r.name || "",
        phone:g.r.phone, portalPassword:g.password },
      phone:g.phone, password:g.password, key:g.key });
  });
  /* ذاكرة المعرفات ما تكبرش بعملاء اتحذفوا من زمان، ومفاتيح
     نظام الكود القديم (من غير «|») بتتمسح على طول */
  var storedIds = portalDocIdStored();
  if(storedIds){
    var storedKeys = Object.keys(storedIds);
    var pruneStale = storedKeys.length >
      Object.keys(byKey).length * 2 + 20;
    storedKeys.forEach(function(key){
      if(key.indexOf("|") < 0 || (pruneStale && !byKey[key])){
        delete storedIds[key];
        portalS.docIdsDirty = true;
      }
    });
  }
  /* اشتراكات كل عميل ومنصات وباقات مرة واحدة للنشر كله،
     وبيانات العميل تتبني مرة واحدة لمستنده */
  /* خرائط بمعرّفات عملاء/منصات: من غير prototype، فعميل
     معرّفه «constructor» ما يوقّعش نشر كل العملاء */
  var subsByCustomer = Object.create(null),
    platById = Object.create(null),
    planNameByKey = Object.create(null);
  (state.subscriptions || []).forEach(function(x){
    (subsByCustomer[x.customerId] =
      subsByCustomer[x.customerId] || []).push(x);
  });
  (state.platforms || []).forEach(function(pl){
    platById[pl.id] = pl;
    (pl.plans || []).forEach(function(pn){
      if(pn.name) planNameByKey[pl.id + "|" + pn.id] = pn.name;
    });
  });
  /* باقي البيع اليدوي لكل عميل مرة واحدة للنشر كله، بنفس
     ربط كارت العميل: معرّف، أو اسم وحيد للبيع القديم */
  var salesBalanceByCustomer = Object.create(null);
  var saleIndex = null;
  (state.sales || []).forEach(function(x){
    var rest = portalSaleRemaining(x);
    if(!rest) return;
    var cid = x.customerId;
    if(!cid){
      if(!saleIndex) saleIndex = saleNameIndex(state.customers);
      cid = saleNameIndexLookup(saleIndex, x.customerName || "");
    }
    if(cid) salesBalanceByCustomer[cid] =
      (salesBalanceByCustomer[cid] || 0) + rest;
  });
  /* قرارات التجديد لكل عميل مرة واحدة للنشر كله، زي
     الاشتراكات وباقي البيع فوق */
  var noticesByCustomer = Object.create(null);
  (state.renewalLog || []).forEach(function(r){
    if(!r || !r.customerId) return;
    (noticesByCustomer[r.customerId] =
      noticesByCustomer[r.customerId] || []).push(r);
  });
  Object.keys(noticesByCustomer).forEach(function(cid){
    noticesByCustomer[cid] =
      portalNoticesFor(cid, noticesByCustomer[cid]);
  });
  /* عميل عنده رسالة باسورد بس من غير قرارات تجديد:
     رسالته تتنشر برضه، ولو عنده الاتنين يتدمجوا مرتبين */
  var pwByCustomer = Object.create(null);
  (state.pwNoticeLog || []).forEach(function(r){
    if(!r || !r.customerId) return;
    (pwByCustomer[r.customerId] =
      pwByCustomer[r.customerId] || []).push(
        { id:r.id, status:r.status === "pwno" ? "pwno" : "pw",
          decidedAt:r.decidedAt,
          requestedAt:num(r.requestedAt) || 0 });
  });
  /* نفس حماية قرارات التجديد في portalNoticesFor: رسالة
     باسورد بتاريخ مستقبلي من ساعة جهاز غلط تترتب بعد
     الحقيقي وما تزحمش قرار تجديد بره أحدث 20، ووقتها
     المنشور مقصوص عند دلوقتي المصححة + هامش صغير */
  var noticeCap = (typeof syncNowMs === "function"
    ? syncNowMs() : Date.now()) + 5 * 60 * 1000;
  function noticeSortAt(n){
    /* الوقت الخام قبل القص: المقصوص عند السقف كان هيكسب
       الترتيب على قرار حقيقي أقدم منه بشوية */
    var at = num(n.rawAt != null ? n.rawAt : n.at);
    return at > noticeCap ? 0 : at;
  }
  Object.keys(pwByCustomer).forEach(function(cid){
    var pwNotices = pwByCustomer[cid].map(function(r){
      return { id:portalText(r.id, 100), s:r.status, platform:"",
        sid:"", rawAt:num(r.decidedAt),
        at:Math.max(0, Math.round(Math.min(
          Math.max(num(r.decidedAt),
            num(r.requestedAt) ? num(r.requestedAt) + 1 : 0),
          noticeCap))) };
    });
    noticesByCustomer[cid] = (noticesByCustomer[cid] || [])
      .concat(pwNotices).sort(function(a, b){
        return (noticeSortAt(b) - noticeSortAt(a)) ||
          (String(a.id) < String(b.id) ? -1 : 1);
      }).slice(0, 20).map(function(n){
        if(n.rawAt == null) return n;
        var copy = { id:n.id, s:n.s, platform:n.platform,
          sid:n.sid, at:n.at };
        return copy;
      });
  });
  /* كاش مستند لكل عميل ببصمة مدخلاته: تعديل عميل واحد ما
     يعيدش بناء مستندات الكل. البصمة من كل ما المستند
     بيتبني منه (العميل واشتراكاته ومنصاتها وباقي بيعه
     وإشعاراته وطرق الدفع والعملة والنهاردة)، وأي نقص
     فيها كان خطراً فالمجموعات كاملة. المستند المعاد
     استعماله ما بيتمسش بعد بنائه */
  if(!portalS.docCache) portalS.docCache = {};
  if(Object.keys(portalS.docCache).length >
     publishable.length * 2 + 20) portalS.docCache = {};
  var docCachePay = portalPaySettings();
  /* بصمة طرق الدفع وبصمة كل منصة مرة واحدة للنشر كله:
     تضمين كائن المنصة بباقاتها وطرق الدفع في نص بصمة كل
     عميل كان أبطأ جزء في بناء مستندات آلاف العملاء،
     والبصمة الجاهزة بتتغير لو المنصة/الدفع اتغيروا زي
     التضمين الكامل بالظبط */
  var docCachePayFp = "";
  try{ docCachePayFp = syncHash(JSON.stringify(docCachePay)); }
  catch(e){}
  var platFpById = Object.create(null);
  Object.keys(platById).forEach(function(pid){
    try{ platFpById[pid] = syncHash(JSON.stringify(platById[pid])); }
    catch(e){ platFpById[pid] = ""; }
  });
  var docCacheToday = typeof todayStr === "function"
    ? todayStr() : "";
  /* بناء مستندات كل العملاء (بصمة كل واحد) على دفعات
     صغيرة بينها تنازل للواجهة: نشر بعد تعديل مع عملاء
     كتير ما يجمّدش الشاشة ثانية كاملة على موبايل ضعيف،
     والنتيجة نفسها بالظبط */
  function buildJobs(){
    var at = 0;
    function slice(){
      var stop = Math.min(publishable.length, at + 100);
      for(; at < stop; at++) buildOne(publishable[at]);
      if(at < publishable.length)
        return new Promise(function(res){
          setTimeout(res, 0);
        }).then(slice);
    }
    return slice();
  }
  function buildOne(e){
      var twinIds = e.twinIds && e.twinIds.length
        ? e.twinIds : [e.c.id];
      var subs = [], notices = [], salesBal = 0;
      twinIds.forEach(function(cid){
        subs = subs.concat(subsByCustomer[cid] || []);
        notices = notices.concat(noticesByCustomer[cid] || []);
        salesBal += salesBalanceByCustomer[cid] || 0;
      });
      var fp = "";
      try{
        fp = syncHash(JSON.stringify({
          c:e.c, subs:subs,
          plats:subs.map(function(x){
            return platFpById[x.platformId] || ""; }),
          salesBal:salesBal, notices:notices
        }) + "|" + docCachePayFp + "|" + docCacheToday + "|" +
          ((state.settings && state.settings.currency) || "") +
          "|" + ((state.settings &&
            state.settings.countryCode) || ""));
      }catch(err){ fp = ""; }
      var cached = fp ? portalS.docCache[e.key] : null;
      var data;
      if(cached && cached.fp === fp){
        data = cached.data;
      }else{
        data = portalCustomerData(e.c, subs, platById,
          planNameByKey, salesBal, notices);
        if(fp) portalS.docCache[e.key] = { fp:fp, data:data };
      }
      jobs.push(portalDocId(e.phone, e.password).then(function(id){
        return { id:id, data:data };
      }));
  }
  portalS.lastCustomerCount = publishable.length;
  return portalValidateOneStoredId(publishable.map(function(e){
      return e.key;
    }))
    .then(buildJobs)
    .then(function(){ return Promise.all(jobs); })
    .then(function(list){
    var out = {};
    list.forEach(function(x){ if(x) out[x.id] = x.data; });
    return out;
  });
}
function portalFsValue(v){
  if(typeof v === "boolean") return { booleanValue:v };
  if(typeof v === "string") return { stringValue:v };
  if(typeof v === "number")
    return { doubleValue:isFinite(v) ? v : String(v) };
  if(Array.isArray(v))
    return { arrayValue:{ values:v.map(portalFsValue) } };
  var fields = {};
  Object.keys(v || {}).forEach(function(k){ fields[k] = portalFsValue(v[k]); });
  return { mapValue:{ fields:fields } };
}
function portalFsFields(data){
  var fields = {};
  Object.keys(data).forEach(function(k){ fields[k] = portalFsValue(data[k]); });
  fields.updatedAt = { integerValue:String(syncNowMs()) };
  return fields;
}
/* فك قيم Firestore للمقارنة مع المطلوب، من غير updatedAt */
function portalFsDecode(v){
  if(!v || typeof v !== "object") return null;
  if("booleanValue" in v) return !!v.booleanValue;
  if("stringValue" in v) return v.stringValue;
  if("doubleValue" in v) return num(v.doubleValue);
  if("integerValue" in v) return num(v.integerValue);
  if("arrayValue" in v)
    return ((v.arrayValue && v.arrayValue.values) || []).map(portalFsDecode);
  if("mapValue" in v){
    var out = {}, f = (v.mapValue && v.mapValue.fields) || {};
    Object.keys(f).forEach(function(k){ out[k] = portalFsDecode(f[k]); });
    return out;
  }
  return null;
}
/* رد سرد 200 بجسم تالف (JSON ما اتفكش فjson فاضية، أو
   علامة corrupt من syncFetch، أو documents مش مصفوفة)
   مش قائمة فارغة: اعتباره فاضياً كان بيخفي طلبات التجديد
   المعروضة، وبيعيد فحص تغييرات كلمة المرور كل 2.5 ثانية
   من غير تهدئة، وبيخلي النشر يصالح على «مفيش منشور»
   فيكتب commit بـexists:false على مستندات موجودة فعلاً.
   غياب documents وحده شرعي في Firestore (مجموعة فارغة
   بترجع {})، وغير كدا نرمي خطأ فتدخل تهدئة الفشل
   القائمة والقائمة المعروضة تفضل زي ما هي */
function portalListDocs(r, what){
  if(!r || r.corrupt || !r.json ||
     typeof r.json !== "object" || Array.isArray(r.json) ||
     (r.json.documents !== undefined &&
      !Array.isArray(r.json.documents)))
    throw new Error(what + "-corrupt");
  return r.json.documents || [];
}
function portalListRemote(password, meta){
  var docs = {};
  if(meta){ meta.updatedAt = {}; meta.docUpdateTime = {}; }
  /* توكين صفحة مكرر أو صفحات ما بتخلصش: السرد الناقص ما
     يتصالحش عليه أبداً (مستندات ما اتشافتش ممكن تتمسح أو
     ترجع)، فالنشر يفشل ويتعاد بدل ما يلف للأبد وbusy ما
     تتحررش. سقف 20 صفحة × 1000 مستند */
  var seenTokens = Object.create(null);
  function page(token, pagesLeft){
    var path = "/portal?pageSize=1000" +
      (token ? "&pageToken=" + encodeURIComponent(token) : "");
    return syncApi(password, path, { method:"GET" }).then(function(r){
      if(!r.ok) throw new Error("portal-list-" + r.status);
      portalListDocs(r, "portal-list").forEach(function(d){
        var parts = String(d.name || "").split("/");
        var id = parts[parts.length - 1];
        var data = {}, f = d.fields || {};
        Object.keys(f).forEach(function(k){
          if(k !== "updatedAt") data[k] = portalFsDecode(f[k]);
        });
        docs[id] = data;
        /* وقت نشر المستند بره البيانات: حارس سباق الأجهزة
           تحت بيحتاجه عشان يعرف إن مستند اتنشر من جهاز تاني
           بعد ما النشر ده بدأ */
        if(meta){
          meta.updatedAt[id] = f.updatedAt
            ? num(portalFsDecode(f.updatedAt)) : 0;
          meta.docUpdateTime[id] = d.updateTime || "";
        }
      });
      var next = r.json && r.json.nextPageToken;
      if(!next) return docs;
      if(seenTokens[next] || pagesLeft <= 1)
        throw new Error("portal-list-pagination");
      seenTokens[next] = true;
      return page(next, pagesLeft - 1);
    });
  }
  return page("", 20);
}
/* سرد خفيف للمقارنة بس: cid وupdatedAt من الحقول و
   updateTime من بيانات المستند، بنفس شكل mask.fieldPaths
   المستعمل في فحص المزامنة الخفيف (app69). أي كتابة بره
   بتغيّر updateTime على السيرفر، فتساوي التلاتة ومجموعة
   المعرفات مع السرد الكامل الأول يعني المنشور ما اتحركش.
   لو الشكل اترفض، المتصل بيرجع للسرد الكامل زي قبل كدا */
function portalListRemoteMasked(password){
  var docs = {}, seenTokens = Object.create(null);
  function page(token, pagesLeft){
    var path = "/portal?pageSize=1000" +
      "&mask.fieldPaths=cid&mask.fieldPaths=updatedAt" +
      (token ? "&pageToken=" + encodeURIComponent(token) : "");
    return syncApi(password, path, { method:"GET" }).then(function(r){
      if(!r.ok) throw new Error("portal-list-masked-" + r.status);
      portalListDocs(r, "portal-list-masked").forEach(function(d){
        var parts = String(d.name || "").split("/");
        var id = parts[parts.length - 1];
        var f = d.fields || {};
        docs[id] = {
          cid:f.cid ? portalFsDecode(f.cid) : "",
          updatedAt:f.updatedAt
            ? num(portalFsDecode(f.updatedAt)) : 0,
          updateTime:d.updateTime || ""
        };
      });
      var next = r.json && r.json.nextPageToken;
      if(!next) return docs;
      if(seenTokens[next] || pagesLeft <= 1)
        throw new Error("portal-list-pagination");
      seenTokens[next] = true;
      return page(next, pagesLeft - 1);
    });
  }
  return page("", 20);
}
function portalMaskedSame(remote, meta, masked){
  var remoteIds = Object.keys(remote), maskedIds = Object.keys(masked);
  if(remoteIds.length !== maskedIds.length) return false;
  return remoteIds.every(function(id){
    var m = masked[id];
    /* updateTime ناقص في الرد المقنّع = ما نقدرش نثبت إن
       مفيش تغيير، فالمقارنة تفشل ونرجع للمسار الكامل */
    return !!m && m.updateTime &&
      meta && meta.docUpdateTime &&
      m.updateTime === meta.docUpdateTime[id] &&
      m.updatedAt === (meta.updatedAt ? meta.updatedAt[id] || 0 : 0) &&
      String(m.cid || "") === String((remote[id] || {}).cid || "");
  });
}
function portalCommit(password, writes){
  var chunks = [];
  for(var i = 0; i < writes.length; i += 400)
    chunks.push(writes.slice(i, i + 400));
  return chunks.reduce(function(p, chunk){
    return p.then(function(){
      return syncApi(password, ":commit", {
        method:"POST", body:JSON.stringify({ writes:chunk })
      }).then(function(r){
        if(!r.ok) throw new Error("portal-commit-" + r.status);
      });
    });
  }, Promise.resolve());
}
function portalKnownDocsStored(){
  if(!state) return {};
  if(!state._sync || typeof state._sync !== "object" ||
     Array.isArray(state._sync)) state._sync = {};
  if(!state._sync.portalKnownDocs ||
     typeof state._sync.portalKnownDocs !== "object" ||
     Array.isArray(state._sync.portalKnownDocs))
    state._sync.portalKnownDocs = {};
  return state._sync.portalKnownDocs;
}
function portalPersistLocalMeta(){
  if(!portalS.docIdsDirty) return;
  portalS.docIdsDirty = false;
  if(typeof syncS !== "undefined") syncS.suppressPersist++;
  /* نجاح الحفظ المكبوت أو فشله بيفرق في حساب الحفظات اللي
     خلصت أثناء الكبت، فبيتوصل صريح بدل عدّاد أعمى */
  var done = function(ok){
    if(typeof syncSuppressPersistDone === "function")
      syncSuppressPersistDone(ok);
    else if(typeof syncS !== "undefined" && syncS.suppressPersist > 0)
      syncS.suppressPersist--;
  };
  try{ persist().then(function(){ done(true); },
    function(){ done(false); }); }
  catch(e){ done(false); }
}
/* مصالحة المنشور مع المطلوب: كتابة الجديد/المتغير بس، ومسح أي
   مستند زيادة (عميل اتحذف، كلمة مرور اتغيرت، أو النشر اتقفل). بتتنادى
   بعد كل مزامنة ناجحة، وبتتخطى لو مفيش تغيير من آخر مرة. */
/* بصمة رخيصة من مدخلات النشر نفسها قبل بناء مستندات كل
   العملاء: المجموعات اللي مستند العميل بيتبني منها كلها
   بحقولها (عملاء/اشتراكات/منصات/مبيعات) + العملة وطرق
   الدفع وحالة المتابعة وتاريخ النهاردة (خيارات التجديد
   بتتفلتر بنهايتها القابلة للتأكيد). أي حقل زيادة فيها
   بيخلي البصمة تتغير فيتبني وينشر عادي — الاتجاه الآمن —
   ونقصان حقل مؤثر هو الخطر، عشان كدا المجموعات كاملة
   مش حقول مختارة. تساويها مع آخر نشر ناجح في مهلة
   الـ10 دقائق يعني المطلوب ما اتغيرش، فمفيش بناء ولا سرد */
var _portalFpCache = null;
function portalInputFingerprint(){
  if(!state) return "";
  /* نفس نسخة البيانات واليوم والإعدادات: البصمة جاهزة،
     ما نحوّلش معظم الحالة لنص ونبصمها مع كل محاولة نشر.
     أي حفظ/تطبيع بيحرّك dataVersion فيعيد حسابها */
  var ver = (typeof dataVersion !== "undefined") ? dataVersion : 0;
  var day = typeof todayStr === "function" ? todayStr() : "";
  var fpKey = ver + "|" + day + "|" + (portalEnabled() ? 1 : 0) +
    "|" + (state.customers || []).length + "," +
    (state.subscriptions || []).length + "," +
    (state.platforms || []).length + "," +
    (state.sales || []).length + "," +
    (state.renewalLog || []).length + "," +
    (state.pwNoticeLog || []).length + "|" +
    JSON.stringify(portalPaySettings()) + "|" +
    ((state.settings && state.settings.currency) || "") + "|" +
    ((state.settings && state.settings.countryCode) || "");
  if(_portalFpCache && _portalFpCache.key === fpKey &&
     _portalFpCache.stateRef === state)
    return _portalFpCache.fp;
  try{
    /* JSON الأصلي بدل النص الثابت المفرز المفاتيح: البصمة
       دي بتتقارن بنسختها في الذاكرة بس، واختلاف ترتيب
       المفاتيح لو حصل بيغيرها فيعيد البناء والنشر —
       الاتجاه الآمن — أما تساويها فمعناه نفس المحتوى.
       الفرز لكل سجل كان أبطأ جزء في فحص كل دورة */
    var fpOut = syncHash(JSON.stringify({
      enabled:portalEnabled(),
      today:typeof todayStr === "function" ? todayStr() : "",
      customers:state.customers || [],
      subscriptions:state.subscriptions || [],
      platforms:state.platforms || [],
      sales:state.sales || [],
      renewalLog:state.renewalLog || [],
      pwNoticeLog:state.pwNoticeLog || [],
      currency:(state.settings && state.settings.currency) || "",
      countryCode:(state.settings &&
        state.settings.countryCode) || "",
      pay:portalPaySettings()
    }));
    _portalFpCache = { key:fpKey, stateRef:state, fp:fpOut };
    return fpOut;
  }catch(e){ return ""; }
}
/* سرد مقنّع أولاً: لو معرفاته هي المطلوبة بالظبط، وكل
   مستند updateTime بتاعه هو اللي شفناه في آخر سرد كامل
   وبصمة المعروف مطابقة للمطلوب وcid مطابق، فالمنشور ما
   اتحركش من آخر تحقق كامل ومفيش داعي لسرد كامل تاني.
   أي اختلاف (أو مفيش updateTime محفوظ من نسخة قديمة)
   بيرجع للسرد الكامل والمصالحة زي ما هي */
function portalKnownMatchesDesired(desired){
  var desiredIds = Object.keys(desired);
  var known = portalKnownDocsStored();
  if(desiredIds.length !== Object.keys(known).length)
    return false;
  return desiredIds.every(function(id){
    var k = known[id];
    return !!k && !!k.t && k.h === syncStableHash(desired[id]);
  });
}
function portalMaskedMatchesKnown(desired, masked){
  var desiredIds = Object.keys(desired);
  if(desiredIds.length !== Object.keys(masked).length)
    return false;
  if(!desiredIds.length) return true;
  if(!portalKnownMatchesDesired(desired)) return false;
  var known = portalKnownDocsStored();
  return desiredIds.every(function(id){
    var m = masked[id], k = known[id];
    return !!m && m.updateTime === k.t &&
      String(m.cid || "") === String(desired[id].cid || "");
  });
}
/* مستند التواصل العام public/contact: «متابعة العملاء لنا»
   بس، قراءته عامة وكتابته للفريق. العميل الجديد اللي عمره
   ما دخل ما يقدرش يجيب مستنده المنشور (محتاج رقمه
   وباسورده) ف«نسيت كلمة المرور» كانت ترجع لرقم المحفظة
   (بلاغ أحمد 2026-12-31). بيتنشر مع كل نشر/فتح/حفظ
   إعدادات، والخانة الفاضية تمسحه. فشله (قواعد لسه ما
   اتنشرتش) ما يعطّلش نشر العملاء، وبيتعاد بهدوء */
var portalPublicContact = { value:null, okAt:0, tryAt:0,
  busy:false, rerun:false };
function portalPublishPublicContact(password, forceRerun){
  if(!state || !password || typeof syncApi !== "function")
    return Promise.resolve(false);
  /* تغيير/إفراغ الخانة أثناء نشر شغال ما يضيعش: نعلّم
     إعادة، ولما الشغال يخلص القيمة الحالية تتنشر لوحدها
     (المزامنة ممكن تكون موقوفة يدوياً أو التطبيق يتقفل
     بعد الحفظ، فمفيش دورة جاية تعوّض) */
  if(portalPublicContact.busy){
    portalPublicContact.rerun = true;
    return Promise.resolve(true);
  }
  var value = portalPaySettings().contact || "";
  var now = Date.now();
  if(!forceRerun && portalPublicContact.value === value &&
     portalPublicContact.okAt &&
     now - portalPublicContact.okAt >= 0 &&
     now - portalPublicContact.okAt < 10 * 60 * 1000)
    return Promise.resolve(true);
  if(!forceRerun && portalPublicContact.value === value &&
     portalPublicContact.tryAt &&
     now - portalPublicContact.tryAt >= 0 &&
     now - portalPublicContact.tryAt < 60000 &&
     !portalPublicContact.okAt)
    return Promise.resolve(false);
  portalPublicContact.busy = true;
  portalPublicContact.value = value;
  portalPublicContact.tryAt = now;
  portalPublicContact.okAt = 0;
  var req = value
    ? syncApi(password,
        "/public/contact?updateMask.fieldPaths=contact" +
        "&updateMask.fieldPaths=updatedAt",
        { method:"PATCH", body:JSON.stringify({ fields:{
          contact:{ stringValue:value },
          updatedAt:{ integerValue:String(syncNowMs()) } } }) })
    : syncApi(password, "/public/contact", { method:"DELETE" });
  function finish(ok){
    portalPublicContact.busy = false;
    if(ok) portalPublicContact.okAt = Date.now();
    var rerun = portalPublicContact.rerun;
    portalPublicContact.rerun = false;
    var desired = value;
    try{ desired = portalPaySettings().contact || ""; }
    catch(e){}
    if(desired !== value)
      return portalPublishPublicContact(password);
    if(rerun && !ok)
      return portalPublishPublicContact(password, true);
    return ok;
  }
  return req.then(function(r){
    return finish(!!(r.ok || (!value && r.status === 404)));
  }, function(){
    return finish(false);
  });
}
function portalPublish(password, force, freshSync, isRetry, explicit){
  if(!state || !password) return Promise.resolve(false);
  /* التواصل العام مع كل نشر/فتح/حفظ، حتى لو نشر العملاء
     هيتخطى بالبصمة: قيمة موجودة توصل للعميل الجديد من
     غير ما أحمد يعيد الحفظ */
  portalPublishPublicContact(password).catch(function(){});
  if(portalS.busy){ portalS.rerun = true; return Promise.resolve(false); }
  /* صريح = تعديل محلي أو طلب مباشر (زرار/فتح/حفظ)، مش
     فحص دوري: الفحص الدوري بييجي freshSync من syncNow
     وبيتقال صراحة إنه مش صريح. النداءات المباشرة القديمة
     من غير freshSync صريحة بطبيعتها */
  var isExplicit = explicit !== undefined ? !!explicit
    : (!freshSync && !isRetry);
  /* تهدئة النشر: فشل (قواعد 403 مثلاً) أو تعارض ما يتعادش
     مع كل فحص دوري كل 5 ثواني للأبد. الفحص الدوري بيستنى
     لحد نهاية التهدئة، والتعديل المحلي/الطلب الصريح بس
     بيصفّر العدّاد ويكسر التهدئة على طول */
  var backoffUntil = Math.max(portalS.publishBackoffUntil,
    portalS.conflictUntil);
  if(!isExplicit && !isRetry && Date.now() < backoffUntil &&
     backoffUntil - Date.now() <= 65000)
    return Promise.resolve(false);
  if(isExplicit){
    portalS.publishFailCount = 0;
    portalS.publishBackoffUntil = 0;
    portalS.conflictUntil = 0;
    portalS.failRetries = 0;
  }
  if(portalS.retryTimer){
    clearTimeout(portalS.retryTimer);
    portalS.retryTimer = null;
  }
  portalS.busy = true;
  var startedAt = syncNowMs();
  /* حالة النشر ده: استيراد حالة تانية وهو شغال ما يخليش
     نتيجته تتكتب في المستوردة ولا إعادة محاولته تصالحها
     بكلمة/صلاحية الحالة القديمة */
  var publishState = state;
  function computeWrites(desired, remote, meta){
    var writes = [], conflict = false, skipped = 0;
    var base = "projects/" + SYNC_PROJECT +
      "/databases/(default)/documents/portal/";
    var known = portalKnownDocsStored();
    var desiredCids = Object.create(null);
    Object.keys(desired).forEach(function(id){
      if(desired[id] && desired[id].cid)
        desiredCids[desired[id].cid] = true;
    });
    /* ختم آخر تغيير باسورد لكل عميل، ووقت نشر مستنده
       المطلوب لو موجود أصلاً على السيرفر: أساس حارس
       سباق الأجهزة تحت */
    var cidPwU = Object.create(null),
      desiredRemoteAt = Object.create(null);
    ((publishState && publishState.customers) || [])
      .forEach(function(cu){
        cidPwU[portalCustomerKey(cu)] =
          num(cu && cu.portalPasswordU);
      });
    Object.keys(desired).forEach(function(id){
      if(desired[id] && desired[id].cid && remote[id] &&
         meta && meta.updatedAt)
        desiredRemoteAt[desired[id].cid] =
          num(meta.updatedAt[id]);
    });
    /* جهاز قديم (مزامنة موقوفة يدوياً مثلاً) ما يمسحش مستند
       عميل ما يعرفوش، ولا يرجّع كلمة مرور قديمة فوق جديدة
       نشره جهاز تاني لنفس العميل. المستندات اللي الجهاز ده
       نشرها قبل كدا معروفة ببصمتها في الخزنة: حذف عميل أو
       تغيير كلمة المرور محلياً يمسحها عادي، لكن لو بصمتها اتغيرت
       بره فده تعديل جهاز تاني والنشر يقف بدل ما يغطي عليه.
       وحتى النشر بعد مزامنة ناجحة (freshSync) لقطته من لحظة
       المزامنة: عميل نشره جهاز تاني بعد اللقطة وقبل النشر
       مستنده مش معروف هنا، فما يتمسحش ولا يتغطى عليه لحد
       المزامنة الجاية ما تجيبه. اللي يتمسح هو المعروف عند
       الجهاز ده (حذف عميل معروف أو كلمة مرور قديمة لنفس
       عميل مطلوب وعدّت حارس السباق تحت)، وإيقاف المتابعة
       صراحة بيمسح الكل باختيار أحمد */
    var baseline = Object.keys(known).length === 0 &&
      !portalS.lastCheckAt;
    /* سباق نشر جهازين: مستند زيادة لنفس العميل (باسورد
       مختلفة) اتنشر بعد آخر تغيير باسورد عندنا وبعد نشر
       مستندنا المطلوب، والجهاز ده ما نشروش بنفسه (بصمته
       مش معروفة عنده): ده باسورد أحدث من جهاز تاني،
       فالنشر يقف بدل ما يمسحه ويرجّع القديمة، حتى لو
       النشر بعد مزامنة (freshSync) أو أول نشر (baseline).
       مستند احنا نشرناه قبل كدا بصمته معروفة فمسحه بعد
       تغيير محلي عادي، وتغيير باسورد محلي جديد ختمه أحدث
       من المستند الزيادة فبيعدي ويمسحه */
    if(portalEnabled()){
      Object.keys(remote).forEach(function(id){
        if(desired[id]) return;
        var data = remote[id] || {};
        if(!data.cid || !desiredCids[data.cid]) return;
        if(known[id] &&
           known[id].h === syncStableHash(data)) return;
        var remoteAt = meta && meta.updatedAt
          ? num(meta.updatedAt[id]) : 0;
        var threshold = Math.max(num(cidPwU[data.cid]),
          num(desiredRemoteAt[data.cid]));
        if(remoteAt > threshold) conflict = true;
      });
    }
    /* مستند مطلوب محتواه على السيرفر أحدث من لقطة المزامنة
       اللي اتبنى منها المطلوب ومختلف عنه، ومش هو اللي الجهاز
       ده نشره/تحقق منه آخر مرة (بصمته المعروفة): جهاز تاني
       نشره بعد اللقطة وقبل النشر ده، فالنشر يقف تعارضاً
       والمزامنة الجاية تجيب الأحدث بدل ما القديم يغطي عليه.
       الختم الأبعد من بدء النشر بهامش الساعة ما يجمّدش
       النشر زي newerConflict بالظبط */
    if(freshSync && portalEnabled()){
      var snapshotAt = (typeof syncS !== "undefined" && syncS)
        ? num(syncS.lastSyncAt) : 0;
      Object.keys(remote).forEach(function(id){
        if(!desired[id]) return;
        var at = meta && meta.updatedAt
          ? num(meta.updatedAt[id]) : 0;
        if(at > snapshotAt &&
           at <= startedAt + 5 * 60 * 1000 &&
           syncStable(remote[id]) !== syncStable(desired[id]) &&
           !(known[id] &&
             known[id].h === syncStableHash(remote[id])))
          conflict = true;
      });
    }
    if(!freshSync && portalEnabled() && !baseline){
      Object.keys(remote).forEach(function(id){
        var data = remote[id] || {};
        var hash = syncStableHash(data);
        if(!desired[id]){
          if(data.cid && desiredCids[data.cid] &&
             (!known[id] || known[id].h !== hash))
            conflict = true;
          else if(known[id] && known[id].h !== hash)
            conflict = true;
        }else if(syncStable(data) !== syncStable(desired[id]) &&
                 known[id] && known[id].h !== hash){
          conflict = true;
        }
      });
      /* مستند الجهاز ده يعرفه ونشره قبل كدا واختفى من السيرفر
         وهو لسه مطلوب محلياً: عميل اتحذف أو المتابعة اتقفلت
         على جهاز تاني، فالنشر القديم ده يقف بدل ما يرجّع
         المحذوف. الجديد فعلاً (مش معروف) والمتغير ومستنده
         موجود بيتنشروا عادي، فالناشر اليدوي والمزامنة
         موقوفة ما بيتعطلش في شغله المقصود */
      Object.keys(known).forEach(function(id){
        if(desired[id] && !remote[id]) conflict = true;
      });
    }
    if(conflict) return { writes:[], conflict:true, skipped:0 };
    /* الحذف قبل التحديث: الدفعات بتتقسم 400، فلو دفعة في
       النص فشلت يبقى المحذوف/كلمة المرور القديمة اتقفلت خلاص
       (العميل ما يدخلش مؤقتاً) بدل ما الجديد يتنشر والمحذوف
       يفضل يقدر يدخل لحد مصالحة جاية */
    Object.keys(remote).forEach(function(id){
      if(desired[id]) return;
      /* مستند عميل مش معروف عند الجهاز ده ما يتمسحش حتى في
         freshSync: ممكن يكون عميلاً نشره جهاز تاني بعد لقطة
         المزامنة. حذف العميل الحقيقي بيوصله جهاز الحذف نفسه
         أو مصالحة المعروف هنا، وإيقاف المتابعة بيمسح الكل.
         مستند زيادة لنفس عميل مطلوب (كلمة مرور قديمة) يتمسح
         بعد ما عدّى حارس سباق الباسورد فوق */
      if(!portalEnabled() || known[id] ||
         (remote[id] && remote[id].cid &&
          desiredCids[remote[id].cid])){
        var del = { delete:base + id };
        if(meta && meta.docUpdateTime && meta.docUpdateTime[id])
          del.currentDocument =
            { updateTime:meta.docUpdateTime[id] };
        writes.push(del);
      }else skipped++;
    });
    Object.keys(desired).forEach(function(id){
      if(syncStable(remote[id] || null) !== syncStable(desired[id])){
        var write = { update:{ name:base + id,
          fields:portalFsFields(desired[id]) } };
        /* شرط على نسخة المستند اللي شفناها: كتابة قديمة وصلت
           السيرفر متأخر بعد نشر أحدث بتترفض بدل ما ترجع
           البيانات القديمة فوق الجديدة */
        if(remote[id] && meta && meta.docUpdateTime &&
           meta.docUpdateTime[id])
          write.currentDocument =
            { updateTime:meta.docUpdateTime[id] };
        else if(!remote[id])
          write.currentDocument = { exists:false };
        writes.push(write);
      }
    });
    return { writes:writes, conflict:false, skipped:skipped };
  }
  function newerConflict(desired, remote, meta){
    return Object.keys(remote).some(function(id){
      /* ختم أبعد من بدء النشر بهامش الساعة (5 دقائق) مش
         «أحدث» يجمّد النشر: مستند منشور بساعة جهاز غلط
         سنة لقدام كان بيوقف كل نشر للأبد. الأحدث الحقيقي
         جوه الهامش لسه بيوقف، والكتابة نفسها مشروطة
         بنسخة المستند اللي اتشافت (updateTime) في
         computeWrites، فما بتكتبش فوق أحدث ما اتشافش */
      var at = meta && meta.updatedAt
        ? num(meta.updatedAt[id]) : 0;
      return at > startedAt && at <= startedAt + 5 * 60 * 1000 &&
        (!desired[id] ||
         syncStable(remote[id]) !== syncStable(desired[id]));
    });
  }
  function recordKnown(desired, meta){
    /* اتقفل أو اتستوردت حالة تانية أثناء النشر: مفيش ذاكرة
       تتكتب في حالة مش بتاعة النشر ده، والنشر الجاي بيصالح
       من جديد */
    if(!state || state !== publishState) return;
    var known = {}, now = Date.now();
    Object.keys(desired).forEach(function(id){
      /* updateTime آخر سرد كامل: أساس مقارنة السرد المقنّع
         الأول في النشر الجاي. بعد كتابة بيبقى قديماً
         للمكتوب، فالمقارنة بتفشل مرة ويرجع سرد كامل
         يحدّثه — الاتجاه الآمن دايماً */
      known[id] = { h:syncStableHash(desired[id]), u:now,
        t:(meta && meta.docUpdateTime &&
           meta.docUpdateTime[id]) || "" };
    });
    if(syncStable(portalKnownDocsStored()) !== syncStable(known)){
      state._sync.portalKnownDocs = known;
      portalS.docIdsDirty = true;
    }
    portalPersistLocalMeta();
  }
  function rerunIfAsked(){
    if(!portalS.rerun) return null;
    portalS.rerun = false;
    /* طلب جه والحالة اتبدلت (استيراد): إعادة النشر بكلمة
       الحالة الحالية وبحمايات الجهاز القديم، مش بكلمة
       وصلاحية نشر الحالة اللي قبل الاستيراد */
    if(state && state !== publishState){
      var currentPassword = state.settings &&
        state.settings.syncPassword;
      return currentPassword
        ? portalPublish(currentPassword, true, false)
        : Promise.resolve(false);
    }
    /* إعادة نشر اتطلبت أثناء تعارض: صريحة، وإلا بوابة
       التهدئة ترميها والمستند القديم يفضل منشور */
    return portalPublish(password, true, freshSync, false, true);
  }
  function finishOk(fingerprint, desired, meta, inputFp){
    portalS.failRetries = 0;
    /* نجاح بيفتح التهدئة، وعدّاد الفشل ما بيتصفّرش غير
       بتعديل محلي/طلب صريح زي ما هو متفق */
    portalS.publishBackoffUntil = 0;
    portalS.conflictUntil = 0;
    if(state === publishState){
      /* من غير meta (سرد مقنّع أثبت الثبات) المعروف المحفوظ
         زي ما هو بـupdateTime بتاعه، ما يتمسحش */
      if(meta) recordKnown(desired || {}, meta);
      portalS.lastFingerprint = fingerprint;
      /* بصمة المدخلات تتخزن بس لو المدخلات لسه هي اللي
         اتنشرت: تعديل حصل أثناء النشر ما يتخطاش بعده */
      if(inputFp)
        portalS.lastInputFingerprint =
          portalInputFingerprint() === inputFp ? inputFp : "";
      portalS.lastCheckAt = Date.now();
      portalS.statusText = portalEnabled()
        ? "منشورة ✅ " + portalS.lastCustomerCount + " عميل"
        : "موقوفة";
    }
    portalS.busy = false;
    var rerun = rerunIfAsked();
    return rerun === null ? true : rerun;
  }
  function finishConflict(fingerprint){
    portalS.failRetries = 0;
    if(state === publishState){
      /* التعارض ما يحفظش بصمة/وقت تخطي: لو المنشور اتصلح
         من جهاز تاني، إعادة الفحص بعد مهلة قصيرة (30
         ثانية) تلاقيه، مش بعد 10 دقائق. والمهلة نفسها
         بتمنع سرداً كاملاً كل 5 ثواني طول التعارض */
      portalS.lastFingerprint = "";
      portalS.lastInputFingerprint = "";
      portalS.lastCheckAt = 0;
      portalS.conflictUntil = Date.now() + 30000;
      portalS.statusText = "المتابعة واقفة: تعارض مع جهاز تاني";
    }
    portalS.busy = false;
    var rerun = rerunIfAsked();
    return rerun === null ? false : rerun;
  }
  function lockedAbort(){
    /* القفل مش إيقاف متابعة: النشر يقف زي ما هو من غير ما
       يمسح المنشور، والفتح الجاي بينشر من جديد. ولو حالة
       تانية اتستوردت، طلب نشرها اللي جه أثناء ده بيتنفذ
       بكلمتها هي */
    portalS.busy = false;
    if(!state){ portalS.rerun = false; return false; }
    var rerun = rerunIfAsked();
    return rerun === null ? false : rerun;
  }
  function attempt(restartsLeft, isFirst){
    if(state !== publishState) return Promise.resolve(lockedAbort());
    /* تخطي رخيص قبل بناء المستندات: مدخلات النشر ما
       اتغيرتش من آخر نشر ناجح ولسه في مهلة المراجعة */
    var inputFp = portalInputFingerprint();
    if(isFirst && !force && inputFp &&
       inputFp === portalS.lastInputFingerprint &&
       Date.now() - portalS.lastCheckAt >= 0 && Date.now() - portalS.lastCheckAt < 10 * 60 * 1000){
      portalS.busy = false;
      var cheapRerun = rerunIfAsked();
      return Promise.resolve(cheapRerun === null ? true : cheapRerun);
    }
    return portalDesiredDocs().then(function(desired){
      if(state !== publishState) return lockedAbort();
      portalPersistLocalMeta();
      var fingerprint = syncStableHash(desired);
      if(isFirst && !force && fingerprint === portalS.lastFingerprint &&
         Date.now() - portalS.lastCheckAt >= 0 && Date.now() - portalS.lastCheckAt < 10 * 60 * 1000){
        if(inputFp) portalS.lastInputFingerprint = inputFp;
        portalS.busy = false;
        var skipRerun = rerunIfAsked();
        return skipRerun === null ? true : skipRerun;
      }
      /* سرد مقنّع أولاً: ثبات مثبت بـupdateTime آخر سرد
         كامل يغني عن سرد كامل جديد. رفض صلاحيات (401/403)
         بيطلع على طول لتهدئة النشر بدل طلب تاني هيترفض
         هو كمان، وأي فشل تاني (شكل mask مرفوض مثلاً)
         بيرجع للسرد الكامل زي قبل كدا */
      /* معروف محلياً إن المطلوب اتغير عن آخر منشور معروف:
         المقنّع الأول مستحيل يثبت ثباتاً، فعلى الكامل
         على طول من غير طلب زيادة */
      if(Object.keys(desired).length &&
         !portalKnownMatchesDesired(desired))
        return fullAttempt();
      return portalListRemoteMasked(password).then(function(masked){
        if(state !== publishState) return lockedAbort();
        if(portalMaskedMatchesKnown(desired, masked))
          return finishOk(fingerprint, desired, null, inputFp);
        return fullAttempt();
      }, function(err){
        if(state !== publishState) return lockedAbort();
        if(/-(401|403)$/.test(err && err.message || ""))
          throw err;
        return fullAttempt();
      });
      function fullAttempt(){
      var meta = {};
      return portalListRemote(password, meta).then(function(remote){
        if(state !== publishState) return lockedAbort();
        var first = computeWrites(desired, remote, meta);
        if(first.conflict) return finishConflict(fingerprint);
        if(!first.writes.length) return finishOk(fingerprint, desired, meta, inputFp);
        /* فحص تاني خفيف بدل سرد كل المستندات كاملة مرة
           تانية: لو المقنّع مطابق للأول (معرفات وcid و
           updatedAt وupdateTime) نكتب كتابات الأول بشروط
           نسختها المثبتة. أي اختلاف/رفض للشكل بيرجع
           للسرد الكامل والمصالحة القديمة زي ما هي */
        function fullSecond(){
        var meta2 = {};
        return portalListRemote(password, meta2)
          .then(function(remote2){
            if(state !== publishState) return lockedAbort();
            var changed =
              syncStable(remote2) !== syncStable(remote);
            var conflict = newerConflict(desired, remote2, meta2);
            if((changed || conflict) && restartsLeft > 0)
              return attempt(restartsLeft - 1, false);
            if(conflict) return finishConflict(fingerprint);
            var second = computeWrites(desired, remote2, meta2);
            if(second.conflict) return finishConflict(fingerprint);
            if(!second.writes.length)
              return finishOk(fingerprint, desired, meta2, inputFp);
            return portalCommit(password, second.writes)
              .then(function(){
                return finishOk(fingerprint, desired, meta2, inputFp);
              }, function(err){
                var msg = err && err.message || "";
                /* شرط النسخة اترفض: المنشور اتحرك بين السرد
                   والكتابة، فالمصالحة تتعاد على الحديث بدل
                   ما الكتابة القديمة تعدي */
                if(restartsLeft > 0 &&
                   /^portal-commit-(400|409)$/.test(msg))
                  return attempt(restartsLeft - 1, false);
                throw err;
              });
          });
        }
        return portalListRemoteMasked(password).then(function(masked){
          if(state !== publishState) return lockedAbort();
          if(portalMaskedSame(remote, meta, masked)){
            /* حارس الأحدث زي المسار الكامل بالظبط: مستند
               اتنشر من جهاز تاني بعد ما النشر ده بدأ ما
               يتغطاش عليه حتى لو ثابت بين السردين */
            if(newerConflict(desired, remote, meta)){
              if(restartsLeft > 0)
                return attempt(restartsLeft - 1, false);
              return finishConflict(fingerprint);
            }
            return portalCommit(password, first.writes)
              .then(function(){
                return finishOk(fingerprint, desired, meta, inputFp);
              }, function(err){
                var msg = err && err.message || "";
                if(restartsLeft > 0 &&
                   /^portal-commit-(400|409)$/.test(msg))
                  return attempt(restartsLeft - 1, false);
                throw err;
              });
          }
          if(restartsLeft > 0) return attempt(restartsLeft - 1, false);
          return fullSecond();
        }, function(){
          if(state !== publishState) return lockedAbort();
          return fullSecond();
        });
      });
      }
    });
  }
  /* طلبات التجديد الأول وبعدها تغيير كلمة المرور (كل واحدة
     مخنوقة 30 ثانية وبسقف معالجة جوه معالجتها): طلب تجديد
     اتبعت بكلمة المرور الحالية ما يضيعش لو العميل غيّر
     كلمته قبل ما المزامنة تعالج الطلبين. النشر يستنى
     المعالجة مهلة قصيرة بس (طلب شرعي واحد بيخلص فيها
     وينعكس في نفس النشر)، وإغراق طلبات مزيفة ما يحجبش
     نشر كل العملاء: بعد المهلة النشر يكمل والمعالجة
     تكمل في الخلفية، ولو كلمة مرور اتغيرت بعد ما النشر
     بدأ، نشر صريح بيصالح (مستند القديمة يتمسح والجديد
     يتنشر)، ولو النشر ده لسه شغال بيتحط rerun */
  var attemptStarted = false;
  var processing = portalProcessRenewals(password)
    .then(function(){ return portalProcessPwChanges(password); })
    .then(function(pwChanged){
      if(pwChanged && attemptStarted && state === publishState)
        portalPublishExplicit();
    }, function(){});
  var graceTimer = null;
  var grace = new Promise(function(resolve){
    graceTimer = setTimeout(resolve, 2000);
  });
  return Promise.race([processing, grace]).then(function(){
    clearTimeout(graceTimer);
    attemptStarted = true;
    return attempt(3, true);
  })
    .catch(function(err){
    portalS.busy = false;
    /* طلب نشر جه أثناء محاولة فشلت ما يضيعش، والمزامنة
       موقوفة يدوياً مفيش poll يعيد الفحص أصلاً: إعادة
       محدودة (3 مرات بمهلة بتكبر) بدل ما عميل محذوف أو
       كلمة مرور قديمة تفضل منشورة على طول بعد عطل شبكة عابر،
       ومن غير حلقة إعادة فورية على شبكة واقعة. رفض
       الصلاحيات 401/403 ما يتعادش: إعادة بنفس الكلمة
       مش هتصلّح قواعد Firebase */
    var rerun = portalS.rerun;
    portalS.rerun = false;
    var msg = err && err.message || "";
    var authRefused = /-(401|403)$/.test(msg);
    if(state === publishState){
      portalS.lastFingerprint = "";
      portalS.lastInputFingerprint = "";
      portalS.lastCheckAt = 0;
      /* تهدئة نشر بتكبر مع تكرار الفشل (5، 10، 20، 40،
         وبحد أقصى 60 ثانية): الفحص الدوري يحترمها،
         والتعديل المحلي/الطلب الصريح بس بيصفّرها */
      portalS.publishFailCount++;
      portalS.publishBackoffUntil = Date.now() + Math.min(60000,
        5000 * Math.pow(2, portalS.publishFailCount - 1));
      portalS.statusText = authRefused
        ? "المتابعة واقفة: حدّث قواعد Firebase"
        : "المتابعة واقفة، شوف النت";
    }
    var noPoll = typeof syncEnabled !== "function" ||
      !syncEnabled();
    if(state === publishState && !authRefused &&
       (rerun || noPoll) && portalS.failRetries < 3){
      portalS.failRetries++;
      var retryDelay = 5000 * portalS.failRetries;
      portalS.retryTimer = setTimeout(function(){
        portalS.retryTimer = null;
        if(state === publishState && password)
          portalPublish(password, true, freshSync, true)
            .catch(function(){});
      }, retryDelay);
    }else if(state && state !== publishState && rerun){
      /* طلب نشر الحالة المستوردة جه أثناء فشل نشر القديمة:
         يتنفذ بكلمتها وبحماياتها، مش يضيع مع الفشل */
      var currentPassword = state.settings &&
        state.settings.syncPassword;
      if(currentPassword)
        portalPublish(currentPassword, true, false)
          .catch(function(){});
    }
    throw err;
  });
}

/* ---------- طلبات تغيير كلمة المرور من العميل ---------- */
/* العميل بيغيّر كلمة مروره من KYVARA Plus: بيتبعت طلب
   في مجموعة pwchanges فيه الرقم الدولي وكلمة المرور الجديدة
   مشفرة AES-GCM بمفتاح PBKDF2 من الرقم + كلمة المرور
   الحالية، فاللي ما يعرفش الحالية ما يقدرش يغيّرها،
   والسيرفر ما يشوفش الجديدة. هنا بنسرد الطلبات ونفك كل
   طلب بكلمة مرور صاحبه الحالي، والتغيير بيتحفظ محلياً
   فالمزامنة ترفعه ويظهر عند أحمد وفريقه، والنشر اللي بعد
   المعالجة بيقفل مستند كلمة المرور القديمة وينشر الجديد.
   مخنوقة: مرة كل 30 ثانية بالكتير، وbusy guard، وفشل
   السرد (قواعد لسه ما اتنشرتش مثلاً) بيعدي بهدوء. */
function portalB64Decode(text){
  var bin = atob(text), bytes = new Uint8Array(bin.length);
  for(var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
function portalDecryptTry(prefix, phone, currentPassword, iv, data){
  var ivBytes, dataBytes;
  try{
    ivBytes = portalB64Decode(iv);
    dataBytes = portalB64Decode(data);
  }catch(e){ return Promise.resolve(null); }
  if(ivBytes.length < 8 || ivBytes.length > 32 ||
     dataBytes.length < 17) return Promise.resolve(null);
  try{
    return crypto.subtle.importKey("raw",
      new TextEncoder().encode(prefix + "|" + phone +
        "|" + currentPassword),
      "PBKDF2", false, ["deriveKey"]).then(function(base){
      return crypto.subtle.deriveKey({ name:"PBKDF2",
        salt:new TextEncoder().encode(prefix),
        iterations:310000, hash:"SHA-256" }, base,
        { name:"AES-GCM", length:256 }, false, ["decrypt"]);
    }).then(function(key){
      return crypto.subtle.decrypt(
        { name:"AES-GCM", iv:ivBytes }, key, dataBytes);
    }).then(function(buf){
      /* الفك نجح = كلمة المرور الحالية مطابقة لصاحب الطلب،
         حتى لو النص اللي جواه تالف */
      try{
        return { payload:JSON.parse(new TextDecoder().decode(buf)) };
      }catch(e){ return { payload:null }; }
    }, function(){ return null; });
  }catch(e){ return Promise.resolve(null); }
}
function portalPwChangeTry(phone, currentPassword, iv, data){
  return portalDecryptTry("socialdeals-pwchange-v1", phone,
    currentPassword, iv, data);
}
/* ---------- احتفاظ مؤقت وساعة جهاز العميل ---------- */
/* طلب ما اتعالجش لسبب عند أحمد (رقم اتعدل، سعر اتصفر،
   تصادم رقم+باسورد) ما يتمسحش فوراً: يفضل 7 أيام يمكن
   السبب يتصلح فيبان/يتطبق، وبعدها يتمسح. بداية الاحتفاظ
   من createdAt لو موثوق، وإلا من أول مرة شفناه (محفوظة
   محلياً) فطلب بتاريخ مستقبلي ما يعيشش للأبد */
var PORTAL_KEEP_MS = 7 * 24 * 3600 * 1000;
var PORTAL_CLOCK_MARGIN_MS = 5 * 60 * 1000;
function portalNowTrusted(){
  return typeof syncNowMs === "function" ? syncNowMs() : Date.now();
}
function portalTrustedTs(ts){
  ts = num(ts);
  if(!(ts > 0)) return 0;
  /* ساعة مصححة من الخادم: ساعة جهاز مقدّمة بسنة ما تمسحش
     طلبات محفوظة فوراً كأنها عدّى عليها أسبوع */
  if(ts > portalNowTrusted() + PORTAL_CLOCK_MARGIN_MS) return 0;
  return ts;
}
function portalKeptSeenStored(){
  if(!state) return {};
  if(!state._sync || typeof state._sync !== "object" ||
     Array.isArray(state._sync)) state._sync = {};
  if(!state._sync.portalKeptSeen ||
     typeof state._sync.portalKeptSeen !== "object" ||
     Array.isArray(state._sync.portalKeptSeen))
    state._sync.portalKeptSeen = {};
  return state._sync.portalKeptSeen;
}
function portalKeepPersist(){
  portalS.docIdsDirty = true;
  portalPersistLocalMeta();
}
function portalKeepExpired(kind, id, createdAt, serverAt){
  var trusted = portalTrustedTs(createdAt);
  var map = portalKeptSeenStored(), key = kind + ":" + id;
  /* وقت إنشاء المستند على السيرفر (createTime) هو المرجع
     لو موجود: ساعة عميل متأخرة بتخلي تاريخ طلب جديد
     قديماً قوي، فتصفير سعر مؤقت كان بيمسح طلباً مدفوعاً
     فوراً كأنه عدى عليه أسبوع، وطلب قديم فعلاً على
     السيرفر بينتهي بعد أسبوعه زي ما هو. من غير وقت
     سيرفر، أول مرة شفنا الطلب هي المرجع لنفس السبب */
  var serverTrusted = portalTrustedTs(serverAt);
  if(serverTrusted){
    if(portalNowTrusted() - serverTrusted >= PORTAL_KEEP_MS){
      if(map[key]){ delete map[key]; portalKeepPersist(); }
      return true;
    }
    return false;
  }
  if(!map[key]){
    map[key] = portalNowTrusted();
    var keys = Object.keys(map);
    if(keys.length > 500){
      keys.sort(function(a, b){ return num(map[a]) - num(map[b]); });
      keys.slice(0, keys.length - 500).forEach(function(k){
        delete map[k]; });
    }
    portalKeepPersist();
  }
  var start = Math.max(trusted,
    num(map[key]) || portalNowTrusted());
  if(portalNowTrusted() - start >= PORTAL_KEEP_MS){
    if(map[key]){ delete map[key]; portalKeepPersist(); }
    return true;
  }
  return false;
}
function portalKeepForget(kind, id){
  if(!state) return;
  var map = portalKeptSeenStored(), key = kind + ":" + id;
  if(map[key]){ delete map[key]; portalKeepPersist(); }
}
/* مرشحو نفس الرقم اللي بيشاركوا عميلاً كلمة مروره المطبّعة:
   أكتر من واحد يعني الطلب المشفر بيها ما يتعرفش صاحبه،
   فما يتطبقش على أول واحد ولا يتمسح، يفضل لحد ما التصادم
   يتحل أو مهلة الاحتفاظ تخلص */
function portalPasswordSharers(candidates, cust){
  var pw = portalNormalizePassword(cust.portalPassword);
  return candidates.filter(function(c){
    return portalNormalizePassword(c.portalPassword) === pw;
  });
}
/* تشغيل متوازٍ محدود (4 زي معرفات المستندات): فك طلبات
   كتير ما يبقاش PBKDF2 متسلسلاً طويلاً، والسقف في كل
   معالجة بيحدد إجمالي الشغل في الجولة أصلاً */
function portalRunPool(items, worker){
  var idx = 0, firstError = null;
  function next(){
    if(idx >= items.length) return Promise.resolve();
    var item = items[idx++];
    return Promise.resolve().then(function(){
      return worker(item);
    }).then(next, function(err){
      if(!firstError) firstError = err;
      return next();
    });
  }
  var lanes = [];
  for(var i = 0; i < Math.min(4, items.length); i++)
    lanes.push(next());
  return Promise.all(lanes).then(function(){
    if(firstError) throw firstError;
  });
}
/* الرقم السابق مرشح فك لطلبات التجديد المدفوعة وطلبات
   تغيير كلمة المرور معاً (7 أيام): طلب اتبعت بالرقم القديم
   وبعده أحمد غيّر الرقم يتفك بالرقم السابق ويتطبق أو
   يترفض بإشعار، ما يضيعش بصمت */
/* خريطة الرقم للعميل بتتبني مع كل فحص خمول (كل 2.5 ثانية)
   مرتين، والعملاء ما اتغيروش بين فحصين: تتخزن على نسخة
   البيانات، وأي حفظ/تطبيع يبطلها */
var _byPhoneCache = { ver:-1, plain:null, prev:null };
function portalCandidatesByPhone(customers, includePrevPhone){
  var ver = (typeof dataVersion !== "undefined") ? dataVersion : 0;
  if(customers === (state && state.customers) &&
     _byPhoneCache.ver === ver){
    var hitMap = includePrevPhone ? _byPhoneCache.prev
      : _byPhoneCache.plain;
    if(hitMap) return hitMap;
  }
  var byPhone = Object.create(null);
  (customers || []).forEach(function(c){
    if(!portalPasswordValid(c.portalPassword)) return;
    var phone = normalizePhone(c.phone);
    if(phone) (byPhone[phone] = byPhone[phone] || []).push(c);
    var prevPhone = includePrevPhone ? portalPrevPhoneOf(c) : "";
    if(prevPhone && prevPhone !== phone)
      (byPhone[prevPhone] = byPhone[prevPhone] || []).push(c);
  });
  if(customers === (state && state.customers)){
    if(_byPhoneCache.ver !== ver)
      _byPhoneCache = { ver:ver, plain:null, prev:null };
    if(includePrevPhone) _byPhoneCache.prev = byPhone;
    else _byPhoneCache.plain = byPhone;
  }
  return byPhone;
}

/* كاش فشل فك طلبات تغيير كلمة المرور في الذاكرة زي
   التجديدات: طلب مزيف ما يستهلكش سقف PBKDF2 كل جولة
   ويحجب اللي وراه، وبصمة كلمات المرشحين بتتغير لو كلمة
   اتغيرت فالمتسلسل يتعاد فكه */
var portalPwChangeCache = Object.create(null);
function portalProcessPwChanges(password){
  if(!state || !password) return Promise.resolve(false);
  if(!portalEnabled()) return Promise.resolve(false);
  if(portalS.pwChangeBusy) return Promise.resolve(false);
  /* الفحص كل 2.5 ثانية والتطبيق مفتوح (قرار أحمد): الخنق
     على قد الفحص بس، والفشل وحده بيأجل 30 ثانية تحت */
  var pwGap = Date.now() - portalS.lastPwChangeAt;
  if(pwGap < 2500 && pwGap > -30000)
    return Promise.resolve(false);
  portalS.pwChangeBusy = true;
  portalS.lastPwChangeAt = Date.now();
  var processState = state, changed = false, backlog = false;
  /* مسح مستندات الطلبات يستنى نجاح الحفظ المحلي: مسحها
     قبل الحفظ وفشل الحفظ كان بيضيّع طلب العميل نهائياً.
     والتغييرات المتطبقة بتتسجل عشان تترجع لو الحفظ فشل */
  var pendingDeletes = [], appliedChanges = [],
    noticesBefore = Array.isArray(processState.pwNoticeLog)
      ? processState.pwNoticeLog.slice() : null;
  /* سقف محاولات فك في الجولة: PBKDF2 متسلسل لكل طلب مزيف
     كان بيحجب النشر والمزامنة. اللي يزيد يفضل للجولة الجاية
     (المهلة بتتقصر تحت) بدل ما يتحذف أو يعلّق التطبيق */
  var budget = { left:12 };
  var byPhone = portalCandidatesByPhone(processState.customers, true);
  function deleteRequest(id){
    portalKeepForget("p", id);
    try{
      return syncApi(password, "/pwchanges/" + encodeURIComponent(id),
        { method:"DELETE" }).then(function(r){
          if(r && r.ok === false) throw new Error("delete-failed");
        }, function(){});
    }catch(e){ return Promise.resolve(); }
  }
  function deleteAll(items){
    items.forEach(function(item){ pendingDeletes.push(item); });
    return Promise.resolve();
  }
  function flushDeletes(){
    var items = pendingDeletes; pendingDeletes = [];
    return Promise.all(items.map(function(item){
      return deleteRequest(item.id);
    }));
  }
  function rollbackApplied(){
    appliedChanges.forEach(function(ch){
      if(ch.cust.portalPassword === ch.next){
        ch.cust.portalPassword = ch.prevPw;
        ch.cust.portalPasswordU = ch.prevU;
        if(ch.prevCode !== undefined)
          ch.cust.portalCode = ch.prevCode;
        if(ch.prevLegacy !== undefined)
          ch.cust.portalLegacyCode = ch.prevLegacy;
        if(ch.prevMigrated !== undefined)
          ch.cust.portalCodeMigratedAt = ch.prevMigrated;
        if(ch.prevPrevPw !== undefined)
          ch.cust.portalPrevPassword = ch.prevPrevPw;
        else delete ch.cust.portalPrevPassword;
        if(ch.prevPrevUntil !== undefined)
          ch.cust.portalPrevPasswordUntil = ch.prevPrevUntil;
        else delete ch.cust.portalPrevPasswordUntil;
      }
    });
    if(noticesBefore)
      processState.pwNoticeLog = noticesBefore;
    else delete processState.pwNoticeLog;
  }
  function parseDoc(doc){
    var parts = String(doc && doc.name || "").split("/");
    var id = parts[parts.length - 1];
    if(!id) return null;
    var f = (doc && doc.fields) || {};
    var phone = portalFsDecode(f.phone);
    var iv = portalFsDecode(f.iv);
    var data = portalFsDecode(f.data);
    if(typeof phone !== "string" || !/^\d{8,15}$/.test(phone) ||
       typeof iv !== "string" || typeof data !== "string" ||
       iv.length > 64 || data.length > 4096)
      return { id:id, malformed:true };
    var rawCreatedAt = num(portalFsDecode(f.createdAt));
    return { id:id, phone:phone, iv:iv, data:data,
      rawCreatedAt:rawCreatedAt,
      /* وقت إنشاء المستند على السيرفر، مرجع الاحتفاظ
         وختم التغيير لو createdAt ناقص/مستقبلي */
      serverAt:doc && doc.createTime
        ? Date.parse(doc.createTime) : 0,
      /* تاريخ مستقبلي من ساعة عميل غلط ما يكسبش ترتيب
         «الأحدث»: غير الموثوق ترتيبه صفر، والاحتفاظ بيتحسب
         من أول رؤية مش من تاريخه */
      createdAt:portalTrustedTs(rawCreatedAt) };
  }
  /* فك طلب واحد بكلمات مرشحي رقمه الحالية الأول وبعدها
     السابقة (مطبعة زي دخول العميل، وكل كلمة مميزة مرة
     واحدة). النجاح بالحالية بيرجع صاحبه وكلمته الجديدة
     من غير ما يتطبق حاجة لسه. النجاح بالسابقة بس معناه
     الباسورد اتغيرت بعد ما الطلب اتبعت (أحمد غيّرها
     يدوياً): الطلب يترفض بإشعار pwno وباسورد أحمد تفضل
     زي ما هي، بدل ما يتمسح بصمت والعميل مستني الموافقة.
     الفشل بيرجع null. تصادم نفس الرقم+نفس الكلمة:
     ambiguous ويحتفظ بالطلب. نفاد سقف الجولة: deferred
     ويكمل الجاية */
  function tryDecrypt(item){
    var candidates = byPhone[item.phone] || [];
    item.noCandidate = !candidates.length;
    var key = item.phone + "\n" + item.iv + "\n" + item.data;
    var cached = portalPwChangeCache[item.id];
    if(cached && cached.key === key && candidates.length &&
       cached.failKey === portalRenewalFailKey(candidates)){
      if(cached.ambiguous) item.ambiguous = true;
      return Promise.resolve(null);
    }
    var attempts = [];
    candidates.forEach(function(c){
      attempts.push({ cust:c, viaPrev:false,
        password:portalNormalizePassword(c.portalPassword) });
    });
    candidates.forEach(function(c){
      var prevPw = portalPrevPasswordOf(c);
      if(prevPw) attempts.push({ cust:c, viaPrev:true,
        password:prevPw });
    });
    var idx = 0, tried = Object.create(null);
    function tryNext(){
      while(idx < attempts.length &&
            tried[attempts[idx].password]) idx++;
      if(idx >= attempts.length){
        if(candidates.length)
          portalPwChangeCache[item.id] = { key:key,
            failKey:portalRenewalFailKey(candidates) };
        return Promise.resolve(null);
      }
      if(budget.left <= 0){
        item.deferred = true;
        return Promise.resolve(null);
      }
      budget.left--;
      var attempt = attempts[idx++];
      var c = attempt.cust;
      var current = portalNormalizePassword(c.portalPassword);
      tried[attempt.password] = true;
      return portalPwChangeTry(item.phone, attempt.password,
        item.iv, item.data).then(function(res){
        if(!res) return tryNext();
        if(attempts.filter(function(x){
             return x.password === attempt.password &&
               x.cust !== c;
           }).length){
          item.ambiguous = true;
          portalPwChangeCache[item.id] = { key:key, ambiguous:true,
            failKey:portalRenewalFailKey(candidates) };
          return null;
        }
        delete portalPwChangeCache[item.id];
        var next = portalNormalizePassword(
          res.payload && res.payload.newPassword);
        if(attempt.viaPrev || !portalPasswordValid(next) ||
           next === current){
          item.invalid = true;
          item.invalidCust = c;
          return null;
        }
        return { item:item, cust:c, current:current, next:next };
      });
    }
    return tryNext();
  }
  /* رسالة للعميل بتتنشر مع بياناته وتظهر مرة واحدة عنده:
     «تم تغيير الباسورد» لو اتطبق، ورفض واضح لو ما اتنفذش
     (تصادم رقم+باسورد، أو الباسورد اتغير من أحمد فالطلب
     ما عادش بيفك) بدل الصمت و«في انتظار الموافقة» للأبد.
     الرفض غير الموثّق (طلب ما فكش أصلاً) سقفه رسالة
     واحدة للعميل في الساعة، فطلبات مزيفة ما تغرقش سجله */
  function recordPwNotice(cust, reqId, status, unauthenticated,
      reqAt){
    if(!cust || !reqId) return;
    if(!Array.isArray(processState.pwNoticeLog))
      processState.pwNoticeLog = [];
    var noticeId = (status === "pwno" ? "pwno-" : "pw-") + reqId;
    var now = typeof syncNowMs === "function"
      ? syncNowMs() : Date.now();
    /* ساعة متأخرة ما تخليش القرار قبل الطلب عند العميل */
    if(num(reqAt) >= now) now = num(reqAt) + 1;
    var exists = processState.pwNoticeLog.some(function(r){
      if(!r) return false;
      if(r.id === noticeId) return true;
      return unauthenticated && status === "pwno" &&
        r.customerId === cust.id && r.status === "pwno" &&
        num(r.decidedAt) > now - 3600 * 1000 &&
        num(r.decidedAt) <= now + 5 * 60 * 1000;
    });
    if(exists) return;
    processState.pwNoticeLog.push({ id:noticeId,
      customerId:cust.id, status:status, decidedAt:now,
      requestedAt:num(reqAt) || 0 });
    changed = true;
  }
  /* طلبات ما فكتش وخلاص هتتمسح: لو رقمها له عميل واحد
     بس فده صاحبها (الباسورد اتغير من أحمد بعد ما بعت)،
     توصله رسالة الرفض. أكتر من مرشح: الصاحب مش معروف
     فما نبعتش لحد غلط */
  function notifyUndecrypted(items){
    /* طلب ما فكش صاحبه مش معروف يقيناً: مرشحان بنفس الرقم
       ما نعرفش مين، ومرشح واحد ممكن يكون الباقي بعد حذف
       صاحب الطلب فالرفض كان بيروح لعميل تاني ويمسح معلّقه.
       ما نبعتش رفض غير موثّق لحد؛ جهاز العميل نفسه بينضّف
       المعلّق البائت لما يدخل بباسورد غير اللي طلب منه
       (pendingPasswordEntry.from في البوابة) */
    return items;
  }
  /* جولة: نفك كل الطلبات الأول قبل ما نطبق أي تغيير، فطلبين
     اتبعتوا قبل المزامنة واتشفروا بنفس الكلمة الحالية ما
     يضيعش آخرهم: الأحدث بس بيتطبق والباقي يتمسح. اللي ما
     فكش يتعاد بعد جولة طبقت تغيير (تسلسل)، ولو مفيش تقدم
     يتمسح كطلب قديم/مكرر مع رسالة رفض لصاحبه. المحتفظ
     بيه (تصادم/مؤجل) ما بينتهيش بعد أسبوع: يفضل لحد ما
     يتطبق أو العميل يبعت طلباً جديداً، واللي ما فكش وجنبه
     محتفظ بيه يفضل معاه (ممكن يكون متسلسل عليه) */
  function round(items){
    if(state !== processState || !items.length)
      return Promise.resolve();
    var successes = [], remaining = [], dead = [], kept = [];
    return portalRunPool(items, function(item){
        if(state !== processState) return null;
        return tryDecrypt(item).then(function(hit){
          /* مفيش مرشح دلوقتي (العميل اتحذف أو رقمه اتعدل
             بعد ما بعت): احتفاظ 7 أيام زي التجديدات بدل
             مسح فوري، وباين في «التجديدات» برقمه لحد ما
             السبب يتصلح فيتطبق أو أحمد يرفضه، وبعد المهلة
             يتمسح. رجوع المرشح بيشيل اللقطة */
          var keepNoCand = !hit && item.noCandidate &&
            !portalKeepExpired("p", item.id,
              item.rawCreatedAt, item.serverAt);
          if(!Array.isArray(processState.orphanRenewals))
            processState.orphanRenewals = [];
          var pwOrphanId = "pwchange-" + item.id;
          if(keepNoCand){
            if(!processState.orphanRenewals.some(function(e){
                 return e && e.id === pwOrphanId; })){
              processState.orphanRenewals.push({
                id:pwOrphanId, pwChangeId:item.id,
                customerId:"", sid:"",
                name:"طلب تغيير باسورد — صاحب الرقم مش معروف",
                phone:item.phone, password:"",
                platform:"", plan:"", months:0, price:0,
                fullPrice:0,
                at:portalTrustedTs(item.serverAt) ||
                  portalTrustedTs(item.createdAt) ||
                  portalNowTrusted(),
                payMethod:"", payerPhone:"", payTo:"",
                invalid:"العميل اتحذف", undecryptable:true });
              changed = true;
            }
          } else if(processState.orphanRenewals.some(
              function(e){ return e && e.id === pwOrphanId; })){
            processState.orphanRenewals =
              processState.orphanRenewals.filter(function(e){
                return !e || e.id !== pwOrphanId; });
            changed = true;
          }
          if(hit) successes.push(hit);
          else if(item.invalid) dead.push(item);
          else if(keepNoCand) kept.push(item);
          else if(item.noCandidate) dead.push(item);
          else if(item.ambiguous || item.deferred) kept.push(item);
          else remaining.push(item);
        });
    }).then(function(){
      if(state !== processState) return null;
      if(kept.some(function(i){ return i.deferred; }))
        backlog = true;
      dead.forEach(function(item){
        if(item.invalid && item.invalidCust)
          recordPwNotice(item.invalidCust, item.id, "pwno", false,
            item.createdAt || item.rawCreatedAt);
      });
      return deleteAll(dead).then(function(){
        if(state !== processState) return null;
        if(!successes.length){
          if(!kept.length){
            notifyUndecrypted(remaining);
            return deleteAll(remaining);
          }
          if(remaining.length) backlog = true;
          return null;
        }
        var groups = [];
        successes.forEach(function(hit){
          var group = groups.filter(function(g){
            return g.cust === hit.cust && g.current === hit.current;
          })[0];
          if(!group){
            group = { cust:hit.cust, current:hit.current, hits:[] };
            groups.push(group);
          }
          group.hits.push(hit);
        });
        var applied = false, handled = [];
        groups.forEach(function(group){
          function reqAt(item){
            return item.createdAt ||
              portalTrustedTs(item.serverAt);
          }
          var latest = group.hits.slice().sort(function(a, b){
            if(reqAt(a.item) !== reqAt(b.item))
              return reqAt(a.item) - reqAt(b.item);
            return a.item.id < b.item.id ? -1 : 1;
          })[group.hits.length - 1];
          group.hits.forEach(function(hit){ handled.push(hit.item); });
          /* نفس الرقم+نفس كلمة المرور الجديدة لعميل تاني:
             التغيير ما يتطبقش، والطلبات تتمسح والعميل
             توصله رسالة رفض واضحة بدل الانتظار للأبد */
          var collision = (processState.customers || [])
            .some(function(x){
              return x !== group.cust &&
                normalizePhone(x.phone) ===
                  normalizePhone(group.cust.phone) &&
                portalNormalizePassword(x.portalPassword) ===
                  latest.next;
            });
          /* أحمد غيّر الباسورد يدوياً أثناء فك الطلب: تعديله
             الأحدث يفضل والطلب يترفض، ما يتكتبش فوقه بصمت */
          var staleCurrent =
            portalNormalizePassword(group.cust.portalPassword) !==
              group.current;
          if(collision || staleCurrent)
            recordPwNotice(group.cust, latest.item.id, "pwno", false,
              latest.item.createdAt || latest.item.rawCreatedAt);
          if(!collision && !staleCurrent){
            appliedChanges.push({ cust:group.cust,
              next:latest.next, prevPw:group.cust.portalPassword,
              prevU:group.cust.portalPasswordU,
              prevCode:group.cust.portalCode,
              prevLegacy:group.cust.portalLegacyCode,
              prevMigrated:group.cust.portalCodeMigratedAt,
              prevPrevPw:group.cust.portalPrevPassword,
              prevPrevUntil:group.cust.portalPrevPasswordUntil });
            portalRememberPrevPassword(group.cust,
              group.current, latest.next);
            group.cust.portalPassword = latest.next;
            /* ختم تغيير الباسورد وقت طلب العميل الموثوق،
               مش وقت معالجته هنا: طلبان اتبعتوا بترتيب
               والأقدم اتعالج متأخر على جهاز تاني، ختم
               المعالجة كان بيخليه يكسب الأحدث في الدمج
               ويرجّع باسورد العميل سابها. createdAt
               المستقبلي/الناقص مرجعه وقت إنشاء المستند
               على السيرفر، ولو الاتنين غابوا وقت المعالجة
               آخر حل. الختم ما يعديش دلوقتي بهامش ساعة
               العميل. تغيير أحمد اليدوي ختمه دلوقتي زي
               ما هو، فترتيب الدمج بيبقى بوقت التغيير
               الحقيقي من الطرفين */
            var pwNow = typeof syncNowMs === "function"
              ? syncNowMs() : Date.now();
            var pwServerAt = portalTrustedTs(latest.item.serverAt);
            var pwClientAt = portalTrustedTs(latest.item.createdAt);
            /* ساعة عميل متأخرة بسنة: ختم السيرفر هو المرجع،
               وإلا التغيير يخسر في الدمج والقديمة ترجع */
            var pwReqAt = pwServerAt && (!pwClientAt ||
                Math.abs(pwClientAt - pwServerAt) >
                  PORTAL_CLOCK_MARGIN_MS)
              ? pwServerAt : (pwClientAt || pwServerAt);
            /* الختم ما يرجعش لورا أبداً: طلب وصل متأخر أو
               ساعة عميل متأخرة ختمه أصغر من ختم تغيير سابق
               كان بيخلي جهازاً قديماً يرجّع الباسورد اللي
               قبلها في الدمج. الجديد يكسب دايماً بختم بعد
               السابق بواحد على الأقل */
            var pwPrevU = num(appliedChanges[
              appliedChanges.length - 1].prevU);
            group.cust.portalPasswordU = Math.max(
              pwReqAt ? Math.min(pwReqAt, pwNow) : pwNow,
              pwPrevU ? pwPrevU + 1 : 0);
            recordPwNotice(group.cust, latest.item.id, "pw", false,
              latest.item.createdAt || latest.item.rawCreatedAt);
            delete group.cust.portalCode;
            delete group.cust.portalLegacyCode;
            delete group.cust.portalCodeMigratedAt;
            changed = true;
            applied = true;
          }
        });
        return deleteAll(handled).then(function(){
          if(state !== processState) return null;
          if(applied && remaining.length){
            if(budget.left > 0) return round(remaining);
            backlog = true;
            return null;
          }
          notifyUndecrypted(remaining);
          return deleteAll(remaining);
        });
      });
    });
  }
  /* سرد بترقيم صفحات زي التجديدات: أكتر من 100 طلب ما
     يختفيش ورا أول صفحة. توكين مكرر أو سقف صفحات: نعالج
     اللي اتجاب والباقي للجولة الجاية، بدل ما المعالجة كلها
     تقف على سرد ناقص */
  function listAll(token, pagesLeft, docs, seenTokens){
    var path = "/pwchanges?pageSize=100" +
      (token ? "&pageToken=" + encodeURIComponent(token) : "");
    return syncApi(password, path, { method:"GET" })
      .then(function(r){
        if(!r || !r.ok) throw new Error("pwchanges-list");
        docs = docs.concat(portalListDocs(r, "pwchanges-list"));
        var next = r.json && r.json.nextPageToken;
        if(!next) return docs;
        if(seenTokens[next] || pagesLeft <= 1){
          backlog = true;
          return docs;
        }
        seenTokens[next] = true;
        return listAll(next, pagesLeft - 1, docs, seenTokens);
      });
  }
  var listing;
  try{ listing = listAll("", 20, [], Object.create(null)); }
  catch(e){ listing = Promise.reject(e); }
  return listing.then(function(docs){
    docs = docs.slice().sort(function(a, b){
      var ta = portalTrustedTs(num(portalFsDecode(a && a.fields &&
        a.fields.createdAt)));
      var tb = portalTrustedTs(num(portalFsDecode(b && b.fields &&
        b.fields.createdAt)));
      if(ta !== tb) return ta - tb;
      return String(a && a.name || "") < String(b && b.name || "")
        ? -1 : 1;
    });
    var items = [], malformed = [];
    docs.forEach(function(doc){
      var item = parseDoc(doc);
      if(!item) return;
      if(item.malformed) malformed.push(item);
      else items.push(item);
    });
    if(state !== processState) return null;
    var seenIds = Object.create(null);
    items.forEach(function(item){ seenIds[item.id] = true; });
    Object.keys(portalPwChangeCache).forEach(function(id){
      if(!seenIds[id]) delete portalPwChangeCache[id];
    });
    /* مسح التالف بسقف كمان: إغراق مستندات تالفة ما يعملش
       آلاف طلبات مسح متوازية، والباقي للجولة الجاية */
    var malformedNow = malformed.slice(0, 50);
    if(malformed.length > malformedNow.length) backlog = true;
    return deleteAll(malformedNow).then(function(){
      return round(items);
    });
  }).then(function(){
    if(backlog) portalS.lastPwChangeAt = Date.now();
    if(state !== processState) return false;
    if(!changed) return flushDeletes().then(function(){
      return false;
    });
    /* تغيير فعلي: بصمة النشر تتصفر فالنشر الجاي يعيد
       المصالحة، والحفظ المحلي بيخلي المزامنة ترفع كلمة
       المرور الجديدة للفريق */
    portalS.lastFingerprint = "";
    portalS.lastCheckAt = 0;
    var saved = null;
    try{
      if(typeof persist === "function") saved = persist();
      else saved = Promise.reject(new Error("no-persist"));
    }catch(e){ saved = Promise.reject(e); }
    return Promise.resolve(saved)
      .then(function(){
        return flushDeletes();
      }, function(){
        /* الحفظ فشل: التغيير يترجع والمستندات تفضل على
           السيرفر للمحاولة الجاية بدل ما تضيع */
        rollbackApplied();
        portalS.lastPwChangeAt = Date.now() + 27500;
        if(typeof render === "function"){
          try{ render(); }catch(e){}
        }
        return false;
      })
      .then(function(ok){
        if(ok === false) return false;
        if(typeof render === "function"){
          try{ render(); }catch(e){}
        }
        return true;
      });
  }, function(){
    /* فشل شبكة/قواعد في السرد: نرجع بهدوء من غير ما
       نوقّع النشر أو المزامنة، والمحاولة الجاية بعد
       30 ثانية عشان الفشل ما يبقاش إغراق كل 2.5 ثانية */
    portalS.lastPwChangeAt = Date.now() + 27500;
    return changed;
  }).then(function(result){
    portalS.pwChangeBusy = false;
    return !!result;
  }, function(){
    portalS.pwChangeBusy = false;
    return changed;
  });
}

/* ---------- طلبات تجديد العميل ---------- */
/* العميل يختار مدة ويدفع بره التطبيق وبعدين يقول «تم الدفع»
   من KYVARA Plus: بيتبعت طلب في مجموعة renewals فيه
   الرقم الدولي ونص مشفر AES-GCM بمفتاح PBKDF2 من الرقم +
   كلمة مرور العميل الحالية، والنص {v,sid,months,price,ts}.
   هنا بنسرد ونفك بمرشحي نفس الرقم ونتحقق إن الاشتراك بتاع
   العميل وإن المدة متاحة فعلاً من باقات المنصة الحالية أو
   مدة الاشتراك الحالية. الصح يفضل في Firestore ويتعرض
   لأحمد من غير تجديد تلقائي أبداً، والتالف/المجهول/المكرر
   لنفس الاشتراك (الأقدم يكسب) يتمسح. المفكوك بيتحفظ في
   الذاكرة بمعرف المستند فما نعيدش PBKDF2 كل سرد، والسعر
   المعروض والمستخدم وقت التأكيد من بيانات أحمد الحالية
   مش من سعر الطلب. مخنوقة 2.5 ثانية وbusy guard وحماية
   تبديل حالة زي طلبات تغيير كلمة المرور بالظبط */
var portalRenewalsList = [];
var portalRenewalCache = Object.create(null);
var portalRenewalActing = Object.create(null);
/* تحذير الحساب الرئيسي اتعرض لطلب التجديد ده بصيغته
   الحالية: الضغطة الجاية تأكيد، وتغيّر الحالة يعيد التحذير */
var portalRenewalWarned = Object.create(null);
var portalRenewalWarnedAt = Object.create(null);
/* تحذيران ممكن يبقوا على نفس الطلب معاً (الانتهاء اتغير +
   حساب رئيسي موقوف/ممتلئ): كل واحد يتحفظ لوحده، وإلا
   الضغطة تبدّل بينهم للأبد والتأكيد ما يوصلش أبداً */
function portalRenewalWarnedHas(id, key){
  var seen = portalRenewalWarned[id];
  return !!(seen && typeof seen === "object" && seen[key]);
}
function portalRenewalWarnedAdd(id, key){
  if(!portalRenewalWarned[id] ||
     typeof portalRenewalWarned[id] !== "object")
    portalRenewalWarned[id] = Object.create(null);
  portalRenewalWarned[id][key] = true;
  portalRenewalWarnedAt[id] = Date.now();
}
function portalRenewalDoneStored(){
  if(!state) return {};
  if(!state._sync || typeof state._sync !== "object" ||
     Array.isArray(state._sync)) state._sync = {};
  if(!state._sync.renewalDone ||
     typeof state._sync.renewalDone !== "object" ||
     Array.isArray(state._sync.renewalDone))
    state._sync.renewalDone = {};
  return state._sync.renewalDone;
}
/* سجل قرارات التجديد المتزامن (state.renewalLog): سطر لكل
   طلب قرره أحمد، موافقة أو رفض، بلقطة بيانات الكارت وقت
   القرار. الموافقة بتتعرض في خانة «تم تجديدهم» تحت
   المعلّقة، والقرارين بيتنشروا للعميل رسالة مرة واحدة.
   المرفوض ما يدخلش خانة اللي اتجددوا أبداً */
function portalRenewalLogList(){
  if(!state) return [];
  if(!Array.isArray(state.renewalLog)) state.renewalLog = [];
  return state.renewalLog;
}
function portalRenewalDecided(id){
  return portalRenewalLogList().some(function(r){
    return r && r.id === id; });
}
function portalRecordRenewalDecision(entry, status, cust, sub,
    terms, newEnd){
  var platName = sub && typeof subPlatformName === "function"
    ? subPlatformName(sub)
    : (sub && sub.platformName) || entry.platform || "";
  var planName = sub && typeof subPlanName === "function"
    ? subPlanName(sub)
    : (sub && sub.planName) || entry.plan || "";
  var record = {
    id:entry.id, status:status,
    customerId:entry.customerId, sid:entry.sid,
    name:cust ? portalText(cust.name, 200)
      : portalText(entry.name || "", 200),
    phone:portalText((cust && cust.phone) || entry.phone || "", 32),
    password: cust && portalPasswordValid(cust.portalPassword)
      ? portalNormalizePassword(cust.portalPassword)
      : portalText(entry.password || "", 64),
    platform:portalText(platName, 100),
    plan:portalText(planName, 100),
    months:entry.months,
    price:terms ? terms.cash : entry.price,
    fullPrice:terms ? terms.price : (entry.fullPrice || 0),
    payMethod:entry.payMethod || "",
    payerPhone:entry.payerPhone || "",
    payTo:entry.payTo || "",
    requestedAt:entry.at || 0,
    /* ساعة جهاز متأخرة: القرار بعد الطلب أكيد، فختمه ما
       يبقاش قبل وقت الطلب وإلا علامة الطلب المعلّق عند
       العميل ما تتمسحش بالقرار */
    decidedAt:Math.max(typeof syncNowMs === "function"
      ? syncNowMs() : Date.now(),
      num(entry.at) ? num(entry.at) + 1 : 0),
    newEnd:status === "approved" ? String(newEnd || "") : ""
  };
  var log = portalRenewalLogList();
  /* موافقة موجودة أصلاً لنفس الطلب (جهاز تاني نفّذها):
     رفض متأخر ما يكتبش فوقها، فالمعروض يفضل اللي
     اتنفذ فعلاً */
  var existingApproved = log.filter(function(r){
    return r && r.id === entry.id && r.status === "approved";
  })[0];
  if(existingApproved && status !== "approved")
    return existingApproved;
  for(var i = log.length - 1; i >= 0; i--)
    if(log[i] && log[i].id === entry.id) log.splice(i, 1);
  log.push(record);
  return record;
}
function portalRenewalDelete(password, id){
  try{
    return syncApi(password, "/renewals/" + encodeURIComponent(id),
      { method:"DELETE" }).then(function(r){ return !!(r && r.ok); },
        function(){ return false; });
  }catch(e){ return Promise.resolve(false); }
}
function portalRenewalPayloadOk(payload){
  return !!payload && payload.v === 1 &&
    /* sid رقمي أو أطول من 100 من مستند منشور قديم: العميل
       الحالي بيقبله وبيدفع ويبعته، فرفضه هنا كان بيمسح
       طلباً مدفوعاً بصمت. يتقبل لحد 500 ويتطابق كنص */
    (typeof payload.sid === "string" ||
     (typeof payload.sid === "number" && isFinite(payload.sid))) &&
    String(payload.sid).length >= 1 &&
    String(payload.sid).length <= 500 &&
    typeof payload.months === "number" &&
    Math.round(payload.months) === payload.months &&
    payload.months >= 1 && payload.months <= 1200 &&
    typeof payload.price === "number" && isFinite(payload.price) &&
    payload.price >= 0 && payload.price <= 1e15 &&
    /* السعر الكامل اختياري (طلب قديم من غيره): النقدي في
       price بعد خصم الرصيد، والكامل بيحدد الباقة المختارة
       لو نقدي باقات بنفس المدة اتساوى بعد الخصم */
    (payload.fullPrice == null ||
     (typeof payload.fullPrice === "number" &&
      isFinite(payload.fullPrice) && payload.fullPrice > 0 &&
      payload.fullPrice <= 1e15)) &&
    typeof payload.ts === "number" && isFinite(payload.ts) &&
    payload.ts >= 0 &&
    /* تاريخ الانتهاء وقت الطلب اختياري: الطلب القديم من
       غيره يعدي، والموجود لازم يبقى تاريخاً بصيغة النشر */
    (payload.end == null || payload.end === "" ||
     (typeof payload.end === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(payload.end)));
}
function portalRenewalFailKey(candidates){
  var text = candidates.map(function(c){
    return portalNormalizePassword(c.portalPassword) + "\u0000" +
      portalPrevPasswordOf(c); }).join("\n");
  var h = 5381;
  for(var i = 0; i < text.length; i++)
    h = ((h << 5) - h + text.charCodeAt(i)) | 0;
  return candidates.length + ":" + (h >>> 0).toString(16) +
    ":" + text.length;
}
function portalProcessRenewals(password){
  if(!state || !password) return Promise.resolve(false);
  if(!portalEnabled()) return Promise.resolve(false);
  if(portalS.renewalBusy) return Promise.resolve(false);
  var renewGap = Date.now() - portalS.lastRenewalAt;
  if(renewGap < 2500 && renewGap > -30000)
    return Promise.resolve(false);
  portalS.renewalBusy = true;
  portalS.lastRenewalAt = Date.now();
  var processState = state, backlog = false, partialList = false;
  var seen = Object.create(null);
  /* سقف محاولات فك في الجولة زي تغيير كلمة المرور: طلبات
     مزيفة بـPBKDF2 متسلسل ما تحجبش النشر، واللي يزيد يفضل
     معروضاً لو كان معروضاً ويكمل الجولة الجاية */
  var budget = { left:12 };
  var malformedDeletes = 0;
  var byPhone = portalCandidatesByPhone(processState.customers, true);
  function deleteRequest(id){
    portalKeepForget("r", id);
    return portalRenewalDelete(password, id)
      .then(function(){ return null; });
  }
  /* احتفاظ مؤقت 7 أيام بدل المسح الفوري: حالة أحمد اتغيرت
     بعد ما العميل دفع (رقم اتعدل، سعر اتصفر، تصادم) فالطلب
     المدفوع ما يموتش بصمت، يمكن السبب يتصلح فيبان */
  function keepOrDelete(id, createdAt, serverAt){
    if(portalKeepExpired("r", id, createdAt, serverAt))
      return deleteRequest(id);
    return Promise.resolve(null);
  }
  /* ما فكش بكلمة أي مرشح حالي: ممكن يكون اتبعت قبل تغيير
     كلمة مرور لسه بيترتب، فالطلب الحديث (أقل من 7 أيام
     بتاريخ موثوق) يفضل مكانه من غير عرض، وبصمة الفشل
     المحفوظة بتمنع إعادة PBKDF2 كل سرد. تاريخ مستقبلي أو
     ناقص مع فك فاشل: ما فيش دليل إنه طلب حقيقي، فما
     يمددش الاحتفاظ للأبد ويتمسح. التالف فعلاً (فك وطلع
     بايظ) بيتمسح فوراً في مكانه تحت */
  function decryptFail(id, createdAt, candidates, key, serverAt,
      phone){
    portalRenewalCache[id] = { key:key,
      failKey:portalRenewalFailKey(candidates) };
    var trusted = portalTrustedTs(serverAt) ||
      portalTrustedTs(createdAt);
    if(trusted && portalNowTrusted() - trusted < PORTAL_KEEP_MS){
      /* مرشح واحد برقم الطلب وما فكش: يبان كارتاً غير صالح
         بزرار رفض بس بدل ما يختفي بصمت لحد ما مهلة
         الاحتفاظ تمسحه. بس نسبته للمرشح محتاجة دليل إن
         باسورده اتغير بعد الطلب وكان موجوداً قبله: الرقم
         ممكن يكون اتنقل لعميل تاني بعد ما صاحب الطلب
         غيّر رقمه، فنسبته له تخلي الرفض وإشعاره يروحوا
         لعميل غلط. من غير دليل يبان برقمه من غير عميل.
         أكتر من مرشح: صاحبه مش معروف فيفضل مخفياً */
      if(candidates.length === 1){
        var cand = candidates[0];
        var candCreated = Date.parse(cand.createdAt || "");
        var attributed = num(cand.portalPasswordU) > trusted &&
          !(candCreated > trusted);
        return Promise.resolve({ id:id, phone:phone || "",
          key:key, customerId:attributed ? cand.id : "",
          name:attributed ? "" : "صاحب الرقم مش معروف", sid:"",
          months:0, price:0, fullPrice:0,
          at:trusted, invalid:"undecryptable",
          undecryptable:true, requestedEnd:"",
          payMethod:"", payerPhone:"", payTo:"" });
      }
      return Promise.resolve(null);
    }
    return deleteRequest(id);
  }
  function validateEntry(id, phone, key, cust, payload, createdAt,
      serverAt){
    var sub = (processState.subscriptions || []).filter(function(x){
      return String(x.id) === String(payload.sid); })[0];
    var terms = sub && sub.customerId === cust.id &&
      String(sub.status || "") !== "cancelled"
      ? portalRenewalTermsFor(sub, payload.months, payload.price,
          payload.fullPrice)
      : null;
    /* طلب بقى غير صالح بعد ما العميل بعته ودفع (اشتراك
       اتحذف/اتلغى، باقة اتشالت): ما يختفيش بصمت، بيبان في
       «التجديدات» بسببه وأحمد يصلّح أو يرفض، ومهلة
       الاحتفاظ 7 أيام زي ما هي */
    if(!terms && portalKeepExpired("r", id,
        portalTrustedTs(createdAt) ? createdAt : payload.ts,
        serverAt))
      return deleteRequest(id);
    if(terms) portalKeepForget("r", id);
    var atServer = portalTrustedTs(serverAt);
    var atClient = portalTrustedTs(createdAt) ||
      portalTrustedTs(payload.ts);
    var at = atServer && (!atClient ||
        Math.abs(atClient - atServer) > PORTAL_CLOCK_MARGIN_MS)
      ? atServer : (atClient || portalNowTrusted());
    /* دفع منين ولأي رقم (طلب أحمد): تتطهر قبل العرض،
       والطلب القديم من غيرها يتعرض عادي من غير سطرها.
       التالف في المعلومة دي بس ما يوقعش الطلب كله. تجديد
       من غير دفع (الرصيد غطّى) بييجي من غيرها أصلاً */
    var payMethod = ["انستاباي", "تيلدا", "فوري", "محفظة"]
      .indexOf(payload.payMethod) >= 0 ? payload.payMethod : "";
    var payerPhone = typeof payload.payerPhone === "string"
      ? portalNormalizePayNumber(payload.payerPhone)
          .replace(/[^0-9]/g, "").slice(0, 15) : "";
    if(payerPhone.length < 8) payerPhone = "";
    /* لقطة اسم المنصة للعرض بس: من الاشتراك الحي لو موجود،
       وإلا من الطلب نفسه (البوابة بتبعته) أو من آخر مرة
       شفنا الاشتراك حياً في الجلسة دي. حذف الاشتراك بعد
       الطلب كان بيخلي كارت الرفض وإشعار العميل بلا منصة:
       «طلب التجديد اترفض — شهر» بدل «— Netflix — شهر» */
    var platSnap = sub && typeof subPlatformName === "function"
      ? subPlatformName(sub)
      : (sub && sub.platformName) ||
        (typeof payload.platform === "string"
          ? portalText(payload.platform, 100) : "") ||
        (portalRenewalCache[id] &&
         portalRenewalCache[id].platform) || "";
    if(platSnap && portalRenewalCache[id])
      portalRenewalCache[id].platform = platSnap;
    /* رقم الاستلام ممكن يبقى عنوان إنستاباي نصي، فحروفه
       و@ والنقطة والشرطة تفضل بدل ما تتمسح ويضيع العنوان */
    var payTo = typeof payload.payTo === "string"
      ? portalNormalizePayNumber(payload.payTo)
          .replace(/[^A-Za-z0-9@._+\-]/g, "").slice(0, 64) : "";
    if(!(/^[A-Za-z0-9._+\-]+@[A-Za-z0-9._\-]+$/.test(payTo) ||
         payTo.replace(/[^0-9]/g, "").length >= 8)) payTo = "";
    return Promise.resolve({ id:id, phone:phone, key:key,
      customerId:cust.id,
      sid:sub ? sub.id : String(payload.sid),
      months:payload.months,
      price:Math.round(payload.price * 100) / 100,
      fullPrice:terms ? terms.price : (payload.fullPrice || 0),
      at:at,
      invalid:terms ? "" :
        portalRenewalInvalidReason(cust, sub, terms),
      requestedEnd:typeof payload.end === "string" ? payload.end : "",
      platform:platSnap,
      payMethod:payMethod, payerPhone:payerPhone, payTo:payTo });
  }
  function handle(doc){
    var parts = String(doc && doc.name || "").split("/");
    var id = parts[parts.length - 1];
    if(!id) return Promise.resolve(null);
    seen[id] = true;
    if(state !== processState) return Promise.resolve(null);
    /* طلب اتأكد واتجدد قبل كدا ومسحه فشل وقتها: يتحاول مسحه
       تاني وما يتعرضش ولا يتجدد مرتين */
    if(portalRenewalDoneStored()[id] || portalRenewalDecided(id))
      return deleteRequest(id);
    var f = (doc && doc.fields) || {};
    var phone = portalFsDecode(f.phone);
    var iv = portalFsDecode(f.iv);
    var data = portalFsDecode(f.data);
    var createdAt = num(portalFsDecode(f.createdAt));
    /* وقت إنشاء المستند على السيرفر، مرجع الاحتفاظ
       بدل ساعة العميل */
    var serverAt = doc && doc.createTime
      ? Date.parse(doc.createTime) : 0;
    if(typeof phone !== "string" || !/^\d{8,15}$/.test(phone) ||
       typeof iv !== "string" || typeof data !== "string" ||
       iv.length > 64 || data.length > 4096){
      if(malformedDeletes >= 50){
        backlog = true;
        return Promise.resolve({ deferredId:id });
      }
      malformedDeletes++;
      return deleteRequest(id);
    }
    var candidates = byPhone[phone] || [];
    /* مفيش مرشح دلوقتي (العميل اتحذف أو رقمه اتعدل بعد
       الدفع): الطلب المدفوع يبان في «التجديدات» برقمه
       وزرار الرفض بس بدل ما يفضل مخفي 7 أيام ويتمسح
       بصمت، ولو السبب اتصلح (الرقم رجع) السرد الجاي
       يفكه ويعرضه عادي. مهلة الاحتفاظ 7 أيام زي ما هي */
    if(!candidates.length){
      if(portalKeepExpired("r", id, createdAt, serverAt))
        return deleteRequest(id);
      var unknownAt = portalTrustedTs(serverAt) ||
        portalTrustedTs(createdAt) || portalNowTrusted();
      return Promise.resolve({ id:id, phone:phone,
        key:phone + "\n" + iv + "\n" + data,
        customerId:"", name:"صاحب الرقم مش معروف", sid:"",
        months:0, price:0, fullPrice:0, at:unknownAt,
        invalid:"العميل اتحذف", undecryptable:true,
        requestedEnd:"", platform:"",
        payMethod:"", payerPhone:"", payTo:"" });
    }
    var key = phone + "\n" + iv + "\n" + data;
    var cached = portalRenewalCache[id];
    if(cached && cached.key === key){
      if(cached.invalid) return deleteRequest(id);
      if(cached.ambiguous &&
         cached.failKey === portalRenewalFailKey(candidates))
        return keepOrDelete(id, createdAt, serverAt);
      if(cached.failKey &&
         cached.failKey === portalRenewalFailKey(candidates))
        return decryptFail(id, createdAt, candidates, key, serverAt,
          phone);
      if(cached.payload){
        var owner = (processState.customers || []).filter(function(c){
          return c.id === cached.customerId; })[0];
        /* صاحب الطلب غيّر رقمه بعد ما الطلب اتفك واتخزن:
           الرقم السابق المؤقت يخليه يبان ويتأكد عادي */
        if(!owner || (normalizePhone(owner.phone) !== phone &&
            portalPrevPhoneOf(owner) !== phone))
          return keepOrDelete(id, createdAt, serverAt);
        return validateEntry(id, phone, key, owner,
          cached.payload, createdAt, serverAt);
      }
    }
    var attempts = [];
    candidates.forEach(function(c){
      attempts.push({ cust:c,
        password:portalNormalizePassword(c.portalPassword) });
    });
    candidates.forEach(function(c){
      var prevPw = portalPrevPasswordOf(c);
      if(prevPw) attempts.push({ cust:c, password:prevPw });
    });
    var idx = 0, tried = Object.create(null);
    function tryNext(){
      while(idx < attempts.length){
        if(!tried[attempts[idx].password]) break;
        idx++;
      }
      if(idx >= attempts.length)
        return decryptFail(id, createdAt, candidates, key, serverAt,
          phone);
      if(budget.left <= 0){
        backlog = true;
        return Promise.resolve({ deferredId:id });
      }
      budget.left--;
      var attempt = attempts[idx++];
      var c = attempt.cust;
      tried[attempt.password] = true;
      return portalDecryptTry("socialdeals-renewal-v1", phone,
        attempt.password, iv, data)
        .then(function(res){
        if(!res) return tryNext();
        if(state !== processState) return null;
        /* نفس الرقم+نفس الباسورد لعميلين: صاحب الطلب مش
           معروف، فما يروحش للأول ولا يتمسح، يحتفظ بيه لحد
           ما التصادم يتحل أو المهلة تخلص */
        if(attempts.filter(function(x){
             return x.password === attempt.password &&
               x.cust !== c;
           }).length){
          portalRenewalCache[id] = { key:key, ambiguous:true,
            failKey:portalRenewalFailKey(candidates) };
          return keepOrDelete(id, createdAt, serverAt);
        }
        if(!portalRenewalPayloadOk(res.payload)){
          portalRenewalCache[id] = { key:key, invalid:true };
          return deleteRequest(id);
        }
        portalRenewalCache[id] = { key:key, payload:res.payload,
          customerId:c.id };
        return validateEntry(id, phone, key, c, res.payload,
          createdAt, serverAt);
      });
    }
    return tryNext();
  }
  function listAll(token, pagesLeft, docs, seenTokens){
    var path = "/renewals?pageSize=100" +
      (token ? "&pageToken=" + encodeURIComponent(token) : "");
    return syncApi(password, path, { method:"GET" })
      .then(function(r){
        if(!r || !r.ok) throw new Error("renewals-list");
        docs = docs.concat(portalListDocs(r, "renewals-list"));
        var next = r.json && r.json.nextPageToken;
        if(!next) return docs;
        /* أكتر من 2000 طلب (20 صفحة) أو توكين مكرر:
           معالجة جزئية آمنة للي اتجاب والباقي للجولة
           الجاية، بدل ما المعالجة كلها تقف وتتعاد للأبد
           على نفس السرد الناقص وطلب مدفوع ما يبانش أبداً */
        if(seenTokens[next] || pagesLeft <= 1){
          partialList = true;
          backlog = true;
          return docs;
        }
        seenTokens[next] = true;
        return listAll(next, pagesLeft - 1, docs, seenTokens);
      });
  }
  var listing;
  try{ listing = listAll("", 20, [], Object.create(null)); }
  catch(e){ listing = Promise.reject(e); }
  return listing.then(function(docs){
    docs = docs.slice().sort(function(a, b){
      var ta = portalTrustedTs(num(portalFsDecode(a && a.fields &&
        a.fields.createdAt)));
      var tb = portalTrustedTs(num(portalFsDecode(b && b.fields &&
        b.fields.createdAt)));
      if(ta !== tb) return ta - tb;
      return String(a && a.name || "") < String(b && b.name || "")
        ? -1 : 1;
    });
    var valid = [], deferredIds = Object.create(null);
    return portalRunPool(docs, function(doc){
        return handle(doc).then(function(entry){
          if(entry && entry.deferredId)
            deferredIds[entry.deferredId] = true;
          else if(entry) valid.push(entry);
        });
    }).then(function(){
      return { valid:valid, deferredIds:deferredIds };
    });
  }).then(function(result){
    if(state !== processState) return false;
    var valid = result.valid;
    /* مؤجل لسقف الجولة وكان معروضاً قبل كدا: يفضل معروضاً
       زي ما هو بدل ما يختفي من القائمة والشارة لحد الجاية،
       بشرط لسه في القائمة الحالية (تأكيد/رفض أثناء المعالجة
       شاله منها) ومش متعلم منتهياً */
    portalRenewalsList.forEach(function(entry){
      if(result.deferredIds[entry.id] &&
         !valid.some(function(e){ return e.id === entry.id; }))
        valid.push(entry);
      /* سرد جزئي (>2000): طلب كان معروضاً وبره صفحات
         الجولة دي يفضل معروضاً بدل ما يختفي، وتأكيده
         بيفحص مستنده على السيرفر قبل التنفيذ زي ما هو */
      else if(partialList && !seen[entry.id] &&
         !valid.some(function(e){ return e.id === entry.id; }))
        valid.push(entry);
    });
    valid.sort(function(a, b){
      var ta = a.at > 0 ? a.at : Infinity;
      var tb = b.at > 0 ? b.at : Infinity;
      if(ta !== tb) return ta - tb;
      return a.id < b.id ? -1 : 1;
    });
    /* مكرر لنفس الاشتراك ونفس تاريخ الانتهاء والمدة
       ومعلومات الدفع: الأقدم يفضل معروض والباقي يتمسح.
       مدة أو دفع مختلف يعني طلباً تاني حقيقي (العميل غيّر
       رأيه/دفع تاني)، يتعرض هو كمان وأحمد يقرر بدل ما
       يتمسح في صمت. وطلب اتأكد أثناء المعالجة دي (علامته
       في renewalDone) ما يرجعش للقائمة حتى لو مسح مستنده
       فشل، ويتحاول مسحه تاني بدل تجديد مزدوج */
    var winners = [], dupDeletes = [];
    var doneMap = portalRenewalDoneStored();
    function payKey(e){
      return (e.payMethod || "") + "|" + (e.payerPhone || "") +
        "|" + (e.payTo || "");
    }
    valid.forEach(function(entry){
      if(doneMap[entry.id] || portalRenewalDecided(entry.id)){
        dupDeletes.push(portalRenewalDelete(password, entry.id));
        portalKeepForget("r", entry.id);
        return;
      }
      /* مكرر فعلاً بس لو معلومات الدفع موجودة ومتطابقة
         والسعر (النقدي والكامل) متطابق: طلب من غير
         معلومات دفع (نسخة قديمة/رصيد غطّى) أو بسعر مختلف
         (باقة أغلى نفس المدة) ممكن يكون دفعاً تاني حقيقياً،
         فما يتمسحش صامتاً — يتعرض وأحمد يقرر. استثناء
         السعر النقدي صفر: مفيش دفع نقدي أصلاً فمفيش
         معلومات دفع تتكتب، ورد ضائع وإعادة إرسال كانوا
         بيطلعوا كارتين قابلين للتأكيد مرتين لنفس التجديد،
         فتطابق الاشتراك والانتهاء المطلوب والمدة والسعر
         الكامل (تحت) كفاية لاعتباره مكرراً */
      var dup = (payKey(entry) !== "||" ||
          num(entry.price) === 0) && winners.some(function(w){
        return w.sid === entry.sid &&
          (w.requestedEnd || "") === (entry.requestedEnd || "") &&
          w.months === entry.months &&
          (payKey(w) === payKey(entry) ||
            num(entry.price) === 0) &&
          num(w.price) === num(entry.price) &&
          num(w.fullPrice) === num(entry.fullPrice);
      });
      if(dup)
        dupDeletes.push(portalRenewalDelete(password, entry.id));
      else winners.push(entry);
    });
    return Promise.all(dupDeletes).then(function(){
      if(state !== processState) return false;
      /* سرد جزئي: كاش اللي بره الصفحات يفضل، وإلا إعادة
         فك PBKDF2 على الفاضي لما يرجع في السرد */
      if(!partialList)
        Object.keys(portalRenewalCache).forEach(function(id){
          if(!seen[id]) delete portalRenewalCache[id];
        });
      function signatureOf(list){
        return JSON.stringify(list.map(function(e){
          return [e.id, e.sid, e.months, e.price, e.fullPrice,
            e.customerId, e.at, e.requestedEnd || "",
            e.payMethod || "", e.payerPhone || "", e.payTo || "",
            e.invalid || "", e.undecryptable ? 1 : 0];
        }));
      }
      var signature = signatureOf(winners);
      var before = signatureOf(portalRenewalsList);
      portalRenewalsList = winners;
      portalUpdateRenewalsBadge();
      if(signature !== before && typeof render === "function"){
        try{ render(); }catch(e){}
      }
      return signature !== before;
    });
  }, function(){
    /* فشل سرد (قواعد لسه ما اتنشرتش مثلاً): القائمة زي ما
       هي والنشر والمزامنة ما يقعوش، والمحاولة الجاية
       بعد 30 ثانية بدل إغراق كل 2.5 ثانية */
    portalS.lastRenewalAt = Date.now() + 27500;
    return false;
  }).then(function(result){
    if(backlog) portalS.lastRenewalAt = Date.now();
    portalS.renewalBusy = false;
    return !!result;
  }, function(){
    portalS.renewalBusy = false;
    return false;
  });
}
function portalRenewalMonthsText(months){
  if(!(months > 0)) return "—";
  if(months === 1) return "شهر";
  if(months === 2) return "شهرين";
  if(months === 12) return "سنة";
  if(months === 24) return "سنتين";
  if(months >= 3 && months <= 10) return months + " شهور";
  return months + " شهر";
}
function portalRenewalWhenText(at){
  if(!(at > 0)) return "—";
  if(typeof syncFmtWhen === "function") return syncFmtWhen(at);
  var d = new Date(at);
  if(isNaN(d)) return "—";
  function p2(n){ return (n < 10 ? "0" : "") + n; }
  return "\u2066" + p2(d.getDate()) + "-" + p2(d.getMonth() + 1) +
    "-" + d.getFullYear() + " " + p2(d.getHours()) + ":" +
    p2(d.getMinutes()) + "\u2069";
}
function portalRenewalRemove(id, keepOrphan){
  portalRenewalsList = portalRenewalsList.filter(function(e){
    return e.id !== id; });
  delete portalRenewalCache[id];
  delete portalRenewalWarned[id];
  /* keepOrphan: الطلب لسه ما اتقررش (غير صالح دلوقتي بس)،
     فلقطة العميل المحذوف تفضل: هي النسخة الوحيدة المقروءة
     لأن مستند السيرفر مشفر بباسورد العميل اللي اتحذف،
     ومسحها بيضيّع طلباً مدفوعاً من غير رفض ولا إشعار */
  if(!keepOrphan && state && Array.isArray(state.orphanRenewals))
    state.orphanRenewals = state.orphanRenewals.filter(function(e){
      return !e || e.id !== id; });
  portalUpdateRenewalsBadge();
}
/* خريطة بمعرّف السجل مرة واحدة بدل filter على كل
   العملاء/الاشتراكات لكل سطر تجديد. المفتاح بنوع
   المعرّف وقيمته فالمطابقة الصارمة زي ما هي (رقم 1
   مش نص «1»)، وأول سجل بنفس المعرّف هو اللي بيكسب
   زي [0] بتاعة الـfilter بالظبط */
function portalByIdMap(list){
  var map = Object.create(null);
  (list || []).forEach(function(r){
    if(!r || typeof r !== "object") return;
    var key = typeof r.id + ":" + String(r.id);
    if(!(key in map)) map[key] = r;
  });
  return map;
}
function portalMapById(map, id){
  return map[typeof id + ":" + String(id)] || null;
}
/* سبب إن طلب التجديد مش قابل للتجديد دلوقتي، أو "" لو
   صالح. الطلب غير الصالح بيبان في «التجديدات» بسببه بدل
   ما يختفي بصمت لحد ما مهلة الاحتفاظ تخلص */
function portalRenewalInvalidReason(cust, sub, terms){
  if(!cust) return "العميل اتحذف";
  if(!sub) return "الاشتراك اتحذف";
  if(sub.customerId !== cust.id) return "الاشتراك بقى لعميل تاني";
  if(String(sub.status || "") === "cancelled")
    return "الاشتراك ملغي";
  if(!terms) return "باقة المدة دي مش مسعّرة";
  return "";
}
/* طلبات تجديد عميل اتحذف وهو عنده طلب معلّق مدفوع: لقطة
   الطلب بتتحفظ في state.orphanRenewals وقت الحذف (متزامنة)،
   لأن الطلب نفسه مشفر بباسورد العميل المحذوف فمش هيتفك
   تاني في السرد. بيبان كطلب غير صالح (العميل اتحذف) والشارة
   تعدّه، وزرار الرفض بس شغال، لحد ما أحمد يرفضه أو مهلة
   الاحتفاظ (7 أيام من وقت الطلب) تخلص زي باقي غير الصالح */
function portalOrphanRenewals(){
  if(!state || !Array.isArray(state.orphanRenewals)) return [];
  var custById = portalByIdMap(state.customers);
  var liveIds = Object.create(null);
  portalRenewalsList.forEach(function(e){ liveIds[e.id] = true; });
  return state.orphanRenewals.filter(function(e){
    return e && e.id && !liveIds[e.id] &&
      !portalMapById(custById, e.customerId) &&
      !portalRenewalDecided(e.id) &&
      !(num(e.at) > 0 &&
        portalNowTrusted() - num(e.at) > PORTAL_KEEP_MS);
  });
}
/* عدد طلبات التجديد المعلّقة — ده رقم الشارة. غير الصالح
   بيتحسب برضه لأنه باين في التبويب ومستني قرار أحمد،
   وطلب العميل المحذوف معاهم بدل ما يختفي بصمت */
function portalRenewalsPendingCount(){
  if(!state || !portalEnabled()) return 0;
  return portalRenewalsList.length +
    portalOrphanRenewals().length;
}
/* تحذيرات الحساب الرئيسي لتجديد العميل، بنفس منطق النموذج
   اليدوي: موقوف، ممتلئ في فترة التجديد، أو بيخلص قبل نهاية
   التجديد. المفتاح بيضم الحالة كلها فأي تغيير يعيد التحذير */
function portalRenewalAccountWarn(sub, newEnd){
  var acc = sub && sub.accountId && typeof findAccount === "function"
    ? findAccount(sub.accountId) : null;
  if(!acc) return { acc:null, warnings:[], key:"" };
  var warnings = [];
  if(acc.status === "paused")
    warnings.push("حساب «" + acc.name + "» موقوف دلوقتي");
  var base = sub.end > todayStr() ? sub.end : todayStr();
  var peak = acc.seats && typeof accountSeatPeak === "function"
    ? accountSeatPeak(acc.id, sub.id, base, newEnd) : 0;
  if(acc.seats && peak >= acc.seats)
    warnings.push("حساب «" + acc.name + "» ممتلئ في فترة التجديد (" +
      peak + " من " + acc.seats + ")");
  if(typeof validDateStr === "function" && validDateStr(acc.end) &&
     newEnd && acc.end < newEnd)
    warnings.push("حساب «" + acc.name + "» بيخلص يوم " +
      fmtDate(acc.end) + "، قبل التجديد ما يخلص يوم " +
      fmtDate(newEnd));
  return { acc:acc, warnings:warnings,
    key:acc.id + "|" + (acc.status || "") + "|" +
      (acc.seats || "") + "|" + peak + "|" +
      (acc.end || "") + "|" + (newEnd || "") };
}
/* شارة تبويب «التجديدات» في التنقل السفلي: باينة من أي
   شاشة بعدد المعلّقة، وتختفي لما العدد صفر. بتلمس الشارة
   بس، فما بتكسرش تنقل ولا بحث ولا كتابة */
function portalUpdateRenewalsBadge(){
  var badge = document.getElementById("renewalsBadge");
  if(!badge) return;
  var count = portalRenewalsPendingCount();
  badge.textContent = count ? String(count) : "";
  badge.classList.toggle("hidden", !count);
}
/* سطر معلومة في كارت تجديد: عنوان قصير، والأرقام باتجاه
   LTR معزول في سطر واحد من غير لف ولا تداخل */
function portalRenewalRowHtml(label, valueHtml){
  return '<div class="meta renewal-row">' +
    label + ": " + valueHtml + "</div>";
}
function portalRenewalNumRowHtml(label, value){
  return portalRenewalRowHtml(label,
    '<span dir="ltr" style="direction:ltr;' +
    'unicode-bidi:isolate;overflow-wrap:anywhere">' +
    esc(value) + "</span>");
}
/* بحث التجديدات: بالاسم أو الرقم أو المنصة أو الرقم اللي
   دفع منه، بنفس مطابقة بحث العملاء (أرقام عربية وصيغ
   +20/01 كلها تلاقي بعضها) */
function portalRenewalSearchMatch(name, phone, extra){
  var q = (typeof renewSearch === "string") ? renewSearch.trim() : "";
  if(!q) return true;
  var hay = String(name || "") + " " + String(phone || "") + " " +
    (Array.isArray(extra) ? extra.join(" ")
      : String(extra || ""));
  if(typeof searchMatch === "function") return searchMatch(hay, q);
  return hay.toLowerCase().indexOf(q.toLowerCase()) >= 0;
}
/* نص بحث كل طلب/سجل تجديد مخزّن لكل نسخة بيانات زي فهرس
   العملاء والمصروفات: بناء extras (سعر/وقت/باسورد/حساب)
   وتطبيعها لآلاف السجلات مع كل توقف كتابة كان بيبطأ
   البحث على أندرويد 9. البصمة من الحقول الخام الرخيصة،
   فأي تغيير في اللي باين في الكارت يعيد بناء نصه بس.
   بيتمسح مع القفل في app1 */
var _renewalSearchCache = null;
function portalRenewalSearchCached(key, fpParts, makeHay){
  var q = (typeof renewSearch === "string") ? renewSearch.trim() : "";
  if(!q) return true;
  var ver = (typeof dataVersion !== "undefined") ? dataVersion : 0;
  if(!_renewalSearchCache ||
     _renewalSearchCache.ver !== ver ||
     _renewalSearchCache.stateRef !== state)
    _renewalSearchCache = { ver:ver, stateRef:state,
      map:(typeof Map === "function") ? new Map() : null };
  /* fpParts فاضية للسجل التاريخي: تغييره بيعدي على حفظ/
     تطبيع بيحرّك dataVersion فالكاش كله يتصفر، زي فهرس
     العملاء. المعلّق بيتبدل من السرد من غير حفظ فبصمته
     من حقوله الخام */
  var fp = fpParts ? fpParts.join("\u0001") : null;
  var map = _renewalSearchCache.map;
  var hit = map ? map.get(key) : null;
  if(!hit || (fp !== null && hit.fp !== fp)){
    var hay = makeHay();
    hit = { fp:fp, hay:hay,
      hayNorm:(typeof _searchHay === "function")
        ? _searchHay(hay) : undefined };
    if(map){
      if(map.size > 6000) map.clear();
      map.set(key, hit);
    }
  }
  if(typeof searchMatch === "function")
    return searchMatch(hit.hay, q, hit.hayNorm);
  return hit.hay.toLowerCase().indexOf(q.toLowerCase()) >= 0;
}
/* زرار واتساب يفتح محادثة العميل على طول من كارت الطلب */
function portalRenewalWaHtml(phone, name){
  /* رقم شكله غلط (ناقص/زايد رقم، أو فيه امتداد) ما يفتحش
     محادثة لرقم غلط: الزرار يختفي لحد ما الرقم يتصلح */
  if(typeof customerPhoneSuspicious === "function" &&
     customerPhoneSuspicious(phone)) return "";
  var n = (typeof normalizePhone === "function")
    ? normalizePhone(phone || "") : "";
  if(!n || n.length < 8 || n.length > 15) return "";
  return '<a class="btn btn-sm btn-wa renewal-wa" href="https://wa.me/' +
    esc(n) + '" target="_blank" rel="noopener" aria-label="واتساب' +
    (name ? " " + esc(name) : " العميل") + '">واتساب</a>';
}
/* خانة اللي طلبوا تجديد وتم تجديدهم: أحدث 10 موافقات،
   والباقي ورا «عرض الكل» عشان الشاشة ما تبطأش. كل واحد
   مقفول على الاسم والمنصة بس، والضغط عليه يفتح باقي
   التفاصيل وضغطة تانية تقفلها (طلب أحمد 2026-12-20).
   المرفوض مش هنا أبداً. السجل متزامن فبيبان على أي جهاز */
var portalRenewalHistoryAll = false;
var portalRenewalHistoryAllFor = "", portalRenewalHistoryAllState = null;
var portalRenewalHistoryOpen = Object.create(null);
function portalRenewalHistoryToggle(id){
  if(portalRenewalHistoryOpen[id])
    delete portalRenewalHistoryOpen[id];
  else portalRenewalHistoryOpen[id] = true;
}
function portalRenewalHistoryReset(){
  portalRenewalHistoryAll = false;
  portalRenewalHistoryAllFor = "";
  portalRenewalHistoryAllState = null;
  portalRenewalHistoryOpen = Object.create(null);
}
function portalRenewalHistoryHtml(){
  if(!state || !portalEnabled()){
    portalRenewalHistoryReset();
    return "";
  }
  /* «عرض الكل» بيتصفر لو البحث اتغير أو الحالة اتبدلت
     (قفل وفتح/استيراد)، والتنقل بيصفّره في مستمع تحت */
  var historyQ = (typeof renewSearch === "string")
    ? renewSearch : "";
  if(portalRenewalHistoryAll &&
     (portalRenewalHistoryAllFor !== historyQ ||
      portalRenewalHistoryAllState !== state))
    portalRenewalHistoryReset();
  /* سجل مكرر لنفس الطلب (سباق/استيراد): مرة واحدة */
  var seenApproved = Object.create(null);
  var approvedAll = portalRenewalLogList().filter(function(r){
    if(!r || r.status !== "approved" || seenApproved[r.id])
      return false;
    seenApproved[r.id] = true;
    return true;
  });
  var _maps = portalByIdMapsCached();
  var custById = _maps.cust,
    subById = _maps.sub,
    accById = _maps.acc,
    platNowBySid = Object.create(null);
  var hasHistorySearch = !!(typeof renewSearch === "string" &&
    renewSearch.trim());
  var approved = approvedAll.filter(function(r){
    /* من غير بحث مفيش نص بحث يتبني لكل سجل: الفرز والقص
       بس، وبناء extras لآلاف الموافقات كان بيبطأ كل رسم */
    if(!hasHistorySearch) return true;
    return portalRenewalSearchCached("h|" + r.id, null,
      function(){
        var cust = portalMapById(custById, r.customerId);
        var sub = portalMapById(subById, r.sid);
        var platKey = typeof r.sid + ":" + String(r.sid);
        if(!(platKey in platNowBySid))
          platNowBySid[platKey] = sub &&
            typeof subPlatformName === "function"
            ? subPlatformName(sub) : "";
        var platNow = platNowBySid[platKey];
        var accDone = sub && sub.accountId
          ? portalMapById(accById, sub.accountId) : null;
        /* البحث يوصل لكل اللي باين في الكارت: الباقة وطريقة
           الدفع والرقم اللي حوّل له واسم الحساب، مش الاسم
           والمنصة بس. رقم التحويل بيتمطابق بصيغ الهاتف */
        return (cust ? (cust.name || "") : (r.name || "")) + " " +
          (cust ? (cust.phone || "") : (r.phone || "")) + " " +
          [r.platform || "", platNow, r.payerPhone || "",
           r.payTo || "", r.payMethod || "", r.plan || "",
           accDone ? accDone.name : "",
           cust ? (cust.portalPassword || "") : (r.password || ""),
           String(num(r.price)), money(num(r.price)),
           portalRenewalMonthsText(num(r.months)),
           portalRenewalWhenText(num(r.requestedAt)),
           portalRenewalWhenText(num(r.decidedAt)),
           r.newEnd ? fmtDate(r.newEnd) : "",
           r.newEnd || ""].join(" ");
      });
  }).sort(function(a, b){
    return (num(b.decidedAt) - num(a.decidedAt)) ||
      (String(a.id) < String(b.id) ? -1 : 1);
  });
  if(!approved.length) return "";
  var shown = portalRenewalHistoryAll
    ? approved : approved.slice(0, 10);
  var rows = shown.map(function(r){
    var cust = portalMapById(custById, r.customerId);
    /* العميل الحالي أولاً: الاسم والرقم والباسورد اللي
       شغالين دلوقتي، ولقطة وقت الموافقة بس لو العميل
       اتمسح فما عادش له بيانات حالية */
    var name = cust ? (cust.name || "") : (r.name || "");
    var phone = cust ? (cust.phone || "") : (r.phone || "");
    var password = cust
      ? (portalPasswordValid(cust.portalPassword)
          ? portalNormalizePassword(cust.portalPassword) : "")
      : (r.password || "");
    var monthsText = portalRenewalMonthsText(num(r.months));
    var open = !!portalRenewalHistoryOpen[r.id];
    var head = '<button type="button" class="renewal-head" ' +
      'data-action="renewal-history-toggle" data-id="' + esc(r.id) +
      '" aria-expanded="' + (open ? "true" : "false") + '">' +
      "<strong>" + esc(name) + "</strong>" +
      (r.platform
        ? '<span class="meta"> • ' + esc(r.platform) + "</span>" : "") +
      '<span class="renewal-arrow">' + (open ? "▾" : "▸") +
      "</span></button>";
    if(!open)
      return '<div class="renewal-entry">' + head + "</div>";
    return '<div class="renewal-entry">' + head +
      (phone ? portalRenewalNumRowHtml("الرقم", phone) : "") +
      (password
        ? portalRenewalRowHtml("الباسورد",
            '<span dir="ltr" style="direction:ltr;' +
            'unicode-bidi:isolate;overflow-wrap:anywhere">' +
            esc(password) + "</span> " +
            portalPasswordCopyBtnHtml(password, name)) : "") +
      (r.plan && r.plan !== monthsText
        ? portalRenewalRowHtml("الباقة", esc(r.plan)) : "") +
      portalRenewalRowHtml("المدة", esc(monthsText)) +
      portalRenewalRowHtml("السعر", esc(money(num(r.price)))) +
      (r.payMethod
        ? portalRenewalRowHtml("دفع من", esc(r.payMethod)) : "") +
      (r.payerPhone
        ? portalRenewalNumRowHtml("الرقم اللي دفع منه",
            r.payerPhone) : "") +
      (r.payTo
        ? portalRenewalNumRowHtml("حوّل لرقم", r.payTo) : "") +
      portalRenewalRowHtml("وقت الطلب",
        esc(portalRenewalWhenText(num(r.requestedAt)))) +
      portalRenewalRowHtml("وقت الموافقة",
        esc(portalRenewalWhenText(num(r.decidedAt)))) +
      (r.newEnd
        ? portalRenewalRowHtml("الانتهاء الجديد",
            esc(fmtDate(r.newEnd))) : "") +
      (portalRenewalWaHtml(phone, name)
        ? '<div class="actions renewal-actions">' + portalRenewalWaHtml(phone, name) +
          "</div>" : "") +
      "</div>";
  }).join("");
  var more = "";
  if(approved.length > 10)
    more = '<div class="actions renewal-actions">' +
      '<button class="btn btn-sm" type="button" data-action="' +
      (portalRenewalHistoryAll
        ? "renewal-history-less" : "renewal-history-all") + '">' +
      (portalRenewalHistoryAll
        ? "عرض أقل"
        : "عرض الكل (" + approved.length + ")") +
      "</button></div>";
  return '<div class="card renewals-card">' +
    '<div class="title-line">✅ تم تجديدهم (' +
    approved.length + ")</div>" + rows + more + "</div>";
}
/* شاشة «التجديدات» الخاصة: المعلّقة فوق بنفس كارتها
   وأزرارها، وتحت خانة اللي تم تجديدهم. مفيش الاتنين =
   فراغ بسيط من غير حشو */
function portalRenewalsViewHtml(){
  var q = (typeof renewSearch === "string") ? renewSearch : "";
  var html = portalRenewalsCardHtml() + portalRenewalHistoryHtml();
  if(!html && !q.trim())
    return '<div class="empty">مفيش طلبات تجديد</div>';
  var box = '<input class="search" id="renewSearch" type="search" aria-label="بحث التجديدات" enterkeyhint="search" ' +
    'autocomplete="off" placeholder="بحث بالاسم أو الرقم أو المنصة…" value="' +
    esc(q) + '" style="margin-bottom:12px">';
  if(!html)
    return box + '<div class="empty">مفيش نتائج</div>';
  return box + html;
}
/* كارت طلبات التجديد في شاشة «التجديدات» بعدد المعلّقة، وكل طلب
   ببياناته الحالية وقت العرض: السعر الحالي هو اللي هيتأكد
   بيه، ولو سعر الطلب مختلف بيبان الفرق صراحة */
/* خرائط معرّفات العملاء/الاشتراكات/الحسابات بتتبني مرة
   لكل نسخة بيانات وبتتشارك بين كارت التجديدات وسجلها:
   كل حرف بحث ما يعيدش بناء خرائط آلاف السجلات مرتين.
   بتتمسح مع القفل في app1 */
var _portalByIdMapsCache = null;
function portalByIdMapsCached(){
  var ver = (typeof dataVersion !== "undefined") ? dataVersion : 0;
  var fp = (state.customers || []).length + "," +
    (state.subscriptions || []).length + "," +
    (state.accounts || []).length;
  if(_portalByIdMapsCache && _portalByIdMapsCache.ver === ver &&
     _portalByIdMapsCache.stateRef === state &&
     _portalByIdMapsCache.fp === fp)
    return _portalByIdMapsCache.maps;
  var maps = { cust:portalByIdMap(state.customers),
    sub:portalByIdMap(state.subscriptions),
    acc:portalByIdMap(state.accounts) };
  _portalByIdMapsCache = { ver:ver, stateRef:state, fp:fp,
    maps:maps };
  return maps;
}
function portalRenewalsCardHtml(){
  if(!state || !portalEnabled() ||
     (!portalRenewalsList.length && !portalOrphanRenewals().length))
    return "";
  var _maps = portalByIdMapsCached();
  var custById = _maps.cust,
    subById = _maps.sub,
    accById = _maps.acc,
    namesBySid = Object.create(null);
  /* المعلقة واليتيمة (عميل اتحذف) مع بعض مرتبة الأقدم
     الأول، والبحث على كل اللي باين في الكارت، وبعدين
     أول 80 بس و«عرض الكل» زي باقي القوائم: الكارت الكامل
     بحساب مقاعد الحساب بيتبني للمعروض بس، والعدد والشارة
     على الكل زي ما هما */
  var metas = portalRenewalsList.concat(portalOrphanRenewals())
    .sort(function(a, b){
      return (num(a.at) - num(b.at)) ||
        (String(a.id) < String(b.id) ? -1 : 1);
    })
    .map(function(entry){
      var cust = portalMapById(custById, entry.customerId);
      var sub = portalMapById(subById, entry.sid);
      var custName = cust ? cust.name : (entry.name || "عميل اتحذف");
      /* رقم العميل الحالي لو سليم، ولو تالف/ناقص رقم
         الطلب نفسه هو اللي يتعرض ويتفتح واتساب عليه:
         اختيار الحالي لمجرد إنه غير فاضي كان بيخفي
         الزرار رغم إن الرقم الصح محفوظ في الطلب */
      var custPhone = (cust && cust.phone &&
        !(typeof customerPhoneSuspicious === "function" &&
          customerPhoneSuspicious(cust.phone)))
        ? cust.phone : (entry.phone || (cust && cust.phone) || "");
      var namesKey = typeof entry.sid + ":" + String(entry.sid);
      if(!namesBySid[namesKey])
        namesBySid[namesKey] = {
          plat:!sub ? (entry.platform || "")
            : typeof subPlatformName === "function"
            ? subPlatformName(sub) : (sub.platformName || "منصة"),
          plan:!sub ? (entry.plan || "")
            : typeof subPlanName === "function"
            ? subPlanName(sub) : (sub.planName || "") };
      var acc = sub && sub.accountId
        ? portalMapById(accById, sub.accountId) : null;
      return { entry:entry, cust:cust, sub:sub,
        custName:custName, custPhone:custPhone,
        platName:namesBySid[namesKey].plat,
        planName:namesBySid[namesKey].plan,
        accName:acc ? acc.name : "" };
    })
    .filter(function(meta){
      var entry = meta.entry;
      var pendPw = meta.cust
        ? (meta.cust.portalPassword || "")
        : (entry.password || "");
      return portalRenewalSearchCached("p|" + entry.id,
        [meta.custName, meta.custPhone, pendPw, meta.accName,
         meta.platName, meta.planName, entry.plan || "",
         entry.payerPhone || "", entry.payTo || "",
         entry.payMethod || "", entry.price, entry.months,
         entry.at],
        function(){
          return meta.custName + " " + meta.custPhone + " " +
            [meta.platName, meta.planName, entry.plan || "",
             entry.payerPhone || "", entry.payTo || "",
             entry.payMethod || "", meta.accName, pendPw,
             String(num(entry.price)), money(num(entry.price)),
             portalRenewalMonthsText(entry.months),
             portalRenewalWhenText(num(entry.at))].join(" ");
        });
    });
  if(!metas.length) return "";
  var cappedPending = typeof listCap === "function"
    ? listCap(metas, "renewalsPending")
    : { rows:metas, more:"" };
  var rows = cappedPending.rows.map(function(meta){
    var entry = meta.entry, cust = meta.cust, sub = meta.sub;
    var custName = meta.custName, custPhone = meta.custPhone;
    var platName = meta.platName;
    var terms = cust && sub && sub.customerId === cust.id &&
      String(sub.status || "") !== "cancelled"
      ? portalRenewalTermsFor(sub, entry.months,
          entry.price, entry.fullPrice)
      : null;
    var acting = !!portalRenewalActing[entry.id];
    var planName = meta.planName;
    var monthsText = portalRenewalMonthsText(entry.months);
    /* كل معلومة في سطر لوحدها بعنوان قصير، والأرقام
       باتجاه LTR معزول في سطر واحد من غير لف ولا تداخل */
    function row(label, valueHtml){
      return '<div class="meta renewal-row">' +
        label + ": " + valueHtml + "</div>";
    }
    function numRow(label, value){
      return row(label, '<span dir="ltr" style="direction:ltr;' +
        'unicode-bidi:isolate;overflow-wrap:anywhere">' +
        esc(value) + "</span>");
    }
    /* كلمة المرور المعروفة بتظهر مع زر نسخ في الكارتين:
       الحالية عند العميل الموجود، ولقطة الطلب عند اليتيم
       (زي سجل «تم تجديدهم» لعميل محذوف بالظبط) */
    var pendingPw = cust ? cust.portalPassword : entry.password;
    var pendingPwRow = portalPasswordValid(pendingPw)
      ? row("الباسورد",
          '<span dir="ltr" style="direction:ltr;' +
          'unicode-bidi:isolate;overflow-wrap:anywhere">' +
          esc(portalNormalizePassword(pendingPw)) +
          "</span> " +
          portalPasswordCopyBtnHtml(
            portalNormalizePassword(pendingPw), custName))
      : "";
    /* طلب مدفوع بقى غير صالح: بيبان ببياناته وسبب المشكلة
       وزرار الرفض بس، من غير تأكيد لحد ما السبب يتصلح
       فيرجع كارت عادي لوحده */
    if(!terms)
      return '<div class="renewal-entry">' +
        row("العميل", "<strong>" + esc(custName) + "</strong>") +
        (custPhone ? numRow("الرقم", custPhone) : "") +
        pendingPwRow +
        (platName ? row("المنصة", esc(platName)) : "") +
        (entry.undecryptable ? "" :
          row("المدة", esc(monthsText)) +
          row("دفع", esc(money(entry.price)))) +
        (entry.payMethod ? row("دفع من", esc(entry.payMethod)) : "") +
        (entry.payerPhone
          ? numRow("الرقم اللي دفع منه", entry.payerPhone) : "") +
        (entry.payTo ? numRow("حوّل لرقم", entry.payTo) : "") +
        row("وقت الطلب", esc(portalRenewalWhenText(entry.at))) +
        '<div class="meta renewal-row">⚠️ الطلب ده مش قابل ' +
        "للتجديد دلوقتي: " +
        esc(entry.invalid && entry.invalid !== "undecryptable"
          ? entry.invalid
          : entry.undecryptable
            ? "مش قادرين نقرا تفاصيله"
            : portalRenewalInvalidReason(cust, sub, terms)) +
        " — صلّح السبب أو ارفضه</div>" +
        '<div class="actions renewal-actions">' +
          '<button class="btn btn-sm btn-danger" type="button" ' +
            'data-action="renewal-reject" data-id="' + esc(entry.id) +
            '"' + (acting ? " disabled" : "") + ">ما دفعش</button>" +
          portalRenewalWaHtml(custPhone, custName) +
        "</div></div>";
    var current = terms.cash;
    /* الحساب الرئيسي باسمه وحالته في الكارت، وتحذيره باين
       قبل الضغط زي النموذج اليدوي، مش مفاجأة بعد التجديد */
    var accNewEnd = typeof renewalEndForMonths === "function"
      ? renewalEndForMonths(sub, entry.months) : "";
    var accWarn = portalRenewalAccountWarn(sub, accNewEnd);
    var accRow = accWarn.acc
      ? row("الحساب", esc(accWarn.acc.name) + " — " +
          (accWarn.acc.status === "paused" ? "موقوف" : "شغال") +
          (typeof validDateStr === "function" &&
           validDateStr(accWarn.acc.end)
            ? "، بيخلص " + esc(fmtDate(accWarn.acc.end)) : ""))
      : "";
    var accWarnRow = accWarn.warnings.length
      ? '<div class="meta renewal-row">⚠️ ' +
        esc(accWarn.warnings.join("، ")) + "</div>" : "";
    return '<div class="renewal-entry">' +
      row("العميل", "<strong>" + esc(cust.name) + "</strong>") +
      (custPhone ? numRow("الرقم", custPhone) : "") +
      pendingPwRow +
      row("المنصة", esc(platName)) +
      accRow + accWarnRow +
      (planName && planName !== monthsText
        ? row("الباقة", esc(planName)) : "") +
      row("المدة", esc(monthsText)) +
      row("السعر", esc(money(current))) +
      (current !== entry.price
        ? row("فرق السعر", "العميل طلب بـ" +
            esc(money(entry.price)) + " والسعر الحالي " +
            esc(money(current))) : "") +
      (terms.credit > 0 && current < terms.price
        ? row("خصم الرصيد", current === 0
            ? "رصيد العميل غطّى السعر"
            : "بعد خصم رصيد دفع زيادة " +
              esc(money(terms.credit))) : "") +
      (entry.requestedEnd && entry.requestedEnd !== String(sub.end || "")
        ? '<div class="meta renewal-row">' +
          "⚠️ الانتهاء اتغير: كان " +
          esc(fmtDate(entry.requestedEnd)) + " وبقى " +
          esc(fmtDate(sub.end || "")) + "</div>" : "") +
      (entry.payMethod ? row("دفع من", esc(entry.payMethod)) : "") +
      (entry.payerPhone
        ? numRow("الرقم اللي دفع منه", entry.payerPhone) : "") +
      (entry.payTo ? numRow("حوّل لرقم", entry.payTo) : "") +
      row("وقت الطلب", esc(portalRenewalWhenText(entry.at))) +
      '<div class="actions renewal-actions">' +
        '<button class="btn btn-sm btn-primary" type="button" ' +
          'data-action="renewal-confirm" data-id="' + esc(entry.id) +
          '"' + (acting ? " disabled" : "") + ">" +
          (((accWarn.warnings.length ||
             (entry.requestedEnd &&
              entry.requestedEnd !== String(sub.end || ""))) &&
            (!accWarn.warnings.length ||
             portalRenewalWarnedHas(entry.id, accWarn.key)) &&
            (!(entry.requestedEnd &&
               entry.requestedEnd !== String(sub.end || "")) ||
             portalRenewalWarnedHas(entry.id,
               "end|" + entry.requestedEnd + "|" + (sub.end || ""))))
            ? "جدّد رغم كده" : "دفع ✅ تجديد") + "</button>" +
        '<button class="btn btn-sm btn-danger" type="button" ' +
          'data-action="renewal-reject" data-id="' + esc(entry.id) +
          '"' + (acting ? " disabled" : "") + ">ما دفعش</button>" +
        portalRenewalWaHtml(custPhone, custName) +
      "</div></div>";
  });
  rows = rows.join("");
  if(!rows) return "";
  /* العدد عدد نتائج البحث كلها، مش المعروض بعد السقف.
     الشارة في التنقل بتفضل بعدد المعلقة كلها زي ما هي */
  var count = metas.length;
  return '<div class="card alert-card renewals-card">' +
    '<div class="title-line">🔁 طلبات التجديد (' + count + ")</div>" +
    rows + cappedPending.more + "</div>";
}
/* تأكيد أحمد إن العميل دفع: تجديد بمنطق التجديد الحالي
   (المدفوع = السعر الحالي للمدة والتمديد من نهاية الحالي
   أو النهاردة)، حفظ ومزامنة ونشر فالعميل يشوف تاريخه
   الجديد، ومسح طلب Firestore. ضغطتين ما تجددش مرتين:
   حارس acting بيتحط قبل أي خطوة غير متزامنة، والطلب
   بيتراجع وجوده على السيرفر قبل التجديد فطلب اتعالج من
   جهاز تاني ما يتجددش تاني، ولو مسح الطلب فشل بعد
   التجديد علامة محلية محفوظة بتمنع عرضه/تجديده تاني
   وبتحاول المسح في كل سرد جاي */
function portalConfirmRenewal(id){
  if(portalRenewalActing[id]) return Promise.resolve(false);
  var entry = portalRenewalsList.filter(function(e){
    return e.id === id; })[0];
  if(!entry || !state) return Promise.resolve(false);
  /* اتأكد قبل كدا ومسح مستنده فشل وقتها، ورجع للقائمة
     بسباق معالجة: ما يتجددش تاني، يتشال ويتحاول مسحه */
  if(portalRenewalDoneStored()[id] || portalRenewalDecided(id)){
    portalRenewalRemove(id);
    var donePw = state.settings && state.settings.syncPassword;
    if(donePw) portalRenewalDelete(donePw, id);
    toast("الطلب ده اتعالج خلاص");
    return Promise.resolve(false);
  }
  /* حساب رئيسي موقوف/ممتلئ/بيخلص قبل نهاية التجديد: أول
     ضغطة تحذّر والتانية تأكّد، زي النموذج اليدوي بالظبط،
     بدل ما التجديد يعدي على حساب مش شغال بصمت */
  var warnCust = (state.customers || []).filter(function(c){
    return c.id === entry.customerId; })[0];
  var warnSub = (state.subscriptions || []).filter(function(x){
    return x.id === entry.sid; })[0];
  /* الانتهاء اللي العميل طلب عنده غير انتهاء الاشتراك
     الحالي: الاشتراك اتجدد أو اتعدل بعد الطلب، وتأكيد
     الطلب ده هيزود مدة تانية فوقه (مكرر وصل متأخر مثلاً).
     الكارت بيبين التحذير، وأول ضغطة هنا تحذّر والتانية
     تأكّد، زي تحذير الحساب الرئيسي تحت */
  if(warnSub && entry.requestedEnd &&
     entry.requestedEnd !== String(warnSub.end || "") &&
     String(warnSub.status || "") !== "cancelled"){
    var endWarnKey = "end|" + entry.requestedEnd + "|" +
      (warnSub.end || "");
    if(portalRenewalWarnedHas(id, endWarnKey) &&
       Date.now() - num(portalRenewalWarnedAt[id]) < 600)
      return Promise.resolve(false);
    if(!portalRenewalWarnedHas(id, endWarnKey)){
      portalRenewalWarnedAdd(id, endWarnKey);
      toast("⚠️ الانتهاء اتغير: كان " +
        fmtDate(entry.requestedEnd) + " وبقى " +
        fmtDate(warnSub.end || "") +
        " — لو متأكد اضغط «دفع ✅ تجديد» تاني");
      if(typeof render === "function") render();
      return Promise.resolve(false);
    }
  }
  if(warnCust && warnSub && warnSub.customerId === warnCust.id &&
     String(warnSub.status || "") !== "cancelled"){
    var warnEnd = typeof renewalEndForMonths === "function"
      ? renewalEndForMonths(warnSub, entry.months) : "";
    var accWarn = portalRenewalAccountWarn(warnSub, warnEnd);
    if(accWarn.warnings.length &&
       portalRenewalWarnedHas(id, accWarn.key) &&
       Date.now() - num(portalRenewalWarnedAt[id]) < 600)
      return Promise.resolve(false);
    if(accWarn.warnings.length &&
       !portalRenewalWarnedHas(id, accWarn.key)){
      portalRenewalWarnedAdd(id, accWarn.key);
      toast("⚠️ " + accWarn.warnings.join("، ") +
        " — لو متأكد اضغط «دفع ✅ تجديد» تاني");
      if(typeof render === "function") render();
      return Promise.resolve(false);
    }
  }
  /* لقطة التحذيرات وقت الضغط: أي تغيير أثناء فحص السيرفر
     (تجديد يدوي، تأكيد طلب تاني لنفس الاشتراك، حساب
     اتوقف) لازم يعيد التحذير بعد الفحص، مش يعدي بصمت */
  var startEnd = warnSub ? String(warnSub.end || "") : "";
  var startAccKey = "";
  if(warnCust && warnSub && warnSub.customerId === warnCust.id){
    var startWarnEnd = typeof renewalEndForMonths === "function"
      ? renewalEndForMonths(warnSub, entry.months) : "";
    startAccKey = portalRenewalAccountWarn(warnSub,
      startWarnEnd).key;
  }
  portalRenewalActing[id] = true;
  if(typeof render === "function") render();
  var confirmState = state;
  var password = state.settings && state.settings.syncPassword;
  function done(result){
    delete portalRenewalActing[id];
    if(typeof render === "function") render();
    return result;
  }
  if(!password){
    toast("فعّل المزامنة من الإعدادات وحاول تاني");
    return Promise.resolve(done(false));
  }
  var check;
  try{
    check = syncApi(password, "/renewals/" + encodeURIComponent(id),
      { method:"GET" });
  }catch(e){ check = Promise.reject(e); }
  return Promise.resolve(check).then(function(r){
    if(state !== confirmState) return false;
    if(r && r.status === 404){
      portalRenewalRemove(id);
      toast("الطلب ده اتعالج خلاص");
      return false;
    }
    if(!r || !r.ok) throw new Error("renewal-check");
    var f = (r.json && r.json.fields) || {};
    var remoteKey = portalFsDecode(f.phone) + "\n" +
      portalFsDecode(f.iv) + "\n" + portalFsDecode(f.data);
    if(remoteKey !== entry.key){
      portalS.lastRenewalAt = 0;
      toast("الطلب اتغير، راجعه واضغط تاني");
      return portalProcessRenewals(password)
        .then(function(){ return false; });
    }
    /* علامة منتهي ظهرت أثناء فحص السيرفر (تأكيد من جهاز
       تاني/سباق): ما نجددش تاني */
    if(portalRenewalDoneStored()[id] || portalRenewalDecided(id)){
      portalRenewalRemove(id);
      toast("الطلب ده اتعالج خلاص");
      return false;
    }
    var cust = (state.customers || []).filter(function(c){
      return c.id === entry.customerId; })[0];
    var sub = (state.subscriptions || []).filter(function(x){
      return x.id === entry.sid; })[0];
    var terms = cust && sub && sub.customerId === cust.id
      ? portalRenewalTermsFor(sub, entry.months, entry.price,
          entry.fullPrice)
      : null;
    if(!cust || !sub || !terms ||
       String(sub.status || "") === "cancelled" ||
       typeof applyRenewal !== "function"){
      /* ما عادش صالح دلوقتي (سعر اتصفر/اشتراك اتحذف أثناء
         الفحص): المستند ما يتمسحش، والطلب يفضل في القائمة
         بسببه — شيله كان بيخفي طلباً مدفوعاً من القائمة
         والشارة لو السرد اللي بعده فشل أوفلاين */
      toast("الطلب ده مش صالح دلوقتي، شوف سببه في التجديدات");
      return false;
    }
    /* إعادة فحص التحذيرات بعد رد السيرفر: الانتهاء أو حالة
       الحساب اتغيروا أثناء الفحص = تحذير جديد وضغطة تانية،
       زي ما كان هيحصل لو التغيير قبل الضغط بالظبط */
    if(String(sub.end || "") !== startEnd){
      var endKey2 = "end|" + (entry.requestedEnd || startEnd) +
        "|" + (sub.end || "");
      if(!portalRenewalWarnedHas(id, endKey2)){
        portalRenewalWarnedAdd(id, endKey2);
        toast("⚠️ الانتهاء اتغير: كان " + fmtDate(startEnd) +
          " وبقى " + fmtDate(sub.end || "") +
          " — لو متأكد اضغط «دفع ✅ تجديد» تاني");
        return false;
      }
    }
    var recheckEnd = typeof renewalEndForMonths === "function"
      ? renewalEndForMonths(sub, entry.months) : "";
    var accWarn2 = portalRenewalAccountWarn(sub, recheckEnd);
    if(accWarn2.warnings.length && accWarn2.key !== startAccKey &&
       !portalRenewalWarnedHas(id, accWarn2.key)){
      portalRenewalWarnedAdd(id, accWarn2.key);
      toast("⚠️ " + accWarn2.warnings.join("، ") +
        " — لو متأكد اضغط «دفع ✅ تجديد» تاني");
      return false;
    }
    var newEnd = typeof renewalEndForMonths === "function"
      ? renewalEndForMonths(sub, entry.months)
      : addMonthsAnchored(sub.end > todayStr() ? sub.end : todayStr(),
          entry.months, typeof subAnchorDay === "function"
            ? subAnchorDay(sub) : num(sub.anchorDay));
    /* الفترة بسعرها الكامل، والمدفوع النقدي بعد خصم الرصيد
       المرحّل (صفر لو الرصيد غطّى)، فالمالية والدين والرصيد
       الزيادة يفضلوا صح زي النموذج اليدوي */
    var result = applyRenewal(sub, newEnd, terms.price, terms.cash,
      "portal-renewal:" + id);
    if(!result.ok){ toast(result.error); return false; }
    /* القرار بيتسجل مع التجديد نفسه في نفس الحفظ: خانة اللي
       اتجددوا عند أحمد ورسالة «طلبك اتجدد» عند العميل،
       والحفظ الفاشل بيرجّع الاتنين معاً */
    portalRecordRenewalDecision(entry, "approved", cust, sub,
      terms, sub.end);
    var doneMap = portalRenewalDoneStored();
    doneMap[id] = Date.now();
    var doneKeys = Object.keys(doneMap);
    if(doneKeys.length > 500){
      doneKeys.sort(function(a, b){
        return num(doneMap[a]) - num(doneMap[b]); });
      doneKeys.slice(0, doneKeys.length - 500).forEach(function(k){
        delete doneMap[k]; });
    }
    portalS.lastFingerprint = "";
    portalS.lastCheckAt = 0;
    return saveAndRender("اتجدّد ✅ هيخلص " + fmtDate(sub.end))
      .then(function(ok){
        if(!ok) return false;
        portalRenewalRemove(id);
        return portalRenewalDelete(password, id).then(function(){
          portalPublishExplicit();
          return true;
        });
      });
  }).catch(function(){
    toast("التجديد ما كملش، الطلب لسه موجود");
    return false;
  }).then(done, function(){ return done(false); });
}
/* ما دفعش: القرار بيتسجل ويتحفظ ويتنشر للعميل «طلبك
   اترفض» الأول، وبعدها مستند الطلب بيتمسح. مسح فاشل ما
   يرجّعش الطلب معلّقاً: سجل القرار بيخلي المعالجة الجاية
   تحاول مسحه وما تعرضوش. الحفظ الفاشل بيرجّع القرار
   والطلب يفضل معلّقاً للمحاولة تاني. المرفوض ما يدخلش
   خانة اللي اتجددوا */
/* رسالة رفض أحمد القصيرة بالظبط، مكان واحد للتجديد
   وطلب تغيير الباسورد اليتيم */
function portalRejectSaved(){
  return saveAndRender("اترفض الطلب ✅");
}
function portalRejectRenewal(id){
  if(portalRenewalActing[id]) return Promise.resolve(false);
  var entry = portalRenewalsList.filter(function(e){
    return e.id === id; })[0] ||
    portalOrphanRenewals().filter(function(e){
      return e.id === id; })[0];
  if(!entry || !state) return Promise.resolve(false);
  if(portalRenewalDoneStored()[id] || portalRenewalDecided(id)){
    portalRenewalRemove(id);
    var donePw = state.settings && state.settings.syncPassword;
    if(donePw) portalRenewalDelete(donePw, id);
    toast("الطلب ده اتعالج خلاص");
    return Promise.resolve(false);
  }
  portalRenewalActing[id] = true;
  if(typeof render === "function") render();
  var password = state.settings && state.settings.syncPassword;
  function done(result){
    delete portalRenewalActing[id];
    if(typeof render === "function") render();
    return result;
  }
  if(!password){
    toast("فعّل المزامنة من الإعدادات وحاول تاني");
    return Promise.resolve(done(false));
  }
  var rejectState = state;
  /* لقطة طلب تغيير باسورد صاحب رقمه مش موجود: الرفض
     بيمسح مستند طلب الباسورد نفسه ويشيل اللقطة، من غير
     سجل قرار تجديد (ده مش تجديد أصلاً) */
  if(entry.pwChangeId){
    var pwDel;
    try{
      pwDel = syncApi(password,
        "/pwchanges/" + encodeURIComponent(entry.pwChangeId),
        { method:"DELETE" });
    }catch(e){ pwDel = Promise.reject(e); }
    return Promise.resolve(pwDel).then(function(r){
      if(state !== rejectState) return false;
      if(!r || (!r.ok && r.status !== 404))
        throw new Error("pwchange-delete");
      portalRenewalRemove(id);
      portalS.lastFingerprint = "";
      portalS.lastCheckAt = 0;
      return portalRejectSaved()
        .then(function(){ return true; });
    }).catch(function(){
      toast("الرفض ما كملش، الطلب لسه موجود");
      return false;
    }).then(done, function(){ return done(false); });
  }
  var check;
  try{
    check = syncApi(password, "/renewals/" + encodeURIComponent(id),
      { method:"GET" });
  }catch(e){ check = Promise.reject(e); }
  return Promise.resolve(check).then(function(r){
    if(state !== rejectState) return false;
    /* جهاز تاني وافق ومسح المستند واحنا لسه شايفينه معلّقاً:
       الرفض ما يكتبش فوق الموافقة ولا يبعت للعميل «اترفض»
       وهو اتجدد فعلاً */
    if(r && r.status === 404){
      portalRenewalRemove(id);
      toast("الطلب ده اتعالج خلاص");
      return false;
    }
    if(!r || !r.ok) throw new Error("renewal-check");
    var f = (r.json && r.json.fields) || {};
    var remoteKey = portalFsDecode(f.phone) + "\n" +
      portalFsDecode(f.iv) + "\n" + portalFsDecode(f.data);
    /* لقطة عميل محذوف ما عندهاش بصمة الطلب المشفر: وجود
       المستند على السيرفر كفاية، واللقطة اتاخدت وقت الحذف
       من طلب كان مفكوكاً ومتحققاً منه */
    if(entry.key && remoteKey !== entry.key){
      portalS.lastRenewalAt = 0;
      toast("الطلب اتغير، راجعه واضغط تاني");
      return portalProcessRenewals(password)
        .then(function(){ return false; });
    }
    if(portalRenewalDoneStored()[id] || portalRenewalDecided(id)){
      portalRenewalRemove(id);
      toast("الطلب ده اتعالج خلاص");
      return false;
    }
  var cust = (state.customers || []).filter(function(c){
    return c.id === entry.customerId; })[0] || null;
  var sub = (state.subscriptions || []).filter(function(x){
    return x.id === entry.sid; })[0] || null;
  /* العميل نفسه اتمسح: الرفض بيتنفذ برضه من لقطة الطلب،
     القرار بيتسجل وبيتنشر إشعاره للعميل المحذوف (مستند
     إشعار بس لفترة الاحتفاظ) بدل ما الطلب المدفوع يختفي
     بصمت. الاشتراك غير الصالح الرفض بيتنفذ عادي كمان */
  var terms = cust && sub && sub.customerId === cust.id &&
    String(sub.status || "") !== "cancelled"
    ? portalRenewalTermsFor(sub, entry.months, entry.price,
        entry.fullPrice)
    : null;
  portalRecordRenewalDecision(entry, "rejected", cust, sub,
    terms, "");
  portalS.lastFingerprint = "";
  portalS.lastCheckAt = 0;
  return portalRejectSaved().then(function(ok){
    if(!ok) return false;
    portalRenewalRemove(id);
    return portalRenewalDelete(password, id).then(function(){
      portalPublishExplicit();
      return true;
    });
  });
  }).catch(function(){
    toast("الرفض ما كملش، الطلب لسه موجود");
    return false;
  }).then(done, function(){ return done(false); });
}
/* حفظ طرق الدفع من الإعدادات: تتزامن مع الفريق وتتنشر في
   مستند كل عميل على طول، فأي تعديل يوصل للعملاء */
function portalSavePaySettings(name, instapay, wallet, contact){
  if(!state) return Promise.resolve(false);
  portalPaySettings();
  state.settings.payName = portalText(
    String(name == null ? "" : name)
      .replace(/[\u200B-\u200F\uFEFF\u2060-\u2069\u061C\u00AD\u202A-\u202E\u206A-\u206F\r\n]/g, "").trim(), 100);
  /* الأطول من 64 يتفرّغ بدل ما يتقص: عنوان إنستاباي طويل
     مقصوص بيبان سليم وهو غلط والعميل يحوّل عليه */
  var ipN = portalNormalizePayNumber(instapay);
  var waN = portalNormalizePayNumber(wallet);
  state.settings.payInstapay = ipN.length <= 64 ? ipN : "";
  state.settings.payWallet = waN.length <= 64 ? waN : "";
  state.settings.forgotContact =
    portalNormalizeForgotContact(contact);
  portalS.lastFingerprint = "";
  portalS.lastInputFingerprint = "";
  portalS.lastCheckAt = 0;
  return saveAndRender("اتحفظت طرق الدفع ✅").then(function(ok){
    if(ok) portalPublishExplicit();
    return ok;
  });
}

/* ---------- واجهة العميل والإعدادات ---------- */
/* كلمة مرور العميل سطر بسيط تحت اسم العميل في تفاصيله
   المفتوحة، من غير حوار إرسال ولا أزرار تحت الكارت (طلب
   أحمد). الضغط على كلمة المرور نفسها بيفتح تعديلها في
   مكانها، والحفظ بيتزامن ويتنشر وكلمة المرور القديمة
   بتبطل تشتغل على طول. */
var portalPasswordEditingId = null;
var portalPasswordDraft = null;
function portalPasswordFocusEdit(id){
  var btns = document.querySelectorAll(
    '[data-action="portal-password-edit"]');
  Array.prototype.forEach.call(btns, function(b){
    if(b.getAttribute("data-id") === id){
      try{ b.focus(); }catch(e){}
    }
  });
}
/* المكتوب في خانة تعديل الباسورد يفضل لو حصل رسم وهي مش
   مركّزة، وEscape يلغي التعديل */
document.addEventListener("input", function(ev){
  if(ev.target && ev.target.id === "portalPasswordInput")
    portalPasswordDraft = ev.target.value;
});
document.addEventListener("keydown", function(ev){
  if(ev.target && ev.target.id === "portalPasswordInput" &&
     (ev.key === "Escape" || ev.keyCode === 27)){
    var id = portalPasswordEditingId;
    portalPasswordEditingId = null;
    portalPasswordDraft = null;
    render();
    portalPasswordFocusEdit(id);
  }
});
function portalSetPassword(c, raw){
  var text = portalNormalizePassword(
    String(raw == null ? "" : raw).trim());
  /* بحروف حقيقية: 5 إيموجي طولها البرمجي 10 لكنها 5 حروف */
  if(Array.from(text).length > 64)
    return { ok:false, error:"كلمة المرور أطول من 64 حرف" };
  if(!portalPasswordValid(text) || Array.from(text).length < 10)
    return { ok:false, error:"كلمة المرور 10 حروف أو أكثر" };
  /* الدخول بالرقم + كلمة المرور معاً، فالتصادم اللي يمنع
     النشر هو نفس الرقم الدولي + نفس كلمة المرور لعميل تاني */
  var phone = normalizePhone(c.phone);
  if(phone && phone.length >= 8 && phone.length <= 15){
    var taken = (state.customers || []).some(function(x){
      return x !== c && normalizePhone(x.phone) === phone &&
        portalNormalizePassword(x.portalPassword) === text;
    });
    if(taken)
      return { ok:false, error:"مستخدمة لعميل تاني بنفس الرقم" };
  }
  /* حفظ نفس القيمة زي ما هي ما يجدّدش ختم التغيير: ختم
     جديد على قيمة قديمة كان بيهزم تغيير باسورد حقيقي من
     العميل على جهاز تاني في الدمج ويرجّع القديمة */
  if(portalNormalizePassword(c.portalPassword) === text){
    c.portalPassword = text;
    delete c.portalCode;
    delete c.portalLegacyCode;
    delete c.portalCodeMigratedAt;
    return { ok:true, password:text };
  }
  portalRememberPrevPassword(c, c.portalPassword, text);
  c.portalPassword = text;
  /* ختم التغيير: دمج/نشر جهاز أقدم ما يرجّعش القديمة */
  c.portalPasswordU = Math.max(
    typeof syncNowMs === "function" ? syncNowMs() : Date.now(),
    num(c.portalPasswordU) + 1);
  delete c.portalCode;
  delete c.portalLegacyCode;
  delete c.portalCodeMigratedAt;
  return { ok:true, password:text };
}
/* نسخ كلمة مرور العميل بضغطة زر (طلب أحمد 2026-12-31):
   Clipboard لو متاح، وبديل textarea قديم لWebView أندرويد 9،
   نفس نمط نسخ رقم الدفع في تطبيق العميل بالظبط */
function portalCopyFallback(text){
  var area = null;
  var prevFocus = (typeof document !== "undefined")
    ? document.activeElement : null;
  try{
    area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    if(area.setSelectionRange) area.setSelectionRange(0, text.length);
    var ok = document.execCommand && document.execCommand("copy");
    return !!ok;
  }catch(e){ return false; }
  finally{
    if(area && area.parentNode) area.parentNode.removeChild(area);
    if(prevFocus && prevFocus !== area &&
       prevFocus !== document.body &&
       typeof prevFocus.focus === "function" &&
       document.activeElement !== prevFocus){
      try{ prevFocus.focus(); }catch(e2){}
    }
  }
}
function portalCopyText(text){
  text = String(text == null ? "" : text);
  try{
    if(typeof navigator !== "undefined" && navigator.clipboard &&
       typeof navigator.clipboard.writeText === "function")
      return navigator.clipboard.writeText(text).then(
        function(){ return true; },
        function(){ return portalCopyFallback(text); });
  }catch(e){}
  return Promise.resolve(portalCopyFallback(text));
}
function portalPasswordCopyBtnHtml(password, name){
  if(!password) return "";
  return '<button class="btn btn-sm" type="button" ' +
    'data-action="portal-password-copy" data-pw="' +
    esc(password) + '" aria-label="نسخ كلمة مرور ' +
    esc(name || "") + '" style="min-height:44px">نسخ</button>';
}
function portalPasswordLineHtml(c){
  if(!portalEnabled()) return "";
  /* كلمة مرور ناقصة/تالفة ما تبانش فاضية أبداً: تتولد
     ابتدائية 10 حروف وتظهر، وبتتحفظ مع أول حفظ/مزامنة
     جاية. الصالحة ما بتتلمسش */
  if(!portalPasswordValid(c.portalPassword)){
    var phone = normalizePhone(c.phone);
    var clash = function(pw){
      return !!phone && (state.customers || []).some(function(x){
        return x !== c && normalizePhone(x.phone) === phone &&
          portalNormalizePassword(x.portalPassword) === pw;
      });
    };
    do{ c.portalPassword = portalNewPassword(); }
    while(clash(c.portalPassword));
    c.portalPasswordU = Math.max(
      typeof syncNowMs === "function" ? syncNowMs() : Date.now(),
      num(c.portalPasswordU) + 1);
  }
  /* المعروض هو الصورة اللي العميل بيدخل بيها فعلاً */
  var shownPassword = portalNormalizePassword(c.portalPassword);
  /* من غير رقم واتساب صالح العميل مش هيقدر يدخل My
     Subscriptions أصلاً (الدخول بالرقم وكلمة المرور معاً)،
     فكلمة المرور ما تبانش من غير التنبيه ده */
  var custPhoneNorm = normalizePhone(c.phone);
  var noPhoneWarn = (!custPhoneNorm ||
      custPhoneNorm.length < 8 || custPhoneNorm.length > 15)
    ? '<span class="meta" style="display:block;margin-top:4px;' +
      'color:var(--red);font-weight:700">' +
      '⚠️ من غير رقم مش هيقدر يدخل</span>'
    : "";
  if(portalPasswordEditingId === c.id){
    return '<span class="meta" style="display:flex;align-items:center;gap:8px;' +
      'flex-wrap:wrap;margin-top:6px">كلمة المرور:' +
      '<input id="portalPasswordInput" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" ' +
      'autocomplete="off" maxlength="128" dir="ltr" value="' +
      esc(portalPasswordDraft != null
        ? portalPasswordDraft : (shownPassword || "")) +
      '" aria-label="كلمة المرور" ' +
      'style="width:170px;max-width:100%;padding:7px 10px;' +
      'border:1.5px solid var(--line);' +
      'border-radius:11px;background:var(--surface2);color:inherit;' +
      'font:inherit;font-weight:800;text-align:center;min-height:44px">' +
      '<button class="btn btn-sm btn-primary" type="button" ' +
      'data-action="portal-password-save" data-id="' + esc(c.id) + '">حفظ</button>' +
      '<button class="btn btn-sm" type="button" ' +
      'data-action="portal-password-cancel" data-id="' + esc(c.id) + '">إلغاء</button>' +
      "</span>" + noPhoneWarn;
  }
  return '<span class="meta" style="display:flex;align-items:center;' +
    'gap:8px;flex-wrap:wrap;margin-top:6px">كلمة المرور: ' +
    '<button type="button" data-action="portal-password-edit" data-id="' +
    esc(c.id) + '" aria-label="تعديل كلمة مرور ' + esc(c.name) + '" ' +
    'style="background:none;border:none;padding:10px 8px;margin:0;' +
    'min-height:44px;display:inline-flex;align-items:center;gap:4px;font:inherit;' +
    'color:inherit;cursor:pointer"><strong dir="ltr">' +
    esc(shownPassword || "") + "</strong> ✏️</button>" +
    portalPasswordCopyBtnHtml(shownPassword, c.name) + "</span>" +
    noPhoneWarn;
}
function portalCardHtml(){
  if(!state) return "";
  var on = portalEnabled();
  var pay = portalPaySettings();
  return settingsSection("portal", "📱", "متابعة العملاء وطرق الدفع",
    '<p class="meta">' + esc(on
      ? (portalS.statusText || "شغالة") : "موقوفة") + "</p>" +
    '<button class="btn btn-block' + (on ? " btn-danger" : " btn-primary") +
    '" type="button" data-action="portal-toggle" style="margin-top:10px">' +
    (on ? "إيقاف" : "تشغيل") + "</button>" +
    '<hr class="settings-divider">' +
    '<div class="title-line" style="margin-bottom:10px">💳 طرق الدفع</div>' +
    '<form data-form="pay-settings">' +
      '<div class="field"><label for="payNameInput">الاسم</label>' +
      '<input id="payNameInput" type="text" maxlength="100" value="' +
        esc(pay.name) + '"></div>' +
      '<div class="field"><label for="payInstapayInput">إنستا باي</label>' +
      '<input id="payInstapayInput" type="text" dir="ltr" ' +
        'autocapitalize="off" autocorrect="off" spellcheck="false" ' +
        'maxlength="128" value="' + esc(pay.instapay) + '"></div>' +
      '<div class="field"><label for="payWalletInput">المحفظة</label>' +
      '<input id="payWalletInput" type="tel" dir="ltr" autocomplete="tel" ' +
        'maxlength="128" value="' + esc(pay.wallet) + '"></div>' +
      '<div class="field"><label for="forgotContactInput">' +
        'متابعة العملاء لنا</label>' +
      /* من غير maxlength: لينك أطول من 500 كان بيتقص بصمت
         قبل فحص الحفظ فيتحفظ مقصوص من غير تحذير «مش مظبوط» */
      '<input id="forgotContactInput" type="text" dir="ltr" ' +
        'autocapitalize="off" autocorrect="off" spellcheck="false" ' +
        'placeholder="01… أو facebook.com/…" value="' +
        esc(pay.contact) + '"></div>' +
      '<button class="btn btn-primary btn-block" type="submit">حفظ</button>' +
    "</form>");
}
/* نشر صريح من زرار (إيقاف/تشغيل المتابعة أو حفظ كلمة مرور): لو
   المزامنة شغالة الطريق العادي syncNow وبينشر بعدها. ولو
   المزامنة موقوفة يدوياً syncNow ما بيعملش حاجة، فإيقاف
   المتابعة كان بيعد بمسح المنشور وما يمسحش، وتغيير كلمة المرور
   ما يتنشرش والقديمة تفضل شغالة. وقتها بننشر مباشرة بكلمة
   المزامنة المحفوظة، والخطأ بيبان في حالة المتابعة */
function portalPublishExplicit(){
  var password = state && state.settings &&
    state.settings.syncPassword;
  if(typeof syncEnabled === "function" && syncEnabled()){
    if(typeof syncNow === "function") syncNow();
    return;
  }
  if(!password) return;
  portalPublish(password, true).then(function(){
    if(typeof render === "function") render();
  }, function(){
    if(typeof render === "function") render();
  });
}
/* تنقل لأي شاشة (بما فيها رجوع للتجديدات) بيصفّر
   «عرض الكل» قبل ما التنقل يرسم، فالشاشة ترجع لأحدث 10 */
document.addEventListener("click", function(ev){
  var el = ev.target && ev.target.closest
    ? ev.target.closest("[data-action]") : null;
  if(el && el.getAttribute("data-action") === "nav")
    portalRenewalHistoryReset();
}, true);
document.addEventListener("click", function(ev){
  var el = ev.target && ev.target.closest
    ? ev.target.closest("[data-action]") : null;
  if(!el || !state) return;
  var action = el.getAttribute("data-action");
  var id = el.getAttribute("data-id");
  if(action === "portal-password-copy"){
    portalCopyText(el.getAttribute("data-pw") || "").then(function(ok){
      toast(ok ? "اتنسخ ✅" : "ما اتنسخش، انسخها يدوي");
    });
  }
  else if(action === "portal-password-edit"){
    portalPasswordEditingId = id;
    portalPasswordDraft = null;
    render();
    var input = document.getElementById("portalPasswordInput");
    if(input){ input.focus(); if(input.select) input.select(); }
  }
  else if(action === "portal-password-cancel"){
    portalPasswordEditingId = null;
    portalPasswordDraft = null;
    render();
    portalPasswordFocusEdit(id);
  }
  else if(action === "portal-password-save"){
    /* ضغطة مزدوجة على حفظ كلمة المرور ما تحفظش مرتين:
       الزرار يتعطّل باين لحد ما الحفظ يخلص */
    if(el.disabled || portalPasswordSaveBusy) return;
    var cust = (state.customers || []).filter(function(x){
      return x.id === id; })[0];
    var field = document.getElementById("portalPasswordInput");
    if(!cust || !field) return;
    var result = portalSetPassword(cust, field.value);
    if(!result.ok){ toast(result.error); field.focus(); return; }
    portalPasswordSaveBusy = true;
    el.disabled = true;
    portalPasswordEditingId = null;
    portalPasswordDraft = null;
    /* الحفظ بيطبع السجل للمزامنة، والمزامنة بعدها بتنشر كلمة
       المرور الجديدة وتمسح مستند القديمة، فتبطل تشتغل على طول */
    var pwSaveDone = function(saved){
      portalPasswordSaveBusy = false;
      el.disabled = false;
      if(saved) portalPublishExplicit();
    };
    try{
      saveAndRender("اتغيرت كلمة المرور ✅")
        .then(pwSaveDone, function(){ pwSaveDone(false); });
    }catch(e){
      portalPasswordSaveBusy = false;
      el.disabled = false;
      throw e;
    }
  }
  else if(action === "renewal-confirm"){
    portalConfirmRenewal(id);
  }
  else if(action === "renewal-reject"){
    portalRejectRenewal(id);
  }
  else if(action === "renewal-history-all"){
    portalRenewalHistoryAll = true;
    portalRenewalHistoryAllFor =
      (typeof renewSearch === "string") ? renewSearch : "";
    portalRenewalHistoryAllState = state;
    render();
  }
  else if(action === "renewal-history-less"){
    portalRenewalHistoryReset();
    render(); window.scrollTo(0, 0);
  }
  else if(action === "renewal-history-toggle"){
    portalRenewalHistoryToggle(id);
    render();
  }
  else if(action === "portal-toggle"){
    /* ضغطة مزدوجة سريعة ما تقلبش التشغيل إيقاف، والنشر
       بعد نجاح الحفظ بس: فشل الحفظ بيرجع الحالة محلياً
       فالمنشور ما يتمسحش من وراه */
    if(portalToggleBusy) return;
    var turningOn = !portalEnabled();
    var apply = function(){
      if(portalToggleBusy) return;
      portalToggleBusy = true;
      el.disabled = true;
      state.settings.portalEnabled = turningOn;
      portalS.lastFingerprint = "";
      var toggleDone = function(ok){
        portalToggleBusy = false;
        el.disabled = false;
        if(ok) portalPublishExplicit();
      };
      try{
        saveAndRender(turningOn ? "اشتغلت متابعة العملاء ✅"
                                : "وقفت متابعة العملاء")
        .then(toggleDone, function(){ toggleDone(false); });
      }catch(e){
        portalToggleBusy = false;
        el.disabled = false;
        throw e;
      }
    };
    if(turningOn) apply();
    else openConfirm("إيقاف",
      "العملاء مش هيشوفوا اشتراكاتهم. متأكد؟",
      "إيقاف", apply);
  }
});

/* حفظ طرق الدفع من الإعدادات */
document.addEventListener("submit", function(ev){
  var form = ev.target;
  if(!form || !form.getAttribute ||
     form.getAttribute("data-form") !== "pay-settings" || !state)
    return;
  ev.preventDefault();
  if(form.dataset.submitting === "1") return;
  form.dataset.submitting = "1";
  var payBtn = form.querySelector('[type="submit"]');
  var payWasFocused = !!payBtn &&
    document.activeElement === payBtn;
  if(payBtn) payBtn.disabled = true;
  function payRelease(){
    delete form.dataset.submitting;
    if(payBtn) payBtn.disabled = false;
    if(payWasFocused && payBtn && payBtn.focus &&
       form.isConnected !== false &&
       (!document.contains || document.contains(form))){
      try{ payBtn.focus(); }catch(e){}
    }
    payWasFocused = false;
  }
  var name = document.getElementById("payNameInput");
  var instapay = document.getElementById("payInstapayInput");
  var wallet = document.getElementById("payWalletInput");
  var contact = document.getElementById("forgotContactInput");
  /* رقم دفع ناقص/غلط بيتنشر للعملاء زي ما هو والعميل
     يحوّل عليه، ومسح الرقمين بيوقف تجديد الكل بصمت:
     أول ضغطة تحذّر والتانية تحفظ بنفس القيم */
  var payWarn = [];
  var instaN = portalNormalizePayNumber(
    instapay ? instapay.value : "");
  var walletN = portalNormalizePayNumber(
    wallet ? wallet.value : "");
  function payPhoneOk(v){
    /* العاري القصير (8/9 أرقام) محفظة ناقصها رقم مش رقم
       دولي، كان بيتحفظ ويتنشر بلا تحذير و«نسيت كلمة
       المرور» يروح لرقم غلط: المصري 01… ‏11 رقم، والدولي
       الصريح +/00 أو العاري 10 أرقام فأكتر بس */
    return /^01\d{9}$/.test(v) ||
      /^\+[1-9]\d{7,14}$/.test(v) ||
      /^00[1-9]\d{7,13}$/.test(v) ||
      /^[1-9]\d{9,14}$/.test(v);
  }
  if(instaN.length > 64 || walletN.length > 64)
    payWarn.push("رقم/عنوان الدفع أطول من 64 حرف، " +
      "هيتفرّغ بدل ما يتقص غلط");
  if(!instaN && !walletN)
    payWarn.push("الرقمين فاضيين، العملاء مش هيطلبوا تجديد");
  if(walletN && !payPhoneOk(walletN))
    payWarn.push("رقم المحفظة «" + walletN +
      "» شكله مش رقم موبايل مظبوط");
  if(instaN && !payPhoneOk(instaN) &&
     !/^[^\s@]+@[^\s@]+$/.test(instaN))
    payWarn.push("إنستاباي «" + instaN +
      "» شكله مش رقم ولا عنوان مظبوط");
  var contactRaw = contact ? contact.value.trim() : "";
  if(contactRaw &&
     !portalNormalizeForgotContact(contactRaw))
    payWarn.push("متابعة العملاء لنا مش مظبوطة، " +
      "هيتفرّغ والعميل هيروح لرقم المحفظة");
  if(payWarn.length && typeof warnBeforeSave === "function" &&
     !warnBeforeSave(form,
       "pay-settings|" + (name ? name.value : "") + "|" + instaN + "|" + walletN + "|" + contactRaw,
       payWarn.join("، "), "حفظ", "احفظ")){
    payRelease(); return;
  }
  var payP;
  try{
    payP = portalSavePaySettings(name ? name.value : "",
      instapay ? instapay.value : "", wallet ? wallet.value : "",
      contactRaw);
  }catch(e){ payRelease(); throw e; }
  if(payP && payP.then) payP.then(payRelease, payRelease);
  else payRelease();
});

/* كتابة كلمة المرور: المسافات جواها مسموحة، ومسافات
   الطرفين بتتقص وقت الحفظ، وEnter بيحفظ */
document.addEventListener("input", function(ev){
  var el = ev.target;
  if(!el || el.id !== "portalPasswordInput") return;
  /* الحد أوسع من 64 عشان لصق مسافة + باسورد 64 ما يتقصش
     قبل قص الطرفين؛ التحقق 10-64 بعد التطبيع وقت الحفظ */
  el.value = String(el.value || "").slice(0, 128);
});
document.addEventListener("keydown", function(ev){
  var el = ev.target;
  if(!el || el.id !== "portalPasswordInput" || ev.key !== "Enter") return;
  ev.preventDefault();
  var save = document.querySelector(
    '[data-action="portal-password-save"]');
  if(save) save.click();
});

/* المزامنة موقوفة يدوياً: أي محاولة مزامنة (syncNow) لازم
   على الأقل تنشر المتابعة (أو تمسحها لو موقوفة)، وإلا تعديل
   عادي زي حذف عميل ما يوصلش والمنشور القديم يفضل شغال.
   النشر هنا من غير إجبار، فالبصمة بتخليه سرد واحد وبعدها
   تخطي 10 دقايق زي النشر العادي، ومش بيشتغل لو المزامنة
   شغالة أو مفيش كلمة محفوظة */
if(typeof syncNow === "function" && !syncNow.__portalOffWrapped){
  var portalOrigSyncNow = syncNow;
  var portalWrappedSyncNow = function(){
    if(state && state.settings && state.settings.syncPassword &&
       typeof syncEnabled === "function" && !syncEnabled()){
      return portalPublish(state.settings.syncPassword, false)
        .then(function(){ return false; },
          function(){ return false; });
    }
    return portalOrigSyncNow.apply(this, arguments);
  };
  portalWrappedSyncNow.__portalOffWrapped = true;
  syncNow = portalWrappedSyncNow;
}

/* للاختبارات بس */
var __portal = {
  docId:portalDocId,
  desiredDocs:portalDesiredDocs,
  customerData:portalCustomerData, publish:portalPublish,
  publishPublicContact:portalPublishPublicContact,
  enabled:portalEnabled, newPassword:portalNewPassword,
  setPassword:portalSetPassword,
  passwordLineHtml:portalPasswordLineHtml,
  copyText:portalCopyText,
  passwordCopyBtnHtml:portalPasswordCopyBtnHtml,
  processPwChanges:portalProcessPwChanges,
  processRenewals:portalProcessRenewals,
  renewals:function(){ return portalRenewalsList.slice(); },
  renewalsCardHtml:portalRenewalsCardHtml,
  renewalsViewHtml:portalRenewalsViewHtml,
  renewalHistoryHtml:portalRenewalHistoryHtml,
  toggleRenewalHistory:portalRenewalHistoryToggle,
  renewalSearchMatch:portalRenewalSearchMatch,
  renewalWaHtml:portalRenewalWaHtml,
  renewalLog:portalRenewalLogList,
  noticesFor:portalNoticesFor,
  renewalsPendingCount:portalRenewalsPendingCount,
  updateRenewalsBadge:portalUpdateRenewalsBadge,
  confirmRenewal:portalConfirmRenewal,
  rejectRenewal:portalRejectRenewal,
  paySettings:portalPaySettings,
  savePaySettings:portalSavePaySettings,
  renewalPriceFor:portalRenewalPriceFor,
  renewalTermsFor:portalRenewalTermsFor,
  platformOptions:portalPlatformOptions,
  subOptions:portalSubOptions,
  setEditing:function(id){ portalPasswordEditingId = id; },
  status:function(){ return portalS; }
};

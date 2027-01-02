
"use strict";
/* KYVARA — بسيط: حساباتي الرئيسية + عملائي.
   البيانات مشفرة على الجهاز: AES-256-GCM، والمفتاح ملفوف
   بكلمة المرور عبر PBKDF2. تقويم جوجل للحسابات الرئيسية بس.
   المزامنة اختيارية ومشفرة بكلمة المرور الموحدة. */
var PBKDF2_ITER = 310000;
var DB_NAME = "socialdeals-db", DB_STORE = "kv", VAULT_KEY = "vault";
/* ترحيل من اسم قاعدة البيانات القديم: البيانات بتتنقل للاسم الجديد
   أول فتح، والقديمة بتتمسح بعد نجاح النقل. */
var OLD_DB_NAME = ["sub","manager","-db"].join("");


/* كل كلمات السر باينة على طول بطلب أحمد، من غير علامة عين */
var vaultRecord = null, dataKey = null, state = null;
var lastSaveContextStale = false;
/* عدّاد نسخة البيانات: بيزيد مع كل حفظ (persist) وكل تطبيع
   كامل (فتح/استيراد/تطبيق مزامنة)، وكاش المالية في app5
   بيتبني عليه فأي تغيير بيانات يبطل الكاش فوراً */
var dataVersion = 0;
function bumpDataVersion(){ dataVersion++; }
var currentView = "home";
/* موضع مدخل السجل الحالي: التقديم لتبويب من الرئيسية
   غير مدخل تبويب قديم تحتها من قبل القفل، وpopstate
   وحده ما بيفرّقش بينهم */
var _histSeq = 0, _histPos = 0;
var importing = false, idleTimer = null, confirmCallback = null, authMessage = "";
/* حالة تحميل الخزنة: شاشة إنشاء كلمة سر جديدة متظهرش غير لو اتأكدنا
   إن مفيش خزنة أصلاً، مش لو القراءة فشلت. */
var vaultLoaded = false, vaultLoadError = false;
var persistPending = 0, lockPending = false;
var accSearch = "", custSearch = "", expSearch = "", renewSearch = "";

/* ---------- أدوات ---------- */
function $(s, r){ return (r||document).querySelector(s); }
function $all(s, r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); }
/* عوازل/قلب اتجاه ملصوقة في اسم من واتساب ما تعكسش النص
   اللي بعدها على الشاشة: بتتشال من العرض ومن الإدخال،
   وعوازل التاريخ \u2066..\u2069 بتفضل زي ما هي */
function stripBidiControls(s){
  return String(s==null?"":s)
    .replace(/[\u202A-\u202E\u206A-\u206F\u061C]/g, "");
}
function esc(s){
  return stripBidiControls(s).replace(/[&<>"']/g, function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
  });
}
function uid(){
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2,10);
}
/* حرف surrogate وحيد من استيراد/مزامنة بيوقع encodeURIComponent
   بـURIError ويقفل الشاشة: يتشال قبل أي ترميز أو عرض */
function cleanLoneSurrogates(s){
  s = String(s == null ? "" : s);
  /* مفيش surrogates أصلاً (الغالبية العظمى): ترجع زي ما هي
     من غير لف حرف حرف وبناء نص جديد، ودي بتتنادى على كل
     نص في التطبيع والعرض والترميز */
  if(!/[\uD800-\uDFFF]/.test(s)) return s;
  var out = "";
  for(var i = 0; i < s.length; i++){
    var c = s.charCodeAt(i);
    if(c >= 0xD800 && c <= 0xDBFF){
      var d = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
      if(d >= 0xDC00 && d <= 0xDFFF){ out += s[i] + s[i + 1]; i++; }
    }else if(c < 0xDC00 || c > 0xDFFF) out += s[i];
  }
  return out;
}
function encUri(s){ return encodeURIComponent(cleanLoneSurrogates(s)); }
function num(v){
  /* الرقم الجاهز يرجع زي ما هو: parseFloat على رقم بيحوّله
     لنص ويرجّعه، ودي بتتنادى عشرات آلاف المرات في المالية */
  if(typeof v === "number") return isFinite(v) ? v : 0;
  /* لصق من ويب/إكسل: حرف خفي أو شرطة ناقص يونيكود أو مسافة
     ضيقة فاصلة آلاف («1\u202F500») ما تقصش المبلغ عند أول رقم */
  if(typeof v === "string")
    v = v.replace(/[\u200B-\u200F\uFEFF\u2060-\u2069\u061C\u00AD\u202A-\u202E\u206A-\u206F]/g, "").replace(/\u2212/g, "-")
         .replace(/[\u202F\u2009]/g, " ");
  /* أرقام عربية/فارسية كنص (استيراد/مزامنة) بتتحول زي الهاتف
     والكود والبحث، وإلا سعر «١٠٠» كان بيتصفّر في المالية.
     فاصلة الآلاف («1,500» أو «١٬٥٠٠») مش علامة عشرية:
     parseFloat كان بيقراها 1 ويمسح باقي المبلغ بصمت.
     الفاصلة اللي بعدها 3 أرقام بالظبط هي فاصلة آلاف.
     وغيرها فاصلة عشرية («12,5» = 12.5)، ولو النقطة والفاصلة
     مع بعض («1.500,50» أو «1,500.50») آخر واحدة فيهم هي
     العشرية والتانية فاصلة آلاف */
  if(typeof v === "string" &&
     (/[٠-٩۰-۹０-９٫٬,]/.test(v) || /\d[ \u00A0]\d/.test(v))){
    v = latinDigits(v);
    /* «1.500٫50» و«1,500٫50»: اللي قبل ٫ فاصلة آلاف،
       وإلا تحويل ٫ لنقطة يخلي نقطتين وparseFloat يقص الباقي */
    if(v.indexOf("٫") >= 0)
      v = v.replace(/[,.](?=\d{3}(?:\D|$))/g, "");
    v = v.replace(/٫/g, ".").replace(/٬/g, "");
    /* مسافة/مسافة غير منكسرة فاصلة آلاف («1 500» = 1500):
       3 أرقام بالظبط بعدها زي فاصلة الآلاف، وغيرها مش آلاف */
    v = v.replace(/(\d)[ \u00A0](?=\d{3}(?:\D|$))/g, "$1");
    if(v.indexOf(",") >= 0 && v.indexOf(".") >= 0){
      if(v.lastIndexOf(",") > v.lastIndexOf("."))
        v = v.replace(/\./g, "").replace(/,([^,]*)$/, ".$1");
      else
        v = v.replace(/,/g, "");
    } else if(v.indexOf(",") >= 0){
      v = v.replace(/(\d),(?=\d{3}(?:\D|$))/g, "$1");
      if(v.indexOf(",") >= 0)
        v = v.replace(/,/g, function(c, off, whole){
          return off === whole.lastIndexOf(",") ? "." : ""; });
    }
  }
  var n = parseFloat(v);
  return isFinite(n) ? n : 0;
}
function toast(msg){
  var t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(function(){ t.classList.remove("show"); }, 2800);
}
var moneyCache = Object.create(null);
function money(n){
  var cur = String((state && state.settings.currency) || "جنيه")
    .replace(/[\u202A-\u202E\u2066-\u2069\u206A-\u206F\u061C]/g, "");
  var raw = typeof n === "number" ? n : num(n);
  /* مبلغ عبثي من استيراد (1e308) جمعه بيطلع Infinity:
     العرض يتقص عند سقف بدل «0» في مربع و«∞» في التاني */
  if(!isFinite(raw)) raw = raw < 0 ? -1e15 : 1e15;
  var v = Math.round(Math.max(-1e15, Math.min(1e15, raw))*100)/100;
  if(v === 0) v = 0; /* ‎-0 من جمع كسور: ما يتعرضش «-0» ولا يسمّم الكاش */
  var key = cur + "|" + v;
  if(moneyCache[key] == null){
    /* سقف للكاش: مبالغ مختلفة بلا نهاية ما تكبّرش الذاكرة */
    if(Object.keys(moneyCache).length >= 500)
      moneyCache = Object.create(null);
    /* السالب في RTL: علامة LRM قبل الرقم عشان الشرطة تفضل
       على شماله وما تتعكسش على الطرف التاني من المبلغ */
    moneyCache[key] = (v < 0 ? "\u200E" : "") +
      v.toLocaleString("en-US",{maximumFractionDigits:2}) + " " + cur;
  }
  return moneyCache[key];
}

/* مبلغ 7 أرقام أو أكتر (مليون وطالع): غالباً صفر زيادة
   بالغلط، فالحفظ يقف ويسأل قبل ما يتسجل في المالية */
function isBigAmount(v){ return Math.abs(num(v)) >= 1000000; }
/* مبلغ أكبر من سقف التخزين 1e15: بيترفض صراحة قبل تحذير
   المبلغ الكبير، بدل ما يتقص أو يتصفّر بصمت (400 رقم
   parseFloat بتاعها Infinity وnum بترجعها صفر). أرقام
   كتير بعد شيل الأصفار اللي في الأول معناها مبلغ عبثي
   مهما كانت الفواصل، لأن الكسور المسموحة خانتين بس */
function moneyTooBig(raw){
  var t = latinDigits(String(raw == null ? "" : raw).trim());
  if(!t) return false;
  if(Math.abs(num(t)) > 1e15) return true;
  var digits = t.replace(/\D/g, "").replace(/^0+/, "");
  return digits.length > 18;
}
/* خانة فلوس مكتوب فيها كلام مش رقم («abc» أو «150 جنيه»):
   num كان بيحوّلها صفر أو يقرأ أول رقم ويسيب الباقي بصمت.
   الفاضية سليمة هنا، وكل نموذج بيقرر هي مطلوبة ولا لا */
function moneyTextOk(raw){
  var t = String(raw == null ? "" : raw).trim()
    .replace(/[\u200B-\u200F\uFEFF\u2060-\u2069\u061C\u00AD\u202A-\u202E\u206A-\u206F]/g, "").replace(/\u2212/g, "-")
    .replace(/[\u202F\u2009]/g, " ");
  if(!t) return true;
  /* صيغة مبلغ واحدة سليمة بس، بنفس معنى num بالظبط:
     أرقام عربي/فارسي/عريضة، فاصلة آلاف سليمة التجميع
     (1,500 و1 500 و١٬٥٠٠ و1.500,50 و1,500.50) أو علامة
     عشرية واحدة (150.5 و12,5 و١٢٫٥)، وإشارة واحدة في الأول
     عشان فحص السالب اللي بعدها يقول رسالته. المشوّه زي
     «150-200» و«150/2» و«12..5» و«1_500» و«1 50» و«--5»
     و«150.50.50» بيترفض بدل ما num يقرأ أوله ويسيب الباقي */
  t = latinDigits(t);
  if(!/^[+-]?[0-9.,٫٬ \u00A0]+$/.test(t) ||
     !/[0-9]/.test(t)) return false;
  if(moneyTooBig(t)) return false;
  /* أكتر من خانتين عشريتين («100.004») دين تحت القرش ما
     بيبانش في العرض ويفضل باقي وهمي، فبيترفض من الخانة.
     العلامة العشرية هي نفس اللي num بيقراها: ٫ لو موجودة،
     وآخر علامة لو النقطة والفاصلة مع بعض، وفاصلة واحدة
     بعدها 3 أرقام تجميعها سليم هي آلاف مش عشرية. البيانات
     المنشورة/المستوردة ما بتعديش من هنا وتقريبها زي ما هو */
  var _dec = null, _s0 = t.replace(/^[+-]/, "");
  if(_s0.indexOf("٫") >= 0)
    _dec = _s0.slice(_s0.lastIndexOf("٫") + 1);
  else if(_s0.indexOf(".") >= 0 && _s0.indexOf(",") >= 0)
    _dec = _s0.slice(Math.max(_s0.lastIndexOf("."),
      _s0.lastIndexOf(",")) + 1);
  else if(_s0.indexOf(",") >= 0){
    if(/^\d{1,3}(,\d{3})+$/.test(_s0)) _dec = "";
    else _dec = _s0.slice(_s0.lastIndexOf(",") + 1);
  } else if(_s0.indexOf(".") >= 0)
    _dec = _s0.slice(_s0.lastIndexOf(".") + 1);
  if(_dec != null && /^\d+$/.test(_dec) && _dec.length > 2)
    return false;
  var s = t.replace(/^[+-]/, "");
  if(/[\u00A0 ]/.test(s))
    return /^\d{1,3}([ \u00A0]\d{3})+([.,٫]\d+)?$/.test(s);
  if(s.indexOf("٬") >= 0)
    return /^\d{1,3}(٬\d{3})+([.,٫]\d+)?$/.test(s);
  if(s.indexOf("٫") >= 0)
    /* «150٫» زي «150.» و«150,» بالظبط، وnum بيقراها 150 */
    return /^\d+٫\d*$/.test(s) || /^٫\d+$/.test(s) ||
      /^\d{1,3}(,\d{3})+٫\d*$/.test(s) ||
      /^\d{1,3}(\.\d{3})+٫\d*$/.test(s);
  var hasDot = s.indexOf(".") >= 0, hasComma = s.indexOf(",") >= 0;
  if(hasDot && hasComma)
    return /^\d{1,3}(,\d{3})+\.\d+$/.test(s) ||
      /^\d{1,3}(\.\d{3})+,\d+$/.test(s);
  if(hasComma){
    if(s.indexOf(",") !== s.lastIndexOf(","))
      return /^\d{1,3}(,\d{3})+$/.test(s) ||
        /^\d{1,3}(,\d{3})+,\d{1,2}$/.test(s);
    /* فاصلة واحدة وبعدها 3 أرقام: num بيقراها آلاف، فالتجميع
       لازم يكون سليم (1,500)؛ «1234,500» و«0,500» ملتبسة
       وبتترفض بدل ما تتسجل بألف ضعف قصدها */
    var parts = s.split(",");
    if(parts[1].length === 3 &&
       (parts[0].length > 3 || parts[0] === "0")) return false;
    /* «,5» و«150,» زي «.5» و«150.» بالظبط، وnum بيقراهم
       كده فعلاً؛ «0,500» الملتبسة فوق لسه مرفوضة */
    return /^\d+,\d*$/.test(s) || /^,\d+$/.test(s);
  }
  if(hasDot)
    return /^\d+\.\d*$/.test(s) || /^\.\d+$/.test(s);
  return /^\d+$/.test(s);
}
/* تحذير قبل الحفظ بنفس أسلوب باقي التحذيرات: أول ضغطة
   توقف وتقول السبب، والتانية بنفس القيم بالظبط تحفظ.
   تغيير أي قيمة بعد التحذير يرجّع التحذير من جديد لأن
   المفتاح شايل القيم نفسها */
function warnBeforeSave(form, key, msg, pressWord, btnWord){
  if(!form || !form.dataset) return true;
  /* أكتر من تحذير ممكن يقفوا في نفس النموذج ورا بعض (تكرار
     حساب + نقل منصة، مبلغ كبير + تواريخ فترات): التأكيدات
     بتتخزن خريطة مفاتيح، مش خانة واحدة، وإلا كل تحذير يمسح
     تأكيد اللي قبله والحفظ ما يتمش أبداً مهما اتضغط */
  var seen = {};
  try{ seen = JSON.parse(form.dataset.warnConfirmedMap || "{}") || {}; }
  catch(e){ seen = {}; }
  var now = Date.now();
  /* دوسة مزدوجة بالغلط ما تعديش التحذير: التأكيد لازم
     ييجي بعد ما التحذير يتلحق يتشاف (600ms على الأقل) */
  if(Object.prototype.hasOwnProperty.call(seen, key)){
    var elapsed = now - Math.min(num(seen[key]),
      num(form.dataset.warnAt) || num(seen[key]));
    /* تأكيد أقدم من 5 دقائق ما يعديش: النافذة اتسابت مفتوحة
       ورجع بعد فترة، فالتحذير يظهر من جديد قبل الحفظ */
    if(elapsed <= 300000) return elapsed >= 600;
    delete seen[key];
  }
  seen[key] = now;
  form.dataset.warnConfirmed = key;
  form.dataset.warnAt = String(now);
  /* تنضيف: تأكيد أقدم من 5 دقائق أو مفاتيح زيادة عن آخر 8
     ما يفضلوش، فالرجوع لقيم قديمة بعد فترة يرجّع التحذير */
  Object.keys(seen).forEach(function(k){
    if(now - num(seen[k]) > 300000) delete seen[k];
  });
  var keys = Object.keys(seen);
  if(keys.length > 8){
    keys.sort(function(a, b){ return num(seen[a]) - num(seen[b]); });
    keys.slice(0, keys.length - 8).forEach(function(k){ delete seen[k]; });
  }
  form.dataset.warnConfirmedMap = JSON.stringify(seen);
  toast("\u26a0\ufe0f " + msg + " \u2014 لو متأكد اضغط " +
    (pressWord || "حفظ") + " تاني");
  var btn = form.querySelector
    ? form.querySelector('[type="submit"]') : null;
  if(btn) btn.textContent = (btnWord || "احفظ") + " رغم كده";
  return false;
}
/* نفس حارس 600ms لباقي تحذيرات «اضغط حفظ تاني» اللي بره
   warnBeforeSave: أول مرة تسجّل المفتاح وختم وقته وترجع
   false، والتأكيد بنفس المفتاح ما يعديش غير بعد ما التحذير
   يتلحق يتشاف، فالدوسة المزدوجة ما تتعداش أي تحذير */
function warnConfirmedReady(form, field, key){
  if(!form || !form.dataset) return true;
  if(form.dataset[field] === key){
    var elapsed = Date.now() - num(form.dataset[field + "At"]);
    /* نفس حد الـ5 دقائق: تأكيد قديم ما يعديش من غير تحذير جديد */
    if(elapsed <= 300000) return elapsed >= 600;
  }
  form.dataset[field] = key;
  form.dataset[field + "At"] = String(Date.now());
  return false;
}
function bigAmountWarnings(pairs){
  var out = [];
  (pairs || []).forEach(function(p){
    if(p && isBigAmount(p[1]))
      out.push(p[0] + " " + money(p[1]) +
        " مبلغ كبير، راجعه");
  });
  return out;
}

/* ---------- التواريخ ---------- */
function pad(n){ return (n<10?"0":"")+n; }
/* أرقام عربية/فارسية لأرقام لاتينية، زي الهاتف والكود والبحث */
function latinDigits(s){
  s = String(s == null ? "" : s);
  if(!/[٠-٩۰-۹０-９]/.test(s)) return s;
  return s.replace(/[٠-٩]/g, function(c){
        return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function(c){
        return String(c.charCodeAt(0) - 0x06F0); })
      /* أرقام عريضة (０١٢… من نسخ/لصق) زي باقي الأرقام */
      .replace(/[０-９]/g, function(c){
        return String(c.charCodeAt(0) - 0xFF10); });
}
function dateStr(d){ var y=String(d.getFullYear());
  while(y.length<4) y="0"+y;
  return y+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); }
/* النهاردة بالساعة المصححة من الخادم لو المزامنة عرفتها
   (app69 بيتحمل بعد app1، فالحارس بـtypeof؛ وقبل أي مزامنة
   الإزاحة صفر فمفيش تغيير). ساعة جهاز غلط ما تحرّكش
   النهاردة في المالية والانتهاء والتذكيرات */
/* «النهاردة» بتوقيت القاهرة دايماً، مش توقيت جهاز اللي
   فاتح التطبيق: جهاز توقيته غير القاهرة حوالين نص الليل
   كان بيحرّك المالية والانتهاء والتذكيرات يوماً، ومعاينة
   تجديد العميل بتختلف عن تأكيد أحمد. النتيجة بتتكاش
   بدقيقة اللحظة المصححة فمفيش تكلفة مع كل نداء، ولو
   Intl مش متاحة (WebView قديم) بيرجع لتوقيت الجهاز */
var _cairoFmt = null, _cairoCache = { bucket:null, str:"" };
function cairoTodayStr(ms){
  var bucket = Math.floor(ms / 60000);
  if(_cairoCache.bucket === bucket) return _cairoCache.str;
  try{
    if(!_cairoFmt)
      _cairoFmt = new Intl.DateTimeFormat("en-CA",
        { timeZone:"Africa/Cairo", year:"numeric",
          month:"2-digit", day:"2-digit" });
    var y = "", m = "", d = "";
    _cairoFmt.formatToParts(new Date(ms)).forEach(function(p){
      if(p.type === "year") y = p.value;
      else if(p.type === "month") m = p.value;
      else if(p.type === "day") d = p.value;
    });
    if(y && m && d){
      while(y.length < 4) y = "0" + y;
      _cairoCache = { bucket:bucket, str:y + "-" + m + "-" + d };
      return _cairoCache.str;
    }
  }catch(e){}
  return dateStr(new Date(ms));
}
function todayStr(){
  return cairoTodayStr(typeof syncNowMs === "function"
    ? syncNowMs() : Date.now());
}
function parseDate(s){
  if(!s) return null;
  /* تاريخ بأرقام عربية (استيراد) زي باقي الأرقام العربية */
  var p = latinDigits(s).split("-"); if(p.length!==3) return null;
  var y=+p[0], m=+p[1], d=+p[2];
  if(!isFinite(y)||!isFinite(m)||!isFinite(d)) return null;
  var dt = new Date(y, m-1, d);
  /* تاريخ مستحيل زي 31 فبراير مبيتزحلقش لشهر تاني بصمت */
  if(dt.getFullYear()!==y || dt.getMonth()!==m-1 || dt.getDate()!==d) return null;
  return dt;
}
function inferDuration(start, end){
  for(var k=1;k<=1200;k++) if(addMonths(start,k)===end) return {durValue:k,durUnit:"months"};
  var d = diffDays(start,end);
  return {durValue:Math.max(1,d), durUnit:"days"};
}
function addMonths(dateString, months){
  var d = parseDate(dateString); if(!d) return dateString;
  var day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth()+months);
  var last = new Date(d.getFullYear(), d.getMonth()+1, 0).getDate();
  d.setDate(Math.min(day, last));
  return dateStr(d);
}
/* تجديد بيحافظ على يوم البداية الأصلي: 31 يناير -> 28 فبراير ->
   31 مارس، مش زحف 28 على طول */
function addMonthsAnchored(dateString, months, anchorDay){
  var out = addMonths(dateString, months);
  var d = parseDate(out); if(!d) return out;
  var last = new Date(d.getFullYear(), d.getMonth()+1, 0).getDate();
  var day = Math.min(Math.max(1, Math.round(num(anchorDay)) || d.getDate()), last);
  d.setDate(day);
  return dateStr(d);
}
/* يوم تثبيت نهاية الاشتراك: anchorDay المتخزن لو موجود، وإلا
   استنتاج زي اللي العميل شايفه بالظبط: يوم البداية بس لو
   النهاية مقصوصة لآخر شهر أقصر (31 يناير ← 28 فبراير)، غير
   كده يوم النهاية نفسه. اشتراك قديم من غير anchorDay بدايته
   15 ونهايته 25 كان العميل يشوف بعد التجديد 25 والتأكيد يطلع
   15 فيخسر 10 أيام عن المعروض له */
function subAnchorDay(sub){
  if(!sub) return 0;
  var stored = Math.floor(num(sub.anchorDay));
  if(stored >= 1 && stored <= 31) return stored;
  var startD = parseDate(sub.start), endD = parseDate(sub.end);
  if(startD && endD && startD.getDate() > endD.getDate()){
    var last = new Date(endD.getFullYear(),
      endD.getMonth() + 1, 0).getDate();
    if(endD.getDate() === last) return startD.getDate();
  }
  return endD ? endD.getDate() : 0;
}
function addDays(dateString, days){
  var d = parseDate(dateString); if(!d) return dateString;
  d.setDate(d.getDate()+days);
  return dateStr(d);
}
/* تحقق حسابي من تاريخ YYYY-MM-DD من غير إنشاء Date: نفس قبول
   parseDate بالظبط للصيغة دي (31 فبراير مرفوض، والسنة الكبيسة
   محسوبة)، وأخف بكتير في القوائم الكبيرة اللي بتعدي على آلاف
   التواريخ في كل رسم وحفظ */
function _validYmd(s){
  if(typeof s !== "string" || s.length !== 10 ||
     s.charAt(4) !== "-" || s.charAt(7) !== "-") return false;
  /* أرقام بس: «2026-1a-05» ومسافة في النص بتترفض هنا.
     حساب مباشر من الحروف بدل regex وقص نصوص ومصفوفة أيام
     شهر جديدة كل مرة: الدالة دي بتتنادى عشرات آلاف المرات
     مع كل حفظ ورسم شاشة على بيانات كبيرة */
  var c0 = s.charCodeAt(0) - 48, c1 = s.charCodeAt(1) - 48,
      c2 = s.charCodeAt(2) - 48, c3 = s.charCodeAt(3) - 48,
      c5 = s.charCodeAt(5) - 48, c6 = s.charCodeAt(6) - 48,
      c8 = s.charCodeAt(8) - 48, c9 = s.charCodeAt(9) - 48;
  if(c0 < 0 || c0 > 9 || c1 < 0 || c1 > 9 || c2 < 0 || c2 > 9 ||
     c3 < 0 || c3 > 9 || c5 < 0 || c5 > 9 || c6 < 0 || c6 > 9 ||
     c8 < 0 || c8 > 9 || c9 < 0 || c9 > 9) return false;
  var y = c0 * 1000 + c1 * 100 + c2 * 10 + c3;
  var m = c5 * 10 + c6, d = c8 * 10 + c9;
  if(y < 100 || m < 1 || m > 12 || d < 1) return false;
  var dim = m === 2
    ? (((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 29 : 28)
    : (m === 4 || m === 6 || m === 9 || m === 11) ? 30 : 31;
  return d <= dim;
}
/* رقم اليوم المدني (days-from-civil): فرق تاريخين من غير
   Date ولا توقيت صيفي، ونفس نتيجة diffDays القديمة بالظبط */
function _dayNum(s){
  var y = (s.charCodeAt(0) - 48) * 1000 + (s.charCodeAt(1) - 48) * 100 +
          (s.charCodeAt(2) - 48) * 10 + (s.charCodeAt(3) - 48);
  var m = (s.charCodeAt(5) - 48) * 10 + (s.charCodeAt(6) - 48);
  var d = (s.charCodeAt(8) - 48) * 10 + (s.charCodeAt(9) - 48);
  y -= m <= 2 ? 1 : 0;
  var era = Math.floor(y / 400);
  var yoe = y - era * 400;
  var mp = (m + 9) % 12;
  var doy = Math.floor((153 * mp + 2) / 5) + d - 1;
  var doe = yoe * 365 + Math.floor(yoe / 4) -
    Math.floor(yoe / 100) + doy;
  return era * 146097 + doe;
}
function diffDays(fromStr, toStr){
  if(_validYmd(fromStr) && _validYmd(toStr))
    return _dayNum(toStr) - _dayNum(fromStr);
  var a = parseDate(fromStr), b = parseDate(toStr);
  if(!a || !b) return 0;
  return Math.round((b - a)/86400000);
}
/* كاش من غير prototype: «__proto__» أو «constructor» كتاريخ
   تالف ما يرجعوش من Object.prototype بدل «—» */
var fmtDateCache = Object.create(null);
function fmtDate(s){
  if(fmtDateCache[s] != null) return fmtDateCache[s];
  var d = parseDate(s); if(!d) return "—";
  /* التاريخ بأرقام بس زي 20-12-2026، من غير أسماء شهور */
  function p2(n){ return (n < 10 ? "0" : "") + n; }
  /* عزل اتجاه التاريخ عشان ما يتعكسش جوه الكلام العربي */
  var yr = String(d.getFullYear());
  while(yr.length < 4) yr = "0" + yr;
  var out = "\u2066" + p2(d.getDate()) + "-" + p2(d.getMonth() + 1) +
    "-" + yr + "\u2069";
  if(Object.keys(fmtDateCache).length >= 500)
    fmtDateCache = Object.create(null);
  fmtDateCache[s] = out;
  return out;
}
/* صياغة عدد الأيام واحدة مع تطبيق العميل: يوم واحد/
   يومين/3-10 أيام/أكتر من 10 يوم */
function daysCountText(n){
  n = Math.abs(Math.round(Number(n) || 0));
  if(n === 1) return "يوم واحد";
  if(n === 2) return "يومين";
  if(n >= 3 && n <= 10) return n + " أيام";
  return n + " يوم";
}
function daysText(end, start){
  if(!_validYmd(end) && !parseDate(end)) return "تاريخ مش مظبوط";
  /* اشتراك لسه ما بدأش: «باقي 51 يوم» بتتقرأ إنه شغال،
     فالنص يقول هيبدأ إمتى زي تطبيق العميل بالظبط */
  /* نهاية قبل بداية (استيراد/مزامنة) وانتهت أصلاً: ما
     تتقالش «يبدأ بكرة» خضرا، الانتهاء هو اللي يبان */
  if(start && (_validYmd(start) || parseDate(start)) &&
     start > todayStr() && diffDays(todayStr(), end) >= 0 &&
     diffDays(start, end) >= 0){
    var startsIn = diffDays(todayStr(), start);
    return startsIn === 1 ? "يبدأ بكرة"
      : "يبدأ بعد " + daysCountText(startsIn);
  }
  var d = diffDays(todayStr(), end);
  if(d < 0) return "خلص من " + daysCountText(d);
  if(d === 0) return "هيخلص النهاردة";
  if(d === 1) return "هيخلص بكرة";
  return "باقي " + daysCountText(d);
}
function daysBadge(end, start){
  if(!_validYmd(end) && !parseDate(end))
    return '<span class="badge badge-gray">تاريخ مش مظبوط</span>';
  if(start && (_validYmd(start) || parseDate(start)) &&
     start > todayStr() && diffDays(todayStr(), end) >= 0 &&
     diffDays(start, end) >= 0){
    var startsIn = diffDays(todayStr(), start);
    return '<span class="badge badge-green">' +
      esc(startsIn === 1 ? "يبدأ بكرة"
        : "يبدأ بعد " + daysCountText(startsIn)) + "</span>";
  }
  /* الفرق يتحسب مرة واحدة للون والنص، مش مرتين */
  var d = diffDays(todayStr(), end);
  var cls = d < 0 ? "badge-red" : (d <= 7 ? "badge-amber" : "badge-green");
  var text = d < 0 ? "خلص من " + daysCountText(d) :
    d === 0 ? "هيخلص النهاردة" :
    d === 1 ? "هيخلص بكرة" : "باقي " + daysCountText(d);
  return '<span class="badge '+cls+'">'+esc(text)+"</span>";
}

/* ---------- IndexedDB ---------- */
function idb(name){
  function openWith(version, retried){
    return new Promise(function(resolve, reject){
      if(typeof indexedDB === "undefined" || !indexedDB){
        reject(new Error("indexeddb-unavailable")); return;
      }
      var req;
      try{
        req = version == null
          ? indexedDB.open(name || DB_NAME)
          : indexedDB.open(name || DB_NAME, version);
      }catch(e){ reject(e); return; }
      req.onupgradeneeded = function(){
        if(!req.result.objectStoreNames.contains(DB_STORE))
          req.result.createObjectStore(DB_STORE);
      };
      req.onsuccess = function(){
        var db = req.result;
        if(db.objectStoreNames.contains(DB_STORE)){
          resolve(db); return;
        }
        /* قاعدة موجودة من غير مخزن kv (اتعملت من كود تاني
           على نفس الأصل أو عبث): كل معاملة كانت بتوقع
           NotFoundError في كل فتحة بلا أي رجوع. تتقفل
           وتتفتح برقم نسخة أعلى فيتنشئ المخزن في
           الترقية، ومرة واحدة بس */
        try{ db.createObjectStore(DB_STORE); }catch(e){}
        if(db.objectStoreNames.contains(DB_STORE)){
          resolve(db); return;
        }
        var nextVersion = (num(db.version) || 1) + 1;
        try{ db.close(); }catch(e){}
        if(retried){
          reject(new Error("indexeddb-store-missing")); return;
        }
        openWith(nextVersion, true).then(resolve, reject);
      };
      req.onerror = function(){
        var err = req.error ||
          new Error("indexeddb-open-failed");
        /* قاعدة برقم نسخة أعلى (رجوع لنسخة أقدم من
           التطبيق): الفتح برقم 1 كان بيرفض للأبد. تتفتح
           من غير رقم فتتاخد نسختها الحالية زي ما هي */
        if(!retried && err && err.name === "VersionError"){
          openWith(null, true).then(resolve, reject);
          return;
        }
        reject(err);
      };
      req.onblocked = function(){
        reject(new Error("indexeddb-blocked")); };
    });
  }
  return openWith(1, false);
}
function idbGetFrom(name, key){
  return idb(name).then(function(db){
    return new Promise(function(resolve, reject){
      var tx, done = false;
      function finish(fn, val){
        if(done) return; done = true;
        try{ db.close(); }catch(e){}
        fn(val);
      }
      try{
        tx = db.transaction(DB_STORE,"readonly");
        var r = tx.objectStore(DB_STORE).get(key);
        r.onsuccess = function(){ finish(resolve, r.result || null); };
        r.onerror = function(){ finish(reject, r.error || new Error("indexeddb-read-failed")); };
        tx.onerror = function(){ finish(reject, tx.error || new Error("indexeddb-read-failed")); };
        tx.onabort = function(){ finish(reject, tx.error || new Error("indexeddb-read-aborted")); };
      }catch(e){ finish(reject, e); }
    });
  });
}
function idbGet(key){
  return idbGetFrom(DB_NAME, key).then(function(record){
    if(record || key !== VAULT_KEY) return record;
    /* مفيش خزنة بالاسم الجديد: نشوف الاسم القديم ونرحّلها */
    return idbGetFrom(OLD_DB_NAME, key).then(function(old){
      if(!old) return null;
      return idbPut(key, old).then(function(){
        try{ indexedDB.deleteDatabase(OLD_DB_NAME); }catch(e){}
        return old;
      }, function(){
        /* نقل الخزنة للاسم الجديد فشل (مساحة مليانة):
           الخزنة القديمة مقروءة وسليمة فالدخول يكمل
           منها، والقديمة تفضل مكانها ويتحاول النقل
           تاني مع الفتحة الجاية، بدل قفل الدخول كله */
        return old;
      });
    });
  });
}
function idbPut(key, value){
  return idb().then(function(db){
    return new Promise(function(resolve, reject){
      var tx, done = false;
      function finish(fn, val){
        if(done) return; done = true;
        try{ db.close(); }catch(e){}
        fn(val);
      }
      try{
        tx = db.transaction(DB_STORE,"readwrite");
        var r = tx.objectStore(DB_STORE).put(value, key);
        /* النجاح الحقيقي لما المعاملة تخلص، مش لما الطلب يتبعت */
        tx.oncomplete = function(){ finish(resolve); };
        r.onerror = function(){ finish(reject, r.error || new Error("indexeddb-write-failed")); };
        tx.onerror = function(){ finish(reject, tx.error || new Error("indexeddb-write-failed")); };
        tx.onabort = function(){ finish(reject, tx.error || new Error("indexeddb-write-aborted")); };
      }catch(e){ finish(reject, e); }
    });
  });
}

function idbDelete(key){
  return idb().then(function(db){
    return new Promise(function(resolve, reject){
      var tx, done = false;
      function finish(fn, val){
        if(done) return; done = true;
        try{ db.close(); }catch(e){}
        fn(val);
      }
      try{
        tx = db.transaction(DB_STORE,"readwrite");
        var r = tx.objectStore(DB_STORE).delete(key);
        tx.oncomplete = function(){ finish(resolve); };
        r.onerror = function(){ finish(reject, r.error || new Error("indexeddb-delete-failed")); };
        tx.onerror = function(){ finish(reject, tx.error || new Error("indexeddb-delete-failed")); };
        tx.onabort = function(){ finish(reject, tx.error || new Error("indexeddb-delete-aborted")); };
      }catch(e){ finish(reject, e); }
    });
  });
}

/* ---------- التشفير (زي ما هو) ---------- */
function b64encode(buf){
  var bytes = new Uint8Array(buf), s = "";
  for(var i=0;i<bytes.length;i+=8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i+8192));
  return btoa(s);
}
function b64decode(str){
  var bin = atob(str), bytes = new Uint8Array(bin.length);
  for(var i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
/* كلمة مرور أحمد نفسه بتتطبّع زي كلمة العميل بالظبط: مسافة
   طرفية من لصق رسالة أو أرقام عربية من كيبورد عربي ما
   تقفلوش بره بياناته. الخزنة القديمة اللي كلمتها فيها
   مسافة طرفية فعلاً تفضل تتفتح بصورتها الخام أولاً،
   والمطبّعة محاولة تانية بس (decryptVaultRecord) */
function ownPasswordNorm(raw){
  if(typeof raw === "number" && isFinite(raw)) raw = String(raw);
  if(typeof raw !== "string") return "";
  return raw.trim()
    .replace(/[\u200B-\u200F\uFEFF\u2060-\u2069\u061C\u00AD\u202A-\u202E\u206A-\u206F]/g, "")
    .replace(/[\u00A0\u202F\u2009]/g, " ")
    .replace(/[٠-٩]/g, function(c){ return String(c.charCodeAt(0) - 0x0660); })
    .replace(/[۰-۹]/g, function(c){ return String(c.charCodeAt(0) - 0x06F0); })
    .replace(/[０-９]/g, function(c){ return String(c.charCodeAt(0) - 0xFF10); });
}
function subtleReady(){
  return typeof crypto !== "undefined" && !!crypto.subtle;
}
function deriveKek(password, saltBuf, iterations){
  /* من غير subtle الرفض وعد مرفوض يوصل لمعالج الخطأ،
     مش رمي متزامن يجمّد نموذج الدخول من غير رسالة */
  if(!subtleReady())
    return Promise.reject(new Error("crypto-unavailable"));
  var iter = Math.round(num(iterations));
  if(!(iter >= 1000 && iter <= 2000000)) iter = PBKDF2_ITER;
  return crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"])
    .then(function(base){
      return crypto.subtle.deriveKey(
        {name:"PBKDF2", salt:saltBuf, iterations:iter, hash:"SHA-256"},
        base, {name:"AES-KW", length:256}, false, ["wrapKey","unwrapKey"]);
    });
}
function wrapDataKey(password, keyOverride){
  var salt = crypto.getRandomValues(new Uint8Array(16));
  return deriveKek(password, salt.buffer).then(function(kek){
    return crypto.subtle.wrapKey("raw", keyOverride || dataKey, kek, "AES-KW").then(function(wrapped){
      return { salt:b64encode(salt.buffer), wrappedKey:b64encode(wrapped) };
    });
  });
}
/* الحفظ بالدور: كل عملية بتاخد لقطة من البيانات لحظة طلبها وبتتنفذ
   بعد اللي قبلها، فحفظين ورا بعض ميكتبوش فوق بعض بترتيب غلط،
   وحفظ قديم مبيكتبش فوق نسخة مستوردة جديدة. */

/* تبويبان مفتوحان على نفس الخزنة: حفظ التاني ما يمسحش
   تعديل الأول. قبل الكتابة بنشوف علامة خفيفة في
   localStorage، ولو السجل على الجهاز اتغير من تبويب تاني
   بنفكّه وندمج ثلاثياً (الأساس المشترك، لقطتنا، لقطته)
   بدل الكتابة فوقه. قفل Web Locks لو متاح بيخلي
   القراءة والدمج والكتابة خطوة واحدة بين التبويبات */
function vaultRecordFingerprint(record){
  if(!record) return "";
  var data = String(record.data || "");
  return [record.salt || "", record.wrappedKey || "",
    record.iv || "", data.length, data.slice(0, 32),
    data.slice(-32), record.updatedAt || ""].join("|");
}
function vaultMarker(){
  try{ return localStorage.getItem("socialdeals-vault-marker") || ""; }
  catch(e){ return ""; }
}
function setVaultMarker(record){
  try{
    localStorage.setItem("socialdeals-vault-marker",
      vaultRecordFingerprint(record));
  }catch(e){}
}
function mergeTabStates(base, ours, theirs){
  function eq(a, b){ return JSON.stringify(a) === JSON.stringify(b); }
  function clone(v){
    return v === undefined ? undefined :
      JSON.parse(JSON.stringify(v));
  }
  function merge(b, o, t){
    if(eq(o, b)) return clone(t);
    if(eq(t, b) || eq(o, t)) return clone(o);
    if(Array.isArray(o) && Array.isArray(t)){
      if(!Array.isArray(b)) b = [];
      var allIds = b.concat(o).concat(t).every(function(x){
        return x && typeof x === "object" && x.id != null;
      });
      if(allIds){
        function byId(arr){
          var m = Object.create(null);
          arr.forEach(function(x){ m[String(x.id)] = x; });
          return m;
        }
        var bm = byId(b), om = byId(o), tm = byId(t), out = [];
        var seen = Object.create(null);
        o.concat(t).forEach(function(x){
          var id = String(x.id);
          if(seen[id]) return;
          seen[id] = true;
          var inB = id in bm, inO = id in om, inT = id in tm;
          if(inB && inO && inT)
            out.push(merge(bm[id], om[id], tm[id]));
          else if(inB && inO && !inT){
            /* اتحذف هناك واتعدل هنا: التعديل يعيش بدل
               ما يضيع، وأحمد يحذفه تاني لو قصده */
            if(!eq(om[id], bm[id])) out.push(clone(om[id]));
          }else if(inB && !inO && inT){
            if(!eq(tm[id], bm[id])) out.push(clone(tm[id]));
          }else if(inO && inT)
            out.push(merge(undefined, om[id], tm[id]));
          else out.push(clone(inO ? om[id] : tm[id]));
        });
        return out;
      }
      /* مصفوفة بلا معرّفات (سطور history مثلاً): دمج ثلاثي
         بمطابقة المحتوى، فإضافة كل تبويب تعيش بدل ما
         إضافة واحد تمسح التانية. المشترك بين الطرفين
         يفضل، وإضافات الطرفين فوق الأساس تتجمع من غير
         تكرار مطابق، وحذف طرف لعنصر الأساس يتحترم */
      function counts(arr){
        var m = Object.create(null);
        arr.forEach(function(x){
          var k = JSON.stringify(x);
          if(!m[k]) m[k] = { item:x, n:0 };
          m[k].n++;
        });
        return m;
      }
      var bc = counts(b), oc = counts(o), tc = counts(t);
      var totals = Object.create(null);
      [bc, oc, tc].forEach(function(m){
        Object.keys(m).forEach(function(k){
          if(k in totals) return;
          var bn = bc[k] ? bc[k].n : 0;
          var on = oc[k] ? oc[k].n : 0;
          var tn = tc[k] ? tc[k].n : 0;
          var keptBase = Math.min(bn, on, tn);
          totals[k] = keptBase + Math.max(
            Math.max(0, on - bn), Math.max(0, tn - bn));
        });
      });
      var outArr = [], used = Object.create(null);
      o.concat(t).forEach(function(x){
        var k = JSON.stringify(x);
        if((used[k] || 0) >= totals[k]) return;
        used[k] = (used[k] || 0) + 1;
        outArr.push(clone(x));
      });
      return outArr;
    }
    if(o && t && typeof o === "object" &&
       typeof t === "object" &&
       !Array.isArray(o) && !Array.isArray(t)){
      if(!b || typeof b !== "object" || Array.isArray(b)) b = {};
      var out2 = {}, keys = Object.create(null);
      [b, o, t].forEach(function(x){
        Object.keys(x).forEach(function(k){ keys[k] = true; });
      });
      Object.keys(keys).forEach(function(k){
        var inB = k in b, inO = k in o, inT = k in t;
        if(inB && inO && inT) out2[k] = merge(b[k], o[k], t[k]);
        else if(inB && inO && !inT){
          if(!eq(o[k], b[k])) out2[k] = clone(o[k]);
        }else if(inB && !inO && inT){
          if(!eq(t[k], b[k])) out2[k] = clone(t[k]);
        }else if(inO && inT) out2[k] = merge(undefined, o[k], t[k]);
        else if(inO) out2[k] = clone(o[k]);
        else if(inT) out2[k] = clone(t[k]);
      });
      return out2;
    }
    /* تعارض على نفس القيمة: حفظ التبويب الحالي أحدث فعل */
    return clone(o);
  }
  return merge(base, ours, theirs);
}
function withVaultWriteLock(fn){
  try{
    if(typeof navigator !== "undefined" && navigator.locks &&
       typeof navigator.locks.request === "function")
      return navigator.locks.request("socialdeals-vault-write", fn);
  }catch(e){}
  return fn();
}
var lastPersistedJson = null, persistChain = Promise.resolve(), vaultGeneration = 0;
/* لفّة السجل اللي التبويب ده عارفها آخر مرة (دخول/حفظ ناجح/
   استيراد): بيها نفرّق تغيير كلمة مرور قصدناه إحنا (لفّتنا
   اتغيرت والمخزن لسه على المعروفة) عن تغيير تبويب تاني
   (لفّتنا هي المعروفة والمخزن اتغير) */
var lastKnownWrap = null;
function vaultWrapOf(record){
  return record ? (record.salt || "") + "|" +
    (record.wrappedKey || "") : "";
}
var persistQueued = null;
function persist(preSnapshot){
  bumpDataVersion();
  if(!state) return Promise.resolve();
  if(!dataKey || !vaultRecord)
    return Promise.reject(new Error("vault-locked"));
  /* لقطة جاهزة من saveAndRender (نفس اللحظة ونفس البيانات):
     ما نحوّلش البيانات كلها لنص مرتين مع كل حفظ */
  var snapshot = typeof preSnapshot === "string"
      ? preSnapshot : JSON.stringify(state), key = dataKey,
      gen = vaultGeneration;
  persistPending++;
  function wrap(waiter){
    return waiter.then(function(){
      persistPending--;
      /* المزامنة بعد الحفظ المحلي الناجح، وفشلها ما يعطّلش الحفظ */
      if(typeof syncOnPersist === "function"){
        try{ syncOnPersist(); }catch(e){}
      }
      if(lockPending && persistPending <= 0 && !importing) lockApp();
    }, function(err){
      persistPending--;
      if(lockPending && persistPending <= 0 && !importing) lockApp();
      throw err;
    });
  }
  /* تجميع الحفظات المنتظرة: لقطة لسه ما بدأتش وجت أحدث
     منها من نفس الجيل والمفتاح، الأحدث بس تتشفّر وتتكتب
     ووعود القديمة تتحل بنتيجتها (تعديلها جوه الأحدث
     أصلاً، وفشل الأحدث بيرجّع الكل بالـrollback الثلاثي).
     تعديلات سريعة ورا بعض كانت طابور تشفيرات كاملة */
  if(persistQueued && !persistQueued.started &&
     persistQueued.gen === gen && persistQueued.key === key){
    persistQueued.snapshot = snapshot;
    persistQueued.wrap = vaultWrapOf(vaultRecord);
    return wrap(new Promise(function(res, rej){
      persistQueued.waiters.push({ res:res, rej:rej });
    }));
  }
  var entry = { snapshot:snapshot, key:key, gen:gen,
    base:lastPersistedJson,
    wrap:vaultWrapOf(vaultRecord),
    started:false, waiters:[] };
  persistQueued = entry;
  var job = persistChain.then(function(){
    entry.started = true;
    if(persistQueued === entry) persistQueued = null;
    if(entry.gen !== vaultGeneration || !vaultRecord)
      throw new Error("vault-changed");
    return withVaultWriteLock(function(){
      if(entry.gen !== vaultGeneration || !vaultRecord)
        throw new Error("vault-changed");
      var record = vaultRecord;
      var marker = vaultMarker();
      var needStoredCheck = !marker ||
        marker !== vaultRecordFingerprint(record) ||
        (lastKnownWrap && entry.wrap !== lastKnownWrap);
      var storedPromise = needStoredCheck
        ? idbGet(VAULT_KEY) : Promise.resolve(null);
      return Promise.resolve(storedPromise).then(function(stored){
        var snapshotToWrite = entry.snapshot;
        var mergedState = null;
        function encryptAndWrite(){
          var iv = crypto.getRandomValues(new Uint8Array(12));
          var plain = new TextEncoder().encode(snapshotToWrite);
          return crypto.subtle.encrypt(
            {name:"AES-GCM", iv:iv}, entry.key, plain)
          .then(function(cipher){
            var next = {};
            ["v","kdf","iterations","salt","wrappedKey","iv","data",
             "createdAt","updatedAt"].forEach(function(k){
              if(record[k] !== undefined) next[k] = record[k];
            });
            if(typeof next.createdAt !== "string" ||
               next.createdAt.length > 40) delete next.createdAt;
            next.iv = b64encode(iv.buffer);
            next.data = b64encode(cipher);
            next.updatedAt = new Date().toISOString();
            return idbPut(VAULT_KEY, next).then(function(){
              setVaultMarker(next);
              if(entry.gen === vaultGeneration){
                vaultRecord = next;
                lastKnownWrap = vaultWrapOf(next);
                if(state){
                  lastPersistedJson = snapshotToWrite;
                  /* دمج تبويب تاني وصل: الحالة في الذاكرة
                     تبقى المدمجة لو ما حصلش تعديل أحدث
                     أثناء الحفظ، وإلا التعديل الأحدث
                     يندمج في حفظه الجاي على الأساس ده */
                  if(mergedState){
                    /* تعديل حصل أثناء الحفظ: المدمج يدخل
                       الحالة الحالية ثلاثياً (أساسه لقطة
                       الحفظ) فتعديل التبويب التاني ما
                       يضيعش في الحفظ اللي بعده، وتعديل
                       أثناء الحفظ يفضل */
                    var adoptedState =
                      JSON.stringify(state) === entry.snapshot
                      ? mergedState
                      : mergeTabStates(
                          JSON.parse(entry.snapshot), state,
                          mergedState);
                    Object.keys(state).forEach(function(k){
                      if(!(k in adoptedState)) delete state[k];
                    });
                    Object.keys(adoptedState).forEach(function(k){
                      state[k] = adoptedState[k];
                    });
                    lastPersistedJson = snapshotToWrite;
                  }
                }
              }
            });
          });
        }
        if(!stored ||
           vaultRecordFingerprint(stored) ===
             vaultRecordFingerprint(record))
          return encryptAndWrite();
        /* السجل على الجهاز مختلف: تبويب تاني كتب، أو
           استيراد/تغيير كلمة مرور. نفكّه بنفس مفتاح
           البيانات وندمج، ولو ما فكّش ما نكتبش فوقه */
        if(typeof decryptVaultRecordWithKey !== "function")
          throw new Error("vault-changed-other-tab");
        return decryptVaultRecordWithKey(stored, entry.key)
        .then(function(opened){
          var storedJson = JSON.stringify(opened.state);
          var baseJson = entry.base || "{}";
          if(storedJson !== baseJson &&
             storedJson !== entry.snapshot){
            var merged = mergeTabStates(
              JSON.parse(baseJson), JSON.parse(entry.snapshot),
              opened.state);
            mergedState = merged;
            snapshotToWrite = JSON.stringify(merged);
          }else if(storedJson !== entry.snapshot &&
                   entry.snapshot === baseJson){
            mergedState = opened.state;
            snapshotToWrite = storedJson;
          }
          /* تغيير كلمة مرور من تبويب تاني يفضل لو إحنا
             ما غيّرناش اللفّة في الحفظ ده */
          var currentWrap = vaultWrapOf(vaultRecord);
          /* تغييرنا إحنا: لفّة الحفظ مختلفة عن المعروفة
             والمخزن لسه عليها، فلفّتنا الجديدة هي اللي
             تتكتب. غير كده تغيير تبويب تاني يفضل لو إحنا
             ما غيّرناش اللفّة في الحفظ ده */
          var ourWrapChange = !!lastKnownWrap &&
            entry.wrap !== lastKnownWrap &&
            vaultWrapOf(stored) === lastKnownWrap;
          if(!ourWrapChange && currentWrap === entry.wrap)
            record = stored;
          return encryptAndWrite();
        }, function(){
          throw new Error("vault-changed-other-tab");
        });
      });
    });
  });
  persistChain = job.catch(function(){});
  job.then(function(){
    entry.waiters.forEach(function(w){ w.res(); });
  }, function(err){
    /* الحفظات المدمجة فشلت كلها بلقطة أخيرة واحدة: كل
       rollback يشتغل عليها هي، وإلا أول rollback يطبّع
       تعديل الحفظ اللي بعده فيبان «متزامن» ويفضل ويتحفظ
       لاحقاً رغم رسالة الفشل */
    try{ if(err && typeof err === "object")
      err.persistSnapshot = entry.snapshot; }catch(e){}
    entry.waiters.forEach(function(w){ w.rej(err); });
  });
  return wrap(job);
}
/* rollback معاملاتي ثلاثي: base آخر محفوظ، txn لقطة الحفظ الفاشل،
   current الحالة دلوقتي. اللي اتغيّر في txn ولسه زي ما هو بيترجع،
   والتغيير المتزامن اللي حصل أثناء الحفظ بيتحفظ — فالتعديل الفاشل
   ميفضلش في الذاكرة ويتحفظ لاحقاً بالغلط. */
function rollbackFailedSave(base, txn, current){
  function eq(a, b){ return JSON.stringify(a) === JSON.stringify(b); }
  function clone(v){ return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function merge(b, t, c){
    if(eq(t, c)) return clone(b);
    if(eq(b, t)) return clone(c);
    if(Array.isArray(b) && Array.isArray(t) && Array.isArray(c)){
      var byId = function(arr){
        var m = {};
        arr.forEach(function(x){ if(x && x.id != null) m[x.id] = x; });
        return m;
      };
      var bm = byId(b), tm = byId(t);
      var allIds = b.concat(t).concat(c).every(function(x){
        return x && x.id != null; });
      if(allIds){
        var out = [];
        c.forEach(function(x){
          if(tm[x.id] && bm[x.id]) out.push(merge(bm[x.id], tm[x.id], x));
          else if(tm[x.id] && !bm[x.id] && eq(tm[x.id], x)) { /* إضافة فاشلة: تتشال */ }
          else out.push(clone(x)); /* إضافة متزامنة أو معدّلة متزامناً */
        });
        b.forEach(function(x){
          if(!tm[x.id] && !c.some(function(y){ return y.id === x.id; }))
            out.push(clone(x)); /* حذف فاشل: يرجع */
        });
        return out;
      }
      return clone(c);
    }
    if(b && t && c && typeof b === "object" && typeof t === "object" &&
       typeof c === "object"){
      var out2 = {};
      var keys = {};
      [b, t, c].forEach(function(o){
        Object.keys(o).forEach(function(k){ keys[k] = 1; }); });
      Object.keys(keys).forEach(function(k){
        var inB = k in b, inT = k in t, inC = k in c;
        if(inT && !inB && inC && eq(t[k], c[k])) return; /* إضافة فاشلة */
        if(inB && !inT && !inC){ out2[k] = clone(b[k]); return; } /* حذف فاشل */
        if(!inC) return; /* حذف متزامن بيتحفظ */
        if(inB && inT) out2[k] = merge(b[k], t[k], c[k]);
        else out2[k] = clone(c[k]);
      });
      return out2;
    }
    return clone(c); /* تغيير متزامن على نفس القيمة بيكسب */
  }
  return merge(base, txn, current);
}
function saveAndRender(msg){
  /* فحص موجّه قبل الحفظ لسبب التطبيع هنا أصلاً: عميل من غير
     كلمة مرور متابعة صالحة كان بيتحفظ من غيرها فتبان فاضية
     في تفاصيله بعد أي حفظ (إضافة اشتراك مثلاً). الفحص بيولّد
     الناقصة بنفس البديل الثابت وبيحفظها مع نفس الحفظ،
     والموجودة ما بتتغيرش. التطبيع الكامل (قص النصوص وإصلاح
     المعرّفات وزرع الباقات وتوفيق الفترات وسقوف السجلات)
     مكانه فتح التطبيق والاستيراد وتطبيق المزامنة بس، لأن
     البيانات اللي بتوصل للحفظ من جوه التطبيق سليمة الشكل
     أصلاً (النماذج بتتحقق، والعميل الجديد كلمته بتتولد وقت
     إنشائه، والمنصة الجديدة باقاتها بتتزرع وقت إنشائها)،
     وتكراره مع كل حفظ كان بيكلّف مئات المللي ثانية مع
     بيانات كبيرة من غير ما يغيّر حاجة */
  if(state) ensureCustomerPortalPasswords();
  var snapshotAtSave = null;
  try{ snapshotAtSave = state ? JSON.stringify(state) : null; }
  catch(e){
    /* حالة متداخلة بعمق عبثي من استيراد: الحفظ يقف برسالة
       بدل RangeError متزامن من غير أي تنبيه */
    toast("مشكلة في الحفظ، حاول تاني");
    return Promise.resolve(false);
  }
  var baseAtSave = lastPersistedJson;
  /* النافذة المفتوحة وقت بدء الحفظ: لو اتفتحت نافذة جديدة
     أثناء الحفظ (بيكتب فيها) ما تتقفلش باكتمال حفظ قديم */
  var modalAtSave = null;
  try{ var mrSave = $("#modalRoot");
    modalAtSave = mrSave ? mrSave.firstChild : null; }catch(e){}
  var lockGenAtSave = typeof lockGeneration !== "undefined"
    ? lockGeneration : 0;
  lastSaveContextStale = false;
  return persist(snapshotAtSave).then(function(){
    /* قفل أثناء الحفظ: البيانات اتحفظت، بس لا رسالة نجاح
       ولا رسم ولا نافذة على شاشة القفل، واللي بعد الحفظ
       (after) ما يتنفذش في سياق راح */
    if(!state || (typeof lockGeneration !== "undefined" &&
       lockGeneration !== lockGenAtSave)){
      lastSaveContextStale = true;
      return true;
    }
    /* حفظ من فوق قائمة البيع اليدوي: القائمة ترجع محدّثة
       بدل ما تضيع ويدوّر عليها من الأول */
    var modalNow = null;
    try{ var mrNow = $("#modalRoot");
      modalNow = mrNow ? mrNow.firstChild : null; }catch(e){}
    var under = modalStack.length
      ? modalStack[modalStack.length - 1].node : null;
    /* المستخدم قفل النافذة أو فتح غيرها أو مشي أثناء حفظ
       بطيء: الحفظ تم، بس after ما يشدّوش من مكانه الجديد
       ولا يغطي شغله بنموذج قديم */
    if(modalNow !== modalAtSave) lastSaveContextStale = true;
    if(!modalAtSave || modalNow !== modalAtSave){
      /* نافذة اتفتحت/اتبدلت أثناء الحفظ: تفضل زي ما هي */
      render();
    }else if(typeof manualSalesModal === "function" &&
       ((under && under.querySelector &&
         under.querySelector('[data-action="pay-sale"],' +
           '[data-action="delete-sale"]')) ||
        (modalNow && modalNow.querySelector &&
         modalNow.querySelector('[data-action="pay-sale"],' +
           '[data-action="delete-sale"]') &&
         modalStack.length === 0))){
      /* الحذف من القائمة: التأكيد اتقفل ورجعنا للقائمة
         نفسها، فتتحدّث مكانها بدل ما تتقفل كلها */
      if(under) modalStack.pop();
      render(); manualSalesModal();
    }else{ closeModal(true); render(); }
    if(msg) toast(msg);
    return true;
  }).catch(function(saveErr){
    /* الحفظ فشل: rollback مضمون للتعديل ده بس، حتى لو حصل تغيير
       متزامن أثناء الحفظ، والنافذة بتفضل مفتوحة للمحاولة تاني. */
    if(state && snapshotAtSave && baseAtSave){
      try{
        state = rollbackFailedSave(JSON.parse(baseAtSave),
          JSON.parse(saveErr && typeof saveErr.persistSnapshot ===
            "string" ? saveErr.persistSnapshot : snapshotAtSave),
          state);
        normalizeState();
      }catch(e){
        try{ state = JSON.parse(baseAtSave); normalizeState(); }catch(e2){}
      }
      render();
    }
    toast(saveErr && saveErr.message ===
      "vault-changed-other-tab"
      ? "البيانات اتغيرت في تبويب تاني، اقفل وافتح التطبيق"
      : "مشكلة في الحفظ، حاول تاني");
    return false;
  });
}
function validateVaultRecord(v){
  if(!v || typeof v !== "object" || Array.isArray(v)) return false;
  if(typeof v.salt !== "string" || typeof v.wrappedKey !== "string" ||
     typeof v.iv !== "string" || typeof v.data !== "string") return false;
  if(v.v != null && v.v !== 1) return false;
  if(v.kdf != null && v.kdf !== "PBKDF2-SHA256") return false;
  if(v.iterations != null &&
     !(Math.round(num(v.iterations)) === num(v.iterations) &&
       v.iterations >= 1000 && v.iterations <= 2000000)) return false;
  try{
    return b64decode(v.salt).byteLength >= 8 &&
      b64decode(v.salt).byteLength <= 64 &&
      b64decode(v.wrappedKey).byteLength >= 32 &&
      b64decode(v.wrappedKey).byteLength <= 128 &&
      b64decode(v.iv).byteLength >= 8 && b64decode(v.iv).byteLength <= 32 &&
      b64decode(v.data).byteLength >= 16;
  }catch(e){ return false; }
}

/* ---------- البيانات ---------- */
/* باقات جاهزة لكل منصة (طلب أحمد): شهر و3 شهور و6 شهور
   وسنة، هو يحط سعر كل واحدة ويقدر يحذف أي واحدة أو يضيف
   باقة بنفسه. اللي من غير سعر ما تظهرش للعميل في التجديد.
   التهيئة مرة واحدة بس (standardPlansSeeded) عشان اللي
   يحذفه ما يرجعش لوحده */
var STANDARD_PLANS = [
  { name:"شهر", months:1 }, { name:"3 شهور", months:3 },
  { name:"6 شهور", months:6 }, { name:"سنة", months:12 }
];
function ensureStandardPlans(platform){
  if(!platform) return platform;
  /* علامة كنص من استيراد/مزامنة («false») قصدها واضح:
     ما تمنعش الزرع، و«true» ما تزرعش من جديد */
  var seeded = platform.standardPlansSeeded;
  if(typeof seeded === "string"){
    var seededText = seeded.trim().toLowerCase();
    seeded = seededText === "true" || seededText === "1" ||
      seededText === "yes";
  } else if(typeof seeded === "number" && isFinite(seeded))
    seeded = seeded !== 0;
  else seeded = seeded === true;
  platform.standardPlansSeeded = seeded;
  if(seeded) return platform;
  if(!Array.isArray(platform.plans)) platform.plans = [];
  STANDARD_PLANS.forEach(function(def){
    var has = platform.plans.some(function(pn){
      /* مطابقة مدة بالظبط: باقة نص شهر مش «شهر» وما تمنعش
         تهيئة باقة الشهر الجاهزة */
      return pn && pn.durUnit !== "days" &&
        num(pn.durValue) === def.months;
    });
    if(!has) platform.plans.push({ id:uid(), name:def.name,
      durValue:def.months, durUnit:"months", price:0, cost:0,
      seats:null });
  });
  platform.plans.sort(function(a, b){
    var am = a.durUnit === "days" ? 9999 : num(a.durValue);
    var bm = b.durUnit === "days" ? 9999 : num(b.durValue);
    return am - bm;
  });
  platform.standardPlansSeeded = true;
  return platform;
}
/* مفتاح مدة الباقة لشواهد الحذف: الحذف المقصود بيتسجل
   بمعرّف الباقة وبمدتها، فنسخة قديمة من نفس الباقة
   (أو باقة جاهزة بنفس المدة من جهاز تاني) ما ترجّعهاش.
   إعادة إضافة نفس المدة بتختم _pu أحدث وتمسح الشاهد */
function planDurKey(pn){
  return (pn && pn.durUnit === "days" ? "days" : "months") + ":" +
    num(pn && pn.durValue);
}
/* سقف أختام المزامنة/الباقات: ختم مستقبلي عبثي من استيراد
   أو ساعة جهاز غلط كان بيكسب الدمج وحمل الأسعار للأبد،
   والتعديل المحلي بعده يتختم فوقه فيفضل المستقبل يكسب.
   السقف دلوقتي (بالساعة المصححة لو معروفة) + 5 دقايق هامش،
   زي سجلات القرارات بالظبط */
function cappedStamp(v){
  var n = num(v);
  if(!isFinite(n) || !(n > 0)) return 0;
  var limit = (typeof syncNowMs === "function"
    ? syncNowMs() : Date.now()) + 5 * 60 * 1000;
  /* أبعد من يوم لقدام مش ساعة جهاز غلط، ده ختم عبثي:
     ما يبقاش دليل تصفير مقصود ولا يكسب دمجاً، فيرجع صفر
     بدل ما يتقص لدلوقتي ويكسب مرة برضه */
  if(n > limit + 24 * 60 * 60 * 1000) return 0;
  return Math.min(n, limit);
}
/* شاهد الحذف استثناء: تصفيره يعني «مفيش حذف» فيرجع
   المحذوف من جهاز قديم. ساعة جهاز متقدمة أكثر من يوم
   حذفت أوفلاين قبل تصحيح السيرفر: الشاهد يتقص لدلوقتي
   +5 دقايق ويفضل حذفاً، وأختام السجلات تفضل تتصفر */
function cappedTombStamp(v){
  var n = num(v);
  if(!isFinite(n) || !(n > 0)) return 0;
  var limit = (typeof syncNowMs === "function"
    ? syncNowMs() : Date.now()) + 5 * 60 * 1000;
  return Math.min(n, limit);
}
function planDeletedAfter(platform, pn){
  var del = platform && platform.deletedPlans;
  if(!del || typeof del !== "object" || Array.isArray(del)) return false;
  var pu = cappedStamp(pn && pn._pu);
  return cappedTombStamp(del[pn && pn.id]) > pu ||
    cappedTombStamp(del["dur:" + planDurKey(pn)]) > pu;
}
/* أسعار الباقات ما تضيعش أبداً: منصة مكررة بنفس الاسم
   (بذرة جاهزة من نسخة/جهاز تاني بمعرّفات مختلفة) باقاتها
   بصفر كانت بتبان كأن الأسعار اتعاد تعيينها، مع إن المسعّرة
   موجودة في النسخة التانية. السعر المسعّر بيتنقل للنسخة
   اللي بلا سعر (نفس المدة) أو تتضاف الباقة لو مش موجودة،
   من غير ما يلمس سعر مسعّر أصلاً، ومن غير ما يرجّع باقة
   اتحذفت قصداً أو اتصفّرت قصداً بختم _pu أحدث. نفس
   المساعد بيحمل الأسعار عند الاستيراد وأول انضمام
   للمزامنة لو الاختيار كان النسخة اللي بلا أسعار */
function carryPricedPlans(sourcePlatforms, targetPlatforms){
  if(!Array.isArray(sourcePlatforms) ||
     !Array.isArray(targetPlatforms)) return;
  /* مطابقة المنصة بنفس قواعد samePlatformName، بس التطبيع
     والاسم الرسمي ومجموعات المرادفات يتحسبوا مرة لكل منصة
     في النداء ده، والمصادر تتفهرس بمعرّفها واسمها فكل هدف
     يزور المرشحين المطابقين بس بترتيبهم الأصلي. من غير
     الفهرسة منصات مكررة الاسم بالآلاف (ملف تالف/جزئي)
     كانت بتخلي التطبيع تربيعياً ويعلّق الفتح على أندرويد 9 */
  var normCache = Object.create(null),
    canonCache = Object.create(null);
  function normOf(n){
    if(normCache[n] === undefined) normCache[n] = normalizeText(n || "");
    return normCache[n];
  }
  function canonNormOf(n){
    if(canonCache[n] === undefined)
      canonCache[n] = normalizeText(canonicalPlatformName(n));
    return canonCache[n];
  }
  var aliases = typeof PLATFORM_ALIASES !== "undefined"
    ? PLATFORM_ALIASES : [];
  function metaOf(p){
    var name = (p && p.name) || "";
    var norm = normOf(name);
    var aliasIdx = [];
    if(norm){
      var core = platformCoreName(norm);
      aliases.forEach(function(pair, i){
        if(norm === pair[0] || norm === pair[1] ||
           core === pair[0] || core === pair[1]) aliasIdx.push(i);
      });
    }
    return { norm:norm, canon:canonNormOf(name),
      aliasIdx:aliasIdx,
      id:p && p.id ? String(p.id) : "" };
  }
  var srcMeta = sourcePlatforms.map(metaOf);
  var byId = Object.create(null), byNorm = Object.create(null),
    byCanon = Object.create(null), byAlias = Object.create(null);
  function indexAdd(map, key, i){
    if(!key && key !== 0) return;
    (map[key] || (map[key] = [])).push(i);
  }
  sourcePlatforms.forEach(function(source, i){
    if(!source || !Array.isArray(source.plans)) return;
    if(!source.plans.some(function(sp){
      return sp && num(sp.price) > 0;
    })) return;
    var m = srcMeta[i];
    indexAdd(byId, m.id, i);
    if(m.norm){
      indexAdd(byNorm, m.norm, i);
      indexAdd(byCanon, m.canon, i);
      m.aliasIdx.forEach(function(ai){ indexAdd(byAlias, ai, i); });
    }
  });
  targetPlatforms.forEach(function(target){
    if(!target || typeof target !== "object") return;
    if(!Array.isArray(target.plans)) target.plans = [];
    var tm = metaOf(target);
    var cand = Object.create(null), candList = [];
    function collect(list){
      (list || []).forEach(function(i){
        if(!cand[i]){ cand[i] = 1; candList.push(i); }
      });
    }
    collect(byId[tm.id]);
    if(tm.norm){
      collect(byNorm[tm.norm]);
      collect(byCanon[tm.canon]);
      tm.aliasIdx.forEach(function(ai){ collect(byAlias[ai]); });
    }
    if(!candList.length) return;
    candList.sort(function(a, b){ return a - b; });
    /* فهرس باقات الهدف مرة واحدة: بالمعرّف (الأخير يكسب زي
       اللف القديم) وبالمـدة (مسعّرة؟ وأول صفر)، وبيتحدث مع
       كل ملء/إضافة بدل لف الباقات لكل باقة مصدر */
    var planById = Object.create(null),
      durPriced = Object.create(null),
      durZero = Object.create(null);
    target.plans.forEach(function(tp){
      if(!tp) return;
      if(tp.id) planById[String(tp.id)] = tp;
      var dk = planDurKey(tp);
      if(num(tp.price) > 0) durPriced[dk] = true;
      else if(!durZero[dk]) durZero[dk] = tp;
    });
    var changed = false;
    candList.forEach(function(si){
      var source = sourcePlatforms[si];
      if(!source || source === target) return;
      source.plans.forEach(function(sp){
        if(!sp || !(num(sp.price) > 0)) return;
        var dk = planDurKey(sp);
        var sameId = sp.id ? planById[String(sp.id)] : null;
        /* مدة مسعّرة أصلاً ومفيش باقة صفر بنفس المعرّف:
           مفيش حاجة تتنقل، من غير فحص شواهد حذف */
        if(durPriced[dk] && !(sameId && !(num(sameId.price) > 0)))
          return;
        if(planDeletedAfter(target, sp)) return;
        if(sameId){
          if(!(num(sameId.price) > 0) &&
             !(cappedStamp(sameId._pu) > cappedStamp(sp._pu))){
            sameId.price = num(sp.price);
            if(cappedStamp(sp._pu) > cappedStamp(sameId._pu))
              sameId._pu = cappedStamp(sp._pu);
            durPriced[planDurKey(sameId)] = true;
            changed = true;
          }
          return;
        }
        if(durPriced[dk]) return;
        var sameDurZero = durZero[dk] || null;
        if(sameDurZero){
          if(cappedStamp(sameDurZero._pu) > cappedStamp(sp._pu))
            return;
          sameDurZero.price = num(sp.price);
          if(cappedStamp(sp._pu) > cappedStamp(sameDurZero._pu))
            sameDurZero._pu = cappedStamp(sp._pu);
          durPriced[dk] = true;
          changed = true;
          return;
        }
        /* معرّف حتمي من المنصة الهدف والباقة المصدر: نفس
           الحمل على جهازين أو إعادة دمج نتيجتين متوازيتين
           كان بيولّد uid عشوائياً كل مرة فتتكرر الباقة
           المسعّرة بنفس المدة بمعرّفين. بنفس المعرّف
           الحمل التاني يلاقيها sameId وما يكررهاش، وشاهد
           حذفها (deletedPlans بنفس المعرّف) يمنع رجوعها */
        var carrySeed = String(target.id || "") + "|" +
          String(sp.id || "") + "|" + dk;
        var carryH1 = 5381, carryH2 = 52711;
        for(var carryI = 0; carryI < carrySeed.length; carryI++){
          var carryCh = carrySeed.charCodeAt(carryI);
          carryH1 = ((carryH1 << 5) - carryH1 + carryCh) | 0;
          carryH2 = ((carryH2 << 5) + carryH2 ^ carryCh) | 0;
        }
        var carryId = "carry-" + (carryH2 >>> 0).toString(16) +
          "-" + (carryH1 >>> 0).toString(16) + "-" +
          carrySeed.length;
        var carryDel = target.deletedPlans;
        if(carryDel && typeof carryDel === "object" &&
           !Array.isArray(carryDel) &&
           cappedTombStamp(carryDel[carryId]) > cappedStamp(sp._pu))
          return;
        var copy = { id:carryId, name:sp.name || "باقة",
          durValue:num(sp.durValue) || 1,
          durUnit:sp.durUnit === "days" ? "days" : "months",
          price:num(sp.price), cost:num(sp.cost),
          seats:sp.seats == null ? null : sp.seats };
        if(cappedStamp(sp._pu) > 0) copy._pu = cappedStamp(sp._pu);
        target.plans.push(copy);
        planById[carryId] = copy;
        durPriced[dk] = true;
        changed = true;
      });
    });
    if(changed) target.plans.sort(function(a, b){
      var am = a.durUnit === "days" ? 9999 : num(a.durValue);
      var bm = b.durUnit === "days" ? 9999 : num(b.durValue);
      return am - bm;
    });
  });
}
function carryPricedPlansAcrossDuplicates(platforms){
  carryPricedPlans(platforms, platforms);
}
function planDurLabel(pn){
  if(!pn) return "";
  /* مدة كسرية تتقال زي ما هي (0.5 شهر مش «شهر») */
  function frac(v){ return String(Math.round(v * 100) / 100); }
  if(pn.durUnit === "days"){
    var dv = num(pn.durValue);
    /* أيام صحيحة بنفس صياغة daysCountText (يوم واحد/3 أيام) */
    return Math.round(dv) === dv ? daysCountText(dv)
      : frac(dv) + " يوم";
  }
  var mv = num(pn.durValue);
  if(Math.round(mv) !== mv) return frac(mv) + " شهر";
  var m = Math.round(mv);
  /* نفس صياغة monthsLabel في تطبيق العميل بالظبط */
  if(m === 1) return "شهر";
  if(m === 2) return "شهرين";
  if(m === 12) return "سنة";
  if(m === 24) return "سنتين";
  if(m >= 3 && m <= 10) return m + " شهور";
  return m + " شهر";
}
function seedState(){
  function plat(name, cat, icon, color){
    return ensureStandardPlans({ id:uid(), name:name, category:cat,
      icon:icon, color:color, notes:"", active:true, plans:[] });
  }
  return {
    version:1,
    settings:{ currency:"جنيه", countryCode:"20", autoLockMinutes:0 },
    platforms:[
      plat("Netflix","فيديو","🎬","#e50914"),
      plat("Spotify","موسيقى","🎵","#1db954"),
      plat("YouTube Premium","فيديو","▶️","#ff0000"),
      plat("Shahid","فيديو","📺","#00a19a"),
      plat("Disney+","فيديو","🏰","#113ccf"),
      plat("Amazon Prime Video","فيديو","📦","#00a8e1"),
      plat("Apple Music","موسيقى","🍎","#fa2d48"),
      plat("ChatGPT Plus","ذكاء اصطناعي","🤖","#10a37f"),
      plat("Canva Pro","تصميم","🎨","#7d2ae8")
    ],
    customers:[], subscriptions:[], accounts:[], expenses:[], templates:[],
    renewalLog:[], pwNoticeLog:[], orphanRenewals:[]
  };
}
/* كود دولة واتساب بصيغة واحدة: 0020 و+20 و٢٠ كلها 20،
   وكود بيبدأ بصفر أو أصفار بس مش كود دولة فبيرجع لمصر 20
   بدل ما لينك واتساب يطلع برقم محلي أو 0020… ما بيفتحش */
function cleanCountryCode(raw){
  var d = String(raw == null ? "" : raw)
    .replace(/[٠-٩]/g, function(c){ return String(c.charCodeAt(0) - 0x0660); })
    .replace(/[۰-۹]/g, function(c){ return String(c.charCodeAt(0) - 0x06F0); })
    .replace(/[０-９]/g, function(c){ return String(c.charCodeAt(0) - 0xFF10); })
    .replace(/\D/g, "");
  if(d.indexOf("00") === 0) d = d.slice(2);
  if(!d || d.charAt(0) === "0" || d.length > 4) return "20";
  return d;
}
/* كلمة مرور متابعة العميل (10-64 حرف، والمسافات جواها
   مسموحة): الصلاحية على الصورة بعد قص الطرفين زي دخول
   العميل، فمسافات فقط أو قصير بعد القص يتولد له بديل بدل
   ما يتنشر باسورد فاضي. البديل ثابت 10 حروف (كبير وصغير
   ورقم، من غير ملخبطه) من بذرة داخلية فيها معرّف العميل
   غير المنشور: كلمة ناقصة/تالفة وصلت بالمزامنة لجهازين
   البديل لازم يبقى نفسه على الجهازين، وإلا كل جهاز يولّد
   واحدة عشوائية مختلفة والمنشور يتبدل بينهم وكلمة مرور
   العميل تبطل وترجع. عميل جديد بيتعمل على جهاز واحد كلمة
   مروره العشوائية زي ما هي من portalNewPassword.
   المساعدات دي بره normalizeState عشان فحص الحفظ الموجّه
   يستخدم نفس القاعدة ونفس البديل بالظبط */
function _portalPwNormForRepair(v){
  return typeof v === "string" ? ownPasswordNorm(v) : "";
}
function _portalPwValidForRepair(v){
  /* الصلاحية على الصورة المطبّعة اللي العميل بيدخل بيها
     فعلاً (ownPasswordNorm نفس تطبيع البوابة): باسورد
     قصير مبطّن بحروف صفرية العرض ما يعدّيش فيفضل
     ما يتنشرش، وسليم مطبّعاً ما يتبدّلش عشان خامته
     أطول من 64 بالحروف الصفرية أو مسافات الطرفين */
  if(typeof v !== "string") return false;
  var n = Array.from(_portalPwNormForRepair(v)).length;
  return n >= 10 && n <= 64;
}
function _portalPwHashForRepair(text){
  var sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ",
              "abcdefghjkmnpqrstuvwxyz", "23456789"];
  var all = sets.join(""), out = [], h = 2166136261;
  function next(){
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
    return h >>> 0;
  }
  for(var i = 0; i < text.length; i++){
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  out.push(sets[0][next() % sets[0].length],
           sets[1][next() % sets[1].length],
           sets[2][next() % sets[2].length]);
  while(out.length < 10) out.push(all[next() % all.length]);
  for(var j = out.length - 1; j > 0; j--){
    var k = next() % (j + 1), t = out[j];
    out[j] = out[k]; out[k] = t;
  }
  return out.join("");
}
function _deterministicPortalPassword(c){
  return _portalPwHashForRepair(
    "socialdeals-portal-code6-repair-v1|" +
    c.id + "|" + phoneDigitsOnly(c.phone) + "|0");
}
/* فحص الحفظ الموجّه: لف على العملاء بس، الناقصة/غير الصالحة
   تتولد لها نفس البديلة الثابتة بتاعة التطبيع الكامل، وحقول
   الكود السري القديمة تتمسح زي التطبيع بالظبط */
function ensureCustomerPortalPasswords(){
  if(!state || !Array.isArray(state.customers)) return;
  state.customers.forEach(function(c){
    if(!c || typeof c !== "object" || Array.isArray(c)) return;
    if(!c.id) c.id = uid();
    if(!_portalPwValidForRepair(c.portalPassword))
      c.portalPassword = _deterministicPortalPassword(c);
    else c.portalPassword = _portalPwNormForRepair(c.portalPassword);
    delete c.portalCode;
    delete c.portalLegacyCode;
    delete c.portalCodeMigratedAt;
  });
}
function normalizeState(){
  bumpDataVersion();
  if(!state || typeof state !== "object" || Array.isArray(state)) state = {};
  if(!state.settings || typeof state.settings !== "object" || Array.isArray(state.settings))
    state.settings = {};
  var st = state.settings;
  if(typeof st.currency !== "string") st.currency = "";
  /* عملة جاية من استيراد/مزامنة: حروف HTML والتحكم بتتشال،
     والقص بالحروف الكاملة عشان الإيموجي ما يتقطعش نصين */
  st.currency = Array.from(cleanLoneSurrogates(st.currency)
    .replace(/[<>"'`\u0000-\u001f\u007f\u200B-\u200F\uFEFF\u2060-\u2069\u061C\u00AD\u202A-\u202E\u206A-\u206F]/g, " ")
    .replace(/\s+/g, " ").trim()).slice(0, 20).join("").trim();
  if(!st.currency) st.currency = "جنيه";
  st.countryCode = cleanCountryCode(
    st.countryCode == null ? "20" : st.countryCode);
  /* أحمد اختار ما يقفلش غير لما يقفل التطبيق خالص:
     أي قيمة قديمة محفوظة بتتصفّر، والقفل بكلمة المرور
     بيحصل بس عند فتح التطبيق من جديد أو القفل اليدوي */
  st.autoLockMinutes = 0;
  /* بقايا بوت قديمة في بيانات/نسخ احتياطية سابقة: بتتمسح بأمان
     عند التحميل، من غير ما تلمس أي بيانات حقيقية */
  /* حالة واجهة (كارت/قسم مفتوح، تبويب، بحث، تمرير) محلية
     لكل جهاز بس: أي أثر ليها في بيانات جاية من مزامنة/
     استيراد قديم يتمسح هنا فما يتزامنش ولا يفتح حاجة عند
     جهاز تاني (بلاغ أحمد 2026-12-31) */
  ["openCustomers","openPlatforms","openCustomerActions",
   "openSubActions","settingsOpen","_settingsOpen","uiState",
   "currentView","activeTab","custSearch","accSearch",
   "expSearch","renewSearch","scrollTop"].forEach(function(k){
    delete st[k]; delete state[k]; });
  delete st.aiApiKey; delete st.groqApiKey; delete st.aiModel;
  delete st.aiProvider; delete st.aiProviderPicked; delete st.groqFastModel;
  /* تذكير النسخة الاحتياطية: تاريخ آخر تصدير ناجح، وتاريخ آخر مرة
     اتأجل فيها التذكير (بيتأجل لبكرة بس). */
  /* الشكل لوحده مش كفاية: 2026-99-99 مش تاريخ نسخة حقيقي */
  st.lastBackupAt = validDateStr(st.lastBackupAt);
  st.backupDismissedOn = validDateStr(st.backupDismissedOn);
  /* تاريخ مستقبلي (ساعة جهاز غلط في نسخة مستوردة) كان
     بيوقف تذكير النسخة الاحتياطية للأبد */
  if(st.lastBackupAt > todayStr()) st.lastBackupAt = todayStr();
  if(st.backupDismissedOn > todayStr())
    st.backupDismissedOn = todayStr();
  function objs(list){
    return (Array.isArray(list) ? list : []).filter(function(x){
      return x && typeof x === "object" && !Array.isArray(x);
    });
  }
  /* النص بس (ورقم منتهي زي هاتف/باسورد رقمي من استيراد)
     يعدّي: كائن/مصفوفة/بوليان كانوا بيبقوا "[object Object]"
     و"true" ويتخزنوا ويتعرضوا، فبيرجعوا فاضي والافتراضي
     بتاع الحقل يشتغل */
  function str(v){ return cleanLoneSurrogates(
    typeof v === "string" ? v :
    (typeof v === "number" && isFinite(v) ? String(v) : "")); }
  /* سقوف سخية للنصوص: اسم/ملاحظة بميجا من استيراد أو مزامنة
     كانوا بيعدّوا ويتخزنوا ويتعرضوا زي ما هما. القص بالحروف
     الكاملة عشان الإيموجي ما يتقطعش نصين، والسقوف أوسع من
     أي إدخال حقيقي فما بتقطعش بيانات شرعية */
  function cap(v, n, keepLines){
    /* عوازل اتجاه خبيثة في اسم مستورد/متزامن ما تعكسش
       النص في الشاشة ولا في رسالة واتساب ولا التقويم،
       وحروف تحكم C0 ما تعديش: سطر جديد مزروع في اسم
       منصة كان بيحقن سطراً في رسالة واتساب للعميل.
       الملاحظات بس تحتفظ بأسطرها، وباقي الحقول سطر
       واحد فالسطر الجديد يبقى مسافة */
    var s = str(v).replace(/[\u202A-\u202E\u2066-\u2069\u206A-\u206F\u061C]/g, "");
    s = keepLines
      ? s.replace(/\r\n?/g, "\n")
         .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      : s.replace(/[\r\n\t]+/g, " ")
         .replace(/[\u0000-\u001F\u007F]/g, "");
    return s.length > n ? Array.from(s).slice(0, n).join("") : s;
  }
  /* سقف مبلغ زي النشر: 1e308 من استيراد جمعُه Infinity
     والمالية تعرض 0 و∞ في نفس الشاشة */
  /* تقريب لخانتين: مبلغ مستورد تحت القرش (100.004 أو
     0.004) كان بيبان صفر ويتحسب بيع/سعر في نفس الوقت،
     وتعديله يترفض. بعد التقريب العرض والعدّ والتعديل
     متفقين، والباقة اللي بقت صفر لسه ما بتتنشرش */
  function nonNeg(v){
    return Math.round(Math.min(1e15, Math.max(0, num(v))) * 100) / 100;
  }
  /* بوليان كنص من استيراد/مزامنة («false»/«true») قصدُه واضح:
     ما يتقلبش لعكسه. غير المعروف بيرجع للافتراضي */
  function boolVal(v, dflt){
    if(typeof v === "boolean") return v;
    if(typeof v === "string"){
      var t = v.trim().toLowerCase();
      if(t === "true" || t === "1" || t === "yes") return true;
      if(t === "false" || t === "0" || t === "no") return false;
    }
    if(typeof v === "number" && isFinite(v)) return v !== 0;
    return dflt;
  }
  function seatsVal(v){
    var n = Math.round(num(v));
    return v == null || !(n >= 1) ? null : Math.min(1000, n);
  }
  /* مدة عبثية من استيراد/مزامنة (مليار يوم) كانت بتعدي التطبيع
     وتطلع تاريخ تجديد NaN؛ السقف 100 سنة بأي وحدة موجودة */
  function durVal(v, unit){
    var n = num(v);
    if(!(n > 0)) return 1;
    return Math.min(n, unit === "days" ? 36500 : 1200);
  }
  /* معرّف مكرر/ناقص جاي من استيراد/مزامنة: الإصلاح من
     المحتوى بس، مش من ترتيب القائمة، زي إصلاح الدمج في
     app69 بالظبط (نفس النص الثابت ونفس البصمة): نفس
     السجلين بترتيب معكوس على جهازين كانوا بياخدوا
     معرّفات مختلفة (الأول يحتفظ بالأصلي) والدمج يضاعفهم.
     اللي يحتفظ بالمعرّف الأصلي هو صاحب أصغر نص ثابت في
     مجموعة التكرار عشان الروابط اللي بتشاور عليه تفضل
     على نفس السجل، والباقي معرّفه dup- وبصمة محتواه،
     والمتطابق تماماً يفرّقه عدّاد نفس البصمة (-2، -3)
     فالكل ياخد معرّفاً مميزاً ثابتاً مهما كان الترتيب */
  function stableForId(v, stack){
    if(v === null || typeof v !== "object") return JSON.stringify(v);
    if(stack.indexOf(v) >= 0) return '"[cycle]"';
    stack.push(v);
    var out;
    if(Array.isArray(v)){
      out = "[" + v.map(function(x){
        return stableForId(x, stack); }).join(",") + "]";
    } else {
      out = "{" + Object.keys(v).sort().map(function(k){
        return JSON.stringify(k) + ":" + stableForId(v[k], stack);
      }).join(",") + "}";
    }
    stack.pop();
    return out;
  }
  /* نفس بصمة syncHash في app69 حرفياً، عشان السجل المكرر
     ياخد نفس المعرّف سواء اتصلح هنا أو في دمج المزامنة */
  function idHash(text){
    var h1 = 5381, h2 = 52711;
    for(var i = 0; i < text.length; i++){
      var ch = text.charCodeAt(i);
      h1 = ((h1 << 5) - h1 + ch) | 0;
      h2 = ((h2 << 5) + h2 ^ ch) | 0;
    }
    return (h2 >>> 0).toString(16) + "-" + (h1 >>> 0).toString(16) +
      "-" + text.length;
  }
  /* معرّف أطول من سقف النصوص الغريبة: تقصيره ببصمة حتمية
     من النص الكامل، فمعرّفان بيختلفوا في آخر حرف ما
     يتصادموش بعد القص، وحقل ربط شايل نفس المعرّف الطويل
     بيتحول لنفس القيمة فالرابط يفضل سليم */
  function longIdCap(v){
    var t = String(v);
    return t.length > 5000
      ? t.slice(0, 100) + "-" + idHash(t) : t;
  }
  function repairIds(list){
    var rawIds = Object.create(null),
      dupGroups = Object.create(null), keepers = [];
    list.forEach(function(r){
      var rawId = str(r.id);
      if(!rawId) return;
      rawIds[rawId] = true;
      (dupGroups[rawId] = dupGroups[rawId] || []).push(r);
    });
    Object.keys(dupGroups).forEach(function(rawId){
      var group = dupGroups[rawId];
      if(group.length < 2){ keepers.push(group[0]); return; }
      var keeper = group[0], keeperText = stableForId(group[0], []);
      for(var gi = 1; gi < group.length; gi++){
        var text = stableForId(group[gi], []);
        if(text < keeperText){ keeper = group[gi]; keeperText = text; }
      }
      keepers.push(keeper);
    });
    var keeperSet = typeof Set !== "undefined" ? new Set(keepers) : null;
    var seenIds = Object.create(null),
      baseCounts = Object.create(null);
    list.forEach(function(r){
      var rawId = str(r.id);
      if(rawId && (keeperSet ? keeperSet.has(r)
                             : keepers.indexOf(r) >= 0)){
        r.id = rawId;
      } else {
        var base = "dup-" + idHash(stableForId(r, []));
        var occ = baseCounts[base] || 0;
        baseCounts[base] = occ + 1;
        var cand = occ ? base + "-" + (occ + 1) : base, n = occ + 2;
        while(seenIds[cand] || rawIds[cand])
          cand = base + "-" + (n++);
        r.id = cand;
      }
      seenIds[r.id] = true;
    });
    return list;
  }
  /* مجموعات معرّف مكرر قبل الإصلاح: اشتراك شايل المعرّف
     المكرر واسمه المحفوظ يطابق عضواً واحداً بس منها يتربط
     بيه بعد الإصلاح، بدل ما يفضل على صاحب المعرّف الأصلي */
  function dupGroupsOf(list){
    var groups = Object.create(null);
    list.forEach(function(r){
      var rawId = str(r.id);
      if(!rawId) return;
      (groups[rawId] = groups[rawId] || []).push(r);
    });
    Object.keys(groups).forEach(function(k){
      if(groups[k].length < 2) delete groups[k];
    });
    return groups;
  }
  function dupBindId(groups, rawId, savedName){
    var group = groups && groups[rawId];
    if(!group || !savedName) return "";
    var q = normalizeText(savedName);
    if(!q) return "";
    var hits = group.filter(function(r){
      return normalizeText(r.name) === q;
    });
    return hits.length === 1 ? hits[0].id : "";
  }
  var platformDupGroups = dupGroupsOf(objs(state.platforms));
  state.platforms = repairIds(objs(state.platforms)).map(function(p){
    p.name = cap(p.name, 200).trim() || "منصة";
    p.icon = cap(p.icon, 64); p.color = cap(p.color, 32);
    p.notes = cap(p.notes, 1000, true);
    p.category = cap(p.category, 100);
    p.active = boolVal(p.active, true);
    p.standardPlansSeeded = boolVal(p.standardPlansSeeded, false);
    p.plans = repairIds(objs(p.plans)).map(function(pl){
      pl.name = cap(pl.name, 200).trim() || "اشتراك";
      pl.durUnit = String(pl.durUnit == null ? "" : pl.durUnit)
        .trim().toLowerCase() === "days" ? "days" : "months";
      pl.durValue = durVal(pl.durValue, pl.durUnit);
      pl.price = nonNeg(pl.price); pl.cost = nonNeg(pl.cost);
      pl.seats = seatsVal(pl.seats);
      /* ختم آخر تعديل مقصود على الباقة نفسها (_pu): بيحسم
         دمج المزامنة على مستوى الباقة، فتصفير/تعديل مقصود
         أحدث يكسب، ونسخة قديمة بصفر ما تمسحش سعر. الغائب
         يفضل غائب عشان الترقية ما تختمش كل المنصات مرة واحدة */
      if(cappedStamp(pl._pu) > 0) pl._pu = cappedStamp(pl._pu);
      else delete pl._pu;
      return pl;
    });
    /* شواهد حذف الباقات: خريطة معرّف/مدة لوقت الحذف،
       التالف منها يتشال والفاضية ما تتخزنش */
    if(p.deletedPlans && typeof p.deletedPlans === "object" &&
       !Array.isArray(p.deletedPlans)){
      var cleanDel = {};
      Object.keys(p.deletedPlans).forEach(function(k){
        var ts = cappedTombStamp(p.deletedPlans[k]);
        if(ts > 0 && k.length <= 500) cleanDel[k] = ts;
      });
      var delKeys = Object.keys(cleanDel);
      if(delKeys.length > 1000){
        delKeys.sort(function(x, y){ return cleanDel[y] - cleanDel[x]; });
        delKeys.slice(1000).forEach(function(k){ delete cleanDel[k]; });
      }
      if(Object.keys(cleanDel).length) p.deletedPlans = cleanDel;
      else delete p.deletedPlans;
    } else delete p.deletedPlans;
    return p;
  });
  /* الباقات الجاهزة تتزرع هنا في التطبيع (طريق الحفظ)، مش
     وقت رسم الشاشة: الرسم ما يعدّلش البيانات. المنصة القديمة
     تاخد الناقصها مرة واحدة بعلامة standardPlansSeeded،
     والحفظ اللي بعده بيخزنها */
  state.platforms.forEach(function(p){ ensureStandardPlans(p); });
  /* منصة مكررة بنفس الاسم باقاتها الجاهزة بصفر ما تبانش
     كأن الأسعار اتعاد تعيينها: المسعّرة بتتنقل لها */
  carryPricedPlansAcrossDuplicates(state.platforms);
  /* متابعة العميل: شغالة افتراضياً بطلب أحمد، وبيقدر يقفلها من
     الإعدادات فتتمسح النسخ المنشورة. اللينك الافتراضي صفحة
     portal.html على لينك التطبيق الحالي */
  st.portalEnabled = boolVal(st.portalEnabled, true);
  if(typeof st.portalUrl !== "string" || st.portalUrl.length > 2000 ||
     !/^https:\/\//.test(st.portalUrl))
    st.portalUrl = "https://ahmedmohros1-del.github.io/submanager/portal.html";
  /* دخول العميل برقمه وكلمة مروره معاً، وكلمة المرور خاصة بيه:
     صلاحيتها وبديلها الثابت في _portalPwValidForRepair
     و_deterministicPortalPassword بره، نفس اللي فحص الحفظ
     الموجّه بيستخدمهم */
  var customerDupGroups = dupGroupsOf(objs(state.customers));
  state.customers = repairIds(objs(state.customers)).map(function(c){
    c.name = cap(c.name, 200).trim() || "عميل";
    c.phone = cap(c.phone, 32); c.notes = cap(c.notes, 1000, true);
    if(!_portalPwValidForRepair(c.portalPassword)){
      /* الناقصة أو الأقصر من 10 تتولد لها بديلة 10 حروف */
      c.portalPassword = _deterministicPortalPassword(c);
    }else
      /* السليمة تتخزن بصورتها المطبّعة بس: مسافات ضخمة
         حوالينها أو حروف صفرية جواها ما تتخزنش ولا
         تتنشر ولا تملأ خانة الباسورد الظاهرة عند أحمد */
      c.portalPassword = _portalPwNormForRepair(c.portalPassword);
    /* حقول الكود السري القديمة تتمسح من البيانات خالص دايماً.
       تصادم نفس الرقم الدولي ونفس كلمة المرور بين عميلين ما
       بيتصلحش هنا صامتاً: النشر بيتخطى واحد منهم وأحمد بيغيّر
       كلمة مرور واحد بنفسه */
    delete c.portalCode;
    delete c.portalLegacyCode;
    delete c.portalCodeMigratedAt;
    /* كلمة سابقة مؤقتة لفك طلب تجديد اتبعت قبل تغيير
       الباسورد: 7 أيام بس، وبعدها أو لو تالفة تتمسح */
    if(!_portalPwValidForRepair(c.portalPrevPassword) ||
       _portalPwNormForRepair(c.portalPrevPassword) ===
         String(c.portalPassword || "") ||
       !(num(c.portalPrevPasswordUntil) > Date.now()) ||
       num(c.portalPrevPasswordUntil) >
         Date.now() + 8 * 24 * 3600 * 1000){
      delete c.portalPrevPassword;
      delete c.portalPrevPasswordUntil;
    }else
      c.portalPrevPassword =
        _portalPwNormForRepair(c.portalPrevPassword);
    /* رقم سابق مؤقت لفك طلب تجديد اتبعت قبل تغيير الرقم:
       7 أيام بس، وبعدها أو لو تالف أو هو الرقم الحالي يتمسح */
    if(!/^\d{8,15}$/.test(String(c.portalPrevPhone || "")) ||
       String(c.portalPrevPhone) === normalizePhone(c.phone) ||
       !(num(c.portalPrevPhoneUntil) > Date.now()) ||
       num(c.portalPrevPhoneUntil) >
         Date.now() + 8 * 24 * 3600 * 1000){
      delete c.portalPrevPhone;
      delete c.portalPrevPhoneUntil;
    }
    return c;
  });
  delete state.learn; /* بقايا بوت قديمة */
  /* معرّف منصة قديم/يتيم (منصة اتحذفت واتعملت من جديد
     بمعرّف تاني، والسجل وصل بعدها بالمزامنة/الاستيراد)
     والاسم يطابق منصة حالية واحدة بس: يتربط بيها، بدل
     ما يفضل يتيماً وخيارات التجديد فاضية أو حذف المنصة
     يعدي رغم الحساب اللي عليها. الاسم المكرر ما يتخمّنش */
  function platRelinkId(id, name){
    if(id && state.platforms.some(function(pl){
      return pl.id === id; })) return id;
    var q = normalizeText(name || ""), hits = [];
    if(q) state.platforms.forEach(function(pl){
      if(normalizeText(pl.name) === q) hits.push(pl);
    });
    return hits.length === 1 ? hits[0].id : id;
  }
  state.accounts = repairIds(objs(state.accounts)).map(function(a){
    a.name = cap(a.name, 200).trim() || "حساب";
    a.platformId = str(a.platformId);
    a.platformName = cap(a.platformName, 200);
    a.platformId = platRelinkId(a.platformId, a.platformName);
    a.email = cap(a.email, 254); a.notes = cap(a.notes, 1000, true);
    a.start = validDateValue(a.start); a.end = validDateValue(a.end);
    a.seats = seatsVal(a.seats);
    a.renewalCost = nonNeg(a.renewalCost);
    /* صفر مكتوب قصداً (حساب مجاني) غير حقل فاضي مش محدد:
       العلامة بتفرّقهم، والبيانات القديمة من غير علامة تكلفتها
       الموجبة محددة وصفرها يفضل غير محدد زي ما كان */
    /* علامة كنص «false» من استيراد قصدها مش محددة،
       و!! كانت بتقلبها لمحددة (حساب مجاني وهمي) */
    a.renewalCostSet = boolVal(a.renewalCostSet, false) ||
      a.renewalCost > 0;
    a.status = String(a.status || "").trim().toLowerCase() === "paused"
      ? "paused" : "active";
    return a;
  });
  var custNameIndex = null;
  state.subscriptions = repairIds(objs(state.subscriptions)).map(function(x){
    x.customerId = str(x.customerId);
    x.customerName = cap(x.customerName, 200);
    /* اشتراك قديم من غير معرّف عميل واسمه وحيد: بيتربط بعميله
       عشان يظهر تحته ودينه يتحسب عليه، مش في المالية بس.
       الاسم المكرر ما بنخمّنش صاحبه، والمعرّف المحذوف ما بيتربطش
       بعميل جديد بنفس الاسم */
    if(!x.customerId && x.customerName){
      /* فهرس أسماء مرة واحدة بدل لف على كل العملاء وتطبيع
         أسمائهم من جديد لكل اشتراك قديم من غير معرّف */
      if(!custNameIndex)
        custNameIndex = saleNameIndex(state.customers);
      var hitId = saleNameIndexLookup(custNameIndex, x.customerName);
      if(hitId) x.customerId = hitId;
    }
    if(x.customerId && x.customerName){
      var dupCustId = dupBindId(customerDupGroups,
        x.customerId, x.customerName);
      if(dupCustId) x.customerId = dupCustId;
    }
    x.platformId = str(x.platformId);
    x.platformName = cap(x.platformName, 200);
    if(x.platformId && x.platformName){
      var dupPlatId = dupBindId(platformDupGroups,
        x.platformId, x.platformName);
      if(dupPlatId) x.platformId = dupPlatId;
    }
    /* اشتراك قديم باسم منصة بس من غير معرّف، والاسم يطابق
       منصة واحدة بس: يتربط بيها فخيارات تجديده تظهر.
       الاسم المكرر ما يتخمّنش صاحبه */
    x.platformId = platRelinkId(x.platformId, x.platformName);
    x.planId = str(x.planId); x.planName = cap(x.planName, 200);
    x.start = validDateValue(x.start); x.end = validDateValue(x.end);
    x.price = nonNeg(x.price); x.cost = nonNeg(x.cost); x.paid = nonNeg(x.paid);
    x.durUnit = String(x.durUnit == null ? "" : x.durUnit)
      .trim().toLowerCase() === "days" ? "days" : "months";
    x.durValue = durVal(x.durValue, x.durUnit);
    x.status = String(x.status || "").trim().toLowerCase() === "cancelled"
      ? "cancelled" : "active";
    /* معرّف حساب رقمي (بيانات قديمة/استيراد) يتحول لنص زي باقي
       المعرّفات، وإلا الربط بالمقعد والحساب بيضيع بصمت */
    x.accountId = x.accountId == null ? null : str(x.accountId);
    x.notes = cap(x.notes, 1000, true); x.ref = cap(x.ref, 200);
    /* سجل الفترات: لفة واحدة بدل تصفية وmap ومصفوفات وسيطة،
       بنفس التنضيف بالظبط (التطبيع بيحصل مع كل حفظ) */
    /* سقف أحدث 2000 فترة: السجل بيترتب بالإضافة فالأحدث آخره،
       و2000 فترة أبعد من أي عمر اشتراك حقيقي، فالدين والمالية
       ما يتأثروش، و20000 فترة من استيراد ما تتخزنش للأبد */
    var histIn = Array.isArray(x.history) ? x.history : [];
    if(histIn.length > 2000) histIn = histIn.slice(-2000);
    var histOut = [];
    for(var hi = 0; hi < histIn.length; hi++){
      var h = histIn[hi];
      if(!h || typeof h !== "object" || Array.isArray(h)) continue;
      /* نوع بمسافات (« دفع ») من استيراد: من غير قص كان
         بيتحول لفترة بيع في المالية بدل دفعة */
      h.date = validDateValue(h.date);
      h.type = cap(h.type, 100).trim();
      h.price = nonNeg(h.price); h.paid = nonNeg(h.paid);
      /* تكلفة مش مسجلة بتفضل null عشان المالية ترجع لتكلفة الاشتراك،
         بدل ما تتحول لصفر وتختفي من الربح */
      h.cost = h.cost == null ? null : nonNeg(h.cost);
      /* غياب الحقل (فترة قديمة قبل تسجيل الحساب لكل فترة) يفضل
         غايب: المالية وقتها ترجع لحساب الاشتراك الحالي زي ما
         كانت. null الصريحة فترة مستقلة قصداً وما ترجعش لحساب */
      if(h.accountId !== undefined)
        h.accountId = h.accountId == null || h.accountId === "" ?
          null : str(h.accountId);
      h.accountCost = h.accountCost == null ? null : nonNeg(h.accountCost);
      h.accountCostSet = boolVal(h.accountCostSet, false);
      /* لقطة منصة الفترة: مبيعاتها وتكلفتها يفضلوا على منصتها
         وقتها حتى لو الحساب أو الاشتراك اتنقل بعدين */
      if(h.platformName !== undefined)
        h.platformName = cap(h.platformName, 200);
      /* دفعات بتاريخ قبضها الفعلي: تاريخ الفترة للمالية الاستحقاقية،
         وتاريخ القبض لمعرفة الفلوس دخلت إمتى فعلاً */
      if(Array.isArray(h.payLog)){
        /* أحدث 2000 دفعة بس، بنفس منطق سقف الفترات */
        var payIn = h.payLog.length > 2000
          ? h.payLog.slice(-2000) : h.payLog;
        var payOut = [];
        for(var pi = 0; pi < payIn.length; pi++){
          var pp = payIn[pi];
          if(!pp || typeof pp !== "object" || Array.isArray(pp))
            continue;
          var pDate = validDateValue(pp.date);
          var pAmt = nonNeg(pp.amount);
          if(pDate && pAmt > 0){
            var payRow = { date:pDate, amount:pAmt };
            /* معرّف الدفعة يفضل محفوظ: دمج جهازين بيفرّق بيه
               بين دفعتين متزامنتين ونفس الدفعة المتزامنة */
            if(str(pp.id) !== "")
              payRow.id = str(pp.id).slice(0, 100);
            payOut.push(payRow);
          }
        }
        /* سجل قبض أكبر من مدفوع فترته (استيراد/بيانات قديمة):
           يتقص عند المدفوع زي سجل دفعات البيع، وإلا «مين دفع»
           يحسب أكتر من اللي اتدفع فعلاً */
        var payLeft = h.paid, payCapped = [];
        payOut.forEach(function(pp){
          if(payLeft <= 0) return;
          var amt = Math.min(pp.amount, payLeft);
          payLeft -= amt;
          if(amt > 0){
            var cappedRow = { date:pp.date, amount:amt };
            if(pp.id) cappedRow.id = pp.id;
            payCapped.push(cappedRow);
          }
        });
        h.payLog = payCapped;
      } else delete h.payLog;
      histOut.push(h);
    }
    x.history = histOut;
    /* سجل فترات مستورد متناقض مع سعر الاشتراك ومدفوعه:
       المالية كانت بتصدّق نقدي السجل أو مجموع فتراته،
       فـ«الباقي على العملاء» يختلف عن كارت العميل والمنشور
       اللي مصدرهم price/paid. التوفيق هنا مرة واحدة عند
       التطبيع: نقدي السجل الزايد عن اللي يسيب الباقي
       الحالي نفسه يتقص من أحدث دفعاته (توزيع الشهور
       الأقدم يفضل زي ما هو)، ولو مجموع الفترات نفسه
       أقل من الباقي الحالي فالفرق يتحط على سعر أحدث
       فترة، فالمالية والكارت والمنشور يتفقوا. العمليات
       العادية سجلها متفق أصلاً فما بتتلمسش، والملغي
       مدفوعه دخل محفوظ فما بيتلعبش فيه */
    if(x.status !== "cancelled"){
      var owedNow = Math.max(0, x.price - x.paid);
      if(owedNow > 0.005){
        var periodRows = histOut.filter(function(h){
          return String(h.type || "").trim() !== "دفع";
        });
        /* فترة واحدة المالية بتاخد سعر الاشتراك الحالي
           نفسه سطراً لها، ومتعدد الفترات مجموع أسعارها */
        var rowTotal = periodRows.length > 1
          ? periodRows.reduce(function(t, h){
              return t + h.price; }, 0)
          : x.price;
        var histCash = histOut.reduce(function(t, h){
          return t + h.paid; }, 0);
        var impliedCash = rowTotal - owedNow;
        if(histCash > impliedCash + 0.005){
          var excessCash = Math.round(
            (histCash - Math.max(0, impliedCash)) * 100) / 100;
          for(var ci = histOut.length - 1;
              ci >= 0 && excessCash > 0.005; ci--){
            var cutPaid = Math.min(histOut[ci].paid, excessCash);
            if(!(cutPaid > 0)) continue;
            histOut[ci].paid = Math.round(
              (histOut[ci].paid - cutPaid) * 100) / 100;
            excessCash = Math.round(
              (excessCash - cutPaid) * 100) / 100;
            if(Array.isArray(histOut[ci].payLog)){
              var payExcess = histOut[ci].payLog.reduce(
                function(t, p){ return t + p.amount; }, 0) -
                histOut[ci].paid;
              for(var pj = histOut[ci].payLog.length - 1;
                  pj >= 0 && payExcess > 0.005; pj--){
                var cutLog = Math.min(
                  histOut[ci].payLog[pj].amount, payExcess);
                histOut[ci].payLog[pj].amount = Math.round(
                  (histOut[ci].payLog[pj].amount - cutLog) *
                  100) / 100;
                payExcess = Math.round(
                  (payExcess - cutLog) * 100) / 100;
              }
              histOut[ci].payLog = histOut[ci].payLog.filter(
                function(p){ return p.amount > 0; });
            }
          }
          if(impliedCash < -0.005 && periodRows.length > 1){
            var lastPeriod = periodRows[periodRows.length - 1];
            lastPeriod.price = Math.round(
              (lastPeriod.price - impliedCash) * 100) / 100;
          }
        }
      }
    }
    return x;
  });
  state.expenses = repairIds(objs(state.expenses)).map(function(e){
    e.title = cap(e.title || e.name, 200);
    e.category = cap(e.category, 100); e.notes = cap(e.notes, 1000, true);
    e.date = validDateValue(e.date);
    /* مصروف سالب من بيانات قديمة ميرفعش الربح */
    e.amount = nonNeg(e.amount != null ? e.amount :
      (e.cost != null ? e.cost : e.price));
    return e;
  });
  delete state.cases; /* سجل تدريب بوت قديم */
  /* المبيعات: خانة جديدة، ولو مش موجودة في بيانات قديمة بتفتح فاضية
     من غير ما تلمس أي حاجة موجودة. */
  state.sales = repairIds(objs(state.sales)).map(function(x){
    /* بيع من غير معرّف أو بمعرّف مكرر بياخد معرّف جديد، عشان حذف
       واحد ميمسحش التاني معاه */
    x.date = validDateValue(x.date);
    x.customerName = cap(x.customerName, 200);
    x.service = cap(x.service, 200);
    /* البيع مربوط بالعميل بمعرّفه لو معروف، عشان عميل اتحذف
       واتضاف تاني بنفس الاسم ما يرثش بيعه القديم بالاسم بس */
    x.customerId = str(x.customerId);
    x.notes = cap(x.notes, 1000, true);
    x.amount = nonNeg(x.amount); x.paid = nonNeg(x.paid);
    x.status = String(x.status || "").trim().toLowerCase() === "cancelled"
      ? "cancelled" : "active";
    /* مدفوع أكبر من مبلغ البيع (استيراد/بيانات قديمة) كان بيضخّم
       «المدفوع» في المالية فوق المبيعات نفسها؛ كل مسارات الإدخال
       بتقصّه عند المبلغ، والملغي بس زيادته دخل محفوظ فتفضل */
    if(String(x.status || "") !== "cancelled" && x.paid > x.amount)
      x.paid = x.amount;
    return x;
  });
  /* سجل دفعات البيع: لو جاي من استيراد مش مصفوفة أو فيه سطور
     تالفة، كان بيوقع «مين دفع»؛ يتنضف زي باقي السجلات */
  /* سطر لبيع اتمسح أو مش موجود (نسخة احتياطية قديمة/استيراد)
     كان بيفضل يتحسب دخلاً في «مين دفع» رغم إن البيع نفسه مش
     موجود، وسطر أكبر من مدفوع بيعه كان بيضخّم الدفعات فوق
     المدفوع الحقيقي؛ اليتيم يتشال والمجموع يتقص عند المدفوع */
  var paidBySaleId = Object.create(null);
  state.sales.forEach(function(x){ paidBySaleId[x.id] = nonNeg(x.paid); });
  state.salePayLog = repairIds(objs(state.salePayLog)).map(function(l){
    l.saleId = str(l.saleId);
    l.amount = nonNeg(l.amount);
    l.date = validDateValue(l.date);
    l.customer = cap(l.customer, 200);
    return l;
  }).filter(function(l){
    if(!(l.saleId in paidBySaleId)) return false;
    l.amount = Math.min(l.amount, paidBySaleId[l.saleId]);
    paidBySaleId[l.saleId] -= l.amount;
    return l.amount > 0;
  });
  /* سجل قرارات التجديد: سطر لكل طلب اتقرر (موافقة/رفض)
     بمعرّف الطلب نفسه، فتكرار نفس المعرّف (جهازين قرروا أو
     دمج) يطوي لأحدث قرار بدل سطرين ورسالتين للعميل. التالف
     أو قرار غير معروف بيتمسح، والسقف أحدث 500 قرار عشان
     حجم المزامنة ما يكبرش بلا حد */
  /* سقف أوقات السجلات بساعة مصححة من الخادم لو عرفناها،
     وترتيب السقف بترتيب الدخول عند التساوي: ساعة متأخرة
     سنين كانت بتساوي الكل والترتيب بالمعرّف يوقع الأحدث */
  var logNow = (typeof syncNowMs === "function"
    ? syncNowMs() : Date.now()) + 5 * 60 * 1000;
  /* ختم المزامنة _u/_by في السجلات: ما يتاخدش خام، نص
     ضخم أو ختم مستقبلي عبثي كان بيقعد ويتزامن ويكسب
     الدمج للأبد. _u رقم بسقف logNow و_by بسقف 80 حرف */
  function capStamp(row, r){
    if(r._u != null){
      var u = num(r._u);
      if(isFinite(u) && u > 0) row._u = Math.min(u, logNow);
    }
    if(r._by != null) row._by = cap(r._by, 80);
  }
  var renewalLogById = Object.create(null);
  objs(state.renewalLog).forEach(function(r, ord){
    var id = str(r.id).slice(0, 100);
    if(!id || (r.status !== "approved" && r.status !== "rejected"))
      return;
    function ts(v){
      var n = num(v);
      /* سقف عند دلوقتي + هامش: ساعة جهاز غلط لقدام ما
         تخليش قرارات مستقبلية تكسب الطي والسقف للأبد */
      return isFinite(n) && n > 0
        ? Math.min(n, logNow) : 0;
    }
    var row = {
      id:id, status:r.status,
      customerId:str(r.customerId).slice(0, 500),
      sid:str(r.sid).slice(0, 500),
      name:cap(r.name, 200),
      phone:cap(r.phone, 32),
      password:Array.from(str(r.password)).slice(0, 64).join(""),
      platform:cap(r.platform, 100),
      plan:cap(r.plan, 100),
      months:Math.min(1200, Math.max(0, Math.round(num(r.months)))),
      price:Math.min(1e15, nonNeg(r.price)),
      fullPrice:Math.min(1e15, nonNeg(r.fullPrice)),
      payMethod:cap(r.payMethod, 20),
      payerPhone:cap(r.payerPhone, 32),
      payTo:cap(r.payTo, 64),
      requestedAt:ts(r.requestedAt), decidedAt:ts(r.decidedAt),
      newEnd:validDateValue(r.newEnd)
    };
    capStamp(row, r);
    row._ord = ord;
    var prev = renewalLogById[id];
    /* تساوي وقت القرار: كاسر تعادل حتمي ما يقلبش بترتيب
       المصفوفة، الموافقة تكسب الرفض وبعدها المحتوى الثابت */
    if(!prev || row.decidedAt > prev.decidedAt ||
       (row.decidedAt === prev.decidedAt &&
        ((row.status === "approved" &&
          prev.status !== "approved") ||
         (row.status === prev.status &&
          stableForId(Object.assign({}, row, {_ord:0}), []) <
          stableForId(Object.assign({}, prev, {_ord:0}), [])))))
      renewalLogById[id] = row;
  });
  state.renewalLog = Object.keys(renewalLogById).map(function(id){
    return renewalLogById[id];
  }).sort(function(a, b){
    return (b.decidedAt - a.decidedAt) || (b._ord - a._ord);
  }).slice(0, 500).map(function(r){ delete r._ord; return r; });
  /* سجل رسائل تغيير الباسورد: سطر لكل تغيير اتطبق، بيتنشر
     للعميل «تم تغيير الباسورد» مرة واحدة. التالف يتمسح
     والسقف أحدث 500 زي سجل التجديدات */
  var pwNoticeById = Object.create(null);
  objs(state.pwNoticeLog).forEach(function(r, ord){
    var id = str(r.id).slice(0, 100);
    if(!id) return;
    var at = num(r.decidedAt);
    var row = { id:id,
      customerId:str(r.customerId).slice(0, 500),
      status:r.status === "pwno" ? "pwno" : "pw",
      decidedAt:isFinite(at) && at > 0
        ? Math.min(at, logNow) : 0,
      requestedAt:cappedStamp(r.requestedAt) };
    capStamp(row, r);
    row._ord = ord;
    var prev = pwNoticeById[id];
    if(!prev || row.decidedAt > prev.decidedAt ||
       (row.decidedAt === prev.decidedAt &&
        ((row.status === "pw" && prev.status !== "pw") ||
         (row.status === prev.status &&
          stableForId(Object.assign({}, row, {_ord:0}), []) <
          stableForId(Object.assign({}, prev, {_ord:0}), [])))))
      pwNoticeById[id] = row;
  });
  state.pwNoticeLog = Object.keys(pwNoticeById).map(function(id){
    return pwNoticeById[id];
  }).sort(function(a, b){
    return (b.decidedAt - a.decidedAt) || (b._ord - a._ord);
  }).slice(0, 500).map(function(r){ delete r._ord; return r; });
  /* لقطات طلبات تجديد عميل اتحذف وعنده طلب معلّق مدفوع:
     سطر لكل طلب بمعرّفه، التالف يتمسح والسقف أحدث 500 زي
     سجل التجديدات، فالطلب ما يختفيش بصمت بعد الحذف */
  var orphanById = Object.create(null);
  objs(state.orphanRenewals).forEach(function(r, ord){
    var id = str(r.id).slice(0, 100);
    if(!id) return;
    var at = num(r.at);
    var row = { id:id,
      customerId:str(r.customerId).slice(0, 500),
      sid:str(r.sid).slice(0, 500),
      name:cap(r.name, 200),
      phone:cap(r.phone, 32),
      password:Array.from(str(r.password)).slice(0, 64).join(""),
      platform:cap(r.platform, 100),
      plan:cap(r.plan, 100),
      months:Math.min(1200, Math.max(0, Math.round(num(r.months)))),
      price:Math.min(1e15, nonNeg(r.price)),
      fullPrice:Math.min(1e15, nonNeg(r.fullPrice)),
      at:isFinite(at) && at > 0
        ? Math.min(at, logNow) : 0,
      payMethod:cap(r.payMethod, 20),
      payerPhone:cap(r.payerPhone, 32),
      payTo:cap(r.payTo, 64),
      /* لقطة طلب تغيير باسورد صاحب رقمه مش موجود (العميل
         اتحذف): علامتها تفضل عشان تبان وتترفض من مكانها */
      pwChangeId:cap(r.pwChangeId, 100),
      invalid:cap(r.invalid, 100),
      undecryptable:!!r.undecryptable };
    capStamp(row, r);
    row._ord = ord;
    var prev = orphanById[id];
    if(!prev || row.at > prev.at ||
       (row.at === prev.at &&
        stableForId(Object.assign({}, row, {_ord:0}), []) <
          stableForId(Object.assign({}, prev, {_ord:0}), [])))
      orphanById[id] = row;
  });
  state.orphanRenewals = Object.keys(orphanById).map(function(id){
    return orphanById[id];
  }).sort(function(a, b){
    return (b.at - a.at) || (b._ord - a._ord);
  }).slice(0, 500).map(function(r){ delete r._ord; return r; });
  /* قوالب مكررة/ناقصة المعرّف بتتصلح زي باقي المجموعات، وإلا
     الدمج بيطوي اتنين في واحد */
  state.templates = repairIds(objs(state.templates)).map(function(t){
    Object.keys(t).forEach(function(k){
      if(typeof t[k] === "string" && t[k].length > 5000)
        t[k] = k === "id" ? longIdCap(t[k])
          : Array.from(cleanLoneSurrogates(t[k]))
            .slice(0, 5000).join("");
    });
    return t;
  });
  /* طرق الدفع بسقوفها المعروفة: الاسم 100 والأرقام 64.
     الرقم الأطول يتفرّغ بدل ما يتقص (رقم ناقص العميل
     يحوّل عليه أخطر من غيابه، زي النشر بالظبط)، والغائب
     يفضل غائب عشان القيم الابتدائية ترجع في النشر */
  /* نوع غلط (كائن/مصفوفة/بوليان) يتمسح فيرجع غائب زي ما
     كان، بدل ما يتعرض "[object Object]" في الإعدادات */
  if(st.payName != null){
    if(typeof st.payName === "string" ||
       typeof st.payName === "number")
      st.payName = cap(st.payName, 100);
    else delete st.payName;
  }
  ["payInstapay", "payWallet"].forEach(function(k){
    if(st[k] == null) return;
    if(typeof st[k] === "number" && isFinite(st[k]))
      st[k] = String(st[k]);
    if(typeof st[k] !== "string") delete st[k];
    else if(st[k].length > 64) st[k] = "";
  });
  /* رقم/لينك نسيت كلمة المرور: نوع غلط يتمسح، والأطول
     من 500 يتفرّغ بدل ما يتقص لينك غلط */
  if(st.forgotContact != null){
    if(typeof st.forgotContact === "number" &&
       isFinite(st.forgotContact))
      st.forgotContact = String(st.forgotContact);
    if(typeof st.forgotContact !== "string")
      delete st.forgotContact;
    else if(st.forgotContact.length > 500)
      st.forgotContact = "";
  }
  /* حقول غريبة ضخمة من استيراد/مزامنة في الإعدادات أو أي
     سجل: النص الطويل يتقص بسقف سخي والكائن/المصفوفة
     الضخمة تتشال، فما تتخزنش وتتزامن للأبد. الحقول
     المعروفة المتداخلة (باقات/فترات/شواهد حذف) بره
     الفحص لأن سقوفها فوق أصلاً */
  function capUnknown(rec, exempt){
    if(!rec || typeof rec !== "object") return;
    Object.keys(rec).forEach(function(k){
      if(k === "plans" || k === "history" ||
         k === "deletedPlans") return;
      /* سجل قبض الفترة حقل معروف بسقوفه (أحدث 2000 دفعة
         ومتقيد بمدفوع الفترة فوق): حذفه ككائن ضخم كان
         بيضيّع تواريخ القبض الفعلية بصمت */
      if(k === "payLog") return;
      /* كلمة مرور المالك/المزامنة ما تتقصش أبداً: قصّها
         عند 5000 كان بيفصل المزامنة عن كلمة الدخول بصمت.
         طولها بيتحكم فيه وقت الإنشاء/التغيير بس */
      if(k === "syncPassword") return;
      if(exempt && exempt[k]) return;
      var v = rec[k];
      if(typeof v === "string" && v.length > 5000)
        rec[k] = (k === "id" || k === "sid" || /Id$/.test(k))
          ? longIdCap(v)
          : Array.from(cleanLoneSurrogates(v))
            .slice(0, 5000).join("");
      else if(v && typeof v === "object"){
        var len = 0;
        try{ len = JSON.stringify(v).length; }catch(e){ len = 0; }
        if(len > 20000) delete rec[k];
      }
    });
  }
  /* حقول غريبة على مستوى الحالة نفسه: نص ضخم أو كائن
     ضخم من استيراد/مزامنة كان بيقعد للأبد ويتخزن ويتزامن.
     المعروف كله بره الفحص (مجموعاته ليها سقوفها فوق
     و_sync شواهد الحذف)، والغريب الصغير يفضل زي ما هو */
  capUnknown(state, { version:1, settings:1, platforms:1,
    customers:1, accounts:1, subscriptions:1, expenses:1,
    sales:1, salePayLog:1, templates:1, renewalLog:1,
    pwNoticeLog:1, orphanRenewals:1, _sync:1 });
  capUnknown(st);
  /* أختام السجلات الرئيسية وبيانات المزامنة: نفس سقف
     سجلات القرارات، فختم مستقبلي عبثي ما يكسبش الدمج
     ولا سباق باسورد العميل ولا حمل الأسعار للأبد، و_by
     بسقف 80 حرف زي capStamp */
  function capRecordStamps(rec){
    if(!rec || typeof rec !== "object") return;
    if(rec._u != null){
      var u = cappedStamp(rec._u);
      if(u > 0) rec._u = u; else delete rec._u;
    }
    if(rec._by != null) rec._by = cap(rec._by, 80);
    if(rec.portalPasswordU != null){
      var pu2 = cappedStamp(rec.portalPasswordU);
      if(pu2 > 0) rec.portalPasswordU = pu2;
      else delete rec.portalPasswordU;
    }
    if(rec._fu && typeof rec._fu === "object" &&
       !Array.isArray(rec._fu))
      Object.keys(rec._fu).forEach(function(k){
        rec._fu[k] = cappedStamp(rec._fu[k]);
      });
  }
  [state.platforms, state.customers, state.accounts,
   state.subscriptions, state.expenses, state.sales,
   state.salePayLog, state.templates].forEach(function(list){
    (list || []).forEach(capRecordStamps);
  });
  if(state._sync && typeof state._sync === "object" &&
     !Array.isArray(state._sync)){
    var syncMeta = state._sync;
    ["settingsU", "pendingSettingsU"].forEach(function(k){
      if(syncMeta[k] != null) syncMeta[k] = cappedStamp(syncMeta[k]);
    });
    if(syncMeta.settingsFU && typeof syncMeta.settingsFU ===
       "object" && !Array.isArray(syncMeta.settingsFU))
      Object.keys(syncMeta.settingsFU).forEach(function(k){
        syncMeta.settingsFU[k] = cappedStamp(syncMeta.settingsFU[k]);
      });
    if(syncMeta.custAlias && typeof syncMeta.custAlias ===
       "object" && !Array.isArray(syncMeta.custAlias)){
      Object.keys(syncMeta.custAlias).forEach(function(id){
        var e = syncMeta.custAlias[id];
        if(!e || typeof e !== "object" || Array.isArray(e) ||
           typeof e.to !== "string" || !e.to || e.to === id){
          delete syncMeta.custAlias[id]; return;
        }
        e.to = e.to.slice(0, 100);
        e.u = cappedStamp(e.u);
      });
      var aliasIds = Object.keys(syncMeta.custAlias);
      if(aliasIds.length > 5000){
        aliasIds.sort(function(x, y){
          return num(syncMeta.custAlias[x].u) -
            num(syncMeta.custAlias[y].u);
        });
        aliasIds.slice(0, aliasIds.length - 5000)
          .forEach(function(id){
            delete syncMeta.custAlias[id];
          });
      }
    }
    /* ذاكرة مستندات البوابة المنشورة: استيراد/ترحيل تالف
       بعدد ضخم كان بيعدي زي ما هو فيتخزن ويتشفر مع كل
       حفظ. تنضيف شكل وسقف 5000 الأحدث (زي custAlias)؛
       النشر نفسه بيعيد بناءها من المطلوب فالقص آمن */
    if(syncMeta.portalKnownDocs &&
       typeof syncMeta.portalKnownDocs === "object" &&
       !Array.isArray(syncMeta.portalKnownDocs)){
      Object.keys(syncMeta.portalKnownDocs).forEach(function(id){
        var e = syncMeta.portalKnownDocs[id];
        if(!e || typeof e !== "object" || Array.isArray(e) ||
           id.length > 200){
          delete syncMeta.portalKnownDocs[id]; return;
        }
        Object.keys(e).forEach(function(k){
          if(typeof e[k] === "string" && e[k].length > 500)
            e[k] = e[k].slice(0, 500);
          else if(e[k] && typeof e[k] === "object")
            delete e[k];
        });
      });
      var knownIds = Object.keys(syncMeta.portalKnownDocs);
      if(knownIds.length > 5000){
        knownIds.sort(function(x, y){
          var ex = syncMeta.portalKnownDocs[x],
            ey = syncMeta.portalKnownDocs[y];
          return num(ex.u || ex.at) - num(ey.u || ey.at);
        });
        knownIds.slice(0, knownIds.length - 5000)
          .forEach(function(id){
            delete syncMeta.portalKnownDocs[id];
          });
      }
    }
    ["tomb", "baseU", "pendingU"].forEach(function(mapName){
      var capFn = mapName === "tomb" ? cappedTombStamp : cappedStamp;
      var byColl = syncMeta[mapName];
      if(!byColl || typeof byColl !== "object" ||
         Array.isArray(byColl)) return;
      Object.keys(byColl).forEach(function(c){
        var inner = byColl[c];
        if(!inner || typeof inner !== "object" ||
           Array.isArray(inner)) return;
        Object.keys(inner).forEach(function(id){
          inner[id] = capFn(inner[id]);
        });
      });
    });
  }
  [state.platforms, state.customers, state.accounts,
   state.subscriptions, state.expenses, state.sales,
   state.salePayLog, state.templates].forEach(function(list){
    (list || []).forEach(function(rec){
      capUnknown(rec);
      if(rec && Array.isArray(rec.plans))
        rec.plans.forEach(capUnknown);
      if(rec && Array.isArray(rec.history))
        rec.history.forEach(capUnknown);
    });
  });
}
/* بحث خطي بيقف عند أول مطابقة، من غير مصفوفة وسيطة لكل نداء:
   دي بتتنادى آلاف المرات في رسم الشاشات والمالية والنشر */
function findPlatform(id){
  var list = state.platforms || [];
  for(var i = 0; i < list.length; i++)
    if(list[i].id === id) return list[i];
  return null;
}
function findCustomer(id){
  var list = state.customers || [];
  for(var i = 0; i < list.length; i++)
    if(list[i].id === id) return list[i];
  return null;
}
function findSub(id){
  var list = state.subscriptions || [];
  for(var i = 0; i < list.length; i++)
    if(list[i].id === id) return list[i];
  return null;
}
function findAccount(id){
  var list = state.accounts || [];
  for(var i = 0; i < list.length; i++)
    if(list[i].id === id) return list[i];
  return null;
}
/* بيع يدوي لعميل معروف: المعرّف بيحسم، والاسم بديل للبيانات
   القديمة اللي مفيهاش معرّف بس. لو الاسم مكرر لعميلين (استيراد)
   ما بنخمّنش مين صاحب البيع. */
/* اسم البيع اليدوي نص حر: «محمدأحمد» من غير مسافة أو
   «أحمد محمد» معكوساً هو نفس العميل «محمد أحمد» (البحث
   والاقتراحات بتلاقيه كده)، فالمطابقة بمفتاح إلغاء
   المسافات وبترتيب الكلمات المفرز، والمكرر ما يتخمّنش */
function saleNameMatch(name, custName){
  var a = normalizeText(name || ""), b = normalizeText(custName || "");
  if(!a || !b) return false;
  if(a.replace(/\s+/g, "") === b.replace(/\s+/g, "")) return true;
  var ka = a.split(" ").sort().join(""), kb = b.split(" ").sort().join("");
  return ka === kb;
}
/* فهرس أسماء بمفتاحي saleNameMatch (من غير مسافات، وكلمات
   مفرزة ملزوقة): أي مسار بيجمع بيعاً قديماً بلا معرّف على
   عميله بالفهرس ده يطابق saleBelongsToCustomer بالظبط،
   بدل مطابقة الاسم المطبّع الحرفي اللي كانت بتضيّع البيع
   المعكوس/من غير مسافة من الكارت والنشر والتذكيرات.
   مفتاح لعميلين أو مفتاحا البيع لعميلين مختلفين = ما
   بنخمّنش صاحب البيع */
function saleNameKeys(name){
  var a = normalizeText(name || "");
  if(!a) return [];
  var k1 = a.replace(/\s+/g, "");
  var k2 = a.split(" ").sort().join("");
  return k1 === k2 ? [k1] : [k1, k2];
}
function saleNameIndex(customers){
  var map = Object.create(null);
  (customers || []).forEach(function(c){
    saleNameKeys(c && c.name).forEach(function(k){
      if(!(k in map)) map[k] = c.id;
      else if(map[k] !== c.id) map[k] = "";
    });
  });
  return map;
}
function saleNameIndexLookup(index, name){
  var keys = saleNameKeys(name), found = "";
  for(var i = 0; i < keys.length; i++){
    if(!(keys[i] in index)) continue;
    if(!index[keys[i]]) return "";
    if(found && found !== index[keys[i]]) return "";
    found = index[keys[i]];
  }
  return found;
}
function saleCustomerIdFor(name){
  if(!normalizeText(name || "")) return "";
  var hits = (state.customers || []).filter(function(c){
    return saleNameMatch(name, c.name);
  });
  return hits.length === 1 ? hits[0].id : "";
}
function saleBelongsToCustomer(sale, cust){
  if(!sale || !cust) return false;
  if(sale.customerId) return sale.customerId === cust.id;
  /* بيع قديم من غير معرّف واسم مكرر لعميلين: ما بنخمّنش صاحبه،
     وإلا دينه يتحسب على الاتنين وحذف واحد يلزق البيع فيه */
  if(!saleNameMatch(sale.customerName, cust.name)) return false;
  var hits = 0;
  (state.customers || []).forEach(function(c){
    if(saleNameMatch(sale.customerName, c.name)) hits++;
  });
  return hits === 1;
}
function accountPlatformName(a){
  var p = findPlatform(a.platformId);
  return p ? p.name : (a.platformName || "منصة");
}
function subPlatformName(s){
  var p = findPlatform(s.platformId);
  return p ? p.name : (s.platformName || "منصة");
}
/* اسم الباقة الحالي من الباقة نفسها: إعادة التسمية من جهاز تاني
   ممكن توصل بالمزامنة والاشتراك شايل الاسم القديم، فاللي يبان
   للعميل لازم يكون الاسم الجديد. الباقة اتحذفت: الاسم المحفوظ. */
function subPlanName(s){
  var p = findPlatform(s.platformId);
  if(p && s.planId){
    var plan = (p.plans || []).filter(function(x){
      return x.id === s.planId; })[0];
    if(plan && plan.name) return plan.name;
  }
  return s.planName || "";
}
function subActive(s){ return subRunning(s); }
/* تعريف واحد للشغال/اللي هيخلص لكل المسارات: غير ملغي + تاريخ انتهاء
   صالح فعلاً + أيام منتهية. التاريخ التالف أو المستحيل (31 فبراير)
   مش شغال ومش هيخلص ومبيطلعش NaN في أي تذكير. */
function validDateValue(v){
  /* الصيغة السليمة الجاهزة ترجع زي ما هي من غير قص ولا Date:
     التطبيع بيعدي على كل تواريخ البيانات مع كل حفظ */
  if(_validYmd(v)) return v;
  var s = latinDigits(v).trim();
  /* تاريخ دقيق بس، ناقص صفر زي 2024-1-01 بيتطبّع لصيغة
     YYYY-MM-DD وإلا المقارنة النصية بترتّب التواريخ غلط في
     المالية والفرز. لاحقة ملزوقة («2026-12-01xyz» أو رقم
     زايد «2026-12-201») مش تاريخ وما تتقصش لتاريخ صالح */
  var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if(m) return makeDateStr(+m[1], +m[2], +m[3]) || "";
  /* صيغة datetime معروفة من استيراد/مزامنة (ISO أو بمسافة):
     تاريخها يرجع زي ما هو مكتوب، بوقت صالح بس */
  m = /^(\d{4})-(\d{2})-(\d{2})[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:[Zz]|[+-](\d{2}):?(\d{2}))?$/
    .exec(s);
  if(m && +m[4] <= 23 && +m[5] <= 59 &&
     (m[6] == null || +m[6] <= 59) &&
     (m[7] == null || (+m[7] <= 14 && +m[8] <= 59)))
    return makeDateStr(+m[1], +m[2], +m[3]) || "";
  return "";
}
function subDaysLeft(s){
  if(!s || (!_validYmd(s.end) && !parseDate(s.end))) return null;
  var d = diffDays(todayStr(), s.end);
  return isFinite(d) ? d : null;
}
function subRunning(s){
  var d = subDaysLeft(s);
  return !!s && String(s.status || "") !== "cancelled" && d != null && d >= 0;
}
/* ترتيب عرض اشتراكات العميل: الشغال الأقرب انتهاءً الأول،
   وبعده المنتهي (الأحدث الأول)، والملغي آخر حاجة. الترتيب
   بالانتهاء بس كان بيحط المنتهي القديم فوق والشغال يختفي
   ورا سقف العرض. تاريخ تالف يتحط مع المنتهي آخر مجموعته */
function subDisplayGroup(s, today){
  if(String((s && s.status) || "") === "cancelled") return 2;
  var end = validDateValue(s && s.end);
  return end && end >= today ? 0 : 1;
}
function compareSubsForDisplay(a, b){
  var today = todayStr();
  var ga = subDisplayGroup(a, today), gb = subDisplayGroup(b, today);
  if(ga !== gb) return ga - gb;
  var ea = validDateValue(a && a.end), eb = validDateValue(b && b.end);
  if(ea !== eb){
    if(!ea) return 1;
    if(!eb) return -1;
    return ga === 0 ? (ea < eb ? -1 : 1) : (ea > eb ? -1 : 1);
  }
  var ia = String((a && a.id) || ""), ib = String((b && b.id) || "");
  return ia < ib ? -1 : (ia > ib ? 1 : 0);
}
function subExpiringWithin(s, n){
  var d = subDaysLeft(s);
  return !!s && String(s.status || "") !== "cancelled" &&
    d != null && d >= 0 && d <= n;
}
function platformNameMatches(want, got){
  var w = normalizeText(want || ""), g = normalizeText(got || "");
  if(!w || !g) return false;
  if(w === g) return true;
  /* نفس منصة بالاسم الرسمي أو مرادف كامل: «Apple» مش
     «Apple TV» و«Netflix» مش «NetflixXYZ»، إنما «نتفليكس»
     هي Netflix و«يوتيوب» هي YouTube Premium المسجلة */
  if(typeof samePlatformName === "function" &&
     samePlatformName(want, got)) return true;
  /* مرادفات كأسماء كاملة بس، ولو اتوصلوا ببعض عن طريق اسم
     وسيط («يوتيوب» و«youtube premium» عن طريق «youtube»)
     يبقوا نفس المنصة حتى لو مش مسجلة لسه. لاحقة وصفية
     معروفة («Disney+» و«ChatGPT Plus» و«Canva Pro» و
     «Amazon Prime Video») مش اسم منصة تانية، إنما «TV» و
     «Music» بيفرّقوا منصات فعلاً فما يتشالوش */
  function coreName(n){
    return n.replace(/\+$/, "")
      .replace(/ (plus|pro|premium|family|prime video|video|بلس|برو|بريميوم|فاميلي)$/, "")
      .trim();
  }
  w = coreName(w); g = coreName(g);
  if(w === g) return true;
  var seen = Object.create(null), queue = [w];
  seen[w] = true;
  while(queue.length){
    var cur = queue.pop();
    for(var i = 0; i < PLATFORM_ALIASES.length; i++){
      var pair = PLATFORM_ALIASES[i], other = null;
      if(cur === pair[0]) other = pair[1];
      else if(cur === pair[1]) other = pair[0];
      if(other && !seen[other]){
        if(other === g) return true;
        seen[other] = true;
        queue.push(other);
      }
    }
  }
  return false;
}
/* استعلام انتهاء واحد: بيحترم الفترة والمنصة والحساب الرئيسي،
   وبيستبعد الملغي والتاريخ التالف دايماً. */
function expiryQuery(opts){
  opts = opts || {};
  return (state.subscriptions || []).filter(function(s){
    if(!s || String(s.status || "") === "cancelled" || !parseDate(s.end)) return false;
    if(opts.from && s.end < opts.from) return false;
    if(opts.to && s.end > opts.to) return false;
    if(opts.maxDays != null && !subExpiringWithin(s, opts.maxDays)) return false;
    if(opts.platformName && !platformNameMatches(opts.platformName, subPlatformName(s))) return false;
    if(opts.accountId && s.accountId !== opts.accountId) return false;
    return true;
  }).sort(function(a, b){ return a.end < b.end ? -1 : (a.end > b.end ? 1 : 0); });
}
function accountExpiryQuery(opts){
  opts = opts || {};
  return (state.accounts || []).filter(function(a){
    if(!a || a.status === "paused" || a.status === "cancelled" || !parseDate(a.end)) return false;
    if(opts.from && a.end < opts.from) return false;
    if(opts.to && a.end > opts.to) return false;
    if(opts.platformName && !platformNameMatches(opts.platformName, accountPlatformName(a))) return false;
    if(opts.accountId && a.id !== opts.accountId) return false;
    return true;
  }).sort(function(a, b){ return a.end < b.end ? -1 : (a.end > b.end ? 1 : 0); });
}
/* قراءة مصروف موحدة: الحقول القديمة name/cost/price زي الجديدة
   title/amount بالظبط في كل المعالجات، حتى لو البيانات ما اتطبعتش. */
function expenseTitle(e){ return String((e && (e.title || e.name)) || ""); }
function expenseAmount(e){
  if(!e) return 0;
  return Math.max(0, num(e.amount != null ? e.amount :
    (e.cost != null ? e.cost : e.price)));
}
function expenseMatchesPhrase(e, phrase){
  var p = normalizeText(phrase || "");
  if(!p || !e) return false;
  /* مطابقة عبارة كاملة بحدود كلمات، و«ال» التعريف مش فارقة في
     أي طرف: «الإعلانات» بتطابق «إعلانات» و«إعلانات فيسبوك» ما
     بتطابقش «إعلانات جوجل» ولا «إعلانات» لوحدها */
  function toks(t){
    return normalizeText(t || "").split(" ").filter(Boolean).map(function(w){
      return w.length > 3 ? w.replace(/^ال/, "") : w;
    });
  }
  var want = toks(p);
  if(!want.length) return false;
  return [expenseTitle(e), e.category || ""].some(function(hay){
    var h = toks(hay);
    for(var i = 0; i + want.length <= h.length; i++){
      var ok = true;
      for(var j = 0; j < want.length; j++)
        if(h[i + j] !== want[j]){ ok = false; break; }
      if(ok) return true;
    }
    return false;
  });
}
function accountOccupancy(accountId, excludeSubId){
  /* المقعد المشغول دلوقتي بس: اشتراك لسه ما بدأش ما يحجزش
     مقعد النهاردة، ففترتين ما بيتقابلوش ما يتحسبوش اتنين.
     بداية ناقصة أو تالفة ونهاية لسه جاية: بيتحسب زي ما كان */
  var today = todayStr();
  return state.subscriptions.filter(function(s){
    if(s.accountId!==accountId || s.id===excludeSubId || !subActive(s))
      return false;
    var start = validDateValue(s.start);
    return !start || start <= today;
  }).length;
}
/* أعلى عدد شاغلين مقاعد في نفس الوقت داخل فترة معينة:
   اشتراكان مستقبليان متداخلان على حساب بمقعد واحد كانوا
   يتحفظوا من غير تحذير لأن الإشغال كان بيتحسب النهاردة بس،
   واشتراكان في وقتين مختلفين من فترة طويلة ما يتحسبوش
   اتنين مع بعض. بداية ناقصة/تالفة ونهاية صالحة: شاغل من
   أول الفترة زي قاعدة الإشغال الحالي. */
function accountSeatPeak(accountId, excludeSubId, from, to){
  var start0 = validDateValue(from), end0 = validDateValue(to);
  if(!accountId || !start0 || !end0 || end0 < start0) return 0;
  var events = Object.create(null);
  (state.subscriptions || []).forEach(function(s){
    if(!s || s.accountId !== accountId || s.id === excludeSubId ||
       String(s.status || "") === "cancelled") return;
    var end = validDateValue(s.end);
    if(!end || end < start0) return;
    var start = validDateValue(s.start) || start0;
    if(start > end0 || end < start) return;
    var a = start < start0 ? start0 : start;
    var b = end > end0 ? end0 : end;
    events[a] = (events[a] || 0) + 1;
    if(b < end0){
      var after = addDays(b, 1);
      events[after] = (events[after] || 0) - 1;
    }
  });
  var cur = 0, peak = 0;
  Object.keys(events).sort().forEach(function(d){
    cur += events[d];
    if(cur > peak) peak = cur;
  });
  return peak;
}
/* قلب اسم المنصة من غير لاحقة وصفية معروفة: «Disney+» و
   «ChatGPT Plus» و«Canva Pro» نفس منصاتها المسجلة بالعربي،
   فاللاحقة ما تعملش منصة تانية صفرية. «TV» و«Music» بيفرّقوا
   منصات فعلاً فما يتشالوش (نفس قاعدة platformNameMatches) */
function platformCoreName(n){
  return String(n || "").replace(/\+$/, "")
    .replace(/ (plus|pro|premium|family|prime video|video|بلس|برو|بريميوم|فاميلي)$/, "")
    .trim();
}
/* اسم المنصة بصيغته المسجلة: «يوتيوب» بترجع YouTube Premium
   المسجلة بدل ما تعمل منصة تانية منفصلة بنفس المعنى. */
var _canonNameCache = (typeof Map === "function") ? new Map() : null;
var _canonCtxCache = null;
function canonicalPlatformName(name){
  var typed = stripBidiControls(name).trim();
  if(!typed || !state) return typed;
  var q = normalizeText(typed);
  /* المالية بتنادي هنا لكل خدمة مختلفة، وكل نداء كان بيبني
     المرشحين ويطبّعهم ويرتّبهم ويمسح المرادفات من الصفر:
     500 خدمة و100 منصة كانوا بيجمّدوا الشاشة ثواني. سياق
     المرشحين (أسماء المنصات وباقاتها وحساباتها) بيتبني مرة
     ويتخزن، وأي تغيير اسم/باقة/حساب يغيّر بصمته فيبطلها،
     ونتيجة كل اسم متخزنة فوق نفس البصمة */
  /* سياق المرشحين متخزن على نسخة البيانات: أي حفظ/تطبيع
     بيحرّك dataVersion فيبطلها، فنداءات نفس الحرف في خانة
     المنصة ما يعيدوش بناء بصمة كل المنصات والحسابات */
  var ctxKey = null;
  if(_canonCtxCache && _canonCtxCache.ver === dataVersion &&
     _canonCtxCache.key)
    ctxKey = _canonCtxCache.key;
  else{
    var sigParts = [];
    (state.platforms || []).forEach(function(p){
      if(!p) return;
      sigParts.push("P", p.id || "", p.name || "");
      (p.plans || []).forEach(function(pl){
        sigParts.push(pl && pl.name || ""); });
    });
    (state.accounts || []).forEach(function(a){
      if(a) sigParts.push("A", a.platformId || "", a.platformName || "");
    });
    ctxKey = JSON.stringify(sigParts);
  }
  var cacheKey = typed + "\n" + ctxKey;
  if(_canonNameCache){
    var hit = _canonNameCache.get(cacheKey);
    if(hit !== undefined) return hit;
  }
  function done(result){
    if(_canonNameCache){
      if(_canonNameCache.size > 1000) _canonNameCache.clear();
      _canonNameCache.set(cacheKey, result);
    }
    return result;
  }
  var ctx = _canonCtxCache;
  if(ctx && ctx.key === ctxKey) ctx.ver = dataVersion;
  if(!ctx || ctx.key !== ctxKey){
    /* المرشحين: المنصات المسجلة + منصات الحسابات الرئيسية، عشان
       حساب Netflix يتلاقى بـ«نتفليكس» حتى لو المنصة مش في قائمة
       المنصات (بيانات جاية من مزامنة/استيراد) وما تتعملش منصة
       تانية بنفس المعنى */
    var candidates = [], seenCand = Object.create(null);
    (state.platforms || []).forEach(function(p){
      if(p && p.name && !seenCand[p.name]){
        seenCand[p.name] = true; candidates.push(p.name);
      }
    });
    (state.accounts || []).forEach(function(a){
      var n = a && accountPlatformName(a);
      if(n && !seenCand[n]){ seenCand[n] = true; candidates.push(n); }
    });
    var platByNorm = Object.create(null);
    (state.platforms || []).forEach(function(p){
      if(!p) return;
      var pn = normalizeText(p.name);
      if(!(pn in platByNorm)) platByNorm[pn] = p;
    });
    ctx = _canonCtxCache = { key:ctxKey, candidates:candidates,
      candNorms:candidates.map(function(n){ return normalizeText(n); }),
      platByNorm:platByNorm, ver:dataVersion };
  }
  var candidates = ctx.candidates, candNorms = ctx.candNorms;
  for(var ei = 0; ei < candidates.length; ei++)
    if(candNorms[ei] === q) return done(candidates[ei]);
  /* «Netflix شهري»: منصة + اسم باقتها المسجلة خدمة واحدة
     على منصتها، وإلا البيع اليدوي كان بيطلع سطر خدمة
     منفصل بتكلفة صفر وربح المنصة يتقسم على سطرين.
     الباقي لازم يكون باقة مسجلة فعلاً عشان خدمة تانية
     بتبدأ بنفس الاسم ما تتبلعش. الأطول الأول.
     المرشح اللي اسمه (أو مرادفه) مش بداية كلمات البحث أصلاً
     ما يتعملش له مسح مرادفات ولا فرز */
  if(q.indexOf(" ") >= 0){
    var relevantPairs = PLATFORM_ALIASES.filter(function(pair){
      return q.indexOf(pair[0] + " ") === 0 ||
        q.indexOf(pair[1] + " ") === 0;
    });
    var order = [];
    for(var oi = 0; oi < candidates.length; oi++){
      var cn = candNorms[oi];
      if((cn && q.indexOf(cn + " ") === 0) ||
         relevantPairs.some(function(pair){
           return platformNameMatchesAlias(cn, pair); }))
        order.push(oi);
    }
    order.sort(function(a, b){
      return candNorms[b].length - candNorms[a].length || a - b;
    });
    for(var ci2 = 0; ci2 < order.length; ci2++){
      var cand = candidates[order[ci2]],
        candNorm = candNorms[order[ci2]];
      var prefixes = [candNorm];
      PLATFORM_ALIASES.forEach(function(pair){
        if(platformNameMatchesAlias(candNorm, pair)){
          if(prefixes.indexOf(pair[0]) < 0) prefixes.push(pair[0]);
          if(prefixes.indexOf(pair[1]) < 0) prefixes.push(pair[1]);
        }
      });
      for(var pi2 = 0; pi2 < prefixes.length; pi2++){
        var pre = prefixes[pi2];
        if(!pre || q.indexOf(pre + " ") !== 0) continue;
        var rest = q.slice(pre.length + 1);
        var platRec = ctx.platByNorm[candNorm] || null;
        var isPlan = platRec && (platRec.plans || []).some(function(pl){
          return pl && normalizeText(pl.name) === rest;
        });
        if(isPlan) return done(cand);
      }
    }
  }
  var hits = [], qCore = platformCoreName(q);
  PLATFORM_ALIASES.forEach(function(pair){
    if(q !== pair[0] && q !== pair[1] &&
       qCore !== pair[0] && qCore !== pair[1]) return;
    candidates.forEach(function(n, ni){
      if(platformNameMatchesAlias(candNorms[ni], pair) &&
         hits.indexOf(n) < 0) hits.push(n);
    });
  });
  return done(hits.length === 1 ? hits[0] : typed);
}
/* اسمان لمنصة واحدة؟ نفس الاسم بعد التطبيع، أو نفس الاسم الرسمي،
   أو طرفا مرادف واحد بالظبط (نتفليكس/Netflix). من غير مطابقة جزئية
   عشان Apple TV ما تبقاش Apple Music. */
function samePlatformName(a, b){
  var na = normalizeText(a || ""), nb = normalizeText(b || "");
  if(!na || !nb) return false;
  if(na === nb) return true;
  if(normalizeText(canonicalPlatformName(a)) ===
     normalizeText(canonicalPlatformName(b))) return true;
  var ca = platformCoreName(na), cb = platformCoreName(nb);
  return (typeof PLATFORM_ALIASES !== "undefined" ? PLATFORM_ALIASES : [])
    .some(function(pair){
      return (na === pair[0] || na === pair[1] ||
              ca === pair[0] || ca === pair[1]) &&
             (nb === pair[0] || nb === pair[1] ||
              cb === pair[0] || cb === pair[1]);
    });
}
function ensurePlatform(name){
  name = canonicalPlatformName(name);
  var found = state.platforms.filter(function(p){
    return normalizeText(p.name) === normalizeText(name);
  })[0];
  if(found){ found.active = true; return found; }
  var st = originalPlatformStyle(name);
  var p = ensureStandardPlans({ id:uid(), name:name, category:"",
    icon:st ? st.icon : "", color:st ? st.color : "#123f7b",
    notes:"", active:true, plans:[] });
  state.platforms.push(p);
  /* منصة اتحذفت ورجعت بنفس الاسم: اشتراكاتها المنتهية/
     الملغية لسه شايلة المعرّف القديم، فمن غير إعادة ربط
     العميل يفقد خيارات التجديد بصمت رغم إن المنصة رجعت
     مسعّرة. اليتيم اللي اسمه مطابق يتربط بالجديدة، وباقته
     باقة نفس المدة لو موجودة وإلا تتفضى */
  (state.subscriptions || []).forEach(function(x){
    if(!x || !x.platformName ||
       !samePlatformName(x.platformName, name)) return;
    var alive = state.platforms.some(function(q){
      return q !== p && q.id === x.platformId;
    });
    if(alive) return;
    x.platformId = p.id; x.platformName = p.name;
    var match = (p.plans || []).filter(function(pn){
      return pn && String(pn.durUnit || "months") ===
          String(x.durUnit || "months") &&
        num(pn.durValue) === num(x.durValue);
    })[0];
    x.planId = match ? match.id : "";
    if(match) x.planName = match.name || x.planName;
  });
  return p;
}
function ensurePlan(platform){
  /* أول باقة موجودة بس، من غير زرع: حذف كل باقات منصة قرار
     يثبت، وباقة «شهر» بصفر ما ترجعش لوحدها مع حساب أو
     اشتراك جديد. المنصة الجديدة باقاتها الجاهزة من
     ensurePlatform/ensureStandardPlans زي ما هي */
  if(!platform || !Array.isArray(platform.plans) ||
     !platform.plans.length) return null;
  return platform.plans[0];
}
/* اقتراحات المنصات بسقف 80 معروضة: آلاف أسماء منصات حسابات
   مستوردة كانت بتتبني كلها في القائمة مع فتح أي فورم، والبحث
   فيها بـindexOf على الكل. الكتابة في الخانة بتعيد بناء
   المطابق بس (نفس السقف) فأي منصة لسه بتتلاقى بالكتابة */
var _platNormCache = Object.create(null), _platNormCacheSize = 0;
function platformSuggestionOptions(query){
  var q = normalizeText(query || "");
  var seen = typeof Set !== "undefined" ? new Set() : null;
  var seenObj = Object.create(null), out = [];
  function consider(n){
    if(out.length >= 80 || !n) return;
    if(seen ? seen.has(n) : seenObj[n]) return;
    if(seen) seen.add(n); else seenObj[n] = true;
    if(q){
      var norm = _platNormCache[n];
      if(norm === undefined){
        if(_platNormCacheSize > 10000){
          _platNormCache = Object.create(null); _platNormCacheSize = 0;
        }
        _platNormCacheSize++;
        norm = _platNormCache[n] = normalizeText(n);
      }
      if(norm.indexOf(q) < 0 &&
         !(typeof searchMatch === "function" &&
           searchMatch(n, query)) &&
         !(typeof PLATFORM_ALIASES !== "undefined" &&
           PLATFORM_ALIASES.some(function(pair){
             /* بداية مرادف («نتف») تقترح المنصة المسجلة
                بالإنجليزي والعكس، زي بحث التطبيق نفسه */
             return q.length >= 3 &&
               ((pair[0].indexOf(q) === 0 ||
                 pair[1].indexOf(q) === 0) &&
                (typeof platformNameMatchesAlias !== "function" ||
                 platformNameMatchesAlias(norm, pair)));
           }))) return;
    }
    out.push('<option value="' + esc(n) + '">');
  }
  (state.platforms || []).forEach(function(p){ consider(p && p.name); });
  if(out.length < 80)
    (state.accounts || []).forEach(function(a){
      if(out.length < 80) consider(accountPlatformName(a));
    });
  return out.join("");
}
function platformSuggestions(){
  return '<datalist id="platList">' +
    platformSuggestionOptions("") + "</datalist>";
}
document.addEventListener("input", function(ev){
  var t = ev.target;
  if(!t || !t.getAttribute || t.getAttribute("list") !== "platList")
    return;
  var dl = document.getElementById("platList");
  if(dl) dl.innerHTML = platformSuggestionOptions(t.value);
});

/* ---------- صور المنصات والعملاء (أيقونات كبيرة) ---------- */
var ORIGINAL_PLATFORM_STYLE = [
  { keys:["youtube","يوتيوب"], icon:"▶️", color:"#ff0000" },
  { keys:["netflix","نتفليكس"], icon:"🎬", color:"#e50914" },
  { keys:["spotify","سبوتيفاي"], icon:"🎵", color:"#1db954" },
  { keys:["shahid","شاهد"], icon:"📺", color:"#00a19a" },
  { keys:["disney","ديزني"], icon:"🏰", color:"#113ccf" },
  { keys:["prime","amazon","امازون"], icon:"📦", color:"#00a8e1" },
  { keys:["apple","ابل"], icon:"🍎", color:"#fa2d48" },
  { keys:["chatgpt"], icon:"🤖", color:"#10a37f" },
  { keys:["canva","كانفا"], icon:"🎨", color:"#7d2ae8" },
  { keys:["game","العاب","ألعاب"], icon:"🎮", color:"#123f7b" }
];
function originalPlatformStyle(name){
  var n = String(name||"").toLowerCase();
  for(var i=0;i<ORIGINAL_PLATFORM_STYLE.length;i++){
    var st = ORIGINAL_PLATFORM_STYLE[i];
    for(var j=0;j<st.keys.length;j++)
      if(n.indexOf(st.keys[j]) >= 0) return st;
  }
  return null;
}
/* أيقونة المنصة بتتخزن بالاسم: نفس المنصة بتترسم في عشرات
   الكروت في الشاشة الواحدة. الذاكرة بتتأكد إن المنصة لسه
   موجودة وأيقونتها ولونها ما اتغيروش، وإلا تتحسب من جديد */
var platformTileCache = {};
/* أول حرف بصري كامل زي KYVARA Plus: العلم (حرفين
   إقليميين) والإيموجي المربوط بـZWJ ولون البشرة وعلامات
   التشكيل كلها جزء من نفس الحرف، فما يبانش نص علم أو
   أول شخص بس في الأفاتار وأيقونة المنصة */
function firstChar(text){
  var clean = String(text || "").replace(/^\s+/, "");
  if(!clean) return "";
  try{
    if(typeof Intl !== "undefined" && Intl.Segmenter){
      var seg = new Intl.Segmenter(undefined,
        { granularity:"grapheme" }).segment(clean);
      var first = seg[Symbol.iterator]().next();
      if(first && first.value && first.value.segment)
        return first.value.segment;
    }
  }catch(e){}
  var chars = Array.from(clean);
  if(!chars.length) return "";
  function cp(ch){ return ch.codePointAt(0); }
  function isRegional(ch){
    var n = cp(ch); return n >= 0x1F1E6 && n <= 0x1F1FF;
  }
  function isExtender(ch){
    var n = cp(ch);
    return (n >= 0x0300 && n <= 0x036F) ||
      (n >= 0x0483 && n <= 0x0489) ||
      (n >= 0x0591 && n <= 0x05BD) || (n >= 0x064B && n <= 0x065F) ||
      n === 0x0670 || (n >= 0x06D6 && n <= 0x06DC) ||
      (n >= 0x0E31 && n <= 0x0E3A) || (n >= 0x0E47 && n <= 0x0E4E) ||
      (n >= 0x1AB0 && n <= 0x1AFF) || (n >= 0x1DC0 && n <= 0x1DFF) ||
      (n >= 0x20D0 && n <= 0x20FF) ||
      (n >= 0xFE00 && n <= 0xFE0F) ||
      (n >= 0xFE20 && n <= 0xFE2F) ||
      (n >= 0x1F3FB && n <= 0x1F3FF) ||
      (n >= 0xE0020 && n <= 0xE007F);
  }
  var out = chars[0], i = 1;
  if(isRegional(chars[0]) && chars[1] && isRegional(chars[1]))
    return out + chars[1];
  while(i < chars.length){
    if(isExtender(chars[i])){ out += chars[i]; i++; continue; }
    if(cp(chars[i]) === 0x200D && chars[i + 1]){
      out += chars[i] + chars[i + 1]; i += 2; continue;
    }
    break;
  }
  return out;
}
function platformTile(name, small){
  var key = String(name || "") + "|" + (small ? "1" : "0");
  var hit = platformTileCache[key];
  if(hit && state){
    var platsNow = state.platforms || [];
    if(hit.platCount === platsNow.length &&
       (!hit.plat || (platsNow.indexOf(hit.plat) >= 0 &&
         hit.plat.name === hit.platName &&
         hit.plat.icon === hit.icon && hit.plat.color === hit.color)))
      return hit.html;
  }
  var st = originalPlatformStyle(name);
  var icon = st ? st.icon
    : (String(name||"").trim() ? firstChar(String(name).trim()).toUpperCase() : "🎬");
  var color = st ? st.color : "#123f7b";
  var p = null;
  if(state){
    var want = String(name||"").trim().toLowerCase();
    var plats = state.platforms || [];
    for(var i = 0; i < plats.length; i++){
      if(plats[i].name.trim().toLowerCase() === want){
        p = plats[i]; break;
      }
    }
    if(p){
      if(p.icon) icon = p.icon;
      if(p.color && /^#[0-9a-fA-F]{6}$/.test(p.color) &&
         (!st || p.color.toLowerCase() !== "#123f7b")) color = p.color;
    }
  }
  var html = '<span class="plat-tile'+(small?" sm":"")+'" aria-hidden="true"'+
    ' style="background:'+esc(color)+'22">'+esc(icon)+"</span>";
  if(state){
    if(Object.keys(platformTileCache).length > 300)
      platformTileCache = {};
    platformTileCache[key] = { html:html, plat:p,
      platCount:(state.platforms || []).length,
      platName:p ? p.name : null,
      icon:p ? p.icon : null, color:p ? p.color : null };
  }
  return html;
}
function customerAvatar(name){
  var letter = firstChar(String(name||"؟").trim()) || "؟";
  return '<span class="avatar" aria-hidden="true">'+esc(letter)+"</span>";
}

/* ---------- الدخول والقفل ---------- */
function showAuth(){
  $("#app").classList.add("hidden");
  var auth = $("#auth"); auth.classList.remove("hidden");
  var msg = authMessage ? '<div class="ok-box">'+esc(authMessage)+"</div>" : "";
  authMessage = "";
  if(vaultLoadError || (!vaultLoaded && !vaultRecord)){
    /* القراءة فشلت أو لسه مخلصتش: ممنوع نعرض إنشاء كلمة سر جديدة
       فوق بيانات ممكن تكون موجودة أصلاً */
    auth.innerHTML =
    '<div class="auth-wrap"><div class="auth-card">'+
      "<h1>🔐 KYVARA</h1>"+ msg +
      (vaultLoadError
        ? '<div class="error-box">معرفتش أقرا بياناتك المحفوظة ' +
          'بياناتك زي ما هي، جرّب تاني ' +
          'استورد نسخة احتياطية سليمة.</div>' +
          '<button class="btn btn-primary btn-big" type="button" data-action="retry-init">حاول تاني</button>' +
          '<button class="btn btn-block" type="button" data-action="import-backup" style="margin-top:14px">استيراد نسخة احتياطية</button>'
        : '<p class="sub">جاري التحميل…</p>') +
    "</div></div>";
    return;
  }
  if(!vaultRecord){
    auth.innerHTML =
    '<div class="auth-wrap"><div class="auth-card">'+
      "<h1>🔐 KYVARA</h1>"+
      msg +
      '<form data-form="setup">'+
        '<div class="field"><label for="setupPw">اعمل كلمة مرور</label>'+
        '<input id="setupPw" autocapitalize="off" autocorrect="off" spellcheck="false" name="password" type="text" dir="ltr" autocomplete="new-password" required minlength="6"></div>'+
        '<div class="field"><label for="setupPw2">اكتبها تاني</label>'+
        '<input id="setupPw2" autocapitalize="off" autocorrect="off" spellcheck="false" name="password2" type="text" dir="ltr" autocomplete="new-password" required></div>'+
        '<div id="authError"></div>'+
        '<div class="warn-box">⚠️ نسيت كلمة المرور؟ البيانات مش هترجع</div>'+
        '<button class="btn btn-primary btn-big" type="submit">ابدأ</button>'+
      "</form>"+
      '<button class="btn btn-block" type="button" data-action="import-backup" style="margin-top:14px">عندي نسخة احتياطية</button>'+
    "</div></div>";
  } else {
    auth.innerHTML =
    '<div class="auth-wrap"><div class="auth-card">'+
      "<h1>🔐 KYVARA</h1>"+
      msg +
      '<form data-form="unlock">'+
        '<div class="field"><label for="unlockPw">كلمة المرور</label>'+
        '<input id="unlockPw" autocapitalize="off" autocorrect="off" spellcheck="false" name="password" type="text" dir="ltr" autocomplete="current-password" required></div>'+
        '<div id="authError"></div>'+
        '<button class="btn btn-primary btn-big" type="submit">افتح</button>'+
      "</form>"+
      '<button class="btn btn-block" type="button" data-action="import-backup" style="margin-top:14px">استيراد نسخة احتياطية</button>'+
    "</div></div>";
  }
}
function authError(text){
  var el = $("#authError");
  if(el) el.innerHTML = '<div class="error-box" role="alert">'+esc(text)+"</div>";
}
function setupVault(password){
  if(vaultRecord || vaultLoadError || !vaultLoaded)
    return Promise.reject(new Error("vault-exists"));
  if(!subtleReady())
    return Promise.reject(new Error("crypto-unavailable"));
  password = ownPasswordNorm(password);
  return crypto.subtle.generateKey({name:"AES-GCM", length:256}, true, ["encrypt","decrypt"])
    .then(function(key){
      dataKey = key; state = seedState();
      /* كلمة مرور الإنشاء هي كلمة المزامنة، بتتخزن مع أول حفظ */
      if(typeof syncUseLoginPassword === "function")
        syncUseLoginPassword(password);
      return wrapDataKey(password);
    }).then(function(w){
      vaultRecord = { v:1, kdf:"PBKDF2-SHA256", iterations:PBKDF2_ITER,
        salt:w.salt, wrappedKey:w.wrappedKey, iv:"", data:"",
        createdAt:new Date().toISOString() };
      return persist();
    }).then(function(){
      lastPersistedJson = JSON.stringify(state);
    }).catch(function(err){
      /* الإعداد فشل: مفيش خزنة نص كمّالة تفضل في الذاكرة */
      vaultRecord = null; dataKey = null; state = null;
      lastPersistedJson = null;
      throw err;
    });
}
/* فك تشفير سجل خزنة من غير ما نلمس الحالة الحالية: بيستخدم في فتح
   القفل وفي تجربة النسخة الاحتياطية قبل ما تبدّل أي حاجة. */
function decryptVaultRecordWithKey(record, key){
  if(!subtleReady())
    return Promise.reject(new Error("crypto-unavailable"));
  return crypto.subtle.decrypt(
    {name:"AES-GCM", iv:new Uint8Array(b64decode(record.iv))},
    key, b64decode(record.data)).then(function(plain){
    var parsed;
    try{ parsed = JSON.parse(new TextDecoder().decode(plain)); }
    catch(e){ throw new Error("corrupt-data"); }
    if(!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
       !Array.isArray(parsed.customers) ||
       !Array.isArray(parsed.subscriptions) ||
       !Array.isArray(parsed.platforms))
      throw new Error("corrupt-data");
    /* باقي المجموعات: الغائبة من نسخة قديمة بتترحّل فاضية في
       التطبيع، لكن الموجودة بنوع غلط (نص/كائن) نسخة تالفة
       بتترفض هنا قبل ما الاستيراد يبدّل البيانات الحالية
       ويمسحها بصمت في التطبيع */
    var collections = ["customers","subscriptions","platforms",
      "accounts","expenses","sales","salePayLog","templates",
      "renewalLog","pwNoticeLog","orphanRenewals"];
    for(var ci = 0; ci < collections.length; ci++){
      var coll = parsed[collections[ci]];
      if(coll === undefined) continue;
      if(!Array.isArray(coll)) throw new Error("corrupt-data");
      /* عنصر تالف جوه مجموعة كان بيتمسح بصمت في التطبيع
         والاستيراد يبدّل البيانات بناقصة: نسخة تالفة بتترفض */
      for(var ei = 0; ei < coll.length; ei++)
        if(!coll[ei] || typeof coll[ei] !== "object" ||
           Array.isArray(coll[ei]))
          throw new Error("corrupt-data");
    }
    ["settings","_sync"].forEach(function(k){
      var v = parsed[k];
      if(v !== undefined &&
         (!v || typeof v !== "object" || Array.isArray(v)))
        throw new Error("corrupt-data");
    });
    /* عناصر متداخلة تالفة (باقة/فترة/دفعة null جوه منصة أو
       اشتراك) كانت بتعدي هنا وتتمسح بصمت في التطبيع،
       زي عناصر المجموعات الأساسية بالظبط: الغائب من نسخة
       قديمة مقبول، والموجود بنوع غلط أو عنصر تالف مرفوض */
    function nestedObjs(list){
      if(list === undefined) return;
      if(!Array.isArray(list)) throw new Error("corrupt-data");
      for(var ni = 0; ni < list.length; ni++)
        if(!list[ni] || typeof list[ni] !== "object" ||
           Array.isArray(list[ni]))
          throw new Error("corrupt-data");
    }
    (parsed.platforms || []).forEach(function(p){
      nestedObjs(p.plans);
    });
    (parsed.subscriptions || []).forEach(function(s){
      nestedObjs(s.history);
      (Array.isArray(s.history) ? s.history : []).forEach(function(h){
        nestedObjs(h.payLog);
      });
    });
    return { key:key, state:parsed };
  });
}
function decryptVaultRecord(record, password){
  if(!validateVaultRecord(record))
    return Promise.reject(new Error("corrupt-data"));
  function attempt(pw){
    return deriveKek(pw, b64decode(record.salt), record.iterations)
    .then(function(kek){
      return crypto.subtle.unwrapKey("raw", b64decode(record.wrappedKey), kek, "AES-KW",
        {name:"AES-GCM", length:256}, true, ["encrypt","decrypt"]);
    }).then(function(key){
      return decryptVaultRecordWithKey(record, key);
    }).then(function(opened){
      /* الصورة اللي فتحت فعلاً: هي كلمة المزامنة بعد الدخول
         والاستيراد، مش الصورة الخام المكتوبة */
      opened.password = pw;
      return opened;
    });
  }
  return attempt(password).catch(function(err){
    /* بيانات تالفة أو مفيش تشفير: مش غلطة كلمة مرور،
       ما نعيدش المحاولة ونخفي السبب الحقيقي */
    if(err && (err.message === "corrupt-data" ||
       err.message === "crypto-unavailable")) throw err;
    var norm = ownPasswordNorm(password);
    if(norm === password) throw err;
    return attempt(norm);
  });
}
/* جلسة الدخول على أندرويد: أحمد اختار «ما يقفلش غير لما أقفل
   التطبيق خالص»، بس النظام ممكن يقتل عملية التطبيق وهو في الخلفية
   (خصوصاً أندرويد 9 وذاكرة قليلة) فيرجع يطلب كلمة المرور كأنه فتح
   جديد. الحل: مفتاح البيانات بيتحفظ ملفوف بمفتاح Android Keystore
   جوه الغلاف (مش مكشوف ومش كلمة المرور نفسها)، وبيتمسح عند القفل
   اليدوي أو قفل التطبيق من الشاشات الأخيرة. كده الرجوع من الخلفية
   يدخل على طول، والفتح بعد قفل كامل أو قفل يدوي يطلب كلمة المرور.
   على الويب مفيش جسر، فالسلوك زي ما هو. */
function sessionBridge(){
  try{
    var b = window.AndroidBridge;
    return (b && typeof b.sessionSave === "function" &&
      typeof b.sessionLoad === "function" &&
      typeof b.sessionClear === "function") ? b : null;
  }catch(e){ return null; }
}
var sessionSaveGen = 0;
function sessionSaveKey(){
  var b = sessionBridge();
  if(!b || !dataKey) return;
  /* تصدير المفتاح غير متزامن: قفل يدوي في النص يلغي الحفظ،
     وإلا الجلسة ترجع تتخزن بعد ما القفل مسحها */
  var gen = ++sessionSaveGen, keyAtStart = dataKey;
  if(!subtleReady()) return;
  crypto.subtle.exportKey("raw", keyAtStart).then(function(raw){
    if(gen !== sessionSaveGen || dataKey !== keyAtStart || !state)
      return;
    try{ b.sessionSave(b64encode(raw)); }catch(e){}
  }).catch(function(){});
}
function sessionClearKey(){
  var b = sessionBridge();
  if(b){ try{ b.sessionClear(); }catch(e){} }
}
/* محاولة دخول بالجلسة المحفوظة من غير كلمة مرور. بترجع true لو
   دخلت، وfalse لو مفيش جلسة أو المفتاح ما فكّش البيانات (ساعتها
   الجلسة بتتمسح وكلمة المرور بتتطلب عادي). */
function trySessionRestore(){
  var b = sessionBridge();
  if(!b || !vaultRecord || !validateVaultRecord(vaultRecord))
    return Promise.resolve(false);
  var saved = null;
  try{ saved = b.sessionLoad(); }catch(e){}
  if(!saved) return Promise.resolve(false);
  if(!subtleReady()) return Promise.resolve(false);
  var rawKey;
  try{ rawKey = b64decode(saved); }
  catch(e){ sessionClearKey(); return Promise.resolve(false); }
  return crypto.subtle.importKey("raw", rawKey,
    {name:"AES-GCM", length:256}, true, ["encrypt","decrypt"])
  .then(function(key){
    return decryptVaultRecordWithKey(vaultRecord, key);
  }).then(function(opened){
    dataKey = opened.key;
    state = opened.state;
    normalizeState();
    lastKnownWrap = vaultWrapOf(vaultRecord);
    lastPersistedJson = JSON.stringify(state);
    return true;
  }).catch(function(){
    dataKey = null; state = null; lastPersistedJson = null;
    sessionClearKey();
    return false;
  });
}
function unlockVault(password){
  return decryptVaultRecord(vaultRecord, password).then(function(opened){
    dataKey = opened.key;
    state = opened.state;
    normalizeState();
    lastKnownWrap = vaultWrapOf(vaultRecord);
    /* كلمة مرور الدخول هي كلمة المزامنة: بتكسب على أي كلمة
       قديمة محفوظة، وبتتخزن في الحالة المشفرة قبل الدخول */
    var adopted = typeof syncUseLoginPassword === "function" &&
      syncUseLoginPassword(opened.password || password);
    lastPersistedJson = JSON.stringify(state);
    /* خزنة قديمة بدورات PBKDF2 أقل من الحالي: تتلف من
       جديد بنفس كلمة المرور المدخلة وتتحفظ، ما تفضلش
       ضعيفة للأبد. فشل الترقية أو حفظها ما يبوّظش الدخول */
    if(vaultRecord &&
       num(vaultRecord.iterations || PBKDF2_ITER) < PBKDF2_ITER &&
       typeof wrapDataKey === "function"){
      var recAtUnlock = vaultRecord;
      return wrapDataKey(opened.password || password, opened.key).then(function(w){
        if(vaultRecord !== recAtUnlock) return;
        vaultRecord.salt = w.salt;
        vaultRecord.wrappedKey = w.wrappedKey;
        vaultRecord.iterations = PBKDF2_ITER;
        return persist();
      }).catch(function(){});
    }
    if(adopted) return persist().catch(function(){});
  }).catch(function(err){
    dataKey = null; state = null; lastPersistedJson = null;
    throw err;
  });
}
/* عدّاد إلغاء القفل: بيزيد مع كل قفل يدوي، وأي شغل غير
   متزامن بدأ قبل القفل (استيراد نسخة مثلاً) بيقارن نسخته
   بيه قبل ما يبدّل الحالة أو يدخل التطبيق، فالقفل أثناء
   الاستيراد ما يخلّيش الاستيراد يكمل ويدخل من غير كلمة
   مرور ولا يسيب شاشة فاضية */
var lockGeneration = 0;
function enterApp(){
  /* مفيش حالة مفتوحة (اتقفل أثناء استيراد/فتح): شاشة
     الدخول هي المكان الصح، مش تطبيق فاضي من غير بيانات */
  if(!state || !dataKey){ showAuth(); return; }
  /* دخول جديد (أو بعد استيراد): مسودة إعدادات من جلسة قبلها
     ما تتلزقش على البيانات الحالية */
  if(typeof _settingsDrafts !== "undefined") _settingsDrafts = null;
  if(typeof resetSettingsOpen === "function") resetSettingsOpen();
  lockPending = false;
  $("#auth").classList.add("hidden");
  $("#auth").innerHTML = "";
  $("#app").classList.remove("hidden");
  currentView = "home";
  /* قمة سجل الرجوع تبقى الرئيسية: مدخل تبويب من قبل القفل
     ما يفضلش فوق فيرجع له أول رجوع بعد الدخول بدل الخروج */
  try{ history.replaceState({ sdView:"home", sdSeq:++_histSeq }, "");
  _histPos = _histSeq; }catch(e){}
  accSearch = ""; custSearch = ""; expSearch = ""; renewSearch = "";
  /* رد حفظ نسخة احتياطية وصل والتطبيق مقفول: يتنفذ دلوقتي
     قبل أول رسم (إلغاء يرجّع تاريخ آخر نسخة للي كان) */
  if(typeof applyBackupResultOnEnter === "function"){
    try{ applyBackupResultOnEnter(); }catch(e){}
  }
  render(); resetIdle();
  /* ارتفاع الشريط السفلي الفعلي يتحسب مرة بعد أول رسم
     ناجح بعد الدخول، فآخر المحتوى ما يتغطاش ولا ينط
     مع أول تنقل */
  if(typeof syncNavHeight === "function") syncNavHeight();
  /* الجلسة بتتحفظ مع كل دخول ناجح عشان الرجوع من الخلفية ما
     يطلبش كلمة مرور حتى لو النظام قتل العملية */
  sessionSaveKey();
  if(typeof syncStart === "function"){
    try{ syncStart(); }catch(e){}
  }
}
function lockApp(){
  lockGeneration++;
  /* قفل يدوي هنا يقفل أي تبويب تاني مفتوح على نفس الخزنة:
     علامة بوقتها في localStorage، والتبويب المفتوح اللي
     يستقبل حدثها يقفل نفسه. فتح تبويب ما بيكتبش العلامة
     فما يقفلش ولا يفتح غيره */
  try{
    localStorage.setItem("socialdeals-lock-marker",
      String(Date.now()) + ":" + Math.random());
  }catch(e){}
  /* القفل اليدوي بيمسح الجلسة المحفوظة، فالفتح اللي بعده يطلب
     كلمة المرور زي ما أحمد اختار، ويلغي أي حفظ جلسة أو تصدير
     نسخة لسه شغال فما يكملش بعد القفل. تاريخ آخر نسخة
     المختوم قبل التصدير يرجع للي كان عند الدخول اللي بعده
     من نتيجة «cancelled» المحفوظة، والرد المتأخر من أندرويد
     بيتجاهل بعلم الإلغاء في app4 */
  sessionSaveGen++;
  sessionClearKey();
  if(typeof backupExportBusy !== "undefined" &&
     (backupExportBusy ||
      (typeof backupSavePending !== "undefined" &&
       backupSavePending))){
    window.__sdBackupCancelled = true;
    try{
      localStorage.setItem("socialdeals-backup-prev",
        typeof backupPrevAt !== "undefined" ? backupPrevAt : "");
      localStorage.setItem("socialdeals-backup-result", "cancelled");
    }catch(e){}
    backupExportBusy = false;
    if(typeof backupSavePending !== "undefined")
      backupSavePending = false;
  }
  if(typeof syncStop === "function"){
    try{ syncStop(); }catch(e){}
  }
  dataKey = null; state = null;
  /* كاشات الذاكرة فيها اسم/رقم/كلمة مرور العميل كمفاتيح: تتمسح
     مع القفل زي النص الصريح بالظبط */
  if(typeof _searchHayCache !== "undefined" && _searchHayCache)
    _searchHayCache.clear();
  if(typeof _searchPhoneCache !== "undefined" && _searchPhoneCache)
    _searchPhoneCache.clear();
  if(typeof _searchPrepCache !== "undefined")
    _searchPrepCache = { raw:null, cc:null, q:"", tokens:[], dates:[],
      digits:"", wants:null, aliases:[], aliasPairs:[] };
  /* آخر حساب مالية معروض فيه أسماء العملاء ومبالغهم */
  if(typeof financeViewTotals !== "undefined"){
    financeViewTotals = null;
    if(typeof financeViewPeriod !== "undefined") financeViewPeriod = "";
  }
  if(typeof _financeTotalsCache !== "undefined")
    _financeTotalsCache = null;
  /* كاشات بحث/تذكيرات/خرائط نشر فيها أسماء وأرقام وكلمات
     مرور عملاء: تتمسح مع القفل زي باقي النص الصريح */
  if(typeof _custSearchIndex !== "undefined") _custSearchIndex = null;
  if(typeof _custNameIndexCache !== "undefined")
    _custNameIndexCache = null;
  if(typeof _renewalSearchCache !== "undefined")
    _renewalSearchCache = null;
  if(typeof _expSearchIndex !== "undefined") _expSearchIndex = null;
  if(typeof _portalByIdMapsCache !== "undefined")
    _portalByIdMapsCache = null;
  if(typeof _portalFpCache !== "undefined") _portalFpCache = null;
  try{
    if(window.SM_reminders && window.SM_reminders.clearCache)
      window.SM_reminders.clearCache();
  }catch(e){}
  if(typeof portalDocIdCache !== "undefined") portalDocIdCache = {};
  if(typeof portalDocIdClearQueue === "function")
    portalDocIdClearQueue();
  /* طلبات التجديد في الذاكرة فيها أسماء العملاء وأرقام الدفع:
     تتمسح مع القفل زي باقي البيانات، وترجع تتجاب بعد الدخول.
     الأسماء معرّفة بـvar في app70 اللي بيتحمل بعد app1، فالتعيين
     هنا وقت التشغيل بيعدّل نفس المتغيرات العالمية */
  if(typeof portalRenewalsList !== "undefined") portalRenewalsList = [];
  if(typeof portalRenewalCache !== "undefined")
    portalRenewalCache = Object.create(null);
  if(typeof portalRenewalActing !== "undefined")
    portalRenewalActing = Object.create(null);
  if(typeof portalRenewalsCache !== "undefined")
    portalRenewalsCache = Object.create(null);
  if(typeof portalRenewalsActing !== "undefined")
    portalRenewalsActing = Object.create(null);
  /* خانة تعديل كلمة مرور مفتوحة ما تفضلش معلّقة بعد القفل:
     الدخول اللي بعده يبدأ من غير تعديل مفتوح لعميل قديم */
  if(typeof portalPasswordEditingId !== "undefined")
    portalPasswordEditingId = null;
  if(typeof portalPwChangeCache !== "undefined")
    portalPwChangeCache = Object.create(null);
  if(typeof portalS !== "undefined" && portalS){
    if(portalS.retryTimer) clearTimeout(portalS.retryTimer);
    portalS.retryTimer = null;
    portalS.lastFingerprint = "";
    portalS.lastInputFingerprint = "";
    portalS.publishFailCount = 0;
    portalS.publishBackoffUntil = 0;
    portalS.conflictUntil = 0;
    portalS.statusText = "";
    portalS.lastCheckAt = 0;
    portalS.lastIdValidateAt = 0;
    portalS.rerun = false;
    /* كاش مستندات العملاء مفاتيحه رقم|باسورد وقيمه مستند
       العميل كامل: يتمسح مع القفل زي باقي الكاشات */
    portalS.docCache = {};
  }
  /* كاشات تطبيع فيها أسماء العملاء والمنصات كمفاتيح */
  if(typeof _custNormCache !== "undefined"){
    _custNormCache = Object.create(null);
    if(typeof _custNormCacheSize !== "undefined")
      _custNormCacheSize = 0;
  }
  if(typeof _platNormCache !== "undefined"){
    _platNormCache = Object.create(null);
    if(typeof _platNormCacheSize !== "undefined")
      _platNormCacheSize = 0;
  }
  if(typeof _canonNameCache !== "undefined" && _canonNameCache)
    _canonNameCache.clear();
  if(typeof _canonCtxCache !== "undefined") _canonCtxCache = null;
  if(typeof resetListShowAll === "function") resetListShowAll();
  /* حالة فتح الكروت/الإجراءات واستيراد معلّق: تتمسح مع القفل،
     فالدخول اللي بعده يبدأ نضيف ومفيش استيراد قديم يكمل */
  if(typeof openCustomers !== "undefined")
    openCustomers = Object.create(null);
  if(typeof openPlatforms !== "undefined")
    openPlatforms = Object.create(null);
  if(typeof openSubActions !== "undefined")
    openSubActions = Object.create(null);
  if(typeof openCustomerActions !== "undefined")
    openCustomerActions = Object.create(null);
  if(typeof pendingImport !== "undefined") pendingImport = null;
  /* مسودة إعدادات ما اتحفظتش (فيها طرق دفع) ما تعيشش بعد
     القفل وترجع في الدخول اللي بعده أو بعد استيراد */
  if(typeof _settingsDrafts !== "undefined") _settingsDrafts = null;
  if(typeof resetSettingsOpen === "function") resetSettingsOpen();
  /* قراءة ملف استيراد اتقطعت بالقفل: العلمين يتصفّروا عشان
     الاستيراد ما يفضلش «شغال» للأبد بعد الدخول */
  if(typeof importReading !== "undefined") importReading = false;
  if(typeof importBusy !== "undefined") importBusy = false;
  /* كاشات فيها أسماء/مبالغ/تواريخ من البيانات تتمسح مع القفل */
  moneyCache = Object.create(null);
  fmtDateCache = Object.create(null);
  platformTileCache = Object.create(null);
  var toastEl = $("#toast");
  if(toastEl){
    clearTimeout(toastEl._h);
    toastEl.textContent = "";
    if(toastEl.classList) toastEl.classList.remove("show");
  }
  /* آخر نسخة محفوظة فيها البيانات والمفاتيح كنص صريح، فبتتمسح مع القفل */
  lastPersistedJson = null; lockPending = false;
  accSearch = ""; custSearch = ""; expSearch = ""; renewSearch = "";
  closeModal(true); clearTimeout(idleTimer);
  $("#view").innerHTML = "";
  /* مدخل التبويب الحالي يبقى الرئيسية، والمداخل اللي تحته
     من قبل القفل بيعدّيها معالج popstate وهو مقفول لحد
     الخروج، بدل ما الرجوع على شاشة الدخول يتنقل بين تبويبات */
  try{ history.replaceState({ sdView:"home", sdSeq:++_histSeq }, "");
  _histPos = _histSeq; }catch(e){}
  showAuth();
}
function autoLockEnabled(){
  return false;
}
if(typeof window !== "undefined" && window.addEventListener){
  window.addEventListener("storage", function(e){
    if(!e || e.key !== "socialdeals-lock-marker" ||
       !e.newValue) return;
    if(state && dataKey) lockApp();
  });
}
function setImporting(on){
  var was = importing;
  importing = !!on;
  if(was && !importing && state){
    lockPending = false;
    resetIdle();
  }
}
function resetIdle(){
  clearTimeout(idleTimer);
  lockPending = false;
}
document.addEventListener("pointerdown", resetIdle, true);
document.addEventListener("keydown", resetIdle, true);
/* الخروج من التطبيق والرجوع وهو شغال ما بيطلبش كلمة مرور؛
   كلمة المرور عند فتح التطبيق من جديد أو القفل اليدوي بس */

/* ---------- نافذة ---------- */
/* زر الرجوع يقفل النافذة الأول ويرجع للشاشة اللي قبلها،
   بدل ما يخفي التطبيق والنافذة مفتوحة */
var modalHistOpen = false;
/* مكدس نوافذ: نافذة فوق نافذة (تأكيد حذف فوق قائمة البيع
   اليدوي) الرجوع/الإلغاء يرجع للي تحتها بدل ما تضيع */
var modalStack = [];
var modalOpener = null;
function modalFocusables(){
  var m = document.querySelector(".modal");
  if(!m || !m.querySelectorAll) return [];
  return Array.prototype.filter.call(
    m.querySelectorAll("button, input, select, textarea, a[href]"),
    function(el){ return !el.disabled &&
      el.offsetParent !== null; });
}
function modalRestoreFocus(){
  if(modalOpener && document.contains &&
     document.contains(modalOpener) && modalOpener.focus){
    try{ modalOpener.focus(); }catch(e){}
  }
  modalOpener = null;
}
/* Escape يقفل اللي فوق زي الرجوع، وTab يفضل جوه النافذة */
document.addEventListener("keydown", function(ev){
  var root = $("#modalRoot");
  if(!root || !root.innerHTML) return;
  if(ev.key === "Escape" || ev.keyCode === 27){
    if(ev.preventDefault) ev.preventDefault();
    if(typeof pendingImport !== "undefined") pendingImport = null;
    closeModal();
    return;
  }
  if(ev.key === "Tab" || ev.keyCode === 9){
    var items = modalFocusables();
    if(!items.length) return;
    var first = items[0], last = items[items.length - 1];
    var act = document.activeElement;
    /* التركيز على الحوار نفسه (فتح الموبايل) أو بره عناصر
       النافذة القابلة للتركيز: Shift+Tab يروح لآخر عنصر
       وTab لأول عنصر، ما يهربش للي ورا النافذة */
    if(ev.shiftKey && (act === first || items.indexOf(act) < 0)){
      if(ev.preventDefault) ev.preventDefault(); last.focus();
    }else if(!ev.shiftKey && (act === last || items.indexOf(act) < 0)){
      if(ev.preventDefault) ev.preventDefault(); first.focus();
    }
  }
});
function syncModalLock(){
  /* نافذة مفتوحة: تمرير الخلفية يقف، فالسحب على المظلل
     أو آخر النافذة ما يحرّكش الصفحة اللي وراها */
  try{ document.body.classList.toggle("modal-open",
    !!$("#modalRoot").innerHTML); }catch(e){}
}
/* مسودة النافذة في sessionStorage (من غير كلمات سر): قتل
   العملية والنافذة مفتوحة ما يضيّعش المكتوب، والقفل
   المقصود بيمسحها في closeModal. التجميع والتخزين مؤجلين
   300 مللي ثانية بعد آخر حرف بدل كل حرف (خانة ملاحظة كبيرة
   كانت بتتجمع وتتخزن كاملة مع كل ضغطة)، والحفظ الأخير
   بيحصل فوراً قبل تبديل النافذة أو قفلها للي تحتها أو
   الرجوع أو إخفاء التطبيق/قتل الصفحة، فالإغلاق السريع ما
   يضيّعش آخر حروف اتكتبت */
var _modalDraftTimer = null, _modalDraftPending = null;
var _modalCurrentTitle = null;
/* هوية السجل اللي النافذة بتعدّله: نموذجها data-form/
   data-id وخاناتها المخفية. المسودة كانت بتتخزن بعنوان
   النافذة بس («تعديل العميل») فمسودة عميل أ بعد رجوع أو
   قتل عملية كانت بتتلزق على تعديل عميل ب والحفظ يكتب
   فوقه. الاسترجاع لنفس السجل بس */
function _modalDraftKey(root){
  var parts = [];
  try{
    var form = root.querySelector("form[data-form]");
    if(form){
      /* كل معرّفات النموذج (data-id وdata-platform-id
         وdata-plan-id…) هي هوية السجل: نموذج الباقة
         معرّفاته مش data-id فمسودة باقة كانت بتتلزق على
         باقة تانية. أعلام الحالة المؤقتة (skip-phone)
         مش هوية. الخانات المخفية اختيار قابل للتعديل
         (عميل الاشتراك) فمكانها في حقول المسودة
         المسترجعة، مش في المفتاح، وإلا تغيير العميل
         كان بيضيّع المسودة كلها عند إعادة الفتح */
      var seenAttr = {};
      var attrs = form.attributes || [];
      for(var i = 0; i < attrs.length; i++){
        var a = attrs[i];
        if(a.name.indexOf("data-") === 0 &&
           a.name !== "data-skip-phone"){
          parts.push(a.name + "=" + a.value);
          seenAttr[a.name] = true;
        }
      }
      /* WebView قديم من غير attributes كاملة: المعرّفات
         المعروفة تتقرأ مباشرة */
      ["data-form","data-id","data-platform-id","data-plan-id",
       "data-platform"].forEach(function(name){
        if(seenAttr[name]) return;
        var v = form.getAttribute(name);
        if(v != null) parts.push(name + "=" + v);
      });
      parts.sort();
    }
  }catch(e){}
  return parts.join("|");
}
function _modalDraftCollect(title){
  var root = $("#modalRoot");
  if(!root) return;
  try{
    var fields = {};
    root.querySelectorAll("input[id],select[id],textarea[id]")
      .forEach(function(el){
        if(/pw|password/i.test(el.id)) return;
        /* علامة الاختيار حالتها checked مش value («on»
           ثابتة): مسودة «دفع ✅» كانت بترجع من غير العلامة */
        if(el.type === "checkbox") fields[el.id] = !!el.checked;
        else fields[el.id] = el.value;
      });
    /* الراديو من غير id (مدة الباقة): الاختيار باسمه،
       وإلا سعر السنة كان بيتحفظ على باقة الشهر بعد
       قتل العملية وإعادة الفتح */
    root.querySelectorAll("input[type=radio][name]")
      .forEach(function(el){
        if(el.checked) fields["__radio:" + el.name] = el.value;
      });
    sessionStorage.setItem("sdModalDraft",
      JSON.stringify({ title:title,
        key:_modalDraftKey(root), fields:fields }));
  }catch(e){}
}
function _modalDraftFlush(){
  if(_modalDraftTimer){
    clearTimeout(_modalDraftTimer); _modalDraftTimer = null;
  }
  if(!_modalDraftPending) return;
  var pending = _modalDraftPending;
  _modalDraftPending = null;
  var root = $("#modalRoot");
  /* النافذة اللي اتكتب فيها لسه هي المعروضة بس: لو اتبدلت
     أو اتقفلت قصداً فمسودتها اتحفظت أو اتمسحت قبل التبديل،
     وتجميع خانات نافذة تانية تحت عنوانها غلط */
  if(root && root.firstChild === pending.node)
    _modalDraftCollect(pending.title);
}
function _modalDraftCancel(){
  if(_modalDraftTimer){
    clearTimeout(_modalDraftTimer); _modalDraftTimer = null;
  }
  _modalDraftPending = null;
}
function _modalDraftSchedule(title){
  var root = $("#modalRoot");
  _modalDraftPending = { title:title,
    node: root ? root.firstChild : null };
  if(_modalDraftTimer) clearTimeout(_modalDraftTimer);
  _modalDraftTimer = setTimeout(_modalDraftFlush, 300);
}
function _bindModalDraftInput(root, title){
  root.oninput = function(){ _modalDraftSchedule(title); };
  root.onchange = function(){ _modalDraftSchedule(title); };
}
window.addEventListener("pagehide", _modalDraftFlush);
document.addEventListener("visibilitychange", function(){
  if(document.hidden) _modalDraftFlush();
});
function modalRestoreTop(){
  var top = modalStack.pop();
  if(!top) return false;
  /* مسودة النافذة اللي فوق تتحفظ قبل ما تتشال من الشاشة */
  _modalDraftFlush();
  var root = $("#modalRoot");
  root.innerHTML = "";
  if(top.node) root.appendChild(top.node);
  confirmCallback = top.cb || null;
  /* الكتابة في النافذة اللي رجعت تتسجل مسودتها بعنوانها هي،
     مش بعنوان النافذة اللي كانت فوقها */
  _modalCurrentTitle = top.title != null ? top.title : null;
  if(_modalCurrentTitle != null)
    _bindModalDraftInput(root, _modalCurrentTitle);
  else { root.oninput = null; root.onchange = null; }
  syncModalLock();
  var items = modalFocusables();
  /* التركيز يرجع للعنصر اللي فتح النافذة اللي فوق، مش
     لأول عنصر في النافذة اللي تحتها */
  if(top.opener && root.contains && root.contains(top.opener) &&
     top.opener.focus && !top.opener.disabled){
    try{ top.opener.focus(); }catch(e){}
  }else if(items.length){ try{ items[0].focus(); }catch(e){} }
  return true;
}
/* قفل يدوي للنافذة بيستهلك مدخلها من سجل الرجوع بـback
   واحدة، وpopstate بتاعتها بتتتجاهل بالعلم ده بدل ما
   تقفل نافذة اتفتحت بعدها أو تسيب ضغطة رجوع ميتة */
var modalPopPending = false;
window.addEventListener("popstate", function(ev){
  /* الرجوع بيقفل النافذة: آخر حروف اتكتبت تتخزن مسودة قبل
     ما تتشال، زي ما كانت بتتخزن مع كل حرف */
  _modalDraftFlush();
  if(modalPopPending){
    modalPopPending = false;
    /* نافذة جديدة اتفتحت بعد القفل اليدوي وقبل وصول
       popstate: مدخلها يتحط من جديد عشان رجوعها يقفلها */
    if($("#modalRoot").innerHTML){
      try{ history.pushState({ sdModal:1 }, "");
        modalHistOpen = true; }catch(e){}
    }
    return;
  }
  if($("#modalRoot").innerHTML){
    /* الرجوع قفل مقصود زي زرار الإغلاق: مسودة النافذة
       اللي اتقفلت تتمسح، وإلا كانت بتتلزق على نفس
       العنوان لسجل تاني بعدها */
    _modalDraftCancel();
    try{ sessionStorage.removeItem("sdModalDraft"); }catch(e){}
    if(modalStack.length){
      modalRestoreTop();
      /* مدخل الرجوع اتستهلك في قفل اللي فوق: اللي تحتها
         لسه نافذة مفتوحة فلها مدخلها من جديد */
      try{ history.pushState({ sdModal:1 }, "");
        modalHistOpen = true; }catch(e){}
      return;
    }
    modalHistOpen = false;
    $("#modalRoot").innerHTML = ""; confirmCallback = null;
    syncModalLock(); modalRestoreFocus();
    return;
  }
  var st = (ev && ev.state) || {};
  if(st.sdModal){ try{ history.back(); }catch(e){} return; }
  /* مقفول: مداخل تبويبات من قبل القفل ما تتنقلش على شاشة
     الدخول، الرجوع يكمل لحد الخروج. ونفس الشيء بعد دخول
     جديد والرئيسية معروضة: مدخل تبويب تحتها من جلسة قبل
     القفل، لأن الرجوع الطبيعي من تبويب بييجي والتبويب
     نفسه معروض، مش والرئيسية معروضة */
  var histSeq = typeof st.sdSeq === "number" ? st.sdSeq : null;
  var histForward = histSeq !== null && histSeq > _histPos;
  if(histSeq !== null) _histPos = histSeq;
  else if(!st.sdView) _histPos = 0; /* أول مدخل: الرئيسية */
  if(!state || (!histForward && currentView === "home" &&
     st.sdView && st.sdView !== "home")){
    try{ history.back(); }catch(e){}
    return;
  }
  /* أول مدخل في السجل (من غير حالة) هو الرئيسية: الرجوع
     ليه من أول تبويب يروح الرئيسية بضغطة واحدة، مش ضغطة
     ميتة وبعدها خروج */
  if(typeof goto === "function")
    goto(st.sdView || "home", true);
});
/* ضغطة تانية سريعة (نفاد صبر على موبايل بطيء) ما تقعش جوه
   النافذة اللي لسه فاتحة: تأكيد حذف/خلفية/إغلاق/حفظ بيستنوا
   لحظة قصيرة بعد الفتح */
var _modalOpenedAt = 0;
function modalTapGuarded(){
  return Date.now() - _modalOpenedAt < 300;
}
function openModal(title, bodyHtml, replace){
  _modalOpenedAt = Date.now();
  var root = $("#modalRoot");
  if(!root.innerHTML) modalOpener = document.activeElement;
  /* مسودة النافذة الحالية تتحفظ قبل ما خاناتها تتشال أو
     تتغطى بنافذة فوقها، فآخر حروف ما تضيعش مع التأجيل */
  _modalDraftFlush();
  if(root.innerHTML && !replace){
    /* اللي تحت تفضل زي ما هي بخاناتها المكتوبة، والرجوع
       يرجّعها. replace لإعادة فتح نفس النافذة (عرض الكل) */
    modalStack.push({ node:root.firstChild, cb:confirmCallback,
      title:_modalCurrentTitle, opener:document.activeElement });
    confirmCallback = null;
  }
  _modalCurrentTitle = title;
  if(!root.innerHTML && !modalHistOpen &&
     !modalPopPending){
    try{ history.pushState({ sdModal:1 }, ""); modalHistOpen = true; }
    catch(e){}
  } else if(modalPopPending) modalHistOpen = true;
  $("#modalRoot").innerHTML =
    '<div class="modal-back"><div class="modal" role="dialog" aria-modal="true" aria-label="'+esc(title)+'">'+
      '<div class="modal-head"><h2>'+esc(title)+'</h2>'+
      '<button class="icon-btn" type="button" data-action="close-modal" aria-label="إغلاق">✕</button></div>'+
      bodyHtml +
    "</div></div>";
  syncModalLock();
  /* استرجاع المسودة المحفوظة لنفس العنوان، والكتابة بعدها
     بتتأجل مسودتها 300 مللي ثانية (_modalDraftSchedule) */
  try{
    var draft = JSON.parse(sessionStorage.getItem("sdModalDraft") || "null");
    if(draft && draft.title === title && draft.fields &&
       String(draft.key || "") === _modalDraftKey(root)){
      Object.keys(draft.fields).forEach(function(id){
        if(id.indexOf("__radio:") === 0){
          var rname = id.slice(8);
          root.querySelectorAll("input[type=radio][name]")
            .forEach(function(el){
              if(el.name !== rname) return;
              el.checked = el.value === draft.fields[id];
              var lab = el.closest ? el.closest("label") : null;
              if(lab && lab.classList)
                lab.classList.toggle("on", !!el.checked);
            });
          return;
        }
        var el = document.getElementById(id);
        if(el && el.closest && el.closest(".modal") &&
           !/pw|password/i.test(id)){
          if(el.type === "checkbox"){
            if(typeof draft.fields[id] === "boolean")
              el.checked = draft.fields[id];
          }else el.value = draft.fields[id];
        }
      });
    }
    _bindModalDraftInput(root, title);
  }catch(e){}
  var first = $(".modal input, .modal select, .modal textarea");
  if(first && window.innerWidth > 640) first.focus();
  else{
    /* على الموبايل التركيز يدخل الحوار نفسه من غير فتح
       كيبورد، بدل ما يفضل على الزر اللي وراه */
    var dlg = $(".modal");
    if(dlg){ dlg.setAttribute("tabindex", "-1"); dlg.focus(); }
  }
}
function closeModal(all){
  /* قفل عادي يقفل اللي فوق بس ويرجع للي تحتها؛ all لقفل
     الكل (حفظ/تنقل/قفل التطبيق) */
  if(!all && modalStack.length){ modalRestoreTop(); return; }
  modalStack = [];
  /* قفل مقصود: المسودة تتمسح والمؤجل ما يرجّعهاش بعد القفل */
  _modalDraftCancel();
  _modalCurrentTitle = null;
  try{ sessionStorage.removeItem("sdModalDraft"); }catch(e){}
  $("#modalRoot").innerHTML = ""; confirmCallback = null;
  syncModalLock(); modalRestoreFocus();
  /* مدخل النافذة في السجل يتستهلك دلوقتي، وإلا أول رجوع
     بعد القفل اليدوي كان بيقع عليه وما يعملش حاجة باينة */
  if(modalHistOpen && !modalPopPending){
    modalPopPending = true;
    try{ history.back(); }
    catch(e){ modalPopPending = false; }
  }
  modalHistOpen = false;
}
function openConfirm(title, text, okLabel, cb){
  openModal(title, "<p>"+esc(text)+"</p>"+
    '<div class="actions confirm-actions">'+
      '<button class="btn btn-danger" type="button" data-action="confirm-ok">'+esc(okLabel)+"</button>"+
      /* «رجوع» مش «إلغاء»: في نافذة إلغاء الاشتراك الزرارين كانوا
         «الغي الاشتراك» و«إلغاء» شبه بعض والإنسان يتلخبط يدوس أنهي */
      '<button class="btn" type="button" data-action="close-modal">رجوع</button>'+
    "</div>");
  confirmCallback = cb;
}

/* ---------- واتساب ---------- */
/* صيغة هاتف واحدة للمقارنة والبحث: +20/0020/20/01 كلها بترجع
   للصيغة المحلية 01…، فالبحث بـ010… يلاقي المحفوظ +2010… والعكس. */
/* أرقام عربية (٠١٠…) أو فارسية (۰۱۰…) في خانة الواتساب:
   بتتحول لأرقام لاتينية قبل أي مقارنة أو نشر، وإلا الرقم
   بيتمسح كله بـ\D فلا واتساب يشتغل ولا متابعة العميل تتنشر */
function phoneDigitsOnly(raw){
  var s = String(raw || "");
  /* أرقام لاتينية بس (الرقم المحفوظ عادة): ترجع زي ما
     هي من غير 3 لفات regex، ودي بتتنادى لكل عميل مع كل حفظ */
  var allDigits = s.length > 0;
  for(var i = 0; i < s.length; i++){
    var ch = s.charCodeAt(i);
    if(ch < 48 || ch > 57){ allDigits = false; break; }
  }
  if(allDigits) return s;
  return s
    .replace(/[٠-٩]/g, function(c){ return String(c.charCodeAt(0) - 0x0660); })
    .replace(/[۰-۹]/g, function(c){ return String(c.charCodeAt(0) - 0x06F0); })
    .replace(/[０-９]/g, function(c){ return String(c.charCodeAt(0) - 0xFF10); })
    .replace(/\D/g, "");
}
/* صفر محلي بعد كود دولة (+20 010… أو +49 0151… أو 0049 0151…)
   مش جزء من الرقم الدولي: بيتنشر وبيتبعت واتساب من غيره، وإلا
   مستند المتابعة بيتنشر بمعرف غلط والعميل ما يلاقيش اشتراكه
   برقمه المحلي، ولينك الواتساب يروح لرقم غلط. نفس أكواد
   EXTRA_COUNTRY_CODES في تطبيق العميل، أطول كود الأول والباقي
   لحد 11 رقم (الألماني)، وإيطاليا 39 مستثناة: صفر 06 جزء من
   الرقم نفسه. الرقم المصري من غير صفر البداية (1012345678)
   مش كود دولة 1 وصفر محلي، فبيفضل زي ما هو */
function stripTrunkZero(digits){
  if(/^10\d{8}$/.test(digits)) return digits;
  var ccs = ["966","971","965","974","973","968","962","961","964","963",
    "970","967","218","213","216","212","249","222","252","253","269",
    "233","234","254","255","351","352","353","354","356","358","359",
    "370","371","372","374","375","380","381","382","385","386","387",
    "389","420","421","593","880","886","977","992","993","994","995",
    "996","998","20","27","30","31","32","33","34","36","40","41","43",
    "44","45","46","47","48","49","51","52","54","55","56","57","61",
    "62","63","64","65","66","81","82","84","86","90","91","92","94",
    "98","1","7"];
  for(var i = 0; i < ccs.length; i++){
    var cc = ccs[i];
    if(digits.indexOf(cc + "0") === 0){
      var rest = digits.slice(cc.length + 1);
      if(rest.length >= 7 && rest.length <= 11 &&
         cc.length + rest.length <= 15) return cc + rest;
    }
  }
  return digits;
}
function canonicalPhone(raw){
  var d = phoneDigitsOnly(raw);
  if(!d) return "";
  if(d.indexOf("00") === 0) d = stripTrunkZero(d.slice(2));
  else d = stripTrunkZero(d);
  if(d.indexOf("0020") === 0) d = "0" + d.slice(4);
  else if(d.indexOf("20") === 0 && d.length === 12) d = "0" + d.slice(2);
  else {
    /* كود دولة غير مصر مضبوط في الإعدادات: الرقم الدولي
       (+96655…) والمحلي (055…) نفس الرقم، فالاتنين يرجعوا
       للصيغة المحلية عشان البحث والمقارنة يلاقوه بأي صيغة.
       والرقم الدولي لدولة تانية بيفضل بصيغته الدولية */
    var cc = cleanCountryCode(
      (state && state.settings && state.settings.countryCode) || "20");
    var dd = d.indexOf("00") === 0 ? d.slice(2) : d;
    if(cc !== "20" && dd.indexOf(cc) === 0 &&
       dd.length - cc.length >= 7 && dd.length - cc.length <= 10 &&
       dd.charAt(cc.length) !== "0")
      return "0" + dd.slice(cc.length);
    if(dd !== d) return dd;
    if(d.length === 10 && d.charAt(0) === "1") d = "0" + d;
  }
  return d;
}
function normalizePhone(raw){
  var digits = phoneDigitsOnly(raw);
  if(!digits) return "";
  /* رقم دولي صريح (+354… آيسلندا، +65… سنغافورة، أو 00…):
     كوده مكتوب قصداً حتى لو قصير، فما يتزودش كود دولة
     الإعدادات قبله ويبوّظ لينك الواتساب والنشر */
  var rawTrim = String(raw == null ? "" : raw).trim()
    .replace(/[\u200B-\u200F\uFEFF\u2060-\u2069\u061C\u00AD\u202A-\u202E\u206A-\u206F]/g, "");
  var explicitIntl = rawTrim.charAt(0) === "+" ||
    digits.indexOf("00") === 0;
  if(digits.indexOf("00")===0) digits = digits.slice(2);
  var trunkStripped = stripTrunkZero(digits);
  /* صفر محلي اتشال بعد كود دولة: الرقم دولي أصلاً حتى لو
     مكتوب من غير + وبقى قصير بعد الشيل، فكود دولة الإعدادات
     ما يتزودش قبله ويبوّظ الرقم */
  if(trunkStripped !== digits && trunkStripped.charAt(0) !== "0")
    return trunkStripped;
  digits = trunkStripped;
  if(explicitIntl && digits.charAt(0) !== "0") return digits;
  var cc = cleanCountryCode((state && state.settings.countryCode) || "20");
  if(digits.charAt(0)==="0") digits = cc + digits.slice(1);
  else if(cc && digits.indexOf(cc)!==0 && digits.length<=10){
    /* رقم دولي قصير (كويتي +965 و8 أرقام = 11، لبناني +961
       و7 أرقام = 10) مش رقم محلي ناقصه كود الدولة: لو بدأ بكود
       دولة عربية معروف وباقيه رقم مشترك، يفضل زي ما هو وإلا
       بيتنشر وبيتبعت واتساب برقم غلط والعميل ما يلاقيش نفسه */
    var known = ["20","966","971","965","974","973","968","962","961",
      "964","963","970","967","218","213","216","212","249","222",
      "252","253","269",
      /* أكواد غير عربية قصيرة (سنغافورة 65، آيسلندا 354،
         دنمارك 45…): نفس قائمة customerPhoneSuspicious،
         من غير 1 و7 لأن مجموعهما فوق 10 أرقام و1 كانت
         هتبلع الرقم المصري المحلي 10 أرقام من غير صفر.
         من غيرها الرقم الدولي القصير بلا + كان بيتلزق قبله
         كود مصر في واتساب والنشر فيروح لرقم غلط */
      "233","234","254","255","351","352","353","354","356","358",
      "359","370","371","372","374","375","380","381","382","385",
      "386","387","389","420","421","593","880","886","977","992",
      "993","994","995","996","998","27","30","31","32","33","34",
      "36","39","40","41","43","44","45","46","47","48","49","51",
      "52","54","55","56","57","61","62","63","64","65","66","81",
      "82","84","86","90","91","92","94","98"], intl = false;
    for(var i = 0; i < known.length; i++){
      var rest = digits.slice(known[i].length);
      if(digits.indexOf(known[i]) === 0 && rest.length >= 7 &&
         rest.length <= 10 && rest.charAt(0) !== "0"){ intl = true; break; }
    }
    if(!intl) digits = cc + digits;
  }
  return digits;
}
function waRenewLink(customer, sub){
  if(typeof customerPhoneSuspicious === "function" &&
     customerPhoneSuspicious(customer.phone)) return "";
  var n = normalizePhone(customer.phone);
  if(!n || n.length < 8 || n.length > 15) return "";
  /* تاريخ انتهاء تالف (استيراد): مفيش رسالة «هيخلص يوم —» تتبعت
     للعميل، الزرار يختفي لحد ما التاريخ يتصلح من التعديل */
  if(!parseDate(sub.end)) return "";
  var expired = parseDate(sub.end) && diffDays(todayStr(), sub.end) < 0;
  /* سعر التجديد سعر باقة نفس المدة الحالي، زي خيارات
     KYVARA Plus بالظبط (قرار أحمد 2026-12-24: التجديد
     مربوط بالباقات اللي عاملها): سعر الفترة القديم كان
     بيتبعت واتساب بعد رفع سعر الباقة فيوعد العميل بسعر
     غير اللي هيلاقيه في التطبيق. مفيش باقة مسعّرة لنفس
     المدة = مفيش وعد بسعر أصلاً والزرار يختفي، بدل
     «تجدد بـ 0 جنيه؟» لاشتراك سعره صفر وباقته مش مسعّرة.
     مدة الأيام ما لهاش باقات، فسعر فترتها هو السعر */
  var periodPrice = typeof subPeriodPrice === "function"
    ? subPeriodPrice(sub) : num(sub.price);
  var waMonths = typeof portalSubDurMonths === "function"
    ? portalSubDurMonths(sub) : 0;
  var waPlat = typeof findPlatform === "function"
    ? findPlatform(sub.platformId) : null;
  /* اشتراك مدته على باقته بس (planId من غير durValue):
     مدة الباقة هي مدته، وإلا سعرها الحالي ما يتقارنش */
  if(!(waMonths > 0) && sub.planId && waPlat){
    var waPlan = (waPlat.plans || []).filter(function(pn){
      return pn && pn.id === sub.planId; })[0];
    if(waPlan && !(typeof portalDurIsDays === "function" &&
       portalDurIsDays(waPlan.durUnit)) &&
       num(waPlan.durValue) >= 1 &&
       Math.floor(num(waPlan.durValue)) === num(waPlan.durValue))
      waMonths = num(waPlan.durValue);
  }
  if(waMonths > 0){
    var waOpts = waPlat &&
      typeof portalPlatformOptions === "function"
      ? portalPlatformOptions(waPlat) : [];
    var waSame = waOpts.filter(function(o){
      return o.m === waMonths; });
    if(!waSame.length) return "";
    /* باقتان نفس المدة بسعرين: سعر باقة اشتراكه نفسه زي
       المنشور له في KYVARA Plus، مش الأرخص. باقته
       مش معروفة وسط المكررين = مفيش وعد بسعر والزرار
       يختفي لحد ما أحمد يصلح الباقات المكررة */
    var waPrices = [];
    waSame.forEach(function(o){
      if(waPrices.indexOf(o.p) < 0) waPrices.push(o.p); });
    if(waPrices.length === 1){
      periodPrice = waSame[0].p;
    } else {
      var waOwn = sub.planId && waPlat
        ? (waPlat.plans || []).filter(function(pn){
            return pn && pn.id === sub.planId &&
              !(typeof portalDurIsDays === "function" &&
                portalDurIsDays(pn.durUnit)) &&
              num(pn.durValue) === waMonths &&
              typeof portalValidPrice === "function" &&
              portalValidPrice(pn.price);
          })[0] : null;
      if(!waOwn) return "";
      periodPrice = portalValidPrice(waOwn.price);
    }
  } else if(!(periodPrice > 0)) return "";
  var owed = Math.max(0, num(sub.price) - num(sub.paid));
  if(owed <= 0.005) owed = 0;
  /* رصيد دفع زيادة مرحّل بيخصم من سعر التجديد زي نموذج
     التجديد، والباقي يبان دايماً حتى لو من الفترة الحالية
     نفسها، وإلا الرسالة تخفي دين أو تطلب سعر الرصيد غطّاه */
  var credit = Math.max(0,
    num(sub.paid) - Math.max(0, num(sub.price)));
  if(credit <= 0.005) credit = 0;
  var renewPrice = Math.max(0,
    Math.round((periodPrice - credit) * 100) / 100);
  var text = "اشتراكك في " + subPlatformName(sub) +
    (expired ? " خلص يوم " : " هيخلص يوم ") + fmtDate(sub.end) + ".\n" +
    "تجدد بـ " + money(renewPrice) + "؟" +
    (owed > 0 ? "\nوعليك باقي من قبل: " + money(owed) : "") +
    (credit > 0
      ? "\nوعندك رصيد دفع زيادة: " + money(credit) : "");
  /* عوازل اتجاه خبيثة في اسم منصة (استيراد/مزامنة) ما
     تعكسش نص الرسالة عند العميل؛ عزل التاريخ المقصود
     \u2066..\u2069 يفضل زي ما هو */
  text = text.replace(/[\u202A-\u202E\u206A-\u206F]/g, "");
  return "https://wa.me/" + n + "?text=" + encUri(text);
}

/* ---------- تقويم جوجل (الحسابات الرئيسية بس) ---------- */
function calendarTitle(a){ return "انتهاء حساب " + accountPlatformName(a) + " — " + a.name; }
function calendarDetails(a, usedOverride){
  /* الإشغال المحسوب جاهز من الشاشة يعدي هنا، بدل لف على كل
     الاشتراكات من جديد لكل كارت حساب بيترسم */
  var used = usedOverride != null ? usedOverride
    : accountOccupancy(a.id, null);
  var lines = ["الحساب: " + a.name, "المنصة: " + accountPlatformName(a)];
  if(a.email) lines.push("البريد: " + a.email);
  lines.push(a.seats ? "مشغول " + used + " من " + a.seats + " مكان" : used + " عميل عليه");
  lines.push("هيخلص يوم: " + fmtDate(a.end));
  if(a.notes) lines.push("ملاحظة: " + a.notes);
  return lines.join("\n");
}
function compactDate(s){ return String(s||"").replace(/-/g,""); }
function googleCalendarUrl(a, usedOverride){
  return "https://calendar.google.com/calendar/render?action=TEMPLATE" +
    "&text=" + encUri(calendarTitle(a)
      .replace(/[\u202A-\u202E\u206A-\u206F]/g, "")) +
    "&dates=" + compactDate(a.end) + "/" + compactDate(addDays(a.end,1)) +
    "&details=" + encUri(calendarDetails(a, usedOverride)
      .replace(/[\u202A-\u202E\u206A-\u206F]/g, ""));
}
function icsEscape(text){
  /* حروف تحكم خام في ملف ICS ممكن تخلي الاستيراد يرفضه كله */
  return cleanLoneSurrogates(text)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"")
    .replace(/[\u202A-\u202E\u206A-\u206F]/g,"")
    .replace(/\\/g,"\\\\")
    .replace(/\r\n|\r|\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,");
}
function foldIcsLine(line){
  var encoder = new TextEncoder();
  if(encoder.encode(line).length <= 75) return line;
  var parts = [], current = "", bytes = 0;
  Array.from(line).forEach(function(ch){
    var b = encoder.encode(ch).length;
    if(bytes + b > 75){ parts.push(current); current = " " + ch; bytes = 1 + b; }
    else { current += ch; bytes += b; }
  });
  if(current) parts.push(current);
  return parts.join("\r\n");
}
function utcStamp(d){
  /* السنة 4 أرقام على الأقل من غير قص: 999 تبقى 0999
     و10000 تفضل زي ما هي بدل ختم ناقص/مقصوص */
  var yr = String(d.getUTCFullYear());
  while(yr.length < 4) yr = "0" + yr;
  return yr+pad(d.getUTCMonth()+1)+pad(d.getUTCDate())+
    "T"+pad(d.getUTCHours())+pad(d.getUTCMinutes())+pad(d.getUTCSeconds())+"Z";
}
function buildIcs(accounts){
  var lines = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//SocialDeals//Master Accounts//AR",
    "CALSCALE:GREGORIAN","METHOD:PUBLISH",
    "X-WR-CALNAME:" + icsEscape("انتهاء حساباتي — KYVARA")];
  /* معرّف فاضي أو بيتصادم بعد التنضيف (a/b وa:b الاتنين
     a-b) كان بيطلع نفس UID لحسابين فالتقويم يدمجهم حدث
     واحد. البصمة من المعرّف الأصلي ثابتة بين التصديرات،
     والفاضي بصمته من اسمه ومنصته ونهايته مع ترتيبه. المعرّف
     السليم اللي مش متصادم يفضل زي ما كان بالظبط */
  function icsUidHash(s){
    var h = 2166136261;
    for(var i = 0; i < s.length; i++){
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }
  var included = accounts.filter(function(a){
    /* نهاية 31-12-9999: اليوم اللي بعدها سنة 10000 وDTEND
       بيطلع 9 أرقام تالفة، فالحساب ده ما يدخلش التقويم */
    return validDateStr(a.end) && a.end < "9999-12-31";
  });
  var cleanCounts = Object.create(null);
  included.forEach(function(a){
    var clean = String(a.id == null ? "" : a.id)
      .replace(/[^A-Za-z0-9._-]/g, "-");
    cleanCounts[clean] = (cleanCounts[clean] || 0) + 1;
  });
  var usedUids = Object.create(null);
  included.forEach(function(a, idx){
    var rawId = String(a.id == null ? "" : a.id);
    /* معرّف جاي من استيراد ممكن يكون فيه سطر جديد: يتنضّف
       لحروف آمنة بس، وإلا يحقن حدث تقويم إضافي في الملف */
    var cleanId = rawId.replace(/[^A-Za-z0-9._-]/g, "-");
    var uid = cleanId;
    if(!cleanId || cleanCounts[cleanId] > 1)
      uid = (cleanId || "account") + "-" + icsUidHash(rawId ||
        [a.name || "", a.platformName || "", a.end || ""].join("\u0000")) +
        (rawId ? "" : "-" + idx);
    if(usedUids[uid]) uid += "-" + idx;
    usedUids[uid] = true;
    lines.push("BEGIN:VEVENT",
      "UID:" + uid + "@socialdeals",
      "DTSTAMP:" + utcStamp(new Date()),
      "DTSTART;VALUE=DATE:" + compactDate(a.end),
      "DTEND;VALUE=DATE:" + compactDate(addDays(a.end,1)),
      "SUMMARY:" + icsEscape(calendarTitle(a)),
      "DESCRIPTION:" + icsEscape(calendarDetails(a)),
      "BEGIN:VALARM","ACTION:DISPLAY",
      "DESCRIPTION:" + icsEscape("تذكير: " + calendarTitle(a) + " بعد 3 أيام"),
      "TRIGGER:-P3D","END:VALARM",
      "BEGIN:VALARM","ACTION:DISPLAY",
      "DESCRIPTION:" + icsEscape("تذكير: " + calendarTitle(a) + " بكرة"),
      "TRIGGER:-P1D","END:VALARM",
      "END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}
/* غلاف أندرويد عنده مكان حفظ واحد للنسخة والتقويم معاً:
   حارس مشترك يمنع ملفاً تانياً أثناء حفظ شغال، بدل رد
   فشل فوري يبان كأن الحفظ الأول باظ */
var fileSavePendingKind = "";
function androidSaveAvailable(){
  try{ return !!(window.AndroidBridge &&
    typeof AndroidBridge.saveFile === "function"); }
  catch(e){ return false; }
}
function downloadFile(content, filename, type){
  var androidSave = androidSaveAvailable();
  var kind = String(filename || "").toLowerCase()
    .slice(-4) === ".ics" ? "ics" : "backup";
  if(androidSave && fileSavePendingKind){
    toast("فيه ملف بيتحفظ، استنى");
    return false;
  }
  var blob = new Blob([content], {type:type});
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url; a.download = filename;
  if(androidSave){
    fileSavePendingKind = kind;
    setTimeout(function(){
      if(fileSavePendingKind === kind) fileSavePendingKind = "";
    }, 5 * 60 * 1000);
  }
  try{
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
  }catch(e){
    /* الضغطة رمت بعد الإضافة: العنصر يتشال برضه، وإلا كل
       فشل يكدّس عنصراً فاضياً في الصفحة */
    try{
      if(a.parentNode) a.parentNode.removeChild(a);
      else if(document.body && document.body.contains &&
              document.body.contains(a))
        document.body.removeChild(a);
    }catch(e2){}
    if(androidSave && fileSavePendingKind === kind)
      fileSavePendingKind = "";
    setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
    throw e;
  }
  setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
  return true;
}
function exportIcs(){
  /* التقويم للمستقبل بس: حساب موقوف أو خلص خلاص حدثه وتنبيهاته
     عدّوا، فما يتبعتش كأنه لسه جاي */
  var accounts = state.accounts.filter(function(a){
    return a.status !== "paused" && parseDate(a.end) &&
      a.end < "9999-12-31" &&
      diffDays(todayStr(), a.end) >= 0;
  }).sort(function(a,b){ return a.end<b.end?-1:1; });
  if(!accounts.length){
    toast(state.accounts.length
      ? "مفيش حسابات شغالة للتقويم"
      : "مفيش حسابات رئيسية");
    return;
  }
  if(!downloadFile(buildIcs(accounts),
      "kyvara-accounts-" + todayStr() + ".ics",
      "text/calendar;charset=utf-8")) return;
  /* على أندرويد النجاح بييجي بعد اختيار المكان في
     __sdFileSaved، مش قبلها */
  toast(androidSaveAvailable() ? "اختار مكان الحفظ" : "نزل الملف ✅");
}
function exportTestAlarm(){
  var now = new Date();
  var start = new Date(now.getTime() + 61*60000);
  var end = new Date(start.getTime() + 10*60000);
  var lines = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//SocialDeals//Test Alarm//AR",
    "CALSCALE:GREGORIAN","METHOD:PUBLISH",
    "X-WR-CALNAME:" + icsEscape("تجربة إنذار KYVARA"),
    "BEGIN:VEVENT",
    "UID:test-alarm-" + now.getTime() + "@socialdeals",
    "DTSTAMP:" + utcStamp(now),
    "DTSTART:" + utcStamp(start),
    "DTEND:" + utcStamp(end),
    "SUMMARY:" + icsEscape("تجربة إنذار KYVARA 🔔"),
    "DESCRIPTION:" + icsEscape("الإنذار شغال تمام"),
    "BEGIN:VALARM","ACTION:DISPLAY",
    "DESCRIPTION:" + icsEscape("الإنذار شغال 🔔"),
    "TRIGGER:-PT1M","END:VALARM","END:VEVENT","END:VCALENDAR"];
  if(!downloadFile(lines.map(foldIcsLine).join("\r\n") + "\r\n",
      "kyvara-test-alarm.ics",
      "text/calendar;charset=utf-8")) return;
  var alarmAt = new Date(now.getTime() + 60*60000);
  var timeText;
  try{ timeText = alarmAt.toLocaleTimeString("ar-EG-u-nu-latn",{hour:"numeric",minute:"2-digit"}); }
  catch(e){ timeText = pad(alarmAt.getHours()) + ":" + pad(alarmAt.getMinutes()); }
  openModal("🔔 تجربة إنذار بعد ساعة",
    '<div class="ok-box">التنبيه هيجيلك الساعة <strong>'+esc(timeText)+"</strong>.</div>"+
    "<p>استورد الملف في تقويم جوجل ← ⚙️ الإعدادات ← "+
    "استيراد وتصدير ← استيراد ← اختر الملف.</p>"+
    '<div class="warn-box">⚠️ من غير الاستيراد، مفيش تنبيه.</div>'+
    '<button class="btn btn-primary btn-big" type="button" data-action="close-modal">تمام</button>');
}

/* ---------- تطبيع النصوص وأسماء المنصات ---------- */
function normalizeText(s){
  s = String(s == null ? "" : s);
  /* NFKC الأول: حروف العرض العربية من نسخ PDF والحروف
     اللاتينية العريضة ترجع لصورتها العادية، وإلا الاسم
     بيها ما يتلاقاش ولا يطابق نفسه في فحص التكرار */
  if(s.normalize) s = s.normalize("NFKC");
  s = s.toLowerCase();
  /* حروف صفرية العرض من نسخ/كيبورد (ZWJ وZWNJ وZWSP وBOM):
     الاسم بيها هو نفسه من غيرها في البحث والمطابقة */
  s = s.replace(/[\u200B-\u200F\uFEFF\u2060-\u2069\u061C\u00AD\u202A-\u202E\u206A-\u206F\uFE0F]/g, "");
  /* علامات الوقف القرآنية كلها (06DF-06E4 و06E7-06E8
     و06EA-06ED) زي باقي التشكيل: اسم ملصوق من مصحف
     يتلاقى ببحث عادي ويطابق نفسه في فحص التكرار */
  s = s.replace(/[\u064B-\u065F\u0670\u0674\u0640\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/g, "");
  s = s.replace(/[\u0660-\u0669]/g, function(c){ return String(c.charCodeAt(0) - 0x0660); });
  s = s.replace(/[\u06F0-\u06F9]/g, function(c){ return String(c.charCodeAt(0) - 0x06F0); });
  /* أرقام عريضة (０١٢… من نسخ/لصق) زي باقي الأرقام، زي
     latinDigits بالظبط: بحث برقم/باسورد عريض يلاقي صاحبه،
     واسم فيه أرقام عريضة هو نفسه بالأرقام العادية */
  s = s.replace(/[\uFF10-\uFF19]/g, function(c){ return String(c.charCodeAt(0) - 0xFF10); });
  s = s.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
       .replace(/ؤ/g, "و").replace(/ئ/g, "ي")
       /* حروف فارسية/وصلية من كيبورد أو نسخ: ی هي ي، وک هي ك،
          وٱ هي ا، فالاسم المكتوب بيها يتلاقى ويتطابق زي العربي */
       .replace(/\u06CC/g, "ي").replace(/\u06A9/g, "ك")
       .replace(/\u0671/g, "ا")
       /* حروف فارسية/أردية من كيبورد أو نسخ: ڤ هي ف، وچ هي ج،
          وگ هي ك، وپ هي ب، فالاسم المكتوب بيها يتلاقى */
       .replace(/\u06A4/g, "ف").replace(/\u0686/g, "ج")
       .replace(/\u06AF/g, "ك").replace(/\u067E/g, "ب");
  /* علامات لاتينية: José هي Jose وİbrahim هي Ibrahim،
     فالبحث من غير العلامة يلاقي الاسم المكتوب بيها والعكس */
  if(s.normalize)
    s = s.normalize("NFD").replace(/[\u0300-\u036F]/g, "");
  s = s.replace(/ß/g, "ss").replace(/æ/g, "ae")
       .replace(/œ/g, "oe").replace(/ø/g, "o")
       .replace(/đ/g, "d").replace(/ł/g, "l")
       .replace(/þ/g, "th");
  /* الشرطة والشرطة التحتية فاصل كلمات: Watch-It هي Watch It،
     وإلا اتعملت منصة تانية بنفس الاسم */
  /* مسافة حوالين + أو / أو & ما تعملش منصة تانية:
     «Disney +» هي «Disney+» و«A / B» هي «A/B» */
  s = s.replace(/\s*([+\/&])\s*/g, "$1");
  s = s.replace(/[؟?.,،؛;:!()\[\]{}"'«»\-_–—]/g, " ");
  return s.replace(/\s+/g, " ").trim();
}
/* مفتاح اسم للمطابقة الكاملة: المسافات مش فارقة،
   فالاسم بمسافة ومن غيرها اسم واحد في فحص التكرار */
function nameMatchKey(s){
  return normalizeText(s).replace(/\s+/g, "");
}
function endOfMonthStr(dateString){
  var d = parseDate(dateString);
  return dateStr(new Date(d.getFullYear(), d.getMonth()+1, 0));
}
function makeDateStr(y, m, d){
  if(m < 1 || m > 12 || d < 1 || d > 31) return null;
  var dt = new Date(y, m-1, d);
  if(dt.getFullYear() !== y || dt.getMonth() !== m-1 || dt.getDate() !== d) return null;
  return dateStr(dt);
}
/* تاريخ صالح بصيغة YYYY-MM-DD بالظبط، من غير قص:
   «2027-02-20xyz» مش تاريخ، و31 فبراير مش تاريخ */
function validDateStr(v){
  var s = String(v == null ? "" : v).trim().slice(0, 40);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  /* سنة أقل من 100: makeDateStr بيرفضها زي ما كان (Date بيحوّلها
     لـ1900+)، فالتحقق الحسابي بنفس الحد */
  return _validYmd(s) ? s : "";
}
var PLATFORM_ALIASES = [
  ["يوتيوب","youtube"],["نتفليكس","netflix"],["سبوتيفاي","spotify"],["شاهد","shahid"],
  ["ديزني","disney"],["امازون","amazon"],["برايم","prime"],["ابل","apple"],
  ["شات جي بي تي","chatgpt"],["تشات جي بي تي","chatgpt"],["كانفا","canva"],
  ["اوسن","osn"],["انغامي","anghami"],["تود","tod"],["واتش ات","watchit"],
  ["واتش ات","watch it"],["يوتيوب بريميوم","youtube"],
  ["يوتيوب بريميوم","youtube premium"],["سبوتيفاي فاميلي","spotify"],
  ["نتفلكس","netflix"],["تليجرام","telegram"],["جيميناي","gemini"],
  ["جمناي","gemini"],["ديزني بلس","disney"],["ابل تي في","apple tv"],
  ["ابل ميوزك","apple music"],["امازون برايم","amazon"],
  ["برايم فيديو","prime"],["كانفه","canva"],["سوبتيفاي","spotify"]
];
/* مرادف المنصة متماثل الاتجاهين: الاسم المسجل بالعربي يتلاقى
   بالإنجليزي والعكس («نتفليكس» المسجلة = Netflix المطلوبة).
   المرادف كلمة كاملة بس: «apple» في «apple tv» و«disney» في
   «disney+» مرادف، إنما جزء كلمة («netflixxyz») مش مرادف */
function platformNameMatchesAlias(nameNorm, pair){
  if(!nameNorm || !pair) return false;
  function wholeWord(alias){
    if(!alias) return false;
    var from = 0, at;
    while((at = nameNorm.indexOf(alias, from)) >= 0){
      var before = at ? nameNorm.charAt(at - 1) : "";
      var after = nameNorm.charAt(at + alias.length);
      if(!/[0-9a-z\u00c0-\uffff]/.test(before) &&
         !/[0-9a-z\u00c0-\uffff]/.test(after)) return true;
      from = at + 1;
    }
    return false;
  }
  return wholeWord(pair[0]) || wholeWord(pair[1]);
}

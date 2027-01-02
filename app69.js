/* KYVARA — مزامنة بين الموبايلات (Firebase).
   كلمة مرور موحدة واحدة: الكل يشوف ويعدّل، وأي تعديل يبان عند
   الباقيين على طول. البيانات بتتشفر AES-256-GCM بكلمة المرور
   الموحدة قبل ما تطلع من الموبايل، فاللي يتخزن بره كلام مشفر بس.
   الدخول sign-in بس، مفيش sign-up في التطبيق أبداً. */
"use strict";

var SYNC_API_KEY = "AIzaSyAy3bdTU6B0mcJo6U9Y3uIY_NgBbyVF_P4";
var SYNC_PROJECT = "social-deals-4ccee";
var SYNC_EMAIL = "sync@socialdeals.app";
/* salePayLog معاهم: سجل دفعات البيع بتواريخ قبضها، من غيره
   جهاز تاني يشوف المدفوع كله بتاريخ البيع القديم وجهاز جديد
   يخسر تواريخ الدفعات. payload قديم من غيرها بيندمج عادي:
   الغائب ما يمسحش سجل الجهاز المحلي */
/* renewalLog معاهم: سجل قرارات التجديد (موافقة/رفض) بيتزامن
   مع الفريق، فخانة اللي اتجددوا ورسالة القرار للعميل يوصلوا
   من أي جهاز. جهاز قديم من غير المجموعة ما يمسحهاش: الغائب
   في payloadه ما بيمسحش سجلات الجهاز الجديد في الدمج */
var SYNC_COLLECTIONS = ["platforms","customers","subscriptions",
  "accounts","expenses","sales","salePayLog","templates",
  "renewalLog","pwNoticeLog","orphanRenewals"];
var SYNC_POLL_MS = 2500, SYNC_HEART_MS = 30000, SYNC_ONLINE_MS = 90000;
var SYNC_BLOB_MAX = 950000, SYNC_PAYLOAD_WARN = 500000;
var SYNC_FETCH_TIMEOUT_MS = 20000;

var syncS = {
  token:"", refresh:"", tokenExp:0, offset:0,
  pollTimer:null, heartTimer:null, pushTimer:null,
  running:false, busy:false, rerun:false, rerunFull:false,
  dirty:false, editSeq:0, stateGen:0,
  applying:false, pendingChoice:null, devices:[],
  status:"off", statusText:"المزامنة مش مفعّلة",
  lastSyncAt:0, salt:"", keyCache:{}, pollCount:0,
  failCount:0, nextPollAt:0, onlineBound:false,
  deviceIdCache:"", lastHeartAt:0, lastListAt:0,
  suppressPersist:0, suppressPersistSeen:0, suppressPersistMetaDone:0,
  stampBase:null, stampBaseState:null, stampSettingsBase:null
};

/* نسخ آمن بحد عمق: حقل إضافي متداخل 20 ألف مستوى من استيراد
   عدائي كان بيوقع JSON.stringify وكل دورة مزامنة بنفس
   RangeError. العمق الطبيعي للسجلات أقل من 10، واللي بعد
   100 بيتبدل null بدل ما يكسر التطبيق. سلوك JSON نفسه
   محفوظ: undefined/دالة تتمسح من كائن وتبقى null في مصفوفة،
   وInfinity/NaN تبقى null */
function syncClone(v, depth){
  depth = depth || 0;
  /* مسار سريع للبيانات الصرفة (كل سجلات المزامنة): JSON
     الأصلي أسرع بكتير من النسخ اليدوي حقل حقل. أي شاذ
     (عمق عدائي يوقع stringify، bigint، دائري) يقع للمسار
     اليدوي تحت بحد العمق، وسلوك JSON في undefined/NaN
     هو نفسه الموثق تحت أصلاً */
  if(!depth && v && typeof v === "object"){
    try{ return JSON.parse(JSON.stringify(v)); }
    catch(e){ /* للمسار اليدوي */ }
  }
  if(v === null || typeof v !== "object"){
    if(typeof v === "number" && !isFinite(v)) return null;
    if(typeof v === "function" || typeof v === "symbol" ||
       typeof v === "bigint") return undefined;
    return v;
  }
  if(depth >= 100) return null;
  if(Array.isArray(v)){
    var arr = new Array(v.length);
    for(var i = 0; i < v.length; i++){
      var av = syncClone(v[i], depth + 1);
      arr[i] = av === undefined ? null : av;
    }
    return arr;
  }
  var out = {};
  Object.keys(v).forEach(function(k){
    var cv = syncClone(v[k], depth + 1);
    if(cv !== undefined) out[k] = cv;
  });
  return out;
}
function syncPlainObject(v){
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}
/* خريطة بمعرّفات سجلات: من غير prototype، فمعرّف «__proto__»
   أو «constructor» ما يضيعش ولا يوقّع الدمج/شواهد الحذف */
function syncNullMap(obj){
  var out = Object.create(null);
  if(obj && typeof obj === "object" && !Array.isArray(obj))
    Object.keys(obj).forEach(function(k){ out[k] = obj[k]; });
  return out;
}
/* كاش من غير prototype: مفتاح وحيد «constructor» كان بيخبط في
   Object constructor ويوقع البصمة، و«__proto__» كان بيضيع منها */
var syncKeyOrderCache = Object.create(null);
/* نفس ناتج syncStable القديم حرفياً، بس بتركيب نص مباشر
   بدل مصفوفة أجزاء وjoin، وبادئات مفاتيح جاهزة لكل شكل
   سجل بدل JSON.stringify للمفتاح مع كل سجل */
function syncStable(v, skipTop, depth){
  depth = depth || 0;
  if(depth >= 100) return "null";
  if(v === null || typeof v !== "object")
    return JSON.stringify(v);
  if(Array.isArray(v)){
    var arr = "[";
    for(var i = 0; i < v.length; i++){
      if(i) arr += ",";
      /* undefined في مصفوفة: النص القديم كان بيطلعها فاضية */
      if(v[i] !== undefined) arr += syncStable(v[i], false, depth + 1);
    }
    return arr + "]";
  }
  /* توقيع الشكل JSON للمفاتيح نفسها: join بحرف تحكم كان بيخلي
     شكلين مختلفين يتصادموا (مفتاح فيه الحرف نفسه) فتعديل
     السجل ما يغيّرش بصمته وما يترفعش */
  var keys = Object.keys(v), sig = JSON.stringify(keys);
  var entry = syncKeyOrderCache[sig];
  if(!entry){
    entry = keys.slice().sort().map(function(k){
      return { k:k, prefix:JSON.stringify(k) + ":" };
    });
    if(Object.keys(syncKeyOrderCache).length < 200)
      syncKeyOrderCache[sig] = entry;
  }
  var out = "{", first = true;
  for(var j = 0; j < entry.length; j++){
    /* skipTop: بصمة السجل من غير _u/_by من غير نسخ السجل
       الأول، والناتج نفس نص النسخة المنسوخة حرفياً */
    if(skipTop && (entry[j].k === "_u" || entry[j].k === "_by"))
      continue;
    if(!first) out += ",";
    first = false;
    out += entry[j].prefix;
    /* قيمة undefined جوه سجل: النص القديم كان بيطلعها
       «undefined» حرفياً، فنفس الناتج بالظبط */
    var val = v[entry[j].k];
    out += val === undefined ? "undefined" : syncStable(val, false, depth + 1);
  }
  return out + "}";
}
function syncHashOld(str){
  /* بصمة النسخ الأقدم، للتوافق مع بصمات محفوظة بس */
  var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for(var i = 0; i < str.length; i++){
    var ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
       Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
       Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16) + "-" + (h1 >>> 0).toString(16);
}
function syncHash(str){
  /* بصمة خفيفة لكشف تغيير السجل من غير تخزين نسخة تانية:
     حساب صحيح بسيط من غير Math.imul في كل حرف */
  var h1 = 5381, h2 = 52711;
  for(var i = 0; i < str.length; i++){
    var ch = str.charCodeAt(i);
    h1 = ((h1 << 5) - h1 + ch) | 0;
    h2 = ((h2 << 5) + h2 ^ ch) | 0;
  }
  return (h2 >>> 0).toString(16) + "-" + (h1 >>> 0).toString(16) +
    "-" + str.length;
}
/* بصمة النص الثابت: نفس syncHash(syncStable(v))، وskipTop
   بيخلي بصمة السجل تتجاهل _u/_by من غير نسخ السجل الأول */
function syncStableHash(v, oldHash, skipTop){
  var text = syncStable(v, skipTop);
  return oldHash ? syncHashOld(text) : syncHash(text);
}
function syncRecordHashStable(rec){
  return syncStableHash(rec || {}, true, true);
}
function syncRecordHash(rec){
  /* بصمة سريعة: JSON الأصلي من غير _u/_by. بناء النص
     الثابت مرتب المفاتيح لكل سجل في كل دورة كان أبطأ
     بكتير. حساسية ترتيب المفاتيح ما بتولّدش ختم وهمي:
     عند الاختلاف عن بصمة الأساس، البناء بيتحقق بالنص
     الثابت وببصمة النسخة الأقدم قبل ما يختم (نمط التوافق
     في syncBuildPayload)، فالترقية ما تختمش كل السجلات */
  var c = {};
  Object.keys(rec || {}).forEach(function(k){
    if(k !== "_u" && k !== "_by") c[k] = rec[k];
  });
  try{ return syncHash(JSON.stringify(c)); }
  catch(e){ return syncHash(syncStable(syncClone(c))); }
}
function syncRecordHashLegacy(rec){
  /* بصمة النسخة اللي قبلها (JSON بترتيب المفاتيح) للتوافق مع
     بصمات محفوظة، عشان الترقية ما تختمش كل السجلات مرة واحدة */
  var c = {};
  Object.keys(rec || {}).forEach(function(k){
    if(k !== "_u" && k !== "_by") c[k] = rec[k];
  });
  try{ return syncHash(JSON.stringify(c)); }
  catch(e){ return syncHash(syncStable(syncClone(c))); }
}
function syncNowMs(){ return Date.now() + syncS.offset; }
function syncEnsureMeta(){
  if(!state) return null;
  if(!state.settings || typeof state.settings !== "object") state.settings = {};
  var s = state.settings;
  if(typeof s.syncPassword !== "string") s.syncPassword = "";
  if(typeof s.syncDeviceName !== "string") s.syncDeviceName = "";
  if(typeof s.syncJoined !== "boolean")
    s.syncJoined = s.syncJoined === "true" || s.syncJoined === 1;
  /* إيقاف يدوي كنص «true» قصدُه الإيقاف: ما يرجعش المزامنة */
  if(typeof s.syncManualOff !== "boolean")
    s.syncManualOff = s.syncManualOff === "true" ||
      s.syncManualOff === 1;
  if(typeof s.syncLastAt !== "string") s.syncLastAt = "";
  /* طرق دفع التجديد الابتدائية تتعبى هنا قبل أي بصمة
     إعدادات، فظهورها أول مرة ما يبانش تعديل إعدادات جديد
     يختم أحدث ويغطي تعديل عملة/دفع من جهاز تاني. القيم
     نفسها عند صاحبها في app70، والفاضية قصداً تفضل فاضية */
  if(typeof portalPayDefaults !== "undefined")
    ["payName", "payInstapay", "payWallet", "forgotContact"].forEach(function(k){
      if(typeof s[k] !== "string") s[k] = portalPayDefaults[k];
    });
  if(!state._sync || typeof state._sync !== "object" || Array.isArray(state._sync))
    state._sync = {};
  var m = state._sync;
  if(!m.tomb || typeof m.tomb !== "object" || Array.isArray(m.tomb)) m.tomb = {};
  if(!m.custAlias || typeof m.custAlias !== "object" ||
     Array.isArray(m.custAlias)) m.custAlias = {};
  if(typeof m.settingsU !== "number" || !isFinite(m.settingsU)) m.settingsU = 0;
  /* أختام كل مفتاح إعدادات لوحده: تعديل عملة على جهاز
     ومحفظة على تاني ما يضيعش واحد فيهم بختم الإعدادات
     الكلي. غيابها (نسخة قديمة) يعني سلوك الختم الكلي */
  if(!m.settingsFU || typeof m.settingsFU !== "object" ||
     Array.isArray(m.settingsFU)) m.settingsFU = {};
  if(typeof m.pendingSettingsU !== "number" ||
     !isFinite(m.pendingSettingsU)) m.pendingSettingsU = 0;
  if(typeof m.pendingSettingsHash !== "string") m.pendingSettingsHash = "";
  if(!m.baseHashes || typeof m.baseHashes !== "object" || Array.isArray(m.baseHashes))
    m.baseHashes = {};
  if(typeof m.baseSettings !== "string") m.baseSettings = "";
  if(!m.baseU || typeof m.baseU !== "object" || Array.isArray(m.baseU))
    m.baseU = {};
  /* بصمة/ختم تعديل اتختم ولسه ما اتأكدش وصوله (الرد ممكن
     يكون ضاع بعد ما وصل السيرفر): أي تغيير بعده، حتى الرجوع
     لنسخة الأساس، لازم ياخد ختماً أحدث وإلا الدمج يرجّع
     التعديل الملغي. نفس فكرة pendingSettings للسجلات */
  if(!m.pendingHashes || typeof m.pendingHashes !== "object" ||
     Array.isArray(m.pendingHashes)) m.pendingHashes = {};
  if(!m.pendingU || typeof m.pendingU !== "object" ||
     Array.isArray(m.pendingU)) m.pendingU = {};
  if(typeof m.remoteUpdateTime !== "string") m.remoteUpdateTime = "";
  SYNC_COLLECTIONS.forEach(function(c){
    if(!Array.isArray(state[c])) state[c] = [];
    state[c].forEach(function(r){
      if(r && typeof r === "object" && !r.id) r.id = uid();
    });
    m.tomb[c] = syncNullMap(m.tomb[c]);
    m.baseHashes[c] = syncNullMap(m.baseHashes[c]);
    m.baseU[c] = syncNullMap(m.baseU[c]);
    m.pendingHashes[c] = syncNullMap(m.pendingHashes[c]);
    m.pendingU[c] = syncNullMap(m.pendingU[c]);
  });
  /* لقطة أساس الختم عند أول لمس للحالة دي (فتح/استيراد):
     التعديلات اللي بعدها تتختم وقت حفظها المحلي، مش وقت
     المزامنة. هوية الحالة بتتغير مع القفل/الاستيراد
     فاللقطة تتعاد، والتطبيق البعيد بيجددها صراحة */
  if(!syncS.applying &&
     (!syncS.stampBase || syncS.stampBaseState !== state))
    syncInitStampBaseline(m, false);
  return m;
}
/* حارس جيل/هوية الحالة: دورة بدأت على حالة واتستوردت حالة
   تانية (أو اتقفلت) وهي شغالة، نتائجها ما تتطبقش على الحالة
   الجديدة ولا تختمها منضمة، وإلا اختيار أول انضمام يتلغي
   وبيانات ما قبل الاستيراد تندمج صامتاً */
function syncStateGuard(){
  return { state:state, gen:syncS.stateGen };
}
function syncGuardStale(guard){
  return !!guard && (state !== guard.state ||
    syncS.stateGen !== guard.gen);
}
function syncClearPending(m){
  m.pendingHashes = {}; m.pendingU = {};
  SYNC_COLLECTIONS.forEach(function(c){
    m.pendingHashes[c] = Object.create(null);
    m.pendingU[c] = Object.create(null);
  });
}
function syncDeviceId(){
  if(syncS.deviceIdCache) return syncS.deviceIdCache;
  var id = "";
  try{ id = localStorage.getItem("socialdeals-device-id") || ""; }catch(e){}
  /* معرّف تالف في التخزين كان بيوقع المزامنة كلها بـURIError
     في encodeURIComponent: شكل غير صالح = معرّف جديد */
  if(!/^[A-Za-z0-9._-]{1,80}$/.test(id)) id = "";
  if(!id){
    id = "dev-" + uid();
    try{ localStorage.setItem("socialdeals-device-id", id); }catch(e){}
  }
  syncS.deviceIdCache = id;
  return id;
}
function syncClipName(s, n){
  /* قص بالحروف الكاملة: slice بوحدات UTF-16 كان بيقطع
     الإيموجي نصين ويسيب surrogate وحيد في الحمولة */
  return Array.from(String(s == null ? "" : s)).slice(0, n).join("");
}
function syncAutoDeviceName(){
  /* اسم الجهاز تلقائياً: الشركة والموديل من الأندرويد نفسه،
     أو من User-Agent في المتصفح على قد ما يقدر */
  try{
    if(window.AndroidBridge && AndroidBridge.deviceName){
      var fromAndroid = String(AndroidBridge.deviceName() || "").trim();
      if(fromAndroid) return syncClipName(fromAndroid, 60);
    }
  }catch(e){}
  var ua = "";
  try{ ua = String(navigator.userAgent || ""); }catch(e){}
  var m = ua.match(/Android[^;]*;\s*([^;)]+?)(?:\s+Build\/|\))/i);
  if(m && m[1]){
    var model = m[1].trim().replace(/\s+/g, " ");
    if(model && !/^(wv|mobile)$/i.test(model)) return syncClipName(model, 60);
  }
  if(/Android/i.test(ua)) return "جهاز أندرويد";
  if(/iPhone/i.test(ua)) return "iPhone";
  if(/iPad/i.test(ua)) return "iPad";
  return "متصفح";
}
function syncDeviceNameEffective(){
  var saved = state && state.settings &&
    String(state.settings.syncDeviceName || "").trim();
  return saved || syncAutoDeviceName();
}
function syncEnabled(){
  return !!(state && state.settings && state.settings.syncPassword &&
    !state.settings.syncManualOff);
}
/* كلمة مرور دخول التطبيق هي نفسها كلمة المرور الموحدة للمزامنة
   (طلب أحمد): عند الفتح أو الإنشاء بتتخزن في الحالة المشفرة
   والمزامنة بتشتغل لوحدها، من غير إدخال تاني في الإعدادات.
   الإيقاف اليدوي من الإعدادات بيتحترم وما بترجعش لوحدها. */
function syncUseLoginPassword(password){
  if(!state || !password) return false;
  syncEnsureMeta();
  /* الإيقاف اليدوي يمنع التشغيل بس، مش تحديث المحفوظة: كلمة
     الدخول اتغيرت والمزامنة موقوفة، فالمحفوظة لازم تبقى
     الجديدة وإلا التفعيل بعدين يشتغل بكلمة قديمة */
  if(state.settings.syncPassword !== password){
    state.settings.syncPassword = password;
    /* جيل جديد: رد auth قديم شغال ما يرجّعش توكنه */
    syncS.stateGen++;
    syncS.token = ""; syncS.refresh = ""; syncS.tokenExp = 0;
    syncS.keyCache = {};
  }
  return !state.settings.syncManualOff;
}
function syncSetStatus(status, text){
  syncS.status = status;
  if(text) syncS.statusText = text;
  if(state && currentView === "settings" && typeof render === "function" &&
     !syncS.applying){
    /* تحديث سطر الحالة بس لو موجود، من غير إعادة رسم تمسح اللي بيكتبه */
    var el = null;
    try{ el = document.getElementById("syncStatus"); }catch(e){}
    if(el) el.textContent = syncS.statusText;
  }
}
function syncFmtWhen(ms){
  if(!ms) return "لسه";
  var d = new Date(ms);
  function p(n){ return (n < 10 ? "0" : "") + n; }
  var yr = String(d.getFullYear());
  while(yr.length < 4) yr = "0" + yr;
  return "\u2066" + p(d.getDate()) + "-" + p(d.getMonth() + 1) +
    "-" + yr + " " + p(d.getHours()) + ":" +
    p(d.getMinutes()) + "\u2069";
}

/* ---------- بناء الـ payload والدمج ---------- */
function syncSettingsPart(){
  var s = (state && state.settings) || {};
  var part = { currency: s.currency || "جنيه",
    countryCode: s.countryCode || "20",
    portalEnabled: s.portalEnabled !== false,
    portalUrl: s.portalUrl ||
      "https://ahmedmohros1-del.github.io/submanager/portal.html" };
  /* طرق دفع التجديد إعدادات فريق زي العملة: بتتزامن عشان أي
     جهاز يعدّلها توصل لباقي الفريق وتنشر للعملاء. الخانة
     الناقصة من جهاز قديم ما بتتبعتش فاضية، والفاضية قصداً
     (أحمد مسحها) بتتبعت زي ما هي */
  ["payName", "payInstapay", "payWallet", "forgotContact"].forEach(function(k){
    if(typeof s[k] === "string") part[k] = s[k];
  });
  return part;
}
/* ترحيل إعدادات: الفرق الوحيد عن بصمة الأساس هو مفاتيح دفع
   ظهرت بقيمها الابتدائية (مفتاح جديد في نسخة أحدث، زي
   forgotContact الفاضية، والأساس أصلاً فيه باقي مفاتيح
   الدفع من نسخة أقدم). بنجرّب حذف أي مجموعة من مفاتيح
   الدفع اللي قيمتها ابتدائية: لو بصمة الباقي هي الأساس،
   ده ظهور ابتدائي مش تعديل، فما يتختمش أحدث ويمسح قيمة
   حقيقية اتحطت على جهاز تاني */
function syncOnlyPayDefaults(part, baseHash){
  if(typeof portalPayDefaults === "undefined" || !baseHash)
    return false;
  var keys = ["payName", "payInstapay", "payWallet",
    "forgotContact"].filter(function(k){
      return part[k] === portalPayDefaults[k];
    });
  for(var mask = 1; mask < (1 << keys.length); mask++){
    var legacy = syncClone(part);
    keys.forEach(function(k, i){
      if(mask & (1 << i)) delete legacy[k];
    });
    if(syncStableHash(legacy) === baseHash) return true;
  }
  return false;
}
/* ---------- ختم التعديل وقت الحفظ المحلي ----------
   الختم كان بيتحط وقت بناء payload المزامنة، فتعديل أوفلاين
   قديم يتختم «دلوقتي» عند رجوع النت ويحيي سجل اتحذف بعده
   على جهاز تاني، والعكس في الحذف. دلوقتي كل حفظ محلي
   (syncPersistSchedule) بيقارن الحالة بلقطة آخر ختم في
   الذاكرة: السجل المتغير يتختم _u/_by بوقت التعديل،
   وحقوله المتغيرة تتختم في _fu (ختم لكل حقل) فدمج
   تعديلين متزامنين على حقول مختلفة ما يضيعش واحد،
   والمحذوف شاهد حذفه يتختم بوقت الحذف، وكل مفتاح
   إعدادات متغير يتختم في settingsFU. سجل قديم بلا _fu
   سلوكه في الدمج زي ما كان (الفائز كله) لحد أول تعديل
   عليه فيتختم كاملاً: حقوله الثابتة بختمه القديم
   والمتغيرة بوقت التعديل */
var SYNC_FU_SKIP = { id:1, _u:1, _by:1, _fu:1,
  plans:1, deletedPlans:1, standardPlansSeeded:1,
  portalPassword:1, portalPasswordU:1,
  portalPrevPassword:1, portalPrevPasswordUntil:1,
  portalPrevPhone:1, portalPrevPhoneUntil:1,
  portalCode:1, portalLegacyCode:1, portalCodeMigratedAt:1 };
function syncFuCollection(c){
  /* سجلات القرار (موافقة/رفض تجديد، إشعار باسورد) دمجها
     بقواعدها الخاصة، مش حقل حقل */
  return c !== "renewalLog" && c !== "pwNoticeLog";
}
function syncStampJson(r){
  try{ return JSON.stringify(r); }
  catch(e){ return syncStable(syncClone(r)); }
}
function syncStampSnapshot(){
  var base = {};
  SYNC_COLLECTIONS.forEach(function(c){
    base[c] = Object.create(null);
    (state[c] || []).forEach(function(r){
      if(r && typeof r === "object" && r.id != null)
        base[c][r.id] = { j:syncStampJson(r), u:num(r._u) };
    });
  });
  syncS.stampBase = base;
  syncS.stampBaseState = state;
  syncS.stampSettingsBase = syncClone(syncSettingsPart());
}
/* _fu مضغوطة: "_" ختم افتراضي لباقي الحقول، ومفتاح
   لكل حقل اتغير بعد كده بس، فحجم الـpayload ما يكبرش
   بخريطة كاملة لكل سجل */
function syncStampAllFields(r, oldStamp){
  if(!r._fu || typeof r._fu !== "object" || Array.isArray(r._fu))
    r._fu = { _:oldStamp || 0 };
  return r._fu;
}
function syncInitStampBaseline(m, snapshotOnly){
  if(!state) return false;
  var stamped = false;
  if(!snapshotOnly && m){
    /* تعديلات أوفلاين من نسخة أقدم (قبل الختم عند الحفظ)
       أو ترحيل تطبيع: سجل مختلف عن بصمة الأساس المتزامن
       وختمه مش أحدث من ختم الأساس، يتختم دلوقتي عند
       الفتح بدل وقت المزامنة اللي ممكن يبقى بعد أيام.
       اللي ختمه أحدث من الأساس متختم أصلاً وقت تعديله */
    var now = syncNowMs(), dev = syncDeviceId();
    SYNC_COLLECTIONS.forEach(function(c){
      var base = (m.baseHashes && m.baseHashes[c]) || {};
      var baseU = (m.baseU && m.baseU[c]) || {};
      (state[c] || []).forEach(function(r){
        if(!r || typeof r !== "object" || !base[r.id]) return;
        if(num(r._u) > num(baseU[r.id])) return;
        var h = syncRecordHash(r);
        if(base[r.id] === h ||
           base[r.id] === syncRecordHashStable(r) ||
           base[r.id] === syncRecordHashLegacy(r)) return;
        var stamp = Math.max(now, num(r._u) + 1,
          num(baseU[r.id]) + 1);
        if(syncFuCollection(c)) r._fu = { _:stamp };
        r._u = stamp; r._by = dev; stamped = true;
      });
    });
    /* إعدادات مختلفة عن الأساس بلا ختم معلّق: تعديل قديم
       غير متختم. فرق طرق الدفع الابتدائية بس ترحيل، مش
       تعديل، فما يتختمش (نفس حارس البناء) */
    var part = syncSettingsPart();
    var setHash = syncStableHash(part);
    if(m.baseSettings && m.baseSettings !== setHash &&
       !m.pendingSettingsHash){
      var onlyPayDefaults =
        syncOnlyPayDefaults(part, m.baseSettings);
      if(!onlyPayDefaults){
        var sStamp = Math.max(now, num(m.settingsU) + 1);
        Object.keys(part).forEach(function(k){
          /* مفتاح دفع بقيمته الابتدائية ما يتختمش في ختم
             الكل ده: ممكن يكون لسه ظاهر من الترحيل، وختمه
             يمسح قيمة حقيقية من جهاز تاني. المسح/الرجوع
             للابتدائية قصداً من الواجهة بيتختم وقت الحفظ
             بمقارنة اللقطة، مش من هنا */
          if(typeof portalPayDefaults !== "undefined" &&
             k in portalPayDefaults &&
             part[k] === portalPayDefaults[k]) return;
          m.settingsFU[k] = sStamp;
        });
        m.settingsU = sStamp;
        m.pendingSettingsHash = setHash;
        m.pendingSettingsU = sStamp;
        stamped = true;
      }
    }
  }
  syncStampSnapshot();
  return stamped;
}
function syncStampLocalEdits(){
  if(!state || syncS.applying) return false;
  var m = syncEnsureMeta();
  if(!syncS.stampBase || syncS.stampBaseState !== state)
    return syncInitStampBaseline(m, false);
  var now = syncNowMs(), dev = syncDeviceId(), stamped = false;
  SYNC_COLLECTIONS.forEach(function(c){
    var base = syncS.stampBase[c] || Object.create(null);
    var seen = Object.create(null);
    (state[c] || []).forEach(function(r){
      if(!r || typeof r !== "object" || r.id == null) return;
      seen[r.id] = 1;
      var prev = base[r.id];
      var json = syncStampJson(r);
      if(!prev){
        /* سجل جديد على الجهاز ده: لو مالوش ختم، إنشاؤه
           دلوقتي. اللي جاي بختمه (استيراد/تطبيع/معالجة
           طلبات) ختمه زي ما هو. وإعادة إضافة بعد حذف
           لازم تعدّي شاهد الحذف */
        var tombU = num(m.tomb[c] && m.tomb[c][r.id]);
        if(!num(r._u) || tombU >= num(r._u)){
          var cStamp = Math.max(now, num(r._u) + 1, tombU + 1);
          if(syncFuCollection(c)) r._fu = { _:cStamp };
          r._u = cStamp; r._by = dev; stamped = true;
          json = syncStampJson(r);
        }
        base[r.id] = { j:json, u:num(r._u) };
        return;
      }
      if(prev.j === json) return;
      var prevRec = null;
      try{ prevRec = JSON.parse(prev.j); }catch(e){}
      if(!prevRec || typeof prevRec !== "object"){
        base[r.id] = { j:json, u:num(r._u) };
        return;
      }
      var changed = [], keys = Object.create(null);
      Object.keys(prevRec).forEach(function(k){ keys[k] = 1; });
      Object.keys(r).forEach(function(k){ keys[k] = 1; });
      Object.keys(keys).forEach(function(k){
        if(SYNC_FU_SKIP[k]) return;
        if(syncStable(prevRec[k]) !== syncStable(r[k]))
          changed.push(k);
      });
      var pwChanged =
        String(prevRec.portalPassword || "") !==
          String(r.portalPassword || "");
      var plansChanged = c === "platforms" &&
        (syncStable(prevRec.plans) !== syncStable(r.plans) ||
         syncStable(prevRec.deletedPlans) !==
           syncStable(r.deletedPlans));
      if(!changed.length && !pwChanged && !plansChanged){
        /* فرق أختام/ترتيب بس: مش تعديل */
        base[r.id] = { j:json, u:num(r._u) };
        return;
      }
      var stamp = Math.max(now, num(r._u) + 1, prev.u + 1);
      if(syncFuCollection(c)){
        var fu = syncStampAllFields(r, prev.u);
        changed.forEach(function(k){ fu[k] = stamp; });
      }
      /* كلمة مرور العميل اتغيرت من غير ما صاحبها يختم
         portalPasswordU: الختم هنا عشان سباق الأجهزة
         يتحسم بوقت التغيير زي باقي الحقول */
      if(pwChanged &&
         num(r.portalPasswordU) === num(prevRec.portalPasswordU))
        r.portalPasswordU = stamp;
      /* رقم واتساب العميل اتغير محلياً بأي طريق: الرقم
         السابق يفضل مرشح فك داخلي 7 أيام فطلب تجديد
         مدفوع اتبعت بيه ولسه ما اتعالجش يبان ويتأكد */
      if(c === "customers" &&
         String(prevRec.phone || "") !== String(r.phone || "") &&
         typeof portalRememberPrevPhone === "function")
        portalRememberPrevPhone(r, prevRec.phone, r.phone);
      r._u = stamp; r._by = dev; stamped = true;
      base[r.id] = { j:syncStampJson(r), u:stamp };
    });
    Object.keys(base).forEach(function(id){
      if(seen[id]) return;
      /* حذف محلي: الشاهد بوقت الحذف، ويعدّي ختم السجل
         وأي تعديل معلّق ممكن يكون وصل السيرفر */
      var pendU = num(m.pendingU[c] && m.pendingU[c][id]);
      var dStamp = Math.max(now, base[id].u + 1,
        num(m.tomb[c] && m.tomb[c][id]), pendU ? pendU + 1 : 0);
      if(!m.tomb[c]) m.tomb[c] = Object.create(null);
      if(num(m.tomb[c][id]) < dStamp) m.tomb[c][id] = dStamp;
      delete base[id];
      stamped = true;
    });
    syncS.stampBase[c] = base;
  });
  /* إعدادات: ختم كل مفتاح متغير لوحده */
  var part = syncSettingsPart();
  var prevPart = syncS.stampSettingsBase || {};
  var partHash = syncStableHash(part);
  var changedKeys = [];
  var sKeys = Object.create(null);
  Object.keys(prevPart).forEach(function(k){ sKeys[k] = 1; });
  Object.keys(part).forEach(function(k){ sKeys[k] = 1; });
  Object.keys(sKeys).forEach(function(k){
    if(syncStable(prevPart[k]) !== syncStable(part[k]))
      changedKeys.push(k);
  });
  if(changedKeys.length){
    var sStamp = now;
    changedKeys.forEach(function(k){
      sStamp = Math.max(sStamp, num(m.settingsFU[k]) + 1);
    });
    if(m.pendingSettingsHash &&
       m.pendingSettingsHash !== partHash)
      sStamp = Math.max(sStamp, num(m.pendingSettingsU) + 1);
    changedKeys.forEach(function(k){ m.settingsFU[k] = sStamp; });
    if(num(m.settingsU) < sStamp) m.settingsU = sStamp;
    m.pendingSettingsHash = partHash;
    m.pendingSettingsU = sStamp;
    stamped = true;
  }
  syncS.stampSettingsBase = syncClone(part);
  return stamped;
}
function syncBuildPayload(stamp){
  var m = syncEnsureMeta();
  var now = syncNowMs(), dev = syncDeviceId();
  var payload = { v:1, settings:syncSettingsPart(),
    _meta:{ tomb:syncClone(m.tomb), settingsU:m.settingsU,
      settingsFU:syncClone(m.settingsFU || {}),
      custAlias:syncClone(m.custAlias || {}) } };
  SYNC_COLLECTIONS.forEach(function(c){
    var base = m.baseHashes[c] || {};
    var pendH = (m.pendingHashes && m.pendingHashes[c]) || {};
    var pendU = (m.pendingU && m.pendingU[c]) || {};
    var seen = Object.create(null);
    payload._meta.tomb[c] = syncNullMap(payload._meta.tomb[c]);
    payload[c] = (state[c] || []).map(function(r){
      var rec = syncClone(r);
      seen[rec.id] = 1;
      /* سجل موجود في الـ payload شاهد حذفه يتشال: اتمسح واتضاف
         تاني زي ما هو قبل ما الرفع ينجح، فالشاهد أحدث من ختمه
         وكان الـ payload بيمسح نفسه في الدمج */
      if(payload._meta.tomb[c]) delete payload._meta.tomb[c][rec.id];
      if(stamp){
        var h = syncRecordHash(rec);
        var pendingHash = pendH[rec.id],
          pendingU = num(pendU[rec.id]);
        if(pendingHash === h && pendingU){
          /* نفس التعديل المعلّق بيتعاد رفعه: ختمه ثابت زي
             الإعدادات، فتعديل أحدث فعلاً من جهاز تاني في النص
             يكسب بدل ما ختم إعادة المحاولة المتضخم يغلبه */
          if(num(rec._u) < pendingU){
            rec._u = pendingU; r._u = pendingU;
          }
        }else{
          /* بصمات محفوظة من نسخة أقدم بالطريقة البطيئة: لو
             طابقتها السجل ما اتغيرش عن الأساس، ومفيش ختم وهمي
             يكسب على تعديل حقيقي. سجل مالوش بصمة أساس أصلاً
             جديد/متغير أكيد، فالبصمتين القدام ما يتحسبوش له
             على الفاضي. بس الرجوع للأساس بعد تعديل معلّق
             (وصل السيرفر ورده ضاع) تغيير حقيقي أحدث من
             المعلّق، فلازم ختم يعدّيه وإلا الملغي يرجع */
          var unchanged = base[rec.id] === h ||
            (!!base[rec.id] &&
             (base[rec.id] === syncRecordHashStable(rec) ||
              base[rec.id] === syncRecordHashLegacy(rec)));
          if(!unchanged || pendingHash){
            /* ختم أحدث من الأساس والمعلّق معناه التعديل
               اتختم وقت حفظه المحلي: يفضل بوقت التعديل،
               مش يتضخم لوقت المزامنة فيحيي محذوفاً أحدث
               منه أو يغطي تعديل جهاز تاني في النص. الختم
               اللي مش أحدث (تعديل قديم غير متختم) يتختم
               دلوقتي زي ما كان */
            if(!(num(rec._u) > num(m.baseU[c][rec.id]) &&
                 num(rec._u) > pendingU)){
              rec._u = Math.max(now, (num(rec._u) || 0) + 1,
                pendingU ? pendingU + 1 : 0);
              rec._by = dev;
              r._u = rec._u; r._by = rec._by;
            }
            pendH[rec.id] = h; pendU[rec.id] = rec._u;
          }
        }
      }
      return rec;
    });
    if(stamp){
      /* شاهد الحذف يعدّي ختم التعديل المعلّق كمان، وسجل جديد
         اترفع ورده ضاع وبعدين اتحذف محلياً ليه شاهد رغم إنه
         لسه مالوش بصمة أساس، وإلا يرجع من السيرفر */
      var tombIds = Object.create(null);
      Object.keys(base).forEach(function(id){ tombIds[id] = 1; });
      Object.keys(pendH).forEach(function(id){ tombIds[id] = 1; });
      Object.keys(tombIds).forEach(function(id){
        if(seen[id]) return;
        var existingTomb = num(payload._meta.tomb[c][id]);
        /* شاهد أحدث من الأساس والمعلّق اتختم وقت الحذف
           المحلي: يفضل بوقته، فحذف أوفلاين قديم ما
           يمسحش تعديل أحدث منه على جهاز تاني. الشاهد
           الغائب/القديم (حذف غير متختم) يتختم دلوقتي */
        if(existingTomb > num(m.baseU[c][id]) &&
           existingTomb > num(pendU[id]))
          payload._meta.tomb[c][id] = existingTomb;
        else
          payload._meta.tomb[c][id] = Math.max(now,
            existingTomb,
            num(m.baseU[c][id]) + 1,
            num(pendU[id]) ? num(pendU[id]) + 1 : 0);
      });
    }
  });
  if(stamp){
    var setHash = syncStableHash(payload.settings);
    /* ترحيل بصمة إعدادات من قبل طرق الدفع: لو الفرق الوحيد
       عن الأساس هو القيم الابتدائية اللي ظهرت، الأساس يترحّل
       من غير ختم أحدث، فتعديل إعدادات حقيقي من جهاز تاني
       ما يتغطاش بقيم ابتدائية. تعديل دفع فعلي لقيم غير
       الابتدائية بيختم عادي زي أي تعديل */
    if(m.baseSettings && m.baseSettings !== setHash &&
       !m.pendingSettingsHash &&
       syncOnlyPayDefaults(payload.settings, m.baseSettings))
      m.baseSettings = setHash;
    if(m.pendingSettingsHash === setHash && m.pendingSettingsU){
      /* نفس الإعدادات المعلّقة بتتعاد (حتى لو هي رجوع لنسخة
         الأساس بعد تعديل وصل السيرفر ورده ضاع): ختمها ثابت
         وما يتمسحش قبل التأكيد، وإلا إعادة البناء ترجع
         بالختم القديم والتعديل الملغي يكسب في الدمج */
      payload._meta.settingsU = m.pendingSettingsU;
    } else if(m.baseSettings &&
        (m.baseSettings !== setHash || m.pendingSettingsHash)){
      /* ختم الإعدادات المعلّقة بيتثبت من أول محاولة وما يتقدّمش
         محلياً قبل نجاح الرفع: لو الرفع فشل واتعاد، نفس الختم
         بيُستخدم، فتعديل إعدادات أحدث فعلاً من جهاز تاني في
         النص يكسب بدل ما ختم متضخم يغلبه. التثبيت النهائي في
         syncApplyPayload/syncFinishOk بعد النجاح. والرجوع
         للأساس بعد تعديل معلّق تغيير أحدث منه، فبيتختم زيه */
      /* إعدادات اتغيرت تاني بعد محاولة وصلت السيرفر وردها
         ضاع: الختم الجديد لازم يعدّي ختم المحاولة اللي قبله
         حتى لو syncNowMs رجع لورا بتصحيح فرق الساعة، وإلا
         الدمج يخلي التعديل الأقدم */
      var prevPendingU = m.pendingSettingsHash &&
        m.pendingSettingsHash !== setHash ? m.pendingSettingsU : 0;
      m.pendingSettingsHash = setHash;
      m.pendingSettingsU = Math.max(now, m.settingsU + 1,
        prevPendingU ? prevPendingU + 1 : 0);
      payload._meta.settingsU = m.pendingSettingsU;
    } else {
      m.pendingSettingsHash = ""; m.pendingSettingsU = 0;
    }
    m.tomb = syncClone(payload._meta.tomb);
  }
  return payload;
}
function syncCleanTomb(tomb){
  /* شواهد الحذف تعيش 3 سنين: جهاز أوفلاين شهور ورجع ما يرجّعش
     سجل اتمسح من زمان. السقف 5000 شاهد عشان الحجم يفضل آمن. */
  var cutoff = syncNowMs() - 1095 * 24 * 3600 * 1000, all = [];
  SYNC_COLLECTIONS.forEach(function(c){
    tomb[c] = syncNullMap(tomb[c]);
    Object.keys(tomb[c]).forEach(function(id){
      if(num(tomb[c][id]) < cutoff) delete tomb[c][id];
      else all.push([c, id, num(tomb[c][id])]);
    });
  });
  if(all.length > 5000){
    all.sort(function(a, b){ return a[2] - b[2]; });
    all.slice(0, all.length - 5000).forEach(function(x){
      delete tomb[x[0]][x[1]];
    });
  }
  return tomb;
}
function syncPortalPasswordValid(v){
  /* زي باقي المدققات: المسافات جوه كلمة المرور مسموحة
     ومسافات الطرفين بتتقص، وإلا تغيير العميل لكلمة فيها
     مسافة يتلغي في دمج جهاز أقدم */
  if(typeof v !== "string") return false;
  var n = Array.from(v.trim()).length;
  return n >= 10 && n <= 64;
}
/* كلمة المرور اللي السجل ده هيوصلها: الصالحة (10-64) زي
   ما هي بس؛ الأقصر من 10 ما بتعديش والتطبيع بيولّد بديل */
function syncMigratedPortalPassword(r){
  return syncPortalPasswordValid(r.portalPassword)
    ? r.portalPassword.trim() : "";
}
function syncKeepPortalPassword(winner, loser){
  /* ختم آخر تغيير باسورد (portalPasswordU) بيحسم سباق
     الأجهزة: سجل فائز أحدث لسبب تاني (تعديل اسم على جهاز
     متقادم مثلاً) وباسورده القديمة ختمها أقدم من باسورد
     الخاسر الجديدة، فالجديدة تفضل وما ترجعش القديمة.
     من غير أختام (نسخ قديمة) السلوك زي ما كان: باسورد
     الفائز الصالحة تكسب، وإلا باسورد الخاسر أو كوده
     القديم المرحّل، وكود الفائز نفسه آخر حل قبل ما
     يتمسح فnormalizeState ما يولّدش بديل والعميل يفقد
     الكود اللي معاه */
  var winnerPw = syncPortalPasswordValid(winner.portalPassword)
    ? winner.portalPassword.trim() : "";
  var loserPw = syncMigratedPortalPassword(loser);
  var winnerU = num(winner.portalPasswordU),
    loserU = num(loser.portalPasswordU);
  var keep = "", keepU = 0;
  if(winnerPw && loserPw && winnerPw !== loserPw &&
     loserU > winnerU){
    keep = loserPw; keepU = loserU;
  }else if(winnerPw){
    keep = winnerPw;
    keepU = loserPw === winnerPw
      ? Math.max(winnerU, loserU) : winnerU;
  }else if(loserPw){
    keep = loserPw; keepU = loserU;
  }else{
    keep = syncMigratedPortalPassword(winner);
  }
  /* حقول الكود السري القديمة ما تتخزنش ولا تتزامنش */
  delete winner.portalCode;
  delete winner.portalLegacyCode;
  delete winner.portalCodeMigratedAt;
  if(keep) winner.portalPassword = keep;
  if(keepU) winner.portalPasswordU = keepU;
  else delete winner.portalPasswordU;
  /* الكلمة السابقة المؤقتة لفك تجديد قديم: أحدث مهلة
     صالحة من الطرفين تفضل، وما تتنشرش للعميل */
  var prevPick = null;
  [winner, loser].forEach(function(r){
    var prev = syncPortalPasswordValid(r.portalPrevPassword)
      ? r.portalPrevPassword.trim() : "";
    var until = num(r.portalPrevPasswordUntil);
    if(prev && prev !== keep && until > Date.now() &&
       until <= Date.now() + 8 * 24 * 3600 * 1000 &&
       (!prevPick || until > prevPick.until))
      prevPick = { prev:prev, until:until };
  });
  if(prevPick){
    winner.portalPrevPassword = prevPick.prev;
    winner.portalPrevPasswordUntil = prevPick.until;
  }else{
    delete winner.portalPrevPassword;
    delete winner.portalPrevPasswordUntil;
  }
  /* الرقم السابق المؤقت لفك تجديد قديم: أحدث مهلة صالحة
     من الطرفين تفضل، وما يتنشرش للعميل */
  var prevPhonePick = null;
  var winnerPhone = typeof normalizePhone === "function"
    ? normalizePhone(winner.phone) : "";
  [winner, loser].forEach(function(r){
    var prevPhone = String(r.portalPrevPhone || "");
    var untilPhone = num(r.portalPrevPhoneUntil);
    if(/^\d{8,15}$/.test(prevPhone) &&
       prevPhone !== winnerPhone &&
       untilPhone > Date.now() &&
       untilPhone <= Date.now() + 8 * 24 * 3600 * 1000 &&
       (!prevPhonePick || untilPhone > prevPhonePick.until))
      prevPhonePick = { prev:prevPhone, until:untilPhone };
  });
  if(prevPhonePick){
    winner.portalPrevPhone = prevPhonePick.prev;
    winner.portalPrevPhoneUntil = prevPhonePick.until;
  }else{
    delete winner.portalPrevPhone;
    delete winner.portalPrevPhoneUntil;
  }
}
/* طلبات تغيير كلمة المرور اللي العملاء بعتوها: المعالجة
   مخنوقة داخلياً بمهلة عند صاحبها، فنداؤها مع كل خطوة نشر
   رخيص. فشلها ما يبوّظش المزامنة ولا النشر أبداً، والمتابعة
   الموقوفة ما بتعالجش طلبات (المنشور بيتمسح أصلاً) */
function syncPortalPwChangesStep(password){
  if(!state) return null;
  if(typeof portalEnabled === "function" && !portalEnabled())
    return null;
  /* طلبات التجديد الأول وبعدها تغيير كلمة المرور، زي النشر
     بالظبط: طلب تجديد اتشفر بكلمة المرور القديمة ما يموتش
     لو العميل غيّر كلمته قبل المزامنة. كل واحدة مخنوقة
     لوحدها عند صاحبها، وفشل واحدة ما يوقفش التانية */
  var steps = [];
  if(typeof portalProcessRenewals === "function")
    steps.push(function(){ return portalProcessRenewals(password); });
  if(typeof portalProcessPwChanges === "function")
    steps.push(function(){ return portalProcessPwChanges(password); });
  if(!steps.length) return null;
  return steps.reduce(function(p, step){
    return p.then(function(){
      try{ return Promise.resolve(step()).catch(function(){}); }
      catch(e){ return null; }
    });
  }, Promise.resolve());
}
function syncJsonDiffers(x, y){
  try{ return JSON.stringify(x) !== JSON.stringify(y); }
  catch(e){ return syncStable(x) !== syncStable(y); }
}
/* دمج باقات منصة واحدة على مستوى الباقة، مش المنصة كلها:
   المنصة سجل واحد والباقات جواها، فأي ختم أحدث على نسخة
   قديمة (زرع باقات جاهزة بصفر عند الفتح، تفعيل منصة،
   تعديل جانبي) كان بيكسب على نسخة مسعّرة ويمسح أسعارها
   كلها — ده «إعادة تعيين الباقات». القاعدة: باقة مسعّرة
   ما ترجعش صفر ولا تتمسح بنسخة أقدم؛ التصفير/التعديل
   المقصود بيختم _pu على الباقة نفسها فيكسب لو أحدث،
   والحذف المقصود ليه شاهد deletedPlans فيثبت. باقة
   مسعّرة موجودة في طرف واحد بس بتفضل، وغير المسعّرة
   اللي في الخاسر بس ما ترجعش (حذف قديم يثبت) إلا لو
   اتضافت بعد لقطة الفائز (_pu أحدث من ختم المنصة) */
function syncPlanDurKey(pn){
  return (pn && pn.durUnit === "days" ? "days" : "months") + ":" +
    num(pn && pn.durValue);
}
function syncMergePlatformPlans(winner, loser){
  var del = Object.create(null);
  [winner, loser].forEach(function(plat){
    var d = plat && plat.deletedPlans;
    if(!d || typeof d !== "object" || Array.isArray(d)) return;
    Object.keys(d).forEach(function(k){
      if(num(d[k]) > num(del[k])) del[k] = num(d[k]);
    });
  });
  function deletedAfter(pn){
    var pu = num(pn && pn._pu);
    return num(del[pn && pn.id]) > pu ||
      num(del["dur:" + syncPlanDurKey(pn)]) > pu;
  }
  var byId = Object.create(null), order = [];
  function put(pn, fromWinner){
    if(!pn || typeof pn !== "object" || Array.isArray(pn)) return;
    var id = pn.id == null ? "" : String(pn.id);
    if(!id) id = "dup-" + syncHash(syncStable(pn));
    var cur = byId[id];
    if(!cur){
      byId[id] = { plan:syncClone(pn), fromWinner:fromWinner,
        seenBoth:false };
      order.push(id);
      return;
    }
    /* الباقة موجودة في الطرفين: نتيجتها بختمها (_pu)
       تفضل حتى لو صفر، وإلا تصفير مقصود أحدث من نسخة
       مسعّرة قديمة كان بيقع هنا (صفر مش من الفائز وختمه
       مش أحدث من ختم المنصة) وبعدين النسخة القديمة
       ترجع السعر في الدمج اللي بعده */
    cur.seenBoth = true;
    var a = cur.plan, b = pn;
    /* سعر تالف (سالب/نص مش رقم/object) مش تصفير مقصود:
       ما يكسبش بختمه الأحدث على سعر صالح، وإلا باقة
       مسعّرة تتصفّر من payload تالف وتختفي من العميل.
       الصفر الصريح رقم صالح ويفضل يكسب بختمه زي ما هو */
    function validPrice(p){
      if(typeof p === "number") return isFinite(p) && p >= 0;
      if(typeof p === "string" && p.trim() !== "")
        return num(p) > 0 || /^[0٠۰٠]+([.,٫][0٠۰٠]+)?$/
          .test(p.trim());
      return false;
    }
    var aValid = validPrice(a.price), bValid = validPrice(b.price);
    /* a من الفائز أو b منه: ختم الباقة الأحدث يكسب،
       وبعده المسعّرة تكسب الصفر، وبعده باقة الفائز */
    var aPu = num(a._pu), bPu = num(b._pu), pickB = null;
    if(aValid !== bValid) pickB = bValid;
    else if(aPu !== bPu) pickB = bPu > aPu;
    else if((num(a.price) > 0) !== (num(b.price) > 0))
      pickB = num(b.price) > 0;
    else pickB = fromWinner && !cur.fromWinner;
    if(pickB) byId[id] = { plan:syncClone(b), fromWinner:fromWinner,
      seenBoth:true };
    else if(fromWinner) cur.fromWinner = true;
  }
  (Array.isArray(winner.plans) ? winner.plans : [])
    .forEach(function(pn){ put(pn, true); });
  (Array.isArray(loser.plans) ? loser.plans : [])
    .forEach(function(pn){ put(pn, false); });
  var plans = [];
  order.forEach(function(id){
    var entry = byId[id], pn = entry.plan;
    if(deletedAfter(pn)) return;
    /* صفرية الخاسر بس (مش في الفائز) تفضل واقعة: حذف/
       زرع قديم ما يرجعش. اللي في الطرفين فائزة بختمها
       تفضل حتى لو صفر، فالتصفير المقصود يقاوم النسخ
       القديمة المسعّرة في أي دمج بعده */
    /* باقة صفرية شاهد حذفها بختمها نفسه (حذف وتسعير/زرع في
       نفس الميلي ثانية): deletedAfter بيخليها تعيش، فما
       تقعش هنا لمجرد إنها جاية من الخاسر في إعادة دمج مع
       طرف الحذف، وإلا فضلت في دمج واختفت في اللي بعده */
    var delStamp = Math.max(num(del[pn.id]),
      num(del["dur:" + syncPlanDurKey(pn)]));
    if(!entry.fromWinner && !entry.seenBoth &&
       !(num(pn.price) > 0) &&
       !(num(pn._pu) > num(winner._u)) &&
       !(delStamp > 0 && delStamp <= num(pn._pu))) return;
    plans.push(pn);
  });
  /* باقة جاهزة بصفر اتزرعت مستقلاً على جهازين بمعرّفين
     مختلفين: لو فيه باقة مسعّرة بنفس المدة، الصفر
     المكررة تتشال بدل ما تبان كأن السعر اتصفّر، ولو
     صفرين جاهزين بنفس الاسم والمدة واحدة بس تفضل */
  var standardName = { 1:"شهر", 3:"3 شهور", 6:"6 شهور", 12:"سنة" };
  plans = plans.filter(function(pn){
    /* مسعّرة مكررة أقدم من تصفير مقصود (باقة صفرية بختم
       _pu أحدث، نفس المدة والاسم الجاهز والمقاعد) تقع
       هي، وإلا السعر يرجع من الباب الخلفي بعد ما
       التصفير ثبت. الشرط بالختم بس، مش بنفس المعرّف في
       الطرفين: التصفير على جهاز وباقة مسعّرة مكررة
       بمعرّف مختلف على جهاز تاني كان بيتلغي. الباقة
       المزروعة بصفر ما عندهاش _pu فما بتكسبش مسعّرة */
    if(num(pn.price) > 0 && pn.durUnit !== "days" &&
       standardName[num(pn.durValue)] ===
         String(pn.name || "").trim() &&
       plans.some(function(other){
         return other !== pn && !(num(other.price) > 0) &&
           num(other._pu) > num(pn._pu) &&
           syncPlanDurKey(other) === syncPlanDurKey(pn) &&
           String(other.name || "").trim() ===
             String(pn.name || "").trim() &&
           num(other.seats) === num(pn.seats);
       })) return false;
    if(num(pn.price) > 0 || pn.durUnit === "days" ||
       standardName[num(pn.durValue)] !== String(pn.name || "").trim() ||
       num(pn.seats) > 0) return true;
    return !plans.some(function(other){
      return other !== pn &&
        syncPlanDurKey(other) === syncPlanDurKey(pn) &&
        ((num(other.price) > 0 &&
          !(num(pn._pu) > num(other._pu))) ||
         (String(other.name || "").trim() ===
            String(pn.name || "").trim() &&
          String(other.id) < String(pn.id)));
    });
  });
  plans.sort(function(x, y){
    var xm = x.durUnit === "days" ? 9999 : num(x.durValue);
    var ym = y.durUnit === "days" ? 9999 : num(y.durValue);
    if(xm !== ym) return xm - ym;
    var xi = String(x.id), yi = String(y.id);
    return xi < yi ? -1 : (xi > yi ? 1 : 0);
  });
  winner.plans = plans;
  if(Object.keys(del).length) winner.deletedPlans = del;
  else delete winner.deletedPlans;
  /* الزرع حصل في أي طرف يثبت، فالمحذوفة ما تتزرعش تاني */
  if(winner.standardPlansSeeded === true ||
     loser.standardPlansSeeded === true)
    winner.standardPlansSeeded = true;
  return winner;
}
/* دمج سجل حقل حقل بأختام _fu: كل حقل يكسبه ختمه الأحدث،
   فتعديلان متزامنان على حقول مختلفة يعيشوا الاتنين.
   سجل بلا _fu (نسخة قديمة) ختم كل حقوله هو _u بتاعه:
   حقول الطرف المتختم الأحدث منه تعيش، والباقي بسلوك
   الفائز القديم. ولا واحد متختم: الفائز كله زي ما كان.
   التعادل في الختم يتحسم من المحتوى نفسه فالدمج تبادلي.
   كلمة مرور العميل وباقات المنصة وقرار التجديد ليهم
   قواعد خاصة بره هنا وما بيتلمسوش */
function syncFuMap(r){
  return r && r._fu && typeof r._fu === "object" &&
    !Array.isArray(r._fu) ? r._fu : null;
}
function syncFieldEffStamp(r, k){
  var fu = syncFuMap(r);
  if(!fu) return num(r && r._u);
  if(typeof fu[k] === "number" && isFinite(fu[k])) return fu[k];
  return typeof fu._ === "number" && isFinite(fu._) ? fu._ : 0;
}
function syncFuDefault(r){
  var fu = syncFuMap(r);
  if(!fu) return num(r && r._u);
  return typeof fu._ === "number" && isFinite(fu._) ? fu._ : 0;
}
function syncMergePayLog(wEntry, lEntry, winner, loser){
  var wLog = Array.isArray(wEntry && wEntry.payLog)
    ? wEntry.payLog : [];
  var lLog = Array.isArray(lEntry && lEntry.payLog)
    ? lEntry.payLog : [];
  function payKey(p){
    if(p && typeof p === "object" && p.id != null &&
       String(p.id) !== "") return "id:" + String(p.id);
    return "h:" + syncHash(syncStable(p));
  }
  function sideMap(list){
    var map = Object.create(null);
    list.forEach(function(p){
      var key = payKey(p);
      if(!map[key]) map[key] = [];
      map[key].push(p);
    });
    return map;
  }
  var wMap = sideMap(wLog), lMap = sideMap(lLog);
  var keys = Object.create(null);
  Object.keys(wMap).forEach(function(k){ keys[k] = 1; });
  Object.keys(lMap).forEach(function(k){ keys[k] = 1; });
  var out = [], wOnly = false, lOnly = false;
  Object.keys(keys).sort().forEach(function(key){
    var ws = wMap[key] || [], ls = lMap[key] || [];
    if(ws.length > ls.length) wOnly = true;
    if(ls.length > ws.length) lOnly = true;
    var count = Math.max(ws.length, ls.length);
    for(var i = 0; i < count; i++){
      var wp = ws[Math.min(i, ws.length - 1)];
      var lp = ls[Math.min(i, ls.length - 1)];
      var pick = wp;
      if(!wp) pick = lp;
      else if(lp && syncStable(lp) !== syncStable(wp) &&
         (num(loser._u) > num(winner._u) ||
          (num(loser._u) === num(winner._u) &&
           syncStable(lp) > syncStable(wp))))
        pick = lp;
      if(pick && typeof pick === "object")
        out.push(syncClone(pick));
    }
  });
  out.sort(function(x, y){
    var xd = String(x.date || ""), yd = String(y.date || "");
    if(xd !== yd) return xd < yd ? -1 : 1;
    var xk = payKey(x), yk = payKey(y);
    return xk < yk ? -1 : (xk > yk ? 1 : 0);
  });
  function sum(list){
    return list.reduce(function(t, p){
      return t + Math.max(0, num(p && p.amount));
    }, 0);
  }
  return { log:out, sum:sum(out), wSum:sum(wLog),
    lSum:sum(lLog), concurrent:wOnly && lOnly };
}
function syncMergeHistory(winner, loser){
  /* نفس الفترة على جهازين ما تتكررش لمجرد إن مدفوعها اتغير:
     التطابق بالمعرّف، وبعده النوع+التاريخ+النهاية، وبعده نفس
     الموضع والنوع لو التاريخ اتعدل. دفعات الطرفين تتحد
     بمعرّف الدفعة (والمحتوى للقديم)، فدفعتان متزامنتان
     على نفس الفترة يعيشوا الاتنين بدل فترتين بسعرين.
     فترة زيادة حقيقية من طرف واحد تدخل بتاريخها زي ما كانت */
  var wHist = Array.isArray(winner.history) ? winner.history : [];
  var lHist = Array.isArray(loser.history) ? loser.history : [];
  var wStamp = syncFieldEffStamp(winner, "history");
  var lStamp = syncFieldEffStamp(loser, "history");
  var loserPrimary = lStamp > wStamp ||
    (lStamp === wStamp && num(loser._u) > num(winner._u));
  function histType(h){
    return String((h && h.type) || "").trim();
  }
  function histIdentity(h){
    if(!h || typeof h !== "object") return "x:" + syncStable(h);
    return histType(h) + "|" + String(h.date || "") + "|" +
      String(h.end || "");
  }
  var matchForWinner = {}, usedLoser = {};
  function tryMatch(pred){
    wHist.forEach(function(h, wi){
      if(matchForWinner[wi] !== undefined) return;
      for(var li = 0; li < lHist.length; li++){
        if(usedLoser[li]) continue;
        if(pred(h, lHist[li], wi, li)){
          matchForWinner[wi] = li; usedLoser[li] = true;
          break;
        }
      }
    });
  }
  tryMatch(function(w, l){
    return w && l && typeof w === "object" &&
      typeof l === "object" && w.id != null &&
      String(w.id) !== "" && String(w.id) === String(l.id);
  });
  tryMatch(function(w, l){
    return histIdentity(w) === histIdentity(l);
  });
  tryMatch(function(w, l, wi, li){
    return wi === li && histType(w) === histType(l) &&
      histType(w) !== "";
  });
  function mergeEntry(w, l){
    if(!w || typeof w !== "object" || Array.isArray(w))
      return syncClone(l);
    if(!l || typeof l !== "object" || Array.isArray(l))
      return syncClone(w);
    /* نسخة قديمة أكّدت نفس التجديد من جهازين: كل طرف عنده
       دفعة كاملة واحدة بنفس اليوم والمبلغ لكن بمعرّف عشوائي
       مختلف، فهي قبض واحد مش دفعتين. الدفعات الجزئية
       المختلفة أو الأقل من سعر الفترة تفضل زي ما هي */
    if(histType(w) === "تجديد" && histType(l) === "تجديد" &&
       Array.isArray(w.payLog) && Array.isArray(l.payLog) &&
       w.payLog.length === 1 && l.payLog.length === 1){
      var wp0 = w.payLog[0], lp0 = l.payLog[0];
      var fullAmount = Math.max(0, num(wp0 && wp0.amount));
      if(wp0 && lp0 && fullAmount > 0 &&
         String(wp0.date || "") === String(lp0.date || "") &&
         Math.abs(num(lp0.amount) - fullAmount) < 0.005 &&
         fullAmount + 0.005 >= Math.max(num(w.price), num(l.price)) &&
         Math.abs(num(w.paid) - fullAmount) < 0.005 &&
         Math.abs(num(l.paid) - fullAmount) < 0.005 &&
         String(wp0.id || "") !== String(lp0.id || "")){
        var legacyPayId = "renewal-legacy:" + histIdentity(w) +
          ":" + String(wp0.date || "") + ":" + fullAmount;
        w = syncClone(w); l = syncClone(l);
        w.payLog[0].id = legacyPayId;
        l.payLog[0].id = legacyPayId;
      }
    }
    var primary = loserPrimary ? l : w;
    var secondary = loserPrimary ? w : l;
    var out = syncClone(primary);
    Object.keys(secondary).forEach(function(k){
      if(!(k in out)) out[k] = syncClone(secondary[k]);
    });
    if(Array.isArray(w.payLog) || Array.isArray(l.payLog)){
      var mergedPay = syncMergePayLog(w, l, winner, loser);
      out.payLog = mergedPay.log;
      if(mergedPay.concurrent){
        var residual = Math.max(
          Math.max(0, num(w.paid) - mergedPay.wSum),
          Math.max(0, num(l.paid) - mergedPay.lSum));
        out.paid = Math.round(
          (mergedPay.sum + residual) * 100) / 100;
      } else {
        /* الطرف التاني ضاف دفعة على الفترة دي والأساسي
           جدّد/عدّل حتة تانية بعدها: الدفعة تعيش فوق
           مدفوع الأساسي غير المسجل، مش تضيع لأن ختم
           السجل كله أحدث عند الأساسي */
        var primaryLogSum = loserPrimary
          ? mergedPay.lSum : mergedPay.wSum;
        out.paid = mergedPay.sum > primaryLogSum + 0.005
          ? Math.round((mergedPay.sum + Math.max(0,
              num(primary.paid) - primaryLogSum)) * 100) / 100
          : Math.max(0, num(primary.paid));
      }
    }
    return out;
  }
  var out = wHist.map(function(h, wi){
    var li = matchForWinner[wi];
    return li === undefined ? syncClone(h)
      : mergeEntry(h, lHist[li]);
  });
  lHist.forEach(function(h, li){
    if(usedLoser[li]) return;
    var entry = syncClone(h);
    var date = String((h && h.date) || "");
    var at = 0;
    for(var i = 0; i < out.length; i++){
      if(String((out[i] && out[i].date) || "") <= date) at = i + 1;
    }
    out.splice(at, 0, entry);
  });
  return out;
}
function syncMergeRecordFields(c, winner, loser, force){
  var wFu = syncFuMap(winner), lFu = syncFuMap(loser);
  if(!wFu && !lFu) return syncClone(winner);
  var out = syncClone(winner);
  var keys = Object.create(null);
  [winner, loser].forEach(function(r){
    Object.keys(r).forEach(function(k){ keys[k] = 1; });
    var fu = syncFuMap(r);
    if(fu) Object.keys(fu).forEach(function(k){ keys[k] = 1; });
  });
  var fuDefault = Math.max(syncFuDefault(winner),
    syncFuDefault(loser));
  var fuOut = { _:fuDefault };
  Object.keys(keys).forEach(function(k){
    if(SYNC_FU_SKIP[k] || k === "history" || k === "_") return;
    var sw = syncFieldEffStamp(winner, k);
    var sl = syncFieldEffStamp(loser, k);
    if(Math.max(sw, sl) !== fuDefault)
      fuOut[k] = Math.max(sw, sl);
    var wHas = Object.prototype.hasOwnProperty.call(winner, k);
    var lHas = Object.prototype.hasOwnProperty.call(loser, k);
    var pickLoser;
    if(sl !== sw) pickLoser = sl > sw;
    else if(wHas !== lHas) pickLoser = !wHas;
    else if(!wHas) pickLoser = false;
    else pickLoser = syncStable(loser[k]) > syncStable(winner[k]);
    if(pickLoser){
      if(lHas) out[k] = syncClone(loser[k]);
      else delete out[k];
    } else if(!wHas) delete out[k];
  });
  if(Array.isArray(winner.history) || Array.isArray(loser.history)){
    out.history = syncMergeHistory(winner, loser);
    var histEff = Math.max(syncFieldEffStamp(winner, "history"),
      syncFieldEffStamp(loser, "history"));
    if(histEff !== fuDefault) fuOut.history = histEff;
    /* الدمج جمع مساهمة من الطرفين (دفعتان متزامنتان أو
       تجديد من جهاز ودفعة على الفترة القديمة من التاني):
       مدفوع الاشتراك يتحسب من مجموع فتراته ومدفوعها، وإلا
       ختم حقل paid كان بيخلي دفعة واحدة بس تعيش والباقي
       على العميل يفضل غلط. لو النتيجة هي سجل طرف واحد
       زي ما هو، مدفوعه المدمج بالختم يفضل من غير لعب */
    if(c === "subscriptions" &&
       String(out.status || "") !== "cancelled" &&
       syncStable(out.history) !==
         syncStable(winner.history || []) &&
       syncStable(out.history) !==
         syncStable(loser.history || [])){
      var periodTotal = 0, histPaidTotal = 0, hasPeriod = false;
      out.history.forEach(function(h){
        if(!h || typeof h !== "object") return;
        histPaidTotal += Math.max(0, num(h.paid));
        if(String(h.type || "").trim() !== "دفع"){
          hasPeriod = true;
          periodTotal += Math.max(0, num(h.price));
        }
      });
      if(hasPeriod && periodTotal > 0){
        var mergedPaid = Math.round((num(out.price) -
          periodTotal + histPaidTotal) * 100) / 100;
        if(mergedPaid >= 0){
          out.paid = mergedPaid;
          var paidEff = Math.max(
            syncFieldEffStamp(winner, "paid"),
            syncFieldEffStamp(loser, "paid"), histEff);
          /* المدفوع المشتق قيمة جديدة من الطرفين، ختمها
             لازم يعدّي ختمي الطرفين: بنفس الختم إعادة
             الدمج مع الطرف الأقدم كانت بتحسم التعادل
             نصياً («50» أكبر من «150») فترجّع المدفوع
             لورا وتضيّع دفعة رغم إن سجلها لسه موجود */
          if(paidEff >= fuDefault) fuOut.paid = paidEff + 1;
          else delete fuOut.paid;
        }
      }
    }
  }
  if(force) Object.keys(force).forEach(function(k){
    out[k] = syncClone(force[k]);
  });
  out._fu = fuOut;
  out._u = Math.max(num(winner._u), num(loser._u));
  out._by = num(loser._u) > num(winner._u) ? loser._by
    : num(winner._u) > num(loser._u) ? winner._by
    : (String(loser._by || "") > String(winner._by || "")
        ? loser._by : winner._by);
  if(out._by == null) delete out._by;
  return out;
}
/* أختام مستقبلية عبثية في أي طرف قبل الدمج: تتقص لدلوقتي
   + هامش قبل اختيار الفائز، وإلا نسخة قديمة بختم من سنة
   9999 تكسب تعديلاً حقيقياً أحدث منها مرة وتتخزن كده */
/* خريطة عميل مكرر اندمج: المعرّف الخاسر -> الحارس بختم.
   إعادة توجيه المراجع (اشتراك/بيع/سجل قرار) من غير خريطة
   كانت بتضيع عند إعادة الدمج مع نسخة الجهاز التاني
   القديمة: customerId يرجع للمعرّف المحذوف بالحسم النصي
   والاشتراك يقع تحت شاهد الحذف. الخريطة بتتدمج بالأحدث
   ختماً وتتطبق على كل المراجع في آخر كل دمج، من غير ما
   تلمس أختام السجلات نفسها فقرارات التجديد ما تتقلبش */
function syncCleanCustAlias(map){
  var out = Object.create(null);
  if(!map || typeof map !== "object" || Array.isArray(map))
    return out;
  Object.keys(map).forEach(function(id){
    var e = map[id];
    if(!e || typeof e !== "object" || Array.isArray(e)) return;
    var to = typeof e.to === "string" ? e.to.slice(0, 100) : "";
    var from = String(id).slice(0, 100);
    if(!from || !to || to === from) return;
    var u = num(e.u);
    if(!isFinite(u) || u < 0) u = 0;
    var cur = out[from];
    if(!cur || u > cur.u || (u === cur.u && to < cur.to))
      out[from] = { to:to, u:u };
  });
  var ids = Object.keys(out);
  if(ids.length > 5000){
    ids.sort(function(x, y){ return out[x].u - out[y].u; });
    ids.slice(0, ids.length - 5000).forEach(function(id){
      delete out[id];
    });
  }
  return out;
}
function syncMergeCustAlias(a, b){
  var out = syncCleanCustAlias(a);
  var other = syncCleanCustAlias(b);
  Object.keys(other).forEach(function(id){
    var cur = out[id], e = other[id];
    if(!cur || e.u > cur.u || (e.u === cur.u && e.to < cur.to))
      out[id] = e;
  });
  return syncCleanCustAlias(out);
}
function syncApplyCustAlias(payload, alias){
  if(!alias || !Object.keys(alias).length) return;
  /* دايرة alias: نفس العميل المكرر اندمج باتجاهين على
     جهازين (الحارس اتقلب بتعديل أحدث على الجهاز التاني)،
     فبقى فيه cA->cB وcB->cA معاً. الرجوع لنقطة البداية
     كان بيخلي المرجع على المعرّف المحذوف فيقع الاشتراك
     تحت شاهد حذفه ويضيع. الحسم: عضو الدايرة الحي في
     الدمج ده (الأحدث ختماً زي حارس الدمج نفسه)، ولو مفيش
     حي فصاحب أحدث شاهد حذف، فإحياء المحذوف يتحاسب على
     أحدث حذف مش أقدمه */
  var liveCust = Object.create(null);
  (payload.customers || []).forEach(function(c){
    if(c && c.id != null) liveCust[c.id] = c;
  });
  var custTomb = (payload._meta && payload._meta.tomb &&
    payload._meta.tomb.customers) || {};
  function resolve(id){
    var path = [], seen = Object.create(null), cur = id;
    while(alias[cur] && !seen[cur]){
      seen[cur] = true;
      path.push(cur);
      cur = alias[cur].to;
    }
    if(!alias[cur]) return cur;
    var cycle = path.slice(path.indexOf(cur));
    var live = cycle.filter(function(x){ return liveCust[x]; });
    if(live.length){
      live.sort(function(x, y){
        if(num(liveCust[y]._u) !== num(liveCust[x]._u))
          return num(liveCust[y]._u) - num(liveCust[x]._u);
        return x < y ? -1 : (x > y ? 1 : 0);
      });
      return live[0];
    }
    cycle.sort(function(x, y){
      if(num(custTomb[y]) !== num(custTomb[x]))
        return num(custTomb[y]) - num(custTomb[x]);
      return x < y ? -1 : (x > y ? 1 : 0);
    });
    return cycle[0];
  }
  ["subscriptions", "sales", "renewalLog", "pwNoticeLog",
   "orphanRenewals", "templates"].forEach(function(coll){
    (payload[coll] || []).forEach(function(r){
      if(r && r.customerId && alias[r.customerId])
        r.customerId = resolve(r.customerId);
    });
  });
}
function syncCapPayloadStamps(payload){
  if(!payload || typeof payload !== "object") return;
  var limit = syncNowMs() + 5 * 60 * 1000;
  function capV(v){
    var n = num(v);
    if(!isFinite(n) || !(n > 0)) return 0;
    if(n > limit + 24 * 60 * 60 * 1000) return 0;
    return Math.min(n, limit);
  }
  /* شاهد الحذف ما يتصفرش أبداً (تصفيره يرجّع المحذوف):
     يتقص للسقف بس، زي cappedTombStamp في app1 */
  function capTomb(v){
    var n = num(v);
    if(!isFinite(n) || !(n > 0)) return 0;
    return Math.min(n, limit);
  }
  function capRec(r){
    if(!r || typeof r !== "object") return;
    if(r._u != null) r._u = capV(r._u);
    if(r._by != null) r._by = String(r._by).slice(0, 80);
    if(r.portalPasswordU != null)
      r.portalPasswordU = capV(r.portalPasswordU);
    /* ختم قرار/طلب مستقبلي (ساعة عميل متقدمة) ما يتقصش كان
       بيخلي تعديلاً مشروعاً بعد التجديد يخسر الدمج نهائياً */
    if(r.decidedAt != null) r.decidedAt = capV(r.decidedAt);
    if(r.requestedAt != null) r.requestedAt = capV(r.requestedAt);
    if(r._fu && typeof r._fu === "object" && !Array.isArray(r._fu))
      Object.keys(r._fu).forEach(function(k){
        r._fu[k] = capV(r._fu[k]);
      });
    if(Array.isArray(r.plans)) r.plans.forEach(function(pl){
      if(pl && pl._pu != null) pl._pu = capV(pl._pu);
    });
    if(r.deletedPlans && typeof r.deletedPlans === "object" &&
       !Array.isArray(r.deletedPlans))
      Object.keys(r.deletedPlans).forEach(function(k){
        r.deletedPlans[k] = capTomb(r.deletedPlans[k]);
      });
  }
  SYNC_COLLECTIONS.concat(["renewalLog", "pwNoticeLog",
    "orphanRenewals", "templates"]).forEach(function(c){
    if(Array.isArray(payload[c])) payload[c].forEach(capRec);
  });
  var meta = payload._meta;
  if(meta && typeof meta === "object"){
    if(meta.settingsU != null) meta.settingsU = capV(meta.settingsU);
    if(meta.settingsFU && typeof meta.settingsFU === "object" &&
       !Array.isArray(meta.settingsFU))
      Object.keys(meta.settingsFU).forEach(function(k){
        meta.settingsFU[k] = capV(meta.settingsFU[k]);
      });
    if(meta.custAlias && typeof meta.custAlias === "object" &&
       !Array.isArray(meta.custAlias))
      Object.keys(meta.custAlias).forEach(function(id){
        var e = meta.custAlias[id];
        if(e && typeof e === "object" && !Array.isArray(e) &&
           e.u != null) e.u = capV(e.u);
      });
    if(meta.tomb && typeof meta.tomb === "object")
      Object.keys(meta.tomb).forEach(function(c){
        var inner = meta.tomb[c];
        if(!inner || typeof inner !== "object" ||
           Array.isArray(inner)) return;
        Object.keys(inner).forEach(function(id){
          inner[id] = capTomb(inner[id]);
        });
      });
  }
}
function syncMergePayloads(a, b){
  a = a || {}; b = b || {};
  syncCapPayloadStamps(a);
  syncCapPayloadStamps(b);
  var out = { v:1, _meta:{ tomb:{}, settingsU:0,
    custAlias:syncMergeCustAlias(
      a._meta && a._meta.custAlias,
      b._meta && b._meta.custAlias) } };
  /* أحدث موافقة تجديد منفذة لكل اشتراك (newEnd بتاعها):
     جهاز وافق وجدّد، وجهاز تاني أوفلاين رفض وعدّل الاشتراك
     تعديلاً جانبياً بختم أحدث — قرار الموافقة بيكسب في سجله
     تحت، فلازم نسخة الاشتراك المنتهية بـnewEnd القرار تكسب
     النسخة اللي قبل التجديد، وإلا المعروض موافقة والاشتراك
     رجع قبل التجديد. التعديل المشروع بعد التجديد مبني على
     النسخة المجددة أصلاً (نهايته هي newEnd أو تاريخه فيه
     فترة منتهية بيها أو نهايته أبعد منها)، فده بيتحسم
     بالختم العادي وما يتكسرش */
  var approvedRenewalEnd = Object.create(null);
  [a.renewalLog, b.renewalLog].forEach(function(list){
    if(!Array.isArray(list)) return;
    list.forEach(function(r){
      if(!r || typeof r !== "object" || r.status !== "approved" ||
         !r.sid || !/^\d{4}-\d{2}-\d{2}$/.test(String(r.newEnd || "")))
        return;
      var at = Math.max(num(r.decidedAt), num(r._u));
      var cur = approvedRenewalEnd[r.sid];
      if(!cur || at > cur.at ||
         (at === cur.at && String(r.newEnd) > cur.newEnd))
        approvedRenewalEnd[r.sid] =
          { newEnd:String(r.newEnd), at:at };
    });
  });
  var tombA = (a._meta && a._meta.tomb) || {},
      tombB = (b._meta && b._meta.tomb) || {};
  /* نسخ العملاء/المبيعات قبل فلتر شواهد الحذف: اشتراك
     أحدث من حذف عميله يرجّع العميل ببياناته بدل ما
     الاشتراك يقع صامتاً تحت */
  var preTombRecords = { customers:Object.create(null),
    sales:Object.create(null) };
  SYNC_COLLECTIONS.forEach(function(c){
    var tomb = Object.create(null);
    [tombA[c], tombB[c]].forEach(function(t){
      if(!t || typeof t !== "object" || Array.isArray(t)) return;
      Object.keys(t).forEach(function(id){
        tomb[id] = Math.max(num(tomb[id]), num(t[id]));
      });
    });
    out._meta.tomb[c] = tomb;
    var byId = Object.create(null);
    /* مجموعة بنوع غلط من عميل قديم/تالف تتجاهل بدل ما توقّع
       كل دورة مزامنة بنفس الخطأ. ومعرّف مكرر/ناقص جوه نفس
       الطرف بيتصلح ثابت من محتواه زي normalizeState، بدل ما
       الدمج يطوي سجلين في واحد أو يرمي الناقص قبل التطبيع */
    [a[c], b[c]].forEach(function(list){
      if(!Array.isArray(list)) return;
      /* إصلاح المعرّف المكرر لازم يبقى من المحتوى بس، مش من
         ترتيب القائمة: نفس السجلين بترتيب معكوس على جهازين
         كانوا بياخدوا معرّفات مختلفة والدمج يطلّع 3 من 2.
         اللي يحتفظ بالمعرّف الأصلي هو صاحب أصغر نص ثابت في
         مجموعة التكرار، والباقي معرّفه من بصمة محتواه */
      var rawIds = Object.create(null),
        dupGroups = Object.create(null), keepers = [],
        droppedDup = typeof Set !== "undefined" ? new Set() : [];
      list.forEach(function(r0){
        if(!r0 || typeof r0 !== "object" || Array.isArray(r0)) return;
        var rawId0 = r0.id == null ? "" : String(r0.id);
        if(!rawId0) return;
        rawIds[rawId0] = true;
        (dupGroups[rawId0] = dupGroups[rawId0] || []).push(r0);
      });
      Object.keys(dupGroups).forEach(function(rawId0){
        var group = dupGroups[rawId0];
        if(group.length < 2){ keepers.push(group[0]); return; }
        /* سجل تجديد مكرر جوه نفس الطرف (موافقة ورفض لنفس
           الطلب): الموافقة اتنفذت فعلاً فتكسب لوحدها،
           والباقي ما يتعادش تسميته dup- ويعيش كسجل تاريخ
           متناقض — نفس قاعدة الدمج بين جهازين تحت */
        if(c === "renewalLog"){
          var approved = group.filter(function(r0){
            return r0.status === "approved";
          });
          if(approved.length &&
             approved.length < group.length){
            var best = approved[0];
            approved.forEach(function(r0){
              var at = Math.max(num(r0.decidedAt), num(r0._u)),
                bestAt = Math.max(num(best.decidedAt),
                  num(best._u));
              if(at > bestAt || (at === bestAt &&
                 syncStable(r0) > syncStable(best))) best = r0;
            });
            keepers.push(best);
            group.forEach(function(r0){
              if(r0 === best) return;
              if(droppedDup.add) droppedDup.add(r0);
              else droppedDup.push(r0);
            });
            return;
          }
        }
        var keeper = group[0], keeperText = syncStable(group[0]);
        for(var gi = 1; gi < group.length; gi++){
          var text = syncStable(group[gi]);
          if(text < keeperText){ keeper = group[gi]; keeperText = text; }
        }
        keepers.push(keeper);
      });
      var keeperSet = typeof Set !== "undefined" ? new Set(keepers) : null;
      var seenIds = Object.create(null),
        baseCounts = Object.create(null);
      list.forEach(function(r0){
        if(!r0 || typeof r0 !== "object" || Array.isArray(r0)) return;
        if(droppedDup.has ? droppedDup.has(r0)
                           : droppedDup.indexOf(r0) >= 0) return;
        var r = r0, rawId = r.id == null ? "" : String(r.id);
        if(!rawId || !(keeperSet ? keeperSet.has(r0)
                                 : keepers.indexOf(r0) >= 0)){
          r = syncClone(r0);
          var base = "dup-" + syncHash(syncStable(r0));
          var occ = baseCounts[base] || 0;
          baseCounts[base] = occ + 1;
          var cand = occ ? base + "-" + (occ + 1) : base, n = occ + 2;
          while(seenIds[cand] || rawIds[cand])
            cand = base + "-" + (n++);
          r.id = cand;
        }
        seenIds[String(r.id)] = true;
        var cur = byId[r.id];
        /* النسخ للسجلات اللي هتعيش في النتيجة بس، مش لكل
           نسخة خاسرة في الدمج. العملاء والمنصات بيتنسخوا
           بدري عشان حفظ كلمة مرور المتابعة ودمج الباقات
           بيعدّلوا على الفائز */
        if(!cur){
          byId[r.id] = (c === "customers" || c === "platforms")
            ? syncClone(r) : r;
          return;
        }
        var ru = num(r._u), cu = num(cur._u);
        /* تساوي الوقت والجهاز ومحتوى مختلف: اختيار ثابت من المحتوى
           نفسه زي الإعدادات، عشان الدمج من أي اتجاه يطلع نفس
           النتيجة وما يتبادلوش كل دورة. النسختين المتطابقتين
           (الحالة الشائعة) بتتعرف بمقارنة JSON السريعة بدل
           بناء النص الثابت للاتنين */
        var wins = ru > cu || (ru === cu &&
            (String(r._by || "") > String(cur._by || "") ||
             (String(r._by || "") === String(cur._by || "") &&
              syncJsonDiffers(r, cur) &&
              syncStable(r) > syncStable(cur))));
        /* قرار تجديد نفس الطلب من جهازين: الموافقة هي اللي
           اتنفذت فعلاً (الاشتراك اتجدد) فتكسب الرفض مهما
           كان ختمه أحدث، وإلا المعروض عند أحمد والعميل
           يبقى عكس التنفيذ */
        if(c === "renewalLog" && r.status !== cur.status &&
           (r.status === "approved" || cur.status === "approved"))
          wins = r.status === "approved";
        var forceRenewal = null;
        if(c === "subscriptions" && approvedRenewalEnd[r.id]){
          var decisionEnd = approvedRenewalEnd[r.id].newEnd;
          var rRenewed = String(r.end || "") === decisionEnd,
            curRenewed = String(cur.end || "") === decisionEnd;
          if(rRenewed !== curRenewed){
            var other = rRenewed ? cur : r;
            var renewed = rRenewed ? r : cur;
            /* فترات التجديد القديمة ما فيهاش end، فتقصير
               النهاية بعد التجديد كان بيتفهم نسخة قبل
               التجديد ويرجع لنهايته. النسخة المعدّلة بعد
               التجديد فتراتها على الأقل قد المجددة (اللي
               قبل التجديد ناقصها فترة التجديد) وختمها أحدث
               من وقت القرار، فتتحسم بالختم العادي */
            var otherAfterRenewal =
              String(other.end || "") > decisionEnd ||
              (Array.isArray(other.history) &&
               other.history.some(function(h){
                 return h && String(h.end || "") === decisionEnd;
               })) ||
              (Array.isArray(other.history) &&
               Array.isArray(renewed.history) &&
               other.history.length >= renewed.history.length &&
               num(other._u) > approvedRenewalEnd[r.id].at);
            if(!otherAfterRenewal){
              wins = rRenewed;
              /* دمج الحقول ما يرجّعش نهاية/حالة ما قبل
                 التجديد بختم حقل أحدث من نسخة ما شافتش
                 القرار: النهاية والحالة من المجددة */
              forceRenewal = { end:renewed.end,
                status:renewed.status };
            }
          }
        }
        var winnerRec = wins ? r : cur;
        var loserRec = wins ? cur : r;
        if(syncFuCollection(c) &&
           (syncFuMap(winnerRec) || syncFuMap(loserRec))){
          byId[r.id] = syncMergeRecordFields(c, winnerRec,
            loserRec, forceRenewal);
          if(c === "customers")
            syncKeepPortalPassword(byId[r.id], loserRec);
          if(c === "platforms")
            syncMergePlatformPlans(byId[r.id], loserRec);
        } else if(wins){
          byId[r.id] = (c === "customers" || c === "platforms")
            ? syncClone(r) : r;
          /* سجل عميل أحدث جاي من نسخة قديمة بكود قديم أو من غير
             كلمة مرور ما يرجّعش تغيير كلمة مرور: لو الفائز كلمة
             مروره مش صالحة، تتاخد من الخسران (أو كوده المرحّل).
             وكلمة مرور صالحة مختلفة في الفائز (تغيير مقصود)
             تكسب زي ما هي */
          if(c === "customers")
            syncKeepPortalPassword(byId[r.id], cur);
          /* منصة فائزة بباقات صفر/ناقصة ما تمسحش أسعار
             الخاسرة: الباقات بتندمج باقة باقة */
          if(c === "platforms")
            syncMergePlatformPlans(byId[r.id], cur);
        } else if(c === "customers"){
          syncKeepPortalPassword(cur, r);
        } else if(c === "platforms"){
          syncMergePlatformPlans(cur, r);
        }
      });
    });
    if(preTombRecords[c]) Object.keys(byId).forEach(function(id){
      preTombRecords[c][id] = syncClone(byId[id]);
    });
    out[c] = Object.keys(byId).filter(function(id){
      return !tomb[id] || num(byId[id]._u) > num(tomb[id]);
    }).map(function(id){
      return (c === "customers" || c === "platforms")
        ? byId[id] : syncClone(byId[id]);
    });
    /* ترتيب ثابت عشان المقارنة والبصمات تبقى مستقرة */
    out[c].sort(function(x, y){
      var xi = String(x.id), yi = String(y.id);
      return xi < yi ? -1 : (xi > yi ? 1 : 0);
    });
  });
  /* منصتين بنفس الاسم بمعرّفين مختلفين (بذرة من نسختين):
     المسعّرة في واحدة تتنقل للتانية اللي بصفر، فاللي
     يفتح أي واحدة يلاقي أسعاره مش «إعادة تعيين» */
  /* مراجع لمعرّف عميل مكرر اندمج قبل كده تتنقل للحارس
     قبل منطق إحياء المحذوف، وإلا اشتراكه يقع تحت شاهد
     حذف المكرر أو يرجّع العميل المكرر نفسه */
  syncApplyCustAlias(out, out._meta.custAlias);
  if(typeof carryPricedPlansAcrossDuplicates === "function")
    carryPricedPlansAcrossDuplicates(out.platforms);
  /* علاقات بين المجموعات: عميل اتحذف بشاهد واشتراكه
     اتضاف/اتأكد تجديده على جهاز تاني بختم أحدث من
     الحذف — الاشتراك كان بيقع صامتاً وما يرجعش حتى لو
     العميل رجع. دلوقتي العميل يرجع ببياناته اللي في
     الدمج (أو مبدئي من سجل التجديد اليتيم) بختم يعدّي
     شاهد الحذف، فيبان لأحمد بالاشتراك ويحذفه تاني لو
     عايز فيقع الاشتراك معاه. اشتراك أقدم من الحذف
     يقع مع عميله زي ما كان (حذف مقصود شامل). وسجل
     دفعات بيع أحدث من حذف بيعه يرجّع البيع بنفس
     المنطق لو نسخته موجودة في الدمج */
  var mergedCustIds = Object.create(null);
  (out.customers || []).forEach(function(c){
    mergedCustIds[c.id] = true;
  });
  var custTomb = (out._meta.tomb && out._meta.tomb.customers) || {};
  var restoredCust = Object.create(null);
  out.subscriptions = (out.subscriptions || []).filter(function(s){
    if(!s.customerId || mergedCustIds[s.customerId] ||
       !custTomb[s.customerId]) return true;
    if(!(num(s._u) > num(custTomb[s.customerId]))) return false;
    if(!restoredCust[s.customerId]){
      var cust = preTombRecords.customers[s.customerId];
      if(!cust){
        var orphan = (out.orphanRenewals || []).filter(function(o){
          return o && o.customerId === s.customerId;
        })[0];
        cust = { id:s.customerId,
          name:(orphan && (orphan.name || orphan.customerName)) ||
            s.customerName || "عميل",
          phone:(orphan && orphan.phone) || "",
          portalPassword:(orphan &&
            (orphan.password || orphan.portalPassword)) || "",
          notes:"" };
      }
      cust = syncClone(cust);
      cust._u = Math.max(num(s._u),
        num(custTomb[s.customerId]) + 1);
      restoredCust[s.customerId] = cust;
      out.customers.push(cust);
      mergedCustIds[s.customerId] = true;
    } else if(num(s._u) > num(restoredCust[s.customerId]._u)){
      restoredCust[s.customerId]._u = num(s._u);
    }
    return true;
  });
  out.customers.sort(function(x, y){
    var xi = String(x.id), yi = String(y.id);
    return xi < yi ? -1 : (xi > yi ? 1 : 0);
  });
  /* حساب رئيسي اتحذف بشاهد واشتراك اتربط بيه على جهاز
     تاني قبل ما يعرف: حذف الحساب من الواجهة بيفك الربط،
     فالدمج يفكه زيها بدل ما يفضل accountId معلّق على
     حساب مش موجود (الاشتراك يبان بلا اسم وتجديده ما
     يفحصش مقاعد). بالشاهد بس، عشان حساب لسه ما وصلش
     بالمزامنة ما يتفكش ربطه. ختم الحقل يعدّي الشاهد
     وختم الربط الحالي فنسخة قديمة ما ترجّعش الربط */
  var mergedAccountIds = Object.create(null);
  (out.accounts || []).forEach(function(acc){
    mergedAccountIds[acc.id] = true;
  });
  var accountTomb =
    (out._meta.tomb && out._meta.tomb.accounts) || {};
  (out.subscriptions || []).forEach(function(s){
    if(!s.accountId || mergedAccountIds[s.accountId] ||
       !accountTomb[s.accountId]) return;
    var unlinkStamp = Math.max(num(accountTomb[s.accountId]),
      syncFieldEffStamp(s, "accountId")) + 1;
    s.accountId = null;
    if(!syncFuMap(s)) s._fu = { _:syncFuDefault(s) };
    if(unlinkStamp >= num(s._fu._)) s._fu.accountId = unlinkStamp;
    else delete s._fu.accountId;
  });
  var mergedSaleIds = Object.create(null);
  (out.sales || []).forEach(function(s){ mergedSaleIds[s.id] = true; });
  var saleTomb = (out._meta.tomb && out._meta.tomb.sales) || {};
  out.salePayLog = (out.salePayLog || []).filter(function(l){
    if(!l.saleId || mergedSaleIds[l.saleId] ||
       !saleTomb[l.saleId]) return true;
    if(!(num(l._u) > num(saleTomb[l.saleId]))) return false;
    var sale = preTombRecords.sales[l.saleId];
    if(!sale) return false;
    sale = syncClone(sale);
    sale._u = Math.max(num(l._u), num(saleTomb[l.saleId]) + 1);
    out.sales.push(sale);
    mergedSaleIds[l.saleId] = true;
    return true;
  });
  /* دفعتان متزامنتان على نفس البيع اليدوي: سجل الدفعات
     بيجمع الاتنين بمعرّفاتهم، لكن حقل paid كان بيكسبه ختم
     واحد فدفعة تضيع ويتقص سجلها في التطبيع. لو كل طرف
     عنده دفعة مش عند التاني، المدفوع = مجموع السجل
     الباقي + الجزء غير المسجل الأكبر من الطرفين (مدفوع
     وقت إنشاء البيع)، بسقف مبلغ البيع لغير الملغي */
  (function(){
    function saleSide(payload){
      var sales = Object.create(null),
        logs = Object.create(null), sums = Object.create(null);
      (Array.isArray(payload.sales) ? payload.sales : [])
        .forEach(function(s){
          if(s && s.id != null) sales[String(s.id)] = s;
        });
      (Array.isArray(payload.salePayLog)
        ? payload.salePayLog : []).forEach(function(l){
          if(!l || l.saleId == null) return;
          var sid = String(l.saleId);
          if(!logs[sid]) logs[sid] = Object.create(null);
          if(l.id != null && String(l.id) !== "")
            logs[sid][String(l.id)] = true;
          sums[sid] = (sums[sid] || 0) +
            Math.max(0, num(l.amount));
        });
      return { sales:sales, logs:logs, sums:sums };
    }
    var sideA = saleSide(a), sideB = saleSide(b);
    var mergedLogSums = Object.create(null);
    (out.salePayLog || []).forEach(function(l){
      if(!l || l.saleId == null) return;
      var sid = String(l.saleId);
      mergedLogSums[sid] = (mergedLogSums[sid] || 0) +
        Math.max(0, num(l.amount));
    });
    (out.sales || []).forEach(function(sale){
      var sid = String(sale.id);
      var logsA = sideA.logs[sid] || {},
        logsB = sideB.logs[sid] || {};
      var aOnly = Object.keys(logsA).some(function(id){
        return !logsB[id]; });
      var bOnly = Object.keys(logsB).some(function(id){
        return !logsA[id]; });
      if(!aOnly || !bOnly) return;
      var residual = Math.max(
        sideA.sales[sid] ? Math.max(0,
          num(sideA.sales[sid].paid) - (sideA.sums[sid] || 0)) : 0,
        sideB.sales[sid] ? Math.max(0,
          num(sideB.sales[sid].paid) - (sideB.sums[sid] || 0)) : 0);
      var mergedPaid = Math.round(
        ((mergedLogSums[sid] || 0) + residual) * 100) / 100;
      if(String(sale.status || "") !== "cancelled")
        mergedPaid = Math.min(num(sale.amount), mergedPaid);
      if(mergedPaid > num(sale.paid)){
        sale.paid = mergedPaid;
        /* المدفوع المشتق قيمة جديدة من الطرفين، ختمها
           يعدّي ختمي الطرفين زي مدفوع الاشتراك: من غير
           ختم إعادة الدمج مع الطرف الأقدم كانت بتحسم
           تعادل paid نصياً («50» أكبر من «150») فترجّع
           المدفوع لورا رغم إن سجل الدفعات فيه الكل */
        var paidStamp = Math.max(
          sideA.sales[sid]
            ? syncFieldEffStamp(sideA.sales[sid], "paid") : 0,
          sideB.sales[sid]
            ? syncFieldEffStamp(sideB.sales[sid], "paid") : 0,
          num(sale._u));
        if(!syncFuMap(sale)) sale._fu = { _:syncFuDefault(sale) };
        if(paidStamp >= num(sale._fu._))
          sale._fu.paid = paidStamp + 1;
        else delete sale._fu.paid;
      }
    });
  })();
  /* نفس العميل اتعمل على جهازين بمعرّفين (نفس الرقم
     المطبّع ونفس كلمة المرور): كان بيبقى اتنين والنشر
     يتخطى الاتنين فما يعرفش يدخل. يندمجوا لحارس حتمي
     واحد (الأحدث ختماً، والتعادل بأصغر معرّف) بدمج
     حقول، واشتراكات/مبيعات/سجلات التاني تتنقل له،
     وشاهد حذف للمعرّف التاني يمنع رجوعه من نسخة قديمة */
  var dedupeCc = "20";
  var ccA = a.settings && String(a.settings.countryCode || "");
  var ccB = b.settings && String(b.settings.countryCode || "");
  var ccValid = function(cc){
    return /^\d{1,4}$/.test(cc || "") && cc.charAt(0) !== "0";
  };
  if(ccValid(ccA) && ccValid(ccB) && ccA !== ccB){
    var dedupeAu = num(a._meta && a._meta.settingsU);
    var dedupeBu = num(b._meta && b._meta.settingsU);
    dedupeCc = dedupeAu !== dedupeBu
      ? (dedupeBu > dedupeAu ? ccB : ccA)
      : (ccA < ccB ? ccA : ccB);
  } else if(ccValid(ccA)) dedupeCc = ccA;
  else if(ccValid(ccB)) dedupeCc = ccB;
  function dedupePhoneKey(raw){
    /* نفس تطبيع النشر والدخول: أرقام عربية وفارسية وعريضة
       وصفر محلي بعد كود الدولة (+20 010…)، وإلا نفس العميل
       على جهازين ما يندمجش ويتحبس بره البوابة */
    var d = typeof phoneDigitsOnly === "function"
      ? phoneDigitsOnly(raw)
      : String(raw == null ? "" : raw).replace(/\D/g, "");
    if(d.indexOf("00") === 0) d = d.slice(2);
    if(typeof stripTrunkZero === "function")
      d = stripTrunkZero(d);
    if(d.charAt(0) === "0") d = dedupeCc + d.slice(1);
    else if(d && d.indexOf(dedupeCc) !== 0 && d.length <= 10)
      d = dedupeCc + d;
    return d;
  }
  var custGroups = Object.create(null);
  (out.customers || []).forEach(function(c){
    var phone = dedupePhoneKey(c.phone);
    var pw = typeof c.portalPassword === "string"
      ? c.portalPassword.trim() : "";
    if(phone.length < 8 || !syncPortalPasswordValid(pw)) return;
    var key = phone + "|" + pw;
    (custGroups[key] = custGroups[key] || []).push(c);
  });
  Object.keys(custGroups).forEach(function(key){
    var group = custGroups[key];
    if(group.length < 2) return;
    group.sort(function(x, y){
      if(num(y._u) !== num(x._u)) return num(y._u) - num(x._u);
      var xi = String(x.id), yi = String(y.id);
      return xi < yi ? -1 : (xi > yi ? 1 : 0);
    });
    var keeper = group[0];
    for(var gi = 1; gi < group.length; gi++){
      var loserCust = group[gi];
      var mergedCust = syncMergeRecordFields("customers",
        keeper, loserCust, null);
      syncKeepPortalPassword(mergedCust, loserCust);
      mergedCust.id = keeper.id;
      mergedCust._u = Math.max(num(keeper._u),
        num(loserCust._u));
      Object.keys(keeper).forEach(function(k){
        delete keeper[k];
      });
      Object.keys(mergedCust).forEach(function(k){
        keeper[k] = mergedCust[k];
      });
      ["subscriptions", "sales", "renewalLog", "pwNoticeLog",
       "orphanRenewals", "templates"].forEach(function(coll){
        (out[coll] || []).forEach(function(r){
          if(r && r.customerId === loserCust.id)
            r.customerId = keeper.id;
        });
      });
      /* التوجيه يتوثق في خريطة alias بختم يعدّي الطرفين،
         فإعادة الدمج مع نسخة قديمة شايلة المعرّف الخاسر
         تنقله للحارس تاني بدل ما يرجع ويقع تحت الشاهد */
      var aliasU = Math.max(num(keeper._u),
        num(loserCust._u)) + 1;
      var prevAlias = out._meta.custAlias[loserCust.id];
      if(!prevAlias || aliasU > prevAlias.u ||
         (aliasU === prevAlias.u && keeper.id < prevAlias.to))
        out._meta.custAlias[loserCust.id] =
          { to:keeper.id, u:aliasU };
      if(!out._meta.tomb.customers)
        out._meta.tomb.customers = Object.create(null);
      out._meta.tomb.customers[loserCust.id] = Math.max(
        num(out._meta.tomb.customers[loserCust.id]),
        num(loserCust._u) + 1, num(keeper._u));
      out.customers = out.customers.filter(function(c){
        return c.id !== loserCust.id;
      });
    }
  });
  /* تغيير باسورد وصل على معرّف مكرر اندمج قبل كده: سجله
     بيقع تحت شاهد الدمج فما يوصلش للحارس، والعميل يلاقي
     باسورده الجديدة مش شغالة والقديمة هي اللي عايشة.
     أحدث باسورد بختمها (portalPasswordU) من أي معرّف
     alias بيروح للحارس الحي، بنفس قاعدة حفظ الباسورد */
  (function(){
    var aliasMap = out._meta.custAlias || {};
    if(!Object.keys(aliasMap).length) return;
    var liveById = Object.create(null);
    (out.customers || []).forEach(function(c){ liveById[c.id] = c; });
    Object.keys(aliasMap).forEach(function(fromId){
      var loserRec = preTombRecords.customers[fromId];
      if(!loserRec || liveById[fromId]) return;
      var seen = Object.create(null), cur = fromId, path = [];
      while(aliasMap[cur] && !seen[cur]){
        seen[cur] = true;
        path.push(cur);
        cur = aliasMap[cur].to;
      }
      var keeper = liveById[cur];
      if(!keeper && aliasMap[cur])
        keeper = path.filter(function(x){
          return liveById[x]; }).map(function(x){
          return liveById[x]; })[0];
      if(keeper && keeper.id !== fromId)
        syncKeepPortalPassword(keeper, loserRec);
    });
  })();
  var au = num(a._meta && a._meta.settingsU),
      bu = num(b._meta && b._meta.settingsU);
  /* إعدادات تالفة النوع (نص/رقم/بوليان من نسخة قديمة أو
     استيراد) ما توقّعش الدمج: الطرف التالف يبقى فاضي
     والسليم من الناحية التانية يكمل */
  var settingsA = syncPlainObject(a.settings),
      settingsB = syncPlainObject(b.settings);
  /* دمج الإعدادات مفتاح مفتاح بأختام settingsFU: تعديل
     عملة على جهاز ومحفظة على تاني يعيشوا الاتنين. طرف
     قديم بلا أختام مفاتيح ختم كل مفاتيحه هو settingsU
     بتاعه (سلوك الفائز القديم)، ومفتاح غائب/فاضي من
     جهاز قديم ما يمسحش قيمة الطرف التاني، والخانة
     الفاضية قصداً في طرق الدفع تفضل فاضية. تعادل ختم
     المتابعة: الإيقاف يكسب، وباقي التعادل من المحتوى
     فالدمج تبادلي */
  var fuA = syncPlainObject(a._meta && a._meta.settingsFU),
      fuB = syncPlainObject(b._meta && b._meta.settingsFU);
  var hasFuA = !!(a._meta && a._meta.settingsFU &&
    typeof a._meta.settingsFU === "object" &&
    !Array.isArray(a._meta.settingsFU));
  var hasFuB = !!(b._meta && b._meta.settingsFU &&
    typeof b._meta.settingsFU === "object" &&
    !Array.isArray(b._meta.settingsFU));
  function settingsHas(settings, k){
    if(k === "currency" || k === "countryCode" ||
       k === "portalUrl") return !!settings[k];
    if(k === "portalEnabled")
      return typeof settings[k] === "boolean";
    if(k === "payName" || k === "payInstapay" ||
       k === "payWallet" || k === "forgotContact")
      return typeof settings[k] === "string";
    return settings[k] !== undefined;
  }
  function settingsEff(hasFu, fu, wholeU, k){
    if(hasFu)
      return typeof fu[k] === "number" && isFinite(fu[k])
        ? fu[k] : 0;
    return wholeU;
  }
  var settingsKeys = Object.create(null);
  [settingsA, settingsB, fuA, fuB].forEach(function(o){
    Object.keys(o).forEach(function(k){ settingsKeys[k] = 1; });
  });
  out.settings = {};
  out._meta.settingsFU = {};
  Object.keys(settingsKeys).forEach(function(k){
    var hasA = settingsHas(settingsA, k);
    var hasB = settingsHas(settingsB, k);
    if(!hasA && !hasB) return;
    var effA = settingsEff(hasFuA, fuA, au, k);
    var effB = settingsEff(hasFuB, fuB, bu, k);
    var pickB;
    if(hasA !== hasB) pickB = hasB;
    else if(effA !== effB) pickB = effB > effA;
    else if(k === "portalEnabled")
      pickB = settingsB[k] === false;
    else pickB = syncStable(settingsB[k]) >
      syncStable(settingsA[k]);
    out.settings[k] = syncClone(pickB ? settingsB[k] : settingsA[k]);
    var eff = Math.max(hasA ? effA : 0, hasB ? effB : 0);
    if(eff > 0)
      out._meta.settingsFU[k] = eff;
  });
  if(!out.settings.currency) out.settings.currency = "جنيه";
  if(!out.settings.countryCode) out.settings.countryCode = "20";
  out._meta.settingsU = Math.max(au, bu);
  Object.keys(out._meta.settingsFU).forEach(function(k){
    if(out._meta.settingsFU[k] > out._meta.settingsU)
      out._meta.settingsU = out._meta.settingsFU[k];
  });
  out._meta.tomb = syncCleanTomb(out._meta.tomb);
  return out;
}
function syncPayloadBaseU(payload){
  var out = {};
  SYNC_COLLECTIONS.forEach(function(c){
    out[c] = Object.create(null);
    (Array.isArray(payload[c]) ? payload[c] : [])
      .forEach(function(r){ if(r) out[c][r.id] = num(r._u); });
  });
  return out;
}
function syncPayloadHashes(payload){
  var hashes = {};
  SYNC_COLLECTIONS.forEach(function(c){
    hashes[c] = Object.create(null);
    (Array.isArray(payload[c]) ? payload[c] : [])
      .forEach(function(r){
        if(r) hashes[c][r.id] = syncRecordHash(r);
      });
  });
  return hashes;
}
function syncApplyPayload(payload, updateTime, guard){
  /* دورة مزامنة بدأت قبل القفل ووصلت للتطبيق بعده: البيانات
     اتقفلت واتمسحت من الذاكرة، فالتطبيق يقف بهدوء بدل ما يوقع
     أو يرجّع بيانات على شاشة القفل. الدورة الجاية بعد الفتح
     بتدمج من جديد. ونفس الوقفة لو حالة تانية اتستوردت في
     النص: نتيجة الدورة القديمة ما تتكتبش فوق المستوردة */
  if(!state || syncGuardStale(guard)) return Promise.resolve(false);
  var m = syncEnsureMeta();
  SYNC_COLLECTIONS.forEach(function(c){
    state[c] = syncClone(payload[c] || []);
  });
  var appliedSettings = syncPlainObject(payload.settings);
  if(appliedSettings.currency)
    state.settings.currency = appliedSettings.currency;
  if(appliedSettings.countryCode)
    state.settings.countryCode = appliedSettings.countryCode;
  if(typeof appliedSettings.portalEnabled === "boolean")
    state.settings.portalEnabled = appliedSettings.portalEnabled;
  if(appliedSettings.portalUrl)
    state.settings.portalUrl = appliedSettings.portalUrl;
  ["payName", "payInstapay", "payWallet", "forgotContact"].forEach(function(k){
    if(typeof appliedSettings[k] === "string")
      state.settings[k] = appliedSettings[k];
  });
  /* شواهد حذف محلية اتختمت أثناء جلب/دمج البعيد ما تضيعش
     بالتطبيق: تتدمج بالأكبر، وشاهد سجل موجود في المطبق
     يتشال. وأختام مفاتيح الإعدادات المحلية الأحدث تفضل */
  var appliedTomb = syncClone(
    (payload._meta && payload._meta.tomb) || {});
  SYNC_COLLECTIONS.forEach(function(c){
    appliedTomb[c] = syncNullMap(appliedTomb[c]);
    var localTomb = (m.tomb && m.tomb[c]) || {};
    Object.keys(localTomb).forEach(function(id){
      if(num(localTomb[id]) > num(appliedTomb[c][id]))
        appliedTomb[c][id] = num(localTomb[id]);
    });
    (state[c] || []).forEach(function(r){
      if(r && appliedTomb[c][r.id] &&
         !(num(appliedTomb[c][r.id]) > num(r._u)))
        delete appliedTomb[c][r.id];
    });
  });
  m.tomb = appliedTomb;
  /* خريطة العميل المكرر المدمج تعيش في الميتا المحلية زي
     الشواهد بالظبط، وإلا الرفع الجاي يمسحها من السيرفر
     وهوية الحارس تتقلب لما جهاز قديم يبعت على المعرّف
     المحذوف. الدمج بالأحدث ختماً فالمحلي الأحدث ما يضيعش */
  m.custAlias = syncMergeCustAlias(m.custAlias,
    payload._meta && payload._meta.custAlias);
  m.settingsU = Math.max(num(m.settingsU),
    num(payload._meta && payload._meta.settingsU));
  var appliedFu = syncPlainObject(
    payload._meta && payload._meta.settingsFU);
  Object.keys(appliedFu).forEach(function(k){
    if(num(appliedFu[k]) > num(m.settingsFU[k]))
      m.settingsFU[k] = num(appliedFu[k]);
  });
  m.pendingSettingsHash = ""; m.pendingSettingsU = 0;
  var prevRemoteUpdateTime = m.remoteUpdateTime;
  if(updateTime) m.remoteUpdateTime = updateTime;
  state.settings.syncJoined = true;
  state.settings.syncLastAt = new Date(syncNowMs()).toISOString();
  syncS.lastSyncAt = syncNowMs();
  /* عملاء وصلوا من غير كلمة مرور صالحة أو لسه عندهم حقول كود
     قديمة: الترحيل اللي normalizeState هيعمله (كلمة المرور من
     الكود القديم أو توليد ثابت، ومسح حقول الكود) بيانات
     حقيقية لازم تتختم وتترفع، مش حقل شكلي. بنفتكر بصمة سجلهم
     قبل التطبيع عشان الدورة الجاية تختمه وترفعه، بدل ما يتحسب
     متزامن وهو لسه على الجهاز ده بس فيضيع أو يتغير. تصادم
     نفس الرقم ونفس كلمة المرور ما بيدخلش هنا: التطبيع ما
     بيغيّرش فيه حاجة، والنشر بيتخطاه لحد ما أحمد يغيّر واحد */
  var codelessBase = Object.create(null);
  (state.customers || []).forEach(function(r){
    if(!syncPortalPasswordValid(r.portalPassword) ||
       r.portalCode || r.portalLegacyCode || r.portalCodeMigratedAt)
      codelessBase[r.id] = syncRecordHash(r);
  });
  normalizeState();
  m = syncEnsureMeta();
  /* التطبيق تأكيد للمعلّق: الأساس تحت بيبقى المدمج نفسه،
     فبصمات التعديلات المعلّقة ما عادش ليها لازمة */
  syncClearPending(m);
  /* البصمات بعد normalizeState، عشان الحقول اللي بيضيفها ما تتحسبش
     تعديل جديد كل مرة وتكسب على حذف حقيقي من جهاز تاني.
     بتتحسب من السجلات نفسها من غير نسخ الـ payload كله تاني. */
  m.baseHashes = {}; m.baseU = {};
  SYNC_COLLECTIONS.forEach(function(c){
    m.baseHashes[c] = Object.create(null);
    m.baseU[c] = Object.create(null);
    (state[c] || []).forEach(function(r){
      m.baseHashes[c][r.id] = (c === "customers" && codelessBase[r.id])
        ? codelessBase[r.id] : syncRecordHash(r);
      m.baseU[c][r.id] = num(r._u);
    });
  });
  m.baseSettings = syncStableHash(syncSettingsPart());
  /* لقطة الختم تبقى المطبق بعد التطبيع: حذف/تعديل بعيد
     ما يتختمش كأنه محلي، والتعديل المحلي اللي بعده
     يتقارن بالمطبق */
  syncStampSnapshot();
  syncS.applying = true;
  var p;
  try{ p = persist(); }catch(e){ p = Promise.reject(e); }
  return Promise.resolve(p).then(function(){
    syncS.applying = false;
    if(typeof render === "function") render();
  }, function(err){
    syncS.applying = false;
    /* الحفظ فشل (تخزين مليان): المدمج عايش في الذاكرة بس،
       فعلامة «البعيد اتطبق» ترجع للي قبلها والمزامنة تتعلم
       متسخة، وإلا الدورة الجاية تقول unchanged وبيانات
       الجهاز التاني تضيع مع أول rollback */
    var mm = syncEnsureMeta();
    mm.remoteUpdateTime = prevRemoteUpdateTime;
    syncS.dirty = true;
    throw err;
  });
}
function syncPayloadDiffers(a, b){
  /* هل المدمج مختلف عن اللي على السيرفر؟ مقارنة خفيفة بالأوقات
     والحذف والإعدادات بدل تحويل الـ payload كله لنص مرتين */
  if(num(a._meta && a._meta.settingsU) !== num(b._meta && b._meta.settingsU))
    return true;
  if(syncStable(a.settings || {}) !== syncStable(b.settings || {}))
    return true;
  if(syncStable((a._meta && a._meta.settingsFU) || {}) !==
     syncStable((b._meta && b._meta.settingsFU) || {}))
    return true;
  /* خريطة المكرر المدمج لو هي الفرق الوحيد لازم تترفع،
     وإلا ما توصلش السيرفر لحد تغيير تاني غير مرتبط */
  if(syncStable((a._meta && a._meta.custAlias) || {}) !==
     syncStable((b._meta && b._meta.custAlias) || {}))
    return true;
  var tombA = (a._meta && a._meta.tomb) || {},
      tombB = (b._meta && b._meta.tomb) || {};
  for(var i = 0; i < SYNC_COLLECTIONS.length; i++){
    var c = SYNC_COLLECTIONS[i];
    var la = Array.isArray(a[c]) ? a[c] : [],
      lb = Array.isArray(b[c]) ? b[c] : [];
    if(la.length !== lb.length) return true;
    var byId = Object.create(null);
    lb.forEach(function(r){ byId[r.id] = r; });
    for(var j = 0; j < la.length; j++){
      var other = byId[la[j].id];
      if(!other || num(other._u) !== num(la[j]._u))
        return true;
      /* _u متساوي ومحتوى مختلف: الفائز في الدمج لازم يترفع
         للجهاز التاني، وإلا الجهازين يفضلوا مختلفين للأبد */
      if(String(la[j]._by || "") !== String(other._by || ""))
        return true;
      /* متطابقين حرفياً: بصمتهم واحدة أكيد، من غير حسابها */
      if(la[j] !== other &&
         JSON.stringify(la[j]) !== JSON.stringify(other) &&
         syncRecordHash(la[j]) !== syncRecordHash(other))
        return true;
    }
    var ta = tombA[c] || {}, tb = tombB[c] || {};
    var ka = Object.keys(ta), kb = Object.keys(tb);
    if(ka.length !== kb.length) return true;
    for(var k = 0; k < ka.length; k++)
      if(num(ta[ka[k]]) !== num(tb[ka[k]])) return true;
  }
  return false;
}
function syncLocalHasData(){
  if(!state) return false;
  return ["customers","subscriptions","accounts","sales","expenses","templates"]
    .some(function(c){ return (state[c] || []).length > 0; });
}
function syncPayloadHasData(payload){
  if(!payload) return false;
  return ["customers","subscriptions","accounts","sales","expenses","templates"]
    .some(function(c){ return (payload[c] || []).length > 0; });
}

/* ---------- التشفير ---------- */
function syncDeriveKey(password, saltB64){
  var cacheKey = saltB64 + "|" + syncHash(password);
  if(syncS.keyCache[cacheKey]) return Promise.resolve(syncS.keyCache[cacheKey]);
  /* جيل الكاش وقت بدء الاشتقاق: قفل/إيقاف أثناء PBKDF2
     بيبدّل كائن الكاش، فالنتيجة ما ترجعش مفاتيح للذاكرة
     بعد القفل. المفتاح نفسه يرجع للمتصل الشغال بس */
  var cacheAtStart = syncS.keyCache;
  return crypto.subtle.importKey("raw",
    new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"])
  .then(function(base){
    return crypto.subtle.deriveKey(
      { name:"PBKDF2", salt:b64decode(saltB64),
        iterations:PBKDF2_ITER, hash:"SHA-256" },
      base, { name:"AES-GCM", length:256 }, false, ["encrypt","decrypt"]);
  }).then(function(key){
    /* الاحتفاظ بالمفاتيح المشتقة (سقف 4) عشان تبدّل الـ salt بين
       فك البيانات المتزامنة وتشفير الرفع ما يعيدش PBKDF2 كل مرة */
    if(syncS.keyCache === cacheAtStart){
      syncS.keyCache[cacheKey] = key;
      var keys = Object.keys(syncS.keyCache);
      while(keys.length > 4) delete syncS.keyCache[keys.shift()];
    }
    return key;
  });
}
function syncEncryptPayload(payload, password, plainOpt){
  var salt = syncS.salt;
  if(!salt){
    salt = b64encode(crypto.getRandomValues(new Uint8Array(16)).buffer);
    syncS.salt = salt;
  }
  var iv = crypto.getRandomValues(new Uint8Array(12));
  return syncDeriveKey(password, salt).then(function(key){
    return crypto.subtle.encrypt({ name:"AES-GCM", iv:iv }, key,
      new TextEncoder().encode(
        plainOpt != null ? plainOpt : JSON.stringify(payload)));
  }).then(function(cipher){
    return JSON.stringify({ v:1, salt:salt, iv:b64encode(iv.buffer),
      data:b64encode(cipher) });
  });
}
function syncDecryptBlob(blob, password){
  var pack;
  try{ pack = JSON.parse(blob); }catch(e){
    return Promise.reject(new Error("sync-blob-corrupt"));
  }
  if(!pack || !pack.salt || !pack.iv || !pack.data)
    return Promise.reject(new Error("sync-blob-corrupt"));
  return syncDeriveKey(password, pack.salt).then(function(key){
    return crypto.subtle.decrypt(
      { name:"AES-GCM", iv:new Uint8Array(b64decode(pack.iv)) },
      key, b64decode(pack.data));
  }).then(function(plain){
    var payload = JSON.parse(new TextDecoder().decode(plain));
    syncS.salt = pack.salt;
    return payload;
  }, function(){
    throw new Error("sync-decrypt-failed"); });
}

/* ---------- Firebase REST ---------- */
function syncFetch(url, opts){
  /* طلبات المزامنة ما تتخزنش: رد GET متخزن كان ممكن يرجّع
     حالة قديمة وهيدر Date قديم يبوّظ فرق الساعة */
  opts = Object.assign({ cache:"no-store" }, opts || {});
  /* مهلة للطلب: شبكة معلّقة ما توقفش دورة المزامنة للأبد،
     الطلب يفشل والدورة اللي بعدها تحاول من جديد */
  var timer = null, ctl = null;
  if(typeof AbortController !== "undefined" && !opts.signal){
    try{
      ctl = new AbortController();
      opts = Object.assign({}, opts, { signal:ctl.signal });
    }catch(e){}
  }
  function clearTimer(){ if(timer) clearTimeout(timer); }
  /* المهلة تشمل قراءة جسم الرد، مش الهيدرز بس: شبكة تبعت
     الهيدرز وتعلّق في الجسم كانت بتعلّق الدورة للأبد */
  /* رد وصل بعد ما المهلة خلصت وسباقها اتحسم ما يغيّرش
     فرق الساعة: هيدر Date بتاعه قديم بزمن الانتظار كله */
  var settled = false;
  var fetchStartedAt = Date.now();
  var timeout = new Promise(function(resolve, reject){
    timer = setTimeout(function(){
      settled = true;
      try{ if(ctl) ctl.abort(); }catch(e){}
      reject(new Error("sync-fetch-timeout"));
    }, SYNC_FETCH_TIMEOUT_MS);
  });
  var request = fetch(url, opts).then(function(resp){
    if(settled) return { status:resp.status, ok:resp.ok,
      json:null, text:"" };
    try{
      var d = resp.headers && resp.headers.get &&
        resp.headers.get("date");
      if(d){
        var serverMs = Date.parse(d);
        /* هيدر Date بدقة ثانية، ففرق أقل من ثانيتين ده اهتزاز مش
           فرق ساعة حقيقي، وتجاهله يحفظ ترتيب أوقات التعديل */
        var rttMs = Date.now() - fetchStartedAt;
        if(isFinite(serverMs)){
          var diff = serverMs + Math.round(rttMs / 2) - Date.now();
          /* شبكة بطيئة ما تمنعش تصحيح فرق ضخم، زي بوابة
             العميل بالظبط: خطأ RTT بالثواني ما يفرقش جنب
             ساعة غلط بدقائق أو أيام، ومن غيره المالية
             والانتهاء بيوم غلط لحد ما ييجي رد سريع */
          if(rttMs > 4000 && Math.abs(diff) <= 60 * 1000) diff = null;
          if(diff !== null){
          /* الفرق صغّر (الساعة اتصلحت): الفرق القديم الكبير
             ما يفضلش معلّقاً ويزق كل الأوقات لقدام/ورا */
            syncS.offset = Math.abs(diff) > 2000 ? diff : 0;
          }
        }
      }
    }catch(e){}
    return resp.text().then(function(text){
      var json = null, corrupt = false;
      /* جسم غير فارغ ما اتحللش JSON: رد تالف، مش «فاضي».
         ابتلاعه كان بيخلي 200 تالف يبان كبيانات مش بتتفك
         فيفتح اختيار الكتابة فوق بيانات الجهاز التاني.
         العلامة دي بيقراها شغل النشر في app70 كمان */
      try{ json = text ? JSON.parse(text) : null; }
      catch(e){ corrupt = !!text; }
      return { status:resp.status, ok:resp.ok, json:json,
        text:text, corrupt:corrupt };
    });
  });
  return Promise.race([request, timeout]).then(function(value){
    settled = true;
    clearTimer();
    return value;
  }, function(err){
    settled = true;
    clearTimer();
    throw err;
  });
}
function syncAuth(password){
  if(syncS.token && Date.now() < syncS.tokenExp - 60000)
    return Promise.resolve(syncS.token);
  /* رد auth يرجع بعد قفل/تغيير كلمة مرور ما يكتبش توكنه
     من جديد، وإلا فتح بكلمة مختلفة يشتغل بتوكن القديمة */
  var authGen = syncS.stateGen;
  if(syncS.refresh){
    return syncFetch("https://securetoken.googleapis.com/v1/token?key=" +
      SYNC_API_KEY, {
        method:"POST",
        headers:{ "Content-Type":"application/x-www-form-urlencoded" },
        body:"grant_type=refresh_token&refresh_token=" +
          encodeURIComponent(syncS.refresh)
      }).then(function(r){
        if(r.ok && r.json && r.json.id_token){
          if(syncS.stateGen === authGen){
            syncS.token = r.json.id_token;
            syncS.refresh = r.json.refresh_token || syncS.refresh;
            syncS.tokenExp = Date.now() +
              (num(r.json.expires_in) || 3600) * 1000;
          }
          return r.json.id_token;
        }
        if(syncS.stateGen === authGen){
          syncS.token = ""; syncS.refresh = "";
        }
        return syncSignIn(password, authGen);
      }, function(){ return syncSignIn(password, authGen); });
  }
  return syncSignIn(password, authGen);
}
function syncSignIn(password, authGen){
  return syncFetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" +
    SYNC_API_KEY, {
      method:"POST",
      headers:{ "Content-Type":"application/json" },
      body:JSON.stringify({ email:SYNC_EMAIL, password:password,
        returnSecureToken:true })
    }).then(function(r){
    if(r.ok && r.json && r.json.idToken){
      if(authGen === undefined || syncS.stateGen === authGen){
        syncS.token = r.json.idToken;
        syncS.refresh = r.json.refreshToken || "";
        syncS.tokenExp = Date.now() +
          (num(r.json.expiresIn) || 3600) * 1000;
      }
      return r.json.idToken;
    }
    var msg = r.json && r.json.error && r.json.error.message || "";
    if(/INVALID/.test(msg))
      throw new Error("sync-wrong-password");
    throw new Error("sync-auth-failed-" + r.status);
  });
}
function syncDocBase(){
  return "https://firestore.googleapis.com/v1/projects/" + SYNC_PROJECT +
    "/databases/(default)/documents";
}
function syncApi(password, path, opts, retried, apiGen){
  if(apiGen === undefined) apiGen = syncS.stateGen;
  return syncAuth(password).then(function(token){
    /* قفل/إيقاف/تغيير كلمة مرور أثناء المصادقة: الطلب
       اللي اتحجز قبلها ما يطلعش بعدها بتوكن قديم */
    if(syncS.stateGen !== apiGen)
      throw new Error("sync-stopped");
    opts = opts || {};
    opts.headers = opts.headers || {};
    opts.headers["Authorization"] = "Bearer " + token;
    if(opts.body && !opts.headers["Content-Type"])
      opts.headers["Content-Type"] = "application/json";
    return syncFetch(syncDocBase() + path, opts);
  }).then(function(r){
    if(r.status === 401 && !retried){
      if(syncS.stateGen !== apiGen)
        throw new Error("sync-stopped");
      syncS.token = ""; syncS.tokenExp = 0;
      return syncApi(password, path, opts, true, apiGen);
    }
    return r;
  });
}
function syncGetRemote(password){
  return syncApi(password, "/sync/main", { method:"GET" }).then(function(r){
    if(r.status === 404) return null;
    if(!r.ok) throw new Error("sync-get-failed-" + r.status);
    /* 200 بجسم تالف/ناقص مش «بيانات مش بتتفك»: خطأ شبكة
       يدخل backoff ويعيد المحاولة، بدل اختيار الكتابة
       فوق بيانات الجهاز التاني بلا precondition */
    var fields = r.json && typeof r.json === "object" &&
      !Array.isArray(r.json) ? r.json.fields : null;
    var blob = fields && fields.blob &&
      fields.blob.stringValue;
    if(r.corrupt || typeof blob !== "string" || !blob ||
       typeof r.json.updateTime !== "string" ||
       !r.json.updateTime)
      throw new Error("sync-get-corrupt");
    return { blob:blob, updateTime:r.json.updateTime };
  });
}
function syncGetRemoteMeta(password){
  /* فحص خفيف: updateTime بس من غير تنزيل الـ blob المشفر كله
     كل 5 ثواني. لو ما اتغيرش، مفيش فك ولا دمج ولا رندر. */
  return syncApi(password, "/sync/main?mask.fieldPaths=updatedAt",
    { method:"GET" }).then(function(r){
    if(r.status === 404) return null;
    if(!r.ok) throw new Error("sync-get-failed-" + r.status);
    if(r.corrupt || !r.json || typeof r.json !== "object" ||
       Array.isArray(r.json) ||
       typeof r.json.updateTime !== "string" ||
       !r.json.updateTime)
      throw new Error("sync-get-corrupt");
    return { updateTime:r.json.updateTime };
  });
}
function syncCommitRemote(password, blob, precondition){
  var write = {
    update:{
      name:"projects/" + SYNC_PROJECT +
        "/databases/(default)/documents/sync/main",
      fields:{
        blob:{ stringValue:blob },
        updatedBy:{ stringValue:syncDeviceId() },
        updatedAt:{ integerValue:String(syncNowMs()) }
      }
    }
  };
  if(precondition && precondition.updateTime)
    write.currentDocument = { updateTime:precondition.updateTime };
  else if(precondition && precondition.exists === false)
    write.currentDocument = { exists:false };
  return syncApi(password, ":commit", {
    method:"POST", body:JSON.stringify({ writes:[write] })
  }).then(function(r){
    if(r.ok){
      /* 200 تالف/من غير writeResults مش نجاح مؤكد:
         updateTime فاضية كانت بتختم المزامنة ناجحة وهي
         ممكن ما وصلتش. الخطأ يعيد المحاولة، والـ
         precondition يحمي من الكتابة فوق الأحدث */
      var wr = r.json && typeof r.json === "object" &&
        Array.isArray(r.json.writeResults)
        ? r.json.writeResults[0] : null;
      if(r.corrupt || !wr ||
         typeof wr.updateTime !== "string" || !wr.updateTime)
        throw new Error("sync-commit-corrupt");
      return { updateTime:wr.updateTime };
    }
    if(r.status === 400 || r.status === 409)
      throw new Error("sync-precondition");
    throw new Error("sync-commit-failed-" + r.status);
  });
}
function syncHeartbeat(password){
  if(!state) return Promise.resolve();
  var gen = syncS.stateGen;
  var id = encodeURIComponent(syncDeviceId());
  var body = { fields:{
    name:{ stringValue:syncClipName(syncDeviceNameEffective(), 60) },
    lastSeen:{ timestampValue:new Date(syncNowMs()).toISOString() }
  } };
  return syncApi(password,
    "/presence/" + id + "?updateMask.fieldPaths=name&updateMask.fieldPaths=lastSeen",
    { method:"PATCH", body:JSON.stringify(body) })
  .then(function(r){
    if(!r.ok) throw new Error("sync-presence-failed-" + r.status);
    /* قفل حصل والطلب شغال: ما نختمش فوق حالة القفل */
    if(syncS.stateGen === gen) syncS.lastHeartAt = Date.now();
  });
}
function syncListDevices(password){
  /* صفحات الحضور كلها: مستندات الأجهزة القديمة ما بتتمسحش
     (إعادة تثبيت = معرّف جديد)، فبعد 100 مستند الجهاز
     الحالي ممكن يبقى في صفحة تانية وما يظهرش أبداً. سقف
     20 صفحة وتوكين مكرر بيوقف، عشان رد تالف ما يلفش للأبد */
  var allDocs = [], seenTokens = Object.create(null);
  var gen = syncS.stateGen;
  function page(token, pagesLeft){
    var path = "/presence?pageSize=100" +
      (token ? "&pageToken=" + encodeURIComponent(token) : "");
    return syncApi(password, path, { method:"GET" }).then(function(r){
      if(!r.ok) throw new Error("sync-presence-list-" + r.status);
      /* رد تالف ما يرجعش قائمة فاضية كأن مفيش أجهزة.
         غياب documents في رد سليم {} قائمة فاضية فعلاً */
      if(r.corrupt || !r.json || typeof r.json !== "object" ||
         Array.isArray(r.json) ||
         (r.json.documents !== undefined &&
          !Array.isArray(r.json.documents)) ||
         (r.json.nextPageToken !== undefined &&
          typeof r.json.nextPageToken !== "string"))
        throw new Error("sync-presence-list-corrupt");
      allDocs = allDocs.concat(r.json.documents || []);
      var next = r.json && r.json.nextPageToken;
      if(next && pagesLeft > 1 && !seenTokens[next]){
        seenTokens[next] = true;
        return page(next, pagesLeft - 1);
      }
      return allDocs;
    });
  }
  return page("", 20).then(function(docs){
    /* قفل/إيقاف حصل والقائمة بتتجاب: النتيجة ما ترجعش
       تملأ الحالة اللي القفل مسحها */
    if(syncS.stateGen !== gen) return syncS.devices;
    /* عنصر تالف (null أو غير كائن) جوه القائمة ما يوقّعش
       السرد كله: يتخطى والسليم يكمل */
    syncS.devices = docs.filter(function(d){
      return d && typeof d === "object" && !Array.isArray(d);
    }).map(function(d){
      var f = (d.fields && typeof d.fields === "object")
        ? d.fields : {};
      var parts = String(d.name || "").split("/");
      return {
        id:parts[parts.length - 1] || "",
        /* اسم جهاز من مستند حضور جهاز تاني: يتنضف ويتقص
           قبل العرض، عوازل اتجاه أو اسم بميجا ما يبوّظوش
           قائمة الأجهزة */
        name:(function(){
          var nm = Array.from(String(
            (f.name && f.name.stringValue) || "")
            .replace(/[\u202A-\u202E\u2066-\u2069\u206A-\u206F\u061C\u0000-\u001F\u007F]/g, " "))
            .slice(0, 80).join("").replace(/\s+/g, " ").trim();
          return nm || "جهاز";
        })(),
        /* تاريخ تالف Date.parse بيرجع NaN مش صفر، وNaN
           يبوّظ مقارنة الترتيب فيتصدر الجهاز التالف */
        lastSeen:(function(){
          var t = f.lastSeen && f.lastSeen.timestampValue
            ? Date.parse(f.lastSeen.timestampValue) : 0;
          return isFinite(t) ? t : 0;
        })()
      };
    }).sort(function(a, b){ return b.lastSeen - a.lastSeen; });
    syncS.lastListAt = Date.now();
    return syncS.devices;
  });
}

/* ---------- قلب المزامنة ---------- */
function syncPushMerged(password, merged, precondition){
  var plain = JSON.stringify(merged);
  if(plain.length > SYNC_PAYLOAD_WARN)
    syncSetStatus("warn",
      "البيانات قربت من آخر حجم للمزامنة");
  /* فحص حجم صريح قبل التشفير: الـblob المشفر base64 لبيانات
     UTF-8 + وسم GCM، فحجمه معروف من النص الصريح قبل ما
     نشفّر حاجة هتترفض أصلاً. الفحص اللي بعد التشفير فضل
     زي ما هو حارس أخير */
  var plainBytes = new TextEncoder().encode(plain).length;
  var blobEst = 4 * Math.ceil((plainBytes + 16) / 3) + 80;
  if(blobEst >= SYNC_BLOB_MAX)
    return Promise.reject(new Error("sync-too-big"));
  return syncEncryptPayload(merged, password, plain).then(function(blob){
    if(blob.length >= SYNC_BLOB_MAX)
      throw new Error("sync-too-big");
    return syncCommitRemote(password, blob, precondition);
  });
}
function syncFinishOk(updateTime, merged, editSeqAtBuild, guard){
  /* رفع خلص بعد استيراد حالة تانية: ما يختمش المستوردة
     منضمة ولا يكتب أساسها/شواهدها من بيانات ما قبل
     الاستيراد، فاختيار أول انضمام يفضل زي ما هو */
  if(!state || syncGuardStale(guard)) return false;
  var m = syncEnsureMeta();
  if(updateTime) m.remoteUpdateTime = updateTime;
  /* تعديل حصل بعد ما الـpayload اتبنى ولسه ما اترفعش: ما
     يتحسبش متزامن ولا بصمة إعداداته تبقى أساس، والدورة
     اللي بعدها تبقى كاملة مش poll ياخد اختصار unchanged */
  var editedDuring = editSeqAtBuild != null &&
    syncS.editSeq !== editSeqAtBuild;
  if(!editedDuring)
    m.baseSettings = syncStableHash(syncSettingsPart());
  /* شواهد/أختام اتختمت محلياً أثناء الدورة ما تضيعش
     بكتابة المدمج فوقها: الدمج بالأكبر، وشاهد سجل
     موجود حالياً يتشال */
  var finishTomb = syncClone(merged._meta.tomb || {});
  SYNC_COLLECTIONS.forEach(function(c){
    finishTomb[c] = syncNullMap(finishTomb[c]);
    var localTomb = (m.tomb && m.tomb[c]) || {};
    Object.keys(localTomb).forEach(function(id){
      if(num(localTomb[id]) > num(finishTomb[c][id]))
        finishTomb[c][id] = num(localTomb[id]);
    });
    (state[c] || []).forEach(function(r){
      if(r && finishTomb[c][r.id] &&
         !(num(finishTomb[c][r.id]) > num(r._u)))
        delete finishTomb[c][r.id];
    });
  });
  m.tomb = finishTomb;
  /* زي التطبيق بالظبط: خريطة المكرر المدمج من المدمج
     المرفوع تثبت محلياً بدل ما الرفع الجاي يمسحها */
  m.custAlias = syncMergeCustAlias(m.custAlias,
    merged._meta && merged._meta.custAlias);
  m.settingsU = Math.max(num(m.settingsU),
    num(merged._meta.settingsU));
  var finishFu = syncPlainObject(merged._meta.settingsFU);
  Object.keys(finishFu).forEach(function(k){
    if(num(finishFu[k]) > num(m.settingsFU[k]))
      m.settingsFU[k] = num(finishFu[k]);
  });
  if(!editedDuring){
    m.pendingSettingsHash = ""; m.pendingSettingsU = 0;
    syncClearPending(m);
  }
  state.settings.syncJoined = true;
  state.settings.syncLastAt = new Date(syncNowMs()).toISOString();
  syncS.lastSyncAt = syncNowMs();
  syncS.dirty = editedDuring;
  if(editedDuring){ syncS.rerun = true; syncS.rerunFull = true; }
  syncSetStatus("ok", "متزامن ✅ آخر مزامنة " + syncFmtWhen(syncS.lastSyncAt));
  return true;
}
function syncCycle(password, attempt, poll, guard){
  attempt = attempt || 0;
  return syncGetRemoteMeta(password).then(function(meta){
    if(syncGuardStale(guard)) return null;
    var m0 = syncEnsureMeta();
    if(poll && meta && meta.updateTime && state.settings.syncJoined &&
       !syncS.dirty && !syncS.pendingChoice &&
       meta.updateTime === m0.remoteUpdateTime){
      syncS.lastSyncAt = syncNowMs();
      syncSetStatus("ok",
        "متزامن ✅ آخر مزامنة " + syncFmtWhen(syncS.lastSyncAt));
      return "unchanged";
    }
    /* تعديل محلي والبعيد ما اتحركش من أساسنا المعروف:
       الحالة المحلية فيها البعيد أصلاً، فالرفع المشروط
       بـupdateTime يكفي من غير تنزيل blob كامل وفك ودمج
       وتطبيق. أي تعارض شرط يرجع للمسار الكامل */
    if(meta && meta.updateTime && state.settings.syncJoined &&
       syncS.dirty && !syncS.pendingChoice &&
       meta.updateTime === m0.remoteUpdateTime){
      var seqFast = syncS.editSeq;
      var localFast = syncBuildPayload(true);
      return syncPushMerged(password, localFast,
        { updateTime:meta.updateTime }).then(function(res){
        if(syncGuardStale(guard)) return null;
        syncFinishOk(res.updateTime, localFast, seqFast, guard);
        syncEnsureMeta().remoteUpdateTime = res.updateTime;
        return persist().catch(function(){
          syncS.dirty = true;
          syncEnsureMeta().remoteUpdateTime = "";
        }).then(function(){ return null; });
      }, function(err){
        if(syncGuardStale(guard)) return null;
        if(err && err.message === "sync-precondition" && attempt < 3){
          syncS.dirty = true;
          return syncCycle(password, attempt + 1, poll, guard);
        }
        syncS.dirty = true;
        throw err;
      });
    }
    return syncCycleFull(password, attempt, poll, meta, guard);
  });
}
function syncCycleFull(password, attempt, poll, meta, guard){
  if(syncGuardStale(guard)) return Promise.resolve(null);
  if(!meta){
    var seq0 = syncS.editSeq;
    var first0 = syncBuildPayload(true);
    return syncPushMerged(password, first0, { exists:false })
      .then(function(res){
        if(syncGuardStale(guard)) return null;
        syncFinishOk(res.updateTime, first0, seq0, guard);
        if(syncS.editSeq !== seq0) return null;
        return syncApplyPayload(first0, res.updateTime, guard);
      });
  }
  return syncGetRemote(password).then(function(remote){
    if(syncGuardStale(guard)) return null;
    var m = syncEnsureMeta();
    if(!remote){
      /* أول مرة خالص: بيانات الموبايل ده هي البداية */
      var seqFirst = syncS.editSeq;
      var first = syncBuildPayload(true);
      return syncPushMerged(password, first, { exists:false })
        .then(function(res){
          if(syncGuardStale(guard)) return null;
          syncFinishOk(res.updateTime, first, seqFirst, guard);
          if(syncS.editSeq !== seqFirst) return null;
          return syncApplyPayload(first, res.updateTime, guard);
        });
    }
    if(poll && remote.updateTime &&
       remote.updateTime === m.remoteUpdateTime &&
       state.settings.syncJoined && !syncS.dirty){
      syncS.lastSyncAt = syncNowMs();
      syncSetStatus("ok",
        "متزامن ✅ آخر مزامنة " + syncFmtWhen(syncS.lastSyncAt));
      return "unchanged";
    }
    return syncDecryptBlob(remote.blob, password).then(function(remotePayload){
      if(syncGuardStale(guard)) return null;
      if(!state.settings.syncJoined && syncLocalHasData() &&
         syncPayloadHasData(remotePayload)){
        syncS.pendingChoice = { payload:remotePayload,
          updateTime:remote.updateTime };
        syncSetStatus("choice",
          "فيه بيانات على جهاز تاني، اختار تحت");
        if(typeof render === "function") render();
        return null;
      }
      var seqAtBuild = syncS.editSeq;
      var local = syncBuildPayload(true);
      var merged = syncMergePayloads(local, remotePayload);
      /* تعديل أثناء جلب/فك البعيد وقبل التطبيق: يدخل الدمج
         قبل ما الحالة تتكتب، بدل ما syncApplyPayload يمسحه */
      if(syncS.editSeq !== seqAtBuild){
        seqAtBuild = syncS.editSeq;
        merged = syncMergePayloads(syncBuildPayload(true), merged);
      }
      var needPush = syncPayloadDiffers(merged, remotePayload);
      return syncApplyPayload(merged, remote.updateTime, guard)
      .then(function(){
        if(syncGuardStale(guard)) return null;
        if(!needPush){
          syncFinishOk(remote.updateTime, merged, seqAtBuild, guard);
          return null;
        }
        return syncPushMerged(password, merged,
          { updateTime:remote.updateTime })
        .then(function(res){
          if(syncGuardStale(guard)) return null;
          syncFinishOk(res.updateTime, merged, seqAtBuild, guard);
          syncEnsureMeta().remoteUpdateTime = res.updateTime;
          return persist().catch(function(){
      /* الختم ما اتحفظش: الدورة الجاية تعيد الدمج والحفظ
         بدل اختصار unchanged على حالة في الذاكرة بس */
      syncS.dirty = true;
      syncEnsureMeta().remoteUpdateTime = "";
    });
        }, function(err){
          if(syncGuardStale(guard)) return null;
          if(err && err.message === "sync-precondition" && attempt < 3){
            syncS.dirty = true;
            return syncCycle(password, attempt + 1, poll, guard);
          }
          /* الدمج اتطبق محلياً والرفع فشل: تعليم dirty عشان
             الفحص الجاي يعيد الرفع بدل «متزامن» على بيانات
             ما وصلتش الجهاز التاني */
          syncS.dirty = true;
          throw err;
        });
      });
    }, function(){
      if(syncGuardStale(guard)) return null;
      /* الدخول لـ Firebase نجح بس البيانات المتزامنة مش بتتفك
         بكلمة الدخول (اتغيرت): ما نمسحش حاجة لوحدنا، الاختيار
         الوحيد الآمن يبدأ ببيانات الموبايل ده ويعيد تشفيرها */
      syncS.pendingChoice = {
        payload:{ settings:syncSettingsPart(),
          _meta:{ tomb:{}, settingsU:0 } },
        updateTime:remote.updateTime, decryptFailed:true };
      syncSetStatus("choice",
        "البيانات المتزامنة مش بتتفك بكلمة الدخول");
      if(typeof render === "function") render();
      return null;
    });
  });
}
/* فشل متتالي: الفحص الدوري اللي بعده يتأخر أضعاف (10، 20،
   40، وبحد أقصى 60 ثانية) بدل ضرب الشبكة كل 5 ثواني وهي
   واقعة. النجاح بيصفّر العدّاد والفحص يرجع لطبيعته،
   والتعديل المحلي ما بيستناش التأخير ده: طريقه syncNow
   المباشر من syncPersistSchedule زي ما هو */
function syncBackoffDelayMs(fails){
  return Math.min(60000,
    SYNC_POLL_MS * Math.pow(2, Math.max(1, fails || 1)));
}
function syncBindOnline(){
  /* مستمع واحد بس مهما syncStart اتكررت (فتح قفل، تغيير
     كلمة مرور): النت رجع يزامن على طول، ولو المزامنة
     موقوفة يدوياً النشر الصريح يوصل تعديلات الأوفلاين
     للعملاء (وهو نفسه بيتصالح مع إيقاف المتابعة، زي
     syncStart وsyncPersistSchedule بالظبط) */
  if(syncS.onlineBound || typeof window === "undefined" ||
     !window.addEventListener) return;
  syncS.onlineBound = true;
  window.addEventListener("online", function(){
    if(!state) return;
    if(syncEnabled()){
      syncS.failCount = 0; syncS.nextPollAt = 0;
      syncNow();
    }else if(typeof portalPublishExplicit === "function" &&
             typeof portalEnabled === "function"){
      portalPublishExplicit();
    }
  });
}
/* نشر نسخ متابعة العملاء وبعده معالجة طلبات التجديد/تغيير
   كلمة المرور: فشلهما ما يبوّظش المزامنة نفسها أبداً.
   freshSync=true بعد دورة ناجحة بس (مصالحة كاملة)، وfalse
   في أي مسار تاني (خطأ حجم مثلاً) فحمايات الجهاز القديم
   في portalPublish تفضل شغالة: ما يمسحش مستند ما يعرفوش
   ولا يغطي كلمة مرور أحدث من جهاز تاني */
function syncPortalSteps(password, guard, freshSync, explicit,
    portalFresh){
  /* المتابعة موقوفة: النشر (المسح) يمشي حتى واختيار أول
     انضمام معلّق بعد استيراد، وإلا المنشور القديم يفضل
     شغال. والمتابعة شغالة بتستنى الاختيار زي ما كانت */
  var publishStep = null;
  if(state && !syncGuardStale(guard) &&
     typeof portalPublish === "function" &&
     ((typeof portalEnabled === "function" && !portalEnabled()) ||
      (state.settings.syncJoined && !syncS.pendingChoice &&
       !portalFresh)))
    publishStep = portalPublish(password, false, freshSync,
      false, explicit).catch(function(){});
  /* طلبات تغيير كلمة المرور تتوصل حتى لو النشر اتخطى عشان
     المنشور لسه طازج، وإلا طلب العميل يستنى مهلة الـ10
     دقائق على الفاضي. بعد النشر عشان معالجتها (ونشرها هي)
     تبقى آخر كتابة، وفشلها ما يبوّظش المزامنة */
  var processStep = function(){
    if(!state || syncGuardStale(guard) ||
       !state.settings.syncJoined || syncS.pendingChoice)
      return null;
    return syncPortalPwChangesStep(password);
  };
  return publishStep ? publishStep.then(processStep)
                     : processStep();
}
function syncNow(opts){
  opts = opts || {};
  if(!state || !syncEnabled()) return Promise.resolve(false);
  if(syncS.busy){
    syncS.rerun = true;
    if(!opts.poll || syncS.dirty) syncS.rerunFull = true;
    return Promise.resolve(false);
  }
  syncS.busy = true;
  var password = state.settings.syncPassword;
  var guard = syncStateGuard();
  /* استثناء متزامن قبل ما الدورة ترجع Promise (fetch رمى فوراً
     مثلاً) ما يسيبش busy عالقة: بيتحول لرفض ومسار الخطأ تحت
     بيحررها زي أي فشل شبكة */
  var cycle, cycleResult = null;
  try{
    if(!opts.poll) syncSetStatus("busy", "بيزامن دلوقتي…");
    cycle = syncCycle(password, 0, !!opts.poll, guard);
  }catch(e){ cycle = Promise.reject(e); }
  return cycle.then(function(result){
    cycleResult = result;
    /* اتقفل أو اتستوردت حالة تانية أثناء الدورة: مفيش حضور
       ولا قائمة ولا نشر بكلمة الحالة القديمة، وطلب إعادة
       الحالة الجديدة تحت بيشتغل بدورتها هي */
    if(!state || syncGuardStale(guard)) return;
    /* الحضور كل 30 ثانية بس، مش مع كل دورة سحب كل 5 ثواني */
    if(Date.now() - syncS.lastHeartAt >= 25000)
      return syncHeartbeat(password).catch(function(){});
  }).then(function(){
    if(!state || syncGuardStale(guard)) return;
    syncS.pollCount++;
    /* قائمة الأجهزة: في الإعدادات كل 15 ثانية، وبراها كل دقيقة */
    var listGap = (typeof currentView !== "undefined" &&
      currentView === "settings") ? 15000 : 60000;
    if(Date.now() - syncS.lastListAt >= listGap)
      return syncListDevices(password).catch(function(){});
  }).then(function(){
    /* نشر نسخ متابعة العملاء بعد مزامنة ناجحة: فشله (قواعد لسه
       ما اتحدثتش مثلاً) ما يبوّظش المزامنة نفسها أبداً.
       فحص دوري من غير أي تغيير (لا محلي ولا بعيد) ما يبنيش
       مستندات كل العملاء ويبصمها كل 5 ثواني على الفاضي:
       النشر الأخير ناجح ولسه في مهلة مراجعة الـ10 دقائق.
       أي تغيير أو فشل نشر سابق أو انتهاء المهلة بينشر عادي */
    var portalFresh = cycleResult === "unchanged" &&
      typeof portalS !== "undefined" && portalS.lastFingerprint &&
      Date.now() - portalS.lastCheckAt < 10 * 60 * 1000;
    /* فحص دوري مش صريح (تهدئة النشر تحكمه)، وأي دورة
       تانية (تعديل محلي/فتح/رجوع نت) صريحة تكسرها */
    return syncPortalSteps(password, guard, true, !opts.poll,
      portalFresh);
  }).then(function(){
    syncS.busy = false;
    syncS.failCount = 0; syncS.nextPollAt = 0;
    if(syncS.rerun){
      var full = syncS.rerunFull || syncS.dirty;
      syncS.rerun = false; syncS.rerunFull = false;
      return syncNow(full ? {} : opts);
    }
    return true;
  }, function(err){
    var msg = err && err.message || "";
    /* خطأ دورة حالة اتستبدلت ما يتلطخش على الحالة الجديدة */
    if(syncGuardStale(guard)){
      syncS.busy = false;
      if(syncS.rerun){
        var fullStale = syncS.rerunFull || syncS.dirty;
        syncS.rerun = false; syncS.rerunFull = false;
        return syncNow(fullStale ? {} : opts);
      }
      return false;
    }
    syncS.failCount++;
    syncS.nextPollAt = Date.now() + syncBackoffDelayMs(syncS.failCount);
    if(msg === "sync-wrong-password")
      syncSetStatus("error",
        "المزامنة وقفت: كلمة الدخول مش الموحدة");
    else if(msg === "sync-decrypt-failed")
      syncSetStatus("error",
        "المزامنة وقفت: كلمة الدخول مش الموحدة");
    else if(msg === "sync-too-big")
      syncSetStatus("error", "المزامنة وقفت: البيانات كبيرة، اعمل نسخة احتياطية");
    else
      syncSetStatus("error", "المزامنة وقفت، شوف النت");
    function finishErr(){
      syncS.busy = false;
      /* طلب جه أثناء الدورة (فتح قفل مثلاً) بيتنفذ حتى لو
         الدورة دي وقعت، زي مسار النجاح، بدل ما يضيع لحد
         الفحص الجاي */
      if(syncS.rerun){
        var fullErr = syncS.rerunFull || syncS.dirty;
        syncS.rerun = false; syncS.rerunFull = false;
        return syncNow(fullErr ? {} : opts);
      }
      return false;
    }
    /* البيانات عدّت حد حجم المزامنة: النشر للعملاء ومعالجة
       طلبات التجديد/الباسورد ما يقفوش معاها، دول مستندات
       صغيرة لوحدها. بيشتغلوا بحمايات freshSync=false عشان
       الحالة ما اتزامنتش، وبعدين الخطأ يفضل باين زي ما هو */
    if(msg === "sync-too-big" && state){
      var steps;
      try{
        steps = syncPortalSteps(password, guard, false,
          !opts.poll, false);
      }catch(e){ steps = null; }
      return Promise.resolve(steps).catch(function(){})
        .then(finishErr);
    }
    return finishErr();
  });
}
function syncFirstJoin(choice){
  if(!state || !syncEnabled() || !syncS.pendingChoice)
    return Promise.resolve(false);
  var password = state.settings.syncPassword;
  var guard = syncStateGuard();
  var remotePayload = syncS.pendingChoice.payload;
  var updateTime = syncS.pendingChoice.updateTime;
  syncS.pendingChoice = null;
  var now = syncNowMs(), dev = syncDeviceId();
  var merged;
  if(choice === "remote"){
    merged = syncMergePayloads(
      { settings:syncSettingsPart(), _meta:{ tomb:{}, settingsU:0 } },
      remotePayload);
    /* اختيار نسخة جهاز تاني ما يضيّعش أسعار الجهاز ده:
       المسعّرة بتتنقل لأي منصة بلا سعر في المختارة */
    if(typeof carryPricedPlans === "function")
      carryPricedPlans(state.platforms, merged.platforms);
    return syncApplyPayload(merged, updateTime, guard).then(function(){
      if(syncGuardStale(guard)) return false;
      syncFinishOk(updateTime, merged, null, guard);
      return syncNow();
    });
  }
  if(choice === "local"){
    var local = syncBuildPayload(true);
    /* واختيار بيانات الجهاز ده ما يضيّعش أسعار البعيدة */
    if(typeof carryPricedPlans === "function")
      carryPricedPlans(remotePayload.platforms, local.platforms);
    SYNC_COLLECTIONS.forEach(function(c){
      var localIds = Object.create(null);
      local[c].forEach(function(r){
        localIds[r.id] = 1;
        r._u = Math.max(now, num(r._u) + 1); r._by = dev;
        /* اختيار بيانات الجهاز ده: أختام الحقول كلها
           بوقت الاختيار، فنسخة بعيدة قديمة ما ترجّعش
           حقل منها في دمج بعده */
        if(syncFuCollection(c)) r._fu = { _:r._u };
      });
      (remotePayload[c] || []).forEach(function(r){
        if(!localIds[r.id]) local._meta.tomb[c][r.id] = now;
      });
    });
    local._meta.settingsU = now;
    local._meta.settingsFU = {};
    Object.keys(local.settings || {}).forEach(function(k){
      local._meta.settingsFU[k] = now;
    });
    merged = local;
  } else { /* merge */
    var localMerge = syncBuildPayload(false);
    merged = syncMergePayloads(localMerge, remotePayload);
  }
  return syncApplyPayload(merged, updateTime, guard).then(function(){
    if(syncGuardStale(guard)) return null;
    return syncPushMerged(password, merged, { updateTime:updateTime });
  }).then(function(res){
    if(!res || syncGuardStale(guard)) return false;
    syncFinishOk(res.updateTime, merged, null, guard);
    syncEnsureMeta().remoteUpdateTime = res.updateTime;
    return persist().catch(function(){
      /* الختم ما اتحفظش: الدورة الجاية تعيد الدمج والحفظ
         بدل اختصار unchanged على حالة في الذاكرة بس */
      syncS.dirty = true;
      syncEnsureMeta().remoteUpdateTime = "";
    });
  }).then(function(){
    if(syncGuardStale(guard)) return false;
    return syncNow();
  }, function(){
    if(syncGuardStale(guard)) return false;
    /* الرفع فشل بعد تطبيق الاختيار: dirty عشان الفحص
       الجاي يعيد الدمج والرفع بدل «متزامن» كاذبة */
    syncS.dirty = true;
    syncSetStatus("error", "المزامنة وقفت، شوف النت");
    return false;
  });
}
function syncResetAfterImport(){
  /* حتى لو المزامنة موقوفة يدوياً في النسخة المستوردة: لما
     تتفعّل بعدين لازم اختيار أول انضمام، مش دمج صامت لنسخة
     قديمة يرجّع محذوف */
  if(!state) return;
  var m = syncEnsureMeta();
  /* جيل جديد: أي دورة/رفع من الحالة اللي قبل الاستيراد
     يبقى قديماً وما يطبقش ولا يختم المستوردة منضمة */
  syncS.stateGen++;
  state.settings.syncJoined = false;
  m.baseHashes = {}; m.baseU = {}; m.baseSettings = "";
  m.pendingSettingsHash = ""; m.pendingSettingsU = 0;
  syncClearPending(m);
  m.remoteUpdateTime = "";
  syncS.pendingChoice = null;
  syncS.dirty = false;
  /* لقطة ختم المستوردة زي ما هي: تعديل بعد الاستيراد
     يتختم بوقته، والمستورد نفسه ما يتختمش كأنه جديد */
  syncStampSnapshot();
  /* منشور المتابعة لازم يتصالح مع المستوردة (خصوصاً لو
     متابعتها موقوفة) حتى لو بصمة النشر اللي قبل الاستيراد
     شبهها ولسه في مهلة التخطي */
  if(typeof portalS !== "undefined" && portalS){
    portalS.lastFingerprint = "";
    portalS.lastInputFingerprint = "";
    portalS.lastCheckAt = 0;
    portalS.publishFailCount = 0;
    portalS.publishBackoffUntil = 0;
    portalS.conflictUntil = 0;
    /* مستندات عملاء ما قبل الاستيراد ما تعيشش بعده */
    portalS.docCache = {};
  }
}
function syncSuppressPersistDone(ok){
  /* نهاية حفظ محلي مكبوت (ذاكرة نشر العملاء): الحفظات اللي
     خلصت أثناء الكبت بتتحسب، وكل حفظ مكبوت ناجح بيقابل
     واحد منها. الزيادة حفظات تعديل حقيقية خلصت في النص
     وكانت هتضيع (لا dirty ولا جدولة)، فبتتجدول دلوقتي */
  if(syncS.suppressPersist > 0) syncS.suppressPersist--;
  if(ok) syncS.suppressPersistMetaDone++;
  if(syncS.suppressPersist > 0) return;
  var excess = syncS.suppressPersistSeen -
    syncS.suppressPersistMetaDone;
  syncS.suppressPersistSeen = 0;
  syncS.suppressPersistMetaDone = 0;
  for(var i = 0; i < excess; i++) syncPersistSchedule();
}
function syncOnPersist(){
  /* حفظ محلي بس (زي ذاكرة معرفات نشر العملاء): ما يصحّيش
     دورة مزامنة كاملة على الفاضي. بس الكبت عدّاد عام، فحفظ
     تعديل حقيقي كان في الدور قبله وخلص أثناءه ما يضيعش:
     بيتحسب هنا وبيتجدول لما الكبت يخلص */
  if(syncS.suppressPersist > 0){
    syncS.suppressPersistSeen++;
    return;
  }
  syncPersistSchedule();
}
function syncPersistSchedule(){
  if(!state || syncS.applying) return;
  /* ختم التعديل/الحذف/حقوله بوقت الحفظ المحلي، حتى لو
     المزامنة موقوفة أو النت قاطع، وحفظ تاني يكتب
     الأختام نفسها على الجهاز قبل القفل (الحفظ اللي
     نادانا لقطته قبل الختم). الحفظ التاني ما يختمش
     تاني: لقطة الأساس اتحدثت خلاص */
  var stampedLocal = false;
  try{ stampedLocal = syncStampLocalEdits(); }catch(e){}
  if(stampedLocal && typeof persist === "function"){
    try{
      var stampPersist = persist();
      if(stampPersist && stampPersist.catch)
        stampPersist.catch(function(){});
    }catch(e){}
  }
  if(!syncEnabled()){
    /* المزامنة موقوفة يدوياً والمتابعة شغالة: تعديل عادي
       (حذف عميل مثلاً) لازم يوصل للمنشور، وإلا المحذوف
       يفضل يدخل. نشر مباشر بكلمة المزامنة المحفوظة */
    if(state.settings && state.settings.syncPassword &&
       typeof portalPublish === "function"){
      clearTimeout(syncS.portalTimer);
      syncS.portalTimer = setTimeout(function(){
        if(state && state.settings && state.settings.syncPassword &&
           !syncEnabled()){
          var pw = state.settings.syncPassword;
          portalPublish(pw, false).catch(function(){}).then(function(){
            if(state && state.settings &&
               state.settings.syncPassword === pw && !syncEnabled())
              return syncPortalPwChangesStep(pw);
          });
        }
      }, 300);
    }
    return;
  }
  syncS.dirty = true;
  syncS.editSeq++;
  clearTimeout(syncS.pushTimer);
  syncS.pushTimer = setTimeout(function(){ syncNow(); }, 300);
}
function syncStart(){
  if(!state) return;
  syncBindOnline();
  syncEnsureMeta();
  if(!syncEnabled()){
    syncSetStatus("off", state.settings.syncManualOff
      ? "المزامنة موقوفة" : "المزامنة مش مفعّلة");
    /* المزامنة موقوفة يدوياً والفتح ده أول فرصة من ساعة ما
       التطبيق اتقفل: تعديل أوفلاين قبل القفل (حذف عميل،
       تغيير كلمة مرور) أو حالة مستوردة متابعتها موقوفة لازم
       المنشور يتصالح معاها دلوقتي، وإلا المحذوف يفضل يدخل
       لحد تعديل جاي. النشر بحمايات الجهاز القديم زي ما هي
       (مش freshSync): ما يمسحش مستند ما يعرفوش ولا يغطي
       على نشر أحدث من جهاز تاني، وبصمة النشر بتخلي تكرار
       الفتح في نفس الجلسة تخطياً رخيصاً */
    if(state.settings.syncPassword &&
       typeof portalPublish === "function"){
      var startPw = state.settings.syncPassword;
      portalPublish(startPw, false, false).catch(function(){})
        .then(function(){
          if(state && state.settings &&
             state.settings.syncPassword === startPw && !syncEnabled())
            return syncPortalPwChangesStep(startPw);
        });
    }
    return;
  }
  if(syncS.running) return;
  syncS.running = true;
  syncHeartbeat(state.settings.syncPassword).catch(function(){});
  syncNow();
  syncS.pollTimer = setInterval(function(){
    if(state && !document.hidden &&
       (Date.now() >= syncS.nextPollAt ||
        syncS.nextPollAt - Date.now() > 65000)) syncNow({ poll:true });
  }, SYNC_POLL_MS);
  syncS.heartTimer = setInterval(function(){
    if(state && syncEnabled() && !document.hidden)
      syncHeartbeat(state.settings.syncPassword).catch(function(){});
  }, SYNC_HEART_MS);
}
function syncStop(){
  /* قفل/إيقاف: دورة شغالة من قبلها ما تطبقش ولا تختم بعدها */
  syncS.stateGen++;
  clearInterval(syncS.pollTimer); clearInterval(syncS.heartTimer);
  clearTimeout(syncS.pushTimer);
  clearTimeout(syncS.portalTimer);
  syncS.pollTimer = syncS.heartTimer = syncS.pushTimer = null;
  syncS.portalTimer = null;
  /* busy ما بتتصفّرش هنا: دورة شغالة وقت القفل بتكمل، وتصفيرها
     كان بيخلي فتح القفل يشغّل دورة تانية معاها في نفس الوقت.
     الدورة نفسها بتحرر busy عند انتهائها (نجاح أو خطأ)، وطلب
     syncNow أثناءها بيتحول لـ rerun بيتنفذ بعدها */
  syncS.running = false; syncS.rerun = false; syncS.rerunFull = false;
  syncS.failCount = 0; syncS.nextPollAt = 0;
  syncS.token = ""; syncS.refresh = ""; syncS.tokenExp = 0;
  syncS.offset = 0;
  syncS.keyCache = {}; syncS.pendingChoice = null; syncS.devices = [];
  /* لقطة الختم فيها نص السجلات كله وكلمات مرور العملاء،
     ومرجع للحالة نفسها: تتمسح مع القفل/الإيقاف زي باقي
     الكاشات، وتتبني من جديد عند الفتح/التشغيل */
  syncS.stampBase = null; syncS.stampBaseState = null;
  syncS.stampSettingsBase = null;
  /* كاش مستندات العملاء (مفاتيحه رقم|باسورد) يتمسح مع
     القفل/الإيقاف زي لقطة الختم */
  if(typeof portalS !== "undefined" && portalS)
    portalS.docCache = {};
  syncS.lastHeartAt = 0; syncS.lastListAt = 0;
}
function syncEnable(password, deviceName){
  if(!state || syncS.toggleBusy) return Promise.resolve(false);
  syncEnsureMeta();
  /* مفيش كلمة مزامنة: وقف قبل أي تعديل في الإعدادات،
     وإلا الإيقاف اليدوي واسم الجهاز يتغيروا في الذاكرة
     ويتحفظوا بصمت مع أول حفظ جاي */
  if(!password && !state.settings.syncPassword){
    syncSetStatus("off",
      "المزامنة وقفت: كلمة الدخول مش الموحدة");
    return Promise.resolve(false);
  }
  syncS.toggleBusy = true;
  var prevOff = state.settings.syncManualOff;
  var prevPw = state.settings.syncPassword;
  var prevName = state.settings.syncDeviceName;
  state.settings.syncManualOff = false;
  if(password) state.settings.syncPassword = password;
  /* الاسم فاضي = يتحدد تلقائياً من نوع الموبايل */
  state.settings.syncDeviceName =
    syncClipName(String(deviceName || "").trim(), 60) || syncAutoDeviceName();
  syncS.token = ""; syncS.refresh = ""; syncS.keyCache = {};
  return persist().then(function(){
    syncS.toggleBusy = false;
    syncStop();
    syncStart();
    return true;
  }, function(){
    /* التفعيل ما اتحفظش (تخزين مليان): ارجع للي قبلها
       وقولها، بدل علم في الذاكرة يضيع مع القفل. علم
       الانشغال يتصفّر دايماً وإلا الزرار يعلّق للأبد،
       والقفل أثناء الحفظ بيخلي state فاضية فمفيش
       استرجاع ولا كراش */
    syncS.toggleBusy = false;
    if(state && state.settings){
      state.settings.syncManualOff = prevOff;
      state.settings.syncPassword = prevPw;
      state.settings.syncDeviceName = prevName;
    }
    syncSetStatus("error",
      "المزامنة ما اتفعّلتش، التخزين مليان");
    if(state && typeof render === "function") render();
    return false;
  });
}
function syncDisable(){
  if(!state || syncS.toggleBusy) return Promise.resolve(false);
  syncS.toggleBusy = true;
  syncEnsureMeta();
  /* إيقاف يدوي بيتحترم عند الدخول الجاي: العلم ده بس، وكلمة
     المرور والانضمام بيفضلوا عشان التفعيل تاني يكمل من مكانه */
  var prevOff2 = state.settings.syncManualOff;
  state.settings.syncManualOff = true;
  syncStop();
  syncSetStatus("off", "المزامنة موقوفة");
  return persist().then(function(){
    syncS.toggleBusy = false;
    if(typeof render === "function") render();
    return true;
  }, function(){
    syncS.toggleBusy = false;
    /* الإيقاف ما اتحفظش: ارجع شغّال زي ما كان وقولها،
       وإلا القفل والفتح يرجّعها من غير ما يعرف. القفل
       أثناء الحفظ بيخلي state فاضية فمفيش كراش */
    if(state && state.settings)
      state.settings.syncManualOff = prevOff2;
    syncSetStatus("error",
      "المزامنة ما وقفتش، التخزين مليان");
    if(state && !prevOff2) syncStart();
    if(state && typeof render === "function") render();
    return false;
  });
}
function syncReturnCheck(){
  /* الرجوع للتطبيق: بص على الجديد فوراً من غير انتظار
     الدورة الجاية ولا تهدئة الفشل، فطلب التجديد أو تغيير
     الباسورد أو تعديل جهاز تاني يبان على طول */
  if(!state || document.hidden) return;
  var nowMs = Date.now();
  var returnGap = nowMs - (syncS.lastReturnAt || 0);
  if(returnGap >= 0 && returnGap < 1500) return;
  syncS.lastReturnAt = nowMs;
  /* خنق معالجة طلبات التجديد/الباسورد 30 ثانية ما يأخرش
     الرجوع: الرجوع حدث صريح والطلب يبان على طول،
     والحماية من الإغراق بتفضل في الفحص الدوري */
  if(typeof portalS !== "undefined" && portalS){
    portalS.lastRenewalAt = 0;
    portalS.lastPwChangeAt = 0;
  }
  if(syncEnabled()){
    syncS.failCount = 0; syncS.nextPollAt = 0;
    syncNow({ poll:true });
  }else if(state.settings && state.settings.syncPassword &&
           typeof portalPublish === "function"){
    var pw = state.settings.syncPassword;
    portalPublish(pw, false).catch(function(){}).then(function(){
      if(state && state.settings &&
         state.settings.syncPassword === pw && !syncEnabled())
        return syncPortalPwChangesStep(pw);
    });
  }
}
document.addEventListener("visibilitychange", function(){
  if(!document.hidden) syncReturnCheck();
});
if(typeof window !== "undefined" && window.addEventListener){
  window.addEventListener("pageshow", syncReturnCheck);
  window.addEventListener("focus", syncReturnCheck);
  /* غلاف الأندرويد بينادي دي في onResume */
  window.__sdReturn = syncReturnCheck;
}

/* ---------- واجهة الإعدادات ---------- */
function syncDevicesHtml(){
  if(!syncEnabled()) return "";
  if(!syncS.devices.length)
    return "";
  var now = syncNowMs(), me = syncDeviceId();
  var nameCounts = {}, suffixCounts = {};
  syncS.devices.forEach(function(d){
    nameCounts[d.name] = (nameCounts[d.name] || 0) + 1;
    var sk = d.name + "|" + String(d.id || "").slice(-4);
    suffixCounts[sk] = (suffixCounts[sk] || 0) + 1;
  });
  return '<div class="title-line" style="margin-top:10px">الأجهزة</div>' +
    syncS.devices.map(function(d){
      /* ساعة جهاز متقدمة: lastSeen مستقبلي بعيد ما يفضلش
         «متصل» للأبد، سماح دقيقتين لفرق الساعة بس */
      var online = d.lastSeen && d.lastSeen <= now + 120000 &&
        (now - d.lastSeen) < SYNC_ONLINE_MS;
      /* جهازين نفس الموديل: رقم قصير يميزهم، ولو آخر 4
         اتكرروا كمان يظهر المعرّف كله بدل سطرين زي بعض */
      var cleanName = Array.from(String(d.name || "")
          .replace(/[\u202A-\u202E\u2066-\u2069\u206A-\u206F\u061C\u0000-\u001F\u007F]/g, " "))
          .slice(0, 80).join("").replace(/\s+/g, " ").trim() || "جهاز";
      var label = cleanName + (nameCounts[d.name] > 1
        ? " #" + (suffixCounts[d.name + "|" +
            String(d.id || "").slice(-4)] > 1
          ? String(d.id || "") : String(d.id || "").slice(-4))
        : "");
      return '<p class="meta">' + (online ? "🟢 " : "⚪ ") + esc(label) +
        (d.id === me ? " (ده)" : "") + " — " +
        (online ? "متصل" : "آخر دخول " + syncFmtWhen(d.lastSeen)) +
        "</p>";
    }).join("");
}
function syncCardHtml(){
  if(!state) return "";
  syncEnsureMeta();
  var s = state.settings, on = syncEnabled();
  var html = '<p class="meta" id="syncStatus">' +
    esc(syncS.statusText) + "</p>";
  if(syncS.pendingChoice && syncS.pendingChoice.decryptFailed){
    html += '<div class="settings-actions">' +
      '<button class="btn btn-primary" type="button" data-action="sync-firstjoin" data-choice="local">بيانات الموبايل ده</button>' +
      "</div>";
  } else if(syncS.pendingChoice){
    html += '<p class="meta">⚠️ الدمج ممكن يكرر عميل</p>' +
      '<div class="settings-actions">' +
      '<button class="btn btn-primary" type="button" data-action="sync-firstjoin" data-choice="merge">ادمج الاتنين</button>' +
      '<button class="btn" type="button" data-action="sync-firstjoin" data-choice="remote">البيانات المتزامنة</button>' +
      '<button class="btn" type="button" data-action="sync-firstjoin" data-choice="local">بيانات الموبايل ده</button>' +
      "</div>";
  }
  html += '<form data-form="sync-settings">' +
    '<div class="field"><label for="syncDev">اسم الجهاز</label>' +
    '<input id="syncDev" name="syncDeviceName" type="text" maxlength="60" ' +
    'placeholder="' + esc(syncAutoDeviceName()) + '" value="' +
    esc(syncDeviceNameEffective()) + '"></div>' +
    '<button class="btn btn-primary btn-block" type="submit">' +
    (on ? "حفظ" : "فعّل المزامنة") + "</button></form>";
  if(on){
    html += '<div class="settings-actions" style="margin-top:10px">' +
      '<button class="btn" type="button" data-action="sync-now">مزامنة دلوقتي</button>' +
      '<button class="btn btn-danger" type="button" data-action="sync-stop">إيقاف المزامنة</button>' +
      "</div>" + syncDevicesHtml();
  }
  return settingsSection("sync", "🔄", "المزامنة والأجهزة", html);
}
document.addEventListener("submit", function(ev){
  var form = ev.target;
  if(!form || !form.getAttribute ||
     form.getAttribute("data-form") !== "sync-settings") return;
  ev.preventDefault();
  if(form.dataset.submitting === "1") return;
  form.dataset.submitting = "1";
  var syncBtn = form.querySelector('[type="submit"]');
  var syncWasFocused = !!syncBtn &&
    document.activeElement === syncBtn;
  if(syncBtn) syncBtn.disabled = true;
  function syncRelease(){
    delete form.dataset.submitting;
    if(syncBtn) syncBtn.disabled = false;
    if(syncWasFocused && syncBtn && syncBtn.focus &&
       form.isConnected !== false &&
       (!document.contains || document.contains(form))){
      try{ syncBtn.focus(); }catch(e){}
    }
    syncWasFocused = false;
  }
  var fd = new FormData(form);
  var syncP;
  try{
    syncP = syncEnable("",
      String(fd.get("syncDeviceName") || ""));
  }catch(e){ syncRelease(); throw e; }
  syncP.then(function(){
      syncRelease();
      if(typeof render === "function") render();
    }, syncRelease);
});
document.addEventListener("click", function(ev){
  var el = ev.target && ev.target.closest
    ? ev.target.closest("[data-action]") : null;
  if(!el) return;
  var action = el.getAttribute("data-action");
  if(action === "sync-now"){
    /* الزرار يتعطّل باين لحد ما المزامنة تخلص، فالضغطة
       التانية ما تبقاش صامتة ولا تعمل مزامنتين فوق بعض */
    if(el.disabled) return;
    el.disabled = true;
    var syncNowDone = function(){
      el.disabled = false;
      if(typeof render === "function") render();
    };
    try{ syncNow().then(syncNowDone, syncNowDone); }
    catch(e){ el.disabled = false; throw e; }
  }
  else if(action === "sync-stop") syncDisable();
  else if(action === "sync-firstjoin"){
    /* كل اختيارات أول انضمام تتعطّل مع بعض لحد ما الاختيار
       يخلص، فما يداسش اختيارين متناقضين ورا بعض */
    if(el.disabled) return;
    var choiceBtns = document.querySelectorAll ?
      document.querySelectorAll('[data-action="sync-firstjoin"]')
      : [el];
    choiceBtns.forEach(function(b){ b.disabled = true; });
    var firstJoinDone = function(){
      choiceBtns.forEach(function(b){ b.disabled = false; });
      if(typeof render === "function") render();
    };
    try{
      syncFirstJoin(el.getAttribute("data-choice") || "merge")
        .then(firstJoinDone, firstJoinDone);
    }catch(e){
      choiceBtns.forEach(function(b){ b.disabled = false; });
      throw e;
    }
  }
});

/* للاختبارات بس */
var __sync = {
  buildPayload:syncBuildPayload, mergePayloads:syncMergePayloads,
  encryptPayload:syncEncryptPayload, decryptBlob:syncDecryptBlob,
  syncNow:syncNow, syncStart:syncStart, syncStop:syncStop,
  firstJoin:syncFirstJoin, enable:syncEnable, disable:syncDisable,
  useLoginPassword:syncUseLoginPassword, enabled:syncEnabled,
  heartbeat:syncHeartbeat, listDevices:syncListDevices,
  status:function(){ return syncS; }, deviceId:syncDeviceId,
  autoDeviceName:syncAutoDeviceName,
  deviceNameEffective:syncDeviceNameEffective,
  applyPayload:syncApplyPayload, recordHash:syncRecordHash,
  stampLocalEdits:syncStampLocalEdits,
  initStampBaseline:function(){
    return syncInitStampBaseline(syncEnsureMeta(), false);
  }
};

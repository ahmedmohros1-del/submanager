/* Social Deals — مزامنة بين الموبايلات (Firebase).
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
  status:"off", statusText:"المزامنة مش مفعّلة — اضغط «فعّل المزامنة» تحت",
  lastSyncAt:0, salt:"", keyCache:{}, pollCount:0,
  failCount:0, nextPollAt:0, onlineBound:false,
  deviceIdCache:"", lastHeartAt:0, lastListAt:0,
  suppressPersist:0, suppressPersistSeen:0, suppressPersistMetaDone:0
};

/* نسخ آمن بحد عمق: حقل إضافي متداخل 20 ألف مستوى من استيراد
   عدائي كان بيوقع JSON.stringify وكل دورة مزامنة بنفس
   RangeError. العمق الطبيعي للسجلات أقل من 10، واللي بعد
   100 بيتبدل null بدل ما يكسر التطبيق. سلوك JSON نفسه
   محفوظ: undefined/دالة تتمسح من كائن وتبقى null في مصفوفة،
   وInfinity/NaN تبقى null */
function syncClone(v, depth){
  depth = depth || 0;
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
  /* بصمة ثابتة مع ترتيب المفاتيح: تغيير الترتيب بس مش تعديل،
     فما يولّدش ختم _u/_by وهمي يكسب على حذف أو تعديل حقيقي */
  return syncStableHash(rec || {}, false, true);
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
    ["payName", "payInstapay", "payWallet"].forEach(function(k){
      if(typeof s[k] !== "string") s[k] = portalPayDefaults[k];
    });
  if(!state._sync || typeof state._sync !== "object" || Array.isArray(state._sync))
    state._sync = {};
  var m = state._sync;
  if(!m.tomb || typeof m.tomb !== "object" || Array.isArray(m.tomb)) m.tomb = {};
  if(typeof m.settingsU !== "number" || !isFinite(m.settingsU)) m.settingsU = 0;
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
function syncAutoDeviceName(){
  /* اسم الجهاز تلقائياً: الشركة والموديل من الأندرويد نفسه،
     أو من User-Agent في المتصفح على قد ما يقدر */
  try{
    if(window.AndroidBridge && AndroidBridge.deviceName){
      var fromAndroid = String(AndroidBridge.deviceName() || "").trim();
      if(fromAndroid) return fromAndroid.slice(0, 60);
    }
  }catch(e){}
  var ua = "";
  try{ ua = String(navigator.userAgent || ""); }catch(e){}
  var m = ua.match(/Android[^;]*;\s*([^;)]+?)(?:\s+Build\/|\))/i);
  if(m && m[1]){
    var model = m[1].trim().replace(/\s+/g, " ");
    if(model && !/^(wv|mobile)$/i.test(model)) return model.slice(0, 60);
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
  ["payName", "payInstapay", "payWallet"].forEach(function(k){
    if(typeof s[k] === "string") part[k] = s[k];
  });
  return part;
}
function syncBuildPayload(stamp){
  var m = syncEnsureMeta();
  var now = syncNowMs(), dev = syncDeviceId();
  var payload = { v:1, settings:syncSettingsPart(),
    _meta:{ tomb:syncClone(m.tomb), settingsU:m.settingsU } };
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
            rec._u = Math.max(now, (num(rec._u) || 0) + 1,
              pendingU ? pendingU + 1 : 0);
            rec._by = dev;
            r._u = rec._u; r._by = rec._by;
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
        if(!seen[id])
          payload._meta.tomb[c][id] = Math.max(now,
            num(payload._meta.tomb[c][id]),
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
       typeof portalPayDefaults !== "undefined" &&
       ["payName", "payInstapay", "payWallet"].every(function(k){
         return payload.settings[k] === portalPayDefaults[k];
       })){
      var legacySettings = syncClone(payload.settings);
      ["payName", "payInstapay", "payWallet"].forEach(function(k){
        delete legacySettings[k];
      });
      if(syncStableHash(legacySettings) === m.baseSettings)
        m.baseSettings = setHash;
    }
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
      byId[id] = { plan:syncClone(pn), fromWinner:fromWinner };
      order.push(id);
      return;
    }
    var a = cur.plan, b = pn;
    /* a من الفائز أو b منه: ختم الباقة الأحدث يكسب،
       وبعده المسعّرة تكسب الصفر، وبعده باقة الفائز */
    var aPu = num(a._pu), bPu = num(b._pu), pickB = null;
    if(aPu !== bPu) pickB = bPu > aPu;
    else if((num(a.price) > 0) !== (num(b.price) > 0))
      pickB = num(b.price) > 0;
    else pickB = fromWinner && !cur.fromWinner;
    if(pickB) byId[id] = { plan:syncClone(b), fromWinner:fromWinner };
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
    if(!entry.fromWinner && !(num(pn.price) > 0) &&
       !(num(pn._pu) > num(winner._u))) return;
    plans.push(pn);
  });
  /* باقة جاهزة بصفر اتزرعت مستقلاً على جهازين بمعرّفين
     مختلفين: لو فيه باقة مسعّرة بنفس المدة، الصفر
     المكررة تتشال بدل ما تبان كأن السعر اتصفّر، ولو
     صفرين جاهزين بنفس الاسم والمدة واحدة بس تفضل */
  var standardName = { 1:"شهر", 3:"3 شهور", 6:"6 شهور", 12:"سنة" };
  plans = plans.filter(function(pn){
    if(num(pn.price) > 0 || pn.durUnit === "days" ||
       standardName[num(pn.durValue)] !== String(pn.name || "").trim() ||
       num(pn.seats) > 0) return true;
    return !plans.some(function(other){
      return other !== pn &&
        syncPlanDurKey(other) === syncPlanDurKey(pn) &&
        (num(other.price) > 0 ||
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
function syncMergePayloads(a, b){
  a = a || {}; b = b || {};
  var out = { v:1, _meta:{ tomb:{}, settingsU:0 } };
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
        dupGroups = Object.create(null), keepers = [];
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
            if(!otherAfterRenewal) wins = rRenewed;
          }
        }
        if(wins){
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
  if(typeof carryPricedPlansAcrossDuplicates === "function")
    carryPricedPlansAcrossDuplicates(out.platforms);
  /* علاقات بين المجموعات: عميل اتحذف بشاهد واشتراكه اتضاف أو
     اتعدل على جهاز تاني في نفس الوقت — الاشتراك ما يفضلش
     يتيم في المالية ومش ظاهر تحت أي عميل. وسجل دفعات بيع
     محذوف بشاهد كده برضه. البيع نفسه يفضل (تاريخ مالي) */
  var mergedCustIds = Object.create(null);
  (out.customers || []).forEach(function(c){ mergedCustIds[c.id] = true; });
  var custTomb = (out._meta.tomb && out._meta.tomb.customers) || {};
  out.subscriptions = (out.subscriptions || []).filter(function(s){
    return !(s.customerId && custTomb[s.customerId] &&
      !mergedCustIds[s.customerId]);
  });
  var mergedSaleIds = Object.create(null);
  (out.sales || []).forEach(function(s){ mergedSaleIds[s.id] = true; });
  var saleTomb = (out._meta.tomb && out._meta.tomb.sales) || {};
  out.salePayLog = (out.salePayLog || []).filter(function(l){
    return !(l.saleId && saleTomb[l.saleId] && !mergedSaleIds[l.saleId]);
  });
  var au = num(a._meta && a._meta.settingsU),
      bu = num(b._meta && b._meta.settingsU);
  out._meta.settingsU = Math.max(au, bu);
  /* تساوي الوقت وإعدادات مختلفة: اختيار ثابت من المحتوى نفسه
     عشان الدمج من أي اتجاه يطلع نفس النتيجة وما يتبادلوش */
  /* إعدادات تالفة النوع (نص/رقم/بوليان من نسخة قديمة أو
     استيراد) ما توقّعش الدمج عند إسناد العملة: الطرف التالف
     يبقى فاضي والسليم من الناحية التانية يكمل */
  var settingsA = syncPlainObject(a.settings),
      settingsB = syncPlainObject(b.settings);
  var pickB = bu > au || (bu === au &&
    syncStable(settingsB) > syncStable(settingsA));
  out.settings = syncClone(pickB ? settingsB : settingsA) ||
    { currency:"جنيه", countryCode:"20" };
  /* إعدادات فاضية/ناقصة من جهاز قديم أحدث في الوقت ما تمسحش
     العملة وكود الدولة اللي عند الجهاز التاني: الخانة الفاضية
     تتملّي من الطرف التاني، والقيمة الحقيقية الأحدث تكسب زي ما هي */
  var otherSettings = pickB ? settingsA : settingsB;
  ["currency", "countryCode", "portalUrl"].forEach(function(k){
    if(!out.settings[k] && otherSettings[k])
      out.settings[k] = otherSettings[k];
  });
  /* طرق الدفع: جهاز قديم إعداداته من غير الخانات ما يمسحش
     اللي عند الجهاز التاني، والخانة الفاضية قصداً ما تتملّيش */
  ["payName", "payInstapay", "payWallet"].forEach(function(k){
    if(typeof out.settings[k] !== "string" &&
       typeof otherSettings[k] === "string")
      out.settings[k] = otherSettings[k];
  });
  /* جهاز قديم إعداداته من غير خانة المتابعة ما يمسحش اختيار
     التشغيل/الإيقاف اللي عند الجهاز التاني */
  if(typeof out.settings.portalEnabled !== "boolean" &&
     typeof otherSettings.portalEnabled === "boolean")
    out.settings.portalEnabled = otherSettings.portalEnabled;
  /* تعادل وقت الإعدادات والمتابعة مختلفة: الإيقاف يكسب،
     فتعادل ما يرجّعش نشر اتقفل قصداً على جهاز تاني */
  if(au === bu &&
     typeof settingsA.portalEnabled === "boolean" &&
     typeof settingsB.portalEnabled === "boolean" &&
     settingsA.portalEnabled !== settingsB.portalEnabled)
    out.settings.portalEnabled = false;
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
  ["payName", "payInstapay", "payWallet"].forEach(function(k){
    if(typeof appliedSettings[k] === "string")
      state.settings[k] = appliedSettings[k];
  });
  m.tomb = syncClone((payload._meta && payload._meta.tomb) || {});
  m.settingsU = num(payload._meta && payload._meta.settingsU);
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
  syncS.salt = pack.salt;
  return syncDeriveKey(password, pack.salt).then(function(key){
    return crypto.subtle.decrypt(
      { name:"AES-GCM", iv:new Uint8Array(b64decode(pack.iv)) },
      key, b64decode(pack.data));
  }).then(function(plain){
    return JSON.parse(new TextDecoder().decode(plain));
  }, function(){ throw new Error("sync-decrypt-failed"); });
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
        if(isFinite(serverMs)){
          var diff = serverMs - Date.now();
          /* الفرق صغّر (الساعة اتصلحت): الفرق القديم الكبير
             ما يفضلش معلّقاً ويزق كل الأوقات لقدام/ورا */
          syncS.offset = Math.abs(diff) > 2000 ? diff : 0;
        }
      }
    }catch(e){}
    return resp.text().then(function(text){
      var json = null;
      try{ json = text ? JSON.parse(text) : null; }catch(e){}
      return { status:resp.status, ok:resp.ok, json:json, text:text };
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
function syncApi(password, path, opts, retried){
  return syncAuth(password).then(function(token){
    opts = opts || {};
    opts.headers = opts.headers || {};
    opts.headers["Authorization"] = "Bearer " + token;
    if(opts.body && !opts.headers["Content-Type"])
      opts.headers["Content-Type"] = "application/json";
    return syncFetch(syncDocBase() + path, opts);
  }).then(function(r){
    if(r.status === 401 && !retried){
      syncS.token = ""; syncS.tokenExp = 0;
      return syncApi(password, path, opts, true);
    }
    return r;
  });
}
function syncGetRemote(password){
  return syncApi(password, "/sync/main", { method:"GET" }).then(function(r){
    if(r.status === 404) return null;
    if(!r.ok) throw new Error("sync-get-failed-" + r.status);
    var fields = (r.json && r.json.fields) || {};
    return { blob:fields.blob && fields.blob.stringValue || "",
      updateTime:r.json && r.json.updateTime || "" };
  });
}
function syncGetRemoteMeta(password){
  /* فحص خفيف: updateTime بس من غير تنزيل الـ blob المشفر كله
     كل 5 ثواني. لو ما اتغيرش، مفيش فك ولا دمج ولا رندر. */
  return syncApi(password, "/sync/main?mask.fieldPaths=updatedAt",
    { method:"GET" }).then(function(r){
    if(r.status === 404) return null;
    if(!r.ok) throw new Error("sync-get-failed-" + r.status);
    return { updateTime:(r.json && r.json.updateTime) || "" };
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
      var wr = r.json && r.json.writeResults && r.json.writeResults[0];
      return { updateTime:(wr && wr.updateTime) || "" };
    }
    if(r.status === 400 || r.status === 409)
      throw new Error("sync-precondition");
    throw new Error("sync-commit-failed-" + r.status);
  });
}
function syncHeartbeat(password){
  if(!state) return Promise.resolve();
  var id = encodeURIComponent(syncDeviceId());
  var body = { fields:{
    name:{ stringValue:syncDeviceNameEffective().slice(0, 60) },
    lastSeen:{ timestampValue:new Date(syncNowMs()).toISOString() }
  } };
  return syncApi(password,
    "/presence/" + id + "?updateMask.fieldPaths=name&updateMask.fieldPaths=lastSeen",
    { method:"PATCH", body:JSON.stringify(body) })
  .then(function(r){
    if(!r.ok) throw new Error("sync-presence-failed-" + r.status);
    syncS.lastHeartAt = Date.now();
  });
}
function syncListDevices(password){
  /* صفحات الحضور كلها: مستندات الأجهزة القديمة ما بتتمسحش
     (إعادة تثبيت = معرّف جديد)، فبعد 100 مستند الجهاز
     الحالي ممكن يبقى في صفحة تانية وما يظهرش أبداً. سقف
     20 صفحة وتوكين مكرر بيوقف، عشان رد تالف ما يلفش للأبد */
  var allDocs = [], seenTokens = Object.create(null);
  function page(token, pagesLeft){
    var path = "/presence?pageSize=100" +
      (token ? "&pageToken=" + encodeURIComponent(token) : "");
    return syncApi(password, path, { method:"GET" }).then(function(r){
      if(!r.ok) throw new Error("sync-presence-list-" + r.status);
      allDocs = allDocs.concat((r.json && r.json.documents) || []);
      var next = r.json && r.json.nextPageToken;
      if(next && pagesLeft > 1 && !seenTokens[next]){
        seenTokens[next] = true;
        return page(next, pagesLeft - 1);
      }
      return allDocs;
    });
  }
  return page("", 20).then(function(docs){
    syncS.devices = docs.map(function(d){
      var f = d.fields || {};
      var parts = String(d.name || "").split("/");
      return {
        id:parts[parts.length - 1] || "",
        name:(f.name && f.name.stringValue) || "جهاز",
        lastSeen:f.lastSeen && f.lastSeen.timestampValue
          ? Date.parse(f.lastSeen.timestampValue) : 0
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
      "البيانات قربت من آخر حجم للمزامنة — اعمل نسخة احتياطية");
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
  m.tomb = syncClone(merged._meta.tomb);
  m.settingsU = num(merged._meta.settingsU);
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
          "فيه بيانات على جهاز تاني — اختار تبدأ بإيه تحت");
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
        "البيانات المتزامنة مش بتتفك بكلمة الدخول — لو بيانات الموبايل ده هي الصح اضغط «بيانات الموبايل ده»");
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
        "المزامنة وقفت: كلمة الدخول لازم تبقى الموحدة — غيّر كلمة مرور الدخول ليها من الإعدادات");
    else if(msg === "sync-decrypt-failed")
      syncSetStatus("error",
        "المزامنة وقفت: كلمة الدخول لازم تبقى الموحدة — غيّر كلمة مرور الدخول ليها من الإعدادات");
    else if(msg === "sync-too-big")
      syncSetStatus("error", "المزامنة وقفت: البيانات أكبر من آخر حجم ليها — اعمل نسخة احتياطية الأول");
    else
      syncSetStatus("error", "المزامنة وقفت — شوف النت، هتحاول تاني لوحدها");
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
      });
      (remotePayload[c] || []).forEach(function(r){
        if(!localIds[r.id]) local._meta.tomb[c][r.id] = now;
      });
    });
    local._meta.settingsU = now;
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
    syncSetStatus("error", "المزامنة وقفت — شوف النت واضغط «مزامنة دلوقتي»");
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
      ? "المزامنة موقوفة — فعّلها من الزرار تحت" : "المزامنة مش مفعّلة — اضغط «فعّل المزامنة» تحت");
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
       Date.now() >= syncS.nextPollAt) syncNow({ poll:true });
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
  syncS.pollTimer = syncS.heartTimer = syncS.pushTimer = null;
  /* busy ما بتتصفّرش هنا: دورة شغالة وقت القفل بتكمل، وتصفيرها
     كان بيخلي فتح القفل يشغّل دورة تانية معاها في نفس الوقت.
     الدورة نفسها بتحرر busy عند انتهائها (نجاح أو خطأ)، وطلب
     syncNow أثناءها بيتحول لـ rerun بيتنفذ بعدها */
  syncS.running = false; syncS.rerun = false; syncS.rerunFull = false;
  syncS.failCount = 0; syncS.nextPollAt = 0;
  syncS.token = ""; syncS.refresh = ""; syncS.tokenExp = 0;
  syncS.offset = 0;
  syncS.keyCache = {}; syncS.pendingChoice = null; syncS.devices = [];
  syncS.lastHeartAt = 0; syncS.lastListAt = 0;
}
function syncEnable(password, deviceName){
  if(!state) return Promise.resolve(false);
  syncEnsureMeta();
  var prevOff = state.settings.syncManualOff;
  var prevPw = state.settings.syncPassword;
  var prevName = state.settings.syncDeviceName;
  state.settings.syncManualOff = false;
  if(password) state.settings.syncPassword = password;
  /* الاسم فاضي = يتحدد تلقائياً من نوع الموبايل */
  state.settings.syncDeviceName =
    String(deviceName || "").trim().slice(0, 60) || syncAutoDeviceName();
  if(!state.settings.syncPassword){
    syncSetStatus("off",
      "المزامنة وقفت: كلمة الدخول لازم تبقى الموحدة — غيّر كلمة مرور الدخول ليها من الإعدادات");
    return Promise.resolve(false);
  }
  syncS.token = ""; syncS.refresh = ""; syncS.keyCache = {};
  return persist().then(function(){
    syncStop();
    syncStart();
    return true;
  }, function(){
    /* التفعيل ما اتحفظش (تخزين مليان): ارجع للي قبلها
       وقولها، بدل علم في الذاكرة يضيع مع القفل */
    state.settings.syncManualOff = prevOff;
    state.settings.syncPassword = prevPw;
    state.settings.syncDeviceName = prevName;
    syncSetStatus("error",
      "المزامنة ما اتفعّلتش — التخزين مليان، فضّي مساحة وحاول تاني");
    if(typeof render === "function") render();
    return false;
  });
}
function syncDisable(){
  if(!state) return Promise.resolve(false);
  syncEnsureMeta();
  /* إيقاف يدوي بيتحترم عند الدخول الجاي: العلم ده بس، وكلمة
     المرور والانضمام بيفضلوا عشان التفعيل تاني يكمل من مكانه */
  var prevOff2 = state.settings.syncManualOff;
  state.settings.syncManualOff = true;
  syncStop();
  syncSetStatus("off", "المزامنة موقوفة — فعّلها من الزرار تحت");
  return persist().then(function(){
    if(typeof render === "function") render();
    return true;
  }, function(){
    /* الإيقاف ما اتحفظش: ارجع شغّال زي ما كان وقولها،
       وإلا القفل والفتح يرجّعها من غير ما يعرف */
    state.settings.syncManualOff = prevOff2;
    syncSetStatus("error",
      "المزامنة ما وقفتش — التخزين مليان، فضّي مساحة وحاول تاني");
    if(!prevOff2) syncStart();
    if(typeof render === "function") render();
    return false;
  });
}
function syncReturnCheck(){
  /* الرجوع للتطبيق: بص على الجديد فوراً من غير انتظار
     الدورة الجاية ولا تهدئة الفشل، فطلب التجديد أو تغيير
     الباسورد أو تعديل جهاز تاني يبان على طول */
  if(!state || document.hidden) return;
  var nowMs = Date.now();
  if(nowMs - (syncS.lastReturnAt || 0) < 1500) return;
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
  var nameCounts = {};
  syncS.devices.forEach(function(d){
    nameCounts[d.name] = (nameCounts[d.name] || 0) + 1;
  });
  return '<div class="title-line" style="margin-top:10px">الأجهزة</div>' +
    syncS.devices.map(function(d){
      var online = d.lastSeen && (now - d.lastSeen) < SYNC_ONLINE_MS;
      /* جهازين نفس الموديل: رقم قصير يميزهم */
      var label = d.name + (nameCounts[d.name] > 1
        ? " #" + String(d.id || "").slice(-4) : "");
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
  var html = '<div class="card settings-card">' +
    settingsHead("🔄", "المزامنة") +
    '<p class="meta" id="syncStatus">' + esc(syncS.statusText) + "</p>";
  if(syncS.pendingChoice && syncS.pendingChoice.decryptFailed){
    html += '<div class="settings-actions">' +
      '<button class="btn btn-primary" type="button" data-action="sync-firstjoin" data-choice="local">بيانات الموبايل ده</button>' +
      "</div>";
  } else if(syncS.pendingChoice){
    html += '<p class="meta">⚠️ الدمج ممكن يكرر عميل.</p>' +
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
  html += '</div>';
  return html;
}
document.addEventListener("submit", function(ev){
  var form = ev.target;
  if(!form || !form.getAttribute ||
     form.getAttribute("data-form") !== "sync-settings") return;
  ev.preventDefault();
  if(form.dataset.submitting === "1") return;
  form.dataset.submitting = "1";
  var syncBtn = form.querySelector('[type="submit"]');
  if(syncBtn) syncBtn.disabled = true;
  function syncRelease(){
    delete form.dataset.submitting;
    if(syncBtn) syncBtn.disabled = false;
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
  if(action === "sync-now") syncNow().then(function(){
    if(typeof render === "function") render();
  });
  else if(action === "sync-stop") syncDisable();
  else if(action === "sync-firstjoin")
    syncFirstJoin(el.getAttribute("data-choice") || "merge")
      .then(function(){ if(typeof render === "function") render(); });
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
  applyPayload:syncApplyPayload, recordHash:syncRecordHash
};

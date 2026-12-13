
"use strict";
/* SubManager — بسيط: حساباتي الرئيسية + عملائي.
   البيانات مشفرة على الجهاز: AES-256-GCM، والمفتاح ملفوف
   بكلمة المرور عبر PBKDF2. تقويم جوجل للحسابات الرئيسية بس.
   البوت الذكي اختياري بمفتاح Gemini أو Groq بتاع المستخدم نفسه،
   وبيتبعت سؤاله وملخص بياناته للمزوّد اللي اختاره لما يسأل بس. */
var PBKDF2_ITER = 310000;
var DB_NAME = "submanager-db", DB_STORE = "kv", VAULT_KEY = "vault";

var vaultRecord = null, dataKey = null, state = null;
var currentView = "home";
var importing = false, idleTimer = null, confirmCallback = null, authMessage = "";
var accSearch = "", custSearch = "";

/* ---------- أدوات ---------- */
function $(s, r){ return (r||document).querySelector(s); }
function $all(s, r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); }
function esc(s){
  return String(s==null?"":s).replace(/[&<>"']/g, function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
  });
}
function uid(){
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2,10);
}
function num(v){ var n = parseFloat(v); return isFinite(n) ? n : 0; }
function toast(msg){
  var t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(function(){ t.classList.remove("show"); }, 2800);
}
function money(n){
  var cur = (state && state.settings.currency) || "جنيه";
  return (Math.round(num(n)*100)/100).toLocaleString("en-US",{maximumFractionDigits:2}) + " " + cur;
}

/* ---------- التواريخ ---------- */
function pad(n){ return (n<10?"0":"")+n; }
function dateStr(d){ return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); }
function todayStr(){ return dateStr(new Date()); }
function parseDate(s){
  if(!s) return null;
  var p = String(s).split("-"); if(p.length!==3) return null;
  var y=+p[0], m=+p[1], d=+p[2];
  if(!isFinite(y)||!isFinite(m)||!isFinite(d)) return null;
  var dt = new Date(y, m-1, d);
  /* تاريخ مستحيل زي 31 فبراير مبيتزحلقش لشهر تاني بصمت */
  if(dt.getFullYear()!==y || dt.getMonth()!==m-1 || dt.getDate()!==d) return null;
  return dt;
}
function inferDuration(start, end){
  for(var k=1;k<=60;k++) if(addMonths(start,k)===end) return {durValue:k,durUnit:"months"};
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
function addDays(dateString, days){
  var d = parseDate(dateString); if(!d) return dateString;
  d.setDate(d.getDate()+days);
  return dateStr(d);
}
function diffDays(fromStr, toStr){
  var a = parseDate(fromStr), b = parseDate(toStr);
  if(!a || !b) return 0;
  return Math.round((b - a)/86400000);
}
function fmtDate(s){
  var d = parseDate(s); if(!d) return "—";
  try{ return d.toLocaleDateString("ar-EG-u-nu-latn",{day:"numeric",month:"long",year:"numeric"}); }
  catch(e){ return s; }
}
function daysText(end){
  if(!parseDate(end)) return "تاريخ مش مظبوط";
  var d = diffDays(todayStr(), end);
  if(d < 0) return "خلص من " + Math.abs(d) + " يوم";
  if(d === 0) return "هيخلص النهاردة";
  if(d === 1) return "هيخلص بكرة";
  return "باقي " + d + " يوم";
}
function daysBadge(end){
  if(!parseDate(end)) return '<span class="badge badge-gray">تاريخ مش مظبوط</span>';
  var d = diffDays(todayStr(), end);
  var cls = d < 0 ? "badge-red" : (d <= 7 ? "badge-amber" : "badge-green");
  return '<span class="badge '+cls+'">'+esc(daysText(end))+"</span>";
}

/* ---------- IndexedDB ---------- */
function idb(){
  return new Promise(function(resolve, reject){
    var req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = function(){ req.result.createObjectStore(DB_STORE); };
    req.onsuccess = function(){ resolve(req.result); };
    req.onerror = function(){ reject(req.error); };
  });
}
function idbGet(key){
  return idb().then(function(db){
    return new Promise(function(resolve, reject){
      var r = db.transaction(DB_STORE,"readonly").objectStore(DB_STORE).get(key);
      r.onsuccess = function(){ resolve(r.result || null); };
      r.onerror = function(){ reject(r.error); };
    });
  });
}
function idbPut(key, value){
  return idb().then(function(db){
    return new Promise(function(resolve, reject){
      var r = db.transaction(DB_STORE,"readwrite").objectStore(DB_STORE).put(value, key);
      r.onsuccess = function(){ resolve(); };
      r.onerror = function(){ reject(r.error); };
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
function deriveKek(password, saltBuf, iterations){
  var iter = Math.round(num(iterations));
  if(!(iter >= 1000 && iter <= 2000000)) iter = PBKDF2_ITER;
  return crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"])
    .then(function(base){
      return crypto.subtle.deriveKey(
        {name:"PBKDF2", salt:saltBuf, iterations:iter, hash:"SHA-256"},
        base, {name:"AES-KW", length:256}, false, ["wrapKey","unwrapKey"]);
    });
}
function wrapDataKey(password){
  var salt = crypto.getRandomValues(new Uint8Array(16));
  return deriveKek(password, salt.buffer).then(function(kek){
    return crypto.subtle.wrapKey("raw", dataKey, kek, "AES-KW").then(function(wrapped){
      return { salt:b64encode(salt.buffer), wrappedKey:b64encode(wrapped) };
    });
  });
}
/* الحفظ بالدور: كل عملية بتاخد لقطة من البيانات لحظة طلبها وبتتنفذ
   بعد اللي قبلها، فحفظين ورا بعض ميكتبوش فوق بعض بترتيب غلط،
   وحفظ قديم مبيكتبش فوق نسخة مستوردة جديدة. */
var lastPersistedJson = null, persistChain = Promise.resolve(), vaultGeneration = 0;
function persist(){
  if(!dataKey || !state || !vaultRecord) return Promise.resolve();
  var snapshot = JSON.stringify(state), key = dataKey,
      record = vaultRecord, gen = vaultGeneration;
  var job = persistChain.then(function(){
    if(gen !== vaultGeneration || record !== vaultRecord) return;
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var plain = new TextEncoder().encode(snapshot);
    return crypto.subtle.encrypt({name:"AES-GCM", iv:iv}, key, plain).then(function(cipher){
      record.iv = b64encode(iv.buffer);
      record.data = b64encode(cipher);
      record.updatedAt = new Date().toISOString();
      return idbPut(VAULT_KEY, record);
    }).then(function(){ lastPersistedJson = snapshot; });
  });
  persistChain = job.catch(function(){});
  return job;
}
function saveAndRender(msg){
  var snapshotAtSave = state ? JSON.stringify(state) : null;
  return persist().then(function(){
    closeModal(); render();
    if(msg) toast(msg);
    return true;
  }).catch(function(){
    /* الحفظ فشل: نرجّع البيانات لآخر نسخة محفوظة فعلاً بدل ما
       الشاشة تقول اتحفظ والبيانات تضيع مع أول قفل، والنافذة
       بتفضل مفتوحة عشان يقدر يحاول تاني من غير تكرار. */
    if(state && snapshotAtSave && JSON.stringify(state) === snapshotAtSave &&
       lastPersistedJson){
      try{ state = JSON.parse(lastPersistedJson); normalizeState(); }catch(e){}
      render();
    }
    toast("حصلت مشكلة أثناء الحفظ، حاول تاني");
    return false;
  });
}
function validateVaultRecord(v){
  if(!v || typeof v !== "object" || Array.isArray(v)) return false;
  if(typeof v.salt !== "string" || typeof v.wrappedKey !== "string" ||
     typeof v.iv !== "string" || typeof v.data !== "string") return false;
  if(v.iterations != null &&
     !(Math.round(num(v.iterations)) === num(v.iterations) &&
       v.iterations >= 1000 && v.iterations <= 2000000)) return false;
  try{
    return b64decode(v.salt).byteLength >= 8 &&
      b64decode(v.wrappedKey).byteLength >= 32 &&
      b64decode(v.iv).byteLength >= 8 && b64decode(v.iv).byteLength <= 32 &&
      b64decode(v.data).byteLength >= 16;
  }catch(e){ return false; }
}

/* ---------- البيانات ---------- */
function seedState(){
  function plat(name, cat, icon, color){
    return { id:uid(), name:name, category:cat, icon:icon, color:color, notes:"", active:true,
      plans:[{ id:uid(), name:"اشتراك", durValue:1, durUnit:"months", price:0, cost:0, seats:null }] };
  }
  return {
    version:1,
    settings:{ currency:"جنيه", countryCode:"20", autoLockMinutes:5,
      aiApiKey:"", aiModel:"gemini-3.5-flash-lite",
      aiProvider:"gemini", groqApiKey:"",
      groqFastModel:"qwen/qwen3.8-27b" },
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
    /* قاموس التعلّم: أسماء الخدمات والعملاء زي ما أحمد بيكتبها،
       والتصحيحات اللي اتعلمها من تعديله أو إلغائه لبطاقة. */
    learn:{ services:{}, customers:{}, corrections:[] }
  };
}
function normalizeState(){
  if(!state || typeof state !== "object" || Array.isArray(state)) state = {};
  if(!state.settings || typeof state.settings !== "object" || Array.isArray(state.settings))
    state.settings = {};
  var st = state.settings;
  if(typeof st.currency !== "string" || !st.currency.trim()) st.currency = "جنيه";
  st.currency = st.currency.trim().slice(0, 20);
  var cc = String(st.countryCode == null ? "20" : st.countryCode).replace(/\D/g, "");
  st.countryCode = (cc && cc.length <= 4) ? cc : "20";
  var lockMins = num(st.autoLockMinutes);
  st.autoLockMinutes = isFinite(lockMins)
    ? Math.max(0, Math.min(1440, Math.round(lockMins))) : 5;
  if(typeof st.aiApiKey !== "string") st.aiApiKey = "";
  /* تذكير النسخة الاحتياطية: تاريخ آخر تصدير ناجح، وتاريخ آخر مرة
     اتأجل فيها التذكير (بيتأجل لبكرة بس). */
  if(typeof st.lastBackupAt !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(st.lastBackupAt))
    st.lastBackupAt = "";
  if(typeof st.backupDismissedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(st.backupDismissedOn))
    st.backupDismissedOn = "";
  /* النموذج الخفيف أسرع بكتير في الرد، فبنرحّل أي قيمة قديمة محفوظة ليه.
     الحقل في الإعدادات لسه قابل للتعديل لأي نموذج تاني يختاره المستخدم. */
  var savedModel = cleanAiToken(st.aiModel).replace(/^models\//, "");
  /* الترحيل من النموذج القديم بس: أي نموذج تاني كتبه المستخدم بنفسه
     في الإعدادات (حتى لو هو نموذج الذكي) بيتحفظ زي ما هو بعد القفل. */
  /* الافتراضي للنماذج القديمة بس؛ أي نموذج كتبه أحمد بنفسه بيفضل زي ما هو. */
  st.aiModel = (!savedModel || savedModel === "gemini-2.5-flash")
    ? "gemini-3.5-flash-lite" : savedModel;
  if(st.aiProvider !== "groq") st.aiProvider = "gemini";
  if(typeof st.aiProviderPicked !== "boolean") st.aiProviderPicked = false;
  if(typeof st.groqApiKey !== "string") st.groqApiKey = "";
  var savedGroqFastModel = cleanAiToken(st.groqFastModel);
  st.groqFastModel = !savedGroqFastModel
    ? "qwen/qwen3.8-27b" : savedGroqFastModel;
  function objs(list){
    return (Array.isArray(list) ? list : []).filter(function(x){
      return x && typeof x === "object" && !Array.isArray(x);
    });
  }
  function str(v){ return typeof v === "string" ? v : (v == null ? "" : String(v)); }
  function nonNeg(v){ return Math.max(0, num(v)); }
  function seatsVal(v){
    var n = Math.round(num(v));
    return v == null || !(n >= 1) ? null : Math.min(1000, n);
  }
  state.platforms = objs(state.platforms).map(function(p){
    p.id = str(p.id) || uid();
    p.name = str(p.name).trim() || "منصة";
    p.icon = str(p.icon); p.color = str(p.color); p.notes = str(p.notes);
    p.category = str(p.category);
    if(p.active !== false) p.active = true;
    p.plans = objs(p.plans).map(function(pl){
      pl.id = str(pl.id) || uid();
      pl.name = str(pl.name).trim() || "اشتراك";
      pl.durValue = num(pl.durValue) > 0 ? num(pl.durValue) : 1;
      pl.durUnit = pl.durUnit === "days" ? "days" : "months";
      pl.price = nonNeg(pl.price); pl.cost = nonNeg(pl.cost);
      pl.seats = seatsVal(pl.seats);
      return pl;
    });
    return p;
  });
  state.customers = objs(state.customers).map(function(c){
    c.id = str(c.id) || uid();
    c.name = str(c.name).trim() || "عميل";
    c.phone = str(c.phone); c.notes = str(c.notes);
    return c;
  });
  /* قاموس التعلّم: بيتحفظ مع البيانات، وبيتنضف لو بايظ. */
  if(!state.learn || typeof state.learn !== "object" || Array.isArray(state.learn))
    state.learn = {};
  if(!state.learn.services || typeof state.learn.services !== "object" || Array.isArray(state.learn.services))
    state.learn.services = {};
  if(!state.learn.customers || typeof state.learn.customers !== "object" || Array.isArray(state.learn.customers))
    state.learn.customers = {};
  if(!Array.isArray(state.learn.corrections)) state.learn.corrections = [];
  state.accounts = objs(state.accounts).map(function(a){
    a.id = str(a.id) || uid();
    a.name = str(a.name).trim() || "حساب";
    a.platformId = str(a.platformId); a.platformName = str(a.platformName);
    a.email = str(a.email); a.notes = str(a.notes);
    a.start = str(a.start); a.end = str(a.end);
    a.seats = seatsVal(a.seats);
    a.renewalCost = nonNeg(a.renewalCost);
    a.status = a.status === "paused" ? "paused" : "active";
    return a;
  });
  state.subscriptions = objs(state.subscriptions).map(function(x){
    x.id = str(x.id) || uid();
    x.customerId = str(x.customerId); x.customerName = str(x.customerName);
    x.platformId = str(x.platformId); x.platformName = str(x.platformName);
    x.planId = str(x.planId); x.planName = str(x.planName);
    x.start = str(x.start); x.end = str(x.end);
    x.price = nonNeg(x.price); x.cost = nonNeg(x.cost); x.paid = nonNeg(x.paid);
    x.durValue = num(x.durValue) > 0 ? num(x.durValue) : 1;
    x.durUnit = x.durUnit === "days" ? "days" : "months";
    x.status = x.status === "cancelled" ? "cancelled" : "active";
    if(x.accountId === undefined) x.accountId = null;
    x.notes = str(x.notes); x.ref = str(x.ref);
    x.history = objs(x.history).map(function(h){
      h.date = str(h.date); h.type = str(h.type);
      h.price = nonNeg(h.price); h.cost = nonNeg(h.cost); h.paid = nonNeg(h.paid);
      return h;
    });
    return x;
  });
  state.expenses = objs(state.expenses);
  /* سجل التدريب: آخر 200 حالة بس، وبيتحفظ مع البيانات المشفّرة */
  state.cases = objs(state.cases).slice(-200);
  /* المبيعات: خانة جديدة، ولو مش موجودة في بيانات قديمة بتفتح فاضية
     من غير ما تلمس أي حاجة موجودة. */
  state.sales = objs(state.sales).map(function(x){
    x.id = str(x.id); x.date = str(x.date);
    x.customerName = str(x.customerName); x.service = str(x.service);
    x.notes = str(x.notes);
    x.amount = nonNeg(x.amount); x.paid = nonNeg(x.paid);
    return x;
  });
  state.templates = objs(state.templates);
}
function findPlatform(id){ return state.platforms.filter(function(p){return p.id===id;})[0] || null; }
function findCustomer(id){ return state.customers.filter(function(c){return c.id===id;})[0] || null; }
function findSub(id){ return state.subscriptions.filter(function(s){return s.id===id;})[0] || null; }
function findAccount(id){ return state.accounts.filter(function(a){return a.id===id;})[0] || null; }
function accountPlatformName(a){
  var p = findPlatform(a.platformId);
  return p ? p.name : (a.platformName || "منصة");
}
function subPlatformName(s){
  var p = findPlatform(s.platformId);
  return p ? p.name : (s.platformName || "منصة");
}
function subActive(s){ return s.status !== "cancelled" && !!parseDate(s.end) && diffDays(todayStr(), s.end) >= 0; }
function accountOccupancy(accountId, excludeSubId){
  return state.subscriptions.filter(function(s){
    return s.accountId===accountId && s.id!==excludeSubId && subActive(s);
  }).length;
}
/* اسم المنصة بصيغته المسجلة: «يوتيوب» بترجع YouTube Premium
   المسجلة بدل ما تعمل منصة تانية منفصلة بنفس المعنى. */
function canonicalPlatformName(name){
  var typed = String(name||"").trim();
  if(!typed || !state) return typed;
  var q = normalizeChatText(typed);
  var exact = state.platforms.filter(function(p){
    return normalizeChatText(p.name) === q;
  })[0];
  if(exact) return exact.name;
  var hits = [];
  PLATFORM_ALIASES.forEach(function(pair){
    if(q !== pair[0] && q !== pair[1]) return;
    state.platforms.forEach(function(p){
      if(normalizeChatText(p.name).indexOf(pair[1]) >= 0 &&
         hits.indexOf(p) < 0) hits.push(p);
    });
  });
  return hits.length === 1 ? hits[0].name : typed;
}
function ensurePlatform(name){
  name = canonicalPlatformName(name);
  var found = state.platforms.filter(function(p){
    return normalizeChatText(p.name) === normalizeChatText(name);
  })[0];
  if(found){ found.active = true; return found; }
  var st = originalPlatformStyle(name);
  var p = { id:uid(), name:name, category:"", icon:st ? st.icon : "",
    color:st ? st.color : "#0e7a5f", notes:"", active:true, plans:[] };
  state.platforms.push(p);
  return p;
}
function ensurePlan(platform){
  if(!Array.isArray(platform.plans)) platform.plans = [];
  if(!platform.plans.length){
    platform.plans.push({ id:uid(), name:"اشتراك", durValue:1, durUnit:"months", price:0, cost:0, seats:null });
  }
  return platform.plans[0];
}
function platformSuggestions(){
  var names = [];
  state.platforms.forEach(function(p){ if(names.indexOf(p.name)<0) names.push(p.name); });
  state.accounts.forEach(function(a){
    var n = accountPlatformName(a);
    if(names.indexOf(n)<0) names.push(n);
  });
  return '<datalist id="platList">'+names.map(function(n){
    return '<option value="'+esc(n)+'">';
  }).join("")+"</datalist>";
}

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
  { keys:["game","العاب","ألعاب"], icon:"🎮", color:"#0e7a5f" }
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
function platformTile(name, small){
  var st = originalPlatformStyle(name);
  var icon = st ? st.icon
    : (String(name||"").trim() ? String(name).trim().charAt(0).toUpperCase() : "🎬");
  var color = st ? st.color : "#0e7a5f";
  if(state){
    var p = state.platforms.filter(function(x){
      return x.name.trim().toLowerCase() === String(name||"").trim().toLowerCase();
    })[0];
    if(p){
      if(p.icon) icon = p.icon;
      if(p.color && /^#[0-9a-fA-F]{6}$/.test(p.color) &&
         (!st || p.color.toLowerCase() !== "#0e7a5f")) color = p.color;
    }
  }
  return '<span class="plat-tile'+(small?" sm":"")+'" aria-hidden="true"'+
    ' style="background:'+esc(color)+'22">'+esc(icon)+"</span>";
}
function customerAvatar(name){
  var letter = String(name||"؟").trim().charAt(0) || "؟";
  return '<span class="avatar" aria-hidden="true">'+esc(letter)+"</span>";
}

/* ---------- الدخول والقفل ---------- */
function showAuth(){
  $("#app").classList.add("hidden");
  var auth = $("#auth"); auth.classList.remove("hidden");
  var msg = authMessage ? '<div class="ok-box">'+esc(authMessage)+"</div>" : "";
  authMessage = "";
  if(!vaultRecord){
    auth.innerHTML =
    '<div class="auth-wrap"><div class="auth-card">'+
      "<h1>🔐 SubManager</h1>"+
      '<p class="sub">حساباتك وعملاؤك، على جهازك بس ومشفرين.</p>'+ msg +
      '<form data-form="setup">'+
        '<div class="field"><label for="setupPw">اعمل كلمة مرور</label>'+
        '<input id="setupPw" name="password" type="password" autocomplete="new-password" required minlength="6"></div>'+
        '<div class="field"><label for="setupPw2">اكتبها تاني</label>'+
        '<input id="setupPw2" name="password2" type="password" autocomplete="new-password" required></div>'+
        '<div id="authError"></div>'+
        '<div class="warn-box">⚠️ لو نسيت كلمة المرور، بياناتك مش هترجع. اكتبها في مكان آمن.</div>'+
        '<button class="btn btn-primary btn-big" type="submit">ابدأ</button>'+
      "</form>"+
      '<button class="btn btn-block" type="button" data-action="import-backup" style="margin-top:14px">عندي نسخة احتياطية</button>'+
    "</div></div>";
  } else {
    auth.innerHTML =
    '<div class="auth-wrap"><div class="auth-card">'+
      "<h1>🔐 SubManager</h1>"+
      '<p class="sub">اكتب كلمة المرور عشان تفتح.</p>'+ msg +
      '<form data-form="unlock">'+
        '<div class="field"><label for="unlockPw">كلمة المرور</label>'+
        '<input id="unlockPw" name="password" type="password" autocomplete="current-password" required></div>'+
        '<div id="authError"></div>'+
        '<button class="btn btn-primary btn-big" type="submit">افتح</button>'+
      "</form>"+
      '<button class="btn btn-block" type="button" data-action="import-backup" style="margin-top:14px">استيراد نسخة احتياطية</button>'+
    "</div></div>";
  }
}
function authError(text){
  var el = $("#authError");
  if(el) el.innerHTML = '<div class="error-box">'+esc(text)+"</div>";
}
function setupVault(password){
  return crypto.subtle.generateKey({name:"AES-GCM", length:256}, true, ["encrypt","decrypt"])
    .then(function(key){
      dataKey = key; state = seedState();
      return wrapDataKey(password);
    }).then(function(w){
      vaultRecord = { v:1, kdf:"PBKDF2-SHA256", iterations:PBKDF2_ITER,
        salt:w.salt, wrappedKey:w.wrappedKey, iv:"", data:"",
        createdAt:new Date().toISOString() };
      return persist();
    }).then(function(){ lastPersistedJson = JSON.stringify(state); });
}
function unlockVault(password){
  return deriveKek(password, b64decode(vaultRecord.salt),
    vaultRecord.iterations).then(function(kek){
    return crypto.subtle.unwrapKey("raw", b64decode(vaultRecord.wrappedKey), kek, "AES-KW",
      {name:"AES-GCM", length:256}, true, ["encrypt","decrypt"]);
  }).then(function(key){
    dataKey = key;
    return crypto.subtle.decrypt({name:"AES-GCM", iv:new Uint8Array(b64decode(vaultRecord.iv))},
      key, b64decode(vaultRecord.data));
  }).then(function(plain){
    var parsed = JSON.parse(new TextDecoder().decode(plain));
    if(!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      throw new Error("corrupt-data");
    state = parsed;
    normalizeState();
    lastPersistedJson = JSON.stringify(state);
  });
}
function enterApp(){
  $("#auth").classList.add("hidden");
  $("#auth").innerHTML = "";
  $("#app").classList.remove("hidden");
  currentView = "home";
  accSearch = ""; custSearch = "";
  closeChat(true);
  render(); resetIdle();
}
function lockApp(){
  dataKey = null; state = null;
  accSearch = ""; custSearch = "";
  closeChat(true);
  closeModal(); clearTimeout(idleTimer);
  $("#view").innerHTML = "";
  showAuth();
}
function resetIdle(){
  clearTimeout(idleTimer);
  if(!state) return;
  var mins = num(state.settings.autoLockMinutes);
  if(mins > 0) idleTimer = setTimeout(function(){ if(state && !importing) lockApp(); }, mins*60000);
}
document.addEventListener("pointerdown", resetIdle, true);
document.addEventListener("keydown", resetIdle, true);
document.addEventListener("visibilitychange", function(){
  if(document.hidden && state && !importing) lockApp();
});
window.addEventListener("pagehide", function(){ if(state && !importing) lockApp(); });

/* ---------- نافذة ---------- */
function openModal(title, bodyHtml){
  $("#modalRoot").innerHTML =
    '<div class="modal-back"><div class="modal" role="dialog" aria-label="'+esc(title)+'">'+
      '<div class="modal-head"><h2>'+esc(title)+'</h2>'+
      '<button class="icon-btn" type="button" data-action="close-modal" aria-label="إغلاق">✕</button></div>'+
      bodyHtml +
    "</div></div>";
  var first = $(".modal input, .modal select, .modal textarea");
  if(first && window.innerWidth > 640) first.focus();
}
function closeModal(){ $("#modalRoot").innerHTML = ""; confirmCallback = null; }
function openConfirm(title, text, okLabel, cb){
  confirmCallback = cb;
  openModal(title, "<p>"+esc(text)+"</p>"+
    '<div class="actions">'+
      '<button class="btn btn-danger" type="button" data-action="confirm-ok">'+esc(okLabel)+"</button>"+
      '<button class="btn" type="button" data-action="close-modal">إلغاء</button>'+
    "</div>");
}

/* ---------- واتساب ---------- */
function normalizePhone(raw){
  var digits = String(raw||"").replace(/\D/g,"");
  if(!digits) return "";
  if(digits.indexOf("00")===0) digits = digits.slice(2);
  var cc = String((state && state.settings.countryCode) || "20").replace(/\D/g,"");
  if(!cc || cc.length > 4) cc = "20";
  if(digits.charAt(0)==="0") digits = cc + digits.slice(1);
  else if(cc && digits.indexOf(cc)!==0 && digits.length<=11) digits = cc + digits;
  return digits;
}
function waRenewLink(customer, sub){
  var n = normalizePhone(customer.phone);
  if(!n || n.length < 8 || n.length > 15) return "";
  var expired = parseDate(sub.end) && diffDays(todayStr(), sub.end) < 0;
  var text = "أهلاً " + customer.name + " 👋\n" +
    "اشتراكك في " + subPlatformName(sub) +
    (expired ? " خلص يوم " : " هيخلص يوم ") + fmtDate(sub.end) + ".\n" +
    "تحب تجدد بـ " + money(sub.price) + "؟ رد عليا وأنا أجهزهولك على طول.";
  return "https://wa.me/" + n + "?text=" + encodeURIComponent(text);
}

/* ---------- تقويم جوجل (الحسابات الرئيسية بس) ---------- */
function calendarTitle(a){ return "انتهاء حساب " + accountPlatformName(a) + " — " + a.name; }
function calendarDetails(a){
  var used = accountOccupancy(a.id, null);
  var lines = ["الحساب: " + a.name, "المنصة: " + accountPlatformName(a)];
  if(a.email) lines.push("البريد: " + a.email);
  lines.push(a.seats ? "مشغول " + used + " من " + a.seats + " مكان" : used + " عميل عليه");
  if(num(a.renewalCost)>0) lines.push("تكلفة التجديد: " + money(a.renewalCost));
  lines.push("هيخلص يوم: " + fmtDate(a.end));
  if(a.notes) lines.push("ملاحظة: " + a.notes);
  return lines.join("\n");
}
function compactDate(s){ return String(s||"").replace(/-/g,""); }
function googleCalendarUrl(a){
  return "https://calendar.google.com/calendar/render?action=TEMPLATE" +
    "&text=" + encodeURIComponent(calendarTitle(a)) +
    "&dates=" + compactDate(a.end) + "/" + compactDate(addDays(a.end,1)) +
    "&details=" + encodeURIComponent(calendarDetails(a));
}
function icsEscape(text){
  return String(text==null?"":text).replace(/\\/g,"\\\\")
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
  return d.getUTCFullYear()+pad(d.getUTCMonth()+1)+pad(d.getUTCDate())+
    "T"+pad(d.getUTCHours())+pad(d.getUTCMinutes())+pad(d.getUTCSeconds())+"Z";
}
function buildIcs(accounts){
  var lines = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//SubManager//Master Accounts//AR",
    "CALSCALE:GREGORIAN","METHOD:PUBLISH",
    "X-WR-CALNAME:" + icsEscape("انتهاء حساباتي — SubManager")];
  accounts.forEach(function(a){
    lines.push("BEGIN:VEVENT",
      "UID:" + a.id + "@submanager",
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
function downloadFile(content, filename, type){
  var blob = new Blob([content], {type:type});
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
}
function exportIcs(){
  var accounts = state.accounts.filter(function(a){
    return a.status !== "paused" && diffDays(todayStr(), a.end) >= -7;
  }).sort(function(a,b){ return a.end<b.end?-1:1; });
  if(!accounts.length){
    toast("مفيش حسابات رئيسية لسه — ضيف حساب الأول");
    return;
  }
  downloadFile(buildIcs(accounts), "submanager-accounts-" + todayStr() + ".ics",
    "text/calendar;charset=utf-8");
  toast("نزل الملف ✅ استورده في تقويم جوجل وهيجيلك تنبيه قبل كل حساب ما يخلص");
}
function exportTestAlarm(){
  var now = new Date();
  var start = new Date(now.getTime() + 61*60000);
  var end = new Date(start.getTime() + 10*60000);
  var lines = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//SubManager//Test Alarm//AR",
    "CALSCALE:GREGORIAN","METHOD:PUBLISH",
    "X-WR-CALNAME:" + icsEscape("تجربة إنذار SubManager"),
    "BEGIN:VEVENT",
    "UID:test-alarm-" + now.getTime() + "@submanager",
    "DTSTAMP:" + utcStamp(now),
    "DTSTART:" + utcStamp(start),
    "DTEND:" + utcStamp(end),
    "SUMMARY:" + icsEscape("تجربة إنذار SubManager 🔔"),
    "DESCRIPTION:" + icsEscape("لو التنبيه ده وصلك، يبقى الإنذار شغال تمام."),
    "BEGIN:VALARM","ACTION:DISPLAY",
    "DESCRIPTION:" + icsEscape("تجربة إنذار SubManager 🔔 — الإنذار شغال!"),
    "TRIGGER:-PT1M","END:VALARM","END:VEVENT","END:VCALENDAR"];
  downloadFile(lines.map(foldIcsLine).join("\r\n") + "\r\n",
    "submanager-test-alarm.ics", "text/calendar;charset=utf-8");
  var alarmAt = new Date(now.getTime() + 60*60000);
  var timeText;
  try{ timeText = alarmAt.toLocaleTimeString("ar-EG-u-nu-latn",{hour:"numeric",minute:"2-digit"}); }
  catch(e){ timeText = pad(alarmAt.getHours()) + ":" + pad(alarmAt.getMinutes()); }
  openModal("🔔 تجربة إنذار بعد ساعة",
    '<div class="ok-box">الملف نزل ✅ التنبيه هيجيلك الساعة <strong>'+esc(timeText)+"</strong>.</div>"+
    "<p>استورد الملف في تقويم جوجل: افتح calendar.google.com ← ⚙️ الإعدادات ← "+
    "استيراد وتصدير ← استيراد ← اختر الملف.</p>"+
    '<div class="warn-box">⚠️ من غير خطوة الاستيراد دي، التنبيه مش هييجي.</div>'+
    '<button class="btn btn-primary btn-big" type="button" data-action="close-modal">تمام</button>');
}

/* ---------- الشات: مساعد محلي بيجاوب من البيانات اللي على الجهاز ---------- */
var chatMessages = [], chatOpen = false;

function normalizeChatText(s){
  s = String(s == null ? "" : s).toLowerCase();
  s = s.replace(/[\u064B-\u0652\u0670\u0640]/g, "");
  s = s.replace(/[\u0660-\u0669]/g, function(c){ return String(c.charCodeAt(0) - 0x0660); });
  s = s.replace(/[\u06F0-\u06F9]/g, function(c){ return String(c.charCodeAt(0) - 0x06F0); });
  s = s.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
       .replace(/ؤ/g, "و").replace(/ئ/g, "ي");
  s = s.replace(/[؟?.,،؛;:!()\[\]{}"'«»]/g, " ");
  return s.replace(/\s+/g, " ").trim();
}
function hasAny(q, phrases){
  for(var i=0;i<phrases.length;i++) if(q.indexOf(phrases[i]) >= 0) return true;
  return false;
}
function chatRange(from, to, label){ return { from:from, to:to, label:label }; }
function chatDay(date, label){
  return { from:date, to:date, label:label || ("يوم " + fmtDate(date)) };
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
function parseChatDate(q){
  var today = todayStr(), m, d;
  // من يوم كذا ليوم كذا / من 5/12 لحد 10/12
  m = q.match(/من\s+(?:يوم\s+)?(\d{1,2})(?:[\/\-](\d{1,2}))?\s+(?:ليوم|لحد\s+يوم|الي\s+يوم|لحد|الي|حتي|ل)\s+(?:يوم\s+)?(\d{1,2})(?:[\/\-](\d{1,2}))?/);
  if(m){
    var nowD = new Date();
    var m1 = m[2] ? +m[2] : nowD.getMonth()+1;
    var m2 = m[4] ? +m[4] : m1;
    var fromD = makeDateStr(nowD.getFullYear(), m1, +m[1]);
    var toD = makeDateStr(nowD.getFullYear(), m2, +m[3]);
    if(fromD && toD){
      if(toD < fromD) toD = addMonths(toD, m2 < m1 ? 12 : 1);
      return chatRange(fromD, toD,
        "من " + fmtDate(fromD) + " لحد " + fmtDate(toD));
    }
    return { invalid:true };
  }
  // تاريخ صريح: 20/12 أو 20-12-2026
  m = q.match(/(?:^|\s)(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?(?:\s|$)/);
  if(m){
    var y = m[3] ? +m[3] : new Date().getFullYear();
    if(y < 100) y += 2000;
    d = makeDateStr(y, +m[2], +m[1]);
    return d ? chatDay(d) : { invalid:true };
  }
  // يوم + اسم شهر: 20 ديسمبر / ديسمبر 20
  var months = ["يناير","فبراير","مارس","ابريل","مايو","يونيو","يوليو","اغسطس",
    "سبتمبر","اكتوبر","نوفمبر","ديسمبر"];
  for(var mi=0; mi<months.length; mi++){
    var re1 = new RegExp("(?:يوم\\s+)?(\\d{1,2})\\s+" + months[mi] + "(?:\\s+(\\d{4}))?");
    var re2 = new RegExp(months[mi] + "\\s+(\\d{1,2})(?:\\s+(\\d{4}))?");
    m = q.match(re1) || q.match(re2);
    if(m){
      var yy = m[2] ? +m[2] : new Date().getFullYear();
      d = makeDateStr(yy, mi+1, +m[1]);
      if(!d) return { invalid:true };
      if(!m[2] && d < today) d = makeDateStr(yy+1, mi+1, +m[1]);
      return chatDay(d);
    }
  }
  if(hasAny(q, ["بعد بكره","بعد غد"])) return chatDay(addDays(today,2), "بعد بكره (" + fmtDate(addDays(today,2)) + ")");
  if(hasAny(q, ["امبارح","الامس"])) return chatDay(addDays(today,-1), "امبارح (" + fmtDate(addDays(today,-1)) + ")");
  if(hasAny(q, ["النهارده","انهارده","اليوم"])) return chatDay(today, "النهارده (" + fmtDate(today) + ")");
  if(hasAny(q, ["بكره","غدا"])) return chatDay(addDays(today,1), "بكره (" + fmtDate(addDays(today,1)) + ")");

  // المثنى قبل المفرد عشان «أسبوعين» متتقراش أسبوع
  if(hasAny(q, ["خلال اسبوعين"]))
    return chatRange(today, addDays(today,14),
      "خلال أسبوعين (من " + fmtDate(today) + " لحد " + fmtDate(addDays(today,14)) + ")");
  if(hasAny(q, ["خلال شهرين"]))
    return chatRange(today, addMonths(today,2),
      "خلال شهرين (من " + fmtDate(today) + " لحد " + fmtDate(addMonths(today,2)) + ")");
  if(hasAny(q, ["خلال يومين"]))
    return chatRange(today, addDays(today,2),
      "خلال يومين (من " + fmtDate(today) + " لحد " + fmtDate(addDays(today,2)) + ")");
  if(hasAny(q, ["بعد اسبوعين"])) return chatDay(addDays(today,14));
  if(hasAny(q, ["بعد شهرين"])) return chatDay(addMonths(today,2));
  if(hasAny(q, ["بعد يومين"])) return chatDay(addDays(today,2));
  // المثنى لوحده من غير خلال/بعد = الفترة الجاية كلها
  if(hasAny(q, ["اسبوعين"]))
    return chatRange(today, addDays(today,14),
      "خلال أسبوعين (من " + fmtDate(today) + " لحد " + fmtDate(addDays(today,14)) + ")");
  if(hasAny(q, ["شهرين"]))
    return chatRange(today, addMonths(today,2),
      "خلال شهرين (من " + fmtDate(today) + " لحد " + fmtDate(addMonths(today,2)) + ")");
  if(hasAny(q, ["يومين"]))
    return chatRange(today, addDays(today,2),
      "خلال يومين (من " + fmtDate(today) + " لحد " + fmtDate(addDays(today,2)) + ")");
  // فترات: خلال كذا يوم / خلال أسبوع / خلال شهر
  m = q.match(/خلال\s+(\d+)\s*(يوم|ايام)/);
  if(m){
    var n = Math.max(0, Math.min(366, +m[1]));
    return chatRange(today, addDays(today,n),
      "خلال " + n + " يوم (من " + fmtDate(today) + " لحد " + fmtDate(addDays(today,n)) + ")");
  }
  if(hasAny(q, ["الاسبوع الجاي","الاسبوع القادم","الاسبوع اللي جاي"])){
    var nowW = new Date();
    var sinceSat = (nowW.getDay() + 1) % 7;          /* الأسبوع بيبدأ السبت */
    var nextSat = addDays(today, 7 - sinceSat);
    return chatRange(nextSat, addDays(nextSat,6),
      "الأسبوع الجاي (من " + fmtDate(nextSat) + " لحد " + fmtDate(addDays(nextSat,6)) + ")");
  }
  if(hasAny(q, ["خلال اسبوع","الاسبوع ده","الاسبوع الحالي","اسبوع كامل"]))
    return chatRange(today, addDays(today,7),
      "الأسبوع ده (من " + fmtDate(today) + " لحد " + fmtDate(addDays(today,7)) + ")");
  if(hasAny(q, ["الاسبوع اللي فات","الاسبوع الماضي"]))
    return chatRange(addDays(today,-7), addDays(today,-1),
      "الأسبوع اللي فات (من " + fmtDate(addDays(today,-7)) + " لحد " + fmtDate(addDays(today,-1)) + ")");
  if(hasAny(q, ["خلال شهر"]))
    return chatRange(today, addMonths(today,1),
      "خلال شهر (من " + fmtDate(today) + " لحد " + fmtDate(addMonths(today,1)) + ")");

  // بعد كذا يوم = يوم محدد
  m = q.match(/بعد\s+(\d+)\s*(يوم|ايام)/);
  if(m) return chatDay(addDays(today, Math.min(366, +m[1])));
  if(hasAny(q, ["بعد اسبوع"])) return chatDay(addDays(today,7));
  if(hasAny(q, ["بعد شهر"])) return chatDay(addMonths(today,1));
  if(hasAny(q, ["اخر الشهر"])) return chatDay(endOfMonthStr(today), "آخر الشهر (" + fmtDate(endOfMonthStr(today)) + ")");

  // أيام الأسبوع
  var weekdays = [
    [0,["الاحد"]],[1,["الاثنين","الاتنين"]],[2,["الثلاثاء","التلات","الثلاثا"]],
    [3,["الاربعاء","الاربع","الاربعا"]],[4,["الخميس"]],[5,["الجمعه"]],[6,["السبت"]]
  ];
  var tokens = q.split(" ");
  for(var wi=0; wi<weekdays.length; wi++){
    var names = weekdays[wi][1], found = false;
    for(var ni=0; ni<names.length; ni++) if(tokens.indexOf(names[ni]) >= 0) found = true;
    if(found){
      var diff;
      if(hasAny(q, ["اللي فات","الماضي","الماضيه","اللي عدي"])){
        diff = -((new Date().getDay() - weekdays[wi][0] + 7) % 7);
        if(diff === 0) diff = -7;
      } else {
        diff = (weekdays[wi][0] - new Date().getDay() + 7) % 7;
        if(diff === 0 && hasAny(q, ["الجاي","القادم","اللي جاي","الجايه"])) diff = 7;
      }
      return chatDay(addDays(today, diff));
    }
  }

  // يوم كذا من الشهر (لو فات يبقى الشهر الجاي)
  m = q.match(/(?:^|\s)(?:يوم|بتاريخ)\s+(\d{1,2})(?:\s|$)/);
  if(!m && hasAny(q, ["يخلص","ينتهي","موعد","ميعاد","انتهاء"]))
    m = q.match(/(?:^|\s)(\d{1,2})(?:\s|$)/);
  if(m && +m[1] >= 1 && +m[1] <= 31){
    var now = new Date();
    d = makeDateStr(now.getFullYear(), now.getMonth()+1, +m[1]);
    if(!d){
      // يوم 31 في شهر قصير: آخر يوم في الشهر
      d = endOfMonthStr(today);
      if(d < today) d = endOfMonthStr(addMonths(today,1));
    } else if(d < today){
      d = addMonths(d, 1);
    }
    return chatDay(d);
  }

  if(hasAny(q, ["الشهر ده","الشهر الحالي"]))
    return chatRange(today, endOfMonthStr(today),
      "الشهر ده (من " + fmtDate(today) + " لحد " + fmtDate(endOfMonthStr(today)) + ")");
  if(hasAny(q, ["الشهر الجاي","الشهر القادم"])){
    var firstNext = addMonths(today.slice(0,8) + "01", 1);
    return chatRange(firstNext, endOfMonthStr(firstNext),
      "الشهر الجاي (من " + fmtDate(firstNext) + " لحد " + fmtDate(endOfMonthStr(firstNext)) + ")");
  }
  if(hasAny(q, ["الشهر اللي فات","الشهر الماضي"])){
    var firstPrev = addMonths(today.slice(0,8) + "01", -1);
    return chatRange(firstPrev, endOfMonthStr(firstPrev),
      "الشهر اللي فات (من " + fmtDate(firstPrev) + " لحد " + fmtDate(endOfMonthStr(firstPrev)) + ")");
  }
  if(hasAny(q, ["قريب","قربت","قربوا"]))
    return chatRange(today, addDays(today,7),
      "قريب، خلال 7 أيام (من " + fmtDate(today) + " لحد " + fmtDate(addDays(today,7)) + ")");
  return null;
}
function defaultChatRange(q){
  var r = parseChatDate(q);
  if(r) return r;
  var today = todayStr();
  return chatRange(today, addDays(today,7),
    "خلال 7 أيام الجايين (من " + fmtDate(today) + " لحد " + fmtDate(addDays(today,7)) + ")");
}
function inChatRange(end, r){ return !!end && end >= r.from && end <= r.to; }

var PLATFORM_ALIASES = [
  ["يوتيوب","youtube"],["نتفليكس","netflix"],["سبوتيفاي","spotify"],["شاهد","shahid"],
  ["ديزني","disney"],["امازون","amazon"],["برايم","prime"],["ابل","apple"],
  ["شات جي بي تي","chatgpt"],["تشات جي بي تي","chatgpt"],["كانفا","canva"],
  /* منصات بتتكتب كتير في الشغل اليومي ومكانتش متعرّفة */
  ["اوسن","osn"],["انغامي","anghami"],["تود","tod"],["واتش ات","watchit"],
  ["يوتيوب بريميوم","youtube"],["سبوتيفاي فاميلي","spotify"],["نتفلكس","netflix"]
];
/* عبارة في السؤال بحدود كلمات، مش جزء من كلمة تانية: «قابل» مش
   «ابل» و«شاهدت» مش «شاهد»، بس «ويوتيوب» و«اليوتيوب» بتتطابق. */
function phraseInQuestion(q, phrase){
  var p = normalizeChatText(phrase);
  if(!p) return false;
  var qTokens = q.split(" "), pTokens = p.split(" ");
  function tokenEq(a, b){
    if(a === b) return true;
    var stripped = a.replace(/^و/, "").replace(/^ال/, "");
    return stripped === b || a.replace(/^ال/, "") === b;
  }
  for(var i=0;i + pTokens.length <= qTokens.length;i++){
    var ok = true;
    for(var j=0;j<pTokens.length;j++)
      if(!tokenEq(qTokens[i+j], pTokens[j])){ ok = false; break; }
    if(ok) return true;
  }
  return false;
}
function platformInQuestion(q){
  var best = null, bestLen = 0;
  state.platforms.forEach(function(p){
    var name = normalizeChatText(p.name);
    if(name && phraseInQuestion(q, name) && name.length > bestLen){
      best = p; bestLen = name.length;
    }
  });
  if(best) return best;
  PLATFORM_ALIASES.forEach(function(pair){
    if(!phraseInQuestion(q, pair[0])) return;
    state.platforms.forEach(function(p){
      var name = normalizeChatText(p.name);
      if(name.indexOf(pair[1]) >= 0 && name.length > bestLen){
        best = p; bestLen = name.length;
      }
    });
  });
  return best;
}
function accountInQuestion(q){
  var best = null, bestScore = 0, tie = false, tokens = q.split(" ");
  state.accounts.forEach(function(a){
    var name = normalizeChatText(a.name);
    if(!name) return;
    var score = 0;
    if(q.indexOf(name) >= 0) score = 100 + name.length;
    else {
      var parts = name.split(" ").filter(function(t){ return t.length >= 2 || /^\d+$/.test(t); });
      var hit = parts.filter(function(t){ return tokens.indexOf(t) >= 0; }).length;
      var hasDigit = parts.some(function(t){ return /^\d+$/.test(t) && tokens.indexOf(t) >= 0; });
      if(parts.length && hit === parts.length) score = 60 + hit;
      else if(hasDigit && hit >= 2) score = 40 + hit;
      var plat = normalizeChatText(accountPlatformName(a));
      if(hasDigit && plat && q.indexOf(plat) >= 0) score = Math.max(score, 50);
    }
    if(score){
      /* المنصة المذكورة في السؤال بترجّح حسابها على حساب بنفس الاسم */
      var platName = normalizeChatText(accountPlatformName(a));
      var platHit = platName && phraseInQuestion(q, platName);
      if(!platHit) PLATFORM_ALIASES.forEach(function(pair){
        if(phraseInQuestion(q, pair[0]) && platName.indexOf(pair[1]) >= 0) platHit = true;
      });
      if(platHit) score += 30;
    }
    if(score > bestScore){ bestScore = score; best = a; tie = false; }
    else if(score && score === bestScore) tie = true;
  });
  return bestScore >= 40 && !tie ? best : null;
}
function customersInQuestion(q){
  /* «محمود عليه كام؟»: «عليه» فيها «علي» فكانت تختار «محمود علي» بالغلط.
     بنشيل ضمائر «على» قبل مطابقة الأسماء. */
  q = String(q || "").replace(/عليه|عليها|عليهم|علينا|عليك|علية/g, " ٱ ");
  var tokens = q.split(" ");
  var generic = ["عميل","حساب","اشتراك","يوتيوب","نتفليكس","سبوتيفاي"];
  var exact = [], out = [];
  state.customers.forEach(function(c){
    var name = normalizeChatText(c.name);
    if(!name) return;
    if(q.indexOf(name) >= 0){ exact.push(c); return; }
    var first = name.split(" ")[0];
    if(first.length >= 3 && generic.indexOf(first) < 0 && tokens.indexOf(first) >= 0)
      out.push(c);
    else if(first.length >= 4 && generic.indexOf(first) < 0 &&
      tokens.some(function(t){ return t.length >= 3 && first.indexOf(t) === 0; }))
      out.push(c);
  });
  /* الاسم الكامل المذكور بالظبط بيكسب أي تطابق جزئي لعميل تاني،
     وأطول اسم كامل بيكسب الاسم الأقصر اللي جواه */
  if(exact.length){
    var maxLen = Math.max.apply(null, exact.map(function(c){
      return normalizeChatText(c.name).length;
    }));
    return exact.filter(function(c){
      return normalizeChatText(c.name).length === maxLen;
    });
  }
  return out;
}
function capList(lines, cap){
  if(lines.length <= cap) return lines;
  return lines.slice(0, cap).concat(["… وكمان " + (lines.length - cap) + " غيرهم"]);
}
function customerExpiryAnswer(q, range, platform){
  var subs = state.subscriptions.filter(function(s){
    return s.status !== "cancelled" && inChatRange(s.end, range) &&
      (!platform || subPlatformName(s) === platform.name);
  }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
  var custIds = {};
  subs.forEach(function(s){ custIds[s.customerId] = true; });
  var nCust = Object.keys(custIds).length;
  var head = platform ? "عملاء " + platform.name : "عملاء";
  if(!subs.length)
    return "مفيش " + head + " موعدهم يخلص " + range.label + ".";
  var lines = subs.map(function(s){
    var c = findCustomer(s.customerId);
    return "• " + (c ? c.name : "عميل") + " — " + subPlatformName(s) +
      " — هيخلص " + fmtDate(s.end) + " (" + daysText(s.end) + ")";
  });
  var countText = nCust + " عميل" + (subs.length !== nCust ? " (" + subs.length + " اشتراك)" : "");
  return countText + " موعدهم يخلص " + range.label + ":\n" + capList(lines, 20).join("\n");
}
function accountExpiryAnswer(q, range, platform){
  var list = state.accounts.filter(function(a){
    return a.status !== "paused" && inChatRange(a.end, range) &&
      (!platform || accountPlatformName(a) === platform.name);
  }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
  if(!list.length)
    return "مفيش حسابات رئيسية" + (platform ? " في " + platform.name : "") +
      " هتخلص " + range.label + ".";
  var lines = list.map(function(a){
    return "• " + accountPlatformName(a) + " — " + a.name +
      " — هيخلص " + fmtDate(a.end) + " (" + daysText(a.end) + ")";
  });
  return list.length + " حساب رئيسي هيخلص " + range.label + ":\n" +
    capList(lines, 20).join("\n");
}
function unpaidAnswer(platform, account, onlyIds){
  var subs = state.subscriptions.filter(function(s){
    return s.status !== "cancelled" && num(s.price) - num(s.paid) > 0 &&
      (!platform || subPlatformName(s) === platform.name) &&
      (!account || s.accountId === account.id) &&
      (!onlyIds || onlyIds.indexOf(s.id) >= 0);
  }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
  if(!subs.length)
    return "مفيش حد لسه مدفعش" +
      (account ? " على حساب " + account.name : (platform ? " في " + platform.name : "")) + ".";
  var total = 0, custIds = {};
  var lines = subs.map(function(s){
    var rest = num(s.price) - num(s.paid);
    total += rest; custIds[s.customerId] = true;
    var c = findCustomer(s.customerId);
    return "• " + (c ? c.name : "عميل") + " — " + subPlatformName(s) +
      " — باقي عليه " + money(rest) + " (هيخلص " + fmtDate(s.end) + ")";
  });
  return Object.keys(custIds).length + " عميل لسه مدفعوش، والإجمالي " + money(total) + ":\n" +
    capList(lines, 20).join("\n");
}
function seatsAnswer(q, platform){
  var specific = accountInQuestion(q);
  var list = state.accounts.filter(function(a){
    if(specific) return a.id === specific.id;
    return a.status !== "paused" &&
      (!platform || accountPlatformName(a) === platform.name);
  }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
  if(!list.length)
    return platform
      ? "معندكش حسابات رئيسية في " + platform.name + " لسه."
      : "معندكش حسابات رئيسية لسه، فمفيش أماكن أقدر أحسبها.";
  var totalFree = 0, anySeats = false;
  var lines = list.map(function(a){
    var used = accountOccupancy(a.id, null);
    var txt;
    if(a.seats){
      anySeats = true;
      var free = Math.max(0, a.seats - used);
      totalFree += free;
      txt = free > 0 ? "فاضي " + free + " من " + a.seats + " مكان"
                     : "ممتلئ (" + used + " من " + a.seats + ")";
    } else {
      txt = used + " عميل عليه، وعدد الأماكن مش متحدد";
    }
    return "• " + a.name + " (" + accountPlatformName(a) + "): " + txt +
      (a.status === "paused" ? " (موقوف)" : "") +
      " — هيخلص " + fmtDate(a.end);
  });
  var head = anySeats
    ? (totalFree > 0 ? "أيوه، فيه " + totalFree + " مكان فاضي" +
        (platform && !specific ? " في " + platform.name : "") + ":"
      : "مفيش أماكن فاضية" + (platform && !specific ? " في " + platform.name : "") + ":")
    : "دي حساباتك:";
  return head + "\n" + capList(lines, 20).join("\n");
}
/* رصيد عميل واحد: باقي اشتراكاته + باقي مبيعاته. مكان واحد عشان
   الإجابة تبقى واحدة سواء جاله بالاسم ولا بالضمير. */
function customerDebtAnswer(cust){
  if(!cust) return "";
  var owedSub = 0, owedSale = 0;
  (state.subscriptions || []).forEach(function(s){
    if(s.customerId !== cust.id || String(s.status || "") === "cancelled") return;
    owedSub += Math.max(0, num(s.price) - num(s.paid));
  });
  try{
    (state.sales || []).forEach(function(x){
      if(normalizeChatText(x.customerName || "") !== normalizeChatText(cust.name)) return;
      owedSale += Math.max(0, num(x.amount) - num(x.paid));
    });
  }catch(e){}
  var owedAll = owedSub + owedSale;
  if(!owedAll) return cust.name + " مفيش عليه أي باقي (0 جنيه)، دافع كل حاجة ✅";
  return cust.name + " عليه " + money(owedAll) + " لسه" +
    (owedSub && owedSale ? " (" + money(owedSub) + " اشتراكات و" + money(owedSale) + " مبيعات)" :
     owedSale ? " (باقي مبيعات)" : "") + ".";
}
function customerPaidAnswer(cust){
  if(!cust) return "";
  var billed = 0, paid = 0;
  (state.subscriptions || []).forEach(function(s){
    if(s.customerId !== cust.id || String(s.status || "") === "cancelled") return;
    billed += num(s.price); paid += num(s.paid);
  });
  try{
    (state.sales || []).forEach(function(x){
      if(normalizeChatText(x.customerName || "") !== normalizeChatText(cust.name)) return;
      billed += num(x.amount); paid += num(x.paid);
    });
  }catch(e){}
  var rest = Math.max(0, billed - paid);
  return cust.name + " دفع " + money(paid) + " من " + money(billed) +
    (rest > 0 ? "، وفاضل عليه " + money(rest) + "." : "، ودافع كل حاجة ✅");
}
function customerAnswer(c){
  var subs = state.subscriptions.filter(function(s){ return s.customerId === c.id; })
    .sort(function(a,b){ return a.end < b.end ? -1 : 1; });
  var head = c.name + (c.phone ? " — " + c.phone : "");
  /* رصيد المبيعات جزء من صورة العميل: بطاقة الاشتراكات لوحدها كانت
     بتقول «مدفعش» أو «معندوش اشتراكات» وتسيب باقي البيع مخفي. */
  var saleTotal = 0, salePaid = 0, saleOwed = 0;
  try{
    (state.sales || []).forEach(function(x){
      if(normalizeChatText(x.customerName || "") !== normalizeChatText(c.name)) return;
      saleTotal += num(x.amount); salePaid += num(x.paid);
      saleOwed += Math.max(0, num(x.amount) - num(x.paid));
    });
  }catch(e){}
  var saleLine = saleTotal > 0
    ? (saleOwed > 0 ? "\n• مبيعات: " + money(saleTotal) + "، دفع منها " + money(salePaid) +
        "، باقي عليه " + money(saleOwed) + "."
      : "\n• مبيعات: " + money(saleTotal) + "، متدفعة كلها ✅")
    : "";
  if(!subs.length) return head + "\nمعندوش اشتراكات مسجلة لسه." + saleLine;
  var lines = subs.map(function(s){
    var rest = num(s.price) - num(s.paid);
    var pay = s.status === "cancelled" ? "ملغي"
      : (rest > 0 ? "لسه مدفعش، باقي عليه " + money(rest) : "دفع ✅");
    return "• " + subPlatformName(s) + " — هيخلص " + fmtDate(s.end) +
      " (" + daysText(s.end) + ") — " + money(s.price) + " — " + pay;
  });
  return head + "\n" + capList(lines, 20).join("\n") + saleLine;
}
function incomeAnswer(q, range){
  var offset = hasAny(q, ["الشهر اللي فات","الشهر الماضي"]) ? -1 : 0;
  var first = range ? range.from : addMonths(todayStr().slice(0,8) + "01", offset);
  var last = range ? range.to : endOfMonthStr(first);
  var total = 0, paid = 0, count = 0, costTotal = 0;
  state.subscriptions.forEach(function(s){
    var entries = (s.history || []).filter(function(h){
      return h.date && h.date >= first && h.date <= last;
    });
    if(entries.length){
      entries.forEach(function(h){
        total += num(h.price); paid += num(h.paid); costTotal += num(h.cost);
        if(h.type !== "دفع") count++;
      });
    } else if(!s.history || !s.history.length){
      if(s.start && s.start >= first && s.start <= last){
        total += num(s.price); paid += num(s.paid);
        costTotal += num(s.cost); count++;
      }
    }
  });
  var expTotal = 0;
  (state.expenses || []).forEach(function(e){
    if(e.date && e.date >= first && e.date <= last)
      expTotal += num(e.amount != null ? e.amount :
        (e.cost != null ? e.cost : e.price));
  });
  var label = range ? range.label : (offset === -1 ? "الشهر اللي فات" : "الشهر ده");
  var monthName;
  try{
    monthName = parseDate(first).toLocaleDateString("ar-EG-u-nu-latn",{month:"long",year:"numeric"});
  }catch(e){ monthName = first; }
  if(!count && !expTotal)
    return "مفيش اشتراكات أو تجديدات مسجلة " + label + (range ? "" : " (" + monthName + ")") + " لسه.";
  var rest = Math.max(0, total - paid);
  var wantsProfit = hasAny(q, ["مكسب","ربح","ارباح","صافي","كسبت","هكسب","اكسب"]);
  var text = "مبيعات " + label + (range ? "" : " (" + monthName + ")") + ": " + money(total) +
    " من " + count + " اشتراك/تجديد مسجل.\n" +
    "اتدفع منها " + money(paid) + (rest > 0 ? "، ولسه باقي " + money(rest) + "." : "، وكله مدفوع ✅");
  if(wantsProfit || costTotal > 0 || expTotal > 0){
    text += "\nالتكاليف المسجلة " + money(costTotal) +
      (expTotal > 0 ? " والمصروفات " + money(expTotal) : "") +
      "، فالمكسب " + money(total - costTotal - expTotal) + ".";
  }
  return text;
}
function countsAnswer(q, platform){
  var active = state.subscriptions.filter(subActive);
  if(platform && hasAny(q, ["عميل","عملاء"])){
    var ids = {};
    var onPlat = active.filter(function(s){ return subPlatformName(s) === platform.name; });
    onPlat.forEach(function(s){ ids[s.customerId] = true; });
    return "عندك " + Object.keys(ids).length + " عميل شغال في " + platform.name +
      " (" + onPlat.length + " اشتراك شغال).";
  }
  if(hasAny(q, ["حساب","حسابات"])){
    var accs = state.accounts.filter(function(a){
      return !platform || accountPlatformName(a) === platform.name;
    });
    var free = 0;
    accs.forEach(function(a){
      if(a.seats && a.status !== "paused")
        free += Math.max(0, a.seats - accountOccupancy(a.id, null));
    });
    return "عندك " + accs.length + " حساب رئيسي" +
      (platform ? " في " + platform.name : "") +
      (accs.length ? "، وفيهم " + free + " مكان فاضي." : ".");
  }
  if(hasAny(q, ["اشتراك","اشتراكات"])){
    var expired = state.subscriptions.filter(function(s){
      return s.status !== "cancelled" && diffDays(todayStr(), s.end) < 0;
    }).length;
    return "عندك " + active.length + " اشتراك شغال" +
      (expired ? "، و" + expired + " اشتراك خلصوا." : ".");
  }
  if(hasAny(q, ["منصه","منصات"])){
    var names = {};
    state.accounts.forEach(function(a){ names[accountPlatformName(a)] = true; });
    state.subscriptions.forEach(function(s){ names[subPlatformName(s)] = true; });
    var list = Object.keys(names);
    return list.length
      ? "شغال على " + list.length + " منصة: " + list.join("، ") + "."
      : "لسه مفيش منصات شغال عليها.";
  }
  if(hasAny(q, ["عميل","عملاء"])){
    var activeIds = {};
    active.forEach(function(s){ activeIds[s.customerId] = true; });
    return "عندك " + state.customers.length + " عميل، منهم " +
      Object.keys(activeIds).length + " اشتراكهم شغال دلوقتي.";
  }
  return "عندك " + state.customers.length + " عميل، و" + state.accounts.length +
    " حساب رئيسي، و" + active.length + " اشتراك شغال.";
}
/* سياق المحادثة داخل الجلسة بس، بيتمسح عند القفل */
var chatCtx = null;
function resetChatCtx(){ chatCtx = null; }
function rememberCtx(patch){
  chatCtx = chatCtx || {};
  Object.keys(patch).forEach(function(k){ chatCtx[k] = patch[k]; });
}
function subLineText(s){
  var c = findCustomer(s.customerId);
  var rest = num(s.price) - num(s.paid);
  return "• " + (c ? c.name : "عميل") + " — " + subPlatformName(s) +
    " — هيخلص " + fmtDate(s.end) + " (" + daysText(s.end) + ")" +
    (rest > 0 ? " — لسه مدفعش، باقي " + money(rest) : " — دفع ✅");
}
function listSubsAnswer(subs, head){
  if(!subs.length) return head + ": مفيش حد.";
  var ids = {};
  subs.forEach(function(s){ ids[s.customerId] = true; });
  return head + ": " + Object.keys(ids).length + " عميل" +
    (subs.length !== Object.keys(ids).length ? " (" + subs.length + " اشتراك)" : "") +
    "\n" + capList(subs.map(subLineText), 20).join("\n");
}
function onAccountAnswer(a){
  var subs = state.subscriptions.filter(function(s){
    return s.accountId === a.id && subActive(s);
  }).sort(function(x,y){ return x.end < y.end ? -1 : 1; });
  rememberCtx({ intent:"on", accountId:a.id, platformName:accountPlatformName(a),
    subIds:subs.map(function(s){ return s.id; }) });
  var occ = a.seats ? "مشغول " + subs.length + " من " + a.seats + " مكان" +
    (subs.length < a.seats ? "، وفاضي " + (a.seats - subs.length) : "، وممتلئ")
    : subs.length + " عميل عليه";
  if(!subs.length)
    return "حساب " + a.name + " (" + accountPlatformName(a) + ") مفيش حد قاعد عليه دلوقتي. " +
      occ + "، وهيخلص " + fmtDate(a.end) + ".";
  return "اللي قاعدين على حساب " + a.name + " (" + accountPlatformName(a) + ") — " + occ + ":\n" +
    capList(subs.map(subLineText), 20).join("\n");
}
function onPlatformAnswer(p){
  var subs = state.subscriptions.filter(function(s){
    return subPlatformName(s) === p.name && subActive(s);
  }).sort(function(x,y){ return x.end < y.end ? -1 : 1; });
  rememberCtx({ intent:"on", platformName:p.name, accountId:null,
    subIds:subs.map(function(s){ return s.id; }) });
  if(!subs.length) return "مفيش عملاء شغالين في " + p.name + " دلوقتي.";
  return listSubsAnswer(subs, "عملاء " + p.name + " الشغالين");
}
function nearestAnswer(wantsAccounts, platform, account){
  if(account){
    rememberCtx({ intent:"nearest", accountId:account.id });
    return "حساب " + account.name + " (" + accountPlatformName(account) + ") هيخلص " +
      fmtDate(account.end) + " (" + daysText(account.end) + ").";
  }
  if(wantsAccounts){
    var accs = state.accounts.filter(function(a){
      return a.status !== "paused" && diffDays(todayStr(), a.end) >= 0 &&
        (!platform || accountPlatformName(a) === platform.name);
    }).sort(function(x,y){ return x.end < y.end ? -1 : 1; });
    if(!accs.length)
      return "مفيش حسابات رئيسية شغالة" + (platform ? " في " + platform.name : "") + " لسه.";
    rememberCtx({ intent:"nearest", accountId:accs[0].id,
      accountIds:accs.map(function(a){ return a.id; }) });
    var lines = accs.slice(0,3).map(function(a){
      return "• " + accountPlatformName(a) + " — " + a.name + " — هيخلص " +
        fmtDate(a.end) + " (" + daysText(a.end) + ")";
    });
    return "أقرب حساب هيخلص:\n" + lines.join("\n");
  }
  var subs = state.subscriptions.filter(function(s){
    return subActive(s) && (!platform || subPlatformName(s) === platform.name);
  }).sort(function(x,y){ return x.end < y.end ? -1 : 1; });
  if(!subs.length)
    return "مفيش اشتراكات شغالة" + (platform ? " في " + platform.name : "") + " لسه.";
  rememberCtx({ intent:"nearest", platformName:platform ? platform.name : null,
    subIds:subs.map(function(s){ return s.id; }) });
  return "أقرب اشتراك هيخلص:\n" +
    subs.slice(0,3).map(subLineText).join("\n");
}
function expiredAnswer(platform, account){
  var subs = state.subscriptions.filter(function(s){
    if(s.status === "cancelled" || diffDays(todayStr(), s.end) >= 0) return false;
    if(platform && subPlatformName(s) !== platform.name) return false;
    if(account && s.accountId !== account.id) return false;
    // لو العميل عنده اشتراك أجدد شغال في نفس المنصة يبقى جدد
    return !state.subscriptions.some(function(o){
      return o.id !== s.id && o.customerId === s.customerId &&
        subPlatformName(o) === subPlatformName(s) && subActive(o);
    });
  }).sort(function(x,y){ return x.end < y.end ? -1 : 1; });
  rememberCtx({ intent:"expired", platformName:platform ? platform.name : null,
    accountId:account ? account.id : null,
    subIds:subs.map(function(s){ return s.id; }) });
  if(!subs.length)
    return "تمام ✅ مفيش حد خلص ومجددش" + (platform ? " في " + platform.name : "") + ".";
  return listSubsAnswer(subs, "اللي خلصوا ومجددوش");
}
function startedAnswer(range, platform){
  var subs = state.subscriptions.filter(function(s){
    if(platform && subPlatformName(s) !== platform.name) return false;
    if(s.start && inChatRange(s.start, range)) return true;
    return (s.history || []).some(function(h){
      return h.type !== "دفع" && h.date && inChatRange(h.date, range);
    });
  }).sort(function(x,y){ return x.start < y.start ? -1 : 1; });
  rememberCtx({ intent:"started", range:range, platformName:platform ? platform.name : null,
    subIds:subs.map(function(s){ return s.id; }) });
  if(!subs.length)
    return "مفيش اشتراكات بدأت أو اتجددت " + range.label +
      (platform ? " في " + platform.name : "") + ".";
  return listSubsAnswer(subs, "اشتراكات بدأت أو اتجددت " + range.label);
}
function accountInfoAnswer(a){
  var used = accountOccupancy(a.id, null);
  var subs = state.subscriptions.filter(function(s){
    return s.accountId === a.id && subActive(s);
  });
  rememberCtx({ intent:"account", accountId:a.id, platformName:accountPlatformName(a),
    subIds:subs.map(function(s){ return s.id; }) });
  var lines = ["حساب " + a.name + " (" + accountPlatformName(a) + ")",
    "هيخلص " + fmtDate(a.end) + " (" + daysText(a.end) + ")",
    a.seats ? "مشغول " + used + " من " + a.seats + " مكان، وفاضي " + Math.max(0, a.seats-used)
            : used + " عميل عليه"];
  if(num(a.renewalCost) > 0) lines.push("تكلفة تجديده " + money(a.renewalCost));
  if(subs.length)
    lines.push("اللي عليه: " + subs.map(function(s){
      var c = findCustomer(s.customerId); return c ? c.name : "عميل";
    }).join("، "));
  return lines.join("\n");
}
function priceAnswer(q, customer, platform, account){
  if(account){
    rememberCtx({ intent:"price", accountId:account.id });
    return num(account.renewalCost) > 0
      ? "تجديد حساب " + account.name + " بيكلفك " + money(account.renewalCost) + "."
      : "مش مسجل تكلفة تجديد لحساب " + account.name + " لسه.";
  }
  if(customer){
    var subs = state.subscriptions.filter(function(s){
      return s.customerId === customer.id &&
        (!platform || subPlatformName(s) === platform.name);
    }).sort(function(x,y){ return x.end < y.end ? -1 : 1; });
    rememberCtx({ intent:"price", customerId:customer.id,
      subIds:subs.map(function(s){ return s.id; }) });
    if(!subs.length)
      return customer.name + " معندوش اشتراكات" + (platform ? " في " + platform.name : "") + " لسه.";
    return subs.map(function(s){
      var rest = num(s.price) - num(s.paid);
      return "اشتراك " + customer.name + " في " + subPlatformName(s) + " بـ " + money(s.price) +
        (rest > 0 ? "، وباقي عليه " + money(rest) : "، ودفع كله ✅") + ".";
    }).join("\n");
  }
  if(platform){
    var psubs = state.subscriptions.filter(function(s){
      return subPlatformName(s) === platform.name && subActive(s);
    });
    if(!psubs.length) return "مفيش اشتراكات شغالة في " + platform.name + " أقدر أقولك سعرها.";
    var prices = {};
    psubs.forEach(function(s){ prices[money(s.price)] = (prices[money(s.price)]||0) + 1; });
    rememberCtx({ intent:"price", platformName:platform.name,
      subIds:psubs.map(function(s){ return s.id; }) });
    return "أسعار اشتراكات " + platform.name + " الشغالة: " +
      Object.keys(prices).map(function(k){ return k + " (" + prices[k] + " اشتراك)"; }).join("، ") + ".";
  }
  /* «كام تكلفة تجديد الحساب» من غير اسم: الحساب الوحيد، أو قايمة */
  if(/(تجديد|تكلفه|تكلفة|سعر|بكام)/.test(q) && /(حساب|حسابات)/.test(q)){
    var accsNow = state.accounts.filter(function(a){ return a.status !== "paused"; });
    if(accsNow.length === 1){
      rememberCtx({ intent:"price", accountId:accsNow[0].id });
      return num(accsNow[0].renewalCost) > 0
        ? "تجديد حساب " + accsNow[0].name + " بيكلفك " + money(accsNow[0].renewalCost) + "."
        : "مش مسجل تكلفة تجديد لحساب " + accsNow[0].name + " لسه.";
    }
    if(accsNow.length > 1)
      return "عندك " + accsNow.length + " حساب: " + accsNow.map(function(a){
        return a.name + (num(a.renewalCost) > 0 ? " بـ " + money(a.renewalCost) : " من غير تكلفة مسجلة");
      }).join("، ") + ".";
  }
  return "سعر إيه؟";
}

/* ---------- إجابات الأسئلة المفتوحة من الأرقام نفسها ----------
   كل سؤال بياخد إجابة على قد اللي اتسأل، ومفيش جملة واحدة بترد
   على كل حاجة. بترجع "" لو السؤال مش من النوع ده. */
function aiMoneyAnswer(q, range){
  /* «أكتر حاجة صرفت فيها» ليها إجابة تفصيلية في مكان تاني، مش ملخص فلوس */
  if(/(اكتر|أكتر).*(صرفت|مصروف|بند)|صرفت اكتر|فين.*صرفت/.test(q)) return "";
  if(!(typeof financeTotals === "function" &&
     hasAny(q, ["مبيعات","مبيعاتي","مصروف","مصروفات","مصاريف","ربح","مكسب","ارباح",
       "صافي","ايراد","دخل","دخلت","كسبت","صرفت","صرف",
       "اتحصل","محصل","تحصيل"]))) return "";
    /* «الشهر ده» في الفلوس معناها الشهر كله من أوله، مش من النهارده،
       عشان تتفق مع شاشة المالية. */
    var finRange;
    if(hasAny(q, ["الشهر اللي فات","الشهر الماضي","الشهر اللي فاتت"]))
      finRange = financeRange("last");
    /* «إجمالي» و«الكلي» و«كله» معناها كل الفترة، إلا لو السؤال حدد
       النهارده أو الشهر — التحديد الصريح بيكسب. */
    else if(hasAny(q, ["كل الفتره","كل الفترة","من الاول","من أول","طول الفتره",
              "طول الفترة","اجمالي","إجمالي","الاجمالي","الإجمالي","الكلي","كلي",
              "كله","كلها","total"]) &&
             !hasAny(q, ["النهارده","النهاردة","امبارح","يوم","الشهر","شهر","الاسبوع","الأسبوع"]))
      finRange = financeRange("all");
    else if(hasAny(q, ["الاسبوع اللي فات","الاسبوع الماضي","الاسبوع اللي فاتت"]))
      finRange = { from: addDays(todayStr(), -13), to: addDays(todayStr(), -7), label: "الأسبوع اللي فات" };
    else if(hasAny(q, ["الاسبوع","اسبوع"]))
      finRange = { from: addDays(todayStr(), -6), to: todayStr(), label: "الأسبوع ده" };
    else if(hasAny(q, ["الشهر","شهر"]) &&
            !hasAny(q, ["النهارده","النهاردة","امبارح","يوم"]))
      finRange = financeRange("month");
    else if(range && range.from)
      finRange = { from:range.from, to:range.to, label:range.label || "" };
    else
      finRange = financeRange("month");
    var fin = financeTotals(finRange);
    var finLabel = finRange.label || "الفترة دي";
    /* سؤال افتراضي: «لو وقفت المصاريف» — بياخد الأرقام ويحسب الفرق،
       مش بيرد بأرقام الشهر الحالي زي ما هو. */
    /* «لو صرفت ١٠٠ كمان»: بنحسب الفرق ونقول الرقم، ومش بنسجل حاجة */
    var hypoExp = q.match(/(?:لو|اذا)\s*(?:صرفت|دفعت|حطيت|زودت|صرف)\s*(\d[\d,]*)/);
    if(hypoExp){
      var hv = parseFloat(String(hypoExp[1]).replace(/,/g, ""));
      if(!isNaN(hv))
        return "لو صرفت " + money(hv) + " كمان، المصروفات تبقى " +
          money(num(fin.expTotal) + hv) + " والمكسب يبقى " +
          money(num(fin.profit) - hv) + ". مش هسجل حاجة غير لما تقولي «سجل مصروف».";
    }
    if(/(لو|اذا|إذا)\s*(وقفت|بطلت|شلت|لغيت|مش|مفيش)|لو.*مصاريف.*(وقفت|بطلت)|من غير مصاريف/.test(q)){
      return "لو وقفت المصاريف، الربح يبقى " + money(fin.sales - num(fin.costTotal)) +
        " بدل " + money(fin.profit) + "، على مبيعات " + money(fin.sales) +
        " وتكلفة اشتراكات " + money(fin.costTotal) + "، والمصاريف اللي بتوفرها " + money(fin.expTotal) + ".";
    }
    /* «صرفت كام على الإعلانات»: بند بعينه، مش إجمالي الشهر */
    var expOn = q.match(/(?:صرفت|صرف|مصروف|مصاريف)\s*(?:كام|قد ايه|قدايه)?\s*علي\s+(.+)$/);
    if(expOn){
      var expNeedle = expOn[1].trim();
      if(expNeedle && !/(ايه|مين|كل|كلهم|الكل|الشغل)/.test(expNeedle)){
        var expHits = state.expenses.filter(function(e){
          if(finRange.from && !(e.date >= finRange.from && e.date <= finRange.to)) return false;
          var hay = normalizeChatText((e.title || "") + " " + (e.category || ""));
          return hay.indexOf(expNeedle) >= 0 ||
            (normalizeChatText(e.title || "").length > 2 && expNeedle.indexOf(normalizeChatText(e.title || "")) >= 0);
        });
        var expSum = expHits.reduce(function(t, e){ return t + num(e.amount); }, 0);
        if(expHits.length)
          return "صرفت على " + expNeedle + " " + money(expSum) + " " + finLabel +
            " (" + expHits.length + " مصروف).";
        return "مفيش مصروف مسجل باسم " + expNeedle + " " + finLabel + ".";
      }
    }
    var wantsProfitNow = hasAny(q, ["ربح","مكسب","ارباح","صافي",
      "كسبت","هكسب","اكسب","كسبان","خسرت","خسران"]);
    var wantsExpNow = hasAny(q, ["مصروف","مصروفات","مصاريف","صرفت","صرف"]);
    var wantsSalesNow = hasAny(q, ["مبيعات","مبيعاتي","ايراد","دخل","دخلت"]);
    rememberCtx({ intent:"income", range:finRange,
      incomeTopic: wantsProfitNow ? "profit" : (wantsExpNow ? "expense" : "sales") });
    /* الكلام بيتكوّن من الأرقام نفسها وبصياغات مختلفة، مش جملة محفوظة. */
    var pick = function(list){ return list[Math.floor(Math.random() * list.length)]; };
    /* «كام اتحصل» و«نسبة التحصيل»: المدفوع من نفس الأرقام، مش المبيعات. */
    var wantsPaidNow = hasAny(q, ["اتحصل","محصل","تحصيل"]) ||
      (hasAny(q, ["اتدفع","دفعوا"]) && /كام|قد ايه|قدايه|اد ايه|نسبه|نسبة/.test(q));
    if(wantsPaidNow && !wantsProfitNow && !wantsExpNow && !wantsSalesNow)
      return pick([
        "اتحصل " + money(fin.paid) + " " + finLabel + " من " + money(fin.sales) +
          " مبيعات، ولسه على العملاء " + money(fin.owed) + ".",
        "اللي دخل فعلاً " + money(fin.paid) + " " + finLabel + "، والباقي على العملاء " +
          money(fin.owed) + " من إجمالي " + money(fin.sales) + " مبيعات."
      ]);
    /* سؤال فيه «مكسب» بيكسب أي كلمة تانية في الجملة */
    if(wantsProfitNow)
      return pick([
        "ربح " + finLabel + " " + money(fin.profit) + "، بعد ما شيلنا " + money(fin.expTotal) +
          " مصروفات و" + money(fin.costTotal) + " تكلفة اشتراكات من " + money(fin.sales) + " مبيعات.",
        "طلع لك " + money(fin.profit) + " من " + money(fin.sales) + " مبيعات، بعد المصروفات " +
          money(fin.expTotal) + " وتكلفة الاشتراكات " + money(fin.costTotal) + ".",
        money(fin.profit) + " هو الربح: مبيعات " + money(fin.sales) + "، مصروفات " +
          money(fin.expTotal) + "، وتكلفة اشتراكات " + money(fin.costTotal) + "."
      ]);
    if(wantsExpNow && !wantsSalesNow)
      return pick([
        "مصروفات " + finLabel + " " + money(fin.expTotal) + "، وتكلفة اشتراكات " + money(fin.costTotal) +
          "، والمبيعات " + money(fin.sales) + "، فالربح " + money(fin.profit) + ".",
        "صرفت " + money(fin.expTotal) + " في " + finLabel + "، وتكلفة الاشتراكات " +
          money(fin.costTotal) + "، ودخل " + money(fin.sales) + "."
      ]);
    return pick([
      "مبيعات " + finLabel + " " + money(fin.sales) + "، اتدفع منها " + money(fin.paid) + " والباقي على العملاء " + money(fin.owed) + "، والمصروفات " + money(fin.expTotal) + ".",
      "بعتها بـ " + money(fin.sales) + " في " + finLabel + "، دخل منهم " + money(fin.paid) + " ولسه " + money(fin.owed) + "، والمصروفات " + money(fin.expTotal) + "."
    ]);
}

function aiSalesRowsAll(){
  try{ return financeSalesRows(); }catch(e){ return []; }
}
function aiOpenAnswer(q){
  var f = null;
  try{ f = aiFinanceFacts(); }catch(e){ return ""; }
  if(!f) return "";
  var rows = aiSalesRowsAll();
  function pct(a, b){ return b > 0 ? Math.round((a / b) * 100) : 0; }
  function cmp(a, b, labelA, labelB, unit){
    if(a === b) return "مبيعاتك " + labelA + " و" + labelB + " زي بعض: " + money(a) + ".";
    var better = a > b;
    return "مبيعات " + (better ? labelA : labelB) + " أعلى: " + money(Math.max(a, b)) +
      " مقابل " + money(Math.min(a, b)) + "، يعني فرق " + money(Math.abs(a - b)) +
      (unit || "") + ".";
  }

  /* أرصدة العملاء: الرصيد بيتقاس على كل السجلات (رصيد مش حركة شهر)،
     إلا لو السؤال حدد فترة بنفسه. */
  var debtRange = null;
  if(/(الشهر ده|الشهر دا|الشهر الحالي)/.test(q)) debtRange = financeRange("month");
  else if(/(الشهر اللي فات|الشهر الماضي)/.test(q)) debtRange = financeRange("last");
  var debtMap = {}, debtTotal = 0;
  rows.forEach(function(r){
    if(debtRange && !(r.date && r.date >= debtRange.from && r.date <= debtRange.to)) return;
    var o = Math.max(0, num(r.amount) - num(r.paid));
    if(!r.customer || o <= 0) return;
    debtMap[r.customer] = (debtMap[r.customer] || 0) + o;
    debtTotal += o;
  });
  var debtors = Object.keys(debtMap).map(function(k){ return { name:k, owed:debtMap[k] }; })
    .sort(function(a, b){ return b.owed - a.owed; });
  var debtScope = debtRange ? (debtRange.label || "الفترة دي") : "على كل السجلات";

  /* أسئلة «لو» بتتحسب من الأرقام الحقيقية، مش بتعيد كلام الشهر */
  if(/(^|\s)لو(\s|$)/.test(q) || /^(اذا|إذا)\s/.test(q)){
    var pctM = q.match(/(\d+(?:\.\d+)?)\s*(?:%|٪|في\s*الميه|في\s*المية|بالميه|بالمية)/);
    if(pctM && /(سعر|اسعار|أسعار|الاسعار|رفعت|زودت|خفضت|نزلت|قللت)/.test(q)){
      var pv = parseFloat(pctM[1]);
      var goingUp = !/(خفضت|نزلت|قللت|أقل|اقل)/.test(q);
      var nSales = Math.round(f.month.sales * (goingUp ? 1 + pv/100 : 1 - pv/100));
      var nProfit = nSales - f.month.expenses;
      var dSales = nSales - f.month.sales;
      return "لو " + (goingUp ? "رفعت" : "قللت") + " السعر " + pv + "٪، المبيعات تبقى " + money(nSales) +
        " بدل " + money(f.month.sales) + "، والربح يبقى " + money(nProfit) + " (" +
        (dSales >= 0 ? "زيادة " : "نقص ") + money(Math.abs(dSales)) + " في المبيعات، والمصروفات زي ما هي).";
    }
    var discM = q.match(/خصم\s*(\d+(?:\.\d+)?)\s*(?:%|٪|في\s*الميه|في\s*المية|بالميه|بالمية)/);
    if(discM){
      var dPct = parseFloat(discM[1]);
      var dWho = null;
      debtors.forEach(function(d){ if(q.indexOf(d.name) >= 0) dWho = d; });
      if(dWho && !isNaN(dPct)){
        var afterDisc = Math.round(dWho.owed * (1 - dPct / 100));
        return "لو عملت لـ " + dWho.name + " خصم " + dPct + "٪، الباقي عليه يبقى " +
          money(afterDisc) + " بدل " + money(dWho.owed) +
          " (نقص " + money(dWho.owed - afterDisc) + ").";
      }
    }
    var whoPaid = null;
    debtors.forEach(function(d){ if(q.indexOf(d.name) >= 0) whoPaid = d; });
    if(whoPaid && /(دفع|سدد|حول|سدّد)/.test(q)){
      return "لو " + whoPaid.name + " دفع " + money(whoPaid.owed) + " اللي عليه، يبقى اتحصل " +
        money(f.salesAll.paid + whoPaid.owed) + " من " + money(f.salesAll.sales) +
        "، ومفيش عليه باقي.";
    }
  }

  /* بند ٩: سؤال باسم أكتر من عميل بيتجاوب لكل واحد فيهم، مش إجمالي
     عام بيتكلم عن ناس تانية. */
  var qCusts = [];
  try{ qCusts = customersInQuestion(q) || []; }catch(e){ qCusts = []; }
  if(qCusts.length >= 2 && /(كام|باقي|فاضل|عليه|عليهم|مستحق|دفع)/.test(q)){
    var perCust = qCusts.map(function(c){ return customerDebtAnswer(c); }).filter(Boolean);
    if(perCust.length) return perCust.join("\n");
  }
  /* إجمالي الفلوس اللي لسه عند العملاء — من السجلات، والرصيد
     الافتراضي على كل الفترة مش الشهر. */
  if(/(عند العملاء|على العملاء|عليهم|مستحق|مستحقات|لسه عند|لسه عليهم|لسه عليا|لسه علي العملاء|ليا عند|اللي ليا|ديون|مديون)/.test(q) &&
     !/(مين|اكتر|أكتر|أكثر)/.test(q)){
    if(!debtTotal) return "مفيش فلوس متأخرة، كل اللي اتسجل اتدفع.";
    rememberCtx({ intent:"debt" });
    return "لسه على العملاء " + money(debtTotal) + " " + debtScope + "، موزعة على " +
      debtors.length + " عميل: " + debtors.map(function(d){ return d.name; }).join("، ") + ".";
  }

  /* مين أكتر واحد عليه فلوس — من المبيعات مش من الاشتراكات */
  if(/(اكتر|أكتر|أكثر).*(عليه|عليهم|مديون|عميل)/.test(q)){
    if(!debtors.length) return "مفيش حد عليه باقي دلوقتي، كل المبيعات المسجلة متسددة.";
    var topD = debtors[0];
    /* الضمير بعد كده («وكام عليه») يرجع لأكبر واحد عليهم، مش لآخر اسم */
    var topCust = state.customers.filter(function(c){
      return normalizeChatText(c.name) === normalizeChatText(topD.name);
    })[0];
    if(topCust) rememberCtx({ intent:"debt", customerId:topCust.id });
    return topD.name + " عليه " + money(topD.owed) + " " + debtScope + "، وهو أكتر واحد." +
      (debtors[1] ? " بعده " + debtors[1].name + " بـ " + money(debtors[1].owed) + "." : "");
  }
  /* مين عليه فلوس (من غير «أكتر») — قايمة بالأسماء */
  if(/(مين|مين دول|اسماء|قايمة).*(عليه|عليهم|مديون)|عليه فلوس|عليهم فلوس|مديون|علي مين|على مين|مين مدفعش/.test(q)){
    if(!debtors.length) return "محدش عليه فلوس، كله متسدد.";
    var debtList = debtors.slice(0, 6).map(function(d){
      return d.name + " " + money(d.owed);
    });
    var restCount = debtors.length - debtList.length;
    /* أول اسم في القايمة هو أكبر واحد عليهم، والضمير بعده بيرجع له */
    var firstCust = state.customers.filter(function(c){
      return normalizeChatText(c.name) === normalizeChatText(debtors[0].name);
    })[0];
    rememberCtx({ intent:"debt", customerId: firstCust ? firstCust.id : null });
    return "عليهم فلوس " + debtScope + ": " + debtList.join("، ") +
      (restCount > 0 ? "، وفيه " + restCount + " كمان." : ".") +
      " الإجمالي " + money(debtTotal) + ".";
  }

  /* كام عميل بيدفع وكام لأ */
  if(/كام عميل.*(بيدفع|مدفع|دفع)|(بيدفع|مدفع).*كام عميل|كام واحد دفع/.test(q)){
    var names = {}, paidNames = {};
    rows.forEach(function(r){
      if(!r.customer) return;
      names[r.customer] = true;
      if(r.paid > 0) paidNames[r.customer] = true;
    });
    var total = Object.keys(names).length;
    var paidCount = Object.keys(paidNames).length;
    if(!total) return "لسه مفيش مبيعات مسجلة بأسماء عملاء.";
    return "من " + total + " عميل عليهم مبيعات، " + paidCount + " دفعوا، و" +
      (total - paidCount) + " لسه مدفعوش حاجة.";
  }

  /* المتوسط */
  if(/متوسط|المعدل|في المتوسط/.test(q)){
    var byName = {};
    rows.forEach(function(r){
      if(!r.customer) return;
      byName[r.customer] = byName[r.customer] || { paid:0, amount:0 };
      byName[r.customer].paid += r.paid;
      byName[r.customer].amount += r.amount;
    });
    var keys = Object.keys(byName);
    if(!keys.length) return "لسه مفيش مبيعات مسجلة، فمفيش متوسط أحسبه.";
    var sumPaid = 0, sumAmount = 0;
    keys.forEach(function(k){ sumPaid += byName[k].paid; sumAmount += byName[k].amount; });
    return "المتوسط اللي بيدفعه العميل " + money(Math.round(sumPaid / keys.length)) +
      "، ومتوسط قيمة البيع نفسه " + money(Math.round(sumAmount / keys.length)) +
      " على " + keys.length + " عميل.";
  }

  /* أكبر بند مصروفات */
  if(/(اكتر|أكتر).*(صرفت|مصروف|بند)|صرفت اكتر|فين.*صرفت/.test(q)){
    if(!f.topExpense) return "مفيش مصروفات مسجلة الشهر ده.";
    return "أكتر حاجة صرفت فيها الشهر ده " + f.topExpense.name + " بـ " +
      money(f.topExpense.amount) + "، من إجمالي " + money(f.month.expenses) + " مصروفات.";
  }

  /* مقارنة أسبوع أو شهر */
  if(/الاسبوع|الأسبوع/.test(q) && /(احسن|أحسن|افضل|أفضل|ولا|مقارنه|مقارنة)/.test(q))
    return cmp(f.thisWeek.sales, f.lastWeek.sales, "الأسبوع ده", "الأسبوع اللي فات");
  if(/(الشهر ده|الشهر دا).*(احسن|أحسن|افضل|أفضل).*(اللي فات|الماضي)|(احسن|أحسن) من الشهر/.test(q)){
    var diff = f.month.profit - f.lastMonth.profit;
    if(f.month.profit === f.lastMonth.profit)
      return "الربح زي الشهر اللي فات: " + money(f.month.profit) + ".";
    return "الربح " + (diff > 0 ? "أعلى" : "أقل") + " من الشهر اللي فات بـ " +
      money(Math.abs(diff)) + ": " + money(f.month.profit) + " مقابل " + money(f.lastMonth.profit) + ".";
  }

  /* مين بيدفع أكتر */
  if(/بيدفع اكتر|بيدفع أكتر|اكتر واحد بيدفع|أكتر واحد بيدفع/.test(q)){
    if(!f.topPayer) return "لسه مفيش حد دفع حاجة الشهر ده.";
    return f.topPayer.name + " بيدفع أكتر: " + money(f.topPayer.paid) + " الشهر ده.";
  }

  /* أكتر خدمة بتبيعها */
  if(/(اكتر|أكتر).*(خدمه|خدمة|باقه|باقة|بتبيع|منتج)/.test(q)){
    var byService = {};
    rows.forEach(function(r){
      var k = r.service || "غير محدد";
      byService[k] = (byService[k] || 0) + r.amount;
    });
    var sk = Object.keys(byService).sort(function(a,b){ return byService[b] - byService[a]; });
    if(!sk.length) return "لسه مفيش مبيعات مسجلة عشان أعرف الأكثر.";
    return "أكتر حاجة بتبيعها " + sk[0] + " بـ " + money(byService[sk[0]]) +
      (sk[1] ? "، وبعدها " + sk[1] + " بـ " + money(byService[sk[1]]) : "") + ".";
  }

  /* كسبان ولا خسران */
  if(/كسبان|خسران|ربحان|خسرت/.test(q)){
    var p = f.month.profit;
    return p >= 0
      ? "كسبان " + money(p) + " الشهر ده، بعد " + money(f.month.sales) + " مبيعات و" +
          money(f.month.expenses) + " مصروفات و" + money(f.month.cost || 0) + " تكلفة اشتراكات."
      : "خسران " + money(Math.abs(p)) + " الشهر ده، لأن المصروفات " + money(f.month.expenses) +
          " وتكلفة الاشتراكات " + money(f.month.cost || 0) + " أكتر من المبيعات " + money(f.month.sales) + ".";
  }

  /* تكلفة الاشتراكات */
  if(/تكلفه?\s*الاشتراكات|تكلفة الاشتراكات|سعر الشرا/.test(q)){
    var costNow = (f.month.cost || 0);
    return "تكلفة الاشتراكات الشهر ده " + money(costNow) +
      "، والمبيعات " + money(f.month.sales) + " والمصروفات " + money(f.month.expenses) +
      "، فالربح " + money(f.month.profit) + ".";
  }

  /* نسبة التحصيل */
  if(/نسبه|نسبة/.test(q) && /تحصيل|دفع/.test(q)){
    return "حصّلت " + pct(f.month.paid, f.month.sales) + "% من مبيعات الشهر: " +
      money(f.month.paid) + " من " + money(f.month.sales) + ".";
  }
  return "";
}
function chatHelp(){
  /* رد مساعدة بس، من غير ما نلزق أرقام الشهر على تحية أو كلام عام.
     الأرقام بتتقال لما أحمد يسأل عنها. */
  return rotateReply(HELP_REPLIES, "help");
}
function expirySubsFor(range, platform, account){
  return state.subscriptions.filter(function(s){
    return s.status !== "cancelled" && inChatRange(s.end, range) &&
      (!platform || subPlatformName(s) === platform.name) &&
      (!account || s.accountId === account.id);
  });
}
function wholeMonthRange(q, range){
  if(range && hasAny(q, ["الشهر ده","الشهر الحالي"])){
    var first = todayStr().slice(0,8) + "01";
    return chatRange(first, endOfMonthStr(first), "الشهر ده");
  }
  return range;
}
var GREETING_REPLIES_BY_INTENT = {
  how: [
    "أنا تمام يا أحمد 🙌 إنت عامل إيه؟",
    "الحمد لله، كله ماشي. إنت أخبارك إيه؟",
    "تمام التمام 😄 قولي يومك ماشي إزاي؟",
    "أنا كويس، مستنيك تقولي نعمل إيه النهاردة."
  ],
  news: [
    "الأخبار حلوة يا أحمد 🙌 إنت إيه الأخبار عندك؟",
    "كله تمام من ناحيتي، إنت أخبارك إيه؟",
    "مفيش جديد يقلق، قولي إنت أخبارك إيه؟",
    "الأخبار زي الفل 😄"
  ],
  hello: [
    "أهلاً بيك يا أحمد 👋 منوّر.",
    "أهلاً أهلاً 🙌 قولي أقدر أعملك إيه؟",
    "منوّر يا أحمد 👋 تحب نبدأ بإيه؟",
    "أهلاً بيك 🙌 أنا جاهز، قولي."
  ]
};
var GREETING_REPLIES = GREETING_REPLIES_BY_INTENT.how
  .concat(GREETING_REPLIES_BY_INTENT.news, GREETING_REPLIES_BY_INTENT.hello);
var HELP_REPLIES = [
  "أقدر أسجّل بيع أو مصروف، أضيف عميل واشتراك، أقولك مين هيخلص قريب، وأحسب الربح. تحب نبدأ بإيه؟",
  "معاك في الحسابات: مبيعات ومصاريف واشتراكات وتجديدات. تحب أشوفلك أرقام الشهر ولا عميل معين؟",
  "بقدر أجاوبك على أي سؤال في شغلك وأسجّل الحركات بكلامك. تحب نجرب حاجة دلوقتي؟",
  "أقدر أقولك مين مدفعش، ومين اشتراكه قرب يخلص، وأجهّزلك أوامر ببطاقة تأكيد قبل أي تنفيذ. تحب إيه الأول؟",
  "معاك في العملاء والحسابات الرئيسية والأماكن الفاضية والتجديدات. قولي محتاج إيه بالظبط.",
  "أقدر أتابعلك الانتهاءات والباقي على العملاء وأسجّل الدفعات. تحب نبص على إيه؟",
  "بقدر أضيف عميل أو اشتراك أو مصروف بكلامك، وكل أمر بيظهرلك ببطاقة تأكيد تدوسها بنفسك. جرّب تقولي أمر.",
  "أنا موجود عشان أريّحك من الحسابات اليدوية: أرقام، انتهاءات، مدفوعات، وتقارير. تحب نبدأ منين؟"
];
var replyTurn = 0;
var replyUsed = {};
var greetingUsedLines = [];
function rotateReply(list, key){
  key = key || (list === HELP_REPLIES ? "help" : "greeting");
  var used = replyUsed[key] || (replyUsed[key] = []);
  if(used.length >= list.length) used = replyUsed[key] = used.slice(-1);
  var i = replyTurn % list.length;
  while(used.indexOf(i) >= 0) i = (i + 1) % list.length;
  used.push(i);
  replyTurn++;
  return list[i];
}
function isChatGreeting(q){
  return /^(السلام عليكم|سلام عليكم|اهلا|هلا|مرحبا|هاي|هالو|hello|hi|hey|صباح الخير|مساء الخير|ازيك|عامل ايه|اخبارك|ايه الاخبار|اخبار ايه|اخبارك ايه|عامل ايه النهارده|ازي حضرتك|يا هلا|منور|نورت)(\s+(يا\s+)?(صاحبي|احمد|صديقي|معلم))?$/.test(q);
}
function chatGreetingReply(q){
  var intent = /(اخبار|الاخبار)/.test(q) ? "news"
    : /(عامل ايه|ازيك)/.test(q) ? "how" : "hello";
  /* كل نية بتاخد من سطورها الأربعة بس، وبعد ما تخلص بتروح لسطور
     النوايا التانية (مش ترجع من الأول)، وسطر مستعمل مبيتعرضش تاني. */
  var list = GREETING_REPLIES_BY_INTENT[intent].slice();
  ["how", "news", "hello"].forEach(function(k){
    if(k === intent) return;
    list = list.concat(GREETING_REPLIES_BY_INTENT[k]);
  });
  var seen = {}, uniq = [];
  for(var i = 0; i < list.length; i++){
    if(seen[list[i]]) continue;
    seen[list[i]] = true; uniq.push(list[i]);
  }
  var used = greetingUsedLines;
  for(var k = 0; k < uniq.length; k++){
    if(used.indexOf(uniq[k]) < 0){
      used.push(uniq[k]);
      if(used.length > 10) used.shift();
      return uniq[k];
    }
  }
  return rotateReply(uniq, "greeting-" + intent);
}
function answerQuestion(raw){
  if(!state) return "افتح التطبيق بكلمة المرور الأول.";
  var q = normalizeChatText(raw);
  /* كلمة إنجليزي وسط كلام عربي: بنفهمها زي مرادفها العربي في نفس
     مكانها، عشان «كام sales النهارده» تبقى زي «كام مبيعاتي النهارده». */
  if(/[a-z]/.test(q)){
    var enWords = [["subscriptions","اشتراكات"],["subscription","اشتراك"],
      ["customers","عملاء"],["customer","عميل"],["expenses","مصروفات"],
      ["expense","مصروف"],["revenue","ايراد"],["income","دخل"],
      ["profit","مكسب"],["sales","مبيعات"],["sale","مبيعات"],["subs","اشتراك"]];
    enWords.forEach(function(pair){
      q = q.replace(new RegExp("\\b" + pair[0] + "\\b", "g"), pair[1]);
    });
  }
  if(!q) return chatHelp();
  /* تحية: دي آخر احتياطي بس (مفيش مفتاح أو المزوّد فشل). الرد بيتغير كل
     مرة وبيسأل سؤال، عشان ما يبقاش نفس الجملة كل مرة. */
  if(isChatGreeting(q)) return chatGreetingReply(q);
  if(hasAny(q, ["تقدر تعمل ايه","بتعمل ايه","مساعده","ساعدني","ازاي استخدمك","تعرف تعمل ايه"]))
    return chatHelp();
  /* «مين عليه ملاحظة»: قايمة الملاحظات، مش قايمة الفلوس */
  if(/(ملاحظه|ملاحظة|ملاحظات)/.test(q) && /(مين|فين|اللي|عليه|عليهم|عندي)/.test(q) &&
     !/(ضيف|اضف|سجل|عدل|امسح|احذف)/.test(q)){
    var noted = state.customers.filter(function(c){
      return String(c.notes || "").trim().length > 0;
    });
    if(!noted.length) return "مفيش ملاحظات مسجلة على أي عميل لسه.";
    return "عندك " + noted.length + " عميل عليهم ملاحظات:\n" +
      noted.slice(0, 10).map(function(c){
        return "• " + c.name + " — " + String(c.notes || "").trim();
      }).join("\n");
  }
  /* «عندي كام رقم مسجل»: عدد الأرقام */
  if(/(كام|قد ايه|قدايه)/.test(q) && /(رقم|ارقام|أرقام|موبايل|تليفون|تليفونات)/.test(q) &&
     !/(رقم خالد|رقمه|رقمها)/.test(q)){
    var withPhone = state.customers.filter(function(c){
      return String(c.phone || "").replace(/\D/g, "").length >= 8;
    });
    return "عندك " + withPhone.length + " عميل من " + state.customers.length +
      " عليهم أرقام موبايل مسجلة.";
  }
  /* طلب نسخة احتياطية بكلام أمر، مش «إزاي» */
  if(/(نسخه|نسخة|باكاب|احتياطي|احتياطيه)/.test(q) &&
     /(عايز|عاوز|طلع|أطلع|اطلع|اعمل|خد|محتاج|اعملي)/.test(q)){
    return "النسخة الاحتياطية من الإعدادات ⚙️ → «نسخة احتياطية» → «تصدير»: هينزل ملف على الموبايل. " +
      "و«استيراد» بيرجّعها على أي جهاز بنفس كلمة المرور. اعملها قبل أي تحديث كبير.";
  }
  /* «كلمة المرور بتاعتي إيه»: مفيش طريقة نقولها، وبنقول ده صريح */
  if(/(كلمه المرور|كلمة المرور|الباسورد|باسورد|password)/.test(q) &&
     /(ايه|إيه|كام|قولي|فكرني|نسيتها|عايز)/.test(q) &&
     !/(تغيير|اغير|أغير|اعدل|ازاي|إزاي|كيف)/.test(q)){
    return "كلمة المرور مشفّرة ومش متخزنة كنص، فمفيش حد يقدر يشوفها — لا أنا ولا أنت. " +
      "لو نسيتها، البيانات نفسها مش هتفتح، فالنسخة الاحتياطية هي اللي تنقذك. " +
      "ولو عايز تغيّرها: الإعدادات ← «تغيير كلمة المرور».";
  }
  /* «بياناتي محفوظة فين»: خصوصية بصراحة */
  if(/(البيانات|بياناتي|داتا|معلوماتي)/.test(q) &&
     /(فين|محفوظ|بتتحفظ|بتتخزن|مشفره|مشفرة|حد بيشوف|بيطلع)/.test(q)){
    return "كل حاجة محفوظة على جهازك بس، مشفّرة بكلمة المرور، ومفيش سيرفر بيخزّن بياناتك. " +
      "الحاجة الوحيدة اللي بتطلع بره هي سؤال البوت لما تحط مفتاح مزوّد: بيتبعت الاسم والمبالغ " +
      "والتواريخ والحالة — من غير أرقام تليفونات ولا إيميلات ولا ملاحظات. " +
      "النسخة الاحتياطية والتصدير بيحصلوا لما تدوس أنت، والتصدير منظّف (أسماء رمزية وأرقام مخفية).";
  }
  /* «آخر تحديث»: نسخة التطبيق وحالة التحديث من نفس مصدر الإعدادات */
  if(/(اخر تحديث|اخر اصدار|اصدار التطبيق|نسخه التطبيق|فيه تحديث|نسخة التطبيق)/.test(q)){
    var verLine = (typeof appVersionText === "function") ? appVersionText() : "";
    var swLine = (typeof swStatusText === "function") ? swStatusText() : "";
    if(verLine || swLine) return (verLine + (swLine ? "\n" + swLine : "")).trim();
  }
  /* «عدل الدفعة»: التعديل من الشاشة، مش تسجيل دفعة جديدة */
  if(/(عدل|غير|صحح)/.test(q) && /(دفعه|دفعة)/.test(q)){
    return "تعديل دفعة مسجلة بيتم من شاشة المالية: افتح البيع أو الاشتراك، دوس «تعديل»، " +
      "وغيّر المدفوع. ولو عايز تسجّل دفعة جديدة قولي: «خد من خالد ١٠٠» وأنا أطلعلك بطاقة تأكيد.";
  }
  /* «ايه الفرق بين الإلغاء والمسح»: شرح صريح بدل رد عام */
  if(/(فرق|الفرق)/.test(q) && /(الغاء|الغي|مسح|امسح|حذف|احذف)/.test(q)){
    return "الإلغاء: الاشتراك بيقف وبيفضى مكانه على الحساب، والباقي مش هيتحسب على العميل، " +
      "والسجل بيفضل موجود (تقدر تشوفه وتشوف اللي اتدفع).\n" +
      "المسح: السجل نفسه بيتشال خالص من الشغل، مش بيرجع.\n" +
      "قولي «الغي اشتراك محمود» أو «امسح اشتراك محمود» وأنا أطلعلك بطاقة تأكيد قبل أي حاجة.";
  }
  if(/(مسح|امسح|حذف|الغاء|الغي)/.test(q) && /(ولا|ولا ايه|ولا اية|افضل|أفضل)/.test(q)){
    return "الفرق باختصار: الإلغاء بيوقف الاشتراك ويسيبه في السجل، والمسح بيشيل السجل نهائي.";
  }
  /* «إزاي أعمل كذا» شرح، مش أمر: بنرد خطوات الشاشة أو الصيغة اللي أقدر أنفذها */
  if(/^(و\s*)?(ازاي|إزاي|كيف|اعمل ايه عشان|اعمل ايه علشان)\s/.test(q)){
    if(/(الغي|ألغي|الغاء|إلغاء|امسح|احذف|حذف)/.test(q))
      return "قولي: «الغي اشتراك محمود» أو «امسح مصروف إعلانات»، وأنا أطلعلك بطاقة تأكيد. مفيش حاجة بتتمسح قبل ما تدوس تنفيذ.";
    if(/(عدل|أعدل|اعدل|تعديل|أغير|اغير|تغيير)/.test(q))
      return "من «عملائي» افتح العميل ودوس «تعديل» لتغيير الاسم أو الرقم. أو قولي: «عدل رقم خالد لـ 01000000000» وأنا أجهزلك بطاقة.";
    if(/(دفعة|دفع|دفعت|سدد)/.test(q))
      return "قولي: «خد من خالد ١٠٠» أو «خالد دفع الباقي كله»، وأنا أطلعلك بطاقة تأكيد قبل أي حفظ.";
    if(/(نسخة|نسخه|احتياطي|باكاب|backup)/.test(q))
      return "النسخة الاحتياطية من الإعدادات ⚙️ → «نسخة احتياطية» → «تصدير». هتنزل ملف على الموبايل، و«استيراد» بيرجّعها على أي جهاز بنفس كلمة المرور.";
    if(/(كلمة المرور|الباسورد|باسورد|password)/.test(q))
      return "تغيير كلمة المرور من الإعدادات ⚙️ → «تغيير كلمة المرور». خد بالك: لو نسيتها البيانات مش هتترجع، فالنسخة الاحتياطية أهم.";
    if(/(حساب رئيسي|حساب رئيسى|حساباتي)/.test(q))
      return "من «حساباتي» دوس «＋ حساب رئيسي»، وحدّد المنصة والأماكن وتكلفة التجديد. تكلفة التجديد هي اللي بتتحسب في المالية مرة واحدة للحساب.";
    if(/(مصروف|مصاريف)/.test(q))
      return "من شاشة المالية دوس «＋ مصروف»، أو قولي: «سجل مصروف إعلانات ١٥٠» وأنا أجهزلك البطاقة قبل أي حفظ.";
    if(/(بيع|مبيعات)/.test(q))
      return "قولي: «سجل بيع لخالد شاهد ٥٠٠ دفع ٢٠٠»، وأنا أطلعلك بطاقة تأكيد فيها كل التفاصيل.";
    if(/(اشتراك|تجديد)/.test(q))
      return "من صفحة العميل دوس «＋ اشتراك»، أو قولي: «ضيف اشتراك لخالد نتفليكس شهر ٤٠٠» وأنا أجهزلك البطاقة.";
    if(/(عميل|زبون)/.test(q))
      return "من عملائي دوس «＋ عميل»، اكتب الاسم والرقم، وبعدها ضيف اشتراكه من صفحته. أو قولي: «ضيف عميل اسمه … ورقمه …» وأنا أجهزلك البطاقة.";
    if(/(ارباح|أرباح|مكسب|فلوس|ارقام|أرقام|حسابات)/.test(q))
      return "شاشة المالية فيها المبيعات والمصروفات وتكلفة الاشتراكات والربح، وتقدر تبدّل بين الشهر ده واللي فات وكل الفترة. أو اسألني: «كام مكسبي الشهر ده».";
    return "قولي اللي عايزه بالعامية وأنا أجهزلك بطاقة تأكيد: بيع، مصروف، عميل، اشتراك، أو دفع.";
  }

  /* «وكام الشهر اللي فات؟» بعد سؤال مبيعات: نفس السؤال بفترة تانية،
     مش سؤال عن مواعيد التجديد. */
  if(chatCtx && chatCtx.intent === "income" && chatCtx.incomeTopic &&
     /(الشهر اللي فات|الشهر الماضي|الشهر ده|امبارح|النهارده|النهاردة|الاسبوع ده|الاسبوع اللي فات|كل الفتره|كل الفترة)/.test(q) &&
     !/(عميل|عملاء|اشتراك|اشتراكات|حساب|حسابات|تجديد|بيخلص|هيخلص|مين)/.test(q) &&
     !/(مبيعات|مصروف|مصاريف|ربح|مكسب|كسبت|صرفت|صرف)/.test(q)){
    var incTopic = chatCtx.incomeTopic === "profit" ? "مكسب" :
      (chatCtx.incomeTopic === "expense" ? "مصروفات" : "مبيعات");
    var incAns = aiMoneyAnswer(incTopic + " " + q, null);
    if(incAns) return incAns;
  }

  /* «وكام اشتراك ملغي؟»: عدد الملغي من السجلات */
  if(/(كام|قد ايه|قدايه|اد ايه)/.test(q) &&
     /(ملغي|ملغى|ملغيه|ملغية|متلغي|اتلغي|الغاء)/.test(q) &&
     /(اشتراك|اشتراكات)/.test(q)){
    var cancSubs = state.subscriptions.filter(function(s){
      return String(s.status || "") === "cancelled";
    });
    rememberCtx({ intent:"count" });
    return "عندك " + cancSubs.length + " اشتراك ملغي مسجل" +
      (cancSubs.length ? "." : " لسه.");
  }
  /* «فاضل كام يوم؟» بعد سؤال عن اشتراك عميل: نفس العميل، مش كل العملاء */
  if(chatCtx && chatCtx.customerId &&
     /(فاضل|باقي|متبقي|متبقى)\s*(كام|قد ايه|قدايه)?\s*(يوم|ايام|أيام)/.test(q)){
    var daysCust = findCustomer(chatCtx.customerId);
    if(daysCust){
      var daysSubs = state.subscriptions.filter(function(s){
        return s.customerId === daysCust.id && String(s.status || "") !== "cancelled" &&
          s.end >= todayStr();
      }).sort(function(x, y){ return x.end < y.end ? -1 : 1; });
      if(daysSubs.length){
        var dd = Math.max(0, Math.round((parseDate(daysSubs[0].end) - parseDate(todayStr())) / 86400000));
        return daysCust.name + " فاضل " + dd + " يوم على اشتراك " +
          subPlatformName(daysSubs[0]) + " (هيخلص " + fmtDate(daysSubs[0].end) + ").";
      }
    }
  }

  /* «فكرني/نبهني»: بنقول الميعاد بالظبط، وبعدها الطريق اللي بيعمل
     تنبيه حقيقي (تصدير التقويم للحسابات الرئيسية). */
  if(/(فكرني|فكرنى|نبهني|نبهنى|ذكرني|ذكرنى|تنبيه|تنبيهات)/.test(q)){
    var remMatched = customersInQuestion(q);
    var remLine = "";
    /* حساب رئيسي بالاسم: ميعاده وتكلفة تجديده */
    var remAcc = accountInQuestion(q);
    if(remAcc && !remMatched.length){
      var remAccDays = Math.max(0, Math.round((parseDate(remAcc.end) - parseDate(todayStr())) / 86400000));
      remLine = "الحساب «" + remAcc.name + "» (" + accountPlatformName(remAcc) + ") هيخلص " +
        fmtDate(remAcc.end) + " (باقي " + remAccDays + " يوم)" +
        (num(remAcc.renewalCost) > 0 ? "، وتجديده بـ " + money(num(remAcc.renewalCost)) : "") + ". ";
    }
    if(remMatched.length){
      var remCust = remMatched[0];
      var remSubs = state.subscriptions.filter(function(x){
        return x.customerId === remCust.id && String(x.status || "") !== "cancelled" && x.end >= todayStr();
      }).sort(function(x, y){ return x.end < y.end ? -1 : 1; });
      if(remSubs.length){
        var remDays = Math.max(0, Math.round((parseDate(remSubs[0].end) - parseDate(todayStr())) / 86400000));
        remLine = remCust.name + " اشتراكه في " + subPlatformName(remSubs[0]) +
          " هيخلص " + fmtDate(remSubs[0].end) + " (باقي " + remDays + " يوم). ";
        rememberCtx({ intent:"customer", customerId:remCust.id });
      } else {
        remLine = remCust.name + " معندوش اشتراك شغال لسه. ";
      }
    }
    return remLine + "التنبيه نفسه بيتظبط للحسابات الرئيسية: حساباتي ← «تصدير للتقويم» " +
      "بينزّل ملف فيه تنبيه قبل 3 أيام وقبل يوم، وتستورده في تقويم جوجل.";
  }

  var platform = platformInQuestion(q);
  var account = accountInQuestion(q);
  /* بند ١٥: «الحساب الرئيسي» كوصف عام مش اسم — بنحلّه للحساب الوحيد
     الشغال، أو لحساب المنصة المذكورة، بدل «مش معايا تفاصيل كفاية». */
  if(!account && /(الحساب الرييسي|حسابي الرييسي|الحساب الاساسي|الحساب الأساسي|الحساب الرئيسي|حسابي الرئيسي)/.test(q)){
    var actAccs = state.accounts.filter(function(a){ return a.status !== "paused"; });
    if(actAccs.length === 1) account = actAccs[0];
    else if(platform){
      var platAccs = actAccs.filter(function(a){
        return normalizeChatText(accountPlatformName(a)) === normalizeChatText(platform.name);
      });
      if(platAccs.length === 1) account = platAccs[0];
    }
  }
  var matched = customersInQuestion(q);
  /* «وكام دفعت؟» بعد كلام عن عميل: المدفوع بتاعه هو، مش عدد العملاء */
  if(!matched.length && chatCtx && chatCtx.customerId &&
     /(^|\s)(دفعت|دفع|سدد|سددت)(\s|$)/.test(q) &&
     /(كام|قد ايه|قدايه|اد ايه)/.test(q) &&
     !/(باقي|فاضل|متبقي|متبقى|منه|عليه|عليها)/.test(q)){
    var payCtxCust = findCustomer(chatCtx.customerId);
    if(payCtxCust) return customerPaidAnswer(payCtxCust);
  }
  /* ضمير بيرجع لآخر عميل اتكلمنا عنه: «فاضل عليه كام» بعد سؤال عن
     خالد سؤال عن خالد، مش عن مواعيد التجديد ومش اسم جديد. */
  /* «كام باقي على <اسم مش موجود>»: نقول مفيش عميل بالاسم ده بدل ما
     نرد بعدد العملاء كأن السؤال عن العدد. */
  if(!matched.length){
    var unknownDebt = q.match(/^(?:كام\s+)?(?:باقي|فاضل|متبقي|متبقى)\s+علي\s+(.+)$/);
    if(unknownDebt){
      var uname = unknownDebt[1].replace(/^(العميل|عميل)\s+/, "").trim();
      if(uname && !/^(مين|مين دول|العملاء|كلهم|الكل|الناس)$/.test(uname) &&
         !/(كام|فلوس|جنيه|النهارده|الشهر)/.test(uname)){
        var near = state.customers.filter(function(c){
          var n = normalizeChatText(c.name);
          return n.indexOf(uname) >= 0 || uname.indexOf(n) >= 0;
        });
        if(!near.length)
          return "مفيش عميل عندي اسمه " + uname + ". اسمه إيه بالظبط في عملائي؟";
        if(near.length === 1) matched = [near[0]];
      }
    }
  }
  /* «قصدي خالد» بعد سؤال عن فلوس: رصيد خالد، مش كارت بياناته */
  var justName = /^(?:قصدي|لا|لأ|لاء)?\s*(?:العميل\s+)?([^\s]+)\s*$/.exec(q);
  var prevUserMoney = false;
  if(typeof chatMessages !== "undefined"){
    for(var pu = chatMessages.length - 1; pu >= 0; pu--){
      var pum = chatMessages[pu];
      if(!pum || pum.who !== "user" || pum.thinking) continue;
      /* الرسالة الحالية نفسها مش «الكلام اللي قبله» */
      if(normalizeChatText(pum.text || "") === q) continue;
      prevUserMoney = /(كام|قد ايه|عليه|باقي|فاضل|مدفعش)/.test(normalizeChatText(pum.text || ""));
      break;
    }
  }
  if(justName && prevUserMoney){
    var jc = customersInQuestion(justName[1]);
    if(jc.length === 1){
      rememberCtx({ intent:"debt", customerId:jc[0].id });
      return customerDebtAnswer(jc[0]);
    }
  }
  var pronounMoney = /(^|\s)(منه|منها|منهم|عنه|عنها|عليه|عليها|ليه|ليها)(\s|$)/.test(q) ||
    (/(^|\s)(هو|هي|هما)(\s|$)/.test(q) &&
     /(دفع|دفعت|سدد|عليه|باقي|فاضل|متبقي)/.test(q));
  if(!matched.length && pronounMoney){
    var pCust = (chatCtx && chatCtx.customerId) ? findCustomer(chatCtx.customerId) : null;
    /* مفيش سياق محفوظ؟ آخر عميل اتذكر في الكلام اللي فات */
    if(!pCust && typeof chatMessages !== "undefined"){
      for(var mi = chatMessages.length - 1; mi >= 0 && !pCust; mi--){
        var mm2 = chatMessages[mi];
        if(!mm2 || mm2.thinking) continue;
        var foundC = customersInQuestion(normalizeChatText(mm2.text || ""));
        if(foundC && foundC.length === 1) pCust = foundC[0];
      }
    }
    if(pCust){
      matched = [pCust];
      rememberCtx({ intent:"customer", customerId:pCust.id });
      /* «دفع كام؟» بالضمير: المدفوع من السجلات، مش عدد العملاء */
      if(/(كام|قد ايه|قدايه|اد ايه|مبلغ)/.test(q) &&
         /(دفع|دفعت|سدد|سددت)/.test(q) &&
         !/(باقي|فاضل|متبقي|متبقى)/.test(q) &&
         !/(يوم|ايام|أيام|هيخلص|ينتهي|تنتهي|امتى|امتي|تاريخ|ساعه|ساعة)/.test(q))
        return customerPaidAnswer(pCust);
      /* سؤال عن الرصيد بالضمير: بنجاوب من نفس مكان الرصيد على طول،
         عشان مسار المتابعة مبيخطفش السؤال. */
      if(/(كام|قد ايه|قدايه|اد ايه|مبلغ)/.test(q) &&
         /(باقي|فاضل|متبقي|متبقى|عليه|عليها|دفع)/.test(q) &&
         !/(يوم|ايام|أيام|هيخلص|ينتهي|تنتهي|امتى|امتي|تاريخ|ساعه|ساعة)/.test(q)){
        rememberCtx({ intent:"debt", customerId:pCust.id });
        return customerDebtAnswer(pCust);
      }
    }
  }
  var range = parseChatDate(q);
  if(range && range.invalid)
    return "التاريخ ده مش مظبوط.";

  /* «اشتركوا امتي» و«بدايات الاشتراكات»: تواريخ البداية من السجلات نفسها */
  if(/(اشترك|اشتركو|اشتركوا|بدا|بدأ|بدايه|بداية|بدايات|بدأت)/.test(q) &&
     /(امتي|امتى|تاريخ|تواريخ|وقت|امته)/.test(q)){
    var subsNow = (state.subscriptions || []).filter(function(x){ return x.status !== "cancelled"; });
    if(!subsNow.length) return "مفيش اشتراكات مسجلة عندك دلوقتي.";
    var startLines = subsNow.slice(0, 8).map(function(x){
      var c = (state.customers || []).filter(function(y){ return y.id === x.customerId; })[0];
      return "• " + ((c && c.name) || "عميل") + " — " + (subPlatformName(x) || "اشتراك") +
        " — بدأ " + fmtDate(x.start) + (x.end ? " وبيخلص " + fmtDate(x.end) : "");
    });
    return "الاشتراكات المسجلة (" + subsNow.length + "):\n" + startLines.join("\n");
  }

  /* «مين هيخلص قريب» بنفس قاعدة التنبيه اللي على الرئيسية (5 أيام)،
     عشان الشاشة والبوت يقولوا نفس الكلام. */
  if(/(هيخلص|هتخلص|يخلص|ينتهي|تنتهي|خلصان)/.test(q) &&
     /(قريب|قربت|قربوا|خلال|الايام الجايه|الأيام الجاية|الايام اللي جايه)/.test(q)){
    /* لو قال فترة صريحة («خلال شهر»، «خلال 10 أيام»، «الأسبوع الجاي»)
       بنستخدمها هي، مش الـ5 أيام الافتراضية. */
    var rngSoon = null;
    try{ rngSoon = (typeof parseChatDate === "function") ? parseChatDate(q) : null; }catch(e){ rngSoon = null; }
    if(rngSoon && !rngSoon.invalid && rngSoon.from && rngSoon.to){
      var todayS = (typeof todayStr === "function") ? todayStr() : rngSoon.from;
      var inRange = (state.subscriptions || []).filter(function(x){
        return x && x.end && x.end >= rngSoon.from && x.end <= rngSoon.to;
      }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
      if(!inRange.length) return "مفيش اشتراك هيخلص " + rngSoon.label + ".";
      return "هيخلص " + rngSoon.label + " (" + inRange.length + "):\n" +
        inRange.map(function(x){
          var c = (state.customers || []).filter(function(y){ return y.id === x.customerId; })[0];
          var dd = (typeof diffDays === "function") ? diffDays(todayS, x.end) : 0;
          return "• " + ((c && c.name) || "عميل") + " — " + ((typeof subPlatformName === "function" ? subPlatformName(x) : "") || "اشتراك") +
            " — " + (dd <= 0 ? "النهاردة" : "فاضل " + dd + " يوم") + " (" + fmtDate(x.end) + ")";
        }).join("\n");
    }
    var soonList = (typeof subsExpiringSoon === "function") ? subsExpiringSoon() : [];
    if(!soonList.length) return "مفيش اشتراك هيخلص خلال 5 أيام الجايين.";
    return "هيخلص خلال 5 أيام (" + soonList.length + "):\n" +
      soonList.map(function(r){
        return "• " + r.customer + " — " + r.service + " — " +
          (r.days === 0 ? "النهاردة" : "فاضل " + r.days + " يوم") +
          " (" + fmtDate(r.sub.end) + ")";
      }).join("\n");
  }

  /* أمر تسجيل مش ممكن يتنفذ من غير البوت الذكي: نقولها بصراحة
     بدل ما نرد إجابة اشتراكات غلط على «سجل بيع». */
  var isActionAsk = /^(سجل|ضيف|اضف|أضف|احذف|امسح|عدل|غير)\s/.test(q) ||
    /(عايز|ممكن|محتاج)\s+(تسجل|تضيف|تحذف|تعدل)/.test(q);
  if(isActionAsk && /(بيع|مبيعات|مصروف|مصاريف|اشتراك|دفع|عميل)/.test(q) &&
     !/(ايه|كام|فين|امتى|امتي|ليه|ازاي|ازاى|وريني|اعرض|قايمة|قائمة|ملخص)/.test(q)){
    var keyOn = (typeof aiKey === "function") ? aiKey() : "";
    if(!keyOn)
      return "تسجيل الحركات بالكلام محتاج البوت الذكي شغال. حط مفتاح Gemini أو Groq من الإعدادات ⚙️ قسم «البوت الذكي»، أو سجلها من شاشة المالية في ثانية.";
  }

  /* الفلوس والأسئلة المفتوحة بتتجاوب قبل أي مسار تاني، عشان
     «كام مصروفات النهارده» و«مين عليه فلوس» ميتجاوبوش من قوالب
     الاشتراكات القديمة. */
  /* متابعة بفترة بس: «والشهر» بعد سؤال عن الربح = نفس السؤال على
     الشهر، مش قائمة مساعدة. */
  var periodFix = /^(لا|لأ|لاء|قصدي|انا اقصد|أنا أقصد)\s/.test(q) &&
    /(الشهر|شهر|النهارده|النهاردة|اليوم|الاسبوع|الأسبوع)/.test(q);
  if(chatCtx && chatCtx.intent === "income" && (q.split(" ").length <= 3 || periodFix) &&
     /(الشهر|شهر|النهارده|النهاردة|اليوم|الاسبوع|الأسبوع)/.test(q) &&
     !hasAny(q, ["مبيعات","مبيعاتي","مصروف","مصروفات","مصاريف","ربح","مكسب","ارباح","صافي"]) &&
     !platform && !account && !matched.length){
    var fRange = /(الشهر اللي فات|الشهر الماضي)/.test(q) ? financeRange("last")
      : /(النهارده|النهاردة|اليوم)/.test(q) ? { from:todayStr(), to:todayStr(), label:"النهارده" }
      : financeRange("month");
    var followMoney = aiMoneyAnswer("مكسب", fRange);
    if(followMoney) return followMoney;
  }
  var moneyAns = aiMoneyAnswer(q, range);
  if(moneyAns) return moneyAns;
  var openAnsEarly = aiOpenAnswer(q);
  if(openAnsEarly) return openAnsEarly;

  var tokens = q.split(" ");
  var wantsCount = hasAny(q, ["كام","عدد","قد ايه"]);
  var wantsWho = hasAny(q, ["مين","اسماء","قائمه","قايمه"]);
  var wantsWhen = hasAny(q, ["امتي","ميعاد","موعد"]);
  var expiryWords = hasAny(q, ["يخلص","ينتهي","انتهاء","هيخلص","بيخلص","بتخلص","هتخلص",
    "تنتهي","تجديد","يجدد","يخلصوا","هيخلصوا","خلص","خلصوا","خلصت","فاضل"]);
  var accountWords = hasAny(q, ["حساباتي","حسابات","حساب","فاميلي"]) || !!account;
  var customerWords = hasAny(q, ["عميل","عملاء","زبون","زباين","واحد","فرد","افراد","ناس","شخص","اشتراك"]);
  var unpaidWords = hasAny(q, ["مدفعش","مدفعوش","ما دفعش","ما دفعوش","لم يدفع","لسه مدفع",
    "عليه فلوس","عليهم فلوس","عليهم كام","لسه عليه","فلوس ليا","ديون","مستحقات","متاخرات",
    "اللي مدفع","متاخر في الدفع","باقي عليه","باقي عليهم"]);

  /* متابعات قصيرة على كلامنا اللي فات */
  var isFollowup = chatCtx && tokens.length <= 7 &&
    (hasAny(q, ["فيهم","دول","هم","طب","وكام","ومين","وايه","كده"]) ||
     tokens[0] === "و" || q.charAt(0) === "و" ||
     (range && tokens.length <= 3));
  if(isFollowup && !platform && !account && !matched.length){
    /* بعد سؤال عن رصيد عميل: «وكام باقي» = نفس الرصيد */
    if(chatCtx.intent === "debt" && chatCtx.customerId && /(باقي|فاضل|متبقي|متبقى|عليه)/.test(q)){
      var dCust = findCustomer(chatCtx.customerId);
      if(dCust) return customerDebtAnswer(dCust);
    }
    /* بعد سؤال عن أرصدة العملاء: «وكام الإجمالي» = إجمالي المستحق */
    if(chatCtx.intent === "debt" && /(اجمالي|إجمالي|الكلي|الكل|كله|كلهم)/.test(q)){
      var owedAllNow = 0;
      try{
        aiSalesRowsAll().forEach(function(r){ owedAllNow += Math.max(0, num(r.amount) - num(r.paid)); });
      }catch(e){}
      return "إجمالي اللي لسه على العملاء " + money(owedAllNow) + ".";
    }
    if(unpaidWords && chatCtx.subIds)
      return unpaidAnswer(null, null, chatCtx.subIds);
    if((wantsWho || hasAny(q, ["اسماءهم","اسمائهم"])) && chatCtx.subIds && chatCtx.subIds.length){
      var ctxSubs = state.subscriptions.filter(function(s){
        return chatCtx.subIds.indexOf(s.id) >= 0;
      }).sort(function(x,y){ return x.end < y.end ? -1 : 1; });
      return listSubsAnswer(ctxSubs, "دول");
    }
    /* بند ١٢: سؤال متابعة عن الميعاد بعد الكلام عن عميل معيّن */
    if(chatCtx.customerId && /(هيخلص|ينتهي|تنتهي|امتى|امتي|فاضل|باقي كام يوم)/.test(q)){
      var fCust = findCustomer(chatCtx.customerId);
      if(fCust){
        var fSubs = state.subscriptions.filter(function(s){
          return s.customerId === fCust.id && String(s.status || "") !== "cancelled";
        }).sort(function(a,b){ return a.end < b.end ? -1 : 1; });
        if(fSubs.length)
          return fSubs.map(function(s){
            return fCust.name + " — " + subPlatformName(s) + " هيخلص " +
              fmtDate(s.end) + " (" + daysText(s.end) + ").";
          }).join("\n");
      }
    }
    if(range && chatCtx.intent === "expiry"){
      var cPlat = chatCtx.platformName
        ? state.platforms.filter(function(p){ return p.name === chatCtx.platformName; })[0] || null
        : null;
      var cAcc = chatCtx.accountId ? findAccount(chatCtx.accountId) : null;
      rememberCtx({ range:range,
        subIds:expirySubsFor(range, cPlat, cAcc).map(function(s){ return s.id; }) });
      return chatCtx.wantsAccounts && !chatCtx.wantsCustomers
        ? accountExpiryAnswer(q, range, cPlat)
        : customerExpiryAnswer(q, range, cPlat);
    }
    /* سؤال عن عدد الاشتراكات الشغالة: عدد من البيانات، مش قايمة قديمة */
    if(wantsCount && /(شغال|شغاله|شغالة|فعال|موجود)/.test(q) &&
       hasAny(q, ["اشتراك","اشتراكات"]))
      return countsAnswer(q, platform);
    if(wantsCount && chatCtx.subIds)
      return "دول " + chatCtx.subIds.length + " اشتراك.";
  }

  /* «كام تجديد عملته الشهر ده»: عدد التجديدات المسجلة، مش مواعيد */
  if(/(كام|عدد|قد ايه|قدايه)/.test(q) && /(تجديد|تجديدات)/.test(q) &&
     !/(امتى|هيخلص|ينتهي|بيخلص)/.test(q)){
    var renFrom = todayStr().slice(0, 8) + "01", renTo = endOfMonthStr(renFrom);
    var renCount = 0, renTotal = 0;
    (state.subscriptions || []).forEach(function(s){
      (s.history || []).forEach(function(h){
        if(String(h.type || "").indexOf("تجديد") < 0) return;
        if(!(h.date >= renFrom && h.date <= renTo)) return;
        renCount++; renTotal += num(h.price);
      });
    });
    rememberCtx({ intent:"count" });
    return "عملت " + renCount + " تجديد الشهر ده" +
      (renCount ? " بإجمالي " + money(renTotal) + "." : " لسه.");
  }
  /* «ملخص النهارده»: أرقام اليوم نفسها، مش مواعيد التجديد بس */
  if(/(ملخص|اخبار|أخبار)/.test(q) && /(النهارده|النهاردة|اليوم)/.test(q)){
    var dayFin = null;
    try{ dayFin = financeTotals({ from: todayStr(), to: todayStr(), label: "النهارده" }); }catch(e){ dayFin = null; }
    if(dayFin){
      rememberCtx({ intent:"income", range:{ from: todayStr(), to: todayStr(), label: "النهارده" },
        incomeTopic:"sales" });
      return "النهارده: مبيعات " + money(dayFin.sales) + "، اتدفع منها " + money(dayFin.paid) +
        "، مصروفات " + money(dayFin.expTotal) + "، والمكسب " + money(dayFin.profit) + ".";
    }
  }
  if(hasAny(q, ["ملخص","الوضع ايه","اخبار الشغل","عامل ايه في الشغل"])){
    var sRange = defaultChatRange("قريب");
    rememberCtx({ intent:"expiry", range:sRange, platformName:null, accountId:null,
      subIds:expirySubsFor(sRange, null, null).map(function(s){ return s.id; }) });
    return countsAnswer("عندي كام", null) + "\n" +
      customerExpiryAnswer(q, sRange, null) + "\n" +
      accountExpiryAnswer(q, sRange, null) + "\n" + unpaidAnswer(null);
  }

  /* «مين صاحب الرقم 0127...»: بحث بالرقم نفسه */
  var phoneInQ = q.match(/01\d{9}/);
  if(phoneInQ && /(مين|صاحب|بتاع|لمين|ل مين)/.test(q)){
    var byPhone = state.customers.filter(function(c){
      return String(c.phone || "").replace(/\D/g, "") === phoneInQ[0];
    })[0];
    if(byPhone){
      rememberCtx({ intent:"customer", customerId:byPhone.id });
      return "الرقم " + phoneInQ[0] + " بتاع " + byPhone.name + ".";
    }
    return "مفيش عميل عندك بالرقم " + phoneInQ[0] + ".";
  }
  /* رقم واتساب عميل */
  if(hasAny(q, ["رقم","تليفون","موبايل","واتساب","فون"])){
    var phoneCust = matched.length === 1 ? matched[0]
      : (chatCtx && chatCtx.customerId ? findCustomer(chatCtx.customerId) : null);
    if(matched.length > 1)
      return "لقيت أكتر من عميل بالاسم ده: " +
        matched.map(function(c){ return c.name; }).join("، ") + ". قصدك مين فيهم؟";
    if(phoneCust){
      rememberCtx({ intent:"phone", customerId:phoneCust.id });
      return phoneCust.phone
        ? "رقم " + phoneCust.name + ": " + phoneCust.phone
        : "مش مسجل رقم لـ " + phoneCust.name + " لسه.";
    }
    return "رقم مين؟";
  }

  /* دخل / مبيعات */
  if(hasAny(q, ["دخل","دخلت","مبيعات","كسبت","مكسب","ايراد","ارباح","ربح",
      "جبت كام","عملت كام","جالي كام","قبضت","حصلت كام","هكسب","اكسب كام"])){
    var iRange = wholeMonthRange(q, range);
    rememberCtx({ intent:"income", range:iRange || null });
    return incomeAnswer(q, iRange || null);
  }


  /* اللي مدفعوش */
  if(unpaidWords){
    var uCust = matched.length === 1 ? matched[0] : null;
    var uSubs = state.subscriptions.filter(function(s){
      return s.status !== "cancelled" && num(s.price) - num(s.paid) > 0 &&
        (!platform || subPlatformName(s) === platform.name) &&
        (!account || s.accountId === account.id) &&
        (!uCust || s.customerId === uCust.id);
    });
    rememberCtx({ intent:"unpaid", platformName:platform ? platform.name : null,
      accountId:account ? account.id : null,
      customerId:uCust ? uCust.id : null,
      subIds:uSubs.map(function(s){ return s.id; }) });
    return unpaidAnswer(platform, account,
      uCust ? uSubs.map(function(s){ return s.id; }) : null);
  }

  /* سعر */
  if(hasAny(q, ["بكام","سعر","تكلفه","تكلفة","بيكلف","ثمن"])){
    if(matched.length > 1)
      return "لقيت أكتر من عميل بالاسم ده: " +
        matched.map(function(c){ return c.name; }).join("، ") + ". قصدك مين فيهم؟";
    return priceAnswer(q, matched.length === 1 ? matched[0] : null, platform, account);
  }

  /* أماكن فاضية / مشغولة */
  if(hasAny(q, ["اماكن","مكان","مقعد","مقاعد","فاضي","فاضيه","متاح","مشغول","فاضل فيه","فيه مكان"])){
    rememberCtx({ intent:"seats", platformName:platform ? platform.name : null,
      accountId:account ? account.id : null });
    return seatsAnswer(q, platform);
  }

  /* أقرب حاجة هتخلص */
  if(hasAny(q, ["اقرب","اول حساب","اول اشتراك","اول واحد هيخلص","اللي جاي الاول"])){
    return nearestAnswer(accountWords && !customerWords, platform, account);
  }

  /* خلص ومجددش */
  var pastWords = ["خلص","خلصوا","خلصت","انتهي","انتهوا","منتهي","منتهيه","منتهيين"];
  var isPast = pastWords.some(function(w){ return tokens.indexOf(w) >= 0; });
  if(hasAny(q, ["مجددش","مجددوش","ما جددش","من غير تجديد"]) || (isPast && !range)){
    if(accountWords && !customerWords && !hasAny(q, ["مين"])){
      var pastRange = chatRange("0000-01-01", addDays(todayStr(),-1), "وخلصوا خلاص");
      rememberCtx({ intent:"expiry", range:pastRange, wantsAccounts:true, wantsCustomers:false });
      return accountExpiryAnswer(q, pastRange, platform);
    }
    return expiredAnswer(platform, account);
  }

  /* اشتراكات بدأت / اتجددت في فترة */
  if(hasAny(q, ["بدا","بدات","ابتدا","اشتركوا","اشترك","جددوا","اتجدد","جدد"]) && range){
    return startedAnswer(wholeMonthRange(q, range), platform);
  }

  /* مين قاعد على حساب / عملاء منصة */
  var onWords = hasAny(q, ["قاعد","قاعدين","علي حساب","على حساب","علي منصه","في حساب",
    "عملاء","زباين","مين في","مين علي","اللي في","اللي علي"]);
  if(account && (onWords || wantsCount || wantsWho) && !wantsWhen && !expiryWords)
    return onAccountAnswer(account);
  if(platform && !account && (onWords || (wantsWho && customerWords)) && !wantsWhen && !expiryWords && !range)
    return onPlatformAnswer(platform);

  /* عميل بعينه */
  if(matched.length > 1 && (wantsWhen || expiryWords || hasAny(q, ["بيانات","اشتراكه","اشتراكات"])))
    return "لقيت أكتر من عميل بالاسم ده: " +
      matched.map(function(c){ return c.name; }).join("، ") + ". قصدك مين فيهم؟";
  /* «خالد عليه كام وسارة عليها كام»: إجابة لكل واحد اتسمى */
  if(matched.length > 1 && /(كام|قد ايه|قدايه|اد ايه)/.test(q) &&
     /(عليه|عليها|عليهم|باقي|فاضل|متبقي|متبقى)/.test(q) &&
     !wantsWhen && !expiryWords){
    return matched.slice(0, 5).map(function(c){ return customerDebtAnswer(c); }).join("\n");
  }
  if(matched.length === 1){
    var cust = matched[0];
    var cSubs = state.subscriptions.filter(function(s){
      return s.customerId === cust.id && s.status !== "cancelled" &&
        (!platform || subPlatformName(s) === platform.name);
    }).sort(function(x,y){ return x.end < y.end ? -1 : 1; });
    rememberCtx({ intent:"customer", customerId:cust.id,
      platformName:platform ? platform.name : null,
      subIds:cSubs.map(function(s){ return s.id; }) });
    /* «فاضل عليه كام» سؤال عن الفلوس مش عن مواعيد التجديد: الباقي
       بيجمع الاشتراكات والباقي من المبيعات. */
    if(/(دفع|دفعت|سدد|سددت)/.test(q) && /(كام|قد ايه|قدايه|اد ايه|مبلغ)/.test(q) &&
       !/(باقي|فاضل|متبقي|متبقى)/.test(q) &&
       !/(يوم|ايام|أيام|هيخلص|ينتهي|تنتهي|امتى|امتي|تاريخ)/.test(q)){
      rememberCtx({ intent:"customer", customerId:cust.id });
      return customerPaidAnswer(cust);
    }
    if(/(فاضل|باقي|متبقي|متبقى|عليه|عليها|علية)/.test(q) &&
       /(كام|قد ايه|قدايه|اد ايه|مبلغ|فلوس|جنيه)/.test(q) &&
       !/(يوم|ايام|أيام|هيخلص|ينتهي|تنتهي|امتى|امتي|تاريخ)/.test(q)){
      rememberCtx({ intent:"debt", customerId:cust.id });
      return customerDebtAnswer(cust);
    }
    /* «باقي كام يوم لاشتراك محمود» سؤال عن الميعاد مش عن الفلوس */
    if(wantsWhen || expiryWords || /(يوم|ايام|أيام)/.test(q)){
      if(!cSubs.length)
        return cust.name + " معندوش اشتراكات" + (platform ? " في " + platform.name : "") + " لسه.";
      return cSubs.map(function(s){
        return cust.name + " — " + subPlatformName(s) + " هيخلص " + fmtDate(s.end) +
          " (" + daysText(s.end) + ").";
      }).join("\n");
    }
    if(!wantsCount && !range) return customerAnswer(cust);
  }

  /* حساب بعينه */
  if(account && (wantsWhen || expiryWords || hasAny(q, ["بيانات","معلومات","اخبار"])))
    return accountInfoAnswer(account);

  /* «عندي كام مشترك» سؤال عدد مش مواعيد انتهاء: كان بيرد بقايمة اللي
     هيخلص النهاردة لما السؤال فيه «النهاردة». العدد بيتحسب من
     الاشتراكات الشغالة (اللي لسه ما خلصتش وملغيتش). */
  if(wantsCount && !expiryWords && !wantsWhen &&
     hasAny(q, ["مشترك","مشتركين","مشتركه","مشتركة"]) &&
     !/(هيخلص|ينتهي|تنتهي|امتى|امتي|فاضل|باقي|قرب|تجديد)/.test(q)){
    var actSubs = state.subscriptions.filter(function(s){
      return s.status !== "cancelled" && s.end >= todayStr() &&
        (!platform || subPlatformName(s) === platform.name);
    });
    var actCust = {};
    actSubs.forEach(function(s){ actCust[s.customerId] = 1; });
    var nActCust = Object.keys(actCust).length;
    if(!actSubs.length)
      return "مفيش مشتركين شغالين" + (platform ? " في " + platform.name : "") + " دلوقتي.";
    return "عندك " + nActCust + " مشترك شغال" + (platform ? " في " + platform.name : "") +
      (actSubs.length !== nActCust ? " (" + actSubs.length + " اشتراك)" : "") + ".";
  }

  /* انتهاء في تاريخ / فترة */
  if(expiryWords || wantsWhen || (range && (wantsWho || wantsCount || customerWords || accountWords))){
    var eRange = range || defaultChatRange(q);
    var wantsAccounts = accountWords && !hasAny(q, ["عميل","عملاء","زبون","واحد","فرد"]);
    var wantsCustomers = !wantsAccounts;
    rememberCtx({ intent:"expiry", range:eRange,
      platformName:platform ? platform.name : null,
      accountId:account ? account.id : null,
      wantsAccounts:wantsAccounts, wantsCustomers:wantsCustomers,
      subIds:expirySubsFor(eRange, platform, account).map(function(s){ return s.id; }) });
    if(account && !wantsAccounts)
      return listSubsAnswer(expirySubsFor(eRange, platform, account),
        "عملاء حساب " + account.name + " اللي موعدهم يخلص " + eRange.label);
    if(wantsAccounts && hasAny(q, ["عميل","عملاء"]))
      return customerExpiryAnswer(q, eRange, platform) + "\n" +
        accountExpiryAnswer(q, eRange, platform);
    if(wantsAccounts) return accountExpiryAnswer(q, eRange, platform);
    var ans = customerExpiryAnswer(q, eRange, platform);
    if(!customerWords){
      var accCount = state.accounts.filter(function(a){
        return a.status !== "paused" && inChatRange(a.end, eRange) &&
          (!platform || accountPlatformName(a) === platform.name);
      }).length;
      if(accCount)
        ans += "\nوعلى فكرة، عندك " + accCount + " حساب رئيسي هيخلص في نفس المعاد.";
    }
    return ans;
  }

  /* أعداد */
  if(wantsCount || hasAny(q, ["عندي"])){
    if(account) return onAccountAnswer(account);
    if(platform && customerWords) return onPlatformAnswer(platform);
    rememberCtx({ intent:"count", platformName:platform ? platform.name : null });
    return countsAnswer(q, platform);
  }
  if(matched.length === 1) return customerAnswer(matched[0]);
  if(account) return accountInfoAnswer(account);
  if(platform) return onPlatformAnswer(platform);

  /* أسئلة مفتوحة: بنحسبها من الأرقام ونرد عليها، ولو مش من النوع
     ده بنسأل سؤال محدد بدل أي رد عام. */
  var openAns = aiOpenAnswer(q);
  if(openAns) return openAns;
  return chatHelp();
   }

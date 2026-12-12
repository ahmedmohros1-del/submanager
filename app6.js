/* ============================================================
   app6.js — المزامنة السحابية (Firestore + تسجيل دخول جوجل)

   الفكرة:
   - الجهاز هو المصدر الأساسي. البيانات بتتحفظ في IndexedDB زي ما هي
     ومشفّرة بكلمة المرور، والتطبيق بيشتغل أوفلاين بالكامل.
   - المزامنة بتحصل في الخلفية: بنقارن اللي على الجهاز بآخر حاجة
     عرفناها عن السحابة (syncmeta)، ونبعت اللي اتغيّر، ونسحب اللي
     اتغيّر عند الأجهزة التانية.
   - كل سجل (عميل، حساب، باقة، اشتراك، بيع، مصروف، إعدادات) ليه
     updatedAt (u) و deviceId (d). عند التعارض: الأحدث u بيكسب
     (last write wins للسجل الواحد، مش للداتابيز كلها).
   - الحذف بيتسجل كـ tombstone (x:1) عشان السجل ما يرجعش من الجهاز
     التاني.
   - اللي بيتبعت للسحابة مشفّر بنفس مفتاح الجهاز (AES-GCM لكل سجل)،
     فجوجل مش بتشوف أسماء العملاء ولا الأرقام.
   ============================================================ */

var SYNC_META_KEY = "syncmeta_v1";
var SYNC_COLLECTIONS = ["customers","platforms","accounts","subscriptions","sales","expenses"];
var SYNC_OVERLAP_MS = 5 * 60000;   /* تداخل بسيط مع آخر سحب عشان فروق ساعات الأجهزة */
var SYNC_POLL_MS = 60000;
var SYNC_BATCH = 300;

var syncMeta = null;              /* {deviceId, lastPulledAt, lastSyncAt, records:{key:{u,c,h,x}}} */
var syncTransport = null;         /* {kind, uid, email, signIn, signOut, onAuth, getHeader, putHeader, list, put} */
var syncState = "off";            /* off | signedout | syncing | ok | offline | error */
var syncErrorText = "";
var syncBusy = false;
var syncApplied = false;
var syncPollTimer = null;
var syncDebounceTimer = null;
var syncAuthReady = false;

/* ---------- أدوات صغيرة ---------- */
function syncHash(s){
  var h = 5381;
  for(var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + ":" + s.length;
}
function syncNowIso(){ return new Date().toISOString(); }
function syncConfigured(){
  return !!(window.__SM_SYNC_TRANSPORT || window.__SM_SYNC_URL ||
            (window.SM_FIREBASE && window.SM_FIREBASE.apiKey && window.SM_FIREBASE.projectId));
}

/* ---------- meta (مش جوه بيانات المستخدم، عشان ما تتلخبطش مع النسخ الاحتياطي) ---------- */
function syncMetaLoad(){
  if(syncMeta) return Promise.resolve(syncMeta);
  return idbGet(SYNC_META_KEY).then(function(m){
    if(!m || typeof m !== "object" || Array.isArray(m)) m = {};
    if(typeof m.deviceId !== "string" || !m.deviceId) m.deviceId = uid();
    if(!m.records || typeof m.records !== "object" || Array.isArray(m.records)) m.records = {};
    if(typeof m.lastPulledAt !== "number") m.lastPulledAt = 0;
    if(typeof m.lastSyncAt !== "string") m.lastSyncAt = "";
    syncMeta = m;
    return m;
  });
}
function syncMetaSave(){
  if(!syncMeta) return Promise.resolve();
  return idbPut(SYNC_META_KEY, syncMeta).catch(function(){});
}

/* ---------- السجلات: قراءة، تفقيط، تغيير ---------- */
function syncRecords(){
  var out = {};
  if(!state) return out;
  SYNC_COLLECTIONS.forEach(function(coll){
    var list = Array.isArray(state[coll]) ? state[coll] : [];
    list.forEach(function(r){
      if(!r || typeof r !== "object" || Array.isArray(r)) return;
      if(r.id == null || String(r.id) === "") return;
      out[coll + "__" + String(r.id)] = { c: coll, i: String(r.id), json: JSON.stringify(r) };
    });
  });
  out["settings__main"] = { c: "settings", i: "main", json: JSON.stringify(state.settings || {}) };
  return out;
}
/* اللي اختلف عن آخر حالة عرفناها: حاجات جديدة أو متعدّلة، وسجلات اتمسحت */
function syncDiff(){
  var recs = syncRecords(), meta = syncMeta.records, put = [], del = [];
  Object.keys(recs).forEach(function(k){
    var r = recs[k], h = syncHash(r.json), m = meta[k];
    if(!m || m.h !== h) put.push({ key: k, c: r.c, i: r.i, json: r.json, h: h });
  });
  Object.keys(meta).forEach(function(k){
    if(recs[k]) return;
    if(meta[k] && meta[k].x) return;      /* اتسجل حذفه قبل كده */
    del.push({ key: k, c: meta[k].c || k.split("__")[0], i: k.slice(k.indexOf("__") + 2) });
  });
  return { put: put, del: del };
}
function syncLocalSet(coll, id, obj){
  if(!state) return false;
  if(coll === "settings"){
    state.settings = obj && typeof obj === "object" ? obj : {};
    normalizeState();
    return true;
  }
  if(!Array.isArray(state[coll])) state[coll] = [];
  var list = state[coll], hit = -1;
  for(var i = 0; i < list.length; i++){ if(list[i] && String(list[i].id) === String(id)){ hit = i; break; } }
  if(hit >= 0) list[hit] = obj; else list.push(obj);
  return true;
}
function syncLocalDelete(coll, id){
  if(!state || !Array.isArray(state[coll])) return false;
  var list = state[coll];
  for(var i = 0; i < list.length; i++){
    if(list[i] && String(list[i].id) === String(id)){ list.splice(i, 1); return true; }
  }
  return false;
}

/* ---------- التشفير: كل سجل لوحده ---------- */
function syncEncrypt(json){
  var iv = crypto.getRandomValues(new Uint8Array(12));
  var plain = new TextEncoder().encode(json);
  return crypto.subtle.encrypt({ name:"AES-GCM", iv:iv }, dataKey, plain).then(function(buf){
    return { iv: b64encode(iv.buffer), ct: b64encode(buf) };
  });
}
function syncDecrypt(ivB64, ctB64){
  if(!ivB64 || !ctB64) return Promise.resolve(null);
  return crypto.subtle.decrypt(
    { name:"AES-GCM", iv:new Uint8Array(b64decode(ivB64)) }, dataKey, b64decode(ctB64)
  ).then(function(buf){ return new TextDecoder().decode(buf); })
   .catch(function(){ return null; });   /* مفتاح تاني: نتجاهل السجل بدل ما نكسر المزامنة */
}

/* ---------- تطبيق اللي جه من السحابة ---------- */
function syncApply(docs){
  if(!docs || !docs.length) return Promise.resolve(0);
  var meta = syncMeta.records, chain = Promise.resolve(), changed = 0;
  docs.forEach(function(d){
    chain = chain.then(function(){
      if(!d || !d.key) return;
      var m = meta[d.key];
      if(m && typeof m.u === "number" && m.u >= d.u) return;      /* عندنا أحدث */
      if(d.x){
        if(syncLocalDelete(d.c, d.i)) changed++;
        meta[d.key] = { u:d.u, c:d.c, h:"", x:1 };
        return;
      }
      return syncDecrypt(d.iv, d.ct).then(function(json){
        if(json == null) return;
        var obj;
        try{ obj = JSON.parse(json); }catch(e){ return; }
        if(!obj || typeof obj !== "object" || Array.isArray(obj)) return;
        if(syncLocalSet(d.c, d.i, obj)) changed++;
        meta[d.key] = { u:d.u, c:d.c, h:syncHash(json) };
      });
    });
  });
  return chain.then(function(){ return changed; });
}

/* ---------- النقل ---------- */
function syncTestTransport(baseUrl){
  var url = String(baseUrl || "").replace(/\/$/, "");
  return {
    kind: "test",
    uid: "test-uid",
    email: "test@example.com",
    onAuth: function(cb){ cb({ uid: this.uid, email: this.email }); },
    signIn: function(){ return Promise.resolve({ uid: this.uid, email: this.email }); },
    signOut: function(){ return Promise.resolve(); },
    getHeader: function(){
      return fetch(url + "/header").then(function(r){ return r.json(); })
        .then(function(j){ return (j && j.header) || null; });
    },
    putHeader: function(h){
      return fetch(url + "/header", { method:"PUT", headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({ header:h }) }).then(function(){ return true; });
    },
    list: function(since, limit){
      return fetch(url + "/docs?since=" + encodeURIComponent(since) + "&limit=" + limit)
        .then(function(r){ return r.json(); })
        .then(function(j){ return (j && j.docs) || []; });
    },
    put: function(docs){
      return fetch(url + "/docs", { method:"POST", headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({ docs:docs }) }).then(function(){ return true; });
    }
  };
}

function syncFirebaseTransport(){
  var V = "10.12.2", base = "https://www.gstatic.com/firebasejs/" + V + "/";
  var appMod, authMod, fsMod, app, auth, db;
  var t = { kind:"firebase", uid:"", email:"", _auth:null };
  return Promise.all([
    import(base + "firebase-app.js"),
    import(base + "firebase-auth.js"),
    import(base + "firebase-firestore.js")
  ]).then(function(mods){
    appMod = mods[0]; authMod = mods[1]; fsMod = mods[2];
    app = appMod.initializeApp(window.SM_FIREBASE);
    auth = authMod.getAuth(app);
    db = fsMod.getFirestore(app);
    t._auth = auth;
    t.onAuth = function(cb){
      authMod.onAuthStateChanged(auth, function(user){
        t.uid = user ? user.uid : "";
        t.email = user && user.email ? user.email : "";
        cb(user ? { uid:t.uid, email:t.email } : null);
      });
    };
    t.signIn = function(){
      var provider = new authMod.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      return authMod.signInWithPopup(auth, provider).then(function(res){
        return { uid: res.user.uid, email: res.user.email || "" };
      });
    };
    t.signOut = function(){ return authMod.signOut(auth); };
    t.getHeader = function(){
      var ref = fsMod.doc(db, "users", t.uid);
      return fsMod.getDoc(ref).then(function(snap){
        return snap.exists() && snap.data().header ? snap.data().header : null;
      });
    };
    t.putHeader = function(h){
      var ref = fsMod.doc(db, "users", t.uid);
      return fsMod.setDoc(ref, { header:h, updatedAt: Date.now() }, { merge:true });
    };
    t.list = function(since, limit){
      var coll = fsMod.collection(db, "users", t.uid, "recs");
      var q = fsMod.query(coll, fsMod.where("u", ">", since), fsMod.orderBy("u"), fsMod.limit(limit));
      return fsMod.getDocs(q).then(function(snap){
        var out = [];
        snap.forEach(function(d){
          var v = d.data();
          v.key = d.id;
          out.push(v);
        });
        return out;
      });
    };
    t.put = function(docs){
      var batch = fsMod.writeBatch(db);
      docs.forEach(function(d){
        var ref = fsMod.doc(db, "users", t.uid, "recs", d.key);
        batch.set(ref, { c:d.c, i:d.i, u:d.u, d:d.d, x:d.x || 0, iv:d.iv || "", ct:d.ct || "" });
      });
      return batch.commit();
    };
    return t;
  });
}

/* ---------- الحالة في الشاشة ---------- */
function syncStatusText(){
  if(!syncConfigured()) return "المزامنة مش متظبطة";
  if(syncState === "syncing") return "بيزامن دلوقتي…";
  if(syncState === "offline") return "مفيش نت — هيزامن أول ما يرجع";
  if(syncState === "error") return "آخر مزامنة فشلت" + (syncErrorText ? ": " + syncErrorText : "");
  if(syncState === "signedout" || !syncTransport || !syncTransport.uid) return "مش متزامن — سجّل دخول بجوجل";
  if(syncMeta && syncMeta.lastSyncAt)
    return "متزامن مع " + (syncTransport.email || "حساب جوجل") + " — آخر مزامنة " + syncAgo(syncMeta.lastSyncAt);
  return "متزامن مع " + (syncTransport.email || "حساب جوجل");
}
function syncAgo(iso){
  var t = Date.parse(iso);
  if(!t) return "—";
  var mins = Math.round((Date.now() - t) / 60000);
  if(mins < 1) return "دلوقتي";
  if(mins < 60) return "من " + mins + " دقيقة";
  var hrs = Math.round(mins / 60);
  if(hrs < 24) return "من " + hrs + " ساعة";
  return "من " + Math.round(hrs / 24) + " يوم";
}
function syncCardHtml(){
  if(!syncConfigured()) return "";
  var signed = !!(syncTransport && syncTransport.uid);
  var html = '<div class="card"><div class="title-line">☁️ المزامنة</div>' +
    '<p class="meta">' + esc(syncStatusText()) + "</p>";
  if(!signed){
    html += '<p class="meta">سجّل دخول بجوجل على كل موبايل، وهيظهرلك نفس الشغل على الاتنين. ' +
      "البيانات مشفّرة على جهازك، وجوجل بتشيل نسخة مشفّرة بس.</p>" +
      '<button class="btn btn-primary btn-block" type="button" data-action="sync-signin">تسجيل الدخول بجوجل</button>';
  } else {
    html += '<div class="actions">' +
      '<button class="btn btn-primary" type="button" data-action="sync-now">زامن دلوقتي</button>' +
      '<button class="btn" type="button" data-action="sync-signout">تسجيل الخروج</button>' +
      "</div>";
  }
  return html + "</div>";
}

/* ---------- التشغيل ---------- */
function syncSchedule(delay){
  if(!syncConfigured() || !state) return;
  clearTimeout(syncDebounceTimer);
  syncDebounceTimer = setTimeout(function(){ syncNow("local-change"); }, delay || 2500);
}
function syncStartPolling(){
  clearInterval(syncPollTimer);
  syncPollTimer = setInterval(function(){
    if(document.hidden) return;              /* مش بنسحب والتطبيق في الخلفية */
    if(!state) return;
    syncNow("poll");
  }, SYNC_POLL_MS);
}

/* أول مرة: نتأكد إن فيه هيدر متزامن، ولو فيه واحد بكلمة مرور تانية نوقف */
function syncEnsureHeader(){
  if(!vaultRecord || !syncTransport) return Promise.resolve();
  var local = { v:vaultRecord.v || 1, kdf:vaultRecord.kdf || "PBKDF2-SHA256",
    iterations:vaultRecord.iterations, salt:vaultRecord.salt, wrappedKey:vaultRecord.wrappedKey };
  return syncTransport.getHeader().then(function(remote){
    if(!remote){ return syncTransport.putHeader(local); }
    if(remote.wrappedKey !== local.wrappedKey){
      throw new Error("جهاز تاني مسجل بكلمة مرور مختلفة");
    }
    return true;
  });
}

function syncPullAll(){
  var since = Math.max(0, (syncMeta.lastPulledAt || 0) - SYNC_OVERLAP_MS);
  var maxU = syncMeta.lastPulledAt || 0, changed = 0, pages = 0;
  function step(){
    pages++;
    return syncTransport.list(since, SYNC_BATCH).then(function(page){
      if(!page || !page.length) return changed;
      return syncApply(page).then(function(n){
        changed += n;
        page.forEach(function(d){ if(d && typeof d.u === "number" && d.u > maxU) maxU = d.u; });
        if(page.length < SYNC_BATCH || pages >= 40) return changed;
        since = maxU;
        return step();
      });
    });
  }
  return step().then(function(n){
    syncMeta.lastPulledAt = maxU;
    return n;
  });
}

function syncPushAll(){
  var d = syncDiff(), now = Date.now(), docs = [], chain = Promise.resolve();
  d.put.forEach(function(p){
    chain = chain.then(function(){
      return syncEncrypt(p.json).then(function(enc){
        docs.push({ key:p.key, c:p.c, i:p.i, u:now, d:syncMeta.deviceId, x:0, iv:enc.iv, ct:enc.ct, h:p.h });
      });
    });
  });
  return chain.then(function(){
    d.del.forEach(function(p){
      docs.push({ key:p.key, c:p.c, i:p.i, u:now, d:syncMeta.deviceId, x:1, iv:"", ct:"" });
    });
    if(!docs.length) return 0;
    var chunks = [];
    for(var i = 0; i < docs.length; i += 400) chunks.push(docs.slice(i, i + 400));
    var sent = 0;
    var run = Promise.resolve();
    chunks.forEach(function(chunk){
      run = run.then(function(){
        return syncTransport.put(chunk).then(function(){
          chunk.forEach(function(doc){
            syncMeta.records[doc.key] = { u:doc.u, c:doc.c, h:doc.h || "", x:doc.x || 0 };
          });
          sent += chunk.length;
        });
      });
    });
    return run.then(function(){ return sent; });
  });
}

function syncNow(reason){
  if(!syncConfigured() || !state || !dataKey) return Promise.resolve(false);
  if(!syncTransport || !syncTransport.uid) return Promise.resolve(false);
  if(syncBusy) return Promise.resolve(false);
  if(typeof navigator !== "undefined" && navigator.onLine === false){
    syncState = "offline"; syncRenderCard(); return Promise.resolve(false);
  }
  syncBusy = true; syncState = "syncing"; syncErrorText = ""; syncRenderCard();
  return syncMetaLoad()
    .then(function(){ return syncEnsureHeader(); })
    .then(function(){ return syncPullAll(); })
    .then(function(changed){ if(changed) syncApplied = true; return syncPushAll(); })
    .then(function(){
      syncMeta.lastSyncAt = syncNowIso();
      return syncMetaSave();
    })
    .then(function(){
      syncBusy = false; syncState = "ok";
      if(syncApplied){
        syncApplied = false;
        return persist().then(function(){ render(); syncRenderCard(); });
      }
      syncRenderCard();
    })
    .catch(function(err){
      syncBusy = false;
      syncState = (typeof navigator !== "undefined" && navigator.onLine === false) ? "offline" : "error";
      syncErrorText = (err && err.message) ? String(err.message).slice(0, 80) : "";
      syncRenderCard();
    });
}

function syncRenderCard(){
  var el = document.getElementById("syncCard");
  if(!el) return;
  var html = syncCardHtml();
  if(html) el.innerHTML = html;
}

/* لوحة المزامنة بتتحط جوه الإعدادات؛ لو الشاشة مش مفتوحة منعملش حاجة */
function syncBoot(){
  if(!syncConfigured()) return Promise.resolve();
  return syncMetaLoad().then(function(){
    if(window.__SM_SYNC_TRANSPORT){
      syncTransport = window.__SM_SYNC_TRANSPORT;
      return syncTransport;
    }
    if(window.__SM_SYNC_URL){
      syncTransport = syncTestTransport(window.__SM_SYNC_URL);
      return syncTransport;
    }
    return syncFirebaseTransport().then(function(t){
      syncTransport = t;
      return t;
    });
  }).then(function(){
    if(!syncTransport || !syncTransport.onAuth) return;
    syncTransport.onAuth(function(user){
      syncAuthReady = true;
      if(user){
        syncState = "ok";
        syncStartPolling();
        if(state) syncNow("signin");
      } else {
        syncState = "signedout";
        clearInterval(syncPollTimer);
      }
      syncRenderCard();
    });
  }).catch(function(){});
}

/* تسجيل الدخول / الخروج */
function syncSignIn(){
  if(!syncTransport || !syncTransport.signIn) return;
  syncTransport.signIn().then(function(user){
    syncState = "ok";
    syncStartPolling();
    syncRenderCard();
    return syncNow("signin");
  }).catch(function(err){
    syncState = "error";
    syncErrorText = (err && err.message) ? String(err.message).slice(0, 80) : "";
    syncRenderCard();
  });
}
function syncSignOut(){
  if(!syncTransport || !syncTransport.signOut) return;
  syncTransport.signOut().then(function(){
    syncTransport.uid = "";
    syncState = "signedout";
    clearInterval(syncPollTimer);
    syncRenderCard();
  }).catch(function(){});
}

/* جهاز جديد: نجيب الهيدر المتزامن ونفتح بيه بكلمة المرور بتاعت صاحب الحساب */
function syncAdopt(password){
  if(!syncTransport) return Promise.reject(new Error("sync-off"));
  return syncTransport.getHeader().then(function(h){
    if(!h || !h.salt || !h.wrappedKey) throw new Error("مفيش نسخة متزامنة للحساب ده");
    return deriveKek(password, b64decode(h.salt), h.iterations).then(function(kek){
      return crypto.subtle.unwrapKey("raw", b64decode(h.wrappedKey), kek, "AES-KW",
        { name:"AES-GCM", length:256 }, true, ["encrypt","decrypt"]);
    }).then(function(key){
      dataKey = key;
      vaultRecord = { v:1, kdf:h.kdf || "PBKDF2-SHA256", iterations:h.iterations,
        salt:h.salt, wrappedKey:h.wrappedKey, iv:"", data:"", createdAt:syncNowIso() };
      state = seedState();
      normalizeState();
      return syncMetaLoad();
    }).then(function(){
      return syncPullAll();
    }).then(function(){
      return persist();
    }).then(function(){
      lastPersistedJson = JSON.stringify(state);
      syncMeta.lastSyncAt = syncNowIso();
      return syncMetaSave();
    });
  });
}

/* ---------- ربط الأحداث ---------- */
document.addEventListener("click", function(ev){
  var el = ev.target && ev.target.closest ? ev.target.closest("[data-action]") : null;
  if(!el) return;
  var action = el.getAttribute("data-action");
  if(action === "sync-signin"){ ev.preventDefault(); syncSignIn(); }
  else if(action === "sync-now"){ ev.preventDefault(); syncNow("manual"); }
  else if(action === "sync-signout"){ ev.preventDefault(); syncSignOut(); }
  else if(action === "sync-adopt"){ ev.preventDefault(); syncAdoptPrompt(); }
}, true);

document.addEventListener("submit", function(ev){
  var form = ev.target;
  if(!form || form.getAttribute("data-form") !== "sync-adopt") return;
  ev.preventDefault();
  var pw = form.querySelector('[name="password"]');
  var box = document.getElementById("syncAdoptError");
  var val = pw ? pw.value : "";
  if(!val){ return; }
  syncAdopt(val).then(function(){
    closeModal();
    enterApp();
    toast("جابت بياناتك من السحابة ✅");
    syncStartPolling();
  }).catch(function(err){
    if(box) box.innerHTML = '<div class="error-box">' +
      esc(err && err.message === "مفيش نسخة متزامنة للحساب ده" ? err.message : "كلمة المرور مش مظبوطة") + "</div>";
  });
}, true);

function syncAdoptPrompt(){
  openModal("بياناتك على موبايل تاني", 
    '<p class="meta">اكتب نفس كلمة المرور اللي على الموبايل التاني، وهنجيب كل شغلك من السحابة.</p>' +
    '<form data-form="sync-adopt">' +
      '<div class="field"><label for="syncAdoptPw">كلمة المرور</label>' +
      '<input id="syncAdoptPw" name="password" type="password" autocomplete="current-password" required></div>' +
      '<div id="syncAdoptError"></div>' +
      '<button class="btn btn-primary btn-block" type="submit">هات بياناتي</button>' +
    "</form>");
}

/* أي حفظ محلي بيجدول مزامنة بعد شوية، من غير ما يعطّل الحفظ نفسه */
(function(){
  if(typeof saveAndRender !== "function") return;
  var original = saveAndRender;
  saveAndRender = function(msg){
    var p = original.apply(this, arguments);
    if(p && p.then) p.then(function(ok){ if(ok) syncSchedule(); });
    return p;
  };
})();

window.addEventListener("online", function(){ if(syncTransport && syncTransport.uid) syncNow("online"); });
window.addEventListener("offline", function(){ syncState = "offline"; syncRenderCard(); });
document.addEventListener("visibilitychange", function(){
  if(!document.hidden && syncTransport && syncTransport.uid && state) syncNow("visible");
});

if(syncConfigured()) syncBoot();

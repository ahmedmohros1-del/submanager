/* Social Deals service worker — بيفتح التطبيق من غير نت.
   زوّد رقم النسخة (CACHE) مع كل نشر عشان الموبايل يجيب الملفات الجديدة. */
var CACHE = 'socialdeals-088333';
var BUILD_DATE = '2026-12-30';
var ASSETS = [
  './',
  './index.html',
  './portal.html',
  './app1.js',
  './app4.js',
  './app5.js',
  './app20.js',
  './app42.js',
  './app43.js',
  './app56.js',
  './app59.js',
  './app69.js',
  './app70.js',
  './icon.svg',
  './manifest.webmanifest'
];
/* الصفحة بتسأل النسخة اللي شغالة فعلاً، عشان تعرضها في الإعدادات. */
self.addEventListener('message', function(event){
  var msg = event.data;
  if(msg && msg.type === 'version' && event.source){
    event.source.postMessage({ type:'version', cache: CACHE, date: BUILD_DATE });
  }
  if(msg === 'skip-waiting' || (msg && msg.type === 'skip-waiting')) self.skipWaiting();
});
self.addEventListener('install', function(event){
  /* كل الملفات لازم تنزل سليمة: لو ملف واحد فشل التنصيب كله
     بيفشل والكاش الجديد الناقص بيتمسح، فالنسخة القديمة
     وكاشها يفضلوا شغالين بدل تحديث مكسور من غير نت.
     وأول تنصيب فاشل ما يسيبش كاش ناقص وراه. */
  /* الملفات كلها تتجاب الأول وتتأكد إنها سليمة، وبعدين
     تتكتب في الكاش مرة واحدة: الكتابة ملف ملف كانت
     بتخلط نسختين في كاش بنفس الاسم الشغال (sw.js اتغير
     من غير رفع رقم CACHE أو إعادة تنصيب) وبعدين الـcatch
     يمسح الكاش الشغال نفسه على فشل ملف واحد */
  var cacheExisted = false;
  event.waitUntil(caches.keys().then(function(keys){
    cacheExisted = keys.indexOf(CACHE) >= 0;
    return Promise.all(ASSETS.map(function(a){
      /* reload: الملفات تيجي من الشبكة طازة، مش نسخة قديمة
         من HTTP cache تتخزن على إنها النسخة الجديدة */
      return fetch(a, { cache:'reload' }).then(function(res){
        if(!res || !res.ok)
          throw new Error('http ' + (res && res.status));
        return { asset:a, res:res };
      });
    }));
  }).then(function(fetched){
    return caches.open(CACHE).then(function(c){
      /* لقطة الكاش الشغال قبل الكتابة: فشل put واحد
         (مساحة مليانة) مع كاش موجود بنفس الاسم كان
         بيسيب الكاش الشغال مخلوطاً/ناقصاً. على الفشل
         نرجّع اللقطة زي ما كانت وبعدين نرمي الخطأ */
      var snapshot = {};
      var snap = cacheExisted ? Promise.all(ASSETS.map(function(a){
        return c.match(a).then(function(old){
          snapshot[a] = old ? old.clone() : null;
        }, function(){ snapshot[a] = null; });
      })) : Promise.resolve();
      return snap.then(function(){
        var failed = null;
        return Promise.all(fetched.map(function(f){
          return c.put(f.asset, f.res).catch(function(e){
            if(!failed) failed = e;
          });
        })).then(function(){
          if(!failed) return;
          if(!cacheExisted) throw failed;
          return Promise.all(ASSETS.map(function(a){
            return snapshot[a] ? c.put(a, snapshot[a])
              : c.delete(a);
          })).then(function(){ throw failed; },
            function(){ throw failed; });
        });
      });
    });
  }).catch(function(err){
    /* كاش كان موجود قبل التنصيب ما يتمسحش على فشل:
       هو الشغال. الناقص الجديد بس هو اللي يتمسح */
    if(cacheExisted) throw err;
    return caches.delete(CACHE).then(function(){ throw err; },
      function(){ throw err; });
  }));
});
self.addEventListener('activate', function(event){
  /* كاش النسخ القديمة يتمسح بعد تفعيل النسخة الجديدة:
     كاشات socialdeals بس ما عدا الشغال دلوقتي، وبيانات
     IndexedDB بره الكاش وما تتمسش */
  event.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){
      return /^socialdeals-\d+$/.test(k) && k !== CACHE;
    }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener('fetch', function(event){
  var req = event.request;
  if(req.method !== 'GET') return;
  var url = new URL(req.url);
  if(url.origin !== self.location.origin) return;
  /* sw.js نفسه بيتقري من الشبكة دايماً: عليه بيتحدد إذا فيه نسخة أحدث،
     ولو اتخزن في الكاش هيفضل يقول إن النسخة الشغالة هي الأحدث. */
  if(/\/sw\.js$/.test(url.pathname)) return;
  /* version.json ما يتخزنش أبداً: هو نفسه علامة وجود نسخة
     أحدث، ولو اتقدّم من الكاش cache-first هيفضل يقول إن
     النسخة الشغالة هي الأحدث */
  if(/\/version\.json$/.test(url.pathname)) return;
  if(req.mode === 'navigate'){
    /* الصفحة من الكاش فوراً (نت بطيء ما يعلّقش الفتح)،
       والشبكة بس لو الكاش فاضي: تنزيل HTML كل فتحة ورميه
       كان هدر على الفاضي. وصول التحديثات ما اتكسرش: فحص
       sw.js من الشبكة وشريط التحديث فوق التطبيق زي ما
       هما، والتنصيب بيجيب الملفات reload. أوفلاين ومن
       غير كاش للصفحة نفسها: portal ترجع portal/index
       ترجع index، مش أي تنقل يفتح index */
    /* صفحات التطبيق في جذر نطاق الـSW بس: mysubscriptions
       تطبيق أخ حقيقي في مجلد فرعي على نفس النطاق، وتنقّل
       لصفحته ما يتقدّمش من كاش Social Deals */
    var scopePath = '/';
    try{
      scopePath = new URL((self.registration &&
        self.registration.scope) || './',
        self.location.href).pathname;
    }catch(e){}
    var isPortal = url.pathname === scopePath + 'portal.html';
    var isIndex = url.pathname === scopePath ||
      url.pathname === scopePath + 'index.html';
    if(!isPortal && !isIndex){
      /* تنقل لصفحة تانية على نفس النطاق: شبكة، وأوفلاين
         نسختها هي من الكاش لو موجودة، مش index التطبيق */
      event.respondWith(fetch(req).catch(function(){
        return caches.match(req, { ignoreSearch:true });
      }));
      return;
    }
    var pageKey = isPortal ? './portal.html' : './index.html';
    /* الشبكة للاحتياط لو الكاش فاضي بس، وردها ما يتكتبش فوق
       كاش النسخة الشغالة: كتابته كانت بتجيب هيكل صفحة جديدة
       يشتغل مع كود قديم قبل ما أحمد يضغط «تحديث». التحديث
       بييجي كله مرة واحدة بتنصيب SW الجديد. ورد خطأ HTTP
       (404/500) ما يتقدّمش على إنه التطبيق: نرجع للكاش
       لو ظهر، وإلا خطأ صريح بدل صفحة خطأ شغالة كتطبيق */
    event.respondWith(caches.match(pageKey).then(function(hit){
      if(hit) return hit;
      return fetch(req).then(function(res){
        if(res.ok) return res;
        return caches.match(pageKey).then(function(cached){
          if(cached) return cached;
          throw new Error('http ' + (res.status || 'error'));
        });
      }).catch(function(err){
        return caches.match(pageKey).then(function(cached){
          if(cached) return cached;
          throw err;
        });
      });
    }));
    return;
  }
  event.respondWith(caches.match(req, { ignoreSearch: true }).then(function(hit){
    if(hit) return hit;
    return fetch(req).then(function(res){
      if(res.ok){
        var copy = res.clone();
        event.waitUntil(caches.open(CACHE).then(function(c){
          return c.put(req, copy);
        }));
      }
      return res;
    });
  }));
});

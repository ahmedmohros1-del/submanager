/* Social Deals service worker — بيفتح التطبيق من غير نت.
   زوّد رقم النسخة (CACHE) مع كل نشر عشان الموبايل يجيب الملفات الجديدة. */
var CACHE = 'socialdeals-088249';
var BUILD_DATE = '2026-12-21';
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
     وكاشها يفضلوا شغالين بدل نسخة جديدة مكسورة من غير نت.
     وأول تنصيب فاشل ما يسيبش كاش ناقص وراه. */
  event.waitUntil(caches.open(CACHE).then(function(c){
    return Promise.all(ASSETS.map(function(a){
      /* reload: الملفات تيجي من الشبكة طازة، مش نسخة قديمة
         من HTTP cache تتخزن على إنها النسخة الجديدة */
      return c.add(typeof Request !== 'undefined'
        ? new Request(a, { cache:'reload' }) : a);
    }));
  }).then(function(){ return self.skipWaiting(); })
  .catch(function(err){
    return caches.delete(CACHE).then(function(){ throw err; },
      function(){ throw err; });
  }));
});
self.addEventListener('activate', function(event){
  event.waitUntil(caches.keys().then(function(keys){
    /* نمسح كاشاتنا القديمة بس: كاش التطبيق ده باسمه القديم
       (submanager-…) وكاشات النسخ اللي فاتت (socialdeals-…).
       الكاش القديم بيفضل أول واحد في ترتيب الإنشاء، وcaches.match
       بيرجّع أول نتيجة على مستوى النطاق كله، فلو اتساب كان
       هيقدّم index.html والسكربتات القديمة فوق الجديدة.
       كاش تطبيق تاني على نفس النطاق مش بتاعنا وما يتمسش */
    return Promise.all(keys.filter(function(k){
        return k !== CACHE &&
          (k.indexOf('socialdeals-') === 0 || k.indexOf('submanager-') === 0); })
      .map(function(k){ return caches.delete(k); }));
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
  /* كل قراءة من كاش التطبيق ده نفسه بس، مش من أي كاش على النطاق:
     caches.match العام بيرجّع أول كاش اتعمل، ولو ده كاش نسخة قديمة
     بيفضل يقدّم ملفاتها فوق الجديدة */
  function ownMatch(key, opts){
    return caches.open(CACHE).then(function(c){ return c.match(key, opts); });
  }
  if(req.mode === 'navigate'){
    /* stale-while-revalidate: الصفحة من الكاش فوراً (نت بطيء
       ما يعلّقش الفتح)، والشبكة تحدّث الكاش في الخلفية
       للفتحة الجاية. وصول التحديثات ما اتكسرش: فحص sw.js
       من الشبكة وشريط التحديث فوق التطبيق زي ما هما،
       والتنصيب بيجيب الملفات reload.
       صفحة التطبيق هي جذر التطبيق نفسه أو index.html بتاعه
       بالظبط — مش أي مسار بينتهي بـ/، وإلا مجلد تاني زي
       mysubscriptions كان بيتقدّمله index التطبيق بدل صفحته */
    var rootPath = new URL('./', self.location).pathname;
    var isPortal = url.pathname === new URL('./portal.html', self.location).pathname;
    var isIndex = url.pathname === rootPath ||
      url.pathname === new URL('./index.html', self.location).pathname;
    if(!isPortal && !isIndex){
      /* تنقل لصفحة تانية على نفس النطاق: شبكة، وأوفلاين
         نسختها هي من الكاش لو موجودة، مش index التطبيق */
      event.respondWith(fetch(req).catch(function(){
        return ownMatch(req, { ignoreSearch:true });
      }));
      return;
    }
    var pageKey = isPortal ? './portal.html' : './index.html';
    var network = fetch(req).then(function(res){
      /* رد مش سليم (404/500) ما يتخزنش فوق النسخة السليمة،
         والتنقل لصفحة تانية على نفس النطاق ما يخزّنش فوق
         صفحة التطبيق. portal بتتخزن بمفتاحها هي */
      if(res.ok){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put(pageKey, copy); });
      }
      return res;
    });
    /* التحديث الخلفي يعيش لحد ما يخلص حتى لو الرد جه من
       الكاش، وفشله ما يوقعش الرد */
    if(event.waitUntil) event.waitUntil(network.catch(function(){}));
    event.respondWith(ownMatch(pageKey).then(function(hit){
      if(hit) return hit;
      return network.catch(function(){
        return ownMatch(pageKey);
      });
    }));
    return;
  }
  event.respondWith(ownMatch(req, { ignoreSearch: true }).then(function(hit){
    if(hit) return hit;
    return fetch(req).then(function(res){
      if(res.ok){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put(req, copy); });
      }
      return res;
    });
  }));
});

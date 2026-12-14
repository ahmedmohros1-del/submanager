/* SubManager service worker — بيفتح التطبيق من غير نت.
   زوّد رقم النسخة (CACHE) مع كل نشر عشان الموبايل يجيب الملفات الجديدة. */
var CACHE = 'submanager-088006';
var BUILD_DATE = '2026-12-14';
var ASSETS = [
  './',
  './index.html',
  './app1.js',
  './app7.js',
  './app8.js',
  './app9.js',
  './app10.js',
  './app11.js',
  './app12.js',
  './app13.js',
  './app14.js',
  './app15.js',
  './app16.js',
  './app17.js',
  './app18.js',
  './app19.js',
  './app20.js',
  './app21.js',
  './app22.js',
  './app23.js',
  './app25.js',
  './app26.js',
  './app27.js',
  './app28.js',
  './app29.js',
  './app30.js',
  './app31.js',
  './app32.js',
  './app33.js',
  './app35.js',
  './app36.js',
  './app37.js',
  './app38.js',
  './app39.js',
  './app40.js',
  './app41.js',
  './app42.js',
  './app43.js',
  './app44.js',
  './app45.js',
  './app46.js',
  './app47.js',
  './app48.js',
  './app51.js',
  './app52.js',
  './app53.js',
  './app54.js',
  './app55.js',
  './app56.js',
  './app57.js',
  './app58.js',
  './app59.js',
  './app49.js',
  './app50.js',
  './app60.js',
  './app61.js',
  './app62.js',
  './app63.js',
  './app64.js',
  './app65.js',
  './app66.js',
  './app67.js',
  './app68.js',
  './app69.js',
  './app70.js',
  './app71.js',
  './app72.js',
  './app73.js',
  './app74.js',
  './app75.js',
    './app78.js',
  './app79.js',
  './app80.js',
  './app81.js',
  './app82.js',
  './app83.js',
  './app84.js',
  './app85.js',
  './app86.js',
  './app87.js',
  './app88.js',
  './app89.js',
  './app90.js',
  './app91.js',
  './app92.js',
  './app93.js',
  './app94.js',
  './app95.js',
  './app96.js',
  './app97.js',
  './app98.js',
  './app99.js',
  './app100.js',
  './app101.js',
  './app102.js',
  './app103.js',
  './app104.js',
  './app105.js',
  './app106.js',
  './app107.js',
  './app108.js',
  './app109.js',
  './app77.js',
  './app2.js',
  './app3.js',
  './app4.js',
  './app5.js',
  './app6.js',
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
  /* كل ملف لوحده: ملف ناقص ميبوّظش تنصيب النسخة الجديدة كلها.
     (addAll بيفشل كله لو ملف واحد رجع 404، والنسخة القديمة بتفضل شغالة
     للأبد — ده اللي كان بيخلي الموبايل يفضل على بناء قديم.) */
  event.waitUntil(caches.open(CACHE).then(function(c){
    return Promise.all(ASSETS.map(function(a){
      return c.add(a).catch(function(){ return null; });
    }));
  }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener('activate', function(event){
  event.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k !== CACHE; })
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
  if(req.mode === 'navigate'){
    event.respondWith(
      fetch(req).then(function(res){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put('./index.html', copy); });
        return res;
      }).catch(function(){ return caches.match('./index.html'); })
    );
    return;
  }
  event.respondWith(caches.match(req, { ignoreSearch: true }).then(function(hit){
    if(hit) return hit;
    return fetch(req).then(function(res){
      var copy = res.clone();
      caches.open(CACHE).then(function(c){ c.put(req, copy); });
      return res;
    });
  }));
});

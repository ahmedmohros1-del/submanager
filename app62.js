/* تفكير الموديل مبيوصلش لأحمد: بعض الردود بتيجي فيها جمل تفكير إنجليزي
   («Wait, I shouldn't say…») وسط الكلام العربي، أو رد مقطوع في نص جملة.
   هنا بننضّف نص الموديل قبل ما يظهر في الفقاعة، وبنسيب تحذير القطع في
   سطر لوحده عشان يبان صادق مش مدسوس في الكلام. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app62) return;
  window.__app62 = 1;
  var TRUNC = "⚠️ الرد اتقطع";
  var THINK = /(?:^|[\s(])(wait|hmm+|okay|ok|actually|let me|let's|i should|i shouldn't|i need to|i will|i'll|i executed|i can't|the user|they want|we need)\b[^)\n]{0,200}/gi;
  function latinCount(s){ return (s.match(/[A-Za-z]/g) || []).length; }
  function arabicCount(s){ return (s.match(/[\u0600-\u06FF]/g) || []).length; }
  function cleanBody(text){
    var s = String(text == null ? "" : text);
    /* ١) جملة تفكير إنجليزي (بين قوسين أو مفتوحة) */
    s = s.replace(THINK, " ");
    /* ٢) سطر إنجليزي بحروف لاتينية كتير وسط رد عربي = تفكير مش رد */
    s = s.split("\n").filter(function(ln){
      var L = latinCount(ln), A = arabicCount(ln);
      if(L >= 12 && L > A * 2) return false;
      return true;
    }).join("\n");
    /* ٣) أي بقايا أقواس فاضية أو مسافات زيادة */
    s = s.replace(/\(\s*\)/g, " ").replace(/[ \t]{2,}/g, " ")
      .replace(/\s+([،.!؟])/g, "$1").replace(/\n{3,}/g, "\n\n").trim();
    /* بقايا قوس مقفول أو شرطة بعد شيل جملة التفكير */
    s = s.replace(/^[\s)»\-\u2014،.,:;]+/, "").replace(/\s+\u2014\s+/g, " — ").trim();
    return s;
  }
  function cutPartialSentence(text){
    /* الرد المقطوع ميعرضش نص جملة ناقصة كأنها كاملة */
    var t = String(text || "").trim();
    if(!t) return t;
    if(/[.!؟]$/.test(t)) return t;
    var cut = Math.max(t.lastIndexOf("."), t.lastIndexOf("؟"), t.lastIndexOf("!"), t.lastIndexOf("\n"));
    if(cut > 12) return t.slice(0, cut + 1).trim();
    /* مفيش جملة كاملة: نقف عند آخر فاصلة أو مسافة ونعلّم القطع */
    var comma = Math.max(t.lastIndexOf("،"), t.lastIndexOf(","));
    if(comma > 12) return t.slice(0, comma + 1).trim() + " …";
    var sp = t.lastIndexOf(" ");
    if(sp > 12) return t.slice(0, sp).trim() + " …";
    return t + " …";
  }
  function sanitize(text){
    var raw = String(text == null ? "" : text);
    var truncated = raw.indexOf(TRUNC) >= 0;
    var body = truncated ? raw.split(TRUNC)[0] : raw;
    body = cleanBody(body);
    if(truncated) body = cutPartialSentence(body);
    if(!body) body = "معلش، مكنتش واضح. اسألني تاني وأنا أجاوبك من بياناتك.";
    return truncated ? body + "\n" + TRUNC + "، اسألني أكمّل أو اختصر السؤال." : body;
  }
  window.__smCleanModelText = sanitize;
  var orig = window.finishAiReply;
  if(typeof orig === "function"){
    window.finishAiReply = function(placeholder, snap){
      try{
        if(placeholder && typeof placeholder.text === "string" && !placeholder.action)
          placeholder.text = sanitize(placeholder.text);
      }catch(e){}
      return orig.apply(this, arguments);
    };
  }
})();

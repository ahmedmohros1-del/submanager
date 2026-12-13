/* جزء من منطق البوت الذكي (مفاتيح وموديلات وإعدادات المزوّد) — اتفصل من app2.js
   عشان كل ملف يفضل صغير ويتعدل بسهولة. بيتحمّل قبل app2.js. */
var AI_FAST_MODEL = "gemini-3.5-flash-lite";
var AI_FALLBACK_MODEL = AI_FAST_MODEL;
var GROQ_FAST_MODEL = "qwen/qwen3.8-27b";
var GROQ_FAST_FALLBACK_MODEL = "openai/gpt-oss-20b";
var GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
/* بديل النموذج عند 404 بيتحفظ لكل وضع لوحده، عشان وضع ميبوّظش التاني.
   ورفض إعداد التفكير بيتحفظ لكل نموذج لوحده زي Groq، عشان نموذج
   ميدعموش ميعطّلش التفكير عن باقي النماذج طول الجلسة. */
var aiModelOverride = "", aiThinkingUnsupported = {};
/* ولو Groq رفضت إعداد التفكير (400) بنفتكر ده للنموذج نفسه بس
   ومنبعتوش ليه تاني، من غير ما نعطّله لباقي النماذج. */
var groqReasoningUnsupported = {};
var groqModelOverride = "";
function aiKey(){ return state && state.settings ? String(state.settings.aiApiKey || "").replace(/\s+/g, "") : ""; }
function aiProvider(){
  var st = (state && state.settings) ? state.settings : {};
  var pref = st.aiProvider === "groq" ? "groq" : (st.aiProvider === "gemini" ? "gemini" : "");
  var g = groqKey(), k = aiKey();
  /* اختيار المستخدم الصريح من الإعدادات بيمشي الأول طالما مفتاحه موجود،
     ولو لسه مختارش (أو مفتاحه اتشال) فالأسرع هو الافتراضي:
     Groq لو مفتاحه موجود، وإلا Gemini لو هو الوحيد الموجود. */
  if(st.aiProviderPicked){
    if(pref === "groq" && g) return "groq";
    if(pref === "gemini" && k) return "gemini";
  }
  if(g) return "groq";
  if(k) return "gemini";
  return pref || "gemini";
}
function groqKey(){ return state && state.settings ? String(state.settings.groqApiKey || "").replace(/\s+/g, "") : ""; }
function groqFastModel(){
  var m = state && state.settings ? String(state.settings.groqFastModel || "").trim() : "";
  return m || GROQ_FAST_MODEL;
}
function groqModel(){ return groqModelOverride || groqFastModel(); }
/* مسار واحد بس: مفيش وضع «ذكي» تاني، كل حاجة بتمشي على النموذج السريع. */
function aiMode(){ return "fast"; }
function aiFastModel(){
  var m = state && state.settings ? String(state.settings.aiModel || "").trim() : "";
  m = m.replace(/^models\//, "");
  return m || AI_FAST_MODEL;
}
function aiModel(){
  return aiModelOverride || aiFastModel();
}
function updateChatModeUI(){ /* اتشال: مفيش أزرار وضع خلاص */ }
function setAiMode(){ /* اتشال: مفيش تبديل وضع خلاص */ }
/* لقطة الطلب: المزوّد والمفاتيح والنماذج والوضع والتعليمات والسياق
   بيتثبتوا لحظة السؤال، فتبديل الإعدادات أو حذف مفتاح أثناء الانتظار
   ميغيّرش إعادة المحاولة ولا الاحتياطي. والمهلة للطلب كله بإعاداته
   واحتياطيه، مش لكل محاولة لوحدها: 30 ثانية للسريع و45 للذكي
   عشان التفكير الأعمق ميقطعش الرد. */
function makeAiSnapshot(){
  var mode = aiMode();
  var bundleNow = aiBundleKind(state ? aiQuestionText() : "");
  return {
    generation: chatGeneration,
    deadline: Date.now() + (bundleNow === "chat" ? 12000 : 30000),
    mode: mode,
    provider: aiProvider(),
    geminiKey: aiKey(),
    geminiFastModel: aiFastModel(),
    geminiModel: aiModelOverride || aiFastModel(),
    groqKey: groqKey(),
    groqFastModel: groqFastModel(),
    groqModel: groqModelOverride || groqFastModel(),
    bundle: aiBundleKind(state ? aiQuestionText() : ""),
    question: state ? aiQuestionText() : "",
    instruction: state ? buildAiInstruction(mode, aiQuestionText()) : "",
    temperature: (function(k){ return k === "command" ? 0.1 : (k === "data" ? 0.25 : 0.7); })(aiBundleKind(state ? aiQuestionText() : "")),
    turns: state ? buildAiTurns() : []
  };
}
function aiSnapshotCurrent(snap){
  return !!snap && snap.generation === chatGeneration && !!state;
}
function aiStaleError(){
  var err = new Error("stale"); err.aiStale = true; return err;
}
/* المفاتيح وأسماء النماذج مفيهاش مسافات أصلاً، فأي مسافة أو سطر
   جديد جاي من النسخ بيتمسح بدل ما يبوّظ المفتاح بصمت. */
function cleanAiToken(v){ return String(v == null ? "" : v).replace(/\s+/g, ""); }
function saveAiSettings(provider, keyValue, modelValue, groqKeyValue, groqFastValue){
  if(!state) return;
  state.settings.aiProvider = provider === "groq" ? "groq" : "gemini";
  /* من هنا ورايح الاختيار صريح من المستخدم، فمبنغيّروش لوحده. */
  state.settings.aiProviderPicked = true;
  var k = cleanAiToken(keyValue);
  if(k) state.settings.aiApiKey = k;
  var gk = cleanAiToken(groqKeyValue);
  if(gk) state.settings.groqApiKey = gk;
  state.settings.aiModel = cleanAiToken(modelValue).replace(/^models\//, "") || AI_FAST_MODEL;
  /* اسم النموذج الذكي اتشال من الإعدادات نهائياً. */
  state.settings.groqFastModel = cleanAiToken(groqFastValue) || GROQ_FAST_MODEL;
  aiModelOverride = ""; aiThinkingUnsupported = {};
  groqReasoningUnsupported = {}; groqModelOverride = "";
  updateChatModeUI();
  return saveAndRender("اتحفظ ✅");
}
function deleteAiKey(provider){
  if(!state) return;
  var isGroq = provider === "groq";
  if(isGroq ? !groqKey() : !aiKey()){ toast("مفيش مفتاح محفوظ"); return; }
  openConfirm("حذف المفتاح",
    "مفتاح " + (isGroq ? "Groq" : "Gemini") + " هيتمسح. متأكد؟",
    "احذف",
    function(){
      if(isGroq) state.settings.groqApiKey = "";
      else state.settings.aiApiKey = "";
      saveAndRender("اتمسح المفتاح");
    });
}
/* بيانات الشغل مضغوطة على قد السؤال — من غير كلمة المرور ومن غير المفتاح.
   كل سؤال بياخد الجزء اللي يخصه بس: الإجماليات الجاهزة، والأعداد الكاملة
   في n، والقوائم اللي ليها علاقة بالسؤال. ده بيقلل حجم الطلب جداً
   وبيسرّع الرد، وأي سؤال عن عميل أو منصة معينة بياخد صفوفه كاملة. */
function shortNote(note){
  var n = String(note || "").trim();
  return n.length > 80 ? n.slice(0, 80) + "…" : n;
}
/* كلمات مالة ملهاش قيمة في مطابقة الأسماء. */

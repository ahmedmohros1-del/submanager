/* بناء طلبات Gemini/Groq ونصوص أخطائها — اتفصل من app2.js وبيتحمّل بعده. */
function buildGeminiRequest(modelOverride, includeThinking, snap){
  snap = snap || makeAiSnapshot();
  var instruction = snap.instruction;
  var turns = snap.turns.map(function(t){
    return { role:t.role, parts:[{ text:t.text }] };
  });
  /* ميزانية تفكير متوازنة مع السرعة: السريع 256 والذكي 1024،
     وحد الرد أعلى من الميزانية عشان التفكير مياكلش الرد نفسه.
     لو الواجهة رفضت إعداد التفكير لنموذج معين، askGemini بيعيد
     المحاولة من غيره مرة واحدة وبيفتكر الرفض للنموذج ده بس. */
  var model = modelOverride || snap.geminiFastModel;
  var generationConfig = { temperature:(typeof snap.temperature === "number" ? snap.temperature : 0.2),
    maxOutputTokens: 1024 };
  if(includeThinking !== false && !aiThinkingUnsupported[model])
    generationConfig.thinkingConfig =
      { thinkingBudget: 256 };
  return {
    provider: "gemini",
    apiKey: snap.geminiKey,
    model: model,
    deadline: snap.deadline,
    timeoutMs: 30000,
    url: "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) + ":generateContent",
    options: {
      method: "POST",
      headers: { "Content-Type":"application/json", "x-goog-api-key": snap.geminiKey },
      body: JSON.stringify({
        systemInstruction: { parts:[{ text:instruction }] },
        contents: turns,
        generationConfig: generationConfig
      })
    }
  };
}
var aiLastErrorBody = "";
function geminiErrorText(status, bodyText){
  var body = String(bodyText || "").toLowerCase();
  if(/api key not valid|api_key_invalid|invalid api key|key not valid|incorrect api key/.test(body))
    return "المفتاح مش شغال (" + status + ")، راجعه من الإعدادات ⚙️ قسم «البوت الذكي».";
  /* مفتاح سليم بس الحصة خلصت: الاستنى مش هيحل حاجة، والمفتاح نفسه
     مش غلط — لازم الكلام يفرق بينهم عشان متلفش على سبب غلط. */
  if(/quota|resource_exhausted|exceeded your current|billing/.test(body))
    return "المفتاح سليم بس حصته خلصت (" + status + "). استنى لما تتجدد (غالباً بكرة) " +
      "أو حط مفتاح تاني من الإعدادات ⚙️ قسم «البوت الذكي».";
  if(status === 401 || status === 403)
    return "المفتاح مش شغال (" + status + ")، راجعه من الإعدادات ⚙️ قسم «البوت الذكي».";
  if(status === 400)
    return "الطلب اترفض (" + status + ")، راجع اسم النموذج من الإعدادات ⚙️ قسم «البوت الذكي».";
  if(status === 404)
    return "اسم النموذج مش موجود (" + status + ")، راجعه من الإعدادات ⚙️ قسم «البوت الذكي».";
  if(status === 413)
    return "بياناتك كبيرة على الطلب (" + status + ")، جرّب سؤال أبسط.";
  if(status === 429)
    return "وصلت لحد الاستخدام دلوقتي (" + status + ")، استنى شوية وحاول تاني.";
  return "الخدمة مش شغالة دلوقتي (" + status + ")، حاول بعد شوية.";
}
/* Groq بصيغة OpenAI: نفس التعليمات والسياق، والمصادقة Bearer في
   المتصفح، وفي التطبيق الجسر بيحط الترويسة حسب المضيف.
   التفكير متوازن مع السرعة: السريع qwen/qwen3.8-27b بياخد
   reasoning_effort low، والذكي openai/gpt-oss-120b بياخد medium
   (ونماذج gpt-oss في السريع low)، ومنطلبش التفكير نفسه في الرد.
   لو الواجهة رفضت إعداد التفكير، askGroq بيعيد المحاولة من غيره
   مرة واحدة وبيفتكر الرفض للنموذج ده بس. */
function buildGroqRequest(includeReasoning, snap, modelOverride){
  snap = snap || makeAiSnapshot();
  var model = modelOverride || snap.groqFastModel;
  var messages = [{ role:"system", content:snap.instruction }];
  snap.turns.forEach(function(t){
    messages.push({ role:t.role === "model" ? "assistant" : "user", content:t.text });
  });
  var payload = {
    model: model,
    messages: messages,
    temperature: (typeof snap.temperature === "number" ? snap.temperature : 0.2),
    /* ١٢٠٠ مش ٨٠٠: موديلات التفكير (qwen/gpt-oss) بتاكل من نفس الميزانية،
       ورد حقيقي اتقطع عند ٨٠٠ على سؤال بسيط. */
    max_tokens: 1200
  };
  var reasoningEffort = /qwen/i.test(model) ? "low"
    : (/gpt-oss/i.test(model) ? "low" : "");
  var reasoning = includeReasoning !== false &&
    !groqReasoningUnsupported[model] && !!reasoningEffort;
  if(reasoning){
    payload.reasoning_effort = reasoningEffort;
    payload.include_reasoning = false;
  }
  return {
    provider: "groq",
    apiKey: snap.groqKey,
    model: model,
    reasoning: reasoning,
    reasoningEffort: reasoning ? reasoningEffort : "",
    deadline: snap.deadline,
    timeoutMs: 30000,
    url: GROQ_URL,
    options: {
      method: "POST",
      headers: { "Content-Type":"application/json",
        "Authorization":"Bearer " + snap.groqKey },
      body: JSON.stringify(payload)
    }
  };
}
function groqErrorText(status, bodyText){
  var gbody = String(bodyText || "").toLowerCase();
  if(/quota|rate_limit|exceeded|billing/.test(gbody))
    return "مفتاح Groq سليم بس حصته خلصت (" + status + "). استنى لما تتجدد " +
      "أو حط مفتاح تاني من الإعدادات ⚙️ قسم «البوت الذكي».";
  if(status === 401 || status === 403)
    return "مفتاح Groq مش شغال (" + status + ")، راجعه من الإعدادات ⚙️ قسم «البوت الذكي».";
  if(status === 400)
    return "طلب Groq اترفض (" + status + ")، راجع اسم النموذج من الإعدادات ⚙️ قسم «البوت الذكي».";
  if(status === 404)
    return "اسم نموذج Groq مش موجود (" + status + ")، راجعه من الإعدادات ⚙️ قسم «البوت الذكي».";
  if(status === 413)
    return "بياناتك كبيرة على طلب Groq (" + status + ")، جرّب سؤال أبسط.";
  if(status === 429)
    return "وصلت لحد استخدام Groq دلوقتي (" + status + ")، استنى شوية وحاول تاني.";
  return "خدمة Groq مش شغالة دلوقتي (" + status + ")، حاول بعد شوية.";
}

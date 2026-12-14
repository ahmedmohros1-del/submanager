/* ---------- البوت الذكي (Gemini أو Groq بمفتاح المستخدم) ---------- */
var chatBusy = false, aiNoticeShown = false;
/* جيل المحادثة: مسح الشات أو قفل التطبيق بيزوّده، فأي رد متأخر من
   طلب قديم بيترمي ومبيتنفذش منه أمر ومبيعطّلش سؤال جديد. */
var chatGeneration = 0;
function cancelPendingChat(){
  chatGeneration++;
  if(chatBusy) setChatBusy(false);
}
function clearChat(){
  cancelPendingChat();
  /* مسح الشات بيمسح أي نية معلّقة كمان: «ضيف عميل» ثم مسح ثم «محمود»
     مينفعش يعمل بطاقة إضافة على نية قديمة. */
  try{
    if(typeof aiPendingAdd !== "undefined") aiPendingAdd = null;
    if(typeof aiPendingPay !== "undefined") aiPendingPay = null;
    if(typeof aiPendingSale !== "undefined") aiPendingSale = null;
    if(typeof chatAsk !== "undefined") chatAsk = null;
  }catch(e){}
  chatMessages = []; aiNoticeShown = false; resetChatCtx();
  renderChatMessages();
}
/* لو النموذج الخفيف مش موجود عند جوجل (404) بنجرّب الاحتياطي مرة
   ونفتكره طول الجلسة عشان منضيّعش وقت في محاولة فاشلة كل سؤال.
   ولو الواجهة رفضت إعداد التفكير بنفتكر ده برضه ومنبعتوش تاني. */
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
/* مسار واحد بس: مفيش وضع «ذكي» تاني، كل حاجة بتمشي على النموذج السريع. */
/* لقطة الطلب: المزوّد والمفاتيح والنماذج والوضع والتعليمات والسياق
   بيتثبتوا لحظة السؤال، فتبديل الإعدادات أو حذف مفتاح أثناء الانتظار
   ميغيّرش إعادة المحاولة ولا الاحتياطي. والمهلة للطلب كله بإعاداته
   واحتياطيه، مش لكل محاولة لوحدها: 30 ثانية للسريع و45 للذكي
   عشان التفكير الأعمق ميقطعش الرد. */
/* المفاتيح وأسماء النماذج مفيهاش مسافات أصلاً، فأي مسافة أو سطر
   جديد جاي من النسخ بيتمسح بدل ما يبوّظ المفتاح بصمت. */
/* بيانات الشغل مضغوطة على قد السؤال — من غير كلمة المرور ومن غير المفتاح.
   كل سؤال بياخد الجزء اللي يخصه بس: الإجماليات الجاهزة، والأعداد الكاملة
   في n، والقوائم اللي ليها علاقة بالسؤال. ده بيقلل حجم الطلب جداً
   وبيسرّع الرد، وأي سؤال عن عميل أو منصة معينة بياخد صفوفه كاملة. */
/* كلمات مالة ملهاش قيمة في مطابقة الأسماء. */
var AI_Q_STOP = { "من":1,"في":1,"علي":1,"علي":1,"عن":1,"مع":1,"الي":1,"ال":1,
  "ايه":1,"مين":1,"كام":1,"كل":1,"هو":1,"هي":1,"انا":1,"انت":1,"عندي":1,"عليه":1,
  "باقي":1,"متبقي":1,"اشتراك":1,"اشتراكات":1,"عميل":1,"عملاء":1,"حساب":1,"حسابات":1,
  "منصه":1,"منصات":1,"ده":1,"دي":1,"لو":1,"ولا":1,"او":1,"و":1,"ياريت":1,"قولي":1,
  "عايز":1,"ممكن":1,"فيه":1,"فيها":1,"انهي":1,"امتي":1,"الشهر":1,"النهارده":1,"بكره":1 };
function aiQuestionText(){
  for(var i = chatMessages.length - 1; i >= 0; i--){
    var m = chatMessages[i];
    if(m && m.who === "user" && !m.thinking) return String(m.text || "");
  }
  return "";
}
function aiHasAny(text, list){
  for(var i = 0; i < list.length; i++) if(text.indexOf(list[i]) >= 0) return true;
  return false;
}
/* الاسم له علاقة بالسؤال لو ظاهر كامل، أو كل كلماته موجودة في السؤال. */
function aiRowMatch(qNorm, name){
  var n = normalizeChatText(name || "");
  if(!n || n.length < 2) return false;
  if(qNorm.indexOf(n) >= 0) return true;
  var parts = n.split(" ").filter(function(w){
    return w.length > 1 && !AI_Q_STOP[w];
  });
  if(!parts.length) return false;
  for(var i = 0; i < parts.length; i++){
    if(qNorm.indexOf(parts[i]) < 0) return false;
  }
  return true;
}
/* آخر سؤال ورد قبله للسياق (عشان «وطب بكره؟» تتفهم) + السؤال الحالي،
   وردود البوت القديمة مقصوصة عشان متكبّرش الطلب على الفاضي.
   نفس السياق بيروح للمزوّدين، كل واحد بصيغته. */
/* تعليمات البوت كاملة واحدة للمزوّدين: البيانات كاملة، منع جملة
   الترحيب، أوامر [[ACTION]]، والأسئلة العامة بره التطبيق. */
var AI_ACTION_RULES =
    "التنفيذ: لو المستخدم طلب تنفيذ حاجة من دول بس — إضافة أو تعديل أو حذف حساب رئيسي أو عميل أو اشتراك أو منصة أو خطة، " +
    "تجديد اشتراك، إلغاء اشتراك، تسجيل دفع أو جزء من مبلغ — رد بصيغة الأوامر دي من غير أي كلام قبلها أو بعدها: " +
    "[[ACTION]]{JSON}[[/ACTION]] لو طلب أمر واحد بس رد بكتلة واحدة بس، ولو طلب أكتر من أمر في نفس الرسالة " +
    "رد بكتلة منفصلة لكل أمر بالترتيب اللي طلبه، لحد 5 أوامر في الرسالة الواحدة، وكل كتلة فيها أمر واحد بس. " +
    "مثال: لو طلب إضافة عميل واشتراكه مع بعض، رد بكتلة add_customer الأول وبعدها كتلة add_subscription لنفس العميل. " +
    "ومتكررش نفس الأمر مرتين، ومتضيفش أي أمر إضافي من عندك مطلبوش صراحة: لو قال ضيف عميل بس، ده add_customer لوحده من غير اشتراك. " +
    "ولو الرسالة فيها خطوتين في جملة واحدة (زي «سجل بيع لخالد ٥٠٠ ودفع ٢٠٠») طلّع كتلتين بالترتيب: " +
    "add_sale بالمبلغ الكامل 500 وpaidAmount 200 — مش sale_payment منفصلة — إلا لو طلب الدفعة على بيع قديم صراحة. " +
    "ولو قال «ودفع 200» بعد ما سجلت بيع قبلها في نفس المحادثة، استخدم sale_payment على نفس البيع. " +
    "والـJSON فيه type واحد من: " +
    "add_customer{name,phone,force} أو edit_customer{customer,newName,phone,notes} أو delete_customer{customer} أو " +
    "add_account{platform,name,end,seats,renewalCost,email,force} أو " +
    "edit_account{account,platform,newName,newPlatform,email,end,seats,renewalCost,status,notes} أو " +
    "delete_account{account,platform} أو " +
    "add_subscription{customer,platform,plan,months,days,start,end,price,paidAmount,account,isNewCustomer,customerPhone} أو " +
    "edit_subscription{customer,platform,price,paidAmount,end,account,clearAccount} أو " +
    "cancel_subscription{customer,platform} أو delete_subscription{customer,platform} أو " +
    "renew_subscription{customer,platform,months,days,end,price,paidFull,paidAmount} أو " +
    "record_payment{customer,platform,amount} أو " +
    "add_sale{customer,service,amount,paidAmount,date} أو sale_payment{customer,service,amount} أو " +
    "add_expense{title,category,amount,date} أو delete_sale{customer,service} أو " +
    "add_platform{name,planName,price,cost,months,days,seats} أو edit_platform{platform,newName,active} أو " +
    "delete_platform{platform} أو add_plan{platform,name,price,cost,months,days,seats} أو " +
    "edit_plan{platform,plan,newName,price,cost,months,days,seats} أو delete_plan{platform,plan}. " +
    "التعديل والحذف والإلغاء بس لو طلبهم صراحة، وحدّد الهدف بالاسم زي ما هو في البيانات ومعاه المنصة لو معروفة. " +
    "في التعديل الحقل اللي مش هيتغير null، والنص الفاضي يعني امسح القيمة (رقم أو بريد أو ملاحظة)، " +
    "وseats=0 يعني أماكن من غير حد، وstatus يا active يا paused، وclearAccount=true يعني شيل الاشتراك من حسابه الرئيسي. " +
    "الحقول اللي مش مذكورة حطها null ومتخترعش أرقام ولا تواريخ ولا أسماء: price=null لو السعر مش مذكور، " +
    "paidAmount=null لو الدفع مش مذكور، ولو دفع كله paidAmount=price ولو مدفعش paidAmount=0 ولو دفع جزء paidAmount=المبلغ. " +
    "في التجديد price=null يعني نفس السعر، وpaidFull=false لو مدفعش وtrue لو دفع أو مش مذكور. " +
    "isNewCustomer=true بس لو ده أمر add_subscription لوحده لعميل جديد من غير كتلة add_customer قبله في نفس الرد، " +
    "ولو فيه كتلة add_customer للعميل نفسه قبلها خلي isNewCustomer=false. " +
    "force=true بس لو أكّد الإضافة بعد ما قلتله إن الاسم موجود أصلاً. " +
    "التواريخ بصيغة YYYY-MM-DD واحسب النسبي منها من t، والمدة months أو days. " +
    "لو معلومة أساسية ناقصة (اسم العميل أو المنصة أو مبلغ الدفع أو تاريخ انتهاء الحساب الرئيسي أو إيه اللي هيتعدّل بالظبط) " +
    "أو الهدف ملتبس بين أكتر من حد أو مش موجود، اسأل سؤال واحد قصير ومتطلعش ACTION ومتخمّنش. " +
    "add_sale لتسجيل بيع جديد (الخدمة أو الباقة في service، والمبلغ في amount، والمدفوع في paidAmount، والتاريخ في date أو null يعني النهارده)، " +
    "وsale_payment لتسجيل دفعة على بيع موجود، وadd_expense لتسجيل مصروف (العنوان في title، والتصنيف في category أو null). " +
    "الأسئلة والاستفسارات رد نصي عادي من غير ACTION أبداً، ومتقولش إنك نفّذت حاجة: التطبيق هيعرض على المستخدم تأكيد قبل التنفيذ.\n"
;

/* لو فيه أمر إضافة ناقص، بنقول للموديل هو واقف فين بالظبط */
/* ---------- أول رسالة لما يتفتح «اسألني» ----------
   بتتقرأ من بيانات الجهاز نفسها: اشتراك هيخلص خلال ٥ أيام، وبعدين
   عميل عليه باقي، وبعدين حركة اتسجلت النهاردة. ولو مفيش حاجة، سطور
   قصيرة بتلف. مفيش رقم بيتقال غير اللي محسوب من البيانات. */
var chatOpenerUsed = [];
var aiLastErrorBody = "";
/* Groq بصيغة OpenAI: نفس التعليمات والسياق، والمصادقة Bearer في
   المتصفح، وفي التطبيق الجسر بيحط الترويسة حسب المضيف.
   التفكير متوازن مع السرعة: السريع qwen/qwen3.8-27b بياخد
   reasoning_effort low، والذكي openai/gpt-oss-120b بياخد medium
   (ونماذج gpt-oss في السريع low)، ومنطلبش التفكير نفسه في الرد.
   لو الواجهة رفضت إعداد التفكير، askGroq بيعيد المحاولة من غيره
   مرة واحدة وبيفتكر الرفض للنموذج ده بس. */
/* جسر الأندرويد: الـ fetch من جوه WebView ممكن يفشل رغم وجود نت،
   ففي التطبيق الطلب بيعدي على الكود الأصلي وبيرجع هنا بـ __aiDone.
   status رقم HTTP أو 0 عند فشل الشبكة، والرد JSON مرمّز base64 بـ UTF-8. */
var aiPending = {}, aiRequestSeq = 0;
window.__aiDone = function(id, status, b64){
  var pending = aiPending[id];
  if(!pending) return;
  delete aiPending[id];
  clearTimeout(pending.timer);
  pending.resolve({ status:Number(status) || 0, text:decodeAiB64(b64) });
};
/* stop button: aborts the request for real and drops any late reply */
var aiActiveController = null;
document.addEventListener("click", function(ev){
  var el = ev.target && ev.target.closest ? ev.target.closest('[data-action="chat-stop"]') : null;
  if(!el) return;
  ev.preventDefault();
  aiStop();
}, true);
/* ---------- الرد بيوصل حرف بحرف (streaming) ----------
   الطلب بيتبعت بصيغة البث للمزوّد، والنص بيترسم أول بأول بدل ما
   نستنى الرد كامل. جوه تطبيق الأندرويد الطلب بيروح للجسر اللي
   بيرجّع الرد كامل، فبنسيب المسار القديم زي ما هو هناك. */
/* النص الظاهر أثناء البث: كتل [[ACTION]] بتتشال وهي بتوصل،
   فالمستخدم عمره ما يشوف الأمر الخام. */
/* ---------- التحقق من صيغة الأوامر قبل التنفيذ ---------- */
var AI_ACTION_TYPES = { add_customer:1, edit_customer:1, delete_customer:1,
  add_account:1, edit_account:1, delete_account:1,
  add_subscription:1, edit_subscription:1, cancel_subscription:1,
  delete_subscription:1, renew_subscription:1, record_payment:1,
  add_sale:1, sale_payment:1, add_expense:1, delete_expense:1, edit_expense:1,
  delete_sale:1, edit_sale:1,
  add_platform:1, edit_platform:1, delete_platform:1,
  add_plan:1, edit_plan:1, delete_plan:1 };
/* لو التصحيح فشل كمان، بنسأل سؤال محدد على قد اللي فهمناه،
   مش «الرد مش مفهوم». */
function aiClarifyText(raw){
  var t = normalizeChatText(raw || "");
  if(/بيع|sale/.test(t))
    return "عايز أسجل بيع — قولي الخدمة أو الباقة وكام المبلغ وكام اتدفع منه؟";
  if(/مصروف|expense/.test(t))
    return "عايز أسجل مصروف — قولي اسمه وكام المبلغ؟";
  if(/دفع|payment/.test(t))
    return "عايز أسجل دفعة — على أنهي بيع، وكام المبلغ؟";
  if(/عميل|customer/.test(t))
    return "عايز أضيف عميل — قولي اسمه ورقم الواتساب.";
  return "قولي الأمر بصيغة أوضح: مين العميل، وإيه الخدمة، وكام المبلغ؟";
}
var AI_ACTION_RETRY_NOTE = "ردك اللي فات مفيهوش أمر صالح. أعد الإرسال الآن بالأمر بس، " +
  "بالشكل ده بالظبط: [[ACTION]]{\"type\":\"add_sale\",\"service\":\"Netflix شهري\",\"customer\":\"خالد\",\"amount\":500,\"paidAmount\":200,\"date\":null}[[/ACTION]] " +
  "من غير ``` ولا أي كلام قبله أو بعده، وJSON صحيح ومقفول، وtype من الأنواع المعروفة. " +
  "لو البيانات ناقصة اسأل سؤال واحد قصير من غير أي [[ACTION]].";
/* "" يعني الرد سليم؛ أي قيمة تانية معناها إن الأمر محتاج إعادة صياغة. */
/* النموذج ساعات بيرد JSON من غير العلامات أو جوّه ```json. بنعتبر ده
   أمر محتاج تصحيح، مش رد نصي. */
function aiBareActionJson(text){
  var s = String(text || "");
  var i = s.indexOf("{");
  while(i >= 0 && i < s.length){
    var depth = 0, j = i, inStr = false, esc = false;
    for(; j < s.length; j++){
      var ch = s.charAt(j);
      if(esc){ esc = false; continue; }
      if(ch === "\\"){ esc = true; continue; }
      if(ch === '"'){ inStr = !inStr; continue; }
      if(inStr) continue;
      if(ch === "{") depth++;
      else if(ch === "}"){ depth--; if(depth === 0) break; }
    }
    if(depth !== 0) return false;
    var piece = s.slice(i, j + 1);
    try{
      var obj = JSON.parse(piece);
      if(obj && typeof obj === "object" && !Array.isArray(obj)){
        var t = String(obj.type || "").trim().toLowerCase();
        if(AI_ACTION_TYPES[t]) return true;
      }
    }catch(e){}
    i = s.indexOf("{", j + 1);
  }
  return false;
}
function actionReplyProblem(raw){
  var text = String(raw || "");
  var lower = text.toLowerCase();
  if(lower.indexOf("[[action]]") < 0 && lower.indexOf("[[/action]]") < 0){
    /* مفيش علامات: لو فيه JSON بشكل أمر يبقى النموذج نسي الغلاف. */
    return aiBareActionJson(text) ? "unwrapped" : "";
  }
  var blocks = parseChatActionBlocks(text);
  if(!blocks.length) return "no_blocks";
  for(var i = 0; i < blocks.length; i++){
    var block = blocks[i];
    if(!block || block.malformed) return "malformed";
    var parsed = null;
    try{ parsed = JSON.parse(String(block.content || "").trim()); }
    catch(e){ return "bad_json"; }
    if(!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return "bad_json";
    var type = String(parsed.type == null ? "" : parsed.type).trim().toLowerCase();
    if(!AI_ACTION_TYPES[type]) return "unknown_type";
  }
  return "";
}
function snapWithTurns(snap, turns){
  var copy = {};
  for(var k in snap) if(Object.prototype.hasOwnProperty.call(snap, k)) copy[k] = snap[k];
  copy.turns = turns;
  return copy;
}
function correctiveTurns(snap, badRaw){
  var turns = (snap.turns || []).slice();
  turns.push({ role:"model", text:String(badRaw || "").slice(0, 600) });
  turns.push({ role:"user", text:AI_ACTION_RETRY_NOTE });
  return turns;
}
/* التسليم: لو الرد فيه أمر مش صالح بنعيد مرة واحدة بتعليمات تصحيحية،
   وبعدها رسالة عربية واضحة بدل التنفيذ الغلط أو السكوت. */
function deliverAiReply(o){
  var placeholder = o.placeholder, snap = o.snap;
  function done(){ if(o.done) o.done(); }
  if(!aiSnapshotCurrent(snap)){ done(); return; }
  var problem = actionReplyProblem(o.raw);
  if(!problem){
    processBotReply(placeholder, o.raw);
    noteTruncated(placeholder, o.truncated);
    done();
    finishAiReply(placeholder, snap);
    return;
  }
  if(o.correctiveTried || Date.now() >= snap.deadline){
    placeholder.text = aiClarifyText(o.raw);
    done();
    finishAiReply(placeholder, snap);
    return;
  }
  placeholder.text = "لحظة، بصلّح صياغة الأمر…";
  renderChatMessages();
  o.retry(o.raw).then(function(raw2){
    if(!aiSnapshotCurrent(snap)){ done(); return; }
    var text2 = String(raw2 || "");
    if(text2.trim() && !actionReplyProblem(text2))
      processBotReply(placeholder, text2);
    else
      placeholder.text = aiClarifyText(text2 || o.raw);
    done();
    finishAiReply(placeholder, snap);
  }).catch(function(){
    if(!aiSnapshotCurrent(snap)){ done(); return; }
    placeholder.text = aiClarifyText(o.raw);
    done();
    finishAiReply(placeholder, snap);
  });
}
/* الرد المحلي بيتحسب عند الفشل بس، عشان الطلب يطلع للمزوّد على طول
   من غير ما نضيّع وقت في حساب رد ممكن منحتاجوش. */
function aiFallback(fallback){
  function text(){
    /* سياق المحلي ممكن يكون قديم من قبل ما الذكاء يرد، فبنصفّره
       عشان الاحتياطي يجاوب السؤال نفسه مش متابعة وهمية. */
    resetChatCtx();
    return typeof fallback === "function" ? fallback() : fallback;
  }
  /* أي فشل من الذكاء (نت أو خدمة أو رد فاضي) يرجع للمحلي كاحتياطي،
     إلا لو المحلي نفسه معندوش إجابة فمنزوّدش «مش فاهم» على الخطأ. */
  function suffix(){
    var local = text();
    /* المقارنة بقائمة ردود المساعدة نفسها، من غير ما ننادي chatHelp
       فيستهلك رد من القائمة على الفاضي */
    var isHelp = typeof HELP_REPLIES !== "undefined" &&
      HELP_REPLIES.indexOf(String(local || "").trim()) >= 0;
    return local && !isHelp ? "\nفجاوبتك من الجهاز:\n" + local : "";
  }
  return { text:text, suffix:suffix };
}
/* حارس الرد: ممنوع يكرر نفس سؤاله اللي فات. لو حصل، بنكمّل الأمر
   محلياً لو ينفع، وإلا بنسأل عن حقل تاني ناقص. */
/* آخر الردود النهائية: أي رد مطابق لواحد منهم مبيتعرضش زي ما هو. */
function aiRememberReply(msg){
  try{
    if(!msg || msg.thinking || msg.action) return;
    var t = String(msg.text || "").replace(/\s+/g, " ").trim();
    if(!t) return;
    aiLastReplies.push(t);
    if(aiLastReplies.length > 10) aiLastReplies = aiLastReplies.slice(-10);
  }catch(e){}
}
function aiRepeatedReply(text){
  try{
    var t = String(text || "").replace(/\s+/g, " ").trim();
    return !!t && aiLastReplies.slice(-3).indexOf(t) >= 0;
  }catch(e){ return false; }
}
/* الحتة الناقصة اللي نسأل عنها لو الرد اتكرر تاني */
function aiNextMissingPiece(){
  try{
    var f = (typeof aiPendingAdd !== "undefined" && aiPendingAdd && aiPendingAdd.fields) || null;
    if(f){
      if(!f.name) return "اسم العميل إيه؟";
      if(!f.phone) return "رقم موبايله إيه؟";
      if(!f.service) return "نوع الاشتراك إيه؟";
      if(f.amount == null) return "السعر كام؟";
      if(!f.months && !f.days) return "المدة قد إيه؟";
    }
  }catch(e){}
  /* قرار أحمد: مفيش جملة توضيح محفوظة. لو الموديل موجود هو اللي بيصيغ
     السؤال (البرومبت + aiRepeatNudge بيطلبوا سؤال واحد عن الناقص)،
     واللي هنا بس احتياطي لما الموديل يتكرر مرتين أو مفيش مفتاح:
     جملة عادية بدون سؤال. */
  return "محتاج توضيح أكتر منك عشان أكمل صح.";
}
function aiGuardReply(placeholder){
  try{
    /* كل أسئلة البوت الأخيرة، مش آخر واحد بس */
    var norm = function(t){ return String(t || "").replace(/\s+/g, " ").trim(); };
    var cur = norm(placeholder.text);
    if(!cur) return "";
    /* ٠أ) المال والحقيقة: لو الرسالة أمر إضافة/دفع والموديل رد بكلام من غير
       [[ACTION]] — خصوصاً كلام فيه أرقام فلوس أو «دافع كل حاجة» — الرد مرفوض.
       بنعيد التوليد مرة بتنبيه صريح، وبعدها نسأل سؤال واحد قصير. */
    if(window.SM_DEVICE_OFF && typeof aiBundleKind === "function"){
      var kindG = "chat";
      try{ kindG = aiBundleKind(typeof aiQuestionText === "function" ? aiQuestionText() : ""); }catch(e){ kindG = "chat"; }
      var moneyClaim = /(جنيه|ج\.م|ريال|دينار|دولار)/.test(cur) ||
        /(دافع كل حاجة|مفيش عليه|مفيش عليها|عليه باقي|عليها باقي|الباقي|رصيد)/.test(cur);
      /* الموديل ممكن يبعت ACTION والرد النهائي يبقى بطاقة/سؤال (النص الخام
         بيتشال)، فبنعرف إن فيه أمر اتجهّز من عدد البطاقات اللي زادت في الدور. */
      var cardsNowG = 0, cardsStartG = 0;
      try{ cardsNowG = chatMessages.filter(function(m){ return !!m.action; }).length; }catch(e){}
      try{ cardsStartG = (typeof window.__smCardsAtTurnStart === "number") ? window.__smCardsAtTurnStart : 0; }catch(e){}
      var hasActionG = (cardsNowG > cardsStartG) || /\[\[ACTION\]\]/.test(String(placeholder.text || "")) || !!window.__smCardSuppressed;
      /* ممنوع يقول «جهزت البطاقة / اضغط تنفيذ» وبطاقة مش موجودة */
      var claimsCardG = /(جهزت|جهّزت|حضرت|عملت)[^\n]{0,25}البطاق[هة]|اضغط تنفيذ|دوس تنفيذ/.test(cur);
      if(claimsCardG && cardsNowG <= cardsStartG){
        placeholder.text = "مش قدرت أجهّز البطاقة، فمفيش حاجة اتسجلت. ابعت الرسالة كاملة: الاسم + الرقم + المنصة + المدة + السعر + المدفوع، وأنا أجهزها على طول.";
        return "";
      }
      if(kindG === "command" && !hasActionG){
        if(!placeholder.__forcedAction){
          placeholder.__forcedAction = true;
          /* شيل بطاقات المحاولة اللي اترفضت قبل إعادة التوليد */
          try{
            var keepN = (typeof window.__smCardsAtTurnStart === "number") ? window.__smCardsAtTurnStart : 0;
            var seenN = 0;
            chatMessages = chatMessages.filter(function(m){
              if(!m || !m.action) return true;
              seenN++;
              return seenN <= keepN;
            });
          }catch(e){}
          aiRepeatNudge = "الرسالة دي أمر تنفيذ (إضافة أو دفع). ممنوع ترد بكلام عادي أو أرقام فلوس. " +
            "طلّع كتلة [[ACTION]] بالحقول اللي في الرسالة (اسم ورقم ومنصة ومدة ومدفوع) وبعدها اسأل سؤال واحد قصير عن الحقل الناقص بس.";
          placeholder.text = "بيفكر…";
          placeholder.thinking = true;
          var fbA = placeholder.__fallback;
          if(typeof fbA === "function"){
            setTimeout(function(){ aiRepeatNudge = ""; try{ askAi(placeholder, fbA); }catch(e){ finishAiReply(placeholder, null); } }, 0);
            return "regen";
          }
        }
        /* محاولة تانية فشلت: سؤال واحد قصير بدل أي كلام عن فلوس */
        placeholder.text = "عايز أضيف العميل والاشتراك؟ ابعتلي سعر الاشتراك كله وأنا أجهّز البطاقة.";
        return "";
      }
      /* ملاحظة: ممنوع نمسح أرقام من نص بطاقة (السعر/المدفوع/الباقي جزء من
         البطاقة). التنضيف ده للردود النصية بس، واللي بتتعالج فوق أصلاً. */
    }
    /* ٠) رد بيسأل عن حقل المستخدم قاله في نفس الرسالة: مرفوض (قرار أحمد).
       بنعيد التوليد مرة واحدة بتنبيه إن الحقول موجودة، مش بنجاوب من الجهاز. */
    if(window.SM_DEVICE_OFF && !placeholder.__reasked && /[?؟]/.test(cur)){
      var lastUserG = "";
      for(var gi = chatMessages.length - 1; gi >= 0; gi--){
        var gm = chatMessages[gi];
        if(gm && gm.who === "user" && !gm.thinking){ lastUserG = gm.text || ""; break; }
      }
      var unG = normalizeChatText(lastUserG);
      var asksPhoneG = /(رقم|واتساب|موبايل)/.test(cur);
      var asksNameG = /(اسمه|الاسم|اسم العميل)/.test(cur);
      var asksPlatG = /(منصه|منصة|اشتراك ايه|منصة ايه)/.test(normalizeChatText(cur));
      var violG = false;
      if(asksPhoneG && /\d{9,}/.test(unG)) violG = true;
      if(asksNameG && unG.split(/\s+/).length >= 4) violG = true;
      if(asksPlatG && /(نتفلكس|نيتفلكس|سبوتيفاي|سبوتفاي|سوبتيفاي|شاهد|يوتيوب|انغامي|تود|netflix|spotify)/.test(unG)) violG = true;
      if(violG && typeof placeholder.__fallback === "function"){
        placeholder.__reasked = true;
        aiRepeatNudge = "رسالة المستخدم فيها الحقول دي بالفعل: استخرجها كلها من نفس الرسالة ومتسألش عن أي حقل موجود فيها. " +
          "طلّع كتلة add_customer وبعدها add_subscription بالسعر null والمدفوع اللي قاله، وبعدهم اسأل عن سعر الاشتراك كله بس.";
        placeholder.text = "بيفكر…";
        placeholder.thinking = true;
        var fbG = placeholder.__fallback;
        setTimeout(function(){
          aiRepeatNudge = "";
          try{ askAi(placeholder, fbG); }catch(e){ finishAiReply(placeholder, null); }
        }, 0);
        return "regen";
      }
    }
    /* ١) رد مطابق لواحد من آخر تلات ردود: مبيتعرضش */
    if(aiRepeatedReply(cur)){
      /* بطاقة مستنية موجودة بالفعل والسؤال اتكرر: نعيد نفس السؤال الأخير
         بدل أي رد غريب. */
      if(window.__smCardSuppressed){
        var lastQ = "";
        for(var qi2 = chatMessages.length - 1; qi2 >= 0; qi2--){
          var qm2 = chatMessages[qi2];
          if(qm2 && qm2.who === "bot" && !qm2.action && /[?؟]/.test(String(qm2.text || ""))){ lastQ = qm2.text; break; }
        }
        if(lastQ){ placeholder.text = lastQ; return ""; }
      }
      var lastUser = "";
      for(var ui = chatMessages.length - 1; ui >= 0; ui--){
        var um = chatMessages[ui];
        if(um && um.who === "user" && !um.thinking){ lastUser = um.text || ""; break; }
      }
      var uq = normalizeChatText(lastUser);
      if(typeof isChatGreeting === "function" && isChatGreeting(uq)){
        placeholder.text = chatGreetingReply(uq);
        return "";
      }
      /* لو المستخدم في نص أمر، الحتة الناقصة المحلية هي اللي تكمّل،
         مش إعادة توليد: المحلي عارف الحقول اللي اتقالت. */
      var advancedNow = false;
      try{ advancedNow = aiCompoundAddRun(lastUser); }catch(e){ advancedNow = false; }
      if(advancedNow){
        chatMessages = chatMessages.filter(function(x){ return x !== placeholder; });
        return "handled";
      }
      if(!placeholder.__retried){
        placeholder.__retried = true;
        aiRepeatNudge = "ردك اللي فات كان مطابق لرد قديم ليك. رد دلوقتي بجملة مختلفة تماماً، " +
          "ولو مفيش حاجة جديدة تقولها اسأل سؤال واحد عن التفصيل اللي ناقص.";
        placeholder.text = "بيفكر…";
        placeholder.thinking = true;
        var regenFallback = placeholder.__fallback;
        setTimeout(function(){
          aiRepeatNudge = "";
          try{ askAi(placeholder, regenFallback); }catch(e){ finishAiReply(placeholder, null); }
        }, 0);
        return "regen";
      }
      /* لو رد الموديل نفسه فيه سؤال توضيحي، ده هو اللي يظهر: مفيش
         لزوم نلزق جملة احتياطية وراه. */
      var modelText = String(placeholder.text || "").trim();
      if(/[؟?]/.test(modelText)){
        placeholder.text = modelText;
        return "";
      }
      var firstSentence = String(placeholder.text || "").split(/[.!؟\n]/)[0].trim();
      var piece = aiNextMissingPiece();
      placeholder.text = (firstSentence ? firstSentence + ". " : "") + piece;
      if(aiRepeatedReply(placeholder.text))
        placeholder.text = firstSentence ? firstSentence + ". " + aiNextMissingPiece() : piece;
      return "";
    }
    var seen = {}, nseen = 0;
    for(var i = chatMessages.length - 1; i >= 0 && nseen < 8; i--){
      var m = chatMessages[i];
      if(!m || m === placeholder || m.thinking) continue;
      if(m.who !== "bot" || m.action || !m.text) continue;
      var k = norm(m.text);
      if(!seen[k]){ seen[k] = true; nseen++; }
    }
    if(!seen[cur]) return "";
    var lastUser = "";
    for(var j = chatMessages.length - 1; j >= 0; j--){
      var u = chatMessages[j];
      if(u && u.who === "user" && !u.thinking){ lastUser = u.text || ""; break; }
    }
    var advanced = false;
    try{ advanced = aiCompoundAddRun(lastUser); }catch(e){ advanced = false; }
    if(advanced){
      /* المسار المحلي طلّع بطاقة أو سؤال مختلف: نشيل الرد المكرر */
      chatMessages = chatMessages.filter(function(x){ return x !== placeholder; });
      return;
    }
    /* الرد المكرر ميتحوّلش لسؤال «اسم العميل الجديد إيه؟» غير لو فيه
       إضافة فعلاً مستنية. غير كده نجاوب من الجهاز على السؤال نفسه. */
    var pendF = (typeof aiPendingAdd !== "undefined" && aiPendingAdd && aiPendingAdd.fields) || null;
    var addIntent = /(ضيف|اضف|اضيف|سجل|اشترك|عميل جديد)/.test(normalizeChatText(lastUser || ""));
    if(pendF && (pendF.name || pendF.service || addIntent)){
      var f = pendF;
      if(!f.name) placeholder.text = "تمام. اسم العميل الجديد إيه؟";
      else if(!f.phone) placeholder.text = "و رقم موبايله إيه؟";
      else if(!f.service) placeholder.text = "و نوع الاشتراك إيه؟";
      else placeholder.text = "و السعر كام؟";
    } else {
      var devAns = "";
      try{ devAns = (typeof answerQuestion === "function") ? String(answerQuestion(lastUser || "") || "") : ""; }catch(e){ devAns = ""; }
      placeholder.text = devAns || "مش لاقي حاجة جديدة أضيفها. اسألني عن العملاء أو الفلوس أو الاشتراكات وأنا أجبلك الأرقام.";
      try{ placeholder.source = "local"; }catch(e){}
    }
  }catch(e){}
  return "";
}
function finishAiReply(placeholder, snap){
  /* رد طلب اتلغى بمسح أو قفل ميلمسش الواجهة ولا يفك انشغال سؤال جديد. */
  if(snap && !aiSnapshotCurrent(snap)) return;
  /* مصدر الرد: موديل ولا احتياطي من الجهاز — بيظهر تحت الرسالة */
  try{
    var txt = String(placeholder.text || "");
    placeholder.source = /فجاوبتك من الجهاز|معرفتش أجاوب على ده|البوت اتأخر/.test(txt) ? "local" : "model";
  }catch(e){ placeholder.source = "model"; }
  var guardRes = aiGuardReply(placeholder);
  if(guardRes === "regen") return;
  if(guardRes === "handled"){
    delete placeholder.thinking;
    setChatBusy(false);
    renderChatMessages();
    var inp2 = $("#chatInput");
    if(inp2 && chatOpen) inp2.focus();
    return;
  }
  aiRememberReply(placeholder);
  delete placeholder.thinking;
  setChatBusy(false);
  renderChatMessages();
  var input = $("#chatInput");
  if(input && chatOpen) input.focus();
}
function noteTruncated(placeholder, truncated){
  if(truncated && placeholder.actionState !== "pending")
    placeholder.text += "\n⚠️ الرد اتقطع، اسألني أكمّل أو اختصر السؤال.";
}
function askGemini(placeholder, fallback, snap, allowProviderFallback){
  snap = snap || makeAiSnapshot();
  var fb = aiFallback(fallback);
  var fallbackText = fb.text, fallbackSuffix = fb.suffix;
  if(!aiSnapshotCurrent(snap)) return;
  if(!snap.geminiKey){
    if(allowProviderFallback !== false && snap.groqKey){
      askGroq(placeholder, fallback, snap, false); return;
    }
    placeholder.text = "حط مفتاح Gemini بتاعك من الإعدادات ⚙️ قسم «البوت الذكي» عشان أشتغل بيه." +
      fallbackSuffix();
    finishAiReply(placeholder, snap);
    return;
  }
  var triedFallbackModel = false, triedWithoutThinking = false;
  var lastModel = "", lastThinking = true, deliveryPending = false;
  var correctiveTried = false;
  function streamPaint(piece){ paintStream(placeholder, snap, piece); }
  function deliver(raw, truncated){ deliveryPending = true;
    deliverAiReply({
      placeholder: placeholder, snap: snap, raw: raw, truncated: truncated,
      correctiveTried: correctiveTried,
      retry: function(badRaw){
        var s2 = snapWithTurns(snap, correctiveTurns(snap, badRaw));
        return aiCall(buildGeminiRequest(lastModel, lastThinking, s2), null)
          .then(function(res2){
            if(res2.status < 200 || res2.status >= 300) return "";
            if(res2.streamed) return String(res2.text || "");
            var d2 = null;
            try{ d2 = JSON.parse(res2.text); }catch(e){ d2 = null; }
            return extractGeminiRaw(d2);
          });
      },
      done: function(){ deliveryPending = false; }
    });
    correctiveTried = true;
  }
  function attempt(modelOverride, includeThinking){
    if(!aiSnapshotCurrent(snap)) return Promise.reject(aiStaleError());
    if(typeof resetStream === "function") resetStream(placeholder);
    var req = buildGeminiRequest(modelOverride, includeThinking, snap);
    lastModel = req.model; lastThinking = includeThinking;
    return aiCall(req, streamPaint).then(function(result){
      if(!aiSnapshotCurrent(snap)) throw aiStaleError();
      /* الواجهة رفضت إعداد التفكير؟ نعيد مرة واحدة من غيره ونفتكر الرفض. */
      if(result.status === 400 && includeThinking !== false &&
         !aiThinkingUnsupported[req.model] && !triedWithoutThinking){
        triedWithoutThinking = true;
        return attempt(modelOverride, false).then(function(retryResult){
          /* الرفض بيتحفظ للنموذج ده بس ولو إعادة المحاولة نجحت،
             عشان 400 لسبب تاني ميعطّلش التفكير على الفاضي. */
          if(retryResult.status >= 200 && retryResult.status < 300)
            aiThinkingUnsupported[req.model] = true;
          return retryResult;
        });
      }
      /* النموذج مش موجود؟ نعيد مرة واحدة بالنموذج التاني (سريع↔ذكي)،
         ولو نجح نفتكره للوضع ده طول الجلسة عشان منضيّعش وقت كل سؤال. */
      if(result.status === 404 && !triedFallbackModel){
        var otherModel = req.model === snap.geminiFastModel
          ? AI_FAST_MODEL : snap.geminiFastModel;
        if(otherModel !== req.model){
          triedFallbackModel = true;
          return attempt(otherModel, includeThinking).then(function(retryResult){
            if(retryResult.status >= 200 && retryResult.status < 300)
              aiModelOverride = otherModel;
            return retryResult;
          });
        }
      }
      return result;
    });
  }
  var handedOff = false;
  function failToGroqOrLocal(kind, status){
    /* قرار أحمد: مفيش رد من الجهاز خالص. فشل الموديل = مفيش إجابة. */
    if(window.SM_DEVICE_OFF && typeof window.SM_noReply === "function"){
      window.SM_noReply(placeholder, kind, status);
      return false;
    }
    /* احتياطي المزوّد التاني مرة واحدة بس ولو لسه فيه وقت في المهلة،
       عشان مفيش حلقة ولا انتظار مضاعف. */
    /* لو المزوّد الأول بدأ يقول كلام فعلاً، منبدأش التاني من الأول:
       بنكمّل باللي اتقال ونضيف سطر قصير بدل ما نضيّع الرد. */
    var saidSome = !!(placeholder && placeholder.text &&
      String(placeholder.text).replace(/[\s.…]/g, "").length > 8);
    if(allowProviderFallback !== false && snap.groqKey && !saidSome &&
       Date.now() < snap.deadline && aiSnapshotCurrent(snap)){
      handedOff = true;
      askGroq(placeholder, fallback, snap, false);
      return true;
    }
    if(kind === "timeout")
      placeholder.text = "البوت اتأخر، فجاوبتك من الجهاز على طول:\n" + fallbackText();
    else if(kind === "network")
      placeholder.text = "النت مش واصل للبوت (0)، فجاوبتك من الجهاز:\n" + fallbackText();
    else if(kind === "empty")
      placeholder.text = "معرفتش أجاوب على ده، جرّب تسأل بطريقة تانية." + fallbackSuffix();
    else
      placeholder.text = geminiErrorText(status, aiLastErrorBody) + fallbackSuffix();
    return false;
  }
  attempt(null, true).then(function(result){
    if(!aiSnapshotCurrent(snap)) return;
    if(result.status === 0){ failToGroqOrLocal("network", 0); return; }
    if(result.status >= 400) aiLastErrorBody = String(result.text || "");
    if(result.status < 200 || result.status >= 300){
      aiLastErrorBody = String(result.text || "");
      failToGroqOrLocal("http", result.status); return;
    }
    if(result.streamed){
      if(String(result.text || "").trim())
        deliver(result.text, !!result.truncated);
      else failToGroqOrLocal("empty", result.status);
      return;
    }
    var data = null;
    try{ data = JSON.parse(result.text); }catch(e){ data = null; }
    var raw = extractGeminiRaw(data);
    if(raw.trim()) deliver(raw, geminiTruncated(data));
    else failToGroqOrLocal("empty", result.status);
  }).catch(function(err){
    if((err && err.aiStale) || !aiSnapshotCurrent(snap)) return;
    if(err && (err.aiTimeout || err.name === "AbortError"))
      failToGroqOrLocal("timeout", 0);
    else
      failToGroqOrLocal("network", 0);
  }).then(function(){
    /* لو الاحتياطي اشتغل هو اللي هيقفل الانشغال لما يخلص. */
    if(!handedOff && !deliveryPending) finishAiReply(placeholder, snap);
  });
}
/* Groq الأول لو هو المختار. لو فشل لأي سبب وفيه مفتاح Gemini،
   بنجرّب Gemini مرة واحدة على طول عشان البوت ميعطّلش، ولو مفيش
   بنرجع للرد المحلي الاحتياطي زي ما هو. */
function askGroq(placeholder, fallback, snap, allowProviderFallback){
  snap = snap || makeAiSnapshot();
  var fb = aiFallback(fallback);
  if(!aiSnapshotCurrent(snap)) return;
  if(!snap.groqKey){
    if(allowProviderFallback !== false && snap.geminiKey){
      askGemini(placeholder, fallback, snap, false); return;
    }
    if(window.SM_DEVICE_OFF && typeof window.SM_noReply === "function"){
      window.SM_noReply(placeholder, "no-key");
      return;
    }
    placeholder.text = "حط مفتاح Groq بتاعك من الإعدادات ⚙️ قسم «البوت الذكي» عشان أشتغل بيه." +
      fb.suffix();
    finishAiReply(placeholder, snap);
    return;
  }
  function fail(kind, status){
    /* قرار أحمد: مفيش رد من الجهاز خالص. */
    if(window.SM_DEVICE_OFF && typeof window.SM_noReply === "function"){
      window.SM_noReply(placeholder, kind, status);
      return;
    }
    var saidSomeG = !!(placeholder && placeholder.text &&
      String(placeholder.text).replace(/[\s.…]/g, "").length > 8);
    if(allowProviderFallback !== false && snap.geminiKey && !saidSomeG &&
       Date.now() < snap.deadline && aiSnapshotCurrent(snap)){
      askGemini(placeholder, fallback, snap, false);
      return;
    }
    if(kind === "timeout")
      placeholder.text = "البوت اتأخر، فجاوبتك من الجهاز على طول:\n" + fb.text();
    else if(kind === "network")
      placeholder.text = "النت مش واصل للبوت (0)، فجاوبتك من الجهاز:\n" + fb.text();
    else if(kind === "empty")
      placeholder.text = "معرفتش أجاوب على ده، جرّب تسأل بطريقة تانية." + fb.suffix();
    else {
      /* خطأ من المزوّد (حصة/مفتاح/نموذج): لازم جواب الجهاز يظهر مع سبب
         الخطأ، مش سبب الخطأ لوحده على سؤال بيانات. */
      var errLocal = "";
      try{ errLocal = String(fb.text() || ""); }catch(e){ errLocal = ""; }
      /* لو الاحتياطي رجع فاضي، بنسأل المحلي مباشرة بنفس السؤال */
      if(!errLocal || errLocal.replace(/[\s.…]/g, "").length <= 4){
        try{
          var qNow = "";
          for(var qi = chatMessages.length - 1; qi >= 0; qi--){
            var qm = chatMessages[qi];
            if(qm && qm.who === "user" && !qm.thinking){ qNow = String(qm.text || ""); break; }
          }
          if(qNow && typeof answerQuestion === "function"){
            /* السؤال المباشر للمحلي ممكن يبعت بطاقة كأثر جانبي؛ هنا عايزين
               النص بس، عشان مايبقاش فيه بطاقتين لنفس الطلب. */
            var msgLenBefore = chatMessages.length;
            var direct = String(answerQuestion(qNow) || "");
            try{
              while(chatMessages.length > msgLenBefore) chatMessages.pop();
            }catch(e){}
            var isHelp2 = typeof HELP_REPLIES !== "undefined" &&
              HELP_REPLIES.indexOf(direct.trim()) >= 0;
            if(direct && !isHelp2) errLocal = direct;
          }
        }catch(e){}
      }
      var errHead = groqErrorText(status, aiLastErrorBody);
      placeholder.text = (errLocal && errLocal.replace(/[\s.…]/g, "").length > 4)
        ? errHead + "\nفجاوبتك من الجهاز:\n" + errLocal
        : errHead + fb.suffix();
    }
    finishAiReply(placeholder, snap);
  }
  var correctiveTried = false;
  var triedWithoutReasoning = {};
  var triedModelFallback = false;
  var lastModel = "", lastThinking = true, deliveryPending = false;
  function streamPaint(piece){ paintStream(placeholder, snap, piece); }
  function deliver(raw, truncated){ deliveryPending = true;
    deliverAiReply({
      placeholder: placeholder, snap: snap, raw: raw, truncated: truncated,
      correctiveTried: correctiveTried,
      retry: function(badRaw){
        var s2 = snapWithTurns(snap, correctiveTurns(snap, badRaw));
        return aiCall(buildGroqRequest(lastThinking, s2, lastModel), null)
          .then(function(res2){
            if(res2.status < 200 || res2.status >= 300) return "";
            if(res2.streamed) return String(res2.text || "");
            var d2 = null;
            try{ d2 = JSON.parse(res2.text); }catch(e){ d2 = null; }
            return extractGroqRaw(d2);
          });
      },
      done: function(){ deliveryPending = false; }
    });
    correctiveTried = true;
  }
  function attempt(includeReasoning, modelOverride){
    if(!aiSnapshotCurrent(snap)) return Promise.reject(aiStaleError());
    if(typeof resetStream === "function") resetStream(placeholder);
    var req = buildGroqRequest(includeReasoning, snap, modelOverride);
    lastModel = req.model; lastThinking = includeReasoning;
    return aiCall(req, streamPaint).then(function(result){
      if(!aiSnapshotCurrent(snap)) throw aiStaleError();
      /* النموذج مش متاح (404)؟ نعيد مرة واحدة بس بالنموذج الاحتياطي
         (السريع يرجع لـ openai/gpt-oss-20b، والذكي يرجع للسريع)،
         ولو نجح نفتكره للوضع ده طول الجلسة زي Gemini بالظبط. */
      if(result.status === 404 && !triedModelFallback){
        var fallbackModel = (req.model === GROQ_FAST_MODEL
          ? GROQ_FAST_FALLBACK_MODEL : GROQ_FAST_MODEL);
        if(fallbackModel && fallbackModel !== req.model){
          triedModelFallback = true;
          return attempt(true, fallbackModel).then(function(retryResult){
            if(retryResult.status >= 200 && retryResult.status < 300)
              groqModelOverride = fallbackModel;
            return retryResult;
          });
        }
      }
      /* الواجهة رفضت إعداد التفكير (400، نموذج مخصص ميدعموش)؟
         نعيد مرة واحدة من غيره، ولو نجحت نفتكر الرفض طول الجلسة
         عشان منضيّعش محاولة فاشلة كل سؤال. */
      if(result.status === 400 && req.reasoning &&
         !triedWithoutReasoning[req.model]){
        triedWithoutReasoning[req.model] = true;
        return attempt(false, req.model).then(function(retryResult){
          if(retryResult.status >= 200 && retryResult.status < 300)
            groqReasoningUnsupported[req.model] = true;
          return retryResult;
        });
      }
      return result;
    });
  }
  attempt(true).then(function(result){
    if(!aiSnapshotCurrent(snap)) return;
    if(result.status === 0){ fail("network", 0); return; }
    if(result.status < 200 || result.status >= 300){ fail("http", result.status); return; }
    if(result.streamed){
      if(String(result.text || "").trim())
        deliver(result.text, !!result.truncated);
      else fail("empty", result.status);
      return;
    }
    var data = null;
    try{ data = JSON.parse(result.text); }catch(e){ data = null; }
    var raw = extractGroqRaw(data);
    if(raw.trim()) deliver(raw, groqTruncated(data));
    else fail("empty", result.status);
  }).catch(function(err){
    if((err && err.aiStale) || !aiSnapshotCurrent(snap)) return;
    if(err && (err.aiTimeout || err.name === "AbortError")) fail("timeout", 0);
    else fail("network", 0);
  });
}
var aiLastReplies = [];
var aiRepeatNudge = "";
function askAi(placeholder, fallback){
  try{ placeholder.__fallback = fallback; }catch(e){}
  var snap = makeAiSnapshot();
  if(snap.provider === "groq") askGroq(placeholder, fallback, snap, true);
  else askGemini(placeholder, fallback, snap, true);
}

/* ---------- أمر إضافة عميل + اشتراك في جملة واحدة ----------
   المستخدم بيكتب الاسم والرقم والخدمة والمبلغ والمدة في سطر واحد،
   والمفروض يطلع بطاقة واحدة كاملة بكل ده. لو حاجة ناقصة بنسأل
   عليها سؤال واحد، وبنحفظ اللي اتقال عشان الرد القصير اللي بعده
   («مده شهر»، «١٠٠»، «سوبتيفاي») يكمّل نفس الأمر بدل ما يبدأ من
   الأول. */
var aiPendingAdd = null;
/* دفعة اترصد إنها مش على اشتراك: بنسأل صاحبها على إيه، وبنفتكرها
   عشان الرد اللي بعده يكمّل نفس الدفعة بدل ما تبدأ من الأول. */
var aiPendingPay = null;
var aiPendingAccRenew = null;
/* بيع بدأ ولسه ناقص: «ضيف بيع لخالد» → سألنا الخدمة، «شاهد» → سألنا
   السعر، «٤٠٠» → البطاقة. النية بتعيش دور واحد وبتتكمل بالرد القصير. */
var aiPendingSale = null;

var AI_SERVICE_WORDS = [
  ["سبوتيفاي","سوبتيفاي","سبوتفاي","سبوتيفاى","spotify","اسبتيفاي"], "Spotify",
  ["نتفليكس","نتفلكس","netflix"], "Netflix",
  ["يوتيوب","youtube","يويتوب"], "YouTube",
  ["شاهد","shahid"], "شاهد",
  ["انغامي","أنغامي","anghami","انجوي"], "Anghami",
  ["تود","todd","tod"], "TOD",
  ["تليجرام","telegram"], "تليجرام"
];
function aiKnownServiceNames(){
  var names = [];
  try{ (state.platforms || []).forEach(function(p){ names.push(p.name); }); }catch(e){}
  for(var i = 0; i < AI_SERVICE_WORDS.length; i += 2)
    names = names.concat(AI_SERVICE_WORDS[i]);
  return names;
}
/* ---------- قاموس التعلّم ----------
   بياخد اللي أحمد بيكتبه فعلاً ويربطه بالاسم القياسي، وبيتقرأ قبل
   القوائم المدمجة عشان المرة الجاية ميسألش تاني. */
function aiLearnServices(){
  try{
    if(!state.learn) state.learn = { services:{}, customers:{}, corrections:[] };
    if(!state.learn.services) state.learn.services = {};
    return state.learn.services;
  }catch(e){ return {}; }
}
function aiLearnService(alias, canonical){
  try{
    var a = String(alias || "").trim(), c = String(canonical || "").trim();
    if(!a || !c) return;
    var n = normalizeChatText(a);
    if(!n || n === normalizeChatText(c)) return;
    if(n.length > 24) return;
    var dict = aiLearnServices();
    dict[n] = c;
    /* سقف ٤٠ أسماء، الأقدم بيتشال */
    var keys = Object.keys(dict);
    if(keys.length > 40) delete dict[keys[0]];
    if(typeof persist === "function") persist();
  }catch(e){}
}
function aiLearnCustomer(said, cust){
  try{
    if(!cust || !cust.id) return;
    var n = normalizeChatText(said || "");
    if(!n || n === normalizeChatText(cust.name)) return;
    if(!state.learn) state.learn = { services:{}, customers:{}, corrections:[] };
    if(!state.learn.customers) state.learn.customers = {};
    state.learn.customers[n] = cust.id;
    if(typeof persist === "function") persist();
  }catch(e){}
}
function aiLearnCorrection(said, meant){
  try{
    var a = String(said || "").trim(), b = String(meant || "").trim();
    if(!a || !b || a === b) return;
    if(!state.learn) state.learn = { services:{}, customers:{}, corrections:[] };
    if(!Array.isArray(state.learn.corrections)) state.learn.corrections = [];
    state.learn.corrections.push({ said:a.slice(0,80), meant:b.slice(0,80), at:new Date().toISOString() });
    if(state.learn.corrections.length > 200) state.learn.corrections = state.learn.corrections.slice(-200);
    if(typeof persist === "function") persist();
  }catch(e){}
}
/* السطر اللي بيتحط في البرومبت: مختصر ومحدود */
function aiLearnPrompt(){
  try{
    var bits = [];
    var dict = aiLearnServices();
    var keys = Object.keys(dict).slice(-40);
    if(keys.length)
      bits.push("أسماء الخدمات عند أحمد: " + keys.map(function(k){ return k + " = " + dict[k]; }).join("، "));
    var custs = (state.customers || []).slice(0, 30).map(function(c){ return c.name; });
    if(custs.length) bits.push("أسماء العملاء: " + custs.join("، "));
    var nick = Object.keys(state.learn && state.learn.customers ? state.learn.customers : {}).slice(-20);
    if(nick.length){
      var pairs = [];
      nick.forEach(function(k){
        var c = findCustomer(state.learn.customers[k]);
        if(c) pairs.push(k + " = " + c.name);
      });
      if(pairs.length) bits.push("أسماء العملاء زي ما أحمد بيكتبها: " + pairs.join("، "));
    }
    return bits.length ? "\n" + bits.join("\n") + "\n" : "";
  }catch(e){ return ""; }
}
function aiMatchService(q){
  /* قاموس أحمد الأول: اللي اتعلّم قبل كده بيكسب */
  try{
    var dict = aiLearnServices();
    var dkeys = Object.keys(dict).sort(function(a, b){ return b.length - a.length; });
    for(var di = 0; di < dkeys.length; di++){
      if(dkeys[di] && q.indexOf(dkeys[di]) >= 0) return dict[dkeys[di]];
    }
  }catch(e){}
  var names = aiKnownServiceNames();
  for(var i = 0; i < names.length; i++){
    var n = normalizeChatText(names[i]);
    if(n && q.indexOf(n) >= 0){
      /* بنرجّع الاسم المعروف من المنصات لو موجود، وإلا الاسم القياسي */
      try{
        var hit = (state.platforms || []).filter(function(p){
          return normalizeChatText(p.name) === n;
        })[0];
        if(hit) return hit.name;
      }catch(e){}
      for(var j = 0; j < AI_SERVICE_WORDS.length; j += 2){
        if(AI_SERVICE_WORDS[j].indexOf(n) >= 0) return AI_SERVICE_WORDS[j + 1];
      }
      return names[i];
    }
  }
  return "";
}
var AI_NUM_WORDS = [
  ["مية الف|ميه الف|مائة الف|ميت الف", "100000"],
  ["ميتين|مئتين", "200"], ["تلتمية|تلتميه|تلاتمية|تلاتميه", "300"],
  /* بعد التنظيف بتبقى التاء مربوطة هاء: خمسمايه، سبعمايه… */
  ["اربعمية|أربعمية|اربعميه|أربعميه|اربعمايه|أربعمايه", "400"],
  ["خمسمية|خمسميه|خمسماية|خمسمايه", "500"],
  ["ستمية|ستميه|ستماية|ستمايه|تلاتمية|تلاتميه|تلاتمايه", "600"],
  ["سبعمية|سبعميه|سبعماية|سبعمايه", "700"],
  ["تمنمية|تمنميه|تمنماية|تمنمايه", "800"],
  ["تسعمية|تسعميه|تسعماية|تسعمايه", "900"],
  ["مية|ميه|مائة|مئه", "100"], ["الفين|ألفين", "2000"], ["الف|ألف", "1000"],
  ["مية جنيه|ميه جنيه", "100"]
];
function aiWordNumbers(q){
  var out = q;
  AI_NUM_WORDS.forEach(function(pair){
    var re = new RegExp("(^|\\s)(" + pair[0] + ")(?=\\s|$)", "g");
    out = out.replace(re, function(m, pre){ return pre + pair[1]; });
  });
  return out;
}
function aiAddFields(text){
  var q = aiWordNumbers(normalizeChatText(text));
  var f = {};
  /* المدد بصيغة المثنى: شهرين، سنتين، وشهرين ونص */
  if(/(^|\s)شهرين(?=\s|$)/.test(q)) f.months = 2;
  if(/(^|\s)سنتين(?=\s|$)/.test(q)) f.months = 24;
  if(/ونص/.test(q) && f.months){ f.days = Math.round(f.months * 30) + 15; delete f.months; }
  var phone = q.match(/01\d{9}/);
  if(phone) f.phone = phone[0];
  /* الأرقام: اللي جنبه كلمة مدة هو مدة، واللي جنبه اسم خدمة هو سعر.
     رقم قبل «شهر/سنة» بالمفرد ولو كبير (١٠٠) يبقى سعر والمدة شهر واحد،
     لأن حد مبيقولش ١٠٠ شهر. لو فيه أكتر من رقم يصلح سعر بنسأل. */
  var scan = q.replace(/01\d{9}/g, " ");
  /* «دفعت 300» مبلغ مدفوع مش سعر، فبيتشال من مرشحي السعر */
  var paidHit = scan.match(/(?:دفعت|دفع|مدفوع|سدد|سددت)\s*(\d{1,6})(?!\d)/);
  if(paidHit){
    f.paid = parseInt(paidHit[1], 10);
    scan = scan.replace(paidHit[0], " ");
  }
  var explicit = scan.match(/(?:مبلغ|بمبلغ|بسعر|ب)\s*(\d{1,6})(?!\d)/);
  var nums = [], re = /(\d{1,6})\s*([^\s\d]*)/g, mm;
  while((mm = re.exec(scan)) !== null){
    nums.push({ n:parseInt(mm[1], 10), unit:normalizeChatText(mm[2] || "") });
  }
  var plural = /^(شهور|أشهر|اشهر|سنين|ايام|أيام|اسابيع|أسابيع)$/;
  var singular = /^(شهر|سنه|سنة|عام|يوم|اسبوع|أسبوع)$/;
  var priceCands = [], durSet = false;
  nums.forEach(function(x){
    if(plural.test(x.unit)){
      if(/^(سنين)$/.test(x.unit)) f.months = x.n * 12;
      else if(/^(ايام|أيام)$/.test(x.unit)) f.days = x.n;
      else f.months = x.n;
      durSet = true;
    } else if(singular.test(x.unit)){
      if(x.n >= 30){ priceCands.push(x.n); f.months = f.months || 1; }
      else if(/^(سنه|سنة|عام)$/.test(x.unit)) f.months = x.n * 12;
      else f.months = x.n;
      durSet = true;
    } else priceCands.push(x.n);
  });
  if(explicit) f.amount = parseInt(explicit[1], 10);
  else if(priceCands.length === 1) f.amount = priceCands[0];
  else if(priceCands.length > 1) f.amountConflict = true;
  /* «دفع 35» من غير سعر صريح: المدفوع هو السعر، مش نسأل على حاجة قالها */
  if(f.amount == null && !f.amountConflict && f.paid != null) f.amount = f.paid;
  /* «اشتراك» مش اسم عميل */

  if(!f.months && !f.days && /(?:^|\s)(?:سنه|سنة|سنين|عام)(?=\s|$)/.test(q))
    f.months = 12;
  if(!f.months && !f.days && /(?:^|\s)(?:شهر|شهور|أشهر|اشهر)(?=\s|$)/.test(q))
    f.months = 1;
  if(!f.months && !f.days && /من النهارده لشهر|لمدة شهر|مده شهر|مدة شهر/.test(q))
    f.months = 1;
  var svc = aiMatchService(q);
  /* خدمة مش معروفة في جملة فيها «اشتراك»: اللي بين «اشتراك» و«لـ<الاسم>»
     هو اسم الخدمة زي ما كتبه، والاسم اللي بعده هو العميل. */
  if(!svc){
    var um = q.match(/(?:اشتراك|اشتراك\s+جديد)\s+(.+?)\s+ل(.+)$/);
    if(um){
      var guessed = String(um[1] || "").trim();
      if(guessed && guessed.length <= 24 && !/^(جديد|تاني|كمان)$/.test(guessed)){
        svc = guessed;
        f.name = String(um[2] || "").trim() || f.name;
        aiLearnService(guessed, guessed);
      }
    }
  }
  if(svc){
    f.service = svc;
    /* تعلّم: أي كلمة كتبها أحمد وطلعت الخدمة دي بتتسجل باسمها القياسي */
    try{
      q.split(/\s+/).forEach(function(w){
        if(!w || w.length > 24) return;
        var canon = aiMatchService(w);
        if(canon && canon === svc) aiLearnService(w, svc);
      });
    }catch(e){}
  }
  /* الاسم: التوكنز اللي فاضلة بعد شيل الأفعال والحشو والأرقام.
     مفيش \b هنا لأنها مش شغالة مع العربي. */
  var STOP = {};
  ["ضيف", "ضيفلي", "أضف", "اضف", "سجل", "اعمل", "اعملي", "عايز", "محتاج", "ممكن", "العميل", "عميل", "جديد", "دا", "ده", "دي", "عندك", "معاك", "اسمه", "لي", "لو", "سمحت", "من", "فضلك", "مده", "مدة", "و", "في", "على", "ب", "بـ", "بكام", "سعر", "مبلغ", "بمبلغ", "بسعر", "شهر", "شهور", "أشهر", "اشهر", "سنه", "سنة", "سنين", "عام", "يوم", "ايام", "أيام", "النهارده", "النهاردة", "لشهر", "لمدة", "لمده", "دلوقتي", "كمان", "علي", "اشتراك", "الاشتراك", "جنيه", "جنية", "ج", "م", "للعميل", "لعميل", "ونص", "بس", "انا", "أنا", "عايز", "عاوز", "حطه", "أحطه", "احطه", "على", "الحساب", "الرئيسي", "وكمان", "اكتبله", "بيدفع", "متأخر", "ملاحظة", "انه", "إنه", "عايزه", "دلوقت", "اضيف", "أضيف", "تضيف", "بتاع", "خلص",
    "جددلي", "القايمه", "القائمة", "غير", "رقم", "العميل", "شهرين", "سنتين", "تلاته", "اربعه", "خمسه"].forEach(function(w){
    STOP[normalizeChatText(w)] = 1;
  });
  aiKnownServiceNames().forEach(function(n){
    var nn = normalizeChatText(n);
    if(nn) nn.split(" ").forEach(function(w){ STOP[w] = 1; });
  });
  /* الاسم بعد «اسمه» بياخد لحد أول علامة تانية (رقم، منصة، اشتراك، دفع...) */
  var spanName = "";
  var spanMatch = q.match(/اسمه\s+([^0-9]{2,70})/) ||
    q.match(/(?:العميل|عميل|الزبون|زبون)\s+(?:الجديد\s+)?([^0-9]{2,70})/);
  if(spanMatch){
    var span = spanMatch[1].split(/\s+/);
    var cutWords = {};
    ["الرقم","رقم","موبايل","تليفون","واتساب","الواتساب","منصه","منصة","باقة","باقه","اشتراك","الاشتراك",
     "دفع","دفعت","مدفعش","بس","لمده","لمدة","شهر","شهور","سنه","سنة","عايز","عاوز","باقي","والباقي",
     "هيجدد","بكره","بكرة","اخوه","اخته","خلاص","رقمه","رقمها","تليفونه","تليفونها",
     "موبايله","واتسابه","عنوانه","وعنوانه"].forEach(function(w){ cutWords[normalizeChatText(w)] = 1; });
    var keep = [];
    for(var si = 0; si < span.length; si++){
      var w2 = normalizeChatText(span[si]);
      var w2b = w2.replace(/^و(?=.{2,})/, "");
      if(!w2 || cutWords[w2] || cutWords[w2b] || STOP[w2] || STOP[w2b]) break;
      keep.push(w2);
      if(keep.length >= 5) break;
    }
    if(keep.length) spanName = keep.join(" ");
  }
  var words = q.split(/\s+/), nameWords = [];
  words.forEach(function(w){
    if(!w || STOP[w]) return;
    if(/^\d+$/.test(w)) return;
    if(/^01\d{9}$/.test(w)) return;
    /* «لخالد» = خالد: اللام بتاعة الجر مش جزء من الاسم */
    if(/^ل./.test(w) && aiCustomerByName(w.slice(1))) w = w.slice(1);
    nameWords.push(w);
  });
  if(spanName) f.name = spanName;
  else if(nameWords.length >= 1 && nameWords.length <= 5)
    f.name = nameWords.join(" ");
  /* «أشتركه»/«سجله» بعد ما ضفنا عميل: الضمير بيرجع لآخر عميل اتضاف،
     مش عميل جديد اسمه «اشتركه». */
  if(f.name && /^(اشتركه|اشتركها|اشتركهم|اسجله|سجله|جددله|جددلها|ضيفه)$/.test(normalizeChatText(String(f.name).trim()))){
    var lastAddedName = "";
    for(var la = chatMessages.length - 1; la >= 0; la--){
      var lam = chatMessages[la];
      if(lam && lam.action && lam.actionState === "done" && lam.rawAction &&
         lam.rawAction.type === "add_customer" && lam.rawAction.name){
        lastAddedName = lam.rawAction.name; break;
      }
    }
    f.name = lastAddedName || "";
  }
  /* لو الخدمة اتخمّنت من الجملة، الاسم هو اللي بعد «لـ» مش اللي قبله */
  if(typeof um !== "undefined" && um && um[2]) f.name = String(um[2]).trim() || f.name;
  /* آخر حماية: كلام سؤال مش اسم عميل */
  if(f.name){
    var nameWords2 = String(f.name).split(/\s+/).filter(Boolean);
    var badWords = {};
    AI_NOT_A_NAME.forEach(function(w){ badWords[normalizeChatText(w)] = 1; });
    var goodWords = nameWords2.filter(function(w){ return !badWords[normalizeChatText(w)]; });
    if(!goodWords.length) f.name = "";
    else f.name = goodWords.join(" ");
  }
  return f;
}
function numAct(v){ return v == null || isNaN(Number(v)) ? 0 : Number(v); }
function aiAddLooksLikeFill(q){
  return q.split(" ").length <= 6 && /\d|شهر|شهور|سنه|سنة|يوم/.test(q) ||
    !!aiMatchService(q) || /^(اه|ايوه|أيوه|تمام|ماشي)/.test(q) ||
    /^(اسمه|اسمها|اسمي|اسمى|رقمه|رقمها|الرقم|موبايله|تليفونه|ب|بـ|سعره|سعرها|دفع|دفعت|دفعتها|شهر|شهرين|سنه|سنة|سنتين)(\s|$)/.test(q);
}
function aiAddMissing(f){
  if(f.amountConflict) return "amountConflict";
  if(!f.name) return "name";
  if(!f.service) return "service";
  if(!f.amount) return "amount";
  if(!f.months && !f.days) return "duration";
  return "";
}
function aiAddQuestion(kind, f){
  if(kind === "name") return "اسم العميل إيه؟";
  if(kind === "service") return "الاشتراك في إيه؟";
  if(kind === "amount") return "سعر الاشتراك كله كام؟";
  if(kind === "amountConflict") return "فيه أكتر من رقم، السعر كام بالظبط؟";
  return "المدة قد إيه؟ شهر ولا كام؟";
}
function aiEmitAddCard(f){
  var exists = false, sameNameDifferentPhone = false;
  try{
    (state.customers || []).forEach(function(c){
      if(normalizeChatText(c.name) !== normalizeChatText(f.name)) return;
      var cp = String(c.phone || "").replace(/\D/g, ""), fp = String(f.phone || "").replace(/\D/g, "");
      if(fp && cp && cp !== fp) sameNameDifferentPhone = true;
      else exists = true;
    });
  }catch(e){}
  if(sameNameDifferentPhone) exists = false;
  f.force = f.force || sameNameDifferentPhone;
  var act = { type:"add_subscription", customer:f.name,
    customerPhone:f.phone || "", isNewCustomer:!exists,
    platform:f.service, price:f.amount };
  if(f.force) act.force = true;
  if(f.paid != null) act.paidAmount = f.paid;
  if(f.months) act.months = f.months;
  else act.days = f.days;
  var msg = { who:"bot", text:"" };
  chatMessages.push(msg);
  processBotReply(msg, "[[ACTION]]" + JSON.stringify(act) + "[[/ACTION]]");
  renderChatMessages();
}
/* بترجع true لو الرسالة اتعاملت هنا. */

/* ---------- أوامر محلية: عميل، تعديل، تجديد، إلغاء ----------
   دي أوامر واضحة مش محتاجة موديل: بنجهّز البطاقة على طول بنفس
   مسار البطاقات، فالسلوك واحد سواء فيه مفتاح ولا لأ. */
function aiKnownCustomerIn(q){
  var hit = null;
  try{
    (state.customers || []).forEach(function(c){
      var n = normalizeChatText(c.name);
      if(n && q.indexOf(n) >= 0 && (!hit || n.length > hit.n.length))
        hit = { customer:c, n:n };
    });
  }catch(e){}
  return hit ? hit.customer : null;
}
function aiDurationMonths(q){
  if(/(^|\s)سنتين(\s|$)/.test(q)) return 24;
  if(/(^|\s)سنه(\s|$)|\sسنة(\s|$)/.test(q)) return 12;
  if(/(^|\s)شهرين(\s|$)/.test(q)) return 2;
  var m = q.match(/(\d+)\s*(شهر|شهور|أشهر|اشهر)/);
  if(m) return parseInt(m[1], 10);
  if(/(^|\s)شهر(\s|$)/.test(q)) return 1;
  return null;
}
/* عميل بالاسم بالظبط زي ما هو مسجل. */
function aiCustomerByName(name){
  var n = normalizeChatText(name || "");
  if(!n) return null;
  try{
    return (state.customers || []).filter(function(c){
      return normalizeChatText(c.name) === n;
    })[0] || null;
  }catch(e){ return null; }
}
/* مبيعات العميل اللي عليها باقي. */
function aiOpenSalesFor(cust){
  try{
    return (state.sales || []).filter(function(x){
      if(Number(x.amount || 0) - Number(x.paid || 0) <= 0) return false;
      return normalizeChatText(x.customerName || "") === normalizeChatText(cust.name);
    });
  }catch(e){ return []; }
}
/* اسم العميل من جملة فيها فعل دفع أو تجديد: بنشيل الأفعال والكلام
   الزايد من اللي aiAddFields طلعه. بترجع "" لو اللي فاضل مش اسم. */
/* كلمات سؤال أو كلام عام مينفعش تبقى اسم عميل: «إزاي أضيف عميل»
   كانت بتعمل عميل اسمه «ازاي». */
var AI_NOT_A_NAME = ["ازاي","إزاي","كيف","فين","امتى","امتي","ليه","كام","مين",
  "ايه","إيه","عايز","عاوز","محتاج","ممكن","لو","سمحت","معلش","سجل","ضيف","اضف","أضف",
  "عميل","جديد","جديده","بس","كده","دلوقتي","النهارده","النهاردة","حاجة","حاجه"];
function aiNameFromText(q, noiseList){
  var f = aiAddFields(q);
  if(!f.name) return "";
  var noise = {};
  (noiseList || []).forEach(function(w){ noise[normalizeChatText(w)] = 1; });
  var blocked = {};
  AI_NOT_A_NAME.forEach(function(w){ blocked[normalizeChatText(w)] = 1; });
  var out = f.name.split(/\s+/).filter(function(w){
    var n = normalizeChatText(w);
    return w && !noise[n] && !blocked[n];
  });
  if(!out.length || out.length > 3) return "";
  return out.join(" ");
}
/* آخر بطاقة ظهرت في المحادثة (بتفيد إن الرد الجاي يكمّل عليها). */
function aiLastActionCard(){
  for(var i = chatMessages.length - 1; i >= 0; i--){
    var m = chatMessages[i];
    if(m && m.action) return m;
  }
  return null;
}
function aiEmitAction(act){
  var msg = { who:"bot", text:"" };
  chatMessages.push(msg);
  processBotReply(msg, "[[ACTION]]" + JSON.stringify(act) + "[[/ACTION]]");
  renderChatMessages();
}
/* الرد القصير على سؤال: بنشيل آخر رقم من كلامه القديم ونحط الجديد،
   أو بنضيف الرد على نفس الجملة لو مفيش رقم. */
function aiMergeAskAnswer(prev, answer){
  prev = String(prev || "").trim();
  answer = String(answer || "").trim();
  if(!prev || !answer) return prev || answer;
  var aNum = answer.match(/(\d{2,6})/);
  if(aNum){
    var hadNum = /\d{2,6}/.test(prev);
    if(hadNum) return prev.replace(/(\d{2,6})(?![\s\S]*\d{2,6})/, aNum[1]);
    return prev + " " + aNum[1];
  }
  return prev + " " + answer;
}
function aiTryLocalAction(text){
  var q = aiWordNumbers(normalizeChatText(text));
  if(!q) return false;
  /* «إزاي أضيف بيع» سؤال شرح مش أمر: نسيبه لمسار الإجابة */
  if(/^(و\s*)?(ازاي|إزاي|كيف|اعمل ايه عشان|اعمل ايه علشان)\s/.test(q)) return false;
  /* «وكام اشتراك في نتفليكس؟» سؤال عدد، مش بداية إضافة اشتراك */
  if(/(^|\s)(وكام|كام|قد ايه|قدايه|اد ايه)(\s|$)/.test(q) &&
     /(اشتراك|اشتراكات)/.test(q) &&
     !/(\d)/.test(q) && !/(شهر|شهور|يوم|ايام|سنه)/.test(q) &&
     !/(^|\s)(ضيف|اضف|أضف|سجل|جدد)(\s|$)/.test(q)) return false;
  /* رد على «أمده لحد إمتى؟»: تاريخ جديد للحساب الرئيسي */
  if(aiPendingAccRenew && !/\d{2,6}\s*(جنيه|جنية)/.test(q) && !/(بيع|مصروف|دفع|دفعت)/.test(q)){
    var accRenewDay = null;
    try{ accRenewDay = parseChatDate(q); }catch(e){ accRenewDay = null; }
    if(accRenewDay && accRenewDay.from && !accRenewDay.invalid){
      var accRenewTarget = aiPendingAccRenew;
      aiPendingAccRenew = null;
      aiEmitAction({ type:"edit_account", account:accRenewTarget.name, end:accRenewDay.from });
      return true;
    }
  }
  /* «ضيف حساب نتفليكس بيتجدد بـ ١٠٠ لمدة شهر»: حساب رئيسي، مش اشتراك
     لعميل اسمه «حساب». */
  var accAddQ = q.match(/^(?:ضيف|ضيفلي|اضف|أضف|اعمل|سجل)\s+(?:لي\s+)?(?:حساب|اكونت|أكونت)(?:\s+رئيسي)?(?:\s+(.+))?$/);
  if(accAddQ){
    var accRest = String(accAddQ[1] || "").trim();
    var accPlatGuess = accRest ? aiMatchService(accRest) : null;
    var accCostM = accRest.match(/(?:بيتجدد|تجديد|بـ|ب)\s*(\d{2,6})/);
    var accCost = accCostM ? parseInt(accCostM[1], 10) : null;
    var accDurM = accRest.match(/(\d+)\s*(?:شهر|شهور|أشهر|اشهر)/);
    var accMonths = accDurM ? parseInt(accDurM[1], 10) : null;
    if(!accMonths){
      if(/شهرين/.test(accRest)) accMonths = 2;
      else if(/(^|\s)(شهر|لمدة شهر)(\s|$)/.test(accRest)) accMonths = 1;
    }
    if(!accPlatGuess){
      chatMessages.push({ who:"bot", text:"الحساب الرئيسي على أنهي منصة؟" });
      renderChatMessages();
      return true;
    }
    if(!accCost && accCost !== 0){
      chatMessages.push({ who:"bot", text:"تجديد حساب " + accPlatGuess + " بكام؟" });
      renderChatMessages();
      return true;
    }
    if(!accMonths){
      chatMessages.push({ who:"bot", text:"الحساب بيتجدد كل قد إيه؟ شهر ولا كام؟" });
      renderChatMessages();
      return true;
    }
    aiEmitAction({ type:"add_account", platform:accPlatGuess,
      name:accPlatGuess + " رئيسي", end:addMonths(todayStr(), accMonths),
      seats:5, renewalCost:accCost });
    return true;
  }
  /* كلام أدب قبل الأمر: «لو سمحت عايز أسجل مصروف» = «عايز أسجل مصروف» */
  var politeQ = q.replace(/^(لو سمحت|ممكن|معلش|من فضلك|بعد اذنك|بعد إذنك|لو تكرمت)\s+/, "");
  if(politeQ && politeQ !== q && (aiTryLocalAction(politeQ) || aiCompoundAddRun(politeQ))) return true;
  /* «لا مش بقالة سجل ٣٠٠ مواصلات»: الأمر اللي بعد النفي هو المطلوب */
  var negCmdIdx = q.search(/(^|\s)(سجل|ضيف|اضف|أضف|امسح|احذف|عدل|خد|بعت|بيع)(\s|$)/);
  if(negCmdIdx > 0 && /(^|\s)(لا|لأ)\s+مش(\s|$)/.test(q.slice(0, negCmdIdx))){
    var negTail = q.slice(negCmdIdx).trim();
    if(/\d/.test(negTail) && (aiTryLocalAction(negTail) || aiCompoundAddRun(negTail))) return true;
  }
  /* «... لا خلاص ...»: آخر نية في الرسالة هي اللي تتنفذ */
  var selfFix = q.split(/(?:لا خلاص|لأ خلاص|لا بلاش|بلاش خلاص|لا كده)/);
  if(selfFix.length > 1){
    var lastClause = (selfFix[selfFix.length - 1] || "").trim();
    if(lastClause && lastClause !== q){
      if(aiTryLocalAction(lastClause) || aiCompoundAddRun(lastClause)) return true;
    }
  }
  /* بيع لسه ناقص: الرد القصير بيكمّله (خدمة/سعر/عميل) */
  if(aiPendingSale){
    var isQuestionNow = /(^|\s)(وكام|ومين|وايه|وإيه|كام|مين|ايه|إيه|فين|امتى|امتي|ليه|ازاي|ازاى|قد ايه|قدايه)(\s|$)/.test(q);
    var isFullCmd = /^(ضيف|اضف|أضف|سجل|احذف|امسح|عدل|غير)\s/.test(q) ||
      /(^|\s)(خد|خدت|دفع|دفعت|سدد|استلمت|سجل|ضيف|احذف|امسح|عدل|غير|بيع|بعت|اشتري|اشترى)(\s|$)/.test(q) ||
      q.split(" ").length > 4;
    if(isQuestionNow || isFullCmd || /[؟?]/.test(q)){
      aiPendingSale = null;
    } else {
      var ps = aiPendingSale;
      var psSvc = aiMatchService(q);
      var psAmt = q.match(/(\d{2,6})/);
      var psCust = customersInQuestion(q)[0];
      if(psSvc) ps.service = psSvc + " شهري";
      if(psAmt) ps.amount = parseInt(psAmt[1], 10);
      if(psCust) ps.customerName = psCust.name;
      if(ps.service && ps.amount){
        aiPendingSale = null;
        var psAct = { type:"add_sale", service:ps.service, amount:ps.amount };
        if(ps.customerName) psAct.customer = ps.customerName;
        aiEmitAction(psAct);
        return true;
      }
      /* نسخة جديدة عشان محدش يمسحها كأنها النية القديمة */
      aiPendingSale = { service:ps.service, amount:ps.amount, customerName:ps.customerName };
      chatMessages.push({ who:"bot", text: !ps.service ? "البيع في إيه؟ الخدمة إيه؟" : "بكام البيع؟" });
      renderChatMessages();
      return true;
    }
  }
  /* «تمام نفّذ البطاقة»: تأكيد البطاقة اللي على الشاشة بالكلام */
  if(/^(تمام|طيب|ماشي|ايوه|أيوه|اكيد|أكيد)?\s*(نفذ|نفّذ|وافق|أكد|اكد)\s*(البطاقة|البطاقه|الامر|الأمر|الطلب|كده|دلوقتي)?$/.test(q)){
    var pendCard = null;
    for(var pci = chatMessages.length - 1; pci >= 0; pci--){
      var pcm = chatMessages[pci];
      if(pcm && pcm.action && pcm.actionState === "pending"){ pendCard = pcm; break; }
    }
    if(pendCard){ confirmChatAction(pendCard.actionId); return true; }
  }
  /* «امسح اشتراك محمود»: بطاقة حذف اشتراك بتأكيد (مش رسالة مفتاح) */
  var delSubQ = q.match(/^(?:امسح|احذف|أحذف|شيل)\s+(?:اشتراك|الاشتراك)\s+(.+)$/);
  if(delSubQ){
    var dsCust = customersInQuestion(delSubQ[1])[0];
    var dsPlat = aiMatchService(delSubQ[1]);
    if(dsCust){
      var dsAct = { type:"delete_subscription", customer:dsCust.name };
      if(dsPlat) dsAct.platform = dsPlat;
      aiEmitAction(dsAct);
      return true;
    }
  }
  /* «احذف آخر بيع»: آخر سطر في السجل، مش سؤال عن أنهي واحد */
  if(/^(?:احذف|امسح|أحذف|شيل)\s+(?:اخر|آخر)\s+(?:بيع|عمليه|عملية)\s*$/.test(q)){
    aiEmitAction({ type:"delete_sale", latest:true });
    return true;
  }
  /* «امسح بيع سارة»: حذف بيع عميل معروف من غير ما نحتاج البوت الذكي */
  var delSaleQ = q.match(/^(?:احذف|امسح|أحذف|شيل)\s+(?:بيع|عمليه|عملية)\s+(.+)$/);
  if(delSaleQ){
    var dsaleWho = delSaleQ[1].trim();
    var dsaleCust = aiKnownCustomerIn(dsaleWho) || customersInQuestion(dsaleWho)[0];
    if(dsaleCust){
      var dsaleAct = { type:"delete_sale", customer:dsaleCust.name };
      var dsaleSvc = aiMatchService(dsaleWho);
      if(dsaleSvc) dsaleAct.service = dsaleSvc;
      aiEmitAction(dsaleAct);
      return true;
    }
  }
  /* «عدل بيع خالد لـ ٩٠٠»: تعديل مبلغ بيع مسجل */
  var editSaleQ = q.match(/^(?:عدل|غير|عدّل)\s+(?:مبلغ\s+)?بيع\s+(.+?)\s*(?:ل|ب)?\s*(\d{2,6})\s*$/);
  if(editSaleQ){
    var esWho = editSaleQ[1].trim();
    var esCust = aiKnownCustomerIn(esWho) || customersInQuestion(esWho)[0];
    if(esCust){
      aiEmitAction({ type:"edit_sale", customer:esCust.name, amount:parseInt(editSaleQ[2], 10) });
      return true;
    }
  }
  /* «عدل مصروف الإعلانات لـ ٣٠٠»: تعديل مبلغ مصروف */
  var editExpQ = q.match(/^(?:عدل|غير|عدّل)\s+(?:مصروف|مصاريف|مصروفات)\s+(.+?)\s*(?:ل|ب)?\s*(\d{2,6})\s*$/);
  if(editExpQ){
    aiEmitAction({ type:"edit_expense", title:editExpQ[1].trim(), amount:parseInt(editExpQ[2], 10) });
    return true;
  }
  /* «عدل سعر اشتراك محمود لـ ٥٠٠»: تعديل سعر بس، من غير مدة */
  var editPrice = q.match(/^عدل\s+(?:سعر\s+)?(?:اشتراك|الاشتراك)?\s*(.+?)\s*(?:ل|ب)?\s*(\d{2,6})\s*$/);
  if(editPrice && /(سعر|الاشتراك|اشتراك)/.test(q)){
    var epCust = aiKnownCustomerIn(editPrice[1]) || customersInQuestion(editPrice[1])[0];
    if(epCust){
      aiEmitAction({ type:"edit_subscription", customer:epCust.name, price:parseInt(editPrice[2], 10) });
      return true;
    }
  }
  /* «امسح مصروف إعلانات»: بطاقة حذف مصروف بتأكيد */
  var delExpQ = q.match(/^(?:امسح|احذف|أحذف|شيل|الغي|ألغي|الغى|ألغى)\s+(?:مصروف|مصاريف|مصروفات)\s+(.+)$/);
  if(delExpQ){
    var expName = delExpQ[1].replace(/^(اللي|بتاع|اسمه)\s+/, "").trim();
    if(expName){
      aiEmitAction({ type:"delete_expense", title:expName });
      return true;
    }
  }
  /* «امسح خالد» / «احذف خالد»: بطاقة حذف عميل بتأكيد، مش كارت بياناته */
  var delMatch = q.match(/^(?:امسح|احذف|أحذف|شيل)\s+(.+)$/);
  if(delMatch){
    var delQ = delMatch[1].replace(/^(العميل|عميل)\s+/, "").trim();
    if(delQ && !/بيع|مصروف|اشتراك|دفعه|دفعة/.test(delQ)){
      var delCust = customersInQuestion(delQ)[0] ||
        state.customers.filter(function(c){ return normalizeChatText(c.name) === delQ; })[0];
      if(delCust){
        aiEmitAction({ type:"delete_customer", customer:delCust.name });
        return true;
      }
    }
  }
  /* تصحيح بطاقة اتلغت لعميل تاني: «لا استنى، خليها لسارة» */
  var corrCust = q.match(/^(?:لا|لأ)?\s*(?:استني|استنى|استنه)?\s*(?:خليها|خليه|خليهم)\s+ل(?:لعميل\s+)?(\S+)$/);
  if(corrCust){
    var ccList = customersInQuestion(corrCust[1]);
    var lastC = null;
    for(var lc = chatMessages.length - 1; lc >= 0; lc--){
      var lcm = chatMessages[lc];
      if(lcm && lcm.action && lcm.actionState === "cancelled" && lcm.rawAction){ lastC = lcm; break; }
    }
    if(ccList.length === 1 && lastC){
      var moved = JSON.parse(JSON.stringify(lastC.rawAction));
      moved.customer = ccList[0].name;
      if(moved.createCustomer) delete moved.createCustomer;
      var mm3 = { who:"bot", text:"" };
      chatMessages.push(mm3);
      processBotReply(mm3, "[[ACTION]]" + JSON.stringify(moved) + "[[/ACTION]]");
      renderChatMessages();
      return true;
    }
  }
  /* تصحيح بطاقة اتلغت: «لا خليها ٤٥٠» يرجّع نفس البطاقة بالمبلغ الجديد */
  var corr = q.match(/^(?:لا|لأ|لاء)?\s*(?:خليها|خليه|خليهم|خلي|خليها)\s*(\d{2,6})$/);
  if(corr){
    var lastCancelled = null;
    for(var li = chatMessages.length - 1; li >= 0; li--){
      var lm = chatMessages[li];
      if(lm && lm.action && lm.actionState === "cancelled" && lm.rawAction){ lastCancelled = lm; break; }
    }
    if(lastCancelled){
      var fixed = JSON.parse(JSON.stringify(lastCancelled.rawAction));
      var nv = parseInt(corr[1], 10);
      if(fixed.amount != null) fixed.amount = nv;
      else if(fixed.price != null) fixed.price = nv;
      else fixed.amount = nv;
      if(fixed.paidAmount != null && num(fixed.paidAmount) > nv) fixed.paidAmount = nv;
      var cm2 = { who:"bot", text:"" };
      chatMessages.push(cm2);
      processBotReply(cm2, "[[ACTION]]" + JSON.stringify(fixed) + "[[/ACTION]]");
      renderChatMessages();
      return true;
    }
  }
  /* «لا خليها ٦٠٠» بعد بيع/مصروف اتأكد: نعدّل آخر حركة بدل ما نجهل الكلام */
  if(corr){
    var lastDone = null;
    for(var ld = chatMessages.length - 1; ld >= 0; ld--){
      var dm = chatMessages[ld];
      if(dm && dm.action && dm.actionState === "done" && dm.rawAction &&
         (dm.rawAction.type === "add_sale" || dm.rawAction.type === "add_expense")){ lastDone = dm; break; }
    }
    if(lastDone){
      var nv2 = parseInt(corr[1], 10);
      var ra2 = lastDone.rawAction;
      var editAct = (ra2.type === "add_sale")
        ? { type:"edit_sale", customer:ra2.customer || "", service:ra2.service || "", amount:nv2 }
        : { type:"edit_expense", title:ra2.title || "", amount:nv2 };
      var em2 = { who:"bot", text:"" };
      chatMessages.push(em2);
      processBotReply(em2, "[[ACTION]]" + JSON.stringify(editAct) + "[[/ACTION]]");
      renderChatMessages();
      return true;
    }
  }
  /* «طب سجلها دلوقتي» بعد ما بطاقة اتلغت: نرجّع نفس البطاقة للتأكيد */
  if(/^(طب\s+)?(سجلها|سجلها دلوقتي|نفذها|نفّذها|اعملها|رجعها|رجّعها|ارجعها|هاتها)(\s|$)/.test(q) ||
     /^(تمام|طيب|ماشي|ايوه|أيوه)?\s*(سجل|سجّل|نفذ|نفّذ)\s+(الدفعة|الدفعه|البطاقة|البطاقه|الأمر|الامر)(\s|$)/.test(q)){
    var cn = null;
    for(var ci = chatMessages.length - 1; ci >= 0; ci--){
      var cm = chatMessages[ci];
      if(cm && cm.action && cm.actionState === "cancelled" && cm.rawAction){ cn = cm; break; }
    }
    if(cn){
      var pm = { who:"bot", text:"" };
      chatMessages.push(pm);
      processBotReply(pm, "[[ACTION]]" + JSON.stringify(cn.rawAction) + "[[/ACTION]]");
      renderChatMessages();
      return true;
    }
  }
  /* «لو» سؤال افتراضي، و«كام/مين/ايه» أسئلة: مكانها الإجابة مش الأمر */
  if(/^(لو|اذا|إذا)(\s|$)/.test(q)) return false;
  if(/(^|\s)(كام|مين|ايه|إيه|فين|امتى|امتي|ليه|ازاي|ازاى)(\s|$)/.test(q)) return false;
  /* دفعة معلّقة: الرد اللي بعده بيحدد الدفعة دي على إيه. */
  if(aiPendingPay){
    var pp = aiPendingPay;
    var ppSvc = aiMatchService(q);
    var ppAmt = q.match(/(\d{2,6})/);
    var ppNo = /^(لا|لأ|لاء|بلاش|خلاص|الغيه|ألغيه|سيبه|سيب)(\s|$)/.test(q);
    var ppYes = /^(اه|ايوه|أيوه|ايوة|تمام|ماشي|اكيد|أكيد|طبعا|ضيفه|أضيفه|اضيفه|ضيفوا|اعمل كده)(\s|$)/.test(q);
    if(ppNo){
      aiPendingPay = null;
      chatMessages.push({ who:"bot", text:"تمام، مسجلتش أي حاجة." });
      renderChatMessages();
      return true;
    }
    if(ppSvc && ppAmt){
      aiPendingPay = null;
      var ppReply = "";
      if(pp.isNew)
        ppReply += "[[ACTION]]" + JSON.stringify({ type:"add_customer", name:pp.customer, phone:"" }) + "[[/ACTION]]";
      ppReply += "[[ACTION]]" + JSON.stringify({ type:"add_sale", customer:pp.customer,
        service:ppSvc + " شهري", amount:parseInt(ppAmt[1], 10), paidAmount:pp.amount }) + "[[/ACTION]]";
      var ppMsg = { who:"bot", text:"" };
      chatMessages.push(ppMsg);
      processBotReply(ppMsg, ppReply);
      renderChatMessages();
      return true;
    }
    if(ppYes){
      aiPendingPay = { customer:pp.customer, amount:pp.amount, isNew:false };
      if(pp.isNew){
        var ppc = { who:"bot", text:"" };
        chatMessages.push(ppc);
        processBotReply(ppc, "[[ACTION]]" + JSON.stringify({ type:"add_customer", name:pp.customer, phone:"" }) + "[[/ACTION]]");
        chatMessages.push({ who:"bot", text:"بطاقة إضافة " + pp.customer + " جاهزة فوق — دوس تنفيذ. الدفعة دي على إيه؟ اكتب الخدمة والسعر." });
      } else {
        chatMessages.push({ who:"bot", text:pp.customer + " الدفعة دي على إيه؟ اكتب الخدمة والسعر." });
      }
      renderChatMessages();
      return true;
    }
    aiPendingPay = null;
  }
  var known = aiKnownCustomerIn(q);
  var dur = aiDurationMonths(q);

  /* «شهرين» لوحدها بعد بطاقة تجديد: المدة تتعدّل على نفس البطاقة */
  if(dur && !known && q.split(/\s+/).filter(Boolean).length <= 2){
    var lastR = aiLastActionCard();
    if(lastR && lastR.actionState === "pending" && lastR.action &&
       lastR.action.type === "renew_subscription"){
      var rbase = lastR.rawAction && lastR.rawAction.type === "renew_subscription"
        ? JSON.parse(JSON.stringify(lastR.rawAction))
        : JSON.parse(JSON.stringify(lastR.action));
      rbase.months = dur;
      delete rbase.days;
      var rprep = prepareChatAction(rbase);
      if(rprep && rprep.ok){
        lastR.action = rprep.action;
        lastR.text = rprep.summary;
        lastR.rawAction = rbase;
        renderChatMessages();
        return true;
      }
    }
  }
  /* دفع: خالد دفع 200 / استلمت من سارة 300
     رقم الموبايل بيتشال قبل ما ندور على المبلغ، وإلا «01273376648»
     كان بيتقري 12,733 جنيه والرسالة تتحول لدفعة غلط. */
  var payScan = q.replace(/01\d{9}/g, " ");
  /* رسالة بتبدأ بأمر إضافة مش دفعة، حتى لو فيها «دفع» في النص */
  var isAddMsg = /^(ضيف|ضيفلي|أضف|اضف|سجل عميل|سجللي|عايز اضيف|عاوز اضيف|محتاج اضيف|ممكن اضيف)/.test(q) ||
    (/01\d{9}/.test(q) && aiMatchService(q) && /(شهر|شهور|سنه|سنة|سنين|يوم|اسبوع|أسبوع)/.test(q));
  var payAmt = payScan.match(/(\d{2,6})/);
  /* «خد منه ٢٠٠» بعد سؤال عن خالد: الضمير بيرجع لآخر عميل اتكلمنا
     عنه، مش اسم جديد اسمه «خد منه». */
  var pronounRef = /(^|\s)(منه|منها|منهم|منهم|عنه|عنها|عليها|عليه|ليها|ليه|عليه|بتاعه)(\s|$)/.test(q);
  if(!known && pronounRef && chatCtx && chatCtx.customerId){
    var ctxCust = findCustomer(chatCtx.customerId);
    if(ctxCust) known = ctxCust;
  }
  /* جملة فيها مصروف/بيع + دفعة من عميل: نقسمها لأجزاء وننفذ كل جزء
     («سجل مصروف ٨٠ نت وخالد دفع ١٠٠» = مصروف + دفعة، مش اشتراك). */
  var mixedParts = q.split(/\s+و(?=(?:سجل|ضيف|بعت|اشتري|صرفت|دفعت)|[^\s]{2,}\s+(?:دفع|دفعت|صرف|صرفت))/);
  if(mixedParts.length > 1 &&
     mixedParts.some(function(x){ return /(بيع|مصروف|مصاريف|صرفت)/.test(x); })){
    var allMixed = true;
    for(var mp = 0; mp < mixedParts.length; mp++){
      var mpart = String(mixedParts[mp] || "").trim();
      if(!mpart) continue;
      if(!aiTryLocalAction(mpart)) allMixed = false;
    }
    if(allMixed) return true;
  }
  var payVerb = /(^|\s)(دفع|دفعت|سدد|استلمت|خدت|خد|حول|دفعه|دفعة|دفعلي)(\s|$)/.test(q);
  /* «سجل بيع لخالد ٥٠٠ دفع ٢٠٠» بيع وفيه دفعة، مش دفعة على اشتراك */
  var saleVerb = /(^|\s)(بيع|بعت|بعته|اشتري|اشترى|شرى|سجل بيع)(\s|$)/.test(q);
  var payNoise = ["دفع","دفعت","سدد","استلمت","استلم","خدت","حول","حوله","حواله","حوالة",
    "دفعه","دفعة","دفعلي","كاش","فكه","فكة","من","منه","منها","منهم","عنه","عنها",
    "عليه","عليها","وصلني","وصلنى","باقي","الباقي"];
  /* كلام المصاريف (مواصلات، نت، إيجار...) مصروف حتى لو فيه «دفعت» */
  var expenseWord = /(^|\s)(مواصلات|نت|انترنت|إنترنت|ايجار|إيجار|بقاله|بقالة|كهربا|كهرباء|مياه|غاز|بنزين|سولار|صيانه|صيانة|اكل|أكل|طعام|هدايا|اعلانات|إعلانات)(\s|$)/.test(q);
  var payExpense = /(صرفت|مصروف|للمزود|للمزوّد|للتاجر)/.test(q) || expenseWord;
  /* أكتر من عميل دفع في نفس الرسالة: «خالد دفع ٢٠٠ وسارة دفعت ١٠٠»
     — بطاقة لكل واحد، بدل ما ناخد الأول ونسكت عن التاني. */
  if(payVerb && !payExpense && !saleVerb && !isAddMsg){
    var payParts = q.split(/\s+و/);
    if(payParts.length > 1){
      var payList = [], seenPay = {};
      payParts.forEach(function(part){
        var pc = customersInQuestion(part)[0];
        var pa = part.match(/(\d{2,6})/);
        if(pc && pa && !seenPay[pc.id]){ seenPay[pc.id] = true; payList.push({ cust:pc, amount:parseInt(pa[1], 10) }); }
      });
      if(payList.length > 1){
        payList.slice(0, 3).forEach(function(x){
          var xsubs = state.subscriptions.filter(function(s){
            return s.customerId === x.cust.id && s.status !== "cancelled";
          });
          if(xsubs.length === 1)
            aiEmitAction({ type:"record_payment", customer:x.cust.name,
              platform:subPlatformName(xsubs[0]), amount:x.amount });
          else
            aiEmitAction({ type:"sale_payment", customer:x.cust.name, amount:x.amount });
        });
        return true;
      }
    }
  }
  if(payVerb && known && payAmt && !payExpense && !saleVerb && !isAddMsg){
    var kSubs = (state.subscriptions || []).filter(function(s){
      return s.customerId === known.id && s.status !== "cancelled";
    });
    if(kSubs.length === 1){
      aiEmitAction({ type:"record_payment", customer:known.name,
        platform:subPlatformName(kSubs[0]), amount:parseInt(payAmt[1], 10) });
      return true;
    }
    if(kSubs.length > 1){
      chatMessages.push({ who:"bot", text:known.name + " عنده أكتر من اشتراك، الدفعة على أنهي واحد؟ " +
        kSubs.map(function(s){ return subPlatformName(s); }).join(" ولا ") + "؟" });
      renderChatMessages();
      return true;
    }
    /* عميل من غير اشتراك: الدفعة تخصم من باقي مبيعاته لو عليه باقي */
    if(aiOpenSalesFor(known).length){
      aiEmitAction({ type:"sale_payment", customer:known.name,
        amount:parseInt(payAmt[1], 10) });
      return true;
    }
    aiPendingPay = { customer:known.name, amount:parseInt(payAmt[1], 10), isNew:false };
    chatMessages.push({ who:"bot", text:known.name + " معندوش اشتراك ولا عليه أي باقي مبيعات. " +
      "الدفعة " + money(parseInt(payAmt[1], 10)) + " دي على إيه؟ اكتب الخدمة والسعر." });
    renderChatMessages();
    return true;
  }
  if(payVerb && payAmt && !known && !payExpense && !saleVerb && !isAddMsg){
    var payName = aiNameFromText(q, payNoise);
    if(payName){
      aiPendingPay = { customer:payName, amount:parseInt(payAmt[1], 10), isNew:true };
      chatMessages.push({ who:"bot", text:"مفيش عميل عندي اسمه " + payName +
        ". أضيفه وأسجل الدفعة " + money(parseInt(payAmt[1], 10)) + "؟" });
      renderChatMessages();
      return true;
    }
    chatMessages.push({ who:"bot", text:"الدفعة دي من مين؟ اكتب اسم العميل." });
    renderChatMessages();
    return true;
  }
  if(payVerb && !payAmt && !saleVerb && known &&
     /(الباقي كله|كل الباقي|اللي عليه|كل حاجه|كل حاجة|سدد كله)/.test(q)){
    var fullSubs = (state.subscriptions || []).filter(function(s){
      return s.customerId === known.id && s.status !== "cancelled";
    });
    if(fullSubs.length === 1){
      aiEmitAction({ type:"record_payment", customer:known.name,
        platform:subPlatformName(fullSubs[0]),
        amount:Math.max(0, num(fullSubs[0].price) - num(fullSubs[0].paid)) });
      return true;
    }
    /* مفيش اشتراك: «دفع كل اللي عليه» يبقى على باقي المبيعات */
    if(!fullSubs.length){
      var openSalesNow = aiOpenSalesFor(known);
      var openTotalNow = 0;
      openSalesNow.forEach(function(s){
        openTotalNow += Math.max(0, num(s.amount) - num(s.paid));
      });
      if(openTotalNow > 0){
        aiEmitAction({ type:"sale_payment", customer:known.name, amount:openTotalNow });
        return true;
      }
    }
  }
  /* «وكام دفعت؟» سؤال عن المدفوع، مش بداية تسجيل دفعة */
  var payAsk = /(كام|قد ايه|قدايه|اد ايه)/.test(q) && !payAmt;
  if(payVerb && !payAmt && !saleVerb && !payAsk){
    chatMessages.push({ who:"bot", text:(known ? known.name + " دفع كام؟" : "استلمت من مين وكام؟") });
    renderChatMessages();
    return true;
  }

  /* «سجل بيع لخالد ٥٠٠ وسجل بيع لسارة ٣٠٠» (أو مصروفين): بطاقة لكل
     واحد، مش الأولى بس ونسكت عن التانية. */
  var twoParts = q.split(/\s+و(?=سجل|ضيف|بعت|اشتري)/);
  if(twoParts.length > 1 &&
     twoParts.every(function(x){ return /(بيع|مصروف|مصاريف)/.test(x); })){
    var allTwo = true;
    for(var tp = 0; tp < twoParts.length; tp++){
      var tpart = String(twoParts[tp] || "").trim();
      if(!tpart) continue;
      if(!aiTryLocalAction(tpart)) allTwo = false;
    }
    if(allTwo) return true;
  }

  /* بيع: بيع نتفليكس لخالد 300 / خالد اشترى سوبتيفاي بـ 100 */
  if(/(^|\s)(بيع|بعت|بعته|اشتري|اشترى|شرى|سجل بيع)(\s|$)/.test(q)){
    var sSvc = aiMatchService(q);
    var sAmt = q.match(/(\d{2,6})/);
    if(sSvc && sAmt){
      var sact = { type:"add_sale", service:sSvc + " شهري", amount:parseInt(sAmt[1], 10) };
      var sPaid = q.match(/(?:دفع|دفعت|مدفوع)\s*(\d{1,6})/);
      if(sPaid) sact.paidAmount = parseInt(sPaid[1], 10);
      if(known) sact.customer = known.name;
      aiEmitAction(sact);
      return true;
    }
    if(!sSvc && sAmt){
      aiPendingSale = { service:null, amount:parseInt(sAmt[1], 10),
        customerName: known ? known.name : null };
      chatMessages.push({ who:"bot", text:"البيع في إيه؟ " +
        (known ? known.name + " اشترى أنهي خدمة؟" : "الخدمة أو الباقة إيه؟") });
      renderChatMessages();
      return true;
    }
    if(sSvc && !sAmt){
      aiPendingSale = { service:sSvc + " شهري", amount:null,
        customerName: known ? known.name : null };
      chatMessages.push({ who:"bot", text:"بكام البيع؟" });
      renderChatMessages();
      return true;
    }
    /* «ضيف بيع لخالد» من غير خدمة ولا مبلغ: بنمسك النية ونسأل على
       الناقص بدل «مش واضح المطلوب». */
    if(!sSvc && !sAmt && !/^(امسح|احذف|أحذف|شيل|عدل|غير|الغي|ألغي)/.test(q)){
      aiPendingSale = { service:null, amount:null, customerName: known ? known.name : null };
      chatMessages.push({ who:"bot", text: known
        ? "تمام، بيع لـ" + known.name + ". الخدمة إيه؟"
        : "تمام. البيع لأي عميل وفي إيه؟" });
      renderChatMessages();
      return true;
    }
  }

  /* «كام صرفت؟» و«لو صرفت ١٠٠» أسئلة، مش تسجيل مصروف */
  var expAsk = /(كام|قد\s*ايه|اد\s*ايه)/.test(q) || /(^|\s)(لو|اذا)(\s|$)/.test(q);
  /* «اشتريت حاجات للشغل بـ ٢٥٠»: مصروف، مش دفعة من عميل */
  /* «اشتريت حاجات للشغل» من غير مبلغ: نسأل المبلغ بدل رد عام */
  if(/(^|\s)(اشتريت|شريت|جبت)(\s|$)/.test(q) && !/\d/.test(q) && !known){
    chatMessages.push({ who:"bot", text:"اشتريت إيه وبكام؟ أقدر أسجله مصروف." });
    renderChatMessages();
    return true;
  }
  var buyExp = q.match(/(?:اشتريت|شريت|جبت)\s+(.{2,40}?)\s*(?:بـ|ب)?\s*(\d{2,6})\s*$/) ||
    q.match(/(?:اشتريت|شريت|جبت)\s*(?:بـ|ب)?\s*(\d{2,6})\s+(.{2,40})$/);
  if(buyExp && !known){
    /* الصيغتين: «اشتريت نت بـ ١٢٠» و«اشتريت بـ ١٥٠ بلاستيك» */
    var buyNum = /^\d+$/.test(String(buyExp[1])) ? buyExp[1] : buyExp[2];
    var buyWord = /^\d+$/.test(String(buyExp[1])) ? buyExp[2] : buyExp[1];
    var buyTitle = String(buyWord || "").replace(/\s+/g, " ").trim();
    if(buyTitle && !/(^|\s)(من|لـ|ل)(\s|$)/.test(buyTitle)){
      aiEmitAction({ type:"add_expense", title:buyTitle.slice(0, 40), amount:parseInt(buyNum, 10) });
      return true;
    }
  }
  /* «سجل ٣٠٠ مواصلات» مصروف كمان، حتى من غير كلمة «مصروف» */
  var expVerb = /(^|\s)(صرفت|مصروف|دفعت|مصاريف)(\s|$)/.test(q) ||
    (/(^|\s)(سجل|ضيف|اضف)(\s|$)/.test(q) && expenseWord);
  /* مصروف من غير مبلغ: نسأل عن المبلغ بدل ما ندي ملخص فلوس */
  if(/(^|\s)(صرفت|مصروف|مصاريف)(\s|$)/.test(q) && !known && !/(\d)/.test(q) && !expAsk &&
     !/^(الغي|ألغي|الغى|ألغى|امسح|احذف|أحذف|شيل)/.test(q)){
    chatMessages.push({ who:"bot", text:"المصروف بكام؟" });
    renderChatMessages();
    return true;
  }
  /* مصروف: صرفت 60 على نت / سجل مصروف اعلانات 150 */
  if(expVerb && !known && !expAsk){
    var eAmt = q.match(/(\d{1,6})/);
    if(eAmt){
      /* التنظيف بيتكرر: كل كلمة بتتشال مع المسافة اللي حواليها، فكلمتين
         ورا بعض محتاجين دور تاني وإلا التانية تفضل. */
      var titleRaw = q.replace(/\d+/g, " ");
      var stopRe = /(^|\s)(صرفت|مصروف|مصاريف|دفعت|على|علي|في|النهارده|النهاردة|سجل|تسجل|اسجل|أسجل|سجللي|ضيف|اضف|أضف|ممكن|لو|سمحت|عايز|عاوز|محتاج|بـ|ب)(\s|$)/g;
      var title = titleRaw;
      for(var ti = 0; ti < 4; ti++){
        var nextTitle = title.replace(stopRe, " ").replace(/\s+/g, " ").trim();
        if(nextTitle === title) break;
        title = nextTitle;
      }
      aiEmitAction({ type:"add_expense", title:title || "مصروف", amount:parseInt(eAmt[1], 10) });
      return true;
    }
  }

  /* «جدد لمحمود ٤٠٠ وجدد لسارة ١٢٠»: بطاقة لكل واحد، مش الأولى بس */
  var renewParts = q.split(/\s+و(?=جدد|جددلي|جددله|زوده)/);
  if(renewParts.length > 1){
    var allRenew = true;
    for(var rp = 0; rp < renewParts.length; rp++){
      var rpart = String(renewParts[rp] || "").trim();
      if(!rpart) continue;
      if(!aiTryLocalAction(rpart)) allRenew = false;
    }
    if(allRenew) return true;
  }
  /* «جدد حساب نتفليكس»: الحساب الرئيسي بيتجدد بتعديل تاريخ انتهائه،
     مش عميل اسمه «حساب» — بنشرح ونطلب التاريخ الجديد. */
  var accRenewQ = q.match(/^(?:جدد|جددلي|أجدد|جددت)\s+(?:ال)?حساب(?:\s+(.+))?$/);
  if(accRenewQ){
    var accWanted = normalizeChatText(String(accRenewQ[1] || "").trim());
    var accListNow = (state.accounts || []).slice();
    var accPick = null;
    if(accWanted){
      accListNow.forEach(function(a){
        if(accPick) return;
        var nm = normalizeChatText(a.name || "");
        var pl = normalizeChatText((function(){ try{ return accountPlatformName(a); }catch(e){ return a.platformName || ""; } })());
        if((nm && (accWanted.indexOf(nm) >= 0 || nm.indexOf(accWanted) >= 0)) ||
           (pl && (accWanted.indexOf(pl) >= 0 || pl.indexOf(accWanted) >= 0))) accPick = a;
      });
    }
    if(!accPick && accListNow.length === 1) accPick = accListNow[0];
    if(accPick){
      var accPlatName2 = "";
      try{ accPlatName2 = accountPlatformName(accPick) || ""; }catch(e){ accPlatName2 = accPick.platformName || ""; }
      aiPendingAccRenew = { id:accPick.id, name:accPick.name };
      chatMessages.push({ who:"bot", text:"تجديد الحساب الرئيسي «" + accPick.name + "»" +
        (accPlatName2 ? " (" + accPlatName2 + ")" : "") +
        " بيتم بتعديل تاريخ انتهائه — بيخلص " + fmtDate(accPick.end) +
        " دلوقتي. تحب أمده لحد إمتى؟ اكتب التاريخ الجديد، أو «عدل الحساب»." });
    } else if(accListNow.length > 1){
      chatMessages.push({ who:"bot", text:"عندك أكتر من حساب رئيسي: " +
        accListNow.map(function(a){ return a.name; }).join("، ") + ". تجديد أنهي واحد؟" });
    } else {
      chatMessages.push({ who:"bot", text:"مفيش حساب رئيسي مسجل عندي. تحب نضيف واحد؟" });
    }
    renderChatMessages();
    return true;
  }
  /* تجديد: جدد / زوده شهر */
  if(/^(جدد|جددلي|جددله)(\s|$)/.test(q) || /(^|\s)(زوده|زودها|زود له)(\s|$)/.test(q) ||
     /(^|\s)جدد(\s|$)/.test(q) || /جددلي|جددله/.test(q)){
    var rname = known ? known.name :
      aiNameFromText(q, ["جدد","جددلي","جددله","زوده","زودها","زود","كمان",
        "من","النهارده","النهاردة","لشهر","دلوقتي","دلوقت","اشتراك"]);
    /* «خالد هيخلص امتى» ثم «زوده شهر»: العميل اللي لسه بيتكلم عنه */
    if(!rname && typeof chatCtx === "object" && chatCtx && chatCtx.customerId){
      var ctxCust = findCustomer(chatCtx.customerId);
      if(ctxCust) rname = ctxCust.name;
    }
    if(!rname){
      var rm = q.match(/(?:جدد|جددلي|جددله)\s+(?:اشتراك\s+)?(.+)$/);
      rname = rm ? rm[1] : "";
      rname = rname.replace(/\d+\s*(شهر|شهور|أشهر|اشهر|سنه|سنة|سنين|يوم|ايام|أيام)/g, " ")
                   .replace(/(^|\s)(شهر|شهرين|شهور|سنه|سنة|سنتين|سنين|كمان)(\s|$)/g, " ")
                   .replace(/\s+/g, " ").trim();
    }
    if(rname){
      var rCust = aiCustomerByName(rname);
      if(!rCust){
        chatMessages.push({ who:"bot", text:"مفيش عميل عندي اسمه " + rname +
          ". أضيفه وأعمل له اشتراك جديد؟" });
        renderChatMessages();
        return true;
      }
      var rSubs = (state.subscriptions || []).filter(function(s){
        return s.customerId === rCust.id && s.status !== "cancelled";
      });
      if(!rSubs.length){
        chatMessages.push({ who:"bot", text:rCust.name +
          " معندوش اشتراك يتجدد. تحب أضيفله اشتراك جديد؟" });
        renderChatMessages();
        return true;
      }
      var ract = { type:"renew_subscription", customer:rCust.name };
      if(dur) ract.months = dur;
      var plat = aiMatchService(q);
      if(plat) ract.platform = plat;
      aiEmitAction(ract);
      return true;
    }
    chatMessages.push({ who:"bot", text:"أجدّد اشتراك مين؟" });
    renderChatMessages();
    return true;
  }

  /* «الغي اشتراكه» من غير اسم: الضمير بيرجع لآخر عميل اتكلمنا عنه */
  if(!known && /^(الغ|ألغ|الغي|الغيه)\s+اشتراك(ه|ها)(\s|$)/.test(q)){
    var pcName = "";
    for(var ck = chatMessages.length - 1; ck >= 0 && !pcName; ck--){
      var cmk = chatMessages[ck];
      if(!cmk || cmk.thinking || cmk.who !== "bot") continue;
      var ctxt = String(cmk.text || "");
      if(!ctxt) continue;
      /* آخر اسم اتقال في الرسالة الأخيرة هو صاحب الضمير */
      for(var ci2 = 0; ci2 < (state.customers || []).length; ci2++){
        var cc2 = state.customers[ci2];
        if(!cc2 || !cc2.name) continue;
        var at = ctxt.lastIndexOf(cc2.name);
        if(at < 0) continue;
        if(!pcName || at > ctxt.lastIndexOf(pcName)) pcName = cc2.name;
      }
    }
    if(pcName){
      var pcc2 = aiCustomerByName(pcName);
      if(pcc2) known = pcc2;
    }
  }
  /* إلغاء اشتراك: الغ اشتراك خالد */
  if(/^(الغ|ألغ|الغي|الغيه)(\s|$)/.test(q) && /(اشتراك|الاشتراك)/.test(q) && known){
    aiEmitAction({ type:"cancel_subscription", customer:known.name });
    return true;
  }

  /* تعديل عميل */
  var phoneNew = q.match(/(?:رقم|تليفون|موبايل)[^\d]*(01\d{9})/);
  if(phoneNew && /(غير|عدل|بقي|بقى|خليه|حول)/.test(q) && known){
    aiEmitAction({ type:"edit_customer", customer:known.name, phone:phoneNew[1] });
    return true;
  }
  if(/^شيل\s+(رقم|تليفون)/.test(q) && known){
    aiEmitAction({ type:"edit_customer", customer:known.name, phone:"" });
    return true;
  }
  var rename = q.match(/(?:عدل|غير)\s+اسم\s+(?:العميل\s+)?(.+?)\s+(?:ل|الي|إلى)\s*(\S.*)$/);
  if(rename){
    aiEmitAction({ type:"edit_customer", customer:rename[1].trim(), newName:rename[2].trim() });
    return true;
  }
  var note = q.match(/(?:ضيف|حط)\s+ملاحظه?\s+(?:علي|على)\s+(.+?)\s+(?:انه|إنه|بانه|ان|بأن)\s+(.+)$/);
  if(note){
    aiEmitAction({ type:"edit_customer", customer:note[1].trim(), notes:note[2].trim() });
    return true;
  }
  return false;
}
/* رسالة فيها أكتر من شخص (رقمين موبايل): بنقسّمها على الأشخاص،
   وكل واحد بياخد بطاقته. */
function aiMultiAddRun(text){
  var q = normalizeChatText(text);
  var phones = (q.match(/01\d{9}/g) || []).filter(function(v, i, a){ return a.indexOf(v) === i; });
  if(phones.length < 2) return false;
  var positions = phones.map(function(ph){ return q.indexOf(ph); });
  var made = 0;
  for(var i = 0; i < phones.length; i++){
    var segStart = i === 0 ? 0 : Math.max(0, q.lastIndexOf("و", positions[i] - 1));
    var segEnd = i === phones.length - 1 ? q.length : positions[i + 1];
    var seg = q.slice(segStart, segEnd);
    var f = aiAddFields(seg);
    if(f.amount == null && !f.amountConflict && f.paid != null) f.amount = f.paid;
    if(f.name && f.service && f.amount){ aiEmitAddCard(f); made++; }
  }
  if(made >= 2) return true;
  if(made === 1){
    chatMessages.push({ who:"bot", text:"عملت بطاقة أول واحد. التاني محتاج تفاصيل أكتر، ابعتهالي لوحده." });
    renderChatMessages();
    return true;
  }
  return false;
}
/* في نص أمر ومفتاح موجود: الموديل هو اللي هيرد، بس بنسجّل الحقول
   اللي المستخدم قالها محلياً عشان لو احتجنا نكمّل من غير موديل. */
function aiPendingMerge(text){
  try{
    if(typeof aiPendingAdd === "undefined" || !aiPendingAdd) return;
    var q = normalizeChatText(text);
    if(!aiPendingAdd.fields) aiPendingAdd.fields = {};
    if(/(عميل جديد|زبون جديد)/.test(q)) aiPendingAdd.mode = "customer";
    var got = aiAddFields(q);
    Object.keys(got).forEach(function(k){ aiPendingAdd.fields[k] = got[k]; });
  }catch(e){}
}
/* رد البوت من غير تكرار: لو نفس الكلام اتقال في آخر فقرة، منضيفهوش تاني. */
function aiSayBot(text, source){
  try{
    var norm = function(t){ return String(t || "").replace(/\s+/g, " ").trim(); };
    var last = null;
    for(var i = chatMessages.length - 1; i >= 0; i--){
      var m = chatMessages[i];
      if(!m || m.thinking) continue;
      if(m.who === "bot" && !m.action){ last = m; }
      break;
    }
    if(last && norm(last.text) === norm(text)) return false;
    chatMessages.push({ who:"bot", text:text, source: source || "local" });
    renderChatMessages();
    return true;
  }catch(e){ return false; }
}
function aiCompoundAddRun(text){
  var q = normalizeChatText(text);
  if(!q) return false;
  if(aiMultiAddRun(text)) return true;
  var isAdd = /^(ضيف|ضيفلي|أضف|اضف|سجل)(\s|$)/.test(q) ||
    /(عايز|عاوز|محتاج|ممكن)\s+(اضيف|أضيف|اضف|أضف)/.test(q) ||
    /^(عميل|زبون)\s+(جديد|جديده)/.test(q) ||
    /(ضيف|أضف|اضف)\s+(?:لي|العميل|عميل|اشتراك)/.test(q);
  /* رسالة فيها رقم موبايل ومنصة ومدة هي إضافة عميل واشتراك، حتى لو
     مفيش فعل أمر في أولها («محمد عبد الرحمن 0112... شاهد 3 شهور 450»). */
  if(!isAdd && /01\d{9}/.test(q) && aiMatchService(q) &&
     /(شهر|شهور|سنه|سنة|سنين|يوم|اسبوع|أسبوع)/.test(q))
    isAdd = true;
  /* رسالة فيها رقم موبايل ومنصة ومدة أو سعر هي إضافة عميل واشتراك،
     حتى لو مفيش فعل أمر في أولها («محمد عبد الرحمن 0112... شاهد 3 شهور 450»). */

  var correction = /^(لا|لأ|خلاص)(\s|$)/.test(q) || /خليه|خليها|غيرها|بدلها/.test(q);
  /* تصحيح بعد ما البطاقة ظهرت: «لا خليه ١٢٠» بيعدّل نفس البطاقة */
  if(!aiPendingAdd && correction){
    var card = null;
    for(var ci = chatMessages.length - 1; ci >= 0; ci--){
      var cm = chatMessages[ci];
      if(cm && cm.action && cm.actionState === "pending"){ card = cm; break; }
      if(cm && cm.action) break;
    }
    var numFix = q.match(/(\d{1,6})/);
    if(card && numFix && card.action && card.action.type === "add_subscription"){
      var base = card.rawAction && card.rawAction.type === "add_subscription"
        ? JSON.parse(JSON.stringify(card.rawAction))
        : JSON.parse(JSON.stringify(card.action));
      base.price = parseInt(numFix[1], 10);
      base.paidAmount = base.price;
      var act2 = base;
      var prep2 = prepareChatAction(act2);
      if(prep2 && prep2.ok){
        card.action = prep2.action;
        card.text = prep2.summary;
        card.rawAction = act2;
        renderChatMessages();
        return true;
      }
    }
    /* نفس التصحيح على بطاقة بيع: «ضيف بيع نتفليكس لخالد 500» ثم «لا خليه 450» */
    if(card && numFix && card.action && card.action.type === "add_sale"){
      var sbase = card.rawAction && card.rawAction.type === "add_sale"
        ? JSON.parse(JSON.stringify(card.rawAction))
        : JSON.parse(JSON.stringify(card.action));
      var sNew = parseInt(numFix[1], 10);
      sbase.amount = sNew;
      if(Number(sbase.paidAmount || 0) > sNew) sbase.paidAmount = sNew;
      var sprep = prepareChatAction(sbase);
      if(sprep && sprep.ok){
        card.action = sprep.action;
        card.text = sprep.summary;
        card.rawAction = sbase;
        renderChatMessages();
        return true;
      }
    }
  }
  var f;
  if(aiPendingAdd){
    /* «وكام مصروفاتي؟» سؤال، مش إجابة على النية المعلّقة: نسيبها
       للأسئلة ونمسح النية بدل ما نحشرها في الأمر القديم. */
    if(/(^|\s)(وكام|ومين|وايه|وإيه|وفين|وامتى|وليه|وازاي|كام|مين|ايه|إيه|فين|امتى|امتي|ليه|ازاي|ازاى|قد ايه|قدايه)(\s|$)/.test(q)){
      aiPendingAdd = null;
      return false;
    }
    var shortAnswer = q.split("\s+").filter(Boolean).length <= 4;
    if(!isAdd && !correction && !aiAddLooksLikeFill(q) && !shortAnswer){ aiPendingAdd = null; return false; }
    f = aiPendingAdd.fields;
    /* «عميل جديد» معناها إضافة عميل بس، مش اشتراك */
    if(aiPendingAdd.mode !== "customer" && /(عميل جديد|عميل جديده|عميل جديد بس|زبون جديد)/.test(q))
      aiPendingAdd.mode = "customer";
    if(aiPendingAdd.mode === "unknown" && /(^|\s)عميل(\s|$)/.test(q) && !aiMatchService(q))
      aiPendingAdd.mode = "customer";
    var got = aiAddFields(q);
    var askedNow = String(aiPendingAdd.asked || "");
    Object.keys(got).forEach(function(k){
      /* الاسم اللي اتقال الأول مبيتغيّرش برد على سؤال عن السعر أو الخدمة */
      if(k === "name" && f.name && !/اسم/.test(askedNow)) return;
      f[k] = got[k];
    });
    /* خدمة مش معروفة: لو سألناه عن نوع الاشتراك ورد بكلمة قصيرة،
       ناخدها كاسم الخدمة ونتعلمها بدل ما نسأله تاني. */
    if(!f.service && /نوع الاشتراك/.test(String(aiPendingAdd.asked || ""))){
      var words = String(text || "").trim().split(/\s+/).filter(Boolean);
      if(words.length && words.length <= 3 && !/^(مش|لا|معرفش|مش عارف)$/.test(words[0])){
        var svcName = words.join(" ").slice(0, 24);
        f.service = svcName;
        aiLearnService(svcName, svcName);
      }
    }
    /* عميل بس: الاسم والرقم كفاية، والبطاقة تطلع من غير اشتراك */
    if(aiPendingAdd.mode === "customer" && !f.service){
      if(!f.name){
        aiSayBot("اسم العميل الجديد إيه؟");
        return true;
      }
      if(!f.phone){
        aiSayBot("تمام، " + f.name + ". رقم موبايله إيه؟");
        return true;
      }
      aiPendingAdd = null;
      aiEmitAction({ type:"add_customer", name:f.name, phone:f.phone, force:true });
      return true;
    }
    /* «لا خليه ١٢٠»: الرقم الجديد هو المبلغ */
    if(correction){
      var numOnly = q.match(/(\d{2,6})/);
      if(numOnly) f.amount = parseInt(numOnly[1], 10);
    }
  } else {
    f = aiAddFields(q);
    /* «ضيف عميل احمد» ثم «سوبتيفاي شهر بـ 100»: الاشتراك على العميل
       اللي بطاقته لسه فوق، مش سؤال تاني عن الاسم. */
    if(!f.name){
      var lastC = aiLastActionCard();
      if(lastC && lastC.actionState === "pending" && lastC.action &&
         lastC.action.type === "add_customer" &&
         (lastC.action.name || (lastC.rawAction && lastC.rawAction.name))){
        f.name = lastC.action.name || lastC.rawAction.name;
        /* الرقم كمان، عشان بطاقة الاشتراك تطلع كاملة زي بطاقة العميل */
        if(!f.phone){
          var cPhone = lastC.action.phone || (lastC.rawAction && lastC.rawAction.phone) || "";
          if(cPhone) f.phone = cPhone;
        }
      }
    }
    /* «ضيف عميل خالد» (اتقال موجود أصلاً) ثم «سوبتيفاي شهر بـ ١٠٠»:
       العميل اللي اتكلمنا عنه في المحادثة نفسها هو صاحب الاشتراك. */
    if(!f.name){
      for(var mi = chatMessages.length - 1; mi >= 0 && !f.name; mi--){
        var mm = chatMessages[mi];
        if(!mm || mm.who !== "user") continue;
        var hitC = aiKnownCustomerIn(aiWordNumbers(normalizeChatText(mm.text || "")));
        if(hitC) f.name = hitC.name;
      }
    }
    if(isAdd && !f.name && !f.phone && !f.service && f.amount == null && !f.months && !f.days){
      aiPendingAdd = { fields:{}, mode:"unknown", asked:"نوع الإضافة (عميل جديد ولا اشتراك)" };
      chatMessages.push({ who:"bot", source:"local",
        text:"أضيف إيه؟ عميل جديد، ولا اشتراك لحد موجود؟" });
      renderChatMessages();
      return true;
    }
    /* بداية اشتراك من غير سعر ولا مدة: «ضيف لخالد اشتراك»،
       «خالد عايز اشتراك سوبتيفاي». دي مش عميل جديد، فنسأل عن الناقص. */
    var wantsSub = /(اشتراك|الاشتراك)/.test(q) ||
      /(^|\s)(عايز|عاوز|محتاج|طلب|عايزه)(\s|$)/.test(q) && !!f.service;
    var knownHere = f.name ? aiCustomerByName(f.name) : null;
    if(wantsSub && (f.service || knownHere) && f.amount == null &&
       !f.months && !f.days && !f.phone && !/[?؟]/.test(String(text)) &&
       !/(^|\s)(وكام|كام|ومين|مين|وايه|ايه|إيه|فين|امتى|امتي|ليه|ازاي|ازاى)(\s|$)/.test(q)){
      var subWho = knownHere ? knownHere.name : (f.service ? "" : f.name);
      aiPendingAdd = { fields:f, asked:"amount" };
      chatMessages.push({ who:"bot", text:(f.service ? "اشتراك " + f.service + " " : "اشتراك ") +
        (subWho ? "لـ " + subWho + " " : "لمين؟ و") + "بكام ولمدة قد إيه؟" });
      renderChatMessages();
      return true;
    }
    /* «سجل بيع النهارده تاريخ غلط» مش اسم عميل: مفيش بطاقة عميل من
       جملة فيها كلام بيع أو مصروف أو تاريخ. */
    if(isAdd && f.name && !f.service && f.amount == null && !f.months && !f.days &&
       /(^|\s)(بيع|مبيعات|مصروف|مصاريف|تاريخ|دفع)(\s|$)/.test(q)){
      chatMessages.push({ who:"bot", text:"مش واضح المطلوب. تقصد عميل جديد ولا بيع ولا مصروف؟" });
      renderChatMessages();
      return true;
    }
    /* عميل بس، من غير خدمة ولا مبلغ ولا مدة: بطاقة عميل مش اشتراك */
    if(f.name && !f.service && f.amount == null && !f.months && !f.days &&
       (isAdd || (/(عميل|زبون)/.test(q) && /(جديد|جديده|جديدة)/.test(q) &&
         !/(^|\s)(كام|مين|ايه|إيه|فين|امتى|امتي|ليه|ازاي|ازاى|متوسط|اللي)(\s|$)/.test(q)))){
      aiEmitAction({ type:"add_customer", name:f.name, phone:f.phone || "" });
      return true;
    }
    if(!isAdd){
      /* جملة فيها خدمة ورقم من غير فعل أمر: دي بداية إضافة برضه،
         مش سؤال — «سوبتيفاي ١٢٠ ٣ شهور». */
      if(f.service && !f.name && f.amount == null && !f.months && !f.days &&
         q.split(" ").length <= 3 && !/[?؟]/.test(String(text))){
        chatMessages.push({ who:"bot", text:"أضيف اشتراك " + f.service + " لمين؟ اكتب الاسم والرقم والمدة والسعر." });
        renderChatMessages();
        return true;
      }
      var looksLikeStart = !!f.service && (f.amount != null || f.months || f.days) &&
        !/[?؟]/.test(String(text)) && !/(كام|ايه|فين|امتى|امتي|ليه|ازاي)/.test(q);
      if(!looksLikeStart) return false;
    }
    if(!f.service && !f.amount && !f.months && !f.days && !f.phone) return false;
  }
  /* نفس الأمر مرتين ورا بعض: البطاقة اللي فوق مستنية تأكيد،
     فمش بنطلع بطاقة تانية. */
  var lastPending = null;
  for(var pi = chatMessages.length - 1; pi >= 0; pi--){
    var pm = chatMessages[pi];
    if(pm && pm.action && pm.actionState === "pending"){ lastPending = pm; break; }
    if(pm && pm.action) break;
  }
  if(lastPending && lastPending.action && lastPending.action.type === "add_subscription" &&
     normalizeChatText(lastPending.action.customerName || "") === normalizeChatText(f.name || "") &&
     normalizeChatText(lastPending.action.platformName || "") === normalizeChatText(f.service || "") &&
     Number(lastPending.action.price) === Number(f.amount)){
    chatMessages.push({ who:"bot", text:"البطاقة اللي فوق لسه مستنية تأكيدك. أكدها أو الغيها الأول، وبعدها أضيف غيرها." });
    renderChatMessages();
    return true;
  }
  var miss = aiAddMissing(f);
  if(!miss){
    aiPendingAdd = null;
    aiEmitAddCard(f);
    /* مصروف في نفس الرسالة مع العميل: بطاقة مصروف كمان */
    var em = q.match(/(?:مصاريف|مصروف)\s+([^0-9]{2,40})?(\d{2,6})/);
    if(em && parseInt(em[2], 10) > 0){
      aiEmitAction({ type:"add_expense", title:(em[1] || "مصروف").trim().slice(0, 40),
        amount:parseInt(em[2], 10) });
    }
    return true;
  }
  aiPendingAdd = { fields:f, asked:miss };
  chatMessages.push({ who:"bot", text:aiAddQuestion(miss, f) });
  renderChatMessages();
  return true;
}

var lastSentText = "", lastSentAt = 0;
function sendChat(text){
  text = String(text || "").trim().slice(0, 300);
  if(!text || !state) return;
  if(chatBusy && chatMessages.some(function(m){ return m.thinking; })){
    toast("استنى الرد الأول، أو دوس إيقاف");
    return;
  }
  if(chatBusy) chatBusy = false;
  /* الرسالة بتتضاف وتتعرض الأول، والخانة بتتفضى في نفس اللحظة —
     قبل أي مسار محلي أو موديل، عشان ما يفضلش النص شايل في الخانة. */
  chatMessages.push({ who:"user", text:text });
  var input = $("#chatInput");
  if(input) input.value = "";
  renderChatMessages();
  /* أمر إضافة عميل واشتراك بيتفهم محلياً قبل أي حاجة: البطاقة لازم
     تطلع كاملة، والرد القصير اللي بعده يكمّل نفس الأمر. */
  /* التحية ملهاش دعوة بالموديل: بتتجاوب من قائمة محلية بتلف، فمفيش
     طلب أصلاً ومفيش تكرار. أي حاجة تانية بتكمل للموديل زي ما هي. */
  var qNorm = normalizeChatText(text);
  if(typeof isChatGreeting === "function" && isChatGreeting(qNorm)){
    aiSayBot(chatGreetingReply(qNorm), "greeting");
    if(input) input.focus();
    return;
  }
  /* رد قصير على سؤال البوت: بنكمّل نفس الأمر. مفيش داعي نبدأ من الأول
     ولا نعرض قائمة المساعدة على «لا خليها ٤٥٠» أو «مده شهر». */
  /* السؤال المعلّق بيخص الرسالة اللي بعده بس: بناخده ونمسحه فوراً،
     عشان سؤال قديم ميتلزقش على رسالة جديدة بعد دقيقة. */
  var pendingAsk = (typeof chatAsk !== "undefined" && chatAsk) ? chatAsk : null;
  if(typeof chatAsk !== "undefined") chatAsk = null;
  var hasKeyNow = !!(aiKey() || groqKey());
  /* النية المعلّقة بتخص الرسالة اللي بعدها بس. بنشيلها من الجلوبال
     وبنرجّعها للحظة المعالجة؛ لو محدش استخدمها أو بدّلها، بتموت. */
  var pendAdd = (typeof aiPendingAdd !== "undefined") ? aiPendingAdd : null;
  var pendPay = (typeof aiPendingPay !== "undefined") ? aiPendingPay : null;
  var pendSale = (typeof aiPendingSale !== "undefined") ? aiPendingSale : null;
  if(typeof aiPendingAdd !== "undefined") aiPendingAdd = null;
  if(typeof aiPendingPay !== "undefined") aiPendingPay = null;
  if(typeof aiPendingSale !== "undefined") aiPendingSale = null;
  var midPending = !!pendAdd || !!pendPay;
  var handledNow = false;
  if(!(hasKeyNow && midPending)){
    if(typeof aiPendingAdd !== "undefined"){ aiPendingAdd = pendAdd; aiPendingPay = pendPay; aiPendingSale = pendSale; }
    handledNow = aiTryLocalAction(text) || aiCompoundAddRun(text);
    if(typeof aiPendingAdd !== "undefined"){
      if(aiPendingAdd === pendAdd) aiPendingAdd = null;
      if(aiPendingPay === pendPay) aiPendingPay = null;
      if(aiPendingSale === pendSale) aiPendingSale = null;
    }
    if(handledNow){ if(input) input.focus(); return; }
  } else {
    if(typeof aiPendingAdd !== "undefined"){ aiPendingAdd = pendAdd; aiPendingPay = pendPay; }
    /* الرد على سؤال معلّق بيتفسّر محلياً ضد السؤال نفسه الأول:
       «مكتوب عندك 53» أو «خليه 53» = السعر، مش نداء موديل يبدأ من الأول.
       وبنفسّر قبل الدمج عشان كلام زي «مكتوب عندك» ميتحوّلش لاسم عميل. */
    handledNow = aiTryLocalAction(text) || aiCompoundAddRun(text);
    if(!handledNow) aiPendingMerge(text);
    if(typeof aiPendingAdd !== "undefined"){
      if(aiPendingAdd === pendAdd) aiPendingAdd = null;
      if(aiPendingPay === pendPay) aiPendingPay = null;
    }
    if(handledNow){ if(input) input.focus(); return; }
  }
  /* لسه مفيش أمر اتظبط من الرسالة لوحدها؟ يبقى يمكن تكون إجابة على
     سؤال البوت اللي قبله: بنكمّلها. الأمر الكامل دايمًا بيكسب، عشان
     رسالة جديدة متتلزقش على سؤال قديم. */
  if(pendingAsk && text.split(/\s+/).length <= 5 &&
     !/^(تمام|ماشي|خلاص|لا|لأ|ايوه|أيوه|اه|شكرا|شكراً|الغيه|ألغيه|بلاش|سيبه)$/.test(qNorm) &&
     /\d|شهر|شهور|سنه|سنة|اسبوع|أسبوع|يوم|ساعه|ساعة/.test(qNorm)){
    var mergedAsk = aiMergeAskAnswer(pendingAsk.userText, text);
    if(mergedAsk !== pendingAsk.userText &&
       (aiTryLocalAction(mergedAsk) || aiCompoundAddRun(mergedAsk))){
      if(input) input.focus();
      return;
    }
  }
  /* طول ما فيه مفتاح، كل سؤال يروح للمزوّد المختار مباشرة — حسابي
     أو تحليلي أو متابعة — من غير ما البوت المحلي يخطف أي سؤال.
     المحلي احتياطي بس: لو مفيش أي مفتاح، أو الذكاء فشل. ولو مفتاح
     المزوّد المختار ناقص أو وقع، التاني بيجرّب مرة واحدة لو مفتاحه موجود.
     ومن غير اعتماد على navigator.onLine: ممكن يقول مفيش نت رغم
     وجوده، فبنجرب الطلب نفسه ولو فشل بنجاوب من الجهاز. */
  /* __smForceLocal معناها: الموديل اتجرّب وفشل في نفس الرسالة دي،
     فالاحتياطي لازم يجاوب من الجهاز بدل ما يعيد النداء ويضيّع الرد. */
  if((aiKey() || groqKey()) && !window.__smForceLocal){
    var placeholder = { who:"bot", text:"بيفكر…", thinking:true };
    chatMessages.push(placeholder);
    setChatBusy(true);
    renderChatMessages();
    var generation = chatGeneration;
    /* نسيب المتصفح يرسم «بيفكر…» فوراً قبل ما نبني الطلب ونبعته،
       ولو الشات اتمسح أو التطبيق اتقفل قبلها الطلب مبيبدأش أصلاً. */
    setTimeout(function(){
      if(generation !== chatGeneration || !state) return;
      askAi(placeholder, function(){ return answerQuestion(text); });
    }, 0);
    return;
  }
  var local = answerQuestion(text);
  /* من غير تنبيه إعدادات فوق الإجابة: اللي حاطط مفتاح مش هيشوفه،
     واللي مش حاطط بياخد إجابة كاملة من غير ما نحسّسه إن حاجة ناقصة. */
  aiSayBot(local, "local");
  if(input) input.focus();
                        }

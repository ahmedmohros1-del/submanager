/* أسئلة يومية عادية: الساعة، «بتعمل إيه»، مزاج، نكتة، أسئلة عن قدرات
   التطبيق، ورسالة/فاتورة تتكتب للعميل من بياناته. كل الردود دي محلية
   (الموديل بياخد الكلام قبلها طول ما فيه مفتاح)، ومفيش أي تغيير في
   الفلوس: الرسالة نص بيتنسخ، مفيش إرسال ولا خصم. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function" || orig.__everyday) return;
  function norm(t){
    return (typeof normalizeChatText === "function")
      ? normalizeChatText(t || "") : String(t || "").toLowerCase();
  }
  function say(text){
    if(typeof aiSayBot === "function"){ aiSayBot(text, "local"); return; }
    chatMessages.push({ who:"bot", text:text });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function pick(list){
    try{ if(typeof rotateReply === "function") return rotateReply(list, "everyday"); }catch(e){}
    return list[Math.floor(Math.random() * list.length)];
  }
  function clock(){
    try{
      var d = new Date();
      var h = d.getHours(), m = d.getMinutes();
      var per = h < 12 ? "الصبح" : (h < 17 ? "بعد الضهر" : "بالليل");
      var h12 = h % 12; if(h12 === 0) h12 = 12;
      return h12 + ":" + (m < 10 ? "0" + m : m) + " " + per;
    }catch(e){ return ""; }
  }
  var CAPS = "أقدر أسجّل بيع أو مصروف بكلامك، أضيف عميل واشتراك، " +
    "أقولك مين هيخلص قريب ومين عليه فلوس، أحسب مبيعات الشهر والربح، " +
    "وأكتبلك رسالة أو فاتورة للعميل. تحب نبدأ بإيه؟";
  function num2(v){ return Number(v) || 0; }
  function activeSubs(c){
    return (state.subscriptions || []).filter(function(s){
      return s.customerId === c.id && String(s.status || "") !== "cancelled";
    });
  }
  function subLine(s){
    var plat = (typeof subPlatformName === "function") ? subPlatformName(s) : (s.planName || "خدمة");
    var due = Math.max(0, num2(s.price) - num2(s.paid));
    var end = (typeof fmtDate === "function") ? fmtDate(s.end) : (s.end || "");
    return { plat:plat, due:due, end:end, price:num2(s.price), paid:num2(s.paid) };
  }
  function customerFromText(q){
    try{
      var best = null, bestLen = 0;
      (state.customers || []).forEach(function(c){
        var nm = norm(c.name || "");
        if(!nm || nm.length < 3) return;
        if(q.indexOf(nm) >= 0 && nm.length > bestLen){ best = c; bestLen = nm.length; }
      });
      if(best) return best;
      /* اسم دلع اتعلّم قبل كده */
      var learned = (state.learn && state.learn.customers) ? state.learn.customers : {};
      Object.keys(learned).forEach(function(k){
        if(k.length < 3 || k.length <= bestLen) return;
        if(q.indexOf(k) >= 0){
          var c = (typeof findCustomer === "function") ? findCustomer(learned[k]) : null;
          if(c){ best = c; bestLen = k.length; }
        }
      });
      return best;
    }catch(e){ return null; }
  }
  function draftMessage(c, invoice){
    var subs = activeSubs(c).map(subLine);
    if(!subs.length) return "";
    var total = subs.reduce(function(a, x){ return a + x.due; }, 0);
    var hello = "مساء الخير يا " + (c.name || "") + " 👋";
    if(invoice){
      var lines = subs.map(function(x){
        return "• " + x.plat + ": " + money(x.price) +
          (x.paid > 0 ? " (مدفوع " + money(x.paid) + "، باقي " + money(x.due) + ")" : "");
      });
      return "فاتورة — " + (c.name || "") + "\n" + lines.join("\n") +
        "\nالإجمالي المستحق: " + money(total) +
        (subs[0].end ? "\nالاستحقاق: " + subs[0].end : "") + "\nشكراً ليك 🙏";
    }
    var x0 = subs[0];
    var body = hello + "\nتذكير بسيط: اشتراك " + x0.plat + " بتاعك" +
      (x0.end ? " هيخلص " + x0.end : "") +
      (total > 0 ? "، والباقي عليك " + money(total) + "." : " ومتسدد بالكامل ✅");
    if(subs.length > 1) body += "\n(وفيه " + (subs.length - 1) + " اشتراك كمان عندك)";
    body += "\nلو عايز تجدد قولي وأنا أظبطه.";
    return body;
  }
  function dueSoonText(){
    var today = (typeof todayStr === "function") ? todayStr() : "";
    var bits = [];
    try{
      (state.subscriptions || []).forEach(function(s){
        if(String(s.status || "") === "cancelled") return;
        var d = Math.round((new Date(s.end + "T00:00:00") - new Date(today + "T00:00:00")) / 86400000);
        if(isNaN(d) || d > 3) return;
        var c = (state.customers || []).filter(function(x){ return x.id === s.customerId; })[0];
        var plat = (typeof subPlatformName === "function") ? subPlatformName(s) : (s.planName || "خدمة");
        bits.push(plat + (c ? " لـ " + c.name : "") +
          (d < 0 ? " خلص من " + Math.abs(d) + " يوم" : (d === 0 ? " بيخلص النهاردة" : " بيخلص بعد " + d + " يوم")));
      });
    }catch(e){}
    return bits.slice(0, 3).join(" • ");
  }
  function reply(q){
    /* الساعة والوقت */
    if(/^(الساعه كام|الوقت كام|كام الساعه|الساعه عندك كام|الساعه دلوقتي كام)/.test(q) ||
       /^كام الساعه/.test(q))
      return "الساعة " + clock() + " ⏰";
    /* قدرات التطبيق */
    if(/(بتعمل ايه|بتعمل ايوه|تساعدني في ايه|بتساعد في ايه|تقدر تعمل ايه|هتعمل ايه ليا|تقدر تساعدني في ايه)/.test(q))
      return CAPS;
    /* مزاج */
    if(/(مزاجي وحش|مزاجي تعبان|مزاجي مش تمام|مضايق|متضايق|مخنوق|مش مبسوط|زعلان|مزنوق)/.test(q))
      return pick([
        "معلش يا أحمد، يوم وحش وبيعدي. تحب نخلّص حاجة صغيرة دلوقتي عشان تحس إنك خلّصت؟",
        "حصل خير. سيب اللي في إيدك دقيقتين، وبعدها نبدأ بحاجة واحدة بس — أسهل حاجة.",
        "أنا معاك. لو تحب أقولك بسرعة مين عليه فلوس ومين هيخلص قريب وتخلص منهم وتشرب حاجة؟"
      ]);
    /* نكتة */
    if(/(نكته|ضحكني|حاجه تضحك|قولي حاجه تضحك)/.test(q))
      return pick([
        "محاسب راح للدكتور: «عندي مشكلة في الحساب». الدكتور: «إزاي؟» قال: «بنسى إن الناس اللي عليهم فلوس مش أصحابي» 😄",
        "واحد فتح محل وسماه «مفيش فلوس». أول عميل دخل قال له: «مفيش فلوس؟» قال: «تمام، السؤال الصح بقى إمتى هتيجي» 😄",
        "الفرق بيني وبين الآلة الحاسبة: أنا بقولك «معلش» لو الرقم وحش 😄"
      ]);
    /* مصري */
    if(/(بتفهم مصري|بتتكلم مصري|فاهم مصري|بتعرف مصري)/.test(q))
      return "أيوه، اكتب زي ما بتتكلم مع نفسك — «بعت شاهد ٣٠٠ لسارة» وأنا أفهمها وأعملك بطاقة تأكيد.";
    /* صوت */
    if(/(بالصوت|بتسمعني|تسجيل صوتي|اسجل بصوتي|اوضه صوتيه)/.test(q))
      return "مفيش إدخال بالصوت لحد دلوقتي — بتكتب أو بتستخدم الأزرار السريعة. " +
        "لو ده مهم ليك قولي وأنا أشتغل عليه.";
    /* مكالمات */
    if(/(اخر مره كلمت|اخر مكالمه|امتي كلمت|امتى كلمت)/.test(q))
      return "أنا مش بتابع المكالمات ولا الرسايل، بس بتابع الاشتراكات والفلوس. " +
        "لو عايز أعرفك حالة عميل معين أو اللي عليه، اسألني.";
    /* الباسورد */
    if(/(نسيت الباسورد|نسيت كلمه السر|نسيت الرقم السري|الباسورد بتاعي|كلمه السر بتاعتي)/.test(q))
      return "الباسورد بتاعك محفوظ على جهازك بس، ومحدش يقدر يرجّعه من بره. " +
        "لو عندك نسخة احتياطية استوردها من الإعدادات، ولو مش عندك ابدأ ملف جديد — " +
        "أو غيّر الباسورد من الإعدادات وانت فاكر القديم.";
    /* تذكير */
    if(/^(فكرني|ذكرني|فكرنى|ذكرنى)/.test(q)){
      var due = dueSoonText();
      return "مفيش تذكير بتاريخ مخصص لسه، بس أقرب حاجة عندي:" +
        (due ? "\n" + due : " مفيش حاجة مستعجلة دلوقتي") +
        "\nوتقدر تصدّر تنبيهات الاشتراكات للتقويم من: حساباتي ← «تصدير للتقويم».";
    }
    /* رسالة أو فاتورة للعميل */
    if(/(اكتبلي رساله|اكتب رساله|اكتبلي رسالة|رساله تذكير|رساله توكيد|رساله للعميل|فاتوره|فاتورة)/.test(q)){
      var c = customerFromText(q);
      if(!c) return "";
      var invoice = /فاتور/.test(q);
      var text = draftMessage(c, invoice);
      if(!text) return (c.name || "العميل") + " مش عليه أي اشتراك شغال، فمفيش حاجة أفاتورها.";
      return "جاهزة للنسخ — " + (invoice ? "فاتورة " : "رسالة ") + (c.name || "") + ":\n" + text;
    }
    return "";
  }
  var wrapped = function(text){
    try{
      var q = norm(text);
      if(q && typeof state !== "undefined" && state){
        var out = reply(q);
        if(out){
          /* الرسالة والخانة زي المسار الأصلي: بالونة المستخدم + خانة فاضية */
          try{
            chatMessages.push({ who:"user", text:String(text || "") });
            var input = document.getElementById("chatInput");
            if(input) input.value = "";
            if(typeof renderChatMessages === "function") renderChatMessages();
            if(input) input.focus();
          }catch(e){}
          say(out);
          return;
        }
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
  wrapped.__everyday = 1;
  window.sendChat = wrapped;
})();

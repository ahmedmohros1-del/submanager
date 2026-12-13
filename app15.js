/* رسالة أوضح لما حد يبعت دفعة لعميل مالوش أي باقي.
   النص القديم كان بيقول «معندوش اشتراك ولا عليه أي باقي مبيعات… اكتب
   الخدمة والسعر»، وده مش مفهوم لو اللي بيدفعه مش اشتراك. بنستبدله بنص
   محايد (من غير تذكير أو تأنيث) بيقول الخيارين بوضوح. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  var PAT = /^(.+?)\s+معندوش اشتراك ولا عليه أي باقي مبيعات\.\s*الدفعة\s+([\d,.٠-٩]+)\s+جنيه\s+دي على إيه؟\s*اكتب الخدمة والسعر\.?$/;
  /* «سارة مفيش عليه أي باقي (0 جنيه)، دافع كل حاجة» — تذكير في غير محله
     لعميلة، ونفس الجملة بتتقال لكل عميل. بنحوّلها لصيغة محايدة. */
  var PAT2 = /^(.+?)\s+مفيش عليه أي باقي\s*\(([^)]+)\)،\s*دافع كل حاجة\s*✅?$/;

  function rewrite(text){
    var m = String(text || "").match(PAT);
    if(!m) return "";
    var name = m[1].trim(), amount = m[2];
    return "مفيش على " + name + " اشتراك ولا باقي مبيعات. الدفعة " + amount +
      " جنيه دي على إيه؟ لو اشتراك جديد اكتب الخدمة والسعر، ولو دفعة زيادة قولي وأنا أسجلها.";
  }
  function rewriteClear(text){
    var m = String(text || "").match(PAT2);
    if(!m) return "";
    return "مفيش على " + m[1].trim() + " أي باقي (" + m[2].trim() + ")، كله متدفع ✅";
  }


  /* عدّ بالعربي: «عندك 4 عميل» غلط، الصح «4 عملاء». و«منهم 1 اشتراكهم
     شغال» الصح «منهم واحد اشتراكه شغال». */
  function arCount(n, one, two, few){
    var v = parseInt(n, 10);
    if(v === 1) return one + " واحد";
    if(v === 2) return two;
    if(v >= 3 && v <= 10) return v + " " + few;
    return v + " " + one;
  }
  function fixCounts(text){
    var s = String(text || "");
    var before = s;
    s = s.replace(/عندك\s+(\d+)\s+عميل(?![\u0621-\u064A])/g, function(m, n){
      return "عندك " + arCount(n, "عميل", "عميلين", "عملاء");
    });
    s = s.replace(/منهم\s+1\s+اشتراكهم\s+شغال/g, "منهم واحد اشتراكه شغال");
    return s === before ? "" : s;
  }


  /* «مين دفع أكتر النهاردة» كان بيتفهم كسؤال عن اشتراكات بتخلص النهاردة،
     والرد يطلع «مفيش عملاء موعدهم يخلص النهارده». بنحسبها من المدفوعات. */
  function topPayerAnswer(text){
    if(typeof financeSalesRows !== "function" || typeof normalizeChatText !== "function") return "";
    var q = normalizeChatText(text);
    if(!/(^|\s)مين(\s|$)/.test(q) || !/دفع/.test(q) || !/(اكتر|اكثر)/.test(q)) return "";
    var todayOnly = /النهارده|اليوم/.test(q);
    var today = (typeof todayStr === "function") ? todayStr() : "";
    var by = {};
    financeSalesRows().forEach(function(r){
      if(todayOnly && String(r.date || "") !== today) return;
      var name = String(r.customer || "").trim();
      if(!name) return;
      by[name] = (by[name] || 0) + (Number(r.paid) || 0);
    });
    var best = "", bestVal = 0;
    Object.keys(by).forEach(function(n){ if(by[n] > bestVal){ best = n; bestVal = by[n]; } });
    if(!best) return todayOnly ? "مفيش حد دفع النهاردة." : "مفيش مدفوعات مسجلة لسه.";
    return "أكتر واحد بيدفع " + (todayOnly ? "النهاردة" : "على كل السجلات") + ": " + best +
      " — " + bestVal + " جنيه.";
  }

  window.sendChat = function(){
    var n0 = 0;
    try{ n0 = (typeof chatMessages !== "undefined" && chatMessages) ? chatMessages.length : 0; }catch(e){}
    /* سؤال «مين دفع أكتر» بياخد إجابة محسوبة قبل أي مسار تاني. */
    try{
      var top = topPayerAnswer(arguments[0]);
      if(top){
        chatMessages.push({ who: "bot", text: top });
        if(typeof renderChatMessages === "function") renderChatMessages();
        return;
      }
    }catch(e){}
    var out = orig.apply(this, arguments);
    try{
      if(typeof chatMessages === "undefined" || !chatMessages) return out;
      var changed = false;
      for(var i = n0; i < chatMessages.length; i++){
        var m = chatMessages[i];
        if(!m || m.who !== "bot" || !m.text) continue;
        var fixed = rewrite(m.text) || rewriteClear(m.text) || fixCounts(m.text);
        if(fixed){ m.text = fixed; changed = true; }
      }
      if(changed && typeof renderChatMessages === "function") renderChatMessages();
    }catch(e){}
    return out;
  };
})();

/* قاعدتين اتفقنا عليهم:
   ١) «نت» = خدمة الإنترنت لو جت في بيع/اشتراك مع عميل أو مبلغ، وبتفضل
      مصروف لو الجملة مصروف («صرفت ١٠٠ نت»). لو الجملة تنفع الاتنين، نسأل.
   ٢) «دفع ١٥٠» أو «دفع الباقي» بعد بيع/بطاقة دفع/سؤال عن رصيد بتتربط
      بالعميل اللي في الدور اللي فات، ولو أكتر من عميل اتسمى نسأل مين. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  /* «نت» كاسم خدمة، مع الاحتفاظ بمعناها كمصروف */
  try{
    if(typeof AI_SERVICE_WORDS !== "undefined" && AI_SERVICE_WORDS.push){
      AI_SERVICE_WORDS.push(["نت", "انترنت", "internet"], "انترنت");
    }
  }catch(e){}

  var lastCustomers = [];

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  /* كل أسماء العملاء اللي اتقالت في الرسالة، مش أول واحد بس، عشان لو
     أكتر من عميل اتسمى في الدور اللي فات نسأل قبل ما نربط الدفعة. */
  function namesIn(text){
    var q = norm(text), out = [];
    try{
      (state.customers || []).forEach(function(c){
        var n = norm(c.name);
        if(n && q.indexOf(n) >= 0 && out.indexOf(c.name) < 0) out.push(c.name);
      });
    }catch(e){}
    return out;
  }
  function pushBot(text){
    try{
      chatMessages.push({ who: "bot", text: text });
      if(typeof renderChatMessages === "function") renderChatMessages();
    }catch(e){}
  }
  function barePayment(text){
    var q = norm(text);
    return /^(دفع|دفعت|خد|خدت|سدد|استلمت)\s+(الباقي|الباقى|\d{1,6})\s*$/.test(q);
  }
  /* «دفع الباقي» = دفع كل الباقي، والتطبيق بيفهم الصيغة دي لو فيها «كله» */
  function withRestWord(text){
    var s = String(text || "");
    if(/(^|\s)(الباقي|الباقى)(\s|$)/.test(norm(s)) && !/(كله|كلو|كامله)/.test(norm(s))){
      return s.replace(/(الباقي|الباقى)/, "$1 كله");
    }
    return s;
  }
  function netWord(text){
    var q = norm(text);
    if(!/(^|\s)نت(\s|$)/.test(q)) return "";
    var expense = /(صرفت|مصروف|مصاريف|دفعت\s+للمزود)/.test(q);
    var act = /(بيع|بعت|سجل|اشترك|اشتراك|جدد|ضيف|على|لـ|ل)/.test(q);
    var money = /\d/.test(q);
    if(expense) return "expense";
    if(act && money) return "sale";
    if(money) return "ask";
    return "";
  }

  window.sendChat = function(text){
    var original = String(text == null ? "" : text);
    try{
      var net = netWord(original);
      if(net === "ask"){
        pushBot("«نت» ده بيع ولا مصروف؟ اكتب «سجل بيع … نت» أو «صرفت … نت» وأنا أسجله صح.");
        return;
      }
    }catch(e){}
    try{
      if(barePayment(original)){
        if(lastCustomers.length > 1){
          pushBot("الدفعة دي لمين؟ " + lastCustomers.join(" ولا ") + "؟");
          return;
        }
        if(lastCustomers.length === 1){
          var bound = lastCustomers[0] + " " + withRestWord(original);
          var out = orig.call(this, bound);
          try{
            for(var i = chatMessages.length - 1; i >= 0; i--){
              var m = chatMessages[i];
              if(m && m.who === "user" && m.text === bound){ m.text = original; break; }
            }
            if(typeof renderChatMessages === "function") renderChatMessages();
          }catch(e){}
          lastCustomers = namesIn(bound);
          return out;
        }
      }
    }catch(e){}
    var res = orig.apply(this, arguments);
    try{ lastCustomers = namesIn(original); }catch(e){ lastCustomers = []; }
    return res;
  };
})();

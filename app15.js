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

  window.sendChat = function(){
    var n0 = 0;
    try{ n0 = (typeof chatMessages !== "undefined" && chatMessages) ? chatMessages.length : 0; }catch(e){}
    var out = orig.apply(this, arguments);
    try{
      if(typeof chatMessages === "undefined" || !chatMessages) return out;
      var changed = false;
      for(var i = n0; i < chatMessages.length; i++){
        var m = chatMessages[i];
        if(!m || m.who !== "bot" || !m.text) continue;
        var fixed = rewrite(m.text) || rewriteClear(m.text);
        if(fixed){ m.text = fixed; changed = true; }
      }
      if(changed && typeof renderChatMessages === "function") renderChatMessages();
    }catch(e){}
    return out;
  };
})();

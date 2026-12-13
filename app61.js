/* بند ٤ من قائمة أحمد: لما العميل عليه باقي اشتراك وباقي مبيعات، البوت
   بيسأل الدفعة على إيه. الرد «اشتراك» أو «بيع» بيكمّل نفس الدفعة ببطاقة
   تأكيد، بدل ما يفتح طلب جديد. الاختيار بيتمسح بعد ٥ دقايق أو أول رسالة
   تانية، ومفيش أي كتابة قبل ما أحمد يضغط تنفيذ. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app61) return;
  window.__app61 = 1;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;
  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function card(text, action, label){
    var id = (typeof uid === "function") ? uid() : "a" + Date.now() + Math.random();
    chatMessages.push({ who:"bot", text:text, action:action, actionId:id,
      actionState:"pending", confirmLabel:label || "تنفيذ" });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function choiceOf(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q || q.split(" ").length > 3) return "";
    if(/^(اشتراك|الاشتراك|علي الاشتراك|على الاشتراك|دفع الاشتراك|للاشتراك)$/.test(q)) return "sub";
    if(/^(بيع|البيع|علي البيع|على البيع|دفع البيع|للمبيعات|مبيعات)$/.test(q)) return "sale";
    return "";
  }
  window.sendChat = function(text){
    try{
      var ch = window.__smPayChoice;
      if(ch){
        var fresh = (Date.now() - (ch.at || 0)) < 5 * 60 * 1000;
        var pick = choiceOf(text);
        window.__smPayChoice = null;
        if(fresh && pick && typeof prepareChatAction === "function"){
          var raw = pick === "sub"
            ? { type:"record_payment", customer:ch.customer, amount:ch.amount,
                platform:ch.platformName || "", payTarget:"sub" }
            : { type:"sale_payment", customer:ch.customer, amount:ch.amount,
                service:ch.platformName || "" };
          var prep = prepareChatAction(raw);
          if(prep && prep.ok){ card(prep.summary, prep.action); return; }
          if(prep && prep.text){
            chatMessages.push({ who:"bot", text:prep.text });
            if(typeof renderChatMessages === "function") renderChatMessages();
            return;
          }
        }
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

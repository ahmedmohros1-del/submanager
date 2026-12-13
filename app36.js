/* مبالغ فيها كسر (١٥٠.٥): البارسر بيقرا ١٥٠ بس، فإما بنحط القيمة
   الحقيقية في الحركة (البيع والمصروف)، أو بنسأل بدل ما نسجّل رقم غلط
   (الدفعات، لأن مسارها مش بياخد الكسر). */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function say(text){
    chatMessages.push({ who:"bot", text:text });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  /* مبلغ فيه كسر زي «بعت ١٥٠.٥ لسارة نت»: البارسر بياخد ١٥٠ ويرمي الكسر،
     فبنحفظ القيمة الحقيقية ونحطها في الحركة قبل ما البطاقة تظهر. */
  var pendingDec = null;
  function toAscii(s){
    return String(s == null ? "" : s)
      .replace(/[\u0660-\u0669]/g, function(c){ return "٠١٢٣٤٥٦٧٨٩".indexOf(c); })
      .replace(/[\u06F0-\u06F9]/g, function(c){ return "۰۱۲۳۴۵۶۷۸۹".indexOf(c); });
  }
  function decOf(text){
    var all = String(text || "").match(/\d{1,6}[.,]\d{1,2}/g) || [];
    if(all.length !== 1) return null;
    var m = /^(\d{1,6})[.,](\d{1,2})$/.exec(all[0]);
    if(!m) return null;
    var cents = (m[2] + "0").slice(0, 2);
    return { int: Number(m[1]), value: Number(m[1] + "." + cents) };
  }
  if(typeof window.aiEmitAction === "function" && !window.aiEmitAction.__dec){
    var emitOrig = window.aiEmitAction;
    var emitNew = function(act){
      try{
        if(pendingDec && act && typeof act === "object"){
          ["amount", "paid", "paidAmount", "price", "renewalCost", "cost"].forEach(function(k){
            if(act[k] != null && Number(act[k]) === pendingDec.int) act[k] = pendingDec.value;
          });
        }
      }catch(e){}
      return emitOrig.apply(this, arguments);
    };
    emitNew.__dec = 1;
    window.aiEmitAction = emitNew;
  }

  /* نفس التصحيح لكن على مستوى الحركة النهائية، عشان كل المسارات
     (البيع، الدفع، المصروف) تعدّي من هنا. */
  if(typeof window.processBotReply === "function" && !window.processBotReply.__dec){
    var pbOrig = window.processBotReply;
    var pbNew = function(msg, body){
      try{
        if(pendingDec && typeof body === "string" && body.indexOf("[[ACTION]]") >= 0){
          body = body.replace(/\[\[ACTION\]\]([\s\S]*?)\[\[\/ACTION\]\]/, function(all, js){
            try{
              var act = JSON.parse(js);
              ["amount", "paid", "paidAmount", "price", "renewalCost", "cost"].forEach(function(k){
                if(act[k] != null && Number(act[k]) === pendingDec.int) act[k] = pendingDec.value;
              });
              return "[[ACTION]]" + JSON.stringify(act) + "[[/ACTION]]";
            }catch(e){ return all; }
          });
        }
      }catch(e){}
      return pbOrig.call(this, msg, body);
    };
    pbNew.__dec = 1;
    window.processBotReply = pbNew;
  }

  window.sendChat = function(text){
    try{
      var q = norm(text);
      /* كسر في المبلغ: بنشيله من النص وبنرجّعه في الحركة */
      pendingDec = null;
      if(/(بعت|بيع|دفع|دفعت|مصروف|مصاريف|اشتريت|شريت|سعر|اشتراك|جدد|تجديد|خد|خدت|سدد|استلمت|حول)/.test(q)){
        var d = decOf(toAscii(text));
        /* الدفعات بتمشي في مسار تاني مش بياخد الكسر، فبنسأل بدل ما
           نسجّل رقم غلط من غير ما حد ياخد باله. */
        if(d && d.value > d.int &&
           /(^|\s)(دفع|دفعت|سدد|استلمت|خدت|خد|حول|دفعه|دفعة)(\s|$)/.test(q) &&
           !/(بعت|بيع|اشتريت|شريت|مصروف|مصاريف)/.test(q)){
          say("الدفعات عندي بالجنيه الصحيح بس، فـ" + d.value + " مش هتتسجل صح. اكتبها " +
            d.int + " ولا " + (d.int + 1) + "؟");
          return;
        }
        if(d && d.value > d.int){
          pendingDec = d;
          var fixed = String(text).replace(/([\u0660-\u06690-9]{1,6})[.,]([\u0660-\u06690-9]{1,2})/g, "$1");
          return orig.call(this, fixed);
        }
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

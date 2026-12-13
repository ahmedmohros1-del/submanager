/* تلات صيغ يومية كانت بتتفهم غلط:
   «غير مبلغ مصروف الإعلانات لـ ٢٠٠» كانت بتعمل مصروف جديد باسم غريب،
   «دفعت ١٠٠ لحساب نتفليكس» كانت بتفتكر «لحساب» اسم عميل،
   و«سعر نتفليكس كام» مكانش بيرد بسعر الباقة. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }

  function fixPhrasing(text){
    var s = String(text == null ? "" : text);
    var before = s;
    /* الأرقام العربي بتتحول لأرقام عادية للتحليل بس، والنص المعروض بيرجع زي ما هو */
    s = s.replace(/[٠-٩]/g, function(c){ return String("٠١٢٣٤٥٦٧٨٩".indexOf(c)); });
    s = s.replace(/(^|\s)(غير|غيّر)\s+(مبلغ\s+)?مصروف\s+/g, "$1عدل مصروف ");
    s = s.replace(/دفعت\s+(\d+)\s+لحساب\s+(.+?)\s*$/g, "دفعت للمزود $1 $2");
    return s === before ? "" : s;
  }

  /* سعر خدمة: من الباقات المسجلة في التطبيق */
  function priceAnswer(text){
    var q = norm(text);
    if(!/(سعر|بكام|بكام|تمن)/.test(q)) return "";
    if(/عميل|عليه|عليها|دفع/.test(q)) return "";
    var name = "";
    try{
      if(typeof aiMatchService === "function") name = aiMatchService(q) || "";
    }catch(e){}
    if(!name){
      (state.platforms || []).forEach(function(pl){
        var n = norm(pl.name);
        if(n && q.indexOf(n) >= 0 && !name) name = pl.name;
      });
    }
    if(!name) return "";
    var plat = (state.platforms || []).filter(function(pl){ return norm(pl.name) === norm(name); })[0];
    if(!plat) return "";
    var plans = (plat.plans || []).filter(function(pl){ return typeof num === "function" ? num(pl.price) > 0 : true; });
    if(!plans.length) return "مفيش سعر مسجل لباقة " + plat.name + " لسه. تقدر تضيفه من شاشة المنصات.";
    var mny = (typeof money === "function") ? money : function(v){ return v + " جنيه"; };
    var parts = plans.map(function(pl){
      var dur = pl.durUnit === "days" ? (pl.durValue + " يوم") : (pl.durValue + " شهر");
      return mny(num(pl.price)) + " (" + (pl.name || dur) + ")";
    });
    return "سعر " + plat.name + ": " + parts.join("، ") + ".";
  }

  window.sendChat = function(text){
    try{
      var p = priceAnswer(text);
      if(p){
        chatMessages.push({ who: "bot", text: p });
        if(typeof renderChatMessages === "function") renderChatMessages();
        return;
      }
    }catch(e){}
    var fixed = "";
    try{ fixed = fixPhrasing(text); }catch(e){}
    if(fixed){
      var out = orig.call(this, fixed);
      try{
        for(var i = chatMessages.length - 1; i >= 0; i--){
          var m = chatMessages[i];
          if(m && m.who === "user" && m.text === fixed){ m.text = String(text); break; }
        }
        if(typeof renderChatMessages === "function") renderChatMessages();
      }catch(e){}
      return out;
    }
    return orig.apply(this, arguments);
  };
})();

/* لهجة مصرية في الضمائر + أسئلة إنجليزي بسيطة.
   ١) «خد منو ٢٠٠» بيتكتب فيها الضمير بـ«و» بدل «ه»، وكان التطبيق
      بيفتكر «خد منو» اسم عميل جديد. بنصلّح الكتابة قبل ما الرسالة
      تتفسر، من غير ما نغيّر أي حاجة تانية في الجملة.
   ٢) سؤال إنجليزي بسيط بيتحوّل لسؤال عربي وبيرد عليه نفس المحرك،
      فالأرقام تفضل من نفس المصدر. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;

  var PRONOUNS = [
    ["منو", "منه"], ["عنو", "عنه"], ["عليو", "عليه"], ["ليو", "ليه"],
    ["معو", "معه"], ["بتاعو", "بتاعه"], ["اديلو", "اديله"],
    ["دفعتلو", "دفعتله"], ["كلمو", "كلمه"]
  ];
  var payish = /(^|\s)(خد|خدت|دفع|دفعت|سدد|استلمت|حول|اديلو|اديله)(\s|$)/;

  function fixPronouns(text){
    var s = String(text || "");
    if(!payish.test(s)) return s;
    PRONOUNS.forEach(function(pair){
      var re = new RegExp("(^|\\s)" + pair[0] + "(?=\\s|$)", "g");
      s = s.replace(re, function(m, pre){ return pre + pair[1]; });
    });
    return s;
  }

  /* إنجليزي بسيط: بنترجم السؤال لصيغته العربية ونسأل نفس المحرك */
  var EN = [
    [/how many customers|number of customers|customers count|how many clients/, "كام عميل عندي"],
    [/how much (do|does) .*owe|total owed|who owes me|debts|how much is owed/, "كام اللي ليا عند العملاء"],
    [/how many accounts/, "عندي كام حساب رئيسي"],
    [/sales today|today'?s sales|how much did i sell today/, "كام مبيعاتي النهاردة"],
    [/profit today|today'?s profit/, "كام مكسبي النهاردة"],
    [/expenses today|today'?s expenses/, "كام مصروفاتي النهاردة"],
    [/^(hi|hello|hey|good morning|good evening)[\s!.]*$/, "أهلاً"]
  ];
  function englishQuestion(text){
    var raw = String(text || "").trim();
    if(!/^[A-Za-z0-9 ?!.,'"]+$/.test(raw)) return "";
    var q = raw.toLowerCase();
    for(var i = 0; i < EN.length; i++){
      if(EN[i][0].test(q)) return EN[i][1];
    }
    return "";
  }
  function answerEnglish(arabic){
    if(typeof answerQuestion !== "function") return false;
    var out = "";
    try{ out = answerQuestion(arabic, { fromEnglish: true }); }catch(e){ return false; }
    if(!out || typeof out !== "string") return false;
    try{
      chatMessages.push({ who: "bot", text: out });
      if(typeof renderChatMessages === "function") renderChatMessages();
    }catch(e){ return false; }
    return true;
  }

  window.sendChat = function(text){
    try{
      var arabic = englishQuestion(text);
      if(arabic && answerEnglish(arabic)) return;
    }catch(e){}
    var fixed = fixPronouns(text);
    if(fixed !== text){
      return orig.call(this, fixed);
    }
    return orig.apply(this, arguments);
  };
})();

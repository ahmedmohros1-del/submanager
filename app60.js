/* كلام يومي عن التجديد: «عايز أجدد لسارة» و«جدد لها» بعد سؤال عن عميل.
   المحلي بيفهم «جدد لسارة» و«جدد اشتراك سارة»، لكن «عايز أجدد …» كانت
   بتفتح بطاقة العميل بدل التجديد، و«جدد لها» كانت بتفتكر «لها» اسم عميل.
   هنا بنحوّل الصيغة قبل ما أي حاجة تانية تشوفها، وبس: مفيش أي تغيير في
   منطق التجديد نفسه، والتأكيد لسه مطلوب قبل أي كتابة. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app60) return;
  window.__app60 = 1;
  function norm(t){
    return (typeof normalizeChatText === "function") ? normalizeChatText(t) : String(t || "");
  }
  /* العميل اللي اتكلمنا عنه في الرسالة اللي فاتت */
  function ctxCustomerName(){
    try{
      if(typeof chatCtx === "undefined" || !chatCtx) return "";
      if(chatCtx.customerId){
        var c = findCustomer(chatCtx.customerId);
        if(c && c.name) return c.name;
      }
      var ids = chatCtx.subIds || [];
      if(ids.length === 1){
        var s = state.subscriptions.filter(function(x){ return x.id === ids[0]; })[0];
        if(s){
          var c2 = findCustomer(s.customerId);
          if(c2 && c2.name) return c2.name;
        }
      }
    }catch(e){}
    return "";
  }
  var PRONOUN = "(لها|له|لهم|ليها|ليه|لنفسه)";
  function rewrite(text){
    var raw = String(text == null ? "" : text);
    var n = norm(raw).replace(/\s+/g, " ").trim();
    if(!n) return raw;
    /* ١) «عايز/محتاج أجدد …» = أمر تجديد عادي */
    var m = n.match(/^(عايز|عاوز|محتاج|نفسي|ممكن|خليني)\s+(اجدد|جدد)(\s|$)/);
    if(m){
      n = ("جدد " + n.slice(m[0].length)).replace(/\s+/g, " ").trim();
    }
    /* ١ب) «عايز أحذف/أمسح …» = أمر حذف عادي */
    var del = n.match(/^(عايز|عاوز|محتاج|ممكن|نفسي|خليني)\s+(احذف|أحذف|امسح|أمسح|شيل)(\s|$)/);
    if(del) n = (del[2].replace("أ", "ا") + " " + n.slice(del[0].length)).replace(/\s+/g, " ").trim();
    /* ٢) ضمير بيرجع على العميل اللي لسه اتكلمنا عنه */
    var p = n.match(new RegExp("(^|\\s)(جدد)(\\s+(?:اشتراك|تجديد))?\\s*" + PRONOUN + "(\\s|$)"));
    if(p){
      var name = ctxCustomerName();
      if(name){
        var before = n.slice(0, p.index).trim();
        var after = n.slice(p.index + p[0].length).trim();
        n = ((before ? before + " " : "") + "جدد ل" + name + (after ? " " + after : "")).trim();
      } else {
        /* مفيش عميل واضح: نسأل بدل ما نخمّن */
        n = "جدد";
      }
    }
    if(n === norm(raw).replace(/\s+/g, " ").trim()) return raw;
    return n;
  }
  var orig = window.sendChat;
  if(typeof orig === "function"){
    window.sendChat = function(text){
      var t2 = text;
      try{ t2 = rewrite(text); }catch(e){ t2 = text; }
      return orig.call(this, t2);
    };
  }
})();

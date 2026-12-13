/* حارس أوامر البيع في رد الموديل. طول ما البوت بقى «الموديل أولًا»،
   بقى الرد بييجي من الموديل على طول، وساعات بيطلّع بطاقة بيع ببيانات
   محدش قالها (عميل مخترع، أو خدمة من عنده). القاعدة عند أحمد: اسأل
   بدل ما تخترع. فقبل أي بطاقة بيع من رد الموديل بنتأكد من تلاتة:
   فيه عميل مذكور، والعميل موجود في القايمة (أو بيتضاف في نفس الرد)،
   والخدمة اتقالت في كلام أحمد. اللي ناقص بيتحوّل لسؤال واحد قصير. */
(function(){
  if(typeof window === "undefined") return;
  var base = window.processBotReply;
  if(typeof base !== "function" || base.__saleGuard) return;
  function norm(t){
    return (typeof normalizeChatText === "function")
      ? normalizeChatText(t || "") : String(t || "");
  }
  /* آخر ٣ رسائل من أحمد: الخدمة ممكن تكون اتقالت في الدور اللي قبله
     («بيع لخالد ٤٠٠» وبعدها «لا خليها ٤٥٠»). */
  function userContext(){
    try{
      var out = [];
      for(var i = chatMessages.length - 1; i >= 0 && out.length < 3; i--){
        var m = chatMessages[i];
        if(m && m.who === "user" && !m.thinking && m.text) out.push(String(m.text));
      }
      return out.join(" / ");
    }catch(e){ return ""; }
  }
  function lastUser(){
    try{
      for(var i = chatMessages.length - 1; i >= 0; i--){
        var m = chatMessages[i];
        if(m && m.who === "user" && !m.thinking) return String(m.text || "");
      }
    }catch(e){}
    return "";
  }
  function serviceMentioned(text, service){
    var q = norm(text), s = norm(service);
    if(!s) return false;
    if(q.indexOf(s) >= 0) return true;
    /* «Netflix شهري» مقابل «نتفليكس»: أي كلمة معتبرة من الاسم كفاية */
    var words = s.split(/\s+/).filter(function(w){ return w.length > 2; });
    for(var i = 0; i < words.length; i++) if(q.indexOf(words[i]) >= 0) return true;
    /* أو اسم خدمة معروف اتقال في الكلام */
    var aliases = [];
    try{
      if(typeof AI_SERVICE_WORDS !== "undefined")
        for(var j = 0; j < AI_SERVICE_WORDS.length; j++){
          var ent = AI_SERVICE_WORDS[j];
          if(typeof ent === "string") aliases.push(ent);
          else if(ent && ent.length)
            for(var e2 = 0; e2 < ent.length; e2++)
              if(typeof ent[e2] === "string") aliases.push(ent[e2]);
        }
    }catch(e){}
    try{ (state.platforms || []).forEach(function(p){ aliases.push(p.name); }); }catch(e){}
    try{
      var learned = (typeof aiLearnServices === "function") ? aiLearnServices() : {};
      Object.keys(learned || {}).forEach(function(k){ aliases.push(k); });
    }catch(e){}
    for(var k = 0; k < aliases.length; k++){
      var a = norm(aliases[k]);
      if(a && a.length > 2 && q.indexOf(a) >= 0) return true;
    }
    return false;
  }
  function askify(t){
    var s = String(t || "").trim();
    if(!s) return "البيع ده لمين؟ اكتب اسم العميل.";
    if(!/[؟?]$/.test(s)) s += "؟";
    return s;
  }
  function blocksOf(raw){
    try{ return parseChatActionBlocks(String(raw || "")) || []; }catch(e){ return []; }
  }
  function saleProblem(raw, userText){
    var blocks = blocksOf(raw), newNames = [];
    blocks.forEach(function(b){
      if(!b || b.malformed) return;
      var a = null;
      try{ a = JSON.parse(String(b.content || "").trim()); }catch(e){ return; }
      if(!a || typeof a !== "object") return;
      if(a.type === "add_customer"){
        var nm = norm(a.name || "");
        if(nm) newNames.push(nm);
      }
    });
    for(var i = 0; i < blocks.length; i++){
      var b = blocks[i];
      if(!b || b.malformed) continue;
      var a = null;
      try{ a = JSON.parse(String(b.content || "").trim()); }catch(e){ continue; }
      if(!a || a.type !== "add_sale") continue;
      var cust = String(a.customer == null ? "" : a.customer).trim();
      if(!cust) return "البيع ده لمين؟ اكتب اسم العميل.";
      try{
        var mc = matchCustomerForAction(cust);
        var known = !!(mc && mc.customer);
        if(!known && newNames.indexOf(norm(cust)) >= 0) known = true;
        /* اسم دلع اتعلّم قبل كده («أبو حمزة = خالد») */
        if(!known){
          try{
            var nick = norm(cust);
            var learned = (state.learn && state.learn.customers) ? state.learn.customers : {};
            if(learned[nick] && findCustomer(learned[nick])) known = true;
          }catch(e){}
        }
        /* أو الاسم جوه اسم عميل معروف (أبو حمزة / حمزة) */
        if(!known){
          try{
            var cn = norm(cust);
            if(cn.length >= 3) (state.customers || []).forEach(function(c){
              var nm = norm(c.name || "");
              if(nm.length >= 3 && (cn.indexOf(nm) >= 0 || nm.indexOf(cn) >= 0)) known = true;
            });
          }catch(e){}
        }
        if(!known && mc && mc.question) return askify(mc.question);
      }catch(e){}
      if(!serviceMentioned(userText, a.service))
        return "البيع ده لخدمة أو باقة إيه؟";
    }
    return "";
  }
  function guarded(msg, raw){
    /* الحارس ده لردود الموديل بس. المسار المحلي (مفيش مفتاح، أو الاحتياطي
       اللي app49 بيناديه) عنده تحقّقه الخاص، ومينفعش نتدخّل فيه. */
    try{
      if(window.__smNoUserEcho) return base.apply(this, arguments);
      if(!(window.SM_hasModelKey && window.SM_hasModelKey())) return base.apply(this, arguments);
    }catch(e){}
    var problem = "";
    try{ problem = saleProblem(raw, userContext() || lastUser()); }catch(e){ problem = ""; }
    if(problem){
      msg.text = problem;
      try{ delete msg.thinking; msg.__smGuardQ = 1; }catch(e){}
      return;
    }
    return base.apply(this, arguments);
  }
  guarded.__saleGuard = 1;
  window.processBotReply = guarded;
  /* حارس الرد: وهو شايف سؤال محدد من الحارس مبيزوّدش عليه كلام، وطول ما
     فيه مفتاح مبيناديش المفسّر المحلي (اللي كان بيحوّل «سجل بيع لخالد…»
     لسؤال مدة من عنده). */
  var guardBase = window.aiGuardReply;
  if(typeof guardBase === "function" && !guardBase.__saleGuard){
    var guardNew = function(placeholder){
      try{ if(placeholder && placeholder.__smGuardQ) return ""; }catch(e){}
      var modelOn = false;
      try{ modelOn = !!(window.SM_hasModelKey && window.SM_hasModelKey()); }catch(e){}
      if(!modelOn) return guardBase.apply(this, arguments);
      var saved = window.aiCompoundAddRun;
      window.aiCompoundAddRun = function(){ return false; };
      try{ return guardBase.apply(this, arguments); }
      finally{ window.aiCompoundAddRun = saved; }
    };
    guardNew.__saleGuard = 1;
    window.aiGuardReply = guardNew;
  }
})();

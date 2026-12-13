/* مصروف بكلام: «عايز أضيف مصروف إيجار ٢٠٠٠» كان بيسجل الاسم «عايز اضيف ايجار»،
   و«امسح آخر مصروف» كان بيرد محتاج مفتاح البوت. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;
  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function n(v){ return Number(v) || 0; }
  function card(text, action, danger, label){
    var id = (typeof uid === "function") ? uid() : "a" + Date.now() + Math.random();
    chatMessages.push({ who:"bot", text:text, action:action, actionId:id,
      actionState:"pending", danger:!!danger, confirmLabel:label || "تنفيذ" });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function say(text){
    chatMessages.push({ who:"bot", text:text, source:"local" });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  var exOrig = window.executeChatAction;
  if(typeof exOrig === "function"){
    window.executeChatAction = function(action){
      if(action && action.type === "delete_last_expense"){
        var found = (state.expenses || []).filter(function(e){ return e.id === action.expenseId; })[0];
        if(!found || n(found.amount) !== n(action.amount))
          throw new Error("المصروف ده اتغيّر من ساعة ما البطاقة ظهرت، فمنفّذتش حاجة. اطلب المسح تاني.");
        state.expenses = (state.expenses || []).filter(function(e){ return e.id !== action.expenseId; });
        return "اتمسح مصروف «" + (found.title || "مصروف") + "» بـ " + money(found.amount) + " ✅";
      }
      return exOrig.apply(this, arguments);
    };
  }
  window.sendChat = function(text){
    try{
      var q = norm(text);
      /* امسح آخر مصروف */
      if(/(امسح|احذف|شيل)\s+(اخر|آخر)\s+(مصروف|مصاريف)/.test(q)){
        var exps = (state.expenses || []).slice().sort(function(a, b){
          return String(b.date).localeCompare(String(a.date));
        });
        if(!exps.length){ say("مفيش مصاريف مسجلة تمسحها."); return; }
        var e = exps[0];
        card("⚠️ أمسح آخر مصروف؟\nالاسم: " + (e.title || "مصروف") + "\nالمبلغ: " + money(e.amount) +
          "\nالتاريخ: " + (typeof fmtDate === "function" ? fmtDate(e.date) : e.date),
          { type:"delete_last_expense", expenseId: e.id, amount: n(e.amount) }, true, "امسح");
        return;
      }
      /* مصروف بكلام: بنشيل كلمات الأمر من الاسم */
      var m = /(مصروف|مصاريف)/.test(q) &&
        q.match(/^(?:عايز|عاوز|محتاج|ممكن)?\s*(?:اضيف|أضيف|اسجل|أسجل|سجل|ضيف)\s+(?:لي\s+)?(?:مصروف|مصاريف)?\s*(.+?)\s+(\d{1,6})\s*$/);
      if(m && typeof aiEmitAction === "function" && !/(بيع|بعت|اشتراك|دفع|جدد)/.test(q)){
        var title = m[1].replace(/^(مصروف|مصاريف)\s+/, "").replace(/\s+/g, " ").trim();
        if(!title) return orig.apply(this, arguments);
        aiEmitAction({ type:"add_expense", title: title, amount: parseInt(m[2], 10) });
        return;
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

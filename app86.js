/* app86: قرار طلب تخفيض، عدد الاشتراكات المباعة لمنصة، عملاء على أكتر من منصة،
   مواعيد انتهاء الاشتراكات، دخل الخزنة النهاردة، وملاحظة على عميل.
   بيتحمّل قبل app77. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app86) return;
  window.__app86 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){ try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }catch(e){ return String(t||""); } }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function fmtD(d){ try{ return (typeof fmtDate === "function") ? fmtDate(d) : String(d||""); }catch(e){ return String(d||""); } }
  function today(){ try{ return (typeof todayStr === "function") ? todayStr() : new Date().toISOString().slice(0,10); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function subOf(c){ return (state.subscriptions || []).filter(function(x){ return x.customerId === c.id && String(x.status||"") !== "cancelled"; }); }
  function platOf(x){ var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0]; return (p && p.name) || x.platformName || ""; }
  function salesOf(c){ return (state.sales || []).filter(function(x){ return norm(x.customerName||"") === norm(c.name); }); }
  function findCust(q){ var hit=null; customers().forEach(function(c){ if(!hit && q.indexOf(norm(c.name))>=0) hit=c; }); return hit; }
  function daysLeft(s){
    try{ return Math.round((new Date(String(s).slice(0,10) + "T00:00:00") - new Date(today() + "T00:00:00")) / 86400000); }catch(e){ return 0; }
  }
  var AL = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function platKey(q){ var hit=null; Object.keys(AL).forEach(function(k){ if(!hit && q.indexOf(norm(k))>=0) hit=AL[k]; }); return hit; }
  function platformByKey(key){
    return (state.platforms || []).filter(function(pp){
      var n = norm(pp.name||"");
      return n.indexOf(key)>=0 || key.indexOf(n)>=0;
    })[0] || null;
  }

  function answer(text){
    var q = norm(text).replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); }).replace(/\s+/g," ").trim();
    if(!q) return "";

    /* ١) ملاحظة على عميل */
    var noteM = q.match(/(?:ضيف|اضف|أضف|سجل|حط)\s*(?:لي)?\s*(?:ملاحظ[هة]|نوت[هة])\s*(?:علي|على)?\s*([\u0600-\u06FF]{2,15})\s*(?:ان|إن|انه|إنه|أنه|بأن|انه)\s*(.+)$/);
    if(noteM && typeof aiEmitAction === "function"){
      var cNote = findCust(noteM[1]) || findCust(q);
      var noteTxt = String(noteM[2]||"").trim();
      if(cNote && noteTxt){
        try{ aiEmitAction({ type:"edit_customer", customer:cNote.name, notes:noteTxt }); }catch(e){}
        return "عملتلك بطاقة تعديل على " + cNote.name + " بملاحظة: «" + noteTxt + "». أكّدها وأنا أسجلها.";
      }
    }

    /* ٢) قرار طلب تخفيض */
    var disc = q.match(/([\u0600-\u06FF]{2,15})?\s*(?:عايز[هة]?|عاوز|عايزين|بتطلب|بيطلب|طالب[هة]?)\s*(?:تخفض|يخفض|تقلل|يقلل|ينزل|ينزّل|خصم)\s*(\d{1,5})/);
    if(disc && /(اوافق|أوافق|موافق|تنصح|رأيك|رايك|اعمل ايه|أعمل إيه|ولا)/.test(q)){
      var cDis = findCust(q) || (disc[1] ? findCust(disc[1]) : null);
      var cut = parseInt(disc[2],10);
      if(cDis && cut > 0){
        var sDis = subOf(cDis)[0];
        if(sDis){
          var oldP = +sDis.price||0, newP = Math.max(0, oldP - cut), costD = +sDis.cost||0;
          var lostM = oldP - newP;
          return "لو وافقت لـ " + cDis.name + " بتخفيض " + money(cut) + " على " + platOf(sDis) + ":\n" +
            "• السعر يبقى " + money(newP) + " بدل " + money(oldP) + ".\n" +
            "• مكسبك من الاشتراك يبقى " + money(newP - costD) + " (كان " + money(oldP - costD) + ").\n" +
            "• الخسارة " + money(lostM) + " في الشهر (" + money(lostM * 12) + " في السنة).\n" +
            (newP - costD > 0 ? "الهامش لسه موجب، فالقرار قرارك — لو عايز تكافئه على التجديد مفيش مشكلة." : "⚠️ كده هتخسر على الاشتراك، فبلاش تخفيض بالرقم ده.");
        }
      }
    }

    /* ٣) عدد الاشتراكات المباعة لمنصة الشهر ده */
    if(/(بعت|بعتت|بعتوا|مبيعات)\s*(كام)?\s*(اشتراك|اشتراكات)/.test(q) || /(كام اشتراك)\s*(بعت|اتباع)/.test(q)){
      var keyS = platKey(q);
      var ymS = today().slice(0,7);
      var salesS = (state.sales || []).filter(function(x){
        if(String(x.date||"").slice(0,7) !== ymS) return false;
        if(!keyS) return true;
        return norm(x.service||"").indexOf(keyS) >= 0;
      });
      var subsS = (state.subscriptions || []).filter(function(x){
        if(String(x.start||"").slice(0,7) !== ymS) return false;
        if(!keyS) return true;
        return norm(platOf(x)).indexOf(keyS) >= 0;
      });
      var pname = keyS ? ((platformByKey(keyS) || {}).name || keyS) : "";
      var cnt = salesS.length + subsS.length;
      var totalS = 0;
      salesS.forEach(function(x){ totalS += (+x.amount||0); });
      return "الشهر ده (" + ymS + ")" + (keyS ? " في " + pname : "") + ": " + cnt + " اشتراك/بيعة مسجلة" +
        (salesS.length ? "، مبيعاتها " + money(totalS) : "") + ".";
    }

    /* ٤) عملاء مشتركين في أكتر من منصة */
    if(/(اكتر|أكتر)\s*من\s*(منص[هة]|واحد[هة]|منصتين)/.test(q) && /(مشترك|عملاء|عميل)/.test(q)){
      var multi = [];
      customers().forEach(function(c){
        var keys = {};
        subOf(c).forEach(function(x){ keys[norm(platOf(x))] = 1; });
        var n = Object.keys(keys).length;
        if(n > 1) multi.push({ n:c.name, k:Object.keys(keys).join("، ") });
      });
      if(multi.length){
        return "مشتركين في أكتر من منصة (" + multi.length + "):\n" +
          multi.map(function(x){ return "• " + x.n + " — " + x.k; }).join("\n");
      }
      return "مفيش عميل مشترك في أكتر من منصة دلوقتي — كل عميل على منصة واحدة.";
    }

    /* ٥) مواعيد انتهاء الاشتراكات */
    if(/(بتخلص|بتنتهي|بينتهي|بتنتهى)\s*(يوم|امتى|إمتى|فين|امتي)/.test(q) && /(اشتراكات|اشتراك|حسابات)/.test(q)){
      var rows = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var c = customers().filter(function(cc){ return cc.id === x.customerId; })[0];
        rows.push({ n:(c ? c.name : "عميل"), p:platOf(x), e:x.end, d:daysLeft(x.end) });
      });
      (state.accounts || []).forEach(function(a){
        if(String(a.status||"active") === "archived") return;
        rows.push({ n:"حساب " + (a.name || "رئيسي"), p:a.platformName || "", e:a.end, d:daysLeft(a.end) });
      });
      if(!rows.length) return "مفيش اشتراكات أو حسابات مسجلة بمواعيد انتهاء.";
      rows.sort(function(a,b){ return a.d - b.d; });
      return "مواعيد الانتهاء:\n" + rows.map(function(r){
        return "• " + r.n + (r.p ? " (" + r.p + ")" : "") + " — " + fmtD(r.e) + (r.d >= 0 ? " (باقي " + r.d + " يوم)" : " (خلص من " + Math.abs(r.d) + " يوم)");
      }).join("\n");
    }

    /* ٦) دخل الخزنة النهاردة */
    var payCount = (q.match(/دفع|دفعت|سدد|حول/g) || []).length;
    if(payCount < 2 && (/(الخزن[هة]|الخزنه|الكاش)\s*(النهارده|النهاردة|اليوم)/.test(q) || /(دخل|اتحصّل|اتحصل|محصّل|محصل)\s*(النهارده|النهاردة|اليوم)/.test(q))){
      var t0 = today();
      var inToday = 0, rowsT = [];
      (state.sales || []).forEach(function(x){
        if(String(x.date||"").slice(0,10) === t0 && (+x.paid||0) > 0){ inToday += (+x.paid||0); rowsT.push(x.customerName + " " + money(+x.paid||0)); }
      });
      (state.expenses || []).forEach(function(e){
        if(String(e.date||"").slice(0,10) === t0) inToday -= (+e.amount||0);
      });
      return "النهاردة (" + fmtD(t0) + "): " + (inToday === 0 ? "مفيش حركة فلوس مسجلة" : money(inToday)) +
        (rowsT.length ? "\n• " + rowsT.join("\n• ") : "") + ".";
    }

    return "";
  }

  window.sendChat = function(text){
    try{
      var a = answer(text);
      if(a){
        chatMessages.push({ who:"bot", text:a, source:"local" });
        if(typeof renderChatMessages === "function") renderChatMessages();
        if(typeof persist === "function") persist();
        return;
      }
    }catch(e){}
    return chain.apply(this, arguments);
  };
})();

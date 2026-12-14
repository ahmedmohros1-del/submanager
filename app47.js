/* أسئلة شغل تانية: آخر مصروف، اشتراكات عميل معيّن، تقرير سريع، وإيه اللي
   ناقص النهاردة. كلها قراءة من البيانات من غير أي تعديل. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;
  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function say(text){
    chatMessages.push({ who:"bot", text:text, source:"local" });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function n(v){ return Number(v) || 0; }
  function dayDiff(a, b){
    try{
      var d1 = new Date(a + "T00:00:00"), d2 = new Date(b + "T00:00:00");
      return Math.round((d1 - d2) / 86400000);
    }catch(e){ return 0; }
  }
  window.sendChat = function(text){
    try{
      var q = norm(text);
      var today = (typeof todayStr === "function") ? todayStr() : "";
      /* آخر مصروف */
      if(/(اخر|آخر)\s+(مره|مرة)\s+(سجلت|صرفت|دفعت)/.test(q) && /مصروف|مصاريف/.test(q)){
        var exps = (state.expenses || []).slice().sort(function(a, b){ return String(b.date).localeCompare(String(a.date)); });
        if(!exps.length){ say("مسجلتش مصاريف لسه."); return; }
        var e = exps[0];
        say("آخر مصروف: " + (e.title || "مصروف") + " بـ " + money(e.amount) + " يوم " +
          (typeof fmtDate === "function" ? fmtDate(e.date) : e.date) + ".");
        return;
      }
      /* اشتراكات عميل معيّن */
      if(/كام\s+اشتراك/.test(q) && /عميل|عند|عندها|عنده/.test(q)){
        var who = null;
        try{
          (state.customers || []).forEach(function(c){
            var cn = norm(c.name);
            if(!who && cn && q.indexOf(cn) >= 0) who = c;
          });
        }catch(err){}
        if(who){
          var subs = (state.subscriptions || []).filter(function(s){ return s.customerId === who.id; });
          var act = subs.filter(function(s){ return String(s.status || "") !== "cancelled"; });
          if(!subs.length){ say(who.name + " معندوش اشتراكات مسجلة."); return; }
          say(who.name + " عنده " + subs.length + " اشتراك، منهم " + act.length + " شغال" +
            (act.length ? ": " + act.slice(0, 4).map(function(s){
              var plat = s.planName || "";
              try{ if(typeof subPlatformName === "function") plat = subPlatformName(s); }catch(err){}
              return plat + " (هيخلص " + (typeof fmtDate === "function" ? fmtDate(s.end) : s.end) + ")";
            }).join("، ") : "") + ".");
          return;
        }
      }
      /* تقرير سريع */
      if(/تقرير/.test(q) && /(سريع|سريعه|سريعة|النهارده|النهاردة|اليوم|عام)/.test(q)){
        var sales = 0, paid = 0, exp = 0;
        (state.sales || []).forEach(function(x){ if(x.date === today){ sales += n(x.amount); paid += n(x.paid); } });
        (state.expenses || []).forEach(function(x){ if(x.date === today) exp += n(x.amount); });
        var subsActive = (state.subscriptions || []).filter(function(s){
          return (typeof subActive === "function") ? subActive(s)
            : (String(s.status || "") !== "cancelled" && String(s.end || "") >= today);
        }).length;
        say("تقرير النهاردة:\n• مبيعات " + money(sales) + " (اتدفع منها " + money(paid) + ")\n• مصروفات " + money(exp) +
          "\n• " + (state.customers || []).length + " عميل، و" + subsActive + " اشتراك شغال");
        return;
      }
      /* إيه الناقص النهاردة */
      if(/(باقي|فاضل|ناقص)\s+عليا/.test(q) || /(مستعجل|مهم)\s+النهارده/.test(q)){
        var soon = (state.subscriptions || []).filter(function(s){
          return String(s.status || "") !== "cancelled" && dayDiff(s.end, today) <= 2;
        });
        var oldDebt = 0;
        (state.sales || []).forEach(function(x){
          if(n(x.amount) - n(x.paid) > 0 && x.date && -dayDiff(x.date, today) >= 14) oldDebt++;
        });
        if(!soon.length && !oldDebt){ say("مفيش حاجة مستعجلة النهاردة: مفيش اشتراك بيخلص خلال يومين، ومفيش فلوس قديمة على حد."); return; }
        var lines = [];
        if(soon.length) lines.push(soon.length + " اشتراك بيخلص خلال يومين: " + soon.slice(0, 4).map(function(s){
          var c = (state.customers || []).filter(function(x){ return x.id === s.customerId; })[0];
          return (c ? c.name : "عميل") + " (" + (typeof fmtDate === "function" ? fmtDate(s.end) : s.end) + ")";
        }).join("، "));
        if(oldDebt) lines.push(oldDebt + " بيع عليه فلوس من أكتر من أسبوعين محتاج متابعة");
        say("الناقص النهاردة:\n• " + lines.join("\n• "));
        return;
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

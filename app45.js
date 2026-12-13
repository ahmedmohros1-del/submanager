/* أسئلة شغل شائعة كانت بتتقرا غلط: مين أكتر عميل بيجيب فلوس، كام عميل دفع
   النهاردة، إلغاء اشتراك بالكلام، وفاتورة بمبلغ لسه ما اتقالش. */
(function(){
  if(typeof window === "undefined") return;
  var orig = window.sendChat;
  if(typeof orig !== "function") return;
  function norm(s){ return (typeof normalizeChatText === "function") ? normalizeChatText(s) : String(s || ""); }
  function say(text){
    chatMessages.push({ who:"bot", text:text, source:"local" });
    if(typeof renderChatMessages === "function") renderChatMessages();
  }
  function custByName(q){
    var hit = null;
    try{
      (state.customers || []).forEach(function(c){
        var n = norm(c.name);
        if(!hit && n && q.indexOf(n) >= 0) hit = c;
      });
    }catch(e){}
    return hit;
  }
  var pendExp = null;
  window.sendChat = function(text){
    try{
      var q = norm(text);
      /* مين أكتر عميل بيجيب فلوس (إيراد، مش دين) */
      if(/اكتر عميل/.test(q) && /(بيجيب|بيدفع|مبيعات|ايراد|دخل)/.test(q)){
        var tot = {};
        (state.sales || []).forEach(function(x){
          if(!x.customerName) return;
          tot[x.customerName] = (tot[x.customerName] || 0) + Number(x.amount || 0);
        });
        (state.subscriptions || []).forEach(function(s){
          if(String(s.status || "") === "cancelled") return;
          var c = (state.customers || []).filter(function(x){ return x.id === s.customerId; })[0];
          if(!c) return;
          tot[c.name] = (tot[c.name] || 0) + Number(s.price || 0);
        });
        var names = Object.keys(tot).sort(function(a, b){ return tot[b] - tot[a]; });
        if(!names.length){ say("لسه مفيش مبيعات ولا اشتراكات مسجلة بأسماء."); return; }
        var out = names.slice(0, 3).map(function(n){ return n + " " + money(tot[n]); }).join("، ");
        say("أكتر عميل بيجيب فلوس: " + out + ".");
        return;
      }
      /* كام عميل دفع النهاردة */
      if(/كام عميل/.test(q) && /(دفع|دفعوا)/.test(q) && /(النهارده|النهاردة|اليوم)/.test(q)){
        var t = (typeof todayStr === "function") ? todayStr() : "";
        var paid = {};
        (state.sales || []).forEach(function(x){
          if(x.date === t && Number(x.paid) > 0 && x.customerName) paid[x.customerName] = true;
        });
        (state.subscriptions || []).forEach(function(s){
          var c = (state.customers || []).filter(function(x){ return x.id === s.customerId; })[0];
          if(!c) return;
          (s.history || []).forEach(function(h){
            if(h.date === t && Number(h.paid) > 0) paid[c.name] = true;
          });
        });
        var pn = Object.keys(paid);
        say(pn.length ? "النهاردة دفع " + pn.length + " عميل: " + pn.join("، ") + "." :
          "مفيش حد دفع النهاردة لسه.");
        return;
      }
      /* إلغاء اشتراك بالكلام */
      var cs = q.match(/^(?:عايز\s+|محتاج\s+)?(?:الغي|الغى|ألغي|الغاء|إلغاء|الغِ)\s+(?:اشتراك\s+)?(.+)$/);
      if(cs && typeof aiEmitAction === "function"){
        var cc = custByName(q);
        if(cc){
          aiEmitAction({ type:"cancel_subscription", customer: cc.name });
          return;
        }
      }
      /* «محتاج أدفع لحد»: سؤال توضيحي بدل قائمة القدرات */
      if(/(محتاج|عايز|عاوز|لازم)\s+(ادفع|أدفع|اسدد|أسدد)/.test(q) && !/\d/.test(q)){
        say("هتدفع لمين وكام؟ اكتب مثلًا: «دفعت ٣٠٠ إيجار» أو «دفعت ٢٠٠ لمحمود».");
        return;
      }
      /* فاتورة من غير مبلغ: نسأل المبلغ ونكمّل */
      var bill = q.match(/^فاتوره\s+(.{2,30})$/) || q.match(/^فاتورة\s+(.{2,30})$/);
      if(bill && !/\d/.test(q)){
        pendExp = bill[1].trim();
        say("فاتورة " + pendExp + " بمبلغ كام؟");
        return;
      }
      if(pendExp){
        var numM = q.match(/(\d{1,6})/);
        if(numM){
          var title = pendExp;
          pendExp = null;
          if(typeof aiEmitAction === "function"){
            aiEmitAction({ type:"add_expense", title: title, amount: parseInt(numM[1], 10) });
            return;
          }
        }
        pendExp = null;
      }
    }catch(e){}
    return orig.apply(this, arguments);
  };
})();

/* أسئلة يومية عادية كتير + شوية حسابات: تحية وبعدها سؤال، قايمة العملاء،
   مبيعات النهاردة، زيادة الأسعار بنسبة، مصاريف متوقعة، ولو عميلين مشيوا.
   آخر ملف بيلفّ sendChat (بيتحمّل بعد app68). */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app69) return;
  window.__app69 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){
    try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }
    catch(e){ return String(t||""); }
  }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function billed(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){
      if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.price||0);
    });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.amount||0); });
    return t;
  }
  function paidOf(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){
      if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.paid||0);
    });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.paid||0); });
    return t;
  }
  function owedOf(c){ return Math.max(0, billed(c) - paidOf(c)); }
  function totals(){
    try{ if(typeof financeTotals === "function"){
      var t = todayStr();
      return financeTotals({ from: t.slice(0,8)+"01", to: t, label: "الشهر" });
    } }catch(e){}
    return null;
  }
  function answer(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q) return "";
    /* تحية في أول الكلام وبعدها سؤال: نشيل التحية ونجاوب السؤال */
    var greet = q.match(/^(ازيك|إزيك|ازاي حالك|عامل ايه|عامل إيه|صباح الخير|مساء الخير|هاي|اهلا|أهلا|السلام عليكم)[\s،,.!]*/);
    if(greet){
      var rest = q.slice(greet[0].length).trim();
      if(!rest) return "تمام الحمد لله، وإنت عامل ايه؟";
      q = rest;
    }
    /* قايمة العملاء */
    if(!/(زود|أزود|ازود|ارفع|أرفع|نسب|٪|%)/.test(q) &&
       (/(قايم|قائم|ليست)\s*(ة|ه)?\s*(العملاء|العملا)|(اعرض|وريني)\s*(لي|ل)\s*(العملاء|العملا)|(ابعتلي|هاتلي)\s*(قايم|قائم|ليست)/.test(q))){
      var cs = customers();
      if(!cs.length) return "مفيش عملاء مسجلين لسه.";
      return "عملاؤك (" + cs.length + "):\n" + cs.map(function(c){
        return "• " + c.name + " — بيدفع " + money(billed(c)) + "، فاضل " + money(owedOf(c));
      }).join("\n");
    }
    /* كام عميل / كام اشتراك */
    if(/(كام|قد ايه|قدايه)\s*(عميل|عميله|عملاء|واحد)/.test(q) &&
       !/(بيدفع|دفع|فاضل|عليه|رفعت|زود|أزود|سعر|باقه|باقة|هياثر|هيأثر|ياثر)/.test(q)){
      var nC = customers().length;
      var nS = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; }).length;
      return "عندك " + nC + " عميل، و" + nS + " اشتراك شغال.";
    }
    /* مبيعات النهاردة */
    if(/(مبيعاتي|مبيعات|بعتها|دخل)\s*(النهاردة|النهارده|اليوم)/.test(q) && /(كام|قد ايه|قدايه)/.test(q)){
      var t0 = (typeof todayStr === "function") ? todayStr() : "";
      var sT = 0, pT = 0;
      (state.sales || []).forEach(function(x){ if(x.date === t0){ sT += (+x.amount||0); pT += (+x.paid||0); } });
      (state.subscriptions || []).forEach(function(x){ if(x.start === t0) pT += (+x.paid||0); });
      return "مبيعات النهاردة " + money(sT) + "، واتحصّل منها " + money(pT) + ".";
    }
    /* زيادة الأسعار بنسبة */
    var pctM = q.match(/(?:زود|أزود|ازود|ارفع|أرفع)\s*(?:ال)?(?:اسعار|أسعار|سعر)\s*(?:ال)?(?:كل)?\s*(?:العملاء)?\s*(?:بـ|ب)?\s*(\d{1,3})\s*(?:٪|%|في الميه|في المية|بالمية)/);
    if(pctM){
      var pct = parseInt(pctM[1], 10);
      var t2 = totals();
      var base = t2 ? (+t2.sales||0) : 0;
      if(base > 0){
        var inc = Math.round(base * pct / 100);
        return "لو رفعت الأسعار " + pct + "%: الدخل يبقى " + money(base + inc) +
          " بدل " + money(base) + " (زيادة " + money(inc) + " في الشهر).";
      }
      return "مفيش مبيعات مسجلة الشهر ده أحسب عليها النسبة.";
    }
    /* مصاريف متوقعة وتأثيرها على الربح */
    var expM = q.match(/لو\s*(?:دفعت|صرفت|هصرف)\s*(?:مصاريف|مصروف)?\s*(\d{1,6})/);
    if(expM && /(الربح|ربحي|مكسبي)/.test(q)){
      var t3 = totals();
      if(t3){
        var add = parseInt(expM[1], 10);
        var profitNow = (+t3.profit||0);
        return "الربح دلوقتي " + money(profitNow) + ". لو دفعت مصاريف " + money(add) +
          " كمان، الربح يبقى " + money(profitNow - add) + ".";
      }
    }
    /* لو عميلين مشيوا */
    if(/لو\s*(?:سبت|سيب)\s*(.+?)\s*(?:يمشوا|مشيوا|مشيو|راحوا)/.test(q)){
      var names = [];
      customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) names.push(c); });
      if(names.length){
        var lost = 0;
        names.forEach(function(c){ lost += billed(c); });
        return "لو " + names.map(function(c){ return c.name; }).join(" و ") + " مشيوا، دخلك ينزل " + money(lost) +
          " في الشهر (عندهم " + money(names.reduce(function(a,c){ return a + owedOf(c); }, 0)) + " لسه محتاج تحصّله).";
      }
    }
    return "";
  }
  window.sendChat = function(text){
    try{
      var a = answer(text);
      if(a){
        chatMessages.push({ who:"user", text:String(text||"") });
        var inp = document.getElementById("chatInput"); if(inp) inp.value = "";
        if(typeof aiSayBot === "function") aiSayBot(a, "local");
        else chatMessages.push({ who:"bot", text:a, source:"local" });
        if(typeof renderChatMessages === "function") renderChatMessages();
        return;
      }
    }catch(e){}
    return chain.apply(this, arguments);
  };
})();

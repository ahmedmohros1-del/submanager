/* افتتاحيات الشات وتلميح الأمر المعلّق — اتفصلت من app2.js وبتتحمّل بعده. */
var chatOpenerUsed = [];
function chatOpenerCustomerName(id){
  var c = (state.customers || []).filter(function(x){ return x.id === id; })[0];
  return c ? c.name : "";
}
function chatOpenerCandidates(){
  var out = [];
  try{
    var today = todayStr();
    /* ١) اشتراكات هتخلص خلال ٥ أيام */
    var soon = (state.subscriptions || []).filter(function(s){
      if(!s || s.status === "cancelled" || !s.end) return false;
      var d = diffDays(today, s.end);
      return d >= 0 && d <= 5;
    }).map(function(s){
      return { name: chatOpenerCustomerName(s.customerId) || "عميل", days: diffDays(today, s.end) };
    }).filter(function(x){ return x.name; });
    if(soon.length === 1){
      var one = soon[0];
      out.push(one.days === 0
        ? "«" + one.name + "» اشتراكه هيخلص النهاردة."
        : "«" + one.name + "» اشتراكه هيخلص بعد " + one.days + " يوم.");
      out.push("خلي بالك، «" + one.name + "» فاضله " + (one.days === 0 ? "النهاردة" : one.days + " يوم") + " في الاشتراك.");
    } else if(soon.length > 1){
      out.push("في " + soon.length + " اشتراك هيخلصوا خلال ٥ أيام، أقربهم «" + soon[0].name + "».");
      out.push("«" + soon[0].name + "» و«" + soon[1].name + "» اشتراكاتهم قربت تخلص.");
    }
    /* ٢) عملاء عليهم باقي */
    var owed = {};
    (state.sales || []).forEach(function(r){
      if(!r || !r.customerName) return;
      var rest = (Number(r.amount) || 0) - (Number(r.paid) || 0);
      if(rest > 0) owed[r.customerName] = (owed[r.customerName] || 0) + rest;
    });
    var owedNames = Object.keys(owed);
    if(owedNames.length === 1){
      out.push("على «" + owedNames[0] + "» باقي " + owed[owedNames[0]] + " جنيه.");
      out.push("لسه فيه باقي " + owed[owedNames[0]] + " جنيه على «" + owedNames[0] + "».");
    } else if(owedNames.length > 1){
      var totalOwed = owedNames.reduce(function(s, n){ return s + owed[n]; }, 0);
      out.push("على " + owedNames.length + " عميل باقي " + totalOwed + " جنيه، أكترهم «" + owedNames[0] + "».");
      out.push("فيه " + owedNames.length + " عميل عليهم فلوس، أولهم «" + owedNames[0] + "».");
    }
    /* ٣) حركة اتسجلت النهاردة */
    var todaySales = (state.sales || []).filter(function(r){ return r && r.date === today; });
    var todayExp = (state.expenses || []).filter(function(e){ return e && e.date === today; });
    if(todaySales.length){
      var sumSales = todaySales.reduce(function(s, r){ return s + (Number(r.amount) || 0); }, 0);
      out.push("النهاردة سجلت " + todaySales.length + " بيعة بـ " + sumSales + " جنيه.");
    }
    if(todayExp.length){
      var sumExp = todayExp.reduce(function(s, e){ return s + (Number(e.amount) || 0); }, 0);
      out.push("النهاردة فيه " + todayExp.length + " مصروف بـ " + sumExp + " جنيه.");
    }
  }catch(e){}
  /* مفيش حاجة تستاهل تبدأ بيها: سطور قصيرة بتلف */
  if(!out.length){
    /* قرار أحمد: مفيش جملة محفوظة بسؤال. دي سطور عادية بدون سؤال،
       وبتتستخدم بس لو مسار الافتتاحية اشتغل من غير موديل (app40 بيقفل
       الافتتاحية أصلاً: الشات بيفتح فاضي). */
    out = [
      "مفيش حاجة مستعجلة النهاردة.",
      "الشغل هادي دلوقتي.",
      "كل حاجة تحت السيطرة.",
      "مفيش مستحقات ولا حاجة قربت تخلص.",
      "يوم فاضي من الحركات.",
      "مستني إشارة منك."
    ];
  }
  return out;
}
function chatOpenerLine(){
  try{
    var cands = chatOpenerCandidates();
    if(!cands.length) return "";
    for(var i = 0; i < cands.length; i++){
      if(chatOpenerUsed.indexOf(cands[i]) < 0){
        chatOpenerUsed.push(cands[i]);
        if(chatOpenerUsed.length > 8) chatOpenerUsed.shift();
        return cands[i];
      }
    }
    /* كل السطور اتقالت قريب: نبدأ من جديد بس من غير آخر واحد */
    var last = chatOpenerUsed[chatOpenerUsed.length - 1];
    chatOpenerUsed = [];
    for(var k = 0; k < cands.length; k++){
      if(cands[k] !== last){
        chatOpenerUsed.push(cands[k]);
        return cands[k];
      }
    }
    return cands[0];
  }catch(e){ return ""; }
}
function aiPendingHint(){
  try{
    var bits = [];
    if(typeof aiPendingAdd !== "undefined" && aiPendingAdd && aiPendingAdd.fields){
      var f = aiPendingAdd.fields;
      var missing = [];
      if(!f.name) missing.push("الاسم");
      if(!f.phone) missing.push("الرقم");
      if(!f.service) missing.push("المنصة");
      if(f.amount == null) missing.push("السعر");
      if(!f.months && !f.days) missing.push("المدة");
      bits.push("عميل: " + (f.name || "مش معروف") +
        "، منصة: " + (f.service || "مش معروفة") +
        "، سعر: " + (f.amount == null ? "مش معروف" : f.amount) +
        "، مدة: " + (f.months ? f.months + " شهر" : (f.days ? f.days + " يوم" : "مش معروفة")) +
        "، رقم: " + (f.phone || "مش معروف"));
      if(aiPendingAdd.asked) bits.push("آخر حاجة سألت عنها: " + aiPendingAdd.asked);
    }
    if(typeof aiPendingPay !== "undefined" && aiPendingPay)
      bits.push("فيه دفعة مستنية تتحدد: " + (aiPendingPay.customer || "") + " بمبلغ " + (aiPendingPay.amount || ""));
    if(!bits.length){
      for(var qi = chatMessages.length - 1; qi >= 0; qi--){
        var qm = chatMessages[qi];
        if(!qm || qm.thinking) continue;
        if(qm.who === "bot"){
          if(/[?؟]\s*$/.test(String(qm.text || "")))
            return "\nأنت سألت المستخدم سؤال ولسه مستني إجابته (" +
              String(qm.text || "").slice(0, 120) + "). لو إجابته تكمّل أمر، " +
              "طلّع كتلة الأمر كاملة بكل الحقول اللي اتقالت.\n";
          break;
        }
      }
      return "";
    }
    var missTxt = (typeof missing !== "undefined" && missing.length) ? " الناقص: " + missing.join(" و") + "." : "";
    return "\nأنت في نص أمر لسه ما اكتملش (" + bits.join(" | ") + ")." + missTxt +
      " رد المستخدم ده إجابة على سؤالك، فكمّل الأمر: طلّع كتلة الأمر كاملة بكل الحقول اللي اتقالت " +
      "من الأول ومن دلوقتي. ولو لسه ناقص حاجة، اسأل عن الناقص بس من غير كتلة، " +
      "وممنوع تكرر نفس سؤالك اللي فات.\n";
  }catch(e){ return ""; }
}

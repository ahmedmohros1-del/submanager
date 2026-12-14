/* app71: أسئلة يومية عادية — تجديد شهرين، تأثير تغيير سعر، قايمة عملاء بأرقامهم،
   حذف آخر بيع، نص الدفعة، أكثر منصة مطلوبة، متابعة، مصروف وسط كلام، والمتأخرات.
   بيتحمّل بعد app70 ويلف sendChat. */
(function(){
  if(typeof window === "undefined") return;
  if(window.__app71) return;
  window.__app71 = 1;
  var chain = window.sendChat;
  if(typeof chain !== "function") return;
  function norm(t){
    try{ return (typeof normalizeChatText === "function") ? normalizeChatText(String(t||"")) : String(t||""); }
    catch(e){ return String(t||""); }
  }
  function money(n){ try{ return (typeof window.money === "function") ? window.money(n) : n + " جنيه"; }catch(e){ return n + " جنيه"; } }
  var aliases = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  function aliasFor(w){
    var ww = norm(w || "").replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
    if(!ww) return null;
    if(aliases[ww]) return aliases[ww];
    var hit = null;
    Object.keys(aliases).forEach(function(k){ if(!hit && (k.indexOf(ww) === 0 || ww.indexOf(k) === 0)) hit = aliases[k]; });
    return hit;
  }
  function customers(){ return (state && state.customers) ? state.customers : []; }
  function today(){ try{ return todayStr(); }catch(e){ return new Date().toISOString().slice(0,10); } }
  function ymd(d){
    var m = d.getMonth() + 1, dd = d.getDate();
    return d.getFullYear() + "-" + ("0" + m).slice(-2) + "-" + ("0" + dd).slice(-2);
  }
  function fmtD(d){ try{ return (typeof fmtDate === "function") ? fmtDate(d) : d; }catch(e){ return d; } }
  function findCust(t){
    var hit = null;
    var w = norm(t || "");
    customers().forEach(function(c){ if(!hit && w && (norm(c.name) === w || w.indexOf(norm(c.name)) >= 0)) hit = c; });
    return hit;
  }
  function billed(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){ if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.price||0); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.amount||0); });
    return t;
  }
  function paidOf(c){
    var t = 0;
    (state.subscriptions || []).forEach(function(x){ if(x.customerId === c.id && String(x.status||"") !== "cancelled") t += (+x.paid||0); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) t += (+x.paid||0); });
    return t;
  }
  function owedOf(c){ return Math.max(0, billed(c) - paidOf(c)); }
  function platOf(x){
    var n = x && x.platformName;
    if(!n && x){ var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0]; n = (p && p.name) || ""; }
    return String(n || "اشتراك");
  }
  function totalsFor(from, to, label){
    try{ if(typeof financeTotals === "function") return financeTotals({ from:from, to:to, label:label }); }catch(e){}
    return null;
  }
  function answer(text){
    var q = norm(text).replace(/\s+/g, " ").trim();
    if(!q) return "";

    /* تجديد لشهور معينة: «خالد عايز يجدد شهرين احسبله» */
    var renM = q.match(/([\u0600-\u06FF]{2,15})\s*(?:عايز|عاوز|محتاج|هو)?\s*(?:يجدد|أجدد|اجدد|جدد|يجددله)\s*(\d{1,2}|شهرين|شهر|تلات شهور|٣ شهور)?/);
    if(renM && /(احسب|كام|يبقي|هيبقي|هيبقى|عايز يجدد|هيجدد)/.test(q)){
      var cRen = findCust(renM[1]);
      if(cRen){
        var months = 1;
        if(/شهرين/.test(q)) months = 2;
        else {
          var nm = q.match(/(\d{1,2})\s*(?:شهور|شهر)/);
          if(nm) months = parseInt(nm[1], 10);
        }
        var subRen = (state.subscriptions || []).filter(function(x){ return x.customerId === cRen.id && String(x.status||"") !== "cancelled"; })[0];
        var monthly = subRen ? (+subRen.price||0) : billed(cRen);
        var costM = subRen ? (+subRen.cost||0) : 0;
        return "تجديد " + cRen.name + " لمدة " + months + " " + (months === 1 ? "شهر" : "شهور") + ":\n" +
          "• المطلوب منه: " + money(monthly * months) + "\n" +
          "• تكلفتك: " + money(costM * months) + "\n" +
          "• مكسبك: " + money((monthly - costM) * months) +
          (subRen ? "\n• اشتراكه الحالي بينتهي " + fmtD(subRen.end) : "");
      }
    }

    /* تغيير سعر منصة: مين هيتأثر */
    var chgPrice = q.match(/(?:لو\s*)?(?:غيرت|خليت|رفعت)\s*(?:سعر)?\s*([\u0600-\u06FF\w]{2,20})\s*(?:ل|الي|إلى|بـ)?\s*(\d{2,6})/);
    if(chgPrice && /(مين|هيوافق|هيتأثر|هيزعل|كام)/.test(q)){
      var keyC = aliasFor(chgPrice[1]) || norm(chgPrice[1]).replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
      var newPrice = parseInt(chgPrice[2], 10);
      var affected = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(platOf(x).toLowerCase().indexOf(keyC) < 0) return;
        var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
        affected.push({ n:(cc && cc.name) || "عميل", old:(+x.price||0), paid:(+x.paid||0) });
      });
      var keyC2 = norm(chgPrice[1]).replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
      (state.sales || []).forEach(function(x){
        var svcL = String(x.service||"").toLowerCase();
        if(svcL.indexOf(keyC) < 0 && svcL.indexOf(keyC2) < 0) return;
        if(affected.some(function(a){ return a.n === x.customerName; })) return;
        affected.push({ n:x.customerName || "عميل", old:(+x.amount||0), paid:(+x.paid||0), sale:true });
      });
      if(affected.length){
        return "لو سعر " + chgPrice[1] + " بقى " + money(newPrice) + " (" + affected.length + " عميل):\n" +
          affected.map(function(x){
            return "• " + x.n + ": من " + money(x.old) + " لـ " + money(newPrice) + " (" + (newPrice >= x.old ? "+" : "") + money(newPrice - x.old) + ")" +
              (x.paid > 0 ? " — دفع " + money(x.paid) + " بالفعل" : "");
          }).join("\n") + "\nأسهل واحد هيوافق: اللي دافع أكتر، وأصعب واحد: اللي لسه مدفعش.";
      }
      return "مفيش عميل مسجل على " + chgPrice[1] + " دلوقتي (لا اشتراك ولا بيع)، فسعر " + money(newPrice) + " مش بيأثر على حد. لو عندك عميل قديم على " + chgPrice[1] + " قولي اسمه.";
    }

    /* قايمة عملاء بأرقامهم */
    if(/(قايم|قائم|ليست)[هة]?\s*(عملاء|العملا|بأرقام|بالارقام|بالأرقام)|(ارقام|أرقام)\s*(العملاء|العملا)|كل\s*عميل\s*(?:و|ب)?(?:رقمه|رقمها|ارقامه|أرقامه)/.test(q)){
      var cs = customers();
      if(!cs.length) return "مفيش عملاء مسجلين لسه.";
      return "عملاءك (" + cs.length + "):\n" + cs.map(function(c){
        return "• " + c.name + (c.phone ? " — " + c.phone : " — من غير رقم") + (owedOf(c) > 0 ? " — فاضل " + money(owedOf(c)) : " — دافع ✅");
      }).join("\n");
    }

    /* حذف آخر بيع */
    if(/(?:امسح|احذف|أحذف|شيل)\s*(?:اخر|آخر)\s*(?:بيع|عملي[هة])/.test(q) && typeof aiEmitAction === "function"){
      try{ aiEmitAction({ type:"delete_sale", latest:true }); }catch(e){}
      return "بطاقة حذف آخر بيع جاهزة فوق — أكّدها وأنا أشيله.";
    }

    /* دفع شهرين قدام */
    var aheadM = q.match(/([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(شهرين|(\d{1,2})\s*(?:شهور|شهر))\s*(?:قدام|مقدم|مقدما|مقدماً)?/);
    if(aheadM && /(قدام|مقدم|مقدماً|مقدما)/.test(q)){
      var cAh = findCust(aheadM[1]);
      if(cAh){
        var mAh = /شهرين/.test(aheadM[2]) ? 2 : (parseInt(aheadM[3], 10) || 1);
        var subAh = (state.subscriptions || []).filter(function(x){ return x.customerId === cAh.id && String(x.status||"") !== "cancelled"; })[0];
        var monAh = subAh ? (+subAh.price||0) : 0;
        if(monAh > 0){
          return "لو " + cAh.name + " دفع " + mAh + " " + (mAh === 2 ? "شهرين" : "شهور") + " قدام: " + money(monAh * mAh) +
            " (" + money(monAh) + " في الشهر).\nده يغطي لحد " + fmtD((function(){
              var d = new Date(today() + "T00:00:00"); d.setMonth(d.getMonth() + mAh); return ymd(d);
            })()) + "، وبعد كده يبقى عليه " + money(monAh) + " للشهر اللي بعده.";
        }
      }
    }
    /* مين هيخلص بكره */
    if(/(هيخلص|هينتهي|هتخلص)\s*(بكره|بكرة|غدا|غداً|غدًا)/.test(q) || /(بكره|بكرة)\s*(هيخلص|هينتهي|هتخلص)/.test(q)){
      var dTom = new Date(today() + "T00:00:00"); dTom.setDate(dTom.getDate() + 1);
      var tomStr = ymd(dTom);
      var dueTom = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled" && String(x.end||"") === tomStr; });
      if(!dueTom.length) return "مفيش اشتراك هيخلص بكره (" + fmtD(tomStr) + ") ✅";
      return "هيخلص بكره (" + fmtD(tomStr) + "):\n" + dueTom.map(function(x){
        var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
        return "• " + ((cc && cc.name) || "عميل") + " — " + platOf(x) + " — " + money(x.price);
      }).join("\n");
    }
    /* متوسط الدخل اليومي */
    if(/(متوسط|معدل)\s*(دخلي|الدخل|مبيعاتي|البيع)\s*(اليومي|في اليوم)/.test(q)){
      var dayN = new Date(today() + "T00:00:00").getDate();
      var tAvg = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      if(tAvg && dayN > 0){
        return "متوسط دخلك اليومي الشهر ده: " + money(Math.round((+tAvg.sales||0) / dayN)) + " في اليوم (" + money(+tAvg.sales||0) + " على " + dayN + " يوم).\n" +
          "ومتوسط ربحك اليومي: " + money(Math.round((+tAvg.profit||0) / dayN)) + ".";
      }
    }
    /* حصّلت النهاردة كام */
    if(/(حصّلت|حصلت|قبضت|استلمت|اتحصّل|اتحصل)\s*(النهاردة|النهارده|اليوم)\s*(كام)?/.test(q) || /(النهاردة|النهارده)\s*(حصّلت|حصلت|قبضت)\s*كام/.test(q)){
      var t0c = today(), gotToday = 0, namesT = [];
      (state.sales || []).forEach(function(x){ if(String(x.date||"") === t0c && (+x.paid||0) > 0){ gotToday += (+x.paid||0); namesT.push(x.customerName + " " + money(x.paid)); } });
      (state.subscriptions || []).forEach(function(x){
        (x.history || []).forEach(function(h){
          if(String(h.date||"") === t0c && (+h.paid||0) > 0){
            gotToday += (+h.paid||0);
            var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
            namesT.push(((cc && cc.name) || "عميل") + " " + money(h.paid));
          }
        });
      });
      return "حصّلت النهاردة " + money(gotToday) + (namesT.length ? ": " + namesT.join("، ") : " — مفيش دفعات مسجلة النهاردة.");
    }
    /* كام عميل على منصة */
    var cntM = q.match(/(?:كام|قد ايه|قدايه)\s*(?:عميل|واحد|نفس)\s*(?:عندي)?\s*(?:علي|على|بيدفع|مشترك\s*في|عنده|فيه)\s*([\u0600-\u06FF\w]{2,20})/);
    if(cntM){
      var pKey = aliasFor(cntM[1]) || norm(cntM[1]).replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
      var onPlat = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(platOf(x).toLowerCase().indexOf(pKey) < 0) return;
        var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
        if(cc && onPlat.indexOf(cc.name) < 0) onPlat.push(cc.name);
      });
      return onPlat.length ? "على " + cntM[1] + " عندك " + onPlat.length + " عميل: " + onPlat.join("، ") + "." : "مفيش عميل مسجل على " + cntM[1] + " دلوقتي.";
    }
    /* إزاي أسجل حاجة (ترتيب معكوس) */
    if(/(اسجله|أسجله|اسجلها|أسجلها|اسجل|أسجل|اضيفه|أضيفه)\s*(ازاي|إزاي|كيف)/.test(q)){
      return "أسهل طريقة: اكتبها في الشات زي ما بتقولها — «صرفت ٤٠٠ نت» أو «سجل بيع نتفلكس ٤٠٠ لخالد دفع ٢٠٠» — وأنا أعملك بطاقة تأكيد، تأكدها ويتسجل.\n" +
        "أو من الشاشات: المبيعات ← إضافة بيع، المصاريف ← إضافة مصروف، العملاء ← إضافة عميل.";
    }
    /* أفضل طريقة تحصيل */
    if(/(احسن|أحسن|افضل|أفضل)\s*(طريق[هة]|اسلوب|أسلوب)\s*(احصّل|أحصّل|احصل|أحصل)/.test(q)){
      var owedRank = customers().map(function(c){ return { n:c.name, o:owedOf(c) }; }).filter(function(x){ return x.o > 0; }).sort(function(a,b){ return b.o - a.o; });
      if(!owedRank.length) return "مفيش حد عليه فلوس دلوقتي، فمفيش تحصيل مطلوب ✅";
      return "أحسن طريقة تحصّل بيها:\n1) ابدأ بالأكبر: " + owedRank[0].n + " (" + money(owedRank[0].o) + ").\n" +
        "2) ابعت تذكير واحد واضح بالرقم، وقول «ابعتله تذكير» وأنا أجهزه.\n" +
        "3) لو مش قادر، قسّمها على قسطين وحدد تاريخ.\n" +
        "4) لو سكت أكتر من أسبوع، اوقف الخدمة — الدين اللي بيكبر بياكل مكسبك.";
    }
    /* طلب تخفيض */
    if(/(طلب|طلبت|عايز[هة]?|عاوز[هة]?|محتاج[هة]?)\s*(تخفيض|خصم|ينزل السعر|تقلل|ينزل)/.test(q)){
      var cDisc = null;
      customers().forEach(function(c){ if(!cDisc && q.indexOf(norm(c.name)) >= 0) cDisc = c; });
      if(cDisc){
        var subD = (state.subscriptions || []).filter(function(x){ return x.customerId === cDisc.id && String(x.status||"") !== "cancelled"; })[0];
        if(subD){
          var priceD = (+subD.price||0);
          var costD = (+subD.cost||0);
          if(!costD){
            var plD = (state.platforms || []).filter(function(p){ return String(p.name||"").toLowerCase().indexOf(platOf(subD).toLowerCase()) >= 0; })[0];
            if(plD && plD.plans && plD.plans[0]) costD = (+plD.plans[0].cost||0);
          }
          var floorD = Math.max(0, costD);
          return cDisc.name + " بيدفع " + money(priceD) + " وتكلفتك " + money(costD) + "، فمكسبك " + money(priceD - costD) + ".\n" +
            "أقل سعر تنزل له من غير خسارة: " + money(floorD) + ".\n" +
            "أنضف رد: خفض بسيط مقابل التزام (٣ شهور مقدم) بدل ما تنزل السعر على طول.";
        }
      }
    }
    /* عملاء معايا من أكتر من شهر */
    if(/(عملاء|العملا)\s*(اللي|الي)\s*(معايا|عندي)\s*من\s*(اكتر|أكتر|اكثر)\s*من\s*شهر/.test(q) || /(عملاء|عميل)\s*(قديم|قديمه|قدام)/.test(q)){
      var oldies = [];
      customers().forEach(function(c){
        var first = "";
        (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name) && x.date && (!first || x.date < first)) first = x.date; });
        (state.subscriptions || []).forEach(function(x){ if(x.customerId === c.id && x.start && (!first || x.start < first)) first = x.start; });
        if(first){
          var daysO = 0;
          try{ daysO = Math.round((new Date(today() + "T00:00:00") - new Date(first + "T00:00:00")) / 86400000); }catch(e){}
          if(daysO >= 30) oldies.push(c.name + " (من " + fmtD(first) + " — " + daysO + " يوم)");
        }
      });
      if(!oldies.length) return "مفيش عميل معاك من أكتر من شهر لسه — أقدم واحد أقل من ٣٠ يوم.";
      return "عملاء معاك من أكتر من شهر (" + oldies.length + "):\n" + oldies.map(function(x){ return "• " + x; }).join("\n");
    }
    /* فاضل على منصة (مجموع لكل عميل) */
    var plOwedM = q.match(/فاضل\s*(?:كام|قد ايه|قدايه)?\s*(?:علي|على)\s*(?:حساب|اشتراك)?\s*([\u0600-\u06FF\w]{2,20})/);
    if(plOwedM && !/(مكان|فاضي|فاضى|سعه|سعة)/.test(q)){
      var pKey2 = aliasFor(plOwedM[1]) || norm(plOwedM[1]).replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
      var byCust = {};
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(platOf(x).toLowerCase().indexOf(pKey2) < 0) return;
        var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
        if(!cc) return;
        byCust[cc.name] = (byCust[cc.name] || 0) + Math.max(0, (+x.price||0) - (+x.paid||0));
      });
      (state.sales || []).forEach(function(x){
        if(String(x.service||"").toLowerCase().indexOf(pKey2) < 0) return;
        byCust[x.customerName] = (byCust[x.customerName] || 0) + Math.max(0, (+x.amount||0) - (+x.paid||0));
      });
      var keys2 = Object.keys(byCust).filter(function(k){ return byCust[k] > 0; });
      if(!keys2.length) return "مفيش فاضل على " + plOwedM[1] + " دلوقتي ✅";
      var tot2 = 0; keys2.forEach(function(k){ tot2 += byCust[k]; });
      return "على " + plOwedM[1] + " فاضل " + money(tot2) + ":\n" + keys2.map(function(k){ return "• " + k + " — " + money(byCust[k]); }).join("\n");
    }
    /* عملاء بلا أي مليم عليهم */
    if(/(كام|مين)\s*(عميل|واحد)\s*(مش|ما)\s*عليه\s*(ولا مليم|اي حاج[هة]|أي حاج[هة]|حاج[هة])/.test(q)){
      var clear = customers().filter(function(c){ return billed(c) > 0 && owedOf(c) === 0; });
      var none = customers().filter(function(c){ return billed(c) === 0; });
      var parts = [];
      if(clear.length) parts.push("سددوا كل حاجة (" + clear.length + "): " + clear.map(function(c){ return c.name; }).join("، "));
      if(none.length) parts.push("من غير أي حركة (" + none.length + "): " + none.map(function(c){ return c.name; }).join("، "));
      return parts.length ? parts.join("\n") : "كل العملاء عليهم باقي.";
    }
    /* طلب تأجيل للشهر الجاي */
    if(/(يستني|يستنى|يأجل|ياجل|تأجيل|تاجيل|يأجلها|ياجلها)\s*(?:لل|ل|الي|إلى)?\s*(?:ال)?(شهر الجاي|شهر القادم)/.test(q)){
      var cPost = null;
      customers().forEach(function(c){ if(!cPost && q.indexOf(norm(c.name)) >= 0) cPost = c; });
      if(cPost){
        var owPost = owedOf(cPost);
        return "لو قبلت تأجيل " + cPost.name + " (" + money(owPost) + "):\n" +
          "• خليه بتاريخ محدد — «آخر الشهر» مش كفاية، اكتب يوم.\n" +
          "• خد وعد بالدفع واكتبه ملاحظة على العميل.\n" +
          "• لو التأجيل بقى عادة، اوقف الخدمة لحد ما يدفع — التأجيل المتكرر بيبقى دين.";
      }
    }
    /* رسالة ترحيب لعميل جديد */
    if(/(رسال[هة]|ترحيب|اطمن|أطمن)\s*(?:فيها|في|ل)?\s*(العميل الجديد|عميل جديد|الجديد)/.test(q) || /(ترحيب|رسال[هة] ترحيب)/.test(q)){
      return "جاهزة للنسخ — ترحيب بعميل جديد:\n«أهلاً بيك 🙏 أنا أحمد، بظبط اشتراكاتك وأتابعها معاك. الاشتراك بيبدأ من يوم الدفع، ولو في أي مشكلة كلمني على طول وأنا أحلها.\nالدفع في أول الشهر، وأي تجديد ببلغك قبلها بيوم.»";
    }
    /* لو سبت الشغل، العملاء */
    if(/(لو|إذا|اذا)\s*(سبت|وقفت|قفلت)\s*(الشغل|المحل|كله)/.test(q) && /(عملاء|العملاء)\s*(هيفضل|يفضل|كام)/.test(q)){
      return "العملاء المسجلين هيفضلوا في البيانات (" + customers().length + ") حتى لو وقفت — مفيش حاجة بتتمسح لوحدها.\n" +
        "اللي هيقف هو الدخل الجديد، والاشتراكات الشغالة هتخلص واحدة واحدة. لو ناوي توقف، ابلغهم قبلها بأسبوع وسدد اللي ليك عندهم.";
    }
    /* كل عميل جدد شهر: متوقع الكسب */
    if(/(كل عميل|الكل|الجميع)\s*(?:جدد|يجدد|هيجدد)\s*(?:شهر|شهرين)?/.test(q) && /(هكسب|اكسب|أكسب|كام|احسب)/.test(q)){
      var act = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; });
      if(act.length){
        var revP = 0, costP = 0;
        act.forEach(function(x){ revP += (+x.price||0); costP += (+x.cost||0); });
        return "لو كل عميل جدد شهر واحد (" + act.length + " اشتراك):\n" +
          "• هتحصّل: " + money(revP) + "\n• تكلفتك: " + money(costP) + "\n• مكسبك: " + money(revP - costP) + "\n" +
          "ولو جددوا ٣ شهور: مكسبك " + money((revP - costP) * 3) + ".";
      }
    }
    /* أنا فاتح من امتى */
    if(/(فاتح|شغال|بدأت)\s*(من\s*)?(امتي|امتى|إمتى|امتى)|(من\s*امتي|من\s*امتى)\s*(انا|أنا)?\s*(فاتح|شغال)/.test(q) || /(بدايتي|بدأت امتي|بدأت امتى)/.test(q)){
      var firstEver = "";
      (state.sales || []).forEach(function(x){ if(x.date && (!firstEver || x.date < firstEver)) firstEver = x.date; });
      (state.subscriptions || []).forEach(function(x){ if(x.start && (!firstEver || x.start < firstEver)) firstEver = x.start; });
      (state.expenses || []).forEach(function(x){ if(x.date && (!firstEver || x.date < firstEver)) firstEver = x.date; });
      if(!firstEver) return "مفيش أي حركة مسجلة لسه، فمش عارف أقولك بدأت امتى.";
      var daysOpen = 0;
      try{ daysOpen = Math.round((new Date(today() + "T00:00:00") - new Date(firstEver + "T00:00:00")) / 86400000); }catch(e){}
      return "أول حركة مسجلة عندك: " + fmtD(firstEver) + " — يعني شغال بقالك " + daysOpen + " يوم.";
    }
    /* سيناريو: دفع النص والباقي مشي */
    if(/دفع\s*(?:النص|نصف)/.test(q) && /(مشي|مشى|ساب|سابني|راح)/.test(q) && /(الخزن[هة]|الكاش|في ايدي|معايا)/.test(q)){
      var cashS = 0;
      (state.sales || []).forEach(function(x){ cashS += (+x.paid||0); });
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") cashS += (+x.paid||0); });
      (state.expenses || []).forEach(function(x){ cashS -= (+x.amount||0); });
      var halfAll = 0; customers().forEach(function(c){ halfAll += Math.round(owedOf(c) / 2); });
      return "سيناريو: لو كل اللي عليهم فلوس دفعوا النص والباقي مشي:\n" +
        "• الكاش في إيدك دلوقتي: " + money(cashS) + "\n• هيتحصّل: " + money(halfAll) + "\n" +
        "• يبقى الخزنة " + money(cashS + halfAll) + " (وتخسر " + money(halfAll) + " من المتأخرات).";
    }
    /* دفعة + سؤال: حسابه هيبقى كام */
    var payAsk = q.match(/([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(\d{1,6})/);
    if(payAsk && /(حسابه|حسابي|هيبقي عليه|يبقي عليه|هيبقى عليه|فاضل)/.test(q)){
      var cPA = findCust(payAsk[1]);
      if(cPA){
        var owPA = owedOf(cPA), amtPA = parseInt(payAsk[2], 10);
        var afterPA = Math.max(0, owPA - amtPA);
        var subRemPA = 0, saleRemPA = 0;
        (state.subscriptions || []).forEach(function(x){ if(x.customerId === cPA.id && String(x.status||"") !== "cancelled") subRemPA += Math.max(0, (+x.price||0) - (+x.paid||0)); });
        (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(cPA.name)) saleRemPA += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
        if(typeof aiEmitAction === "function"){
          try{
            if(subRemPA > 0 && saleRemPA > 0 && amtPA >= subRemPA + saleRemPA){
              aiEmitAction({ type:"record_payment", customer:cPA.name, amount:subRemPA });
              aiEmitAction({ type:"sale_payment", customer:cPA.name, amount:saleRemPA });
            } else if(subRemPA > 0){
              aiEmitAction({ type:"record_payment", customer:cPA.name, amount:Math.min(amtPA, subRemPA) });
            } else if(saleRemPA > 0){
              aiEmitAction({ type:"sale_payment", customer:cPA.name, amount:Math.min(amtPA, saleRemPA) });
            }
          }catch(e){}
        }
        return "بعد ما تأكد البطاقة: " + cPA.name + " كان عليه " + money(owPA) + "، ويدفع " + money(amtPA) +
          "، فيبقى فاضل " + money(afterPA) + (afterPA === 0 ? " — دافع كل حاجة ✅" : "") + ".";
      }
    }
    /* تحقق حسابي: «دفع ٢٠٠ وباقي ٤٠٠، صح؟» */
    var mathM = q.match(/([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(\d{1,6})[^0-9]{0,12}(?:و|و\s*)?باقي\s*(\d{1,6})/);
    if(mathM && /(صح|مظبوط|كده)/.test(q)){
      var cMt = findCust(mathM[1]);
      var p1 = parseInt(mathM[2], 10), p2 = parseInt(mathM[3], 10);
      if(cMt){
        var owedMt = owedOf(cMt);
        var sumMt = p1 + p2;
        return "الحساب: " + money(p1) + " + " + money(p2) + " = " + money(sumMt) + ".\n" +
          "و" + cMt.name + " عليه " + money(owedMt) + " بالفعل" + (sumMt === owedMt ? " — كلامك مطابق ✅" : " (مش " + money(sumMt) + ").");
      }
    }
    /* رسالة مناسبة (عيد ميلاد/تهنئة) */
    if(/(عيد ميلاد|عيد ميلاده|مناسب[هة]|تهنئ[هة]|مبروك)/.test(q) && /(رسال[هة]|اكتبلي|اكتب لي)/.test(q)){
      var cOc = null;
      customers().forEach(function(c){ if(!cOc && q.indexOf(norm(c.name)) >= 0) cOc = c; });
      if(cOc) return "جاهزة للنسخ — عيد ميلاد " + cOc.name + ":\n«كل سنة وإنت طيب يا " + cOc.name + " 🎉\nعقبال سنين كتير، ولو حابب نجدد اشتراكك الشهر ده خليها هدية مني — خصم بسيط ليك.»";
      return "قولي اسم العميل وأنا أكتب رسالة عيد الميلاد باسمه.";
    }
    /* نمو: عميل كل شهر */
    var growM = q.match(/(?:زودت|اضفت|أضفت|جبت)\s*(?:عميل(?:\s*واحد)?|(\d{1,3})\s*عميل)\s*(?:كل\s*شهر)?/);
    if(growM && /(بعد|شهور|كام عميل)/.test(q)){
      var perMonthNew = growM[1] ? (parseInt(growM[1], 10) || 1) : 1;
      var monthsG = 6;
      var mm = q.match(/بعد\s*(\d{1,2})\s*(شهور|شهر)/);
      if(mm) monthsG = parseInt(mm[1], 10);
      var nowC = customers().length;
      var activeS = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; });
      var avgPrice = activeS.length ? Math.round(activeS.reduce(function(a,x){ return a + (+x.price||0); }, 0) / activeS.length) : 0;
      return "لو زودت " + perMonthNew + " عميل كل شهر:\n" +
        "• بعد " + monthsG + " شهور: " + (nowC + perMonthNew * monthsG) + " عميل (بدل " + nowC + ").\n" +
        (avgPrice ? "• الدخل الشهري يزيد " + money(avgPrice * perMonthNew) + " كل شهر، ويبقى " + money(avgPrice * perMonthNew * monthsG) + " زيادة بعد " + monthsG + " شهور." : "");
    }
    /* ناس سألت ومشترتش */
    if(/(سالوا|سألوا|سالت|سألت|جالي ناس|مشتروش|مشتروش)/.test(q) && /(اعمل ايه|أعمل إيه|هعمل ايه)/.test(q)){
      return "اللي سأل ومشتراش ده ليد، مش خسارة:\n" +
        "1) سجّل اسمه ورقمه في العملاء فورًا (ولو من غير اشتراك).\n" +
        "2) ابعتله رسالة واحدة في نفس اليوم: «لو حابب نبدأ، السعر كذا وكذا، وأقدر أقسطها».\n" +
        "3) بعد ٣ أيام متابعة واحدة بس، وبعدها سيبه — المتابعة الزيادة بتبطّن.\n" +
        "4) اسأل نفسك سؤال واحد: السعر ولا الثقة؟ اللي بيوقف أغلب الناس واحد من الاتنين.";
    }
    /* إزاي أزود دخلي */
    if(/(ازود|أزود|ازيد|أزيد|اكبر|أكبر)\s*(دخلي|الربح|المكسب|مبيعاتي)/.test(q)){
      var tG = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      var owedG = 0; customers().forEach(function(c){ owedG += owedOf(c); });
      var actG = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; });
      var avgG = actG.length ? Math.round(actG.reduce(function(a,x){ return a + (+x.price||0); }, 0) / actG.length) : 0;
      return "أسرع ٣ طرق تزود دخلك:\n" +
        "1) حصّل المتأخرات: عندك " + money(owedG) + " لسه مع العملاء — ده أعلى مكسب بأقل مجهود.\n" +
        (avgG ? "2) عميل جديد واحد = " + money(avgG) + " في الشهر (" + money(avgG * 12) + " في السنة).\n" : "") +
        "3) قلل المصاريف اللي مش بترجع: " + (tG ? money(tG.expTotal) + " مصاريف الشهر" : "راجع بنود المصاريف") + ".";
    }
    /* ملاحظة بصيغة اكتبلي/سجليلي */
    var noteM2 = q.match(/(?:اكتبلي|اكتب ل[يى]|سجليلي|سجل[يى])\s*(?:ملاحظ[هة])\s*(?:علي|على)\s*([\u0600-\u06FF]{2,15})\s*(.*)$/);
    if(noteM2){
      var cNt2 = findCust(noteM2[1]);
      if(cNt2){
        var txtN = String(noteM2[2] || "").replace(/^(?:انها|إنها|انه|إنه|ان|إن)\s*/, "").trim();
        if(txtN){
          cNt2.notes = (String(cNt2.notes || "") ? String(cNt2.notes || "") + " | " : "") + txtN;
          try{ if(typeof persist === "function") persist(); if(typeof render === "function") render(); }catch(e){}
          return "سجلت ملاحظة على " + cNt2.name + ": «" + txtN + "».";
        }
      }
    }
    /* مين مديون أكتر من مبلغ */
    var thrM = q.match(/(?:مديون|عليه|عليهم|فاضل)\s*(?:اكتر|أكتر|اكثر|فوق)\s*من\s*(\d{2,6})/);
    if(!thrM) thrM = q.match(/(\d{2,6})\s*(?:جنيه)?\s*(?:و|أو)?\s*(?:اكتر|أكتر)\s*(?:مديون|عليه)/);
    if(thrM){
      var thr = parseInt(thrM[1], 10);
      var over = customers().map(function(c){ return { n:c.name, o:owedOf(c) }; }).filter(function(x){ return x.o > thr; }).sort(function(a,b){ return b.o - a.o; });
      if(!over.length) return "مفيش حد عليه أكتر من " + money(thr) + " دلوقتي.";
      return "اللي عليهم أكتر من " + money(thr) + " (" + over.length + "):\n" + over.map(function(x){ return "• " + x.n + " — " + money(x.o); }).join("\n");
    }
    /* تجديد لعميل ببطاقة */
    var renCard = q.match(/([\u0600-\u06FF]{2,15})\s*(?:عايز[هة]?|عاوز[هة]?|محتاج[هة]?)?\s*(?:تجدد|يجدد|اجدد|أجدد|جدد)\s*(شهرين|(\d{1,2})\s*(?:شهور|شهر))?/);
    if(renCard && /(بطاق[هة]|اعملي|اعمل|سجل)/.test(q) && typeof aiEmitAction === "function"){
      var cRC = findCust(renCard[1]);
      if(cRC){
        var subRC = (state.subscriptions || []).filter(function(x){ return x.customerId === cRC.id && String(x.status||"") !== "cancelled"; })[0];
        if(subRC){
          var monRC = /شهرين/.test(renCard[2] || "") ? 2 : (parseInt(renCard[3], 10) || 1);
          try{ aiEmitAction({ type:"renew_subscription", customer:cRC.name, platform:platOf(subRC) }); }catch(e){}
          return "بطاقة تجديد " + cRC.name + " (" + platOf(subRC) + ") جاهزة فوق — أكّدها.\n" +
            "المتوقع: " + monRC + " " + (monRC === 2 ? "شهرين" : "شهر") + " = " + money((+subRC.price||0) * monRC) +
            "، وتكلفتك " + money((+subRC.cost||0) * monRC) + ".";
        }
        return cRC.name + " معندوش اشتراك شغال أجدده — تحب أسجله اشتراك جديد؟";
      }
    }
    /* قبل يوم معين: كام واحد هيخلص */
    var beforeDay = q.match(/(?:قبل|لحد|حتى)\s*(?:يوم\s*)?(\d{1,2})/);
    if(beforeDay && /(هيخلص|هينتهي|هتخلص)/.test(q)){
      var dayN2 = parseInt(beforeDay[1], 10);
      var nowD = new Date(today() + "T00:00:00");
      var lim = new Date(nowD.getFullYear(), nowD.getMonth(), dayN2);
      if(lim < nowD) lim.setMonth(lim.getMonth() + 1);
      var limStr = ymd(lim);
      var dueB = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled" && x.end && x.end <= limStr; });
      if(!dueB.length) return "مفيش اشتراك هيخلص قبل " + fmtD(limStr) + " ✅";
      return dueB.length + " هيخلص قبل " + fmtD(limStr) + ":\n" + dueB.map(function(x){
        var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
        return "• " + ((cc && cc.name) || "عميل") + " — " + platOf(x) + " — " + fmtD(x.end);
      }).join("\n");
    }
    /* أفضل عميل في الالتزام بالدفع */
    if(/(احسن|أحسن|افضل|أفضل)\s*عميل/.test(q) && /(دفع|الدفع|سداد|التزام|بيدفع)/.test(q)){
      var rel = customers().map(function(c){
        var b = billed(c);
        return { n:c.name, b:b, p:paidOf(c), ratio:(b > 0 ? paidOf(c) / b : 0) };
      }).filter(function(x){ return x.b > 0; }).sort(function(a,b){ return b.ratio - a.ratio || b.p - a.p; });
      if(!rel.length) return "مفيش حركات مسجلة تحسب منها.";
      return "أحسن عميل في الدفع: " + rel[0].n + " — دفع " + money(rel[0].p) + " من " + money(rel[0].b) + " (" + Math.round(rel[0].ratio * 100) + "%).\n" +
        rel.map(function(x){ return "• " + x.n + ": " + Math.round(x.ratio * 100) + "%"; }).join("\n");
    }
    /* نصايح لشغل الاشتراكات */
    if(/(نصايح|نصائح|نصيحة|نصيحه|advice)/.test(q) && /(اشتراكات|الشغل|المحل|بيزنس)/.test(q)){
      var tips = [];
      var owedT2 = 0; customers().forEach(function(c){ owedT2 += owedOf(c); });
      if(owedT2 > 0) tips.push("حصّل " + money(owedT2) + " المتأخرات قبل أي حاجة — دي فلوس في إيد غيرك.");
      tips.push("خلّي الدفع أول الشهر دايماً، وأي تجديد بلّغه قبلها بيوم.");
      tips.push("سجّل كل عميل برقمه من أول يوم — اللي مش مسجل بيضيع.");
      tips.push("ما تزوّدش عميل جديد على حساب مليان؛ الأماكن بتخلص والخدمة بتتعبن.");
      tips.push("راجع المصاريف الثابتة كل شهر — أصغر بند بيتكرر بياكل الربح.");
      return "نصايح لشغل الاشتراكات:\n" + tips.map(function(t, i){ return (i+1) + ") " + t; }).join("\n");
    }
    /* مجموع دفعتين (سؤال حساب مش أمر) */
    var sumM = q.match(/([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(\d{1,6})[^0-9]{0,14}(\d{1,6})\s*(?:اجمالي|إجمالي|المجموع|كام)/);
    if(!sumM) sumM = q.match(/([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(\d{1,6})[^0-9]{0,14}(\d{1,6})/);
    if(sumM && /(اجمالي|إجمالي|المجموع|كام)/.test(q) && /(امبارح|النهاردة|النهارده|و)/.test(q)){
      var cSum = findCust(sumM[1]);
      if(cSum){
        var s1 = parseInt(sumM[2], 10), s2 = parseInt(sumM[3], 10);
        var totSum = s1 + s2;
        return "المجموع " + money(totSum) + " (" + money(s1) + " + " + money(s2) + ").\n" +
          "و" + cSum.name + " عليه " + money(owedOf(cSum)) + " دلوقتي. لو عايز أسجل الدفعتين قولي «" + cSum.name + " دفع " + s1 + "» و«دفع " + s2 + "» وأنا أعملك بطاقتين.";
      }
    }
    /* تداخل اشتراكات لعميل */
    if(/([\u0600-\u06FF]{2,15})\s*عندها?\s*(اشتراكين|اكتر من اشتراك|أكتر من اشتراك)/.test(q)){
      var cOv = null;
      customers().forEach(function(c){ if(!cOv && q.indexOf(norm(c.name)) >= 0) cOv = c; });
      if(cOv){
        var subsOv = (state.subscriptions || []).filter(function(x){ return x.customerId === cOv.id && String(x.status||"") !== "cancelled"; });
        if(subsOv.length <= 1) return "لأ، " + cOv.name + " عنده " + subsOv.length + " اشتراك شغال بس" + (subsOv.length ? " (" + platOf(subsOv[0]) + ")" : "") + " — مفيش تداخل.";
        return "أيوه، " + cOv.name + " عنده " + subsOv.length + ":\n" + subsOv.map(function(x){ return "• " + platOf(x) + " — " + money(x.price) + " — ينتهي " + fmtD(x.end); }).join("\n");
      }
    }
    /* أثر تخفيض السعر */
    var cutM = q.match(/(?:خفضت|قللت|نزلت)\s*(?:سعر)?\s*([\u0600-\u06FF\w]{2,20})\s*(?:بـ|ب)?\s*(\d{2,6})/);
    if(cutM && /(هخسر|اخسر|أخسر|كام|هيقل)/.test(q)){
      var keyCut = aliasFor(cutM[1]) || norm(cutM[1]).replace(/[^A-Za-z\u0600-\u06FF]+$/, "");
      var cut = parseInt(cutM[2], 10);
      var hitsCut = 0, revLoss = 0;
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        if(platOf(x).toLowerCase().indexOf(keyCut) < 0) return;
        hitsCut++; revLoss += cut;
      });
      if(hitsCut){
        return "لو خفضت سعر " + cutM[1] + " بـ " + money(cut) + ":\n• " + hitsCut + " عميل هيتأثر\n• تخسر " + money(revLoss) + " في الشهر (" + money(revLoss * 12) + " في السنة)\n" +
          "لو ده هيمنع عميل من المشي، احسبها: فقدان عميل = خسارة " + money(Math.round(revLoss / Math.max(1, hitsCut))) + " كل شهر.";
      }
      return "مفيش عميل شغال على " + cutM[1] + "، فتخفيض " + money(cut) + " مش بيأثر على حد.";
    }
    /* رسالة تحذير وقورة */
    if(/(تحذير|إنذار|انذار|وقور[هة]|حازم[هة])/.test(q) && /(رسال[هة]|اكتبلي|اكتب لي)/.test(q)){
      var cWarn = null;
      customers().forEach(function(c){ if(!cWarn && q.indexOf(norm(c.name)) >= 0) cWarn = c; });
      if(cWarn){
        var owW = owedOf(cWarn);
        return "جاهزة للنسخ — تحذير وقور لـ " + cWarn.name + ":\n«" + cWarn.name + "، فاضل " + money(owW) + " من " + fmtD(today()) + ".\n" +
          "محتاج نحدد تاريخ السداد خلال ٣ أيام، وإلا هوقف الخدمة لحد ما تتسدد — مش بحب أعمل كده بس الالتزام لازم يكون من الطرفين.\n" +
          "لو في ظرف، قولي وأنا أقسطها.»";
      }
    }
    /* هيخلص النهاردة */
    if(/(هيخلص|هينتهي|هتخلص)\s*(النهاردة|النهارده|اليوم)/.test(q) || /(النهاردة|النهارده)\s*(فيه|في)\s*(حد|مين)\s*(هيخلص|هينتهي)/.test(q)){
      var tToday = today();
      var dueT2 = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled" && String(x.end||"") === tToday; });
      if(!dueT2.length) return "مفيش اشتراك بينتهي النهاردة (" + fmtD(tToday) + ") ✅";
      return "بينتهي النهاردة (" + fmtD(tToday) + "):\n" + dueT2.map(function(x){
        var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
        return "• " + ((cc && cc.name) || "عميل") + " — " + platOf(x) + " — " + money(x.price);
      }).join("\n");
    }
    /* الدفع بالفيزا/المحفظة */
    if(/(فيزا|فوري|فودافون كاش|محفظ[هة]|انستاباي|instapay|تحويل)/.test(q) && /(ينفع|ممكن|يدفع|دفع)/.test(q)){
      return "أيوه ينفع — التطبيق بيسجل الدفعة بأي طريقة (كاش، فيزا، تحويل، محفظة)؛ المهم تسجلها في نفس يومها.\n" +
        "في الشات: «خالد دفع ٣٠٠ كاش» أو «سارة حولت ١٠٠ فودافون كاش» وأنا أعملك بطاقة.\n" +
        "لو الفيزا بتاخد يومين للتحصيل، سجلها يوم ما تقبضها فعلاً عشان الخزنة تفضل مظبوطة.";
    }
    /* نقطة التعادل */
    if(/(يغطي|تغطي|تعادل|break.?even)/.test(q) && /(مصاريف|عميل|عملاء)/.test(q)){
      var fixedC = 0;
      (state.accounts || []).forEach(function(a){ fixedC += (+a.renewalCost||0); });
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") fixedC += (+x.cost||0); });
      var tB = totalsFor(today().slice(0,8) + "01", today(), "الشهر");
      var expB = tB ? (+tB.expTotal||0) : 0;
      var need = fixedC + expB;
      var actB = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; });
      var avgB = actB.length ? Math.round(actB.reduce(function(a,x){ return a + (+x.price||0); }, 0) / actB.length) : 0;
      if(!avgB) return "مش عارف أحسب نقطة التعادل من غير أسعار اشتراكات مسجلة.";
      var marginB = Math.max(1, Math.round(avgB - (fixedC / Math.max(1, actB.length))));
      return "مصاريفك الشهرية (ثابتة + مسجلة) " + money(need) + ".\n" +
        "بمتوسط " + money(avgB) + " للعميل، محتاج حوالي " + Math.ceil(need / avgB) + " عميل لتغطية المصاريف.\n" +
        "عندك " + actB.length + " دلوقتي، فالفارق " + Math.max(0, Math.ceil(need / avgB) - actB.length) + " عميل.";
    }
    /* نص اللي عليه */
    var halfOwed = q.match(/(?:لو\s*)?([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(?:نص|نصف)/);
    if(halfOwed && !/(الخزن[هة]|الكاش|في ايدي|معايا)/.test(q)){
      var cHalf = findCust(halfOwed[1]);
      if(cHalf){
        var owH = owedOf(cHalf);
        return "لو " + cHalf.name + " دفع النص (" + money(Math.round(owH / 2)) + "): يبقى فاضل " + money(owH - Math.round(owH / 2)) + " من " + money(owH) + ".";
      }
    }

    /* أكتر منصة بيطلبها الناس */
    if(/(اكتر|أكتر|اشهر|أشهر)\s*(منص[هة]|باق[هة])\s*(بيطلب|مطلوب|الناس)/.test(q) || /(اكتر|أكتر)\s*منص[هة]/.test(q)){
      var cntPlat = {};
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var k = platOf(x); cntPlat[k] = (cntPlat[k] || 0) + 1;
      });
      var keysP = Object.keys(cntPlat).sort(function(a,b){ return cntPlat[b] - cntPlat[a]; });
      if(!keysP.length) return "مفيش اشتراكات مسجلة لسه، فمش عارف الأكثر طلباً.";
      return "أكتر منصة مطلوبة عندك: " + keysP[0] + " (" + cntPlat[keysP[0]] + " عميل).\n" +
        keysP.map(function(k){ return "• " + k + ": " + cntPlat[k]; }).join("\n");
    }

    /* متابعة عميل بكره */
    var folM = q.match(/(?:فكرني|نبهني|افتكرني)\s*(?:اني|إني)?\s*(?:اتابع|أتابع|اكلم|أكلم)\s*([\u0600-\u06FF]{2,15})/);
    if(!folM) folM = q.match(/(?:اتابع|أتابع|اكلم|أكلم)\s*([\u0600-\u06FF]{2,15})/);
    if(folM && /(بكره|بكرة|فكرني|نبهني|متابع[هة])/.test(q)){
      var cFol = findCust(folM[1]);
      if(cFol){
        var noteFol = "متابعة بكره — اتكلمت معاه " + fmtD(today());
        cFol.notes = (String(cFol.notes || "") ? String(cFol.notes || "") + " | " : "") + noteFol;
        try{ if(typeof persist === "function") persist(); if(typeof render === "function") render(); }catch(e){}
        return "سجلت متابعة على " + cFol.name + ". " + (owedOf(cFol) > 0 ? "وعليه " + money(owedOf(cFol)) + "." : "ومش عليه باقي.");
      }
    }

    /* كام واحد دفع المتأخرات */
    if(/(كام|مين)\s*(واحد|عميل)?\s*(دفع|سدد)\s*(المتأخرات|المتاخرات|كل حاج[هة]|اللي عليه)/.test(q)){
      var settled = customers().filter(function(c){ return billed(c) > 0 && owedOf(c) === 0; });
      if(!settled.length) return "مفيش حد سدد كل حاجة لسه.";
      return "سددوا كل حاجة (" + settled.length + "):\n" + settled.map(function(c){ return "• " + c.name + " — " + money(paidOf(c)); }).join("\n");
    }
    return "";
  }
  function saleRewrite(t){
    var n = norm(t).replace(/\s+/g, " ").trim();
    var m = n.match(/^سجل بيع\s*(\d{2,6})\s*ل\s*([\u0600-\u06FF]{2,15})\s+(.+)$/);
    if(m) return "سجل بيع ل" + m[2] + " " + m[1] + " " + m[3];
    return null;
  }
  window.sendChat = function(text){
    try{
      var sr = saleRewrite(text);
      if(sr){
        var bS = chatMessages.length;
        chain.apply(this, [sr]);
        for(var iS = bS; iS < chatMessages.length; iS++){
          if(chatMessages[iS] && chatMessages[iS].who === "user" && chatMessages[iS].text === sr){ chatMessages[iS].text = String(text||""); break; }
        }
        if(typeof renderChatMessages === "function") renderChatMessages();
        return;
      }
    }catch(e){}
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

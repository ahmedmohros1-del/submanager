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
    var rawQ = String(text || "").replace(/\s+/g, " ").trim();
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
       !/(بيدفع|دفع|فاضل|عليه|رفعت|زود|أزود|سعر|باقه|باقة|هياثر|هيأثر|ياثر|خطة|خطه|سجل|ضيف|اضيف|أضيف|بعت|صرفت|مصروف|احذف|امسح)/.test(q)){
      var nC = customers().length;
      var nS = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; }).length;
      return "عندك " + nC + " عميل، و" + nS + " اشتراك شغال.";
    }
    /* مبيعات النهاردة */
    if(/(مبيعاتي|مبيعات|بعتها|دخل)\s*(النهاردة|النهارده|اليوم)/.test(q) && /(كام|قد ايه|قدايه)/.test(q)){
      var t0 = (typeof todayStr === "function") ? todayStr() : "";
      var sT = 0, pT = 0;
      try{
        if(typeof financeTotals === "function"){
          var fT = financeTotals({ from: t0, to: t0, label: "النهاردة" });
          if(fT){ sT = (+fT.sales||0); pT = (+fT.paid||0); }
        }
      }catch(e){}
      if(!sT && !pT){
        (state.sales || []).forEach(function(x){ if(x.date === t0){ sT += (+x.amount||0); pT += (+x.paid||0); } });
        (state.subscriptions || []).forEach(function(x){ if(x.start === t0) pT += (+x.paid||0); });
      }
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
    /* كل عميل دفع كام */
    if(/كل\s*عميل/.test(q) && /(دفع|دفعوا|اتدفع)/.test(q) && /(كام|قد ايه|قدايه)/.test(q)){
      var cs2 = customers();
      if(cs2.length) return "اللي دفعه كل عميل:\n" + cs2.map(function(c){
        return "• " + c.name + " — دفع " + money(paidOf(c)) + " من " + money(billed(c)) + "، فاضل " + money(owedOf(c));
      }).join("\n");
    }
    /* هيبقى فاضل على حد؟ */
    if(/(فاضل|هيفضل)\s*(علي|على)\s*(حد|حد تاني|الناس)/.test(q)){
      var owedL = 0;
      customers().forEach(function(c){ owedL += owedOf(c); });
      return owedL > 0 ? "لسه على العملاء " + money(owedL) + " لحد دلوقتي." : "مفيش حد عليه حاجة دلوقتي ✅";
    }
    /* مصاريفي بقت كام بعد المصروف ده */
    if(/(مصاريفي|مصروفاتي)\s*(بقت|هتبقى)\s*(كام|قد ايه)/.test(q)){
      var t5 = totals();
      if(t5){
        var pend = 0;
        for(var mi3 = (typeof chatMessages !== "undefined" ? chatMessages.length - 1 : -1); mi3 >= 0 && !pend; mi3--){
          var m3 = chatMessages[mi3];
          if(m3 && m3.action && m3.action.type === "add_expense" && m3.actionState === "pending"){
            pend = (+m3.action.amount || 0);
          }
        }
        return "مصاريف الشهر المسجلة " + money(t5.expTotal) +
          (pend ? "، ولو سجلت المصروف اللي فوق (" + money(pend) + ") تبقى " + money(t5.expTotal + pend) : "") + ".";
      }
    }
    /* لو المصاريف زادت X كل شهر، الربح السنوي */
    var incExpM = q.match(/لو\s*(?:مصاريفي|مصروفاتي)\s*(?:زادت|زاد|هتزيد)\s*(\d{1,6})/);
    if(incExpM && /(السنه|سنه|سنوي|سنويا)/.test(q)){
      var t6 = totals();
      if(t6){
        var addE = parseInt(incExpM[1], 10);
        var yearly = ((+t6.profit||0) - addE) * 12;
        return "ربحك السنوي على الحال ده حوالي " + money((+t6.profit||0) * 12) + ". لو المصاريف زادت " +
          money(addE) + " كل شهر، يبقى " + money(yearly) + " في السنة.";
      }
    }

    /* الأسعار كفاية ولا محتاج أرفع */
    if(/(الاسعار|الأسعار|اسعاري|أسعاري)/.test(q) && /(كافي|كفايه|كفاية|ارفع|أرفع|محتاج)/.test(q)){
      var rowsP = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var pr = (+x.price||0), co = (+x.cost||0);
        if(pr <= 0) return;
        var c0 = customers().filter(function(c){ return c.id === x.customerId; })[0];
        rowsP.push({ n:(c0 && c0.name) || "عميل", p:pr, c:co, m:pr - co, pct: co ? Math.round(((pr - co) / pr) * 100) : 100 });
      });
      if(rowsP.length){
        var weak = rowsP.filter(function(r){ return r.m <= 0 || r.pct < 30; });
        var avgM = Math.round(rowsP.reduce(function(a,r){ return a + r.m; }, 0) / rowsP.length);
        return "متوسط مكسبك من الاشتراك " + money(avgM) + " في الشهر.\n" +
          (weak.length
            ? "محتاج ترفع على: " + weak.map(function(r){ return r.n + " (" + money(r.p) + " − تكلفة " + money(r.c) + ")"; }).join("، ") + "."
            : "كل الأسعار كويسة، مفيش عميل تحت ٣٠٪ هامش.");
      }
      return "مفيش اشتراكات مسجلة بأسعار أحسب عليها.";
    }
    /* مين محتاج متابعة الأسبوع ده */
    if(/(متابع|محتاج متابعه|محتاج متابعة)/.test(q) && /(اسبوع|أسبوع|الاسبوع|الأسبوع)/.test(q)){
      var fol = [];
      customers().forEach(function(c){
        if(owedOf(c) > 0) fol.push("• " + c.name + " — عليه " + money(owedOf(c)) + " محتاج تحصيل");
      });
      var t7 = (typeof todayStr === "function") ? todayStr() : "";
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled" || !x.end) return;
        var d7 = (typeof diffDays === "function") ? diffDays(t7, x.end) : 99;
        if(d7 <= 7){
          var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
          fol.push("• " + ((cc && cc.name) || "عميل") + " — " + (x.platformName || "اشتراك") + " " +
            (d7 < 0 ? "خلص من " + Math.abs(d7) + " يوم" : "باقي " + d7 + " يوم"));
        }
      });
      return fol.length ? "محتاجين متابعة:\n" + fol.join("\n") : "مفيش حد محتاج متابعة الأسبوع ده ✅";
    }
    /* ملخص جاهز للإرسال */
    if(!/رسال(ة|ه)\s*ل/.test(q) && (/(اكتبلي|اكتب لي|جهزلي)\s*(ملخص|تقرير)/.test(q) || (/ملخص/.test(q) && /(واتساب|ابعته|أبعته)/.test(q)))){
      var t8 = totals();
      if(t8){
        var top8 = customers().map(function(c){ return { n:c.name, b:billed(c) }; }).sort(function(a,b){ return b.b - a.b; })[0];
        return "جاهز للنسخ:\n«ملخص الشغل — " + (typeof fmtDate === "function" ? fmtDate((typeof todayStr === "function" ? todayStr() : "")) : "") + "»\n" +
          "• المبيعات: " + money(t8.sales) + "\n• المحصّل: " + money(t8.paid) + "\n• المصاريف: " + money(t8.expTotal) +
          "\n• الربح: " + money(t8.profit) +
          (top8 ? "\n• أكبر عميل: " + top8.n : "");
      }
    }
    /* نصيب كل عميل من المصاريف */
    if(/نصيب/.test(q) && /(مصاريف|مصروفات)/.test(q)){
      var t9 = totals();
      var nC9 = customers().length;
      if(t9 && nC9){
        var share = Math.round((+t9.expTotal||0) / nC9);
        return "مصاريف الشهر " + money(t9.expTotal) + " على " + nC9 + " عميل = " + money(share) + " نصيب كل عميل.\n" +
          customers().map(function(c){ return "• " + c.name + " — " + money(share) + " مصاريف، وبيدفع " + money(billed(c)); }).join("\n");
      }
    }

    /* رسالة لعميل بالاسم */
    var msgM = q.match(/رسال(?:ة|ه)\s*(?:اعتذار\s*)?ل\s*([\u0600-\u06FF]{2,15})/);
    if(msgM){
      var cMsg = null;
      customers().forEach(function(c){ if(norm(c.name) === norm(msgM[1])) cMsg = c; });
      if(cMsg){
        var owM = owedOf(cMsg);
        return "جاهزة للنسخ — رسالة " + cMsg.name + ":\n«أهلاً " + cMsg.name + "، اعتذار عن أي إزعاج بخصوص اشتراكك. " +
          (owM > 0 ? "فاضل " + money(owM) + " ولو تحب نظبطها على دفعتين قولي. " : "") +
          "لو عايز تجدد أو توقف قولي وأنا أظبطه على طول.»";
      }
    }
    /* خالد دفع كام مرة الشهر ده */
    var timesM = q.match(/([\u0600-\u06FF]{2,15})\s*دفع\s*(مرتين|كام مرة|اكتر من مرة|مرة واحدة|مره)/);
    if(timesM && /(الشهر|مرة|مره|مرتين)/.test(q)){
      var cT = null;
      customers().forEach(function(c){ if(norm(c.name) === norm(timesM[1])) cT = c; });
      if(cT){
        var cnt = 0;
        (state.subscriptions || []).forEach(function(x){
          if(x.customerId === cT.id) (x.history || []).forEach(function(h){ if((+h.paid||0) > 0) cnt++; });
        });
        (state.salePayLog || []).forEach(function(l){ if(norm(l.customer || "") === norm(cT.name)) cnt++; });
        if(!cnt && paidOf(cT) > 0) cnt = 1;
        return cT.name + " دفع " + cnt + (cnt === 1 ? " مرة" : " مرات") + " مسجلة، وإجمالي اللي دفعه " + money(paidOf(cT)) + ".";
      }
    }
    /* خطة الشهر الجاي */
    if(/(خطة|خطه|plan)/.test(q) && /(الشهر الجاي|الشهر القادم)/.test(q)){
      var tP = totals();
      var activeSubs = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; });
      var expected = activeSubs.reduce(function(a,x){ return a + (+x.price||0); }, 0);
      var owedP = 0;
      customers().forEach(function(c){ owedP += owedOf(c); });
      return "خطة الشهر الجاي:\n• العملاء: " + customers().length + " (منهم " + activeSubs.length + " اشتراك شغال)\n" +
        "• الدخل المتوقع: " + money(expected) + " من الاشتراكات" + (owedP ? " + " + money(owedP) + " متأخرات لسه" : "") + "\n" +
        "• المصاريف المتوقعة: " + (tP ? money((+tP.expTotal||0) + (+tP.costTotal||0)) : "لسه مفيش") + "\n" +
        "• أهم حاجة: حصّل " + money(owedP) + " قبل ما تبدأ الشهر.";
    }
    /* لو غيرت سعر منصة لـ X */
    var chgM = q.match(/غيرت\s*سعر\s*([\u0600-\u06FF\w]{2,15})\s*(?:ل|الي|إلى|بـ)\s*(\d{1,6})/);
    if(chgM){
      var pl2 = norm(chgM[1]);
      var newP = parseInt(chgM[2], 10);
      var hits = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var nmP = norm(x.platformName || "");
        if(nmP.indexOf(pl2) < 0) return;
        var cc2 = customers().filter(function(c){ return c.id === x.customerId; })[0];
        hits.push({ n:(cc2 && cc2.name) || "عميل", old:(+x.price||0), diff:newP - (+x.price||0) });
      });
      if(hits.length){
        return "لو سعر " + chgM[1] + " بقى " + money(newP) + ":\n" + hits.map(function(h){
          return "• " + h.n + " — من " + money(h.old) + " لـ " + money(newP) + " (" + (h.diff >= 0 ? "+" : "") + money(h.diff) + ")";
        }).join("\n");
      }
      return "مفيش اشتراك شغال على " + chgM[1] + " دلوقتي، فالسعر " + money(newP) + " مش هيأثر على حد. لو عندك مبيعات " + chgM[1] + " قديمة، جرّب تقولي اسم العميل.";
    }
    /* سيناريو: واحد دفع النص والتاني مشي */
    if(/دفع\s*النص/.test(q) && /(مشي|سابني|راح)/.test(q)){
      var paidC = null, leftC = null;
      customers().forEach(function(c){
        if(q.indexOf(norm(c.name)) >= 0){ if(!paidC) paidC = c; else if(!leftC) leftC = c; }
      });
      if(paidC && leftC){
        var gain = Math.round(owedOf(paidC) / 2);
        var loss = billed(leftC);
        return "لو " + paidC.name + " دفع النص (" + money(gain) + ") و" + leftC.name + " مشي (تفقد " + money(loss) + " في الشهر)، " +
          "صافي التغيير " + money(gain - loss) + " — يعني انت " + (gain - loss >= 0 ? "كسبان" : "خسران") + ".";
      }
    }

    /* تقرير الشهر: مبيعات، مصاريف، ربح، وأكبر عميل */
    if(/(تقرير|ملخص)/.test(q) && /(الشهر|شهر)/.test(q) && /(مبيعات|مصاريف|ربح)/.test(q)){
      var t4 = totals();
      if(t4){
        var topC = customers().map(function(c){ return { n:c.name, b:billed(c) }; })
          .sort(function(a,b){ return b.b - a.b; })[0];
        return "تقرير الشهر:\n• المبيعات: " + money(t4.sales) +
          "\n• المحصّل: " + money(t4.paid) +
          "\n• المصاريف: " + money(t4.expTotal) +
          "\n• تكلفة الاشتراكات: " + money(t4.costTotal) +
          "\n• الربح: " + money(t4.profit) +
          (topC ? "\n• أكبر عميل: " + topC.n + " (" + money(topC.b) + ")" : "");
      }
    }
    /* لو عميل سابني: مين أكبر عميل بعد كده */
    var leftM = q.match(/لو\s+([\u0600-\u06FF]{2,15})\s*(?:سابني|ساب|مشي|مشى|راح)/);
    if(leftM && /(اكبر|أكبر|احسن|أحسن|مين)/.test(q)){
      var gone = null;
      customers().forEach(function(c){ if(norm(c.name) === norm(leftM[1])) gone = c; });
      if(gone){
        var rest = customers().filter(function(c){ return c.id !== gone.id; })
          .map(function(c){ return { n:c.name, b:billed(c) }; })
          .sort(function(a,b){ return b.b - a.b; });
        if(rest.length && rest[0].b > 0)
          return "لو " + gone.name + " سابك، أكبر عميل عندك يبقى " + rest[0].n + " (" + money(rest[0].b) + ").";
        return "لو " + gone.name + " سابك، مفيش عميل تاني بأرقام.";
      }
    }
    /* لو عميل دفع الباقي كله: الكاش يبقى كام */
    var payAllM = q.match(/لو\s+([\u0600-\u06FF]{2,15})\s+دفع\s+(?:الباقي|الباقى|كل)/);
    if(payAllM){
      var cAll = null;
      customers().forEach(function(c){ if(norm(c.name) === norm(payAllM[1])) cAll = c; });
      if(cAll){
        var cash0 = 0;
        (state.sales || []).forEach(function(x){ cash0 += (+x.paid||0); });
        (state.subscriptions || []).forEach(function(x){ if(String(x.status||"")!=="cancelled") cash0 += (+x.paid||0); });
        (state.expenses || []).forEach(function(x){ cash0 -= (+x.amount||0); });
        return "لو " + cAll.name + " دفع الباقي (" + money(owedOf(cAll)) + ")، الكاش في إيدك يبقى " +
          money(cash0 + owedOf(cAll)) + ".";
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
    /* كام واحد لسه عليه فلوس / مين عليه فلوس */
    if(/(كام\s*(واحد|واحده|عميل|عميله|نفس)|مين)\s*(اللي|اللى|هو|هما)?\s*(لسه|لسة)?\s*(عليه|عليهم|عليها|مديون)\s*(فلوس|مبلغ|باقي|باقى|فاضل)?/.test(q) && /(فلوس|مبلغ|باقي|باقى|فاضل|عليه|عليهم|مديون)/.test(q)){
      var owedList = customers().map(function(c){ return { c:c, o:owedOf(c) }; }).filter(function(x){ return x.o > 0; });
      if(!owedList.length) return "مفيش حد عليه فلوس دلوقتي — كله متحصّل ✅";
      var owedSum = 0; owedList.forEach(function(x){ owedSum += x.o; });
      return "اللي عليهم فلوس (" + owedList.length + "):\n" + owedList.map(function(x){
        return "• " + x.c.name + " — " + money(x.o);
      }).join("\n") + "\nالإجمالي " + money(owedSum) + ".";
    }
    /* محتاج تجدد ايه */
    var anyNamed = false;
    customers().forEach(function(c){ if(q.indexOf(norm(c.name)) >= 0) anyNamed = true; });
    if(!anyNamed && /(محتاج|لازم)\s*(اجدد|أجدد|تجدد|جدد)\s*(ايه|إيه|مين)/.test(q)){
      var soon = [];
      (state.subscriptions || []).forEach(function(x){
        if(String(x.status||"") === "cancelled") return;
        var d = 999;
        try{ d = Math.round((new Date(x.end + "T00:00:00") - new Date(todayStr() + "T00:00:00")) / 86400000); }catch(e){}
        if(d <= 7) soon.push({ c:(customers().filter(function(c){ return c.id === x.customerId; })[0]||{}).name || "عميل", p:x.platformName, d:d });
      });
      (state.accounts || []).forEach(function(a){
        var d = 999;
        try{ d = Math.round((new Date(a.end + "T00:00:00") - new Date(todayStr() + "T00:00:00")) / 86400000); }catch(e){}
        if(d <= 7) soon.push({ c:"حسابك", p:(a.platformName||"") + " (" + (a.name||"") + ")", d:d });
      });
      if(!soon.length) return "مفيش حاجة محتاجة تجديد خلال الأسبوع الجاي ✅";
      return "محتاج تجدد " + soon.length + ":\n" + soon.map(function(s){
        return "• " + s.c + " — " + s.p + " — " + (s.d < 0 ? "خلص من " + Math.abs(s.d) + " يوم" : (s.d === 0 ? "بينتهي النهاردة" : "باقي " + s.d + " يوم"));
      }).join("\n");
    }
    /* النتفلكس بتع خالد هتخلص امتي وهل محتاج اجددها */
    var expM = q.match(/([\u0600-\u06FF\w]{3,20})\s*بتع\s*([\u0600-\u06FF]{2,15})/);
    if(expM && /(هتخلص|هيخلص|ينتهي|تنتهي|هتتجدد|اجدد|أجدد|تجديد|امتي|امتى|بكام)/.test(q)){
      var cExp = findCust(expM[2]);
      var plExp = norm(expM[1]).replace(/^(ال)/, "");
      var plKey = aliases[plExp] || plExp;
      if(cExp){
        var subExp = (state.subscriptions || []).filter(function(x){
          if(x.customerId !== cExp.id || String(x.status||"") === "cancelled") return false;
          var raw = String(x.platformName || "").toLowerCase();
          var nm = norm(x.platformName || "").toLowerCase();
          return raw.indexOf(plKey) >= 0 || raw.indexOf(plExp) >= 0 || nm.indexOf(plExp) >= 0 || nm.indexOf(plKey) >= 0;
        })[0];
        if(!subExp){
          var mineSubs = (state.subscriptions || []).filter(function(x){ return x.customerId === cExp.id && String(x.status||"") !== "cancelled"; });
          if(mineSubs.length === 1) subExp = mineSubs[0];
        }
        if(subExp){
          var daysLeft = 0;
          try{ daysLeft = Math.round((new Date(subExp.end + "T00:00:00") - new Date(todayStr() + "T00:00:00")) / 86400000); }catch(e){}
          var dl = (typeof fmtDate === "function") ? fmtDate(subExp.end) : subExp.end;
          var txt = cExp.name + " — " + (subExp.platformName || expM[1]) + " بيساوي " + money(subExp.price) + " وبينتهي يوم " + dl + " (باقي " + daysLeft + " يوم).";
          txt += (daysLeft <= 0) ? " محتاج تجدد على طول." : " لسه مش محتاج تجدد دلوقتي.";
          var acc = (state.accounts || []).filter(function(a){ return a.id === subExp.accountId; })[0];
          if(acc && acc.end){
            var accDays = 0;
            try{ accDays = Math.round((new Date(acc.end + "T00:00:00") - new Date(todayStr() + "T00:00:00")) / 86400000); }catch(e){}
            if(accDays <= 7) txt += "\nبس الحساب اللي شغال عليه (" + (acc.name || "") + ") بينتهي بعد " + Math.max(0, accDays) + " يوم — جدد الحساب قبل كده.";
          }
          return txt;
        }
      }
    }
    /* فاضل على خالد كام / فاضل عليه كام (ضمير) */
    var priceHyp = /(لو|رفعت|غيرت|زودت|خفضت|هيبقى|هتكون)/.test(q) && /(سعر|اسعار|أسعار|بكام)/.test(q);
    var owedM = !priceHyp && q.match(/([\u0600-\u06FF]{2,15})\s*(?:لسه|لسة)?\s*(?:فاضل|باقي|باقى|متبقي|متبقى)\s*(?:عليه|عليها)?\s*(?:كام|قد ايه|قدايه)/)
             || q.match(/([\u0600-\u06FF]{2,15})\s*(?:لسه|لسة)\s*(?:عليه|عليها)\s*(?:كام|قد ايه|قدايه)/)
             || q.match(/(?:فاضل|باقي|باقى|متبقي)\s*(?:على|علي)\s*([\u0600-\u06FF]{2,15})\s*(?:كام|قد ايه|قدايه)/);
    if(owedM){
      var cOw = findCust(owedM[1]);
      if(cOw) return oweText(cOw);
    }
    /* «هو فاضل عليه كام» — الضمير بيرجع لآخر عميل اتكلمنا عنه */
    if(!priceHyp && /(فاضل|باقي|باقى|متبقي)\s*(?:عليه|عليها)\s*(?:كام|قد ايه|قدايه)|(?:كام|قد ايه)\s*(?:فاضل|باقي|باقى)\s*(?:عليه|عليها)/.test(q)){
      var lastOw = null;
      customers().forEach(function(c){ if(!lastOw && q.indexOf(norm(c.name)) >= 0) lastOw = c; });
      if(!lastOw){
        for(var mi1 = (typeof chatMessages !== "undefined" && chatMessages ? chatMessages.length - 1 : -1); mi1 >= 0 && !lastOw; mi1--){
          var mt1 = norm((chatMessages[mi1] || {}).text || "");
          customers().forEach(function(c){ if(!lastOw && mt1.indexOf(norm(c.name)) >= 0) lastOw = c; });
        }
      }
      if(lastOw) return oweText(lastOw);
    }
    /* دفعة على البيع */
    var salePayM = q.match(/(?:دفع|دفعة)\s*(\d{1,6})[^0-9]{0,10}(?:علي|على)\s*(?:البيع|المبيعات)/)
                || q.match(/(?:دفعة|دفع)\s*(?:علي|على)\s*(?:البيع|المبيعات)[^0-9]{0,15}(\d{1,6})/);
    if(salePayM && typeof aiEmitAction === "function"){
      var cSP = null;
      customers().forEach(function(c){ if(!cSP && q.indexOf(norm(c.name)) >= 0) cSP = c; });
      var amtSP = parseInt(salePayM[1], 10);
      if(cSP && amtSP > 0){
        try{ aiEmitAction({ type:"sale_payment", customer:cSP.name, amount:amtSP }); }catch(e){}
        return "الدفعة على البيع جاهزة في البطاقة — أكّدها وأنا أخصمها من باقي المبيعات (مش من الاشتراك).";
      }
    }
    /* لو حصّلت كل اللي عند الناس */
    if(/لو\s*(حصّلت|حصلت|قبضت|خدت)/.test(q) && /(ماسك|في ايدي|في إيدي|كاش|معايا|هيبقي|هيبقى)/.test(q)){
      var cashNow = 0;
      (state.sales || []).forEach(function(x){ cashNow += (+x.paid||0); });
      (state.subscriptions || []).forEach(function(x){ if(String(x.status||"") !== "cancelled") cashNow += (+x.paid||0); });
      (state.expenses || []).forEach(function(x){ cashNow -= (+x.amount||0); });
      var owedAll = 0;
      customers().forEach(function(c){ owedAll += owedOf(c); });
      return "في إيدك دلوقتي " + money(cashNow) + "، ولسه عند العملاء " + money(owedAll) +
        ". لو حصّلت الكل تبقى ماسك " + money(cashNow + owedAll) + ".";
    }
    /* شهر جديد: أبدأ بإيه */
    if(/(شهر جديد|هبدأ بإيه|ابدأ بإيه|أبدأ بإيه|ابدأ منين|أبدأ منين|أول حاجة)/.test(q)){
      var plan = [];
      var biggest = customers().map(function(c){ return { n:c.name, o:owedOf(c) }; }).filter(function(x){ return x.o > 0; }).sort(function(a,b){ return b.o - a.o; })[0];
      if(biggest) plan.push("حصّل من " + biggest.n + " (" + money(biggest.o) + ") — ده أكبر مبلغ عندك");
      var soonSub = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; }).map(function(x){
        var d = 999; try{ d = Math.round((new Date(x.end + "T00:00:00") - new Date(todayStr() + "T00:00:00")) / 86400000); }catch(e){}
        var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
        return { n:(cc && cc.name) || "عميل", p:platDisplay(x), d:d };
      }).filter(function(x){ return x.d <= 7; }).sort(function(a,b){ return a.d - b.d; })[0];
      if(soonSub) plan.push("جدد أو اقفل اشتراك " + soonSub.n + " (" + soonSub.p + ") — " + (soonSub.d < 0 ? "خلص من " + Math.abs(soonSub.d) + " يوم" : "باقي " + soonSub.d + " يوم"));
      var bigExp = (state.expenses || []).slice().sort(function(a,b){ return (+b.amount||0) - (+a.amount||0); })[0];
      if(bigExp) plan.push("راجع " + bigExp.title + " (" + money(bigExp.amount) + ") — أكبر بند مصاريف، شوف تقدر تقلله");
      if(!plan.length) return "ابدأ بتسجيل أول بيع أو مصروف الشهر ده، وأنا أمسك لك الحسابات.";
      return "الخطة بالترتيب:\n" + plan.map(function(x, i){ return (i+1) + ") " + x; }).join("\n");
    }
    /* أماكن فاضية على الحسابات */
    if(/(فيه مكان|في مكان|فاضي|فاضى|اماكن|أماكن|سعه|سعة|كام مكان|مكان)/.test(q) && /(حساب|حسابي|الرئيسي|الرئيسى|ازود عميل|أزود عميل|عميل جديد)/.test(q)){
      var accs = state.accounts || [];
      if(!accs.length) return "مفيش حسابات مسجلة عندك لسه.";
      return accs.map(function(a){
        var used = (state.subscriptions || []).filter(function(x){ return x.accountId === a.id && String(x.status||"") !== "cancelled"; }).length;
        var seats = (+a.seats||0);
        var free = Math.max(0, seats - used);
        return "• " + (a.name || a.platformName || "حساب") + " (" + (a.platformName||"") + "): فاضي " + free + " من " + seats + " مكان";
      }).join("\n") + (accs.length === 1 && Math.max(0, (+accs[0].seats||0) - (state.subscriptions||[]).filter(function(x){ return x.accountId === accs[0].id && String(x.status||"") !== "cancelled"; }).length) > 0 ? "\nينفع تزود عميل جديد عليه." : "");
    }
    /* مبيعات امبارح */
    if(/(امبارح|امبارحه|البارحه|البارحة|امس|أمس)/.test(q) && /(عملت|كسبت|بعت|مبيعات|دخل(?!ت)|وقفت|جالي|صرفت)/.test(q) && !/(مكان|فاضي|فاضى|سعه|سعة)/.test(q) && !/(صرفت|سجل|ضيف|بعت|دفع)\s*\d/.test(q) && !/(تذكير|ابعت|رسال)/.test(q)){
      var yT = "";
      try{ var dY = new Date(); dY.setDate(dY.getDate()-1); yT = dY.toISOString().slice(0,10); }catch(e){}
      if(yT && typeof financeTotals === "function"){
        var fY = financeTotals({ from:yT, to:yT, label:"امبارح" });
        if(fY) return "امبارح: مبيعات " + money(fY.sales) + "، اتحصّل " + money(fY.paid) + "، مصاريف " + money(fY.expTotal) + "، الربح " + money(fY.profit) + ".";
      }
    }
    /* توقع بعملاء جداد */
    var projM = q.match(/لو\s*(?:جبت|جاب|ضفت|أضفت|دخلت|زودت)\s*(\d{1,3})\s*(?:عميل|عملاء|واحد|نفس)/);
    if(projM){
      var nNew = parseInt(projM[1], 10);
      var likeC = null;
      customers().forEach(function(c){ if(!likeC && q.indexOf(norm(c.name)) >= 0) likeC = c; });
      var perMonth = 0;
      if(likeC){
        (state.subscriptions || []).forEach(function(x){ if(x.customerId === likeC.id && String(x.status||"") !== "cancelled") perMonth += (+x.price||0); });
        if(!perMonth) (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(likeC.name)) perMonth += (+x.amount||0); });
      }
      if(!perMonth){
        var activeS = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled"; });
        perMonth = activeS.length ? Math.round(activeS.reduce(function(a,x){ return a + (+x.price||0); }, 0) / activeS.length) : 0;
      }
      if(nNew > 0 && perMonth > 0){
        var addInc = nNew * perMonth;
        var tPr = totals();
        return "لو جبت " + nNew + " عميل جداد بيدفعوا " + money(perMonth) + " زي " + (likeC ? likeC.name : "عملائك الحاليين") +
          ": دخل زيادة " + money(addInc) + " في الشهر" + (tPr ? "، وإجمالي المبيعات يبقى " + money((+tPr.sales||0) + addInc) : "") +
          "، وعملاءك يبقوا " + (customers().length + nNew) + ".";
      }
    }
    /* حالة منصة لوحدها */
    var platStM = q.match(/(?:بتاع|حق)\s*([\u0600-\u06FF\w]{3,15})/);
    if(platStM && /(شغال|خلص|وقف|منتهي|لسه)/.test(q) && !/بكام|بكم|سعره كام/.test(q) && !customers().some(function(c){ return q.indexOf(norm(c.name)) >= 0; })){
      var pwSt = norm(platStM[1]);
      var keySt = aliases[pwSt] || pwSt;
      var subsPl = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled" && platName(x).indexOf(keySt) >= 0; });
      if(!subsPl.length) return "مفيش اشتراك " + platStM[1] + " مسجل عندك دلوقتي — مش لاقي حد على المنصة دي.";
      return "اشتراكات " + platStM[1] + " (" + subsPl.length + "):\n" + subsPl.map(function(x){
        var cc2 = customers().filter(function(c){ return c.id === x.customerId; })[0];
        var d2 = 0; try{ d2 = Math.round((new Date(x.end + "T00:00:00") - new Date(todayStr() + "T00:00:00")) / 86400000); }catch(e){}
        return "• " + ((cc2 && cc2.name) || "عميل") + " — " + (d2 < 0 ? "خلص من " + Math.abs(d2) + " يوم" : (d2 === 0 ? "بينتهي النهاردة" : "شغال، باقي " + d2 + " يوم"));
      }).join("\n");
    }
    /* دفعة من عميل مش عليه حاجة مسجلة */
    var payOrphan = q.match(/([\u0600-\u06FF]{2,15})\s*دفع(?!ت)\s*(\d{1,6})/);
    if(payOrphan && !/(علي|على)\s*(البيع|المبيعات)/.test(q)){
      var cOr = findCust(payOrphan[1]);
      if(cOr){
        var hasSub = (state.subscriptions || []).some(function(x){ return x.customerId === cOr.id && String(x.status||"") !== "cancelled"; });
        var owOr = owedOf(cOr);
        if(!hasSub && owOr <= 0){
          return cOr.name + " مفيهوش اشتراك ومش عليه أي باقي مسجل، فمش هحسب " + money(parseInt(payOrphan[2],10)) +
            " على حاجة. تحب أسجله بيع جديد بالمبلغ ده، ولا أسيبه ملاحظة بس؟";
        }
      }
    }
    /* خالد بيدفع كام في الشهر */
    var priceRecall = q.match(/([\u0600-\u06FF]{2,15})\s*(?:بيدفع|بتدفع|هيدفع|بيدفعوا)\s*(?:كام|قد ايه|قدايه)/);
    if(priceRecall){
      var cPr = findCust(priceRecall[1]);
      if(cPr){
        var prSubs = (state.subscriptions || []).filter(function(x){ return x.customerId === cPr.id && String(x.status||"") !== "cancelled"; });
        if(prSubs.length){
          return cPr.name + " بيدفع " + prSubs.map(function(x){ return money(x.price) + " على " + platDisplay(x); }).join(" + ") +
            " في الشهر" + (prSubs.length > 1 ? " (إجمالي " + money(prSubs.reduce(function(a,x){ return a + (+x.price||0); }, 0)) + ")" : "") + ".";
        }
        var prSales = (state.sales || []).filter(function(x){ return norm(x.customerName||"") === norm(cPr.name); });
        if(prSales.length) return cPr.name + " عنده مبيعات بإجمالي " + money(prSales.reduce(function(a,x){ return a + (+x.amount||0); }, 0)) + " ومفيش اشتراك شهري مسجل.";
        return cPr.name + " مفيهوش أي مبلغ مسجل لسه.";
      }
    }
    /* ابعتله تذكير (ضمير) */
    if(/(ابعت|ابعتله|ابعته|رسال)/.test(q) && /تذكير|تذكير|متابعة|متابعه/.test(q)){
      var cRm = null;
      customers().forEach(function(c){ if(!cRm && q.indexOf(norm(c.name)) >= 0) cRm = c; });
      if(cRm){
        var owRm2 = owedOf(cRm);
        return "جاهزة للنسخ — تذكير لـ " + cRm.name + ":\n«أهلاً " + cRm.name + "، تذكير بسيط إن فاضل " +
          (owRm2 > 0 ? money(owRm2) : "مبلغ بسيط") + " عليك. لو تحب نظبطها على دفعتين قولي وأنا أظبطها معاك.»";
      }
    }
    /* كام عميل هيخلص الأسبوع ده */
    if(/(كام|قد ايه|قدايه)\s*(عميل|اشتراك|واحد)\s*(هيخلص|هينتهي|هتخلص)/.test(q)){
      var dueList = (state.subscriptions || []).filter(function(x){
        if(String(x.status||"") === "cancelled") return false;
        var d = 999; try{ d = Math.round((new Date(x.end + "T00:00:00") - new Date(todayStr() + "T00:00:00")) / 86400000); }catch(e){}
        return d <= 7;
      });
      if(!dueList.length) return "مفيش اشتراك هيخلص خلال الأسبوع الجاي ✅";
      return dueList.length + " هيخلص خلال الأسبوع:\n" + dueList.map(function(x){
        var cc3 = customers().filter(function(c){ return c.id === x.customerId; })[0];
        var d3 = 0; try{ d3 = Math.round((new Date(x.end + "T00:00:00") - new Date(todayStr() + "T00:00:00")) / 86400000); }catch(e){}
        return "• " + ((cc3 && cc3.name) || "عميل") + " — " + platDisplay(x) + " — " + (d3 < 0 ? "خلص من " + Math.abs(d3) + " يوم" : "باقي " + d3 + " يوم");
      }).join("\n");
    }
    /* لو محمود مش دفع خالص هعمل ايه */
    var noPayM = q.match(/لو\s*([\u0600-\u06FF]{2,15})\s*مش\s*(?:دافع|هدفع|بيدفع|دفع(?!\s*\d))/);
    if(noPayM && /(هعمل ايه|اعمل ايه|أعمل إيه|هحصل|أحصل|اعمل ايه)/.test(q)){
      var cNP = findCust(noPayM[1]);
      if(cNP){
        var owNP = owedOf(cNP);
        return "لو " + cNP.name + " مش دفع (" + money(owNP) + " لسه):\n" +
          "1) ابعتله تذكير النهاردة — قولي «ابعتله تذكير» وأنا أجهزه.\n" +
          "2) لو قال مش قادر، اقسمها: " + (owNP >= 200 ? money(Math.round(owNP/2)) + " الشهر ده والباقي بعده." : "قسطين صغيرين.") + "\n" +
          "3) لو سكت خالص، اوقف الخدمة قبل ما تكمل عليه — دين على عميل مش بيدفع أحسن من خدمة بتشتغل ببلاش.";
      }
    }
    /* أقفل أنهي اشتراك عشان أوفر */
    if(/(اقفل|أقفل|اوقف|أوقف|الغي|ألغي)\s*(انهي|أنهي|اي|إيه)\s*اشتراك/.test(q)){
      var platRows = (state.platforms || []).map(function(p){
        var subsP = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled" && platName(x).indexOf(String(p.name||"").toLowerCase()) >= 0; });
        var rev = 0, cost = 0;
        subsP.forEach(function(x){ rev += (+x.price||0); cost += (+x.cost||0); });
        return { n:p.name, rev:rev, cost:cost, n_subs:subsP.length };
      }).filter(function(r){ return r.n_subs > 0; }).sort(function(a,b){ return (a.rev - a.cost) - (b.rev - b.cost); });
      if(platRows.length){
        var worst = platRows[0];
        var unpaidC = customers().map(function(c){ return { n:c.name, o:owedOf(c) }; }).filter(function(x){ return x.o > 0; }).sort(function(a,b){ return b.o - a.o; })[0];
        return "أقل منصة بتكسب منها: " + worst.n + " (دخل " + money(worst.rev) + " − تكلفة " + money(worst.cost) + " = " + money(worst.rev - worst.cost) + ").\n" +
          "أوفر حل: اقفل أو قسّم " + worst.n + (unpaidC ? "، وبعدها حصّل من " + unpaidC.n + " (" + money(unpaidC.o) + ") — التحصيل بيوفر أكتر من الإغلاق." : ".");
      }
    }
    /* قايمة المكالمات / مين أكلم */
    if(/(قايم|قائم|ليست)[ةه]?\s*(بالمكالم|للمكالم|بالمتابع|للمتابع)|مين\s*(اكلم|أكلم|اتابع|أتابع)/.test(q)){
      var callList = customers().map(function(c){ return { c:c, o:owedOf(c) }; }).filter(function(x){ return x.o > 0; })
        .sort(function(a,b){ return b.o - a.o; });
      if(!callList.length) return "مفيش حد محتاج مكالمة دلوقتي — كله متحصّل ✅";
      return "قايمة المكالمات (" + callList.length + "):\n" + callList.map(function(x, i){
        return (i+1) + ". " + x.c.name + (x.c.phone ? " — " + x.c.phone : "") + " — فاضل " + money(x.o);
      }).join("\n");
    }
    /* تقسيط مبلغ على شهور */
    var instM = q.match(/([\u0600-\u06FF]{2,15})?[^0-9]{0,20}(\d{2,6})\s*(?:علي|على|في)\s*(\d{1,2})\s*(?:شهور|شهر|اقساط|أقساط)/);
    if(instM && /(اقسط|أقسط|تقسط|اقساط|أقساط|كل شهر|الشهر كام)/.test(q)){
      var amtI = parseInt(instM[2], 10), nI = parseInt(instM[3], 10);
      if(amtI > 0 && nI > 0){
        var perI = Math.round(amtI / nI);
        var whoI = instM[1] ? findCust(instM[1]) : null;
        return (whoI ? whoI.name + ": " : "") + money(amtI) + " على " + nI + " شهور = " + money(perI) + " في الشهر" +
          (perI * nI !== amtI ? " (وفاضل " + money(amtI - perI * nI) + " في آخر قسط)" : "") + ".";
      }
    }
    /* كام عميل بيدفع منصة معينة */
    var cntPlM = q.match(/(?:كام|قد ايه|قدايه)\s*(?:عميل|واحد|نفس)\s*(?:عندي)?\s*(?:بيدفع|على|مشترك\s*في|عنده|فيه)\s*([\u0600-\u06FF\w]{2,20})/);
    if(cntPlM){
      var plWord = norm(cntPlM[1]);
      var plKeyC = null;
      Object.keys(aliases).forEach(function(k){ if(!plKeyC && (k.indexOf(plWord) === 0 || plWord.indexOf(k) === 0)) plKeyC = aliases[k]; });
      (state.platforms || []).forEach(function(p){ if(!plKeyC && norm(p.name||"").toLowerCase().indexOf(plWord) >= 0) plKeyC = String(p.name||"").toLowerCase(); });
      if(plKeyC){
        var hitsC = [];
        (state.subscriptions || []).forEach(function(x){
          if(String(x.status||"") === "cancelled") return;
          var nmC = platName(x);
          if(nmC.indexOf(plKeyC) < 0) return;
          var cc = customers().filter(function(c){ return c.id === x.customerId; })[0];
          if(cc && hitsC.indexOf(cc.name) < 0) hitsC.push(cc.name);
        });
        if(hitsC.length) return "عندك " + hitsC.length + " عميل على " + cntPlM[1] + ": " + hitsC.join("، ") + ".";
        return "مفيش عميل مسجل على " + cntPlM[1] + " دلوقتي.";
      }
      var perPlat = [];
      (state.platforms || []).forEach(function(p){
        var n = (state.subscriptions || []).filter(function(x){ return String(x.status||"") !== "cancelled" && platName(x).indexOf(String(p.name||"").toLowerCase()) >= 0; }).length;
        perPlat.push("• " + p.name + ": " + n + " عميل");
      });
      if(perPlat.length) return "مش عارف " + cntPlM[1] + " ده أنهي منصة عندك. التوزيع:\n" + perPlat.join("\n");
    }
    /* مصاريفي أكتر من مكسبي؟ */
    if(/(مصاريفي|المصاريف|مصروفي)\s*(اكتر|أكتر|اقل|أقل|زيادة|اكبر|أكبر)\s*من\s*(مكسبي|ربحي|الربح|الدخل|مبيعاتي)/.test(q)){
      var tC = totals();
      if(tC){
        var exC = (+tC.expTotal||0) + (+tC.costTotal||0), prC = (+tC.profit||0);
        return "مصاريفك " + money(exC) + " ومكسبك " + money(prC) + " — " +
          (exC > prC ? "المصاريف أكتر، يعني بتشتغل بخسارة." : "المكسب أكتر من المصاريف بـ " + money(prC - exC) + " ✅");
      }
    }
    /* الدنيا ماشية ازاي */
    if(/(الدنيا ماشية|ماشي صح|ماشيه ازاي|ماشية ازاي|عامل ايه في الشغل|حالي ايه|تقييم الشغل|رأيك في الشغل)/.test(q)){
      var tS = totals();
      if(tS){
        var owedS = 0;
        customers().forEach(function(c){ owedS += owedOf(c); });
        return "بصراحة كده:\n• مبيعات الشهر " + money(tS.sales) + " والمحصّل " + money(tS.paid) +
          "\n• مصاريف " + money(tS.expTotal) + " وتكلفة اشتراكات " + money(tS.costTotal) +
          "\n• الربح " + money(tS.profit) +
          "\n• لسه عند العملاء " + money(owedS) + (owedS > 0 ? " — لو حصّلتها الشهر ده يبقى شغلك ماشي تمام." : " — كله متحصّل ✅");
      }
    }
    /* مين هيدفعلي النهاردة ومين لسه */
    if(/مين\s*(هيدفع|هيدفعلي|هيدفع ل[يى]|لسه|لسة|مش دفع)/.test(q) && !/مكان|كرسي|سعه|سعة|سعات/.test(q)){
      var owedNow = customers().map(function(c){ return { c:c, o:owedOf(c) }; }).filter(function(x){ return x.o > 0; });
      if(!owedNow.length) return "مفيش حد عليه فلوس دلوقتي — كله متحصّل ✅";
      var owedNowSum = 0; owedNow.forEach(function(x){ owedNowSum += x.o; });
      return "اللي عليهم فلوس (" + owedNow.length + "):\n" + owedNow.map(function(x){ return "• " + x.c.name + " — " + money(x.o); }).join("\n") +
        "\nالإجمالي " + money(owedNowSum) + ".";
    }
    /* سعر منصة: «عايز يشترك شاهد شهر بكام» */
    if(/(بكام|بكم|سعره كام|السعر كام)/.test(q)){
      var plAsked = null;
      (state.platforms || []).forEach(function(p){
        var pn = norm(p.name || "").toLowerCase(), raw = String(p.name || "").toLowerCase();
        if((pn && q.indexOf(pn) >= 0) || (raw && q.indexOf(raw) >= 0)) plAsked = p;
      });
      var aliasKey = null, aliasWord = null;
      Object.keys(aliases).forEach(function(k){ if(!aliasKey && q.indexOf(k) >= 0){ aliasKey = k; aliasWord = k; } });
      if(!aliasKey){
        q.split(/[^\u0600-\u06FF\w]+/).forEach(function(w){
          if(aliasKey || !w) return;
          var a = aliasFor(w);
          if(a){ aliasKey = a; aliasWord = w; }
        });
      }
      if(!plAsked && aliasKey){
        plAsked = (state.platforms || []).filter(function(p){ return String(p.name || "").toLowerCase().indexOf(aliasKey) >= 0; })[0] || null;
      }
      if(plAsked && plAsked.plans && plAsked.plans.length){
        var pl0 = plAsked.plans[0];
        return (aliasWord && norm(aliasWord) !== norm(plAsked.name) ? aliasWord + " (" + plAsked.name + ")" : plAsked.name) + ": " +
          (pl0.name || "شهري") + " " + money(pl0.price) + " للعميل (تكلفتك " + money(pl0.cost) + ").";
      }
      if(aliasKey){
        var knownPl = (state.platforms || []).filter(function(p){ return String(p.name || "").toLowerCase().indexOf(aliases[aliasKey]) >= 0; })[0];
        if(!knownPl) return (aliasWord || aliasKey) + " مش مسجل عندك كمنصة لسه. قولي سعره للعميل وتكلفته عليك وأنا أضيفه، وبعدها أقولك تكسب فيه كام.";
      }
    }
    /* «الاشتراك بتاع سارة وقف ولا لسه شغال» */
    if(/(وقف|واقف|لسه شغال|شغال ولا|منتهي ولا|مكمل ولا|شغال لسه)/.test(q)){
      var cSt = null;
      customers().forEach(function(c){ if(!cSt && q.indexOf(norm(c.name)) >= 0) cSt = c; });
      if(cSt){
        var subsSt = (state.subscriptions || []).filter(function(x){ return x.customerId === cSt.id && String(x.status || "") !== "cancelled"; });
        if(!subsSt.length) return cSt.name + " مفيهوش اشتراك شغال دلوقتي.";
        var t0s = todayStr();
        return cSt.name + ":\n" + subsSt.map(function(x){
          var dS = 0;
          try{ dS = Math.round((new Date(x.end + "T00:00:00") - new Date(t0s + "T00:00:00")) / 86400000); }catch(e){}
          var stS = dS < 0 ? "خلص من " + Math.abs(dS) + " يوم — مش شغال" : (dS === 0 ? "بينتهي النهاردة" : "شغال، باقي " + dS + " يوم");
          var plNm = x.platformName || "";
          if(!plNm){ var pObj = (state.platforms || []).filter(function(p){ return p.id === x.platformId; })[0]; plNm = (pObj && pObj.name) || "اشتراك"; }
          return "• " + plNm + " — " + stS;
        }).join("\n");
      }
    }
    /* سجلي ملاحظة على عميل */
    if(/(سجل[يى]|ضيف[يى]|اكتب[يى]|حط[يى]?)\s*(ملاحظة|ملاحظه)/.test(q)){
      var cNote = null;
      customers().forEach(function(c){ if(!cNote && q.indexOf(norm(c.name)) >= 0) cNote = c; });
      if(cNote){
        var noteTxt = rawQ.replace(/[،,]?\s*(سجل[يى]|ضيف[يى]|اكتب[يى]|حط[يى]?)\s*(ملاحظة|ملاحظه).*$/, "").replace(/^.*?(?:ملاحظة|ملاحظه)\s*:?\s*/, "").trim();
        if(!noteTxt) noteTxt = rawQ;
        cNote.notes = (String(cNote.notes || "") ? String(cNote.notes || "") + " | " : "") + noteTxt;
        try{ if(typeof persist === "function") persist(); if(typeof render === "function") render(); }catch(e){}
        return "سجلت ملاحظة على " + cNote.name + ": «" + noteTxt + "».";
      }
    }
    /* رسالة تذكير لعميل */
    var remM = q.match(/(?:رسال(?:ة|ه))\s*(?:تذكير|متابعة|متابعه)?\s*(?:ل|الى|إلى)\s*([\u0600-\u06FF]{2,15})/);
    if(remM && /(تذكير|متابعة|متابعه|رسال)/.test(q)){
      var cRem = findCust(remM[1]);
      if(cRem){
        var owRem = owedOf(cRem);
        return "جاهزة للنسخ — تذكير لـ " + cRem.name + ":\n«أهلاً " + cRem.name + "، تذكير بسيط إن فاضل " +
          (owRem > 0 ? money(owRem) : "مبلغ بسيط") + " عليك. لو تحب نظبطها على دفعتين قولي وأنا أظبطها معاك.»";
      }
    }
    /* اجمالي مصاريفي (بعد ما تتسجل) */
    if(!/(سجل|سجّل|ضيف|أضيف|اضيف|صرفت|بعت)\s/.test(q) &&
       /(اجمالي|إجمالي)\s*(مصاريفي|المصاريف|مصروفي|مصاريف)|مصاريفي\s*(بقت|بقى)\s*(كام)?/.test(q)){
      var tE = totals();
      if(tE) return "إجمالي مصاريف الشهر " + money(+tE.expTotal||0) + ".";
    }
    /* سؤال انجليزي */
    if(!/[\u0600-\u06FF]{3,}/.test(q) && /[A-Za-z]{3,}/.test(q)){
      var enName = q.match(/(?:from|by)\s+([A-Za-z]{2,20})/i);
      var cEn = enName ? findCust(enName[1]) : null;
      if(cEn && /(how much|paid|collect|owe|owes|left|remain|due)/i.test(q)){
        var pEn = paidOf(cEn), oEn = owedOf(cEn);
        return cEn.name + " (" + enName[1] + "): paid " + pEn + " EGP" + (oEn ? ", still owes " + oEn + " EGP." : " — fully paid ✅");
      }
      if(/(profit|earn|made|sales|income|expense|revenue)/i.test(q)){
        var tEn = totals();
        if(tEn) return "This month: sales " + tEn.sales + " EGP, collected " + tEn.paid + " EGP, expenses " + tEn.expTotal +
          " EGP, subscription cost " + tEn.costTotal + " EGP, profit " + tEn.profit + " EGP.";
      }
    }
    return "";
  }
  /* «ازود اشتراك لمحمود ...» = «سجل اشتراك لمحمود ...» (من غير ما الاسم يبقى «ازود محمود») */
  function rewrite(t){
    var n = norm(t).replace(/\s+/g, " ").trim();
    var m = n.match(/^(?:ازود|أزود|ازيد|أزيد|ضيف|أضيف|اضيف|عايز ازود|عاوز ازود)\s+(اشتراك|باقه|باقة)\s+(ل.*)$/);
    if(m) return "سجل " + m[1] + " " + m[2];
    /* «رقم خالد بقى 0127...» = عدّل رقمه */
    var phM = n.match(/رقم\s+([\u0600-\u06FF]{2,15})\s*(?:بقى|بقي|بق|خلي|خلى|اتغير ل|هو)?\s*(\d{7,15})/);
    if(phM) return "غير رقم " + phM[1] + " لـ " + phM[2];
    /* «امسحله الاشتراك» = امسح اشتراك <الاسم> (بطاقة حذف بتأكيد) */
    if(/(?:امسح|احذف|أحذف|اشطب|شيل|الغي|ألغي)\s*(?:له|لها|لي|لى)?\s*(?:الاشتراك|اشتراك)/.test(n)){
      var cDel = null;
      (state.customers || []).forEach(function(c){ if(!cDel && n.indexOf(norm(c.name)) >= 0) cDel = c; });
      if(cDel) return "امسح اشتراك " + cDel.name;
    }
    /* «اشطب مصروف الإعلانات» = امسح مصروف الإعلانات */
    var delExpRw = n.match(/(?:اشطب|اشطبه|شيل|احدف|احذف|امسح)\s*(?:ال)?مصروف\s+(.+)$/);
    if(delExpRw){
      var ttl = delExpRw[1].replace(/\s*(ده|دي|نهائي|نهائى|ومسجله|ومسجل|غلط|عشان.*)$/g, "").trim();
      if(ttl) return "امسح مصروف " + ttl;
    }
    /* «خالد باعلي نتفلكس شهرين بسعر ٧٠٠ ودفع ٤٠٠» = سجل بيع لخالد */
    var saleRw = n.match(/^([\u0600-\u06FF]{2,15})\s*باع(?:لي|لى|ل[يى])\s*([\u0600-\u06FF\w]{2,20})\s*(شهرين|شهر|\d+\s*شهور?)?\s*(?:بسعر|بـ|ب)?\s*(\d{2,6})\s*(?:و\s*)?(?:دفع|دفعت)?\s*(\d{1,6})?/);
    if(saleRw){
      var plWord2 = norm(saleRw[2]);
      var plAlias2 = aliases[plWord2] || null;
      var plObj2 = (state.platforms || []).filter(function(p){
        var nm = String(p.name || "").toLowerCase();
        if(!nm) return false;
        return nm.indexOf(plWord2) >= 0 || norm(p.name) === plWord2 || (plAlias2 && nm.indexOf(plAlias2) >= 0);
      })[0];
      var plTxt2 = plObj2 ? plObj2.name : saleRw[2];
      return "سجل بيع ل" + saleRw[1] + " " + plTxt2 + (saleRw[3] ? " " + saleRw[3] : "") + " بـ" + saleRw[4] +
        (saleRw[5] ? " دفع " + saleRw[5] : "");
    }
    /* «عايز أشتركه نتفليكس شهر بـ ٤٠٠» = اشتراك لآخر عميل اتكلمنا عنه */
    var refM = n.match(/^(?:عايز|عاوز|محتاج|ممكن|خلينا)?\s*(?:اشتركه|أشتركه|اشتركها|أشتركها|اسجله|أسجله|سجله|أجددله|اجددله)\s+(.+)$/);
    if(refM){
      var lastC = null;
      for(var mi = (typeof chatMessages !== "undefined" && chatMessages ? chatMessages.length - 1 : -1); mi >= 0 && !lastC; mi--){
        var mt = String((chatMessages[mi] && chatMessages[mi].text) || "");
        if(!mt) continue;
        var mn = norm(mt);
        (state.customers || []).forEach(function(c){ if(!lastC && mn.indexOf(norm(c.name)) >= 0) lastC = c; });
      }
      if(lastC) return "سجل اشتراك ل" + lastC.name + " " + refM[1];
    }
    return null;
  }
  var aliases = { "نتفلكس":"netflix", "نيتفلكس":"netflix", "سبوتيفاي":"spotify", "سبوتفاي":"spotify", "شاهد":"shahid", "يوتيوب":"youtube", "انغامي":"anghami" };
  var nameAlias = { "sara":"سارة", "sarah":"سارة", "khaled":"خالد", "khalid":"خالد", "mahmoud":"محمود", "hasan":"حسن", "hassan":"حسن", "ahmed":"أحمد" };
  function findCust(t){
    var tt = norm(t).replace(/^(ال)/, "");
    var hit = null;
    customers().forEach(function(c){ if(norm(c.name) === norm(t) || norm(c.name) === tt) hit = c; });
    if(!hit){
      var lat = nameAlias[String(t).toLowerCase()];
      if(lat) customers().forEach(function(c){ if(norm(c.name) === norm(lat)) hit = c; });
    }
    return hit;
  }
  function oweText(c){
    var subO = 0, saleO = 0;
    (state.subscriptions || []).forEach(function(x){ if(x.customerId === c.id && String(x.status||"") !== "cancelled") subO += Math.max(0, (+x.price||0) - (+x.paid||0)); });
    (state.sales || []).forEach(function(x){ if(norm(x.customerName||"") === norm(c.name)) saleO += Math.max(0, (+x.amount||0) - (+x.paid||0)); });
    var owT = subO + saleO;
    if(!owT) return c.name + " دافع كل حاجة ✅ مفيش عليه ولا جنيه.";
    return c.name + " عليه " + money(owT) + " لسه" + (subO && saleO ? " (" + money(subO) + " اشتراكات و" + money(saleO) + " مبيعات)" : "") + ".";
  }
  function aliasFor(w){
    var ww = norm(w || "");
    if(!ww) return null;
    if(aliases[ww]) return aliases[ww];
    var hit = null;
    Object.keys(aliases).forEach(function(k){ if(!hit && (k.indexOf(ww) === 0 || ww.indexOf(k) === 0)) hit = aliases[k]; });
    return hit;
  }
  function platName(x){
    var n = x && x.platformName;
    if(!n && x){ var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0]; n = (p && p.name) || ""; }
    return String(n || "").toLowerCase();
  }
  function platDisplay(x){
    var n = x && x.platformName;
    if(!n && x){ var p = (state.platforms || []).filter(function(pp){ return pp.id === x.platformId; })[0]; n = (p && p.name) || ""; }
    return String(n || "اشتراك");
  }
  /* أمر + سؤال في نفس الرسالة: «سجل مصروف شاي ١٥ وقولي اجمالي مصاريفي بقت كام» */
  function splitCmd(t){
    var n = norm(t).replace(/\s+/g, " ").trim();
    var m = n.match(/^(.*?)(?:،|,)?\s*(?:و\s*)?(?:قول[يى]|وقول[يى])\s+(.+)$/);
    if(!m) return null;
    var head = m[1].replace(/[،,]\s*$/, "").trim();
    var tail = m[2].trim();
    if(!head || !tail) return null;
    if(!/(سجل|سجّل|ضيف|أضيف|اضيف|بعت|صرفت|دفعت|امسح|احذف)/.test(head)) return null;
    return { head:head, tail:tail };
  }
  window.sendChat = function(text){
    try{
      var sp = splitCmd(text);
      if(sp){
        var b0 = chatMessages.length;
        chain.apply(this, [sp.head]);
        for(var k = b0; k < chatMessages.length; k++){
          if(chatMessages[k] && chatMessages[k].who === "user" && chatMessages[k].text === sp.head){
            chatMessages[k].text = String(text || ""); break;
          }
        }
        var seg0 = chatMessages.slice(b0), hasCard0 = false;
        for(var j0 = 0; j0 < seg0.length; j0++){ if(seg0[j0] && seg0[j0].action) hasCard0 = true; }
        var ans0 = hasCard0 ? "سجّلت الطلب في البطاقة فوق — أكّدها وأنا أجاوب على سؤالك بالأرقام الجديدة." : answer(sp.tail);
        if(ans0){
          if(typeof aiSayBot === "function") aiSayBot(ans0, "local");
          else chatMessages.push({ who:"bot", text:ans0, source:"local" });
        }
        if(typeof renderChatMessages === "function") renderChatMessages();
        return;
      }
    }catch(e){}
    try{
      var rw = rewrite(text);
      if(rw){
        var before = chatMessages.length;
        var res = chain.apply(this, [rw]);
        for(var i = before; i < chatMessages.length; i++){
          if(chatMessages[i] && chatMessages[i].who === "user" && chatMessages[i].text === rw){
            chatMessages[i].text = String(text || ""); break;
          }
        }
        if(typeof renderChatMessages === "function") renderChatMessages();
        return res;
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

/* ---------- المالية: المبيعات والمصروفات والربح ----------
   الأرقام التلاتة بتتحسب من مكان واحد (financeTotals) عشان
   المبيعات ناقص المصروفات يساوي الربح في كل شاشة بنفس الفترة. */
var financePeriod = "month";

function financeRange(key){
  var today = todayStr();
  if(key === "last"){
    var firstThis = today.slice(0, 8) + "01";
    var d = parseDate(firstThis);
    var prevFirst = dateStr(new Date(d.getFullYear(), d.getMonth() - 1, 1));
    var prevEnd = addDays(firstThis, -1);
    return { from: prevFirst, to: prevEnd, label: "الشهر اللي فات" };
  }
  if(key === "all") return { from: "", to: "", label: "كل الفترة" };
  return { from: today.slice(0, 8) + "01", to: endOfMonthStr(today), label: "الشهر ده" };
}
function findSale(id){
  return (state.sales || []).filter(function(x){ return x.id === id; })[0] || null;
}
function expenseAmount(e){
  return num(e.amount != null ? e.amount : (e.cost != null ? e.cost : e.price));
}
/* كل سطر بيع: اللي اتسجل بإيده + اللي جاي من الاشتراكات والتجديدات
   (نفس سجل الاشتراك، من غير سطور الدفع عشان متتحسبش مرتين). */
function financeSalesRows(){
  var rows = [];
  (state.sales || []).forEach(function(s){
    rows.push({ kind:"manual", id:s.id, date:s.date || "",
      customer:s.customerName || "", service:s.service || "",
      amount:num(s.amount), paid:num(s.paid), cost:0, notes:s.notes || "" });
  });
  state.subscriptions.forEach(function(s){
    var cust = findCustomer(s.customerId);
    var name = cust ? cust.name : (s.customerName || "");
    var plat = subPlatformName(s);
    var hist = (s.history || []);
    /* اشتراك ملغي: اللي اتدفع بيفضل دخل مسجل، والباقي مش مستحق
       على العميل، عشان أرصدة العملاء والإجمالي يطلعوا نفس الحاجة. */
    var cancelled = String(s.status || "") === "cancelled";
    if(!hist.length){
      if(s.start)
        rows.push({ kind:"sub", id:s.id, date:s.start, customer:name,
          service:plat, amount:(cancelled ? num(s.paid) : num(s.price)), paid:num(s.paid),
          cost:num(s.cost), notes:"" });
      return;
    }
    /* الدفعات بتتسجل في history كسطور «دفع» منفصلة، وسطر الاشتراك نفسه
       بيفضل مدفوع 0. عشان كده بنحمّل مدفوعات الفترة الحالية على آخر
       سطر اشتراك، وإلا الباقي على العميل يطلع أكبر من الحقيقة. */
    var periodRows = [];
    hist.forEach(function(h, i){
      if(String(h.type || "") === "دفع") return;
      periodRows.push({ h:h, i:i });
    });
    var paidSoFar = 0;
    periodRows.forEach(function(pr, idx){
      var h = pr.h;
      var isLast = (idx === periodRows.length - 1);
      var rowPaid = num(h.paid);
      if(isLast){
        rowPaid = Math.max(0, num(s.paid) - paidSoFar);
      } else {
        paidSoFar += rowPaid;
      }
      /* فترة واحدة بس: سعر الاشتراك الحالي هو المستحق (التجديد بيضيف
         الباقي القديم على السعر)، فلازم السطر يطابق رصيد العميل. */
      var rowAmount = cancelled ? rowPaid
        : (periodRows.length === 1 ? num(s.price) : num(h.price));
      rows.push({ kind:"sub", id:s.id + "-" + pr.i, date:h.date || "",
        customer:name, service:plat + (h.type ? " · " + h.type : ""),
        amount:rowAmount, paid:rowPaid,
        cost:(h.cost != null ? num(h.cost) : num(s.cost)), notes:"" });
    });
  });
  return rows.sort(function(a, b){
    if(a.date === b.date) return 0;
    return a.date < b.date ? 1 : -1;
  });
}
/* تكلفة الاشتراكات = الفلوس اللي بتخرج فعلاً:
   - اشتراك على حساب رئيسي: الحساب بيتحسب مرة واحدة بسعر تجديده، مهما
     كان عليه اشتراكات أو أماكن.
   - اشتراك من غير حساب رئيسي: بيتحسب بسعر شرا باقته.
   - حساب من غير تكلفة تجديد مسجلة: بنحسب أعلى تكلفة باقة عليه مرة واحدة
     وبنسجّل اسمه في fallbackAccounts عشان الشاشة تقول للناس عليه. */
function financeCostBreakdown(range){
  range = range || financeRange(financePeriod);
  function inRange(d){ return !range.from ? true : (!!d && d >= range.from && d <= range.to); }
  function subInRange(s){
    var hist = (s.history || []).filter(function(h){ return String(h.type || "") !== "دفع"; });
    if(hist.length) return hist.some(function(h){ return inRange(h.date || ""); });
    if(!range.from) return true;
    /* الاشتراك بيتحسب في الفترة لو كان شغال فيها: بدايته قبل آخر الفترة
       ونهايته بعد أولها — مش بس لو بدايته جوّه الفترة. */
    var st5 = String(s.start || "").slice(0,10), en5 = String(s.end || "").slice(0,10);
    if(st5 && en5 && range.to) return st5 <= range.to && en5 >= range.from;
    return inRange(st5);
  }
  function subCost(s){
    if(num(s.cost) > 0) return num(s.cost);
    var pl = findPlatform(s.platformId);
    var plan = pl ? (pl.plans || []).filter(function(x){ return x.id === s.planId; })[0] : null;
    return plan ? num(plan.cost) : 0;
  }
  var byAccount = {}, standalone = 0;
  (state.subscriptions || []).forEach(function(s){
    if(String(s.status || "") === "cancelled") return;
    if(!subInRange(s)) return;
    if(s.accountId){
      (byAccount[s.accountId] = byAccount[s.accountId] || []).push(s);
    } else {
      standalone += subCost(s);
    }
  });
  var accountCost = 0, fallbackAccounts = [];
  Object.keys(byAccount).forEach(function(aid){
    var acc = findAccount(aid);
    if(acc && num(acc.renewalCost) > 0){
      accountCost += num(acc.renewalCost);
      return;
    }
    var highest = 0;
    byAccount[aid].forEach(function(s){ highest = Math.max(highest, subCost(s)); });
    accountCost += highest;
    fallbackAccounts.push(acc ? acc.name : "حساب مش معروف");
  });
  return { accountCost:accountCost, standaloneCost:standalone,
    fallbackAccounts:fallbackAccounts, total:accountCost + standalone };
}
function financeTotals(range){
  range = range || financeRange(financePeriod);
  var rows = financeSalesRows().filter(function(r){
    if(!range.from) return true;
    return r.date && r.date >= range.from && r.date <= range.to;
  });
  var sales = 0, paid = 0;
  rows.forEach(function(r){ sales += r.amount; paid += r.paid; });
  var expenses = (state.expenses || []).filter(function(e){
    if(!range.from) return true;
    return e.date && e.date >= range.from && e.date <= range.to;
  }).slice().sort(function(a, b){
    if(a.date === b.date) return 0;
    return a.date < b.date ? 1 : -1;
  });
  var expTotal = expenses.reduce(function(sum, e){ return sum + expenseAmount(e); }, 0);
  /* تكلفة الاشتراكات: اللي بيدفعه للمزوّد ومسجّل على الاشتراك نفسه.
     لو هو كمان سجّل دفعة للمزوّد كمصروف بإيده، بنخصمها من السطر ده
     بدل ما تتخصم مرتين — المصروف بيتحسب في المصروفات، والسطر بيغطي
     الباقي بس. */
  var costBreak = financeCostBreakdown(range);
  var costRaw = costBreak.total;
  var platformWords = [];
  try{
    (state.platforms || []).forEach(function(pl){ platformWords.push(normalizeChatText(pl.name)); });
  }catch(e){}
  var providerLike = 0;
  expenses.forEach(function(e){
    var txt = normalizeChatText((e.title || "") + " " + (e.category || "") + " " + (e.notes || ""));
    var hit = /اشتراك|اشتراكات|تكلفه|تكلفة|سعر الشرا/.test(txt);
    platformWords.forEach(function(w){ if(w && txt.indexOf(w) >= 0) hit = true; });
    if(hit) providerLike += expenseAmount(e);
  });
  var costTotal = Math.max(0, costRaw - providerLike);
  return { range: range, rows: rows, sales: sales, paid: paid,
    owed: Math.max(0, sales - paid), expenses: expenses,
    expTotal: expTotal, costRaw: costRaw, providerLike: providerLike,
    costBreak: costBreak, costTotal: costTotal,
    profit: sales - expTotal - costTotal };
}
function financePeriodBar(){
  var opts = [["month", "الشهر ده"], ["last", "الشهر اللي فات"], ["all", "كل الفترة"]];
  return '<div class="chat-mode" role="group" aria-label="الفترة" style="margin:0 0 12px">' +
    opts.map(function(o){
      return '<button type="button" class="chat-mode-btn' +
        (financePeriod === o[0] ? " active" : "") + '" data-action="finance-period" data-period="' +
        o[0] + '">' + o[1] + "</button>";
    }).join("") + "</div>";
}
function financeSaleRow(r){
  var owed = Math.max(0, r.amount - r.paid);
  var manual = r.kind === "manual";
  return '<div class="card">' +
    '<div class="entity-head"><div class="entity-text">' +
      '<div class="title-line">' + esc(r.service || "بيع") + "</div>" +
      '<div class="meta">' + esc(r.customer || "من غير عميل") + " • " + esc(fmtDate(r.date)) +
        (manual ? "" : " • من الاشتراك") + "</div>" +
    "</div>" +
    '<div class="b" style="white-space:nowrap">' + esc(money(r.amount)) + "</div></div>" +
    '<div class="meta">مدفوع ' + esc(money(r.paid)) +
      (owed > 0 ? ' • <span style="color:var(--red);font-weight:700">الباقي ' + esc(money(owed)) + "</span>" : " • متسدد بالكامل") +
    "</div>" +
    (r.notes ? '<div class="meta">📝 ' + esc(r.notes) + "</div>" : "") +
    (manual ? '<div class="actions">' +
      (owed > 0 ? '<button class="btn btn-sm btn-primary" type="button" data-action="pay-sale" data-id="' + esc(r.id) + '">تسجيل دفع</button>' : "") +
      '<button class="btn btn-sm btn-danger" type="button" data-action="delete-sale" data-id="' + esc(r.id) + '">حذف</button>' +
      "</div>" : "") +
  "</div>";
}
function financeExpenseRow(e){
  return '<div class="card">' +
    '<div class="entity-head"><div class="entity-text">' +
      '<div class="title-line">' + esc(e.title || e.name || "مصروف") + "</div>" +
      '<div class="meta">' + esc(fmtDate(e.date)) + (e.category ? " • " + esc(e.category) : "") + "</div>" +
    "</div>" +
    '<div class="b" style="white-space:nowrap">' + esc(money(expenseAmount(e))) + "</div></div>" +
    (e.notes ? '<div class="meta">📝 ' + esc(e.notes) + "</div>" : "") +
    '<div class="actions"><button class="btn btn-sm btn-danger" type="button" data-action="delete-expense" data-id="' + esc(e.id) + '">حذف</button></div>' +
  "</div>";
}
function viewFinance(){
  var t = financeTotals();
  var html = financePeriodBar();
  html += '<div class="card">' +
    '<div class="title-line" style="margin-bottom:10px">💰 الربح — ' + esc(t.range.label) + "</div>" +
    '<div class="counts" style="margin:0">' +
      '<div class="count-box"><div class="num">' + esc(money(t.sales)) + '</div><div class="lbl">المبيعات</div></div>' +
      '<div class="count-box"><div class="num">' + esc(money(t.expTotal)) + '</div><div class="lbl">المصروفات</div></div>' +
      '<div class="count-box"><div class="num">' + esc(money(t.costTotal)) + '</div><div class="lbl">تكلفة الاشتراكات</div></div>' +
      '<div class="count-box"><div class="num" style="color:' + (t.profit < 0 ? "var(--red)" : "var(--brand)") + '">' +
        esc(money(t.profit)) + '</div><div class="lbl">الربح</div></div>' +
    "</div>" +
    '<p class="meta" style="margin:10px 0 0">المبيعات ' + esc(money(t.sales)) + " − المصروفات " +
      esc(money(t.expTotal)) + " − تكلفة الاشتراكات " + esc(money(t.costTotal)) +
      " = الربح " + esc(money(t.profit)) + "</p>" +
    '<p class="meta" style="margin:6px 0 0">تكلفة الاشتراكات = تجديد الحسابات الرئيسية مرة واحدة' +
      ' + الاشتراكات اللي من غير حساب رئيسي' +
      (t.costBreak && t.costBreak.fallbackAccounts && t.costBreak.fallbackAccounts.length
        ? " — حساب من غير تكلفة تجديد مسجلة: " +
          esc(t.costBreak.fallbackAccounts.join("، ")) +
          " (محسوب بأعلى تكلفة باقة عليه مرة واحدة، حدّد تكلفة تجديده عشان يتحسب صح)"
        : "") +
      (t.providerLike > 0 ? " بعد خصم " + esc(money(t.providerLike)) + " سجلتها بنفسك في المصروفات (مش بتتخصم مرتين)" : "") +
      ".</p>" +
  "</div>";

  html += '<div class="section-head"><h2>المبيعات (' + t.rows.length + ')</h2>' +
    '<button class="btn btn-sm btn-primary" type="button" data-action="add-sale">＋ بيع</button></div>';
  if(!t.rows.length){
    html += '<div class="empty"><div style="font-size:34px;line-height:1.2">💵</div>' +
      '<p>مفيش مبيعات في الفترة دي.</p>' +
      '<button class="btn btn-primary btn-big" type="button" data-action="add-sale">＋ سجّل بيع</button></div>';
  } else {
    html += '<div class="card"><div class="meta">إجمالي المبيعات ' + esc(money(t.sales)) +
      " • المدفوع " + esc(money(t.paid)) + " • الباقي " + esc(money(t.owed)) + "</div></div>";
    html += t.rows.map(financeSaleRow).join("");
  }

  html += '<div class="section-head"><h2>المصروفات (' + t.expenses.length + ')</h2>' +
    '<button class="btn btn-sm btn-primary" type="button" data-action="add-expense">＋ مصروف</button></div>';
  if(!t.expenses.length){
    html += '<div class="empty"><p>مفيش مصروفات في الفترة دي.</p>' +
      '<button class="btn btn-primary btn-big" type="button" data-action="add-expense">＋ سجّل مصروف</button></div>';
  } else {
    html += '<div class="card"><div class="meta">إجمالي المصروفات ' + esc(money(t.expTotal)) + "</div></div>";
    html += t.expenses.map(financeExpenseRow).join("");
  }
  return html;
}
function customerDatalist(){
  return '<datalist id="custNames">' + state.customers.map(function(c){
    return '<option value="' + esc(c.name) + '"></option>';
  }).join("") + "</datalist>";
}
function saleForm(){
  openModal("بيع جديد",
    '<form data-form="sale">' +
      '<div class="field"><label for="saService">الخدمة أو الباقة</label>' +
        '<input id="saService" name="service" type="text" list="platList" required placeholder="مثال: Netflix شهري"></div>' +
      platformSuggestions() +
      '<div class="field"><label for="saCustomer">العميل (اختياري)</label>' +
        '<input id="saCustomer" name="customerName" type="text" list="custNames" placeholder="اسم العميل"></div>' +
      customerDatalist() +
      '<div class="grid2">' +
        '<div class="field"><label for="saAmount">المبلغ</label>' +
          '<input id="saAmount" name="amount" type="number" min="0" step="any" required inputmode="decimal"></div>' +
        '<div class="field"><label for="saPaid">المدفوع</label>' +
          '<input id="saPaid" name="paid" type="number" min="0" step="any" inputmode="decimal" value="0"></div>' +
      "</div>" +
      '<div class="field"><label for="saDate">التاريخ</label>' +
        '<input id="saDate" name="date" type="date" value="' + esc(todayStr()) + '"></div>' +
      '<div class="field"><label for="saNotes">ملاحظة (اختياري)</label>' +
        '<textarea id="saNotes" name="notes"></textarea></div>' +
      '<button class="btn btn-primary btn-big" type="submit">سجّل البيع</button>' +
    "</form>");
}
function salePaymentForm(sale){
  var owed = Math.max(0, num(sale.amount) - num(sale.paid));
  openModal("تسجيل دفع",
    '<p class="meta">' + esc(sale.service) + (sale.customerName ? " — " + esc(sale.customerName) : "") +
      " • الباقي " + esc(money(owed)) + "</p>" +
    '<form data-form="sale-payment" data-id="' + esc(sale.id) + '">' +
      '<div class="field"><label for="spAmount">المبلغ المدفوع</label>' +
        '<input id="spAmount" name="amount" type="number" min="0" step="any" inputmode="decimal" required value="' + esc(owed) + '"></div>' +
      '<button class="btn btn-primary btn-big" type="submit">سجّل الدفع</button>' +
    "</form>");
}
function expenseForm(){
  openModal("مصروف جديد",
    '<form data-form="expense">' +
      '<div class="field"><label for="exTitle">اسم المصروف</label>' +
        '<input id="exTitle" name="title" type="text" required placeholder="مثال: إعلانات فيسبوك"></div>' +
      '<div class="grid2">' +
        '<div class="field"><label for="exAmount">المبلغ</label>' +
          '<input id="exAmount" name="amount" type="number" min="0" step="any" required inputmode="decimal"></div>' +
        '<div class="field"><label for="exDate">التاريخ</label>' +
          '<input id="exDate" name="date" type="date" value="' + esc(todayStr()) + '"></div>' +
      "</div>" +
      '<div class="field"><label for="exCategory">التصنيف (اختياري)</label>' +
        '<input id="exCategory" name="category" type="text" placeholder="تسويق، مواصلات…"></div>' +
      '<div class="field"><label for="exNotes">ملاحظة (اختياري)</label>' +
        '<textarea id="exNotes" name="notes"></textarea></div>' +
      '<button class="btn btn-primary btn-big" type="submit">سجّل المصروف</button>' +
    "</form>");
}

/* ---------- حقائق محسوبة للأسئلة المفتوحة ----------
   البوت مش بيحفظ ردود: بنحسب له الأرقام دي ويسأل زي ما يحب. */
function aiFinanceFacts(){
  var today = todayStr();
  var month = financeRange("month");
  var lastMonth = financeRange("last");
  var thisWeek = { from: addDays(today, -6), to: today, label: "الأسبوع ده" };
  var lastWeek = { from: addDays(today, -13), to: addDays(today, -7), label: "الأسبوع اللي فات" };
  function total(range){ return financeTotals(range); }
  var m = total(month), lm = total(lastMonth), w = total(thisWeek), lw = total(lastWeek);
  var debtors = {};
  m.rows.forEach(function(r){
    var owed = Math.max(0, r.amount - r.paid);
    if(!r.customer || owed <= 0) return;
    debtors[r.customer] = (debtors[r.customer] || 0) + owed;
  });
  var topDebtors = Object.keys(debtors).map(function(k){
    return { name:k, owed:debtors[k] };
  }).sort(function(a,b){ return b.owed - a.owed; }).slice(0, 3);
  var paidBy = {};
  m.rows.forEach(function(r){
    if(!r.customer) return;
    paidBy[r.customer] = (paidBy[r.customer] || 0) + r.paid;
  });
  var topPayer = Object.keys(paidBy).map(function(k){
    return { name:k, paid:paidBy[k] };
  }).sort(function(a,b){ return b.paid - a.paid; })[0] || null;
  var expByCat = {};
  m.expenses.forEach(function(e){
    var key = (e.category || e.title || "مصروف");
    expByCat[key] = (expByCat[key] || 0) + expenseAmount(e);
  });
  var topExpense = Object.keys(expByCat).map(function(k){
    return { name:k, amount:expByCat[k] };
  }).sort(function(a,b){ return b.amount - a.amount; })[0] || null;
  return {
    month: { sales:m.sales, expenses:m.expTotal, cost:m.costTotal, profit:m.profit, paid:m.paid, owed:m.owed, rows:m.rows.length },
    lastMonth: { sales:lm.sales, expenses:lm.expTotal, cost:lm.costTotal, profit:lm.profit, paid:lm.paid, owed:lm.owed },
    thisWeek: { sales:w.sales, expenses:w.expTotal, cost:w.costTotal, profit:w.profit },
    lastWeek: { sales:lw.sales, expenses:lw.expTotal, cost:lw.costTotal, profit:lw.profit },
    topDebtors: topDebtors,
    topPayer: topPayer,
    topExpense: topExpense,
    customers: state.customers.length,
    salesAll: financeTotals(financeRange("all"))
  };
}

/* ---------- سجل الحالات (تدريب محلي) ----------
   كل مرة البوت يسأل سؤال توضيحي عشان يكمّل، وكل بطاقة أحمد بيلغيها،
   بتتسجل هنا: كلامه، رد البوت، وحالة البطاقة. آخر 200 حالة بس،
   والسجل جوه بيانات التطبيق المشفّرة على الجهاز — مفيش حاجة بتتبعت
   لأي مكان لوحده؛ التصدير بيحصل لما هو يدوس الزرار. */
var CASE_LOG_MAX = 200;
/* آخر سؤال توضيحي سأله البوت وكلام أحمد اللي قبله، عشان الرد القصير
   اللي بعده يكمّل نفس الأمر بدل ما يبدأ من الأول. */
var chatAsk = null;
function caseLogList(){
  return (state && Array.isArray(state.cases)) ? state.cases : [];
}
function caseLogAdd(kind, entry){
  try{
    if(!state) return;
    if(!Array.isArray(state.cases)) state.cases = [];
    var rec = entry || {};
    rec.kind = kind;
    rec.at = new Date().toISOString();
    state.cases.push(rec);
    if(state.cases.length > CASE_LOG_MAX) state.cases = state.cases.slice(-CASE_LOG_MAX);
    if(typeof persist === "function") persist().catch(function(){});
  }catch(e){}
}
/* آخر رسالة كتبها هو قبل البطاقة/الرد */
function caseLogUserBefore(msg){
  var idx = chatMessages.indexOf(msg);
  if(idx < 0) idx = chatMessages.length;
  for(var i = idx - 1; i >= 0; i--){
    var m = chatMessages[i];
    if(m && m.who === "user" && !m.thinking) return String(m.text || "");
  }
  return "";
}
/* البوت سأل سؤال توضيحي؟ (تحية أو قائمة مساعدة مش سؤال توضيحي) */
function caseLogAsk(text, source){
  try{
    var t = String(text || "");
    if(!t || (t.indexOf("؟") < 0 && t.indexOf("?") < 0)) return;
    if(source === "greeting" || source === "opener") return;
    for(var i = 0; i < HELP_REPLIES.length; i++) if(HELP_REPLIES[i] === t) return;
    var lastUser = null;
    for(var j = chatMessages.length - 1; j >= 0; j--){
      var m = chatMessages[j];
      if(m && m.who === "user" && !m.thinking){ lastUser = m; break; }
    }
    if(!lastUser) return;
    var q = normalizeChatText(lastUser.text);
    if(typeof isChatGreeting === "function" && isChatGreeting(q)) return;
    chatAsk = { userText:String(lastUser.text || ""), question:t };
    caseLogAdd("clarify", { message:String(lastUser.text || ""), reply:t,
      card:null, source:source || "local" });
  }catch(e){}
}
/* البطاقة اللي اتلغت */
function caseLogCancel(msg){
  try{
    if(!msg) return;
    var act = msg.action || null;
    caseLogAdd("cancel", {
      message: caseLogUserBefore(msg),
      reply: String(msg.preparedSummary || msg.text || ""),
      card: { type: act && act.type ? act.type : "", state: msg.actionState || "",
        summary: String(msg.preparedSummary || ""), action: act }
    });
  }catch(e){}
}
/* فحص الرسائل الجديدة بعد كل رسم: أي رد سؤال لسه متسجلش بيتسجل مرة واحدة */
function caseLogScan(){
  try{
    chatMessages.forEach(function(m){
      if(!m || m.who !== "bot" || m.action || m.thinking || m.__caseLogged) return;
      m.__caseLogged = true;
      if(!m.opener) caseLogAsk(m.text, m.source);
    });
  }catch(e){}
}
/* خريطة أسماء رمزية ثابتة جوه الملف: كل عميل بياخد «عميل N» بنفس
   الرقم في كل الحالات، عشان يتعرف عليه من غير اسمه الحقيقي. */
function casePseudonymMap(){
  var map = {}, i = 0;
  ((state && state.customers) || []).forEach(function(c){
    var raw = String(c.name || "").trim();
    if(!raw) return;
    i++;
    var tag = "عميل " + i;
    map[raw] = tag;
    map[normalizeChatText(raw)] = tag;
  });
  return map;
}
function caseRedactText(text, map){
  var s = String(text == null ? "" : text);
  /* تليفونات مصرية كاملة الأول، وبعدين أي رقم 3 خانات أو أكتر (مبالغ) */
  s = s.replace(/01\d{9}/g, "01#########");
  s = s.replace(/\b\d{3,}\b/g, "###");
  var keys = Object.keys(map || {}).sort(function(a, b){ return b.length - a.length; });
  keys.forEach(function(k){
    if(!k) return;
    var re = new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
    s = s.replace(re, map[k]);
  });
  return s;
}
function caseRedactEntry(c, map){
  var rec = c || {};
  var card = rec.card ? {
    type: rec.card.type || "",
    state: rec.card.state || "",
    summary: caseRedactText(rec.card.summary || "", map)
  } : null;
  return {
    kind: rec.kind || "",
    at: rec.at || "",
    message: caseRedactText(rec.message || "", map),
    reply: caseRedactText(rec.reply || "", map),
    card: card
  };
}
function exportCases(){
  var list = caseLogList();
  if(!list.length){ toast("مفيش حالات مسجلة لسه"); return; }
  var map = casePseudonymMap();
  var cases = list.map(function(c){ return caseRedactEntry(c, map); });
  var payload = { app:"SubManager", type:"cases", version:2, redacted:true,
    note:"نسخة منظفة للتدريب: أسماء العملاء رمزية، والتليفونات والمبالغ متخفية، ومفيش بيانات خام ولا تفاصيل بطاقات.",
    exportedAt:new Date().toISOString(), count:cases.length, cases:cases };
  downloadFile(JSON.stringify(payload, null, 2),
    "submanager-cases-" + todayStr() + ".json", "application/json");
  toast("نزّلت " + cases.length + " حالة (نسخة منظفة)");
}

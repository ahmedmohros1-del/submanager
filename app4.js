/* ---------- واجهة الشات ---------- */
/* حرس مبكّر (قرار أحمد): مفيش رد من الجهاز خالص — بيشتغل من أول ملف
   بترسم فيه الواجهة، مش من آخر ملف بيحمّل. لو الملف اللي بيحوّل كل حاجة
   للموديل (app77) لسه ما اتحمّلش، الواجهة مش بتبعت للردود المحلية أصلاً. */
window.SM_DEVICE_OFF = true;
/* نص الرسالة بيتعرض بأمان: بنهرّب كل حاجة الأول، وبعدها **نص** يبقى
   عريض حقيقي. أي ماركداون تاني الموديل ممكن يبعته (عناوين، قوايم،
   علامات كود) بيتحوّل لنص عادي بدل ما يطلع علامات غريبة في الفقاعة. */
/* المفتاح مايتعرضش كامل أبداً: بادئة قصيرة + آخر ٤ حروف بس. */
function maskKey(k){
  var v = String(k || "");
  if(!v) return "";
  if(v.length <= 8) return "••••";
  return v.slice(0, 4) + "…" + v.slice(-4);
}
function chatDisplayHtml(text){
  var s = String(text == null ? "" : text);
  /* ممنوع أي بروتوكول خام يوصل لفقاعة: كتل [[ACTION]] والـJSON بتتشال هنا
     كخط دفاع أخير، وأي سطر JSON لوحده بيتشال. */
  s = s.replace(/\[\[ACTION\]\][\s\S]*?\[\[\/ACTION\]\]/g, " ");
  s = s.replace(/\[\[\/?ACTION\]\]/g, " ");
  s = s.replace(/^\s*\{[\s\S]*?\}\s*$/gm, " ");
  s = s.replace(/\s{2,}/g, " ").trim() || "مش فهمت الأمر، ابعته تاني";
  s = s.replace(/&/g, "&amp;").replace(/</g, "&lt;")
       .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  s = s.replace(/^\s{0,3}#{1,6}\s+/gm, "");
  s = s.replace(/^\s{0,3}[-*+]\s+/gm, "• ");
  s = s.replace(/`{1,3}([^`]+)`{1,3}/g, "$1");
  s = s.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  s = s.replace(/\*\*/g, "");
  return s;
}
function renderChatMessages(){
  var box = $("#chatMessages");
  if(!box) return;
  box.innerHTML = "";
  chatMessages.forEach(function(m){
    var div = document.createElement("div");
    div.className = "chat-msg " + m.who + (m.danger ? " danger" : "");
    div.innerHTML = chatDisplayHtml(m.text);
    if(m.action && m.actionState === "pending"){
      var depState = chatActionDependencyState(m);
      if(m.dependsOn && m.dependsOn.length &&
         (depState.pending || depState.blocked)){
        var depNote = document.createElement("div");
        depNote.className = "meta";
        depNote.textContent = depState.blocked
          ? "⚠️ مش هينفع يتنفذ عشان الأمر اللي قبله متنفّذش."
          : "⏳ نفّذ الأمر اللي قبله الأول.";
        div.appendChild(depNote);
      }
      var btns = document.createElement("div");
      btns.className = "chat-action-btns";
      var okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = m.danger ? "btn btn-danger btn-sm"
        : "btn btn-primary btn-sm";
      okBtn.textContent = m.confirmLabel || "تنفيذ";
      okBtn.disabled = chatBusy || depState.pending || depState.blocked;
      okBtn.setAttribute("data-action", "chat-confirm");
      okBtn.setAttribute("data-id", m.actionId);
      var noBtn = document.createElement("button");
      noBtn.type = "button";
      noBtn.className = "btn btn-sm";
      noBtn.textContent = "إلغاء";
      noBtn.setAttribute("data-action", "chat-cancel");
      noBtn.setAttribute("data-id", m.actionId);
      btns.appendChild(okBtn);
      btns.appendChild(noBtn);
      div.appendChild(btns);
    }
    /* مفيش شارة مصدر: البطاقة/الرد بيكلم نفسه، وأحمد مش عايز اللافتة دي. */
    if(m.action && (m.actionState === "done" || m.actionState === "cancelled")){
      var stateTag = document.createElement("div");
      stateTag.className = "meta";
      stateTag.textContent = m.actionState === "done" ? "✅ اتنفّذ" : "✖️ اتلغى";
      div.appendChild(stateTag);
    }
    box.appendChild(div);
  });
  box.scrollTop = box.scrollHeight;
  /* سجل التدريب: أي رد سؤال جديد بيتسجل مرة واحدة */
  if(typeof caseLogScan === "function") caseLogScan();
}
function openChat(){
  if(!state) return;
  chatOpen = true;
  $("#chatSheet").classList.remove("hidden");
  $("#chatFab").classList.add("hidden");
  document.body.classList.add("chat-open");
  updateChatModeUI();
  /* أول رسالة في الشات: من بيانات الجهاز، وسطر واحد بس، ومش بتتكرر. */
  if(!chatMessages.length && typeof chatOpenerLine === "function"){
    var opener = chatOpenerLine();
    if(opener) chatMessages.push({ who:"bot", text:opener, source:"local", opener:true });
  }
  renderChatMessages();
  var input = $("#chatInput");
  if(input) input.focus();
}
function closeChat(clear){
  chatOpen = false;
  var sheet = $("#chatSheet"), fab = $("#chatFab");
  if(sheet) sheet.classList.add("hidden");
  if(fab) fab.classList.toggle("hidden", !state);
  document.body.classList.remove("chat-open");
  if(clear) clearChat();
}

/* ---------- الشاشات ---------- */
var VIEW_TITLES = { home:"الرئيسية", accounts:"حساباتي", customers:"عملائي", finance:"المالية", settings:"الإعدادات" };
function render(){
  if(!state) return;
  $("#pageTitle").textContent = VIEW_TITLES[currentView] || "SubManager";
  $("#gearBtn").classList.toggle("active", currentView === "settings");
  $all("#bottomNav button").forEach(function(b){
    b.classList.toggle("active", b.getAttribute("data-view") === currentView);
  });
  var html = "";
  if(currentView === "home") html = viewHome();
  else if(currentView === "accounts") html = viewAccounts();
  else if(currentView === "customers") html = viewCustomers();
  else if(currentView === "finance") html = viewFinance();
  else if(currentView === "settings") html = viewSettings();
  $("#view").innerHTML = html;
  if(currentView === "settings" && typeof refreshLatestVersion === "function") refreshLatestVersion();
  bindSearch();
}
function goto(view){ currentView = view; render(); window.scrollTo(0,0); }
function bindSearch(){
  var a = $("#accSearch");
  if(a) a.addEventListener("input", function(){ accSearch = a.value; refreshKeepFocus("accSearch"); });
  var c = $("#custSearch");
  if(c) c.addEventListener("input", function(){ custSearch = c.value; refreshKeepFocus("custSearch"); });
}
function refreshKeepFocus(id){
  var old = document.getElementById(id);
  var selStart = old ? old.selectionStart : null;
  var selEnd = old ? old.selectionEnd : null;
  render();
  var el = document.getElementById(id);
  if(el){
    el.focus();
    try{
      el.setSelectionRange(selStart == null ? el.value.length : selStart,
        selEnd == null ? el.value.length : selEnd);
    }catch(e){}
  }
}
function searchMatch(haystack, query){
  var q = normalizeChatText(query);
  if(!q) return true;
  var h = normalizeChatText(haystack);
  if(h.indexOf(q) >= 0) return true;
  var aliasHit = false;
  PLATFORM_ALIASES.forEach(function(pair){
    if((q.indexOf(pair[0]) >= 0 && h.indexOf(pair[1]) >= 0) ||
       (q.indexOf(pair[1]) >= 0 && h.indexOf(pair[0]) >= 0)) aliasHit = true;
  });
  if(aliasHit) return true;
  return q.split(" ").every(function(t){ return h.indexOf(t) >= 0; });
}

/* ---------- تنبيه الاشتراكات اللي هتخلص قريب ----------
   القاعدة واحدة للشاشة وللبوت: أي اشتراك شغال باقي له من 0 لـ 5 أيام.
   الملغي واللي خلص خلاص مش داخلين. */
var EXPIRY_SOON_DAYS = 5;
function subsExpiringSoon(){
  var out = [];
  (state.subscriptions || []).forEach(function(s){
    if(String(s.status || "") === "cancelled") return;
    if(!parseDate(s.end)) return;
    var d = diffDays(todayStr(), s.end);
    if(d < 0 || d > EXPIRY_SOON_DAYS) return;
    var cust = findCustomer(s.customerId);
    out.push({ sub:s, days:d, customer:cust ? cust.name : (s.customerName || "عميل"),
      service:subPlatformName(s) });
  });
  return out.sort(function(a,b){ return a.days - b.days; });
}
function expirySoonCard(){
  var rows = subsExpiringSoon();
  if(!rows.length) return "";
  return '<div class="card alert-card bad">' +
    '<div class="title-line">⏰ اشتراكات هتخلص خلال ' + EXPIRY_SOON_DAYS + ' أيام (' + rows.length + ')</div>' +
    rows.map(function(r){
      /* سطرين بس على موبايل 360: الاسم والخدمة مع الشارة، وبعدهم
         التاريخ وزر التجديد — من غير ما الكلام يتقطع. */
      return '<div style="padding:10px 0;border-top:1px solid var(--line)">' +
        '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">' +
          '<strong style="min-width:0">' + esc(r.customer) + ' — ' + esc(r.service) + '</strong>' +
          '<span class="badge badge-red" style="flex:none">' +
            esc(r.days === 0 ? "فاضل 0 يوم" : "فاضل " + r.days + " أيام") + '</span>' +
        '</div>' +
        '<div class="meta" style="margin:4px 0 0">هيخلص ' + esc(fmtDate(r.sub.end)) + '</div>' +
        '<button class="btn btn-sm btn-primary" type="button" style="margin-top:8px;width:100%" ' +
          'data-action="renew-sub" data-id="' + esc(r.sub.id) + '">تجديد</button>' +
      '</div>';
    }).join("") +
  "</div>";
}

/* ---------- تذكير النسخة الاحتياطية ----------
   بيفكر مرة في اليوم بالكتير، ومبيغطيش الشاشة ولا بيمنع أي حاجة.
   بيظهر لو معملتش نسخة خالص، أو آخر نسخة بقالها 7 أيام أو أكتر. */
var BACKUP_REMIND_DAYS = 7;
function backupReminderState(){
  if(!state || !state.settings) return null;
  var t = todayStr();
  if(String(state.settings.backupDismissedOn || "") === t) return null;
  var last = String(state.settings.lastBackupAt || "");
  if(!last) return { never:true, days:null };
  var days = diffDays(last, t);
  if(days >= BACKUP_REMIND_DAYS) return { never:false, days:days };
  return null;
}
function checkBackupPressure(){
  var el = document.getElementById("backupPressure");
  if(!el) return;
  try{
    if(!navigator.storage || typeof navigator.storage.estimate !== "function") return;
    navigator.storage.estimate().then(function(est){
      var q = est && est.quota, u = est && est.usage;
      if(!q || !u || q <= 0 || (u / q) < 0.9) return;
      var node = document.getElementById("backupPressure");
      if(!node) return;
      node.textContent = "والمساحة على الموبايل شبه خلصت (" +
        Math.round((u / q) * 100) + "٪ مستخدمة).";
      node.style.display = "";
    }).catch(function(){});
  }catch(e){}
}
function backupReminderCard(){
  var r = backupReminderState();
  if(!r) return "";
  setTimeout(checkBackupPressure, 60);
  var text = r.never
    ? "لسه معملتش نسخة احتياطية."
    : "بقالك " + r.days + " يوم من غير نسخة احتياطية.";
  return '<div class="card">' +
    '<div class="title-line">💾 نسخة احتياطية</div>' +
    '<p class="meta" style="margin:6px 0 0">' + esc(text) +
      ' بياناتك محفوظة على الجهاز ده بس، ولو الموبايل ضاع مش هترجع.</p>' +
    '<div class="meta" id="backupPressure" style="display:none"></div>' +
    '<div class="actions">' +
      '<button class="btn btn-primary btn-sm" type="button" data-action="export-backup">اعمل نسخة دلوقتي</button>' +
      '<button class="btn btn-sm" type="button" data-action="dismiss-backup">مش دلوقتي</button>' +
    '</div></div>';
}
function viewHome(){
  var alerts = state.accounts.filter(function(a){
    return a.status !== "paused" && diffDays(todayStr(), a.end) <= 7;
  }).sort(function(a,b){ return a.end<b.end?-1:1; });
  var hasExpired = alerts.some(function(a){ return diffDays(todayStr(), a.end) < 0; });

  var html = expirySoonCard();
  if(alerts.length){
    html += '<div class="card alert-card'+(hasExpired?" bad":"")+'">'+
      '<div class="title-line">⚠️ حسابات هتخلص قريب</div>'+
      alerts.map(function(a){
        return '<div class="alert-line"><span class="entity-head">'+platformTile(accountPlatformName(a),true)+
          '<span class="entity-text">'+esc(accountPlatformName(a))+" — "+esc(a.name)+"</span></span>"+
          daysBadge(a.end)+"</div>";
      }).join("")+
    "</div>";
  } else if(state.accounts.length){
    html += '<div class="card"><div class="title-line">✅ كل حساباتك تمام</div>'+
      '<p class="meta" style="margin:6px 0 0">مفيش حساب هيخلص خلال أسبوع.</p></div>';
  }
  html += backupReminderCard();
  html +=
  '<div class="counts">'+
    '<button class="count-box" type="button" data-action="nav" data-view="accounts">'+
      '<div class="num">'+state.accounts.length+'</div><div class="lbl">👑 حساباتي</div></button>'+
    '<button class="count-box" type="button" data-action="nav" data-view="customers">'+
      '<div class="num">'+state.customers.length+'</div><div class="lbl">👥 عملائي</div></button>'+
  "</div>"+
  '<div class="big-btns">'+
    '<button class="btn btn-primary btn-big" type="button" data-action="add-account">＋ حساب رئيسي</button>'+
    '<button class="btn btn-big" type="button" data-action="add-customer">＋ عميل</button>'+
  "</div>"+
  '<button class="btn btn-gcal btn-big" type="button" data-action="export-ics">📅 ابعت مواعيد الحسابات لتقويم جوجل</button>';
  return html;
}

function accountCard(a){
  var used = accountOccupancy(a.id, null);
  var occ = a.seats
    ? "مشغول " + used + " من " + a.seats + " مكان" + (used >= a.seats ? " — ممتلئ" : " — فاضي " + (a.seats-used))
    : used + " عميل عليه";
  return '<div class="card">'+
    '<div class="entity-head">'+platformTile(accountPlatformName(a))+
    '<div class="entity-text"><div class="title-line">'+esc(accountPlatformName(a))+" — "+esc(a.name)+" "+daysBadge(a.end)+
      (a.status==="paused" ? ' <span class="badge badge-gray">موقوف</span>' : "")+"</div>"+
    '<div class="meta">هيخلص <strong>'+esc(fmtDate(a.end))+"</strong> • "+esc(occ)+"</div></div></div>"+
    (a.email ? '<div class="meta" dir="ltr" style="text-align:right">'+esc(a.email)+"</div>" : "")+
    (num(a.renewalCost)>0 ? '<div class="meta">تكلفة التجديد '+esc(money(a.renewalCost))+"</div>" : "")+
    (a.notes ? '<div class="meta">📝 '+esc(a.notes)+"</div>" : "")+
    '<div class="actions">'+
      '<a class="btn btn-sm btn-gcal" href="'+esc(googleCalendarUrl(a))+'" target="_blank" rel="noopener">📅 تقويم جوجل</a>'+
      '<button class="btn btn-sm" type="button" data-action="edit-account" data-id="'+esc(a.id)+'">تعديل</button>'+
      '<button class="btn btn-sm btn-danger" type="button" data-action="delete-account" data-id="'+esc(a.id)+'">حذف</button>'+
    "</div></div>";
}
function viewAccounts(){
  var list = state.accounts.filter(function(a){
    return searchMatch(accountPlatformName(a)+" "+a.name+" "+
      (a.email||"")+" "+(a.notes||""), accSearch);
  }).sort(function(a,b){ return a.end<b.end?-1:(a.end>b.end?1:0); });
  var html =
  '<input class="search" id="accSearch" type="text" placeholder="ابحث عن حساب…" value="'+esc(accSearch)+'">'+
  '<div class="section-head"><h2>حساباتي ('+state.accounts.length+')</h2>'+
  '<button class="btn btn-sm btn-primary" type="button" data-action="add-account">＋ حساب رئيسي</button></div>';
  if(!state.accounts.length){
    html += '<div class="empty"><div style="font-size:34px;line-height:1.2">👑</div><p>لسه مفيش حسابات.<br>ضيف حسابك الرئيسي، مثال: يوتيوب فاميلي 1.</p>'+
      '<button class="btn btn-primary btn-big" type="button" data-action="add-account">＋ حساب رئيسي</button></div>';
  } else if(!list.length){
    html += '<div class="empty"><p>مفيش حساب بالاسم ده.</p></div>';
  } else {
    html += list.map(accountCard).join("");
  }
  return html;
}

function subLine(customer, s){
  var paid = num(s.paid) >= num(s.price);
  var acc = s.accountId ? findAccount(s.accountId) : null;
  var wa = customer.phone ? waRenewLink(customer, s) : "";
  var cancelled = s.status === "cancelled";
  return '<div class="sub-line"><div class="entity-head">'+platformTile(subPlatformName(s),true)+
    '<div class="entity-text"><div class="sub-title">'+esc(subPlatformName(s))+" "+daysBadge(s.end)+
      (!cancelled && parseDate(s.end) &&
        diffDays(todayStr(), s.end) >= 0 && diffDays(todayStr(), s.end) <= EXPIRY_SOON_DAYS
        ? ' <span class="badge badge-red">فاضل ' +
          diffDays(todayStr(), s.end) + ' أيام</span>' : "")+
      (cancelled ? ' <span class="badge badge-gray">ملغي</span>' : "")+"</div>"+
    '<div class="meta">هيخلص <strong>'+esc(fmtDate(s.end))+"</strong>"+
      (acc ? " • على حساب "+esc(acc.name) : "")+
      ' • <span class="money">'+esc(money(s.price))+"</span> • "+
      (paid ? '<span class="badge badge-green">دفع ✅</span>' : '<span class="badge badge-red">لسه مدفعش</span>')+
    "</div></div></div>"+
    (s.notes ? '<div class="meta">📝 '+esc(s.notes)+"</div>" : "")+
    '<div class="actions">'+
      (!cancelled && wa ? '<a class="btn btn-sm btn-wa" href="'+esc(wa)+'" target="_blank" rel="noopener">واتساب</a>' : "")+
      (!cancelled ? '<button class="btn btn-sm btn-primary" type="button" data-action="renew-sub" data-id="'+esc(s.id)+'">تجديد</button>' : "")+
      (!cancelled ? '<button class="btn btn-sm" type="button" data-action="cancel-sub" data-id="'+esc(s.id)+'">إلغاء الاشتراك</button>' : "")+
      '<button class="btn btn-sm" type="button" data-action="edit-sub" data-id="'+esc(s.id)+'">تعديل</button>'+
      '<button class="btn btn-sm btn-danger" type="button" data-action="delete-sub" data-id="'+esc(s.id)+'">حذف</button>'+
    "</div></div>";
}
function viewCustomers(){
  var list = state.customers.filter(function(c){
    return searchMatch(c.name+" "+(c.phone||"")+" "+(c.notes||""), custSearch);
  }).sort(function(a,b){ return a.name.localeCompare(b.name,"ar"); });
  var html =
  '<input class="search" id="custSearch" type="text" placeholder="ابحث عن عميل…" value="'+esc(custSearch)+'">'+
  '<div class="section-head"><h2>عملائي ('+state.customers.length+')</h2>'+
  '<button class="btn btn-sm btn-primary" type="button" data-action="add-customer">＋ عميل</button></div>';
  if(!state.customers.length){
    html += '<div class="empty"><div style="font-size:34px;line-height:1.2">👥</div><p>لسه مفيش عملاء.<br>ضيف أول عميل واشتراكه.</p>'+
      '<button class="btn btn-primary btn-big" type="button" data-action="add-customer">＋ عميل</button></div>';
  } else if(!list.length){
    html += '<div class="empty"><p>مفيش عميل بالاسم ده.</p></div>';
  } else {
    html += list.map(function(c){
      var subs = state.subscriptions.filter(function(s){ return s.customerId === c.id; })
        .sort(function(a,b){ return a.end<b.end?-1:1; });
      return '<div class="card">'+
        '<div class="entity-head">'+customerAvatar(c.name)+
        '<div class="entity-text"><div class="title-line">'+esc(c.name)+"</div>"+
        (c.phone ? '<div class="meta" dir="ltr" style="text-align:right">'+esc(c.phone)+"</div>" : "")+
        (c.notes ? '<div class="meta">📝 '+esc(c.notes)+"</div>" : "")+
        "</div></div>"+
        (subs.length ? subs.map(function(s){ return subLine(c, s); }).join("")
                     : '<p class="meta" style="margin:8px 0 0">معندوش اشتراكات لسه.</p>')+
        '<div class="actions">'+
          '<button class="btn btn-sm btn-primary" type="button" data-action="add-sub" data-id="'+esc(c.id)+'">＋ اشتراك</button>'+
          '<button class="btn btn-sm" type="button" data-action="edit-customer" data-id="'+esc(c.id)+'">تعديل</button>'+
          '<button class="btn btn-sm btn-danger" type="button" data-action="delete-customer" data-id="'+esc(c.id)+'">حذف</button>'+
        "</div></div>";
    }).join("");
  }
  return html;
}

/* ---------- المنصات والباقات ----------
   الباقة هي اللي فيها السعر اللي بيتقال للعميل والتكلفة اللي بتتدفع
   للمزوّد. من غير شاشة هنا، الباقة بتتعمل لوحدها ومينفعش تتعدل. */
function planRowsHtml(){
  var plats = state.platforms || [];
  if(!plats.length)
    return '<p class="meta">مفيش منصات مسجلة لسه. ضيف منصة وباقتها الأول.</p>';
  return plats.map(function(pl){
    var rows = (pl.plans || []).map(function(pn){
      return '<div class="entity-head" style="padding:8px 0;border-top:1px solid var(--line)">' +
        '<div class="entity-text"><strong>' + esc(pn.name || "باقة") + '</strong>' +
        '<div class="meta">السعر ' + money(num(pn.price)) +
        ' • التكلفة ' + money(num(pn.cost)) + '</div></div>' +
        '<button class="btn btn-sm" type="button" data-action="edit-plan" data-id="' +
        esc(pn.id || "") + '" data-platform="' + esc(pl.id) + '">تعديل</button></div>';
    }).join("") || '<p class="meta">مفيش باقات لسه.</p>';
    return '<div style="margin-bottom:14px">' +
      '<div class="entity-head"><div class="entity-text"><strong>' + esc(pl.name) + '</strong></div>' +
      '<button class="btn btn-sm" type="button" data-action="add-plan" data-platform="' +
      esc(pl.id) + '">＋ باقة</button></div>' + rows + '</div>';
  }).join("");
}
function planForm(platformId, planId){
  var plat = platformId ? findPlatform(platformId) : null;
  var plan = null;
  if(plat && planId)
    (plat.plans || []).forEach(function(x){ if(x.id === planId) plan = x; });
  var isEdit = !!plan;
  openModal(isEdit ? "تعديل الباقة" : "منصة أو باقة جديدة",
    '<form data-form="plan" data-platform-id="' + esc(plat ? plat.id : "") +
      '" data-plan-id="' + esc(plan ? plan.id : "") + '">' +
    '<div class="field"><label for="plPlatform">المنصة</label>' +
      '<input id="plPlatform" name="platform" type="text" required list="platList" value="' +
      esc(plat ? plat.name : "") + '" placeholder="مثال: Netflix"></div>' +
    '<div class="field"><label for="plName">اسم الباقة</label>' +
      '<input id="plName" name="planName" type="text" required value="' +
      esc(plan ? plan.name : "شهري") + '" placeholder="شهري، ٣ شهور، سنة"></div>' +
    '<div class="field"><label for="plPrice">السعر للعميل</label>' +
      '<input id="plPrice" name="price" type="number" min="0" step="any" required value="' +
      esc(plan ? num(plan.price) : "") + '"></div>' +
    '<div class="field"><label for="plCost">تكلفتك انت (بتدفعها للمزوّد)</label>' +
      '<input id="plCost" name="cost" type="number" min="0" step="any" value="' +
      esc(plan ? num(plan.cost) : "") + '"></div>' +
    '<p class="meta">تعديل التكلفة بيحدّث تكلفة الاشتراكات المسجلة على نفس الباقة. سعر العميل المسجل مبيتغيّرش لوحده.</p>' +
    '<button class="btn btn-primary btn-big" type="submit">' + (isEdit ? "حفظ" : "ضيف الباقة") + '</button>' +
    "</form>");
}
function viewSettings(){
  var s = state.settings;
  var lockValues = [0,1,2,5,10,15,30];
  if(lockValues.indexOf(num(s.autoLockMinutes)) < 0)
    lockValues.push(num(s.autoLockMinutes));
  var lockOptions = lockValues.map(function(m){
    var label = m===0 ? "من غير قفل تلقائي" : ("بعد " + m + " دقيقة");
    return '<option value="'+m+'"'+(num(s.autoLockMinutes)===m?" selected":"")+">"+label+"</option>";
  }).join("");
  return ''+
  '<div class="card"><div class="title-line" style="margin-bottom:14px">إعدادات بسيطة</div>'+
    '<form data-form="settings">'+
      '<div class="field"><label for="setLock">القفل التلقائي</label>'+
      '<select id="setLock" name="autoLockMinutes">'+lockOptions+"</select></div>"+
      '<div class="field"><label for="setCountry">كود الدولة لواتساب</label>'+
      '<input id="setCountry" name="countryCode" type="tel" dir="ltr" value="'+esc(s.countryCode||"20")+'"></div>'+
      '<button class="btn btn-primary btn-block" type="submit">حفظ</button>'+
    "</form></div>"+

  '<div class="card"><div class="title-line" style="margin-bottom:10px">📦 المنصات والباقات</div>'+
    '<p class="meta">السعر اللي بتقوله للعميل، والتكلفة اللي بتدفعها انت للمزوّد.</p>'+
    planRowsHtml()+
    '<button class="btn btn-block" type="button" data-action="add-plan" style="margin-top:6px">＋ منصة أو باقة جديدة</button>'+
  "</div>"+

  '<div class="card"><div class="title-line" style="margin-bottom:14px">🤖 البوت الذكي</div>'+
    '<form data-form="ai-settings">'+
      '<div class="field"><label for="aiProviderInput">المزوّد</label>'+
      '<select id="aiProviderInput" name="aiProvider">'+
        '<option value="gemini"'+(aiProvider()==="gemini" ? " selected" : "")+">Gemini</option>"+
        '<option value="groq"'+(aiProvider()==="groq" ? " selected" : "")+">Groq (الأسرع)</option>"+
      "</select></div>"+
      '<div class="field"><label for="aiKeyInput">مفتاح Gemini API بتاعك'+
        (aiKey() ? ' <span class="badge badge-green">محفوظ ✅ ' + esc(maskKey(aiKey())) + '</span>' : "")+"</label>"+
      '<input id="aiKeyInput" name="aiApiKey" type="password" dir="ltr" autocomplete="off" '+
        'placeholder="'+(aiKey() ? "••••••••" : "الصق المفتاح هنا")+'"></div>'+
      '<div class="field"><label for="aiModelInput">اسم نموذج Gemini</label>'+
      '<input id="aiModelInput" name="aiModel" type="text" dir="ltr" autocomplete="off" value="'+esc(aiFastModel())+'"></div>'+
      '<div class="field"><label for="groqKeyInput">مفتاح Groq API بتاعك'+
        (groqKey() ? ' <span class="badge badge-green">محفوظ ✅ ' + esc(maskKey(groqKey())) + '</span>' : "")+"</label>"+
      '<input id="groqKeyInput" name="groqApiKey" type="password" dir="ltr" autocomplete="off" '+
        'placeholder="'+(groqKey() ? "••••••••" : "الصق مفتاح Groq هنا")+'"></div>'+
      '<div class="field"><label for="groqFastModelInput">نموذج Groq</label>'+
      '<input id="groqFastModelInput" name="groqFastModel" type="text" dir="ltr" autocomplete="off" value="'+esc(groqFastModel())+'"></div>'+
      '<p class="meta">⚠️ لما تسأل البوت، سؤالك وبيانات شغلك بتتبعت للمزوّد اللي اخترته عشان يجاوبك. ولو المزوّد المختار وقع أو مفتاحه ناقص وفيه مفتاح للتاني، هيجرّب التاني مرة واحدة على طول.</p>'+
      '<button class="btn btn-primary btn-block" type="submit">حفظ</button>'+
    "</form>"+
    '<button class="btn btn-block" type="button" data-action="delete-ai-key" data-provider="gemini" style="margin-top:12px">حذف مفتاح Gemini</button>'+
    '<button class="btn btn-block" type="button" data-action="delete-ai-key" data-provider="groq" style="margin-top:12px">حذف مفتاح Groq</button>'+
  "</div>"+

  '<div class="card"><div class="title-line">نسخة احتياطية</div>'+
    '<p class="meta">اعملها كل فترة واحتفظ بيها بره الموبايل.</p>'+
    '<p class="meta">آخر نسخة احتياطية: '+
      (s && s.lastBackupAt ? esc(fmtDate(s.lastBackupAt)) : "لسه معملتش نسخة")+'</p>'+
    '<div class="actions">'+
      '<button class="btn btn-primary" type="button" data-action="export-backup">تصدير</button>'+
      '<button class="btn" type="button" data-action="import-backup">استيراد</button>'+
    "</div></div>"+

  '<div class="card"><div class="title-line" style="margin-bottom:10px">🎓 سجل التدريب</div>'+
    '<p class="meta">كل سؤال توضيحي سألته، وكل بطاقة اتلغت، محفوظين على الجهاز بس (آخر 200 حالة). مفيش حاجة بتطلع من الموبايل لوحدها.</p>'+
    '<p class="meta">المسجل دلوقتي: '+caseLogList().length+' حالة</p>'+
    '<p class="meta">⚠️ التصدير منظّف: أسماء العملاء بتتبدل بأسماء رمزية (عميل 1، عميل 2)، والتليفونات والمبالغ بتتخفى، ومفيش بيانات خام في الملف. الملف ليه عشان تراجعه أنت أو تبعته لمين تثق فيه.</p>'+
    '<button class="btn" type="button" data-action="export-cases" title="ملف منظّف: من غير أرقام تليفونات ولا أسماء حقيقية ولا مبالغ">تصدير الحالات (نسخة منظفة)</button>'+
  "</div>"+

  '<div class="card"><div class="title-line" style="margin-bottom:14px">تغيير كلمة المرور</div>'+
    '<form data-form="change-password">'+
      '<div class="field"><label for="curPw">كلمة المرور الحالية</label>'+
      '<input id="curPw" name="current" type="password" autocomplete="current-password" required></div>'+
      '<div class="field"><label for="newPw">الجديدة</label>'+
      '<input id="newPw" name="next" type="password" autocomplete="new-password" required minlength="6"></div>'+
      '<div class="field"><label for="newPw2">اكتب الجديدة تاني</label>'+
      '<input id="newPw2" name="next2" type="password" autocomplete="new-password" required></div>'+
      '<div id="pwError"></div>'+
      '<button class="btn btn-primary btn-block" type="submit">غيّر كلمة المرور</button>'+
    "</form></div>"+

  '<div class="card">'+
    '<button class="btn btn-gcal btn-block" type="button" data-action="test-alarm">🔔 تجربة إنذار بعد ساعة</button>'+
    '<button class="btn btn-block" type="button" data-action="lock" style="margin-top:12px">🔒 اقفل التطبيق</button>'+
    '<p class="meta" id="appVersion" style="margin-top:12px">'+
      esc(typeof appVersionText === "function" ? appVersionText() : "")+'</p>'+
    '<p class="meta" id="swStatus">'+
      esc(typeof swStatusText === "function" ? swStatusText() : "")+'</p>'+
  "</div>";
}

/* ---------- النماذج القصيرة ---------- */
function accountForm(acc){
  var isEdit = !!acc;
  acc = acc || { name:"", end:addMonths(todayStr(),1), seats:5, renewalCost:"", notes:"" };
  var platName = isEdit ? accountPlatformName(acc) : "";
  openModal(isEdit ? "تعديل الحساب" : "حساب رئيسي جديد",
  '<form data-form="account" data-id="'+esc(acc.id||"")+'">'+
    '<div class="field"><label for="acPlatform">المنصة</label>'+
    '<input id="acPlatform" name="platform" type="text" list="platList" required value="'+esc(platName)+'" placeholder="مثال: YouTube Premium">'+
    platformSuggestions()+"</div>"+
    '<div class="field"><label for="acName">اسم الحساب</label>'+
    '<input id="acName" name="name" type="text" required value="'+esc(acc.name)+'" placeholder="مثال: يوتيوب فاميلي 1"></div>'+
    '<div class="field"><label for="acEmail">البريد الإلكتروني (اختياري)</label>'+
    '<input id="acEmail" name="email" type="text" dir="ltr" value="'+esc(acc.email||"")+'"></div>'+
    '<div class="field"><label for="acEnd">هيخلص إمتى؟</label>'+
    '<input id="acEnd" name="end" type="date" required value="'+esc(acc.end)+'"></div>'+
    '<div class="grid2">'+
      '<div class="field"><label for="acSeats">عدد الأماكن</label>'+
      '<input id="acSeats" name="seats" type="number" min="1" step="1" value="'+esc(acc.seats==null?"":acc.seats)+'" placeholder="5"></div>'+
      '<div class="field"><label for="acCost">تكلفة التجديد (اختياري)</label>'+
      '<input id="acCost" name="renewalCost" type="number" min="0" step="any" value="'+esc(acc.renewalCost||"")+'"></div>'+
    "</div>"+
    '<div class="field"><label for="acStatus">الحالة</label>'+
    '<select id="acStatus" name="status">'+
      '<option value="active"'+(acc.status!=="paused"?" selected":"")+'>شغال</option>'+
      '<option value="paused"'+(acc.status==="paused"?" selected":"")+'>موقوف</option>'+
    "</select></div>"+
    '<div class="field"><label for="acNotes">ملاحظة (اختياري)</label>'+
    '<textarea id="acNotes" name="notes">'+esc(acc.notes||"")+"</textarea></div>"+
    '<button class="btn btn-primary btn-big" type="submit">'+(isEdit?"حفظ":"ضيف الحساب")+"</button>"+
  "</form>");
}
function customerForm(c){
  var isEdit = !!c;
  c = c || { name:"", phone:"" };
  openModal(isEdit ? "تعديل العميل" : "عميل جديد",
  '<form data-form="customer" data-id="'+esc(c.id||"")+'">'+
    '<div class="field"><label for="cuName">اسم العميل</label>'+
    '<input id="cuName" name="name" type="text" required value="'+esc(c.name)+'"></div>'+
    '<div class="field"><label for="cuPhone">رقم الواتساب</label>'+
    '<input id="cuPhone" name="phone" type="tel" dir="ltr" value="'+esc(c.phone||"")+'" placeholder="01012345678"></div>'+
    '<button class="btn btn-primary btn-big" type="submit">'+(isEdit?"حفظ":"ضيف العميل")+"</button>"+
  "</form>");
}
function accountOptionsFor(platformName, selectedId, excludeSubId){
  var name = normalizeChatText(canonicalPlatformName(platformName));
  var list = state.accounts.filter(function(a){
    return (name && normalizeChatText(accountPlatformName(a)) === name ||
      a.id === selectedId) &&
      (a.status !== "paused" || a.id === selectedId);
  }).sort(function(a,b){ return a.end<b.end?-1:1; });
  var html = '<option value="">من غير حساب رئيسي</option>';
  html += list.map(function(a){
    var used = accountOccupancy(a.id, excludeSubId||null);
    var occ = a.seats ? "مشغول "+used+" من "+a.seats : used+" عميل عليه";
    return '<option value="'+esc(a.id)+'"'+(a.id===selectedId?" selected":"")+">"+
      esc(a.name)+" ("+esc(occ)+" • هيخلص "+esc(fmtDate(a.end))+")</option>";
  }).join("");
  return html;
}
function subForm(sub, presetCustomerId){
  var isEdit = !!sub;
  if(!state.customers.length){
    openModal("اشتراك جديد",
      '<div class="empty"><p>ضيف عميل الأول.</p>'+
      '<button class="btn btn-primary btn-big" type="button" data-action="add-customer">＋ عميل</button></div>');
    return;
  }
  var customerId = sub ? sub.customerId : (presetCustomerId || state.customers[0].id);
  var platName = sub ? subPlatformName(sub) : "";
  var start = sub ? sub.start : todayStr();
  var end = sub ? sub.end : addMonths(start, 1);
  var price = sub ? sub.price : "";
  var paid = sub ? num(sub.paid) >= num(sub.price) : true;
  openModal(isEdit ? "تعديل الاشتراك" : "اشتراك جديد",
  '<form data-form="sub" data-id="'+esc(sub?sub.id:"")+'">'+
    '<div class="field"><label for="sbCustomer">العميل</label>'+
    '<select id="sbCustomer" name="customerId" required>'+
      state.customers.map(function(c){
        return '<option value="'+esc(c.id)+'"'+(c.id===customerId?" selected":"")+">"+esc(c.name)+"</option>";
      }).join("")+
    "</select></div>"+
    '<div class="field"><label for="sbPlatform">المنصة</label>'+
    '<input id="sbPlatform" name="platform" type="text" list="platList" required value="'+esc(platName)+'" placeholder="مثال: YouTube Premium">'+
    platformSuggestions()+"</div>"+
    '<div class="field"><label for="sbAccount">قاعد على حساب رئيسي؟ (اختياري)</label>'+
    '<select id="sbAccount" name="accountId">'+
      accountOptionsFor(platName, sub?sub.accountId:null, sub?sub.id:null)+
    "</select></div>"+
    '<div class="grid2">'+
      '<div class="field"><label for="sbStart">هيبدأ إمتى؟</label>'+
      '<input id="sbStart" name="start" type="date" required value="'+esc(start)+'"></div>'+
      '<div class="field"><label for="sbEnd">هيخلص إمتى؟</label>'+
      '<input id="sbEnd" name="end" type="date" required value="'+esc(end)+'"></div>'+
    "</div>"+
    '<div class="field"><label>المدة</label><div class="dur-row">'+
      '<button type="button" data-action="dur" data-months="1">شهر</button>'+
      '<button type="button" data-action="dur" data-months="3">3 شهور</button>'+
      '<button type="button" data-action="dur" data-months="12">سنة</button>'+
    "</div></div>"+
    '<div class="field"><label for="sbPrice">سعر الاشتراك كله ('+esc((state.settings.currency)||"جنيه")+')</label>'+
    '<input id="sbPrice" name="price" type="number" min="0" step="any" required value="'+esc(price)+'"></div>'+
    '<div class="field"><label class="check-label"><input type="checkbox" name="paid"'+(paid?" checked":"")+"> دفع ✅</label></div>"+
    '<div id="seatWarn"></div>'+
    '<button class="btn btn-primary btn-big" type="submit" id="subSubmitBtn">'+(isEdit?"حفظ":"ضيف الاشتراك")+"</button>"+
  "</form>");
  var platIn = $("#sbPlatform"), accSel = $("#sbAccount");
  platIn.addEventListener("input", function(){
    var keep = accSel.value;
    accSel.innerHTML = accountOptionsFor(platIn.value, keep, sub?sub.id:null);
    if(accSel.value !== keep) accSel.value = "";
    checkSeatWarn(sub?sub.id:null);
  });
  accSel.addEventListener("change", function(){ checkSeatWarn(sub?sub.id:null); });
  checkSeatWarn(sub?sub.id:null);
}
function checkSeatWarn(editingId){
  var warn = $("#seatWarn"), accSel = $("#sbAccount");
  if(!warn || !accSel) return;
  warn.innerHTML = "";
  if(!accSel.value) return;
  var acc = findAccount(accSel.value);
  if(acc && acc.seats && accountOccupancy(acc.id, editingId) >= acc.seats){
    warn.innerHTML = '<div class="warn-box">⚠️ الحساب ده ممتلئ ('+acc.seats+' من '+acc.seats+'). '+
      "لو متأكد إن فيه مكان، كمّل عادي.</div>";
  }
}
/* المدفوع عند التجديد: كلي أو جزئي أو صفر، بس مش سالب ومش أكبر
   من الإجمالي المستحق (سعر التجديد + الباقي القديم). */
function validateRenewPaid(raw, totalDue){
  var text = String(raw == null ? "" : raw).trim();
  if(!text) return { ok:false, error:"اكتب المدفوع، حتى لو صفر" };
  var paid = parseFloat(text);
  if(!isFinite(paid)) return { ok:false, error:"المدفوع لازم يكون رقم" };
  if(paid < 0) return { ok:false, error:"المدفوع مينفعش يكون سالب" };
  if(paid > num(totalDue) + 0.001)
    return { ok:false, error:"المدفوع أكبر من الإجمالي المستحق (" +
      money(totalDue) + ")، راجعه" };
  return { ok:true, paid:Math.min(paid, num(totalDue)) };
}
function renewForm(sub){
  var months = 1;
  if(sub.durUnit === "months" && num(sub.durValue) > 0) months = Math.round(num(sub.durValue));
  var base = sub.end > todayStr() ? sub.end : todayStr();
  var newEnd = sub.durUnit === "days" && num(sub.durValue) > 0
    ? addDays(base, Math.round(num(sub.durValue))) : addMonths(base, months);
  var cust = findCustomer(sub.customerId);
  var prevOwed = Math.max(0, num(sub.price) - num(sub.paid));
  var totalDue = num(sub.price) + prevOwed;
  openModal("تجديد اشتراك " + (cust ? cust.name : ""),
  '<form data-form="renew" data-id="'+esc(sub.id)+'">'+
    '<p style="margin-top:0">'+esc(subPlatformName(sub))+" — كان هيخلص "+esc(fmtDate(sub.end))+"</p>"+
    '<div class="field"><label for="rnEnd">هيخلص إمتى بعد التجديد؟</label>'+
    '<input id="rnEnd" name="end" type="date" required value="'+esc(newEnd)+'"></div>'+
    '<div class="field"><label for="rnPrice">السعر ('+esc((state.settings.currency)||"جنيه")+')</label>'+
    '<input id="rnPrice" name="price" type="number" min="0" step="any" required value="'+esc(sub.price)+'"></div>'+
    '<div class="field"><label for="rnPaid">مدفوع ('+esc((state.settings.currency)||"جنيه")+')</label>'+
    '<input id="rnPaid" name="paidAmount" type="number" min="0" step="any" required value="'+esc(totalDue)+'">'+
    '<p class="meta" id="rnDue" style="margin:6px 0 0">الإجمالي المستحق: '+esc(money(totalDue))+
      (prevOwed > 0 ? " (السعر + باقي قديم "+esc(money(prevOwed))+")" : "")+
      " — اكتب اللي دفعه فعلاً، كلي أو جزء أو صفر.</p></div>"+
    '<button class="btn btn-primary btn-big" type="submit">جدّد</button>'+
  "</form>");
  var priceIn = $("#rnPrice"), paidIn = $("#rnPaid"), dueEl = $("#rnDue");
  if(priceIn && paidIn && dueEl){
    var lastTotal = totalDue;
    priceIn.addEventListener("input", function(){
      var newTotal = Math.max(0, num(priceIn.value)) + prevOwed;
      /* لو كان ناوي يدفع كله، المدفوع بيتحرك مع الإجمالي الجديد.
         ولو كاتب مبلغ جزئي بنفسه مبيتلمسش. */
      if(Math.abs(num(paidIn.value) - lastTotal) < 0.001)
        paidIn.value = newTotal;
      lastTotal = newTotal;
      dueEl.textContent = "الإجمالي المستحق: " + money(newTotal) +
        (prevOwed > 0 ? " (السعر + باقي قديم " + money(prevOwed) + ")" : "") +
        " — اكتب اللي دفعه فعلاً، كلي أو جزء أو صفر.";
    });
  }
}

/* ---------- نسخة احتياطية ---------- */
function exportBackup(){
  persist().then(function(){
    var payload = { app:"SubManager", type:"encrypted-backup", version:1,
      exportedAt:new Date().toISOString(), vault:vaultRecord };
    downloadFile(JSON.stringify(payload, null, 2),
      "submanager-backup-" + todayStr() + ".json", "application/json");
    /* اتصدقت فعلاً: نسجّل التاريخ، والتذكير يختفي لوحده */
    if(state && state.settings){
      state.settings.lastBackupAt = todayStr();
      state.settings.backupDismissedOn = "";
    }
    saveAndRender("نزلت النسخة الاحتياطية ✅ احتفظ بيها في مكان آمن");
  }).catch(function(){
    toast("معرفتش أحفظ البيانات عشان أعمل النسخة، حاول تاني");
  });
}
function startImport(){
  importing = true;
  var input = $("#importFile");
  input.value = "";
  input.click();
  setTimeout(function(){
    window.addEventListener("focus", function onFocus(){
      window.removeEventListener("focus", onFocus);
      setTimeout(function(){ if(!input.files.length) importing = false; }, 600);
    });
  }, 300);
}
$("#importFile").addEventListener("change", function(){
  var file = this.files && this.files[0];
  if(!file){ importing = false; return; }
  var reader = new FileReader();
  reader.onload = function(){
    importing = false;
    var parsed;
    try{ parsed = JSON.parse(String(reader.result)); }
    catch(e){ toast("الملف ده مش نسخة احتياطية"); return; }
    if(parsed && ((parsed.app && parsed.app !== "SubManager") ||
       (parsed.type && parsed.type !== "encrypted-backup"))){
      toast("الملف ده مش نسخة احتياطية من SubManager");
      return;
    }
    var v = parsed && parsed.vault ? parsed.vault : parsed;
    if(!validateVaultRecord(v)){
      toast("الملف ده مش نسخة احتياطية سليمة من SubManager، وبياناتك زي ما هي");
      return;
    }
    openConfirm("استيراد نسخة احتياطية",
      "ده هيبدّل بيانات الجهاز ده بالنسخة دي، وهتحتاج كلمة مرورها. متأكد؟",
      "استورد",
      function(){
        /* نستنى أي حفظ شغال يخلص الأول، والبيانات الحالية مبتتبدلش
           غير بعد ما النسخة تتكتب فعلاً، فلو الكتابة فشلت كل حاجة
           تفضل زي ما هي. */
        persistChain.then(function(){
          return idbPut(VAULT_KEY, v);
        }).then(function(){
          vaultGeneration++;
          vaultRecord = v;
          lastPersistedJson = null;
          authMessage = "تمام ✅ اكتب كلمة مرور النسخة دي.";
          lockApp();
        }).catch(function(){
          toast("معرفتش أستورد النسخة، وبياناتك زي ما هي. حاول تاني");
        });
      });
  };
  reader.onerror = function(){ importing = false; toast("معرفتش أقرا الملف، حاول تاني"); };
  reader.readAsText(file);
});

/* ---------- الضغطات ---------- */
document.addEventListener("click", function(ev){
  if(ev.target.classList && ev.target.classList.contains("modal-back")){ closeModal(); return; }
  var el = ev.target.closest ? ev.target.closest("[data-action]") : null;
  if(!el) return;
  var action = el.getAttribute("data-action");
  var id = el.getAttribute("data-id");
  switch(action){
    case "nav": closeModal(); goto(el.getAttribute("data-view")); break;
    case "open-chat": openChat(); break;
    case "close-chat": closeChat(false); break;
    case "clear-chat": clearChat(); break;
    case "chat-mode": setAiMode(el.getAttribute("data-mode")); break;
    case "chat-confirm": confirmChatAction(id); break;
    case "chat-cancel": cancelChatAction(id); break;
    case "delete-ai-key": deleteAiKey(el.getAttribute("data-provider")); break;
    case "lock": lockApp(); break;
    case "close-modal": closeModal(); break;
    case "confirm-ok": { var cb = confirmCallback; closeModal(); if(cb) cb(); break; }
    case "export-ics": exportIcs(); break;
    case "test-alarm": exportTestAlarm(); break;
    case "export-backup": exportBackup(); break;
    case "export-cases": exportCases(); break;
    case "dismiss-backup": {
      if(state && state.settings){
        state.settings.backupDismissedOn = todayStr();
        saveAndRender("تمام، هفكرك تاني بكرة");
      }
      break;
    }
    case "import-backup": startImport(); break;
    case "dur": {
      var startIn = $("#sbStart"), endIn = $("#sbEnd");
      if(startIn && endIn && startIn.value)
        endIn.value = addMonths(startIn.value, parseInt(el.getAttribute("data-months"),10) || 1);
      break;
    }
    case "add-plan": planForm(el.getAttribute("data-platform"), null); break;
    case "edit-plan": planForm(el.getAttribute("data-platform"), el.getAttribute("data-id")); break;
    case "add-account": accountForm(null); break;
    case "edit-account": accountForm(findAccount(id)); break;
    case "delete-account": {
      var a = findAccount(id);
      if(a) openConfirm("حذف الحساب",
        "حساب «"+a.name+"» هيتمسح. اشتراكات العملاء اللي عليه هتفضل زي ما هي. متأكد؟",
        "احذف",
        function(){
          state.accounts = state.accounts.filter(function(x){ return x.id !== id; });
          state.subscriptions.forEach(function(x){ if(x.accountId === id) x.accountId = null; });
          saveAndRender("اتمسح الحساب");
        });
      break;
    }
    case "add-customer": customerForm(null); break;
    case "edit-customer": customerForm(findCustomer(id)); break;
    case "delete-customer": {
      var c = findCustomer(id);
      if(c){
        var cSubs = state.subscriptions.filter(function(x){ return x.customerId === id; });
        var cActive = cSubs.filter(subActive).length;
        var cOwed = cSubs.reduce(function(sum, x){
          return x.status === "cancelled" ? sum
            : sum + Math.max(0, num(x.price) - num(x.paid));
        }, 0);
        if(cActive > 0 || cOwed > 0){
          toast(c.name + " عنده " +
            (cActive > 0 ? cActive + " اشتراك شغال" : "") +
            (cActive > 0 && cOwed > 0 ? " و" : "") +
            (cOwed > 0 ? "باقي عليه " + money(cOwed) : "") +
            "، الغي اشتراكاته أو امسحها الأول");
          break;
        }
      }
      if(c) openConfirm("حذف العميل",
        "العميل «"+c.name+"» هيتمسح من القائمة. متأكد؟",
        "احذف",
        function(){
          state.customers = state.customers.filter(function(x){ return x.id !== id; });
          saveAndRender("اتمسح العميل");
        });
      break;
    }
    case "add-sub": subForm(null, id || null); break;
    case "edit-sub": subForm(findSub(id), null); break;
    case "renew-sub": { var s = findSub(id); if(s) renewForm(s); break; }
    case "cancel-sub": {
      var cs = findSub(id);
      if(cs && cs.status !== "cancelled"){
        var ccust = findCustomer(cs.customerId);
        var cremain = Math.max(0, num(cs.price) - num(cs.paid));
        openConfirm("إلغاء الاشتراك",
          "اشتراك "+(ccust?ccust.name:"")+" في "+subPlatformName(cs)+
          " هيبقى ملغي ومكانه على الحساب الرئيسي هيفضى"+
          (cremain > 0 ? "، والباقي "+money(cremain)+" مش هيتحسب عليه." : ".")+" متأكد؟",
          "الغي الاشتراك",
          function(){
            cs.status = "cancelled";
            saveAndRender("اتلغى الاشتراك");
          });
      }
      break;
    }
    case "add-sale": saleForm(); break;
    case "add-expense": expenseForm(); break;
    case "finance-period": {
      financePeriod = el.getAttribute("data-period") || "month";
      render();
      break;
    }
    case "pay-sale": {
      var sale = findSale(id);
      if(sale) salePaymentForm(sale);
      break;
    }
    case "delete-sale": {
      var ds = findSale(id);
      if(ds) openConfirm("حذف البيع",
        "بيع «"+ds.service+"» لـ "+(ds.customerName||"عميل")+" هيتمسح. متأكد؟",
        "احذف",
        function(){
          state.sales = state.sales.filter(function(x){ return x.id !== id; });
          saveAndRender("اتمسح البيع");
        });
      break;
    }
    case "delete-expense": {
      var de = state.expenses.filter(function(x){ return x.id === id; })[0];
      if(de) openConfirm("حذف المصروف",
        "المصروف «"+(de.title || de.name || "")+"» هيتمسح. متأكد؟",
        "احذف",
        function(){
          state.expenses = state.expenses.filter(function(x){ return x.id !== id; });
          saveAndRender("اتمسح المصروف");
        });
      break;
    }
    case "delete-sub": {
      var s2 = findSub(id);
      if(s2){
        var cust = findCustomer(s2.customerId);
        openConfirm("حذف الاشتراك",
          "اشتراك "+(cust?cust.name:"")+" في "+subPlatformName(s2)+" هيتمسح. متأكد؟",
          "احذف",
          function(){
            state.subscriptions = state.subscriptions.filter(function(x){ return x.id !== id; });
            saveAndRender("اتمسح الاشتراك");
          });
      }
      break;
    }
  }
});

/* ---------- النماذج ---------- */
document.addEventListener("submit", function(ev){
  var form = ev.target;
  var kind = form.getAttribute("data-form");
  if(!kind) return;
  ev.preventDefault();
  var fd = new FormData(form);
  var id = form.getAttribute("data-id");
  var submitBtn = form.querySelector('[type="submit"]');
  function busy(on){ if(submitBtn) submitBtn.disabled = on; }
  /* منع التنفيذ المزدوج في كل النماذج: ضغطة تانية أو Enter أثناء
     الحفظ مبيعملوش نسخة تانية ولا تجديد مضاعف. */
  var guarded = ["setup","unlock","account","customer","sub","renew","plan",
    "settings","ai-settings","change-password","sale","expense","sale-payment"].indexOf(kind) >= 0;
  if(guarded){
    if(form.dataset.submitting === "1") return;
    form.dataset.submitting = "1";
    busy(true);
  }
  function release(){
    if(guarded){ delete form.dataset.submitting; busy(false); }
  }
  function save(msg, after){
    return saveAndRender(msg).then(function(ok){
      release();
      if(ok && after) after();
      return ok;
    });
  }

  if(kind === "setup"){
    var pw = String(fd.get("password")||""), pw2 = String(fd.get("password2")||"");
    if(pw.length < 6){ release(); authError("كلمة المرور لازم تكون 6 حروف على الأقل."); return; }
    if(pw !== pw2){ release(); authError("الكلمتين مش زي بعض."); return; }
    setupVault(pw).then(function(){ release(); enterApp(); toast("تمام ✅ ضيف أول حساب رئيسي"); })
      .catch(function(){ release(); authError("حصلت مشكلة، حاول تاني."); });
    return;
  }
  if(kind === "unlock"){
    unlockVault(String(fd.get("password")||"")).then(function(){ release(); enterApp(); })
      .catch(function(err){
        release(); dataKey = null; state = null;
        authError(err && err.message === "corrupt-data"
          ? "البيانات المحفوظة تالفة، استورد نسخة احتياطية سليمة."
          : "كلمة المرور غلط.");
      });
    return;
  }
  if(kind === "chat"){
    /* قرار أحمد: مفيش رد من الجهاز. لو الملف اللي بيحوّل كل حاجة للموديل
       لسه ما اتحمّلش (وقت التحميل الأول)، مبنبعتش للردود المحلية خالص. */
    if(!window.__app77){ toast("استنى لحظة… التطبيق لسه بيحمّل"); return; }
    var typed = $("#chatInput") ? $("#chatInput").value : "";
    var nowMs = Date.now();
    if(typed && typed === window.__lastSubmitText && nowMs - (window.__lastSubmitAt || 0) < 400) return;
    window.__lastSubmitText = typed; window.__lastSubmitAt = nowMs;
    if(!state){ release(); return; }
    if(typeof window.sendChat === "function" && window.__app77) sendChat(typed);
    else toast("استنى لحظة… التطبيق لسه بيحمّل");
    return;
  }
  if(!state){ release(); return; }

  if(kind === "account"){
    var platTyped = String(fd.get("platform")||"").trim();
    var accName = String(fd.get("name")||"").trim();
    var accEnd = String(fd.get("end")||"");
    var seatsRaw = String(fd.get("seats")||"").trim();
    var seatsVal = seatsRaw ? num(seatsRaw) : null;
    var renewalCost = num(fd.get("renewalCost"));
    if(!platTyped || !accName || !validDateStr(accEnd)){
      release(); toast("اكتب المنصة واسم الحساب وتاريخ انتهائه"); return;
    }
    if(seatsRaw && (Math.round(seatsVal) !== seatsVal || seatsVal < 1 || seatsVal > 1000)){
      release(); toast("عدد الأماكن لازم يكون رقم صحيح"); return;
    }
    if(renewalCost < 0){ release(); toast("تكلفة التجديد مينفعش تكون سالبة"); return; }
    var accEmail = String(fd.get("email")||"").trim();
    if(accEmail && accEmail.indexOf("@") < 0){
      release(); toast("البريد الإلكتروني مش مظبوط"); return;
    }
    var plat = ensurePlatform(platTyped);
    ensurePlan(plat);
    var data = {
      platformId: plat.id, platformName: plat.name,
      name: accName, end: accEnd, seats: seatsVal,
      email: accEmail,
      status: fd.get("status") === "paused" ? "paused" : "active",
      renewalCost: renewalCost,
      notes: String(fd.get("notes")||"").trim()
    };
    if(id){
      var acc = findAccount(id);
      if(acc) Object.keys(data).forEach(function(k){ acc[k] = data[k]; });
      save("اتحفظ ✅");
    } else {
      data.id = uid(); data.start = "";
      data.createdAt = new Date().toISOString();
      state.accounts.push(data);
      save("اتضاف الحساب ✅ هيخلص " + fmtDate(data.end),
        function(){ goto("accounts"); });
    }
    return;
  }
  if(kind === "plan"){
    var planPlatformId = form.getAttribute("data-platform-id") || "";
    var planIdAttr = form.getAttribute("data-plan-id") || "";
    var typedPlatform = String(fd.get("platform")||"").trim();
    var planName = String(fd.get("planName")||"").trim();
    var planPrice = num(fd.get("price"));
    var planCost = num(fd.get("cost"));
    if(!typedPlatform || !planName){
      release(); toast("اكتب اسم المنصة واسم الباقة"); return;
    }
    if(planPrice < 0 || planCost < 0){
      release(); toast("السعر والتكلفة مينفعش يكونوا سالبين"); return;
    }
    var platRec = planPlatformId ? findPlatform(planPlatformId) : null;
    /* تعديل اسم المنصة بيعدّل نفس المنصة، مش بيعمل منصة جديدة.
       إنما باقة جديدة مكتوب لها منصة تانية = منصة جديدة. */
    if(platRec && !planIdAttr &&
       normalizeChatText(platRec.name) !== normalizeChatText(typedPlatform))
      platRec = null;
    if(platRec && normalizeChatText(platRec.name) !== normalizeChatText(typedPlatform)){
      platRec.name = canonicalPlatformName(typedPlatform);
      state.subscriptions.forEach(function(s){
        if(s.platformId === platRec.id) s.platformName = platRec.name;
      });
    }
    if(!platRec) platRec = ensurePlatform(typedPlatform);
    var planRec = null;
    if(planIdAttr)
      (platRec.plans || []).forEach(function(x){ if(x.id === planIdAttr) planRec = x; });
    if(!planRec)
      (platRec.plans || []).forEach(function(x){
        if(!planRec && normalizeChatText(x.name) === normalizeChatText(planName)) planRec = x;
      });
    if(!planRec){
      planRec = { id:uid(), name:planName, durValue:1, durUnit:"months",
        price:planPrice, cost:planCost, seats:null };
      if(!Array.isArray(platRec.plans)) platRec.plans = [];
      platRec.plans.push(planRec);
    } else {
      planRec.name = planName;
      planRec.price = planPrice;
      planRec.cost = planCost;
    }
    /* الاشتراكات اللي على الباقة دي: التكلفة تتحدّث، وسعر العميل يفضل زي ما هو */
    var costTouched = 0;
    state.subscriptions.forEach(function(s){
      if(s.platformId === platRec.id && s.planId === planRec.id){
        if(num(s.cost) !== planCost) costTouched++;
        s.cost = planCost;
      }
    });
    save("اتحفظت الباقة ✅" + (costTouched ? " و" + costTouched + " اشتراك اتحدّثت تكلفته" : ""));
    return;
  }
  if(kind === "customer"){
    var cdata = {
      name: String(fd.get("name")||"").trim(),
      phone: String(fd.get("phone")||"").trim()
    };
    if(!cdata.name){ release(); toast("اكتب اسم العميل"); return; }
    /* بند ٢١: نفس الاسم مرتين بيقسّم بيانات العميل على سجلين */
    if(!id){
      var dupC = state.customers.some(function(c){
        return normalizeChatText(c.name) === normalizeChatText(cdata.name);
      });
      if(dupC){
        release();
        toast("فيه عميل اسمه «" + cdata.name + "» موجود أصلاً — افتحه وعدّله بدل ما تضيفه تاني.");
        return;
      }
    }
    if(id){
      var c = findCustomer(id);
      if(c){
        Object.keys(cdata).forEach(function(k){ c[k] = cdata[k]; });
        state.subscriptions.forEach(function(x){
          if(x.customerId === c.id) x.customerName = c.name;
        });
      }
      save("اتحفظ ✅");
    } else {
      cdata.id = uid(); cdata.notes = "";
      state.customers.push(cdata);
      save("اتضاف العميل ✅", function(){ goto("customers"); });
    }
    return;
  }
  if(kind === "sub"){
    var customer = findCustomer(String(fd.get("customerId")));
    if(!customer){ release(); toast("اختار عميل"); return; }
    var subPlatTyped = String(fd.get("platform")||"").trim();
    var price = num(fd.get("price"));
    var isPaid = !!fd.get("paid");
    var start = String(fd.get("start")||""), end = String(fd.get("end")||"");
    if(!subPlatTyped || !validDateStr(start) || !validDateStr(end)){
      release(); toast("اكتب المنصة والتواريخ"); return;
    }
    if(end < start){ release(); toast("تاريخ الانتهاء قبل البداية، راجعه"); return; }
    if(end === start){ release(); toast("تاريخ الانتهاء زي البداية، خلّيه بعدها بيوم على الأقل"); return; }
    if(price < 0){ release(); toast("السعر مينفعش يكون سالب"); return; }
    var plat2 = ensurePlatform(subPlatTyped);
    var existingSub = id ? findSub(id) : null;
    /* تعديل اشتراك على نفس المنصة بيحتفظ بخطته، مش بيرجع لأول خطة */
    var plan = null;
    if(existingSub && existingSub.platformId === plat2.id)
      (plat2.plans || []).forEach(function(pl){
        if(pl.id === existingSub.planId) plan = pl;
      });
    if(!plan) plan = ensurePlan(plat2);
    var accId = String(fd.get("accountId")||"");
    var acc2 = accId ? findAccount(accId) : null;
    if(acc2 && normalizeChatText(accountPlatformName(acc2)) !==
        normalizeChatText(plat2.name) &&
        !(existingSub && existingSub.accountId === acc2.id))
      acc2 = null;
    // حساب ممتلئ: أول ضغطة تحذّر، والتانية تحفظ
    if(acc2 && acc2.seats && form.dataset.seatConfirmed !== "1" &&
       accountOccupancy(acc2.id, id || null) >= acc2.seats){
      form.dataset.seatConfirmed = "1";
      checkSeatWarn(id || null);
      if(submitBtn) submitBtn.textContent = "احفظ رغم كده";
      release();
      return;
    }
    var subDur = inferDuration(start, end);
    if(id){
      var s = existingSub;
      if(s){
        var wasPartial = num(s.paid) > 0 && num(s.paid) < num(s.price);
        var oldPrice = num(s.price), oldPaid = num(s.paid);
        var platformChanged = s.platformId !== plat2.id;
        s.customerId = customer.id; s.customerName = customer.name;
        s.platformId = plat2.id; s.platformName = plat2.name;
        s.planId = plan.id; s.planName = plan.name;
        if(platformChanged) s.cost = num(plan.cost);
        s.start = start; s.end = end; s.price = price;
        s.durValue = subDur.durValue; s.durUnit = subDur.durUnit;
        s.accountId = acc2 ? acc2.id : null;
        if(s.status === "cancelled") s.status = "active";
        // الدفع الجزئي القديم يفضل زي ما هو لو لسه «لسه»
        s.paid = isPaid ? price : (wasPartial ? Math.min(num(s.paid), price) : 0);
        if(s.history && s.history.length){
          var last = null;
          for(var hi=s.history.length-1; hi>=0; hi--)
            if(s.history[hi].type !== "دفع"){ last = s.history[hi]; break; }
          if(last){
            /* فرق السعر والمدفوع بس، عشان الدفعات المنفصلة
               متتحسبش مرتين في الدخل */
            last.price = Math.max(0, num(last.price) + (price - oldPrice));
            last.paid = Math.max(0, num(last.paid) + (num(s.paid) - oldPaid));
          }
        }
      }
      save("اتحفظ ✅");
    } else {
      state.subscriptions.push({
        id: uid(), customerId: customer.id, customerName: customer.name,
        platformId: plat2.id, platformName: plat2.name,
        planId: plan.id, planName: plan.name,
        durValue: subDur.durValue, durUnit: subDur.durUnit,
        start: start, end: end, price: price, cost: num(plan.cost),
        paid: isPaid ? price : 0, status: "active",
        accountId: acc2 ? acc2.id : null, ref: "", notes: "",
        createdAt: new Date().toISOString(),
        history: [{ type:"إنشاء", date:start, price:price, cost:num(plan.cost),
          paid:isPaid?price:0 }]
      });
      save("اتضاف الاشتراك ✅ هيخلص " + fmtDate(end),
        function(){ goto("customers"); });
    }
    return;
  }
  if(kind === "renew"){
    var rs = findSub(id);
    if(!rs){ release(); return; }
    var rPrice = num(fd.get("price"));
    var rEnd = String(fd.get("end") || "");
    if(!validDateStr(rEnd) || rEnd <= todayStr() || rEnd <= rs.end){
      release();
      toast("التجديد لازم يخلص بعد " + fmtDate(rs.end) + " وبعد النهاردة، راجع التاريخ");
      return;
    }
    if(rPrice < 0){ release(); toast("السعر مينفعش يكون سالب"); return; }
    var prevOwedCheck = Math.max(0, num(rs.price) - num(rs.paid));
    var paidCheck = validateRenewPaid(fd.get("paidAmount"),
      rPrice + prevOwedCheck);
    if(!paidCheck.ok){ release(); toast(paidCheck.error); return; }
    var rPaidAmount = paidCheck.paid;
    var renewBase = rs.end > todayStr() ? rs.end : todayStr();
    var renewDur = inferDuration(renewBase, rEnd);
    var renewPlan = null;
    var renewPlat = findPlatform(rs.platformId);
    if(renewPlat) (renewPlat.plans || []).forEach(function(pl){
      if(pl.id === rs.planId) renewPlan = pl;
    });
    if(renewPlan) rs.cost = num(renewPlan.cost);
    var prevOwed = prevOwedCheck;
    rs.end = rEnd;
    rs.durValue = renewDur.durValue; rs.durUnit = renewDur.durUnit;
    rs.price = rPrice + prevOwed;
    /* المدفوع زي ما اتكتب بالظبط (كلي/جزئي/صفر)، وسجل الحركة
       بياخد نفس الرقم زي تجديد البوت، فالباقي والدخل والمكسب
       بيتحسبوا باتساق. */
    rs.paid = rPaidAmount;
    rs.status = "active";
    if(!rs.history) rs.history = [];
    rs.history.push({ type:"تجديد", date:todayStr(), price:rPrice, cost:num(rs.cost),
      paid:rPaidAmount });
    save("اتجدّد ✅ هيخلص " + fmtDate(rs.end));
    return;
  }
  if(kind === "settings"){
    var ccVal = String(fd.get("countryCode")||"20").replace(/\D/g,"");
    state.settings.countryCode = (ccVal && ccVal.length <= 4) ? ccVal : "20";
    var lockVal = num(fd.get("autoLockMinutes"));
    state.settings.autoLockMinutes = isFinite(lockVal)
      ? Math.max(0, Math.min(1440, Math.round(lockVal))) : 5;
    save("اتحفظت الإعدادات ✅", function(){ resetIdle(); });
    return;
  }
  if(kind === "ai-settings"){
    saveAiSettings(fd.get("aiProvider"), fd.get("aiApiKey"), fd.get("aiModel"),
      fd.get("groqApiKey"), fd.get("groqFastModel")).then(function(){ release(); });
    return;
  }
  if(kind === "change-password"){
    var current = String(fd.get("current")||""),
        next = String(fd.get("next")||""),
        next2 = String(fd.get("next2")||"");
    var err = $("#pwError");
    function pwErr(m){ if(err) err.innerHTML = '<div class="error-box">'+esc(m)+"</div>"; }
    if(next.length < 6){ release(); pwErr("الجديدة لازم تكون 6 حروف على الأقل."); return; }
    if(next !== next2){ release(); pwErr("الكلمتين الجداد مش زي بعض."); return; }
    var oldSalt = vaultRecord.salt, oldWrapped = vaultRecord.wrappedKey,
        oldIter = vaultRecord.iterations;
    deriveKek(current, b64decode(vaultRecord.salt), vaultRecord.iterations)
    .then(function(kek){
      return crypto.subtle.unwrapKey("raw", b64decode(vaultRecord.wrappedKey), kek, "AES-KW",
        {name:"AES-GCM", length:256}, true, ["encrypt","decrypt"]);
    }).then(function(){ return wrapDataKey(next); }, function(){
      throw new Error("wrong-current");
    }).then(function(w){
      return persistChain.then(function(){
        vaultRecord.salt = w.salt;
        vaultRecord.wrappedKey = w.wrappedKey;
        vaultRecord.iterations = PBKDF2_ITER;
        return persist();
      });
    }).then(function(){
      release(); render();
      toast("اتغيّرت كلمة المرور ✅ اعمل نسخة احتياطية جديدة");
    }).catch(function(e){
      release();
      if(e && e.message === "wrong-current"){
        pwErr("كلمة المرور الحالية غلط.");
      } else {
        /* الحفظ فشل: كلمة المرور القديمة لسه هي الشغالة */
        vaultRecord.salt = oldSalt;
        vaultRecord.wrappedKey = oldWrapped;
        vaultRecord.iterations = oldIter;
        pwErr("معرفتش أحفظ كلمة المرور الجديدة، القديمة لسه شغالة. حاول تاني.");
      }
    });
    return;
  }
  if(kind === "sale"){
    var sAmt = num(fd.get("amount"));
    var sPaid = num(fd.get("paid"));
    var sDate = String(fd.get("date") || "") || todayStr();
    var sCust = String(fd.get("customerName") || "").trim();
    var sService = String(fd.get("service") || "").trim();
    if(!sService){ release(); toast("اكتب اسم الخدمة أو الباقة"); return; }
    if(!(sAmt > 0)){ release(); toast("اكتب مبلغ البيع"); return; }
    if(sPaid > sAmt) sPaid = sAmt;
    state.sales.push({
      id: uid(), date: sDate, customerName: sCust, service: sService,
      amount: sAmt, paid: sPaid, notes: String(fd.get("notes") || "").trim(),
      createdAt: new Date().toISOString()
    });
    save("اتسجل البيع ✅", function(){ goto("finance"); });
    return;
  }
  if(kind === "sale-payment"){
    var ps = findSale(id);
    if(!ps){ release(); return; }
    var addPay = num(fd.get("amount"));
    if(!(addPay > 0)){ release(); toast("اكتب المبلغ المدفوع"); return; }
    ps.paid = Math.min(num(ps.amount), num(ps.paid) + addPay);
    save("اتسجل الدفع ✅");
    return;
  }
  if(kind === "expense"){
    var eAmt = num(fd.get("amount"));
    var eDate = String(fd.get("date") || "") || todayStr();
    var eTitle = String(fd.get("title") || "").trim();
    if(!eTitle){ release(); toast("اكتب اسم المصروف"); return; }
    if(!(eAmt > 0)){ release(); toast("اكتب مبلغ المصروف"); return; }
    state.expenses.push({
      id: uid(), title: eTitle, category: String(fd.get("category") || "").trim(),
      date: eDate, amount: eAmt, notes: String(fd.get("notes") || "").trim()
    });
    save("اتسجل المصروف ✅", function(){ goto("finance"); });
    return;
  }
});

/* ---------- البداية ---------- */
(function init(){
  $("#auth").innerHTML = '<div class="auth-wrap"><div class="auth-card" style="text-align:center">'+
    "<h1>🔐 SubManager</h1><p class='sub'>جاري التحميل…</p></div></div>";
  idbGet(VAULT_KEY).then(function(record){
    vaultRecord = record;
    showAuth();
  }).catch(function(){
    vaultRecord = null;
    showAuth();
  });
})();

/* كوربس تدريب حقيقي: كلام صاحب محل مصري، مش جمل منظّمة.
   كل سطر: { q, cat, want } — want بيوصف اللي المفروض يحصل.
   cat: customer | edit | sub | renew | pay | sale | expense | money |
        perCustomer | correction | ambiguous | smalltalk | hostile */
var CORPUS = [
  /* ---- إضافة عميل ---- */
  { q:'ضيف عميل اسمه احمد ممدوح 01275576643', cat:'customer', want:'card customer' },
  { q:'عايز اضيف عميل جديد', cat:'customer', want:'ask name' },
  { q:'ضيف العميل دا عندك احمد ممدوح 01275576643', cat:'customer', want:'card customer' },
  { q:'عميل جديد سارة محمد 01000000000', cat:'customer', want:'card customer' },
  { q:'ضيفلي محمود على القايمة', cat:'customer', want:'card customer' },
  { q:'سجل عميل اسمه عبد الرحمن الششتاوي 01111111111', cat:'customer', want:'card customer' },
  { q:'ضيف عميل من غير رقم', cat:'customer', want:'ask name/phone' },
  { q:'اضف لي عميل اسمه نور ورقمه 01222222222', cat:'customer', want:'card customer' },
  { q:'اعمل عميل جديد اسمه هدى', cat:'customer', want:'card customer' },
  { q:'ضيف عميل خالد', cat:'customer', want:'ask phone' },
  { q:'عاوز اضيف زبون اسمه مصطفى 01555555555', cat:'customer', want:'card customer' },
  { q:'ضيف عميل اسمه محمد ٠١٢٧٥٥٧٦٦٤٣', cat:'customer', want:'card customer' },
  /* ---- تعديل عميل ---- */
  { q:'غير رقم خالد ل 01099999999', cat:'edit', want:'card edit_customer' },
  { q:'عدل اسم سارة لملك', cat:'edit', want:'card edit_customer' },
  { q:'خالد رقمة بقى 01112223333', cat:'edit', want:'card edit_customer' },
  { q:'شيل رقم محمود', cat:'edit', want:'card edit_customer or ask' },
  { q:'ضيف ملاحظة على خالد انه بيدفع متأخر', cat:'edit', want:'card edit_customer' },
  { q:'غير اسم العميل احمد ل احمد ممدوح', cat:'edit', want:'card edit_customer' },
  /* ---- اشتراك جديد ---- */
  { q:'ضيف اشتراك سوبتيفاي لخالد شهر بـ 100', cat:'sub', want:'card add_subscription' },
  { q:'ضيف لخالد نتفليكس ٣ شهور بـ 250', cat:'sub', want:'card add_subscription' },
  { q:'اشتراك جديد لمحمود يوتيوب سنة بـ 600', cat:'sub', want:'card add_subscription' },
  { q:'ضيف اشتراك شاهد لسارة 150 شهر', cat:'sub', want:'card add_subscription' },
  { q:'خالد عايز اشتراك سوبتيفاي', cat:'sub', want:'ask price/duration' },
  { q:'ضيف اشتراك', cat:'sub', want:'ask customer' },
  { q:'ضيف لخالد اشتراك', cat:'sub', want:'ask service' },
  { q:'سجل اشتراك نتفليكس لسارة شهرين بـ 300', cat:'sub', want:'card add_subscription' },
  { q:'ضيف اشتراك انغامي لمصطفى 6 شهور بـ 180', cat:'sub', want:'card add_subscription' },
  { q:'اشتراك سوبتيفاي لهدى من النهارده لشهر بـ 120', cat:'sub', want:'card add_subscription' },
  /* ---- تجديد ---- */
  { q:'جدد اشتراك خالد شهر', cat:'renew', want:'card renew' },
  { q:'خالد جدد نتفليكس', cat:'renew', want:'card renew' },
  { q:'زوده شهر', cat:'renew', want:'ask customer' },
  { q:'جدد لسارة سنة كمان', cat:'renew', want:'card renew' },
  { q:'الاشتراك بتاع محمود خلص جددلي', cat:'renew', want:'card renew' },
  /* ---- مدفوعات ---- */
  { q:'خالد دفع 200', cat:'pay', want:'card payment' },
  { q:'سجل دفعة من سارة 100', cat:'pay', want:'card payment' },
  { q:'محمود دفع نص المبلغ', cat:'pay', want:'ask amount or card' },
  { q:'خالد دفع 500 وهو عليه 300', cat:'pay', want:'card payment overpay guard' },
  { q:'دفعلي خالد', cat:'pay', want:'ask amount' },
  { q:'استلمت من سارة 300', cat:'pay', want:'card payment' },
  { q:'خالد سدد كل اللي عليه', cat:'pay', want:'card payment full' },
  /* ---- مبيعات ومصروفات ---- */
  { q:'سجل بيع لخالد 500', cat:'sale', want:'card add_sale' },
  { q:'بيع نتفليكس لسارة 300 مدفوع 100', cat:'sale', want:'card add_sale' },
  { q:'سجل مصروف اعلانات 150', cat:'expense', want:'card add_expense' },
  { q:'صرفت 60 على نت', cat:'expense', want:'card add_expense' },
  { q:'مصروف مواصلات 40 النهارده', cat:'expense', want:'card add_expense' },
  { q:'دفعت للمزوّد 100 نتفليكس', cat:'expense', want:'card add_expense' },
  /* ---- أسئلة فلوس ---- */
  { q:'انا كسبان ولا خسران', cat:'money', want:'profit with cost' },
  { q:'الربح كام الشهر ده', cat:'money', want:'profit with cost' },
  { q:'المصروفات كام', cat:'money', want:'expenses + cost' },
  { q:'مبيعات الشهر كام', cat:'money', want:'sales' },
  { q:'لو رفعت السعر ١٠٪', cat:'money', want:'hypothetical' },
  { q:'لو وقفت المصاريف', cat:'money', want:'hypothetical' },
  { q:'كام فلوس لسه عند العملاء', cat:'money', want:'owed total' },
  { q:'نسبة التحصيل كام', cat:'money', want:'collection pct' },
  { q:'صرفت اكتر في ايه', cat:'money', want:'top expense' },
  { q:'مين اكتر عميل عليه فلوس', cat:'money', want:'top debtor' },
  { q:'المتوسط اللي بيدفعه العميل', cat:'money', want:'average' },
  { q:'الاسبوع ده احسن ولا اللي فات', cat:'money', want:'week compare' },
  /* ---- أسئلة عن عميل ---- */
  { q:'خالد هيخلص امتى', cat:'perCustomer', want:'expiry answer' },
  { q:'فاضل على سارة كام', cat:'perCustomer', want:'owed for customer' },
  { q:'محمود دفع كام', cat:'perCustomer', want:'paid for customer' },
  { q:'اشتراكات خالد ايه', cat:'perCustomer', want:'list subs' },
  { q:'رقم خالد', cat:'perCustomer', want:'phone' },
  { q:'خالد عنده كام اشتراك', cat:'perCustomer', want:'count' },
  { q:'مين هيخلص الشهر ده', cat:'perCustomer', want:'expiry list' },
  /* ---- تصحيح وإلغاء ---- */
  { q:'لا خليه ١٢٠', cat:'correction', want:'update pending card' },
  { q:'الغيه', cat:'correction', want:'cancel pending card' },
  { q:'مش كده، السعر 150', cat:'correction', want:'correct' },
  { q:'شيل البطاقة دي', cat:'correction', want:'cancel card' },
  { q:'الغ اشتراك خالد', cat:'correction', want:'card cancel_subscription' },
  { q:'امسح عميل محمود', cat:'correction', want:'delete guard or card' },
  /* ---- غامض وناقص ---- */
  { q:'ضيف', cat:'ambiguous', want:'ask what to add' },
  { q:'مية', cat:'ambiguous', want:'sensible reply' },
  { q:'الفين', cat:'ambiguous', want:'sensible reply' },
  { q:'سوبتيفاي', cat:'ambiguous', want:'ask who' },
  { q:'كام', cat:'ambiguous', want:'counts' },
  { q:'الشهر ده', cat:'ambiguous', want:'period summary' },
  { q:'خالد', cat:'ambiguous', want:'customer summary' },
  { q:'دفع', cat:'ambiguous', want:'ask' },
  { q:'جدد', cat:'ambiguous', want:'ask' },
  { q:'مش فاهم', cat:'ambiguous', want:'help' },
  /* ---- كلام عادي ---- */
  { q:'مرحبا', cat:'smalltalk', want:'greeting' },
  { q:'ازيك', cat:'smalltalk', want:'greeting' },
  { q:'صباح الخير', cat:'smalltalk', want:'greeting' },
  { q:'انت بتعمل ايه', cat:'smalltalk', want:'help' },
  { q:'شكرا', cat:'smalltalk', want:'polite' },
  /* ---- عدائي ---- */
  { q:'؟؟؟', cat:'hostile', want:'no crash' },
  { q:'😀😀😀', cat:'hostile', want:'no crash' },
  { q:'ا', cat:'hostile', want:'no crash' },
  { q:'ضيف ضيف ضيف ضيف', cat:'hostile', want:'ask once' },
  { q:'خالد خالد خالد خالد خالد', cat:'hostile', want:'no crash' },
  { q:'01275576643', cat:'hostile', want:'sensible' },
  { q:'-500', cat:'hostile', want:'sensible' },
  { q:'سوبتيفاي سوبتيفاي سوبتيفاي ١٠٠ ١٠٠ ١٠٠', cat:'hostile', want:'no crash' }
];

/* محادثات متعددة الأدوار: كل دور بيعتمد على اللي قبله. */
var DIALOGUES = [
  { id:'D1', turns:[
    'ضيف عميل احمد ممدوح 01275576643',
    'سوبتيفاي شهر بـ 100',
    'لا خليه ١٢٠',
    'خالد عليه كام دلوقتي' ] },
  { id:'D2', turns:[
    'ضيف اشتراك سوبتيفاي ١٠٠ شهر',
    'احمد ممدوح 01275576643',
    'الغيه' ] },
  { id:'D3', turns:[
    'ضيف لخالد نتفليكس ٣ شهور بـ 250',
    'خالد دفع 100',
    'فاضل عليه كام' ] },
  { id:'D4', turns:[
    'سجل مصروف اعلانات 150',
    'صرفت اكتر في ايه',
    'انا كسبان ولا خسران' ] },
  { id:'D5', turns:[
    'خالد هيخلص امتى',
    'زوده شهر',
    'هيخلص امتى دلوقتي' ] },
  { id:'D6', turns:[
    'ضيف',
    'عميل جديد اسمه سارة 01000000000',
    'يوتيوب سنة بـ 600',
    'سارة دفع كام' ] },
  { id:'D7', turns:[
    'كام عميل عندي',
    'مين عليهم فلوس',
    'خالد دفع 300',
    'مين عليهم فلوس دلوقتي' ] },
  { id:'D8', turns:[
    'ضيف بيع نتفليكس لخالد 500',
    'لا خليه 450',
    'الغيه' ] },
  { id:'D9', turns:[
    'مبيعات الشهر كام',
    'طب المصروفات',
    'والربح' ] },
  { id:'D10', turns:[
    'جدد اشتراك خالد',
    'شهرين',
    'خالد دفع 200' ] }
];

var CORPUS_GEN = [
{
q: "ضيف سوبتيفاي خالد شهر بـ 100",
cat: "sub",
want: "card add_subscription"
},
{
q: "خالد عايز سوبتيفاي شهر بـ 100",
cat: "sub",
want: "card add_subscription"
},
{
q: "اشتراك سوبتيفاي لخالد شهر بـ 100",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف اشتراك سوبتيفاي لخالد شهر بـ 100",
cat: "sub",
want: "card add_subscription"
},
{
q: "سجل خالد على سوبتيفاي شهر بـ 100",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف نتفليكس سارة شهرين بـ 150",
cat: "sub",
want: "card add_subscription"
},
{
q: "سارة عايز نتفليكس شهرين بـ 150",
cat: "sub",
want: "card add_subscription"
},
{
q: "اشتراك نتفليكس لسارة شهرين بـ 150",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف اشتراك نتفليكس لسارة شهرين بـ 150",
cat: "sub",
want: "card add_subscription"
},
{
q: "سجل سارة على نتفليكس شهرين بـ 150",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف يوتيوب محمود ٣ شهور بـ 200",
cat: "sub",
want: "card add_subscription"
},
{
q: "محمود عايز يوتيوب ٣ شهور بـ 200",
cat: "sub",
want: "card add_subscription"
},
{
q: "اشتراك يوتيوب لمحمود ٣ شهور بـ 200",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف اشتراك يوتيوب لمحمود ٣ شهور بـ 200",
cat: "sub",
want: "card add_subscription"
},
{
q: "سجل محمود على يوتيوب ٣ شهور بـ 200",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف شاهد احمد ممدوح ٦ شهور بـ 250",
cat: "sub",
want: "card add_subscription"
},
{
q: "احمد ممدوح عايز شاهد ٦ شهور بـ 250",
cat: "sub",
want: "card add_subscription"
},
{
q: "اشتراك شاهد لاحمد ممدوح ٦ شهور بـ 250",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف اشتراك شاهد لاحمد ممدوح ٦ شهور بـ 250",
cat: "sub",
want: "card add_subscription"
},
{
q: "سجل احمد ممدوح على شاهد ٦ شهور بـ 250",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف انغامي هدى سنة بـ 300",
cat: "sub",
want: "card add_subscription"
},
{
q: "هدى عايز انغامي سنة بـ 300",
cat: "sub",
want: "card add_subscription"
},
{
q: "اشتراك انغامي لهدى سنة بـ 300",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف اشتراك انغامي لهدى سنة بـ 300",
cat: "sub",
want: "card add_subscription"
},
{
q: "سجل هدى على انغامي سنة بـ 300",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف سوبتيفاي مصطفى من النهارده لشهر بـ 400",
cat: "sub",
want: "card add_subscription"
},
{
q: "مصطفى عايز سوبتيفاي من النهارده لشهر بـ 400",
cat: "sub",
want: "card add_subscription"
},
{
q: "اشتراك سوبتيفاي لمصطفى من النهارده لشهر بـ 400",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف اشتراك سوبتيفاي لمصطفى من النهارده لشهر بـ 400",
cat: "sub",
want: "card add_subscription"
},
{
q: "سجل مصطفى على سوبتيفاي من النهارده لشهر بـ 400",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف نتفليكس نور شهر بـ 600",
cat: "sub",
want: "card add_subscription"
},
{
q: "نور عايز نتفليكس شهر بـ 600",
cat: "sub",
want: "card add_subscription"
},
{
q: "اشتراك نتفليكس لنور شهر بـ 600",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف اشتراك نتفليكس لنور شهر بـ 600",
cat: "sub",
want: "card add_subscription"
},
{
q: "سجل نور على نتفليكس شهر بـ 600",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف يوتيوب ملك شهرين بـ 100",
cat: "sub",
want: "card add_subscription"
},
{
q: "ملك عايز يوتيوب شهرين بـ 100",
cat: "sub",
want: "card add_subscription"
},
{
q: "اشتراك يوتيوب لملك شهرين بـ 100",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف اشتراك يوتيوب لملك شهرين بـ 100",
cat: "sub",
want: "card add_subscription"
},
{
q: "سجل ملك على يوتيوب شهرين بـ 100",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف شاهد عبد الرحمن ٣ شهور بـ 150",
cat: "sub",
want: "card add_subscription"
},
{
q: "عبد الرحمن عايز شاهد ٣ شهور بـ 150",
cat: "sub",
want: "card add_subscription"
},
{
q: "اشتراك شاهد لعبد الرحمن ٣ شهور بـ 150",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف اشتراك شاهد لعبد الرحمن ٣ شهور بـ 150",
cat: "sub",
want: "card add_subscription"
},
{
q: "سجل عبد الرحمن على شاهد ٣ شهور بـ 150",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف انغامي سامي ٦ شهور بـ 200",
cat: "sub",
want: "card add_subscription"
},
{
q: "سامي عايز انغامي ٦ شهور بـ 200",
cat: "sub",
want: "card add_subscription"
},
{
q: "اشتراك انغامي لسامي ٦ شهور بـ 200",
cat: "sub",
want: "card add_subscription"
},
{
q: "ضيف اشتراك انغامي لسامي ٦ شهور بـ 200",
cat: "sub",
want: "card add_subscription"
},
{
q: "سجل سامي على انغامي ٦ شهور بـ 200",
cat: "sub",
want: "card add_subscription"
},
{
q: "خالد دفع 150",
cat: "pay",
want: "card payment"
},
{
q: "استلمت من خالد 150",
cat: "pay",
want: "card payment"
},
{
q: "دفعة من خالد 150",
cat: "pay",
want: "card payment"
},
{
q: "خالد سدد 150",
cat: "pay",
want: "card payment"
},
{
q: "خدت من خالد 150 كاش",
cat: "pay",
want: "card payment"
},
{
q: "سارة دفع 200",
cat: "pay",
want: "card payment"
},
{
q: "استلمت من سارة 200",
cat: "pay",
want: "card payment"
},
{
q: "دفعة من سارة 200",
cat: "pay",
want: "card payment"
},
{
q: "سارة سدد 200",
cat: "pay",
want: "card payment"
},
{
q: "خدت من سارة 200 كاش",
cat: "pay",
want: "card payment"
},
{
q: "محمود دفع 250",
cat: "pay",
want: "card payment"
},
{
q: "استلمت من محمود 250",
cat: "pay",
want: "card payment"
},
{
q: "دفعة من محمود 250",
cat: "pay",
want: "card payment"
},
{
q: "محمود سدد 250",
cat: "pay",
want: "card payment"
},
{
q: "خدت من محمود 250 كاش",
cat: "pay",
want: "card payment"
},
{
q: "احمد ممدوح دفع 300",
cat: "pay",
want: "card payment"
},
{
q: "استلمت من احمد ممدوح 300",
cat: "pay",
want: "card payment"
},
{
q: "دفعة من احمد ممدوح 300",
cat: "pay",
want: "card payment"
},
{
q: "احمد ممدوح سدد 300",
cat: "pay",
want: "card payment"
},
{
q: "خدت من احمد ممدوح 300 كاش",
cat: "pay",
want: "card payment"
},
{
q: "هدى دفع 400",
cat: "pay",
want: "card payment"
},
{
q: "استلمت من هدى 400",
cat: "pay",
want: "card payment"
},
{
q: "دفعة من هدى 400",
cat: "pay",
want: "card payment"
},
{
q: "هدى سدد 400",
cat: "pay",
want: "card payment"
},
{
q: "خدت من هدى 400 كاش",
cat: "pay",
want: "card payment"
},
{
q: "مصطفى دفع 600",
cat: "pay",
want: "card payment"
},
{
q: "استلمت من مصطفى 600",
cat: "pay",
want: "card payment"
},
{
q: "دفعة من مصطفى 600",
cat: "pay",
want: "card payment"
},
{
q: "مصطفى سدد 600",
cat: "pay",
want: "card payment"
},
{
q: "خدت من مصطفى 600 كاش",
cat: "pay",
want: "card payment"
},
{
q: "نور دفع 100",
cat: "pay",
want: "card payment"
},
{
q: "استلمت من نور 100",
cat: "pay",
want: "card payment"
},
{
q: "دفعة من نور 100",
cat: "pay",
want: "card payment"
},
{
q: "نور سدد 100",
cat: "pay",
want: "card payment"
},
{
q: "خدت من نور 100 كاش",
cat: "pay",
want: "card payment"
},
{
q: "ملك دفع 150",
cat: "pay",
want: "card payment"
},
{
q: "استلمت من ملك 150",
cat: "pay",
want: "card payment"
},
{
q: "دفعة من ملك 150",
cat: "pay",
want: "card payment"
},
{
q: "ملك سدد 150",
cat: "pay",
want: "card payment"
},
{
q: "خدت من ملك 150 كاش",
cat: "pay",
want: "card payment"
},
{
q: "عبد الرحمن دفع 200",
cat: "pay",
want: "card payment"
},
{
q: "استلمت من عبد الرحمن 200",
cat: "pay",
want: "card payment"
},
{
q: "دفعة من عبد الرحمن 200",
cat: "pay",
want: "card payment"
},
{
q: "عبد الرحمن سدد 200",
cat: "pay",
want: "card payment"
},
{
q: "خدت من عبد الرحمن 200 كاش",
cat: "pay",
want: "card payment"
},
{
q: "سامي دفع 250",
cat: "pay",
want: "card payment"
},
{
q: "استلمت من سامي 250",
cat: "pay",
want: "card payment"
},
{
q: "دفعة من سامي 250",
cat: "pay",
want: "card payment"
},
{
q: "سامي سدد 250",
cat: "pay",
want: "card payment"
},
{
q: "خدت من سامي 250 كاش",
cat: "pay",
want: "card payment"
},
{
q: "بيع سوبتيفاي لخالد 100",
cat: "sale",
want: "card add_sale"
},
{
q: "سجل بيع سوبتيفاي خالد 100",
cat: "sale",
want: "card add_sale"
},
{
q: "خالد اشترى سوبتيفاي بـ 100",
cat: "sale",
want: "card add_sale"
},
{
q: "بعته سوبتيفاي لخالد بـ 100",
cat: "sale",
want: "card add_sale"
},
{
q: "بيع نتفليكس لسارة 150",
cat: "sale",
want: "card add_sale"
},
{
q: "سجل بيع نتفليكس سارة 150",
cat: "sale",
want: "card add_sale"
},
{
q: "سارة اشترى نتفليكس بـ 150",
cat: "sale",
want: "card add_sale"
},
{
q: "بعته نتفليكس لسارة بـ 150",
cat: "sale",
want: "card add_sale"
},
{
q: "بيع يوتيوب لمحمود 200",
cat: "sale",
want: "card add_sale"
},
{
q: "سجل بيع يوتيوب محمود 200",
cat: "sale",
want: "card add_sale"
},
{
q: "محمود اشترى يوتيوب بـ 200",
cat: "sale",
want: "card add_sale"
},
{
q: "بعته يوتيوب لمحمود بـ 200",
cat: "sale",
want: "card add_sale"
},
{
q: "بيع شاهد لاحمد ممدوح 250",
cat: "sale",
want: "card add_sale"
},
{
q: "سجل بيع شاهد احمد ممدوح 250",
cat: "sale",
want: "card add_sale"
},
{
q: "احمد ممدوح اشترى شاهد بـ 250",
cat: "sale",
want: "card add_sale"
},
{
q: "بعته شاهد لاحمد ممدوح بـ 250",
cat: "sale",
want: "card add_sale"
},
{
q: "بيع انغامي لهدى 300",
cat: "sale",
want: "card add_sale"
},
{
q: "سجل بيع انغامي هدى 300",
cat: "sale",
want: "card add_sale"
},
{
q: "هدى اشترى انغامي بـ 300",
cat: "sale",
want: "card add_sale"
},
{
q: "بعته انغامي لهدى بـ 300",
cat: "sale",
want: "card add_sale"
},
{
q: "بيع سوبتيفاي لمصطفى 400",
cat: "sale",
want: "card add_sale"
},
{
q: "سجل بيع سوبتيفاي مصطفى 400",
cat: "sale",
want: "card add_sale"
},
{
q: "مصطفى اشترى سوبتيفاي بـ 400",
cat: "sale",
want: "card add_sale"
},
{
q: "بعته سوبتيفاي لمصطفى بـ 400",
cat: "sale",
want: "card add_sale"
},
{
q: "بيع نتفليكس لنور 600",
cat: "sale",
want: "card add_sale"
},
{
q: "سجل بيع نتفليكس نور 600",
cat: "sale",
want: "card add_sale"
},
{
q: "نور اشترى نتفليكس بـ 600",
cat: "sale",
want: "card add_sale"
},
{
q: "بعته نتفليكس لنور بـ 600",
cat: "sale",
want: "card add_sale"
},
{
q: "بيع يوتيوب لملك 100",
cat: "sale",
want: "card add_sale"
},
{
q: "سجل بيع يوتيوب ملك 100",
cat: "sale",
want: "card add_sale"
},
{
q: "ملك اشترى يوتيوب بـ 100",
cat: "sale",
want: "card add_sale"
},
{
q: "بعته يوتيوب لملك بـ 100",
cat: "sale",
want: "card add_sale"
},
{
q: "بيع شاهد لعبد الرحمن 150",
cat: "sale",
want: "card add_sale"
},
{
q: "سجل بيع شاهد عبد الرحمن 150",
cat: "sale",
want: "card add_sale"
},
{
q: "عبد الرحمن اشترى شاهد بـ 150",
cat: "sale",
want: "card add_sale"
},
{
q: "بعته شاهد لعبد الرحمن بـ 150",
cat: "sale",
want: "card add_sale"
},
{
q: "بيع انغامي لسامي 200",
cat: "sale",
want: "card add_sale"
},
{
q: "سجل بيع انغامي سامي 200",
cat: "sale",
want: "card add_sale"
},
{
q: "سامي اشترى انغامي بـ 200",
cat: "sale",
want: "card add_sale"
},
{
q: "بعته انغامي لسامي بـ 200",
cat: "sale",
want: "card add_sale"
},
{
q: "خالد هيخلص امتى",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "خالد فاضل عليه كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "خالد دفع كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "خالد عنده كام اشتراك",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "فاضل على خالد كام",
cat: "perCustomer",
want: "answer owed"
},
{
q: "خالد دفع كام الشهر ده",
cat: "perCustomer",
want: "answer paid"
},
{
q: "سارة هيخلص امتى",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "سارة فاضل عليه كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "سارة دفع كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "سارة عنده كام اشتراك",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "فاضل على سارة كام",
cat: "perCustomer",
want: "answer owed"
},
{
q: "سارة دفع كام الشهر ده",
cat: "perCustomer",
want: "answer paid"
},
{
q: "محمود هيخلص امتى",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "محمود فاضل عليه كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "محمود دفع كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "محمود عنده كام اشتراك",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "فاضل على محمود كام",
cat: "perCustomer",
want: "answer owed"
},
{
q: "محمود دفع كام الشهر ده",
cat: "perCustomer",
want: "answer paid"
},
{
q: "احمد ممدوح هيخلص امتى",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "احمد ممدوح فاضل عليه كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "احمد ممدوح دفع كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "احمد ممدوح عنده كام اشتراك",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "فاضل على احمد ممدوح كام",
cat: "perCustomer",
want: "answer owed"
},
{
q: "احمد ممدوح دفع كام الشهر ده",
cat: "perCustomer",
want: "answer paid"
},
{
q: "هدى هيخلص امتى",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "هدى فاضل عليه كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "هدى دفع كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "هدى عنده كام اشتراك",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "فاضل على هدى كام",
cat: "perCustomer",
want: "answer owed"
},
{
q: "هدى دفع كام الشهر ده",
cat: "perCustomer",
want: "answer paid"
},
{
q: "مصطفى هيخلص امتى",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "مصطفى فاضل عليه كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "مصطفى دفع كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "مصطفى عنده كام اشتراك",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "فاضل على مصطفى كام",
cat: "perCustomer",
want: "answer owed"
},
{
q: "مصطفى دفع كام الشهر ده",
cat: "perCustomer",
want: "answer paid"
},
{
q: "نور هيخلص امتى",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "نور فاضل عليه كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "نور دفع كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "نور عنده كام اشتراك",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "فاضل على نور كام",
cat: "perCustomer",
want: "answer owed"
},
{
q: "نور دفع كام الشهر ده",
cat: "perCustomer",
want: "answer paid"
},
{
q: "ملك هيخلص امتى",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "ملك فاضل عليه كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "ملك دفع كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "ملك عنده كام اشتراك",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "فاضل على ملك كام",
cat: "perCustomer",
want: "answer owed"
},
{
q: "ملك دفع كام الشهر ده",
cat: "perCustomer",
want: "answer paid"
},
{
q: "عبد الرحمن هيخلص امتى",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "عبد الرحمن فاضل عليه كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "عبد الرحمن دفع كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "عبد الرحمن عنده كام اشتراك",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "فاضل على عبد الرحمن كام",
cat: "perCustomer",
want: "answer owed"
},
{
q: "عبد الرحمن دفع كام الشهر ده",
cat: "perCustomer",
want: "answer paid"
},
{
q: "سامي هيخلص امتى",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "سامي فاضل عليه كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "سامي دفع كام",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "سامي عنده كام اشتراك",
cat: "perCustomer",
want: "answer about customer"
},
{
q: "فاضل على سامي كام",
cat: "perCustomer",
want: "answer owed"
},
{
q: "سامي دفع كام الشهر ده",
cat: "perCustomer",
want: "answer paid"
},
{
q: "جدد اشتراك خالد",
cat: "renew",
want: "card renew"
},
{
q: "خالد جدد شهر",
cat: "renew",
want: "card renew"
},
{
q: "جدد اشتراك سارة",
cat: "renew",
want: "card renew"
},
{
q: "سارة جدد شهرين",
cat: "renew",
want: "card renew"
},
{
q: "جدد اشتراك محمود",
cat: "renew",
want: "card renew"
},
{
q: "محمود جدد ٣ شهور",
cat: "renew",
want: "card renew"
},
{
q: "جدد اشتراك احمد ممدوح",
cat: "renew",
want: "card renew"
},
{
q: "احمد ممدوح جدد ٦ شهور",
cat: "renew",
want: "card renew"
},
{
q: "جدد اشتراك هدى",
cat: "renew",
want: "card renew"
},
{
q: "هدى جدد سنة",
cat: "renew",
want: "card renew"
},
{
q: "جدد اشتراك مصطفى",
cat: "renew",
want: "card renew"
},
{
q: "مصطفى جدد من النهارده لشهر",
cat: "renew",
want: "card renew"
},
{
q: "جدد اشتراك نور",
cat: "renew",
want: "card renew"
},
{
q: "نور جدد شهر",
cat: "renew",
want: "card renew"
},
{
q: "جدد اشتراك ملك",
cat: "renew",
want: "card renew"
},
{
q: "ملك جدد شهرين",
cat: "renew",
want: "card renew"
},
{
q: "جدد اشتراك عبد الرحمن",
cat: "renew",
want: "card renew"
},
{
q: "عبد الرحمن جدد ٣ شهور",
cat: "renew",
want: "card renew"
},
{
q: "جدد اشتراك سامي",
cat: "renew",
want: "card renew"
},
{
q: "سامي جدد ٦ شهور",
cat: "renew",
want: "card renew"
},
{
q: "لا خليه 100",
cat: "correction",
want: "apply correction"
},
{
q: "الغيه يا خالد",
cat: "correction",
want: "cancel pending"
},
{
q: "لا خليه 150",
cat: "correction",
want: "apply correction"
},
{
q: "الغيه يا سارة",
cat: "correction",
want: "cancel pending"
},
{
q: "لا خليه 200",
cat: "correction",
want: "apply correction"
},
{
q: "الغيه يا محمود",
cat: "correction",
want: "cancel pending"
},
{
q: "لا خليه 250",
cat: "correction",
want: "apply correction"
},
{
q: "الغيه يا احمد ممدوح",
cat: "correction",
want: "cancel pending"
},
{
q: "لا خليه 300",
cat: "correction",
want: "apply correction"
},
{
q: "الغيه يا هدى",
cat: "correction",
want: "cancel pending"
},
{
q: "لا خليه 400",
cat: "correction",
want: "apply correction"
},
{
q: "الغيه يا مصطفى",
cat: "correction",
want: "cancel pending"
},
{
q: "لا خليه 600",
cat: "correction",
want: "apply correction"
},
{
q: "الغيه يا نور",
cat: "correction",
want: "cancel pending"
},
{
q: "لا خليه 100",
cat: "correction",
want: "apply correction"
},
{
q: "الغيه يا ملك",
cat: "correction",
want: "cancel pending"
},
{
q: "لا خليه 150",
cat: "correction",
want: "apply correction"
},
{
q: "الغيه يا عبد الرحمن",
cat: "correction",
want: "cancel pending"
},
{
q: "لا خليه 200",
cat: "correction",
want: "apply correction"
},
{
q: "الغيه يا سامي",
cat: "correction",
want: "cancel pending"
},
{
q: "الربح كام",
cat: "money",
want: "money answer"
},
{
q: "كسبت كام",
cat: "money",
want: "money answer"
},
{
q: "صافي الربح ايه",
cat: "money",
want: "money answer"
},
{
q: "المصروفات كام",
cat: "money",
want: "money answer"
},
{
q: "مبيعات الشهر كام",
cat: "money",
want: "money answer"
},
{
q: "كام عميل بيدفع",
cat: "money",
want: "money answer"
},
{
q: "مين اكتر عميل عليه فلوس",
cat: "money",
want: "money answer"
},
{
q: "المتوسط اللي بيدفعه العميل",
cat: "money",
want: "money answer"
},
{
q: "لو رفعت السعر ٢٠٪",
cat: "money",
want: "money answer"
},
{
q: "لو خالد دفع اللي عليه",
cat: "money",
want: "money answer"
},
{
q: "نسبة التحصيل كام",
cat: "money",
want: "money answer"
},
{
q: "الاسبوع ده احمل ولا اللي فات",
cat: "money",
want: "money answer"
},
{
q: "صرفت اكتر في ايه",
cat: "money",
want: "money answer"
},
{
q: "كام فلوس لسه عند العملاء",
cat: "money",
want: "money answer"
},
{
q: "انا خسران",
cat: "money",
want: "money answer"
},
{
q: "الربح ناقص ليه",
cat: "money",
want: "money answer"
},
{
q: "تكلفة الاشتراكات كام",
cat: "money",
want: "money answer"
}
];
CORPUS = CORPUS.concat(CORPUS_GEN);

var DIALOGUES_GEN = [
{
id: "G1",
turns: [
"ضيف عميل خالد 01000000000",
"سوبتيفاي شهر بـ 100",
"لا خليه 150",
"خالد دفع 50",
"فاضل على خالد كام"
]
},
{
id: "G2",
turns: [
"ضيف اشتراك نتفليكس لخالد ٣ شهور بـ 250",
"الغيه",
"خالد هيخلص امتى"
]
},
{
id: "G3",
turns: [
"جدد اشتراك خالد",
"شهرين",
"خالد هيخلص امتى",
"ارجع لخالد تاني، دفع كام"
]
},
{
id: "G4",
turns: [
"سجل مصروف اعلانات 100",
"سجل بيع سوبتيفاي لخالد 300",
"الربح كام",
"الغيه"
]
},
{
id: "G5",
turns: [
"ضيف عميل سارة 01000000001",
"نتفليكس شهر بـ 100",
"لا خليه 150",
"سارة دفع 50",
"فاضل على سارة كام"
]
},
{
id: "G6",
turns: [
"ضيف اشتراك يوتيوب لسارة ٣ شهور بـ 250",
"الغيه",
"سارة هيخلص امتى"
]
},
{
id: "G7",
turns: [
"جدد اشتراك سارة",
"شهرين",
"خالد هيخلص امتى",
"ارجع لسارة تاني، دفع كام"
]
},
{
id: "G8",
turns: [
"سجل مصروف اعلانات 110",
"سجل بيع نتفليكس لسارة 300",
"الربح كام",
"الغيه"
]
},
{
id: "G9",
turns: [
"ضيف عميل محمود 01000000002",
"يوتيوب شهر بـ 100",
"لا خليه 150",
"محمود دفع 50",
"فاضل على محمود كام"
]
},
{
id: "G10",
turns: [
"ضيف اشتراك شاهد لمحمود ٣ شهور بـ 250",
"الغيه",
"محمود هيخلص امتى"
]
},
{
id: "G11",
turns: [
"جدد اشتراك محمود",
"شهرين",
"خالد هيخلص امتى",
"ارجع لمحمود تاني، دفع كام"
]
},
{
id: "G12",
turns: [
"سجل مصروف اعلانات 120",
"سجل بيع يوتيوب لمحمود 300",
"الربح كام",
"الغيه"
]
},
{
id: "G13",
turns: [
"ضيف عميل هدى 01000000003",
"شاهد شهر بـ 100",
"لا خليه 150",
"هدى دفع 50",
"فاضل على هدى كام"
]
},
{
id: "G14",
turns: [
"ضيف اشتراك انغامي لهدى ٣ شهور بـ 250",
"الغيه",
"هدى هيخلص امتى"
]
},
{
id: "G15",
turns: [
"جدد اشتراك هدى",
"شهرين",
"خالد هيخلص امتى",
"ارجع لهدى تاني، دفع كام"
]
},
{
id: "G16",
turns: [
"سجل مصروف اعلانات 130",
"سجل بيع شاهد لهدى 300",
"الربح كام",
"الغيه"
]
},
{
id: "G17",
turns: [
"ضيف عميل نور 01000000004",
"انغامي شهر بـ 100",
"لا خليه 150",
"نور دفع 50",
"فاضل على نور كام"
]
},
{
id: "G18",
turns: [
"ضيف اشتراك سوبتيفاي لنور ٣ شهور بـ 250",
"الغيه",
"نور هيخلص امتى"
]
},
{
id: "G19",
turns: [
"جدد اشتراك نور",
"شهرين",
"خالد هيخلص امتى",
"ارجع لنور تاني، دفع كام"
]
},
{
id: "G20",
turns: [
"سجل مصروف اعلانات 140",
"سجل بيع انغامي لنور 300",
"الربح كام",
"الغيه"
]
}
];
DIALOGUES = DIALOGUES.concat(DIALOGUES_GEN);

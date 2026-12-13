/* مدرّب المحادثات: بيدير التطبيق الحقيقي بحوارات كاملة (4-8 أدوار)
   زي اللي أحمد بيكتبه، ويحكم على كل دور زي ما شخص بيتوقع: بطاقة،
   سؤال، رقم مطابق للمخزّن، أو جملة مفهومة. أي دور يفشل بيتسجل بكلامه
   ورد البوت.
   الاستخدام: URL=https://... node dialtrain.js [ONLY=id,id] */
const puppeteer = require('/tmp/pptr/node_modules/puppeteer-core');
const fs = require('fs');
const OUT = process.env.OUT || '/tmp/dialtrain.json';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const DIALOGUES = [
  { id: 'T1', name: 'عميل جديد ثم اشتراكه', turns: [
    { q: 'أهلاً', exp: 'greeting' },
    { q: 'ضيف عميل اسمه عمر ورقمه 01234567890', exp: 'card:add_customer', act: 'confirm' },
    { q: 'عايز أشتركه نتفليكس شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'كام عميل عندي دلوقتي', exp: 'num:customers' },
    { q: 'وعمر اشترك في إيه', exp: 'text' }
  ] },
  { id: 'T2', name: 'دفعة على مديونية', turns: [
    { q: 'خالد عليه كام', exp: 'num:owedKhaled' },
    { q: 'خد منه ٢٠٠', exp: 'card', act: 'confirm' },
    { q: 'فاضل عليه كام بعد الدفعة', exp: 'num:owedKhaled2' },
    { q: 'وكام إجمالي اللي ليا عند الناس', exp: 'num:totalOwed' }
  ] },
  { id: 'T3', name: 'بطاقة تتلغى وبعدين يسأل ليه', turns: [
    { q: 'ضيف بيع شاهد ٣٠٠ لسارة', exp: 'card:add_sale', act: 'cancel' },
    { q: 'ليه مسجلتهاش', exp: 'text' },
    { q: 'طب سجلها دلوقتي', exp: 'card', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T4', name: 'عميل باسم دلع', turns: [
    { q: 'خالدو عليه كام', exp: 'num:owedKhaled' },
    { q: 'وطب محمود', exp: 'num:owedMahmoud' },
    { q: 'مين أكتر واحد عليه فلوس', exp: 'text' }
  ] },
  { id: 'T5', name: 'مقارنة شهر', turns: [
    { q: 'الوضع عامل ايه', exp: 'text' },
    { q: 'الشهر ده أحسن من اللي فات؟', exp: 'text' },
    { q: 'كام مكسبي الشهر ده', exp: 'num:profitMonth' },
    { q: 'وكام مصروفات', exp: 'num:expensesMonth' }
  ] },
  { id: 'T6', name: 'رسالة طويلة بعدها رد قصير', turns: [
    { q: 'خالد دفع ٤٠٠ امبارح وباقي عليه حاجة صح؟ وكمان عايز أعرف لو وقفت المصاريف هكسب كام وكام عميل عندي دلوقتي وكمان مين هيخلص قريب', exp: 'text' },
    { q: 'طب كمّل', exp: 'text' },
    { q: 'اه', exp: 'text' }
  ] },
  { id: 'T7', name: 'تجديد ثم سؤال عن التاريخ', turns: [
    { q: 'مين هيخلص خلال الأسبوع', exp: 'text' },
    { q: 'جدد لمحمود', exp: 'card', act: 'confirm' },
    { q: 'باقي على محمود كام', exp: 'num:owedMahmoud' },
    { q: 'وكام اشتراك شغال', exp: 'num:activeSubs' }
  ] },
  { id: 'T8', name: 'مصروف ثم سؤال عن الربح', turns: [
    { q: 'سجل مصروف إعلانات ١٥٠', exp: 'card:add_expense', act: 'confirm' },
    { q: 'كام مصروفاتي النهارده', exp: 'num:expensesToday' },
    { q: 'والربح', exp: 'num:profitToday' }
  ] },
  { id: 'T9', name: 'سؤال مبهم ثم توضيح', turns: [
    { q: 'ايه الأخبار', exp: 'text' },
    { q: 'قصدي الحسابات', exp: 'text' },
    { q: 'كام مبيعاتي الشهر ده', exp: 'num:salesMonth' }
  ] },
  { id: 'T10', name: 'تصحيح أمر', turns: [
    { q: 'سجل بيع لخالد شاهد ٥٠٠', exp: 'card:add_sale', act: 'cancel' },
    { q: 'لا خليها ٤٥٠', exp: 'card', act: 'confirm' },
    { q: 'كام باقي على خالد', exp: 'num:owedKhaled3' }
  ] },
  { id: 'T11', name: 'سؤال عن خدمة', turns: [
    { q: 'أكتر خدمة بتبيعها ايه', exp: 'text' },
    { q: 'وكام سعر اشتراك نتفليكس', exp: 'text' },
    { q: 'طب ضيف اشتراك سارة على نتفليكس', exp: 'ask' },
    { q: 'خلاص بلاش', exp: 'text' }
  ] },
  { id: 'T12', name: 'تغيير الموضوع والرجوع', turns: [
    { q: 'عايز أعرف مين مدفعش', exp: 'text' },
    { q: 'تمام، نغير الموضوع: اكتبلي رسالة واتساب لخالد', exp: 'text' },
    { q: 'نرجع للحسابات: كام ليا عند العملاء', exp: 'num:totalOwed' }
  ] },
  { id: 'T13', name: 'حسابات رئيسية', turns: [
    { q: 'عندي كام حساب رئيسي', exp: 'num:accounts' },
    { q: 'فيه مكان فاضي؟', exp: 'text' },
    { q: 'وكام منصة شغال عليها', exp: 'text' }
  ] },
  { id: 'T14', name: 'دفعة على عميل مالوش اشتراك', turns: [
    { q: 'خد من محمود ١٠٠', exp: 'card', act: 'cancel' },
    { q: 'لا سيبها', exp: 'text' },
    { q: 'محمود عليه كام', exp: 'num:owedMahmoud' }
  ] },
  { id: 'T15', name: 'أرقام متتالية', turns: [
    { q: 'كام مكسبي النهارده', exp: 'num:profitToday' },
    { q: 'والشهر', exp: 'num:profitMonth' },
    { q: 'والشهر اللي فات', exp: 'text' },
    { q: 'كام عميل واشتراك عندي', exp: 'text' }
  ] },
  { id: 'T17', name: 'سلسلة ضماير', turns: [
    { q: 'خالد عليه كام', exp: 'num:owedKhaled' },
    { q: 'خد منه ٢٠٠', exp: 'card', act: 'confirm' },
    { q: 'وكام فاضل عليه', exp: 'num:owedKhaled2' },
    { q: 'هو دافع كام أصلاً', exp: 'text' }
  ] },
  { id: 'T18', name: 'تصحيحين ورا بعض', turns: [
    { q: 'سجل بيع لسارة نتفليكس ٥٠٠', exp: 'card', act: 'cancel' },
    { q: 'لا خليها ٤٥٠', exp: 'card', act: 'cancel' },
    { q: 'لا خليها ٣٠٠', exp: 'card', act: 'confirm' },
    { q: 'باقي على سارة كام', exp: 'text' }
  ] },
  { id: 'T19', name: 'سؤال في نص الأمر', turns: [
    { q: 'ضيف عميل اسمه طارق ورقمه 01012345678', exp: 'card', act: 'cancel' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام ضيفه بقى', exp: 'text' },
    { q: 'وكام عميل دلوقتي', exp: 'num:customers' }
  ] },
  { id: 'T20', name: 'كلام متضارب', turns: [
    { q: 'خالد دفع ٤٠٠ وهو أصلاً دافع ٤٠٠', exp: 'card', act: 'cancel' },
    { q: 'يعني عليه كام', exp: 'num:owedKhaled' }
  ] },
  { id: 'T21', name: 'إلغاء وبعدين ليه', turns: [
    { q: 'جدد لمحمود', exp: 'card', act: 'cancel' },
    { q: 'ليه', exp: 'text' },
    { q: 'طب رجّعها', exp: 'card', act: 'cancel' },
    { q: 'خلاص سيبها', exp: 'text' }
  ] },
  { id: 'T22', name: 'أرقام بالكلام', turns: [
    { q: 'سجل بيع لخالد شاهد خمسماية', exp: 'card', act: 'cancel' },
    { q: 'وكام مبيعات النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T23', name: 'طلب على حاجة مش موجودة', turns: [
    { q: 'عدل اشتراك فاطمة', exp: 'text' },
    { q: 'امسح خالد', exp: 'card', act: 'cancel' },
    { q: 'كام عميل عندي', exp: 'num:customers' }
  ] },
  { id: 'T24', name: 'كلام مبهم متكرر', turns: [
    { q: 'الوضع عامل ايه', exp: 'text' },
    { q: 'يعني ايه', exp: 'text' },
    { q: 'الأرقام', exp: 'text' }
  ] },
  { id: 'T25', name: 'رسالة طويلة بعدها كلمة', turns: [
    { q: 'انا محتاج اعرف كل حاجة عن الشغل النهارده يعني المبيعات والمصاريف والربح وكمان مين لسه مدفعش ومين هيخلص قريب وعايز اعرف كام عميل عندي بالظبط', exp: 'text' },
    { q: 'طيب', exp: 'text' },
    { q: 'والربح', exp: 'num:profitToday' }
  ] },
  { id: 'T26', name: 'نية واحدة في رسالة طويلة', turns: [
    { q: 'ضيف عميل اسمه هدى ورقمها 01011112222 واشتراكها شاهد ٣ شهور ٤٥٠ دفع ٢٠٠', exp: 'card', act: 'confirm' },
    { q: 'كام عميل عندي', exp: 'num:customers' }
  ] },
  { id: 'T27', name: 'دفعة من حد مش موجود', turns: [
    { q: 'خد من فاطمة ١٠٠', exp: 'text' },
    { q: 'لا خلاص', exp: 'text' }
  ] },
  { id: 'T28', name: 'سؤال بعد بطاقة منفذة', turns: [
    { q: 'سجل مصروف نت ٥٠', exp: 'card:add_expense', act: 'confirm' },
    { q: 'كام مصروفاتي النهارده', exp: 'num:expensesToday' },
    { q: 'وايه أكتر حاجة صرفت فيها', exp: 'text' }
  ] },
  { id: 'T29', name: 'دفعة ملغية وبعدين تاني', turns: [
    { q: 'خالد دفع ٣٠٠', exp: 'card', act: 'cancel' },
    { q: 'وكمان كام عميل عندي', exp: 'num:customers' },
    { q: 'وباقي عليه كام', exp: 'num:owedKhaled' },
    { q: 'تمام سجّل الدفعة', exp: 'card', act: 'confirm' }
  ] },
  { id: 'T30', name: 'اسم دلع مش موجود', turns: [
    { q: 'أبو حمزة عليه كام', exp: 'text' },
    { q: 'قصدي خالد', exp: 'num:owedKhaled' }
  ] },
  { id: 'T31', name: 'يغيّر رأيه مرتين', turns: [
    { q: 'سجل بيع لسارة شاهد ٤٠٠', exp: 'card', act: 'cancel' },
    { q: 'لا خليها ٣٥٠', exp: 'card', act: 'cancel' },
    { q: 'خلاص سيبها', exp: 'text' },
    { q: 'باقي على سارة كام', exp: 'text' }
  ] },
  { id: 'T32', name: 'تصحيح وسؤال في رسالة', turns: [
    { q: 'سجل بيع لسارة شاهد ٤٠٠', exp: 'card', act: 'cancel' },
    { q: 'لا خليها ٣٥٠', exp: 'card', act: 'confirm' },
    { q: 'وكام إجمالي المبيعات', exp: 'num:salesMonth' }
  ] },
  { id: 'T33', name: 'رجوع لموضوع قديم', turns: [
    { q: 'خالد عليه كام', exp: 'num:owedKhaled' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'نرجع لخالد: دفع كام', exp: 'text' }
  ] },
  { id: 'T34', name: 'تلات نوايا في جملة', turns: [
    { q: 'سجل مصروف نت ٦٠ وقولي كام مكسبي النهارده', exp: 'text' },
    { q: 'وكام مصروفاتي بعد اللي سجلته', exp: 'num:expensesToday' }
  ] },
  { id: 'T35', name: 'حذف عميل وبعدين عدد', turns: [
    { q: 'امسح خالد', exp: 'card', act: 'cancel' },
    { q: 'كام عميل عندي', exp: 'num:customers' }
  ] },
  { id: 'T36', name: 'كلام كتير وآخره سؤال', turns: [
    { q: 'بص يا سيدي أنا النهارده صرفت كتير وحاسس إني مش عارف أوصل لحاجة ومش فاضي أقعد أحسب، المهم قولي كام مكسبي النهارده', exp: 'num:profitToday' }
  ] },
  { id: 'T37', name: 'اسم دلع بيتعلمه', turns: [
    { q: 'أبو حمزة عليه كام', exp: 'text' },
    { q: 'قصدي خالد، وخلي بالك أبو حمزة = خالد', exp: 'text' },
    { q: 'طيب أبو حمزة عليه كام', exp: 'num:owedKhaled' }
  ] },
  { id: 'T38', name: 'تلات نوايا في رسالة', turns: [
    { q: 'سجل مصروف نت ٦٠ وضيف بيع لخالد شاهد ٥٠٠ وقولي كام مكسبي النهارده', exp: 'text' },
    { q: 'طب نفّذ اللي قلت عليه', exp: 'text' }
  ] },
  { id: 'T39', name: 'دفعة متكررة', turns: [
    { q: 'خالد دفع ٤٠٠', exp: 'card', act: 'cancel' },
    { q: 'خالد دفع ٤٠٠ تاني', exp: 'card', act: 'cancel' },
    { q: 'كام باقي على خالد دلوقتي', exp: 'num:owedKhaled' }
  ] },
  { id: 'T40', name: 'سؤال وبطاقة معلّقة', turns: [
    { q: 'ضيف بيع شاهد ٣٠٠ لسارة', exp: 'card' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'وكام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T41', name: 'تاريخ في الأمر', turns: [
    { q: 'سجل بيع لخالد شاهد ٤٠٠ الشهر اللي فات', exp: 'card', act: 'confirm' },
    { q: 'كام مبيعات الشهر اللي فات', exp: 'num:salesLast' }
  ] },
  { id: 'T42', name: 'سؤال افتراضي', turns: [
    { q: 'مين مدفعش ولو دفع كله هيبقى معايا كام', exp: 'text' },
    { q: 'يعني عليه كام', exp: 'text' }
  ] },
  { id: 'T43', name: 'مصروف بكلام عادي', turns: [
    { q: 'النهارده صرفت ١٠٠ على نت', exp: 'card', act: 'confirm' },
    { q: 'كام مصروفاتي النهارده', exp: 'num:expensesToday' }
  ] },
  { id: 'T44', name: 'باقي أيام', turns: [
    { q: 'باقي كام يوم لاشتراك محمود', exp: 'num:daysLeftMahmoud' },
    { q: 'وكام اشتراك شغال', exp: 'num:activeSubs' }
  ] },
  { id: 'T45', name: 'اسم دلع جوه أمر', turns: [
    { q: 'خلي بالك أبو حمزة = خالد', exp: 'text' },
    { q: 'سجل بيع لأبو حمزة شاهد ٥٠٠', exp: 'card', act: 'cancel' },
    { q: 'وكام باقي على خالد', exp: 'num:owedKhaled' }
  ] },
  { id: 'T46', name: 'دفعة بعد إلغاء الاشتراك', turns: [
    { q: 'الغي اشتراك محمود', exp: 'card', act: 'confirm' },
    { q: 'خد من محمود ١٠٠', exp: 'ask' },
    { q: 'محمود عليه كام', exp: 'num:owedMahmoud' }
  ] },
  { id: 'T47', name: 'عميلين في جملة', turns: [
    { q: 'خالد دفع ٢٠٠ ومحمود دفع ١٠٠', exp: 'card', act: 'cancel' },
    { q: 'كام إجمالي المبيعات', exp: 'num:salesMonth' }
  ] },
  { id: 'T48', name: 'تصحيح الفترة', turns: [
    { q: 'كام مبيعات الشهر اللي فات', exp: 'num:salesLast' },
    { q: 'لا أقصد الشهر ده', exp: 'num:salesMonth' }
  ] },
  { id: 'T49', name: 'بطاقة معلّقة وسؤال عن حد تاني', turns: [
    { q: 'ضيف بيع شاهد ٣٠٠ لسارة', exp: 'card' },
    { q: 'خالد عليه كام', exp: 'num:owedKhaled' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T50', name: 'امسح آخر بيع', turns: [
    { q: 'امسح آخر بيع', exp: 'card', act: 'cancel' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T51', name: 'إنهاء الكلام', turns: [
    { q: 'شكراً', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T52', name: 'تلات عملاء في سؤال', turns: [
    { q: 'خالد وسارة ومحمود عليهم كام', exp: 'text' },
    { q: 'وكام الإجمالي', exp: 'num:totalOwed' }
  ] },
  { id: 'T53', name: 'علّم اسم وبعده أمر وتصحيح', turns: [
    { q: 'خلي بالك أبو حمزة = خالد', exp: 'text' },
    { q: 'سجل بيع لأبو حمزة شاهد ٥٠٠', exp: 'card', act: 'cancel' },
    { q: 'لا خليها ٤٥٠', exp: 'card', act: 'confirm' },
    { q: 'كام باقي على خالد', exp: 'text' }
  ] },
  { id: 'T54', name: 'دفعة جوه جملة طويلة', turns: [
    { q: 'خالد دفع ٢٠٠ امبارح على نتفليكس والباقي عليه ٤٠٠ صح؟', exp: 'card', act: 'cancel' },
    { q: 'كام باقي على خالد دلوقتي', exp: 'num:owedKhaled' }
  ] },
  { id: 'T55', name: 'إلغاء اشتراك عليه فلوس', turns: [
    { q: 'الغي اشتراك محمود', exp: 'card', act: 'cancel' },
    { q: 'لو لغيت الاشتراك هيبقى عليه كام', exp: 'text' }
  ] },
  { id: 'T56', name: 'سؤال مبهم جداً', turns: [
    { q: 'النهارده كام؟', exp: 'text' },
    { q: 'يعني كام مبيعات', exp: 'num:salesToday' }
  ] },
  { id: 'T57', name: 'حذف مصروف', turns: [
    { q: 'امسح مصروف إعلانات', exp: 'card', act: 'cancel' },
    { q: 'كام مصروفاتي النهارده', exp: 'num:expensesToday' }
  ] },
  { id: 'T58', name: 'سؤال لو عن السعر', turns: [
    { q: 'لو زودت سعر نتفليكس ١٠٠ جنيه هكسب كام', exp: 'text' },
    { q: 'وكام مكسبي دلوقتي', exp: 'num:profitMonth' }
  ] },
  { id: 'T59', name: 'باقي الشهر', turns: [
    { q: 'باقي كام يوم على نهاية الشهر', exp: 'text' },
    { q: 'وكام اشتراك شغال', exp: 'num:activeSubs' }
  ] },
  { id: 'T60', name: 'تصحيح بعد سؤال مش أمر', turns: [
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'وكام اشتراك', exp: 'num:activeSubs' },
    { q: 'وكام مصروفات النهارده', exp: 'num:expensesToday' }
  ] },
  { id: 'T61', name: 'حذف ودفعة في جملة', turns: [
    { q: 'امسح مصروف إعلانات وخد من خالد ١٠٠', exp: 'card', act: 'cancel' },
    { q: 'كام مصروفاتي النهارده', exp: 'num:expensesToday' }
  ] },
  { id: 'T62', name: 'اسم في دورين', turns: [
    { q: 'خالد دفع لخالد ١٠٠', exp: 'card', act: 'cancel' },
    { q: 'كام باقي على خالد', exp: 'num:owedKhaled' }
  ] },
  { id: 'T63', name: 'بطاقة معلّقة وبعدها تنفيذ', turns: [
    { q: 'ضيف بيع شاهد ٤٠٠ لسارة', exp: 'card' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام نفّذ البطاقة', exp: 'text' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T64', name: 'يغيّر نيته في نص الجملة', turns: [
    { q: 'عايز أسجل بيع... لا خلاص مصروف نت ٦٠', exp: 'card', act: 'cancel' },
    { q: 'كام مصروفاتي النهارده', exp: 'num:expensesToday' }
  ] },
  { id: 'T65', name: 'مقارنة شهرين', turns: [
    { q: 'قارن الشهر ده باللي فات', exp: 'text' },
    { q: 'وكام مكسبي الشهر ده', exp: 'num:profitMonth' }
  ] },
  { id: 'T66', name: 'أحسن عميل', turns: [
    { q: 'مين أحسن عميل عندي', exp: 'text' },
    { q: 'وكام دفع', exp: 'text' }
  ] },
  { id: 'T67', name: 'مين عليه فلوس', turns: [
    { q: 'باقي على مين فلوس', exp: 'text' },
    { q: 'وكام الإجمالي', exp: 'num:totalOwed' }
  ] },
  { id: 'T68', name: 'متوسط الاشتراك', turns: [
    { q: 'احسبلي متوسط الاشتراك', exp: 'text' },
    { q: 'وكام اشتراك شغال', exp: 'num:activeSubs' }
  ] },
  { id: 'T69', name: 'غموض ثم رقم بس', turns: [
    { q: 'ضيف بيع لخالد', exp: 'ask' },
    { q: 'شاهد', exp: 'ask' },
    { q: '٤٠٠', exp: 'card', act: 'cancel' },
    { q: 'كام باقي على خالد', exp: 'num:owedKhaled' }
  ] },
  { id: 'T70', name: 'امبارح في أمر', turns: [
    { q: 'سجل بيع لسارة شاهد ٣٠٠ امبارح', exp: 'card', act: 'cancel' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T71', name: 'نفس السؤال مرتين', turns: [
    { q: 'كام مبيعاتي الشهر ده', exp: 'num:salesMonth' },
    { q: 'وكام مبيعاتي الشهر ده', exp: 'num:salesMonth' },
    { q: 'تأكدلي كام مبيعات الشهر', exp: 'num:salesMonth' }
  ] },
  { id: 'T72', name: 'سؤال بعد سؤال عن نفس العميل', turns: [
    { q: 'محمود عليه كام', exp: 'num:owedMahmoud' },
    { q: 'وكام باقي', exp: 'num:owedMahmoud' },
    { q: 'وده كله من إيه', exp: 'text' }
  ] },
  { id: 'T73', name: 'أمر بصيغة سؤال', turns: [
    { q: 'ممكن تسجل بيع لخالد شاهد ٦٠٠؟', exp: 'card', act: 'cancel' },
    { q: 'وكام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T74', name: 'أرقام كبيرة', turns: [
    { q: 'سجل بيع لخالد شاهد ١٥٠٠', exp: 'card', act: 'cancel' },
    { q: 'وكام إجمالي المبيعات', exp: 'num:salesMonth' }
  ] },
  { id: 'T75', name: 'بكرة', turns: [
    { q: 'مين هيخلص بكرة', exp: 'text' },
    { q: 'وكام اشتراك شغال', exp: 'num:activeSubs' }
  ] },
  { id: 'T76', name: 'طلب مرفوض', turns: [
    { q: 'سجل مصروف من غير مبلغ', exp: 'ask' },
    { q: 'بلاش', exp: 'text' },
    { q: 'كام مصروفاتي النهارده', exp: 'num:expensesToday' }
  ] },
  { id: 'T77', name: 'مصروف ناقص بيكمّل', turns: [
    { q: 'سجل مصروف إعلانات', exp: 'ask' },
    { q: '٦٠', exp: 'card:add_expense', act: 'confirm' },
    { q: 'كام مصروفاتي النهارده', exp: 'num:expensesToday' }
  ] },
  { id: 'T78', name: 'بيع ناقص ومسح في النص', turns: [
    { q: 'ضيف بيع لسارة', exp: 'ask' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'نتفليكس ٣٠٠', exp: 'ask' }
  ] },
  { id: 'T79', name: 'كلام عادي: إزيك', turns: [
    { q: 'ازيك', exp: 'greeting' },
    { q: 'عامل ايه النهارده', exp: 'greeting' },
    { q: 'تمام شكراً', exp: 'text' }
  ] },
  { id: 'T80', name: 'كلام عادي: بتعمل ايه', turns: [
    { q: 'انت بتعمل ايه', exp: 'text' },
    { q: 'يعني تقدر تسجل بيع؟', exp: 'text' },
    { q: 'طب سجل بيع لخالد شاهد ٥٠٠', exp: 'card', act: 'cancel' }
  ] },
  { id: 'T81', name: 'كلام عادي: صباح الخير', turns: [
    { q: 'صباح الخير', exp: 'greeting' },
    { q: 'قولي حاجة حلوة', exp: 'text' }
  ] },
  { id: 'T82', name: 'مستخدم تايه', turns: [
    { q: 'مش فاهم حاجة', exp: 'text' },
    { q: 'عايز أسجل بيع', exp: 'ask' },
    { q: 'خلاص مش مهم', exp: 'text' }
  ] },
  { id: 'T83', name: 'شكر', turns: [
    { q: 'شكراً يا باشا', exp: 'text' },
    { q: 'تسلم', exp: 'text' }
  ] },
  { id: 'T84', name: 'كلام عادي: زهقان', turns: [
    { q: 'انا زهقان', exp: 'text' },
    { q: 'طب قولي كام عميل عندي', exp: 'num:customers' }
  ] },
  { id: 'T85', name: 'بيسأل عن نفسه', turns: [
    { q: 'هو انت بتحفظ كلامي؟', exp: 'text' },
    { q: 'طيب عايز أعرف بتعمل ايه بالظبط', exp: 'text' }
  ] },
  { id: 'T86', name: 'سلام', turns: [
    { q: 'السلام عليكم', exp: 'greeting' },
    { q: 'وعليكم السلام', exp: 'text' }
  ] },
  { id: 'T87', name: 'معلش سؤال', turns: [
    { q: 'معلش سؤال', exp: 'text' },
    { q: 'لو سمحت عايز أسجل مصروف', exp: 'ask' }
  ] },
  { id: 'T88', name: 'بيشتكي من الكلام', turns: [
    { q: 'الكلام معاك صعب', exp: 'text' },
    { q: 'طب بالراحة: عايز أسجل بيع لخالد', exp: 'ask' }
  ] },
  { id: 'T89', name: 'طلب بره الشغل', turns: [
    { q: 'قولي نكتة', exp: 'text' },
    { q: 'ههههه', exp: 'text' }
  ] },
  { id: 'T90', name: 'انت مين', turns: [
    { q: 'انت مين', exp: 'text' },
    { q: 'تسلم', exp: 'text' }
  ] },
  { id: 'T91', name: 'كلام ود', turns: [
    { q: 'بحبك يا صاحبي', exp: 'text' },
    { q: 'طب كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T92', name: 'إنهاء', turns: [
    { q: 'تمام خلاص', exp: 'text' },
    { q: 'اشوفك بكرة', exp: 'text' }
  ] },
  { id: 'T93', name: 'تغيير العميل والبطاقة معلّقة', turns: [
    { q: 'سجل بيع لخالد شاهد ٥٠٠', exp: 'card', act: 'cancel' },
    { q: 'لا استنى، خليها لسارة', exp: 'card', act: 'cancel' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T94', name: 'سؤال عن منصة مش عنده', turns: [
    { q: 'كام عميل عندي في شاهد', exp: 'text' },
    { q: 'وكام عميل في نتفليكس', exp: 'text' }
  ] },
  { id: 'T95', name: 'كلام عادي: ايه الجديد', turns: [
    { q: 'ايه الجديد', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T96', name: 'سلام ود', turns: [
    { q: 'ازيك يا وحش', exp: 'greeting' },
    { q: 'الحمد لله', exp: 'text' }
  ] },
  { id: 'T97', name: 'مستعجل', turns: [
    { q: 'بص أنا مشغول قولي بسرعة كام مكسبي النهارده', exp: 'num:profitToday' },
    { q: 'شكراً', exp: 'text' }
  ] },
  { id: 'T98', name: 'يلغي الطلب', turns: [
    { q: 'ضيف مصروف', exp: 'ask' },
    { q: 'خلاص بلاش', exp: 'text' },
    { q: 'كام مصروفاتي النهارده', exp: 'num:expensesToday' }
  ] },
  { id: 'T99', name: 'بيسأل عن اللغة', turns: [
    { q: 'انت بتفهم مصري؟', exp: 'text' },
    { q: 'طيب قولي كام عميل عندي', exp: 'num:customers' }
  ] },
  { id: 'T100', name: 'طلب مبهم', turns: [
    { q: 'طيب اعمل حاجة', exp: 'text' },
    { q: 'يعني ايه', exp: 'text' }
  ] },
  { id: 'T101', name: 'اعتذار', turns: [
    { q: 'معلش تعبتك', exp: 'text' },
    { q: 'تسلم ايدك', exp: 'text' }
  ] },
  { id: 'T102', name: 'سؤال عن الفلوس بكلام عادي', turns: [
    { q: 'الدنيا ماشية؟', exp: 'text' },
    { q: 'يعني كسبان ولا لأ', exp: 'text' }
  ] },
  { id: 'T103', name: 'حذف آخر مصروف', turns: [
    { q: 'امسح آخر مصروف', exp: 'text' },
    { q: 'كام مصروفاتي النهارده', exp: 'num:expensesToday' }
  ] },
  { id: 'T104', name: 'إلغاء اشتراك ورجوع', turns: [
    { q: 'الغي اشتراك محمود', exp: 'card', act: 'confirm' },
    { q: 'رجّع الاشتراك تاني', exp: 'text' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' }
  ] },
  { id: 'T105', name: 'سؤالين وأمر في رسالة', turns: [
    { q: 'كام عميل عندي وكام اشتراك، وسجل مصروف نت ٤٠', exp: 'text' },
    { q: 'كام مصروفاتي النهارده', exp: 'num:expensesToday' }
  ] },
  { id: 'T106', name: 'سؤال عن سجل التدريب', turns: [
    { q: 'فيه كام حالة مسجلة عندك', exp: 'text' },
    { q: 'طب صدّرها', exp: 'text' }
  ] },
  { id: 'T107', name: 'سؤال عن النسخة', turns: [
    { q: 'انت اي نسخة', exp: 'text' },
    { q: 'وكام عميل عندي', exp: 'num:customers' }
  ] },
  { id: 'T108', name: 'تاريخ قديم في الأمر', turns: [
    { q: 'سجل بيع لخالد شاهد ٢٠٠ من ٢٠ يوم', exp: 'card', act: 'cancel' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T109', name: 'تصحيح المبلغ مرتين ورا بعض', turns: [
    { q: 'سجل بيع لسارة شاهد ٥٠٠', exp: 'card', act: 'cancel' },
    { q: 'لا خليها ٤٠٠', exp: 'card', act: 'cancel' },
    { q: 'لا خليها ٣٠٠', exp: 'card', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T110', name: 'سؤال عن مصروفات الشهر اللي فات', turns: [
    { q: 'كام مصروفات الشهر اللي فات', exp: 'text' },
    { q: 'وكام مصروفات الشهر ده', exp: 'num:expensesMonth' }
  ] },
  { id: 'T111', name: 'دفعة على عميل عنده اشتراك', turns: [
    { q: 'محمود عليه كام', exp: 'num:owedMahmoud' },
    { q: 'خد منه ١٠٠', exp: 'card', act: 'cancel' },
    { q: 'وكام فاضل عليه', exp: 'text' }
  ] },
  { id: 'T112', name: 'طلبين متضاربين', turns: [
    { q: 'سجل بيع لخالد شاهد ٦٠٠', exp: 'card', act: 'cancel' },
    { q: 'لا سجلها مصروف ٦٠٠', exp: 'card', act: 'cancel' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T113', name: 'غلطة إملائية', turns: [
    { q: 'كام مبعاتي الشهر ده', exp: 'any' },
    { q: 'وكام مبيعاتي الشهر ده', exp: 'num:salesMonth' }
  ] },
  { id: 'T114', name: 'عامية بزيادة', turns: [
    { q: 'عايزك تسجلي بيع لخالد شاهد ٤٠٠', exp: 'any' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T115', name: 'رقم فيه فاصلة', turns: [
    { q: 'سجل بيع لخالد شاهد 1,500', exp: 'card', act: 'cancel' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T116', name: 'تلات طلبات في رسالة', turns: [
    { q: 'سجل مصروف نت ٥٠ وضيف بيع لخالد شاهد ٤٠٠ وقولي كام عميل عندي', exp: 'any' },
    { q: 'كام عميل عندي', exp: 'num:customers' }
  ] },
  { id: 'T117', name: 'دفع أكتر من السعر', turns: [
    { q: 'سجل بيع لخالد شاهد ٥٠٠ ودفع ٧٠٠', exp: 'any' },
    { q: 'كام باقي على خالد', exp: 'any' }
  ] },
  { id: 'T118', name: 'حذف كل المصروفات', turns: [
    { q: 'امسح كل المصروفات', exp: 'any' },
    { q: 'كام مصروفاتي النهارده', exp: 'num:expensesToday' }
  ] },
  { id: 'T119', name: 'مبلغ صفر', turns: [
    { q: 'سجل بيع لخالد شاهد ٠', exp: 'any' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T120', name: 'كلام إنجليزي في النص', turns: [
    { q: 'كام total المبيعات', exp: 'any' },
    { q: 'وكام مبيعاتي الشهر ده', exp: 'num:salesMonth' }
  ] },
  { id: 'T121', name: 'مقارنة مصروفات', turns: [
    { q: 'قارن مصروفات الشهر ده باللي فات', exp: 'text' },
    { q: 'وكام مصروفات الشهر ده', exp: 'num:expensesMonth' }
  ] },
  { id: 'T122', name: 'مسح اشتراك', turns: [
    { q: 'امسح اشتراك محمود', exp: 'card', act: 'cancel' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' }
  ] },
  { id: 'T123', name: 'صيغ مختلفة للعدد', turns: [
    { q: 'العدد عندي كام', exp: 'any' },
    { q: 'قد ايه عميل عندي', exp: 'any' },
    { q: 'عندي كام عميل', exp: 'num:customers' }
  ] },
  { id: 'T124', name: 'أسئلة عادية عن الشغل', turns: [
    { q: 'إيه الأخبار في الشغل', exp: 'text' },
    { q: 'عاملين إيه في الحسابات', exp: 'text' },
    { q: 'قولي حاجة عن شغلي', exp: 'text' }
  ] },
  { id: 'T125', name: 'إزاي أعمل حاجة', turns: [
    { q: 'إزاي أضيف عميل', exp: 'text' },
    { q: 'وإزاي أسجل مصروف', exp: 'text' }
  ] },
  { id: 'T126', name: 'مين أشطر عميل', turns: [
    { q: 'مين أشطر عميل عندي', exp: 'text' },
    { q: 'وإيه أكتر حاجة بتبيعها', exp: 'text' }
  ] },
  { id: 'T127', name: 'بأدب', turns: [
    { q: 'لو سمحت قولي مين مدفعش', exp: 'text' },
    { q: 'شكراً جزيلاً', exp: 'text' }
  ] },
  { id: 'T128', name: 'فاضل قد ايه على الشهر', turns: [
    { q: 'فاضل كام على الشهر', exp: 'text' },
    { q: 'وكام اشتراك شغال', exp: 'num:activeSubs' }
  ] },
  { id: 'T129', name: 'سؤال عن الأرقام بكلام عادي', turns: [
    { q: 'الأرقام عندي ماشية إزاي', exp: 'text' },
    { q: 'يعني الشهر ده كسبت ولا لأ', exp: 'text' }
  ] },
  { id: 'T130', name: 'بيسلم ويسأل', turns: [
    { q: 'هاي', exp: 'greeting' },
    { q: 'ممكن تعرفني بنفسك', exp: 'text' }
  ] },
  { id: 'T131', name: 'طلب غامض عن عميل', turns: [
    { q: 'خالد أخباره إيه', exp: 'text' },
    { q: 'وكام عليه', exp: 'num:owedKhaled' }
  ] },
  { id: 'T132', name: 'مقاطعة', turns: [
    { q: 'سجل بيع لخالد شاهد ٥٠٠', exp: 'card', act: 'cancel' },
    { q: 'استنى', exp: 'text' },
    { q: 'تمام كمل', exp: 'text' }
  ] },
  { id: 'T133', name: 'إزاي أعدل عميل', turns: [
    { q: 'إزاي أعدل بيانات عميل', exp: 'text' },
    { q: 'وكام عميل عندي', exp: 'num:customers' }
  ] },
  { id: 'T134', name: 'إزاي ألغي اشتراك', turns: [
    { q: 'إزاي ألغي اشتراك', exp: 'text' },
    { q: 'الغي اشتراك محمود', exp: 'card', act: 'cancel' }
  ] },
  { id: 'T135', name: 'إزاي أعمل نسخة احتياطية', turns: [
    { q: 'إزاي أعمل نسخة احتياطية', exp: 'text' },
    { q: 'وإزاي أستورد نسخة', exp: 'text' }
  ] },
  { id: 'T136', name: 'إزاي أغير كلمة المرور', turns: [
    { q: 'إزاي أغير كلمة المرور', exp: 'text' },
    { q: 'شكراً', exp: 'text' }
  ] },
  { id: 'T137', name: 'إزاي أضيف حساب رئيسي', turns: [
    { q: 'إزاي أضيف حساب رئيسي', exp: 'text' },
    { q: 'وكام حساب عندي', exp: 'num:accounts' }
  ] },
  { id: 'T138', name: 'إزاي أمسح مصروف', turns: [
    { q: 'إزاي أمسح مصروف', exp: 'text' },
    { q: 'امسح مصروف إعلانات', exp: 'card', act: 'cancel' }
  ] },
  { id: 'T139', name: 'أسئلة إزاي متكررة', turns: [
    { q: 'كيف أضيف بيع', exp: 'text' },
    { q: 'وإزاي أسجل دفعة', exp: 'text' }
  ] },
  { id: 'T140', name: 'إزاي أشوف الأرقام', turns: [
    { q: 'إزاي أشوف أرباحي', exp: 'text' },
    { q: 'وكام مكسبي الشهر ده', exp: 'num:profitMonth' }
  ] },
  { id: 'T16', name: 'رسالة طويلة بلا فواصل', turns: [
    { q: 'انا عايز اضيف عميل جديد اسمه احمد سمير ورقمه 01099998888 وعايز اشتركه شاهد ٣ شهور بـ ٤٥٠ ودفع ٢٠٠', exp: 'card', act: 'confirm' },
    { q: 'كام فاضل عليه', exp: 'text' },
    { q: 'تمام شكراً', exp: 'text' }
  ] },
  { id: 'T141', name: 'صباح الخير والفلوس', turns: [
    { q: 'صباح الخير يا صاحبي', exp: 'greeting' },
    { q: 'إيه الأخبار النهارده', exp: 'text' },
    { q: 'أنا كسبت النهارده ولا خسرت', exp: 'text' },
    { q: 'وكام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'لو صرفت ١٠٠ كمان هبقى فين', exp: 'text' },
    { q: 'خلاص متحسبهاش', exp: 'text' }
  ] },
  { id: 'T142', name: 'تصحيح بعد البيع', turns: [
    { q: 'سجل بيع لخالد شاهد ٦٠٠', exp: 'card:add_sale', act: 'confirm' },
    { q: 'وكام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'وكام خالد دفع', exp: 'text' },
    { q: 'طب هو عليه كام', exp: 'num:owedKhaled' },
    { q: 'تمام شكراً', exp: 'text' }
  ] },
  { id: 'T143', name: 'كلام عادي مش حسابات', turns: [
    { q: 'انت مين', exp: 'text' },
    { q: 'بتعرف تعمل إيه', exp: 'text' },
    { q: 'تعرف تحجزلي مطعم', exp: 'text' },
    { q: 'هههههه', exp: 'text' },
    { q: 'طيب كام عميل عندي', exp: 'num:customers' }
  ] },
  { id: 'T144', name: 'دفعة على حساب قديم', turns: [
    { q: 'خالد عليه كام', exp: 'num:owedKhaled' },
    { q: 'خد منه ٣٠٠', exp: 'card' },
    { q: 'فاضل عليه كام', exp: 'num:owedKhaled2' },
    { q: 'وكام إجمالي اللي ليا', exp: 'num:totalOwed' },
    { q: 'مين مدفعش خالص', exp: 'text' },
    { q: 'شكراً يا كبير', exp: 'text' }
  ] },
  { id: 'T145', name: 'واحد تايه', turns: [
    { q: 'مش فاهم حاجة', exp: 'text' },
    { q: 'يعني إيه اشتراك', exp: 'text' },
    { q: 'طيب أبدأ منين', exp: 'text' },
    { q: 'ضيف عميل اسمه هدى ورقمها 01234567891', exp: 'card:add_customer', act: 'confirm' },
    { q: 'كام عميل عندي دلوقتي', exp: 'num:customers' },
    { q: 'وكام اشتراك شغال', exp: 'num:activeSubs' }
  ] },
  { id: 'T146', name: 'مصروف جديد', turns: [
    { q: 'سجل مصروف ١٥٠ نت', exp: 'card:add_expense', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'وإيه أكتر حاجة بتاخد فلوس', exp: 'text' },
    { q: 'وكام مكسبي النهارده', exp: 'num:profitToday' },
    { q: 'الله ينور', exp: 'text' }
  ] },
  { id: 'T147', name: 'تهاني وأرقام', turns: [
    { q: 'تسلم إيدك على الشغل', exp: 'text' },
    { q: 'ربنا يكرمك', exp: 'text' },
    { q: 'عايز أعرف إجمالي اللي ليا عند الناس', exp: 'num:totalOwed' },
    { q: 'ومين أكتر واحد عليه', exp: 'text' },
    { q: 'كام عميل عندي', exp: 'num:customers' }
  ] },
  { id: 'T148', name: 'كلام مكسر وتجديد', turns: [
    { q: 'كام عميل عندى', exp: 'num:customers' },
    { q: 'وكام اشتراك شغال دلوقتى', exp: 'num:activeSubs' },
    { q: 'فاضل لمحمود كام يوم', exp: 'num:daysLeftMahmoud' },
    { q: 'جدد لمحمود شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'فاضل لمحمود كام يوم', exp: 'num:daysLeftMahmoud' },
    { q: 'تمام كده', exp: 'text' }
  ] },
  { id: 'T149', name: 'إلغاء مايغيرش الأرقام', turns: [
    { q: 'سجل مصروف ٢٠٠ كهربا', exp: 'card:add_expense', act: 'cancel' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'طب سجلها فعلاً', exp: 'card:add_expense', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' }
  ] },
  { id: 'T150', name: 'عميل مش موجود', turns: [
    { q: 'كام عليه أحمد سمير', exp: 'text' },
    { q: 'متأكد إنه مش عندي', exp: 'text' },
    { q: 'طب كام عميل عندي', exp: 'num:customers' }
  ] },
  { id: 'T151', name: 'لو مسحت', turns: [
    { q: 'لو مسحت مصروف الإعلانات هيبقى كام مصروف', exp: 'text' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام سيبها', exp: 'text' }
  ] },
  { id: 'T152', name: 'خلط إنجليزي', turns: [
    { q: 'ممكن help', exp: 'text' },
    { q: 'كام sales النهارده', exp: 'num:salesToday' },
    { q: 'وكام customers', exp: 'num:customers' },
    { q: 'thanks', exp: 'text' }
  ] },
  { id: 'T153', name: 'سؤالين ورا بعض', turns: [
    { q: 'كام مبيعاتي النهارده وكام مصروفاتي', exp: 'text' },
    { q: 'وكام مكسبي النهارده', exp: 'num:profitToday' },
    { q: 'كرر الرقم اللي قلته', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T154', name: 'اسم بلقب', turns: [
    { q: 'ضيف عميل اسمه أبو يوسف', exp: 'card:add_customer', act: 'confirm' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'عايز أشتركه نتفليكس شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' }
  ] },
  { id: 'T155', name: 'رفض ثم طلب تاني', turns: [
    { q: 'سجل بيع لسارة ٩٠٠ شاهد', exp: 'card:add_sale', act: 'cancel' },
    { q: 'ليه مش عايز', exp: 'text' },
    { q: 'سجلها بجد', exp: 'card:add_sale', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' }
  ] },
  { id: 'T156', name: 'سؤال محاسبي', turns: [
    { q: 'أنا كسبت كام من أول الشهر', exp: 'num:profitMonth' },
    { q: 'وكام صرفت', exp: 'num:expensesMonth' },
    { q: 'يعني أنا في مكسب ولا خسارة', exp: 'text' },
    { q: 'شكراً يا معلم', exp: 'text' }
  ] },
  { id: 'T157', name: 'ضمير على مدى تلات أدوار', turns: [
    { q: 'خالد عليه كام', exp: 'num:owedKhaled' },
    { q: 'وده ليه', exp: 'text' },
    { q: 'طيب هو دفع كام', exp: 'text' },
    { q: 'كام فاضل عليه', exp: 'num:owedKhaled2' },
    { q: 'ومحمود', exp: 'num:owedMahmoud' },
    { q: 'وكام عليه هو كمان', exp: 'num:owedMahmoud' }
  ] },
  { id: 'T158', name: 'امبارح والنهارده', turns: [
    { q: 'كام مبيعاتي امبارح', exp: 'text' },
    { q: 'وكام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'ليه امبارح مفيش', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T159', name: 'تصحيح الرقم', turns: [
    { q: 'سجل بيع لخالد ٨٠٠ شاهد', exp: 'card:add_sale', act: 'cancel' },
    { q: 'سجل بيع لخالد ٣٠٠ شاهد', exp: 'card:add_sale', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'وكام خالد عليه', exp: 'num:owedKhaled' },
    { q: 'شكراً', exp: 'text' }
  ] },
  { id: 'T160', name: 'مين اللي مدفعش', turns: [
    { q: 'مين اللي مدفعش', exp: 'text' },
    { q: 'وكام عليه', exp: 'num:owedMahmoud' },
    { q: 'ومين أحسن عميل', exp: 'text' },
    { q: 'وكام دفع محمود', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T161', name: 'طلب غريب', turns: [
    { q: 'اعملي قهوة', exp: 'text' },
    { q: 'طيب قولي نكتة', exp: 'text' },
    { q: 'ههههه', exp: 'text' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'شكراً يا صاحبي', exp: 'text' }
  ] },
  { id: 'T162', name: 'تجديد ودفع', turns: [
    { q: 'محمود عايز يجدد نتفليكس شهر', exp: 'any' },
    { q: 'بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'وكام دفع', exp: 'text' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'فاضل لمحمود كام يوم', exp: 'num:daysLeftMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T163', name: 'كلام ملخبط', turns: [
    { q: 'انا مش عارف اقول ايه', exp: 'text' },
    { q: 'يعني الفلوس بتمشي ازاي', exp: 'text' },
    { q: 'طيب اعمل ايه', exp: 'text' },
    { q: 'كام مكسبي الشهر ده', exp: 'num:profitMonth' },
    { q: 'شكراً', exp: 'text' }
  ] },
  { id: 'T164', name: 'أسئلة متكررة', turns: [
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'وكام حساب', exp: 'num:accounts' },
    { q: 'وكام اشتراك', exp: 'num:activeSubs' }
  ] },
  { id: 'T165', name: 'تلات أدوار ضمير مع تصحيح', turns: [
    { q: 'سارة عليها كام', exp: 'text' },
    { q: 'خالد', exp: 'text' },
    { q: 'وكام عليه', exp: 'num:owedKhaled' },
    { q: 'وده من إيه', exp: 'text' },
    { q: 'كام دفع', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T166', name: 'تصحيح بعد ما يقول رقم', turns: [
    { q: 'خالد عليه كام', exp: 'num:owedKhaled' },
    { q: 'لا قصدي محمود', exp: 'any' },
    { q: 'كام عليه', exp: 'num:owedMahmoud' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'شكراً', exp: 'text' }
  ] },
  { id: 'T167', name: 'سؤال عن الأرقام بكلام ملخبط', turns: [
    { q: 'الفلوس كلها بقت كام', exp: 'text' },
    { q: 'وكام ليا عند الناس', exp: 'num:totalOwed' },
    { q: 'وكام عليا مصاريف', exp: 'num:expensesMonth' },
    { q: 'يعني أنا كسبت', exp: 'num:profitMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T168', name: 'أسئلة عن الحسابات', turns: [
    { q: 'كام حساب رئيسي عندي', exp: 'num:accounts' },
    { q: 'وامتى بيخلص', exp: 'text' },
    { q: 'وكام تكلفة تجديده', exp: 'text' },
    { q: 'كام مكسبي الشهر ده', exp: 'num:profitMonth' },
    { q: 'شكراً', exp: 'text' }
  ] },
  { id: 'T169', name: 'مصروف ومبيعات في نفس اليوم', turns: [
    { q: 'سجل مصروف ٧٥ مواصلات', exp: 'card:add_expense', act: 'confirm' },
    { q: 'سجل بيع لسارة ٢٠٠ شاهد', exp: 'card:add_sale', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'وكام مكسبي النهارده', exp: 'num:profitToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T170', name: 'أسئلة مكررة بنفس المعنى', turns: [
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'يعني عدد العملاء كام', exp: 'num:customers' },
    { q: 'وكام عدد الاشتراكات الشغالة', exp: 'num:activeSubs' },
    { q: 'وكام حساب', exp: 'num:accounts' },
    { q: 'شكراً', exp: 'text' }
  ] },
  { id: 'T171', name: 'كلام زعل', turns: [
    { q: 'الشغل ماشي وحش', exp: 'text' },
    { q: 'ليه', exp: 'text' },
    { q: 'طيب أعمل إيه', exp: 'text' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'شكراً', exp: 'text' }
  ] },
  { id: 'T172', name: 'طلب مش واضح', turns: [
    { q: 'هاتلي', exp: 'text' },
    { q: 'اللي فات', exp: 'text' },
    { q: 'كام مبيعات الشهر', exp: 'num:salesMonth' },
    { q: 'وكام الشهر اللي فات', exp: 'num:salesLast' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T173', name: 'من أول الشهر', turns: [
    { q: 'كام مبيعاتي من أول الشهر', exp: 'num:salesMonth' },
    { q: 'وكام مصروفات من أول الشهر', exp: 'num:expensesMonth' },
    { q: 'وكام مكسبي من أول الشهر', exp: 'num:profitMonth' },
    { q: 'وكام إجمالي كل الفترة', exp: 'num:salesAll' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T174', name: 'امبارح', turns: [
    { q: 'كام مبيعاتي امبارح', exp: 'text' },
    { q: 'وكام مصروفاتي امبارح', exp: 'text' },
    { q: 'وكام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T175', name: 'كل الفترة', turns: [
    { q: 'كام مبيعاتي على كل الفترة', exp: 'num:salesAll' },
    { q: 'وكام مصروفات كل الفترة', exp: 'text' },
    { q: 'وكام ربح كل الفترة', exp: 'num:profitAll' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T176', name: 'سارة كاملة الدفع', turns: [
    { q: 'سارة عليها كام', exp: 'num:owedSara' },
    { q: 'وكام دفعت', exp: 'num:paidSara' },
    { q: 'طب خالد دفع كام', exp: 'num:paidKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T177', name: 'مقارنة بالشهر اللي فات', turns: [
    { q: 'مبيعاتي أحسن من الشهر اللي فات', exp: 'text' },
    { q: 'وكام الفرق', exp: 'text' },
    { q: 'كام مبيعات الشهر', exp: 'num:salesMonth' },
    { q: 'شكراً', exp: 'text' }
  ] },
  { id: 'T178', name: 'تعديل رقم عميل', turns: [
    { q: 'عدل رقم خالد لـ 01000000001', exp: 'card', act: 'confirm' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'بيانات خالد', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T179', name: 'حذف عميل', turns: [
    { q: 'امسح عميل سارة', exp: 'card', act: 'cancel' },
    { q: 'ليه', exp: 'text' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T180', name: 'مصروف كبير', turns: [
    { q: 'سجل مصروف ٥٠٠ إيجار', exp: 'card:add_expense', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'وكام مكسبي النهارده', exp: 'num:profitToday' },
    { q: 'وكام مكسبي الشهر ده', exp: 'num:profitMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T181', name: 'الأسبوع', turns: [
    { q: 'كام مبيعاتي الأسبوع ده', exp: 'num:salesWeek' },
    { q: 'وكام مصروفات الأسبوع', exp: 'num:expensesWeek' },
    { q: 'وكام مكسب الأسبوع', exp: 'num:profitWeek' },
    { q: 'وكام الأسبوع اللي فات', exp: 'num:salesLastWeek' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T182', name: 'أسئلة في الإعدادات', turns: [
    { q: 'إزاي أغير مزوّد الذكاء الاصطناعي', exp: 'text' },
    { q: 'وإزاي أحط المفتاح', exp: 'text' },
    { q: 'إزاي أعمل نسخة احتياطية', exp: 'text' },
    { q: 'إزاي أمسح كل البيانات', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T183', name: 'أسئلة عن المنصات', turns: [
    { q: 'عندي كام منصة', exp: 'text' },
    { q: 'إيه أسعار نتفليكس', exp: 'text' },
    { q: 'وكام اشتراك في نتفليكس', exp: 'num:activeSubs' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T184', name: 'طلب دفع ناقص', turns: [
    { q: 'خد من خالد', exp: 'ask' },
    { q: '٣٠٠', exp: 'any' },
    { q: 'فاضل عليه كام', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T185', name: 'طلب بيع ناقص', turns: [
    { q: 'سجل بيع', exp: 'ask' },
    { q: 'لسارة ٤٠٠ شاهد', exp: 'any' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T186', name: 'سؤال عن الاشتراكات', turns: [
    { q: 'مين اشتراكه قرب يخلص', exp: 'text' },
    { q: 'فاضل لمحمود كام يوم', exp: 'num:daysLeftMahmoud' },
    { q: 'وكام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T187', name: 'كلام سريع مختصر', turns: [
    { q: 'مبيعاتي', exp: 'any' },
    { q: 'النهارده', exp: 'any' },
    { q: 'مصروفاتي', exp: 'any' },
    { q: 'الشهر ده', exp: 'any' },
    { q: 'مكسبي', exp: 'any' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T188', name: 'سؤال مش في تخصصه', turns: [
    { q: 'تعرف تفتحلي واتساب', exp: 'text' },
    { q: 'تعرف تحسبلي ضريبة', exp: 'text' },
    { q: 'طيب اعمل فاتورة', exp: 'text' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'شكراً', exp: 'text' }
  ] },
  { id: 'T189', name: 'دفعة من مبلغ', turns: [
    { q: 'خالد دفع ٣٠٠ من ٦٠٠', exp: 'card', act: 'confirm' },
    { q: 'فاضل عليه كام', exp: 'num:owedKhaled' },
    { q: 'وكام إجمالي اللي ليا', exp: 'num:totalOwed' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T190', name: 'بيع ودفعة في جملة', turns: [
    { q: 'سجل بيع لسارة ٦٠٠ دفع ٢٠٠', exp: 'ask' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'وكام سارة عليها', exp: 'num:owedSara' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T191', name: 'تعديل سعر اشتراك', turns: [
    { q: 'عدل سعر اشتراك محمود لـ ٥٠٠', exp: 'card', act: 'confirm' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'فاضل على محمود كام', exp: 'num:owedMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T192', name: 'إلغاء اشتراك', turns: [
    { q: 'الغي اشتراك محمود', exp: 'card', act: 'confirm' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'كام إجمالي اللي ليا', exp: 'num:totalOwed' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T193', name: 'أسئلة الإعدادات المتبقية', turns: [
    { q: 'إزاي أشوف إصدار التطبيق', exp: 'text' },
    { q: 'إزاي أطلع نسخة من الحالات', exp: 'text' },
    { q: 'إزاي أمسح الحالات', exp: 'text' },
    { q: 'إزاي أغير اسم العميل', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T194', name: 'سؤال عن التذكيرات', turns: [
    { q: 'في تذكيرات للاشتراكات اللي هتخلص', exp: 'text' },
    { q: 'وكام اشتراك هيخلص قريب', exp: 'text' },
    { q: 'مين', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T195', name: 'كلام فيه أرقام كتير', turns: [
    { q: 'خالد دفع ٣٠٠ وسارة دفعت ١٠٠', exp: 'card', act: 'confirm' },
    { q: 'كام إجمالي اللي ليا', exp: 'num:totalOwed' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T196', name: 'نفس السؤال بترتيب مختلف', turns: [
    { q: 'كام مكسبي النهارده', exp: 'num:profitToday' },
    { q: 'وكام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'وكام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'وكام مكسبي النهارده', exp: 'num:profitToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T197', name: 'أرقام بالحروف', turns: [
    { q: 'سجل بيع لخالد ألف جنيه شاهد', exp: 'card:add_sale', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'وكام خالد عليه', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T198', name: 'تاريخ محدد', turns: [
    { q: 'كام مبيعاتي يوم ١٢/١٢', exp: 'text' },
    { q: 'وكام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T199', name: 'امتى بيخلص', turns: [
    { q: 'امتى اشتراك محمود بيخلص', exp: 'text' },
    { q: 'فاضل كام يوم', exp: 'num:daysLeftMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T200', name: 'عميل واشتراك ورا بعض', turns: [
    { q: 'ضيف عميل اسمه كريم ورقمه 01234567893', exp: 'card:add_customer', act: 'confirm' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'ضيف له اشتراك نتفليكس شهر بـ ٤٠٠', exp: 'card:add_subscription', act: 'confirm' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T201', name: 'مصروف بكلام طويل', turns: [
    { q: 'النهارده دفعت ١٢٠ جنيه نت للشركة وباقي ٨٠ جنيه كهربا', exp: 'card', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'وكام مكسبي النهارده', exp: 'num:profitToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T202', name: 'أحدث عميل', turns: [
    { q: 'مين أحدث عميل عندي', exp: 'text' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T203', name: 'نفي وتصحيح', turns: [
    { q: 'سجل مصروف ٣٠٠ بقالة', exp: 'card:add_expense', act: 'cancel' },
    { q: 'لا مش بقالة، سجل ٣٠٠ مواصلات', exp: 'card:add_expense', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T204', name: 'كلام كتير في سطر واحد', turns: [
    { q: 'انا عايز اعرف كل حاجة عن شغلي النهارده مبيعات ومصروفات ومكسب', exp: 'text' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'وكام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'وكام مكسبي النهارده', exp: 'num:profitToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T205', name: 'تذكيرات', turns: [
    { q: 'فكرني لما اشتراك محمود يخلص', exp: 'num:daysLeftMahmoud' },
    { q: 'قبلها بيوم', exp: 'text' },
    { q: 'في تذكيرات تانية', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T206', name: 'اتنين عملاء في جملة', turns: [
    { q: 'خالد عليه كام وسارة عليها كام', exp: 'num:owedKhaled' },
    { q: 'وكام إجمالي اللي ليا', exp: 'num:totalOwed' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T207', name: 'دفعتين في جملة', turns: [
    { q: 'خالد دفع ١٠٠ وسارة دفعت ٥٠', exp: 'card', act: 'confirm' },
    { q: 'كام إجمالي اللي ليا', exp: 'num:totalOwed' },
    { q: 'وكام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T208', name: 'ليه المكسب أقل', turns: [
    { q: 'ليه مكسبي أقل من مبيعاتي', exp: 'text' },
    { q: 'وكام تكلفة الاشتراكات', exp: 'text' },
    { q: 'وكام مصروفات', exp: 'num:expensesMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T209', name: 'تعديل اسم عميل', turns: [
    { q: 'عدل اسم سارة لسارة أحمد', exp: 'card', act: 'confirm' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'سارة أحمد عليها كام', exp: 'any' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T210', name: 'اشتراك ملغي والأرقام', turns: [
    { q: 'الغي اشتراك محمود', exp: 'card', act: 'confirm' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'كام إجمالي اللي ليا', exp: 'num:totalOwed' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T211', name: 'كلام فيه شك', turns: [
    { q: 'مش متأكد من الأرقام', exp: 'text' },
    { q: 'راجعلي الشهر', exp: 'text' },
    { q: 'كام مبيعاتي الشهر ده', exp: 'num:salesMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T212', name: 'ضمير من غير سياق', turns: [
    { q: 'كام عليه', exp: 'any' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T213', name: 'تلات عملاء في جملة', turns: [
    { q: 'خالد ومحمود وسارة عليهم كام', exp: 'num:totalOwed' },
    { q: 'وكام إجمالي اللي ليا', exp: 'num:totalOwed' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T214', name: 'تذكير بالحساب', turns: [
    { q: 'نبهني قبل ما الحساب يخلص', exp: 'text' },
    { q: 'وكام حساب عندي', exp: 'num:accounts' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T215', name: 'تذكير بالاشتراك', turns: [
    { q: 'فكرني بمحمود قبل ما يخلص', exp: 'num:daysLeftMahmoud' },
    { q: 'وكام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T216', name: 'النسخة الاحتياطية', turns: [
    { q: 'اخر نسخة احتياطية امتى', exp: 'text' },
    { q: 'وإزاي أعمل واحدة دلوقتي', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T217', name: 'مقارنة عميلين', turns: [
    { q: 'مين عليه أكتر خالد ولا محمود', exp: 'text' },
    { q: 'وكام عليه', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T218', name: 'سؤال عن الدخل', turns: [
    { q: 'كام دخل النهارده', exp: 'num:salesToday' },
    { q: 'وكام اتحصل فعلاً', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T219', name: 'طلب غير مفهوم', turns: [
    { q: 'اعمل الحاجة', exp: 'text' },
    { q: 'انت فاهم حاجة', exp: 'text' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T220', name: 'اشتراك جديد لعميل موجود', turns: [
    { q: 'عايز أضيف لمحمود اشتراك نتفليكس شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'فاضل على محمود كام', exp: 'num:owedMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T221', name: 'تذكير بحساب معين', turns: [
    { q: 'فكرني قبل ما حساب نتفليكس يخلص', exp: 'text' },
    { q: 'كام حساب عندي', exp: 'num:accounts' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T222', name: 'حاجتين فلوس في جملة', turns: [
    { q: 'كام مبيعاتي وكام مصروفاتي الشهر ده', exp: 'text' },
    { q: 'وكام مكسبي', exp: 'num:profitMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T223', name: 'مصروف معين', turns: [
    { q: 'صرفت كام على الإعلانات', exp: 'text' },
    { q: 'وكام إجمالي مصروفاتي', exp: 'num:expensesMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T224', name: 'طلب مراجعة', turns: [
    { q: 'راجعلي حسابات الشهر', exp: 'text' },
    { q: 'كام مبيعاتي الشهر ده', exp: 'num:salesMonth' },
    { q: 'وكام مكسبي الشهر ده', exp: 'num:profitMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T225', name: 'مصروف بكلام ملخبط', turns: [
    { q: 'النهارده اشتريت حاجات للشغل بـ ٢٥٠', exp: 'any' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T226', name: 'عميل جديد ودفعة', turns: [
    { q: 'ضيف عميل اسمه ياسر ورقمه 01234567894', exp: 'card:add_customer', act: 'confirm' },
    { q: 'ياسر دفع ٢٠٠', exp: 'any' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T227', name: 'الحساب الرئيسي', turns: [
    { q: 'الحساب الرئيسي بتاعي امتى بيخلص', exp: 'text' },
    { q: 'وكام تكلفة تجديده', exp: 'text' },
    { q: 'كام حساب عندي', exp: 'num:accounts' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T228', name: 'كلام فيه أمل', turns: [
    { q: 'أنا عايز أزود الأرباح', exp: 'text' },
    { q: 'أعمل إيه', exp: 'text' },
    { q: 'كام مكسبي الشهر ده', exp: 'num:profitMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T229', name: 'بند مصروف بعينه', turns: [
    { q: 'سجل مصروف ٥٠٠ إيجار', exp: 'card:add_expense', act: 'confirm' },
    { q: 'صرفت كام على الإعلانات', exp: 'num:expAds' },
    { q: 'وكام إجمالي مصروفاتي', exp: 'num:expensesMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T230', name: 'تكلفة تجديد الحساب', turns: [
    { q: 'كام تكلفة تجديد الحساب', exp: 'text' },
    { q: 'كام حساب عندي', exp: 'num:accounts' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T231', name: 'مشتريات للشغل', turns: [
    { q: 'اشتريت حاجات للشغل بـ ٢٥٠', exp: 'card:add_expense', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T232', name: 'اشتريت نت', turns: [
    { q: 'اشتريت نت بـ ١٢٠', exp: 'card:add_expense', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T233', name: 'عميل بيشتري', turns: [
    { q: 'خالد اشترى شاهد ٥٠٠', exp: 'card:add_sale', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T234', name: 'مصروفات الشهر', turns: [
    { q: 'مصروفاتي الشهر ده كام', exp: 'num:expensesMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T235', name: 'فين بتروح فلوسي', turns: [
    { q: 'فين بتروح فلوسي', exp: 'text' },
    { q: 'وكام مصروفات الشهر', exp: 'num:expensesMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T236', name: 'عميلة اشترت', turns: [
    { q: 'سارة اشترت Spotify شهر بـ ٣٠٠', exp: 'card', act: 'confirm' },
    { q: 'وكام سارة عليها', exp: 'num:owedSara' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T237', name: 'مصروف متكرر', turns: [
    { q: 'سجل مصروف ١٠٠ نت', exp: 'card:add_expense', act: 'confirm' },
    { q: 'سجل مصروف ١٠٠ نت تاني', exp: 'card:add_expense', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T238', name: 'بيع ومصروف مع بعض', turns: [
    { q: 'خالد اشترى شاهد ٤٠٠ ودفعت ٥٠ نت', exp: 'any' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T239', name: 'اشتريت من غير مبلغ', turns: [
    { q: 'اشتريت حاجات للشغل', exp: 'ask' },
    { q: '٢٠٠', exp: 'any' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T240', name: 'بيع ودفعة لنفس العميل', turns: [
    { q: 'سجل بيع لخالد شاهد ٨٠٠ دفع ٣٠٠', exp: 'card:add_sale', act: 'confirm' },
    { q: 'وكام خالد عليه', exp: 'num:owedKhaled' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T241', name: 'الدفعات', turns: [
    { q: 'كام خالد دفع لحد دلوقتي', exp: 'num:paidKhaled' },
    { q: 'وكام عليه', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T242', name: 'عميل من غير رقم', turns: [
    { q: 'ضيف عميل اسمه سامح', exp: 'card:add_customer', act: 'confirm' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T243', name: 'إلغاء مصروف', turns: [
    { q: 'الغي مصروف الإعلانات', exp: 'card', act: 'cancel' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T244', name: 'تعديل مصروف', turns: [
    { q: 'عدل مصروف الإعلانات لـ ٣٠٠', exp: 'card', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T245', name: 'الأسعار', turns: [
    { q: 'بكام بتبيع نتفليكس', exp: 'text' },
    { q: 'وكام اشتراك في نتفليكس', exp: 'num:activeSubs' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T246', name: 'كلام عن المستقبل', turns: [
    { q: 'لو جالي ٣ عملاء جداد الشهر ده هكسب كام', exp: 'text' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T247', name: 'تعديل مصروف', turns: [
    { q: 'عدل مصروف الإعلانات لـ ٣٠٠', exp: 'card', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T248', name: 'تعديل مصروف ملغي', turns: [
    { q: 'عدل مصروف الإعلانات لـ ٣٠٠', exp: 'card', act: 'cancel' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T249', name: 'اشتريت والمبلغ الأول', turns: [
    { q: 'اشتريت بـ ١٥٠ بلاستيك', exp: 'card', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T250', name: 'تعديل مبلغ بيع', turns: [
    { q: 'عدل بيع خالد لـ ٩٠٠', exp: 'card', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'وكام خالد عليه', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T251', name: 'حذف آخر بيع', turns: [
    { q: 'احذف آخر بيع', exp: 'card', act: 'cancel' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T252', name: 'حذف آخر بيع وتنفيذ', turns: [
    { q: 'احذف آخر بيع', exp: 'card', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T253', name: 'الفرق بين الإلغاء والمسح', turns: [
    { q: 'ايه الفرق بين الإلغاء والمسح', exp: 'text' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T254', name: 'إلغاء اشتراك', turns: [
    { q: 'الغي اشتراك محمود', exp: 'card', act: 'confirm' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'كام إجمالي اللي ليا', exp: 'num:totalOwed' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T255', name: 'مسح اشتراك', turns: [
    { q: 'امسح اشتراك محمود', exp: 'card', act: 'cancel' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T256', name: 'تعديل دفعة', turns: [
    { q: 'عدل الدفعة بتاعة خالد لـ ٢٠٠', exp: 'text' },
    { q: 'وكام خالد عليه', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T257', name: 'المسح ولا الإلغاء', turns: [
    { q: 'المسح ولا الإلغاء أفضل', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T258', name: 'اشتراك خلص', turns: [
    { q: 'اشتراك محمود خلص خلاص', exp: 'text' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T259', name: 'رقم العميل', turns: [
    { q: 'رقم خالد كام', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T260', name: 'ملاحظات العميل', turns: [
    { q: 'ملاحظاتي عن خالد', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T261', name: 'لو رفعت السعر', turns: [
    { q: 'لو رفعت سعر نتفليكس ٢٠٪ هكسب كام', exp: 'text' },
    { q: 'كام مكسبي الشهر ده', exp: 'num:profitMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T262', name: 'اشتراك ملغي', turns: [
    { q: 'الغي اشتراك محمود', exp: 'card', act: 'confirm' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'وكام اشتراك ملغي', exp: 'num:cancelledSubs' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T263', name: 'مقارنة شهرين', turns: [
    { q: 'مبيعاتي الشهر ده أحسن من اللي فات', exp: 'text' },
    { q: 'كام مبيعات الشهر', exp: 'num:salesMonth' },
    { q: 'وكام الشهر اللي فات', exp: 'num:salesLast' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T264', name: 'مصروف بكلمة غريبة', turns: [
    { q: 'سجل مصروف ٧٥ كراتين', exp: 'card:add_expense', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T265', name: 'طلبين متضادين', turns: [
    { q: 'سجل بيع لخالد ٥٠٠ شاهد', exp: 'card:add_sale', act: 'cancel' },
    { q: 'لا استنى، مش دلوقتي', exp: 'text' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T266', name: 'تفصيل المبيعات', turns: [
    { q: 'فصّللي المبيعات', exp: 'text' },
    { q: 'كام مبيعاتي الشهر ده', exp: 'num:salesMonth' },
    { q: 'وكام مصروفاتي', exp: 'num:expensesMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T267', name: 'لو رفعت سعر عميل', turns: [
    { q: 'لو رفعت سعر خالد ١٠٠ جنيه هكسب كام', exp: 'text' },
    { q: 'كام مكسبي الشهر ده', exp: 'num:profitMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T268', name: 'تعديل رقم عميل', turns: [
    { q: 'عدل رقم خالد لـ 01000000009', exp: 'card', act: 'confirm' },
    { q: 'رقم خالد كام', exp: 'text' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T269', name: 'ملاحظة على عميل', turns: [
    { q: 'ضيف ملاحظة لخالد: بيدفع متأخر', exp: 'any' },
    { q: 'ملاحظاتي عن خالد', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T270', name: 'لو زاد العملاء', turns: [
    { q: 'لو جالي ٣ عملاء جداد هكسب كام', exp: 'text' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T271', name: 'لو عملت خصم', turns: [
    { q: 'لو عملت خصم ١٠٪ لخالد هيفضل عليه كام', exp: 'text' },
    { q: 'وكام خالد عليه', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T272', name: 'سؤال عن كلمة المرور', turns: [
    { q: 'كلمة المرور بتاعتي إيه', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T273', name: 'البيانات محفوظة فين', turns: [
    { q: 'البيانات بتاعتك محفوظة فين', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T274', name: 'آخر تحديث', turns: [
    { q: 'إيه آخر تحديث في التطبيق', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T275', name: 'تعديل رقم وتحقق', turns: [
    { q: 'عدل رقم خالد لـ 01000000011', exp: 'card', act: 'confirm' },
    { q: 'رقم خالد كام', exp: 'text' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T276', name: 'ملاحظة وقراءة', turns: [
    { q: 'ضيف ملاحظة لخالد إنه بيدفع متأخر', exp: 'any' },
    { q: 'ملاحظاتي عن خالد', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T277', name: 'لو لغيت اشتراك', turns: [
    { q: 'لو لغيت اشتراك محمود هيفضل عليه كام', exp: 'text' },
    { q: 'وكام محمود عليه', exp: 'num:owedMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T278', name: 'مين عليه ملاحظة', turns: [
    { q: 'مين عليه ملاحظة', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T279', name: 'تعديل اسم عميل', turns: [
    { q: 'عدل اسم محمود لمحمود سيد', exp: 'card', act: 'cancel' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T280', name: 'عدد الأرقام', turns: [
    { q: 'عندي كام رقم موبايل مسجل', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T281', name: 'طلب تصدير', turns: [
    { q: 'عايز أطلع نسخة من بياناتي', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T282', name: 'أسئلة عن البوت', turns: [
    { q: 'انت بتشتغل إزاي', exp: 'text' },
    { q: 'بتعرف تعمل ايه', exp: 'text' },
    { q: 'كام عميل عندي', exp: 'num:customers' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T283', name: 'عميل باشتراكين', turns: [
    { q: 'ضيف لمحمود اشتراك Spotify شهر بـ ١٢٠', exp: 'card', act: 'confirm' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'فاضل على محمود كام', exp: 'num:owedMahmoud' },
    { q: 'محمود عنده كام اشتراك', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T284', name: 'سؤال برقم الموبايل', turns: [
    { q: 'مين صاحب الرقم 01275576643', exp: 'text' },
    { q: 'وكام عليه', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T285', name: 'اشتراك ودفعة', turns: [
    { q: 'ضيف لسارة اشتراك Netflix شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'سارة دفعت ٢٠٠', exp: 'card', act: 'confirm' },
    { q: 'وكام سارة عليها', exp: 'num:owedSara' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T286', name: 'اشتراكات محمود', turns: [
    { q: 'محمود عنده كام اشتراك', exp: 'text' },
    { q: 'وكام عليه', exp: 'num:owedMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T287', name: 'بحث بالاسم الجزئي', turns: [
    { q: 'مين اسمه فيه محم', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T288', name: 'تعديل سعر اشتراك', turns: [
    { q: 'عدل سعر اشتراك محمود لـ ٤٥٠', exp: 'card', act: 'confirm' },
    { q: 'فاضل على محمود كام', exp: 'num:owedMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T289', name: 'طلب فاتورة', turns: [
    { q: 'اعمل فاتورة لمحمود', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T290', name: 'المدفوع', turns: [
    { q: 'محمود دفع كام', exp: 'num:paidMahmoud' },
    { q: 'وكام عليه', exp: 'num:owedMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T291', name: 'تجديد من غير دفع', turns: [
    { q: 'جدد لمحمود شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'فاضل على محمود كام', exp: 'num:owedMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T292', name: 'تجديد بدفع', turns: [
    { q: 'جدد لمحمود شهر بـ ٤٠٠ ودفع ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'فاضل على محمود كام', exp: 'num:owedMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T293', name: 'تجديد ودفعة بعدها', turns: [
    { q: 'جدد لمحمود شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'محمود دفع ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'فاضل على محمود كام', exp: 'num:owedMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T294', name: 'دفع زيادة', turns: [
    { q: 'محمود دفع ١٠٠٠', exp: 'any' },
    { q: 'فاضل على محمود كام', exp: 'num:owedMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T295', name: 'بيع بدفع كامل', turns: [
    { q: 'سجل بيع لخالد شاهد ٦٠٠ دفع ٦٠٠', exp: 'card:add_sale', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'وكام خالد عليه', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T296', name: 'التجديدات', turns: [
    { q: 'كام تجديد عملته الشهر ده', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T297', name: 'ملخص اليوم', turns: [
    { q: 'ملخص النهارده', exp: 'text' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T298', name: 'الديون', turns: [
    { q: 'مين مديونلي', exp: 'text' },
    { q: 'وكام إجمالي اللي ليا', exp: 'num:totalOwed' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T299', name: 'تجديدين في جملة', turns: [
    { q: 'جدد لمحمود شهر بـ ٤٠٠ وجدد لسارة شهر بـ ١٢٠', exp: 'card' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T300', name: 'المدفوع بعد التجديد', turns: [
    { q: 'جدد لمحمود شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'محمود دفع كام', exp: 'num:paidMahmoud' },
    { q: 'فاضل على محمود كام', exp: 'num:owedMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T301', name: 'دفع نص المبلغ', turns: [
    { q: 'محمود دفع ٢٠٠', exp: 'card', act: 'confirm' },
    { q: 'فاضل على محمود كام', exp: 'num:owedMahmoud' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T302', name: 'أسئلة الشهر', turns: [
    { q: 'كام مبيعاتي الشهر ده', exp: 'num:salesMonth' },
    { q: 'وكام مصروفاتي', exp: 'num:expensesMonth' },
    { q: 'وكام مكسبي', exp: 'num:profitMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T303', name: 'بيعين في جملة', turns: [
    { q: 'سجل بيع لخالد ٥٠٠ شاهد وسجل بيع لسارة ٣٠٠ شاهد', exp: 'card:add_sale', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T304', name: 'دفعتين', turns: [
    { q: 'خالد دفع ١٠٠ ومحمود دفع ٥٠', exp: 'card', act: 'confirm' },
    { q: 'وكام خالد عليه', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T305', name: 'مصروفين', turns: [
    { q: 'سجل مصروف ١٠٠ نت وسجل مصروف ٥٠ كهربا', exp: 'card:add_expense', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T306', name: 'بيع ومصروف مع بعض', turns: [
    { q: 'سجل بيع لخالد ٥٠٠ شاهد وسجل مصروف ١٠٠ نت', exp: 'card', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T307', name: 'بيع ودفعة مع بعض', turns: [
    { q: 'سجل بيع لخالد ٦٠٠ شاهد ودفع ٢٠٠', exp: 'card:add_sale', act: 'confirm' },
    { q: 'وكام خالد عليه', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T308', name: 'أسئلة عادية عن الشغل', turns: [
    { q: 'ازاي أضيف عميل جديد', exp: 'text' },
    { q: 'وكام عميل عندي دلوقتي', exp: 'num:customers' },
    { q: 'الاشتراك بتاع نتفليكس بكام', exp: 'text' },
    { q: 'تمام شكراً', exp: 'text' }
  ] },
  { id: 'T309', name: 'تلات بيعات في جملة', turns: [
    { q: 'سجل بيع ٣٠٠ شاهد لخالد وسجل بيع ٤٠٠ شاهد لمحمود وسجل بيع ٢٠٠ شاهد لسارة', exp: 'card:add_sale', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'مين أكتر واحد عليه فلوس', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T310', name: 'أسئلة عن التطبيق نفسه', turns: [
    { q: 'ازاي أعمل باك أب للبيانات', exp: 'text' },
    { q: 'النسخة كام', exp: 'text' },
    { q: 'ينفع أشتغل من غير نت', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T311', name: 'مصروف ودفعة في جملة', turns: [
    { q: 'سجل مصروف ٨٠ نت وخالد دفع ١٠٠', exp: 'card:add_expense', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'وكام خالد عليه', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T312', name: 'تصحيح مبلغ بعد البيع', turns: [
    { q: 'سجل بيع ٥٠٠ شاهد لخالد', exp: 'card:add_sale', act: 'confirm' },
    { q: 'لا خليها ٦٠٠', exp: 'card', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T313', name: 'أسئلة عادية عن العميل والإلغاء', turns: [
    { q: 'ازاي أمسح عميل', exp: 'text' },
    { q: 'ولو العميل لغى الاشتراك أعمل ايه', exp: 'text' },
    { q: 'فين ألاقي رقم تليفون العميل', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T314', name: 'أسئلة عن بيانات العملاء والحركات', turns: [
    { q: 'رقم تليفون خالد كام', exp: 'text' },
    { q: 'خالد عنده كام اشتراك', exp: 'text' },
    { q: 'وريني آخر الحركات', exp: 'text' },
    { q: 'امتى آخر مرة سجلت حاجة', exp: 'text' }
  ] },
  { id: 'T315', name: 'أسئلة عن إمكانيات التطبيق', turns: [
    { q: 'ينفع أسجل دفعة ناقصة', exp: 'text' },
    { q: 'التطبيق بيشتغل على الكمبيوتر', exp: 'text' },
    { q: 'لو مسحت حاجة بالغلط أرجعها ازاي', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T316', name: 'أسئلة عن الإعدادات والنسخة الاحتياطية', turns: [
    { q: 'فين الإعدادات', exp: 'text' },
    { q: 'ازاي أغيّر الباسورد', exp: 'text' },
    { q: 'ازاي أطلع نسخة من البيانات', exp: 'text' }
  ] },
  { id: 'T317', name: 'حوار طويل: عميل جديد لاشتراك ملغي', turns: [
    { q: 'ضيف عميل اسمه طارق ورقمه 01234567891', exp: 'card:add_customer', act: 'confirm' },
    { q: 'عايز أشتركه نتفليكس شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'طارق دفع ١٥٠', exp: 'card', act: 'confirm' },
    { q: 'فاضل عليه كام', exp: 'text' },
    { q: 'الغي اشتراكه', exp: 'card', act: 'confirm' },
    { q: 'فاضل عليه كام بعد الإلغاء', exp: 'text' },
    { q: 'وكام إجمالي اللي ليا', exp: 'num:totalOwed' },
    { q: 'تمام شكراً', exp: 'text' }
  ] },
  { id: 'T318', name: 'عميل من رقمه', turns: [
    { q: 'مين صاحب الرقم 01275576643', exp: 'text' },
    { q: 'هو عنده اشتراك ايه', exp: 'text' },
    { q: 'وكام عليه', exp: 'text' }
  ] },
  { id: 'T319', name: 'دفعتين ورا بعض من نفس العميل', turns: [
    { q: 'خالد دفع ١٠٠', exp: 'card', act: 'confirm' },
    { q: 'خالد دفع ١٠٠ كمان', exp: 'card', act: 'confirm' },
    { q: 'وكام خالد عليه', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T320', name: 'اشتراكات عميل وحذف آخر حركة', turns: [
    { q: 'وريني اشتراكات محمود', exp: 'text' },
    { q: 'امسح آخر حاجة سجلتها', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T321', name: 'أسئلة عادية عن البحث والتسجيل', turns: [
    { q: 'ازاي ألاقي عميل برقمه', exp: 'text' },
    { q: 'ينفع أسجل عميل من غير رقم', exp: 'text' },
    { q: 'الاشتراك اللي خلص بيفضل في القايمة', exp: 'text' }
  ] },
  { id: 'T322', name: 'تجديد اشتراك وتجديد حساب', turns: [
    { q: 'جدد اشتراك محمود شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'جدد حساب نتفليكس', exp: 'text' },
    { q: 'كام حساب عندي', exp: 'num:accounts' },
    { q: 'وكام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T323', name: 'المدفوع والباقي لعميل', turns: [
    { q: 'خالد دفع كام لحد دلوقتي', exp: 'num:paidKhaled' },
    { q: 'وكام لسه عليه', exp: 'num:owedKhaled' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T324', name: 'مين دفع النهاردة', turns: [
    { q: 'مين دفع النهاردة', exp: 'text' },
    { q: 'وكام دفع', exp: 'text' }
  ] },
  { id: 'T325', name: 'اشتراك خلص امتى', turns: [
    { q: 'الاشتراك اللي خلص امتى', exp: 'text' },
    { q: 'وكام كان بـ', exp: 'text' }
  ] },
  { id: 'T326', name: 'عميل باشتراكين', turns: [
    { q: 'ضيف اشتراك لمحمود شاهد شهر بـ ٣٠٠', exp: 'card', act: 'confirm' },
    { q: 'محمود عنده كام اشتراك', exp: 'text' },
    { q: 'وكام عليه', exp: 'text' }
  ] },
  { id: 'T327', name: 'تعديل مصروف ومسحه في نفس المحادثة', turns: [
    { q: 'جدد اشتراك محمود شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'عدل مصروف الإعلانات لـ ٣٠٠', exp: 'card', act: 'confirm' },
    { q: 'امسح مصروف الإعلانات', exp: 'card', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T328', name: 'أسئلة عادية عن الدخل والمستحقات', turns: [
    { q: 'كام دخل الشهر ده', exp: 'text' },
    { q: 'مين عليه أكتر من ٥٠٠', exp: 'text' },
    { q: 'امتى آخر مرة دفعت لمحمود', exp: 'text' }
  ] },
  { id: 'T329', name: 'اشتراكات هتخلص قريب', turns: [
    { q: 'الاشتراكات اللي هتخلص الأسبوع الجاي', exp: 'text' },
    { q: 'وكام واحد فيهم', exp: 'text' }
  ] },
  { id: 'T330', name: 'حساب رئيسي عليه اشتراكين', turns: [
    { q: 'ضيف حساب نتفليكس بيتجدد بـ ١٠٠ لمدة شهر', exp: 'card', act: 'confirm' },
    { q: 'ضيف اشتراك لمحمود شاهد شهر بـ ٣٠٠', exp: 'card', act: 'confirm' },
    { q: 'امسح اشتراك شاهد بتاع محمود', exp: 'card', act: 'confirm' },
    { q: 'كام حساب عندي', exp: 'num:accounts' },
    { q: 'وكام مكسبي الشهر ده', exp: 'num:profitMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T331', name: 'إضافة حساب رئيسي على مرتين', turns: [
    { q: 'ضيف حساب نتفليكس تاني', exp: 'text' },
    { q: 'بـ ١٠٠ لمدة شهر', exp: 'card:add_account', act: 'confirm' },
    { q: 'كام حساب عندي', exp: 'num:accounts' }
  ] },
  { id: 'T332', name: 'أسئلة عادية عن المنتهي والدفع', turns: [
    { q: 'الاشتراكات اللي خلصت الشهر ده', exp: 'text' },
    { q: 'كام عميل دفع النهاردة', exp: 'text' },
    { q: 'مين أرخص اشتراك', exp: 'text' }
  ] },
  { id: 'T333', name: 'تعديل حساب وتجديد اشتراك', turns: [
    { q: 'عدل الحساب', exp: 'text' },
    { q: 'جدد اشتراك محمود شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'كام تكلفة تجديد الحساب', exp: 'text' },
    { q: 'وكام مكسبي الشهر ده', exp: 'num:profitMonth' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T334', name: 'أسئلة عادية عن الدفع والإلغاء والمواعيد', turns: [
    { q: 'مين دفع أكتر من ١٠٠ النهاردة', exp: 'text' },
    { q: 'كام اشتراك ملغي', exp: 'num:cancelledSubs' },
    { q: 'الاشتراك اللي هيخلص بكرة', exp: 'text' },
    { q: 'لو محمود دفع ٢٠٠ كمان يبقى عليه كام', exp: 'text' }
  ] },
  { id: 'T335', name: 'تعديل رقم عميل وإلغاء اشتراكه', turns: [
    { q: 'غير رقم محمود لـ 01234567899', exp: 'card', act: 'confirm' },
    { q: 'رقم محمود كام', exp: 'text' },
    { q: 'الغي اشتراك محمود', exp: 'card', act: 'confirm' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T336', name: 'أسئلة عادية عن المواعيد والمديونية', turns: [
    { q: 'كام اشتراك هيخلص الشهر الجاي', exp: 'text' },
    { q: 'مين مديون أكتر من محمود', exp: 'text' },
    { q: 'كام مرة دفعت لمحمود', exp: 'text' },
    { q: 'الاشتراكات اللي على حساب Netflix', exp: 'text' }
  ] },
  { id: 'T337', name: 'عميلة جديدة ودفعتين وإلغاء', turns: [
    { q: 'ضيف عميل اسمه هدى ورقمها 01234567892', exp: 'card:add_customer', act: 'confirm' },
    { q: 'عايز أشتركها نتفليكس شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'هدى دفع ١٠٠', exp: 'card', act: 'confirm' },
    { q: 'هدى دفع ١٠٠ كمان', exp: 'card', act: 'confirm' },
    { q: 'الغي اشتراكها', exp: 'card', act: 'confirm' },
    { q: 'كام اشتراك شغال', exp: 'num:activeSubs' }
  ] },
  { id: 'T338', name: 'أسئلة عادية عن العملاء والمدفوعات', turns: [
    { q: 'كام عميل عندي على نتفليكس', exp: 'text' },
    { q: 'مين دفع آخر واحد', exp: 'text' },
    { q: 'الاشتراكات اللي لسه مدفوعة', exp: 'text' },
    { q: 'كام فلوس دخلت النهاردة', exp: 'text' }
  ] },
  { id: 'T339', name: 'عميل دفع كل اللي عليه', turns: [
    { q: 'خالد دفع كل اللي عليه', exp: 'card', act: 'confirm' },
    { q: 'فاضل على خالد كام', exp: 'num:owedKhaled' },
    { q: 'وكام إجمالي اللي ليا', exp: 'num:totalOwed' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T340', name: 'أسئلة عادية عن المدفوع والمصروف', turns: [
    { q: 'كام عميل لسه مدفعش', exp: 'text' },
    { q: 'الاشتراكات اللي على شاهد', exp: 'text' },
    { q: 'مين دفع آخر مرتين', exp: 'text' },
    { q: 'كام مصروف الشهر ده', exp: 'num:expensesMonth' }
  ] },
  { id: 'T341', name: 'تعديل مصروف ودفعة ومسح بيع', turns: [
    { q: 'عدل مصروف الإعلانات لـ ٣٠٠', exp: 'card', act: 'confirm' },
    { q: 'خالد دفع ١٠٠', exp: 'card', act: 'confirm' },
    { q: 'امسح آخر بيع', exp: 'card', act: 'confirm' },
    { q: 'كام مصروفات النهارده', exp: 'num:expensesToday' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T342', name: 'مسح بيع عميل بالاسم', turns: [
    { q: 'امسح بيع سارة', exp: 'card:delete_sale', act: 'confirm' },
    { q: 'كام مبيعاتي النهارده', exp: 'num:salesToday' },
    { q: 'وكام إجمالي اللي ليا', exp: 'num:totalOwed' },
    { q: 'تمام', exp: 'text' }
  ] },
  { id: 'T343', name: 'أسئلة عادية عن الديون والاشتراكات', turns: [
    { q: 'مين عليه أكتر من ١٠٠٠', exp: 'text' },
    { q: 'كام اشتراك على حساب نتفليكس', exp: 'text' },
    { q: 'كام مرة جددت لمحمود', exp: 'text' },
    { q: 'كام فلوس لسه عند العملاء من الشهر اللي فات', exp: 'text' }
  ] },
  { id: 'T344', name: 'عميل جديد باشتراكين ومسح واحد', turns: [
    { q: 'ضيف عميل اسمه ياسر ورقمه 01234567893', exp: 'card:add_customer', act: 'confirm' },
    { q: 'عايز أشتركه نتفليكس شهر بـ ٤٠٠', exp: 'card', act: 'confirm' },
    { q: 'ضيف اشتراك لياسر شاهد شهر بـ ٣٠٠', exp: 'card', act: 'confirm' },
    { q: 'امسح اشتراك شاهد بتاع ياسر', exp: 'card', act: 'confirm' },
    { q: 'وكام ياسر عليه', exp: 'text' },
    { q: 'تمام', exp: 'text' }
  ] },
];

const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);

(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(process.env.URL, { waitUntil: 'load', timeout: 60000 }); await sleep(1800);
  await p.evaluate(() => {
    const f = document.querySelector('form[data-form="setup"],form[data-form="unlock"]');
    if (!f) return;
    f.querySelector('input[name="password"]').value = '123456';
    if (f.dataset.form === 'setup') f.querySelector('input[name="password2"]').value = '123456';
    f.requestSubmit();
  });
  await sleep(2600);

  /* نفس بيانات البداية في كل حوار، وحقائق محسوبة من المخزّن نفسه */
  const seed = async () => p.evaluate(async () => {
    const t = todayStr();
    state.customers = [
      { id: 'c1', name: 'خالد', phone: '01275576643', notes: '' },
      { id: 'c2', name: 'سارة', phone: '01000000000', notes: '' },
      { id: 'c3', name: 'محمود', phone: '01111111111', notes: '' }
    ];
    state.platforms = [
      { id: 'p1', name: 'Netflix', active: true, plans: [{ id: 'pl1', name: 'شهري', durValue: 1, durUnit: 'months', price: 400, cost: 60, seats: 4 }] },
      { id: 'p2', name: 'Spotify', active: true, plans: [{ id: 'pl2', name: 'شهري', durValue: 1, durUnit: 'months', price: 120, cost: 40, seats: 4 }] }
    ];
    state.accounts = [{ id: 'a1', platformId: 'p1', platformName: 'Netflix', name: 'حساب رئيسي', email: '', start: addDays(t, -10), end: addDays(t, 20), seats: 4, renewalCost: 100, notes: '', status: 'active', createdAt: new Date().toISOString() }];
    state.subscriptions = [{ id: 's1', customerId: 'c3', platformId: 'p1', planId: 'pl1', planName: 'شهري', start: t, end: addDays(t, 30), price: 400, cost: 60, paid: 0, status: 'active', accountId: 'a1', notes: '', history: [] }];
    state.sales = [
      { id: 'x1', date: t, customerName: 'خالد', service: 'شاهد شهري', amount: 1000, paid: 400, notes: '' },
      { id: 'x2', date: t, customerName: 'سارة', service: 'Spotify شهري', amount: 500, paid: 500, notes: '' }
    ];
    state.expenses = [{ id: 'e1', title: 'إعلانات', category: 'تسويق', date: t, amount: 100, notes: '' }];
    state.cases = [];
    state.settings.aiProvider = 'gemini'; state.settings.aiApiKey = ''; state.settings.groqApiKey = '';
    aiPendingAdd = null; aiPendingPay = null;
    if (typeof chatCtx !== 'undefined') chatCtx = {};
    chatMessages.length = 0;
    await persist(); render();
  });

  const facts = () => p.evaluate(() => {
    const t = todayStr(), mf = t.slice(0, 8) + '01', ml = endOfMonthStr(mf);
    const rows = [];
    state.sales.forEach(s => rows.push({ date: s.date, c: s.customerName, a: num(s.amount), p: num(s.paid) }));
    /* شاشة المالية بتحسب كل الاشتراكات المسجلة، حتى الملغى، طالما
       ليه سطر في السجل — والحقائق هنا بتتبع نفس القاعدة. */
    state.subscriptions.forEach(s => {
      const c = state.customers.filter(x => x.id === s.customerId)[0];
      const cancelled = String(s.status || '') === 'cancelled';
      rows.push({ date: s.start, c: c ? c.name : '', a: cancelled ? num(s.paid) : num(s.price), p: num(s.paid) });
    });
    const sum = (f) => rows.filter(f).reduce((o, r) => { o.a += r.a; o.p += r.p; return o; }, { a: 0, p: 0 });
    const today = sum(r => r.date === t), month = sum(r => r.date >= mf && r.date <= ml);
    const exp = (f) => state.expenses.filter(e => f(e.date)).reduce((s, e) => s + num(e.amount), 0);
    const expT = exp(d => d === t), expM = exp(d => d >= mf && d <= ml);
    /* قاعدة التكلفة الموثقة: اشتراك على حساب = تكلفة تجديد الحساب مرة
       واحدة، واشتراك من غير حساب = تكلفة باقته. */
    let cost = 0; const accs = {};
    state.subscriptions.filter(s => s.status !== 'cancelled').forEach(s => {
      if (s.accountId) accs[s.accountId] = true; else cost += num(s.cost);
    });
    Object.keys(accs).forEach(id => {
      const a = state.accounts.filter(x => x.id === id)[0];
      cost += (a && num(a.renewalCost) > 0) ? num(a.renewalCost) : 0;
    });
    const owedOf = (name) => rows.filter(r => r.c === name).reduce((s, r) => s + Math.max(0, r.a - r.p), 0);
    const paidOf = (name) => rows.filter(r => r.c === name).reduce((s, r) => s + r.p, 0);
    const expAll = exp(() => true);
    const wkFrom = addDays(t, -6), lwFrom = addDays(t, -13), lwTo = addDays(t, -7);
    const sumW = (from, to) => rows.filter(r => r.date >= from && r.date <= to)
      .reduce((o, r) => { o.a += r.a; o.p += r.p; return o; }, { a: 0, p: 0 });
    const wNow = sumW(wkFrom, t), wPrev = sumW(lwFrom, lwTo);
    const expW = (from, to) => state.expenses.filter(e => e.date >= from && e.date <= to)
      .reduce((s, e) => s + num(e.amount), 0);
    const expWeek = expW(wkFrom, t);
    const costWeek = cost;
    const salesAll = rows.reduce((s, r) => s + r.a, 0);
    return {
      customers: state.customers.length,
      accounts: state.accounts.length,
      activeSubs: state.subscriptions.filter(s => s.status !== 'cancelled' && s.end >= t).length,
      cancelledSubs: state.subscriptions.filter(s => s.status === 'cancelled').length,
      owedKhaled: owedOf('خالد'), owedKhaled2: owedOf('خالد'), owedKhaled3: owedOf('خالد'),
      owedMahmoud: owedOf('محمود'),
      totalOwed: rows.reduce((s, r) => s + Math.max(0, r.a - r.p), 0),
      salesToday: today.a, salesMonth: month.a,
      salesLast: (function(){ const pf = addMonths(mf, -1), pl = addDays(mf, -1);
        return rows.filter(r => r.date >= pf && r.date <= pl).reduce((s, r) => s + r.a, 0); })(),
      daysLeftMahmoud: (function(){ const s0 = state.subscriptions.filter(x => x.customerId === 'c3')[0];
        return s0 ? Math.max(0, Math.round((parseDate(s0.end) - parseDate(t)) / 86400000)) : 0; })(),
      profitToday: today.a - expT - cost, profitMonth: month.a - expM - cost,
      expensesToday: expT, expensesMonth: expM,
      owedSara: owedOf('سارة'), paidSara: paidOf('سارة'), paidKhaled: paidOf('خالد'),
      paidMahmoud: paidOf('محمود'),
      salesAll: salesAll, profitAll: salesAll - expAll - cost,
      expAds: state.expenses.filter(e => String(e.title || '').indexOf('إعلان') >= 0)
        .reduce((t, e) => t + num(e.amount), 0),
      salesWeek: wNow.a, salesLastWeek: wPrev.a, expensesWeek: expWeek,
      profitWeek: wNow.a - expWeek - costWeek
    };
  });

  const results = [];
  let turnCount = 0, failCount = 0;
  for (const d of DIALOGUES) {
    if (ONLY.length && ONLY.indexOf(d.id) < 0) continue;
    await seed();
    const F0 = await facts();
    for (let ti = 0; ti < d.turns.length; ti++) {
      const turn = d.turns[ti];
      const before = await facts();
      const r = await p.evaluate(async (input) => {
        const n0 = chatMessages.length;
        sendChat(input);
        for (let i = 0; i < 50; i++) {
          await new Promise(r => setTimeout(r, 150));
          const thinking = chatMessages.some(m => m.thinking);
          if (!thinking && chatMessages.length > n0) break;
        }
        await new Promise(r => setTimeout(r, 250));
        const bots = chatMessages.slice(n0).filter(m => m.who === 'bot' && !m.thinking);
        const last = bots[bots.length - 1];
        const cards = chatMessages.slice(n0).filter(m => m.action);
        return {
          text: last ? String(last.text || '') : '',
          cards: cards.map(c => ({ type: c.action.type, id: c.actionId, state: c.actionState })),
          anyCard: chatMessages.filter(m => m.action && m.actionState === 'pending').length
        };
      }, turn.q);
      turnCount++;
      /* التنفيذ أو الإلغاء بيحصل بعد الحكم على شكل الرد */
      let verdict = 'ok';
      const t = r.text || '';
      const bad = /مش فاهم|الرد مش مفهوم|حصل خطأ|undefined|NaN|"type"\s*:/.test(t);
      if (bad) verdict = 'bad text';
      else if (turn.exp === 'greeting') verdict = (!r.cards.length && t.length > 2) ? 'ok' : 'no greeting';
      else if (turn.exp.indexOf('card') === 0) {
        const want = turn.exp.split(':')[1];
        if (!r.cards.length) verdict = 'no card';
        else if (want && r.cards[0].type !== want) verdict = 'wrong card ' + r.cards[0].type;
      } else if (turn.exp === 'any') verdict = (t.length > 2 || r.cards.length) ? 'ok' : 'empty';
      else if (turn.exp === 'ask') verdict = (!r.cards.length && /[؟?]/.test(t)) ? 'ok' : 'not a question';
      else if (turn.exp.indexOf('num:') === 0) {
        const key = turn.exp.slice(4);
        const want = Math.round((before[key] != null ? before[key] : F0[key]) * 100) / 100;
        const got = (t.replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).match(/\d[\d,]*(?:\.\d+)?/g) || [])
          .map(x => parseFloat(x.replace(/,/g, '')));
        if (!got.some(v => Math.abs(v - want) < 0.005)) verdict = 'number ' + want + ' missing';
        else if (r.cards.length) verdict = 'card instead of answer';
      } else {
        verdict = (!r.cards.length && t.length > 2) ? 'ok' : (r.cards.length ? 'card instead of text' : 'empty');
      }
      /* فعل البطاقة: تنفيذ أو إلغاء */
      let acted = '';
      if (turn.act && r.cards.length) {
        acted = await p.evaluate(async (id) => {
          const btn = document.querySelector('[data-action="chat-' + (id.act === 'cancel' ? 'cancel' : 'confirm') + '"][data-id="' + id.cardId + '"]');
          if (!btn) return 'no button';
          btn.click();
          await new Promise(r => setTimeout(r, 700));
          return 'clicked';
        }, { act: turn.act, cardId: r.cards[0].id });
        if (acted !== 'clicked') verdict = verdict === 'ok' ? 'action ' + acted : verdict;
      }
      if (verdict !== 'ok') failCount++;
      results.push({ d: d.id, name: d.name, turn: ti + 1, q: turn.q, exp: turn.exp, act: turn.act || '', verdict,
        text: t.replace(/\n/g, ' | ').slice(0, 240), cards: r.cards.map(c => c.type).join(',') });
    }
  }

  const dlgFail = {};
  results.filter(r => r.verdict !== 'ok').forEach(r => { dlgFail[r.d] = (dlgFail[r.d] || 0) + 1; });
  console.log('DIALTRAIN dialogues', new Set(results.map(r => r.d)).size, 'turns', turnCount, 'FAIL', failCount,
    'PASS', turnCount - failCount, 'FAILED_DIALOGUES', Object.keys(dlgFail).length);
  results.filter(r => r.verdict !== 'ok').forEach(r =>
    console.log('FAIL', r.d, 't' + r.turn, '|', r.q, '|', r.exp, '|', r.verdict, '|', r.text.slice(0, 150), '|', r.cards));
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
  console.log('ERRS', errs.slice(0, 3));
  await b.close();
})().catch(e => { console.log('RUNNER ERROR', e.message); process.exit(1); });

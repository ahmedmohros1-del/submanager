/* الفورم مايحجزش دفع من نفسه.
   اشتراك جديد: خانة «دفع ✅» كانت متعلمة افتراضياً، فأي حفظ بيسجل تحصيل
   محدش كتبه. التجديد: خانة المدفوع كانت متعبّية بالسعر + الباقي القديم.
   الاتنين بقوا صفر لحد ما أحمد يكتب اللي اتدفع فعلاً. */
(function(){
  if(typeof window === "undefined") return;

  /* الملف ده بيتحمّل قبل app4.js، فبنلف الدوال بعد ما الصفحة تخلص تحميل */
  function wrap(){
  if(typeof subForm === "function" && !subForm.__smWrapped){
    var origSub = subForm;
    window.subForm = function(sub){
      var out = origSub.apply(this, arguments);
      try{
        /* اشتراك جديد بس. التعديل بيعرض حالة الدفع الحقيقية زي ما هي. */
        if(!sub){
          var cb = document.querySelector('form[data-form="sub"] input[name="paid"]');
          if(cb) cb.checked = false;
        }
      }catch(e){}
      return out;
    };
  }

  if(typeof renewForm === "function" && !renewForm.__smWrapped){
    var origRenew = renewForm;
    window.renewForm = function(){
      var out = origRenew.apply(this, arguments);
      try{
        var paid = document.querySelector('#rnPaid');
        if(paid){
          paid.value = "0";
          /* سطر الإجمالي المستحق بيفضل زي ما هو، بس بنوضّح إن المدفوع صفر */
          var due = document.querySelector('#rnDue');
          if(due && due.textContent.indexOf("لسه مسجل صفر") < 0){
            due.textContent += " — لسه مسجل صفر، اكتب اللي اتدفع فعلاً.";
          }
        }
      }catch(e){}
      return out;
    };
    try{ window.renewForm.__smWrapped = true; }catch(e){}
  }
  }

  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", wrap);
  }else{
    wrap();
  }
})();

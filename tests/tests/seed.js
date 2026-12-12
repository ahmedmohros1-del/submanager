/* بيانات البداية لكل الرنرز (corpusrun.js و dialrun.js) — نسخة واحدة
   عشان الحالتين يتقاسوا على نفس المحل.
   - خالد: عميل عنده اشتراك Netflix وبيع عليه باقي (500 مدفوع 200).
   - سارة: عميلة عندها اشتراك Spotify متسدد بالكامل وبيع متسدد بالكامل.
   - محمود: عميل من غير أي اشتراك، وعليه باقي بيع شاهد (300 مدفوع 100)
     — دي حالة القرار: الدفعة بتتخصم من باقي المبيعات.
   - حسن: عميل من غير اشتراك ومن غير أي باقي — الدفعة عليه تتسأل الأول. */
window.__seed = async function(){
  const t = todayStr();
  state.customers=[{id:'c1',name:'خالد',phone:'01275576643',notes:''},
                   {id:'c2',name:'سارة',phone:'01000000000',notes:''},
                   {id:'c3',name:'محمود',phone:'01111111111',notes:''},
                   {id:'c4',name:'حسن',phone:'01122233344',notes:''}];
  state.platforms=[{id:'p1',name:'Netflix',active:true,plans:[{id:'pl1',name:'شهري',durValue:1,durUnit:'months',price:400,cost:100,seats:4}]},
                   {id:'p2',name:'Spotify',active:true,plans:[{id:'pl2',name:'شهري',durValue:1,durUnit:'months',price:100,cost:40,seats:4}]}];
  state.accounts=[{id:'a1',platformId:'p1',platformName:'Netflix',name:'حساب رئيسي',email:'',start:addDays(t,-20),end:addDays(t,3),seats:4,renewalCost:100,notes:'',status:'active',createdAt:new Date().toISOString()}];
  state.subscriptions=[{id:'s1',customerId:'c1',platformId:'p1',planId:'pl1',planName:'شهري',start:addDays(t,-5),end:addDays(t,25),price:400,cost:100,paid:100,status:'active',accountId:'a1',notes:'',history:[]},
                       {id:'s2',customerId:'c2',platformId:'p2',planId:'pl2',planName:'شهري',start:addDays(t,-30),end:addDays(t,-2),price:100,cost:40,paid:100,status:'active',accountId:null,notes:'',history:[]}];
  state.sales=[{id:'x1',date:addDays(t,-1),customerName:'خالد',service:'Netflix شهري',amount:500,paid:200,notes:''},
               {id:'x2',date:addDays(t,-3),customerName:'سارة',service:'Spotify شهري',amount:200,paid:200,notes:''},
               {id:'x3',date:addDays(t,-6),customerName:'محمود',service:'شاهد شهري',amount:300,paid:100,notes:''}];
  state.expenses=[{id:'e1',title:'إعلانات',category:'تسويق',date:addDays(t,-2),amount:150,notes:''}];
  aiPendingAdd = null;
  aiPendingPay = null;
  if (typeof chatCtx !== 'undefined') chatCtx = {};
  await persist(); render();
};

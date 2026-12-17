const MENU_PLAN_KEY = 'plating.menu-plan.v1';
const MENU_CATEGORIES = ['side','salad'];
const DELIVERY_WEEKDAYS = {side:[1,4],salad:[1,3,5]};
const DELIVERY_DAY_NAMES = ['일','월','화','수','목','금','토'];
const PLAN_WEEK_COUNT = 4;
const PLAN_DAY_COUNT = PLAN_WEEK_COUNT*7;
const baseMenuProducts = new Map(PRODUCTS.map(product=>[product.id,product]));
const menuProducts = new Map();

function isDeliveryDate(date,category){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
 const parsed = new Date(date+'T00:00:00Z');
 const weekdays = category?DELIVERY_WEEKDAYS[category]??[]:SHIPPING_DAYS;
 return weekdays.includes(parsed.getUTCDay())&&parsed.toISOString().slice(0,10)===date&&
  (!category||parsed.getUTCDate()<=PLAN_DAY_COUNT);
}

function menuProductDetails(item){
 const original = baseMenuProducts.get(item.id);
 return {...(original?.name===item.name?original:{allergens:[]}),...item};
}

function normalizeMenuPlan(data){
 const catalog = new Map(baseMenuProducts);
 const edited = new Map();
 for(const item of Array.isArray(data?.items)?data.items:[]){
  if(!item||typeof item.id!=='string'||!/^[-a-z0-9]+$/.test(item.id)||!MENU_CATEGORIES.includes(item.category))continue;
  const original = baseMenuProducts.get(item.id);
  if(original&&original.category!==item.category)continue;
  const name = typeof item.name==='string'?item.name.trim():'';
  if(!name||!Number.isSafeInteger(item.price)||item.price<0)continue;
  const saved = {id:item.id,category:item.category,name,price:item.price};
  catalog.set(item.id,saved);
  edited.set(item.id,saved);
 }

 const months = {};
 for(const [month,days] of Object.entries(data?.months??{})){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))continue;
  months[month] = {};
  for(const [date,groups] of Object.entries(days??{})){
   if(date.slice(0,7)!==month||!isDeliveryDate(date))continue;
   const entry = {};
   for(const category of MENU_CATEGORIES){
    if(Array.isArray(groups?.[category])){
     const ids = groups[category].filter(id=>catalog.get(id)?.category===category);
     if(ids.length)entry[category] = [...new Set(ids)];
    }
   }
   if(Object.keys(entry).length)months[month][date]=entry;
  }
 }
 return {items:[...edited.values()],months};
}

function readMenuPlan(){
 try{
  const saved = localStorage.getItem(MENU_PLAN_KEY);
  if(saved)return normalizeMenuPlan(JSON.parse(saved));
 }catch{}
 return normalizeMenuPlan(globalThis.PLATING_MENU_DATA);
}

let menuPlan = readMenuPlan();

function loadMenuProducts(){
 menuProducts.clear();
 for(const [id,product] of baseMenuProducts)menuProducts.set(id,product);
 for(const item of menuPlan.items)menuProducts.set(item.id,menuProductDetails(item));
}

function refreshMenuPlan(){
 const plan = readMenuPlan();
 if(JSON.stringify(plan)===JSON.stringify(menuPlan))return;
 menuPlan=plan;
 loadMenuProducts();
 window.dispatchEvent(new Event('plating-menu-change'));
}

function updateMenuPlan(change){
 const plan = readMenuPlan();
 if(change(plan)===false)return false;
 localStorage.setItem(MENU_PLAN_KEY,JSON.stringify(plan));
 refreshMenuPlan();
 return true;
}

function menuForDate(date,category='salad'){
 if(!isDeliveryDate(date,category))return [];
 const month = menuPlan.months[date.slice(0,7)];
 return month?month[date]?.[category]??[]:sampleMenuForDate(date,category);
}

loadMenuProducts();
window.addEventListener('storage',event=>{
 if(event.key===null||event.key===MENU_PLAN_KEY)refreshMenuPlan();
});

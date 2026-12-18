/* 장바구니와 예약 내역은 브라우저에 저장합니다. */
const ORDER_STORAGE_KEY = 'plating.orders.v1';
const LEGACY_STORAGE_KEY = 'plating.subscriptions.v1';
const ORDER_CATEGORIES = MENU_CATEGORIES;
const RESERVATION_START_DAY = 1;
const RESERVATION_END_DAY = 28;
const SIDE_SCHEDULES = {twice:DELIVERY_WEEKDAYS.side,monday:[1],thursday:[4]};
const ONCE_WEEKLY_DISCOUNT = 10;
const SIDE_TWICE_WEEKLY_DISCOUNT = 20;
const REGULAR_DISCOUNT = 15;
const LARGE_PORTION_SURCHARGE = 30;
const shopProducts = menuProducts;
const shopDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
const dateLabel = new Intl.DateTimeFormat('ko-KR',{timeZone:'UTC',month:'long',day:'numeric',weekday:'short'});
const monthLabel = new Intl.DateTimeFormat('ko-KR',{timeZone:'UTC',year:'numeric',month:'long'});
const byId = id => document.getElementById(id);
const orderDays = byId('order-days');
const planForm = byId('order-plan-form');
const planSummary = byId('order-plan-summary');
const cartItems = byId('order-cart-items');
const checkout = byId('checkout-dialog');
const checkoutForm = byId('checkout-form');
const mobileCart = byId('mobile-cart-dialog');
const cartPanel = byId('order-cart');
const cartDock = byId('order-cart-dock');
const mobileLayout = matchMedia('(max-width: 1080px)');
const checkoutAddressSelect = byId('checkout-address-select');
let orderCategory = 'side';
let shownWindow = orderWindow();
let bookingView = false;
let checkedAllergens = [];
let editSession = null;
let checkoutAddressId = 'default';
let checkoutContact = null;
let pendingDeliveryAction = null;
let pendingDeletion = null;
let shopState = loadShop();
let legacyOrders = loadLegacyOrders();
let planChoices = choicesForCart(shopState.cart,orderWindow());

byId('order-allergen-options').innerHTML = ALLERGENS.map(name =>
 `<label><input type="checkbox" value="${name}">${name}</label>`
).join('');
byId('cart-portion-note').textContent = `양 1.5배 · 가격 ${LARGE_PORTION_SURCHARGE}% 추가`;

function isoDate(date){
 return date.toISOString().slice(0,10);
}

function monthOf(value){
 return new Date(value.slice(0,7)+'-01T00:00:00Z');
}

function shiftDate(value,days){
 const date = new Date(value+'T00:00:00Z');
 date.setUTCDate(date.getUTCDate()+days);
 return isoDate(date);
}

function orderWindow(now=new Date()){
 const today = shopDate.format(now);
 const [year,month] = today.split('-').map(Number);
 const opensOn = isoDate(new Date(Date.UTC(year,month-1,RESERVATION_START_DAY)));
 const closesOn = isoDate(new Date(Date.UTC(year,month-1,RESERVATION_END_DAY)));
 const firstDay = isoDate(new Date(Date.UTC(year,month,1)));
 const lastDay = isoDate(new Date(Date.UTC(year,month+1,0)));
 return {today,opensOn,closesOn,firstDay,lastDay,isOpen:today>=opensOn&&today<=closesOn};
}

function isInDeliveryMonth(date,{firstDay,lastDay}){
 return date>=firstDay&&date<=lastDay;
}

function canChangeReservation(range){
 return bookingView&&range.isOpen&&(!editSession||editSession.firstDay===range.firstDay);
}

function formatDay(date){
 return dateLabel.format(new Date(date+'T00:00:00Z'));
}

function cartKey(date,id){
 return date+':'+id;
}

function activeCart(){
 return editSession?editSession.items:shopState.cart;
}

function cleanCart(items,range=orderWindow()){
 const valid = new Map();
 for(const item of items){
  if(!item||!isInDeliveryMonth(item.date,range))continue;
  const product = shopProducts.get(item.id);
  if(!product||!ORDER_CATEGORIES.includes(product.category)||!menuForDate(item.date,product.category).includes(item.id))continue;
  valid.set(cartKey(item.date,item.id),{id:item.id,date:item.date,portion:item.portion===1.5?1.5:1});
 }
 return [...valid.values()];
}

function loadShop(){
 try{
  const data = JSON.parse(localStorage.getItem(ORDER_STORAGE_KEY)||'{}');
  const previousCart = Array.isArray(data.cart)?data.cart:[];
  const cart = cleanCart(previousCart);
  return {
   cart,
   orders:Array.isArray(data.orders)?data.orders.filter(order=>order?.id&&Array.isArray(order.items)):[],
   removed:cart.length<previousCart.length
  };
 }catch{
  return {cart:[],orders:[],removed:false};
 }
}

function loadLegacyOrders(){
 try{
  const data = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY)||'[]');
  return Array.isArray(data)?data.filter(order=>order?.id&&Array.isArray(order.schedule)):[];
 }catch{
  return [];
 }
}

function saveShop(next){
 try{
  localStorage.setItem(ORDER_STORAGE_KEY,JSON.stringify({cart:next.cart,orders:next.orders}));
  shopState = next;
  return true;
 }catch{
  return false;
 }
}

function updateCart(items,message,focusKey){
 if(editSession){
  editSession.items = items;
 }else if(!saveShop({...shopState,cart:items})){
  shopState.cart = items;
  byId('cart-error').textContent = '브라우저 저장소를 사용할 수 없어 새로고침하면 장바구니가 지워질 수 있습니다.';
 }
 renderOrder(focusKey);
 byId('cart-status').textContent = message;
}

function orderItemProduct(item){
 const product = shopProducts.get(item.id);
 const saved = editSession?.originalItems.get(cartKey(item.date,item.id));
 return saved?{...product,name:saved.name??product.name,price:saved.unitPrice??product.price,...(product.category==='side'?{weight:saved.weight}:{})}:product;
}

function itemPrice(item){
 const saved = editSession?.originalItems.get(cartKey(item.date,item.id));
 const savedPrice = saved?.regularPrice??saved?.price;
 if(saved?.portion===item.portion&&Number.isFinite(savedPrice))return savedPrice;
 const base = saved?.unitPrice??shopProducts.get(item.id).price;
 return item.portion===1.5?Math.round(base*(100+LARGE_PORTION_SURCHARGE)/100):base;
}

function cartAmount(items){
 return items.reduce((total,item)=>total+itemPrice(item),0);
}

function deliveryCount(items){
 return new Set(items.map(item=>item.date)).size;
}

function categoryItems(items,category){
 return items.filter(item=>shopProducts.get(item.id)?.category===category);
}

function planWeekdays(category,schedule){
 return category==='side'?SIDE_SCHEDULES[schedule]??SIDE_SCHEDULES.twice:DELIVERY_WEEKDAYS.salad;
}

function planDates(range,category,{period,week,schedule}){
 const trial = period==='trial';
 if(trial&&(!Number.isInteger(week)||week<1||week>PLAN_WEEK_COUNT))return [];
 const offset = trial?(week-1)*7:0;
 const weekdays = planWeekdays(category,schedule);
 return Array.from({length:trial?7:PLAN_DAY_COUNT},(_,index)=>shiftDate(range.firstDay,offset+index))
  .filter(date=>weekdays.includes(new Date(date+'T00:00:00Z').getUTCDay()));
}

function cartPlan(items,category,range){
 const dates = [...new Set(categoryItems(items,category).map(item=>item.date))].sort();
 if(!dates.length)return null;
 const weeks = new Set(dates.map(date=>Math.ceil(Number(date.slice(8))/7)));
 const weekdays = new Set(dates.map(date=>new Date(date+'T00:00:00Z').getUTCDay()));
 const schedule = category==='side'&&weekdays.size===1?(weekdays.has(1)?'monday':'thursday'):'twice';
 const choice = {period:weeks.size===1?'trial':'regular',week:Math.min(...weeks),schedule};
 const expected = planDates(range,category,choice);
 return expected.length===dates.length&&expected.every((date,index)=>date===dates[index])?{category,...choice,dates}:null;
}

function emptyPlanChoice(){
 return {period:'',week:0,schedule:''};
}

function choicesForCart(items,range){
 return Object.fromEntries(ORDER_CATEGORIES.map(category=>[
  category,cartPlan(items,category,range)??emptyPlanChoice()
 ]));
}

function planLabel({period,week}){
 return period==='trial'?`1주 체험 · ${week}주차`:'4주 정기배송';
}

function matchingPlan(plan,plans){
 return plans.find(saved=>saved?.category===plan.category&&saved.period===plan.period&&
  Array.isArray(saved.dates)&&saved.dates.length===plan.dates.length&&
  saved.dates.every((date,index)=>date===plan.dates[index]));
}

function savedPlansForEdit(order,range){
 const saved = Array.isArray(order.plans)?order.plans:[];
 return ORDER_CATEGORIES.map(category=>cartPlan(order.items,category,range)).filter(Boolean).map(plan=>{
  const rate = matchingPlan(plan,saved)?.discountRate;
  return {...plan,discountRate:Number.isInteger(rate)&&rate>=0&&rate<=100?rate:0};
 });
}

function discountFor(amount,rate){
 return Math.round(amount*rate/100);
}

function pricePlan(items,plan){
 const previous = plan&&editSession?matchingPlan(plan,editSession.originalPlans):null;
 let discountRate = 0;
 if(previous)discountRate=previous.discountRate;
 else if(plan?.period==='regular'){
  discountRate=plan.category==='side'?(plan.schedule==='twice'?SIDE_TWICE_WEEKLY_DISCOUNT:ONCE_WEEKLY_DISCOUNT):REGULAR_DISCOUNT;
 }
 const regularTotal = cartAmount(items);
 const discount = discountFor(regularTotal,discountRate);
 return {regularTotal,discount,discountRate,total:regularTotal-discount};
}

function cartPricing(items,range){
 const groups = ORDER_CATEGORIES.map(category=>{
  const group = categoryItems(items,category);
  const plan = cartPlan(group,category,range);
  return {category,items:group,plan,...pricePlan(group,plan)};
 }).filter(group=>group.items.length);
 const regularTotal = groups.reduce((sum,group)=>sum+group.regularTotal,0);
 const discount = groups.reduce((sum,group)=>sum+group.discount,0);
 return {groups,regularTotal,discount,total:regularTotal-discount};
}

function pricingBreakdown(pricing,showTotal=false){
 const {regularTotal,discount,discountRate,total} = pricing;
 const rateLabel = discountRate?` (${discountRate}%)`:'';
 const savings = discount||discountRate?`<div><dt>정상가</dt><dd>${money(regularTotal)}</dd></div>
  <div class="order-price-saving"><dt>할인액${rateLabel}</dt><dd>−${money(discount)}</dd></div>`:'';
 if(!savings&&!showTotal)return '';
 return `<dl class="order-price-breakdown">${savings}
  ${showTotal?`<div class="order-price-final"><dt>최종 금액</dt><dd>${money(total)}</dd></div>`:''}</dl>`;
}

function pricedReservationItems(groups){
 return groups.flatMap(group=>{
  let subtotal = 0;
  let runningDiscount = 0;
  // 날짜별 배송 금액의 합계가 플랜 할인 후 금액과 일치하도록 원 단위 할인액을 누적 배분합니다.
  return group.items.map(item=>{
   const product = orderItemProduct(item);
   const regularPrice = itemPrice(item);
   subtotal+=regularPrice;
   const nextDiscount = discountFor(subtotal,group.discountRate);
   const price = regularPrice-(nextDiscount-runningDiscount);
   runningDiscount=nextDiscount;
   const weight = product.category==='side'&&Number.isSafeInteger(product.weight)&&product.weight>0?{weight:product.weight}:{};
   return {...item,name:product.name,category:product.category,unitPrice:product.price,regularPrice,price,...weight};
  });
 });
}

function planPreview(range){
 const choice = planChoices[orderCategory];
 const trial = choice.period==='trial';
 const fixedSchedule = trial||orderCategory==='salad';
 if(!choice.period||(trial&&!choice.week)||(!fixedSchedule&&(!choice.schedule||choice.schedule==='once')))return null;
 const plan = {...choice,category:orderCategory,schedule:fixedSchedule?'twice':choice.schedule};
 const dates = planDates(range,orderCategory,plan);
 const current = new Map(categoryItems(activeCart(),orderCategory).map(item=>[cartKey(item.date,item.id),item]));
 const missing = [];
 const items = dates.flatMap(date=>{
  const menu = menuForDate(date,orderCategory);
  if(!menu.length)missing.push(date);
  return menu.map(id=>current.get(cartKey(date,id))??{id,date,portion:1});
 });
 const unchanged = items.length===current.size&&items.every(item=>current.has(cartKey(item.date,item.id)));
 return {dates,items,missing,unchanged,pricing:pricePlan(items,{...plan,dates})};
}

function renderPlan(preview){
 const {period,schedule} = planChoices[orderCategory];
 const trial = period==='trial';
 const side = orderCategory==='side';
 const once = !!schedule&&schedule!=='twice';
 for(const option of planForm.elements.period)option.checked=option.value===period;
 planForm.elements.frequency.value=once?'once':schedule;
 planForm.elements.weekday.value=once&&schedule!=='once'?schedule:'';
 byId('order-side-frequency').hidden=!side||period!=='regular';
 byId('order-side-weekday').hidden=!side||period!=='regular'||!once;
 const cadence = byId('order-plan-cadence');
 cadence.hidden=!period||(side&&!trial&&schedule!=='twice');
 const weekdayNames = planWeekdays(orderCategory,trial?'twice':schedule).map(day=>DELIVERY_DAY_NAMES[day]).join('·');
 cadence.textContent=trial?`선택한 주 ${weekdayNames} 배송`:`매주 ${weekdayNames} 배송`;
 byId('order-plan-deliveries').hidden=!preview;
 if(!preview){
  planSummary.textContent=trial?'달력에서 받을 주차를 눌러 주세요.':'선택을 마치면 장바구니에 자동으로 담겨요.';
  return;
 }
 byId('order-plan-date-list').textContent=preview.dates.map(date=>
  `${formatDay(date)}${preview.missing.includes(date)?' 식단 준비 중':''}`).join(' · ');

 const description = `${SUBSCRIPTION_NAMES[orderCategory]} 배송 ${preview.dates.length}회`;
 if(preview.missing.length)planSummary.textContent=`배송 ${preview.dates.length}회 중 ${preview.missing.length}회 식단이 준비 중이에요.`;
 else planSummary.innerHTML=`<p>${description}${preview.unchanged?' · 장바구니에 담김':''}</p>${pricingBreakdown(preview.pricing,true)}`;
}

function hasPartialDate(items){
 const keys = new Set(items.map(item=>cartKey(item.date,item.id)));
 return items.some(({date,id})=>menuForDate(date,shopProducts.get(id).category)
  .some(menuId=>!keys.has(cartKey(date,menuId))));
}

function hasIncompletePlan(items,range,originalPlans=editSession?.originalPlans??[]){
 return hasPartialDate(items)||ORDER_CATEGORIES.some(category=>{
  if(!categoryItems(items,category).length)return false;
  const plan = cartPlan(items,category,range);
  return !plan||(plan.period==='trial'&&plan.schedule!=='twice'&&!matchingPlan(plan,originalPlans));
 });
}

function allergensFor(id){
 return shopProducts.get(id).allergens.filter(name=>checkedAllergens.includes(name));
}

function renderCatalog(ids){
 const catalog = byId('order-catalog');
 const key = [...ids].join(',');
 if(catalog.dataset.menuIds===key)return;
 catalog.dataset.menuIds=key;
 catalog.innerHTML=[...ids].map(id=>{
  const product = shopProducts.get(id);
  return `<a href="detail.html?id=${id}">${product.image?`<img src="${product.image}" alt="" loading="lazy">`:''}<strong>${escapeHTML(product.name)}</strong><small>${money(product.price)}</small></a>`;
 }).join('');
}

function renderCalendar(range=orderWindow()){
 const displayedMonth = monthOf(bookingView?range.firstDay:range.today);
 const published = !bookingView||range.today>=range.opensOn;
 const canBook = canChangeReservation(range);
 byId('order').classList.toggle('is-booking',canBook);
 byId('order-categories').hidden = !published;
 byId('order-calendar-board').hidden = !published;
 byId('order-catalog-details').hidden = true;
 byId('order-plan').hidden = !canBook;
 cartDock.hidden = !canBook;
 byId('open-mobile-cart').hidden = !canBook;
 byId('cart-error').hidden = !canBook;

 byId('order-month-title').textContent = monthLabel.format(displayedMonth);
 const notice = byId('order-reservation-window');
 notice.hidden = !bookingView;
 if(bookingView)notice.textContent = range.isOpen
  ? `${formatDay(range.closesOn)}까지 예약받아요. 원하는 배송 플랜을 골라 주세요.`
  : closedReservationMessage(range);
 if(!published){
  orderDays.replaceChildren();
  return;
 }

 const year = displayedMonth.getUTCFullYear();
 const month = displayedMonth.getUTCMonth();
 const selected = new Set(canBook?categoryItems(activeCart(),orderCategory).map(item=>item.date):[]);
 const choice = planChoices[orderCategory];
 const choosingWeek = canBook&&choice.period==='trial';
 const preview = canBook?planPreview(range):null;
 const planned = new Set(preview?.dates);
 const leadingDays = (displayedMonth.getUTCDay()+6)%7;
 const firstWeekday = choosingWeek?displayedMonth.getUTCDay():1;
 byId('order-weekdays').innerHTML = DELIVERY_DAY_NAMES.map((_,index)=>
  `<span>${DELIVERY_DAY_NAMES[(firstWeekday+index)%7]}</span>`).join('');
 orderDays.classList.toggle('order-days-trial',choosingWeek);
 const markup = [];
 const length = new Date(Date.UTC(year,month+1,0)).getUTCDate();
 const monthMenus = new Set();

 const samplePrices = menuPlan.months[isoDate(displayedMonth).slice(0,7)]?'':' · 예시 가격';
 const daysLabel = DELIVERY_WEEKDAYS[orderCategory].map(day=>DELIVERY_DAY_NAMES[day]).join('·');
 byId('order-calendar-hint').textContent = `${daysLabel} 배송${samplePrices}`;
 document.querySelectorAll('[data-order-category]').forEach(button=>{
  button.setAttribute('aria-pressed',String(button.dataset.orderCategory===orderCategory));
 });

 for(let day=1;day<=length;day++){
  const dayDate = new Date(Date.UTC(year,month,day));
  const date = isoDate(dayDate);
  const ships = isDeliveryDate(date,orderCategory);
  const menu = menuForDate(date,orderCategory);
  if(canBook)for(const id of menu)monthMenus.add(id);
  const saved = selected.has(date);
  const previewDay = planned.has(date);
  const price = cartAmount(menu.map(id=>({id,portion:1})));
  let status = '';
  if(!ships)status='배송 없음';
  else if(!menu.length)status='식단 편성 전';
  else if(saved)status='✓ 담김';
  else if(previewDay)status='플랜 배송일';
  const state = saved?'order-day-selected':previewDay?'order-day-preview':'';
  markup.push(`<article class="order-day ${menu.length?'':'order-day-closed'} ${state}" data-calendar-date="${date}" data-ships="${ships}">
   <div class="order-day-content">
    <span class="order-day-heading"><time datetime="${date}"><strong>${day}</strong><span>${formatDay(date)}</span></time><span class="order-day-state">${status}</span></span>
   <span class="order-day-menu" id="day-menu-${date}">${menu.map(id=>{
    const product = shopProducts.get(id);
    const allergens = allergensFor(id);
     return `<span class="calendar-item"><span class="calendar-item-text"><strong>${escapeHTML(product.name)}</strong><small>${money(product.price)}${allergens.length?` <span class="order-allergy" title="${allergens.join(', ')}">⚠</span>`:''}</small></span></span>`;
   }).join('')}</span>
   ${menu.length?`<span class="order-day-price">${menu.length}종 ${money(price)}</span>`:''}
   </div>
  </article>`);
 }

 if(choosingWeek){
  const weeks = Array.from({length:PLAN_WEEK_COUNT},(_,index)=>{
   const week = index+1;
   const offset = index*7;
   const dates = planDates(range,orderCategory,{period:'trial',week,schedule:'twice'});
   const available = dates.every(date=>menuForDate(date,orderCategory).length);
   const chosen = available&&choice.week===week;
   return `<section class="order-trial-week${chosen?' order-trial-week-selected':''}" data-trial-week="${week}">
    <button type="button" class="order-trial-week-button" aria-pressed="${chosen}"${available?'':' disabled'}>
     <span>${week}주차 <small>${offset+1}~${offset+7}일</small></span>
     ${chosen?'<span aria-hidden="true">✓ 선택됨</span>':available?'':'<span>식단 준비 중</span>'}
    </button>
    ${markup.slice(offset,offset+7).join('')}
   </section>`;
  });
  orderDays.innerHTML = weeks.join('')+markup.slice(PLAN_DAY_COUNT).join('');
 }else{
  orderDays.innerHTML = '<span class="order-day-gap" aria-hidden="true"></span>'.repeat(leadingDays)+markup.join('');
 }
 if(canBook){
  if(monthMenus.size){
   byId('order-catalog-details').hidden = false;
   renderCatalog(monthMenus);
  }
  renderPlan(preview);
 }
}

function renderCart(focusKey,range){
 const items = activeCart();
 const pricing = cartPricing(items,range);
 const {total} = pricing;
 const allLarge = items.length>0&&items.every(item=>item.portion===1.5);
 const bulk = byId('cart-all-portion');
 const portionOptions = byId('cart-portion-options');
 portionOptions.hidden = !items.length;
 if(portionOptions.hidden)portionOptions.open=false;
 byId('clear-cart').disabled = !items.length;
 bulk.disabled = !items.length;
 bulk.setAttribute('aria-pressed',String(allLarge));
 bulk.textContent = allLarge?'전체 기본량으로':'전체 1.5배 담기';
 byId('cart-edit-note').hidden = !editSession;
 byId('cart-count').textContent = pricing.groups.length;
 byId('mobile-cart-count').textContent = `플랜 ${pricing.groups.length}개`;
 byId('mobile-cart-total').textContent = money(total);
 byId('cart-total').textContent = money(total);
 const discounts = byId('cart-discounts');
 discounts.hidden = !pricing.discount;
 if(discounts.hidden)discounts.open=false;
 byId('cart-discount-details').innerHTML = pricingBreakdown(pricing);
 const partial = hasIncompletePlan(items,range);
 const canBook = canChangeReservation(range);
 let cartMessage = '다음 달에 받을 배송 플랜을 골라 주세요.';
 if(!canBook)cartMessage=closedReservationMessage(range);
 else if(partial)cartMessage='식단이 변경됐어요. 배송 플랜을 다시 선택해 주세요.';
 else if(items.length)cartMessage=`배송 ${deliveryCount(items)}일 · 배송비 무료`;
 byId('cart-delivery-count').textContent = cartMessage;
 byId('open-checkout').disabled = !items.length||partial||!canBook||noLongerAvailable(items,range);
 byId('open-checkout').textContent = editSession?'수정한 예약 확인 ↗':isMemberSignedIn()?'배송지 확인 ↗':'로그인 후 배송지 확인 ↗';
 if(!items.length){
  cartItems.innerHTML = '<p class="cart-empty">아직 담은 플랜이 없어요.</p>';
  if(focusKey?.where==='cart'){
   (mobileCart.open?byId('close-mobile-cart'):planForm.querySelector('[name="period"]')).focus({preventScroll:true});
  }
  return;
 }
 const expanded = new Set([...cartItems.querySelectorAll('.cart-plan-details[open]')].map(details=>details.closest('[data-cart-category]').dataset.cartCategory));
 cartItems.innerHTML = pricing.groups.map(({category,items:groupItems,plan,total})=>{
  const group = [...groupItems].sort((a,b)=>a.date.localeCompare(b.date));
  const trial = plan?.period==='trial';
  const weekdays = plan?planWeekdays(category,plan.schedule):[];
  const planName = plan?` ${trial?'1주':'4주'} 플랜 <small>(주 ${weekdays.length}회)</small>`:'';
  const weekdaysLabel = weekdays.map(day=>DELIVERY_DAY_NAMES[day]).join('·');
  const caption = plan?`${trial?`${plan.week}주차 · `:''}${weekdaysLabel}`:'플랜 다시 선택';
  const rows = [...new Set(group.map(item=>item.date))].map(date=>
   `<div class="cart-day"><p class="cart-date">${formatDay(date)}</p>
    ${group.filter(item=>item.date===date).map(item=>{
      const product = orderItemProduct(item);
     const allergens = allergensFor(item.id);
     return `<div class="cart-line">
      <div class="cart-line-top">
       <a href="detail.html?id=${item.id}" title="${escapeHTML(product.name)}">${escapeHTML(product.name)}</a>
       <button type="button" data-portion="${cartKey(date,item.id)}" aria-pressed="${item.portion===1.5}" aria-label="${formatDay(date)} ${escapeHTML(product.name)} 1.5배">${item.portion===1.5?'✓ ':''}1.5배</button>
       <strong>${money(itemPrice(item))}</strong>
      </div>
      ${allergens.length?`<p class="order-allergy">⚠ ${allergens.join(' · ')} 포함</p>`:''}
     </div>`;
    }).join('')}
   </div>`
  ).join('');
  return `<section class="cart-category" data-cart-category="${category}">
   <div class="cart-plan-header">
    <h3><span>${SUBSCRIPTION_NAMES[category]}${planName}</span><strong>${money(total)}</strong></h3>
    <button type="button" class="cart-plan-remove" data-remove-plan="${category}" aria-label="${SUBSCRIPTION_NAMES[category]} 플랜 빼기" title="플랜 빼기">×</button>
   </div>
   <details class="cart-plan-details"${expanded.has(category)?' open':''}>
    <summary>${caption} · 메뉴 보기</summary>
    ${rows}
   </details>
  </section>`;
 }).join('');
 if(focusKey?.where==='cart'){
  const buttons = [...cartItems.querySelectorAll('.cart-plan-details[open] [data-portion]')];
  (buttons.find(button=>button.dataset.portion===focusKey.key)||cartItems.querySelector('.cart-plan-details summary')).focus({preventScroll:true});
 }
}

function renderOrder(focusKey){
 const range = orderWindow();
 renderCalendar(range);
 renderCart(focusKey,range);
}

function showMenuView(page){
 if(page!=='mypage')pendingDeliveryAction=null;
 bookingView=page==='order';
 if(!bookingView){
  if(mobileCart.open)mobileCart.close();
  if(checkout.open)checkout.close();
 }
 if(page!=='menu'&&page!=='order')return;
 renderOrder();
}

document.querySelectorAll('[data-order-category]').forEach(button=>{
 button.addEventListener('click',()=>{
  orderCategory=button.dataset.orderCategory;
  renderCalendar();
 });
});

planForm.addEventListener('change',()=>{
 const {period,frequency,weekday} = planForm.elements;
 const schedule = frequency.value==='once'?weekday.value||'once':frequency.value;
 const choice = planChoices[orderCategory];
 planChoices[orderCategory] = period.value!==choice.period?{...emptyPlanChoice(),period:period.value}:{...choice,schedule};
 applyPlanChoice();
});
planForm.addEventListener('click',event=>{
 const input = event.target;
 if(input.name==='period'&&input.value===planChoices[orderCategory].period)applyPlanChoice();
});
planForm.addEventListener('submit',event=>event.preventDefault());

orderDays.addEventListener('click',event=>{
 const block = event.target.closest('[data-trial-week]');
 const trigger = block?.querySelector('.order-trial-week-button');
 if(!trigger||trigger.disabled||!canChangeReservation(orderWindow()))return;
 const hadFocus = document.activeElement===trigger;
 const week = Number(block.dataset.trialWeek);
 planChoices[orderCategory] = {period:'trial',week,schedule:'twice'};
 applyPlanChoice();
 const button = orderDays.querySelector(`[data-trial-week="${week}"] .order-trial-week-button`);
 if(hadFocus)button?.focus({preventScroll:true});
 button?.scrollIntoView({block:'nearest',behavior:'instant'});
});

function applyPlanChoice(){
 refreshMenuPlan();
 const range = orderWindow();
 if(!canChangeReservation(range))return;
 const preview = planPreview(range);
 if(!preview||!preview.items.length||preview.missing.length||preview.unchanged){
  renderCalendar(range);
  return;
 }
 const others = cleanCart(activeCart(),range).filter(item=>shopProducts.get(item.id).category!==orderCategory);
 updateCart(others.concat(preview.items),`${SUBSCRIPTION_NAMES[orderCategory]} ${preview.dates.length}회 배송 플랜을 담았습니다.`);
}

byId('cart-all-portion').addEventListener('click',()=>{
 const items = cleanCart(activeCart());
 const portion = items.every(item=>item.portion===1.5)?1:1.5;
 updateCart(items.map(item=>({...item,portion})),portion===1.5?'모든 장바구니 상품을 1.5배로 변경했습니다.':'모든 장바구니 상품을 기본량으로 되돌렸습니다.');
});

byId('clear-cart').addEventListener('click',()=>{
 if(!activeCart().length)return;
 planChoices=choicesForCart([],orderWindow());
 updateCart([],'장바구니를 모두 비웠습니다.');
});

cartItems.addEventListener('click',event=>{
 const button = event.target.closest('[data-portion],[data-remove-plan]');
 if(!button)return;
 const {portion:key,removePlan} = button.dataset;
 if(removePlan)planChoices[removePlan]=emptyPlanChoice();
 const items = cleanCart(activeCart());
 const matches = item=>cartKey(item.date,item.id)===key;
 const next = button.dataset.portion
  ? items.map(item=>matches(item)?{...item,portion:item.portion===1.5?1:1.5}:item)
  : items.filter(item=>shopProducts.get(item.id).category!==removePlan);
 updateCart(next,key?'담는 양과 가격을 변경했습니다.':`${SUBSCRIPTION_NAMES[removePlan]} 플랜을 뺐습니다.`,{where:'cart',key});
});

byId('order-allergen-options').addEventListener('change',()=>{
 checkedAllergens=[...byId('order-allergen-options').querySelectorAll('input:checked')].map(input=>input.value);
 renderOrder();
});

byId('open-mobile-cart').addEventListener('click',()=>{
 if(!canChangeReservation(orderWindow()))return;
 mobileCart.append(cartPanel);
 mobileCart.showModal();
 byId('close-mobile-cart').focus();
});
byId('close-mobile-cart').addEventListener('click',()=>mobileCart.close());
mobileCart.addEventListener('close',()=>cartDock.append(cartPanel));
mobileLayout.addEventListener('change',event=>{
 if(!event.matches&&mobileCart.open)mobileCart.close();
});

function noLongerAvailable(items,range){
 return cleanCart(items,range).length!==items.length;
}

function closedReservationMessage(range){
 if(editSession)return '이 예약의 수정 기간이 끝났어요.';
 if(range.today>range.closesOn)return `다음 달 식단 예약이 ${formatDay(range.closesOn)}에 마감됐어요.`;
 return `${formatDay(range.opensOn)}부터 식단을 보고 예약할 수 있어요.`;
}

function sameDeliveryContact(a,b){
 return !!a&&!!b&&DELIVERY_CONTACT_FIELDS.every(name=>a[name]===b[name]);
}

function checkoutAddressChoices(){
 const choices=memberDeliveryAddresses();
 if(choices.length&&editSession?.delivery&&!choices.some(choice=>sameDeliveryContact(choice.contact,editSession.delivery))){
  choices.push({id:'previous',label:'예약 당시 배송지',contact:editSession.delivery});
 }
 return choices;
}

function renderCheckoutAddress(){
 const choices=checkoutAddressChoices();
 const selected=choices.find(choice=>choice.id===checkoutAddressId)??choices[0];
 checkoutAddressId=selected?.id??'default';
 checkoutContact=selected?.contact??null;
 checkoutAddressSelect.replaceChildren(...choices.map(choice=>new Option(
  `${choice.label} · ${choice.contact.building}동 ${choice.contact.unit}호`,choice.id
 )));
 checkoutAddressSelect.value=selected?.id??'';
 byId('checkout-address-choice').hidden=choices.length<=1;
 byId('checkout-address-label').textContent=selected?.label??'';
 byId('checkout-address-text').textContent=checkoutContact?deliveryAddressText(checkoutContact):'';
 byId('checkout-contact-text').textContent=checkoutContact?`${checkoutContact.customer} · ${checkoutContact.phone}`:'';
}

checkoutAddressSelect.addEventListener('change',()=>{
 checkoutAddressId=checkoutAddressSelect.value;
 renderCheckoutAddress();
});
byId('add-checkout-address').addEventListener('click',()=>{
 openAdditionalAddress(id=>{
  if(!checkout.open||!isMemberSignedIn())return;
  if(id)checkoutAddressId=id;
  renderCheckoutAddress();
 });
});

function requestDeliveryLogin(resume){
 pendingDeliveryAction=resume;
 navigateTo('mypage');
 profileStatus.textContent='배송지를 확인하려면 먼저 로그인해 주세요.';
 authForm.elements.loginPhone.focus();
}

function resetCheckoutForm(){
 checkoutForm.reset();
 checkoutAddressId='default';
 checkoutContact=null;
 renderCheckoutAddress();
}

function syncDeliveryAccess(){
 const signedIn = isMemberSignedIn();
 checkoutForm.inert=!signedIn;
 if(signedIn){
  if(checkout.open){
   const delivery=checkoutAddressChoices().find(choice=>choice.id===checkoutAddressId)?.contact;
   if(!sameDeliveryContact(delivery,checkoutContact)){
    checkout.close();
    byId('cart-error').textContent='등록된 배송지가 변경됐어요. 배송지를 다시 확인해 주세요.';
   }else renderCheckoutAddress();
  }
  return;
 }
 if(checkout.open)checkout.close();
 if(addressDialog.open)addressDialog.close();
 if(editSession)endEdit();
 resetCheckoutForm();
}

function openCheckout(){
 refreshMenuPlan();
 const items = activeCart();
 if(!items.length)return;
 const range = orderWindow();
 if(!canChangeReservation(range)){
  byId('cart-error').textContent=closedReservationMessage(range);
  return;
 }
 if(noLongerAvailable(items,range)){
  const message = '접수가 끝난 날짜가 있어요. 장바구니를 확인해 주세요.';
  if(!editSession)updateCart(cleanCart(items,range),message);
  byId('cart-error').textContent=message;
  return;
 }
 if(hasIncompletePlan(items,range))return;
 if(mobileCart.open)mobileCart.close();
 if(!isMemberSignedIn()){
  requestDeliveryLogin(()=>{
   navigateTo('order');
   openCheckout();
  });
  return;
 }
 const pricing = cartPricing(items,range);
 checkoutForm.inert=false;
 byId('checkout-error').textContent='';
 byId('checkout-order-summary').textContent=`${monthLabel.format(monthOf(range.firstDay))} 배송 ${deliveryCount(items)}일 · 메뉴 ${items.length}개`;
 byId('checkout-discount-details').innerHTML=pricingBreakdown(pricing,true);
 renderCheckoutAddress();
 checkout.showModal();
 checkout.scrollTop=0;
}
byId('open-checkout').addEventListener('click',openCheckout);
byId('close-checkout').addEventListener('click',()=>checkout.close());

checkoutForm.addEventListener('submit',event=>{
 event.preventDefault();
 refreshMenuPlan();
 if(!checkout.open)return;
 if(!isMemberSignedIn()){
  syncDeliveryAccess();
  renderOrder();
  byId('cart-error').textContent='배송 정보를 입력하려면 먼저 로그인해 주세요.';
  return;
 }
 const now = new Date();
 const range = orderWindow(now);
 const items = activeCart();
 const error = byId('checkout-error');
 if(!canChangeReservation(range)){
  error.textContent=closedReservationMessage(range);
  return;
 }
 if(!items.length||noLongerAvailable(items,range)||hasIncompletePlan(items,range)){
  error.textContent='배송 식단이나 일정이 변경됐어요. 플랜을 다시 선택해 주세요.';
  return;
 }
 const delivery = checkoutAddressChoices().find(choice=>choice.id===checkoutAddressId)?.contact;
 if(!sameDeliveryContact(delivery,checkoutContact)){
  renderCheckoutAddress();
  error.textContent='등록된 배송지가 변경됐어요. 배송지를 확인한 후 다시 예약해 주세요.';
  return;
 }
 if(!delivery||!checkoutForm.elements.consent.checked){
  error.textContent='배송 정보와 내역 저장 동의를 확인해 주세요.';
  return;
 }
 const previous = editSession?shopState.orders.find(order=>order.id===editSession.id):null;
 if(editSession&&previous?.updatedAt!==editSession.updatedAt){
  error.textContent='다른 창에서 예약 내역이 변경됐어요. 이 창을 닫고 예약을 다시 열어 주세요.';
  return;
 }
 const timestamp = now.toISOString();
 const pricing = cartPricing(items,range);
 const order = {
  ...delivery,
  deliveryAddressId:checkoutAddressId,
  alimtalkConsent:memberAlimtalkConsentFor(delivery.phone),
  deliveryNotes:checkoutForm.elements.deliveryNotes.value.trim(),
  id:previous?.id||crypto.randomUUID(),
  createdAt:previous?.createdAt||timestamp,
  updatedAt:timestamp,
  plans:pricing.groups.map(({plan,discountRate})=>({...plan,discountRate})),
  items:pricedReservationItems(pricing.groups),
  regularTotal:pricing.regularTotal,
  discount:pricing.discount,
  total:pricing.total,
 };
 const orders = previous?shopState.orders.map(saved=>saved.id===order.id?order:saved):[order,...shopState.orders];
 if(!saveShop({cart:previous?shopState.cart:[],orders})){
  error.textContent='브라우저에 저장하지 못했어요. 장바구니는 그대로 두었습니다.';
  return;
 }
 checkout.close();
 if(editSession)endEdit();
 else{
  resetCheckoutForm();
  planChoices=choicesForCart([],range);
 }
 renderOrder();
 renderHistory();
 byId('history-status').textContent=previous?'예약을 수정했습니다.':'예약 내역을 이 브라우저에 저장했습니다.';
 navigateTo('history');
});

function canEditOrder(items,range,originalPlans){
 return range.isOpen&&items.length&&!noLongerAvailable(items,range)&&!hasIncompletePlan(items,range,originalPlans);
}

function startEdit(order){
 const range = orderWindow();
 const originalPlans = savedPlansForEdit(order,range);
 if(!canEditOrder(order.items,range,originalPlans)){
  byId('history-status').textContent='예약 수정은 접수 중인 날짜의 기존 식단을 선택할 수 있을 때 가능해요.';
  return;
 }
 if(!isMemberSignedIn()){
  requestDeliveryLogin(()=>{
   navigateTo('history');
   const latest = shopState.orders.find(saved=>saved.id===order.id);
   if(latest)startEdit(latest);
  });
  return;
 }
 if(editSession)endEdit();
 const originalItems = new Map(order.items.map(item=>[cartKey(item.date,item.id),item]));
 const delivery=normalizeDeliveryContact(order);
 editSession={id:order.id,updatedAt:order.updatedAt,firstDay:range.firstDay,items:cleanCart(order.items,range),originalItems,originalPlans,delivery,
  addressId:checkoutAddressId,notes:checkoutForm.elements.deliveryNotes.value,consent:checkoutForm.elements.consent.checked};
 planChoices=choicesForCart(editSession.items,range);
 checkoutAddressId=checkoutAddressChoices().find(choice=>sameDeliveryContact(choice.contact,delivery))?.id??'default';
 checkoutForm.elements.deliveryNotes.value=order.deliveryNotes||'';
 checkoutForm.elements.consent.checked=false;
 const first = [...editSession.items].sort((a,b)=>a.date.localeCompare(b.date))[0];
 orderCategory=shopProducts.get(first.id).category;
 navigateTo('order');
}

function endEdit(){
 checkoutAddressId=editSession.addressId;
 checkoutForm.elements.deliveryNotes.value=editSession.notes;
 checkoutForm.elements.consent.checked=editSession.consent;
 editSession=null;
 planChoices=choicesForCart(shopState.cart,orderWindow());
}

byId('cancel-order-edit').addEventListener('click',()=>{
 endEdit();
 renderOrder();
 if(mobileCart.open)mobileCart.close();
 navigateTo('history');
});

function renderSavedOrder(order,range){
 const items = [...order.items].sort((a,b)=>a.date.localeCompare(b.date));
 const dates = [...new Set(items.map(item=>item.date))];
 const month = dates.length&&dates[0].slice(0,7)===dates.at(-1).slice(0,7)
  ? `${monthLabel.format(monthOf(dates[0]))} `:'';
 const editable = canEditOrder(items,range,savedPlansForEdit(order,range));
 const plans = (Array.isArray(order.plans)?order.plans:[]).filter(plan=>ORDER_CATEGORIES.includes(plan?.category))
  .map(plan=>`${SUBSCRIPTION_NAMES[plan.category]} ${escapeHTML(planLabel(plan))}${plan.discountRate?` · ${escapeHTML(plan.discountRate)}% 할인`:''}`).join(' / ');
 const details = dates.map(date=>`<div class="history-menu"><strong>${escapeHTML(date)}</strong>
  ${ORDER_CATEGORIES.map(category=>{
   const lines=items.filter(item=>item.date===date&&item.category===category);
   return lines.length?`<p class="small">${SUBSCRIPTION_NAMES[category]} · ${lines.map(item=>
    `${escapeHTML(item.name)}${item.portion===1.5?' 1.5배':''} (${money(item.price)})`
   ).join(' · ')}</p>`:'';
  }).join('')}
 </div>`).join('');
 return `<article class="history-card">
  <div><span class="pill">이 기기에 저장됨</span><h3>${escapeHTML(order.customer)}님의 예약</h3>
   <p>${month}배송 ${dates.length}일 · 메뉴 ${items.length}개</p>
   ${plans?`<p class="small muted">${plans}</p>`:''}
   <p>${escapeHTML(order.complexName)} ${escapeHTML(order.building)}동 ${escapeHTML(order.unit)}호 · ${escapeHTML(order.phone)}</p>
   ${order.deliveryNotes?`<p class="delivery-notes-preview">배송 요청사항 · ${escapeHTML(order.deliveryNotes)}</p>`:''}
   <details><summary>배송일별 예약 보기</summary>${details}</details>
  </div>
  <div class="history-actions">${order.discount?pricingBreakdown(order,true):`<strong>${money(order.total)}</strong>`}
   ${editable?`<button class="secondary" type="button" data-edit-order="${escapeHTML(order.id)}">예약 수정</button>`:''}
   <button class="text-button danger" type="button" data-delete-order="${escapeHTML(order.id)}">내역 삭제</button>
  </div>
 </article>`;
}

function renderLegacyOrder(record){
 const quantities = record.quantities||{[record.category||'salad']:record.packsPerShipment||2};
 const menuDetails = record.schedule.map(row=>{
  const menus = row.menus||{[record.category||'salad']:row};
  return `<div class="history-menu"><strong>${escapeHTML(row.date)}</strong>${Object.entries(menus).map(([category,menu])=>{
   const ids = menu.products||[];
   const quantity = Number(quantities[category])||2;
   const names = ids.map((id,index)=>{
    const packs = Math.floor(quantity/ids.length)+Number(index<quantity%ids.length);
    return escapeHTML(shopProducts.get(id)?.name||id)+' '+packs+'팩';
   });
   return `<p class="small">${SUBSCRIPTION_NAMES[category]||'메뉴'} · ${names.join(' · ')}</p>`;
  }).join('')}</div>`;
 }).join('');
 const locationName = DELIVERY_COMPLEXES.find(complex=>complex.id===record.complexId)?.name||record.address;
 const addressDetail = record.building&&record.unit?`${record.building}동 ${record.unit}호`:record.addressDetail||'';
 return `<article class="history-card">
  <div><span class="pill">이전 정기구독 내역</span><h3>${escapeHTML(record.customer)}님의 구독</h3>
   <p>${escapeHTML(record.start)} 시작 · 배송 ${record.schedule.length}일</p>
   <p>${escapeHTML(locationName)} ${escapeHTML(addressDetail)} · ${escapeHTML(record.phone)}</p>
   ${record.deliveryNotes?`<p class="delivery-notes-preview">배송 요청사항 · ${escapeHTML(record.deliveryNotes)}</p>`:''}
   <details><summary>저장된 배송일별 메뉴</summary>${menuDetails}</details>
  </div>
  <div class="history-actions"><strong>${money(Number(record.total)||0)}</strong>
   <button class="text-button danger" type="button" data-delete-legacy="${escapeHTML(record.id)}">내역 삭제</button>
  </div>
 </article>`;
}

function renderHistory(){
 const range = orderWindow();
 const entries = shopState.orders.map(order=>renderSavedOrder(order,range)).concat(legacyOrders.map(renderLegacyOrder));
 byId('count').textContent = entries.length;
 byId('subscriptions').innerHTML = entries.length?entries.join(''):
  '<div class="empty-state"><h3>저장한 예약이 없어요</h3><a href="index.html?page=order">달력에서 메뉴 담기 ↗</a></div>';
}

const deleteDialog = byId('delete-dialog');
byId('subscriptions').addEventListener('click',event=>{
 const edit = event.target.closest('[data-edit-order]');
 if(edit){
  const order = shopState.orders.find(item=>item.id===edit.dataset.editOrder);
  if(order)startEdit(order);
  return;
 }
 const remove = event.target.closest('[data-delete-order],[data-delete-legacy]');
 if(!remove)return;
 pendingDeletion={id:remove.dataset.deleteOrder||remove.dataset.deleteLegacy,legacy:!!remove.dataset.deleteLegacy};
 deleteDialog.showModal();
});
byId('keep-subscription').addEventListener('click',()=>deleteDialog.close());
byId('confirm-delete').addEventListener('click',()=>{
 if(!pendingDeletion)return;
 let saved = false;
 if(pendingDeletion.legacy){
  try{
   const next = legacyOrders.filter(order=>order.id!==pendingDeletion.id);
   localStorage.setItem(LEGACY_STORAGE_KEY,JSON.stringify(next));
   legacyOrders = next;
   saved = true;
  }catch{
   saved = false;
  }
 }else{
  saved=saveShop({...shopState,orders:shopState.orders.filter(order=>order.id!==pendingDeletion.id)});
 }
 if(saved&&editSession?.id===pendingDeletion.id){
  endEdit();
  renderOrder();
 }
 if(saved)renderHistory();
 byId('history-status').textContent=saved?'예약 내역을 삭제했어요.':'이 브라우저에서 예약 내역을 삭제하지 못했어요.';
 pendingDeletion=null;
 deleteDialog.close();
});

window.addEventListener('storage',event=>{
 if(event.key===ORDER_STORAGE_KEY){
  shopState=loadShop();
  if(!editSession)planChoices=choicesForCart(shopState.cart,orderWindow());
  renderOrder();
  renderHistory();
 }else if(event.key===LEGACY_STORAGE_KEY){
  legacyOrders=loadLegacyOrders();
  renderHistory();
 }
});

window.addEventListener('plating-menu-change',()=>{
 const hadCheckout = checkout.open;
 if(hadCheckout)checkout.close();
 const range = orderWindow();
 const closedEdit = editSession&&!canEditOrder(editSession.items,range,editSession.originalPlans);
 if(closedEdit)endEdit();
 const cart = cleanCart(shopState.cart,range);
 const removed = cart.length<shopState.cart.length;
 if(removed&&!saveShop({...shopState,cart}))shopState.cart=cart;
 delete byId('order-catalog').dataset.menuIds;
 renderOrder();
 renderHistory();
 if(hadCheckout||removed||closedEdit)byId('cart-error').textContent='식단이나 가격이 변경됐어요. 장바구니를 확인해 주세요.';
});
window.addEventListener('focus',refreshMenuPlan);

function refreshReservationPeriod(){
 const range = orderWindow();
 if(range.firstDay===shownWindow.firstDay&&range.isOpen===shownWindow.isOpen)return;
 shownWindow=range;
 if(checkout.open)checkout.close();
 if(mobileCart.open)mobileCart.close();
 if(editSession)endEdit();
 const cart = cleanCart(shopState.cart,range);
 planChoices=choicesForCart(cart,range);
 if(cart.length<shopState.cart.length)updateCart(cart,'접수가 끝난 날짜의 메뉴를 장바구니에서 뺐습니다.');
 else renderOrder();
 renderHistory();
}

window.addEventListener('focus',refreshReservationPeriod);
window.setInterval(refreshReservationPeriod,60_000);

window.addEventListener('plating-member-change',()=>{
 syncDeliveryAccess();
 if(bookingView)renderOrder();
 const resume = pendingDeliveryAction;
 if(checkoutForm.inert||!resume)return;
 pendingDeliveryAction=null;
 resume();
});
syncDeliveryAccess();
renderOrder();
renderHistory();
if(shopState.removed)byId('cart-status').textContent='예약이 끝난 날짜의 메뉴를 장바구니에서 뺐습니다.';

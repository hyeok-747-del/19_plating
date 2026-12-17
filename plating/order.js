/* 장바구니와 예약 내역은 브라우저에 저장합니다. */
const ORDER_STORAGE_KEY = 'plating.orders.v1';
const LEGACY_STORAGE_KEY = 'plating.subscriptions.v1';
const ORDER_CATEGORIES = MENU_CATEGORIES;
const RESERVATION_START_DAY = 15;
const shopProducts = menuProducts;
const shopDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
const dateLabel = new Intl.DateTimeFormat('ko-KR',{timeZone:'UTC',month:'long',day:'numeric',weekday:'short'});
const monthLabel = new Intl.DateTimeFormat('ko-KR',{timeZone:'UTC',year:'numeric',month:'long'});
const byId = id => document.getElementById(id);
const orderDays = byId('order-days');
const planForm = byId('order-plan-form');
const planWeek = planForm.elements.week;
const planSummary = byId('order-plan-summary');
const cartItems = byId('order-cart-items');
const checkout = byId('checkout-dialog');
const checkoutForm = byId('checkout-form');
const mobileCart = byId('mobile-cart-dialog');
const cartPanel = byId('order-cart');
const cartDock = byId('order-cart-dock');
const mobileLayout = matchMedia('(max-width: 1080px)');
const deliveryFieldNames = ['customer','phone','complex','building','unit','deliveryNotes'];
let orderCategory = 'side';
let shownWindow = orderWindow();
let bookingView = false;
let checkedAllergens = [];
let editSession = null;
let pendingDeletion = null;
let shopState = loadShop();
let legacyOrders = loadLegacyOrders();

for(const option of DELIVERY_COMPLEXES){
 checkoutForm.elements.complex.add(new Option(option.name,option.id));
}
byId('order-allergen-options').innerHTML = ALLERGENS.map(name =>
 `<label><input type="checkbox" value="${name}">${name}</label>`
).join('');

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
 const firstDay = isoDate(new Date(Date.UTC(year,month,1)));
 const lastDay = isoDate(new Date(Date.UTC(year,month+1,0)));
 return {today,opensOn,closesOn:shiftDate(firstDay,-1),firstDay,lastDay,isOpen:today>=opensOn};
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
  if(!item||!isInDeliveryMonth(item.date,range)||!isDeliveryDate(item.date))continue;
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
 return saved?{...product,name:saved.name??product.name,price:saved.unitPrice??product.price}:product;
}

function itemPrice(item){
 return Math.round(orderItemProduct(item).price*item.portion);
}

function cartAmount(items){
 return items.reduce((total,item)=>total+itemPrice(item),0);
}

function deliveryCount(items){
 return new Set(items.map(item=>item.date)).size;
}

function missingMenuItems(items,dates){
 const keys = new Set(items.map(item=>cartKey(item.date,item.id)));
 return dates.flatMap(date=>menuForDate(date,orderCategory)
  .filter(id=>!keys.has(cartKey(date,id)))
  .map(id=>({id,date,portion:1})));
}

function planWeekdays(){
 return Array.from(planForm.querySelectorAll('[name="weekday"]:checked'),input=>Number(input.value)-1);
}

function twoWeekDates(week,weekdays,range){
 if(!week)return [];
 const dates = [...weekdays,...weekdays.map(weekday=>weekday+7)].map(offset=>shiftDate(week,offset));
 if(!dates.every(date=>isInDeliveryMonth(date,range)&&isDeliveryDate(date)))return [];
 return dates.filter(date=>menuForDate(date,orderCategory).length);
}

function planDates(weekdays,range){
 if(!canChangeReservation(range)||!weekdays.length)return [];
 if(planForm.elements.period.value==='two-weeks')return twoWeekDates(planWeek.value,weekdays,range);
 const dates = [];
 for(let date=range.firstDay;date<=range.lastDay;date=shiftDate(date,1)){
  const weekday = (new Date(date+'T00:00:00Z').getUTCDay()+6)%7;
  if(weekdays.includes(weekday)&&menuForDate(date,orderCategory).length)dates.push(date);
 }
 return dates;
}

function renderPlan(range){
 const weekdays = planWeekdays();
 const twoWeeks = planForm.elements.period.value==='two-weeks';
 byId('order-plan-start').hidden = !twoWeeks;
 if(twoWeeks){
  const previous = planWeek.value;
  const options = [];
  const firstWeekday = (new Date(range.firstDay+'T00:00:00Z').getUTCDay()+6)%7;
  for(let week=shiftDate(range.firstDay,-firstWeekday);week<=range.lastDay;week=shiftDate(week,7)){
   const dates = twoWeekDates(week,weekdays,range);
   if(dates.length)options.push(new Option(`${formatDay(dates[0])} 첫 배송`,week));
  }
  planWeek.replaceChildren(...(options.length?options:[new Option('선택 가능한 시작 주 없음','')]));
  planWeek.disabled = !options.length;
  if(options.some(option=>option.value===previous))planWeek.value=previous;
 }

 const dates = planDates(weekdays,range);
 const added = missingMenuItems(activeCart(),dates);
 const category = SUBSCRIPTION_NAMES[orderCategory];
 if(!weekdays.length)planSummary.textContent = '매주 받을 요일을 선택해 주세요.';
 else if(!dates.length)planSummary.textContent = '받을 수 있는 날짜가 없어요. 요일이나 기간을 바꿔 보세요.';
 else if(!added.length)planSummary.textContent = `${category} ${dates.length}일치가 이미 담겨 있어요.`;
 else planSummary.textContent = `${category} 배송 ${dates.length}회 · 예상 추가 금액 ${money(cartAmount(added))}`;
 byId('add-order-plan').disabled = !added.length;
}

function hasPartialDate(items){
 const keys = new Set(items.map(item=>cartKey(item.date,item.id)));
 return items.some(({date,id})=>menuForDate(date,shopProducts.get(id).category)
  .some(menuId=>!keys.has(cartKey(date,menuId))));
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

function renderCalendar(focusKey,range=orderWindow()){
 const displayedMonth = monthOf(bookingView?range.firstDay:range.today);
 const published = !bookingView||range.isOpen;
 const canBook = canChangeReservation(range);
 byId('order').classList.toggle('is-booking',canBook);
 byId('order-categories').hidden = !published;
 byId('order-calendar-board').hidden = !published;
 byId('order-catalog-details').hidden = true;
 byId('order-plan').hidden = true;
 byId('jump-order-dates').hidden = true;
 cartDock.hidden = !canBook;
 byId('open-mobile-cart').hidden = !canBook;
 byId('cart-error').hidden = !canBook;

 byId('order-month-title').textContent = monthLabel.format(displayedMonth);
 const notice = byId('order-reservation-window');
 notice.hidden = !bookingView;
 if(bookingView)notice.textContent = range.isOpen
  ? `${formatDay(range.closesOn)}까지 예약받아요. 배송받을 날짜를 골라 주세요.`
  : `${formatDay(range.opensOn)}부터 식단을 보고 예약할 수 있어요.`;
 if(!published){
  orderDays.replaceChildren();
  return;
 }

 const year = displayedMonth.getUTCFullYear();
 const month = displayedMonth.getUTCMonth();
 const selected = new Set(canBook?activeCart().map(item=>cartKey(item.date,item.id)):[]);
 const leadingDays = (displayedMonth.getUTCDay()+6)%7;
 const markup = ['<span class="order-day-gap" aria-hidden="true"></span>'.repeat(leadingDays)];
 const length = new Date(Date.UTC(year,month+1,0)).getUTCDate();
 const monthMenus = new Set();

 const samplePrices = menuPlan.months[isoDate(displayedMonth).slice(0,7)]?'':' · 예시 가격';
 byId('order-calendar-hint').textContent = `월~금 배송${samplePrices}`;
 document.querySelectorAll('[data-order-category]').forEach(button=>{
  button.setAttribute('aria-pressed',String(button.dataset.orderCategory===orderCategory));
 });

 for(let day=1;day<=length;day++){
  const dayDate = new Date(Date.UTC(year,month,day));
  const date = isoDate(dayDate);
  const ships = SHIPPING_DAYS.includes(dayDate.getUTCDay());
  const menu = menuForDate(date,orderCategory);
  if(canBook)for(const id of menu)monthMenus.add(id);
  const available = canBook&&menu.length>0;
  const count = menu.filter(id=>selected.has(cartKey(date,id))).length;
  const full = menu.length>0&&count===menu.length;
  const price = cartAmount(menu.map(id=>({id,portion:1})));
  let status = '';
  if(!ships)status='배송 없음';
  else if(!menu.length)status='식단 편성 전';
  else if(full)status='✓ 담김';
  else if(count)status='일부 담김';
  else if(available)status='담기';
  const dateAction = full?'전체 빼기':count?'나머지 메뉴 담기':`${money(price)} 구성 담기`;
  const dateControl = available?`<button type="button" class="order-day-content order-day-button" data-day-toggle="${date}" aria-pressed="${full}"
     aria-label="${formatDay(date)} ${SUBSCRIPTION_NAMES[orderCategory]} ${dateAction}" aria-describedby="day-menu-${date}">`:
   '<div class="order-day-content">';
  markup.push(`<article class="order-day ${menu.length?'':'order-day-closed'} ${count?'order-day-selected':''}" data-calendar-date="${date}">
   ${dateControl}
    <span class="order-day-heading"><time datetime="${date}"><strong>${day}</strong><span>${formatDay(date)}</span></time><span class="order-day-state">${status}</span></span>
   <span class="order-day-menu" id="day-menu-${date}">${menu.map(id=>{
    const product = shopProducts.get(id);
    const allergens = allergensFor(id);
     return `<span class="calendar-item"><span class="calendar-item-text"><strong>${escapeHTML(product.name)}</strong><small>${money(product.price)}${allergens.length?` <span class="order-allergy" title="${allergens.join(', ')}">⚠</span>`:''}</small></span></span>`;
   }).join('')}</span>
   ${menu.length?`<span class="order-day-price">${menu.length}종 ${money(price)}</span>`:''}
   ${available?'</button>':'</div>'}
  </article>`);
 }

 orderDays.innerHTML = markup.join('');
 const hasOrderableDays = Boolean(orderDays.querySelector('[data-day-toggle]'));
 byId('jump-order-dates').hidden = !hasOrderableDays;
 byId('order-plan').hidden = !hasOrderableDays;
 if(hasOrderableDays){
  byId('order-catalog-details').hidden = false;
  renderCatalog(monthMenus);
  renderPlan(range);
 }
 if(focusKey?.where==='calendar'){
  const target = orderDays.querySelector(`[data-day-toggle="${focusKey.date}"]`);
  target?.focus({preventScroll:true});
 }
}

function renderCart(focusKey,range){
 const items = activeCart();
 const total = cartAmount(items);
 const allLarge = items.length>0&&items.every(item=>item.portion===1.5);
 const bulk = byId('cart-all-portion');
 byId('clear-cart').disabled = !items.length;
 bulk.disabled = !items.length;
 bulk.setAttribute('aria-pressed',String(allLarge));
 bulk.textContent = allLarge?'전체 기본량으로':'전체 1.5배 담기';
 byId('cart-edit-note').hidden = !editSession;
 byId('cart-count').textContent = items.length;
 byId('mobile-cart-count').textContent = items.length+'개';
 byId('mobile-cart-total').textContent = money(total);
 byId('cart-total').textContent = money(total);
 const partial = hasPartialDate(items);
 const canBook = canChangeReservation(range);
 let cartMessage = '다음 달 달력에서 날짜를 골라 주세요.';
 if(!canBook)cartMessage=closedReservationMessage(range);
 else if(partial)cartMessage='이전에 일부만 담은 날짜가 있어요. 달력에서 그 날짜를 다시 눌러 주세요.';
 else if(items.length)cartMessage=`배송 ${deliveryCount(items)}일 · 배송비 무료`;
 byId('cart-delivery-count').textContent = cartMessage;
 byId('open-checkout').disabled = !items.length||partial||!canBook||noLongerAvailable(items,range);
 byId('open-checkout').textContent = editSession?'수정한 예약 확인 ↗':'배송 정보 입력 ↗';
 if(!items.length){
  cartItems.innerHTML = '<p class="cart-empty">아직 담은 메뉴가 없어요.</p>';
  return;
 }
 const sorted = [...items].sort((a,b)=>a.date.localeCompare(b.date));
 cartItems.innerHTML = ORDER_CATEGORIES.map(category=>{
  const group = sorted.filter(item=>shopProducts.get(item.id).category===category);
  if(!group.length)return '';
  const rows = [...new Set(group.map(item=>item.date))].map(date=>
   `<div class="cart-day"><div class="cart-day-heading"><p class="cart-date">${formatDay(date)}</p>
    <button type="button" class="text-button" data-remove-date="${date}" data-remove-category="${category}" aria-label="${formatDay(date)} ${SUBSCRIPTION_NAMES[category]} 전체 빼기">이날 전체 빼기</button></div>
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
   <h3><span>${SUBSCRIPTION_NAMES[category]} <small>${group.length}개</small></span><strong>${money(cartAmount(group))}</strong></h3>
   ${rows}
  </section>`;
 }).join('');
 if(focusKey?.where==='cart'){
  const buttons = [...cartItems.querySelectorAll('[data-portion]')];
  (buttons.find(button=>button.dataset.portion===focusKey.key)||buttons[0]||bulk).focus({preventScroll:true});
 }
}

function renderOrder(focusKey){
 const range = orderWindow();
 renderCalendar(focusKey,range);
 renderCart(focusKey,range);
}

function showMenuView(page){
 bookingView=page==='order';
 if(!bookingView){
  if(mobileCart.open)mobileCart.close();
  if(checkout.open)checkout.close();
 }
 if(page!=='menu'&&page!=='order')return;
 document.querySelectorAll('[data-order-view]').forEach(link=>{
  if(link.dataset.orderView===page)link.setAttribute('aria-current','page');
  else link.removeAttribute('aria-current');
 });
 renderOrder();
}

byId('jump-order-dates').addEventListener('click',()=>{
 const first = orderDays.querySelector('[data-day-toggle]:not(:disabled)');
 first?.focus({preventScroll:true});
 first?.scrollIntoView({block:'center'});
});

document.querySelectorAll('[data-order-category]').forEach(button=>{
 button.addEventListener('click',()=>{
  orderCategory=button.dataset.orderCategory;
  renderCalendar();
 });
});

orderDays.addEventListener('click',event=>{
 const button = event.target.closest('[data-day-toggle]');
 if(!button||button.disabled)return;
 const date = button.dataset.dayToggle;
 const range = orderWindow();
 if(!canChangeReservation(range)||!isInDeliveryMonth(date,range)||!isDeliveryDate(date))return;
 const menu = menuForDate(date,orderCategory);
 if(!menu.length)return;
 const items = cleanCart(activeCart(),range);
 const added = missingMenuItems(items,[date]);
 const full = !added.length;
 const next = full?items.filter(item=>item.date!==date||!menu.includes(item.id)):items.concat(added);
 updateCart(next,full?'그날의 메뉴를 모두 뺐습니다.':'그날의 메뉴를 모두 담았습니다.',{where:'calendar',date});
});

planForm.addEventListener('change',()=>renderPlan(orderWindow()));
planForm.addEventListener('submit',event=>{
 event.preventDefault();
 const range = orderWindow();
 const dates = planDates(planWeekdays(),range);
 const items = cleanCart(activeCart(),range);
 const added = missingMenuItems(items,dates);
 if(!added.length){
  renderPlan(range);
  return;
 }
 updateCart(items.concat(added),`${SUBSCRIPTION_NAMES[orderCategory]} ${dates.length}일치를 담았습니다.`);
 planSummary.focus({preventScroll:true});
});

byId('cart-all-portion').addEventListener('click',()=>{
 const items = cleanCart(activeCart());
 const portion = items.every(item=>item.portion===1.5)?1:1.5;
 updateCart(items.map(item=>({...item,portion})),portion===1.5?'모든 장바구니 상품을 1.5배로 변경했습니다.':'모든 장바구니 상품을 기본량으로 되돌렸습니다.');
});

byId('clear-cart').addEventListener('click',()=>{
 if(!activeCart().length||!window.confirm('장바구니에 담긴 모든 날짜의 메뉴를 비울까요?'))return;
 updateCart([],'장바구니를 모두 비웠습니다.');
});

cartItems.addEventListener('click',event=>{
 const button = event.target.closest('[data-portion],[data-remove-date]');
 if(!button)return;
 const {portion:key,removeDate,removeCategory} = button.dataset;
 const items = cleanCart(activeCart());
 const matches = item=>cartKey(item.date,item.id)===key;
 const next = button.dataset.portion
  ? items.map(item=>matches(item)?{...item,portion:item.portion===1.5?1:1.5}:item)
  : items.filter(item=>item.date!==removeDate||shopProducts.get(item.id).category!==removeCategory);
 updateCart(next,key?'담는 양과 가격을 변경했습니다.':'그날의 메뉴를 모두 뺐습니다.',{where:'cart',key});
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
 return `다음 달 식단 예약은 ${formatDay(range.opensOn)}부터예요.`;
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
 if(hasPartialDate(items))return;
 if(mobileCart.open)mobileCart.close();
 byId('checkout-error').textContent='';
 byId('checkout-order-summary').textContent=`${monthLabel.format(monthOf(range.firstDay))} 배송 ${deliveryCount(items)}일 · 메뉴 ${items.length}개 · ${money(cartAmount(items))}`;
 checkout.showModal();
}
byId('open-checkout').addEventListener('click',openCheckout);
byId('close-checkout').addEventListener('click',()=>checkout.close());

function deliveryDetails(){
 const details = Object.fromEntries(deliveryFieldNames.map(name=>[name,checkoutForm.elements[name].value.trim()]));
 const complex = DELIVERY_COMPLEXES.find(option=>option.id===details.complex);
 if(!complex||!details.customer||!/^01[016789]-?[0-9]{3,4}-?[0-9]{4}$/.test(details.phone)||
    !/^\d{1,4}$/.test(details.building)||!/^\d{1,5}$/.test(details.unit))return null;
 return {...details,complexName:complex.name};
}

checkoutForm.addEventListener('submit',event=>{
 event.preventDefault();
 refreshMenuPlan();
 if(!checkout.open)return;
 const now = new Date();
 const range = orderWindow(now);
 const items = activeCart();
 const error = byId('checkout-error');
 if(!canChangeReservation(range)){
  error.textContent=closedReservationMessage(range);
  return;
 }
 if(!items.length||noLongerAvailable(items,range)||hasPartialDate(items)){
  error.textContent='주문할 수 없는 날짜나 메뉴가 있어요. 장바구니를 다시 확인해 주세요.';
  return;
 }
 const delivery = deliveryDetails();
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
 const order = {
  ...delivery,
  id:previous?.id||crypto.randomUUID(),
  createdAt:previous?.createdAt||timestamp,
  updatedAt:timestamp,
  items:items.map(item=>{
    const product = orderItemProduct(item);
   return {...item,name:product.name,category:product.category,unitPrice:product.price,price:itemPrice(item)};
  }),
  total:cartAmount(items),
 };
 const orders = previous?shopState.orders.map(saved=>saved.id===order.id?order:saved):[order,...shopState.orders];
 if(!saveShop({cart:previous?shopState.cart:[],orders})){
  error.textContent='브라우저에 저장하지 못했어요. 장바구니는 그대로 두었습니다.';
  return;
 }
 checkout.close();
 if(editSession)endEdit();else checkoutForm.reset();
 renderOrder();
 renderHistory();
 byId('history-status').textContent=previous?'예약을 수정했습니다.':'예약 내역을 이 브라우저에 저장했습니다.';
 navigateTo('history');
});

function startEdit(order){
 const range = orderWindow();
 if(!range.isOpen||!order.items.length||noLongerAvailable(order.items,range)||hasPartialDate(order.items)){
  byId('history-status').textContent='예약 수정은 접수 중인 날짜의 기존 식단을 선택할 수 있을 때 가능해요.';
  return;
 }
 if(editSession)endEdit();
 const fields = Object.fromEntries(deliveryFieldNames.map(name=>[name,checkoutForm.elements[name].value]));
 const originalItems = new Map(order.items.map(item=>[cartKey(item.date,item.id),item]));
 editSession={id:order.id,updatedAt:order.updatedAt,firstDay:range.firstDay,items:cleanCart(order.items,range),originalItems,fields,consent:checkoutForm.elements.consent.checked};
 deliveryFieldNames.forEach(name=>checkoutForm.elements[name].value=order[name]||'');
 checkoutForm.elements.consent.checked=false;
 const first = [...editSession.items].sort((a,b)=>a.date.localeCompare(b.date))[0];
 orderCategory=shopProducts.get(first.id).category;
 navigateTo('order');
}

function endEdit(){
 deliveryFieldNames.forEach(name=>checkoutForm.elements[name].value=editSession.fields[name]);
 checkoutForm.elements.consent.checked=editSession.consent;
 editSession=null;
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
 const editable = range.isOpen&&items.length&&!noLongerAvailable(items,range)&&!hasPartialDate(items);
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
   <p>${escapeHTML(order.complexName)} ${escapeHTML(order.building)}동 ${escapeHTML(order.unit)}호 · ${escapeHTML(order.phone)}</p>
   ${order.deliveryNotes?`<p class="delivery-notes-preview">배송 요청사항 · ${escapeHTML(order.deliveryNotes)}</p>`:''}
   <details><summary>배송일별 예약 보기</summary>${details}</details>
  </div>
  <div class="history-actions"><strong>${money(order.total)}</strong>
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
 const closedEdit = editSession&&(noLongerAvailable(editSession.items,range)||hasPartialDate(editSession.items));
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
 if(cart.length<shopState.cart.length)updateCart(cart,'접수가 끝난 날짜의 메뉴를 장바구니에서 뺐습니다.');
 else renderOrder();
 renderHistory();
}

window.addEventListener('focus',refreshReservationPeriod);
window.setInterval(refreshReservationPeriod,60_000);

renderOrder();
renderHistory();
if(shopState.removed)byId('cart-status').textContent='예약이 끝난 날짜의 메뉴를 장바구니에서 뺐습니다.';

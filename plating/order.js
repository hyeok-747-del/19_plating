/* 장바구니와 예약 내역은 브라우저에 저장합니다. */
const ORDER_STORAGE_KEY = 'plating.orders.v1';
const LEGACY_STORAGE_KEY = 'plating.subscriptions.v1';
const ORDER_CATEGORIES = ['side','salad'];
const shopProducts = new Map(PRODUCTS.map(product => [product.id,product]));
const shopDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
const dateLabel = new Intl.DateTimeFormat('ko-KR',{timeZone:'UTC',month:'long',day:'numeric',weekday:'short'});
const byId = id => document.getElementById(id);
const orderDays = byId('order-days');
const cartItems = byId('order-cart-items');
const checkout = byId('checkout-dialog');
const checkoutForm = byId('checkout-form');
const mobileCart = byId('mobile-cart-dialog');
const cartPanel = byId('order-cart');
const cartDock = byId('order-cart-dock');
const mobileLayout = matchMedia('(max-width: 1080px)');
const deliveryFieldNames = ['customer','phone','complex','building','unit','deliveryNotes'];
let orderCategory = 'side';
let displayedMonth = monthOf(firstDeliveryDate());
let showPastMenu = false;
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

function firstOrderDate(){
 const today = new Date(shopDate.format(new Date())+'T00:00:00Z');
 today.setUTCDate(today.getUTCDate()+1);
 return isoDate(today);
}

function firstDeliveryDate(){
 const next = new Date(firstOrderDate()+'T00:00:00Z');
 while(!SHIPPING_DAYS.includes(next.getUTCDay()))next.setUTCDate(next.getUTCDate()+1);
 return isoDate(next);
}

function isAvailableDate(date,firstDay){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<firstDay)return false;
 const parsed = new Date(date+'T00:00:00Z');
 return SHIPPING_DAYS.includes(parsed.getUTCDay())&&isoDate(parsed)===date;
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

function cleanCart(items){
 const valid = new Map();
 const firstDay = firstOrderDate();
 for(const item of items){
  if(!item||!isAvailableDate(item.date,firstDay))continue;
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

function itemPrice(item){
 return Math.round(shopProducts.get(item.id).price*item.portion);
}

function cartAmount(items){
 return items.reduce((total,item)=>total+itemPrice(item),0);
}

function deliveryCount(items){
 return new Set(items.map(item=>item.date)).size;
}

function hasPartialDate(items){
 const keys = new Set(items.map(item=>cartKey(item.date,item.id)));
 return items.some(({date,id})=>menuForDate(date,shopProducts.get(id).category)
  .some(menuId=>!keys.has(cartKey(date,menuId))));
}

function allergensFor(id){
 return shopProducts.get(id).allergens.filter(name=>checkedAllergens.includes(name));
}

function renderCatalog(){
 const catalog=byId('order-catalog');
 if(catalog.dataset.category===orderCategory)return;
 catalog.dataset.category=orderCategory;
 catalog.innerHTML=PRODUCTS.filter(product=>product.category===orderCategory).map(product=>
  `<a href="detail.html?id=${product.id}"><img src="${product.image}" alt="" loading="lazy"><strong>${product.name}</strong><small>${money(product.price)}</small></a>`
 ).join('');
}

function renderCalendar(focusKey){
 renderCatalog();
 const year = displayedMonth.getUTCFullYear();
 const month = displayedMonth.getUTCMonth();
 const firstDay = firstOrderDate();
 const selected = new Set(activeCart().map(item=>cartKey(item.date,item.id)));
 const markup = [];
 const length = new Date(Date.UTC(year,month+1,0)).getUTCDate();
 let hasPastDays = false;

 byId('order-month-title').textContent = `${year}년 ${month+1}월`;
 byId('order-previous').disabled = displayedMonth<=monthOf(shopDate.format(new Date()));
 document.querySelectorAll('[data-order-category]').forEach(button=>{
  button.setAttribute('aria-pressed',String(button.dataset.orderCategory===orderCategory));
 });

 for(let day=1;day<=length;day++){
  const date = isoDate(new Date(Date.UTC(year,month,day)));
  const menu = menuForDate(date,orderCategory);
  if(!menu.length)continue;
  const available = isAvailableDate(date,firstDay);
  if(!available){
   hasPastDays = true;
   if(!showPastMenu)continue;
  }
  if(!markup.length){
   markup.push('<span class="order-day-gap" aria-hidden="true"></span>'.repeat(new Date(date+'T00:00:00Z').getUTCDay()-1));
  }
  const count = menu.filter(id=>selected.has(cartKey(date,id))).length;
  const full = count===menu.length;
  const price = cartAmount(menu.map(id=>({id,portion:1})));
  const status = !available?'마감':full?'✓ 모두 담김':count?`+${menu.length-count}종 담기`:'모두 담기';
  const dateAction = full?'전체 빼기':count?'나머지 메뉴 담기':`${money(price)} 구성 담기`;
  markup.push(`<article class="order-day ${available?'':'order-day-closed'} ${count?'order-day-selected':''}" data-calendar-date="${date}">
   <button type="button" class="order-day-button" data-day-toggle="${date}" ${available?'':'disabled'} aria-pressed="${full}"
     aria-label="${formatDay(date)} ${SUBSCRIPTION_NAMES[orderCategory]} ${available?dateAction:'예약 마감'}" aria-describedby="day-menu-${date}">
    <span class="order-day-heading"><time datetime="${date}"><strong>${day}</strong><span>${formatDay(date)}</span></time><span class="order-day-state">${status}</span></span>
   <span class="order-day-menu" id="day-menu-${date}">${menu.map(id=>{
    const product = shopProducts.get(id);
    const allergens = allergensFor(id);
    return `<span class="calendar-item"><span class="calendar-item-text"><strong>${product.name}</strong><small>${money(product.price)}${allergens.length?` <span class="order-allergy" title="${allergens.join(', ')}">⚠</span>`:''}</small></span></span>`;
   }).join('')}</span>
   <span class="order-day-price">${menu.length}종 ${money(price)}${count?` <span>· ${count}종 담김</span>`:''}</span>
   </button>
  </article>`);
 }

 orderDays.innerHTML = markup.length?markup.join(''):'<p class="order-no-dates">이 달의 예약은 마감됐어요. 다음 달을 선택해 주세요.</p>';
 const pastToggle = byId('show-past-menu');
 pastToggle.hidden = !hasPastDays;
 pastToggle.setAttribute('aria-pressed',String(showPastMenu));
 pastToggle.textContent = showPastMenu?'지난 날짜 메뉴 접기':'지난 날짜 메뉴 보기';
 if(focusKey?.where==='calendar'){
  const target = orderDays.querySelector(`[data-day-toggle="${focusKey.date}"]`);
  target?.focus({preventScroll:true});
 }
}

function renderCart(focusKey){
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
 byId('cart-delivery-count').textContent = partial?'이전에 일부만 담은 날짜가 있어요. 달력에서 그 날짜를 다시 눌러 주세요.':items.length?`배송 ${deliveryCount(items)}일 · 배송비 무료`:'달력에서 날짜를 골라 주세요.';
 byId('open-checkout').disabled = !items.length||partial;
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
     const product = shopProducts.get(item.id);
     const allergens = allergensFor(item.id);
     return `<div class="cart-line">
      <div class="cart-line-top">
       <a href="detail.html?id=${item.id}" title="${escapeHTML(product.name)}">${escapeHTML(product.name)}</a>
       <button type="button" data-portion="${cartKey(date,item.id)}" aria-pressed="${item.portion===1.5}" aria-label="${formatDay(date)} ${product.name} 1.5배">${item.portion===1.5?'✓ ':''}1.5배</button>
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
 renderCalendar(focusKey);
 renderCart(focusKey);
}

function moveMonth(offset){
 const year = displayedMonth.getUTCFullYear();
 const month = displayedMonth.getUTCMonth();
 const next = new Date(Date.UTC(year,month+offset,1));
 if(next<monthOf(shopDate.format(new Date())))return;
 displayedMonth = next;
 renderCalendar();
}

byId('order-previous').addEventListener('click',()=>moveMonth(-1));
byId('order-next').addEventListener('click',()=>moveMonth(1));
byId('order-this-month').addEventListener('click',()=>{
 displayedMonth=monthOf(shopDate.format(new Date()));
 renderCalendar();
});
byId('show-past-menu').addEventListener('click',()=>{
 showPastMenu=!showPastMenu;
 renderCalendar();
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
 const menu = menuForDate(date,orderCategory);
 if(!isAvailableDate(date,firstOrderDate())||!menu.length)return;
 const items = cleanCart(activeCart());
 const keys = new Set(items.map(item=>cartKey(item.date,item.id)));
 const full = menu.every(product=>keys.has(cartKey(date,product)));
 const next = full?items.filter(item=>item.date!==date||!menu.includes(item.id)):items.concat(menu
  .filter(product=>!keys.has(cartKey(date,product))).map(product=>({id:product,date,portion:1})));
 updateCart(next,full?'그날의 메뉴를 모두 뺐습니다.':'그날의 메뉴를 모두 담았습니다.',{where:'calendar',date});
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
 mobileCart.append(cartPanel);
 mobileCart.showModal();
 byId('close-mobile-cart').focus();
});
byId('close-mobile-cart').addEventListener('click',()=>mobileCart.close());
mobileCart.addEventListener('close',()=>cartDock.append(cartPanel));
mobileLayout.addEventListener('change',event=>{
 if(!event.matches&&mobileCart.open)mobileCart.close();
});

function noLongerAvailable(items){
 return cleanCart(items).length!==items.length;
}

function openCheckout(){
 const items = activeCart();
 if(!items.length||hasPartialDate(items))return;
 if(noLongerAvailable(items)){
  const message = '일부 메뉴의 예약이 마감됐습니다. 장바구니를 확인해 주세요.';
  if(!editSession)updateCart(cleanCart(items),message);
  byId('cart-error').textContent=message;
  return;
 }
 if(mobileCart.open)mobileCart.close();
 byId('checkout-error').textContent='';
 byId('checkout-order-summary').textContent=`메뉴 ${items.length}개 · 배송 ${deliveryCount(items)}일 · ${money(cartAmount(items))}`;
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
 const items = activeCart();
 const error = byId('checkout-error');
 const delivery = deliveryDetails();
 if(!items.length||noLongerAvailable(items)||hasPartialDate(items)){
  error.textContent='주문할 수 없는 날짜나 메뉴가 있어요. 장바구니를 다시 확인해 주세요.';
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
 const now = new Date().toISOString();
 const order = {
  ...delivery,
  id:previous?.id||crypto.randomUUID(),
  createdAt:previous?.createdAt||now,
  updatedAt:now,
  items:items.map(item=>{
   const product = shopProducts.get(item.id);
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
 if(noLongerAvailable(order.items)){
  byId('history-status').textContent='이미 지난 날짜나 판매가 끝난 메뉴가 있어 이 예약은 내역에서만 확인할 수 있어요.';
  return;
 }
 if(editSession)endEdit();
 const fields = Object.fromEntries(deliveryFieldNames.map(name=>[name,checkoutForm.elements[name].value]));
 editSession={id:order.id,updatedAt:order.updatedAt,items:cleanCart(order.items),fields,consent:checkoutForm.elements.consent.checked};
 deliveryFieldNames.forEach(name=>checkoutForm.elements[name].value=order[name]||'');
 checkoutForm.elements.consent.checked=false;
 const first = [...editSession.items].sort((a,b)=>a.date.localeCompare(b.date))[0];
 displayedMonth=monthOf(first.date);
 orderCategory=shopProducts.get(first.id).category;
 renderOrder();
 navigateTo('order');
}

function endEdit(){
 deliveryFieldNames.forEach(name=>checkoutForm.elements[name].value=editSession.fields[name]);
 checkoutForm.elements.consent.checked=editSession.consent;
 editSession=null;
 renderOrder();
}

byId('cancel-order-edit').addEventListener('click',()=>{
 endEdit();
 if(mobileCart.open)mobileCart.close();
 navigateTo('history');
});

function renderSavedOrder(order){
 const items = [...order.items].sort((a,b)=>a.date.localeCompare(b.date));
 const dates = [...new Set(items.map(item=>item.date))];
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
   <p>배송 ${dates.length}일 · 메뉴 ${items.length}개</p>
   <p>${escapeHTML(order.complexName)} ${escapeHTML(order.building)}동 ${escapeHTML(order.unit)}호 · ${escapeHTML(order.phone)}</p>
   ${order.deliveryNotes?`<p class="delivery-notes-preview">배송 요청사항 · ${escapeHTML(order.deliveryNotes)}</p>`:''}
   <details><summary>배송일별 예약 보기</summary>${details}</details>
  </div>
  <div class="history-actions"><strong>${money(order.total)}</strong>
   <button class="secondary" type="button" data-edit-order="${escapeHTML(order.id)}">예약 수정</button>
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
 const entries = shopState.orders.map(renderSavedOrder).concat(legacyOrders.map(renderLegacyOrder));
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
 if(saved&&editSession?.id===pendingDeletion.id)endEdit();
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

renderOrder();
renderHistory();
if(shopState.removed)byId('cart-status').textContent='예약이 끝난 날짜의 메뉴를 장바구니에서 뺐습니다.';

/* 예약 정보는 이 브라우저의 localStorage에 저장합니다. */
const STORAGE_KEY = 'plating.subscriptions.v1';
const PACK_CHOICES = {salad:[2,3,4], side:[3,4,5,6]};
const ORDER_TYPES = {salad:['salad'], side:['side'], both:['salad','side']};
const WEEKDAY_NAMES = {1:'월요일', 3:'수요일', 5:'금요일'};
const productById = new Map(PRODUCTS.map(product => [product.id, product]));
const form = document.querySelector('#subscription-form');
const field = name => form.elements.namedItem(name);
const complexInput = field('complex');
const packInputs = {salad:field('saladPacks'), side:field('sidePacks')};
const weekdaysInputs = [...form.querySelectorAll('[name="weekday"]')];
const scheduleBox = document.querySelector('#schedule');
const menuReview = document.querySelector('#reservation-menu-review');
const startCalendarDays = document.querySelector('#start-calendar-days');
const menuOverrides = new Map();
let subscriptions = [];
let schedule = [];
let editingId = null;
let pendingDelete = null;

for(const complex of DELIVERY_COMPLEXES){
 complexInput.add(new Option(complex.name, complex.id));
}
for(const [category,counts] of Object.entries(PACK_CHOICES)){
 const input = packInputs[category];
 const placeholder = new Option('수량 선택', '');
 placeholder.disabled = true;
 input.add(placeholder);
 counts.forEach((count,index) => input.add(new Option(count+'팩', String(count), index===0, index===0)));
}
document.querySelector('#allergens').innerHTML = ALLERGENS.map(allergen =>
 `<label><input type="checkbox" name="allergy" value="${allergen}">${allergen}</label>`
).join('');

function notify(message){
 document.querySelector('#form-message').textContent = message;
}

try{
 const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]');
 if(!Array.isArray(saved))throw Error();
 subscriptions = saved.filter(record => record&&typeof record.id==='string'&&record.customer&&record.address&&record.phone&&Array.isArray(record.schedule));
}catch{
 notify('저장 내역을 읽지 못했습니다. 브라우저 저장소 설정을 확인해 주세요.');
}

function persist(next){
 try{
  localStorage.setItem(STORAGE_KEY,JSON.stringify(next));
 }catch{
  notify('저장 공간이 부족하거나 저장이 차단되었습니다. 브라우저 설정을 확인해 주세요.');
  return false;
 }
 subscriptions = next;
 renderHistory();
 return true;
}

function selectedComplex(){
 return DELIVERY_COMPLEXES.find(complex => complex.id===complexInput.value);
}
function savedComplex(record){
 const address = (record.deliveryVerification?.address||record.address||'').trim().replace(/^대구 /,'대구광역시 ');
 return DELIVERY_COMPLEXES.find(complex => complex.id===record.complexId)||
  DELIVERY_COMPLEXES.find(complex => complex.address===address);
}

function savedOrder(record){
 if(record.planVersion===6)return {quantities:record.quantities, rows:record.schedule};
 const category = record.category==='side'?'side':'salad';
 const savedCount = Number(record.packsPerShipment);
 const count = PACK_CHOICES[category].includes(savedCount)?savedCount:2;
 return {
  quantities:{[category]:count},
  rows:record.schedule.map(({date,custom,products}) => ({date,menus:{[category]:{custom,products}}}))
 };
}

function settings(){
 const orderType = field('orderType').value;
 return {
  quantities:Object.fromEntries(ORDER_TYPES[orderType].map(category => [category,Number(packInputs[category].value)])),
  frequency:Number(field('frequency').value),
  weeks:Number(field('weeks').value),
  weekdays:weekdaysInputs.filter(input => input.checked).map(input => Number(input.value)),
  start:field('start').value,
  allergies:[...form.querySelectorAll('[name="allergy"]:checked')].map(input => input.value)
 };
}

function packsInSlot(quantity,slot,menuCount=2){
 return Math.floor(quantity/menuCount)+Number(slot<quantity%menuCount);
}

function menuPortions(menu,quantity){
 return menu.products.map((id,slot) => ({id,packs:packsInSlot(quantity,slot,menu.products.length)}));
}

function priceForMenu(menu,quantity){
 return menuPortions(menu,quantity).reduce((sum,{id,packs}) => sum+(productById.get(id)?.price||0)*packs,0);
}

function orderTotals(rows,quantities){
 return Object.entries(quantities).map(([category,quantity]) => ({
  category,
  quantity,
  packs:quantity*rows.length,
  price:rows.reduce((sum,row) => sum+priceForMenu(row.menus[category],quantity),0)
 }));
}

function totalPrice(rows,quantities=settings().quantities){
 return orderTotals(rows,quantities).reduce((sum,item) => sum+item.price,0);
}

function orderLabel(quantities){
 return Object.keys(quantities).map(category => SUBSCRIPTION_NAMES[category]).join(' + ');
}

function productCard(product){
 return `<article class="product-card">
    <a class="product-image" href="detail.html?id=${product.id}">
      ${product.image?`<img src="${product.image}" alt="${product.name}" loading="lazy">`:''}
      <span class="badge">${product.badge}</span><span class="round-arrow">↗</span>
    </a>
    <div class="product-meta"><span>${CATEGORIES[product.category]}</span><span>${product.nutrition[0]} kcal</span></div>
    <h3><a href="detail.html?id=${product.id}">${product.name}</a></h3><p>${product.description}</p>
    <div class="product-bottom"><strong>${money(product.price)}</strong><a href="detail.html?id=${product.id}" aria-label="${product.name} 상세정보">상세정보 ↗</a></div>
  </article>`;
}

function renderProducts(category='all'){
 const catalog = PRODUCTS.filter(product => Object.hasOwn(SUBSCRIPTION_NAMES,product.category));
 document.querySelector('#filters').innerHTML = [['all','전체 메뉴'],...Object.entries(SUBSCRIPTION_NAMES)].map(([id,name]) =>
  `<button type="button" data-category="${id}" class="${id===category?'active':''}" aria-pressed="${id===category}">${name}${id==='all'?` <small>${catalog.length}</small>`:''}</button>`
 ).join('');
 document.querySelector('#products').innerHTML = catalog.filter(product => category==='all'||product.category===category).map(productCard).join('');
}

document.querySelector('#filters').addEventListener('click',event=>{
 const button = event.target.closest('[data-category]');
 if(button)renderProducts(button.dataset.category);
});

const localDate = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const tomorrow = new Date();
tomorrow.setDate(tomorrow.getDate()+1);
const earliestStart = localDate(tomorrow);
const shortDate = new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',weekday:'short'});
let startCalendarMonth = new Date(tomorrow.getFullYear(),tomorrow.getMonth(),1);

function selectedDaysLabel(days){
 return days.map(day => WEEKDAY_NAMES[day]).filter(Boolean).join(' · ')||'요일을 선택해 주세요';
}

// 첫 배송일부터 7일씩 계산해 선택한 요일마다 한 번씩 배송합니다.
function deliveryDates(config){
 if(!config.start||!config.weekdays.length)return [];
 const firstDate = new Date(config.start+'T12:00:00');
 if(Number.isNaN(firstDate.getTime()))return [];
 const dates = [];
 for(let offset=0;offset<config.weeks*7;offset++){
  const day = new Date(firstDate);
  day.setDate(day.getDate()+offset);
  if(config.weekdays.includes(day.getDay()))dates.push(localDate(day));
 }
 return dates;
}

function showStartMonth(date){
 const day = new Date(date+'T12:00:00');
 startCalendarMonth = new Date(day.getFullYear(),day.getMonth(),1);
}

function alignStartToWeekdays(){
 const {start,weekdays} = settings();
 if(!weekdays.length){
  field('start').value = '';
  return;
 }
 const firstPossibleDay = start>=earliestStart?start:earliestStart;
 field('start').value = weekdays.map(day => nextWeekdayDate(firstPossibleDay,day)).sort()[0];
 showStartMonth(field('start').value);
}

function canChooseStartDay(date,weekdays){
 const day = new Date(date+'T12:00:00').getDay();
 return date>=earliestStart&&SHIPPING_DAYS.includes(day)&&weekdays.includes(day);
}

function renderStartCalendar({start,weekdays}){
 const year = startCalendarMonth.getFullYear();
 const month = startCalendarMonth.getMonth();
 const offset = (startCalendarMonth.getDay()+6)%7;
 const count = new Date(year,month+1,0).getDate();
 const focusedDay = startCalendarDays.contains(document.activeElement)?document.activeElement.dataset.startDay:null;
 document.querySelector('#start-calendar-month').textContent = startCalendarMonth.toLocaleDateString('ko-KR',{year:'numeric',month:'long'});
 document.querySelector('#start-previous').disabled = localDate(startCalendarMonth)<=earliestStart.slice(0,7)+'-01';
 startCalendarDays.innerHTML = '<span aria-hidden="true"></span>'.repeat(offset)+Array.from({length:count},(_,index)=>{
  const date = new Date(year,month,index+1);
  const value = localDate(date);
  const label = date.toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'long'});
  return `<button type="button" data-start-day="${value}" aria-label="${label}" aria-pressed="${value===start}" ${canChooseStartDay(value,weekdays)?'':'disabled'}>${index+1}</button>`;
 }).join('');
 if(focusedDay)startCalendarDays.querySelector(`[data-start-day="${focusedDay}"]:not(:disabled)`)?.focus({preventScroll:true});
 document.querySelector('#start-calendar-selection').textContent = start
  ? '첫 배송일 · '+new Date(start+'T12:00:00').toLocaleDateString('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'long'})
  : '배송 요일과 이용 시작일을 선택해 주세요.';
}

function changeStartMonth(offset){
 startCalendarMonth = new Date(startCalendarMonth.getFullYear(),startCalendarMonth.getMonth()+offset,1);
 renderStartCalendar(settings());
}

document.querySelector('#start-previous').addEventListener('click',()=>changeStartMonth(-1));
document.querySelector('#start-next').addEventListener('click',()=>changeStartMonth(1));
startCalendarDays.addEventListener('click',event=>{
 const day = event.target.closest('button[data-start-day]');
 if(!day||!canChooseStartDay(day.dataset.startDay,settings().weekdays))return;
 field('start').value = day.dataset.startDay;
 rebuild();
});

function overrideKey(date,category){
 return date+'-'+category;
}

function isReplacementAllowed(id,category){
 return productById.get(id)?.category===category&&(category!=='salad'||SALAD_REPLACEMENT_IDS.includes(id));
}

function matchingAllergens(product,allergies){
 return product.allergens.filter(allergen => allergies.includes(allergen));
}

function replacementProducts(category,allergies=settings().allergies){
 return PRODUCTS.filter(product => isReplacementAllowed(product.id,category)&&!matchingAllergens(product,allergies).length);
}

function menuConflicts(ids,allergies){
 return [...new Set(ids)].flatMap(id=>{
  const product = productById.get(id);
  const allergens = matchingAllergens(product,allergies);
  return allergens.length?[{product,allergens}]:[];
 });
}

function conflictList(conflicts){
 return conflicts.map(({product,allergens}) =>
  `<li><strong>${escapeHTML(product.name)}</strong> · ${escapeHTML(allergens.join(', '))}</li>`
 ).join('');
}

function hasUnavailableReplacement(){
 return schedule.some(row => Object.entries(row.menus).some(([category,menu]) =>
  menu.custom&&menu.products.some(id => !isReplacementAllowed(id,category))
 ));
}

function validationMessage(config){
 for(const [category,count] of Object.entries(config.quantities)){
  const choices = PACK_CHOICES[category];
  if(!choices.includes(count)){
   return `${SUBSCRIPTION_NAMES[category]} 수량을 배송일마다 ${choices[0]}~${choices.at(-1)}팩 중에서 골라 주세요.`;
  }
 }
 if(config.weekdays.length!==config.frequency){
  return `주 ${config.frequency}회 플랜에 맞춰 요일을 ${config.frequency}개 선택해 주세요.`;
 }
 if(!schedule.length)return '이용 시작일을 선택해 주세요.';
 if(hasUnavailableReplacement()){
  return '이전에 선택한 대체 샐러드 중 변경이 필요한 메뉴가 있습니다. 배송일별 메뉴에서 다시 골라 주세요.';
 }
 return '';
}

function renderProductChoices(config){
 for(const [category,input] of Object.entries(packInputs)){
  const active = Object.hasOwn(config.quantities,category);
  const count = config.quantities[category];
  document.querySelector('#'+category+'-pack-options').hidden = !active;
  input.disabled = !active;
  document.querySelector('#'+category+'-pack-allocation').textContent = count
   ? `첫째 메뉴 ${packsInSlot(count,0)}팩 · 둘째 메뉴 ${packsInSlot(count,1)}팩`
   : '배송 1회 기준 수량을 골라 주세요.';
 }
}

function renderAllergyWarning(config){
 const ids = schedule.flatMap(row => Object.values(row.menus).flatMap(menu => menu.products));
 const conflicts = menuConflicts(ids,config.allergies);
 const box = document.querySelector('#allergy-warning');
 box.hidden = !config.allergies.length;
 box.classList.toggle('has-conflicts',conflicts.length>0);
 box.innerHTML = conflicts.length
  ? `<strong>선택하신 알레르기 성분이 들어 있는 메뉴</strong><ul>${conflictList(conflicts)}</ul><p>배송일별 메뉴에서 해당 날짜의 구성과 대체 메뉴를 확인할 수 있어요.</p>`
  : '<strong>현재 식단에 등록된 성분 중 선택한 성분은 확인되지 않았습니다.</strong><p>상품 상세의 원재료와 제조 환경을 확인해 주세요.</p>';
}

function renderReplacementFields(menu,quantity,category,key,choices,allergies){
 const selects = menuPortions(menu,quantity).map(({id,packs},slot)=>{
  const selected = productById.get(id);
  const allowed = isReplacementAllowed(id,category);
  const options = allowed&&!choices.includes(selected)?[selected,...choices]:choices;
  const placeholder = allowed?'':'<option value="" selected disabled>메뉴를 다시 선택해 주세요</option>';
  return `<label>${slot+1}번째 메뉴 (${packs}팩)
    <select id="menu-${key}-slot-${slot}" data-menu-slot="${slot}">
      ${placeholder}${options.map(product =>
       `<option value="${product.id}" ${product.id===id?'selected':''}>${escapeHTML(product.name)} · ${money(product.price)}${matchingAllergens(product,allergies).length?' ⚠ 확인 성분 포함':''}</option>`
      ).join('')}
    </select></label>`;
 }).join('');
 return `<div class="replacement-selects">${selects}</div>
  <button type="button" class="text-button" id="menu-${key}-copy" data-copy-meal
    ${isReplacementAllowed(menu.products[0],category)?'':'disabled'}>두 번째도 같은 메뉴로 받기</button>`;
}

function renderShipmentMenu(date,category,menu,quantity,conflicts,choices,allergies){
 const key = overrideKey(date,category);
 const heading = `<h4>${SUBSCRIPTION_NAMES[category]}</h4>`;
 if(!quantity)return `<section class="shipment-menu" data-meal-category="${category}">${heading}<p class="small muted">배송 수량을 골라 주세요.</p></section>`;
 const portions = menuPortions(menu,quantity);
 const energy = portions.reduce((sum,{id,packs}) => sum+productById.get(id).nutrition[0]*packs,0);
 const protein = portions.reduce((sum,{id,packs}) => sum+productById.get(id).nutrition[2]*packs,0);
 const label = `${shortDate.format(new Date(date+'T12:00:00'))} ${SUBSCRIPTION_NAMES[category]} 메뉴`;
 const menuOptions = menu.custom
  ? renderReplacementFields(menu,quantity,category,key,choices,allergies)
  : `<div class="default-meals">${portions.map(({id,packs}) =>
     `<a href="detail.html?id=${id}">${escapeHTML(productById.get(id).name)} · ${packs}팩</a>`
    ).join('')}</div>`;
 return `<section class="shipment-menu" data-meal-category="${category}">
  <div class="shipment-menu-heading">${heading}<span>${quantity}팩</span></div>
  <div class="meal-mode-options" role="group" aria-label="${label}">
   <label><input type="radio" id="menu-${key}-default" name="menu-${key}" data-menu-mode value="default" ${menu.custom?'':'checked'}> 기본 식단</label>
   <label><input type="radio" id="menu-${key}-custom" name="menu-${key}" data-menu-mode value="custom" ${menu.custom?'checked':''} ${!choices.length&&!menu.custom?'disabled':''}> 대체 메뉴</label>
  </div>
  ${menuOptions}
  ${!choices.length?`<p class="small muted">선택하신 성분을 제외한 대체 메뉴가 없어요.</p>`:''}
  ${conflicts.length?`<div class="shipment-allergy"><strong>⚠ 확인한 알레르기 성분이 포함된 메뉴</strong><ul>${conflictList(conflicts)}</ul></div>`:''}
  <p class="shipment-nutrition">${quantity}팩 합계 ${energy} kcal · 단백질 ${protein}g <span>(샘플값)</span></p>
 </section>`;
}

function renderSchedule(config=settings()){
 const {quantities,allergies} = config;
 const categories = Object.keys(quantities);
 const choices = Object.fromEntries(categories.map(category => [category,replacementProducts(category,allergies)]));
 const focusId = scheduleBox.contains(document.activeElement)?document.activeElement.id:'';
 scheduleBox.innerHTML = schedule.length?schedule.map(row=>{
  const conflicts = Object.fromEntries(categories.map(category => [category,menuConflicts(row.menus[category].products,allergies)]));
  const price = categories.reduce((sum,category) => sum+priceForMenu(row.menus[category],quantities[category]),0);
  return `<article class="shipment-choice ${Object.values(conflicts).some(items => items.length)?'has-allergen':''}" data-delivery-date="${row.date}">
   <div class="shipment-heading"><h3><time datetime="${row.date}">${shortDate.format(new Date(row.date+'T12:00:00'))}</time></h3><span>${money(price)}</span></div>
   ${categories.map(category=>renderShipmentMenu(row.date,category,row.menus[category],quantities[category],conflicts[category],choices[category],allergies)).join('')}
  </article>`;
 }).join(''):'<p class="small muted">배송 요일과 시작일을 선택하면 식단이 표시됩니다.</p>';
 if(focusId)document.getElementById(focusId)?.focus({preventScroll:true});
}

function menuContext(control){
 const date = control.closest('[data-delivery-date]').dataset.deliveryDate;
 const category = control.closest('[data-meal-category]').dataset.mealCategory;
 const menu = schedule.find(row => row.date===date).menus[category];
 return {category, key:overrideKey(date,category), menu};
}

scheduleBox.addEventListener('change',event=>{
 const control = event.target;
 if(!control.matches('[data-menu-mode],[data-menu-slot]'))return;
 const {category,key,menu} = menuContext(control);
 const choices = replacementProducts(category);
 if(control.matches('[data-menu-slot]')){
  if(!choices.some(product => product.id===control.value))return;
  const products = [...menu.products];
  products[Number(control.dataset.menuSlot)] = control.value;
  menuOverrides.set(key,{custom:true,products});
 }else if(control.value==='default'){
  menuOverrides.delete(key);
 }else if(choices.length){
  const ids = choices.map(product => product.id);
  const fallback = menu.products.find(id => ids.includes(id))||ids[0];
  menuOverrides.set(key,{custom:true,products:menu.products.map(id => ids.includes(id)?id:fallback)});
 }
 rebuild();
});

scheduleBox.addEventListener('click',event=>{
 const control = event.target.closest('[data-copy-meal]');
 if(!control)return;
 const {category,key,menu} = menuContext(control);
 const first = menu.products[0];
 if(!isReplacementAllowed(first,category))return;
 menuOverrides.set(key,{custom:true,products:[first,first]});
 rebuild();
});

function updateTotal(config){
 const totals = orderTotals(schedule,config.quantities);
 const totalPacks = totals.reduce((sum,item) => sum+item.packs,0);
 document.querySelector('#summary-title').textContent = orderLabel(config.quantities);
 document.querySelector('#summary-lines').innerHTML = `
  <ul class="summary-items">${totals.map(({category,quantity,packs,price}) => `<li class="summary-item">
   <div><strong>${SUBSCRIPTION_NAMES[category]}</strong><small>${quantity?`1회 ${quantity}팩 × ${schedule.length}회 · 총 ${packs}팩`:'수량을 선택해 주세요'}</small></div>
   <strong>${money(price)}</strong>
  </li>`).join('')}</ul>
  <dl class="summary-delivery">
   <div><dt>배송 요일</dt><dd>${selectedDaysLabel(config.weekdays)}</dd></div>
   <div><dt>구독 기간</dt><dd>${config.weeks}주 · 총 ${schedule.length}회</dd></div>
   <div><dt>첫 배송일</dt><dd>${schedule.length?shortDate.format(new Date(schedule[0].date+'T12:00:00')):'선택 필요'}</dd></div>
  </dl>
  <p class="summary-line pack-highlight"><span>전체 배송 수량</span><strong>${totalPacks}팩</strong></p>`;
 document.querySelector('#total').textContent = money(totals.reduce((sum,item) => sum+item.price,0));
}

function rebuild(){
 const config = settings();
 const categories = Object.keys(config.quantities);
 schedule = deliveryDates(config).map(date => ({
  date,
  menus:Object.fromEntries(categories.map(category => [
   category,menuOverrides.get(overrideKey(date,category))||{custom:false,products:menuForDate(date,category)}
  ]))
 }));
 const message = validationMessage(config);
 document.querySelector('#weekday-hint').textContent = config.frequency===SHIPPING_DAYS.length
  ? '월·수·금 자동 선택'
  : `${config.weekdays.length}/${config.frequency}개 선택${config.weekdays.length===config.frequency?' · 변경하려면 선택 해제':''}`;
 document.querySelector('#menu-error').textContent = message;
 document.querySelector('#submit-button').disabled = !!message||!selectedComplex();
 document.querySelector('#reservation-menu-title').textContent = schedule.length
  ? `배송일별 메뉴 확인·변경 (${schedule.length}일)`
  : '배송일별 메뉴 확인·변경';
 if(hasUnavailableReplacement())menuReview.open = true;
 weekdaysInputs.forEach(input=>{
  input.disabled = config.frequency===SHIPPING_DAYS.length||(!input.checked&&config.weekdays.length>=config.frequency);
 });
 renderProductChoices(config);
 renderStartCalendar(config);
 renderSchedule(config);
 renderAllergyWarning(config);
 updateTotal(config);
}

form.addEventListener('change',event=>{
 const name = event.target.name;
 if(name==='frequency'){
  const frequency = Number(field('frequency').value);
  if(frequency===SHIPPING_DAYS.length){
   weekdaysInputs.forEach(input => input.checked=true);
  }else{
   weekdaysInputs.filter(input => input.checked).slice(frequency).forEach(input => input.checked=false);
  }
 }
 if(name==='frequency'||name==='weekday')alignStartToWeekdays();
 if(['orderType','saladPacks','sidePacks','frequency','weeks','weekday','allergy','complex'].includes(name))rebuild();
});

form.addEventListener('submit',event=>{
 event.preventDefault();
 const config = settings();
 const message = validationMessage(config);
 if(message)return notify(message);
 if(schedule.length!==config.frequency*config.weeks)return notify('배송 일정을 다시 확인해 주세요.');
 const complex = selectedComplex();
 if(!complex)return notify('배송받을 단지를 선택해 주세요.');
 const customer = field('customer').value.trim();
 const phone = field('phone').value.trim();
 const building = field('building').value.trim();
 const unit = field('unit').value.trim();
 if(!customer||!/^01[016789]-?[0-9]{3,4}-?[0-9]{4}$/.test(phone)||!/^\d{1,4}$/.test(building)||!/^\d{1,5}$/.test(unit)){
  return notify('이름, 휴대전화 번호, 동과 호수를 확인해 주세요.');
 }
 if(!field('consent').checked)return notify('예약 내역 저장에 동의해 주세요.');
 const record = {
  ...config, planVersion:6, complexId:complex.id, address:complex.address, building, unit, customer, phone,
  deliveryNotes:field('deliveryNotes').value.trim(),
  id:editingId||crypto.randomUUID(),
  schedule:structuredClone(schedule),
  total:totalPrice(schedule,config.quantities),
  createdAt:subscriptions.find(saved => saved.id===editingId)?.createdAt||new Date().toISOString()
 };
 const wasEditing = !!editingId;
 const next = wasEditing?subscriptions.map(saved => saved.id===editingId?record:saved):[record,...subscriptions];
 if(!persist(next))return;
 resetEditor();
 document.querySelector('#history-status').textContent = wasEditing?'예약 내역을 수정했습니다.':'예약이 이 브라우저에 저장되었습니다.';
 window.navigateTo?.('history');
});

function resetEditor(){
 editingId = null;
 menuOverrides.clear();
 form.reset();
 field('start').value = '';
 menuReview.open = false;
 alignStartToWeekdays();
 document.querySelector('#submit-button').textContent = '예약 내역 저장하기 ↗';
 document.querySelector('#cancel-edit').hidden = true;
 notify('');
 rebuild();
}

document.querySelector('#cancel-edit').addEventListener('click',()=>{
 resetEditor();
 document.querySelector('#history-status').textContent = '수정을 취소했습니다.';
 window.navigateTo?.('history');
});

function renderHistoryCard(record){
 const {quantities,rows} = savedOrder(record);
 const totalPacks = Object.values(quantities).reduce((sum,quantity) => sum+quantity,0)*rows.length;
 const dateMenus = rows.map(row=>`<div class="history-menu">
  <strong>${escapeHTML(row.date)}</strong>
  ${Object.entries(row.menus).map(([category,menu]) =>
   `<p class="small"><strong>${SUBSCRIPTION_NAMES[category]}</strong> · ${menuPortions(menu,quantities[category]).map(({id,packs})=>
    `${escapeHTML(productById.get(id)?.name||'판매 종료 상품')} ${packs}팩`
   ).join(' + ')}${menu.custom?' (대체 메뉴)':''}</p>`
  ).join('')}
 </div>`).join('');
 const unit = record.building&&record.unit?`${escapeHTML(record.building)}동 ${escapeHTML(record.unit)}호`:escapeHTML(record.addressDetail||'');
 return `<article class="history-card">
  <div>
   <span class="pill">${orderLabel(quantities)} · 이 기기에 저장됨</span>
   <h3>${escapeHTML(record.customer)}님의 구독</h3>
   <p class="history-order-items">${Object.entries(quantities).map(([category,quantity])=>
    `<span>${SUBSCRIPTION_NAMES[category]} ${quantity}팩 / 1회</span>`
   ).join('')}</p>
   <p>${escapeHTML(record.start)} 시작 · 주 ${escapeHTML(record.frequency)}회 · ${escapeHTML(record.weeks)}주 · 총 ${rows.length}회 / ${totalPacks}팩</p>
   <p>배송 요일 · ${escapeHTML(selectedDaysLabel(record.weekdays||[...new Set(rows.map(row => new Date(row.date+'T12:00:00').getDay()))]))}</p>
   <p>${escapeHTML(record.phone)} · ${escapeHTML(savedComplex(record)?.name||record.address)} ${unit}</p>
   ${record.deliveryNotes?`<p class="delivery-notes-preview">배송 요청사항 · ${escapeHTML(record.deliveryNotes)}</p>`:''}
   <p class="small">확인한 알레르기 · ${escapeHTML((record.allergies||[]).join(', ')||'없음')}</p>
   <details><summary>배송일별 메뉴 보기</summary>${dateMenus}</details>
  </div>
  <div class="history-actions">
   <strong>${money(Number(record.total)||0)}</strong>
   <button class="secondary" data-edit="${escapeHTML(record.id)}">구독 수정</button>
   <button class="text-button danger" data-delete="${escapeHTML(record.id)}">구독 취소 및 삭제</button>
  </div>
 </article>`;
}

function renderHistory(){
 document.querySelector('#count').textContent = subscriptions.length;
 document.querySelector('#subscriptions').innerHTML = subscriptions.length
  ? subscriptions.map(renderHistoryCard).join('')
  : '<div class="empty-state"><h3>저장한 예약이 없어요</h3><a href="index.html?page=subscribe">첫 구독 예약하기 ↗</a></div>';
}

function editSubscription(record){
 const {quantities,rows} = savedOrder(record);
 const categories = Object.keys(quantities);
 const previousUnit = (record.addressDetail||'').match(/(\d{1,4})\s*동\s*(\d{1,5})\s*호/);
 const weekdays = record.weekdays||[1,3];
 editingId = record.id;
 menuOverrides.clear();
 for(const {date,menus} of rows){
  for(const [category,menu] of Object.entries(menus)){
   if(Array.isArray(menu.products)&&menu.products.length===2&&menu.products.every(id => productById.get(id)?.category===category)){
    // 저장된 메뉴를 복원하고, 다른 날짜를 고르면 그날의 기본 식단을 사용합니다.
    menuOverrides.set(overrideKey(date,category),menu);
   }
  }
 }
 field('orderType').value = categories.length===2?'both':categories[0];
 Object.entries(packInputs).forEach(([category,input])=>{
  const count = quantities[category]??PACK_CHOICES[category][0];
  input.value = PACK_CHOICES[category].includes(count)?String(count):'';
 });
 complexInput.value = savedComplex(record)?.id||'';
 field('building').value = record.building||previousUnit?.[1]||'';
 field('unit').value = record.unit||previousUnit?.[2]||'';
 field('deliveryNotes').value = record.deliveryNotes??(record.addressDetail||'').replace(previousUnit?.[0]||'','').trim();
 ['start','customer','phone'].forEach(name => field(name).value=record[name]||'');
 field('frequency').value = String([1,2,3].includes(Number(record.frequency))?record.frequency:2);
 field('weeks').value = String([1,2,3,4].includes(Number(record.weeks))?record.weeks:4);
 if(field('start').value)showStartMonth(field('start').value);
 weekdaysInputs.forEach(input => input.checked=weekdays.includes(Number(input.value)));
 form.querySelectorAll('[name="allergy"]').forEach(input => input.checked=(record.allergies||[]).includes(input.value));
 field('consent').checked = true;
 menuReview.open = false;
 document.querySelector('#submit-button').textContent = '수정한 예약 저장하기 ↗';
 document.querySelector('#cancel-edit').hidden = false;
 notify(quantities.side===2?'기존 반찬 2팩 예약입니다. 수정 저장하려면 반찬을 3~6팩 중에서 골라 주세요.':'예약 내용을 수정하고 있습니다.');
 rebuild();
 window.navigateTo?.('subscribe');
}

document.querySelector('#subscriptions').addEventListener('click',event=>{
 const edit = event.target.closest('[data-edit]');
 const remove = event.target.closest('[data-delete]');
 if(edit){
  const record = subscriptions.find(saved => saved.id===edit.dataset.edit);
  if(record)editSubscription(record);
 }
 if(remove){
  pendingDelete = remove.dataset.delete;
  document.querySelector('#delete-dialog').showModal();
 }
});

document.querySelector('#keep-subscription').addEventListener('click',()=>document.querySelector('#delete-dialog').close());
document.querySelector('#confirm-delete').addEventListener('click',()=>{
 if(persist(subscriptions.filter(record => record.id!==pendingDelete))){
  if(editingId===pendingDelete)resetEditor();
  document.querySelector('#history-status').textContent = '예약을 취소하고 이 브라우저의 내역에서 삭제했습니다.';
 }
 document.querySelector('#delete-dialog').close();
});
window.addEventListener('storage',event=>{if(event.key===STORAGE_KEY)location.reload();});

alignStartToWeekdays();
document.querySelector('#home-side-products').innerHTML = PRODUCTS.filter(product => product.category==='side').map(productCard).join('');
renderProducts();
renderHistory();
rebuild();

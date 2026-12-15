/* 상품 데이터와 구독 데이터는 분리합니다. 개인정보는 이 브라우저 localStorage에만 저장합니다. */
const STORAGE_KEY='plating.subscriptions.v1';
const form=document.querySelector('#subscription-form');
let subscriptions=[], editingId=null, pendingDelete=null, schedule=[];
const field=name=>form.elements.namedItem(name);
const complexInput=field('complex');
for(const complex of DELIVERY_COMPLEXES){
 complexInput.add(new Option(complex.name,complex.id));
}
function selectedComplex(){
 return DELIVERY_COMPLEXES.find(complex=>complex.id===complexInput.value);
}
function savedComplex(record){
 const verifiedAddress=record.deliveryVerification?.address||record.address||'';
 const address=verifiedAddress.trim().replace(/^대구 /,'대구광역시 ');
 return DELIVERY_COMPLEXES.find(complex=>complex.id===record.complexId)||
  DELIVERY_COMPLEXES.find(complex=>complex.address===address);
}
const localDate=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const tomorrow=new Date(); tomorrow.setDate(tomorrow.getDate()+1);
const earliestStart=localDate(tomorrow);
let startCalendarMonth=new Date(tomorrow.getFullYear(),tomorrow.getMonth(),1);
const startCalendarDays=document.querySelector('#start-calendar-days');
function notify(message){document.querySelector('#form-message').textContent=message;}
try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]'); if(!Array.isArray(saved))throw Error(); subscriptions=saved.filter(s=>s&&typeof s.id==='string'&&Array.isArray(s.schedule)&&s.customer&&s.address&&s.phone);}
catch{notify('저장 내역을 읽지 못했습니다. 브라우저 저장소 설정을 확인해 주세요.');}
function persist(next){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next)); subscriptions=next; renderHistory(); return true;}catch{notify('저장 공간이 부족하거나 저장이 차단되었습니다. 브라우저 설정을 확인해 주세요.');return false;}}
document.querySelector('#allergens').innerHTML=ALLERGENS.map(a=>`<label><input type="checkbox" name="allergy" value="${a}">${a}</label>`).join('');
function renderProducts(category='all'){
 document.querySelector('#filters').innerHTML=[['all','전체 메뉴'],...Object.entries(SUBSCRIPTION_NAMES)].map(([id,name])=>`<button type="button" data-category="${id}" class="${id===category?'active':''}" aria-pressed="${id===category}">${name}${id==='all'?` <small>${PRODUCTS.filter(p=>p.category in SUBSCRIPTION_NAMES).length}</small>`:''}</button>`).join('');
 document.querySelector('#products').innerHTML=PRODUCTS.filter(p=>p.category in SUBSCRIPTION_NAMES&&(category==='all'||p.category===category)).map(p=>`<article class="product-card"><a class="product-image" href="detail.html?id=${p.id}">${p.image?`<img src="${p.image}" alt="${p.name}" loading="lazy">`:''}<span class="badge">${p.badge}</span><span class="round-arrow">↗</span></a><div class="product-meta"><span>${CATEGORIES[p.category]}</span><span>${p.nutrition[0]} kcal</span></div><h3><a href="detail.html?id=${p.id}">${p.name}</a></h3><p>${p.description}</p><div class="product-bottom"><strong>${money(p.price)}</strong><a href="detail.html?id=${p.id}" aria-label="${p.name} 상세정보">상세정보 ↗</a></div></article>`).join('');
}
document.querySelector('#filters').addEventListener('click',e=>{const button=e.target.closest('[data-category]');if(button)renderProducts(button.dataset.category);});
const WEEKDAY_NAMES={1:'월요일',3:'수요일',5:'금요일'};
function saladPackCount(category,value){
 const count=Number(value);
 return category==='salad'&&[3,4].includes(count)?count:2;
}
function packsForMenus(menuIds,count){
 return [...menuIds,...menuIds.slice(0,Math.max(0,count-2))];
}
function settings(){const category=field('category').value;return {category,packsPerShipment:saladPackCount(category,field('packsPerShipment').value),frequency:Number(field('frequency').value),weeks:Number(field('weeks').value),weekdays:[...form.querySelectorAll('[name="weekday"]:checked')].map(x=>Number(x.value)).sort((a,b)=>a-b),start:field('start').value,allergies:[...form.querySelectorAll('[name="allergy"]:checked')].map(x=>x.value)};}
function selectedDaysLabel(days){return days.map(day=>WEEKDAY_NAMES[day]).join(' · ')||'요일을 선택해 주세요';}
// 첫 선택 요일부터 7일씩 계산하여 매주 선택한 모든 요일에 정확히 한 번씩 출고합니다.
function deliveryDates(config){if(!config.start||!config.weekdays.length)return [];const start=new Date(config.start+'T12:00:00');if(Number.isNaN(start.getTime()))return [];while(!config.weekdays.includes(start.getDay()))start.setDate(start.getDate()+1);const dates=[];for(let offset=0;offset<config.weeks*7;offset++){const day=new Date(start);day.setDate(day.getDate()+offset);if(config.weekdays.includes(day.getDay()))dates.push(localDate(day));}return dates;}
function showStartMonth(date){
 const day=new Date(date+'T12:00:00');
 startCalendarMonth=new Date(day.getFullYear(),day.getMonth(),1);
}
function alignStartToWeekdays(){
 const {start,weekdays}=settings();
 if(!weekdays.length){
  field('start').value='';
  return;
 }
 const date=new Date((start||earliestStart)+'T12:00:00');
 while(!weekdays.includes(date.getDay()))date.setDate(date.getDate()+1);
 field('start').value=localDate(date);
 showStartMonth(field('start').value);
}
function canChooseStartDay(value,weekdays){
 const day=new Date(value+'T12:00:00').getDay();
 return value>=earliestStart&&SHIPPING_DAYS.includes(day)&&weekdays.includes(day);
}
function renderStartCalendar(){
 const {start,weekdays}=settings();
 const year=startCalendarMonth.getFullYear(),month=startCalendarMonth.getMonth();
 const offset=(startCalendarMonth.getDay()+6)%7;
 const count=new Date(year,month+1,0).getDate();
 const focusedDay=startCalendarDays.contains(document.activeElement)?document.activeElement.dataset.startDay:null;
 document.querySelector('#start-calendar-month').textContent=startCalendarMonth.toLocaleDateString('ko-KR',{year:'numeric',month:'long'});
 document.querySelector('#start-previous').disabled=localDate(startCalendarMonth)<=earliestStart.slice(0,7)+'-01';
 startCalendarDays.innerHTML='<span aria-hidden="true"></span>'.repeat(offset)+Array.from({length:count},(_,index)=>{
  const date=new Date(year,month,index+1);
  const value=localDate(date);
  const available=canChooseStartDay(value,weekdays);
  const label=date.toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'long'});
  return `<button type="button" data-start-day="${value}" aria-label="${label}" aria-pressed="${value===start}" ${available?'':'disabled'}>${index+1}</button>`;
 }).join('');
 if(focusedDay)startCalendarDays.querySelector(`[data-start-day="${focusedDay}"]:not(:disabled)`)?.focus({preventScroll:true});
 const selected=start?new Date(start+'T12:00:00').toLocaleDateString('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'long'}):'';
 document.querySelector('#start-calendar-selection').textContent=selected?'첫 배송일 · '+selected:'배송 요일과 이용 시작일을 선택해 주세요.';
}
function changeStartMonth(offset){
 startCalendarMonth=new Date(startCalendarMonth.getFullYear(),startCalendarMonth.getMonth()+offset,1);
 renderStartCalendar();
}
document.querySelector('#start-previous').addEventListener('click',()=>changeStartMonth(-1));
document.querySelector('#start-next').addEventListener('click',()=>changeStartMonth(1));
startCalendarDays.addEventListener('click',event=>{
 const day=event.target.closest('button[data-start-day]');
 if(!day||!canChooseStartDay(day.dataset.startDay,settings().weekdays))return;
 field('start').value=day.dataset.startDay;
 rebuild();
});
function isReplacementAllowed(id,category){
 return category!=='salad'||SALAD_REPLACEMENT_IDS.includes(id);
}
function validationMessage(config){
 if(config.weekdays.length!==config.frequency)return `주 ${config.frequency}회 플랜에 맞춰 요일을 ${config.frequency}개 선택해 주세요. (현재 ${config.weekdays.length}개)`;
 if(schedule.some(row=>row.custom&&row.products.some(id=>!isReplacementAllowed(id,config.category)))){
  return '기존 대체 샐러드 중 변경이 필요한 메뉴가 있습니다. 해당 날짜에서 대체 메뉴를 다시 고르거나 기본 식단을 선택해 주세요.';
 }
 return '';
}
// 알레르기는 경고만 표시하며 신청 가능 여부에 영향을 주지 않습니다.
function allergyConflicts(config){return schedule.flatMap(row=>row.products.map(id=>({date:row.date,product:PRODUCTS.find(p=>p.id===id)}))).filter(item=>item.product.allergens.some(a=>config.allergies.includes(a)));}
function renderAllergyWarning(config){const conflicts=allergyConflicts(config);const box=document.querySelector('#allergy-warning');box.classList.toggle('has-conflicts',conflicts.length>0);box.hidden=!config.allergies.length;box.innerHTML=conflicts.length?`<strong>알레르기 반응을 유발할 수 있는 성분이 포함되어 있습니다.</strong><p>선택한 출고 식단에 ${[...new Set(conflicts.flatMap(item=>item.product.allergens.filter(a=>config.allergies.includes(a))))].map(escapeHTML).join(', ')} 성분이 포함되어 있습니다. 해당 성분에 알레르기가 있는 분은 섭취에 주의해 주세요. 다른 분께 전달할 수 있으므로 구매는 계속 진행할 수 있습니다.</p><ul>${[...new Set(conflicts.map(item=>item.product.id))].map(id=>`<li>${escapeHTML(PRODUCTS.find(p=>p.id===id).name)}</li>`).join('')}</ul>`:'<strong>현재 출고 식단에서 선택한 성분은 확인되지 않았습니다.</strong><p>등록된 재료 기준의 안내입니다. 상세 원재료와 제조 환경을 함께 확인해 주세요.</p>';}

function rebuild(preserve=true){const config=settings();const previous=schedule;schedule=deliveryDates(config).map(date=>{const old=preserve?previous.find(row=>row.date===date):null;return old?.custom&&old.products.every(id=>PRODUCTS.some(p=>p.id===id&&p.category===config.category))?{date,custom:true,products:[...old.products]}:{date,custom:false,products:menuForDate(date,config.category)};});const message=validationMessage(config);document.querySelector('#weekday-hint').textContent=`${config.frequency}개 선택 · 현재 ${config.weekdays.length}개 선택`;document.querySelector('#menu-error').textContent=message;document.querySelector('#submit-button').disabled=!!message||!schedule.length||!selectedComplex();form.querySelectorAll('[name="weekday"]').forEach(input=>{input.disabled=config.frequency===SHIPPING_DAYS.length||(!input.checked&&config.weekdays.length>=config.frequency);});renderStartCalendar();renderWeeklyMenu();renderSchedule();renderAllergyWarning(config);}
function renderWeeklyMenu(){const config=settings();document.querySelector('#salad-pack-options').hidden=config.category!=='salad';document.querySelector('#weekly-pack-count').textContent=`출고 1회당 ${config.packsPerShipment}팩`;document.querySelector('#weekly-menu').innerHTML=SHIPPING_DAYS.map(day=>{const selected=config.weekdays.includes(Number(day));const first=schedule.find(row=>new Date(row.date+'T12:00:00').getDay()===Number(day));const date=first?.date||nextWeekdayDate(config.start,Number(day));const menuIds=first?.products||menuForDate(date,config.category);const products=menuIds.map(id=>PRODUCTS.find(p=>p.id===id));return `<article class="weekly-menu-card ${selected?'is-selected':''}"><div class="weekday-title"><h4>${WEEKDAY_NAMES[day]}</h4><span>${date.slice(5).replace('-','.')} ${selected?'출고':'미리보기'}</span></div>${products.map((p,slot)=>`<a class="weekly-dish" href="detail.html?id=${p.id}">${p.image?`<img src="${p.image}" alt="${p.name}" loading="lazy">`:''}<div><strong>${p.name}</strong><small>${p.nutrition[0]} kcal · ${money(p.price)} · ${slot<config.packsPerShipment-2?2:1}팩</small></div></a>`).join('')}<p class="weekly-allergy">알레르기: ${[...new Set(products.flatMap(p=>p.allergens))].join(', ')||'등록 성분 없음'}</p><div class="weekly-price"><span>${config.packsPerShipment}팩 / 1회 출고</span><strong>${money(totalPrice([{products:menuIds}],config.packsPerShipment))}</strong></div></article>`;}).join('');}
// 샐러드 대체 메뉴는 준비 가능한 목록에서 확인 성분을 제외합니다.
function replacementProducts(){const config=settings();return PRODUCTS.filter(p=>p.category===config.category&&isReplacementAllowed(p.id,config.category)&&!p.allergens.some(a=>config.allergies.includes(a)));}
function renderSchedule(){
 const config=settings(),safe=replacementProducts();
 document.querySelector('#schedule').innerHTML=schedule.length?schedule.map((row,index)=>{
  const products=row.products.map(id=>PRODUCTS.find(p=>p.id===id));
  const packs=packsForMenus(products,config.packsPerShipment);
  const conflicts=[...new Set(products)].flatMap(product=>{
   const allergens=product.allergens.filter(allergen=>config.allergies.includes(allergen));
   return allergens.length?[`<li><strong>${escapeHTML(product.name)}</strong> · ${escapeHTML(allergens.join(', '))}</li>`]:[];
  });
  return `<article class="shipment-choice ${conflicts.length?'has-allergen':''}"><div class="shipment-heading"><strong>${row.date.slice(5).replace('-','.')} ${WEEKDAY_NAMES[new Date(row.date+'T12:00:00').getDay()]}</strong><span>${SUBSCRIPTION_NAMES[config.category]} ${packs.length}팩 · ${money(packs.reduce((sum,p)=>sum+p.price,0))}</span></div><div class="meal-mode-options"><label><input type="radio" name="meal-mode-${index}" data-meal-mode="${index}" value="default" ${!row.custom?'checked':''}> 기본 식단 그대로</label><label><input type="radio" name="meal-mode-${index}" data-meal-mode="${index}" value="custom" ${row.custom?'checked':''} ${config.category==='salad'&&!safe.length&&!row.custom?'disabled':''}> 대체 메뉴 선택</label></div>${row.custom?`<div class="replacement-selects">${products.map((selected,slot)=>{const allowed=isReplacementAllowed(selected.id,config.category);const options=allowed&&!safe.some(p=>p.id===selected.id)?[selected,...safe]:safe;return `<label>${slot+1}번째 메뉴 (${slot<config.packsPerShipment-2?2:1}팩)<select data-meal-row="${index}" data-meal-slot="${slot}">${allowed?'':'<option value="" selected disabled>대체 메뉴를 다시 선택해 주세요</option>'}${options.map(p=>`<option value="${p.id}" ${p.id===selected.id?'selected':''}>${p.name} · ${money(p.price)}${p.allergens.some(a=>config.allergies.includes(a))?' ⚠ 확인 성분 포함':''}</option>`).join('')}</select></label>`;}).join('')}</div><button type="button" class="text-button" data-copy-meal="${index}" ${isReplacementAllowed(row.products[0],config.category)?'':'disabled'}>두 번째도 첫 번째와 같은 메뉴로 받기</button><p class="small muted">등록 성분 기준으로 대체 후보를 안내합니다.</p>`:`<div class="default-meals">${products.map((p,slot)=>`<a href="detail.html?id=${p.id}">${p.name} · ${slot<config.packsPerShipment-2?2:1}팩</a>`).join('<span>+</span>')}</div>`}${conflicts.length?`<div class="shipment-allergy"><strong>⚠ 확인한 알레르기 성분이 포함된 메뉴</strong><ul>${conflicts.join('')}</ul><span>해당 성분에 알레르기가 있다면 대체 메뉴를 확인해 주세요.</span></div>`:''}<p class="shipment-nutrition">${packs.length}팩 합계 ${packs.reduce((sum,p)=>sum+p.nutrition[0],0)} kcal · 단백질 ${packs.reduce((sum,p)=>sum+p.nutrition[2],0)}g <span>(샘플값)</span></p></article>`;
 }).join(''):'<p class="small muted">배송 요일을 선택하면 출고 일정이 표시됩니다.</p>';updateTotal();
}
document.querySelector('#schedule').addEventListener('change',event=>{
 const target=event.target;
 if(target.dataset.mealMode!==undefined){const row=schedule[Number(target.dataset.mealMode)];row.custom=target.value==='custom';if(row.custom){const safe=replacementProducts();const preferred=row.products.map(id=>safe.find(p=>p.id===id)).filter(Boolean);const fallback=preferred[0]||safe[0];if(fallback)row.products=row.products.map(id=>safe.some(p=>p.id===id)?id:fallback.id);}else row.products=menuForDate(row.date,settings().category);rebuild();}
 if(target.dataset.mealRow!==undefined&&isReplacementAllowed(target.value,settings().category)){schedule[Number(target.dataset.mealRow)].products[Number(target.dataset.mealSlot)]=target.value;rebuild();}
});
document.querySelector('#schedule').addEventListener('click',event=>{const button=event.target.closest('[data-copy-meal]');if(!button)return;const row=schedule[Number(button.dataset.copyMeal)];if(!isReplacementAllowed(row.products[0],settings().category))return;row.products=[row.products[0],row.products[0]];row.custom=true;rebuild();});
function totalPrice(rows,count=settings().packsPerShipment){return rows.reduce((sum,row)=>sum+packsForMenus(row.products,count).reduce((subtotal,id)=>subtotal+(PRODUCTS.find(p=>p.id===id)?.price||0),0),0);}
function updateTotal(){const config=settings();const complete=config.weekdays.length===config.frequency;const packs=schedule.reduce((sum,row)=>sum+packsForMenus(row.products,config.packsPerShipment).length,0);document.querySelector('#summary-title').textContent=`주 ${config.frequency}회 · ${config.weeks}주 플랜`;document.querySelector('#summary-lines').innerHTML=`<p class="summary-line"><span>선택 요일</span><strong>${selectedDaysLabel(config.weekdays)}</strong></p><p class="summary-line"><span>구독 기간</span><strong>${config.weeks}주 플랜</strong></p><p class="summary-line"><span>대체 메뉴 선택</span><strong>${schedule.filter(row=>row.custom).length}회</strong></p><p class="summary-line"><span>1회 출고 구성</span><strong>${SUBSCRIPTION_NAMES[config.category]} ${config.packsPerShipment}팩</strong></p><p class="summary-line"><span>총 출고 횟수</span><strong>${schedule.length}회</strong></p><p class="summary-line pack-highlight"><span>총 배송 팩 수</span><strong>${packs}팩</strong></p><p class="summary-line"><span>첫 출고일</span><strong>${schedule[0]?.date||'—'}</strong></p><p class="summary-line"><span>마지막 출고일</span><strong>${schedule.at(-1)?.date||'—'}</strong></p>${!complete?'<p class="summary-warning">배송 요일 선택을 완료해 주세요. 아래 금액은 현재 선택한 요일 기준입니다.</p>':''}`;document.querySelector('#total').textContent=money(totalPrice(schedule));}
form.addEventListener('change',event=>{
 const name=event.target.name;
 if(name==='frequency'){
  const frequency=Number(field('frequency').value);
  const weekdays=[...form.querySelectorAll('[name="weekday"]')];
  if(frequency===SHIPPING_DAYS.length){
   weekdays.forEach(input=>{input.checked=true;});
  }else{
   weekdays.filter(input=>input.checked).slice(frequency).forEach(input=>{input.checked=false;});
  }
 }
 if(name==='frequency'||name==='weekday')alignStartToWeekdays();
 if(['category','packsPerShipment','frequency','weeks','weekday','allergy','complex'].includes(name))rebuild();
});
form.addEventListener('submit',e=>{e.preventDefault();const config=settings();const message=validationMessage(config);const valid=!message&&schedule.length===config.frequency*config.weeks&&schedule.every(row=>row.products.length===2&&row.products.every(id=>PRODUCTS.some(p=>p.id===id&&p.category===config.category))&&deliveryDates(config).includes(row.date));if(!valid){notify(message||'출고 일정을 다시 확인해 주세요.');return;}const complex=selectedComplex();if(!complex){notify('배송받을 단지를 선택해 주세요.');return;}const {address}=complex;const customer=field('customer').value.trim(),phone=field('phone').value.trim();const building=field('building').value.trim(),unit=field('unit').value.trim();
 if(!customer||!address||!/^01[016789]-?[0-9]{3,4}-?[0-9]{4}$/.test(phone)||!/^\d{1,4}$/.test(building)||!/^\d{1,5}$/.test(unit)){
  notify('이름, 휴대전화 번호, 주소, 동과 호수를 확인해 주세요.');return;
 }
 const record={...config,planVersion:5,complexId:complex.id,building,unit,deliveryNotes:field('deliveryNotes').value.trim(),id:editingId||crypto.randomUUID(),customer,phone,address,schedule:structuredClone(schedule),total:totalPrice(schedule,config.packsPerShipment),createdAt:subscriptions.find(s=>s.id===editingId)?.createdAt||new Date().toISOString()};const wasEditing=!!editingId;const next=editingId?subscriptions.map(s=>s.id===editingId?record:s):[record,...subscriptions];if(persist(next)){resetEditor();notify(wasEditing?'구독 정보가 수정되었습니다.':'구독 신청이 이 브라우저에 저장되었습니다. 실제 결제는 없습니다.');window.navigateTo?.('history');}});
function resetEditor(){editingId=null;schedule=[];form.reset();field('start').value='';alignStartToWeekdays();document.querySelector('#submit-button').textContent='예약 내역 저장하기 ↗';document.querySelector('#cancel-edit').hidden=true;rebuild(false);}
document.querySelector('#cancel-edit').addEventListener('click',()=>{resetEditor();notify('수정을 취소했습니다.');});
function renderHistory(){document.querySelector('#count').textContent=subscriptions.length;document.querySelector('#subscriptions').innerHTML=subscriptions.length?subscriptions.map(s=>`<article class="history-card"><div><span class="pill">${Object.hasOwn(SUBSCRIPTION_NAMES,s.category)?SUBSCRIPTION_NAMES[s.category]:SUBSCRIPTION_NAMES.salad} · 이 기기에 저장됨</span><h3>${escapeHTML(s.customer)}님의 건강한 루틴</h3><p>주 ${escapeHTML(s.frequency)}회 · ${escapeHTML(s.weeks)}주 · ${escapeHTML(s.start)} 시작 · ${s.schedule.length}회 출고 · 총 ${s.schedule.reduce((sum,row)=>sum+packsForMenus(row.products,saladPackCount(s.category,s.packsPerShipment)).length,0)}팩</p><p>선택 요일: ${escapeHTML(selectedDaysLabel(s.weekdays||[...new Set(s.schedule.map(row=>new Date(row.date+'T12:00:00').getDay()))].filter(day=>WEEKDAY_NAMES[day])))}</p><p>${escapeHTML(s.phone)} · ${escapeHTML(savedComplex(s)?.name||s.address)} ${s.building&&s.unit?`${escapeHTML(s.building)}동 ${escapeHTML(s.unit)}호`:escapeHTML(s.addressDetail||'')}</p>${s.deliveryNotes?`<p class="delivery-notes-preview">배송 요청사항 · ${escapeHTML(s.deliveryNotes)}</p>`:''}<p class="small">확인한 알레르기: ${escapeHTML((s.allergies||[]).join(', ')||'없음')} · ${s.planVersion>=2?'날짜별 자동 편성 식단':'이전 방식으로 신청한 구독'}</p><details><summary>배송일별 메뉴 보기</summary>${s.schedule.map(row=>`<p class="small">${escapeHTML(row.date)} · ${row.products.map((id,slot)=>escapeHTML(PRODUCTS.find(p=>p.id===id)?.name||'판매 종료 상품')+` · ${slot<saladPackCount(s.category,s.packsPerShipment)-2?2:1}팩`).join(' + ')}${row.custom?' · 대체 선택':''}</p>`).join('')}</details></div><div class="history-actions"><strong>${money(Number(s.total)||0)}</strong><button class="secondary" data-edit="${escapeHTML(s.id)}">구독 수정</button><button class="text-button danger" data-delete="${escapeHTML(s.id)}">구독 취소 및 삭제</button></div></article>`).join(''):'<div class="empty-state"><span>✳</span><h3>아직 시작하지 않은 건강한 습관</h3><p>첫 구독을 신청하면 이곳에서 확인하고 수정할 수 있어요.</p><a href="index.html?page=subscribe">나의 첫 구독 시작하기 ↗</a></div>';}
document.querySelector('#subscriptions').addEventListener('click',e=>{const edit=e.target.closest('[data-edit]'),del=e.target.closest('[data-delete]');if(edit){const record=subscriptions.find(s=>s.id===edit.dataset.edit);if(!record)return;editingId=record.id;const legacy=![2,3,4,5].includes(record.planVersion);complexInput.value=savedComplex(record)?.id||'';field('category').value=Object.hasOwn(SUBSCRIPTION_NAMES,record.category)?record.category:'salad';field('packsPerShipment').value=String(saladPackCount(record.category,record.packsPerShipment));const previousUnit=(record.addressDetail||'').match(/(\d{1,4})\s*동\s*(\d{1,5})\s*호/);field('building').value=record.building||previousUnit?.[1]||'';field('unit').value=record.unit||previousUnit?.[2]||'';field('deliveryNotes').value=record.deliveryNotes??(record.addressDetail||'').replace(previousUnit?.[0]||'','').trim();['start','customer','phone'].forEach(name=>field(name).value=record[name]);field('frequency').value=legacy?'2':String(record.frequency);field('weeks').value=String([1,2,3,4].includes(Number(record.weeks))?record.weeks:4);showStartMonth(record.start);const days=legacy?[1,3]:record.weekdays;form.querySelectorAll('[name="weekday"]').forEach(input=>input.checked=days.includes(Number(input.value)));form.querySelectorAll('[name="allergy"]').forEach(el=>el.checked=(record.allergies||[]).includes(el.value));field('consent').checked=true;schedule=structuredClone(record.schedule);rebuild();document.querySelector('#submit-button').textContent='수정한 구독 저장하기 ↗';document.querySelector('#cancel-edit').hidden=false;notify(record.planVersion<3?'이전 방식의 구독입니다. 저장하면 새 월간 식단 플랜으로 변경됩니다. 요일과 금액을 확인해 주세요.':'기존 구독을 수정하고 있습니다. 저장 버튼으로 변경사항을 반영해 주세요.');window.navigateTo?.('subscribe');}if(del){pendingDelete=del.dataset.delete;document.querySelector('#delete-dialog').showModal();}});
document.querySelector('#keep-subscription').addEventListener('click',()=>document.querySelector('#delete-dialog').close());
document.querySelector('#confirm-delete').addEventListener('click',()=>{if(persist(subscriptions.filter(s=>s.id!==pendingDelete))){if(editingId===pendingDelete)resetEditor();notify('구독이 취소되고 이 브라우저의 내역에서 삭제되었습니다.');}document.querySelector('#delete-dialog').close();});
window.addEventListener('storage',event=>{if(event.key===STORAGE_KEY)location.reload();});
alignStartToWeekdays();renderProducts();renderHistory();rebuild();

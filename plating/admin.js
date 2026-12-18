/* 배송 상태는 예약 및 장바구니 데이터와 별도로 저장합니다. */
const states = {pending:'준비 전',preparing:'준비 중',delivered:'배송 완료'};
const orderKey = 'plating.orders.v1';
const legacyKey = 'plating.subscriptions.v1';
const deliveryKey = 'plating.delivery-status.v1';
const tabList = document.getElementById('admin-tabs');
const tabs = [...tabList.querySelectorAll('[role="tab"]')];
const prepPanel = document.getElementById('admin-prep-panel');
const filter = document.getElementById('admin-filter');
const results = document.getElementById('admin-results');
const summary = document.getElementById('admin-summary');
const printDelivery = document.getElementById('admin-delivery-print');
const message = document.getElementById('admin-message');
const prepDate = document.getElementById('admin-prep-date');
const prepSummary = document.getElementById('admin-prep-summary');
const prepResults = document.getElementById('admin-prep-results');
const printPrep = document.getElementById('admin-print');
const products = new Map(PRODUCTS.map(product=>[product.id,product]));
const weekday = new Intl.DateTimeFormat('ko-KR',{dateStyle:'full',timeZone:'UTC'});
const seoulDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
const koreanSort = new Intl.Collator('ko-KR');
const routeSort = new Intl.Collator('ko-KR',{numeric:true});
const prepCategories = ['side','salad','juice','sandwich','lunch','other'];

for(const complex of DELIVERY_COMPLEXES){
 filter.elements.complex.add(new Option(complex.name,complex.id));
}

function read(key,fallback){
 const value = localStorage.getItem(key);
 return value?JSON.parse(value):fallback;
}

function seoulDay(offset=0,instant=new Date()){
 const day = new Date(seoulDate.format(instant)+'T00:00:00Z');
 day.setUTCDate(day.getUTCDate()+offset);
 return day.toISOString().slice(0,10);
}

function deliveries(){
 const current = read(orderKey,{}).orders||[];
 const legacy = read(legacyKey,[]);
 const rows = current.flatMap(order=>{
  const dates = new Map();
  for(const item of order.items||[]){
   if(!dates.has(item.date))dates.set(item.date,[]);
   dates.get(item.date).push(item);
  }
  return [...dates].map(([date,items])=>({order,date,items,kind:'current',total:items.reduce((sum,item)=>sum+(Number(item.price)||0),0)}));
 });
 return rows.concat(legacy.flatMap(order=>(order.schedule||[]).map(row=>{
  const quantities = order.quantities||{[order.category||'salad']:order.packsPerShipment||2};
  const menus = row.menus||{[order.category||'salad']:row};
  const items = Object.entries(menus).flatMap(([category,menu])=>{
   const ids = menu.products||[];
   const count = Number(quantities[category])||2;
   return ids.map((id,index)=>({
    id,category,name:products.get(id)?.name||id,
    packs:Math.floor(count/ids.length)+Number(index<count%ids.length)
   })).filter(item=>item.packs>0);
  });
  return {order,date:row.date,items,kind:'legacy',total:null};
 })));
}

function complexFor(order){
 const address = String(order.deliveryVerification?.address||order.address||'').replace(/^대구 /,'대구광역시 ');
 return DELIVERY_COMPLEXES.find(complex=>complex.id===(order.complex||order.complexId)||complex.address===address);
}

function deliveryLocation(order){
 const complex = complexFor(order);
 const detail = String(order.addressDetail||'').trim();
 const building = order.building||detail.match(/(\d+)\s*동/)?.[1]||'';
 const unit = order.unit||detail.match(/(\d+)\s*호/)?.[1]||'';
 const numberedAddress = [building&&`${building}동`,unit&&`${unit}호`].filter(Boolean).join(' ');
 return {
  complexId:complex?.id,
  complexName:complex?.name||order.complexName||order.address||'단지 확인 필요',
  building,unit,address:order.building&&order.unit?numberedAddress:detail||numberedAddress||'동·호수 확인 필요'
 };
}

function compareStops(a,b){
 return a.date.localeCompare(b.date)||
  Number(!a.location.complexId)-Number(!b.location.complexId)||
  routeSort.compare(a.location.complexName,b.location.complexName)||
  Number(!a.location.building)-Number(!b.location.building)||
  routeSort.compare(a.location.building,b.location.building)||
  routeSort.compare(a.location.unit,b.location.unit)||
  koreanSort.compare(a.order.customer||'',b.order.customer||'');
}

function deliveryId({kind,order,date}){
 return [kind,order.id,date].join(':');
}

function stateFor(row,stored){
 const state = stored[deliveryId(row)];
 return Object.hasOwn(states,state)?state:'pending';
}

function prepGroups(rows){
 const groups = new Map();
 for(const {items} of rows){
  for(const item of items){
   const packs = item.packs??1;
   if(!Number.isSafeInteger(packs)||packs<1)continue;
   const product = products.get(item.id);
   const category = item.category||product?.category;
   const group = prepCategories.includes(category)?category:'other';
   const name = item.name||product?.name||item.id||'이름 없는 메뉴';
   if(!groups.has(group))groups.set(group,new Map());
   const menus = groups.get(group);
   if(!menus.has(name))menus.set(name,{name,basic:0,large:0,grams:0,weightedPacks:0});
   const menu = menus.get(name);
   if(item.portion===1.5)menu.large+=packs;
   else menu.basic+=packs;
   if(category==='side'&&Number.isSafeInteger(item.weight)&&item.weight>0){
    menu.grams+=item.weight*packs*(item.portion===1.5?1.5:1);
    menu.weightedPacks+=packs;
   }
  }
 }
 return prepCategories.filter(category=>groups.has(category)).map(category=>({
  label: CATEGORIES[category]||'기타 메뉴',
  menus: [...groups.get(category).values()].sort((a,b)=>koreanSort.compare(a.name,b.name))
 }));
}

function renderPrep(){
 printPrep.disabled = true;
 prepResults.replaceChildren();
 const date = prepDate.valueAsDate;
 if(!date){
  prepSummary.textContent = '준비할 배송일을 선택해 주세요.';
  return;
 }
 const dateLabel = weekday.format(date);
 try{
  const stored = read(deliveryKey,{});
  const rows = deliveries().filter(row=>row.date===prepDate.value&&stateFor(row,stored)!=='delivered');
  const groups = prepGroups(rows);
  const menus = groups.flatMap(group=>group.menus);
  if(!menus.length){
   prepSummary.textContent = `${dateLabel} · 준비할 메뉴가 없어요.`;
   return;
  }
  const packCount = menus.reduce((sum,menu)=>sum+menu.basic+menu.large,0);
  prepSummary.textContent = `${dateLabel} · 배송 ${rows.length}건 · 메뉴 ${menus.length}종 · 포장 ${packCount}팩`;
  prepResults.innerHTML = `<table class="admin-prep-table" aria-describedby="admin-prep-summary">
   <thead><tr>
    <th scope="col">메뉴</th><th scope="col">기본량</th><th scope="col">1.5배</th>
    <th scope="col">포장 합계</th><th scope="col">조리량 <small>기본량 기준</small></th>
    <th scope="col" class="admin-prep-check">완료</th>
   </tr></thead>
   ${groups.map(({label,menus})=>`<tbody>
    <tr class="admin-prep-group"><th scope="rowgroup" colspan="5">${escapeHTML(label)}</th><td class="admin-prep-check"></td></tr>
    ${menus.map(({name,basic,large,grams,weightedPacks})=>`<tr>
     <th scope="row">${escapeHTML(name)}</th><td>${basic}팩</td><td>${large}팩</td>
     <td><strong>${basic+large}팩</strong></td><td>${basic+large*1.5}${weightedPacks?`<small class="admin-prep-grams">${grams.toLocaleString('ko-KR')}g${weightedPacks<basic+large?' (확인분)':''}</small>`:''}</td>
     <td class="admin-prep-check"><span aria-hidden="true"></span></td>
    </tr>`).join('')}
   </tbody>`).join('')}
  </table>`;
  printPrep.disabled = false;
 }catch{
  prepSummary.textContent = '준비 목록을 불러오지 못했습니다.';
 }
}

function renderCard(row){
 const {order,items,total,location,state} = row;
 const id = escapeHTML(deliveryId(row));
 const customer = escapeHTML(order.customer);
 const address = escapeHTML(location.address);
 const phone = String(order.phone||'').trim();
 const dial = phone.replace(/[\s()-]/g,'');
 const contact = /^\+?\d{7,15}$/.test(dial)
  ? `<a href="tel:${dial}" aria-label="${customer} ${escapeHTML(phone)} 전화 걸기">${escapeHTML(phone)}</a>`
  : escapeHTML(phone);
 const packCount = items.reduce((count,item)=>count+(item.packs??1),0);
 const menu = items.map(item=>`<div class="admin-menu">
  <span>${escapeHTML(SUBSCRIPTION_NAMES[item.category]||'메뉴')} · ${escapeHTML(item.name)}</span>
  <strong>${item.packs?`${escapeHTML(item.packs)}팩`:item.portion===1.5?'1.5배':'기본량'}</strong>
 </div>`).join('');
 return `<article class="admin-card" data-state="${state}">
  <div class="admin-card-heading">
   <div><h5>${address}</h5>
    <p class="admin-contact">${customer} ${contact}</p>
    ${typeof order.alimtalkConsent==='boolean'?`<p class="small muted">예약 시 알림톡 ${order.alimtalkConsent?'수신 동의':'수신 미동의'}</p>`:''}
   </div>
   <div class="admin-card-actions">
    <label>배송 상태<select data-delivery="${id}" aria-label="${customer} ${escapeHTML(row.date)} 배송 상태">
     ${Object.entries(states).map(([key,label])=>`<option value="${key}" ${key===state?'selected':''}>${label}</option>`).join('')}
    </select></label>
    ${state==='delivered'?'':`<button class="button" type="button" data-complete-delivery="${id}" aria-label="${address} ${customer} 배송 완료">배송 완료</button>`}
   </div>
   <p class="admin-print-state">${states[state]}</p>
  </div>
  ${order.deliveryNotes?`<p class="admin-note"><strong>배송 요청</strong> ${escapeHTML(order.deliveryNotes)}</p>`:''}
  <details><summary>포장 ${packCount}팩 · 메뉴 ${items.length}종</summary>
   ${menu}
   ${total===null?'':`<p class="small muted">예약 금액 ${money(total)}</p>`}
  </details>
 </article>`;
}

function renderAdmin(){
 printDelivery.disabled = true;
 try{
  const stored = read(deliveryKey,{});
  const {date,complex,status,query} = filter.elements;
  const search = query.value.toLowerCase().replace(/[\s-]/g,'');
  const rows = deliveries().filter(row=>!date.value||row.date===date.value)
   .map(row=>({...row,location:deliveryLocation(row.order),state:stateFor(row,stored)}))
   .filter(({order,location,state})=>{
    const keywords = [order.customer,order.phone,location.building,location.unit,location.address,location.complexName].join(' ').toLowerCase().replace(/[\s-]/g,'');
    return (!complex.value||location.complexId===complex.value)&&(!status.value||state===status.value)&&keywords.includes(search);
   }).sort(compareStops);
  const groups = new Map();
  for(const row of rows){
   if(!groups.has(row.date))groups.set(row.date,new Map());
   const complexes = groups.get(row.date);
   const {complexName} = row.location;
   if(!complexes.has(complexName))complexes.set(complexName,[]);
   complexes.get(complexName).push(row);
  }
  const completed = rows.filter(row=>row.state==='delivered').length;
  summary.textContent = `배송 ${rows.length}건 · 남은 배송 ${rows.length-completed}건 · 완료 ${completed}건`;
  results.innerHTML = [...groups].map(([date,complexes])=>`<section class="admin-day">
   <h3>${escapeHTML(weekday.format(new Date(date+'T00:00:00Z')))}</h3>
   ${[...complexes].map(([name,entries])=>`<section class="admin-complex">
    <h4>${escapeHTML(name)}</h4>${entries.map(renderCard).join('')}
   </section>`).join('')}
  </section>`).join('')||
   '<p class="muted">조건에 맞는 예약이 없어요.</p>';
  printDelivery.disabled = !date.value||!rows.length;
 }catch{
  results.textContent='저장된 예약을 불러오지 못했습니다.';
  summary.textContent='';
 }
}

function resetDeliveryFilters(){
 const {date,complex,status,query} = filter.elements;
 date.value = seoulDay();
 complex.value = '';
 status.value = '';
 query.value = '';
 message.textContent = '';
 renderAdmin();
}

function selectAdminTab(selected){
 for(const tab of tabs){
  const active = tab===selected;
  tab.setAttribute('aria-selected',String(active));
  tab.tabIndex = active?0:-1;
  document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
 }
 if(selected.getAttribute('aria-controls')===prepPanel.id){
  prepDate.value = seoulDay(1);
  renderPrep();
 }else if(selected.id==='admin-delivery-tab'){
  resetDeliveryFilters();
 }else if(selected.id==='admin-sales-tab'){
  renderAdminSales();
 }
}

function saveDeliveryStatus(id,state){
 try{
  const stored = read(deliveryKey,{});
  stored[id] = state;
  localStorage.setItem(deliveryKey,JSON.stringify(stored));
  message.textContent='배송 상태를 저장했습니다.';
 }catch{
  message.textContent='배송 상태를 저장하지 못했습니다.';
 }
 renderAdmin();
 renderPrep();
 const control = [...results.querySelectorAll('[data-delivery]')].find(select=>select.dataset.delivery===id);
 (control||summary).focus({preventScroll:true});
}

for(const tab of tabs)tab.addEventListener('click',()=>selectAdminTab(tab));
tabList.addEventListener('keydown',event=>{
 const index = tabs.indexOf(event.target);
 if(index===-1)return;
 let next;
 switch(event.key){
  case 'ArrowLeft': next = (index+tabs.length-1)%tabs.length; break;
  case 'ArrowRight': next = (index+1)%tabs.length; break;
  case 'Home': next = 0; break;
  case 'End': next = tabs.length-1; break;
  default: return;
 }
 event.preventDefault();
 selectAdminTab(tabs[next]);
 tabs[next].focus();
});
filter.addEventListener('submit',event=>event.preventDefault());
filter.addEventListener('input',renderAdmin);
filter.addEventListener('reset',event=>{
 event.preventDefault();
 resetDeliveryFilters();
});
prepDate.addEventListener('input',renderPrep);
printPrep.addEventListener('click',()=>{
 renderPrep();
 if(!printPrep.disabled)window.print();
});
printDelivery.addEventListener('click',()=>{
 renderAdmin();
 if(!printDelivery.disabled)window.print();
});
window.addEventListener('beforeprint',()=>{
 if(!prepPanel.hidden)renderPrep();
});
results.addEventListener('change',event=>{
 const control = event.target.closest('[data-delivery]');
 if(control&&Object.hasOwn(states,control.value))saveDeliveryStatus(control.dataset.delivery,control.value);
});
results.addEventListener('click',event=>{
 const button = event.target.closest('[data-complete-delivery]');
 if(button)saveDeliveryStatus(button.dataset.completeDelivery,'delivered');
});
window.addEventListener('storage',event=>{
 if(event.key===null||[orderKey,legacyKey,deliveryKey].includes(event.key)){
  renderAdmin();
  renderPrep();
 }
});
resetDeliveryFilters();
selectAdminTab(tabs[0]);

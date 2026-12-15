/* 배송 상태는 예약 및 장바구니 데이터와 별도로 저장합니다. */
const states = {pending:'준비 전',preparing:'준비 중',delivered:'배송 완료'};
const orderKey = 'plating.orders.v1';
const legacyKey = 'plating.subscriptions.v1';
const deliveryKey = 'plating.delivery-status.v1';
const filter = document.getElementById('admin-filter');
const results = document.getElementById('admin-results');
const message = document.getElementById('admin-message');
const prepDate = document.getElementById('admin-prep-date');
const prepSummary = document.getElementById('admin-prep-summary');
const prepResults = document.getElementById('admin-prep-results');
const printPrep = document.getElementById('admin-print');
const products = new Map(PRODUCTS.map(product=>[product.id,product]));
const weekday = new Intl.DateTimeFormat('ko-KR',{dateStyle:'full',timeZone:'UTC'});
const seoulDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
const koreanSort = new Intl.Collator('ko-KR');
const prepCategories = ['side','salad','juice','sandwich','lunch','other'];
prepDate.value = seoulDate.format(new Date());

for(const complex of DELIVERY_COMPLEXES){
 filter.elements.complex.add(new Option(complex.name,complex.id));
}

function read(key,fallback){
 const value = localStorage.getItem(key);
 return value?JSON.parse(value):fallback;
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
   }));
  });
  return {order,date:row.date,items,kind:'legacy',total:null};
 })));
}

function complexFor(order){
 const address = String(order.deliveryVerification?.address||order.address||'').replace(/^대구 /,'대구광역시 ');
 return DELIVERY_COMPLEXES.find(complex=>complex.id===(order.complex||order.complexId)||complex.address===address);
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
   const name = product?.name||item.name||item.id||'이름 없는 메뉴';
   if(!groups.has(group))groups.set(group,new Map());
   const menus = groups.get(group);
   if(!menus.has(name))menus.set(name,{name,basic:0,large:0});
   const menu = menus.get(name);
   if(item.portion===1.5)menu.large+=packs;
   else menu.basic+=packs;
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
    ${menus.map(({name,basic,large})=>`<tr>
     <th scope="row">${escapeHTML(name)}</th><td>${basic}팩</td><td>${large}팩</td>
     <td><strong>${basic+large}팩</strong></td><td>${basic+large*1.5}</td>
     <td class="admin-prep-check"><span aria-hidden="true"></span></td>
    </tr>`).join('')}
   </tbody>`).join('')}
  </table>`;
  printPrep.disabled = false;
 }catch{
  prepSummary.textContent = '준비 목록을 불러오지 못했습니다.';
 }
}

function renderCard(row,state){
 const {order,items,total} = row;
 const complex = complexFor(order)?.name||order.complexName||order.address||'';
 const unit = order.building&&order.unit?`${order.building}동 ${order.unit}호`:order.addressDetail||'';
 const menu = items.map(item=>`<div class="admin-menu">
  <span>${escapeHTML(SUBSCRIPTION_NAMES[item.category]||'메뉴')} · ${escapeHTML(item.name)}</span>
  <strong>${item.packs?`${escapeHTML(item.packs)}팩`:item.portion===1.5?'1.5배':'기본량'}</strong>
 </div>`).join('');
 return `<article class="admin-card">
  <div class="admin-card-heading">
   <div><h4>${escapeHTML(order.customer)}</h4>
    <p>${escapeHTML(complex)} ${escapeHTML(unit)}</p><p>${escapeHTML(order.phone)}</p>
   </div>
   <label>배송 상태<select data-delivery="${escapeHTML(deliveryId(row))}" aria-label="${escapeHTML(order.customer)} ${escapeHTML(row.date)} 배송 상태">
    ${Object.entries(states).map(([id,label])=>`<option value="${id}" ${id===state?'selected':''}>${label}</option>`).join('')}
   </select></label>
  </div>
  <details><summary>${row.kind==='legacy'?'이전 예약 · ':''}메뉴 ${items.length}종${total===null?'':` · ${money(total)}`}</summary>
   ${menu}
   ${order.deliveryNotes?`<p class="admin-note">배송 요청 · ${escapeHTML(order.deliveryNotes)}</p>`:''}
  </details>
 </article>`;
}

function renderAdmin(){
 try{
  const stored = read(deliveryKey,{});
  const {date,complex,status,query} = filter.elements;
  const search = query.value.toLowerCase().replace(/[\s-]/g,'');
  const rows = deliveries().filter(row=>{
   const {order} = row;
   const location = complexFor(order);
   const keywords = [order.customer,order.phone,order.building,order.unit,order.addressDetail,`${order.building}동 ${order.unit}호`,location?.name].join(' ').toLowerCase().replace(/[\s-]/g,'');
   return (!date.value||row.date===date.value)&&(!complex.value||location?.id===complex.value)&&
    (!status.value||stateFor(row,stored)===status.value)&&keywords.includes(search);
  }).sort((a,b)=>a.date.localeCompare(b.date));
  const groups = new Map();
  for(const row of rows){
   if(!groups.has(row.date))groups.set(row.date,[]);
   groups.get(row.date).push(row);
  }
  document.getElementById('admin-summary').textContent = `배송 ${rows.length}건 · 완료 ${rows.filter(row=>stateFor(row,stored)==='delivered').length}건`;
  results.innerHTML = [...groups].map(([date,entries])=>`<section class="admin-day"><h3>${escapeHTML(weekday.format(new Date(date+'T00:00:00Z')))}</h3>${entries.map(row=>renderCard(row,stateFor(row,stored))).join('')}</section>`).join('')||
   '<p class="muted">조건에 맞는 예약이 없어요.</p>';
 }catch{
  results.textContent='저장된 예약을 불러오지 못했습니다.';
  document.getElementById('admin-summary').textContent='';
 }
}

filter.addEventListener('submit',event=>event.preventDefault());
filter.addEventListener('input',renderAdmin);
filter.addEventListener('reset',()=>setTimeout(renderAdmin));
prepDate.addEventListener('input',renderPrep);
printPrep.addEventListener('click',()=>{
 renderPrep();
 if(!printPrep.disabled)window.print();
});
window.addEventListener('beforeprint',renderPrep);
results.addEventListener('change',event=>{
 const control = event.target.closest('[data-delivery]');
 if(!control||!Object.hasOwn(states,control.value))return;
 try{
  const stored = read(deliveryKey,{});
  stored[control.dataset.delivery] = control.value;
  localStorage.setItem(deliveryKey,JSON.stringify(stored));
  message.textContent='배송 상태를 저장했습니다.';
 }catch{
  message.textContent='배송 상태를 저장하지 못했습니다.';
 }
 renderAdmin();
 renderPrep();
 [...results.querySelectorAll('[data-delivery]')].find(select=>select.dataset.delivery===control.dataset.delivery)?.focus();
});
window.addEventListener('storage',event=>{
 if(event.key===null||[orderKey,legacyKey,deliveryKey].includes(event.key)){
  renderAdmin();
  renderPrep();
 }
});
renderAdmin();
renderPrep();

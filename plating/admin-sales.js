/* 매출은 예약에 저장된 할인 적용 금액을 집계합니다. */
const salesMapConfigs = [
 {id:'artverus-1',label:'1단지',image:'assets/artverus-sales-map-1.png',pins:[
  ['103',15,21],['104',36,19],['109',62,19],['110',83,25],
  ['102',19,45],['105',39,44],['108',63,45],['111',83,46],
  ['101',25,70],['106',42,73],['107',64,72],['112',84,70]
 ]},
 {id:'artverus-2',label:'2단지',image:'assets/artverus-sales-map-2.png',pins:[
  ['201',21,20],['206',48,22],['207',72,25],
  ['202',26,47],['205',51,49],['208',74,49],
  ['203',31,74],['204',53,75],['209',76,73]
 ]}
];
const salesCategories = {salad:'샐러드',side:'반찬',other:'기타·미분류'};
const salesPanel = document.getElementById('admin-sales-panel');
const salesPeriod = document.getElementById('sales-period');
const salesStatus = document.getElementById('sales-status');
const salesMetrics = document.getElementById('sales-metrics');
const salesCategoryNote = document.getElementById('sales-category-note');
const salesLocationNote = document.getElementById('sales-location-note');
const salesRanking = document.getElementById('sales-ranking-list');
const salesMaps = document.getElementById('sales-maps');
const selectedSalesBuildings = new Map();
const enlargedSalesMaps = new Set();
let salesView = null;

function emptyRevenue(){
 return {total:0,salad:0,side:0,other:0,orders:0};
}

function storedSalesAmount(value){
 if((typeof value!=='number'&&typeof value!=='string')||String(value).trim()==='')return null;
 const amount = Number(value);
 return Number.isSafeInteger(amount)&&amount>=0?amount:null;
}

function salesCategory(category){
 return Object.hasOwn(salesCategories,category)?category:'other';
}

function legacySalesCategory(order){
 const rows = Array.isArray(order.schedule)?order.schedule:[];
 const menus = rows.flatMap(row=>Object.keys(row?.menus||{}));
 const configured = Object.keys(order.quantities||{});
 const stored = menus.length?menus:configured;
 if(!stored.length)stored.push(order.category||'salad');
 const categories = new Set(stored.map(salesCategory));
 return categories.size===1?[...categories][0]:'other';
}

function reservationRevenue(order,legacy){
 const revenue = emptyRevenue();
 revenue.orders=1;
 const savedTotal = storedSalesAmount(order.total);
 if(legacy){
  // 이전 구독에는 메뉴별 저장 금액이 없어 현재 가격으로 다시 계산하지 않습니다.
  revenue.total=savedTotal??0;
  revenue[legacySalesCategory(order)]=revenue.total;
  return {revenue,missingAmount:savedTotal===null};
 }

 const categories = new Set();
 const items = Array.isArray(order.items)?order.items:[];
 let missingAmount = !items.length;
 for(const item of items){
  const category = salesCategory(item?.category||products.get(item?.id)?.category);
  const price = storedSalesAmount(item?.price);
  categories.add(category);
  if(price===null)missingAmount=true;
  else revenue[category]+=price;
 }
 const subtotal = revenue.salad+revenue.side+revenue.other;
 revenue.total=savedTotal??subtotal;
 if(savedTotal!==null&&savedTotal!==subtotal){
  if(categories.size===1||savedTotal<subtotal){
   // 단일 카테고리 금액은 정확히 알 수 있습니다. 복합 금액이 서로 다르면 미분류로 보존합니다.
   revenue.salad=revenue.side=revenue.other=0;
   revenue[categories.size===1?[...categories][0]:'other']=savedTotal;
  }else revenue.other+=savedTotal-subtotal;
 }
 return {revenue,missingAmount:savedTotal===null&&missingAmount};
}

function readSalesRecords(){
 const current = read(orderKey,{})?.orders??[];
 const legacy = read(legacyKey,[]);
 if(!Array.isArray(current)||!Array.isArray(legacy))throw new Error('Invalid reservation data');
 return [...current.map(order=>({order,legacy:false})),...legacy.map(order=>({order,legacy:true}))]
  .filter(({order})=>order?.id)
  .map(({order,legacy})=>{
   const {building,complexId} = deliveryLocation(order);
   const number = String(building??'').trim();
   const instant = new Date(order.createdAt);
   return {
    ...reservationRevenue(order,legacy),
    complexId:complexId||'unknown',
    building:/^\d{1,4}$/.test(number)?String(Number(number)):'',
    month:order.createdAt&&Number.isFinite(instant.getTime())?seoulDate.format(instant).slice(0,7):'unknown'
   };
  });
}

function addRevenue(target,revenue){
 for(const key of Object.keys(target))target[key]+=revenue[key];
}

function summarizeSales(records){
 const overall = emptyRevenue();
 const complexes = new Map(salesMapConfigs.map(config=>[config.id,{
  ...config,revenue:emptyRevenue(),buildings:new Map(config.pins.map(([building])=>[building,emptyRevenue()]))
 }]));
 const unknown = {label:'단지 미확인',revenue:emptyRevenue(),buildings:new Map()};
 let missingAmounts = 0;
 for(const record of records){
  const complex = complexes.get(record.complexId)||unknown;
  if(!complex.buildings.has(record.building))complex.buildings.set(record.building,emptyRevenue());
  addRevenue(overall,record.revenue);
  addRevenue(complex.revenue,record.revenue);
  addRevenue(complex.buildings.get(record.building),record.revenue);
  if(record.missingAmount)missingAmounts++;
 }
 return {overall,complexes,unknown,missingAmounts};
}

function updateSalesPeriods(records){
 const selected = salesPeriod.value||'all';
 const months = new Set(records.map(record=>record.month));
 if(selected!=='all')months.add(selected);
 const options = [...months].filter(month=>month!=='unknown').sort().reverse().map(month=>{
  const [year,number] = month.split('-');
  return new Option(`${year}년 ${Number(number)}월`,month);
 });
 if(months.has('unknown'))options.push(new Option('예약일 미확인','unknown'));
 salesPeriod.replaceChildren(new Option('전체 기간','all'),...options);
 salesPeriod.value=selected;
}

function salesShare(amount,total){
 return total?Math.round(amount/total*1000)/10:0;
}

function salesSplitBar(revenue){
 return `<div class="sales-split-bar" aria-hidden="true">${Object.keys(salesCategories).map(category=>
  `<span class="sales-color-${category}" style="width:${salesShare(revenue[category],revenue.total)}%"></span>`
 ).join('')}</div>`;
}

function salesSplitAmounts(revenue){
 return `<div class="sales-split-amounts">${Object.entries(salesCategories).filter(([category])=>category!=='other'||revenue.other).map(([category,label])=>
  `<div><span><i class="sales-color-${category}" aria-hidden="true"></i>${label}</span><strong>${money(revenue[category])}</strong></div>`
 ).join('')}</div>`;
}

function renderSalesMetrics(revenue){
 salesMetrics.innerHTML=`<article class="sales-metric sales-metric-total">
  <span class="sales-metric-label">전체 매출</span>
  <strong class="sales-metric-number" data-sales-total>${money(revenue.total)}</strong>
  <span class="sales-metric-caption">예약 ${revenue.orders}건</span>
  ${salesSplitBar(revenue)}
 </article>${['salad','side'].map(category=>`<article class="sales-metric sales-metric-${category}">
  <span class="sales-metric-label"><i class="sales-color-${category}" aria-hidden="true"></i>${salesCategories[category]} 매출</span>
  <strong class="sales-metric-number" data-sales-category="${category}">${money(revenue[category])}</strong>
  <span class="sales-metric-caption">전체 매출의 ${salesShare(revenue[category],revenue.total)}%</span>
  <div class="sales-split-bar" aria-hidden="true"><span class="sales-color-${category}" style="width:${salesShare(revenue[category],revenue.total)}%"></span></div>
 </article>`).join('')}`;
}

function renderSalesRanking(view){
 const ranking = [...view.complexes.values()].flatMap(complex=>[...complex.buildings].map(([building,revenue])=>({complex,building,revenue})))
  .filter(entry=>entry.building&&entry.revenue.total>0)
  .sort((a,b)=>b.revenue.total-a.revenue.total||routeSort.compare(a.building,b.building));
 const top = ranking.slice(0,5);
 salesRanking.innerHTML=top.length?`<ol class="sales-ranking-list">${top.map(({complex,building,revenue},index)=>`
  <li><div class="sales-rank-row"><span><b>${index+1}</b> ${complex.label} ${building}동</span><strong>${money(revenue.total)}</strong></div>
   <div class="sales-rank-track" aria-hidden="true"><span style="width:${salesShare(revenue.total,top[0].revenue.total)}%"></span></div>
  </li>`).join('')}</ol>`:'<p class="sales-caption">아직 동별로 집계할 매출이 없습니다.</p>';
}

function salesBuildingLevel(amount,peak){
 return amount>0?Math.ceil(amount/peak*3):0;
}

function salesBuildingInspector(complex,building){
 const revenue = complex.buildings.get(building);
 return `<div class="sales-inspector-main"><h4>${building}동</h4><strong>${money(revenue.total)}</strong>
  <span>예약 ${revenue.orders}건 · ${complex.label} 매출의 ${salesShare(revenue.total,complex.revenue.total)}%</span></div>
  ${salesSplitAmounts(revenue)}`;
}

function salesBuildingTable(complex,open){
 const mapped = new Set(complex.pins.map(([building])=>building));
 const entries = [...complex.buildings].sort(([a],[b])=>Number(!a)-Number(!b)||routeSort.compare(a,b));
 const showOther = complex.revenue.other>0;
 return `<details class="sales-building-table"${open?' open':''}><summary>동별 매출 표 (${complex.buildings.size}개)</summary>
  <div class="sales-table-scroll"><table>
   <thead><tr><th scope="col">동</th><th scope="col">샐러드</th><th scope="col">반찬</th>${showOther?'<th scope="col">기타·미분류</th>':''}<th scope="col">합계</th><th scope="col">예약</th></tr></thead>
   <tbody>${entries.map(([building,revenue])=>`<tr>
    <th scope="row">${building?`${building}동${mapped.has(building)?'':' (약도 외)'}`:'동 미확인'}</th>
    <td>${money(revenue.salad)}</td><td>${money(revenue.side)}</td>${showOther?`<td>${money(revenue.other)}</td>`:''}<td><strong>${money(revenue.total)}</strong></td><td>${revenue.orders}건</td>
   </tr>`).join('')}</tbody>
  </table></div>
 </details>`;
}

function renderSalesMaps(view){
 const openTables = new Set([...salesMaps.querySelectorAll('.sales-building-table[open]')].map(table=>table.closest('[data-sales-map]').dataset.salesMap));
 const scrollPositions = new Map([...salesMaps.querySelectorAll('.sales-map-scroll')].map(scroll=>[scroll.id,scroll.scrollLeft]));
 const peak = Math.max(0,...[...view.complexes.values()].flatMap(complex=>complex.pins.map(([building])=>complex.buildings.get(building).total)));
 salesMaps.innerHTML=[...view.complexes.values()].map(complex=>{
  const {id,label,image,pins,buildings,revenue} = complex;
  const mapped = new Set(pins.map(([building])=>building));
  const outside = [...buildings].filter(([building])=>!mapped.has(building)).map(([,amount])=>amount);
  const outsideTotal = outside.reduce((sum,amount)=>sum+amount.total,0);
  const outsideCount = outside.reduce((sum,amount)=>sum+amount.orders,0);
  const selected = selectedSalesBuildings.get(id);
  const enlarged = enlargedSalesMaps.has(id);
  return `<article class="sales-map-card" data-sales-map="${id}" aria-label="${label} 매출 약도">
   <div class="sales-map-heading">
    <div><h4>${label} 전체 매출</h4><strong data-map-complex-total>${money(revenue.total)}</strong><p>전체의 ${salesShare(revenue.total,view.overall.total)}% · 예약 ${revenue.orders}건</p></div>
    ${salesSplitAmounts(revenue)}
   </div>
   <div class="sales-map-frame">
    <div class="sales-map-tools">
     <button type="button" data-sales-zoom aria-controls="sales-map-${id}" aria-pressed="${enlarged}">${enlarged?'전체 보기 −':'확대 보기 +'}</button>
    </div>
    <div class="sales-map-scroll${enlarged?' is-enlarged':''}" id="sales-map-${id}" tabindex="0" aria-label="${label} 약도">
     <div class="sales-map">
     <img src="${image}" width="1536" height="1024" alt="${label}의 동 배치를 표현한 입체 약도" loading="lazy">
     ${pins.map(([building,x,y])=>{
      const amount = buildings.get(building).total;
      return `<button class="sales-map-pin" type="button" data-sales-building="${building}" data-level="${salesBuildingLevel(amount,peak)}" style="--pin-x:${x}%;--pin-y:${y}%" aria-controls="sales-inspector-${id}" aria-pressed="${building===selected}" aria-label="${building}동 매출 ${money(amount)}">
       <span>${building}동</span><strong>${money(amount).slice(0,-1)}<small class="sales-pin-unit">원</small></strong>
      </button>`;
     }).join('')}
     </div>
    </div>
   </div>
   <div class="sales-map-inspector" id="sales-inspector-${id}" role="status"${selected?'':' hidden'}>${selected?salesBuildingInspector(complex,selected):''}</div>
   ${outsideCount?`<p class="sales-map-outside">약도 외 또는 동 미확인 매출 ${money(outsideTotal)} · 예약 ${outsideCount}건 (아래 표에 포함)</p>`:''}
   ${salesBuildingTable(complex,openTables.has(id))}
  </article>`;
 }).join('');
 for(const scroll of salesMaps.querySelectorAll('.sales-map-scroll'))scroll.scrollLeft=scrollPositions.get(scroll.id)||0;
}

function renderAdminSales(){
 try{
  const records = readSalesRecords();
  updateSalesPeriods(records);
  const selected = salesPeriod.value;
  salesView=summarizeSales(records.filter(record=>selected==='all'||record.month===selected));
  const {overall,unknown,missingAmounts} = salesView;
  salesStatus.textContent=overall.orders?`저장된 예약 ${overall.orders}건`:'선택한 기간에 저장된 예약이 없습니다.';
  salesStatus.classList.toggle('is-visually-hidden',overall.orders>0);
  renderSalesMetrics(overall);
  renderSalesRanking(salesView);
  const categoryNotes = [];
  if(overall.other)categoryNotes.push(`기타·미분류 매출 ${money(overall.other)} (분류별 금액이 없는 이전 예약 등)`);
  if(missingAmounts)categoryNotes.push(`저장 금액 확인이 필요한 예약 ${missingAmounts}건`);
  salesCategoryNote.hidden=!categoryNotes.length;
  salesCategoryNote.textContent=categoryNotes.join(' · ');
  salesLocationNote.hidden=!unknown.revenue.orders;
  salesLocationNote.textContent=`단지 미확인 매출 ${money(unknown.revenue.total)} · 예약 ${unknown.revenue.orders}건`;
  renderSalesMaps(salesView);
 }catch{
  salesView=null;
  salesStatus.textContent='저장된 예약을 불러오지 못했습니다.';
  salesStatus.classList.remove('is-visually-hidden');
  salesMetrics.replaceChildren();
  salesRanking.replaceChildren();
  salesCategoryNote.hidden=salesLocationNote.hidden=true;
  salesMaps.replaceChildren();
 }
}

salesPeriod.addEventListener('change',renderAdminSales);
salesMaps.addEventListener('click',event=>{
 const zoom = event.target.closest('[data-sales-zoom]');
 if(zoom){
  const card = zoom.closest('[data-sales-map]');
  const id = card.dataset.salesMap;
  const enlarged = zoom.getAttribute('aria-pressed')!=='true';
  if(enlarged)enlargedSalesMaps.add(id);
  else enlargedSalesMaps.delete(id);
  const scroll = card.querySelector('.sales-map-scroll');
  scroll.classList.toggle('is-enlarged',enlarged);
  zoom.setAttribute('aria-pressed',String(enlarged));
  zoom.textContent=enlarged?'전체 보기 −':'확대 보기 +';
  const selected = card.querySelector('.sales-map-pin[aria-pressed="true"]');
  scroll.scrollLeft=enlarged?(selected?.offsetLeft??scroll.scrollWidth/2)-scroll.clientWidth/2:0;
  return;
 }
 const button = event.target.closest('[data-sales-building]');
 if(!button||!salesView)return;
 const card = button.closest('[data-sales-map]');
 const complex = salesView.complexes.get(card.dataset.salesMap);
 const building = button.dataset.salesBuilding;
 selectedSalesBuildings.set(complex.id,building);
 card.querySelectorAll('[data-sales-building]').forEach(pin=>pin.setAttribute('aria-pressed',String(pin===button)));
 const inspector = card.querySelector('.sales-map-inspector');
 inspector.hidden=false;
 inspector.innerHTML=salesBuildingInspector(complex,building);
});
window.addEventListener('storage',event=>{
 if(!salesPanel.hidden&&(event.key===null||[orderKey,legacyKey].includes(event.key)))renderAdminSales();
});
window.addEventListener('focus',()=>{
 if(!salesPanel.hidden)renderAdminSales();
});

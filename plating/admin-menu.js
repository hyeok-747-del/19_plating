(() => {
 const byId = id => document.getElementById(id);
 const form = byId('menu-editor');
 const nameInput = form.elements.namedItem('name');
 const priceInput = form.elements.namedItem('price');
 const library = byId('menu-library');
 const calendar = byId('menu-calendar-days');
 const status = byId('menu-planner-status');
 const tabs = [...document.querySelectorAll('[data-planner-category]')];
 const monthFormat = new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long',timeZone:'UTC'});
 const dayFormat = new Intl.DateTimeFormat('ko-KR',{day:'numeric',weekday:'short',timeZone:'UTC'});
 const sortNames = new Intl.Collator('ko-KR');
 const dragType = 'application/x-plating-menu';
 const [year,month] = seoulDay().split('-').map(Number);
 let plannerMonth = new Date(Date.UTC(year,month,1));
 let plannerCategory = 'side';
 let editingId = '';
 let selectedId = '';

 function renderLibrary(){
  const items = [...menuProducts.values()].filter(item=>item.category===plannerCategory);
  items.sort((a,b)=>sortNames.compare(a.name,b.name));
  library.innerHTML = items.map(item=>`<li data-menu-id="${item.id}" draggable="true" class="menu-library-item">
   <button class="menu-choice" type="button" data-select-menu="${item.id}" aria-pressed="${selectedId===item.id}">
    <strong>${escapeHTML(item.name)}</strong><small>${money(item.price)}${item.category==='side'&&item.weight?` · ${item.weight}g`:''}</small>
   </button>
   <button class="text-button" type="button" data-edit-menu="${item.id}" aria-label="${escapeHTML(item.name)} 수정">수정</button>
  </li>`).join('');
 }

 function renderCalendar(){
  calendar.classList.toggle('has-selected-menu',Boolean(selectedId));
  const year = plannerMonth.getUTCFullYear();
  const month = plannerMonth.getUTCMonth();
  const monthKey = plannerMonth.toISOString().slice(0,7);
  const days = menuPlan.months[monthKey]??{};
  const length = new Date(Date.UTC(year,month+1,0)).getUTCDate();
  const leading = (plannerMonth.getUTCDay()+6)%7;
  const cells = ['<span class="menu-calendar-gap" aria-hidden="true"></span>'.repeat(leading)];
  byId('menu-planner-month').textContent = monthFormat.format(plannerMonth);
  for(let day=1;day<=length;day++){
   const value = new Date(Date.UTC(year,month,day));
   const date = value.toISOString().slice(0,10);
   const label = dayFormat.format(value);
   if(!isDeliveryDate(date,plannerCategory)){
    cells.push(`<div class="menu-calendar-closed"><span>${label}</span><small>배송 없음</small></div>`);
    continue;
   }
   const items = (days[date]?.[plannerCategory]??[]).map(id=>menuProducts.get(id));
   const total = items.reduce((sum,item)=>sum+item.price,0);
   cells.push(`<article class="menu-calendar-day" data-menu-date="${date}">
    <button class="menu-date-button" type="button" data-add-date="${date}" ${selectedId?'':'disabled'} aria-label="${label}에 선택한 메뉴 추가">
     <time datetime="${date}">${label}</time>${selectedId?'<span aria-hidden="true">+</span>':''}
    </button>
    ${items.length?`<ul>${items.map(item=>`<li><span><strong>${escapeHTML(item.name)}</strong><small>${money(item.price)}${item.category==='side'&&item.weight?` · ${item.weight}g`:''}</small></span>
     <button class="menu-remove" type="button" data-remove-menu="${item.id}" aria-label="${label} ${escapeHTML(item.name)} 빼기">×</button></li>`).join('')}</ul>
     <p class="menu-day-total">${money(total)}</p>`:'<p class="menu-day-empty">메뉴 담기</p>'}
   </article>`);
  }
  calendar.innerHTML = cells.join('');
 }

 function resetEditor(){
  editingId='';
  form.reset();
  byId('menu-save').textContent='메뉴 추가';
  byId('menu-new').hidden=true;
 }

 function selectMenu(id,focus=false){
  selectedId=id;
  renderLibrary();
  renderCalendar();
  if(focus)library.querySelector(`[data-select-menu="${id}"]`)?.focus({preventScroll:true});
 }

 function changeDate(date,id,add){
  const item = menuProducts.get(id);
  if(!isDeliveryDate(date,plannerCategory)||item?.category!==plannerCategory)return;
  try{
   const changed = updateMenuPlan(plan=>{
    const month = date.slice(0,7);
    const groups = plan.months[month]?.[date]??{};
    const ids = groups[plannerCategory]??[];
    if(add===ids.includes(id))return false;
    plan.months[month]??={};
    const entries = add?[...ids,id]:ids.filter(menuId=>menuId!==id);
    if(entries.length)groups[plannerCategory]=entries;
    else delete groups[plannerCategory];
    if(Object.keys(groups).length)plan.months[month][date]=groups;
    else delete plan.months[month][date];
   });
   const label = dayFormat.format(new Date(date+'T00:00:00Z'));
   if(!changed){
    status.textContent=`${label}에 이미 담긴 메뉴예요.`;
    return;
   }
   status.textContent=`${label} ${add?'식단에 담았어요.':'식단에서 뺐어요.'} ${item.name}`;
   calendar.querySelector(`[data-add-date="${date}"]`)?.focus({preventScroll:true});
  }catch{
   status.textContent='식단을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.';
  }
 }

 form.addEventListener('submit',event=>{
  event.preventDefault();
  const name = nameInput.value.trim();
  const price = priceInput.valueAsNumber;
  if(!name||!Number.isSafeInteger(price)||price<0){
   status.textContent='메뉴 이름과 원 단위 가격을 입력해 주세요.';
   return;
  }
  const id = editingId||`menu-${crypto.randomUUID()}`;
  const item = {id,name,price,category:plannerCategory};
  try{
   updateMenuPlan(plan=>{
    const index = plan.items.findIndex(saved=>saved.id===id);
    if(index<0)plan.items.push(item);
    else plan.items[index]=item;
   });
   resetEditor();
   selectMenu(id,true);
   status.textContent=`${name} · ${money(price)} 저장했어요. 달력에서 날짜를 골라 주세요.`;
  }catch{
   status.textContent='메뉴를 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.';
  }
 });

 byId('menu-new').addEventListener('click',()=>{
  resetEditor();
  nameInput.focus();
 });

 library.addEventListener('click',event=>{
  const edit = event.target.closest('[data-edit-menu]');
  if(edit){
   const item = menuProducts.get(edit.dataset.editMenu);
   editingId=item.id;
   nameInput.value=item.name;
   priceInput.value=item.price;
   byId('menu-save').textContent='수정 저장';
   byId('menu-new').hidden=false;
   nameInput.focus();
   return;
  }
  const choice = event.target.closest('[data-select-menu]');
  if(!choice)return;
  selectMenu(choice.dataset.selectMenu,true);
  status.textContent=`${menuProducts.get(selectedId).name} 선택 · 배송일을 눌러 담으세요.`;
 });

 for(const tab of tabs)tab.addEventListener('click',()=>{
  if(tab.dataset.plannerCategory===plannerCategory)return;
  plannerCategory=tab.dataset.plannerCategory;
  for(const button of tabs)button.setAttribute('aria-pressed',String(button===tab));
  resetEditor();
  selectMenu('');
  status.textContent='';
 });

 function moveMonth(offset){
  plannerMonth=new Date(Date.UTC(plannerMonth.getUTCFullYear(),plannerMonth.getUTCMonth()+offset,1));
  renderCalendar();
 }
 byId('menu-previous-month').addEventListener('click',()=>moveMonth(-1));
 byId('menu-next-month').addEventListener('click',()=>moveMonth(1));

 calendar.addEventListener('click',event=>{
  const remove = event.target.closest('[data-remove-menu]');
  if(remove){
   changeDate(remove.closest('[data-menu-date]').dataset.menuDate,remove.dataset.removeMenu,false);
   return;
  }
  const cell = event.target.closest('[data-menu-date]');
  if(cell&&selectedId)changeDate(cell.dataset.menuDate,selectedId,true);
 });

 library.addEventListener('dragstart',event=>{
  const entry = event.target.closest('[data-menu-id]');
  if(!entry)return;
  event.dataTransfer.effectAllowed='copy';
  event.dataTransfer.setData(dragType,entry.dataset.menuId);
 });
 function allowMenuDrop(event){
  const cell = event.target.closest('[data-menu-date]');
  if(!cell||!event.dataTransfer.types.includes(dragType))return;
  event.preventDefault();
  event.dataTransfer.dropEffect='copy';
  const previous = calendar.querySelector('.is-drop-target');
  if(previous!==cell)previous?.classList.remove('is-drop-target');
  cell.classList.add('is-drop-target');
 }
 calendar.addEventListener('dragenter',allowMenuDrop);
 calendar.addEventListener('dragover',allowMenuDrop);
 calendar.addEventListener('dragleave',event=>{
  const cell = event.target.closest('[data-menu-date]');
  if(cell&&!cell.contains(event.relatedTarget))cell.classList.remove('is-drop-target');
 });
 library.addEventListener('dragend',()=>calendar.querySelector('.is-drop-target')?.classList.remove('is-drop-target'));
 calendar.addEventListener('drop',event=>{
  const cell = event.target.closest('[data-menu-date]');
  const id = event.dataTransfer.getData(dragType);
  if(!cell||!id)return;
  event.preventDefault();
  cell.classList.remove('is-drop-target');
  changeDate(cell.dataset.menuDate,id,true);
 });

 byId('menu-export').addEventListener('click',()=>{
  refreshMenuPlan();
  const file = new Blob([`globalThis.PLATING_MENU_DATA = ${JSON.stringify(menuPlan,null,2)};\n`],{type:'text/javascript;charset=utf-8'});
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href=url;
  link.download='menu-data.js';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  status.textContent='받은 menu-data.js를 plating 폴더에 배치하고 사이트를 배포하면 고객 달력에 반영돼요.';
 });

 window.addEventListener('plating-menu-change',()=>{
  renderLibrary();
  renderCalendar();
 });
 renderLibrary();
 renderCalendar();
})();

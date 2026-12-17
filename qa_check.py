"""Chrome 기능 검사. API 고정 응답 검사는 실제 연결 검증과 구분합니다."""
from pathlib import Path
import subprocess,json,re
from html import unescape
from tempfile import TemporaryDirectory
root=Path(__file__).parent
app=root/'plating'
temp=app/'qa-temporary.html'
def run(source,probe,query=''):
    source=source.replace('</head>','<script>window.qaErrors=[];window.addEventListener("error",e=>{if(e.message)qaErrors.push(e.message)});</script></head>')
    temp.write_text(source.replace('</body>','<script>'+probe+'</script></body>'),encoding='utf-8')
    try:
        with TemporaryDirectory(prefix="plating-qa-") as browser_profile:
            result=subprocess.run(['C:/Program Files/Google/Chrome/Application/chrome.exe','--headless','--disable-gpu','--no-sandbox','--disable-software-rasterizer','--no-first-run','--virtual-time-budget=2000','--user-data-dir='+browser_profile,'--dump-dom',temp.as_uri()+query],capture_output=True,timeout=45)
        output=result.stdout.decode('utf-8',errors='replace')
        match=re.search(r'<pre id="qa-result">(.*?)</pre>',output,re.S)
        if not match:raise RuntimeError('검사 결과 없음: '+output[-500:])
        checks=json.loads(unescape(match.group(1)));print(json.dumps(checks,ensure_ascii=False),flush=True)
        assert all(x.get('ok') is True for x in checks),'기능 검사 실패'
    finally:temp.unlink(missing_ok=True)
probe=r'''
document.addEventListener('DOMContentLoaded',()=>{
const checks=[];
const check=(name,ok)=>checks.push({name,ok:!!ok});
const tab=category=>document.querySelector('[data-order-category="'+category+'"]').click();
const menuView=page=>document.querySelector('[data-order-view="'+page+'"]').click();
const boardDay=date=>document.querySelector('[data-calendar-date="'+date+'"]');
const day=date=>document.querySelector('[data-day-toggle="'+date+'"]');
const portion=(date,id)=>document.querySelector('[data-portion="'+cartKey(date,id)+'"]');
const fill=()=>{
 checkoutForm.elements.customer.value='예약 고객';
 checkoutForm.elements.phone.value='010-1234-5678';
 checkoutForm.elements.complex.value='artverus-2';
 checkoutForm.elements.building.value='205';
 checkoutForm.elements.unit.value='1203';
 checkoutForm.elements.deliveryNotes.value='문 앞에 <놓아주세요>';
 checkoutForm.elements.consent.checked=true;
};
try{
 check('홈과 반찬 사진',document.body.dataset.currentPage==='home'&&document.querySelectorAll('#home-side-products img').length===3);
 navigateTo('subscribe');
 check('이전 구독 주소는 다음 달 예약 화면으로 이동',document.body.dataset.currentPage==='order'&&!byId('order').hidden);
 navigateTo('menu');
 check('식단표 주소에서는 이번 달 메뉴를 조회',document.body.dataset.currentPage==='menu'&&
  document.querySelector('[data-order-view="menu"]').getAttribute('aria-current')==='page'&&cartDock.hidden);
 const RealDate=Date;
 let testTime='2032-01-14T23:59:59+09:00';
 window.Date=class extends RealDate{
  constructor(...args){super(...(args.length?args:[testTime]));}
  static now(){return new RealDate(testTime).getTime();}
 };
 refreshReservationPeriod();
 check('접수 전 이번 달 식단표에는 달력과 메뉴만 표시',
  byId('order-month-title').textContent==='2032년 1월'&&boardDay('2032-01-30').querySelector('.calendar-item')&&
  !day('2032-01-30')&&byId('order-reservation-window').hidden&&byId('open-mobile-cart').hidden);
 menuView('order');
 check('15일 전 다음 달 탭에 공개일을 표시하고 주문 도구를 숨김',
  byId('order-month-title').textContent==='2032년 2월'&&byId('order-reservation-window').textContent.includes('1월 15일')&&
  !boardDay('2032-02-02')&&byId('order-calendar-board').hidden&&byId('order-plan').hidden&&cartDock.hidden);
 testTime='2032-01-15T00:00:00+09:00';
 refreshReservationPeriod();
 check('서울 기준 15일 자정부터 다음 달 1일~말일 식단 접수',
  orderWindow().firstDay==='2032-02-01'&&orderWindow().lastDay==='2032-02-29'&&
  day('2032-02-02')&&day('2032-02-27')&&byId('order-reservation-window').textContent.includes('1월 31일')&&
  !cartDock.hidden&&!byId('open-mobile-cart').hidden&&!byId('order-plan').hidden);
 const cells=[...orderDays.querySelectorAll('[data-calendar-date]')];
 check('윤년 2월 1일부터 29일까지 모두 표시',cells.length===29&&cells[0].dataset.calendarDate==='2032-02-01'&&cells[28].dataset.calendarDate==='2032-02-29');
 check('주말 날짜는 배송 없이 표시',cells.filter(cell=>[0,6].includes(new Date(cell.dataset.calendarDate+'T00:00:00Z').getUTCDay())).every(cell=>!cell.querySelector('button')&&!cell.querySelector('.calendar-item')));
 check('평일 반찬은 5종 유지',cells.filter(cell=>[1,2,3,4,5].includes(new Date(cell.dataset.calendarDate+'T00:00:00Z').getUTCDay())).every(cell=>cell.querySelectorAll('.calendar-item').length===5));
 menuView('menu');
 check('다음 달 접수 기간에도 이번 달은 조회 전용',byId('order-month-title').textContent==='2032년 1월'&&
  boardDay('2032-01-30').querySelector('.calendar-item')&&!day('2032-01-30')&&byId('order-plan').hidden&&cartDock.hidden);
 menuView('order');
 check('다음 달 식단에서만 장바구니 열림',byId('order-month-title').textContent==='2032년 2월'&&
  document.querySelector('[data-order-view="order"]').getAttribute('aria-current')==='page'&&!cartDock.hidden);
 tab('salad');
 check('한 달치 기본 선택과 배송 횟수 미리보기',
  planForm.elements.period.value==='month'&&planSummary.textContent.includes('샐러드 배송 12회'));
 planForm.requestSubmit();
 check('한 달치는 해당 월의 월·수·금 배송일만 담김',
  activeCart().length===24&&deliveryCount(activeCart())===12&&activeCart().every(item=>
   item.date.startsWith('2032-02-')&&[1,3,5].includes(new Date(item.date+'T00:00:00Z').getUTCDay())));
 updateCart([], '');
 planForm.elements.period.value='two-weeks';
 planForm.elements.period.dispatchEvent(new Event('change',{bubbles:true}));
 planWeek.value='2032-02-16';
 planWeek.dispatchEvent(new Event('change',{bubbles:true}));
 check('2주치 배송 횟수와 금액 미리보기',planSummary.textContent.includes('샐러드 배송 6회')&&planSummary.textContent.includes('원')&&
  ![...planWeek.options].some(option=>option.value==='2032-02-23'));
 planForm.requestSubmit();
 const planDays=['2032-02-16','2032-02-18','2032-02-20','2032-02-23','2032-02-25','2032-02-27'];
 check('2주치가 대상 배송월 안에서 한 번에 담김',activeCart().length===12&&deliveryCount(activeCart())===6&&activeCart().every(item=>planDays.includes(item.date)));
 const firstSalad=activeCart()[0];
 portion(firstSalad.date,firstSalad.id).click();
 planForm.requestSubmit();
 check('같은 2주치를 다시 담아도 중복 없이 기존 양 유지',activeCart().length===12&&activeCart()[0].portion===1.5);
 day('2032-02-18').click();
 day('2032-02-19').click();
 check('2주치에서 날짜 하나를 다른 날로 바꿀 수 있음',deliveryCount(activeCart())===6&&
  !activeCart().some(item=>item.date==='2032-02-18')&&activeCart().some(item=>item.date==='2032-02-19'));
 updateCart([], '');
 testTime='2032-01-31T23:59:59+09:00';
 tab('side');
 const [first,second]=[...orderDays.querySelectorAll('[data-day-toggle]:not(:disabled)')].map(button=>button.dataset.dayToggle);
 const sides=menuForDate(first,'side');
 day(first).click();
 check('날짜 한 번 클릭으로 반찬 5종과 합계',activeCart().length===5&&activeCart().every(item=>item.date===first)&&cartAmount(activeCart())===sides.reduce((sum,id)=>sum+shopProducts.get(id).price,0)&&day(first).getAttribute('aria-pressed')==='true');
 menuView('menu');
 byId('open-mobile-cart').click();
 check('이번 달을 보는 동안 장바구니는 보관하고 모바일 주문은 열리지 않음',cartDock.hidden&&!mobileCart.open&&
  !orderDays.querySelector('[data-day-toggle]')&&loadShop().cart.length===5);
 menuView('order');
 check('다음 달 예약으로 돌아오면 담은 날짜 복원',!cartDock.hidden&&day(first).getAttribute('aria-pressed')==='true');
 const before=cartAmount(activeCart());
 portion(first,sides[0]).click();
 check('한 상품만 양과 가격이 1.5배',activeCart().filter(item=>item.portion===1.5).length===1&&cartAmount(activeCart())===before+shopProducts.get(sides[0]).price/2);
 check('달력은 날짜마다 하나의 버튼만 제공',document.querySelectorAll('[data-calendar-date="'+first+'"] button').length===1&&!cartItems.querySelector('[data-remove-item]'));
 updateCart(activeCart().filter(item=>item.id!==sides[1]),'');
 check('이전에 일부만 담긴 날짜는 전체를 담아야 예약 가능',byId('open-checkout').disabled);
 day(first).click();
 check('이전 부분 선택에 나머지를 담고 1.5배 유지',activeCart().length===5&&activeCart().find(item=>item.id===sides[0]).portion===1.5);
 tab('salad');
 check('샐러드 탭 전환 후 반찬 5종 유지',activeCart().length===5&&day(first).querySelectorAll('.calendar-item').length===2&&
  menuForDate(first,'salad').every(id=>byId('order-catalog').querySelector(`[href="detail.html?id=${id}"]`)));
 day(first).click();
 day(second).click();
 check('샐러드도 날짜 전체 담기',activeCart().length===9&&deliveryCount(activeCart())===2&&document.querySelectorAll('[data-cart-category]').length===2);
 cartItems.querySelector('[data-remove-date="'+second+'"][data-remove-category="salad"]').click();
 check('장바구니에서 선택한 날짜의 해당 종류만 빼기',activeCart().length===7&&activeCart().every(item=>item.date===first));
 day(second).click();
 tab('side');
 check('왕복해도 장바구니 두 분류와 선택 유지',activeCart().length===9&&day(first).getAttribute('aria-pressed')==='true'&&byId('mobile-cart-count').textContent==='9개');
 const basic=activeCart().reduce((sum,item)=>sum+shopProducts.get(item.id).price,0);
 byId('cart-all-portion').click();
 check('전체 1.5배 합계와 저장',activeCart().every(item=>item.portion===1.5)&&cartAmount(activeCart())===basic*1.5&&loadShop().cart.length===9&&loadShop().cart.every(item=>item.portion===1.5));
 byId('cart-all-portion').click();
 check('전체 기본량 되돌리기',activeCart().every(item=>item.portion===1)&&cartAmount(activeCart())===basic);
 portion(first,sides[0]).click();
 const expected=cartAmount(activeCart());
 const matched=shopProducts.get(sides[0]).allergens[0];
 const box=[...document.querySelectorAll('#order-allergen-options input')].find(input=>input.value===matched);
 box.checked=true;box.dispatchEvent(new Event('change',{bubbles:true}));
 check('확인한 알레르기 성분이 달력과 장바구니에 표시',day(first).textContent.includes('⚠')&&cartItems.textContent.includes(matched+' 포함'));
 byId('open-mobile-cart').click();
 check('모바일에서도 같은 장바구니 요소를 사용',mobileCart.open&&mobileCart.contains(cartPanel));
 byId('open-checkout').click();
 check('함께 담은 메뉴를 한 번에 예약',checkout.open&&!mobileCart.open&&byId('checkout-order-summary').textContent.includes(money(expected)));
 fill();
 checkoutForm.requestSubmit();
 check('한 예약으로 저장하고 장바구니 비우기',shopState.orders.length===1&&shopState.orders[0].items.length===9&&shopState.orders[0].total===expected&&shopState.cart.length===0&&document.body.dataset.currentPage==='history');
 const saved=shopState.orders[0];
 check('배송지·용량·가격 기록 보존',saved.complex==='artverus-2'&&saved.items.find(item=>item.date===first&&item.id===sides[0]).portion===1.5&&byId('subscriptions').textContent.includes('문 앞에 <놓아주세요>')&&byId('subscriptions').textContent.includes('샐러드'));
 navigateTo('order');tab('salad');
 day(second).click();
 check('새 장바구니 상품은 기본량으로 담김',shopState.cart[0].portion===1);
 navigateTo('history');
 document.querySelector('[data-edit-order]').click();
 check('예약 수정은 기존 장바구니와 분리',activeCart().length===9&&shopState.cart.length===2&&editSession.id===saved.id);
 const editedPortion=portion(first,sides[0]);
 editedPortion.click();
 byId('open-checkout').click();
 fill();
 checkoutForm.requestSubmit();
 check('수정한 예약만 갱신하고 개인 장바구니 복귀',!editSession&&shopState.orders.length===1&&shopState.orders[0].id===saved.id&&shopState.orders[0].total===basic&&activeCart().length===2);
 const oldRecord={id:'old-sample',customer:'이전 주문',phone:'010-1111-2222',start:first,category:'side',packsPerShipment:3,address:'이전 주소',schedule:[{date:first,products:sides.slice(0,2)}],total:10000};
 localStorage.setItem(LEGACY_STORAGE_KEY,JSON.stringify([oldRecord]));
 legacyOrders=loadLegacyOrders();
 renderHistory();
 check('이전 정기구독 내역과 그때의 가격 보존',byId('subscriptions').textContent.includes('이전 정기구독 내역')&&byId('subscriptions').textContent.includes('10,000원'));
 document.querySelector('[data-delete-legacy]').click();byId('confirm-delete').click();
 check('이전 예약을 삭제해도 최신 예약 유지',legacyOrders.length===0&&shopState.orders.length===1);
 navigateTo('order');
 tab('side');day(first).click();
 const confirmClear=window.confirm;
 window.confirm=()=>false;
 byId('clear-cart').click();
 check('전체 비우기 취소 시 두 종류 유지',activeCart().length===7);
 window.confirm=()=>true;
 byId('clear-cart').click();
 window.confirm=confirmClear;
 check('전체 비우기 후 선택·합계·저장 내역',activeCart().length===0&&loadShop().cart.length===0&&loadShop().orders.length===1&&byId('cart-total').textContent==='0원'&&day(first).getAttribute('aria-pressed')==='false'&&byId('clear-cart').disabled);
 check('유효하지 않은 날짜나 상품은 복원되지 않음',cleanCart([{date:'2025-01-01',id:sides[0]},{date:first,id:'invalid'},{date:'9999-02-31',id:sides[0]}]).length===0);
 day(first).click();
 byId('open-checkout').click();
 fill();
 testTime='2032-02-01T00:00:00+09:00';
 checkoutForm.requestSubmit();
 check('마감 전에 열어둔 배송 정보 창에서도 월초에는 접수 불가',
  checkout.open&&shopState.orders.length===1&&byId('checkout-error').textContent.includes('2월 15일'));
 refreshReservationPeriod();
 menuView('menu');
 check('월초에는 확정 배송을 보존하고 지난 장바구니만 정리',
  !checkout.open&&loadShop().cart.length===0&&loadShop().orders[0].id===saved.id&&
  boardDay(first).querySelector('.calendar-item')&&!day(first)&&!byId('subscriptions').querySelector('[data-edit-order]'));
 menuView('order');
 testTime='2032-02-15T00:00:00+09:00';
 refreshReservationPeriod();
 check('다음 접수는 새 배송월을 열고 기존 예약은 그대로 조회',
  orderWindow().firstDay==='2032-03-01'&&!day('2032-03-01').disabled&&
  loadShop().orders.length===1&&loadShop().orders[0].items.every(item=>item.date.startsWith('2032-02-')));
 const customDate='2032-03-01';
 const customId='qa-menu';
 updateMenuPlan(plan=>{
  plan.items.push({id:customId,category:'side',name:'제철 반찬 <샘플>',price:6300});
  plan.months['2032-03']={[customDate]:{side:[customId]}};
 });
 check('관리자 식단의 이름과 가격만 예약 달력에 반영',
  !day(customDate).disabled&&day(customDate).textContent.includes('제철 반찬 <샘플>')&&
  day(customDate).textContent.includes('6,300원')&&boardDay('2032-03-02')&&!day('2032-03-02')&&
  byId('order-catalog').querySelectorAll('a').length===1&&byId('order-catalog').querySelector(`[href="detail.html?id=${customId}"]`));
 planForm.elements.period.value='month';
 planForm.elements.period.dispatchEvent(new Event('change',{bubbles:true}));
 check('한 달치 담기는 직접 편성된 배송일만 집계',planSummary.textContent.includes('배송 1회'));
 day(customDate).click();
 byId('open-checkout').click();
 fill();
 updateMenuPlan(plan=>{plan.items.find(item=>item.id===customId).price=7100;});
 check('가격이 바뀌면 배송 정보 창을 닫고 변경 금액을 표시',!checkout.open&&cartAmount(activeCart())===7100);
 byId('open-checkout').click();
 fill();
 checkoutForm.requestSubmit();
 const customOrder=shopState.orders[0];
 check('직접 편성한 메뉴로 예약 저장',customOrder.items[0].id===customId&&customOrder.total===7100);
 updateMenuPlan(plan=>{
  Object.assign(plan.items.find(item=>item.id===customId),{name:'새 반찬 이름',price:7600});
 });
 document.querySelector(`[data-edit-order="${customOrder.id}"]`).click();
 byId('open-checkout').click();
 fill();
 checkoutForm.requestSubmit();
 check('메뉴를 수정한 뒤에도 같은 예약의 이름과 가격 유지',shopState.orders[0].id===customOrder.id&&
  shopState.orders[0].total===7100&&shopState.orders[0].items[0].name==='제철 반찬 <샘플>');
 const december=orderWindow(new RealDate('2026-12-31T23:59:59+09:00'));
 const january=orderWindow(new RealDate('2027-01-01T00:00:00+09:00'));
 check('서울 기준 연말과 연초 접수 경계',december.isOpen&&december.firstDay==='2027-01-01'&&
  december.lastDay==='2027-01-31'&&!january.isOpen&&january.firstDay==='2027-02-01');
 window.Date=RealDate;
 check('JS 오류 없음',qaErrors.length===0);
}catch(error){
 checks.push({name:String(error),ok:false,stack:error.stack});
}
const output=document.createElement('pre');
output.id='qa-result';
output.textContent=JSON.stringify(checks);
document.body.replaceChildren(output);
});'''
run((app/'index.html').read_text(encoding='utf-8'),probe)
for case in ['success','empty','failure','unknown','custom']:
    payload={'foods':[{'fdcId':12345,'description':'Test salad','foodNutrients':[{'nutrientId':1008,'value':123,'unitName':'KCAL'},{'nutrientId':1005,'value':0,'unitName':'G'},{'nutrientId':1003,'value':4,'unitName':'G'},{'nutrientId':1093,'value':0.2,'unitName':'G'}]}]} if case=='success' else {'foods':[]}
    mock="window.qaRequest='';window.fetch=async(url)=>{qaRequest=url;return {ok:true,json:async()=>("+json.dumps(payload)+")}};"
    if case=='failure':mock="window.fetch=async()=>({ok:false,status:429});"
    if case=='custom':mock+="localStorage.setItem('plating.menu-plan.v1',JSON.stringify({items:[{id:'qa-menu',name:'새 반찬 <샘플>',price:7100,category:'side'}],months:{}}));"
    source=(app/'detail.html').read_text(encoding='utf-8').replace('<script defer src="products.js?v=9">','<script>'+mock+'</script><script defer src="products.js?v=9">')
    probe="""document.addEventListener('DOMContentLoaded',()=>setTimeout(()=>{const checks=[];const check=(name,ok)=>checks.push({name,ok:!!ok});try{const kind='CASE';
if(kind==='success'){check('USDA URL과 DEMO_KEY',qaRequest.includes('api.nal.usda.gov/fdc/v1/foods/search?')&&qaRequest.includes('api_key=DEMO_KEY'));check('USDA JSON 표시',document.querySelectorAll('.api-card').length===1);check('0값과 단위 변환',document.querySelector('.api-card').textContent.includes('0 g')&&document.querySelector('.api-card').textContent.includes('200 mg'));check('누락값 미제공',document.querySelector('.api-card').textContent.includes('미제공'));}
if(kind==='empty')check('빈 결과',document.querySelector('#api-status').textContent.includes('검색 결과가 없습니다'));
if(kind==='failure')check('429 오류와 상세 유지',document.querySelector('#api-status').textContent.includes('요청 한도')&&document.querySelector('.detail-hero'));
if(kind==='unknown')check('잘못된 상품',document.querySelector('#product-detail').textContent.includes('상품을 찾을 수 없습니다'));
if(kind==='custom')check('직접 추가한 상품은 저장한 정보로 상세 표시',document.querySelector('#product-detail').textContent.includes('새 반찬 <샘플>')&&document.querySelector('.detail-price').textContent==='7,100원'&&document.querySelector('.api-section').hidden);
check('상세 JS 오류 없음',qaErrors.length===0);}catch(e){checks.push({name:String(e),ok:false});}document.body.innerHTML='<pre id="qa-result">'+JSON.stringify(checks)+'</pre>';},50));""".replace('CASE',case)
    run(source,probe,'?id='+({'unknown':'unknown','custom':'qa-menu'}.get(case,'green')))

admin_probe=r'''
document.addEventListener('DOMContentLoaded',()=>{
 const checks=[];
 const check=(name,ok)=>checks.push({name,ok:!!ok});
 try{
  const [prepTab,deliveryTab]=tabs;
  const deliveryPanel=document.getElementById('admin-delivery-panel');
  const today=seoulDay();
  const tomorrow=seoulDay(1);
  check('첫 화면은 오늘 준비 탭의 내일 배송분',
   !prepPanel.hidden&&deliveryPanel.hidden&&prepTab.getAttribute('aria-selected')==='true'&&prepDate.value===tomorrow);
  check('서울 자정과 연말에도 오늘·내일 날짜를 올바르게 계산',
   seoulDay(0,new Date('2026-12-30T14:59:59Z'))==='2026-12-30'&&
   seoulDay(0,new Date('2026-12-30T15:00:00Z'))==='2026-12-31'&&
   seoulDay(1,new Date('2026-12-30T15:00:00Z'))==='2027-01-01');
  prepTab.focus();
  prepTab.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
  check('방향키로 오늘 배송 탭에 들어가면 오늘 날짜를 선택',
   prepPanel.hidden&&!deliveryPanel.hidden&&document.activeElement===deliveryTab&&
   deliveryTab.getAttribute('aria-selected')==='true'&&filter.elements.date.value===today);
  const sample={cart:[{id:'green'}],orders:[{
   id:'sample',customer:'테스트 <고객>',phone:'010-1234-5678',complex:'artverus-1',building:'101',unit:'1203',
   items:[
    {date:'2026-12-17',category:'salad',name:'그린 샐러드',price:8900,portion:1},
    {date:'2026-12-18',category:'side',name:'김자반',price:4350,portion:1.5}
   ]
  }]};
  localStorage.setItem('plating.orders.v1',JSON.stringify(sample));
  filter.elements.date.value='';
  renderAdmin();
  check('예약의 두 배송일과 정보 표시',results.querySelectorAll('.admin-day').length===2&&results.textContent.includes('테스트 <고객>')&&results.textContent.includes('101동 1203호')&&results.textContent.includes('1.5배'));
  const first=results.querySelector('[data-delivery]');
  first.value='delivered';
  first.dispatchEvent(new Event('change',{bubbles:true}));
  check('배송일별 상태 저장 및 장바구니 보존',results.querySelectorAll('[data-delivery]')[1].value==='pending'&&JSON.parse(localStorage.getItem('plating.delivery-status.v1'))['current:sample:2026-12-17']==='delivered'&&localStorage.getItem('plating.orders.v1')===JSON.stringify(sample));
  filter.elements.date.value='2026-12-18';
  filter.elements.query.value='12345678';
  filter.elements.complex.value='artverus-1';
  filter.elements.status.value='pending';
  renderAdmin();
  check('배송일·단지·연락처·상태 필터',results.querySelectorAll('.admin-card').length===1&&results.textContent.includes('김자반'));
  filter.elements.complex.value='artverus-2';
  renderAdmin();
  check('다른 단지는 제외',results.querySelectorAll('.admin-card').length===0);
  const prepDay='2026-12-18';
  sample.orders.push({id:'prep',customer:'고객 정보',phone:'010-5555-4444',complex:'artverus-1',items:[
   {date:prepDay,id:'seaweed-flakes',category:'side',name:'김자반',portion:1},
   {date:prepDay,id:'anchovy-stir-fry',category:'side',name:'잔멸치볶음',portion:1},
   {date:prepDay,category:'salad',name:'샐러드 <특별>',portion:1.5}
  ]},{id:'done',items:[{date:prepDay,category:'side',name:'완료한 메뉴',portion:1}]});
  localStorage.setItem(orderKey,JSON.stringify(sample));
  localStorage.setItem(legacyKey,JSON.stringify([
   {id:'legacy',category:'side',packsPerShipment:3,schedule:[{date:prepDay,products:['seaweed-flakes','braised-black-beans']}]},
   {id:'legacy-zero',category:'side',packsPerShipment:1,schedule:[{date:prepDay,products:['seaweed-flakes','dried-squid']}]}
  ]));
  const deliveryStates=JSON.parse(localStorage.getItem(deliveryKey));
  deliveryStates['current:done:'+prepDay]='delivered';
  deliveryStates['current:prep:'+prepDay]='preparing';
  localStorage.setItem(deliveryKey,JSON.stringify(deliveryStates));
  prepTab.click();
  prepDate.value=prepDay;
  prepDate.dispatchEvent(new Event('input',{bubbles:true}));
  const prepMenuNames=()=>[...prepResults.querySelectorAll('[scope=row]')].map(cell=>cell.textContent);
  const menuCells=name=>[...prepResults.querySelectorAll('[scope=row]')].find(cell=>cell.textContent===name).parentElement.cells;
  check('날짜별 준비표는 다른 배송 필터와 무관하고 분류·가나다 순으로 표시',
   prepMenuNames().join('|')==='김자반|잔멸치볶음|콩자반|샐러드 <특별>'&&
   [...prepResults.querySelectorAll('[scope=rowgroup]')].map(cell=>cell.textContent).join('|')==='반찬|샐러드'&&
   prepSummary.textContent.includes('배송 4건 · 메뉴 4종 · 포장 8팩'));
  check('같은 메뉴의 이전 예약과 현재 예약, 포장 수와 조리량 합산',
   [...menuCells('김자반')].slice(1,5).map(cell=>cell.textContent).join('|')==='4팩|1팩|5팩|5.5');
  check('인쇄용 표에 완료 확인란이 있고 고객 정보는 제외',
   prepResults.querySelectorAll('td.admin-prep-check span').length===4&&!prepResults.textContent.includes('010-5555-4444'));
  let printCalls=0;
  window.print=()=>printCalls++;
  printPrep.click();
  check('준비 목록 인쇄 버튼 작동',printCalls===1);
  deliveryTab.click();
  filter.elements.date.value=prepDay;
  renderAdmin();
  const prepOrder=results.querySelector('[data-delivery="current:prep:'+prepDay+'"]');
  prepOrder.value='delivered';
  prepOrder.dispatchEvent(new Event('change',{bubbles:true}));
  check('배송 완료 처리 즉시 준비 목록과 합계 갱신',
   prepMenuNames().join('|')==='김자반|콩자반'&&prepSummary.textContent.includes('포장 5팩'));
  prepDate.value='2026-12-19';
  prepDate.dispatchEvent(new Event('input',{bubbles:true}));
  printPrep.click();
  check('준비할 메뉴가 없는 날에는 인쇄 버튼 비활성',printPrep.disabled&&printCalls===1&&prepSummary.textContent.includes('준비할 메뉴가 없어요'));

  const stop=(id,complex,building,unit,date=today)=>({
   id,customer:'배송 고객',phone:'010-1234-5678',complex,building,unit,deliveryNotes:'경비실 <앞>',
   items:[{date,category:'side',name:'김자반',portion:1}]
  });
  localStorage.setItem(orderKey,JSON.stringify({orders:[
   stop('second','artverus-2','1','101'),stop('ten','artverus-1','10','101'),
   stop('two-high','artverus-1','2','1203'),stop('two-low','artverus-1','2','308'),
   stop('tomorrow','artverus-1','1','901',tomorrow)
  ]}));
  localStorage.setItem(legacyKey,JSON.stringify([{
   id:'old-stop',address:'대구 동구 화랑로108길 42',addressDetail:'2동 102호',
   schedule:[{date:today,products:['green']}]
  }]));
  deliveryTab.click();
  const displayedAddresses=()=>[...results.querySelectorAll('.admin-card h5')].map(el=>el.textContent).join('|');
  check('오늘 배송은 이전 형식 예약을 포함해 단지와 동·호수를 숫자순으로 배치',
   results.querySelectorAll('.admin-complex').length===2&&displayedAddresses()==='2동 102호|2동 308호|2동 1203호|10동 101호|1동 101호'&&
   summary.textContent.includes('남은 배송 5건'));
  const routeControl=()=>results.querySelector('[data-delivery="current:two-low:'+today+'"]');
  const routeCard=routeControl().closest('.admin-card');
  check('배송 요청사항과 전화 링크를 메뉴를 펼치지 않고 확인',
   routeCard.querySelector('.admin-note').textContent.includes('경비실 <앞>')&&
   routeCard.querySelector('a').getAttribute('href')==='tel:01012345678'&&!routeCard.querySelector('details').open);
  const complete=routeCard.querySelector('[data-complete-delivery]');
  complete.click();
  check('완료 버튼이 상태와 남은 건수를 갱신',
   routeControl().value==='delivered'&&read(deliveryKey,{})['current:two-low:'+today]==='delivered'&&
   !routeControl().closest('.admin-card').querySelector('[data-complete-delivery]')&&summary.textContent.includes('남은 배송 4건 · 완료 1건'));
  routeControl().value='pending';
  routeControl().dispatchEvent(new Event('change',{bubbles:true}));
  check('상태 선택으로 완료를 되돌릴 수 있음',routeControl().value==='pending'&&summary.textContent.includes('남은 배송 5건 · 완료 0건'));
  printDelivery.click();
  check('날짜별 배송 목록을 인쇄할 수 있음',!printDelivery.disabled&&printCalls===2);
  filter.elements.date.value=tomorrow;
  filter.elements.date.dispatchEvent(new Event('input',{bubbles:true}));
  check('배송 탭에서 다른 날짜 선택 가능',displayedAddresses()==='1동 901호');
  filter.reset();
  check('배송 필터 초기화는 오늘 날짜로 복귀',filter.elements.date.value===today&&results.querySelectorAll('.admin-card').length===5);
  prepTab.click();
  check('오늘 준비 탭으로 돌아오면 내일 배송분과 인쇄를 바로 표시',
   prepDate.value===tomorrow&&!prepPanel.hidden&&deliveryPanel.hidden&&prepMenuNames().join('|')==='김자반'&&!printPrep.disabled);
  document.getElementById('admin-menu-tab').click();
  const planPanel=document.getElementById('admin-menu-panel');
  const editor=document.getElementById('menu-editor');
  const cell=date=>planPanel.querySelector(`[data-menu-date="${date}"]`);
  const dates=[...planPanel.querySelectorAll('[data-menu-date]')].map(item=>item.dataset.menuDate);
  check('식단 편성 탭에 다음 달 평일 달력 표시',!planPanel.hidden&&prepPanel.hidden&&deliveryPanel.hidden&&
   dates.length>19&&dates.every(isDeliveryDate));
  editor.elements.name.value='새 반찬 <샘플>';
  editor.elements.price.value='3900';
  editor.requestSubmit();
  const menuId=readMenuPlan().items[0].id;
  const menuRow=()=>planPanel.querySelector(`[data-menu-id="${menuId}"]`);
  check('메뉴 이름과 가격 저장',menuRow().textContent.includes('새 반찬 <샘플>')&&menuRow().textContent.includes('3,900원'));
  const drag=new DataTransfer();
  menuRow().dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:drag}));
  const dragOver=new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:drag});
  cell(dates[0]).dispatchEvent(dragOver);
  check('끌어 놓을 수 있는 날짜만 강조',dragOver.defaultPrevented&&cell(dates[0]).classList.contains('is-drop-target'));
  cell(dates[0]).dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:drag}));
  check('드래그한 메뉴가 배송일과 날짜별 합계에 반영',
   menuForDate(dates[0],'side').join()===menuId&&cell(dates[0]).querySelector('.menu-day-total').textContent==='3,900원');
  menuRow().querySelector('[data-select-menu]').click();
  cell(dates[1]).querySelector('button').click();
  cell(dates[1]).querySelector('button').click();
  check('터치·키보드로 날짜 선택 가능하며 같은 메뉴 중복 방지',menuForDate(dates[1],'side').join()===menuId);
  menuRow().querySelector('[data-edit-menu]').click();
  editor.elements.name.value='수정한 반찬';
  editor.elements.price.value='5200';
  editor.requestSubmit();
  check('이름과 금액을 고치면 모든 배치에 반영',dates.slice(0,2).every(date=>
   cell(date).textContent.includes('수정한 반찬')&&cell(date).querySelector('.menu-day-total').textContent==='5,200원'));
  cell(dates[0]).querySelector('[data-remove-menu]').click();
  check('날짜에서만 메뉴 빼기',!menuForDate(dates[0],'side').length&&menuForDate(dates[1],'side').join()===menuId&&menuRow());
  check('저장한 식단은 브라우저에서 다시 읽을 수 있음',
   readMenuPlan().months[dates[1].slice(0,7)][dates[1]].side[0]===menuId&&readMenuPlan().items[0].price===5200);
  check('JS 오류 없음',qaErrors.length===0);
 }catch(error){checks.push({name:String(error),ok:false});}
 const pre=document.createElement('pre');
 pre.id='qa-result';
 pre.textContent=JSON.stringify(checks);
 document.body.replaceChildren(pre);
});
'''
run((app/'admin.html').read_text(encoding='utf-8'),admin_probe)

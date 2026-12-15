"""Chrome 기능 검사. API 고정 응답 검사는 실제 연결 검증과 구분합니다."""
from pathlib import Path
import subprocess,json,re
from tempfile import TemporaryDirectory
root=Path(__file__).parent
app=root/'plating'
temp=app/'qa-temporary.html'
def run(source,probe,query=''):
    source=source.replace('<link rel="stylesheet" href="style.css">','').replace('</head>','<script>window.qaErrors=[];window.addEventListener("error",e=>{if(e.message)qaErrors.push(e.message)});</script></head>')
    temp.write_text(source.replace('</body>','<script>'+probe+'</script></body>'),encoding='utf-8')
    try:
        with TemporaryDirectory(prefix="plating-qa-") as browser_profile:
            result=subprocess.run(['C:/Program Files/Google/Chrome/Application/chrome.exe','--headless','--disable-gpu','--no-sandbox','--disable-software-rasterizer','--no-first-run','--virtual-time-budget=2000','--user-data-dir='+browser_profile,'--dump-dom',temp.as_uri()+query],capture_output=True,timeout=45)
        output=result.stdout.decode('utf-8',errors='replace')
        match=re.search(r'<pre id="qa-result">(.*?)</pre>',output,re.S)
        if not match:raise RuntimeError('검사 결과 없음: '+output[-500:])
        checks=json.loads(match.group(1));print(json.dumps(checks,ensure_ascii=False),flush=True)
        assert all(x.get('ok') is True for x in checks),'기능 검사 실패'
    finally:temp.unlink(missing_ok=True)
probe=r'''
document.addEventListener('DOMContentLoaded',async()=>{
const checks=[];const check=(name,ok)=>checks.push({name,ok:!!ok});
try{
check('홈만 표시',document.body.dataset.currentPage==='home'&&document.querySelector('#subscribe').hidden);
check('후기와 슬라이드 복제',document.querySelectorAll('.review-card').length===8&&document.querySelector('.review-group[aria-hidden=true]').hasAttribute('inert'));
check('후기 정지 버튼 없음과 이름 마스킹',!document.querySelector('#toggle-reviews')&&document.querySelector('.review-copy>small').textContent.includes('박*혁'));check('검증 전 신청 차단',document.querySelector('#submit-button').disabled);
navigateTo('menu');check('메뉴 화면 분리와 URL',new URLSearchParams(location.search).get('page')==='menu'&&document.querySelector('.hero').hidden&&!document.querySelector('#monthly-page').hidden);
calendarMonth=new Date(2026,10,1);renderCalendar();check('월수금에만 메뉴 표시',document.querySelectorAll('#calendar-body time').length===30&&document.querySelectorAll('.calendar-dish').length===26&&document.querySelectorAll('.rest-day .calendar-dish').length===0);
calendarMonth=new Date(2028,1,1);renderCalendar();check('윤년 29일',document.querySelectorAll('#calendar-body time').length===29);
document.querySelector('#next-month').click();check('다음 달',document.querySelector('#calendar-title').textContent==='2028년 3월');
document.querySelector('#previous-month').click();check('이전 달',document.querySelector('#calendar-title').textContent==='2028년 2월');
const meals=Array.from({length:28},(_,i)=>menuForDate('2026-11-'+String(i+1).padStart(2,'0')));check('2팩과 메뉴 다양성',meals.every(ids=>ids.length===2&&ids[0]!==ids[1])&&new Set(meals.map(ids=>ids.join(','))).size>3);
navigateTo('subscribe');check('구독 화면 분리',!document.querySelector('#subscribe').hidden&&document.querySelector('#monthly-page').hidden);
const calendarDates=()=>[...document.querySelectorAll('[data-start-day]')];
const dateWeekday=button=>new Date(button.dataset.startDay+'T12:00:00').getDay();
check('이용 시작 달력은 지난 날짜와 미선택 요일 차단',calendarDates().every(button=>button.disabled===(button.dataset.startDay<earliestStart||![1,3].includes(dateWeekday(button)))));
document.querySelector('#start-next').click();
const nextMonthDates=calendarDates();
const firstAvailable=nextMonthDates.find(button=>!button.disabled);
const blockedFriday=nextMonthDates.find(button=>dateWeekday(button)===5);
const blockedDays=nextMonthDates.filter(button=>[2,4].includes(dateWeekday(button)));
check('화요일과 목요일은 모두 비활성화',blockedDays.length>0&&blockedDays.every(button=>button.disabled));
const blockedTuesday=blockedDays.find(button=>dateWeekday(button)===2);
blockedTuesday.disabled=false;
blockedTuesday.click();
check('화요일 버튼을 강제로 활성화해도 시작일 유지',settings().start!==blockedTuesday.dataset.startDay);
blockedTuesday.disabled=true;
const previousStart=settings().start;
blockedFriday.click();
check('배송 요일에 포함되지 않은 금요일은 선택 불가',blockedFriday.disabled&&settings().start===previousStart);
firstAvailable.click();
check('달력에서 고른 날짜부터 배송',settings().start===firstAvailable.dataset.startDay&&schedule[0].date===firstAvailable.dataset.startDay&&document.querySelector('[data-start-day][aria-pressed="true"]').dataset.startDay===firstAvailable.dataset.startDay);
function selectDays(days){form.querySelectorAll('[name="weekday"]').forEach(x=>x.checked=days.includes(Number(x.value)));}
field('start').value='2026-11-02';field('frequency').value='3';field('weeks').value='4';form.querySelector('[name="frequency"]:checked').dispatchEvent(new Event('change',{bubbles:true}));
check('주 3회 선택 시 월수금 자동 확정',settings().weekdays.join(',')==='1,3,5'&&[...form.querySelectorAll('[name="weekday"]')].every(input=>input.disabled));
document.querySelector('#start-next').click();
check('주 3회 달력에서 월수금 활성화',calendarDates().every(button=>button.disabled===(button.dataset.startDay<earliestStart||![1,3,5].includes(dateWeekday(button)))));
check('12출고 24팩',schedule.length===12&&schedule.flatMap(r=>r.products).length===24);
function selectPacks(count){
 field('packsPerShipment').value=String(count);
 form.querySelector('[name="packsPerShipment"]:checked').dispatchEvent(new Event('change',{bubbles:true}));
}
const baseTotal=totalPrice(schedule);
const firstMenuTotal=schedule.reduce((sum,row)=>sum+PRODUCTS.find(p=>p.id===row.products[0]).price,0);
selectPacks(3);
check('3팩은 모든 배송일 첫째 메뉴 1팩 추가',totalPrice(schedule)===baseTotal+firstMenuTotal&&document.querySelector('.pack-highlight strong').textContent==='36팩'&&document.querySelector('.shipment-nutrition').textContent.startsWith('3팩'));
selectPacks(4);
check('4팩은 모든 배송일 두 메뉴 1팩씩 추가',totalPrice(schedule)===baseTotal*2&&document.querySelector('.pack-highlight strong').textContent==='48팩'&&document.querySelector('#total').textContent===money(baseTotal*2));
selectPacks(2);
check('캘린더와 동일 편성',schedule.every(r=>r.products.join(',')===menuForDate(r.date).join(',')));
field('frequency').value='2';selectDays([1]);rebuild();check('요일 개수 부족 차단',document.querySelector('#submit-button').disabled);
selectDays([1,3]);form.querySelectorAll('[name="allergy"]').forEach(x=>x.checked=true);rebuild();
check('알레르기 경고와 해당 메뉴',!document.querySelector('#allergy-warning').hidden&&document.querySelector('#allergy-warning').textContent.includes('알레르기 반응')&&document.querySelector('#allergy-warning li'));
check('알레르기 빨강 경고',document.querySelector('#allergy-warning').classList.contains('has-conflicts'));
function selectComplex(id){
 field('complex').value=id;
 field('complex').dispatchEvent(new Event('change',{bubbles:true}));
}
check('배송지는 아츠베르 1·2단지만 제공',Array.from(field('complex').options).map(option=>option.value).join(',')===',artverus-1,artverus-2'&&!form.elements.namedItem('address'));
selectComplex('other');
check('미등록 단지 저장 차단',!selectedComplex()&&document.querySelector('#submit-button').disabled);
selectComplex('artverus-1');
check('1단지 선택 시 예약 가능',selectedComplex().address.endsWith(' 42')&&!document.querySelector('#submit-button').disabled);
check('이전 예약의 단지 복원',savedComplex({deliveryVerification:{address:'대구 동구 화랑로108길 46'}})?.id==='artverus-2'&&!savedComplex({address:'대구광역시 동구 아양로 207'}));
check('샐러드12종 음료8종',PRODUCTS.filter(p=>p.category==='salad').length===12&&PRODUCTS.filter(p=>p.category==='juice').length===8);
const originalFirstMeals=schedule[0].products;
schedule[0].products=['bulgogi','sweetpotato'];
form.querySelectorAll('[name="allergy"]').forEach(input=>input.checked=input.value==='대두');
renderSchedule();
let warning=document.querySelector('.shipment-choice .shipment-allergy');
check('날짜별 경고에 해당 상품과 선택한 알레르기 성분 표시',warning?.querySelector('li')?.textContent.trim()==='불고기 현미 샐러드 · 대두'&&!warning.textContent.includes('고구마')&&!warning.textContent.includes('밀'));
schedule[0].products=['bulgogi','bulgogi'];
renderSchedule();
warning=document.querySelector('.shipment-choice .shipment-allergy');
check('같은 상품은 경고에 한 번 표시',warning?.querySelectorAll('li').length===1);
schedule[0].products=originalFirstMeals;
form.querySelectorAll('[name="allergy"]').forEach(input=>input.checked=true);
rebuild();
const checkedAllergens=[...form.querySelectorAll('[name="allergy"]:checked')];
checkedAllergens.forEach(input=>input.checked=false);
check('대체 샐러드 3종만 제공',replacementProducts().map(p=>p.id).sort().join(',')==='green,pumpkin,tofu');
document.querySelector('[data-meal-mode="0"][value="custom"]').checked=true;
document.querySelector('[data-meal-mode="0"][value="custom"]').dispatchEvent(new Event('change',{bubbles:true}));
check('두 대체 메뉴 선택창 모두 3종으로 제한',document.querySelectorAll('[data-meal-row="0"]').length===2&&[...document.querySelectorAll('[data-meal-row="0"]')].every(select=>[...select.options].map(option=>option.value).sort().join(',')==='green,pumpkin,tofu'));
document.querySelector('[data-meal-mode="0"][value="default"]').checked=true;
document.querySelector('[data-meal-mode="0"][value="default"]').dispatchEvent(new Event('change',{bubbles:true}));
checkedAllergens.forEach(input=>input.checked=true);rebuild();
const defaultFirst=[...schedule[0].products];
document.querySelector('[data-meal-mode="0"][value="custom"]').checked=true;document.querySelector('[data-meal-mode="0"][value="custom"]').dispatchEvent(new Event('change',{bubbles:true}));
check('대체 후보 알레르기 제외',replacementProducts().every(p=>!p.allergens.some(a=>settings().allergies.includes(a))));
document.querySelector('[data-copy-meal="0"]').click();check('같은 상품 2팩 선택',schedule[0].custom&&schedule[0].products[0]===schedule[0].products[1]);
const customFirst=[...schedule[0].products];rebuild();check('옵션 재계산에도 대체 선택 유지',schedule[0].products.join(',')===customFirst.join(','));
check('대체 가격과 요약 반영',document.querySelector('#total').textContent===money(totalPrice(schedule))&&document.querySelector('#summary-lines').textContent.includes('대체 메뉴 선택'));
document.querySelector('[data-meal-mode="0"][value="default"]').checked=true;document.querySelector('[data-meal-mode="0"][value="default"]').dispatchEvent(new Event('change',{bubbles:true}));
check('기본 식단 복원',!schedule[0].custom&&schedule[0].products.join(',')===defaultFirst.join(','));

document.querySelector('[data-meal-mode="0"][value="custom"]').checked=true;document.querySelector('[data-meal-mode="0"][value="custom"]').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('[data-copy-meal="0"]').click();const savedCustom=[...schedule[0].products];selectPacks(3);
field('customer').value='테스트';field('phone').value='010-1234-5678';field('consent').checked=true;
form.dispatchEvent(new Event('submit',{cancelable:true}));check('동·호수 필수',subscriptions.length===0);
field('building').value='101';field('unit').value='1203';field('deliveryNotes').value='문 오른쪽 <테스트>';
form.dispatchEvent(new Event('submit',{cancelable:true}));
check('경고 상태 저장과 화면 이동',subscriptions.length===1&&subscriptions[0].packsPerShipment===3&&JSON.parse(localStorage.getItem(STORAGE_KEY))[0].allergies.length===ALLERGENS.length&&document.body.dataset.currentPage==='history');
check('예약 주소와 요청사항 표시',document.querySelector('#subscriptions').textContent.includes('101동 1203호')&&document.querySelector('.delivery-notes-preview').textContent.includes('<테스트>'));
document.querySelector('[data-edit]').click();check('예약 정보 복원',field('complex').value==='artverus-1'&&field('packsPerShipment').value==='3'&&field('building').value==='101'&&field('unit').value==='1203'&&field('deliveryNotes').value==='문 오른쪽 <테스트>');check('대체 선택 저장과 복원',schedule[0].custom&&schedule[0].products.join(',')===savedCustom.join(','));field('weeks').value='3';selectDays([3,5]);rebuild();selectComplex('artverus-2');form.dispatchEvent(new Event('submit',{cancelable:true}));
check('2단지로 수정 저장',subscriptions.length===1&&subscriptions[0].weeks===3&&subscriptions[0].complexId==='artverus-2'&&subscriptions[0].address.endsWith(' 46')&&subscriptions[0].schedule.length===6&&document.querySelector('#subscriptions').textContent.includes('아츠베르 2단지'));
document.querySelector('[data-delete]').click();document.querySelector('#confirm-delete').click();check('삭제 저장',subscriptions.length===0&&JSON.parse(localStorage.getItem(STORAGE_KEY)).length===0);
selectDays([1,3]);field('category').value='side';form.querySelector('[name="category"]:checked').dispatchEvent(new Event('change',{bubbles:true}));
check('반찬 구독 메뉴와 합계',document.querySelector('#salad-pack-options').hidden&&settings().packsPerShipment===2&&schedule.length>0&&schedule.every(row=>row.products.every(id=>PRODUCTS.some(p=>p.id===id&&p.category==='side')))&&document.querySelector('#summary-lines').textContent.includes('반찬 2팩'));
field('customer').value='반찬 테스트';field('phone').value='01012345678';field('building').value='201';field('unit').value='1001';field('consent').checked=true;selectComplex('artverus-1');form.dispatchEvent(new Event('submit',{cancelable:true}));
check('반찬 예약 저장',subscriptions.length===1&&subscriptions[0].category==='side'&&subscriptions[0].unit==='1001');
document.querySelector('[data-edit]').click();check('반찬 구독 다시 열기',field('category').value==='side'&&schedule[0].products.every(id=>PRODUCTS.some(p=>p.id===id&&p.category==='side')));
navigateTo('menu');const menuType=document.querySelector('#calendar-category');menuType.value='side';menuType.dispatchEvent(new Event('change'));check('반찬 달력',document.querySelector('.calendar-dish').textContent.match(/잔멸치볶음|김자반|진미채 간장볶음/));
window.dispatchEvent(new PopStateEvent('popstate'));check('URL로 화면 복원',document.body.dataset.currentPage==='menu');check('JS 오류 없음',qaErrors.length===0);
}catch(e){checks.push({name:String(e),ok:false,stack:e.stack});}
document.body.innerHTML='<pre id="qa-result">'+JSON.stringify(checks)+'</pre>';
});'''
run((app/'index.html').read_text(encoding='utf-8'),probe)
for case in ['success','empty','failure','unknown']:
    payload={'foods':[{'fdcId':12345,'description':'Test salad','foodNutrients':[{'nutrientId':1008,'value':123,'unitName':'KCAL'},{'nutrientId':1005,'value':0,'unitName':'G'},{'nutrientId':1003,'value':4,'unitName':'G'},{'nutrientId':1093,'value':0.2,'unitName':'G'}]}]} if case=='success' else {'foods':[]}
    mock="window.qaRequest='';window.fetch=async(url)=>{qaRequest=url;return {ok:true,json:async()=>("+json.dumps(payload)+")}};"
    if case=='failure':mock="window.fetch=async()=>({ok:false,status:429});"
    source=(app/'detail.html').read_text(encoding='utf-8').replace('<script defer src="products.js">','<script>'+mock+'</script><script defer src="products.js">')
    probe="""document.addEventListener('DOMContentLoaded',()=>setTimeout(()=>{const checks=[];const check=(name,ok)=>checks.push({name,ok:!!ok});try{const kind='CASE';
if(kind==='success'){check('USDA URL과 DEMO_KEY',qaRequest.includes('api.nal.usda.gov/fdc/v1/foods/search?')&&qaRequest.includes('api_key=DEMO_KEY'));check('USDA JSON 표시',document.querySelectorAll('.api-card').length===1);check('0값과 단위 변환',document.querySelector('.api-card').textContent.includes('0 g')&&document.querySelector('.api-card').textContent.includes('200 mg'));check('누락값 미제공',document.querySelector('.api-card').textContent.includes('미제공'));}
if(kind==='empty')check('빈 결과',document.querySelector('#api-status').textContent.includes('검색 결과가 없습니다'));
if(kind==='failure')check('429 오류와 상세 유지',document.querySelector('#api-status').textContent.includes('요청 한도')&&document.querySelector('.detail-hero'));
if(kind==='unknown')check('잘못된 상품',document.querySelector('#product-detail').textContent.includes('상품을 찾을 수 없습니다'));
check('상세 JS 오류 없음',qaErrors.length===0);}catch(e){checks.push({name:String(e),ok:false});}document.body.innerHTML='<pre id="qa-result">'+JSON.stringify(checks)+'</pre>';},50));""".replace('CASE',case)
    run(source,probe,'?id='+('unknown' if case=='unknown' else 'green'))

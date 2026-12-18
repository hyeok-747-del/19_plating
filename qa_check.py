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
document.addEventListener('DOMContentLoaded',async()=>{
 const checks=[];
 const check=(name,ok)=>checks.push({name,ok:!!ok});
 const tab=category=>document.querySelector('[data-order-category="'+category+'"]').click();
 const menuLink=page=>document.querySelector('.site-nav a[href="index.html?page='+page+'"]');
 const menuView=page=>menuLink(page).click();
 const activeMenu=page=>document.querySelectorAll('.site-nav [aria-current="page"]').length===1&&
  menuLink(page).getAttribute('aria-current')==='page';
 const boardDay=date=>document.querySelector('[data-calendar-date="'+date+'"]');
 const portion=(date,id)=>document.querySelector('[data-portion="'+cartKey(date,id)+'"]');
 const cartGroup=category=>cartItems.querySelector('[data-cart-category="'+category+'"]');
 const time=value=>new RealDate(value);
 const days=category=>[...new Set(categoryItems(activeCart(),category).map(item=>item.date))].sort();
 const weekdays=dates=>dates.map(date=>new Date(date+'T00:00:00Z').getUTCDay());
 const choosePeriod=period=>planForm.querySelector('[name="period"][value="'+period+'"]').click();
 const weekBlock=week=>orderDays.querySelector('[data-trial-week="'+week+'"]');
 const chooseWeek=week=>weekBlock(week).querySelector('button').click();
 const select=(field,value)=>{
  const input=planForm.elements[field];
  input.value=String(value);
  input.dispatchEvent(new Event('change',{bubbles:true}));
 };
 const choose=(period,week,schedule='twice')=>{
  choosePeriod(period);
  if(period==='trial')chooseWeek(week);
  else if(orderCategory==='side'){
   select('frequency',schedule==='twice'?'twice':'once');
   if(schedule!=='twice')select('weekday',schedule);
  }
 };
 const fill=()=>{
  checkoutForm.elements.deliveryNotes.value='문 앞에 <놓아주세요>';
  checkoutForm.elements.consent.checked=true;
 };
 const loginPhone='010-2345-6789';
 const memberPassword='qa-pass8';
 const profileContact={customer:'가입 테스트 <고객>',phone:loginPhone,complex:'artverus-1',building:'110',unit:'1002'};
 // Chrome's virtual clock can end this DOM dump before Web Crypto finishes on its worker.
 passwordHash=async (password,salt)=>JSON.stringify([salt,password===memberPassword]);
 const submitMemberForm=(form,button)=>new Promise(resolve=>{
  const observer=new MutationObserver(()=>{
   if(button.disabled)return;
   observer.disconnect();
   resolve();
  });
  observer.observe(button,{attributes:true,attributeFilter:['disabled']});
  form.requestSubmit();
  if(!button.disabled){
   observer.disconnect();
   resolve();
  }
 });
 const submitAuth=(password=memberPassword)=>{
  authForm.elements.loginPhone.value=loginPhone;
  authForm.elements.password.value=password;
  return submitMemberForm(authForm,authButton);
 };
 const submitSignup=(password=memberPassword,consent=true,alimtalk=true)=>{
  fillDeliveryContact(profileForm,profileContact);
  profileForm.elements.password.value=password;
  profileForm.elements.consent.checked=consent;
  profileForm.elements.alimtalkConsent.checked=alimtalk;
  return submitMemberForm(profileForm,saveProfileButton);
 };
 const RealDate=Date;
 try{
  const homeCards=[...document.querySelectorAll('#home-side-products .product-card')];
  const homeParts=homeCards.map(card=>card.querySelector('.product-meta span').textContent);
  check('홈의 국·메인 요리·일반 반찬 사진을 두 가지씩 표시',document.body.dataset.currentPage==='home'&&
   homeParts.join('|')==='국|메인 요리|일반 반찬|국|메인 요리|일반 반찬'&&
   homeCards.every(card=>card.querySelector('img').getAttribute('src').startsWith('assets/home-')));
  navigateTo('subscribe');
  check('이전 구독 링크는 다음 달 예약 화면',document.body.dataset.currentPage==='order'&&!byId('order').hidden);
  let testTime='2031-12-31T23:59:59+09:00';
  window.Date=class extends RealDate{
   constructor(...args){super(...(args.length?args:[testTime]));}
   static now(){return RealDate.parse(testTime);}
  };
  refreshReservationPeriod();
  check('월말까지 식단은 조회할 수 있고 예약은 마감',
   byId('order-month-title').textContent==='2032년 1월'&&byId('order-reservation-window').textContent.includes('12월 28일')&&
   !byId('order-calendar-board').hidden&&byId('order-plan').hidden&&cartDock.hidden);
  testTime='2032-01-01T00:00:00+09:00';
  refreshReservationPeriod();
  menuView('menu');
  check('이번 달 식단은 관리자 달력과 같은 날짜를 조회',
   activeMenu('menu')&&byId('order-title').textContent==='이번 달 식단표'&&
   byId('order-month-title').textContent==='2032년 1월'&&boardDay('2032-01-05').querySelector('.calendar-item')&&
   !boardDay('2032-01-05').querySelector('button')&&byId('order-plan').hidden&&cartDock.hidden&&byId('order-reservation-window').hidden);
  menuView('order');
  check('1일 자정부터 다음 달 식단과 예약 플랜 공개',
   activeMenu('order')&&byId('order-title').textContent==='다음 달 식단표·예약'&&
   orderWindow().firstDay==='2032-02-01'&&orderWindow().lastDay==='2032-02-29'&&
   byId('order-reservation-window').textContent.includes('1월 28일')&&!byId('order-plan').hidden&&!cartDock.hidden);
  const cells=[...orderDays.querySelectorAll('[data-calendar-date]')];
  check('달력에 윤년 말일을 표시하고 플랜은 1일부터 28일까지 적용',
   cells.length===29&&cells[28].textContent.includes('배송 없음')&&
   menuForDate('2032-02-02','side').length===10&&menuForDate('2032-02-03','side').length===0&&
   boardDay('2032-02-02').dataset.ships==='true'&&boardDay('2032-02-03').dataset.ships==='false');
  check('반찬 8개 기본 식단 모두 10종, 3,420g, 52,900원',SIDE_MENU_CYCLE.every(ids=>{
   const items=ids.map(id=>shopProducts.get(id));
   return new Set(ids).size===10&&items.reduce((sum,item)=>sum+item.price,0)===52900&&items.reduce((sum,item)=>sum+item.weight,0)===3420&&
    ['soup','main','general','pantry'].map(kind=>items.filter(item=>item.sideKind===kind&&item.weight===SIDE_PORTION_WEIGHTS[kind]).length).join()==='2,2,4,2';
  })&&boardDay('2032-02-02').textContent.includes('10종 52,900원')&&!boardDay('2032-02-02').textContent.includes('800g'));
  check('달력과 함께 플랜을 미선택 상태로 표시',
   !orderDays.querySelector('button')&&planForm.elements.period.value===''&&byId('order-side-frequency').hidden&&
   !orderDays.querySelector('.order-day-preview,.order-day-selected')&&activeCart().length===0);
  choosePeriod('regular');
  check('반찬 4주 플랜은 횟수 선택을 기다림',
   !byId('order-side-frequency').hidden&&planForm.elements.frequency.value===''&&activeCart().length===0);
  select('frequency','twice');
  check('반찬 4주 혜택과 주2회 할인 금액을 표시하고 요일 선택은 숨김',
   byId('order-plan-offer').textContent==='정기배송 할인'&&!byId('order-side-frequency').hidden&&
   byId('order-side-weekday').hidden&&planSummary.querySelector('.order-price-saving').textContent.includes('20%'));

  check('반찬 4주 주2회 선택 시 월·목 8회 자동으로 담김',
   days('side').length===8&&weekdays(days('side')).join()===Array(4).fill('1,4').join()&&activeCart().length===80);
  const sideTwiceRegular=cartAmount(activeCart());
  const sideTwiceDiscount=Math.round(sideTwiceRegular*0.20);
  check('주 2회 정기배송 20% 할인 후 338,560원',sideTwiceRegular===423200&&sideTwiceRegular-sideTwiceDiscount===338560);
  check('장바구니에 반찬 플랜, 주당 배송 횟수와 할인 적용 금액을 먼저 표시',
   cartGroup('side').querySelector('h3 span').textContent==='반찬 4주 플랜 (주 2회)'&&
   cartGroup('side').querySelector('h3 strong').textContent===money(sideTwiceRegular-sideTwiceDiscount)&&
   !cartGroup('side').querySelector('details').open&&!byId('cart-discounts').open&&!byId('cart-portion-options').open);
  check('장바구니의 정상가와 할인액, 합계 일치',
   byId('cart-discount-details').textContent.includes(money(sideTwiceRegular))&&
   byId('cart-discount-details').textContent.includes(money(sideTwiceDiscount))&&
   byId('cart-total').textContent===money(sideTwiceRegular-sideTwiceDiscount));
  const first=days('side')[0];
  const mainId=menuForDate(first,'side').find(id=>shopProducts.get(id).sideKind==='main');
  cartGroup('side').querySelector('summary').click();
  portion(first,mainId).click();
  check('메뉴를 펼쳐 개별 1.5배를 골라도 상세가 열린 상태로 유지',
   cartGroup('side').querySelector('details').open&&portion(first,mainId).getAttribute('aria-pressed')==='true');
  select('frequency','once');
  check('주 1회는 요일 선택을 기다림',planForm.elements.weekday.value===''&&days('side').length===8);
  select('weekday','monday');
  check('주1회에서만 월요일과 목요일 선택 및 10% 할인 표시',
   !byId('order-side-weekday').hidden&&[...planForm.elements.weekday.options].map(option=>option.value).join()===',monday,thursday'&&
   planSummary.querySelector('.order-price-saving').textContent.includes('10%'));
  check('주1회 월요일을 고르면 4회로 바뀌고 기존에 담은 양은 유지',
   days('side').length===4&&weekdays(days('side')).every(day=>day===1)&&
   activeCart().find(item=>item.date===first&&item.id===mainId).portion===1.5);
  choose('regular',1,'thursday');
  check('주1회는 목요일 4회, 할인 후 190,440원',days('side').length===4&&weekdays(days('side')).every(day=>day===4)&&
   cartAmount(activeCart())===211600&&byId('cart-total').textContent==='190,440원');
  choosePeriod('trial');
  check('체험 달력은 1일부터 28일까지 네 주로 묶고 선택을 기다림',
   orderDays.querySelectorAll('[data-trial-week]').length===4&&!orderDays.querySelector('[aria-pressed="true"]')&&
   weekBlock(1).contains(boardDay('2032-02-01'))&&weekBlock(1).contains(boardDay('2032-02-07'))&&
   byId('order-weekdays').firstElementChild.textContent==='일'&&days('side').length===4);
  boardDay('2032-02-15').click();
  check('달력에서 날짜를 누르면 주 전체에 테두리가 생기고 반찬 월·목 배송이 담김',
   days('side').join()==='2032-02-16,2032-02-19'&&weekBlock(3).classList.contains('order-trial-week-selected')&&
   getComputedStyle(weekBlock(3)).outlineStyle==='solid'&&weekBlock(3).querySelector('button').getAttribute('aria-pressed')==='true'&&
   byId('order-side-frequency').hidden&&byId('order-side-weekday').hidden&&
   byId('order-plan-cadence').textContent.includes('월·목')&&!planSummary.querySelector('.order-price-saving'));
  weekBlock(2).querySelector('button').focus();
  chooseWeek(2);
  check('다른 주차를 누르면 선택한 주의 테두리와 배송일만 표시',
   days('side').join()==='2032-02-09,2032-02-12'&&weekBlock(2).classList.contains('order-trial-week-selected')&&
   !weekBlock(3).classList.contains('order-trial-week-selected')&&document.activeElement===weekBlock(2).querySelector('button'));
  chooseWeek(3);

  tab('salad');
  check('샐러드 플랜도 처음에는 선택되지 않음',planForm.elements.period.value===''&&days('salad').length===0);
  choosePeriod('regular');
  check('샐러드 4주 플랜은 월·수·금 12회이며 15% 할인',
   byId('order-side-frequency').hidden&&byId('order-side-weekday').hidden&&byId('order-plan-offer').textContent==='정기배송 할인'&&
   byId('order-plan-cadence').textContent.includes('월·수·금')&&planSummary.textContent.includes('샐러드 배송 12회')&&
   planSummary.querySelector('.order-price-saving').textContent.includes('15%'));
  check('샐러드 4주 배송이 반찬 체험 플랜과 함께 담김',
   days('salad').length===12&&weekdays(days('salad')).join()===Array(4).fill('1,3,5').join()&&days('side').length===2);
  choose('trial',4);
  check('샐러드 4주차 체험은 월·수·금 3회이며 같은 플랜은 중복 방지',
   days('salad').join()==='2032-02-23,2032-02-25,2032-02-27'&&categoryItems(activeCart(),'salad').length===6&&
   weekBlock(4).classList.contains('order-trial-week-selected')&&!planSummary.querySelector('.order-price-saving'));
  check('샐러드 체험 요약에 선택한 주차, 주 3회와 정가 표시',
   cartGroup('salad').querySelector('h3 span').textContent==='샐러드 1주 플랜 (주 3회)'&&
   cartGroup('salad').querySelector('summary').textContent.includes('4주차 · 월·수·금')&&
   cartGroup('salad').querySelector('h3 strong').textContent===money(cartAmount(categoryItems(activeCart(),'salad')))&&
   byId('mobile-cart-count').textContent==='플랜 2개'&&!cartGroup('salad').querySelector('details').open);
  const removeSalad=cartGroup('salad').querySelector('.cart-plan-header [data-remove-plan="salad"]');
  check('플랜 금액 옆에 이름이 있는 X 버튼 표시',removeSalad?.textContent==='×'&&
   removeSalad.previousElementSibling.querySelector('strong')&&removeSalad.getAttribute('aria-label').includes('샐러드'));
  removeSalad.click();
  check('플랜을 빼면 해당 종류 선택이 초기화',days('salad').length===0&&days('side').length===2&&planForm.elements.period.value==='');
  choose('trial',4);
  menuView('menu');
  byId('open-mobile-cart').click();
  check('이번 달 화면에서는 주문을 열 수 없고 장바구니는 유지',cartDock.hidden&&!mobileCart.open&&loadShop().cart.length===26);
  menuView('order');
  tab('side');
  check('돌아오면 반찬 플랜과 샐러드 플랜을 그대로 확인',activeCart().length===26&&
   planForm.elements.period.value==='trial'&&weekBlock(3).classList.contains('order-trial-week-selected')&&!cartDock.hidden);

  const sideDate=days('side')[0];
  const sideId=menuForDate(sideDate,'side')[0];
  updateCart(activeCart().filter(item=>item.date!==sideDate||item.id!==sideId),'');
  check('배송 세트에서 메뉴가 빠지면 예약 불가',byId('open-checkout').disabled);
  chooseWeek(3);
  check('같은 플랜을 다시 담으면 빠진 메뉴 복구',activeCart().length===26&&!byId('open-checkout').disabled);
  const basic=cartAmount(activeCart());
  const large=activeCart().reduce((sum,item)=>sum+Math.round(shopProducts.get(item.id).price*1.3),0);
  byId('cart-portion-options').querySelector('summary').click();
  byId('cart-all-portion').click();
  check('전체 1.5배 양은 유지하고 가격은 각 메뉴 기본가에서 30% 추가',
   activeCart().every(item=>item.portion===1.5)&&cartAmount(activeCart())===large&&
   byId('cart-total').textContent===money(large)&&byId('cart-portion-note').textContent.includes('30% 추가')&&
   loadShop().cart.every(item=>item.portion===1.5)&&byId('cart-portion-options').open);
  byId('cart-all-portion').click();

  const matchedSide=activeCart().find(item=>item.date===sideDate&&shopProducts.get(item.id).allergens.length);
  const matched=shopProducts.get(matchedSide.id).allergens[0];
  const box=[...document.querySelectorAll('#order-allergen-options input')].find(input=>input.value===matched);
  box.checked=true;box.dispatchEvent(new Event('change',{bubbles:true}));
  check('알레르기 성분이 달력과 장바구니에 표시',boardDay(sideDate).textContent.includes('⚠')&&cartItems.textContent.includes(matched+' 포함'));
  byId('open-mobile-cart').click();
  check('모바일에서 같은 장바구니 열림',mobileCart.open&&mobileCart.contains(cartPanel));
  byId('open-checkout').click();
  check('로그인 전 배송 정보 접근을 막고 장바구니를 유지',activeMenu('mypage')&&!authForm.hidden&&
   !mobileCart.open&&!checkout.open&&checkoutForm.inert&&profileForm.hidden&&activeCart().length===26);
  await submitAuth();
  check('가입 전 로그인은 계정을 생성하지 않음',!loadMemberData().account&&!isMemberSignedIn()&&!authForm.hidden);
  byId('open-member-signup').click();
  check('로그인 아래 간편 가입을 누르면 별도 회원가입 화면 표시',authForm.hidden&&!profileForm.hidden&&
   byId('profile-title').textContent==='간편 가입'&&!byId('member-phone-verification').hidden);
  profileForm.elements.phone.value=loginPhone;
  byId('verify-member-phone').click();
  check('통신사 인증 연동 전에는 미인증으로 표시',byId('member-phone-status').textContent.includes('미인증'));
  byId('back-member-login').click();
  check('가입 화면에서 로그인으로 돌아감',!authForm.hidden&&profileForm.hidden);
  byId('open-member-signup').click();
  await submitSignup(memberPassword,false);
  check('동의 없이 가입할 수 없음',!loadMemberData().account&&!isMemberSignedIn());
  await submitSignup('qa-pass');
  check('7자 비밀번호로는 가입할 수 없음',profileForm.elements.password.minLength===8&&
   !loadMemberData().account&&!isMemberSignedIn());
  await submitSignup();
  check('8자 비밀번호와 필수 배송 정보로 가입하면 기존 장바구니의 배송 정보 입력으로 복귀',isMemberSignedIn()&&
   loadMemberProfile().unit===profileContact.unit&&loadMemberData().alimtalkConsent&&loadMemberData().account.phoneVerified===false&&
   activeMenu('order')&&checkout.open&&!checkoutForm.inert&&checkoutContact.phone===loginPhone);
  check('기본배송지는 주소 입력칸 없이 확인만 표시',byId('checkout-address-choice').hidden&&
   byId('checkout-address-label').textContent==='기본배송지'&&byId('checkout-address-text').textContent.includes('110동 1002호')&&
   DELIVERY_CONTACT_FIELDS.every(name=>!checkoutForm.elements[name]));
  byId('add-checkout-address').click();
  addressForm.elements.label.value='엄마 집';
  addressForm.elements.complex.value='artverus-2';
  addressForm.elements.building.value='205';
  addressForm.elements.unit.value='1203';
  const addressAdded=new Promise(resolve=>addressDialog.addEventListener('close',resolve,{once:true}));
  addressForm.requestSubmit();
  await addressAdded;
  const additionalId=loadMemberData().addresses[0].id;
  check('주문 중 추가배송지 등록 후 선택하고 기본배송지는 유지',checkout.open&&
   checkoutAddressId===additionalId&&checkoutContact.unit==='1203'&&loadMemberProfile().unit==='1002'&&
   !byId('checkout-address-choice').hidden&&checkoutAddressSelect.options.length===2);
  checkoutAddressSelect.value='default';
  checkoutAddressSelect.dispatchEvent(new Event('change'));
  check('기본배송지로 전환 가능',checkoutContact.unit==='1002'&&byId('checkout-address-label').textContent==='기본배송지');
  checkoutAddressSelect.value=additionalId;
  checkoutAddressSelect.dispatchEvent(new Event('change'));
  check('두 플랜을 한 번에 예약',checkout.open&&!mobileCart.open&&byId('checkout-discount-details').textContent.includes(money(basic)));
  fill();
  checkoutForm.requestSubmit();
  const saved=shopState.orders[0];
  check('예약 반찬에 관리자 준비용 중량을 저장',saved.items.filter(item=>item.category==='side').every(item=>item.weight===shopProducts.get(item.id).weight)&&
   !byId('subscriptions').textContent.includes('800g'));
  check('예약은 플랜과 배송 목록을 함께 저장',shopState.orders.length===1&&saved.plans.length===2&&saved.items.length===26&&
   saved.total===basic&&saved.alimtalkConsent===true&&saved.unit==='1203'&&saved.complex==='artverus-2'&&
   saved.deliveryAddressId===additionalId&&saved.phone===loginPhone&&shopState.cart.length===0&&document.body.dataset.currentPage==='history'&&byId('subscriptions').textContent.includes('1주 체험'));
  const oldRecord={id:'old-sample',customer:'이전 주문',phone:'010-1111-2222',start:sideDate,category:'side',packsPerShipment:2,address:'이전 주소',schedule:[{date:sideDate,products:[sideId]}],total:10000};
  localStorage.setItem(LEGACY_STORAGE_KEY,JSON.stringify([oldRecord]));
  legacyOrders=loadLegacyOrders();
  renderHistory();
  check('이전 예약도 조회할 수 있음',byId('subscriptions').textContent.includes('이전 정기구독 내역')&&byId('subscriptions').textContent.includes('10,000원'));
  document.querySelector('[data-delete-legacy]').click();
  byId('confirm-delete').click();
  check('이전 내역 삭제가 새 플랜 예약에 영향 없음',legacyOrders.length===0&&shopState.orders.length===1);

  navigateTo('order');
  tab('side');
  choose('trial',1,'monday');
  navigateTo('history');
  document.querySelector('[data-edit-order]').click();
  check('기존 예약 수정 중 개인 장바구니 분리',editSession.id===saved.id&&activeCart().length===26&&shopState.cart.length===20);
  byId('cancel-order-edit').click();
  check('수정 취소가 예약과 개인 장바구니를 보존',!editSession&&shopState.orders[0].id===saved.id&&shopState.cart.length===20);
  navigateTo('order');
  testTime='2032-01-28T23:59:59+09:00';
  byId('open-checkout').click();
  check('28일 자정 직전까지 예약 접수 가능',orderWindow().isOpen&&checkout.open);
  fill();
  testTime='2032-01-29T00:00:00+09:00';
  checkoutForm.requestSubmit();
  check('29일 자정부터 열린 예약 신청서도 저장 차단',shopState.orders.length===1&&byId('checkout-error').textContent.includes('마감'));
  refreshReservationPeriod();
  check('마감 후 식단은 조회할 수 있고 예약은 마감으로 표시',!checkout.open&&
   !byId('order-calendar-board').hidden&&byId('order-plan').hidden&&cartDock.hidden&&
   byId('order-reservation-window').textContent.includes('마감'));
  testTime='2032-02-01T00:00:00+09:00';
  refreshReservationPeriod();
  check('새 달 1일에 예약을 다시 열고 접수가 끝난 장바구니만 정리',orderWindow().isOpen&&
   !checkout.open&&loadShop().cart.length===0&&loadShop().orders[0].id===saved.id);

  const customDate='2032-03-01';
  const customId='qa-menu';
  updateMenuPlan(plan=>{
   plan.items.push({id:customId,category:'side',name:'제철 반찬 <샘플>',price:6300});
   plan.months['2032-03']={[customDate]:{side:[customId]},'2032-03-04':{side:[customId]}};
  });
  tab('side');
  choose('regular',1,'monday');
  check('관리자 편성 메뉴가 표시되고 미편성 회차가 있는 플랜은 차단',
   boardDay(customDate).textContent.includes('제철 반찬 <샘플>')&&boardDay(customDate).textContent.includes('6,300원')&&
   planSummary.textContent.includes('3회 식단이 준비 중')&&activeCart().length===0&&byId('open-checkout').disabled);
  choosePeriod('trial');
  boardDay('2032-03-08').click();
  check('식단이 준비 중인 주차와 월말 날짜는 선택할 수 없음',
   weekBlock(2).querySelector('button').disabled&&!boardDay('2032-03-29').closest('[data-trial-week]')&&activeCart().length===0);
  choose('trial',1,'monday');
  byId('open-checkout').click();
  fill();
  updateMenuPlan(plan=>{plan.items.find(item=>item.id===customId).price=7100;});
  check('가격이 바뀌면 배송 정보 창을 닫고 새 금액 표시',!checkout.open&&cartAmount(activeCart())===14200);
  byId('open-checkout').click();
  fill();
  checkoutForm.requestSubmit();
  const customOrder=shopState.orders[0];
  check('직접 편성한 메뉴로 체험 플랜 예약',customOrder.items[0].id===customId&&customOrder.total===14200&&customOrder.plans[0].period==='trial');
  updateMenuPlan(plan=>Object.assign(plan.items.find(item=>item.id===customId),{name:'새 반찬 이름',price:7600}));
  document.querySelector('[data-edit-order="'+customOrder.id+'"]').click();
  byId('open-checkout').click();
  fill();
  checkoutForm.requestSubmit();
  check('기존 예약에 담긴 이름과 가격 보존',shopState.orders[0].id===customOrder.id&&
   shopState.orders[0].total===14200&&shopState.orders[0].items[0].name==='제철 반찬 <샘플>');

  const oldTrialItems=customOrder.items.filter(item=>item.date===customDate);
  const oldTrial={...customOrder,items:oldTrialItems,plans:[{...customOrder.plans[0],schedule:'monday',dates:[customDate]}]};
  check('이전의 1회 체험 예약은 수정 가능하고 새 1회 체험은 접수 불가',
   canEditOrder(oldTrial.items,orderWindow(),savedPlansForEdit(oldTrial,orderWindow()))&&
   !canEditOrder(oldTrial.items,orderWindow(),[]));

  testTime='2032-03-01T00:00:00+09:00';
  refreshReservationPeriod();
  navigateTo('order');
  tab('side');
  choose('regular',1,'monday');
  tab('salad');
  choose('regular',1);
  const oddPriceItem=categoryItems(activeCart(),'salad')[0];
  const product=shopProducts.get(oddPriceItem.id);
  updateMenuPlan(plan=>plan.items.push({id:product.id,category:'salad',name:product.name,price:product.price+1}));
  portion(oddPriceItem.date,oddPriceItem.id).click();
  const regular=cartAmount(activeCart());
  const savings=Math.round(cartAmount(categoryItems(activeCart(),'side'))*0.10)+
   Math.round(cartAmount(categoryItems(activeCart(),'salad'))*0.15);
  const final=regular-savings;
  byId('open-checkout').click();
  check('두 가지 할인율과 1.5배 적용 후 배송 정보 화면 금액 일치',
   byId('mobile-cart-total').textContent===money(final)&&byId('cart-total').textContent===money(final)&&
   [regular,savings,final].every(amount=>byId('checkout-discount-details').textContent.includes(money(amount))));
  fill();
  checkoutForm.requestSubmit();
  const discounted=shopState.orders[0];
  check('예약 금액과 합산한 배송 품목 금액이 원 단위까지 일치',
   discounted.regularTotal===regular&&discounted.discount===savings&&discounted.total===final&&
   discounted.items.reduce((sum,item)=>sum+item.price,0)===final&&discounted.plans.map(plan=>plan.discountRate).join()==='10,15'&&
   [regular,savings,final].every(amount=>byId('subscriptions').textContent.includes(money(amount))));
  const largeItem=discounted.items.find(item=>item.portion===1.5);
  check('개별 1.5배의 30% 추가 가격과 조리량을 예약에 저장',
   largeItem.unitPrice===product.price+1&&largeItem.regularPrice===Math.round(largeItem.unitPrice*1.3));
  const preDiscountOrder={...discounted,plans:discounted.plans.map(({discountRate,...plan})=>plan)};
  const storedPlans=savedPlansForEdit(preDiscountOrder,orderWindow());
  check('할인 정책 이전 예약의 기존 금액은 유지',storedPlans.length===2&&storedPlans.every(plan=>plan.discountRate===0));

  menuView('mypage');
  check('가입 후 기본 배송 정보와 알림톡 동의 표시',
   loadMemberProfile().customer===profileContact.customer&&profileForm.hidden&&
   byId('profile-name').textContent===profileContact.customer&&byId('profile-address').textContent.includes('110동 1002호')&&
   byId('profile-alimtalk').textContent==='동의함'&&byId('profile-phone-state').textContent.includes('미인증'));
  check('마이페이지에 추가배송지가 저장됨',byId('profile-address-list').textContent.includes('엄마 집')&&
   byId('profile-address-list').textContent.includes('205동 1203호'));

  byId('sign-out').click();
  check('로그아웃하면 내 정보 입력과 자동 채우기가 잠김',!isMemberSignedIn()&&profileForm.hidden&&
   byId('profile-summary').hidden&&loadMemberProfile()===null&&checkoutForm.inert);
  document.querySelector('.mypage-nav a[href="index.html?page=history"]').click();
  check('마이페이지에서 기존 예약의 상세 내역도 확인',
   menuLink('mypage').getAttribute('aria-current')==='page'&&!byId('history').hidden&&
   byId('subscriptions').textContent.includes(money(discounted.total)));
  document.querySelector('[data-edit-order="'+discounted.id+'"]').click();
  check('로그아웃 상태의 예약 수정도 로그인으로 이동',activeMenu('mypage')&&!authForm.hidden&&!editSession&&!checkout.open);
  await submitAuth('wrong-password-for-qa');
  check('비밀번호가 틀리면 로그인과 배송 정보 입력을 막음',!isMemberSignedIn()&&activeMenu('mypage')&&
   profileError.textContent.includes('맞지 않아요')&&checkoutForm.inert);
  await submitAuth();
  byId('open-checkout').click();
  check('예약을 수정할 때는 해당 예약의 배송 정보 사용',checkout.open&&sameDeliveryContact(checkoutContact,discounted));
  byId('close-checkout').click();
  byId('cancel-order-edit').click();

  menuView('order');
  tab('side');
  choose('trial',1);
  byId('open-checkout').click();
  check('새 예약에 가입 정보 자동 입력',checkout.open&&
   DELIVERY_CONTACT_FIELDS.every(name=>checkoutContact[name]===profileContact[name]));
  byId('close-checkout').click();
  menuView('mypage');
  byId('edit-profile').click();
  profileForm.elements.unit.value='1502';
  byId('cancel-profile-edit').click();
  check('내 정보 수정 취소는 저장한 주소 보존',loadMemberProfile().unit==='1002'&&profileForm.hidden);
  byId('edit-profile').click();
  profileForm.elements.unit.value='1502';
  profileForm.requestSubmit();
  menuView('order');
  byId('open-checkout').click();
  check('저장한 새 주소로 자동 입력 갱신',loadMemberProfile().unit==='1502'&&checkoutContact.unit==='1502'&&loadMemberData().addresses.length===1&&
   loadShop().orders.find(order=>order.id===discounted.id).unit===discounted.unit);
  const orderCount=shopState.orders.length;
  sessionStorage.removeItem(MEMBER_SESSION_KEY);
  checkoutForm.elements.consent.checked=true;
  checkoutForm.requestSubmit();
  check('배송 정보 입력 중 로그인 상태가 끝나면 저장 차단',!checkout.open&&checkoutForm.inert&&
   shopState.orders.length===orderCount&&byId('cart-error').textContent.includes('로그인'));
  byId('open-checkout').click();
  await submitAuth();
  checkoutForm.elements.consent.checked=true;
  checkoutForm.requestSubmit();
  check('새 예약에 수정한 배송 정보 저장',loadShop().orders[0].unit==='1502'&&
   loadShop().orders[0].customer===profileContact.customer&&loadShop().orders[0].alimtalkConsent===true&&!byId('history').hidden);

  menuView('mypage');
  byId('profile-address-list').querySelector('[data-remove-address]').click();
  check('추가배송지 삭제 후에도 이미 예약한 배송 주소는 유지',!loadMemberData().addresses.length&&
   loadShop().orders.find(order=>order.id===saved.id).unit==='1203');
  menuView('mypage');
  byId('remove-profile').click();
  const profileRemoved=new Promise(resolve=>profileDeleteDialog.addEventListener('close',resolve,{once:true}));
  profileDeleteDialog.querySelector('[value="delete"]').click();
  await profileRemoved;
  check('가입 정보를 지운 후에도 브라우저의 예약 내역 열람 가능',
   !loadMemberData().account&&loadMemberProfile()===null&&profileForm.hidden&&!authForm.hidden&&
   loadShop().orders.some(order=>order.id===discounted.id));
  localStorage.setItem(MEMBER_PROFILE_KEY,JSON.stringify(profileContact));
  renderMemberProfile();
  check('기존 가입 정보의 배송 주소도 로그인 전에는 숨김',profileForm.hidden&&byId('profile-summary').hidden);
  byId('open-member-signup').click();
  await submitSignup(memberPassword,true,false);
  check('기존 가입은 비밀번호를 설정하면 저장된 배송 정보 유지, 알림톡 미동의로 가입 가능',isMemberSignedIn()&&
   loadMemberProfile().unit===profileContact.unit&&!loadMemberData().alimtalkConsent);

  const feb=orderWindow(time('2028-01-01T00:00:00+09:00'));
  const febPlan=planDates(feb,'side',{period:'regular',week:1,schedule:'twice'});
  check('월 중간 요일에 시작하는 달도 첫 28일에 정확히 8회',
   febPlan.length===8&&febPlan[0]==='2028-02-03'&&febPlan.at(-1)==='2028-02-28');
  const december=orderWindow(time('2026-12-31T23:59:59+09:00'));
  const january=orderWindow(time('2027-01-01T00:00:00+09:00'));
  check('서울 기준 연말과 연초 접수 경계',!december.isOpen&&december.firstDay==='2027-01-01'&&
   december.lastDay==='2027-01-31'&&january.isOpen&&january.opensOn==='2027-01-01'&&january.firstDay==='2027-02-01');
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
for case in ['success','empty','failure','unknown','custom','featured','side-weight-private']:
    payload={'foods':[{'fdcId':12345,'description':'Test salad','foodNutrients':[{'nutrientId':1008,'value':123,'unitName':'KCAL'},{'nutrientId':1005,'value':0,'unitName':'G'},{'nutrientId':1003,'value':4,'unitName':'G'},{'nutrientId':1093,'value':0.2,'unitName':'G'}]}]} if case=='success' else {'foods':[]}
    mock="window.qaRequest='';window.fetch=async(url)=>{qaRequest=url;return {ok:true,json:async()=>("+json.dumps(payload)+")}};"
    if case=='failure':mock="window.fetch=async()=>({ok:false,status:429});"
    if case=='custom':mock+="localStorage.setItem('plating.menu-plan.v1',JSON.stringify({items:[{id:'qa-menu',name:'새 반찬 <샘플>',price:7100,category:'side'}],months:{}}));"
    source=(app/'detail.html').read_text(encoding='utf-8').replace('</head>','<script>'+mock+'</script></head>')
    probe="""document.addEventListener('DOMContentLoaded',()=>setTimeout(()=>{const checks=[];const check=(name,ok)=>checks.push({name,ok:!!ok});try{const kind='CASE';
if(kind==='success'){check('USDA URL과 DEMO_KEY',qaRequest.includes('api.nal.usda.gov/fdc/v1/foods/search?')&&qaRequest.includes('api_key=DEMO_KEY'));check('USDA JSON 표시',document.querySelectorAll('.api-card').length===1);check('0값과 단위 변환',document.querySelector('.api-card').textContent.includes('0 g')&&document.querySelector('.api-card').textContent.includes('200 mg'));check('누락값 미제공',document.querySelector('.api-card').textContent.includes('미제공'));}
if(kind==='empty')check('빈 결과',document.querySelector('#api-status').textContent.includes('검색 결과가 없습니다'));
if(kind==='failure')check('429 오류와 상세 유지',document.querySelector('#api-status').textContent.includes('요청 한도')&&document.querySelector('.detail-hero'));
if(kind==='unknown')check('잘못된 상품',document.querySelector('#product-detail').textContent.includes('상품을 찾을 수 없습니다'));
if(kind==='custom')check('직접 추가한 상품은 저장한 정보로 상세 표시',document.querySelector('#product-detail').textContent.includes('새 반찬 <샘플>')&&document.querySelector('.detail-price').textContent==='7,100원'&&document.querySelector('.api-section').hidden);
if(kind==='featured')check('홈에서 소개한 국 사진은 상품 상세에도 표시',document.querySelector('.detail-photo').getAttribute('src')==='assets/home-beef-seaweed-soup.jpg'&&document.querySelector('.detail-hero h1').textContent==='소고기 미역국'&&document.querySelector('.api-section').hidden);
if(kind==='side-weight-private')check('고객용 반찬 상품 상세는 가격만 표시하고 중량·영양정보는 숨김',document.querySelector('.detail-price').textContent==='2,800원'&&!document.querySelector('#product-detail').textContent.includes('150g')&&document.querySelector('.api-section').hidden);
check('상세 JS 오류 없음',qaErrors.length===0);}catch(e){checks.push({name:String(e),ok:false});}document.body.innerHTML='<pre id="qa-result">'+JSON.stringify(checks)+'</pre>';},50));""".replace('CASE',case)
    run(source,probe,'?id='+({'unknown':'unknown','custom':'qa-menu','featured':'beef-seaweed-soup','side-weight-private':'seaweed-flakes'}.get(case,'green')))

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
   id:'sample',customer:'테스트 <고객>',phone:'010-1234-5678',complex:'artverus-1',building:'101',unit:'1203',alimtalkConsent:true,
   items:[
    {date:'2026-12-17',category:'salad',name:'그린 샐러드',price:8900,portion:1},
    {date:'2026-12-18',category:'side',name:'김자반',price:4350,portion:1.5,weight:150}
   ]
  }]};
  localStorage.setItem('plating.orders.v1',JSON.stringify(sample));
  filter.elements.date.value='';
  renderAdmin();
  check('예약의 두 배송일과 정보 표시',results.querySelectorAll('.admin-day').length===2&&results.textContent.includes('테스트 <고객>')&&results.textContent.includes('101동 1203호')&&results.textContent.includes('1.5배'));
  check('관리자 배송 목록에서 예약 당시 알림톡 수신 동의 확인',results.querySelectorAll('.admin-card')[0].textContent.includes('예약 시 알림톡 수신 동의'));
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
   [...menuCells('김자반')].slice(1,4).map(cell=>cell.textContent).join('|')==='4팩|1팩|5팩'&&
   menuCells('김자반')[4].firstChild.textContent==='5.5'&&menuCells('김자반')[4].textContent.includes('225g (확인분)'));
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
   dates.length===8&&dates.every(date=>isDeliveryDate(date,'side')));
  check('관리자 반찬 메뉴 목록에는 메뉴별 가격과 중량을 표시',planPanel.querySelector('[data-menu-id="beef-seaweed-soup"]').textContent.includes('7,900원 · 800g'));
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

  // 매출은 현재 상품가가 아니라 저장한 예약 금액으로 집계합니다.
  localStorage.setItem(orderKey,JSON.stringify({orders:[],cart:[]}));
  localStorage.setItem(legacyKey,'[]');
  document.getElementById('admin-sales-tab').click();
  const salesTotal=()=>salesMetrics.querySelector('[data-sales-total]').textContent;
  const complexTotal=id=>salesMaps.querySelector(`[data-sales-map="${id}"] [data-map-complex-total]`).textContent;
  const categoryTotal=category=>salesMetrics.querySelector(`[data-sales-category="${category}"]`).textContent;
  const pin=(id,building)=>salesMaps.querySelector(`[data-sales-map="${id}"] [data-sales-building="${building}"]`);
  check('매출 현황 탭과 빈 예약 상태 표시',!salesPanel.hidden&&planPanel.hidden&&salesTotal()==='0원'&&
   salesStatus.textContent.includes('예약이 없습니다')&&!salesMaps.closest('section').hidden);
  check('매출 현황 진입 시 두 단지 약도 바로 표시',
   salesMaps.querySelectorAll('[data-sales-map="artverus-1"] [data-sales-building]').length===12&&
   salesMaps.querySelectorAll('[data-sales-map="artverus-2"] [data-sales-building]').length===9&&
   pin('artverus-1','101').textContent.includes('0원')&&pin('artverus-2','209').textContent.includes('0원'));
  const zoom=salesMaps.querySelector('[data-sales-map="artverus-1"] [data-sales-zoom]');
  zoom.click();
  check('약도 확대 및 전체 보기 전환',zoom.getAttribute('aria-pressed')==='true'&&
   document.getElementById('sales-map-artverus-1').classList.contains('is-enlarged'));
  zoom.click();
  const salesFixture={cart:[{id:'chicken'}],orders:[
   {id:'sales-a',createdAt:'2032-01-14T15:00:00Z',complex:'artverus-1',building:'103',unit:'1203',customer:'매출 비공개 고객',total:26500,
    items:[{date:'2032-02-04',id:'chicken',category:'salad',regularPrice:7700,price:6500},{date:'2032-02-04',category:'side',price:20000}]},
   {id:'sales-b',createdAt:'2032-01-31T15:00:00Z',complex:'artverus-2',building:'206',total:12500,
    items:[{date:'2032-03-01',category:'salad',price:8000},{date:'2032-03-01',category:'side',price:4500}]},
   {id:'sales-c',createdAt:'2032-01-20T00:00:00Z',complex:'artverus-1',building:'0103',total:7000,items:[{date:'2032-02-04',category:'salad',price:7000}]},
   {id:'sales-unmapped',createdAt:'2032-01-20T00:00:00Z',complex:'artverus-2',building:'299',total:3000,items:[{date:'2032-02-04',category:'side',price:3000}]},
   {id:'sales-unlocated',createdAt:'2032-01-20T00:00:00Z',total:4000,items:[{date:'2032-02-04',category:'side',price:4000}]},
   {id:'sales-missing',complex:'artverus-1',building:'105',items:[{date:'2032-02-04',category:'salad'}]}
  ]};
  localStorage.setItem(orderKey,JSON.stringify(salesFixture));
  localStorage.setItem(legacyKey,JSON.stringify([
   {id:'sales-legacy',createdAt:'2032-01-22T00:00:00Z',category:'salad',total:8900,address:'대구 동구 화랑로108길 42',addressDetail:'103동 1203호',schedule:[{date:'2032-02-04',products:['green']}]},
   {id:'sales-legacy-mix',createdAt:'2032-01-22T00:00:00Z',complexId:'artverus-2',building:'209',total:10000,quantities:{salad:1,side:1},
    schedule:[{date:'2032-02-04',menus:{salad:{products:['green']},side:{products:['seaweed-flakes']}}}]}
  ]));
  window.dispatchEvent(new StorageEvent('storage',{key:orderKey}));
  check('전체·샐러드·반찬 매출은 저장 가격과 일치하고 이전 복합 예약은 미분류로 보존',salesTotal()==='71,900원'&&
   categoryTotal('salad')==='30,400원'&&categoryTotal('side')==='31,500원'&&
   salesCategoryNote.textContent.includes('10,000원')&&salesCategoryNote.textContent.includes('확인이 필요한 예약 1건'));
  check('1·2단지 매출과 단지 미확인 금액의 합계가 전체 매출과 일치',complexTotal('artverus-1')==='42,400원'&&
   complexTotal('artverus-2')==='25,500원'&&salesLocationNote.textContent.includes('4,000원'));
  check('두 단지 약도에 현재 매출과 상대 매출 색상, 상위 동이 반영',pin('artverus-1','103').textContent.includes('42,400원')&&
   pin('artverus-1','103').dataset.level==='3'&&pin('artverus-2','206').textContent.includes('12,500원')&&
   salesRanking.querySelector('li').textContent.includes('103동')&&salesRanking.querySelector('li').textContent.includes('42,400원'));
  pin('artverus-2','209').click();
  check('약도 동을 선택하면 해당 동의 합계와 매출 구성을 표시',pin('artverus-2','209').getAttribute('aria-pressed')==='true'&&
   document.getElementById('sales-inspector-artverus-2').textContent.includes('209동')&&
   document.getElementById('sales-inspector-artverus-2').textContent.includes('10,000원')&&
   document.getElementById('sales-inspector-artverus-2').textContent.includes('기타·미분류'));
  check('약도에 없는 동은 매출 표에 포함하며 고객 이름과 호수는 매출 화면에 표시하지 않음',
   salesMaps.querySelector('[data-sales-map="artverus-2"] .sales-building-table').textContent.includes('299동 (약도 외)')&&
   !salesPanel.textContent.includes('매출 비공개 고객')&&!salesPanel.textContent.includes('1203호'));
  salesPeriod.value='2032-02';
  salesPeriod.dispatchEvent(new Event('change',{bubbles:true}));
  check('예약월 선택은 서울 기준으로 전체 카드와 상세 약도를 함께 갱신',salesTotal()==='12,500원'&&
   complexTotal('artverus-1')==='0원'&&pin('artverus-2','206').textContent.includes('12,500원')&&pin('artverus-2','209').textContent.includes('0원'));
  salesPeriod.value='all';
  salesPeriod.dispatchEvent(new Event('change',{bubbles:true}));
  salesFixture.orders=salesFixture.orders.filter(order=>order.id!=='sales-a');
  localStorage.setItem(orderKey,JSON.stringify(salesFixture));
  window.dispatchEvent(new StorageEvent('storage',{key:orderKey}));
  check('예약 취소·삭제 반영 시 매출 감소 및 장바구니 보존',salesTotal()==='45,400원'&&
   pin('artverus-1','103').textContent.includes('15,900원')&&read(orderKey,{}).cart.length===1);
  check('기간 변경과 예약 삭제 후에도 두 단지 약도와 매출 요약을 함께 표시',
   !salesMaps.closest('section').hidden&&salesMaps.querySelectorAll('[data-sales-map]').length===2&&salesMetrics.querySelector('[data-sales-total]'));
  check('JS 오류 없음',qaErrors.length===0);
 }catch(error){checks.push({name:String(error),ok:false});}
 const pre=document.createElement('pre');
 pre.id='qa-result';
 pre.textContent=JSON.stringify(checks);
 document.body.replaceChildren(pre);
});
'''
run((app/'admin.html').read_text(encoding='utf-8'),admin_probe)

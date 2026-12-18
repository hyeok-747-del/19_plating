/* 이번 달 식단과 다음 달 예약은 같은 달력 화면을 사용합니다. */
const PAGE_TITLES={home:'매일의 건강을 플레이팅하다',menu:'이번 달 식단표',order:'다음 달 식단표·예약',mypage:'마이페이지',history:'예약 내역'};
function navigateTo(page,push=true){
 if(page==='subscribe')page='order';
 if(!Object.hasOwn(PAGE_TITLES,page))page='home';
 if(push){
  const url=new URL(location.href);
  url.searchParams.set('page',page);
  url.hash='';
  history.pushState({page},'',url);
 }
 const accountPage=page==='mypage'||page==='history';
 const sectionPage=accountPage?'mypage':page==='menu'?'order':page;
 document.querySelectorAll('[data-page]').forEach(section=>section.hidden=section.dataset.page!==sectionPage);
 document.querySelectorAll('[data-account-view]').forEach(section=>section.hidden=section.dataset.accountView!==page);
 document.querySelectorAll('.site-nav a, .mypage-nav a').forEach(link=>{
  const target=new URL(link.href).searchParams.get('page');
  if(target===page||(accountPage&&target==='mypage'&&link.closest('.site-nav')))link.setAttribute('aria-current','page');
  else link.removeAttribute('aria-current');
 });
 if(profileDeleteDialog.open&&page!=='mypage')profileDeleteDialog.close('cancel');
 if(page==='mypage')renderMemberProfile();
 if(sectionPage==='order')document.getElementById('order-title').textContent=PAGE_TITLES[page];
 document.title=PAGE_TITLES[page]+' · PLATING';
 document.body.dataset.currentPage=page;
 showMenuView(page);
 window.scrollTo({top:0,behavior:'instant'});
 const heading=document.querySelector(`[data-page="${sectionPage}"] h1,[data-page="${sectionPage}"] h2`);
 if(push&&heading){
  heading.setAttribute('tabindex','-1');
  heading.focus({preventScroll:true});
 }
}

document.addEventListener('click',event=>{
 const link=event.target.closest('a[href]');
 if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0||link.target)return;
 const url=new URL(link.href);
 if(url.origin===location.origin&&(url.pathname.endsWith('/index.html')||url.pathname===location.pathname)&&!url.searchParams.has('id')){
  event.preventDefault();
  navigateTo(url.searchParams.get('page')||url.hash.slice(1)||'home');
 }
});
window.addEventListener('popstate',()=>navigateTo(new URLSearchParams(location.search).get('page')||location.hash.slice(1)||'home',false));

function startHeroRotation(){
 const hero=document.querySelector('.hero');
 const slides=[...hero.querySelectorAll('.hero-slide')];
 const toggle=hero.querySelector('.hero-rotation-toggle');
 const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
 let current=slides[0];
 let timer;

 function advance(){
  if(hero.hidden||document.hidden)return;
  const ready=slides.filter(slide=>slide.complete&&slide.naturalWidth);
  const next=ready[ready.indexOf(current)+1]??ready[0];
  if(!next||next===current)return;
  current.classList.remove('is-current');
  current.setAttribute('aria-hidden','true');
  next.classList.add('is-current');
  next.removeAttribute('aria-hidden');
  current=next;
 }

 function setPlaying(playing){
  clearInterval(timer);
  timer=playing?window.setInterval(advance,3600):undefined;
  const label=playing?'사진 자동 전환 일시정지':'사진 자동 전환 재생';
  toggle.classList.toggle('is-paused',!playing);
  toggle.setAttribute('aria-label',label);
  toggle.title=label;
 }

 toggle.addEventListener('click',()=>setPlaying(!timer));
 reducedMotion.addEventListener('change',event=>setPlaying(!event.matches));
 setPlaying(!reducedMotion.matches);
 toggle.hidden=false;
}
startHeroRotation();

const HOME_SIDE_MENU_IDS=[
 'beef-seaweed-soup','pork-mushroom-bulgogi','spinach-sesame',
 'tofu-doenjang-soup','braised-mackerel-radish','braised-lotus-quail-eggs'
];

function renderHomeMenus(){
 const products=HOME_SIDE_MENU_IDS.map(id=>menuProducts.get(id)).filter(product=>product?.image);
 document.querySelector('#home-side-products').innerHTML=products.map(product=>
  `<article class="product-card">
   <a class="product-image" href="detail.html?id=${product.id}"><img src="${product.image}" alt="${escapeHTML(product.name)}" width="960" height="720" loading="lazy" decoding="async"></a>
   <div class="product-meta"><span>${product.badge}</span><span>${money(product.price)}</span></div>
   <h3><a href="detail.html?id=${product.id}">${escapeHTML(product.name)}</a></h3>
  </article>`
 ).join('');
}
renderHomeMenus();
window.addEventListener('plating-menu-change',renderHomeMenus);


// 이용후기 슬라이드 데이터
const REVIEWS=[
 {name:'박지혁',title:'점심시간이 조금 여유로워졌어요.',text:'출근길에 챙겨 두면 메뉴 고민이 줄어요. 아삭한 채소가 있는 점심이 제법 좋은 습관이 됐어요.',image:PRODUCTS[0].image,tag:'직장인의 점심 루틴'},
 {name:'김민준',title:'운동 다음 날에도 든든하게.',text:'출고 일정을 미리 볼 수 있어 준비하기 편해요. 두 팩이라 한 팩은 가족과 나눠 먹기에도 좋아요.',image:PRODUCTS[1].image,tag:'운동과 함께하는 한 끼'},
 {name:'이수연',title:'냉장고에 건강한 선택을 채워요.',text:'월간 식단표에서 다음 메뉴를 보는 재미가 있어요. 바쁜 날에도 제 식사를 챙기게 되더라고요.',image:PRODUCTS[5].image,tag:'나를 돌보는 저녁'},
 {name:'최도윤',title:'같이 먹으니 더 꾸준해져요.',text:'월요일과 금요일로 골라 두었어요. 서로 다른 메뉴 두 팩을 나누면서 식사하는 시간이 즐거워졌어요.',image:PRODUCTS[6].image,tag:'둘이 함께하는 식탁'}
];
const maskReviewName=name=>name.length>2?name[0]+'*'.repeat(name.length-2)+name.at(-1):name[0]+'*';
const reviewMarkup=REVIEWS.map(review=>`<article class="review-card"><img src="${review.image}" alt="${review.tag} 연출 사진" loading="lazy"><div class="review-copy"><span class="review-tag">${review.tag}</span><div class="review-stars" aria-label="평점 5점">★★★★★</div><h3>${review.title}</h3><p>${review.text}</p><small>${maskReviewName(review.name)} 님 · 이용후기</small></div></article>`).join('');
document.querySelector('#reviews-track').innerHTML=`<div class="review-group">${reviewMarkup}</div><div class="review-group" aria-hidden="true" inert>${reviewMarkup}</div>`;
navigateTo(new URLSearchParams(location.search).get('page')||location.hash.slice(1)||'home',false);

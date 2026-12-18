# PLATING · 플레팅

HTML / CSS / Vanilla JavaScript로 만든 날짜 지정 식단 예약 과제입니다. 빌드·패키지 설치가 필요 없습니다.

## 과제 요구사항과 구현 위치

| 과제 조건 | 구현 |
| --- | --- |
| HTML·CSS·JavaScript 사용 | 프레임워크 없는 HTML·CSS·Vanilla JavaScript |
| 첫 번째 페이지: localStorage CRUD | `index.html`의 예약 저장·조회·수정·삭제를 `order.js`가 처리하며 `plating.orders.v1`에 저장 |
| 두 번째 페이지: API 데이터를 UI에 표시 | `detail.html`에서 `api.js`가 USDA FoodData Central에 실제 fetch 요청 후 받은 JSON 영양정보를 카드에 표시 |
| HTML 페이지 2개 | 배포 HTML은 `index.html`, `detail.html` 두 개. 첫 HTML의 예약 달력과 내역은 URL별 내부 화면 |

제출 시 두 HTML과 CSS·JS·assets를 함께 제출하세요. 상품을 클릭하면 두 번째 페이지로 이동합니다.

## 실행 및 화면 이동

공개 웹사이트: https://hyeok-747-del.github.io/19_plating/


VS Code에서 `plating` 폴더를 열고 `index.html`을 우클릭 → **Open with Live Server**를 선택하세요.

HTML 파일 2개를 유지하면서 URL별로 화면을 분리했습니다. 한 화면에는 해당 페이지 콘텐츠만 표시됩니다.

- `index.html`: 홈, 브랜드 소개, 사진이 있는 자동 후기 슬라이드
- `index.html?page=menu`에서 이번 달 식단표를 확인합니다.
- `index.html?page=order`에서 다음 달 식단과 접수 일정을 확인합니다. 접수 기간에 배송 플랜을 담고 로그인하면 등록된 배송지를 확인하거나 선택할 수 있습니다. 이전 `?page=subscribe` 링크도 다음 달 예약 화면을 엽니다.
- `index.html?page=mypage`의 **내 정보**에서 휴대전화 번호와 비밀번호로 로그인합니다. 새 고객은 로그인 아래 **간편 가입하기**를 눌러 이름, 휴대전화 번호, 단지와 동·호수, 로그인할 비밀번호를 입력합니다. 통신사 본인인증 UI는 외부 인증 서비스를 연결할 예정이며, 현재 번호는 미인증 상태로 가입됩니다.
- 마이페이지의 **예약 내역**(`index.html?page=history`)에서 이 브라우저에 저장된 배송 일정과 주문 금액을 보고 예약을 수정·삭제합니다.
- `detail.html?id=green`에서 상품 상세와 USDA 영양정보를 확인합니다.

## 월간 메뉴와 장바구니

서울 기준 매월 1일에 다음 달 식단을 공개하며, 1일부터 28일까지 다음 달 배송 예약을 받습니다. 마감 후에도 월말까지 공개된 식단을 볼 수 있습니다. 배송월 1~28일을 1~7일, 8~14일, 15~21일, 22~28일의 네 주차로 운영합니다. 4주 정기배송은 네 주차 모두, 1주 체험은 고객이 달력에서 고른 한 주차에 배송합니다. 선택한 주는 달력에서 테두리로 표시되며 장바구니에도 자동으로 담깁니다.

- 반찬 기본 식단은 국·찌개 2종, 메인 요리 2종, 일반 반찬 4종, 밑반찬 2종으로 구성하고 1회 정상가격은 52,900원입니다. 4주 정기배송은 주 1회(월 또는 목, 10% 할인, 190,440원)와 주 2회(월·목, 20% 할인, 338,560원) 중 고릅니다. 1주 체험은 고른 주의 월·목에 2회 배송합니다.
- 관리자용 기본 중량은 국·찌개 각 800g, 메인 요리 각 400g, 일반 반찬 각 180g, 밑반찬 각 150g이며 총 3,420g입니다. 고객용 식단표와 상품 상세에는 중량 대신 메뉴명과 가격을 표시합니다. 관리자 식단 편성 메뉴 목록과 새 예약의 준비 목록에서는 중량을 확인할 수 있습니다.
- 샐러드는 월·수·금에 배송합니다. 4주 정기배송은 12회이며 15% 할인합니다. 1주 체험은 고른 주에 3회 배송합니다.
- 4주 정기배송의 정상가, 할인액, 최종 금액을 플랜 선택과 예약 내역에서 확인할 수 있습니다.
- 플랜에 해당하는 요일의 메뉴가 모두 편성되면 예약할 수 있습니다. 장바구니에는 반찬과 샐러드를 한 플랜씩 담습니다.

장바구니는 월이나 메뉴 종류를 바꿔도 유지됩니다. 1.5배를 고르면 메뉴의 양은 1.5배, 가격은 기본가에 30%를 더합니다. **전체 1.5배 담기**는 현재 담긴 상품에 적용됩니다. 정기배송 할인은 선택한 양을 반영한 플랜 합계에 적용합니다. 날짜와 품목별 선택을 확인한 뒤 등록된 배송지를 확인하고 저장합니다. 표시된 메뉴와 가격, 영양정보는 예시입니다.

장바구니와 새 예약 내역은 `plating.orders.v1`에 저장합니다. 과거 정기구독 데이터는 기존 저장소에서 읽어 내역에 함께 표시합니다. 결제나 문자 발송은 연결되어 있지 않습니다.

이 과제의 로그인 계정과 배송지는 `plating.profile.v1`에 저장되며 이 브라우저에서만 사용할 수 있습니다. 로그인 상태는 현재 탭에서 새로고침해도 유지됩니다. 기존 간편 가입자는 이전에 사용한 휴대전화 번호로 비밀번호를 설정하면 저장한 배송 정보를 계속 쓸 수 있습니다. 회원가입 주소는 기본배송지로 자동 선택됩니다. 마이페이지나 주문 화면에서 추가배송지를 등록하면 주문할 때 등록된 주소 중 하나를 선택할 수 있으며, 추가배송지의 주문자 이름과 연락처는 가입 정보를 사용합니다. 저장된 예약에는 선택 당시 배송 주소가 기록됩니다. 저장된 예약의 배송 정보를 수정하려면 예약 내역에서 해당 예약을 엽니다.

회원가입 또는 내 정보 수정에서 배송 완료 알림톡 수신 여부를 선택할 수 있습니다. 예약을 저장할 때 동의한 휴대전화 번호와 배송받을 번호가 일치하면 해당 예약에 수신 동의 정보를 저장하고 관리자 배송 목록에서 확인합니다. 통신사 본인인증 및 실제 카카오톡 알림톡 전송은 서비스 연동 이후에 사용할 수 있습니다.

- `products.js`에서 예시 상품과 식단을 관리합니다. `menu-store.js`에 카테고리별 배송 요일이 있습니다.
- `order.js`는 달력, 장바구니, 배송 정보와 예약 내역을 관리합니다.
- `order.css`에 예약 화면의 PC·모바일 레이아웃을 정의합니다.
- `views.js`는 URL별 화면, 홈의 반찬 소개와 후기 슬라이드를 표시합니다.
- `api.js`는 상품 상세에서 USDA 영양정보를 조회합니다.

## 배송받을 단지

배송지는 **용계역 푸르지오 아츠베르 1·2단지**입니다. 고객은 단지를 선택하고 동·호수를 입력합니다. 다른 아파트로 확대할 때는 delivery-config.js의 DELIVERY_COMPLEXES에 단지 이름과 주소를 추가하고 홈의 배송 안내를 갱신합니다.

[배송지 수동 확인](DELIVERY_TESTS.md)

## 관리자 식단 편성

`admin.html`의 **식단 편성**에서 반찬 또는 샐러드를 선택하고 메뉴 이름과 가격을 저장합니다. 저장한 메뉴를 배송일로 끌거나, 메뉴를 먼저 누르고 날짜를 누르면 달력에 반영됩니다. 날짜별로 메뉴를 뺄 수 있으며, 편성한 달에는 메뉴가 배치된 배송일만 예약에 열립니다.

관리자와 예약 화면을 같은 주소의 같은 브라우저에서 열면 편성 결과를 바로 확인할 수 있습니다. 고객에게 공개할 때는 **배포용 식단 파일 받기**로 받은 `menu-data.js`를 `plating` 폴더의 파일에 적용하고 사이트를 배포합니다.

## 관리자 매출 현황

관리자 페이지의 **매출 현황** 탭에서 전체, 샐러드, 반찬, 1·2단지 및 동별 매출을 확인합니다. 전체 기간 또는 서울 기준 예약월을 선택할 수 있습니다. 매출은 이 브라우저에 저장된 예약의 할인 적용 후 금액을 합산하며 실제 결제 내역과는 별개입니다. 카테고리별 금액을 알 수 없는 이전 복합 예약은 기타·미분류로 집계하고 단지 또는 동을 확인할 수 없는 예약도 별도로 표시합니다.

매출 요약 바로 아래에 1단지 101~112동, 2단지 201~209동의 입체 약도가 표시됩니다. 넓은 화면에서는 두 약도를 나란히 볼 수 있습니다. 동을 선택하면 메뉴별 매출과 예약 건수를 볼 수 있고 동별 표를 펼쳐 금액을 비교할 수 있습니다. 확대 보기를 누르면 금액을 더 크게 확인할 수 있습니다. 약도는 제공된 지도와 [분양 단지 배치도](https://www.prugio.com/ht/2021/yonggye/web/files/information.pdf#page=16)를 참고하여 생성한 이미지입니다.


<details>
<summary>입체 약도 이미지 제작 기록 (내장 ImageGen)</summary>

생성한 이미지 파일은 `assets/artverus-sales-map-1.png`와 `assets/artverus-sales-map-2.png`입니다. 첫 번째와 두 번째 지도 및 항공사진을 참고 이미지로 사용했습니다. 공통 프롬프트에 단지별 프롬프트를 이어 붙여 각각 생성했으며 2단지는 마지막 보정 프롬프트를 적용했습니다.

**공통 프롬프트**

Use case: infographic-diagram. Asset type: a clean background illustration for a live apartment-complex sales map in a premium Korean food business admin analytics dashboard. Draw a beautiful 2.5D architectural site-plan miniature illustration, landscape 3:2 framing, north up, accurate top-down footprint layout with very shallow 3D extruded apartment blocks (showing a little facade/window detail and subtle cast shadow but no rotation or heavy perspective). Art direction: refined modern Korean broadcasting election-results infographic, restrained premium forest green and cool slate-blue landscaping, warm ivory/light grey buildings, muted slate green lawn, refined miniature trees, clear pale paths and perimeter roads. Soft realistic ambient lighting, organized, tactile architectural model on a dark desaturated forest/navy map background. Crisp legible silhouettes, high contrast but understated, no clutter. Absolutely no text, numerals, labels, map markers, logos, arrows, interface, or prices of any kind. The site model must fill the frame, with enough space around each tower for dynamic HTML labels. Do not introduce extra buildings or merge adjacent buildings. Keep the original relative positions and north-up orientation.

**1단지**

Subject: Yonggye Station Prugio Artsverre (Yonggye역 푸르지오 아츠베르) COMPLEX 1 ONLY. Use the FIRST supplied schematic map as the authoritative geometry and the upper site in the THIRD aerial reference for architectural inspiration. Ignore the second map and lower complex. Render exactly 12 distinct boomerang / L-shaped apartment towers, in four columns by three rows. From left to right: top row 103, 104, 109, 110; middle row 102, 105, 108, 111; bottom row 101, 106, 107, 112. Approximate tower center positions as fractional coordinates of image: top row (0.15,0.22),(0.37,0.21),(0.63,0.21),(0.84,0.25); mid (0.19,0.46),(0.40,0.46),(0.63,0.47),(0.85,0.47); bottom (0.26,0.73),(0.43,0.75),(0.67,0.74),(0.85,0.70). Match the actual opposing L/wing orientations shown in reference, curved western site edge, perimeter roads, small central landscaped courtyard and a couple of playgrounds. The middle and bottom landscaped spaces divide the towers. Only the 12 apartment buildings; small courtyards/paths/trees are okay, suppress other buildings including commercial buildings. No text. This is an accurate visually stylized site plan rather than a new fictional housing layout.

**2단지**

Subject: Yonggye Station Prugio Artsverre (Yonggye역 푸르지오 아츠베르) COMPLEX 2 ONLY. Use the SECOND supplied schematic map as the authoritative geometry and the lower site in the THIRD aerial reference for architectural inspiration. Ignore the first map and upper complex. Render exactly 9 distinct boomerang / L-shaped apartment towers, in three columns by three rows. From left to right: top row 201, 206, 207; middle row 202, 205, 208; bottom row 203, 204, 209. Approximate tower center positions as fractional coordinates of image: top (0.21,0.18),(0.48,0.19),(0.73,0.22); mid (0.27,0.47),(0.54,0.49),(0.76,0.49); bottom (0.32,0.77),(0.57,0.75),(0.79,0.73). Respect the slight diagonal progression of the left column and orientations of all roofs. Perimeter roads, a central small park with trees, an outdoor tennis/badminton rectangle at the left of center, central playground. Only the 9 apartment buildings; small courtyards/paths/trees are okay, suppress extra buildings including commercial buildings. No text. This is an accurate visually stylized site plan rather than a new fictional housing layout.

**2단지 보정**

Use case: precise-object-edit. Edit this 2.5D architectural site-plan illustration of apartment complex 2 for a sales dashboard. Single targeted correction: on the TOP ROW ONLY, remove the extra horizontal apartment-like bar behind the top-center boomerang tower (it is the straight back wall closing the top-central triangle between its arms), replacing that bar and its footprint with unobtrusive landscaping and a footpath. Preserve the actual top-center V-shaped apartment tower, the other 8 distinct V/L-shaped towers, the roads, trees, outdoor sports court, playgrounds, site boundary, exact camera and framing, color palette, light and style. All nine residential blocks should look distinct and easy to identify, with three buildings in each row; keep their positions exactly. No text, logos, dials, labels, numbers, legend or markers. The rest of the scene should be as close to the reference as possible.

</details>

## USDA FoodData Central API

영양정보는 기존 API를 제거하고 USDA만 사용합니다.

- 공식 안내: https://fdc.nal.usda.gov/api-guide/
- 키 신청: https://fdc.nal.usda.gov/api-key-signup/
- 요청: `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=DEMO_KEY&query=vegetable%20salad&pageSize=5&dataType=SR%20Legacy`

상세페이지 진입 시 `fetch()`와 `async/await`로 실제 JSON 요청을 보냅니다. 키가 없으면 공식 **DEMO_KEY**를 사용합니다. 체험 키는 IP당 시간당 30회, 일일 50회로 제한됩니다. 위 발급 페이지에서 신청한 개인 키를 상세 화면의 **USDA API 인증키**에 입력하면 해당 키로 조회합니다. 키는 브라우저 저장소에 저장하지 않습니다. `API_CONFIG.key`에 개발용 기본키를 넣을 수도 있지만 공개 코드에 키를 저장하지 마세요. 정적 클라이언트의 요청 URL에서 키를 숨길 수 없습니다.

샐러드·오렌지주스·사과주스·샌드위치·도시락은 영문 검색어로 변환합니다. 다른 식품은 영문명으로 검색하세요. API 원문 식품명은 번역하지 않고 원문임을 표시합니다. 나머지 안내와 영양소 이름은 한국어입니다.

`foods[].foodNutrients`에서 영양소 ID로 열량·탄수화물·단백질·지방·당류·나트륨을 읽습니다. **SR Legacy 자료의 100g 기준**이며 판매 상품 1팩 전체의 샘플값과 별도로 표시합니다. 누락값은 미제공, 실제 0값은 0으로 표시합니다. 로딩, 빈 결과, HTTP 오류, 429 호출 한도, 네트워크 오류, 잘못된 JSON, 15초 시간 초과를 처리합니다. API가 실패해도 상세페이지는 정상 표시됩니다. 가짜 성공 응답은 제품 코드에 없습니다.

## 확인 순서

1. 반찬의 4주 배송 요일을 고르고 샐러드의 1주 체험 주차를 선택해 두 플랜을 담습니다. 달을 옮기거나 새로고침해도 장바구니가 유지되는지 확인합니다.
2. 한 메뉴의 1.5배와 전체 1.5배를 적용하고 합계가 맞는지 확인합니다.
3. 알레르기 성분을 선택하면 해당 메뉴가 달력과 장바구니에서 표시되는지 확인합니다.
4. 로그인 전에는 배송지 확인이 잠겨 있는지 확인합니다. 가입하거나 로그인한 뒤 기본배송지를 확인하고, 추가배송지를 등록해 선택한 주소로 예약할 수 있는지 확인합니다.
5. 상세페이지에서 USDA 조회와 로딩·오류·빈 결과를 확인합니다.

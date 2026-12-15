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
- `index.html?page=order`에서 월간 메뉴 달력, 장바구니, 배송 정보 입력을 사용합니다. 이전 `?page=menu` 및 `?page=subscribe` 링크도 같은 달력을 엽니다.
- `index.html?page=history`에서 저장한 예약을 확인하고 수정·삭제합니다.
- `detail.html?id=green`에서 상품 상세와 USDA 영양정보를 확인합니다.

## 월간 메뉴와 장바구니

평일마다 반찬 5종과 샐러드 2종을 `products.js`의 `menuForDate()`로 편성합니다. 서울 기준 다음 날부터 주문 가능하며, 달력에 지난 평일의 메뉴도 표시합니다. 날짜를 선택하면 해당 종류의 당일 메뉴가 모두 담깁니다. 이미 일부를 담은 날짜를 누르면 나머지 메뉴만 추가되며, 모두 담긴 날짜를 다시 누르면 그 종류의 메뉴만 빠집니다.

장바구니는 월이나 메뉴 종류를 바꿔도 유지됩니다. 단품 하나에 1.5배를 적용하면 해당 메뉴의 양과 가격이 1.5배가 됩니다. **전체 1.5배 담기**는 현재 담긴 상품에 적용됩니다. 날짜와 품목별 선택을 확인한 뒤 단지와 동·호수를 한 번 입력해 저장합니다. 표시된 메뉴와 가격, 영양정보는 예시입니다.

장바구니와 새 예약 내역은 `plating.orders.v1`에 저장합니다. 과거 정기구독 데이터는 기존 저장소에서 읽어 내역에 함께 표시합니다. 결제나 문자 발송은 연결되어 있지 않습니다.

- `products.js`에서 상품과 메뉴 편성을 관리합니다.
- `order.js`는 달력, 장바구니, 배송 정보와 예약 내역을 관리합니다.
- `order.css`에 예약 화면의 PC·모바일 레이아웃을 정의합니다.
- `views.js`는 URL별 화면, 홈의 반찬 소개와 후기 슬라이드를 표시합니다.
- `api.js`는 상품 상세에서 USDA 영양정보를 조회합니다.

## 배송받을 단지

배송지는 **용계역 푸르지오 아츠베르 1·2단지**입니다. 고객은 단지를 선택하고 동·호수를 입력합니다. 다른 아파트로 확대할 때는 delivery-config.js의 DELIVERY_COMPLEXES에 단지 이름과 주소를 추가하고 홈의 배송 안내를 갱신합니다.

[배송지 수동 확인](DELIVERY_TESTS.md)

## USDA FoodData Central API

영양정보는 기존 API를 제거하고 USDA만 사용합니다.

- 공식 안내: https://fdc.nal.usda.gov/api-guide/
- 키 신청: https://fdc.nal.usda.gov/api-key-signup/
- 요청: `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=DEMO_KEY&query=vegetable%20salad&pageSize=5&dataType=SR%20Legacy`

상세페이지 진입 시 `fetch()`와 `async/await`로 실제 JSON 요청을 보냅니다. 키가 없으면 공식 **DEMO_KEY**를 사용합니다. 체험 키는 IP당 시간당 30회, 일일 50회로 제한됩니다. 위 발급 페이지에서 신청한 개인 키를 상세 화면의 **USDA API 인증키**에 입력하면 해당 키로 조회합니다. 키는 브라우저 저장소에 저장하지 않습니다. `API_CONFIG.key`에 개발용 기본키를 넣을 수도 있지만 공개 코드에 키를 저장하지 마세요. 정적 클라이언트의 요청 URL에서 키를 숨길 수 없습니다.

샐러드·오렌지주스·사과주스·샌드위치·도시락은 영문 검색어로 변환합니다. 다른 식품은 영문명으로 검색하세요. API 원문 식품명은 번역하지 않고 원문임을 표시합니다. 나머지 안내와 영양소 이름은 한국어입니다.

`foods[].foodNutrients`에서 영양소 ID로 열량·탄수화물·단백질·지방·당류·나트륨을 읽습니다. **SR Legacy 자료의 100g 기준**이며 판매 상품 1팩 전체의 샘플값과 별도로 표시합니다. 누락값은 미제공, 실제 0값은 0으로 표시합니다. 로딩, 빈 결과, HTTP 오류, 429 호출 한도, 네트워크 오류, 잘못된 JSON, 15초 시간 초과를 처리합니다. API가 실패해도 상세페이지는 정상 표시됩니다. 가짜 성공 응답은 제품 코드에 없습니다.

## 확인 순서

1. 반찬 날짜를 통째로 담고 샐러드 탭에서 메뉴를 추가합니다. 달을 옮기거나 새로고침해도 기존 메뉴가 유지되는지 확인합니다.
2. 한 메뉴의 1.5배와 전체 1.5배를 적용하고 합계가 맞는지 확인합니다.
3. 알레르기 성분을 선택하면 해당 메뉴가 달력과 장바구니에서 표시되는지 확인합니다.
4. 단지와 동·호수를 입력하고 예약 내역에 날짜별로 두 종류의 메뉴가 저장됐는지 확인합니다.
5. 상세페이지에서 USDA 조회와 로딩·오류·빈 결과를 확인합니다.

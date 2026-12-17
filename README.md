# PLATING · 플레팅

매일의 건강을 플레이팅하다.

웹사이트 주소: https://hyeok-747-del.github.io/19_plating/

`main` 브랜치의 `plating/` 변경사항은 GitHub Actions를 통해 GitHub Pages로 자동 배포됩니다.

HTML·CSS·Vanilla JavaScript로 만든 날짜 지정 식단 예약 웹앱입니다.

- **첫 번째 페이지** `plating/index.html`에서 식단 달력을 보고 4주 정기배송과 1주 체험을 예약합니다.
- 월·목에는 국과 반찬, 월·수·금에는 샐러드를 편성합니다. 장바구니는 두 종류를 구분해 표시하고 개별 메뉴 및 전체 1.5배 선택을 지원합니다.
- **두 번째 페이지** `plating/detail.html`에는 상품 상세와 USDA FoodData Central 영양정보가 표시됩니다.

## 실행

VS Code에서 프로젝트를 열고 `plating/index.html`을 우클릭 → **Open with Live Server**를 선택하세요. 빌드나 패키지 설치는 필요 없습니다.

USDA 영양정보는 공식 DEMO_KEY로 조회하거나 개인 키를 입력할 수 있습니다.

- [실행·API 설정·CRUD 사용 설명](plating/README.md)
- [배송지역 수동 테스트](plating/DELIVERY_TESTS.md)
- [검증 기록](plating/VALIDATION.md)

`qa_check.py`는 Python과 로컬 Chrome을 사용하는 기능 검사 도구입니다.

과제용 서비스이며 실제 결제는 진행하지 않습니다. 장바구니와 예약 내역은 브라우저 localStorage에 저장합니다.

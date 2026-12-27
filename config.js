/* =====================================================
 *  쿠키샵 설정 파일 — 기념일마다 여기만 고치면 됩니다.
 * ===================================================== */
window.SHOP_CONFIG = {
  // 가게 / 시즌 정보
  shopName: "빵빵상점",
  seasonTitle: "CHRISTMAS COOKIE BOX",
  seasonSubtitle: "귀여운 크리스마스 한정 쿠키🎄",

  // Google Apps Script 웹앱 URL (README 2단계 참고)
  // 비워두면 '데모 모드'로 동작합니다 (주문이 내 브라우저에만 저장됨).
  API_URL: "https://script.google.com/macros/s/AKfycbysSly6F41M25yjgJWKXxrmJvRUlmFXzWwZn26MCCEnPpTiSoHaIwIJaOGmxo6ZNITj/exec",

  // 입금 계좌
  bank: {
    name: "카카오뱅크",
    number: "7942-06-44665",
    holder: "이민지",
  },

  // 배송비 정책
  shipping: {
    base: 3500,       // 기본 배송비
    jeju: 4500,       // 제주도 배송비
    freeOver: 100000, // 이 금액 이상이면 무료 배송
  },

  // 택배 발송일 선택 (주문일로부터 leadDays 일 뒤(firstDate 가 있으면 그날부터) ~ lastDate 까지 하루 선택)
  //  ⚠️ apps-script/Code.gs 의 SHIP_DATE 와 똑같이 맞춰주세요
  shipDate: {
    leadDays: 1,
    firstDate: "2026-12-29", // 이 날짜보다 빠른 발송일은 못 고름. 필요 없으면 이 줄 삭제
    closeAt: "2026-12-29 00:00", // 이 시간(한국 시간)이 되면 택배 주문 마감 (= 12/28 밤 11:59까지 주문 가능). 마감 없으면 이 줄 삭제
    lastDate: "2026-12-31",
    closedDays: [0, 6], // 발송 안 하는 요일 (0=일, 6=토)
  },

  // 매장 픽업 (주문일로부터 leadDays 일 뒤 ~ lastDate 까지 하루 선택, 픽업 시간은 손님이 직접 입력)
  //  ⚠️ apps-script/Code.gs 의 PICKUP 과 똑같이 맞춰주세요
  pickup: {
    place: "진주시 도동천로 35, 1층 빵빵상점",
    mapQuery: "진주시 도동천로 35",
    leadDays: 3,
    lastDate: "2026-12-25",
    closedDays: [], // 토·일 포함
  },

  // 입금 기한 (시간)
  depositHours: 1,

  // 로젠택배 배송조회
  trackingUrl: "https://www.ilogen.com/web/personal/tkSearch",

  // 상품 목록
  //  - id: 영문/숫자 고유값 (apps-script/Code.gs 의 PRODUCTS 와 id·가격을 똑같이 맞춰주세요)
  //  - image: 사진 주소(비우면 emoji 표시). 예: "images/gingerbread.jpg"
  //  - soldOut: true 로 바꾸면 품절 표시
  products: [
    { id: "kitty",  name: "키티세트",           desc: "", price: 25000, emoji: "🐱", image: "images/kitty-set.jpg", soldOut: false },
    { id: "donut",  name: "도넛 휘낭시에 세트", desc: "", price: 18000, emoji: "🍩", image: "images/donut-set.jpg", soldOut: false },
    { id: "custom", name: "개인결제창",         desc: "", price: 100,   emoji: "🎄", image: "", soldOut: false, maxQty: 9999 }, // maxQty 가 있으면 수량 숫자를 직접 입력 가능
  ],
};

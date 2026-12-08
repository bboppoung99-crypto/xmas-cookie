/* =====================================================
 *  쿠키샵 설정 파일 — 기념일마다 여기만 고치면 됩니다.
 * ===================================================== */
window.SHOP_CONFIG = {
  // 가게 / 시즌 정보
  shopName: "오븐 쿠키샵",
  seasonTitle: "Christmas Cookie Box",
  seasonSubtitle: "따뜻한 오븐에서 구운 크리스마스 한정 쿠키 🎄",
  orderPeriod: "12/3(목) ~ 12/18(금) 주문 마감 · 12/21(월)부터 순차 발송",

  // Google Apps Script 웹앱 URL (README 2단계 참고)
  // 비워두면 '데모 모드'로 동작합니다 (주문이 내 브라우저에만 저장됨).
  API_URL: "https://script.google.com/macros/s/AKfycbzZUKfZkR3Des-A2mR8QX90iEFnXgfncHDz5uK_AQ_lC9eLG2AdbSDOMif9CCprwRLK/exec",

  // 입금 계좌
  bank: {
    name: "카카오뱅크",
    number: "3333-00-0000000",
    holder: "홍길동",
  },

  // 배송비 정책
  shipping: {
    base: 3500,       // 기본 배송비
    jeju: 4500,       // 제주도 배송비
    freeOver: 100000, // 이 금액 이상이면 무료 배송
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
    { id: "kitty",    name: "키티 쿠키",                desc: "", price: 25000, emoji: "🐱", image: "", soldOut: false },
    { id: "fairy",    name: "크리스마스 요정 쿠키",      desc: "", price: 23000, emoji: "🧚", image: "", soldOut: false },
    { id: "ornament", name: "크리스마스 오너먼트 쿠키",  desc: "", price: 30000, emoji: "🎄", image: "", soldOut: false },
    { id: "custom",   name: "개인결제창",                desc: "", price: 100,   emoji: "💳", image: "", soldOut: false },
  ],
};

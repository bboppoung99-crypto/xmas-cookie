/**
 * 쿠키샵 주문 서버 (Google Apps Script, 무료)
 *
 *  - 주문 접수 → [주문목록] 시트에 '입금대기'로 기록
 *  - 폰에서 입금 알림 전달 → 이름+금액이 같은 주문을 '입금확인'으로 바꾸고
 *    [입금확정] 시트에 주문 순서대로 정리
 *  - 배송 조회 → 이름+전화번호로 주문 상태/송장번호 반환
 *
 * 설치 방법은 README.md 를 참고하세요.
 */

// ⚠️ config.js 의 products 와 id·가격을 똑같이 맞춰주세요. (금액은 서버 기준으로 계산됩니다)
const PRODUCTS = {
  kitty:  { name: '키티세트', price: 25000 },
  donut:  { name: '도넛 휘낭시에 세트', price: 18000 },
  custom: { name: '개인결제창', price: 100, maxQty: 9999 }, // maxQty 없으면 최대 99개
};

const SHIPPING = { base: 3500, jeju: 4500, freeOver: 100000 };
// 택배 발송일 선택 범위: 주문일(한국 시간) + leadDays 일 ~ lastDate  (config.js 의 shipDate 와 똑같이)
const SHIP_DATE = { leadDays: 1, firstDate: '2026-12-29', closeAt: '2026-12-29 00:00', lastDate: '2026-12-31', closedDays: [0, 6] }; // closedDays: 발송 안 하는 요일 (0=일, 6=토)
// 매장 픽업: 픽업일 범위 (config.js 의 pickup 과 똑같이). 픽업은 배송비 0원, 주소 대신 픽업 시간 필수
const PICKUP = { place: '진주시 도동천로 35, 1층 빵빵상점', leadDays: 3, lastDate: '2026-12-25', closedDays: [] };
const TZ = 'Asia/Seoul';

const ORDER_SHEET = '주문목록';
const CONFIRM_SHEET = '입금확정';
const LOG_SHEET = '입금알림로그';

const ORDER_HEADERS = ['주문번호', '주문일시', '상태', '이름(입금자)', '전화번호', '우편번호', '주소',
  '주문상품', '수량합계', '상품금액', '배송비', '총금액', '요청사항', '입금확인일시', '송장번호', '발송/픽업일', '수령방법', '픽업시간'];
const COL = Object.fromEntries(ORDER_HEADERS.map((h, i) => [h, i])); // 0-based

const CONFIRM_HEADERS = ['순번', '주문번호', '주문일시', '입금확인일시', '이름(입금자)', '전화번호', '우편번호',
  '주소', '주문상품', '수량합계', '총금액', '요청사항', '발송/픽업일', '수령방법', '픽업시간'];

/* ============ 최초 1회 실행: 시트 + 비밀키 만들기 ============ */
function setup() {
  const ss = SpreadsheetApp.getActive();
  ensureSheet_(ss, ORDER_SHEET, ORDER_HEADERS);
  ensureSheet_(ss, CONFIRM_SHEET, CONFIRM_HEADERS);
  ensureSheet_(ss, LOG_SHEET, ['수신일시', '알림 내용', '결과']);

  const props = PropertiesService.getScriptProperties();
  let token = props.getProperty('DEPOSIT_TOKEN');
  if (!token) {
    token = Utilities.getUuid().replace(/-/g, '');
    props.setProperty('DEPOSIT_TOKEN', token);
  }
  Logger.log('입금 알림용 비밀키(DEPOSIT_TOKEN): ' + token);
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#f3e9dc');
  sh.setFrozenRows(1);
  return sh;
}

/* ============ 웹 요청 처리 ============ */
function doGet() {
  return json_({ ok: true, message: '쿠키샵 서버가 동작 중이에요.' });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    switch (body.action) {
      case 'order':   return json_(createOrder_(body));
      case 'track':   return json_(track_(body));
      case 'lookup':  return json_(lookup_(body));
      case 'deposit': return json_(deposit_(body));
      default:        return json_({ ok: false, error: '알 수 없는 요청이에요.' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ============ 주문 ============ */
function createOrder_(b) {
  const name = String(b.name || '').trim().slice(0, 20);
  const phone = digits_(b.phone);
  const pickup = b.method === 'pickup';
  const zip = pickup ? '' : digits_(b.zip);
  const address = pickup ? '매장 픽업 (' + PICKUP.place + ')'
    : (String(b.address || '') + ' ' + String(b.addressDetail || '')).trim().slice(0, 200);
  const request = String(b.request || '').trim().slice(0, 300);
  const shipDate = checkShipDate_(b.shipDate, pickup ? PICKUP : SHIP_DATE);
  const pickupTime = pickup ? String(b.pickupTime || '').trim().slice(0, 50) : '';
  if (pickup && !pickupTime) throw new Error('픽업 시간을 적어 주세요.');
  if (!name) throw new Error('이름을 입력해 주세요.');
  if (!/^01\d{8,9}$/.test(phone)) throw new Error('전화번호를 확인해 주세요.');
  if (!pickup && (!zip || !b.address)) throw new Error('주소를 입력해 주세요.');
  if (!Array.isArray(b.items) || !b.items.length) throw new Error('담은 쿠키가 없어요.');

  let subtotal = 0, qtySum = 0;
  const lines = b.items.map(function (it) {
    const p = PRODUCTS[it.id];
    const qty = Math.floor(Number(it.qty));
    if (!p) throw new Error('상품 정보가 바뀌었어요. 새로고침 후 다시 주문해 주세요.');
    if (!(qty >= 1 && qty <= (p.maxQty || 99))) throw new Error('수량을 확인해 주세요.');
    subtotal += p.price * qty;
    qtySum += qty;
    return p.name + ' ×' + qty;
  });
  const jeju = !pickup && isJeju_(zip, b.address);
  const shipping = pickup || subtotal >= SHIPPING.freeOver ? 0 : (jeju ? SHIPPING.jeju : SHIPPING.base);
  const total = subtotal + shipping;

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(ORDER_SHEET);
    const orderId = 'X' + String(sh.getLastRow()).padStart(4, '0'); // 접수 순서대로 X0001, X0002 …
    sh.appendRow([orderId, new Date(), '입금대기', safe_(name), "'" + formatPhone_(phone), zip ? "'" + zip : '', safe_(address),
      lines.join(', '), qtySum, subtotal, shipping, total, safe_(request), '', '', "'" + shipDate,
      pickup ? '픽업' : '택배', pickupTime ? "'" + pickupTime : '']);
    return { ok: true, orderId: orderId, total: total, shipping: shipping };
  } finally {
    lock.releaseLock();
  }
}

// 발송일·픽업일 검사: 'YYYY-MM-DD' 가 허용 범위 안인지 확인하고 '2026-12-18(금)' 모양으로 돌려줌
function checkShipDate_(s, rule) {
  s = String(s || '');
  rule = rule || SHIP_DATE;
  const word = rule === PICKUP ? '픽업 날짜' : '택배 발송 날짜';
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  // closeAt(한국 시간 'YYYY-MM-DD HH:mm')이 지나면 주문 마감
  if (rule.closeAt && Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm') >= rule.closeAt) {
    throw new Error(rule === PICKUP ? '매장 픽업 주문이 마감되었어요.' : '택배 주문이 마감되었어요.');
  }
  let first = addDays_(today, rule.leadDays);
  if (rule.firstDate && rule.firstDate > first) first = rule.firstDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s < first || s > rule.lastDate) {
    throw new Error(word + '를 다시 선택해 주세요.');
  }
  const d = new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
  if (rule.closedDays.indexOf(d.getUTCDay()) !== -1) throw new Error('토·일요일은 발송하지 않아요. 다른 날짜를 선택해 주세요.');
  return s + '(' + '일월화수목금토'.charAt(d.getUTCDay()) + ')';
}

function addDays_(ymd, n) {
  const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10) + n));
  return d.toISOString().slice(0, 10);
}

function isJeju_(zip, address) {
  const z = parseInt(zip, 10);
  return (z >= 63000 && z <= 63644) || /^\s*제주/.test(String(address || ''));
}

/* ============ 배송 조회 ============ */
function track_(b) {
  const name = String(b.name || '').trim();
  const phone = digits_(b.phone);
  if (!name || phone.length < 10) throw new Error('이름과 전화번호를 입력해 주세요.');
  const rows = SpreadsheetApp.getActive().getSheetByName(ORDER_SHEET).getDataRange().getValues().slice(1);
  const orders = rows
    .filter(function (r) { return String(r[COL['이름(입금자)']]).trim() === name && digits_(r[COL['전화번호']]) === phone; })
    .reverse()
    .map(function (r) {
      const tracking = String(r[COL['송장번호']] || '').trim();
      return {
        orderId: r[COL['주문번호']],
        date: fmt_(r[COL['주문일시']]),
        status: tracking ? '발송완료' : r[COL['상태']],
        items: r[COL['주문상품']],
        total: r[COL['총금액']],
        tracking: tracking,
        method: r[COL['수령방법']] || '택배',
        pickupTime: String(r[COL['픽업시간']] || ''),
        shipDate: String(r[COL['발송/픽업일']] || '').replace(/^\d{4}-(\d{2})-(\d{2})/, function (_, m, d) { return Number(m) + '/' + Number(d); }),
      };
    });
  return { ok: true, orders: orders };
}

/* ============ 주문 확인 (입금 여부·주문 내역·주문자 정보 확인, 조회만) ============ */
function findRows_(name, phone) {
  name = String(name || '').trim();
  phone = digits_(phone);
  if (!name || phone.length < 10) throw new Error('이름과 전화번호를 입력해 주세요.');
  const sh = SpreadsheetApp.getActive().getSheetByName(ORDER_SHEET);
  const data = sh.getDataRange().getValues();
  const found = [];
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (String(r[COL['이름(입금자)']]).trim() === name && digits_(r[COL['전화번호']]) === phone) found.push({ row: i + 1, r: r });
  }
  return { sh: sh, found: found };
}

function orderDetail_(r) {
  const tracking = String(r[COL['송장번호']] || '').trim();
  return {
    orderId: r[COL['주문번호']],
    date: fmt_(r[COL['주문일시']]),
    status: tracking ? '발송완료' : String(r[COL['상태']]),
    items: r[COL['주문상품']],
    subtotal: r[COL['상품금액']],
    shipping: r[COL['배송비']],
    total: r[COL['총금액']],
    method: r[COL['수령방법']] || '택배',
    shipDate: String(r[COL['발송/픽업일']] || ''),
    pickupTime: String(r[COL['픽업시간']] || ''),
    name: String(r[COL['이름(입금자)']]),
    phone: String(r[COL['전화번호']]),
    zip: String(r[COL['우편번호']] || ''),
    address: String(r[COL['주소']] || ''),
    request: String(r[COL['요청사항']] || ''),
    tracking: tracking,
  };
}

function lookup_(b) {
  const res = findRows_(b.name, b.phone);
  return { ok: true, orders: res.found.reverse().map(function (f) { return orderDetail_(f.r); }) };
}

/* ============ 입금 알림 → 자동 입금확인 ============ */
// 폰 자동화 앱이 보내는 형식: { action:'deposit', token:'비밀키', text:'[입금] 35,000원 홍길동 ...' }
function deposit_(b) {
  const token = PropertiesService.getScriptProperties().getProperty('DEPOSIT_TOKEN');
  if (!token || b.token !== token) throw new Error('인증 실패');
  const text = String(b.text || '');
  const result = matchDeposit_(text);
  SpreadsheetApp.getActive().getSheetByName(LOG_SHEET).appendRow([new Date(), text, result.message]);
  return { ok: true, matched: result.matched, message: result.message };
}

function matchDeposit_(text) {
  const flat = text.replace(/\s+/g, '');
  // 알림 속 금액 후보 (35,000원 / 35000원 / 35,000)
  const amounts = {};
  (text.match(/\d{1,3}(?:,\d{3})+|\d+(?=\s*원)/g) || []).forEach(function (s) { amounts[Number(s.replace(/,/g, ''))] = true; });
  if (!/입금|받|보냈/.test(text)) return { matched: false, message: '입금 알림이 아님' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(ORDER_SHEET);
    const data = sh.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) { // 가장 먼저 들어온 주문부터
      const r = data[i];
      const name = String(r[COL['이름(입금자)']]).replace(/\s+/g, '');
      if (r[COL['상태']] === '입금대기' && name && flat.indexOf(name) !== -1 && amounts[Number(r[COL['총금액']])]) {
        confirmRow_(sh, i + 1);
        return { matched: true, message: '입금확인: ' + r[COL['주문번호']] };
      }
    }
    return { matched: false, message: '일치하는 주문 없음 → 직접 확인 필요' };
  } finally {
    lock.releaseLock();
  }
}

// 주문 1건을 입금확인 처리하고 [입금확정] 시트에 주문 순서대로 정리
function confirmRow_(sh, rowNum) {
  const now = new Date();
  sh.getRange(rowNum, COL['상태'] + 1).setValue('입금확인');
  sh.getRange(rowNum, COL['입금확인일시'] + 1).setValue(now);
  const r = sh.getRange(rowNum, 1, 1, ORDER_HEADERS.length).getValues()[0];

  const cs = SpreadsheetApp.getActive().getSheetByName(CONFIRM_SHEET);
  cs.appendRow(['', r[COL['주문번호']], r[COL['주문일시']], now, safe_(r[COL['이름(입금자)']]),
    "'" + r[COL['전화번호']], r[COL['우편번호']] ? "'" + r[COL['우편번호']] : '', safe_(r[COL['주소']]), r[COL['주문상품']],
    r[COL['수량합계']], r[COL['총금액']], safe_(r[COL['요청사항']]), r[COL['발송/픽업일']] ? "'" + r[COL['발송/픽업일']] : '',
    r[COL['수령방법']] || '택배', r[COL['픽업시간']] ? "'" + r[COL['픽업시간']] : '']);

  // 주문일시 순으로 정렬하고 순번 다시 매기기
  const n = cs.getLastRow() - 1;
  if (n > 0) {
    cs.getRange(2, 1, n, CONFIRM_HEADERS.length).sort({ column: 3, ascending: true });
    const seq = [];
    for (let k = 1; k <= n; k++) seq.push([k]);
    cs.getRange(2, 1, n, 1).setValues(seq);
  }
}

/* ============ 시트 메뉴 (자동 확인이 안 된 입금 수동 처리) ============ */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('🍪 쿠키샵')
    .addItem('선택한 주문 입금확인 처리', 'confirmSelected')
    .addToUi();
}

function confirmSelected() {
  const ui = SpreadsheetApp.getUi();
  const sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName() !== ORDER_SHEET) return ui.alert('[' + ORDER_SHEET + '] 시트에서 주문 행을 선택해 주세요.');
  const row = sh.getActiveRange().getRow();
  if (row < 2) return ui.alert('주문 행을 선택해 주세요.');
  const status = sh.getRange(row, COL['상태'] + 1).getValue();
  if (status !== '입금대기') return ui.alert('이 주문은 이미 "' + status + '" 상태예요.');
  confirmRow_(sh, row);
  ui.alert(sh.getRange(row, 1).getValue() + ' 주문을 입금확인 처리했어요.');
}

/* ============ 테스트용 (편집기에서 실행해 보세요) ============ */
function testDeposit() {
  Logger.log(matchDeposit_('[카카오뱅크] 입금 7,500원 홍길동 잔액 100,000원'));
}

/* ============ 도우미 ============ */
// 시트가 수식으로 읽지 않도록 (=, +, -, @ 로 시작하는 글자 앞에 ' 붙이기)
function safe_(s) { s = String(s == null ? '' : s); return /^[=+\-@]/.test(s) ? "'" + s : s; }
function digits_(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
function formatPhone_(d) { return d.length === 11 ? d.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3') : d.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3'); }
function fmt_(d) { return d instanceof Date ? Utilities.formatDate(d, TZ, 'yyyy.MM.dd HH:mm') : String(d); }

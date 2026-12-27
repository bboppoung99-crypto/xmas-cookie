(function () {
  "use strict";
  const C = window.SHOP_CONFIG;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const won = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";
  const digits = (s) => String(s || "").replace(/\D/g, "");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DEMO = !C.API_URL;

  /* ---------- 저장소 (실패해도 동작) ---------- */
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  /* ---------- 장바구니 ---------- */
  let cart = store.get("cookieCart", {});
  const productById = Object.fromEntries(C.products.map((p) => [p.id, p]));
  for (const id of Object.keys(cart)) if (!productById[id] || productById[id].soldOut) delete cart[id];

  const items = () => C.products.filter((p) => cart[p.id] > 0).map((p) => ({ ...p, qty: cart[p.id] }));
  const count = () => items().reduce((s, i) => s + i.qty, 0);
  const subtotal = () => items().reduce((s, i) => s + i.price * i.qty, 0);

  function isJeju(zip, address) {
    const z = parseInt(digits(zip), 10);
    return (z >= 63000 && z <= 63644) || /^\s*제주/.test(address || "");
  }
  // 받는 방법: "delivery"(택배) / "pickup"(매장 픽업). 주소 끝 #pickup 이면 픽업으로 시작
  let method = location.hash === "#pickup" ? "pickup" : "delivery";
  const isPickup = () => method === "pickup";
  function shippingFee(sub, jeju) {
    if (isPickup()) return 0;
    if (sub <= 0 || sub >= C.shipping.freeOver) return 0;
    return jeju ? C.shipping.jeju : C.shipping.base;
  }

  /* ---------- 기본 텍스트 ---------- */
  $("#shopName").textContent = C.shopName;
  $("#seasonTitle").textContent = C.seasonTitle;
  $("#seasonSubtitle").textContent = C.seasonSubtitle;
  $("#footerShop").textContent = C.shopName;
  $("#bankName").textContent = C.bank.name;
  $("#bankNumber").textContent = C.bank.number;
  $("#bankHolder").textContent = C.bank.holder;
  $("#logenLink").href = C.trackingUrl;
  $$(".depositHours").forEach((el) => (el.textContent = C.depositHours));
  $("#demoBanner").hidden = !DEMO;

  /* ---------- 탭 ---------- */
  function showTab(name) {
    $$(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
    $$(".panel").forEach((p) => p.classList.toggle("active", p.id === "tab-" + name));
    $("#cartBar").hidden = name !== "shop";
    if (name === "order") renderOrder();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  $$(".tab").forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));

  /* ---------- ① 쿠키 고르기 ---------- */
  function renderProducts() {
    $("#productList").innerHTML = C.products.map((p) => {
      const q = cart[p.id] || 0;
      const thumb = p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" />` : esc(p.emoji || "🍪");
      return `
        <article class="card product ${p.soldOut ? "sold-out" : ""}">
          <div class="thumb">${thumb}</div>
          <div class="body">
            <h3>${esc(p.name)}</h3>
            <p class="desc">${esc(p.desc)}</p>
            <div class="price">${won(p.price)}</div>
            ${p.soldOut ? `<span class="badge">품절</span>` : `
            <div class="stepper">
              <button type="button" data-id="${esc(p.id)}" data-d="-1" aria-label="빼기" ${q === 0 ? "disabled" : ""}>−</button>
              ${p.maxQty
                ? `<input class="qty-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="${String(p.maxQty).length}" value="${q}" data-qty="${esc(p.id)}" aria-label="${esc(p.name)} 수량 (0~${p.maxQty})" />`
                : `<span>${q}</span>`}
              <button type="button" data-id="${esc(p.id)}" data-d="1" aria-label="담기">+</button>
            </div>`}
          </div>
        </article>`;
    }).join("");
  }
  $("#productList").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-id]");
    if (!b) return;
    const id = b.dataset.id;
    setQty(id, (cart[id] || 0) + Number(b.dataset.d));
    renderProducts();
  });
  const maxQty = (id) => productById[id]?.maxQty || 99;
  function setQty(id, n) {
    const q = Math.max(0, Math.min(maxQty(id), Math.floor(Number(n)) || 0));
    if (q) cart[id] = q; else delete cart[id];
    store.set("cookieCart", cart);
    renderSummary();
    return q;
  }
  // 수량 직접 입력 (maxQty 가 있는 상품, 예: 개인결제창 0~9999)
  $("#productList").addEventListener("focusin", (e) => { if (e.target.matches(".qty-input")) e.target.select(); });
  $("#productList").addEventListener("input", (e) => {
    const el = e.target;
    if (!el.matches(".qty-input")) return;
    const d = digits(el.value).replace(/^0+(?=\d)/, "");
    const q = setQty(el.dataset.qty, d || 0);
    if (d !== "" && String(q) !== el.value) el.value = q; // 숫자 외 문자 제거, 9999 넘으면 9999
    el.closest(".stepper").querySelector('[data-d="-1"]').disabled = q === 0;
  });
  $("#productList").addEventListener("change", (e) => { // 비워두고 나가면 0 으로 표시
    if (e.target.matches(".qty-input")) e.target.value = cart[e.target.dataset.qty] || 0;
  });
  $("#productList").addEventListener("keydown", (e) => { if (e.target.matches(".qty-input") && e.key === "Enter") e.target.blur(); });

  function renderSummary() {
    const sub = subtotal();
    const ship = isPickup() ? 0 : sub > 0 ? shippingFee(sub, false) : C.shipping.base;
    $("#cartCount").textContent = `쿠키 ${count()}개 담음`;
    $("#cartPrice").textContent = won(sub); // 배송비 제외, 쿠키 가격만
    $("#sumSubtotal").textContent = won(sub);
    $("#sumShipping").textContent = isPickup() ? "0원 (매장 픽업)" : sub >= C.shipping.freeOver ? "무료" : won(ship);
    $("#sumTotal").textContent = won(sub > 0 ? sub + ship : 0);
  }

  $("#goOrder").addEventListener("click", () => {
    if (!count()) return alert("쿠키를 먼저 담아주세요 🍪");
    showTab("order");
  });

  /* ---------- 택배 발송일 / 픽업일 달력 ---------- */
  const WD = ["일", "월", "화", "수", "목", "금", "토"];
  const ymd = (d) => d.toISOString().slice(0, 10); // d 는 UTC 자정 기준 날짜
  const parseYmd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
  const shipLabel = (s) => { const d = parseYmd(s); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WD[d.getUTCDay()]})`; };
  function kstToday() { // 한국 시간 기준 오늘
    const k = new Date(Date.now() + 9 * 3600000);
    return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()));
  }
  const dateRule = () => (isPickup() ? C.pickup : C.shipDate);
  const dateWord = () => (isPickup() ? "픽업 날짜" : "택배 발송 날짜");
  // closeAt(한국 시간 "YYYY-MM-DD HH:mm")이 지나면 마감 → 고를 수 있는 날짜 없음
  const kstNow = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 16).replace("T", " ");
  const isClosed = () => !!dateRule().closeAt && kstNow() >= dateRule().closeAt;
  function shipRange() {
    if (isClosed()) return { first: "9999-12-31", last: dateRule().lastDate };
    const first = ymd(addDays(kstToday(), dateRule().leadDays));
    const from = dateRule().firstDate; // 이 날짜보다 빠른 날은 못 고름
    return { first: from && from > first ? from : first, last: dateRule().lastDate };
  }
  let shipDate = "";

  function renderCalendar() {
    const { first, last } = shipRange();
    const closedDays = dateRule().closedDays || [];
    const closed = (s) => closedDays.includes(parseYmd(s).getUTCDay());
    if (shipDate && (shipDate < first || shipDate > last || closed(shipDate))) shipDate = "";
    const lastD = parseYmd(last);
    const y = lastD.getUTCFullYear(), m = lastD.getUTCMonth();
    const startWd = new Date(Date.UTC(y, m, 1)).getUTCDay();
    const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    let cells = WD.map((w, i) => `<div class="cal-wd ${i === 0 ? "sun" : i === 6 ? "sat" : ""}">${w}</div>`).join("");
    cells += "<div></div>".repeat(startWd);
    for (let day = 1; day <= days; day++) {
      const s = ymd(new Date(Date.UTC(y, m, day)));
      const wd = (startWd + day - 1) % 7;
      const on = s >= first && s <= last && !closedDays.includes(wd);
      const cls = ["cal-day", wd === 0 ? "sun" : wd === 6 ? "sat" : "", on ? "on" : "", s === shipDate ? "sel" : ""].join(" ");
      cells += on
        ? `<button type="button" class="${cls}" data-date="${s}" aria-pressed="${s === shipDate}" aria-label="${shipLabel(s)} ${isPickup() ? "픽업" : "발송"}">${day}</button>`
        : `<span class="${cls}" aria-hidden="true">${day}</span>`;
    }
    $("#shipCal").innerHTML = `<div class="cal-title">${y}년 ${m + 1}월</div><div class="cal-grid">${cells}</div>`;
    const open = $$("#shipCal button[data-date]").map((b) => b.dataset.date);
    const picked = $("#shipPicked");
    picked.classList.toggle("done", !!shipDate);
    picked.classList.remove("need");
    $("#shipCard").classList.remove("need");
    const word = isPickup() ? "픽업일" : "발송일";
    picked.innerHTML = !open.length
      ? isClosed() ? (isPickup() ? "매장 픽업 주문이 마감되었어요." : "택배 주문이 마감되었어요.")
        : `지금은 선택할 수 있는 ${word}이 없어요.`
      : shipDate
        ? `선택한 ${word}: <b>${shipLabel(shipDate)}</b>`
        : `${word}을 선택해 주세요 (${shipLabel(open[0])} ~ ${shipLabel(open[open.length - 1])}${closedDays.length ? ", 토·일 제외" : ""})`;
  }
  $("#shipCal").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-date]");
    if (!b) return;
    shipDate = b.dataset.date; // 하루만 선택 (다시 고르면 바뀜)
    renderCalendar();
  });

  /* ---------- 받는 방법 (택배 / 매장 픽업) ---------- */
  const mapUrl = "https://map.naver.com/p/search/" + encodeURIComponent(C.pickup.mapQuery || C.pickup.place);
  const pickupPlaceHtml = `<b>📍 픽업 장소</b> ${esc(C.pickup.place)} <a href="${mapUrl}" target="_blank" rel="noopener">지도 보기 ›</a>`;
  function applyMethod() {
    $$(".method-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.method === method);
      b.setAttribute("aria-pressed", String(b.dataset.method === method));
    });
    $("#pickupInfo").innerHTML = pickupPlaceHtml;
    $("#pickupInfo").hidden = !isPickup();
    $("#addrBlock").hidden = isPickup();
    $("#pickupTimeBox").hidden = !isPickup();
    $("#oShipNote").hidden = isPickup();
    $("#dateTitle").textContent = isPickup() ? "🏠 픽업 날짜" : "🚚 택배 발송 날짜";
    $("#dateHelp").innerHTML = isPickup()
      ? "픽업할 날짜를 <b>하루</b> 고르고, 아래에 <b>픽업 시간</b>을 적어 주세요."
      : "원하는 발송일을 <b>하루</b> 골라주세요. (토·일 발송 없음) 발송 후 <b>1~2일 뒤</b> 도착해요.";
  }
  $("#methodCard").addEventListener("click", (e) => {
    const b = e.target.closest(".method-btn");
    if (!b || b.dataset.method === method) return;
    method = b.dataset.method;
    renderSummary();
    renderOrder();
  });
  $("#pickupTime").addEventListener("input", (e) => {
    e.target.classList.remove("need");
    $("#shipCard").classList.remove("need");
  });

  /* ---------- ② 주문하기 ---------- */
  const form = $("#orderForm");
  function currentJeju() { return isJeju(form.zip.value, form.address.value); }

  function renderOrder() {
    $("#orderDone").hidden = true;
    form.hidden = false;
    $("#submitBox").hidden = false;
    $("#shipCard").hidden = false;
    $("#methodCard").hidden = false;
    applyMethod();
    renderCalendar();
    const list = items();
    $("#orderItems").innerHTML = list.length
      ? list.map((i) => `<li><span>${esc(i.name)} × ${i.qty}</span><span>${won(i.price * i.qty)}</span></li>`).join("")
      : `<li class="empty">담은 쿠키가 없어요. ① 쿠키 고르기에서 담아주세요.</li>`;
    const sub = subtotal();
    const ship = shippingFee(sub, currentJeju());
    $("#oSubtotal").textContent = won(sub);
    $("#oShipping").textContent = isPickup() ? "0원 (매장 픽업)" : sub >= C.shipping.freeOver ? "무료" : won(ship) + (currentJeju() && ship ? " (제주)" : "");
    $("#oTotal").textContent = won(sub + ship);
  }

  // 전화번호 자동 하이픈
  function formatPhone(input) {
    input.addEventListener("input", () => {
      const d = digits(input.value).slice(0, 11);
      input.value = d.length < 4 ? d : d.length < 8 ? `${d.slice(0, 3)}-${d.slice(3)}` : `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`;
    });
  }
  formatPhone(form.phone);
  formatPhone($("#trackForm").phone);
  formatPhone($("#checkForm").phone);

  // 주소 찾기 (카카오 우편번호 서비스, 무료)
  $("#findAddr").addEventListener("click", () => {
        const Postcode = window.kakao?.Postcode || window.daum?.Postcode;
    if (!Postcode) return alert("주소 검색을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
    new Postcode({
      oncomplete(data) {
        form.zip.value = data.zonecode;
        form.address.value = data.roadAddress || data.jibunAddress;
        form.addressDetail.focus();
        renderOrder();
      },
    }).open();
  });

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); alert("복사했어요!\n" + text); }
    catch { prompt("아래 내용을 복사해 주세요", text); }
  }
  const bankText = `${C.bank.name} ${C.bank.number} ${C.bank.holder}`;
  $("#copyBank").addEventListener("click", () => copy(bankText));
  $("#copyBank2").addEventListener("click", () => copy(bankText));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("#formError");
    const f = Object.fromEntries(new FormData(form));
    renderCalendar(); // 날짜가 지나 선택이 무효가 됐는지 다시 확인
    const pickupTime = $("#pickupTime").value.trim();
    const NO_DATE = `${dateWord()}를 선택해 주세요.`;
    const NO_TIME = "픽업 시간을 적어 주세요.";
    const problem =
      !count() ? "담은 쿠키가 없어요." :
      isClosed() ? (isPickup() ? "매장 픽업 주문이 마감되었어요." : "택배 주문이 마감되었어요.") :
      !shipDate ? NO_DATE :
      isPickup() && !pickupTime ? NO_TIME :
      !f.name.trim() ? "이름(입금자 성명)을 입력해 주세요." :
      !/^01\d{8,9}$/.test(digits(f.phone)) ? "전화번호를 정확히 입력해 주세요." :
      !isPickup() && (!f.zip || !f.address) ? "주소 찾기로 주소를 입력해 주세요." :
      !isPickup() && !f.addressDetail.trim() && !confirm("상세 주소 없이 주문할까요?") ? " " : "";
    err.hidden = !problem.trim();
    err.textContent = problem;
    if (problem === NO_DATE) {
      $("#shipCard").classList.add("need");
      $("#shipPicked").classList.add("need");
      $("#shipPicked").innerHTML = `⚠️ <b>${dateWord()}를 먼저 선택해 주세요!</b><br />위 달력에서 초록색 날짜를 하루 눌러 주세요.`;
      $("#shipCard").scrollIntoView({ behavior: "smooth", block: "center" });
    }
    if (problem === NO_TIME) {
      $("#shipCard").classList.add("need");
      $("#pickupTime").classList.add("need");
      $("#pickupTime").scrollIntoView({ behavior: "smooth", block: "center" });
      $("#pickupTime").focus({ preventScroll: true });
    }
    if (problem) return;

    const sub = subtotal();
    const payload = {
      action: "order",
      name: f.name.trim(),
      phone: f.phone,
      method,
      pickupTime: isPickup() ? pickupTime : "",
      zip: isPickup() ? "" : f.zip,
      address: isPickup() ? "" : f.address,
      addressDetail: isPickup() ? "" : f.addressDetail.trim(),
      request: f.request.trim(),
      items: items().map((i) => ({ id: i.id, name: i.name, qty: i.qty })),
      expectedTotal: sub + shippingFee(sub, currentJeju()),
      shipDate,
    };

    const btn = $("#submitOrder");
    btn.disabled = true; btn.textContent = "주문 접수 중…";
    try {
      const res = await api(payload);
      if (!res.ok) throw new Error(res.error || "주문 접수에 실패했어요.");
      cart = {}; store.set("cookieCart", cart);
      renderProducts(); renderSummary();
      form.reset();
      $("#doneId").textContent = res.orderId;
      $("#doneBank").textContent = bankText;
      $("#doneName").textContent = payload.name;
      $("#doneName2").textContent = `'${payload.name}'`;
      $("#doneTotal").textContent = won(res.total);
      $("#doneShipLabel").textContent = isPickup() ? "픽업 날짜" : "택배 발송일";
      $("#doneShip").textContent = shipLabel(payload.shipDate) + (isPickup() ? ` ${payload.pickupTime}` : "");
      $("#donePickup").innerHTML = pickupPlaceHtml;
      $("#donePickup").hidden = !isPickup();
      shipDate = "";
      $("#pickupTime").value = "";
      $("#shipCard").hidden = true;
      $("#methodCard").hidden = true;
      form.hidden = true;
      $("#submitBox").hidden = true;
      $("#orderDone").hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (ex) {
      err.hidden = false;
      err.textContent = ex.message;
    } finally {
      btn.disabled = false; btn.textContent = "주문하기";
    }
  });
  $("#newOrder").addEventListener("click", () => showTab("shop"));

  /* ---------- ③ 주문 확인 ---------- */
  const STATUS = { 입금대기: ["wait", "입금 대기"], 입금확인: ["ok", "예약 확정"], 발송완료: ["ok", "발송 완료"] };
  const dayLabel = (s) => (/^\d{4}-\d{2}-\d{2}/.test(s || "") ? shipLabel(s.slice(0, 10)) : s || "");
  let checkOrders = [];

  function checkCardHtml(o) {
    const pickup = o.method === "픽업";
    const [cls, label] = STATUS[o.status] || ["", o.status];
    const confirmed = o.status !== "입금대기";
    const day = dayLabel(o.shipDate);
    const row = (k, v) => `<div class="row"><span>${k}</span><span>${v}</span></div>`;
    const banner = confirmed
      ? `<div class="check-banner ok"><strong>🎉 예약 주문이 확정되었습니다.</strong>
           <p>${o.status === "발송완료" ? "쿠키가 발송되었어요! 송장번호는 ④ 택배 조회에서 확인할 수 있어요."
             : pickup ? `입금이 확인되었어요. <b>${esc(day)} ${esc(o.pickupTime)}</b>에 매장에서 만나요!`
             : `입금이 확인되었어요. <b>${esc(day)}</b>에 발송해 드릴게요.`}</p></div>`
      : `<div class="check-banner wait"><strong>⏳ 아직 입금 전이에요</strong>
           <p>아래 계좌로 <b>${won(o.total)}</b>을 입금해 주세요. 입금이 확인되면 예약이 확정돼요.</p></div>
         <div class="bank">
           <div><strong>${esc(bankText)}</strong><br /><small>입금자명 <b>${esc(o.name)}</b> · 금액 <b>${won(o.total)}</b></small></div>
           <button type="button" class="btn small ghost" data-copy="${esc(bankText)}">복사</button>
         </div>
         <div class="name-warning" role="note">
           <strong>⚠️ 꼭 '${esc(o.name)}' 이름으로 입금해 주세요</strong>
           <p>입금자명과 금액이 주문 내용과 <b>정확히 같아야</b> 입금이 확인돼요.</p>
         </div>`;
    const orderSec = `<div class="check-sec"><h4>🍪 주문 내역</h4>
        ${row("주문 상품", esc(o.items))}
        ${o.subtotal !== undefined && o.subtotal !== "" ? row("상품 금액", won(o.subtotal)) : ""}
        ${row("배송비", pickup ? "0원 (매장 픽업)" : Number(o.shipping) ? won(o.shipping) : "무료")}
        ${row("<b>총 금액</b>", `<b>${won(o.total)}</b>`)}
        ${row(pickup ? "픽업 날짜" : "택배 발송일", `<b>${esc(day)}${pickup ? " " + esc(o.pickupTime) : ""}</b>`)}
        ${pickup ? row("픽업 장소", esc(C.pickup.place)) : ""}
        ${row("주문 일시", esc(o.date))}
      </div>`;
    const infoSec = !confirmed ? "" : `<div class="check-sec"><h4>🙋 주문자 정보</h4>
        ${row("이름", esc(o.name))}
        ${row("전화번호", esc(o.phone))}
        ${pickup ? row("픽업 시간", esc(o.pickupTime)) : row("주소", esc((o.zip ? `(${o.zip}) ` : "") + o.address))}
        ${row("요청 사항", esc(o.request) || "-")}
      </div>
      <p class="edit-note">주문자 정보 변경이 필요하면 카카오톡 채널로 연락 남겨주세요.</p>`;
    return `<div class="card check-item" data-order="${esc(o.orderId)}">
        <h3><span>주문번호 ${esc(o.orderId)}</span><span class="status ${cls}">${esc(label)}</span></h3>
        ${banner}${orderSec}${infoSec}
      </div>`;
  }

  function renderCheck() {
    const out = $("#checkResult");
    out.innerHTML = checkOrders.length
      ? checkOrders.map(checkCardHtml).join("")
      : `<div class="card muted">주문 내역이 없어요. 주문할 때 적은 이름과 전화번호가 맞는지 확인해 주세요.</div>`;
  }

  $("#checkForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const err = $("#checkError");
    const out = $("#checkResult");
    if (!f.name.trim() || digits(f.phone).length < 10) {
      err.hidden = false; err.textContent = "이름과 전화번호를 입력해 주세요."; return;
    }
    err.hidden = true;
    out.innerHTML = `<div class="card muted">조회 중…</div>`;
    try {
      const res = await api({ action: "lookup", name: f.name.trim(), phone: f.phone });
      if (!res.ok) throw new Error(res.error || "조회에 실패했어요.");
      checkOrders = res.orders;
      renderCheck();
    } catch (ex) {
      out.innerHTML = "";
      err.hidden = false; err.textContent = ex.message;
    }
  });

  $("#checkResult").addEventListener("click", (e) => {
    const c = e.target.closest("[data-copy]");
    if (c) copy(c.dataset.copy);
  });

  /* ---------- ④ 택배 조회 ---------- */
  $("#trackForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const err = $("#trackError");
    const out = $("#trackResult");
    if (!f.name.trim() || digits(f.phone).length < 10) {
      err.hidden = false; err.textContent = "이름과 전화번호를 입력해 주세요."; return;
    }
    err.hidden = true;
    out.innerHTML = `<div class="card muted">조회 중…</div>`;
    try {
      const res = await api({ action: "track", name: f.name.trim(), phone: f.phone });
      if (!res.ok) throw new Error(res.error || "조회에 실패했어요.");
      if (!res.orders.length) { out.innerHTML = `<div class="card muted">주문 내역이 없어요. 이름과 전화번호를 확인해 주세요.</div>`; return; }
      out.innerHTML = res.orders.map((o) => `
        <div class="card track-item">
          <h3>주문번호 ${esc(o.orderId)} <span class="status ${o.status === "입금대기" ? "wait" : ""}">${esc(o.status)}</span></h3>
          <div class="muted small">${esc(o.date)} · ${esc(o.items)}</div>
          <div class="small">총 ${won(o.total)}${o.shipDate && o.method !== "픽업" ? ` · 발송일 <b>${esc(o.shipDate)}</b>` : ""}</div>
          ${o.method === "픽업"
            ? `<div class="tracking-no small"><span>🏠 매장 픽업 · <b>${esc(o.shipDate)} ${esc(o.pickupTime)}</b><br />${esc(C.pickup.place)}</span></div>`
            : o.tracking
            ? `<div class="tracking-no"><span>로젠택배 <b>${esc(o.tracking)}</b></span><button type="button" class="btn small ghost" data-copy="${esc(o.tracking)}">복사</button></div>`
            : `<div class="tracking-no muted small">${o.status === "입금대기" ? "입금 확인 후 발송 준비가 시작돼요." : "발송 후 송장번호가 표시돼요."}</div>`}
        </div>`).join("");
    } catch (ex) {
      out.innerHTML = "";
      err.hidden = false; err.textContent = ex.message;
    }
  });
  $("#trackResult").addEventListener("click", (e) => {
    const b = e.target.closest("[data-copy]");
    if (b) copy(b.dataset.copy);
  });

  /* ---------- 서버 통신 ---------- */
  async function api(payload) {
    if (DEMO) return demoApi(payload);
    const r = await fetch(C.API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, // CORS 사전요청 없이 Apps Script 호출
      body: JSON.stringify(payload),
    });
    if (!r.ok) throw new Error("서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.");
    return r.json();
  }

  // API_URL 이 없을 때 화면 확인용
  function demoApi(p) {
    const orders = store.get("demoOrders", []);
    if (p.action === "order") {
      const orderId = "X" + String(orders.length + 1).padStart(4, "0");
      orders.push({
        orderId, name: p.name, phone: digits(p.phone), status: "입금대기", tracking: "",
        date: new Date().toLocaleString("ko-KR"), total: p.expectedTotal,
        shipDate: `${p.shipDate}(${WD[parseYmd(p.shipDate).getUTCDay()]})`,
        subtotal: p.items.reduce((s, i) => s + productById[i.id].price * i.qty, 0),
        zip: p.zip || "", address: p.method === "pickup" ? `매장 픽업 (${C.pickup.place})` : `${p.address} ${p.addressDetail}`.trim(), request: p.request,
        method: p.method === "pickup" ? "픽업" : "택배", pickupTime: p.pickupTime,
        items: p.items.map((i) => `${i.name} ×${i.qty}`).join(", "),
      });
      store.set("demoOrders", orders);
      return { ok: true, orderId, total: p.expectedTotal };
    }
    const mine = () => orders.filter((o) => o.name === p.name && digits(o.phone) === digits(p.phone));
    const detail = (o) => ({ ...o, shipping: o.total - (o.subtotal ?? o.total), status: o.tracking ? "발송완료" : o.status });
    if (p.action === "track") {
      return { ok: true, orders: mine().reverse().map((o) => ({ ...o, shipDate: dayLabel(o.shipDate) })) };
    }
    if (p.action === "lookup") return { ok: true, orders: mine().reverse().map(detail) };
    return { ok: false, error: "unknown action" };
  }

  renderProducts();
  renderSummary();
  // 주소 끝에 #track 을 붙이면 택배 조회 화면부터 열려요 (예: …/xmas-cookie/#track)
  // #check 를 붙이면 주문 확인 화면부터 열려요 (예: …/xmas-cookie/#check)
  // #pickup 을 붙이면 매장 픽업이 미리 선택된 채로 열려요 (예: …/xmas-cookie/#pickup)
  const tabFromHash = () => ({ "#track": "track", "#check": "check" }[location.hash] || "shop");
  showTab(tabFromHash());
  window.addEventListener("hashchange", () => {
    if (location.hash === "#pickup") { method = "pickup"; renderSummary(); }
    showTab(tabFromHash());
  });
})();

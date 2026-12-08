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
  function shippingFee(sub, jeju) {
    if (sub <= 0 || sub >= C.shipping.freeOver) return 0;
    return jeju ? C.shipping.jeju : C.shipping.base;
  }

  /* ---------- 기본 텍스트 ---------- */
  $("#shopName").textContent = C.shopName;
  $("#seasonTitle").textContent = C.seasonTitle;
  $("#seasonSubtitle").textContent = C.seasonSubtitle;
  $("#orderPeriod").textContent = C.orderPeriod;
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
              <span>${q}</span>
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
    const q = Math.max(0, Math.min(99, (cart[id] || 0) + Number(b.dataset.d)));
    if (q) cart[id] = q; else delete cart[id];
    store.set("cookieCart", cart);
    renderProducts();
    renderSummary();
  });

  function renderSummary() {
    const sub = subtotal();
    const ship = sub > 0 ? shippingFee(sub, false) : C.shipping.base;
    $("#cartCount").textContent = `쿠키 ${count()}개 담음`;
    $("#cartPrice").textContent = won(sub); // 배송비 제외, 쿠키 가격만
    $("#sumSubtotal").textContent = won(sub);
    $("#sumShipping").textContent = sub >= C.shipping.freeOver ? "무료" : won(ship);
    $("#sumTotal").textContent = won(sub > 0 ? sub + ship : 0);
  }

  $("#goOrder").addEventListener("click", () => {
    if (!count()) return alert("쿠키를 먼저 담아주세요 🍪");
    showTab("order");
  });

  /* ---------- ② 주문하기 ---------- */
  const form = $("#orderForm");
  function currentJeju() { return isJeju(form.zip.value, form.address.value); }

  function renderOrder() {
    $("#orderDone").hidden = true;
    form.hidden = false;
    $("#submitBox").hidden = false;
    const list = items();
    $("#orderItems").innerHTML = list.length
      ? list.map((i) => `<li><span>${esc(i.name)} × ${i.qty}</span><span>${won(i.price * i.qty)}</span></li>`).join("")
      : `<li class="empty">담은 쿠키가 없어요. ① 쿠키 고르기에서 담아주세요.</li>`;
    const sub = subtotal();
    const ship = shippingFee(sub, currentJeju());
    $("#oSubtotal").textContent = won(sub);
    $("#oShipping").textContent = sub >= C.shipping.freeOver ? "무료" : won(ship) + (currentJeju() && ship ? " (제주)" : "");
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
    const problem =
      !count() ? "담은 쿠키가 없어요." :
      !f.name.trim() ? "이름(입금자 성명)을 입력해 주세요." :
      !/^01\d{8,9}$/.test(digits(f.phone)) ? "전화번호를 정확히 입력해 주세요." :
      !f.zip || !f.address ? "주소 찾기로 주소를 입력해 주세요." :
      !f.addressDetail.trim() && !confirm("상세 주소 없이 주문할까요?") ? " " : "";
    err.hidden = !problem.trim();
    err.textContent = problem;
    if (problem) return;

    const sub = subtotal();
    const payload = {
      action: "order",
      name: f.name.trim(),
      phone: f.phone,
      zip: f.zip,
      address: f.address,
      addressDetail: f.addressDetail.trim(),
      request: f.request.trim(),
      items: items().map((i) => ({ id: i.id, name: i.name, qty: i.qty })),
      expectedTotal: sub + shippingFee(sub, currentJeju()),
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

  /* ---------- ③ 배송 조회 ---------- */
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
          <div class="small">총 ${won(o.total)}</div>
          ${o.tracking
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
        items: p.items.map((i) => `${i.name} ×${i.qty}`).join(", "),
      });
      store.set("demoOrders", orders);
      return { ok: true, orderId, total: p.expectedTotal };
    }
    if (p.action === "track") {
      return { ok: true, orders: orders.filter((o) => o.name === p.name && o.phone === digits(p.phone)).reverse() };
    }
    return { ok: false, error: "unknown action" };
  }

  renderProducts();
  renderSummary();
  showTab("shop");
})();

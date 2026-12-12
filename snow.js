/* 빨간 헤더에 눈이 내리고 → 바닥에 쌓이고 → 미니 눈사람이 만들어지는 효과 */
(function () {
  "use strict";
  const hero = document.querySelector(".hero");
  if (!hero || !window.HTMLCanvasElement) return;
  const cv = document.createElement("canvas");
  cv.className = "hero-snow";
  cv.setAttribute("aria-hidden", "true");
  hero.prepend(cv);
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  const COL = 3;        // 쌓인 눈 높이를 3px 간격으로 기록
  const MAX_PILE = 13;  // 쌓이는 눈 최대 높이(px)
  // 눈사람 만들기 순서 (눈이 내리기 시작하고 몇 초 뒤에)
  const STEP = { body: [2.5, 4.5], mid: [4.5, 5.8], head: [5.8, 6.8], face: [6.8, 7.6], deco: [7.6, 8.8] };

  let W = 0, H = 0, dpr = 1, t = 0;
  let pile = [], cap = [], flakes = [];
  let man = null; // { x, s } 눈사람 위치·크기

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const prog = ([a, b]) => clamp((t - a) / (b - a), 0, 1);
  const easeBack = (p) => { const c = 1.6; return p === 0 ? 0 : 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };

  function newFlake(anywhere) {
    const r = rand(0.8, 2.6);
    return { x: rand(0, W), y: anywhere ? rand(-H, H) : rand(-20, -4), r, vy: 16 + r * 11 + rand(0, 10), vx: rand(-5, 5), ph: rand(0, 6.3), sw: rand(4, 12) };
  }

  const pileAt = (x) => pile[clamp(Math.round(x / COL), 0, pile.length - 1)] || 0;

  function addSnow(x, r) {
    const i0 = Math.round(x / COL);
    for (let k = -4; k <= 4; k++) {
      const i = i0 + k;
      if (i < 0 || i >= pile.length) continue;
      pile[i] = Math.min(cap[i], pile[i] + r * 0.55 * (1 - Math.abs(k) / 5));
    }
  }

  // 글자와 겹치지 않는 오른쪽 아래 자리에 눈사람 크기 정하기
  function placeSnowman() {
    const box = hero.getBoundingClientRect();
    const x = W - clamp(W * 0.11, 34, 90);
    let s = clamp(W / 330, 0.85, 1.3);
    const half = 16 * s;
    let textBottom = 0;
    hero.querySelectorAll("h1, p").forEach((el) => {
      const rg = document.createRange();
      rg.selectNodeContents(el);
      for (const r of rg.getClientRects()) {
        if (r.right - box.left > x - half - 6 && r.left - box.left < x + half + 6) textBottom = Math.max(textBottom, r.bottom - box.top);
      }
    });
    const room = H - MAX_PILE * 0.5 - textBottom - 6; // 눈사람이 쓸 수 있는 높이
    s = Math.min(s, room / 58);
    man = s >= 0.55 ? { x, s } : null;
  }

  function resize() {
    const w = hero.clientWidth, h = hero.clientHeight;
    if (!w || !h) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== W || h !== H) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      const n = Math.ceil(w / COL) + 2, old = pile;
      pile = Array.from({ length: n }, (_, i) => (old.length ? old[Math.min(old.length - 1, Math.floor((i * old.length) / n))] : 0));
      cap = Array.from({ length: n }, (_, i) => MAX_PILE * (0.72 + 0.18 * Math.sin(i * 0.11) + 0.1 * Math.sin(i * 0.37 + 1)));
      W = w; H = h;
      const target = Math.round(clamp((W * H) / 2600, 30, 110));
      while (flakes.length < target) flakes.push(newFlake(true));
      flakes.length = target;
    }
    placeSnowman();
  }

  /* ---------- 그리기 ---------- */
  function drawFlakes() {
    for (const [alpha, big] of [[0.7, false], [0.95, true]]) {
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.beginPath();
      for (const f of flakes) {
        if ((f.r > 1.7) !== big) continue;
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  function drawPile() {
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H - pile[0]);
    for (let i = 1; i < pile.length - 1; i++) {
      const x = i * COL, y = H - pile[i];
      const nx = (i + 1) * COL, ny = H - pile[i + 1];
      ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    ctx.lineTo(W, H - pile[pile.length - 1]);
    ctx.lineTo(W, H);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, H - MAX_PILE, 0, H);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(1, "#e9eff4");
    ctx.fillStyle = g;
    ctx.fill();
  }

  function ball(x, y, r) {
    if (r <= 0.3) return;
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(1, "#e4ebf1");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };

  function drawSnowman() {
    if (!man) return;
    const { x, s } = man;
    const pb = easeBack(prog(STEP.body)), pm = easeBack(prog(STEP.mid)), ph = easeBack(prog(STEP.head));
    const pf = prog(STEP.face), pd = prog(STEP.deco);
    if (pb <= 0) return;
    const R1 = 12 * s, R2 = 8.8 * s, R3 = 6.6 * s;
    const ground = H - pileAt(x) * 0.75;
    const y1 = ground - R1 + 3 * s, y2 = y1 - R1 - R2 + 4 * s, y3 = y2 - R2 - R3 + 3.2 * s;
    const ink = "#2b2420";

    // 나뭇가지 팔 (몸통 뒤)
    if (pd > 0) {
      ctx.save();
      ctx.globalAlpha = pd;
      ctx.strokeStyle = "#5a3a1e";
      ctx.lineWidth = 1.5 * s;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x - R2 * 0.7, y2); ctx.lineTo(x - R2 - 8 * s, y2 - 6 * s);
      ctx.moveTo(x - R2 - 5 * s, y2 - 4 * s); ctx.lineTo(x - R2 - 6 * s, y2 - 8 * s);
      ctx.moveTo(x + R2 * 0.7, y2); ctx.lineTo(x + R2 + 8 * s, y2 - 5 * s);
      ctx.moveTo(x + R2 + 5 * s, y2 - 3.2 * s); ctx.lineTo(x + R2 + 8 * s, y2 - 1 * s);
      ctx.stroke();
      ctx.restore();
    }

    ball(x, y1, R1 * pb);
    ball(x, y2, R2 * pm);
    ball(x, y3, R3 * ph);

    if (pf > 0) {
      ctx.save();
      ctx.globalAlpha = pf;
      dot(x - 2.3 * s, y3 - 1.2 * s, 0.95 * s, ink);           // 눈
      dot(x + 2.3 * s, y3 - 1.2 * s, 0.95 * s, ink);
      ctx.fillStyle = "#f08a24";                                 // 당근 코
      ctx.beginPath();
      ctx.moveTo(x, y3 + 0.2 * s); ctx.lineTo(x + 5.5 * s, y3 + 1.3 * s); ctx.lineTo(x, y3 + 1.9 * s);
      ctx.closePath(); ctx.fill();
      for (let i = 0; i < 2; i++) dot(x, y2 - 1.5 * s + i * 4.2 * s, 0.9 * s, ink); // 단추
      dot(x, y1 - 3 * s, 0.9 * s, ink);
      ctx.restore();
    }

    if (pd > 0) {
      ctx.save();
      ctx.globalAlpha = pd;
      // 목도리
      ctx.fillStyle = "#1f5a3d";
      ctx.beginPath();
      ctx.ellipse(x, y2 - R2 + 1.6 * s, R3 * 1.05, 1.9 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x + 2 * s, y2 - R2 + 1.6 * s, 2.6 * s, 6 * s);
      ctx.fillStyle = "#d9a441";
      ctx.fillRect(x + 2 * s, y2 - R2 + 5.2 * s, 2.6 * s, 1.1 * s);
      // 초록 산타 모자
      const hy = y3 - R3 + 2 * s;
      ctx.fillStyle = "#1f5a3d";
      ctx.beginPath();
      ctx.moveTo(x - R3 * 0.95, hy);
      ctx.quadraticCurveTo(x - 1 * s, hy - 11 * s, x + 7.5 * s, hy - 7.5 * s);
      ctx.lineTo(x + R3 * 0.95, hy);
      ctx.closePath(); ctx.fill();
      dot(x + 7.5 * s, hy - 7.5 * s, 1.8 * s, "#ffffff");      // 방울
      ctx.fillStyle = "#ffffff";                                  // 털 테두리
      ctx.beginPath();
      ctx.ellipse(x, hy, R3 * 1.05, 1.7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawFlakes();
    drawSnowman();
    drawPile();
  }

  /* ---------- 움직이기 ---------- */
  function step(dt) {
    t += dt;
    const sway = Math.sin(t * 0.4) * 6; // 바람
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      f.y += f.vy * dt;
      f.x += (f.vx + sway + Math.sin(t * 1.4 + f.ph) * f.sw) * dt;
      if (f.x < -5) f.x += W + 10; else if (f.x > W + 5) f.x -= W + 10;
      if (f.y + f.r >= H - pileAt(f.x)) {
        addSnow(f.x, f.r);
        flakes[i] = newFlake(false);
      }
    }
    // 처음 몇 초는 바닥에 눈이 빨리 깔리도록
    if (t < 6) for (let i = 0; i < pile.length; i++) pile[i] = Math.min(cap[i], pile[i] + dt * 1.4);
    // 울퉁불퉁한 곳 살짝 고르기
    for (let i = 1; i < pile.length - 1; i++) pile[i] = pile[i] * 0.9 + (pile[i - 1] + pile[i + 1]) * 0.05;
  }

  let last = 0, raf = 0, visible = true;
  function frame(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    step(dt);
    draw();
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf && visible && !document.hidden && !reduce) { last = 0; raf = requestAnimationFrame(frame); } }

  resize();
  if (reduce) {
    // 움직임 줄이기 설정: 멈춘 눈 + 완성된 눈사람
    t = 99;
    pile = cap.map((c) => c * 0.85);
    draw();
  } else {
    start();
  }
  if (window.ResizeObserver) new ResizeObserver(() => { resize(); if (reduce) draw(); }).observe(hero);
  else window.addEventListener("resize", resize);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { placeSnowman(); if (reduce) draw(); });
  if (window.IntersectionObserver) {
    new IntersectionObserver((es) => { visible = es[0].isIntersecting; start(); }).observe(hero);
  }
  document.addEventListener("visibilitychange", start);
})();

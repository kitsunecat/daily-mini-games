(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const $score = document.getElementById('score');
  const $best = document.getElementById('best');
  const $lives = document.getElementById('lives');
  const $toast = document.getElementById('toast');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');

  const VH = 520;           // world units visible vertically

  let W = 0, H = 0, scale = 1, viewW = 300, oy = 0, dpr = 1;

  // ---------- state ----------
  let state = 'title';
  let camX = 0, t = 0;

  function resize() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    scale = Math.min(H / VH, W / 360); viewW = W / scale; oy = (H / scale - VH) * 0.4;
  }
  window.addEventListener('resize', resize);

  function start() {
    resize();
    state = 'play'; overlay.classList.add('hide');
  }

  // ---------- draw ----------
  function rr(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function drawBg() {
    const g = ctx.createLinearGradient(0, -oy, 0, VH);
    g.addColorStop(0, '#7fd0ff'); g.addColorStop(0.6, '#bfe8ff'); g.addColorStop(1, '#e8f6ff');
    ctx.fillStyle = g; ctx.fillRect(0, -oy - 1, viewW, H / scale + 2);
    // far floating islands (parallax)
    for (let layer = 0; layer < 2; layer++) {
      const f = layer ? 0.35 : 0.15, sz = layer ? 1 : 0.6;
      ctx.fillStyle = layer ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.55)';
      const off = camX * f, span = 260 * sz + 120;
      const i0 = Math.floor(off / span) - 1;
      for (let i = i0; i < i0 + viewW / span + 3; i++) {
        const h = Math.abs(Math.sin(i * 12.9898 + layer * 7) * 43758.5453) % 1;
        const x = i * span - off, y = 60 + h * 140 + layer * 40;
        rr(x, y, 90 * sz + h * 40, 26 * sz, 10); ctx.fill();
        rr(x + 20 * sz, y - 16 * sz, 50 * sz, 22 * sz, 10); ctx.fill();
      }
    }
    // void
    const bot = H / scale - oy;
    const v = ctx.createLinearGradient(0, VH - 70, 0, Math.max(VH, bot));
    v.addColorStop(0, 'rgba(40,60,120,0)'); v.addColorStop(1, 'rgba(30,40,90,.6)');
    ctx.fillStyle = v; ctx.fillRect(0, VH - 70, viewW, Math.max(70, bot - VH + 70));
  }

  function draw() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, dpr * scale * oy);
    drawBg();
  }

  let last = performance.now();
  function loop(now) {
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    t += dt; camX += 20 * dt;
    draw();
    requestAnimationFrame(loop);
  }

  // ---------- input ----------
  startBtn.addEventListener('click', start);

  resize();
  requestAnimationFrame(loop);
})();

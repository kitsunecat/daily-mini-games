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
  let plats = [], coins = [];
  let gen = null, camX = 0, t = 0;

  const PALS = [['#3fb6ff', '#1f7dc4'], ['#6ad86a', '#3a9a3e'], ['#ffb43f', '#c97b12'], ['#c07bff', '#8546c9'], ['#ff7fb4', '#c94a80']];

  function resize() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    scale = Math.min(H / VH, W / 360); viewW = W / scale; oy = (H / scale - VH) * 0.4;
  }
  window.addEventListener('resize', resize);

  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function addPlat(x, y, w, kind, extra) {
    const p = Object.assign({ x, y, w, h: 18, kind: kind || 'solid', bx: x, by: y, dx: 0, dy: 0, px: x, py: y,
      fallT: -1, vy: 0, pal: gen.pal }, extra || {});
    plats.push(p); return p;
  }
  function addCoin(x, y) { coins.push({ x, y, got: false }); }

  function nextY(dy) { return clamp(gen.y + dy, 180, 420); }

  function genSeg() {
    const d = Math.min(1, gen.seg / 45);
    gen.seg++;
    const dy = rnd(-70, 60), up = dy < -20;
    const gap = up ? rnd(50, 80 + 15 * d) : rnd(55, 95 + 30 * d);
    const y = nextY(dy), w = rnd(110 - 55 * d, 160 - 60 * d), x = gen.x + gap;
    addPlat(x, y, w);
    addCoin(gen.x + gap / 2, Math.min(gen.y, y) - 70);
    gen.x = x + w; gen.y = y;
  }

  function newGame() {
    plats = []; coins = [];
    gen = { x: 0, y: 350, seg: 0, pal: PALS[0] };
    addPlat(-60, 350, 320, 'cp');
    gen.x = 260;
    t = 0;
    camX = 40 - viewW * 0.35;
    while (gen.x < camX + viewW + 700) genSeg();
  }

  function start() {
    resize(); newGame();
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

  function drawPlat(p) {
    const x = p.x - camX, y = p.y;
    if (x > viewW + 20 || x + p.w < -20) return;
    let top = p.pal[0], side = p.pal[1];
    if (p.kind === 'cp') { top = '#e9eef7'; side = '#9aa7bd'; }
    if (p.kind === 'move') { top = '#a989ff'; side = '#6a4fcf'; }
    if (p.kind === 'pad') { top = '#b6ff5a'; side = '#6ab21f'; }
    if (p.kind === 'fall') { top = '#ffb35a'; side = '#c46c1a'; }
    let sx = 0;
    if (p.kind === 'fall' && p.fallT >= 0 && p.fallT < 0.4) sx = Math.sin(p.fallT * 90) * 2;
    ctx.fillStyle = side; rr(x + sx, y, p.w, p.h + 6, 4); ctx.fill();
    ctx.fillStyle = top; rr(x + sx, y, p.w, p.h, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x + sx + 3, y + 2, p.w - 6, 3);
    // studs
    ctx.fillStyle = 'rgba(0,0,0,.08)';
    for (let i = x + sx + 10; i < x + sx + p.w - 6; i += 16) { ctx.beginPath(); ctx.arc(i, y + 10, 3, 0, 7); ctx.fill(); }
    if (p.kind === 'pad') {
      ctx.fillStyle = '#2d6b00';
      const cx = x + p.w / 2, b = 0.5 + 0.5 * Math.sin(t * 8);
      ctx.beginPath(); ctx.moveTo(cx, y - 16 - b * 4); ctx.lineTo(cx - 9, y - 4 - b * 4); ctx.lineTo(cx + 9, y - 4 - b * 4); ctx.fill();
    }
  }

  function drawCoin(c) {
    if (c.got) return;
    const x = c.x - camX;
    if (x > viewW + 20 || x < -20) return;
    const sx = Math.abs(Math.cos(t * 3 + c.x * 0.05));
    ctx.fillStyle = '#e0a400';
    ctx.beginPath(); ctx.ellipse(x, c.y, 9 * sx + 1.5, 10, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd84a';
    ctx.beginPath(); ctx.ellipse(x, c.y, 7 * sx + 1, 8, 0, 0, 7); ctx.fill();
  }

  function draw() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, dpr * scale * oy);
    drawBg();
    for (const p of plats) drawPlat(p);
    for (const c of coins) drawCoin(c);
  }

  let last = performance.now();
  function loop(now) {
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    t += dt; camX += 20 * dt;
    if (gen) while (gen.x < camX + viewW + 700) genSeg();
    draw();
    requestAnimationFrame(loop);
  }

  // ---------- input ----------
  startBtn.addEventListener('click', start);

  resize();
  newGame(); // background scenery for the title screen
  requestAnimationFrame(loop);
})();

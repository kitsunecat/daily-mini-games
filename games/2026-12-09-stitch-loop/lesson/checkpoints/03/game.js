(() => {
  'use strict';
  const W = 360, H = 640;
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const $ = id => document.getElementById(id);
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start'), msgEl = $('msg');

  const COLORS = [
    { c: '#ff6b8b', d: '#c23d5e' }, // pink
    { c: '#4dabf7', d: '#1c6fb0' }, // blue
    { c: '#ffd43b', d: '#c99a06' }, // yellow
    { c: '#69db7c', d: '#2f9e44' }, // green
    { c: '#b197fc', d: '#7048c8' }, // purple
    { c: '#fff4e6', d: '#c9b49a' }, // cream
  ];

  // Belt geometry (logical px)
  const BX0 = 22, BY0 = 22, BX1 = 338, BY1 = 338;
  const SIDE = BX1 - BX0, PER = SIDE * 4;
  const GX = 44, GY = 44, GS = 272; // grid area
  const SPEED = 330; // px/s along belt

  let state = 'title';
  let N, grid, cs, level;

  // ---------- level generation ----------
  function rnd(n) { return Math.floor(Math.random() * n); }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function makePattern(n, k) {
    const cols = shuffle([0, 1, 2, 3, 4, 5]).slice(0, k);
    const type = rnd(5);
    const g = [];
    const h = (n - 1) / 2;
    const seedA = Math.random() * 6, seedB = Math.random() * 6;
    for (let r = 0; r < n; r++) {
      const row = [];
      for (let c = 0; c < n; c++) {
        let v;
        const dx = c - h, dy = r - h;
        if (type === 0) v = Math.floor(Math.max(Math.abs(dx), Math.abs(dy)) / 1.3); // square rings
        else if (type === 1) v = Math.floor(Math.hypot(dx, dy) / 1.4); // round rings
        else if (type === 2) v = Math.floor((r + c) / 2.2); // diagonal stripes
        else if (type === 3) v = Math.floor(Math.abs(dx) / 1.6) + Math.floor(Math.abs(dy) / 2.4); // diamond-ish
        else v = Math.floor((Math.sin(dx * 0.7 + seedA) + Math.cos(dy * 0.7 + seedB) + 2) * 1.2); // waves
        row.push(cols[((v % k) + k) % k]);
      }
      g.push(row);
    }
    return g;
  }

  function buildLevel() {
    N = Math.min(7 + level, 12);
    const k = Math.min(2 + level, 5);
    grid = makePattern(N, k);
    cs = GS / N;
  }

  function startGame() {
    level = 1;
    buildLevel();
    state = 'play';
    overlay.classList.add('hide');
  }

  function cellCenter(r, c) { return { x: GX + (c + 0.5) * cs, y: GY + (r + 0.5) * cs }; }

  function update(dt) {
  }

  // ---------- drawing ----------
  let scale = 1, offX = 0, offY = 0, dpr = 1;
  function resize() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.round(r.width * dpr);
    cv.height = Math.round(r.height * dpr);
    scale = Math.min(r.width / W, r.height / H);
    offX = (r.width - W * scale) / 2;
    offY = (r.height - H * scale) / 2;
  }
  window.addEventListener('resize', resize);

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStitch(x, y, s, col) {
    const C = COLORS[col];
    const w = s * 0.26, h = s * 0.46;
    for (const sgn of [-1, 1]) {
      ctx.save();
      ctx.translate(x + sgn * s * 0.18, y);
      ctx.rotate(sgn * -0.5);
      ctx.fillStyle = C.d;
      ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.c;
      ctx.beginPath(); ctx.ellipse(-sgn * w * 0.12, -h * 0.08, w * 0.72, h * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function draw(time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, offX * dpr, offY * dpr);
    if (!grid) return;

    // belt
    ctx.fillStyle = '#2a1f2e';
    rr(BX0 - 16, BY0 - 16, SIDE + 32, SIDE + 32, 22); ctx.fill();
    ctx.strokeStyle = '#5a4560'; ctx.lineWidth = 20;
    ctx.strokeRect(BX0, BY0, SIDE, SIDE);
    ctx.save();
    ctx.setLineDash([6, 10]);
    ctx.lineDashOffset = -(time / 1000 * SPEED) % 16;
    ctx.strokeStyle = '#7d6585'; ctx.lineWidth = 2;
    ctx.strokeRect(BX0, BY0, SIDE, SIDE);
    ctx.restore();
    // entry marker
    ctx.fillStyle = '#ff8fab';
    ctx.beginPath(); ctx.moveTo(BX0 - 8, BY1 + 14); ctx.lineTo(BX0 + 8, BY1 + 14); ctx.lineTo(BX0, BY1 + 4); ctx.fill();

    // fabric
    ctx.fillStyle = '#f3e6da';
    rr(GX - 6, GY - 6, GS + 12, GS + 12, 8); ctx.fill();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const v = grid[r][c];
      const p = cellCenter(r, c);
      if (v >= 0) drawStitch(p.x, p.y, cs, v);
    }
  }

  // ---------- input ----------
  startBtn.addEventListener('click', startGame);

  // ---------- loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw(now);
    requestAnimationFrame(frame);
  }
  resize();
  level = 1;
  buildLevel();
  requestAnimationFrame(frame);
})();

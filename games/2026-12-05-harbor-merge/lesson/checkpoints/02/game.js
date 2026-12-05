(() => {
  'use strict';
  const COLS = 6, ROWS = 7;

  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const scoreEl = $('score'), timeEl = $('time'), bestEl = $('best');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start'), toast = $('toast');

  let W = 0, H = 0, cell = 0, bx = 0, by = 0, ox = 0, oy = 0, ow = 0, oh = 0, ey = 0;
  let lastT = 0;

  function resize() {
    const r = cv.getBoundingClientRect();
    W = r.width; H = r.height;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cell = Math.floor(Math.min((W - 16) / COLS, (H - 20) / (ROWS + 2.1)));
    const bw = cell * COLS;
    bx = Math.round((W - bw) / 2);
    oh = Math.round(cell * 1.45 + Math.max(0, Math.min(cell * 0.45, (H - 20 - cell * (ROWS + 2.1)) * 0.5))); ow = bw; ox = bx;
    const total = oh + 8 + cell * ROWS + 8 + cell * 0.5;
    oy = Math.round(Math.max(6, (H - total) / 2));
    by = oy + oh + 8;
    ey = by + cell * ROWS + 8;
  }
  window.addEventListener('resize', resize);

  // ---- drawing ----
  function rrect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    // board
    rrect(bx - 4, by - 4, cell * COLS + 8, cell * ROWS + 8, 12);
    ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fill();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const x = bx + c * cell, y = by + r * cell;
      rrect(x + 2, y + 2, cell - 4, cell - 4, 8);
      ctx.fillStyle = (r + c) % 2 ? 'rgba(255,255,255,.09)' : 'rgba(255,255,255,.05)'; ctx.fill();
    }
  }

  function loop(t) {
    const dt = Math.min(0.05, (t - (lastT || t)) / 1000); lastT = t;
    draw(dt);
    requestAnimationFrame(loop);
  }

  function start() {
    overlay.classList.add('hide');
  }

  startBtn.addEventListener('click', start);
  resize();
  requestAnimationFrame(loop);
})();

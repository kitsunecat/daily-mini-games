(() => {
  'use strict';
  const W = 360, H = 640;
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const $ = id => document.getElementById(id);
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start'), msgEl = $('msg');

  // Belt geometry (logical px)
  const BX0 = 22, BY0 = 22, BX1 = 338, BY1 = 338;
  const SIDE = BX1 - BX0, PER = SIDE * 4;
  const GX = 44, GY = 44, GS = 272; // grid area
  const SPEED = 330; // px/s along belt

  let state = 'title';

  function startGame() {
    state = 'play';
    overlay.classList.add('hide');
  }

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

  function draw(time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, offX * dpr, offY * dpr);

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
  requestAnimationFrame(frame);
})();

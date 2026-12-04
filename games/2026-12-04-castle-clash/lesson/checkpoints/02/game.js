(() => {
  'use strict';
  // ---- 定数 ----
  const W = 360, H = 560, RIVER = 280, BRIDGES = [80, 280];

  // ---- DOM ----
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d'), stage = $('stage');
  const elScore = $('score'), elTime = $('time'), elBest = $('best'), elRound = $('round'), elCrowns = $('crowns');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');
  const handEl = $('hand'), nextEl = $('next-card'), elixFill = $('elixir-fill'), elixNum = $('elixir-num'), toastEl = $('toast');

  // ---- 状態 ----
  let state = 'title'; // title | play | between | over
  let scale = 1, dpr = 1;

  // ---- レイアウト ----
  function resize() {
    const sw = stage.clientWidth, sh = stage.clientHeight;
    scale = Math.min(sw / W, sh / H);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.floor(W * scale), ch = Math.floor(H * scale);
    cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    cv.style.left = Math.floor((sw - cw) / 2) + 'px'; cv.style.top = Math.floor((sh - ch) / 2) + 'px';
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    draw();
  }
  window.addEventListener('resize', resize);

  function start() {
    if (state === 'play') return;
    state = 'play';
    overlay.classList.add('hide');
  }

  // ---- 入力 ----
  startBtn.addEventListener('click', start);
  window.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && state !== 'play') { e.preventDefault(); start(); return; }
  });

  // ---- 描画 ----
  function draw() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    // 地面
    ctx.fillStyle = '#5fae4e'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#58a448';
    for (let y = 0; y < H; y += 20) for (let x = (y / 20 % 2) * 20; x < W; x += 40) ctx.fillRect(x, y, 20, 20);
    // 道
    ctx.fillStyle = '#c8b58a';
    for (const bx of BRIDGES) { ctx.fillRect(bx - 9, 105, 18, 350); }
    ctx.fillRect(80, 40, 200, 14); ctx.fillRect(80, 508, 200, 14);
    // 川と橋
    ctx.fillStyle = '#3f8fd6'; ctx.fillRect(0, RIVER - 14, W, 28);
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    const ph = (performance.now() / 600) % 1;
    for (let x = -40; x < W; x += 40) ctx.fillRect(x + ph * 40, RIVER - 4, 16, 2);
    for (const bx of BRIDGES) {
      ctx.fillStyle = '#8a5f34'; ctx.fillRect(bx - 16, RIVER - 18, 32, 36);
      ctx.fillStyle = '#a8763f'; for (let i = 0; i < 6; i++) ctx.fillRect(bx - 16, RIVER - 18 + i * 6, 32, 4);
    }
  }

  // ---- ループ ----
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    draw();
    requestAnimationFrame(loop);
  }

  resize();
  requestAnimationFrame(loop);
})();

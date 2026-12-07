(() => {
  'use strict';

  // ---- 定数 ----
  const W = 360;          // ワールドの横幅（この幅を画面幅に合わせて拡大縮小）

  // ---- 要素 ----
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const comboEl = document.getElementById('combo');

  // ---- 画面サイズ ----
  let cssW = 360, cssH = 640, scale = 1, viewH = 640, dpr = 1;
  function resize() {
    const r = stage.getBoundingClientRect();
    cssW = Math.max(1, r.width); cssH = Math.max(1, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    scale = cssW / W;
    viewH = cssH / scale;
  }
  window.addEventListener('resize', resize);
  resize();

  function startGame() {
    resize();
    overlay.classList.add('hide');
  }

  // ---- 入力 ----
  startBtn.addEventListener('click', (e) => { e.stopPropagation(); startGame(); });

  // ---- 描画 ----
  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, viewH);
    g.addColorStop(0, 'hsl(230,45%,14%)');
    g.addColorStop(1, 'hsl(245,40%,20%)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, viewH);
    // 星
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 40; i++) {
      const x = (i * 97) % W;
      const yy = (i * 173) % (viewH + 40) - 20;
      ctx.fillRect(x, yy, (i % 3) + 1, (i % 3) + 1);
    }
  }

  function render() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    drawBackground();
  }

  // ---- ループ ----
  let last = performance.now();
  function loop(now) {
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.1) dt = 0.1;
    render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();

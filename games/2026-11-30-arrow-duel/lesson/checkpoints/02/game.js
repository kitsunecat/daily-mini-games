(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stageEl = document.getElementById('stage');
  const scoreEl = document.getElementById('score');
  const stageNoEl = document.getElementById('stage-no');
  const bestEl = document.getElementById('best');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');
  const toastEl = document.getElementById('toast');

  const W = 400;            // 論理幅

  let H = 700, scale = 1, dpr = 1;

  let state = 'title'; // title, aim, fly, enemyAim, clear, over
  let groundY = 600;
  let lastTime = 0;

  function resize() {
    const r = stageEl.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(r.width * dpr);
    cv.height = Math.round(r.height * dpr);
    scale = r.width / W;
    H = r.height / scale;
    groundY = H - 70;
  }

  // ---- 進行 ----
  function startGame() {
    overlay.classList.add('hide');
  }

  // ---- 更新 ----
  function update(dt) {
    // ステップ5から中身を書いていく
  }

  // ---- 描画 ----
  function drawBg() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#24435c'); g.addColorStop(0.6, '#e9a46b'); g.addColorStop(1, '#f6c98a');
    ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);
    // 山
    ctx.fillStyle = 'rgba(40,60,80,.45)';
    ctx.beginPath(); ctx.moveTo(-20, groundY);
    for (let x = -20; x <= W + 20; x += 20) ctx.lineTo(x, groundY - 90 - Math.sin(x * 0.021) * 40 - Math.sin(x * 0.053) * 18);
    ctx.lineTo(W + 20, groundY); ctx.fill();
    // 地面
    ctx.fillStyle = '#5b8c3e'; ctx.fillRect(-20, groundY, W + 40, 10);
    ctx.fillStyle = '#6b4a2b'; ctx.fillRect(-20, groundY + 10, W + 40, H - groundY + 20);
  }

  function render() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    drawBg();
  }

  function loop(t) {
    const dt = Math.min(0.033, (t - lastTime) / 1000 || 0);
    lastTime = t;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // ---- 入力 ----
  window.addEventListener('keydown', e => {
    if (!overlay.classList.contains('hide')) {
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startGame(); }
      return;
    }
  });

  startBtn.addEventListener('click', startGame);
  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(loop);
})();

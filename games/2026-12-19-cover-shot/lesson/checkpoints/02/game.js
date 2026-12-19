(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const ui = {
    wave: $('wave'), score: $('score'), best: $('best'), hp: $('hp'), remain: $('remain'),
    ammo: $('ammo'), status: $('status'), overlay: $('overlay'), title: $('ov-title'),
    text: $('ov-text'), start: $('start')
  };

  let W = 0, H = 0, dpr = 1;
  function resize() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  let last = 0;

  // ---- 更新 ----
  function update(dt) {
    // ゲームの状態を dt 秒ぶん進める（中身はステップ4から）
  }

  // ---- 描画 ----
  function drawScene() {
    // 空と壁
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#f2a65a'); g.addColorStop(0.35, '#c46a3c'); g.addColorStop(0.36, '#6b4a3a'); g.addColorStop(1, '#3b2a22');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 夕日
    ctx.fillStyle = 'rgba(255,230,160,.55)';
    ctx.beginPath(); ctx.arc(W * 0.5, H * 0.09, H * 0.05, 0, Math.PI * 2); ctx.fill();
    // 建物（奥）
    ctx.fillStyle = '#7a5242'; ctx.fillRect(0, H * 0.12, W, H * 0.24);
    ctx.fillStyle = '#5c3b30'; ctx.fillRect(0, H * 0.12, W, 6);
    // 地面
    ctx.fillStyle = '#8a6a4a'; ctx.fillRect(0, H * 0.36, W, H * 0.64);
    ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 1;
    for (let i = 1; i < 7; i++) { const y = H * 0.36 + i * i * H * 0.014; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  }

  function draw() {
    ctx.save();
    drawScene();
    ctx.restore();
  }

  ui.start.addEventListener('click', () => {
    ui.overlay.classList.add('hide');
  });
  window.addEventListener('resize', resize);

  function loop(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  resize();
  requestAnimationFrame(loop);
})();

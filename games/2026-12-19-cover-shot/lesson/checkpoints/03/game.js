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
    buildSpots();
  }

  // ---- 出現ポイント（奥の窓・中段の木箱・手前のドラム缶） ----
  let spots = [];
  function buildSpots() {
    const u = Math.min(W / 400, H / 620);
    const defs = [
      { x: 0.2, y: 0.25, s: 0.55, kind: 'win' }, { x: 0.5, y: 0.25, s: 0.55, kind: 'win' }, { x: 0.8, y: 0.25, s: 0.55, kind: 'win' },
      { x: 0.3, y: 0.5, s: 0.8, kind: 'crate' }, { x: 0.72, y: 0.5, s: 0.8, kind: 'crate' },
      { x: 0.13, y: 0.68, s: 1.0, kind: 'barrel' }, { x: 0.88, y: 0.68, s: 1.0, kind: 'barrel' }
    ];
    spots = defs.map((d, i) => ({ i, x: d.x * W, y: d.y * H, u: u * d.s, kind: d.kind, busy: spots[i] ? spots[i].busy : null }));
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

  // 出現ポイントの「奥側」（窓の中の暗がり）
  function drawSpotBack(sp) {
    if (sp.kind !== 'win') return;
    const u = sp.u;
    ctx.fillStyle = '#2a1a14';
    ctx.fillRect(sp.x - 34 * u, sp.y - 100 * u, 68 * u, 100 * u);
  }

  // 出現ポイントの「手前側」（敵の下半身を隠す）
  function drawSpotFront(sp) {
    const u = sp.u;
    if (sp.kind === 'win') {
      ctx.fillStyle = '#7a5242'; ctx.fillRect(sp.x - 46 * u, sp.y, 92 * u, H * 0.36 - sp.y + 2);
      ctx.fillStyle = '#a8826a'; ctx.fillRect(sp.x - 42 * u, sp.y - 4 * u, 84 * u, 10 * u);
      ctx.strokeStyle = '#4a2f25'; ctx.lineWidth = 4 * u;
      ctx.strokeRect(sp.x - 34 * u, sp.y - 100 * u, 68 * u, 100 * u);
    } else if (sp.kind === 'crate') {
      const w = 92 * u, h = 56 * u;
      ctx.fillStyle = '#b07a3e'; ctx.fillRect(sp.x - w / 2, sp.y - 6 * u, w, h);
      ctx.strokeStyle = '#6e4720'; ctx.lineWidth = 4 * u;
      ctx.strokeRect(sp.x - w / 2, sp.y - 6 * u, w, h);
      ctx.beginPath(); ctx.moveTo(sp.x - w / 2, sp.y - 6 * u); ctx.lineTo(sp.x + w / 2, sp.y - 6 * u + h);
      ctx.moveTo(sp.x + w / 2, sp.y - 6 * u); ctx.lineTo(sp.x - w / 2, sp.y - 6 * u + h); ctx.stroke();
    } else {
      const w = 64 * u, h = 72 * u;
      ctx.fillStyle = '#3f6e8c'; ctx.fillRect(sp.x - w / 2, sp.y - 6 * u, w, h);
      ctx.fillStyle = '#2d5068';
      ctx.fillRect(sp.x - w / 2, sp.y + 10 * u, w, 5 * u); ctx.fillRect(sp.x - w / 2, sp.y + 40 * u, w, 5 * u);
      ctx.fillStyle = '#5a8fb0'; ctx.fillRect(sp.x - w / 2, sp.y - 10 * u, w, 7 * u);
    }
  }

  function draw() {
    ctx.save();
    drawScene();
    const order = spots.slice().sort((p, q) => p.y - q.y);
    for (const sp of order) {
      drawSpotBack(sp);
      drawSpotFront(sp);
    }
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

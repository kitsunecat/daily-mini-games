(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const $ = id => document.getElementById(id);
  const scoreEl = $('score'), bestEl = $('best'), rackEl = $('rack'), lifeEl = $('life');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start'), msgEl = $('msg');

  // テーブル（論理座標）
  const TW = 300, TH = 540, RAIL = 22, R = 9, PR = 17, MAXLIFE = 3;
  const POCKETS = [
    { x: -3, y: -3 }, { x: TW + 3, y: -3 },
    { x: -7, y: TH / 2 }, { x: TW + 7, y: TH / 2 },
    { x: -3, y: TH + 3 }, { x: TW + 3, y: TH + 3 }
  ];

  let scale = 1, ox = 0, oy = 0, dpr = 1;
  let state = 'title'; // title | aim | roll | over

  // ---------- レイアウト ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = stage.clientWidth, h = stage.clientHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    scale = Math.min((w - 8) / (TW + RAIL * 2), (h - 8) / (TH + RAIL * 2));
    ox = (w - TW * scale) / 2; oy = (h - TH * scale) / 2;
    draw();
  }
  window.addEventListener('resize', resize);

  function startGame() {
    overlay.classList.add('hide');
    state = 'aim';
  }
  startBtn.addEventListener('click', e => { e.stopPropagation(); startGame(); });

  // ---------- 描画 ----------
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = cv.width / dpr, h = cv.height / dpr;
    ctx.fillStyle = '#1a1612'; ctx.fillRect(0, 0, w, h);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
    // レール（木枠）
    const wood = ctx.createLinearGradient(-RAIL, 0, TW + RAIL, 0);
    wood.addColorStop(0, '#6b3e1f'); wood.addColorStop(0.5, '#8a5428'); wood.addColorStop(1, '#6b3e1f');
    ctx.fillStyle = wood; roundRect(-RAIL, -RAIL, TW + RAIL * 2, TH + RAIL * 2, 14); ctx.fill();
    // 羅紗
    const cloth = ctx.createRadialGradient(TW / 2, TH / 2, 40, TW / 2, TH / 2, TH * 0.65);
    cloth.addColorStop(0, '#2a8a5a'); cloth.addColorStop(1, '#1c6a43');
    ctx.fillStyle = '#185c3a'; ctx.fillRect(-6, -6, TW + 12, TH + 12);
    ctx.fillStyle = cloth; ctx.fillRect(0, 0, TW, TH);
    // ダイヤマーク
    ctx.fillStyle = '#f0dfb0';
    for (let i = 1; i < 4; i++) { dot(TW * i / 4, -RAIL / 2); dot(TW * i / 4, TH + RAIL / 2); }
    for (let i = 1; i < 8; i++) { if (i === 4) continue; dot(-RAIL / 2, TH * i / 8); dot(TW + RAIL / 2, TH * i / 8); }
    // ヘッドライン
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, TH * 0.75); ctx.lineTo(TW, TH * 0.75); ctx.stroke();
    // ポケット
    for (const p of POCKETS) {
      ctx.fillStyle = '#0a0a0a'; ctx.beginPath(); ctx.arc(p.x, p.y, PR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  function dot(x, y) { ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill(); }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ---------- ループ ----------
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    draw();
    requestAnimationFrame(loop);
  }

  resize();
  requestAnimationFrame(loop);
})();

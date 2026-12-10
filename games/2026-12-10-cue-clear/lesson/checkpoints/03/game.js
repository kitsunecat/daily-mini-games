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
  const COLORS = ['#f2c230', '#2f6fdc', '#e04040', '#7b3fc4', '#f07a22', '#1f9a55', '#9b2c2c', '#222222',
    '#e8a0c8', '#36c2d8', '#b8d43a', '#c97b3a', '#5a5fd6', '#d94f8a', '#7f8c99'];

  let scale = 1, ox = 0, oy = 0, dpr = 1;
  let balls = [], cue = null;
  let state = 'title'; // title | aim | roll | over
  let rack = 1;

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

  // ---------- セットアップ ----------
  function makeBall(x, y, n) { return { x, y, vx: 0, vy: 0, n, color: n ? COLORS[(n - 1) % COLORS.length] : '#f7f5ee' }; }
  function rackSize(r) { return r === 1 ? 6 : r === 2 ? 10 : 15; }
  function setupRack() {
    balls = balls.filter(b => b === cue);
    const count = rackSize(rack);
    const rows = count === 6 ? 3 : count === 10 ? 4 : 5;
    const fx = TW / 2, fy = TH * 0.27;
    const nums = []; for (let i = 1; i <= count; i++) nums.push(i);
    for (let i = nums.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [nums[i], nums[j]] = [nums[j], nums[i]]; }
    let k = 0;
    for (let row = 0; row < rows; row++) {
      for (let i = 0; i <= row; i++) {
        const x = fx + (i - row / 2) * (2 * R + 0.6);
        const y = fy - row * (2 * R * 0.866 + 0.6);
        balls.push(makeBall(x, y, nums[k++]));
      }
    }
    rackEl.textContent = rack;
  }
  function placeCue() {
    let x = TW / 2, y = TH * 0.78;
    for (let tries = 0; tries < 50 && balls.some(b => b !== cue && Math.hypot(b.x - x, b.y - y) < 2 * R + 1); tries++) {
      x = R + Math.random() * (TW - 2 * R); y = TH * 0.65 + Math.random() * TH * 0.3;
    }
    if (!cue) { cue = makeBall(x, y, 0); }
    cue.x = x; cue.y = y; cue.vx = cue.vy = 0;
    if (!balls.includes(cue)) balls.push(cue);
  }
  function startGame() {
    rack = 1; balls = []; cue = null;
    placeCue(); setupRack();
    overlay.classList.add('hide');
    state = 'aim';
  }
  startBtn.addEventListener('click', e => { e.stopPropagation(); startGame(); });

  // ---------- 描画 ----------
  function drawBall(b, x, y, s) {
    const r = R * (s == null ? 1 : s);
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.arc(1.6, 2.2, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    if (b.n > 8) { // ストライプ風
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = '#f7f5ee'; ctx.fillRect(-r, -r, r * 2, r * 0.55); ctx.fillRect(-r, r * 0.45, r * 2, r * 0.6);
      ctx.restore();
    }
    if (b.n) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111'; ctx.font = 'bold ' + (r * 0.75).toFixed(1) + 'px system-ui,sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.n, 0, 0.5);
    }
    const g = ctx.createRadialGradient(-r * 0.4, -r * 0.45, 0, -r * 0.4, -r * 0.45, r * 1.2);
    g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.35, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.25)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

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
    for (const b of balls) drawBall(b, b.x, b.y);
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

  // タイトル画面の背景用に配置しておく
  placeCue(); setupRack();
  resize();
  requestAnimationFrame(loop);
})();

(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const wrap = document.getElementById('wrap');
  const $ = (id) => document.getElementById(id);
  const elDist = $('dist'), elScore = $('score'), elBest = $('best');
  const elCharges = $('charges'), elCoins = $('coins'), elStatus = $('status');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), btn = $('start');

  // ---------- 画面 ----------
  let W = 1, H = 1, dpr = 1, PY = 1;
  function resize() {
    const r = wrap.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    PY = H * 0.76;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);

  // ---------- 状態 ----------
  const MAXC = 3, PR = 0.035; // プレイヤー半径（画面幅比）
  let mode = 'title';          // title / play / rewind / over
  let s;                       // まきもどし対象の状態
  let history = [], rewindLeft = 0, invuln = 0, charges = MAXC;
  let targetX = 0.5, keyDir = 0, frame = 0, statusTimer = 0, shake = 0;
  let particles = [];

  function newState() {
    return {
      x: 0.5, vx: 0, tilt: 0, dist: 0, speed: 0.55, t: 0,
      coins: 0, bonus: 0, obs: [], nextRow: 1.2, rowN: 0, trail: []
    };
  }
  const score = () => Math.floor(s.dist * 10) + s.coins * 10 + s.bonus;

  // ---------- 入力 ----------
  function toX(e) {
    const r = cv.getBoundingClientRect();
    return Math.min(0.97, Math.max(0.03, (e.clientX - r.left) / r.width));
  }
  let dragging = false, lastPX = 0;
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (mode !== 'play' && mode !== 'rewind') return;
    dragging = true; lastPX = toX(e);
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  });
  cv.addEventListener('pointermove', (e) => {
    if (mode !== 'play') return;
    const px = toX(e);
    if (e.pointerType === 'mouse' && !dragging) { targetX = px; return; }
    if (!dragging) return;
    // 相対移動（指でボードを隠さない）
    targetX = Math.min(0.97, Math.max(0.03, targetX + (px - lastPX) * 1.4));
    lastPX = px;
  });
  const up = () => { dragging = false; };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { keyDir = -1; e.preventDefault(); }
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keyDir = 1; e.preventDefault(); }
    else if ((e.key === 'Enter' || e.key === ' ') && (mode === 'title' || mode === 'over')) { e.preventDefault(); start(); }
  });
  window.addEventListener('keyup', (e) => {
    if (['ArrowLeft', 'a', 'A'].includes(e.key) && keyDir < 0) keyDir = 0;
    if (['ArrowRight', 'd', 'D'].includes(e.key) && keyDir > 0) keyDir = 0;
  });
  btn.addEventListener('click', start);

  function start() {
    resize();
    s = newState();
    targetX = 0.5; frame = 0;
    mode = 'play';
    overlay.classList.add('hide');
    setStatus('GO!', 0.8);
    updateHUD();
  }

  function setStatus(t, sec) { elStatus.textContent = t; statusTimer = sec; }

  function updateHUD() {
    elDist.textContent = Math.floor(s.dist * 10) + 'm';
    elScore.textContent = score();
    elCoins.textContent = s.coins;
    elCharges.textContent = charges > 0 ? '⏳'.repeat(charges) + '・'.repeat(MAXC - charges) : 'なし！';
  }

  // ---------- 更新 ----------
  const DT = 1 / 60;
  function step() {
    s.t += DT;
    const lvl = Math.min(s.dist / 120, 1);
    s.speed = 0.55 + lvl * 0.75 + Math.min(s.dist / 400, 0.3);
    s.dist += s.speed * DT;

    if (keyDir) targetX = Math.min(0.97, Math.max(0.03, targetX + keyDir * 1.1 * DT));
    const prevX = s.x;
    s.x += (targetX - s.x) * Math.min(1, DT * 12);
    s.x = Math.min(0.97, Math.max(0.03, s.x));
    s.vx = (s.x - prevX) / DT;
    s.tilt += (Math.max(-1, Math.min(1, s.vx / 1.5)) - s.tilt) * 0.2;

    if (frame % 2 === 0) {
      s.trail.push({ x: s.x, y: s.dist });
      if (s.trail.length > 40) s.trail.shift();
    }
  }

  // ---------- 描画 ----------
  const sy = (wy) => PY - (wy - s.dist) * W;

  function drawSea(t, dist) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0f6d92'); g.addColorStop(1, '#21a6c4');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 波の線
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2;
    const sp = W * 0.16;
    const off = (dist * W) % sp;
    for (let y = -sp + off; y < H + sp; y += sp) {
      const row = Math.round((y - off) / sp - dist * W / sp);
      ctx.beginPath();
      for (let x = -10; x <= W + 10; x += 10) {
        const yy = y + Math.sin(x / 38 + row * 1.7 + t * 1.5) * 5;
        if (x === -10) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // 岸（左右）
    ctx.fillStyle = '#f2d99b';
    for (const side of [0, 1]) {
      ctx.beginPath();
      ctx.moveTo(side ? W : 0, 0);
      for (let y = 0; y <= H; y += 12) {
        const wy = s ? s.dist + (PY - y) / W : 0;
        const w = 6 + 5 * Math.sin(wy * 9 + side * 2) + 3 * Math.sin(wy * 23);
        ctx.lineTo(side ? W - w : w, y);
      }
      ctx.lineTo(side ? W : 0, H); ctx.closePath(); ctx.fill();
    }
  }

  function drawPlayer() {
    // 航跡
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineCap = 'round';
    for (let i = 1; i < s.trail.length; i++) {
      const a = s.trail[i - 1], b = s.trail[i];
      ctx.lineWidth = 2 + i / s.trail.length * 7;
      ctx.globalAlpha = i / s.trail.length * 0.8;
      ctx.beginPath(); ctx.moveTo(a.x * W, sy(a.y)); ctx.lineTo(b.x * W, sy(b.y)); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const x = s.x * W, r = PR * W;
    if (invuln > 0 && Math.floor(invuln * 10) % 2 === 0) ctx.globalAlpha = 0.45;
    ctx.save(); ctx.translate(x, PY); ctx.rotate(s.tilt * 0.35);
    // ボード
    ctx.fillStyle = '#fff7e0';
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.75, r * 1.9, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#ff7a45'; ctx.fillRect(-r * 0.12, -r * 1.7, r * 0.24, r * 3.4);
    // 人（上から）
    ctx.fillStyle = '#1d3b5c'; ctx.beginPath(); ctx.ellipse(0, r * 0.2, r * 0.6, r * 0.42, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#ffcf9e'; ctx.beginPath(); ctx.arc(0, -r * 0.35, r * 0.38, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#4a2c18'; ctx.beginPath(); ctx.arc(0, -r * 0.42, r * 0.34, Math.PI, 0); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawTitleBg(t) {
    s = s || newState();
    drawSea(t, t * 0.3);
  }

  // ---------- ループ ----------
  let last = performance.now(), acc = 0, clock = 0;
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    clock += dt;
    if (W <= 1) resize();
    if (mode === 'play') {
      acc += dt;
      while (acc >= DT && mode === 'play') { step(); frame++; acc -= DT; }
      if (frame % 6 === 0) updateHUD();
    }
    if (statusTimer > 0) { statusTimer -= dt; if (statusTimer <= 0) elStatus.textContent = ''; }

    ctx.save();
    if (mode === 'title') drawTitleBg(clock);
    else {
      drawSea(s.t, s.dist);
      drawPlayer();
    }
    ctx.restore();
    requestAnimationFrame(loop);
  }
  resize();
  requestAnimationFrame(loop);
})();

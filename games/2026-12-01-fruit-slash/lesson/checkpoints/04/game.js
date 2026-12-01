(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');
  const scoreEl = document.getElementById('score');
  const lifeEl = document.getElementById('life');
  const bestEl = document.getElementById('best');
  const toastEl = document.getElementById('toast');

  let W = 0, H = 0, DPR = 1;

  // ---- fruit types (original simple fruits drawn on canvas) ----
  const FRUITS = [
    { skin: '#e8343f', flesh: '#fff1d6', seed: '#6b3a1e', leaf: true },   // りんご
    { skin: '#ff9a1f', flesh: '#ffc76a', seed: '#ffe6b0', leaf: true },   // オレンジ
    { skin: '#7dc93a', flesh: '#d9f59a', seed: '#4d7a1e', leaf: false },  // ライム
    { skin: '#8a4fd1', flesh: '#e7d3ff', seed: '#5a2a90', leaf: false },  // ぶどう玉
    { skin: '#2e8b3e', flesh: '#ff5a6a', seed: '#2a1a10', leaf: false, big: true }, // すいか
    { skin: '#ffd83a', flesh: '#fff7c2', seed: '#c9a21a', leaf: true }    // レモン
  ];

  let state = 'title';
  let objs = [], trail = [];
  let score = 0, lives = 3, time = 0, spawnT = 0, wave = 0;
  let pointerDown = false, last = null;

  function resize() {
    const r = stage.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  const G = () => H * 1.05; // gravity px/s^2
  const baseR = () => Math.max(22, Math.min(W, H) * 0.075);

  function launch(isBomb) {
    const r0 = baseR();
    const f = FRUITS[Math.floor(Math.random() * FRUITS.length)];
    const r = isBomb ? r0 * 0.9 : r0 * (f.big ? 1.3 : 0.9 + Math.random() * 0.2);
    const x = W * (0.15 + Math.random() * 0.7);
    const peak = H * (0.12 + Math.random() * 0.35);
    const vy = -Math.sqrt(2 * G() * (H + r - peak));
    const tFlight = -vy / G();
    const targetX = W * (0.2 + Math.random() * 0.6);
    const vx = (targetX - x) / tFlight * 0.8;
    objs.push({ x, y: H + r, vx, vy, r, f, bomb: isBomb, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 5, cut: false });
  }

  function spawnWave() {
    wave++;
    const lvl = Math.min(wave / 8, 4);
    const n = 1 + Math.floor(Math.random() * (1.5 + lvl));
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        if (state !== 'play') return;
        launch(false);
      }, i * (Math.random() < 0.5 ? 0 : 180));
    }
    spawnT = Math.max(0.75, 1.9 - wave * 0.04) + Math.random() * 0.4;
  }

  function start() {
    state = 'play';
    objs = []; trail = [];
    time = 0; wave = 0; spawnT = 0.6;
    overlay.classList.add('hide');
  }

  function pos(e) {
    const r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    pointerDown = true; last = pos(e);
    trail.push({ x: last.x, y: last.y, t: 0, brk: true });
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  cv.addEventListener('pointermove', e => {
    if (!pointerDown) return;
    e.preventDefault();
    const p = pos(e);
    trail.push({ x: p.x, y: p.y, t: 0 });
    last = p;
  });
  const up = () => { pointerDown = false; last = null; };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);

  startBtn.addEventListener('click', start);
  window.addEventListener('keydown', e => {
    if ((e.code === 'Space' || e.code === 'Enter') && state !== 'play') { e.preventDefault(); start(); }
  });

  // ---- update ----
  function update(dt) {
    const g = G();
    if (state === 'play') {
      time += dt;
      spawnT -= dt;
      if (spawnT <= 0) spawnWave();
    }
    for (const o of objs) {
      o.vy += g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.vr * dt;
      if (o.x < o.r && o.vx < 0) o.vx = -o.vx;
      if (o.x > W - o.r && o.vx > 0) o.vx = -o.vx;
    }
    const keep = [];
    for (const o of objs) {
      if (o.y - o.r > H + 10 && o.vy > 0) {
        // 画面の下に落ちた（ステップ6でミスの処理を足す）
      } else keep.push(o);
    }
    objs = keep;
    for (const t of trail) t.t += dt;
    trail = trail.filter(t => t.t < 0.18);
  }

  // ---- draw ----
  function drawBg() {
    const gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#5a3418'); gr.addColorStop(1, '#3a200e');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    // wood planks
    ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = 2;
    const pw = W / 5;
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(i * pw, 0); ctx.lineTo(i * pw, H); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,220,170,.05)'; ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) {
      const x = i * pw + pw * 0.3 + ((i * 37 + j * 53) % 30);
      const y = (j + 0.5) * H / 6;
      ctx.beginPath(); ctx.ellipse(x, y, 6, 14, 0, 0, 6.28); ctx.stroke();
    }
  }

  function drawFruitBody(f, r) {
    ctx.fillStyle = f.skin;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.28); ctx.fill();
    if (f.big) {
      ctx.strokeStyle = '#1d5e28'; ctx.lineWidth = r * 0.12;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(i * r * 0.35, 0, r * 0.12, r * 0.95, 0, 0, 6.28); ctx.stroke(); }
    }
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.4, r * 0.25, r * 0.15, -0.6, 0, 6.28); ctx.fill();
    if (f.leaf) {
      ctx.fillStyle = '#3c9a3a';
      ctx.beginPath(); ctx.ellipse(r * 0.25, -r * 1.02, r * 0.28, r * 0.12, -0.5, 0, 6.28); ctx.fill();
      ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = Math.max(2, r * 0.08);
      ctx.beginPath(); ctx.moveTo(0, -r * 0.85); ctx.lineTo(r * 0.05, -r * 1.15); ctx.stroke();
    }
  }

  function draw() {
    drawBg();
    for (const o of objs) {
      ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.rot * 0.4);
      drawFruitBody(o.f, o.r);
      ctx.restore();
    }
    // trail
    if (trail.length > 1) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1], b = trail[i];
        if (b.brk) continue;
        const k = 1 - b.t / 0.18;
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * k) + ')';
        ctx.lineWidth = 2 + 8 * k;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
  }

  // title demo: some fruits floating behind the overlay
  let demoT = 0;
  let prev = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, (now - prev) / 1000); prev = now;
    if (state === 'title') { demoT -= dt; if (demoT <= 0) { launch(false); demoT = 1.2; } }
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();

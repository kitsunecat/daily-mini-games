(() => {
  'use strict';

  // ---------- 定数 ----------
  const SHOTS = 5;
  const PX_PER_M = 10;      // 10px = 1m

  // ---------- DOM ----------
  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const wrap = $('wrap'), overlay = $('overlay'), statusEl = $('status');
  const shotEl = $('shot'), scoreEl = $('score'), bestEl = $('best');
  const distEl = $('dist'), fuelBar = $('fuelbar'), coinsEl = $('coins');

  let W = 300, H = 400, DPR = 1;
  function resize() {
    const r = wrap.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(100, r.width); H = Math.max(100, r.height);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    draw();
  }

  // ---------- 地形 ----------
  function baseH(x) {
    if (x <= 0) return 0;
    const e = Math.min(1, x / 700);
    return -0.03 * x + e * (34 * Math.sin(x / 260) + 12 * Math.sin(x / 95 + 1.3));
  }
  function groundH(x) { return baseH(x); }

  // ---------- 状態 ----------
  let state = 'title';
  let shot = 0, total = 0;
  let car, cam;
  let lastShotDist = 0;

  function newSession() {
    shot = 0; total = 0; lastShotDist = 0;
    newShot();
  }
  function newShot() {
    shot++;
    car = { x: 0, y: 66, vx: 0, vy: 0, ground: false, rot: 0, wheel: 0 };
    cam = { x: -W * 0.3, y: 0, z: 1 };
    state = 'aim';
    updateHud();
  }

  function setStatus(t) { statusEl.textContent = t; }
  function updateHud() {
    shotEl.textContent = Math.min(shot, SHOTS) + '/' + SHOTS;
    scoreEl.textContent = total + 'm';
    const d = car ? Math.max(0, Math.floor(car.x / PX_PER_M)) : 0;
    distEl.textContent = state === 'ride' ? d : (state === 'aim' ? 0 : lastShotDist);
  }

  // ---------- パネル ----------
  function hidePanel() { overlay.classList.add('hide'); }
  function startGame() { hidePanel(); newSession(); }
  $('start').addEventListener('click', startGame);

  // ---------- 描画 ----------
  const zoneColors = [
    { at: 0, sky1: '#fde7c8', sky2: '#f8c99b', ground: '#b7804c', top: '#8a5a2e', name: 'へや' },
    { at: 3000, sky1: '#bfe6ff', sky2: '#e6f6ff', ground: '#5fae4a', top: '#3f8a2f', name: 'にわ' },
    { at: 7000, sky1: '#9ad0c0', sky2: '#d5efe2', ground: '#3f7a44', top: '#2a5a30', name: 'もり' },
  ];
  function zoneOf(x) { let z = zoneColors[0]; for (const c of zoneColors) if (x >= c.at) z = c; return z; }

  function sx(x) { return (x - cam.x) * cam.z; }
  function sy(y) { return H * 0.74 - (y - cam.y) * cam.z; }

  function drawBackground() {
    const z = zoneOf(cam.x + W / 2 / cam.z);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, z.sky1); g.addColorStop(1, z.sky2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  function drawGround() {
    const x0 = cam.x - 20 / cam.z, x1 = cam.x + (W + 20) / cam.z;
    const stepW = Math.max(3, 4 / cam.z);
    const z = zoneOf(cam.x + W / 2 / cam.z);
    ctx.beginPath();
    ctx.moveTo(sx(x0), H + 10);
    for (let x = x0; x <= x1; x += stepW) ctx.lineTo(sx(x), sy(baseH(x)));
    ctx.lineTo(sx(x1), H + 10); ctx.closePath();
    ctx.fillStyle = z.ground; ctx.fill();
    ctx.beginPath();
    for (let x = x0; x <= x1; x += stepW) { const X = sx(x), Y = sy(baseH(x)); x === x0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); }
    ctx.strokeStyle = z.top; ctx.lineWidth = Math.max(3, 6 * cam.z); ctx.stroke();

    // きょり看板
    const m0 = Math.ceil(x0 / 500) * 500;
    ctx.font = `bold ${Math.max(10, 12 * cam.z)}px system-ui`;
    ctx.textAlign = 'center';
    for (let x = Math.max(500, m0); x <= x1; x += 500) {
      const X = sx(x), Y = sy(baseH(x));
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(X - 1, Y - 30 * cam.z, 2, 30 * cam.z);
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillText(x / PX_PER_M + 'm', X, Y - 34 * cam.z);
    }
  }

  function drawSling() {
    const X = sx(0), Y = sy(0), z = cam.z;
    ctx.fillStyle = '#7c4a1e';
    ctx.fillRect(X - 4 * z, Y - 60 * z, 8 * z, 60 * z);
    ctx.fillRect(X - 16 * z, Y - 80 * z, 6 * z, 24 * z);
    ctx.fillRect(X + 10 * z, Y - 80 * z, 6 * z, 24 * z);
    ctx.fillRect(X - 16 * z, Y - 60 * z, 32 * z, 6 * z);
  }

  function drawCar() {
    let x = car.x, y = car.y;
    const z = cam.z, X = sx(x), Y = sy(y);
    ctx.save();
    ctx.translate(X, Y);
    ctx.rotate(-car.rot);
    ctx.scale(z, z);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-19, -18, 38, 12, 4) : ctx.rect(-19, -18, 38, 12); ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.moveTo(-8, -18); ctx.lineTo(-4, -26); ctx.lineTo(8, -26); ctx.lineTo(12, -18); ctx.fill();
    ctx.fillStyle = '#7dd3fc'; ctx.fillRect(-3, -24, 10, 5);
    ctx.fillStyle = '#fff'; ctx.fillRect(14, -15, 4, 3);
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-14, -26); ctx.lineTo(-17, -36); ctx.stroke(); // アンテナ
    for (const wx of [-11, 11]) {
      ctx.save(); ctx.translate(wx, -6); ctx.rotate(-car.wheel);
      ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.moveTo(0, -4); ctx.lineTo(0, 4); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function draw() {
    if (!car) { // タイトル用の背景
      car = { x: 0, y: 66, vx: 0, vy: 0, ground: false, rot: 0, wheel: 0 };
      cam = { x: -W * 0.3, y: 0, z: 1 };
    }
    drawBackground();
    drawGround();
    drawSling();
    drawCar();
  }

  // ---------- ループ ----------
  let last = performance.now();
  function frame(now) {
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    draw();
    requestAnimationFrame(frame);
  }

  new ResizeObserver(resize).observe(wrap);
  resize();
  updateHud();
  requestAnimationFrame(frame);
})();

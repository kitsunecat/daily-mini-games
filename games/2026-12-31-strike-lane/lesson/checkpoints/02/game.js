(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const sheetEl = document.getElementById('sheet');
  const scoreEl = document.getElementById('score');
  const frameEl = document.getElementById('frame');
  const bestEl = document.getElementById('best');
  const hintEl = document.getElementById('hint');

  // ---- world constants (lane units: width 100) ----
  const Y = 360, BALL_Y = 332, HEAD_Y = 98, ROW_DY = 25, PIN_DX = 29;
  const PIN_R = 5.6, BALL_R = 10.5, PIT_Y = 8, FOUL_Y = 346;

  // ---- layout / projection ----
  let W = 0, H = 0, DPR = 1, cx = 0, top = 0, sN = 3, sF = 1.5, kV = 0.8;
  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(200, r.width); H = Math.max(240, r.height);
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const avail = H - 44 - 13 * Math.min(W * 0.74, H * 0.5) / 100;
    let wNear = Math.min(W * 0.74, avail * 0.52);
    sN = wNear / 100; sF = sN * 0.5;
    kV = Math.min(1, avail / (Y * (sN + sF) / 2));
    const total = kV * Y * (sN + sF) / 2;
    const head = 26 * sF;
    cx = W / 2; top = head + Math.max(4, (H - 34 - total - head) / 2);
  }
  const sAt = y => sF + (sN - sF) * (y / Y);
  const syAt = y => top + kV * (sF * y + (sN - sF) * y * y / (2 * Y));
  const sxAt = (x, y) => cx + (x - 50) * sAt(y);

  function start() {
    overlay.classList.add('hide');
  }

  // ---- input ----
  document.getElementById('start').addEventListener('click', start);

  // ---- drawing ----
  function lanePoly(x0, x1, y0, y1) {
    ctx.beginPath();
    ctx.moveTo(sxAt(x0, y0), syAt(y0)); ctx.lineTo(sxAt(x1, y0), syAt(y0));
    ctx.lineTo(sxAt(x1, y1), syAt(y1)); ctx.lineTo(sxAt(x0, y1), syAt(y1)); ctx.closePath();
  }
  function drawLane() {
    // back wall
    const yb = syAt(0);
    ctx.fillStyle = '#05060f'; ctx.fillRect(sxAt(-16, 0), yb - 34 * sF, 132 * sF, 34 * sF);
    ctx.fillStyle = '#ff4fa3'; ctx.fillRect(sxAt(-16, 0), yb - 34 * sF, 132 * sF, 3);
    // gutters
    lanePoly(-14, 0, 0, Y); ctx.fillStyle = '#23263f'; ctx.fill();
    lanePoly(100, 114, 0, Y); ctx.fill();
    // lane
    lanePoly(0, 100, 0, Y);
    const g = ctx.createLinearGradient(0, syAt(0), 0, syAt(Y));
    g.addColorStop(0, '#b77a43'); g.addColorStop(0.35, '#d9a066'); g.addColorStop(1, '#e8b980');
    ctx.fillStyle = g; ctx.fill();
    // pit
    lanePoly(-14, 114, 0, PIT_Y); ctx.fillStyle = '#0a0b16'; ctx.fill();
    // boards
    ctx.strokeStyle = 'rgba(110,60,20,.22)'; ctx.lineWidth = 1;
    for (let b = 1; b < 20; b++) {
      const x = b * 5; ctx.beginPath(); ctx.moveTo(sxAt(x, PIT_Y), syAt(PIT_Y)); ctx.lineTo(sxAt(x, Y), syAt(Y)); ctx.stroke();
    }
    // shine
    lanePoly(30, 70, PIT_Y, Y); ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fill();
    // arrows
    ctx.fillStyle = '#7a3b1a';
    for (let i = -3; i <= 3; i++) {
      const ay = 250 + Math.abs(i) * 7, ax = 50 + i * 12;
      ctx.beginPath(); ctx.moveTo(sxAt(ax, ay - 7), syAt(ay - 7));
      ctx.lineTo(sxAt(ax + 2.2, ay + 2), syAt(ay + 2)); ctx.lineTo(sxAt(ax - 2.2, ay + 2), syAt(ay + 2)); ctx.fill();
    }
    for (let i = -2; i <= 2; i++) {
      const dx = 50 + i * 15, dy = 318; ctx.beginPath();
      ctx.ellipse(sxAt(dx, dy), syAt(dy), 1.2 * sAt(dy), 0.8 * sAt(dy) * kV, 0, 0, Math.PI * 2); ctx.fill();
    }
    // foul line
    ctx.fillStyle = '#1d1f3a'; lanePoly(-14, 114, FOUL_Y, FOUL_Y + 1.6); ctx.fill();
    // pin spots
    ctx.fillStyle = 'rgba(90,40,10,.35)';
    for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) {
      const x = 50 + (i - row / 2) * PIN_DX, y = HEAD_Y - row * ROW_DY;
      ctx.beginPath(); ctx.ellipse(sxAt(x, y), syAt(y), 2 * sAt(y), 1.3 * sAt(y) * kV, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    drawLane();
  }

  // ---- loop ----
  let last = performance.now();
  function loop(now) {
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(loop);
})();

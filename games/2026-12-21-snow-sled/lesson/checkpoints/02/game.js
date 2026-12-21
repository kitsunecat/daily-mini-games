(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const wrap = document.getElementById('wrap');
  const $ = (id) => document.getElementById(id);
  const overlay = $('overlay');

  // ---------- 地形 ----------
  let ph = [0, 0, 0, 0];
  function amp(x) { return 1 + Math.min(Math.max(x, 0) / 25000, 1.1); }
  function h(x) {
    const a = amp(x);
    return -0.1 * x
      + a * (70 * Math.sin(x / 210 + ph[0]) + 34 * Math.sin(x / 97 + ph[1]))
      + 18 * Math.sin(x / 520 + ph[2]);
  }
  function dh(x) { return (h(x + 1) - h(x - 1)) / 2; }

  // ---------- 状態 ----------
  let W = 0, H = 0, dpr = 1;
  let state = 'title';
  let cam;
  let t = 0;

  function resize() {
    const r = wrap.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);

  function reset() {
    ph = [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28, Math.random() * 10];
    cam = { x: 0, y: h(0), z: 1 };
  }

  // ---------- 描画 ----------
  const sx = (x) => (x - cam.x) * cam.z + W * 0.32;
  const sy = (y) => H * 0.58 - (y - cam.y) * cam.z;
  const wx = (px) => (px - W * 0.32) / cam.z + cam.x;

  function draw() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1c2c5a');
    g.addColorStop(0.6, '#6d7fb8');
    g.addColorStop(1, '#f2b6a0');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // 月
    ctx.fillStyle = 'rgba(255,248,220,.9)';
    ctx.beginPath(); ctx.arc(W * 0.8, H * 0.15, 22, 0, 7); ctx.fill();

    // 遠くの山（視差）
    for (let layer = 0; layer < 2; layer++) {
      const f = layer ? 0.25 : 0.1;
      ctx.fillStyle = layer ? 'rgba(90,110,170,.75)' : 'rgba(130,140,195,.6)';
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W + 8; x += 8) {
        const u = (x + cam.x * f) / (layer ? 140 : 230);
        const y = H * (layer ? 0.55 : 0.45) - (Math.sin(u) * 40 + Math.sin(u * 2.3 + 1) * 22) - (layer ? 0 : 30);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    }

    // 地面
    ctx.beginPath(); ctx.moveTo(0, H + 5);
    for (let x = 0; x <= W + 4; x += 4) ctx.lineTo(x, sy(h(wx(x))));
    ctx.lineTo(W + 4, H + 5); ctx.closePath();
    const gg = ctx.createLinearGradient(0, H * 0.3, 0, H);
    gg.addColorStop(0, '#ffffff'); gg.addColorStop(1, '#a9c8ec');
    ctx.fillStyle = gg; ctx.fill();
    ctx.strokeStyle = '#d6e8ff'; ctx.lineWidth = 3; ctx.stroke();
  }

  // ---------- ループ ----------
  let last = 0;
  function loop(now) {
    const dt = Math.min(0.033, (now - last) / 1000 || 0);
    last = now;
    if (state === 'title') { t += dt; cam.x += 120 * dt; cam.y += ((h(cam.x) + 40) - cam.y) * Math.min(1, dt * 3); }
    draw();
    requestAnimationFrame(loop);
  }

  overlay.addEventListener('click', () => {
    overlay.classList.add('hide');
  });

  reset();
  resize();
  cam.z = Math.min(W / 430, H / 520) * 1.05;
  requestAnimationFrame(loop);
})();

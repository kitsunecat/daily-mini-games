(() => {
  'use strict';
  const M = 8; // 1m = 8px (world)
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const wrap = document.getElementById('wrap');
  const overlay = document.getElementById('overlay');

  let W = 360, H = 600, dpr = 1;

  function resize() {
    const r = wrap.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(200, r.width); H = Math.max(300, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);

  // ---- state ----
  let state = 'title';
  let camY = 0;
  let lastT = 0, t = 0;

  function startGame() {
    hideOverlay();
  }

  function hideOverlay() { overlay.classList.add('hide'); }

  overlay.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'start') startGame();
  });

  // ---- update ----
  function update(dt) {
    t += dt;
    if (state === 'title') camY = -H * 0.25 + Math.sin(t * 0.5) * 20;
  }

  // ---- draw ----
  function draw() {
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    const surf = -camY; // screen y of water surface
    // sky
    if (surf > 0) {
      const sg = ctx.createLinearGradient(0, surf - 300, 0, surf);
      sg.addColorStop(0, '#1b3a6b'); sg.addColorStop(1, '#ffb07a');
      ctx.fillStyle = sg; ctx.fillRect(0, 0, W, surf);
      ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(W * 0.78, surf - 70, 22, 0, 7); ctx.fill();
    }
    // water: color by depth at top/bottom
    const depthCol = d => {
      const k = Math.max(0, Math.min(1, d / (220 * M)));
      const lerp = (a, b) => Math.round(a + (b - a) * k);
      return 'rgb(' + lerp(40, 3) + ',' + lerp(150, 8) + ',' + lerp(210, 30) + ')';
    };
    const top = Math.max(0, surf);
    const wg = ctx.createLinearGradient(0, top, 0, H);
    wg.addColorStop(0, depthCol(camY + top)); wg.addColorStop(1, depthCol(camY + H));
    ctx.fillStyle = wg; ctx.fillRect(0, top, W, H - top);
    // depth marks
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.font = '11px system-ui'; ctx.textAlign = 'left';
    const step = 10 * M;
    for (let y = Math.ceil(camY / step) * step; y < camY + H; y += step) {
      if (y <= 0) continue;
      ctx.fillRect(0, y - camY, 8, 1);
      ctx.fillText(y / M + 'm', 10, y - camY + 4);
    }
    ctx.save();
    ctx.translate(0, -camY);
    const boatX = W / 2;
    // boat
    ctx.fillStyle = '#8d5a3b';
    ctx.beginPath(); ctx.moveTo(boatX - 42, -14); ctx.lineTo(boatX + 42, -14); ctx.lineTo(boatX + 30, 4); ctx.lineTo(boatX - 30, 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4e3c1'; ctx.fillRect(boatX - 42, -17, 84, 4);
    ctx.strokeStyle = '#5b3a24'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(boatX + 6, -14); ctx.lineTo(boatX + 26, -32); ctx.stroke();
    ctx.fillStyle = '#ffcc80'; ctx.beginPath(); ctx.arc(boatX - 8, -26, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#e53935'; ctx.fillRect(boatX - 15, -20, 14, 7);
    // waves
    ctx.fillStyle = 'rgba(200,240,255,.6)';
    for (let x = -20; x < W + 20; x += 24) { ctx.beginPath(); ctx.ellipse(x + Math.sin(t * 2 + x) * 3, 0, 14, 3, 0, 0, 7); ctx.fill(); }
    ctx.restore();
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000 || 0);
    lastT = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  resize();
  requestAnimationFrame(loop);
})();

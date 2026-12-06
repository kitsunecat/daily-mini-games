(() => {
  'use strict';
  const DIST = 201;

  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const roundEl = $('round'), scoreEl = $('score'), bestEl = $('best');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');

  let W = 0, H = 0, roadH = 0, dashY = 0;
  let mode = 'title'; // title | race | between | over
  let R = null; // current race
  let lastT = 0;

  function resize() {
    const r = cv.getBoundingClientRect();
    W = r.width; H = r.height;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    roadH = Math.round(H * 0.56);
    dashY = roadH;
  }
  window.addEventListener('resize', resize);

  // ---------- draw ----------
  function rr(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function drawBike(cx, cy, s, body, accent, flames) {
    if (flames) {
      flames.forEach(f => {
        ctx.globalAlpha = Math.max(0, f.life / 0.35);
        ctx.fillStyle = f.n ? '#5ad8ff' : '#ff9a3a';
        ctx.beginPath(); ctx.arc(cx + f.x * s * 0.1, cy + s * 0.55 + f.y * s * 0.02, s * (f.n ? 0.12 : 0.07), 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    rr(cx - s * 0.16, cy - s * 0.48, s * 0.36, s * 1.0, s * 0.15); ctx.fill();
    // wheels
    ctx.fillStyle = '#1a1a1a';
    rr(cx - s * 0.07, cy - s * 0.55, s * 0.14, s * 0.26, s * 0.06); ctx.fill();
    rr(cx - s * 0.08, cy + s * 0.25, s * 0.16, s * 0.28, s * 0.06); ctx.fill();
    // body
    ctx.fillStyle = body;
    rr(cx - s * 0.13, cy - s * 0.36, s * 0.26, s * 0.66, s * 0.12); ctx.fill();
    ctx.fillStyle = accent;
    rr(cx - s * 0.05, cy - s * 0.34, s * 0.1, s * 0.6, s * 0.05); ctx.fill();
    // handlebar
    ctx.strokeStyle = '#ccc'; ctx.lineWidth = Math.max(2, s * 0.04);
    ctx.beginPath(); ctx.moveTo(cx - s * 0.2, cy - s * 0.25); ctx.lineTo(cx + s * 0.2, cy - s * 0.25); ctx.stroke();
    // rider
    ctx.fillStyle = '#2b2f3a';
    ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.02, s * 0.15, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(cx, cy - s * 0.12, s * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.arc(cx - s * 0.03, cy - s * 0.15, s * 0.04, 0, Math.PI * 2); ctx.fill();
  }

  function drawRoad() {
    const ppm = roadH / 34; // pixels per meter
    const camX = R ? R.x : 0;
    const baseY = roadH * 0.74; // player screen y
    const wy = m => baseY - (m - camX) * ppm;
    ctx.save();
    ctx.beginPath(); ctx.rect(-10, 0, W + 20, roadH); ctx.clip();
    // grass / stands
    ctx.fillStyle = '#20402a'; ctx.fillRect(-10, 0, W + 20, roadH);
    const rw = Math.min(W * 0.72, 300), rx = (W - rw) / 2;
    // side stripes (scroll)
    const stripe = 4;
    for (let m = Math.floor(camX - 12) - (Math.floor(camX - 12) % stripe); m < camX + 40; m += stripe) {
      const y = wy(m + stripe), h = stripe * ppm;
      ctx.fillStyle = (m / stripe) % 2 === 0 ? '#e9e9e9' : '#d0342c';
      ctx.fillRect(rx - 10, y, 10, h); ctx.fillRect(rx + rw, y, 10, h);
      ctx.fillStyle = (m / stripe) % 2 === 0 ? '#2a4d33' : '#1d3a26';
      ctx.fillRect(-10, y, rx - 10 + 10, h); ctx.fillRect(rx + rw + 10, y, W - rx - rw, h);
    }
    // asphalt
    const ag = ctx.createLinearGradient(rx, 0, rx + rw, 0);
    ag.addColorStop(0, '#34363d'); ag.addColorStop(0.5, '#3e4048'); ag.addColorStop(1, '#34363d');
    ctx.fillStyle = ag; ctx.fillRect(rx, 0, rw, roadH);
    // burnout marks near start
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    [0.25, 0.75].forEach(k => ctx.fillRect(rx + rw * k - 5, wy(25), 10, 25 * ppm + 4));
    // center dashed line
    ctx.fillStyle = '#f4f4f4';
    for (let m = Math.floor(camX - 12) - (Math.floor(camX - 12) % 6); m < camX + 40; m += 6) {
      ctx.fillRect(W / 2 - 2, wy(m + 3), 4, 3 * ppm);
    }
    // distance markers
    ctx.font = 'bold 12px system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (let m = 50; m < DIST; m += 50) {
      const y = wy(m);
      if (y < -20 || y > roadH + 20) continue;
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(rx, y - 1, rw, 2);
      ctx.fillStyle = '#ffd166'; ctx.fillText(m + 'm', rx + rw + 14, y);
    }
    // start line
    let y = wy(0);
    ctx.fillStyle = '#fff'; ctx.fillRect(rx, y - 2, rw, 4);
    // finish (checker)
    y = wy(DIST);
    if (y > -30 && y < roadH + 30) {
      const cs = 8;
      for (let i = 0; i * cs < rw; i++) for (let j = 0; j < 3; j++) {
        ctx.fillStyle = (i + j) % 2 ? '#111' : '#fff';
        ctx.fillRect(rx + i * cs, y - j * cs, Math.min(cs, rw - i * cs), cs);
      }
      ctx.fillStyle = '#ffd166'; ctx.fillText('GOAL', rx + rw + 14, y - 10);
    }
    // bikes
    const bs = Math.min(rw * 0.42, roadH * 0.2);
    const pLaneX = rx + rw * 0.75, rLaneX = rx + rw * 0.25;
    const rxm = R ? R.rx : 0;
    const ry = wy(rxm);
    if (ry > -bs && ry < roadH + bs) drawBike(rLaneX, ry, bs, '#3b6fe0', '#ffd166', null);
    drawBike(pLaneX, baseY, bs, '#ff5a36', '#ffffff', R ? R.flames : null);
    ctx.restore();
  }

  function drawDash() {
    const top = dashY, h = H - top;
    const g = ctx.createLinearGradient(0, top, 0, H);
    g.addColorStop(0, '#1d2029'); g.addColorStop(1, '#0e0f14');
    ctx.fillStyle = g; ctx.fillRect(0, top, W, h);
    ctx.fillStyle = '#ff5a36'; ctx.fillRect(0, top, W, 2);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    drawRoad();
    drawDash();
  }

  function loop(t) {
    const dt = Math.min(0.05, (t - (lastT || t)) / 1000); lastT = t;
    draw();
    requestAnimationFrame(loop);
  }

  startBtn.addEventListener('click', () => {
    overlay.classList.add('hide');
  });

  resize();
  requestAnimationFrame(loop);
})();

(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const wrap = document.getElementById('wrap');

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
  let mode = 'title';          // title / play / rewind / over
  let s;                       // まきもどし対象の状態

  function newState() {
    return {
      x: 0.5, vx: 0, tilt: 0, dist: 0, speed: 0.55, t: 0,
      coins: 0, bonus: 0, obs: [], nextRow: 1.2, rowN: 0, trail: []
    };
  }

  // ---------- 描画 ----------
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

    ctx.save();
    if (mode === 'title') drawTitleBg(clock);
    ctx.restore();
    requestAnimationFrame(loop);
  }
  resize();
  requestAnimationFrame(loop);
})();

(() => {
  'use strict';
  const N = 5;

  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const wrap = $('wrap'), overlay = $('overlay');
  const ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');
  const statusEl = $('status');

  let W = 0, H = 0, DPR = 1, bx = 0, by = 0, cell = 60;

  // ---------- drawing ----------
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 3);
    W = wrap.clientWidth; H = wrap.clientHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const size = Math.max(100, Math.min(W - 20, H - 70));
    cell = Math.floor(size / N);
    bx = Math.round((W - cell * N) / 2);
    by = Math.max(10, Math.round((H - 50 - cell * N) / 2));
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    // frame
    ctx.fillStyle = '#5b3d26';
    roundRect(bx - 8, by - 8, cell * N + 16, cell * N + 16, 12); ctx.fill();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const x = bx + c * cell, y = by + r * cell;
      ctx.fillStyle = (r + c) % 2 ? '#8fb39b' : '#eef1dc';
      ctx.fillRect(x, y, cell, cell);
    }
    // labels
    ctx.fillStyle = 'rgba(40,40,40,.55)'; ctx.font = `bold ${Math.max(9, cell * 0.14)}px system-ui,sans-serif`;
    for (let c = 0; c < N; c++) { ctx.textAlign = 'right'; ctx.fillText('abcde'[c], bx + (c + 1) * cell - 3, by + N * cell - 4); }
    for (let r = 0; r < N; r++) { ctx.textAlign = 'left'; ctx.fillText(String(N - r), bx + 3, by + r * cell + cell * 0.18); }
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function loop(now) { draw(now); requestAnimationFrame(loop); }

  startBtn.addEventListener('click', () => {
    overlay.classList.add('hide');
  });
  window.addEventListener('resize', resize);

  resize();
  requestAnimationFrame(loop);
})();

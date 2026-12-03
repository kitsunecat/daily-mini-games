(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const scoreEl = $('score'), timeEl = $('time'), bestEl = $('best');
  const levelEl = $('level'), fillEl = $('fill'), toastEl = $('toast');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');

  let N = 5;
  let state = 'title';
  let geo = { x: 0, y: 0, cell: 40, size: 200 };

  // ---------- input ----------
  startBtn.addEventListener('click', start);

  // ---------- flow ----------
  function start() {
    state = 'play';
    overlay.classList.add('hide');
  }

  // ---------- render ----------
  let W = 0, H = 0, dpr = 1;
  function layout() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const size = Math.min(W - 20, H - 20);
    geo.cell = Math.floor(size / N);
    geo.size = geo.cell * N;
    geo.x = Math.round((W - geo.size) / 2);
    geo.y = Math.round((H - geo.size) / 2);
  }
  window.addEventListener('resize', layout);

  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const cs = geo.cell;
    // board
    ctx.fillStyle = '#0c1020';
    ctx.fillRect(geo.x - 4, geo.y - 4, geo.size + 8, geo.size + 8);
    // grid
    ctx.strokeStyle = 'rgba(160,180,255,.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k <= N; k++) {
      ctx.moveTo(geo.x + k * cs + 0.5, geo.y); ctx.lineTo(geo.x + k * cs + 0.5, geo.y + geo.size);
      ctx.moveTo(geo.x, geo.y + k * cs + 0.5); ctx.lineTo(geo.x + geo.size, geo.y + k * cs + 0.5);
    }
    ctx.stroke();
  }

  function loop() {
    render();
    requestAnimationFrame(loop);
  }

  layout();
  requestAnimationFrame(loop);
})();

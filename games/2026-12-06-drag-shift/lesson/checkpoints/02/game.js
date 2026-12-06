(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const roundEl = $('round'), scoreEl = $('score'), bestEl = $('best');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');

  let W = 0, H = 0, roadH = 0, dashY = 0;
  let mode = 'title'; // title | race | between | over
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
  function drawRoad() {
    ctx.fillStyle = '#20402a'; ctx.fillRect(0, 0, W, roadH);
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

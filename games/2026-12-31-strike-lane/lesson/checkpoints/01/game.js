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

  // ---- layout ----
  let W = 0, H = 0, DPR = 1;
  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(200, r.width); H = Math.max(240, r.height);
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    draw();
  }

  function start() {
    overlay.classList.add('hide');
  }

  // ---- input ----
  document.getElementById('start').addEventListener('click', start);

  // ---- drawing ----
  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#d9a066';
    ctx.fillRect(W * 0.2, 20, W * 0.6, H - 40);
    ctx.fillStyle = '#1a1d3a'; ctx.font = '16px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ここにレーンを描きます', W / 2, H / 2);
  }

  window.addEventListener('resize', resize);
  resize();
})();

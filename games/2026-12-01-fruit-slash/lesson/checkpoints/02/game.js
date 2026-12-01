(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');
  const scoreEl = document.getElementById('score');
  const lifeEl = document.getElementById('life');
  const bestEl = document.getElementById('best');
  const toastEl = document.getElementById('toast');

  let W = 0, H = 0, DPR = 1;

  let state = 'title';

  function resize() {
    const r = stage.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function start() {
    state = 'play';
    overlay.classList.add('hide');
  }

  startBtn.addEventListener('click', start);
  window.addEventListener('keydown', e => {
    if ((e.code === 'Space' || e.code === 'Enter') && state !== 'play') { e.preventDefault(); start(); }
  });

  // ---- update ----
  function update(dt) {
    // ステップ3で中身を書く
  }

  // ---- draw ----
  function drawBg() {
    const gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#5a3418'); gr.addColorStop(1, '#3a200e');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    // wood planks
    ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = 2;
    const pw = W / 5;
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(i * pw, 0); ctx.lineTo(i * pw, H); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,220,170,.05)'; ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) {
      const x = i * pw + pw * 0.3 + ((i * 37 + j * 53) % 30);
      const y = (j + 0.5) * H / 6;
      ctx.beginPath(); ctx.ellipse(x, y, 6, 14, 0, 0, 6.28); ctx.stroke();
    }
  }

  function draw() {
    drawBg();
  }

  let prev = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, (now - prev) / 1000); prev = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();

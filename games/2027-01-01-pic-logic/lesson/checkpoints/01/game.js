(() => {
  'use strict';

  // ---------- 状態 ----------
  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const overlay = $('overlay');

  // ---------- レイアウト ----------
  function resize() {
    const r = cv.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(1, Math.round(r.width * dpr));
    cv.height = Math.max(1, Math.round(r.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  // ---------- 描画 ----------
  function draw() {
    const w = cv.clientWidth, h = cv.clientHeight;
    ctx.clearRect(0, 0, w, h);
    const size = Math.min(w, h) * 0.7;
    ctx.fillStyle = '#fff8ec';
    ctx.fillRect((w - size) / 2, (h - size) / 2, size, size);
    ctx.fillStyle = '#3a1a22';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText('ここに盤を描きます', w / 2, h / 2);
  }

  // ---------- 進行 ----------
  function hidePanel() { overlay.classList.add('hide'); }

  function start() {
    hidePanel();
  }
  $('start').addEventListener('click', start);

  window.addEventListener('resize', resize);
  resize();
})();

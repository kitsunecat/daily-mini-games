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

  // ---------- 動作テスト（ステップ2で消します） ----------
  resize();
  ctx.fillStyle = '#21a6c4';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff7e0';
  ctx.beginPath(); ctx.arc(W / 2, PY, 20, 0, Math.PI * 2); ctx.fill();
})();

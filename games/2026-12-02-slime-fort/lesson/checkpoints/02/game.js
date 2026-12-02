(() => {
  'use strict';
  const COLS = 8, ROWS = 11;
  // 道のウェイポイント（マス座標、画面外から入って画面外へ出る）
  const WAY = [[-1, 1], [6, 1], [6, 4], [1, 4], [1, 7], [6, 7], [6, 9], [3, 9], [3, 11]];

  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const stage = $('stage');
  const ui = {
    wave: $('wave'), coin: $('coin'), life: $('life'), score: $('score'),
    overlay: $('overlay'), ovTitle: $('ov-title'), ovText: $('ov-text'), ovBest: $('ov-best'),
    start: $('start'), go: $('go'), shop: $('shop'), info: $('info'), infoText: $('info-text'),
    up: $('up'), sell: $('sell'), close: $('close'), toast: $('toast'),
    tw: [...document.querySelectorAll('.tw')],
  };

  // ---- 道の計算 ----
  const pathCells = new Set();
  const segs = []; let pathLen = 0;
  for (let i = 0; i < WAY.length - 1; i++) {
    const [x1, y1] = WAY[i], [x2, y2] = WAY[i + 1];
    const len = Math.abs(x2 - x1) + Math.abs(y2 - y1);
    segs.push({ x1: x1 + 0.5, y1: y1 + 0.5, x2: x2 + 0.5, y2: y2 + 0.5, len, at: pathLen });
    pathLen += len;
    const dx = Math.sign(x2 - x1), dy = Math.sign(y2 - y1);
    for (let k = 0; k <= len; k++) {
      const cx = x1 + dx * k, cy = y1 + dy * k;
      if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) pathCells.add(cx + ',' + cy);
    }
  }

  // ---- 状態 ----
  let cell = 40, ox = 0, oy = 0, dpr = 1;
  let running = false;

  function resize() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    cell = Math.floor(Math.min(r.width / COLS, r.height / ROWS));
    ox = Math.floor((r.width - cell * COLS) / 2);
    oy = Math.floor((r.height - cell * ROWS) / 2);
  }
  window.addEventListener('resize', resize);

  // ---- 描画 ----
  function draw() {
    const W = cv.width / dpr, H = cv.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#16241a'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(ox, oy);
    const c = cell;
    ctx.beginPath(); ctx.rect(0, 0, COLS * c, ROWS * c); ctx.clip();
    // 地面
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (pathCells.has(x + ',' + y)) continue;
      ctx.fillStyle = (x + y) % 2 ? '#3f7a3a' : '#468540';
      ctx.fillRect(x * c, y * c, c, c);
    }
    // 道
    ctx.strokeStyle = '#c9a66b'; ctx.lineWidth = c * 0.92; ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
    ctx.beginPath();
    WAY.forEach(([x, y], i) => { const px = (x + 0.5) * c, py = (y + 0.5) * c; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,90,50,.35)'; ctx.lineWidth = c * 0.08; ctx.setLineDash([c * 0.18, c * 0.22]);
    ctx.stroke(); ctx.setLineDash([]);
    // ゴールの門
    const [gx, gy] = WAY[WAY.length - 2];
    ctx.fillStyle = '#7a4a2a'; ctx.fillRect((gx + 0.05) * c, (gy + 1.5) * c, c * 0.9, c * 0.5);
    ctx.fillStyle = '#ffe08a'; ctx.font = `bold ${c * 0.28}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('とりで', (gx + 0.5) * c, (gy + 1.78) * c);
    ctx.restore();
  }

  // ---- 入力 ----
  ui.start.addEventListener('click', start);

  function start() {
    running = true; ui.overlay.classList.add('hide');
  }

  // ---- ループ ----
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    draw();
    requestAnimationFrame(loop);
  }
  resize();
  requestAnimationFrame(loop);
})();

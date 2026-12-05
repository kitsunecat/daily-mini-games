(() => {
  'use strict';
  const COLS = 6, ROWS = 7, MAXT = 7;
  const CHAINS = [
    { name: 'うみ', cols: ['#bff3ea', '#8fe3d6', '#5ccfc0', '#2fb3a8', '#1b8f9a', '#1c6f9c', '#3b4fb0'] },
    { name: 'はな', cols: ['#ffe0d0', '#ffc2a8', '#ffa184', '#ff7f6e', '#f0587a', '#c94690', '#8f3fb0'] }
  ];
  const GENS = [{ r: 6, c: 1, k: 0 }, { r: 6, c: 4, k: 1 }];

  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const scoreEl = $('score'), timeEl = $('time'), bestEl = $('best');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start'), toast = $('toast');

  let W = 0, H = 0, cell = 0, bx = 0, by = 0, ox = 0, oy = 0, ow = 0, oh = 0, ey = 0;
  let grid, playing = false, lastT = 0;

  function resize() {
    const r = cv.getBoundingClientRect();
    W = r.width; H = r.height;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cell = Math.floor(Math.min((W - 16) / COLS, (H - 20) / (ROWS + 2.1)));
    const bw = cell * COLS;
    bx = Math.round((W - bw) / 2);
    oh = Math.round(cell * 1.45 + Math.max(0, Math.min(cell * 0.45, (H - 20 - cell * (ROWS + 2.1)) * 0.5))); ow = bw; ox = bx;
    const total = oh + 8 + cell * ROWS + 8 + cell * 0.5;
    oy = Math.round(Math.max(6, (H - total) / 2));
    by = oy + oh + 8;
    ey = by + cell * ROWS + 8;
  }
  window.addEventListener('resize', resize);

  function isGen(r, c) { return GENS.find(g => g.r === r && g.c === c); }

  function rnd(n) { return Math.floor(Math.random() * n); }

  function reset() {
    grid = [];
    for (let r = 0; r < ROWS; r++) { grid.push(new Array(COLS).fill(null)); }
    const starts = [[5, 0, 0, 1], [5, 5, 1, 1], [4, 2, 0, 1], [4, 3, 1, 1], [5, 2, 0, 2], [5, 3, 1, 2]];
    for (const [r, c, k, t] of starts) grid[r][c] = { k, t, s: 1 };
  }

  let toastTimer = 0;
  function showToast(t) {
    toast.textContent = t; toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 700);
  }

  // ---- audio ----
  let ac = null;
  function beep(f, d, type, vol) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(vol || 0.08, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
    } catch (e) { /* ignore */ }
  }

  // ---- actions ----
  function tapGen(g) {
    if (!playing) return;
    let bestCell = null, bd = 1e9;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (grid[r][c] || isGen(r, c)) continue;
      const d = Math.hypot(r - g.r, c - g.c) + Math.random() * 0.01;
      if (d < bd) { bd = d; bestCell = [r, c]; }
    }
    if (!bestCell) { showToast('ボードがいっぱい！'); beep(160, 0.15, 'square', 0.04); return; }
    const t = Math.random() < 0.12 ? 2 : 1;
    grid[bestCell[0]][bestCell[1]] = { k: g.k, t, s: 0, fx: g.c, fy: g.r, mv: 0 };
    beep(520 + g.k * 120, 0.08, 'triangle');
  }

  // ---- input ----
  function pos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function cellAt(x, y) {
    const c = Math.floor((x - bx) / cell), r = Math.floor((y - by) / cell);
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return null;
    return [r, c];
  }

  cv.addEventListener('pointerdown', e => {
    if (!playing) return;
    e.preventDefault();
    const p = pos(e);
    const rc = cellAt(p.x, p.y); if (!rc) return;
    const g = isGen(rc[0], rc[1]); if (g) { tapGen(g); return; }
  });
  window.addEventListener('keydown', e => {
    if (!playing) {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); start(); }
      return;
    }
  });

  // ---- drawing ----
  function poly(x, y, r, n, rot) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = rot + i * Math.PI * 2 / n;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
  }
  function star(x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.48 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }
  function drawItem(x, y, size, k, t, alpha) {
    const r = size * (0.26 + t * 0.022);
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = CHAINS[k].cols[t - 1];
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = Math.max(1.5, size * 0.04);
    if (t === 1) { ctx.beginPath(); ctx.arc(x, y, r * 0.9, 0, Math.PI * 2); }
    else if (t === 2) poly(x, y + r * 0.15, r * 1.1, 3, -Math.PI / 2);
    else if (t === 3) poly(x, y, r * 1.1, 4, Math.PI / 4);
    else if (t === 4) poly(x, y, r * 1.15, 4, 0);
    else if (t === 5) poly(x, y, r * 1.05, 5, -Math.PI / 2);
    else if (t === 6) poly(x, y, r * 1.05, 6, 0);
    else star(x, y, r * 1.25);
    ctx.fill(); ctx.stroke();
    // shine
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.22, 0, Math.PI * 2); ctx.fill();
    // level
    ctx.fillStyle = t >= 5 ? '#fff' : 'rgba(0,0,0,.6)';
    ctx.font = `800 ${Math.round(size * 0.22)}px system-ui,sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t, x, y + r * 0.12);
    ctx.restore();
  }
  function rrect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    // board
    rrect(bx - 4, by - 4, cell * COLS + 8, cell * ROWS + 8, 12);
    ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fill();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const x = bx + c * cell, y = by + r * cell;
      rrect(x + 2, y + 2, cell - 4, cell - 4, 8);
      ctx.fillStyle = (r + c) % 2 ? 'rgba(255,255,255,.09)' : 'rgba(255,255,255,.05)'; ctx.fill();
    }
    // generators
    for (const g of GENS) {
      const x = bx + g.c * cell, y = by + g.r * cell, p = 5;
      rrect(x + p, y + p, cell - p * 2, cell - p * 2, 6);
      ctx.fillStyle = '#b07a45'; ctx.fill();
      ctx.strokeStyle = '#6e4622'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + p, y + cell / 2); ctx.lineTo(x + cell - p, y + cell / 2); ctx.stroke();
      ctx.fillStyle = CHAINS[g.k].cols[2];
      ctx.beginPath(); ctx.arc(x + cell / 2, y + cell * 0.36, cell * 0.13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(cell * 0.19)}px system-ui,sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(CHAINS[g.k].name, x + cell / 2, y + cell * 0.7);
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = `700 ${Math.round(cell * 0.14)}px system-ui,sans-serif`;
      ctx.fillText(g === GENS[0] ? '1' : '2', x + cell - p - 7, y + p + 8);
    }
    // items
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const it = grid[r][c]; if (!it) continue;
      it.s = Math.min(1, (it.s || 0) + dt * 6);
      let x = bx + (c + 0.5) * cell, y = by + (r + 0.5) * cell;
      if (it.mv != null && it.mv < 1) {
        it.mv = Math.min(1, it.mv + dt * 6);
        const fx = bx + (it.fx + 0.5) * cell, fy = by + (it.fy + 0.5) * cell;
        x = fx + (x - fx) * it.mv; y = fy + (y - fy) * it.mv - Math.sin(it.mv * Math.PI) * cell * 0.4;
      }
      const s = it.s < 1 ? 0.5 + 0.5 * Math.sin(it.s * Math.PI / 2) * (1 + 0.25 * Math.sin(it.s * Math.PI)) : 1;
      drawItem(x, y, cell * s, it.k, it.t);
    }
  }

  function loop(t) {
    const dt = Math.min(0.05, (t - (lastT || t)) / 1000); lastT = t;
    if (grid) draw(dt);
    requestAnimationFrame(loop);
  }

  function start() {
    resize(); reset(); playing = true;
    overlay.classList.add('hide');
    beep(523, 0.1, 'triangle');
  }

  startBtn.addEventListener('click', start);
  resize(); reset();
  requestAnimationFrame(loop);
})();

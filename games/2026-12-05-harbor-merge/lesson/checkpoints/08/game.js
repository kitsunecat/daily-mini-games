(() => {
  'use strict';
  const COLS = 6, ROWS = 7, MAXT = 7;
  const START_TIME = 90, MAX_EN = 30, EN_REGEN = 1.1;
  const KEY = 'harbor-merge-best';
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

  let best = 0;
  try { best = parseInt(localStorage.getItem(KEY), 10) || 0; } catch (e) { best = 0; }
  bestEl.textContent = best;

  let W = 0, H = 0, cell = 0, bx = 0, by = 0, ox = 0, oy = 0, ow = 0, oh = 0, ey = 0;
  let grid, orders, score, timeLeft, energy, enAcc, delivered, playing = false, anims = [], drag = null, lastT = 0;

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

  function makeOrder() {
    const base = Math.min(6, 2 + Math.floor(delivered / 3));
    const n = Math.random() < 0.4 ? 2 : 1;
    const items = [];
    for (let i = 0; i < n; i++) {
      let t = Math.max(2, base - rnd(2) - (n === 2 ? 1 : 0)) + (rnd(4) === 0 ? 1 : 0);
      items.push({ k: rnd(2), t: Math.min(MAXT, t) });
    }
    items.sort((a, b) => a.k - b.k || a.t - b.t);
    return { items, pop: 0 };
  }
  function sig(o) { return o.items.map(it => it.k + ':' + it.t).join(','); }
  function newOrder(skip) {
    let o;
    for (let tries = 0; tries < 12; tries++) {
      o = makeOrder();
      if (!orders.some((q, i) => q && i !== skip && !q.done && sig(q) === sig(o))) break;
    }
    return o;
  }

  function reset() {
    grid = [];
    for (let r = 0; r < ROWS; r++) { grid.push(new Array(COLS).fill(null)); }
    const starts = [[5, 0, 0, 1], [5, 5, 1, 1], [4, 2, 0, 1], [4, 3, 1, 1], [5, 2, 0, 2], [5, 3, 1, 2]];
    for (const [r, c, k, t] of starts) grid[r][c] = { k, t, s: 1 };
    orders = [];
    delivered = 0;
    orders.push({ items: [{ k: 0, t: 2 }], pop: 0 }, { items: [{ k: 1, t: 2 }], pop: 0 });
    orders.push(newOrder());
    score = 0; timeLeft = START_TIME; energy = MAX_EN; enAcc = 0; anims = []; drag = null;
    updHud();
  }

  function updHud() {
    scoreEl.textContent = score;
    timeEl.textContent = Math.ceil(timeLeft);
    timeEl.classList.toggle('low', timeLeft <= 10);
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
    if (energy < 1) { showToast('エネルギー不足'); beep(160, 0.15, 'square', 0.04); return; }
    let bestCell = null, bd = 1e9;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (grid[r][c] || isGen(r, c)) continue;
      const d = Math.hypot(r - g.r, c - g.c) + Math.random() * 0.01;
      if (d < bd) { bd = d; bestCell = [r, c]; }
    }
    if (!bestCell) { showToast('ボードがいっぱい！'); beep(160, 0.15, 'square', 0.04); return; }
    energy -= 1;
    const t = Math.random() < 0.12 ? 2 : 1;
    grid[bestCell[0]][bestCell[1]] = { k: g.k, t, s: 0, fx: g.c, fy: g.r, mv: 0 };
    beep(520 + g.k * 120, 0.08, 'triangle');
  }

  function countOn(k, t) {
    let n = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const it = grid[r][c]; if (it && it.k === k && it.t === t) n++;
    }
    return n;
  }

  function canFill(o) {
    const need = {};
    for (const it of o.items) { const key = it.k + ':' + it.t; need[key] = (need[key] || 0) + 1; }
    for (const key in need) { const [k, t] = key.split(':').map(Number); if (countOn(k, t) < need[key]) return false; }
    return true;
  }

  function deliver(i) {
    if (!playing) return;
    const o = orders[i]; if (!o || o.done) return;
    if (!canFill(o)) { o.shake = 0.3; beep(180, 0.12, 'square', 0.04); return; }
    let pts = 0;
    for (const it of o.items) {
      outer: for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const g = grid[r][c];
        if (g && g.k === it.k && g.t === it.t) {
          grid[r][c] = null;
          anims.push({ type: 'fly', k: it.k, t: it.t, x0: bx + (c + 0.5) * cell, y0: by + (r + 0.5) * cell, x1: ox + (i + 0.5) * ow / 3, y1: oy + oh / 2, life: 0 });
          break outer;
        }
      }
      pts += 10 * Math.pow(2, it.t - 1);
    }
    const bonus = 4 + o.items.reduce((a, it) => a + it.t, 0);
    score += pts; timeLeft += bonus; delivered++;
    energy = Math.min(MAX_EN, energy + 3);
    showToast('出荷！ +' + pts + '  ⏱+' + bonus);
    beep(660, 0.1, 'triangle'); setTimeout(() => beep(880, 0.15, 'triangle'), 90);
    o.done = true;
    setTimeout(() => { if (playing) orders[i] = newOrder(i); }, 350);
    updHud();
  }

  function mergeAt(r, c, it) {
    it.t += 1; it.s = 0.5;
    score += it.t * 2;
    anims.push({ type: 'ring', x: bx + (c + 0.5) * cell, y: by + (r + 0.5) * cell, life: 0, col: CHAINS[it.k].cols[it.t - 1] });
    beep(400 + it.t * 90, 0.12, 'sine', 0.1);
    updHud();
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
    if (p.y >= oy && p.y <= oy + oh && p.x >= ox && p.x <= ox + ow) { deliver(Math.min(2, Math.floor((p.x - ox) / (ow / 3)))); return; }
    const rc = cellAt(p.x, p.y); if (!rc) return;
    const g = isGen(rc[0], rc[1]); if (g) { tapGen(g); return; }
    const it = grid[rc[0]][rc[1]]; if (!it) return;
    drag = { r: rc[0], c: rc[1], it, x: p.x, y: p.y, id: e.pointerId };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  cv.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = pos(e); drag.x = p.x; drag.y = p.y;
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const p = pos(e);
    const rc = cellAt(p.x, p.y);
    const d = drag; drag = null;
    if (!playing || !rc || (rc[0] === d.r && rc[1] === d.c) || isGen(rc[0], rc[1])) return;
    const target = grid[rc[0]][rc[1]];
    if (!target) {
      grid[rc[0]][rc[1]] = d.it; grid[d.r][d.c] = null; beep(300, 0.04, 'sine', 0.04);
    } else if (target.k === d.it.k && target.t === d.it.t && target.t < MAXT) {
      grid[d.r][d.c] = null; mergeAt(rc[0], rc[1], target);
    } else {
      grid[rc[0]][rc[1]] = d.it; grid[d.r][d.c] = target; beep(260, 0.04, 'sine', 0.04);
    }
  }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) drag = null; });

  window.addEventListener('keydown', e => {
    if (!playing) {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); start(); }
      return;
    }
    if (e.key === '1') tapGen(GENS[0]);
    else if (e.key === '2') tapGen(GENS[1]);
    else if (e.key === 'q' || e.key === 'Q') deliver(0);
    else if (e.key === 'w' || e.key === 'W') deliver(1);
    else if (e.key === 'e' || e.key === 'E') deliver(2);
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

  function needSet() {
    const s = new Set();
    for (const o of orders) if (!o.done) for (const it of o.items) s.add(it.k + ':' + it.t);
    return s;
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    // orders
    const cw = ow / 3;
    for (let i = 0; i < 3; i++) {
      const o = orders[i]; if (!o) continue;
      o.pop = Math.min(1, o.pop + dt * 5);
      let sx = 0;
      if (o.shake > 0) { o.shake -= dt; sx = Math.sin(o.shake * 60) * 4; }
      const x = ox + i * cw + 4 + sx, y = oy, w = cw - 8, h = oh;
      const ok = !o.done && canFill(o);
      ctx.save();
      const sc = 0.6 + 0.4 * o.pop;
      ctx.translate(x + w / 2, y + h / 2); ctx.scale(sc, sc); ctx.translate(-(x + w / 2), -(y + h / 2));
      ctx.globalAlpha = o.done ? 0.3 : 1;
      rrect(x, y, w, h, 10);
      ctx.fillStyle = ok ? '#fff4d6' : '#f4efe6'; ctx.fill();
      ctx.lineWidth = ok ? 3 : 1.5; ctx.strokeStyle = ok ? '#ffb02e' : 'rgba(0,0,0,.2)'; ctx.stroke();
      ctx.fillStyle = '#7a5a3a'; ctx.font = `700 ${Math.round(cell * 0.2)}px system-ui,sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(ok ? 'タップで出荷！' : '注文 ' + 'QWE'[i], x + w / 2, y + 5);
      const n = o.items.length, isz = Math.min(w / n, h - cell * 0.35) * 0.95;
      for (let j = 0; j < n; j++) {
        const it = o.items[j];
        const ix = x + w / 2 + (j - (n - 1) / 2) * isz, iy = y + h * 0.6;
        drawItem(ix, iy, isz, it.k, it.t);
        if (countOn(it.k, it.t) >= o.items.filter(q => q.k === it.k && q.t === it.t).length) {
          ctx.fillStyle = '#2bb673'; ctx.beginPath(); ctx.arc(ix + isz * 0.32, iy - isz * 0.3, isz * 0.12, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath();
          ctx.moveTo(ix + isz * 0.27, iy - isz * 0.3); ctx.lineTo(ix + isz * 0.31, iy - isz * 0.25); ctx.lineTo(ix + isz * 0.38, iy - isz * 0.36); ctx.stroke();
        }
      }
      ctx.restore();
    }
    // board
    rrect(bx - 4, by - 4, cell * COLS + 8, cell * ROWS + 8, 12);
    ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fill();
    const needs = needSet();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const x = bx + c * cell, y = by + r * cell;
      rrect(x + 2, y + 2, cell - 4, cell - 4, 8);
      ctx.fillStyle = (r + c) % 2 ? 'rgba(255,255,255,.09)' : 'rgba(255,255,255,.05)'; ctx.fill();
      const it = grid[r][c];
      if (it && drag && drag.it !== it && it.k === drag.it.k && it.t === drag.it.t && it.t < MAXT) {
        ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 3; ctx.stroke();
      } else if (it && needs.has(it.k + ':' + it.t)) {
        ctx.strokeStyle = 'rgba(43,182,115,.8)'; ctx.lineWidth = 2; ctx.stroke();
      }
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
      const it = grid[r][c]; if (!it || (drag && drag.it === it)) continue;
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
    // anims
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i]; a.life += dt;
      if (a.type === 'ring') {
        const k = a.life / 0.35; if (k >= 1) { anims.splice(i, 1); continue; }
        ctx.strokeStyle = a.col; ctx.globalAlpha = 1 - k; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(a.x, a.y, cell * (0.3 + k * 0.5), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      } else if (a.type === 'fly') {
        const k = a.life / 0.4; if (k >= 1) { anims.splice(i, 1); continue; }
        drawItem(a.x0 + (a.x1 - a.x0) * k, a.y0 + (a.y1 - a.y0) * k, cell * (1 - k * 0.5), a.k, a.t, 1 - k * 0.6);
      }
    }
    // drag
    if (drag) drawItem(drag.x, drag.y - cell * 0.15, cell * 1.15, drag.it.k, drag.it.t, 0.95);
    // energy bar
    const eh = cell * 0.32, ew = cell * COLS;
    rrect(bx, ey, ew, eh, eh / 2); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fill();
    const f = (energy + enAcc / EN_REGEN * (energy < MAX_EN ? 1 : 0)) / MAX_EN;
    if (f > 0) { rrect(bx, ey, Math.max(eh, ew * Math.min(1, f)), eh, eh / 2); ctx.fillStyle = '#ffd24a'; ctx.fill(); }
    ctx.font = `800 ${Math.round(eh * 0.7)}px system-ui,sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(40,25,0,.85)'; ctx.fillStyle = '#fff';
    ctx.strokeText('⚡ ' + Math.floor(energy) + ' / ' + MAX_EN, bx + ew / 2, ey + eh / 2 + 1);
    ctx.fillText('⚡ ' + Math.floor(energy) + ' / ' + MAX_EN, bx + ew / 2, ey + eh / 2 + 1);
  }

  function loop(t) {
    const dt = Math.min(0.05, (t - (lastT || t)) / 1000); lastT = t;
    if (playing) {
      timeLeft -= dt;
      if (energy < MAX_EN) { enAcc += dt; if (enAcc >= EN_REGEN) { enAcc -= EN_REGEN; energy++; } } else enAcc = 0;
      if (timeLeft <= 0) { timeLeft = 0; gameOver(); }
      updHud();
    }
    if (grid) draw(dt);
    requestAnimationFrame(loop);
  }

  function start() {
    resize(); reset(); playing = true;
    overlay.classList.add('hide');
    beep(523, 0.1, 'triangle');
  }

  function gameOver() {
    playing = false; drag = null;
    let nb = false;
    if (score > best) {
      best = score; nb = true;
      try { localStorage.setItem(KEY, String(best)); } catch (e) { /* ignore */ }
      bestEl.textContent = best;
    }
    ovTitle.textContent = 'タイムアップ！';
    ovText.innerHTML = `スコア <b class="hl">${score}</b>　出荷 ${delivered} 件${nb ? '<br><b class="hl">ハイスコア更新！</b>' : ''}<br>ベスト ${best}`;
    startBtn.textContent = 'もう一度';
    overlay.classList.remove('hide');
    beep(330, 0.3, 'sawtooth', 0.05);
  }

  startBtn.addEventListener('click', start);
  resize(); reset();
  requestAnimationFrame(loop);
})();

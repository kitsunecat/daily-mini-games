(() => {
  'use strict';
  const W = 360, H = 640;
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const $ = id => document.getElementById(id);
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start'), msgEl = $('msg');

  const COLORS = [
    { c: '#ff6b8b', d: '#c23d5e' }, // pink
    { c: '#4dabf7', d: '#1c6fb0' }, // blue
    { c: '#ffd43b', d: '#c99a06' }, // yellow
    { c: '#69db7c', d: '#2f9e44' }, // green
    { c: '#b197fc', d: '#7048c8' }, // purple
    { c: '#fff4e6', d: '#c9b49a' }, // cream
  ];

  // Belt geometry (logical px)
  const BX0 = 22, BY0 = 22, BX1 = 338, BY1 = 338;
  const SIDE = BX1 - BX0, PER = SIDE * 4;
  const GX = 44, GY = 44, GS = 272; // grid area
  const SPEED = 330; // px/s along belt
  const BELT_MAX = 5;
  const SLOT_N = 5;
  const SLOT_Y = 372, SLOT_H = 64, SLOT_W = 62, SLOT_GAP = 7;
  const RACK_Y = 462, RACK_COLS = 4, RACK_W = 78, RACK_GAP = 8;

  let best = 0;
  try { best = +localStorage.getItem('stitch-loop-best') || 0; } catch (e) {}
  $('best').textContent = best;

  let state = 'title';
  let N, grid, cs, checkpoints, belt, slots, rack, flyers, pops, score, level, remaining, msgTimer, clearTimer, shake;

  // ---------- audio ----------
  let actx = null;
  function beep(freq, dur, type = 'sine', vol = 0.08) {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + dur);
    } catch (e) {}
  }

  // ---------- level generation ----------
  function rnd(n) { return Math.floor(Math.random() * n); }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function makePattern(n, k) {
    const cols = shuffle([0, 1, 2, 3, 4, 5]).slice(0, k);
    const type = rnd(5);
    const g = [];
    const h = (n - 1) / 2;
    const seedA = Math.random() * 6, seedB = Math.random() * 6;
    for (let r = 0; r < n; r++) {
      const row = [];
      for (let c = 0; c < n; c++) {
        let v;
        const dx = c - h, dy = r - h;
        if (type === 0) v = Math.floor(Math.max(Math.abs(dx), Math.abs(dy)) / 1.3); // square rings
        else if (type === 1) v = Math.floor(Math.hypot(dx, dy) / 1.4); // round rings
        else if (type === 2) v = Math.floor((r + c) / 2.2); // diagonal stripes
        else if (type === 3) v = Math.floor(Math.abs(dx) / 1.6) + Math.floor(Math.abs(dy) / 2.4); // diamond-ish
        else v = Math.floor((Math.sin(dx * 0.7 + seedA) + Math.cos(dy * 0.7 + seedB) + 2) * 1.2); // waves
        row.push(cols[((v % k) + k) % k]);
      }
      g.push(row);
    }
    return g;
  }

  function buildLevel() {
    N = Math.min(7 + level, 12);
    const k = Math.min(2 + level, 5);
    grid = makePattern(N, k);
    cs = GS / N;
    // checkpoints along the clockwise loop starting at bottom-left
    checkpoints = [];
    for (let c = 0; c < N; c++) checkpoints.push({ d: GX + (c + 0.5) * cs - BX0, side: 0, i: c });
    for (let r = N - 1; r >= 0; r--) checkpoints.push({ d: SIDE + (BY1 - (GY + (r + 0.5) * cs)), side: 1, i: r });
    for (let c = N - 1; c >= 0; c--) checkpoints.push({ d: SIDE * 2 + (BX1 - (GX + (c + 0.5) * cs)), side: 2, i: c });
    for (let r = 0; r < N; r++) checkpoints.push({ d: SIDE * 3 + (GY + (r + 0.5) * cs - BY0), side: 3, i: r });
    // bobbins from color counts
    const counts = {};
    remaining = 0;
    for (const row of grid) for (const v of row) { counts[v] = (counts[v] || 0) + 1; remaining++; }
    const caps = level <= 1 ? [6, 8, 10] : level <= 3 ? [5, 6, 8] : [4, 5, 6];
    const bobs = [];
    for (const key in counts) {
      let left = counts[key];
      while (left > 0) {
        let cap = caps[rnd(caps.length)];
        if (left - cap < 3) cap = left;
        cap = Math.min(cap, left);
        bobs.push({ color: +key, cap });
        left -= cap;
      }
    }
    shuffle(bobs);
    rack = [];
    for (let i = 0; i < RACK_COLS; i++) rack.push([]);
    bobs.forEach((b, i) => rack[i % RACK_COLS].push(b));
    belt = [];
    slots = new Array(SLOT_N).fill(null);
    flyers = [];
    pops = [];
    updateHud();
  }

  function startGame() {
    score = 0; level = 1; shake = 0;
    buildLevel();
    state = 'play';
    overlay.classList.add('hide');
    showMsg('LEVEL 1');
    beep(660, 0.12, 'triangle');
  }

  function updateHud() {
    $('level').textContent = level;
    $('score').textContent = score;
    $('best').textContent = best;
  }

  function showMsg(t) {
    msgEl.textContent = t;
    msgEl.classList.add('show');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => msgEl.classList.remove('show'), 1100);
  }

  // ---------- belt ----------
  function beltPos(d) {
    d = Math.max(0, Math.min(PER, d));
    if (d < SIDE) return { x: BX0 + d, y: BY1 };
    if (d < SIDE * 2) return { x: BX1, y: BY1 - (d - SIDE) };
    if (d < SIDE * 3) return { x: BX1 - (d - SIDE * 2), y: BY0 };
    return { x: BX0, y: BY0 + (d - SIDE * 3) };
  }

  function canEnter() {
    if (belt.length >= BELT_MAX) return false;
    return !belt.some(b => b.d < 44);
  }

  function deploy(b) {
    belt.push({ color: b.color, cap: b.cap, d: 0, next: 0 });
    beep(520, 0.07, 'triangle');
  }

  function tapRack(i) {
    if (state !== 'play') return;
    const col = rack[i];
    if (!col || !col.length) return;
    if (!canEnter()) { nope(); return; }
    deploy(col.shift());
  }

  function tapSlot(i) {
    if (state !== 'play') return;
    const s = slots[i];
    if (!s) return;
    if (!canEnter()) { nope(); return; }
    slots[i] = null;
    deploy(s);
  }

  function nope() { beep(180, 0.08, 'square', 0.04); shake = 0.15; }

  function cellCenter(r, c) { return { x: GX + (c + 0.5) * cs, y: GY + (r + 0.5) * cs }; }

  function tryCollect(b, cp) {
    let r = -1, c = -1;
    if (cp.side === 0) { c = cp.i; for (let y = N - 1; y >= 0; y--) if (grid[y][c] >= 0) { r = y; break; } }
    else if (cp.side === 1) { r = cp.i; for (let x = N - 1; x >= 0; x--) if (grid[r][x] >= 0) { c = x; break; } }
    else if (cp.side === 2) { c = cp.i; for (let y = 0; y < N; y++) if (grid[y][c] >= 0) { r = y; break; } }
    else { r = cp.i; for (let x = 0; x < N; x++) if (grid[r][x] >= 0) { c = x; break; } }
    if (r < 0 || c < 0) return;
    if (grid[r][c] !== b.color) return;
    grid[r][c] = -1;
    b.cap--;
    remaining--;
    score += 10;
    const p = cellCenter(r, c);
    flyers.push({ x: p.x, y: p.y, sx: p.x, sy: p.y, t: 0, target: b, color: b.color });
    beep(700 + (b.cap % 6) * 60, 0.05, 'sine', 0.05);
  }

  function update(dt) {
    if (shake > 0) shake -= dt;
    for (let k = flyers.length - 1; k >= 0; k--) {
      const f = flyers[k];
      f.t += dt * 4;
      if (f.t >= 1) flyers.splice(k, 1);
    }
    for (let k = pops.length - 1; k >= 0; k--) { pops[k].t += dt * 2.5; if (pops[k].t >= 1) pops.splice(k, 1); }
    if (state !== 'play') return;

    for (let k = belt.length - 1; k >= 0; k--) {
      const b = belt[k];
      b.d += SPEED * dt;
      while (b.next < checkpoints.length && b.d >= checkpoints[b.next].d) {
        if (b.cap > 0) tryCollect(b, checkpoints[b.next]);
        b.next++;
      }
      if (b.cap <= 0) {
        const p = beltPos(b.d);
        pops.push({ x: p.x, y: p.y, t: 0, color: b.color });
        belt.splice(k, 1);
        beep(990, 0.1, 'triangle', 0.06);
        continue;
      }
      if (b.d >= PER) {
        belt.splice(k, 1);
        const free = slots.indexOf(null);
        if (free < 0) { gameOver(); return; }
        slots[free] = { color: b.color, cap: b.cap };
        beep(330, 0.08, 'sine', 0.05);
        if (slots.indexOf(null) < 0) showMsg('スロットが満杯！');
      }
    }
    updateHud();
    if (remaining <= 0 && state === 'play') levelClear();
  }

  function levelClear() {
    state = 'clear';
    const bonus = 100 * level;
    score += bonus;
    updateHud();
    showMsg(`CLEAR! +${bonus}`);
    beep(784, 0.12, 'triangle'); setTimeout(() => beep(1047, 0.2, 'triangle'), 120);
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => {
      level++;
      buildLevel();
      state = 'play';
      showMsg(`LEVEL ${level}`);
    }, 1500);
  }

  function gameOver() {
    state = 'over';
    let isBest = false;
    if (score > best) { best = score; isBest = true; try { localStorage.setItem('stitch-loop-best', best); } catch (e) {} }
    updateHud();
    beep(220, 0.3, 'sawtooth', 0.05);
    setTimeout(() => {
      ovTitle.textContent = 'ゲームオーバー';
      ovText.innerHTML = `スロットがいっぱいで糸巻きが戻れなかった…<br>LEVEL <b class="hl">${level}</b>　SCORE <b class="hl">${score}</b>${isBest ? '<br><b class="warn">ハイスコア更新！</b>' : ''}`;
      startBtn.textContent = 'もう一度';
      overlay.classList.remove('hide');
    }, 500);
  }

  // ---------- drawing ----------
  let scale = 1, offX = 0, offY = 0, dpr = 1;
  function resize() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.round(r.width * dpr);
    cv.height = Math.round(r.height * dpr);
    scale = Math.min(r.width / W, r.height / H);
    offX = (r.width - W * scale) / 2;
    offY = (r.height - H * scale) / 2;
  }
  window.addEventListener('resize', resize);

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStitch(x, y, s, col) {
    const C = COLORS[col];
    const w = s * 0.26, h = s * 0.46;
    for (const sgn of [-1, 1]) {
      ctx.save();
      ctx.translate(x + sgn * s * 0.18, y);
      ctx.rotate(sgn * -0.5);
      ctx.fillStyle = C.d;
      ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.c;
      ctx.beginPath(); ctx.ellipse(-sgn * w * 0.12, -h * 0.08, w * 0.72, h * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawBobbin(x, y, size, col, cap, dim) {
    const C = COLORS[col];
    const w = size * 0.62, h = size * 0.8;
    ctx.save();
    ctx.globalAlpha = dim ? 0.45 : 1;
    // spool ends
    ctx.fillStyle = '#c49a6c';
    rr(x - w / 2 - 3, y - h / 2 - 3, w + 6, 6, 3); ctx.fill();
    rr(x - w / 2 - 3, y + h / 2 - 3, w + 6, 6, 3); ctx.fill();
    // yarn
    ctx.fillStyle = C.c;
    rr(x - w / 2, y - h / 2 + 2, w, h - 4, 4); ctx.fill();
    ctx.strokeStyle = C.d; ctx.lineWidth = 1.2;
    for (let i = 1; i < 5; i++) {
      const yy = y - h / 2 + 2 + (h - 4) * i / 5;
      ctx.beginPath(); ctx.moveTo(x - w / 2 + 1, yy - 2); ctx.lineTo(x + w / 2 - 1, yy + 2); ctx.stroke();
    }
    // number
    ctx.fillStyle = '#1e1422';
    ctx.font = `800 ${Math.round(size * 0.34)}px system-ui,sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    rr(x - size * 0.24, y - size * 0.18, size * 0.48, size * 0.36, size * 0.1); ctx.fill();
    ctx.fillStyle = '#2a1f2e';
    ctx.fillText(cap, x, y + 1);
    ctx.restore();
  }

  function slotRect(i) {
    const total = SLOT_N * SLOT_W + (SLOT_N - 1) * SLOT_GAP;
    return { x: (W - total) / 2 + i * (SLOT_W + SLOT_GAP), y: SLOT_Y, w: SLOT_W, h: SLOT_H };
  }
  function rackRect(i) {
    const total = RACK_COLS * RACK_W + (RACK_COLS - 1) * RACK_GAP;
    return { x: (W - total) / 2 + i * (RACK_W + RACK_GAP), y: RACK_Y, w: RACK_W, h: 168 };
  }

  function draw(time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    const sx = shake > 0 ? (Math.random() - 0.5) * 4 : 0;
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, (offX + sx) * dpr, offY * dpr);
    if (!grid) return;

    // belt
    ctx.fillStyle = '#2a1f2e';
    rr(BX0 - 16, BY0 - 16, SIDE + 32, SIDE + 32, 22); ctx.fill();
    ctx.strokeStyle = '#5a4560'; ctx.lineWidth = 20;
    ctx.strokeRect(BX0, BY0, SIDE, SIDE);
    ctx.save();
    ctx.setLineDash([6, 10]);
    ctx.lineDashOffset = -(time / 1000 * SPEED) % 16;
    ctx.strokeStyle = '#7d6585'; ctx.lineWidth = 2;
    ctx.strokeRect(BX0, BY0, SIDE, SIDE);
    ctx.restore();
    // entry marker
    ctx.fillStyle = '#ff8fab';
    ctx.beginPath(); ctx.moveTo(BX0 - 8, BY1 + 14); ctx.lineTo(BX0 + 8, BY1 + 14); ctx.lineTo(BX0, BY1 + 4); ctx.fill();

    // fabric
    ctx.fillStyle = '#f3e6da';
    rr(GX - 6, GY - 6, GS + 12, GS + 12, 8); ctx.fill();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const v = grid[r][c];
      const p = cellCenter(r, c);
      if (v >= 0) drawStitch(p.x, p.y, cs, v);
      else { ctx.fillStyle = 'rgba(90,69,96,.12)'; ctx.beginPath(); ctx.arc(p.x, p.y, cs * 0.08, 0, Math.PI * 2); ctx.fill(); }
    }

    // flyers (stitch flying to bobbin)
    for (const f of flyers) {
      const tp = belt.includes(f.target) ? beltPos(f.target.d) : { x: f.sx, y: f.sy };
      const t = Math.min(1, f.t);
      const x = f.sx + (tp.x - f.sx) * t, y = f.sy + (tp.y - f.sy) * t;
      ctx.globalAlpha = 1 - t * 0.5;
      drawStitch(x, y, cs * (1 - t * 0.4), f.color);
      ctx.globalAlpha = 1;
    }

    // belt bobbins
    for (const b of belt) {
      const p = beltPos(b.d);
      drawBobbin(p.x, p.y, 34, b.color, b.cap, false);
    }
    for (const p of pops) {
      ctx.strokeStyle = COLORS[p.color].c; ctx.lineWidth = 3 * (1 - p.t);
      ctx.beginPath(); ctx.arc(p.x, p.y, 10 + p.t * 26, 0, Math.PI * 2); ctx.stroke();
    }

    // slots
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.font = '700 11px system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const used = slots.filter(Boolean).length;
    ctx.fillText(`待機スロット ${used}/${SLOT_N}`, 16, SLOT_Y - 6);
    ctx.textAlign = 'right';
    ctx.fillText(`ベルト ${belt.length}/${BELT_MAX}`, W - 16, SLOT_Y - 6);
    for (let i = 0; i < SLOT_N; i++) {
      const r = slotRect(i);
      ctx.fillStyle = slots[i] ? '#4a3850' : 'rgba(0,0,0,.25)';
      rr(r.x, r.y, r.w, r.h, 10); ctx.fill();
      ctx.strokeStyle = used === SLOT_N ? '#ff8fab' : 'rgba(255,255,255,.15)'; ctx.lineWidth = 1.5;
      rr(r.x, r.y, r.w, r.h, 10); ctx.stroke();
      if (slots[i]) drawBobbin(r.x + r.w / 2, r.y + r.h / 2, 46, slots[i].color, slots[i].cap, false);
    }

    // rack
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.textAlign = 'left';
    ctx.fillText('糸巻きの棚（いちばん上をタップ）', 16, RACK_Y - 6);
    for (let i = 0; i < RACK_COLS; i++) {
      const r = rackRect(i);
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      rr(r.x, r.y, r.w, r.h, 12); ctx.fill();
      const col = rack[i];
      for (let j = Math.min(col.length, 3) - 1; j >= 0; j--) {
        const size = j === 0 ? 58 : 40;
        const y = j === 0 ? r.y + 40 : r.y + 90 + (j - 1) * 46;
        drawBobbin(r.x + r.w / 2, y, size, col[j].color, col[j].cap, j > 0);
      }
      if (col.length > 3) {
        ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.textAlign = 'center';
        ctx.fillText(`+${col.length - 3}`, r.x + r.w / 2, r.y + r.h - 4);
        ctx.textAlign = 'left';
      }
    }
  }

  // ---------- input ----------
  function hit(px, py, r) { return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h; }
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    const rect = cv.getBoundingClientRect();
    const x = (e.clientX - rect.left - offX) / scale;
    const y = (e.clientY - rect.top - offY) / scale;
    for (let i = 0; i < SLOT_N; i++) if (hit(x, y, slotRect(i))) { tapSlot(i); return; }
    for (let i = 0; i < RACK_COLS; i++) if (hit(x, y, rackRect(i))) { tapRack(i); return; }
  });
  window.addEventListener('keydown', e => {
    if (state === 'title' || state === 'over') {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startGame(); }
      return;
    }
    const k = e.key.toLowerCase();
    if ('1234'.includes(k) && k.length === 1) tapRack(+k - 1);
    const si = 'qwert'.indexOf(k);
    if (si >= 0 && k.length === 1) tapSlot(si);
  });
  startBtn.addEventListener('click', startGame);

  // ---------- loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw(now);
    requestAnimationFrame(frame);
  }
  resize();
  level = 1; score = 0; shake = 0;
  buildLevel();
  requestAnimationFrame(frame);
})();

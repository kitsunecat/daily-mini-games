(() => {
  'use strict';
  const BEST_KEY = 'dmg-rope-untangle-best';
  const START_TIME = 60, ADD_TIME = 15, MAX_TIME = 99;

  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const wrap = document.getElementById('wrap');
  const $ = (id) => document.getElementById(id);
  const levelEl = $('level'), scoreEl = $('score'), bestEl = $('best');
  const timebar = $('timebar'), timetxt = $('timetxt'), crossEl = $('cross');
  const statusEl = $('status'), overlay = $('overlay');

  let best = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { best = 0; }
  function saveBest() { try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* ignore */ } }
  bestEl.textContent = best;

  // ---- state ----
  let W = 0, H = 0, dpr = 1;
  let nodes = [];   // {x, y} normalized 0..1
  let edges = [];   // [a, b]
  let crossing = new Set(); // edge indices that cross something
  let level = 1, score = 0, timeLeft = START_TIME, levelTime = 0;
  let state = 'title'; // title | play | clear | over
  let dragIdx = -1, hoverIdx = -1, selIdx = -1;
  let lastT = 0, clearT = 0, flash = 0;

  // ---- audio ----
  let actx = null;
  function beep(freq, dur, type, vol) {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.12, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + dur);
    } catch (e) { /* ignore */ }
  }

  // ---- geometry ----
  function orient(ax, ay, bx, by, cx, cy) {
    const v = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    return v > 1e-12 ? 1 : v < -1e-12 ? -1 : 0;
  }
  function onSeg(ax, ay, bx, by, px, py) {
    return Math.min(ax, bx) - 1e-9 <= px && px <= Math.max(ax, bx) + 1e-9 &&
           Math.min(ay, by) - 1e-9 <= py && py <= Math.max(ay, by) + 1e-9;
  }
  function segCross(p1, p2, p3, p4) {
    const o1 = orient(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
    const o2 = orient(p1.x, p1.y, p2.x, p2.y, p4.x, p4.y);
    const o3 = orient(p3.x, p3.y, p4.x, p4.y, p1.x, p1.y);
    const o4 = orient(p3.x, p3.y, p4.x, p4.y, p2.x, p2.y);
    if (o1 !== o2 && o3 !== o4) return true;
    if (o1 === 0 && onSeg(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y)) return true;
    if (o2 === 0 && onSeg(p1.x, p1.y, p2.x, p2.y, p4.x, p4.y)) return true;
    if (o3 === 0 && onSeg(p3.x, p3.y, p4.x, p4.y, p1.x, p1.y)) return true;
    if (o4 === 0 && onSeg(p3.x, p3.y, p4.x, p4.y, p2.x, p2.y)) return true;
    return false;
  }
  function edgesCross(e, f, pts) {
    if (e[0] === f[0] || e[0] === f[1] || e[1] === f[0] || e[1] === f[1]) return false;
    return segCross(pts[e[0]], pts[e[1]], pts[f[0]], pts[f[1]]);
  }
  function computeCrossings() {
    crossing = new Set();
    let count = 0;
    for (let i = 0; i < edges.length; i++) {
      for (let j = i + 1; j < edges.length; j++) {
        if (edgesCross(edges[i], edges[j], nodes)) { crossing.add(i); crossing.add(j); count++; }
      }
    }
    crossEl.textContent = count;
    crossEl.classList.toggle('zero', count === 0);
    return count;
  }

  // ---- level generation (always solvable: built planar, then scrambled) ----
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function makeLevel(lv) {
    const n = Math.min(5 + lv, 18);
    const targetEdges = Math.round(n * Math.min(1.25 + lv * 0.05, 1.75));
    for (let tries = 0; tries < 200; tries++) {
      const pts = [];
      let guard = 0;
      while (pts.length < n && guard++ < 5000) {
        const p = { x: Math.random(), y: Math.random() };
        if (pts.every((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 > 0.025)) pts.push(p);
      }
      if (pts.length < n) continue;
      const pairs = [];
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        pairs.push([i, j, (pts[i].x - pts[j].x) ** 2 + (pts[i].y - pts[j].y) ** 2 + Math.random() * 0.05]);
      }
      pairs.sort((a, b) => a[2] - b[2]);
      const es = [], deg = new Array(n).fill(0);
      for (const [a, b] of pairs) {
        if (es.length >= targetEdges) break;
        if (deg[a] >= 4 || deg[b] >= 4) continue;
        const e = [a, b];
        if (es.some((f) => edgesCross(e, f, pts))) continue;
        es.push(e); deg[a]++; deg[b]++;
      }
      if (deg.some((d) => d < 2) || es.length < targetEdges - 1) continue;
      // scramble onto a circle in random order
      for (let s = 0; s < 30; s++) {
        const order = shuffle([...Array(n).keys()]);
        const placed = new Array(n);
        order.forEach((idx, k) => {
          const ang = (k / n) * Math.PI * 2 - Math.PI / 2;
          placed[idx] = { x: 0.5 + Math.cos(ang) * 0.42, y: 0.5 + Math.sin(ang) * 0.42 };
        });
        let c = 0;
        for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) if (edgesCross(es[i], es[j], placed)) c++;
        if (c >= Math.min(2 + lv, 6)) return { nodes: placed, edges: es };
      }
    }
    return null;
  }

  function startLevel() {
    let lvData = null;
    while (!lvData) lvData = makeLevel(level);
    nodes = lvData.nodes; edges = lvData.edges;
    levelTime = 0; dragIdx = -1; selIdx = -1;
    levelEl.textContent = level;
    computeCrossings();
    state = 'play';
    showStatus('レベル ' + level, 900);
  }

  let statusTimer = 0;
  function showStatus(text, ms) {
    statusEl.textContent = text;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { statusEl.textContent = ''; }, ms);
  }

  function startGame() {
    overlay.classList.add('hide');
    level = 1; score = 0; timeLeft = START_TIME;
    scoreEl.textContent = score;
    beep(520, 0.12, 'triangle');
    startLevel();
  }

  function levelClear() {
    state = 'clear'; clearT = 0; flash = 1; dragIdx = -1;
    const gain = 100 + level * 30 + Math.max(0, Math.round((30 - levelTime) * 10));
    score += gain;
    scoreEl.textContent = score;
    timeLeft = Math.min(MAX_TIME, timeLeft + ADD_TIME);
    showStatus('ほどけた！ +' + gain, 1100);
    beep(660, 0.12, 'triangle'); setTimeout(() => beep(880, 0.12, 'triangle'), 110); setTimeout(() => beep(1100, 0.2, 'triangle'), 220);
  }

  function gameOver() {
    state = 'over'; dragIdx = -1;
    const isBest = score > best;
    if (isBest) { best = score; saveBest(); bestEl.textContent = best; }
    beep(220, 0.4, 'sawtooth', 0.08);
    overlay.innerHTML =
      '<h2>タイムアップ！</h2>' +
      '<div class="big">' + score + ' 点</div>' +
      '<p>レベル ' + level + ' まで到達' + (isBest ? '<br><b class="hl">ハイスコア更新！</b>' : '<br>ベスト: ' + best + ' 点') + '</p>' +
      '<button id="retry" class="btn" type="button">もう一度</button>' +
      '<p class="keys">Enter でリトライ</p>';
    overlay.classList.remove('hide');
    $('retry').addEventListener('click', startGame);
  }

  // ---- layout ----
  const PAD = 26;
  function resize() {
    const r = wrap.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const toX = (nx) => PAD + nx * (W - PAD * 2);
  const toY = (ny) => PAD + ny * (H - PAD * 2);
  const fromX = (px) => (px - PAD) / (W - PAD * 2);
  const fromY = (py) => (py - PAD) / (H - PAD * 2);
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  // ---- input ----
  function pos(e) {
    const r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function pick(p) {
    let bi = -1, bd = 30 * 30;
    nodes.forEach((n, i) => {
      const d = (toX(n.x) - p.x) ** 2 + (toY(n.y) - p.y) ** 2;
      if (d < bd) { bd = d; bi = i; }
    });
    return bi;
  }
  cv.addEventListener('pointerdown', (e) => {
    if (state !== 'play') return;
    const i = pick(pos(e));
    if (i >= 0) {
      dragIdx = i; selIdx = i;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      beep(440, 0.05, 'sine', 0.06);
    }
    e.preventDefault();
  });
  cv.addEventListener('pointermove', (e) => {
    const p = pos(e);
    if (dragIdx >= 0 && state === 'play') {
      nodes[dragIdx].x = clamp01(fromX(p.x));
      nodes[dragIdx].y = clamp01(fromY(p.y));
      if (computeCrossings() === 0) levelClear();
    } else {
      hoverIdx = state === 'play' ? pick(p) : -1;
      cv.style.cursor = hoverIdx >= 0 ? 'grab' : 'default';
    }
  });
  const endDrag = () => { dragIdx = -1; };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (state === 'title' || state === 'over')) { e.preventDefault(); startGame(); return; }
    if (state !== 'play') return;
    if (e.key === 'Tab') {
      e.preventDefault();
      const n = nodes.length;
      selIdx = selIdx < 0 ? 0 : (selIdx + (e.shiftKey ? n - 1 : 1)) % n;
      return;
    }
    const step = e.shiftKey ? 0.05 : 0.015;
    let dx = 0, dy = 0;
    if (e.key === 'ArrowLeft') dx = -step; else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step; else if (e.key === 'ArrowDown') dy = step;
    else return;
    e.preventDefault();
    if (selIdx < 0) selIdx = 0;
    nodes[selIdx].x = clamp01(nodes[selIdx].x + dx);
    nodes[selIdx].y = clamp01(nodes[selIdx].y + dy);
    if (computeCrossings() === 0) levelClear();
  });
  $('start').addEventListener('click', startGame);

  // ---- drawing ----
  function drawBoard() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#e2c497'); g.addColorStop(1, '#c9a26f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(120,80,40,.13)'; ctx.lineWidth = 2;
    for (let y = 18; y < H; y += 36) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 20) ctx.lineTo(x, y + Math.sin(x * 0.02 + y) * 3);
      ctx.stroke();
    }
  }
  function drawRope(a, b, bad, done) {
    const x1 = toX(a.x), y1 = toY(a.y), x2 = toX(b.x), y2 = toY(b.y);
    ctx.lineCap = 'round';
    if (bad) {
      ctx.strokeStyle = 'rgba(239,68,68,.35)'; ctx.lineWidth = 14;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(60,35,15,.55)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(x1, y1 + 2); ctx.lineTo(x2, y2 + 2); ctx.stroke();
    ctx.strokeStyle = bad ? '#dc2626' : done ? '#16a34a' : '#f5e6c4';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    // twisted rope texture
    ctx.strokeStyle = bad ? 'rgba(127,29,29,.6)' : done ? 'rgba(20,83,45,.5)' : 'rgba(146,104,58,.6)';
    ctx.lineWidth = 2; ctx.setLineDash([3, 5]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.setLineDash([]);
  }
  function drawPeg(n, i) {
    const x = toX(n.x), y = toY(n.y);
    const active = i === dragIdx, sel = i === selIdx, hov = i === hoverIdx;
    const r = active ? 15 : 12;
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.arc(x + 2, y + 4, r, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 2, x, y, r);
    g.addColorStop(0, '#fde68a'); g.addColorStop(1, active ? '#d97706' : '#b45309');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2; ctx.stroke();
    if (sel || hov) {
      ctx.strokeStyle = sel ? '#fff' : 'rgba(255,255,255,.6)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, r + 6, 0, Math.PI * 2); ctx.stroke();
    }
  }
  function draw() {
    drawBoard();
    const done = state === 'clear';
    edges.forEach((e, i) => { if (!crossing.has(i)) drawRope(nodes[e[0]], nodes[e[1]], false, done); });
    edges.forEach((e, i) => { if (crossing.has(i)) drawRope(nodes[e[0]], nodes[e[1]], true, false); });
    nodes.forEach(drawPeg);
    if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + flash * 0.4 + ')'; ctx.fillRect(0, 0, W, H); }
  }

  function updateTimeUI() {
    const t = Math.max(0, timeLeft);
    timebar.style.width = (t / MAX_TIME * 100) + '%';
    timebar.classList.toggle('low', t < 10);
    timetxt.textContent = Math.ceil(t) + '秒';
  }

  function loop(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0);
    lastT = t;
    if (state === 'play') {
      timeLeft -= dt; levelTime += dt;
      if (timeLeft <= 0) { timeLeft = 0; gameOver(); }
    } else if (state === 'clear') {
      clearT += dt;
      if (clearT > 1.0) { level++; startLevel(); }
    }
    flash = Math.max(0, flash - dt * 2);
    updateTimeUI();
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  resize();
  // demo tangle behind the title
  const demo = makeLevel(3);
  nodes = demo.nodes; edges = demo.edges; computeCrossings();
  requestAnimationFrame(loop);
})();

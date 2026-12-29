(() => {
  'use strict';

  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const wrap = document.getElementById('wrap');
  const $ = (id) => document.getElementById(id);
  const crossEl = $('cross');
  const statusEl = $('status'), overlay = $('overlay');

  // ---- state ----
  let W = 0, H = 0, dpr = 1;
  let nodes = [     // {x, y} normalized 0..1
    { x: 0.15, y: 0.3 }, { x: 0.85, y: 0.3 }, { x: 0.15, y: 0.9 }, { x: 0.85, y: 0.9 }, { x: 0.5, y: 0.05 }
  ];
  let edges = [[0, 1], [2, 3], [0, 3], [1, 2], [0, 4], [1, 4]];   // [a, b]
  let crossing = new Set(); // edge indices that cross something
  let state = 'title'; // title | play | clear | over
  let dragIdx = -1, hoverIdx = -1, selIdx = -1;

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

  let statusTimer = 0;
  function showStatus(text, ms) {
    statusEl.textContent = text;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { statusEl.textContent = ''; }, ms);
  }

  function startGame() {
    overlay.classList.add('hide');
    state = 'play';
  }

  function levelClear() {
    state = 'clear'; dragIdx = -1;
    showStatus('ほどけた！', 1100);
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
  }

  function loop() {
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  resize();
  computeCrossings();
  requestAnimationFrame(loop);
})();

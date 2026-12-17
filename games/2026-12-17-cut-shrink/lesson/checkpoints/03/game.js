(() => {
  'use strict';
  const W = 360, H = 540;
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const ui = {
    stage: $('stage-no'), score: $('score'), best: $('best'), bar: $('areabar'), mark: $('goalmark'),
    pct: $('areapct'), goal: $('goal'), cuts: $('cuts'), lives: $('lives'), msg: $('msg'),
    overlay: $('overlay'), ovTitle: $('ov-title'), ovText: $('ov-text'), start: $('start')
  };

  // ---------- geometry ----------
  const cross = (ax, ay, bx, by) => ax * by - ay * bx;
  function area(p) {
    let s = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; }
    return s / 2;
  }
  // chord of infinite line a-b through convex polygon
  function chord(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, pts = [];
    for (let i = 0; i < p.length; i++) {
      const q = p[i], r = p[(i + 1) % p.length];
      const sq = cross(dx, dy, q.x - a.x, q.y - a.y), sr = cross(dx, dy, r.x - a.x, r.y - a.y);
      if ((sq > 0) !== (sr > 0)) { const t = sq / (sq - sr); pts.push({ x: q.x + (r.x - q.x) * t, y: q.y + (r.y - q.y) * t }); }
    }
    return pts.length >= 2 ? [pts[0], pts[1]] : null;
  }

  // ---------- state ----------
  let state = 'title';
  let stage = 1;
  let board = [], orig = [], origArea = 1;
  let drag = null;

  function makeShape(n) {
    const kinds = n === 1 ? [4] : [4, 5, 6, 6, 7, 8];
    const k = kinds[Math.floor(Math.random() * kinds.length)];
    const pts = [];
    if (k === 4) {
      const w = 140 + Math.random() * 20, h = 200 + Math.random() * 20, rot = n === 1 ? 0 : (Math.random() - 0.5) * 0.5;
      [[-w, -h], [w, -h], [w, h], [-w, h]].forEach(([x, y]) => {
        pts.push({ x: W / 2 + x * Math.cos(rot) - y * Math.sin(rot), y: H / 2 + x * Math.sin(rot) + y * Math.cos(rot) });
      });
    } else {
      const R = 168, rot = Math.random() * Math.PI * 2;
      for (let i = 0; i < k; i++) {
        const a = rot + i / k * Math.PI * 2;
        pts.push({ x: W / 2 + Math.cos(a) * R, y: H / 2 + Math.sin(a) * R * 1.35 });
      }
      // keep within world
      pts.forEach((q) => { q.x = Math.max(12, Math.min(W - 12, q.x)); q.y = Math.max(12, Math.min(H - 12, q.y)); });
    }
    if (area(pts) < 0) pts.reverse();
    return pts;
  }

  function setupStage() {
    board = makeShape(stage);
    orig = board.map((q) => ({ x: q.x, y: q.y }));
    origArea = Math.abs(area(board));
    state = 'play';
  }

  function tryCut(a, b) {
    // ステップ4で板を切る処理を書く
  }

  function startGame() {
    stage = 1;
    ui.overlay.classList.add('hide');
    setupStage();
  }

  // ---------- input ----------
  let view = { s: 1, ox: 0, oy: 0 }, dpr = 1;
  function resize() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const s = Math.min(r.width / W, r.height / H) * 0.96;
    view = { s, ox: (r.width - W * s) / 2, oy: (r.height - H * s) / 2 };
  }
  window.addEventListener('resize', resize);
  function toWorld(e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left - view.ox) / view.s, y: (e.clientY - r.top - view.oy) / view.s };
  }
  cv.addEventListener('pointerdown', (e) => {
    if (state !== 'play') return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const p = toWorld(e);
    drag = { a: p, b: p, id: e.pointerId };
  });
  cv.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) drag.b = toWorld(e); });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.b = toWorld(e);
    const d = drag; drag = null;
    tryCut(d.a, d.b);
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', () => { drag = null; });
  ui.start.addEventListener('click', startGame);

  // ---------- update ----------
  function update(dt) {
    // ステップ4から中身を足していく
  }

  // ---------- draw ----------
  function polyPath(p) {
    ctx.beginPath(); ctx.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length; i++) ctx.lineTo(p[i].x, p[i].y);
    ctx.closePath();
  }
  function drawBoardShape(p, alpha) {
    ctx.save(); ctx.globalAlpha = alpha;
    polyPath(p);
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#ffd48a'); g.addColorStop(1, '#f19a4c');
    ctx.fillStyle = g; ctx.fill();
    ctx.clip();
    ctx.strokeStyle = 'rgba(160,90,30,.18)'; ctx.lineWidth = 2;
    for (let y = -H; y < H * 2; y += 18) { ctx.beginPath(); ctx.moveTo(-W, y); ctx.lineTo(W * 2, y + 40); ctx.stroke(); }
    ctx.restore();
    ctx.save(); ctx.globalAlpha = alpha;
    polyPath(p); ctx.strokeStyle = '#8a4b1c'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.s, view.s);
    if (board.length) {
      // original outline + goal hint
      ctx.save(); polyPath(orig); ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
      drawBoardShape(board, 1);
      if (drag && state === 'play') {
        const len = Math.hypot(drag.b.x - drag.a.x, drag.b.y - drag.a.y);
        if (len > 8) {
          const ch = chord(board, drag.a, drag.b);
          if (ch) {
            ctx.save(); ctx.setLineDash([10, 7]); ctx.lineWidth = 3;
            ctx.strokeStyle = 'rgba(255,255,255,.95)';
            ctx.beginPath(); ctx.moveTo(ch[0].x, ch[0].y); ctx.lineTo(ch[1].x, ch[1].y); ctx.stroke(); ctx.restore();
          }
          ctx.beginPath(); ctx.moveTo(drag.a.x, drag.a.y); ctx.lineTo(drag.b.x, drag.b.y);
          ctx.strokeStyle = 'rgba(255,240,200,.5)'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
        }
      }
    }
  }

  // title demo board
  function demo() { stage = 1; board = makeShape(2); orig = board.map((q) => ({ x: q.x, y: q.y })); origArea = Math.abs(area(board)); }

  let last = performance.now();
  function loop(t) {
    const dt = Math.min(0.033, (t - last) / 1000); last = t;
    update(dt); draw();
    requestAnimationFrame(loop);
  }
  resize(); demo();
  requestAnimationFrame(loop);
})();

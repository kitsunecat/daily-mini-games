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
  function area(p) {
    let s = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; }
    return s / 2;
  }

  // ---------- state ----------
  let state = 'title';
  let stage = 1;
  let board = [], orig = [], origArea = 1;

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

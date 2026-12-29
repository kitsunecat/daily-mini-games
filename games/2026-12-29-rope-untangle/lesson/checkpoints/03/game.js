(() => {
  'use strict';

  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const wrap = document.getElementById('wrap');
  const $ = (id) => document.getElementById(id);
  const overlay = $('overlay');

  // ---- state ----
  let W = 0, H = 0, dpr = 1;
  let nodes = [     // {x, y} normalized 0..1
    { x: 0.15, y: 0.3 }, { x: 0.85, y: 0.3 }, { x: 0.15, y: 0.9 }, { x: 0.85, y: 0.9 }, { x: 0.5, y: 0.05 }
  ];
  let edges = [[0, 1], [2, 3], [0, 3], [1, 2], [0, 4], [1, 4]];   // [a, b]
  let state = 'title'; // title | play | clear | over
  let dragIdx = -1, hoverIdx = -1, selIdx = -1;

  function startGame() {
    overlay.classList.add('hide');
    state = 'play';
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

  // ---- input ----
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
    edges.forEach((e) => drawRope(nodes[e[0]], nodes[e[1]], false, false));
    nodes.forEach(drawPeg);
  }

  function loop() {
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(loop);
})();

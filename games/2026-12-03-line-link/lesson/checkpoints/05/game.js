(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const scoreEl = $('score'), timeEl = $('time'), bestEl = $('best');
  const levelEl = $('level'), fillEl = $('fill'), toastEl = $('toast');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');

  const COLORS = ['#ff4d5e', '#3d8bff', '#3ccf6e', '#ffd23f', '#ff8a2b', '#b45cff', '#2fe0e0', '#ff6fc8', '#a8e05a', '#c99a6a', '#e8e8f0'];

  let N = 5, ends = [], epMap = [], paths = [], solution = null;
  let state = 'title';
  let drawing = -1;
  let geo = { x: 0, y: 0, cell: 40, size: 200 };

  // ---------- puzzle generation ----------
  function neighbors(c) {
    const x = c % N, y = (c / N) | 0, r = [];
    if (x > 0) r.push(c - 1);
    if (x < N - 1) r.push(c + 1);
    if (y > 0) r.push(c - N);
    if (y < N - 1) r.push(c + N);
    return r;
  }
  const adjacent = (a, b) => neighbors(a).includes(b);

  // sample board (each array is one color's answer)
  const SAMPLE = [
    [0, 5, 10, 15, 16, 17],
    [1, 2, 3, 4, 9],
    [6, 11, 12, 7, 8],
    [20, 21, 22, 23, 24, 19, 14, 13, 18],
  ];

  function newPuzzle() {
    const segs = SAMPLE;
    N = 5;
    solution = segs;
    ends = segs.map(s => [s[0], s[s.length - 1]]);
    epMap = new Array(N * N).fill(-1);
    ends.forEach((e, i) => { epMap[e[0]] = i; epMap[e[1]] = i; });
    paths = ends.map(() => []);
    drawing = -1;
    layout();
    updateFill();
  }

  // ---------- state helpers ----------
  function complete(i) {
    const p = paths[i];
    if (p.length < 2) return false;
    const a = p[0], b = p[p.length - 1], e = ends[i];
    return (a === e[0] && b === e[1]) || (a === e[1] && b === e[0]);
  }
  function fillRatio() {
    let filled = 0;
    // endpoints alone don't count unless a line is drawn through them
    const covered = new Array(N * N).fill(false);
    paths.forEach(p => p.forEach(c => { covered[c] = true; }));
    for (let c = 0; c < N * N; c++) if (covered[c]) filled++;
    return filled / (N * N);
  }
  function updateFill() {
    const done = paths.filter((_, i) => complete(i)).length;
    fillEl.textContent = 'つないだ ' + done + '/' + ends.length + '・うめ ' + Math.round(fillRatio() * 100) + '%';
  }

  // ---------- input ----------
  function cellAt(px, py) {
    const x = Math.floor((px - geo.x) / geo.cell), y = Math.floor((py - geo.y) / geo.cell);
    if (x < 0 || y < 0 || x >= N || y >= N) return -1;
    return y * N + x;
  }
  function evtPos(e) {
    const r = cv.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function startDraw(c) {
    if (c < 0) return;
    if (epMap[c] >= 0) {
      const i = epMap[c];
      paths[i] = [c];
      drawing = i;
    } else {
      const i = paths.findIndex(p => p.includes(c));
      if (i < 0) return;
      paths[i] = paths[i].slice(0, paths[i].indexOf(c) + 1);
      drawing = i;
    }
    updateFill();
  }

  function stepTo(c) {
    const i = drawing;
    const p = paths[i];
    const last = p[p.length - 1];
    if (c === last) return;
    if (!adjacent(last, c)) return;
    const k = p.indexOf(c);
    if (k >= 0) { paths[i] = p.slice(0, k + 1); return; }
    if (complete(i)) return; // already connected; only backtracking allowed
    if (epMap[c] >= 0 && epMap[c] !== i) return; // other color's dot
    if (epMap[c] === i && c === p[0]) return;
    // cut other line passing here
    for (let j = 0; j < paths.length; j++) {
      if (j === i) continue;
      const q = paths[j].indexOf(c);
      if (q >= 0) paths[j] = paths[j].slice(0, q);
    }
    p.push(c);
  }

  function moveDraw(c) {
    if (drawing < 0 || c < 0) return;
    // walk cell-by-cell toward target (handles fast drags)
    let guard = 0;
    while (guard++ < 30) {
      const p = paths[drawing];
      const last = p[p.length - 1];
      if (last === c) break;
      if (p.includes(c)) { stepTo(c); break; }
      const lx = last % N, ly = (last / N) | 0, cx = c % N, cy = (c / N) | 0;
      let nx = lx, ny = ly;
      if (Math.abs(cx - lx) >= Math.abs(cy - ly)) nx += Math.sign(cx - lx); else ny += Math.sign(cy - ly);
      const before = p.length;
      stepTo(ny * N + nx);
      const after = paths[drawing];
      if (after.length === before && after[after.length - 1] === last) break; // blocked
    }
    updateFill();
  }

  function endDraw() {
    if (drawing < 0) return;
    // a lone dot isn't a line
    if (paths[drawing].length < 2) paths[drawing] = [];
    drawing = -1;
    updateFill();
    checkClear();
  }

  function checkClear() {
    if (state !== 'play') return;
    if (!paths.every((_, i) => complete(i))) return;
    if (fillRatio() < 1) {
      toast('マスをうめよう！');
      return;
    }
    toast('クリア！');
  }

  let toastTimer = 0;
  function toast(t) {
    toastEl.textContent = t;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 900);
  }

  cv.addEventListener('pointerdown', e => {
    if (state !== 'play') return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const [x, y] = evtPos(e);
    startDraw(cellAt(x, y));
  });
  cv.addEventListener('pointermove', e => {
    if (drawing < 0) return;
    e.preventDefault();
    const [x, y] = evtPos(e);
    moveDraw(cellAt(x, y));
  });
  ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, endDraw));

  function resetBoard() {
    if (state !== 'play') return;
    paths = ends.map(() => []);
    drawing = -1;
    updateFill();
  }
  $('reset').addEventListener('click', resetBoard);
  startBtn.addEventListener('click', start);

  // ---------- flow ----------
  function start() {
    state = 'play';
    overlay.classList.add('hide');
    newPuzzle();
  }

  // ---------- render ----------
  let W = 0, H = 0, dpr = 1;
  function layout() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const size = Math.min(W - 20, H - 20);
    geo.cell = Math.floor(size / N);
    geo.size = geo.cell * N;
    geo.x = Math.round((W - geo.size) / 2);
    geo.y = Math.round((H - geo.size) / 2);
  }
  window.addEventListener('resize', layout);

  const center = c => [geo.x + (c % N + 0.5) * geo.cell, geo.y + (((c / N) | 0) + 0.5) * geo.cell];

  function hexA(hex, a) {
    const v = parseInt(hex.slice(1), 16);
    return 'rgba(' + (v >> 16) + ',' + ((v >> 8) & 255) + ',' + (v & 255) + ',' + a + ')';
  }

  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!ends.length) {
      // title backdrop
      return;
    }
    const cs = geo.cell;
    // board
    ctx.fillStyle = '#0c1020';
    ctx.fillRect(geo.x - 4, geo.y - 4, geo.size + 8, geo.size + 8);
    // tinted filled cells
    paths.forEach((p, i) => {
      ctx.fillStyle = hexA(COLORS[i % COLORS.length], complete(i) ? 0.22 : 0.12);
      p.forEach(c => ctx.fillRect(geo.x + (c % N) * cs, geo.y + ((c / N) | 0) * cs, cs, cs));
    });
    // grid
    ctx.strokeStyle = 'rgba(160,180,255,.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k <= N; k++) {
      ctx.moveTo(geo.x + k * cs + 0.5, geo.y); ctx.lineTo(geo.x + k * cs + 0.5, geo.y + geo.size);
      ctx.moveTo(geo.x, geo.y + k * cs + 0.5); ctx.lineTo(geo.x + geo.size, geo.y + k * cs + 0.5);
    }
    ctx.stroke();
    // lines
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    paths.forEach((p, i) => {
      if (p.length < 2) return;
      ctx.strokeStyle = COLORS[i % COLORS.length];
      ctx.lineWidth = cs * 0.34;
      ctx.beginPath();
      p.forEach((c, k) => { const [x, y] = center(c); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
    });
    // dots
    ends.forEach((e, i) => {
      e.forEach(c => {
        const [x, y] = center(c);
        ctx.fillStyle = COLORS[i % COLORS.length];
        ctx.beginPath(); ctx.arc(x, y, cs * 0.36, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        ctx.beginPath(); ctx.arc(x - cs * 0.1, y - cs * 0.1, cs * 0.1, 0, Math.PI * 2); ctx.fill();
        if (complete(i)) {
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(x, y, cs * 0.36, 0, Math.PI * 2); ctx.stroke();
        }
      });
    });
    // drawing cursor highlight
    if (drawing >= 0) {
      const p = paths[drawing];
      const [x, y] = center(p[p.length - 1]);
      ctx.fillStyle = hexA(COLORS[drawing % COLORS.length], 0.35);
      ctx.beginPath(); ctx.arc(x, y, cs * 0.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  function loop() {
    render();
    requestAnimationFrame(loop);
  }

  layout();
  requestAnimationFrame(loop);
})();

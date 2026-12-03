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
  let geo = { x: 0, y: 0, cell: 40, size: 200 };

  // ---------- puzzle generation ----------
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
    layout();
  }

  // ---------- input ----------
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
    // grid
    ctx.strokeStyle = 'rgba(160,180,255,.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k <= N; k++) {
      ctx.moveTo(geo.x + k * cs + 0.5, geo.y); ctx.lineTo(geo.x + k * cs + 0.5, geo.y + geo.size);
      ctx.moveTo(geo.x, geo.y + k * cs + 0.5); ctx.lineTo(geo.x + geo.size, geo.y + k * cs + 0.5);
    }
    ctx.stroke();
    // dots
    ends.forEach((e, i) => {
      e.forEach(c => {
        const [x, y] = center(c);
        ctx.fillStyle = COLORS[i % COLORS.length];
        ctx.beginPath(); ctx.arc(x, y, cs * 0.36, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        ctx.beginPath(); ctx.arc(x - cs * 0.1, y - cs * 0.1, cs * 0.1, 0, Math.PI * 2); ctx.fill();
      });
    });
  }

  function loop() {
    render();
    requestAnimationFrame(loop);
  }

  layout();
  requestAnimationFrame(loop);
})();

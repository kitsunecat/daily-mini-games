(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const scoreEl = $('score'), timeEl = $('time'), bestEl = $('best');
  const levelEl = $('level'), fillEl = $('fill'), toastEl = $('toast');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');

  const COLORS = ['#ff4d5e', '#3d8bff', '#3ccf6e', '#ffd23f', '#ff8a2b', '#b45cff', '#2fe0e0', '#ff6fc8', '#a8e05a', '#c99a6a', '#e8e8f0'];
  const BEST_KEY = 'line-link-best';
  const START_TIME = 90, CLEAR_BONUS = 8, SKIP_PENALTY = 10;

  let best = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { best = 0; }
  bestEl.textContent = best;

  let N = 5, ends = [], epMap = [], paths = [], solution = null;
  let state = 'title', score = 0, timeLeft = START_TIME, stage = 1, lastT = 0;
  let drawing = -1, cleared = false, clearAnim = 0;
  let geo = { x: 0, y: 0, cell: 40, size: 200 };

  // ---------- sound ----------
  let actx = null;
  function beep(freq, dur, type, vol) {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.08, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + dur);
    } catch (e) { /* no audio */ }
  }

  // ---------- puzzle generation ----------
  const rnd = n => Math.floor(Math.random() * n);
  function neighbors(c) {
    const x = c % N, y = (c / N) | 0, r = [];
    if (x > 0) r.push(c - 1);
    if (x < N - 1) r.push(c + 1);
    if (y > 0) r.push(c - N);
    if (y < N - 1) r.push(c + N);
    return r;
  }
  const adjacent = (a, b) => neighbors(a).includes(b);

  function hamiltonPath() {
    // zig-zag start, then randomize with backbite moves
    let p = [];
    for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) p.push(y * N + (y % 2 ? N - 1 - i : i));
    const iters = N * N * 40;
    for (let k = 0; k < iters; k++) {
      if (Math.random() < 0.5) p.reverse();
      const end = p[p.length - 1];
      const nb = neighbors(end).filter(c => c !== p[p.length - 2]);
      const n = nb[rnd(nb.length)];
      const i = p.indexOf(n);
      // reverse p[i+1 .. end]
      const tail = p.splice(i + 1).reverse();
      p = p.concat(tail);
    }
    return p;
  }

  function generate(size, flows) {
    N = size;
    for (let tries = 0; tries < 200; tries++) {
      const p = hamiltonPath();
      const L = p.length;
      // random lengths >= 3 summing to L
      const lens = new Array(flows).fill(3);
      let rest = L - flows * 3;
      while (rest > 0) { lens[rnd(flows)]++; rest--; }
      let idx = 0, ok = true;
      const segs = [];
      for (const len of lens) {
        const s = p.slice(idx, idx + len); idx += len;
        if (adjacent(s[0], s[s.length - 1])) { ok = false; break; }
        segs.push(s);
      }
      if (!ok) continue;
      // avoid very lopsided boards
      const mx = Math.max(...lens);
      if (mx > L * 0.4 && tries < 150) continue;
      return segs;
    }
    return null;
  }

  function sizeFor(st) {
    if (st <= 2) return [5, 5];
    if (st <= 5) return [6, 6];
    if (st <= 9) return [7, 7 + (st > 7 ? 1 : 0)];
    return [8, 8 + (st > 12 ? 1 : 0)];
  }

  function newPuzzle() {
    const [size, flows] = sizeFor(stage);
    let segs = null;
    let f = flows;
    while (!segs) { segs = generate(size, f); f--; }
    solution = segs;
    ends = segs.map(s => [s[0], s[s.length - 1]]);
    epMap = new Array(N * N).fill(-1);
    ends.forEach((e, i) => { epMap[e[0]] = i; epMap[e[1]] = i; });
    paths = ends.map(() => []);
    drawing = -1; cleared = false;
    levelEl.textContent = 'STAGE ' + stage + '・' + N + '×' + N;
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
      beep(520, 0.06, 'triangle');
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
    if (epMap[c] === i) { beep(780, 0.12, 'triangle', 0.1); }
    else beep(300 + p.length * 18, 0.03, 'sine', 0.03);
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
    if (state !== 'play' || cleared) return;
    if (!paths.every((_, i) => complete(i))) return;
    if (fillRatio() < 1) {
      toast('マスをうめよう！');
      return;
    }
    cleared = true;
    const pts = N * N * 10 + Math.ceil(timeLeft) * 2;
    score += pts;
    timeLeft += CLEAR_BONUS;
    scoreEl.textContent = score;
    toast('クリア！ +' + pts);
    beep(660, 0.1, 'triangle', 0.1);
    setTimeout(() => beep(880, 0.1, 'triangle', 0.1), 100);
    setTimeout(() => beep(1100, 0.18, 'triangle', 0.1), 200);
    clearAnim = 1;
    setTimeout(() => {
      if (state !== 'play') return;
      stage++;
      newPuzzle();
    }, 700);
  }

  let toastTimer = 0;
  function toast(t) {
    toastEl.textContent = t;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 900);
  }

  cv.addEventListener('pointerdown', e => {
    if (state !== 'play' || cleared) return;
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
    if (state !== 'play' || cleared) return;
    paths = ends.map(() => []);
    drawing = -1;
    updateFill();
  }
  function skip() {
    if (state !== 'play' || cleared) return;
    timeLeft -= SKIP_PENALTY;
    toast('スキップ −' + SKIP_PENALTY + '秒');
    beep(200, 0.15, 'square', 0.05);
    if (timeLeft <= 0) { timeLeft = 0; gameOver(); return; }
    newPuzzle();
  }
  $('reset').addEventListener('click', resetBoard);
  $('skip').addEventListener('click', skip);

  document.addEventListener('keydown', e => {
    if ((e.key === ' ' || e.key === 'Enter') && state !== 'play') { e.preventDefault(); start(); }
    else if (e.key === 'r' || e.key === 'R') resetBoard();
    else if (e.key === 's' || e.key === 'S') skip();
  });
  startBtn.addEventListener('click', start);

  // ---------- flow ----------
  function start() {
    state = 'play';
    score = 0; stage = 1; timeLeft = START_TIME;
    scoreEl.textContent = '0';
    overlay.classList.add('hide');
    beep(440, 0.08, 'triangle');
    newPuzzle();
    lastT = performance.now();
  }

  function gameOver() {
    state = 'over';
    drawing = -1;
    let rec = false;
    if (score > best) {
      best = score; rec = true;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* ignore */ }
      bestEl.textContent = best;
    }
    ovTitle.textContent = 'タイムアップ！';
    ovText.innerHTML = 'STAGE ' + stage + ' まで到達<br>スコア <b class="hl">' + score + '</b>' + (rec ? '<br><b class="hl">ハイスコア更新！</b>' : '<br>ベスト ' + best);
    startBtn.textContent = 'もう一度';
    overlay.classList.remove('hide');
    beep(330, 0.3, 'sawtooth', 0.05);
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
    const pulse = clearAnim > 0 ? 1 + clearAnim * 0.25 : 1;
    ends.forEach((e, i) => {
      e.forEach(c => {
        const [x, y] = center(c);
        ctx.fillStyle = COLORS[i % COLORS.length];
        ctx.beginPath(); ctx.arc(x, y, cs * 0.36 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        ctx.beginPath(); ctx.arc(x - cs * 0.1, y - cs * 0.1, cs * 0.1, 0, Math.PI * 2); ctx.fill();
        if (complete(i)) {
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(x, y, cs * 0.36 * pulse, 0, Math.PI * 2); ctx.stroke();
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

  function loop(t) {
    const dt = Math.min(0.1, (t - lastT) / 1000 || 0);
    lastT = t;
    if (state === 'play' && !cleared) {
      timeLeft -= dt;
      if (timeLeft <= 0) { timeLeft = 0; gameOver(); }
    }
    if (clearAnim > 0) clearAnim = Math.max(0, clearAnim - dt * 2.5);
    timeEl.textContent = Math.ceil(timeLeft);
    timeEl.classList.toggle('low', state === 'play' && timeLeft < 10);
    render();
    requestAnimationFrame(loop);
  }

  // demo board behind the title
  function demo() {
    stage = 1;
    newPuzzle();
    // show the solution for two colors as a teaser
    paths[0] = solution[0].slice();
    if (paths[1]) paths[1] = solution[1].slice(0, Math.max(2, solution[1].length >> 1));
    updateFill();
  }
  layout();
  demo();
  requestAnimationFrame(loop);
  // test hook
  window.__lineLink = { get solution() { return solution; }, get paths() { return paths; }, get state() { return state; },
    solve(nLines) { solution.forEach((s, i) => { if (nLines == null || i < nLines) paths[i] = s.slice(); }); updateFill(); checkClear(); } };
})();

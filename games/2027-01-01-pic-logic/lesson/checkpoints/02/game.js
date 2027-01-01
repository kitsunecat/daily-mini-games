(() => {
  'use strict';

  // ---------- パズル（お正月の絵） ----------
  const COLORS = {
    r: '#d8324a', y: '#e8b84a', w: '#f1e6cf', k: '#4a2a1e', g: '#2f9a58',
    b: '#3d6fc4', o: '#f08a2c', p: '#f08aa8', s: '#9a6a3e'
  };
  const PUZZLES = [
    { name: '初日の出', rows: ['..r..', '.rrr.', 'rrrrr', '.....', 'bbbbb'] },
    { name: '富士山', rows: ['..w..', '.www.', '.bbb.', 'bbbbb', 'bbbbb'] },
    { name: '鏡もち', rows: ['...oo...', '..gooo..', '.wwwwww.', 'wwwwwwww', '.wwwwww.', 'wwwwwwww', '.rrrrrr.', '..rrrr..'] },
    { name: 'たこあげ', rows: ['...rr...', '..rrrr..', '.rryyrr.', 'rryyyyrr', '.rryyrr.', '..rrrr..', '...rr...', '...k....'] },
    { name: 'ひつじ（2027年は未年）', rows: ['..........', '....wwww..', '..wwwwwwww', 'kkwwwwwwww', 'kkkwwwwwww', '.kkwwwwwww', '..wwwwwwww', '...wwwwww.', '...k.k.k.k', '...k.k.k.k'] },
    { name: '羽子板', rows: ['...rrrr...', '..rrrrrr..', '..rryyrr..', '..ryyyyr..', '..rryyrr..', '..rrrrrr..', '...rrrr...', '....ss....', '....ss....', '....ss....'] },
    { name: '日の出と富士', rows: ['.......rr.', '......rrrr', '......rrrr', '.......rr.', '....ww....', '...wwww...', '..bbbbbb..', '.bbbbbbbb.', 'bbbbbbbbbb', 'gggggggggg'] },
    { name: 'だるま', rows: ['...rrrr...', '..rrrrrr..', '.rwwwwwwr.', '.rwkwwkwr.', '.rwwwwwwr.', 'rrrwwwwrrr', 'rrrrrrrrrr', 'rryrrrryrr', '.rrrrrrrr.', '..rrrrrr..'] },
    { name: '門松', rows: ['.g..g..g..', '.g..g..g..', '.g..g..g..', '.g..g..g..', '.gg.gg.gg.', '.gggggggg.', 'ssssssssss', '.ssssssss.', '.ssssssss.', '.ssssssss.'] },
    { name: 'うめの花', rows: ['...pp.....', '..pppp....', '.pppppppp.', 'pppyyppppp', '.ppyyyypp.', '.pppyyppp.', 'pppppppppp', '.pppppppp.', '..pp..pp..', '..........'] }
  ];

  function clues(line) {
    const out = []; let c = 0;
    for (const v of line) { if (v) c++; else if (c) { out.push(c); c = 0; } }
    if (c) out.push(c);
    return out.length ? out : [0];
  }

  // ---------- 状態 ----------
  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const overlay = $('overlay');

  let pz = null;           // 現在のパズル
  let layout = null;

  function loadPuzzle(i) {
    const src = PUZZLES[i % PUZZLES.length];
    const n = src.rows.length;
    const sol = src.rows.map(r => r.split('').map(ch => ch === '.' ? 0 : 1));
    pz = {
      name: src.name, n, rows: src.rows, sol,
      rowClues: sol.map(r => clues(r)),
      colClues: sol[0].map((_, x) => clues(sol.map(r => r[x])))
    };
    $('pname').textContent = 'No.' + (i + 1) + '　？？？';
    $('stage-no').textContent = i + 1;
    resize();
  }

  // ---------- レイアウト ----------
  function resize() {
    const r = cv.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(1, Math.round(r.width * dpr));
    cv.height = Math.max(1, Math.round(r.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!pz) return;
    const n = pz.n;
    const maxRow = Math.max(...pz.rowClues.map(c => c.length));
    const maxCol = Math.max(...pz.colClues.map(c => c.length));
    const W = r.width - 16, H = r.height - 16;
    // 数字欄はマスの 0.62 倍 × 個数ぶん
    const k = 0.62;
    const cell = Math.floor(Math.min(W / (n + maxRow * k), H / (n + maxCol * k), 56));
    const clueW = Math.ceil(maxRow * k * cell), clueH = Math.ceil(maxCol * k * cell);
    const total = clueW + n * cell, totalH = clueH + n * cell;
    const ox = Math.floor((r.width - total) / 2) + clueW;
    const oy = Math.floor((r.height - totalH) / 2) + clueH;
    layout = { cell, ox, oy, clueW, clueH, w: r.width, h: r.height };
  }

  // ---------- 描画 ----------
  function draw() {
    const L = layout;
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!pz || !L) return;
    const { cell, ox, oy } = L, n = pz.n;
    const k = cell * 0.62;
    // 盤の背景
    ctx.fillStyle = '#fff8ec';
    ctx.fillRect(ox, oy, n * cell, n * cell);
    // 数字
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 ' + Math.max(10, Math.floor(cell * 0.46)) + 'px system-ui, sans-serif';
    ctx.fillStyle = '#fff8ec';
    for (let y = 0; y < n; y++) {
      const c = pz.rowClues[y];
      for (let i = 0; i < c.length; i++) {
        ctx.fillText(String(c[i]), ox - (c.length - i - 0.5) * k - 3, oy + (y + 0.5) * cell);
      }
    }
    for (let x = 0; x < n; x++) {
      const c = pz.colClues[x];
      for (let i = 0; i < c.length; i++) {
        ctx.fillText(String(c[i]), ox + (x + 0.5) * cell, oy - (c.length - i - 0.5) * k - 3);
      }
    }
    // 罫線
    for (let i = 0; i <= n; i++) {
      const bold = i % 5 === 0 || i === n;
      ctx.strokeStyle = bold ? '#7a3a44' : '#d9c6b4';
      ctx.lineWidth = bold ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(ox + i * cell, oy); ctx.lineTo(ox + i * cell, oy + n * cell); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ox, oy + i * cell); ctx.lineTo(ox + n * cell, oy + i * cell); ctx.stroke();
    }
  }

  // ---------- 進行 ----------
  function hidePanel() { overlay.classList.add('hide'); }

  let idx = 0;             // 練習用：いま何枚目か
  function start() {
    hidePanel();
    loadPuzzle(idx);
  }
  $('start').addEventListener('click', start);
  // 練習用：キャンバスをクリックすると次の絵へ（ステップ3で消します）
  cv.addEventListener('click', () => { idx++; loadPuzzle(idx); });

  function loop() {
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  // タイトル画面の背景に最初の盤を見せる
  loadPuzzle(0);
  loop();
})();

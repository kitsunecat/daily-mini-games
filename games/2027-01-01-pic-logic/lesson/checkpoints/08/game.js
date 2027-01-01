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
  const RANDOM_COLORS = ['r', 'b', 'g', 'o', 'p', 'k'];

  function randomPuzzle(n, idx) {
    // ゆるくかたまったランダム模様（解の一意性は不要：まちがいは即判定するため）
    let g = [];
    for (let y = 0; y < n; y++) { g.push([]); for (let x = 0; x < n; x++) g[y].push(Math.random() < 0.55 ? 1 : 0); }
    for (let pass = 0; pass < 2; pass++) {
      const ng = g.map(r => r.slice());
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        let c = 0, t = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const yy = y + dy, xx = x + dx;
          if (yy < 0 || xx < 0 || yy >= n || xx >= n) continue;
          t++; c += g[yy][xx];
        }
        ng[y][x] = c * 2 > t ? 1 : (c * 2 === t ? g[y][x] : 0);
      }
      g = ng;
    }
    const col = RANDOM_COLORS[idx % RANDOM_COLORS.length];
    return { name: 'ふしぎ模様 #' + (idx + 1), rows: g.map(r => r.map(v => v ? col : '.').join('')) };
  }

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
  const BEST_KEY = 'pic-logic-best';
  let best = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { best = 0; }
  $('best').textContent = best;

  let st = null;           // ゲーム状態
  let pz = null;           // 現在のパズル
  let mode = 1;            // 1: ぬる, 2: ×
  let layout = null;
  let drag = null;
  let cursor = { x: 0, y: 0, show: false };
  let flash = [];          // まちがい演出
  let playing = false;
  let audio = null;

  function beep(freq, dur, type, vol) {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.08, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
      o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
    } catch (e) { /* 音なしで続行 */ }
  }

  function loadPuzzle(i) {
    const src = i < PUZZLES.length ? PUZZLES[i] : randomPuzzle(10, i - PUZZLES.length);
    const n = src.rows.length;
    const sol = src.rows.map(r => r.split('').map(ch => ch === '.' ? 0 : 1));
    // ランダムで空すぎる行/列だらけなら作り直し
    const filled = sol.flat().reduce((a, b) => a + b, 0);
    if (i >= PUZZLES.length && filled < n * 3) return loadPuzzle(i);
    pz = {
      name: src.name, n, rows: src.rows, sol,
      state: sol.map(r => r.map(() => 0)), // 0:未 1:ぬり 2:× 3:自動×
      rowClues: sol.map(r => clues(r)),
      colClues: sol[0].map((_, x) => clues(sol.map(r => r[x]))),
      left: filled, start: performance.now()
    };
    cursor = { x: 0, y: 0, show: cursor.show };
    $('pname').textContent = 'No.' + (i + 1) + '　？？？';
    $('stage-no').textContent = i + 1;
    resize();
  }

  function updateHud() {
    $('score').textContent = st.score;
    $('life').textContent = '♥'.repeat(st.life) + '♡'.repeat(Math.max(0, 3 - st.life));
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

  function lineDone(cells, sol) {
    for (let i = 0; i < sol.length; i++) if (sol[i] && cells[i] !== 1) return false;
    return true;
  }
  function rowDone(y) { return lineDone(pz.state[y], pz.sol[y]); }
  function colDone(x) { return lineDone(pz.state.map(r => r[x]), pz.sol.map(r => r[x])); }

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
    // カーソル行列のハイライト
    const hy = drag ? drag.cy : (cursor.show ? cursor.y : -1);
    const hx = drag ? drag.cx : (cursor.show ? cursor.x : -1);
    ctx.fillStyle = 'rgba(232,184,74,.18)';
    if (hy >= 0) ctx.fillRect(ox - L.clueW, oy + hy * cell, L.clueW + n * cell, cell);
    if (hx >= 0) ctx.fillRect(ox + hx * cell, oy - L.clueH, cell, L.clueH + n * cell);
    // 数字
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 ' + Math.max(10, Math.floor(cell * 0.46)) + 'px system-ui, sans-serif';
    for (let y = 0; y < n; y++) {
      const c = pz.rowClues[y], done = rowDone(y);
      ctx.fillStyle = done ? 'rgba(255,248,236,.35)' : '#fff8ec';
      for (let i = 0; i < c.length; i++) {
        ctx.fillText(String(c[i]), ox - (c.length - i - 0.5) * k - 3, oy + (y + 0.5) * cell);
      }
    }
    for (let x = 0; x < n; x++) {
      const c = pz.colClues[x], done = colDone(x);
      ctx.fillStyle = done ? 'rgba(255,248,236,.35)' : '#fff8ec';
      for (let i = 0; i < c.length; i++) {
        ctx.fillText(String(c[i]), ox + (x + 0.5) * cell, oy - (c.length - i - 0.5) * k - 3);
      }
    }
    // マス
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const s = pz.state[y][x], px = ox + x * cell, py = oy + y * cell;
      if (s === 1) {
        ctx.fillStyle = pz.cleared ? COLORS[pz.rows[y][x]] : '#3a1a22';
        ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
      } else if (s >= 2) {
        ctx.strokeStyle = s === 2 ? '#b0505e' : 'rgba(150,110,100,.55)';
        ctx.lineWidth = Math.max(1.5, cell * 0.07);
        const m = cell * 0.28;
        ctx.beginPath();
        ctx.moveTo(px + m, py + m); ctx.lineTo(px + cell - m, py + cell - m);
        ctx.moveTo(px + cell - m, py + m); ctx.lineTo(px + m, py + cell - m);
        ctx.stroke();
      }
    }
    // まちがい演出
    const now = performance.now();
    flash = flash.filter(f => now - f.t < 600);
    for (const f of flash) {
      ctx.fillStyle = 'rgba(255,60,80,' + (0.6 * (1 - (now - f.t) / 600)) + ')';
      ctx.fillRect(ox + f.x * cell, oy + f.y * cell, cell, cell);
    }
    // 罫線
    for (let i = 0; i <= n; i++) {
      const bold = i % 5 === 0 || i === n;
      ctx.strokeStyle = bold ? '#7a3a44' : '#d9c6b4';
      ctx.lineWidth = bold ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(ox + i * cell, oy); ctx.lineTo(ox + i * cell, oy + n * cell); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ox, oy + i * cell); ctx.lineTo(ox + n * cell, oy + i * cell); ctx.stroke();
    }
    if (cursor.show && !drag && playing) {
      ctx.strokeStyle = '#e8b84a'; ctx.lineWidth = 3;
      ctx.strokeRect(ox + cursor.x * cell + 1.5, oy + cursor.y * cell + 1.5, cell - 3, cell - 3);
    }
  }

  // ---------- 操作 ----------
  function act(x, y, m) {
    // 戻り値: false ならドラッグ中断
    const s = pz.state[y][x];
    if (s !== 0) return true;
    const want = pz.sol[y][x];
    if (m === 1) {
      if (want) { pz.state[y][x] = 1; pz.left--; st.score += 10; beep(520 + Math.random() * 60, 0.06, 'triangle', 0.05); }
      else { pz.state[y][x] = 2; mistake(x, y); return false; }
    } else {
      if (!want) { pz.state[y][x] = 2; beep(300, 0.04, 'sine', 0.03); }
      else { pz.state[y][x] = 1; pz.left--; mistake(x, y); return false; }
    }
    autoCross(x, y);
    updateHud();
    if (pz.left === 0) clearPuzzle();
    return true;
  }

  function autoCross(x, y) {
    if (rowDone(y)) for (let i = 0; i < pz.n; i++) if (pz.state[y][i] === 0) pz.state[y][i] = 3;
    if (colDone(x)) for (let i = 0; i < pz.n; i++) if (pz.state[i][x] === 0) pz.state[i][x] = 3;
  }

  function mistake(x, y) {
    st.life--; st.miss++;
    flash.push({ x, y, t: performance.now() });
    beep(140, 0.25, 'sawtooth', 0.07);
    if (navigator.vibrate) try { navigator.vibrate(80); } catch (e) { /* noop */ }
    autoCross(x, y);
    updateHud();
    if (pz.left === 0) { clearPuzzle(); return; }
    if (st.life <= 0) gameOver();
  }

  function cellAt(px, py) {
    const L = layout; if (!L || !pz) return null;
    const x = Math.floor((px - L.ox) / L.cell), y = Math.floor((py - L.oy) / L.cell);
    if (x < 0 || y < 0 || x >= pz.n || y >= pz.n) return null;
    return { x, y };
  }

  function pos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  cv.addEventListener('pointerdown', e => {
    if (!playing) return;
    e.preventDefault();
    const p = pos(e), c = cellAt(p.x, p.y);
    if (!c) return;
    cursor.show = false;
    // 右クリックは × として扱う
    const m = e.button === 2 ? 2 : mode;
    drag = { sx: c.x, sy: c.y, cx: c.x, cy: c.y, axis: null, m, id: e.pointerId };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    if (!act(c.x, c.y, m)) drag = null;
  });
  cv.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id || !playing) return;
    const p = pos(e), L = layout;
    let x = Math.floor((p.x - L.ox) / L.cell), y = Math.floor((p.y - L.oy) / L.cell);
    if (!drag.axis) {
      if (x !== drag.sx) drag.axis = 'h'; else if (y !== drag.sy) drag.axis = 'v'; else return;
    }
    if (drag.axis === 'h') y = drag.sy; else x = drag.sx;
    x = Math.max(0, Math.min(pz.n - 1, x)); y = Math.max(0, Math.min(pz.n - 1, y));
    // 飛ばしたマスも順にうめる
    while (drag && (drag.cx !== x || drag.cy !== y) && playing) {
      drag.cx += Math.sign(x - drag.cx); drag.cy += Math.sign(y - drag.cy);
      if (!act(drag.cx, drag.cy, drag.m)) { drag = null; break; }
    }
  });
  const endDrag = () => { drag = null; };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('contextmenu', e => e.preventDefault());

  function setMode(m) {
    mode = m;
    $('mode-fill').classList.toggle('on', m === 1);
    $('mode-x').classList.toggle('on', m === 2);
  }
  $('mode-fill').addEventListener('click', () => setMode(1));
  $('mode-x').addEventListener('click', () => setMode(2));

  document.addEventListener('keydown', e => {
    if (!playing) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const b = overlay.querySelector('button'); if (b && !overlay.classList.contains('hide')) b.click(); }
      return;
    }
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mv) {
      e.preventDefault();
      cursor.show = true;
      cursor.x = (cursor.x + mv[0] + pz.n) % pz.n; cursor.y = (cursor.y + mv[1] + pz.n) % pz.n;
      if (e.shiftKey && cursor.hold) act(cursor.x, cursor.y, cursor.hold);
    } else if (e.key === 'z' || e.key === 'Z' || e.key === ' ' || e.key === 'Enter') {
      e.preventDefault(); cursor.show = true; act(cursor.x, cursor.y, 1);
    } else if (e.key === 'x' || e.key === 'X') {
      e.preventDefault(); cursor.show = true; act(cursor.x, cursor.y, 2);
    } else if (e.key === 'Tab' || e.key === 'm' || e.key === 'M') {
      e.preventDefault(); setMode(mode === 1 ? 2 : 1);
    }
  });

  // ---------- 進行 ----------
  function elapsed() { return (performance.now() - pz.start) / 1000; }

  function clearPuzzle() {
    playing = false; drag = null;
    pz.cleared = true;
    const sec = elapsed();
    const par = pz.n * pz.n * 1.2;
    const timeBonus = Math.max(0, Math.round((par - sec) * 3));
    const clearBonus = 100 + st.idx * 30;
    st.score += clearBonus + timeBonus;
    const heal = st.life < 3;
    if (heal) st.life++;
    updateHud();
    $('pname').textContent = 'No.' + (st.idx + 1) + '　' + pz.name;
    [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'triangle', 0.06), i * 110));
    setTimeout(() => {
      showPanel(
        '<h2>できた！</h2>' +
        '<canvas id="pic" width="' + pz.n * 16 + '" height="' + pz.n * 16 + '"></canvas>' +
        '<p><b class="big" style="font-size:24px">' + pz.name + '</b></p>' +
        '<p>クリア +' + clearBonus + '　タイム +' + timeBonus + (heal ? '<br><b class="warn">♥ 1つ回復！</b>' : '') + '</p>' +
        '<button id="next" class="btn" type="button">つぎの絵へ</button>'
      );
      const pc = $('pic').getContext('2d');
      pz.rows.forEach((row, y) => row.split('').forEach((ch, x) => {
        if (ch !== '.') { pc.fillStyle = COLORS[ch]; pc.fillRect(x * 16, y * 16, 16, 16); }
      }));
      $('next').addEventListener('click', () => { st.idx++; hidePanel(); loadPuzzle(st.idx); playing = true; });
    }, 700);
  }

  function gameOver() {
    playing = false; drag = null;
    const newBest = st.score > best;
    if (newBest) { best = st.score; try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* noop */ } }
    $('best').textContent = best;
    beep(220, 0.4, 'square', 0.05);
    setTimeout(() => {
      showPanel(
        '<h2>ゲームオーバー</h2>' +
        '<p>完成させた絵: ' + st.idx + ' 枚</p>' +
        '<div class="big">' + st.score + '</div>' +
        (newBest ? '<p><b class="warn">ハイスコア更新！</b></p>' : '<p>ベスト: ' + best + '</p>') +
        '<button id="retry" class="btn" type="button">もう一度</button>'
      );
      $('retry').addEventListener('click', start);
    }, 500);
  }

  function showPanel(html) { overlay.innerHTML = html; overlay.classList.remove('hide'); }
  function hidePanel() { overlay.classList.add('hide'); }

  function start() {
    st = { score: 0, life: 3, idx: 0, miss: 0 };
    hidePanel();
    setMode(1);
    loadPuzzle(0);
    updateHud();
    playing = true;
    beep(660, 0.1, 'triangle', 0.05);
  }
  $('start').addEventListener('click', start);

  function loop() {
    if (pz && playing) {
      const s = Math.floor(elapsed());
      $('timer').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  // タイトル画面の背景に最初の盤を見せる
  loadPuzzle(0);
  loop();
})();

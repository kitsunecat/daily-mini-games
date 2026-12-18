(() => {
  'use strict';
  const N = 5;

  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const wrap = $('wrap'), overlay = $('overlay');
  const ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');
  const statusEl = $('status');

  let board, turn, selected, legal, lastMove, anim, state = 'title';
  let busy = false;
  let W = 0, H = 0, DPR = 1, bx = 0, by = 0, cell = 60;

  const isWhite = p => p && p === p.toUpperCase();
  const colorOf = p => (p ? (isWhite(p) ? 'w' : 'b') : null);
  const kind = p => p.toLowerCase();

  function initialBoard() {
    const b = new Array(N * N).fill('');
    const back = ['r', 'n', 'b', 'q', 'k'];
    for (let c = 0; c < N; c++) {
      b[c] = back[c];
      b[N + c] = 'p';
      b[3 * N + c] = 'P';
      b[4 * N + c] = back[c].toUpperCase();
    }
    return b;
  }

  // ---------- move generation ----------
  const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const inB = (r, c) => r >= 0 && r < N && c >= 0 && c < N;

  function pseudoMoves(b, side) {
    const out = [];
    for (let i = 0; i < N * N; i++) {
      const p = b[i];
      if (!p || colorOf(p) !== side) continue;
      const r = (i / N) | 0, c = i % N, k = kind(p);
      const add = (rr, cc) => {
        const j = rr * N + cc, t = b[j];
        if (t && colorOf(t) === side) return false;
        out.push({ from: i, to: j, cap: t });
        return !t;
      };
      if (k === 'p') {
        const dir = side === 'w' ? -1 : 1, rr = r + dir;
        if (inB(rr, c) && !b[rr * N + c]) out.push({ from: i, to: rr * N + c, cap: '' });
        for (const dc of [-1, 1]) {
          const cc = c + dc;
          if (inB(rr, cc)) {
            const t = b[rr * N + cc];
            if (t && colorOf(t) !== side) out.push({ from: i, to: rr * N + cc, cap: t });
          }
        }
      } else if (k === 'n' || k === 'k') {
        for (const [dr, dc] of (k === 'n' ? KN : KG)) if (inB(r + dr, c + dc)) add(r + dr, c + dc);
      } else {
        const dirs = k === 'r' ? ORTH : k === 'b' ? DIAG : ORTH.concat(DIAG);
        for (const [dr, dc] of dirs) {
          let rr = r + dr, cc = c + dc;
          while (inB(rr, cc) && add(rr, cc)) { rr += dr; cc += dc; }
        }
      }
    }
    return out;
  }

  function attacked(b, sq, bySide) {
    return pseudoMoves(b, bySide).some(m => m.to === sq);
  }
  function kingSq(b, side) {
    const k = side === 'w' ? 'K' : 'k';
    return b.indexOf(k);
  }
  function inCheck(b, side) {
    const ks = kingSq(b, side);
    return ks >= 0 && attacked(b, ks, side === 'w' ? 'b' : 'w');
  }
  function apply(b, m) {
    const nb = b.slice();
    let p = nb[m.from];
    const r = (m.to / N) | 0;
    if (kind(p) === 'p' && (r === 0 || r === N - 1)) p = isWhite(p) ? 'Q' : 'q';
    nb[m.to] = p; nb[m.from] = '';
    return nb;
  }
  function legalMoves(b, side) {
    return pseudoMoves(b, side).filter(m => !inCheck(apply(b, m), side));
  }

  // ---------- drawing ----------
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 3);
    W = wrap.clientWidth; H = wrap.clientHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const size = Math.max(100, Math.min(W - 20, H - 70));
    cell = Math.floor(size / N);
    bx = Math.round((W - cell * N) / 2);
    by = Math.max(10, Math.round((H - 50 - cell * N) / 2));
  }

  function poly(pts, s, x, y) {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * s, y + py * s) : ctx.moveTo(x + px * s, y + py * s)));
    ctx.closePath();
  }
  function circ(cx, cy, r, s, x, y) {
    ctx.beginPath(); ctx.arc(x + cx * s, y + cy * s, r * s, 0, Math.PI * 2);
  }
  function drawPiece(p, x, y, s) {
    const w = isWhite(p), k = kind(p);
    const fill = w ? '#f8f3e6' : '#2c2a35', line = w ? '#3a332a' : '#e6dcc4';
    ctx.lineWidth = Math.max(1.5, s * 0.035); ctx.lineJoin = 'round';
    ctx.fillStyle = fill; ctx.strokeStyle = line;
    const fs = () => { ctx.fill(); ctx.stroke(); };
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = s * 0.06; ctx.shadowOffsetY = s * 0.03;
    poly([[0.24, 0.9], [0.76, 0.9], [0.72, 0.8], [0.28, 0.8]], s, x, y); fs();
    ctx.restore();
    switch (k) {
      case 'p':
        poly([[0.34, 0.8], [0.66, 0.8], [0.56, 0.5], [0.44, 0.5]], s, x, y); fs();
        circ(0.5, 0.4, 0.13, s, x, y); fs();
        break;
      case 'r':
        poly([[0.33, 0.8], [0.67, 0.8], [0.64, 0.42], [0.36, 0.42]], s, x, y); fs();
        poly([[0.3, 0.42], [0.7, 0.42], [0.7, 0.22], [0.62, 0.22], [0.62, 0.3], [0.55, 0.3], [0.55, 0.22],
          [0.45, 0.22], [0.45, 0.3], [0.38, 0.3], [0.38, 0.22], [0.3, 0.22]], s, x, y); fs();
        break;
      case 'n':
        poly([[0.3, 0.8], [0.7, 0.8], [0.68, 0.5], [0.62, 0.3], [0.52, 0.2], [0.47, 0.13], [0.43, 0.22],
          [0.3, 0.33], [0.24, 0.47], [0.3, 0.52], [0.4, 0.47], [0.47, 0.44], [0.36, 0.62]], s, x, y); fs();
        ctx.fillStyle = line; circ(0.43, 0.31, 0.03, s, x, y); ctx.fill();
        break;
      case 'b':
        poly([[0.34, 0.8], [0.66, 0.8], [0.57, 0.62], [0.43, 0.62]], s, x, y); fs();
        ctx.beginPath(); ctx.ellipse(x + 0.5 * s, y + 0.45 * s, 0.14 * s, 0.2 * s, 0, 0, Math.PI * 2); fs();
        circ(0.5, 0.2, 0.05, s, x, y); fs();
        ctx.beginPath(); ctx.moveTo(x + 0.46 * s, y + 0.36 * s); ctx.lineTo(x + 0.56 * s, y + 0.46 * s); ctx.stroke();
        break;
      case 'q':
        poly([[0.3, 0.8], [0.7, 0.8], [0.77, 0.3], [0.63, 0.52], [0.5, 0.24], [0.37, 0.52], [0.23, 0.3]], s, x, y); fs();
        for (const [cx, cy] of [[0.23, 0.27], [0.5, 0.2], [0.77, 0.27]]) { circ(cx, cy, 0.05, s, x, y); fs(); }
        break;
      case 'k':
        poly([[0.31, 0.8], [0.69, 0.8], [0.64, 0.42], [0.36, 0.42]], s, x, y); fs();
        poly([[0.32, 0.42], [0.68, 0.42], [0.64, 0.33], [0.36, 0.33]], s, x, y); fs();
        poly([[0.46, 0.33], [0.54, 0.33], [0.54, 0.22], [0.61, 0.22], [0.61, 0.15], [0.54, 0.15], [0.54, 0.08],
          [0.46, 0.08], [0.46, 0.15], [0.39, 0.15], [0.39, 0.22], [0.46, 0.22]], s, x, y); fs();
        break;
    }
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    // frame
    ctx.fillStyle = '#5b3d26';
    roundRect(bx - 8, by - 8, cell * N + 16, cell * N + 16, 12); ctx.fill();
    const checkSq = board && inCheck(board, turn) ? kingSq(board, turn) : -1;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const i = r * N + c, x = bx + c * cell, y = by + r * cell;
      ctx.fillStyle = (r + c) % 2 ? '#8fb39b' : '#eef1dc';
      ctx.fillRect(x, y, cell, cell);
      if (lastMove && (lastMove.from === i || lastMove.to === i)) {
        ctx.fillStyle = 'rgba(255,214,90,.45)'; ctx.fillRect(x, y, cell, cell);
      }
      if (selected === i) { ctx.fillStyle = 'rgba(47,174,138,.55)'; ctx.fillRect(x, y, cell, cell); }
      if (i === checkSq) {
        const g = ctx.createRadialGradient(x + cell / 2, y + cell / 2, 2, x + cell / 2, y + cell / 2, cell * 0.7);
        g.addColorStop(0, 'rgba(255,40,40,.9)'); g.addColorStop(1, 'rgba(255,40,40,0)');
        ctx.fillStyle = g; ctx.fillRect(x, y, cell, cell);
      }
    }
    // labels
    ctx.fillStyle = 'rgba(40,40,40,.55)'; ctx.font = `bold ${Math.max(9, cell * 0.14)}px system-ui,sans-serif`;
    for (let c = 0; c < N; c++) { ctx.textAlign = 'right'; ctx.fillText('abcde'[c], bx + (c + 1) * cell - 3, by + N * cell - 4); }
    for (let r = 0; r < N; r++) { ctx.textAlign = 'left'; ctx.fillText(String(N - r), bx + 3, by + r * cell + cell * 0.18); }
    if (!board) return;
    // pieces
    for (let i = 0; i < N * N; i++) {
      const p = board[i]; if (!p) continue;
      if (anim && anim.to === i) continue;
      drawPiece(p, bx + (i % N) * cell, by + ((i / N) | 0) * cell, cell);
    }
    // legal targets
    if (selected != null) {
      for (const m of legal.filter(m => m.from === selected)) {
        const x = bx + (m.to % N) * cell + cell / 2, y = by + ((m.to / N) | 0) * cell + cell / 2;
        ctx.beginPath();
        if (m.cap) { ctx.lineWidth = cell * 0.07; ctx.strokeStyle = 'rgba(230,80,40,.8)'; ctx.arc(x, y, cell * 0.42, 0, Math.PI * 2); ctx.stroke(); }
        else { ctx.fillStyle = 'rgba(30,110,90,.55)'; ctx.arc(x, y, cell * 0.14, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    if (anim) {
      const t = Math.min(1, (now - anim.t0) / anim.dur), e = 1 - Math.pow(1 - t, 3);
      const fx = anim.from % N, fy = (anim.from / N) | 0, tx = anim.to % N, ty = (anim.to / N) | 0;
      drawPiece(anim.piece, bx + (fx + (tx - fx) * e) * cell, by + (fy + (ty - fy) * e) * cell, cell);
      if (t >= 1) { const cb = anim.done; anim = null; cb && cb(); }
    }
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function loop(now) { draw(now); requestAnimationFrame(loop); }

  // ---------- game flow ----------
  function setStatus(t, warn) { statusEl.textContent = t; statusEl.className = warn ? 'warn' : ''; }

  function startRound() {
    board = initialBoard(); turn = 'w'; selected = null; lastMove = null; anim = null;
    busy = false; state = 'play';
    legal = legalMoves(board, 'w');
    overlay.classList.add('hide');
    setStatus('白の番');
  }

  function doMove(m, after) {
    board = apply(board, m);
    lastMove = m; selected = null;
    anim = { from: m.from, to: m.to, piece: board[m.to], t0: performance.now(), dur: 180, done: after };
  }

  function afterMove() {
    turn = turn === 'w' ? 'b' : 'w';
    const ms = legalMoves(board, turn);
    const name = turn === 'w' ? '白' : '黒';
    if (!ms.length) {
      state = 'over';
      if (inCheck(board, turn)) return setStatus(`チェックメイト！ ${name}の負け`, true);
      return setStatus('ステイルメイト（引き分け）', true);
    }
    legal = ms; busy = false;
    const chk = inCheck(board, turn);
    setStatus(chk ? `チェック！ ${name}の番` : `${name}の番`, chk);
  }

  function tapCell(i) {
    if (state !== 'play' || busy || anim) return;
    if (selected != null) {
      const m = legal.find(m => m.from === selected && m.to === i);
      if (m) { busy = true; doMove(m, afterMove); return; }
    }
    if (board[i] && colorOf(board[i]) === turn && legal.some(m => m.from === i)) selected = (selected === i ? null : i);
    else if (board[i] && colorOf(board[i]) === turn) { selected = null; setStatus('その駒は今動かせない', true); }
    else selected = null;
  }

  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    const rect = cv.getBoundingClientRect();
    const c = Math.floor((e.clientX - rect.left - bx) / cell), r = Math.floor((e.clientY - rect.top - by) / cell);
    if (!inB(r, c)) { selected = null; return; }
    tapCell(r * N + c);
  });
  startBtn.addEventListener('click', startRound);
  window.addEventListener('resize', resize);

  resize();
  board = initialBoard();
  requestAnimationFrame(loop);
})();

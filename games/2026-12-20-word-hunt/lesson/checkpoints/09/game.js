(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ui = {
    stage: $('stage'), score: $('score'), best: $('best'), theme: $('theme'),
    time: $('time'), bar: $('timebar'), words: $('words'), hint: $('hint'),
    overlay: $('overlay'), ovTitle: $('ov-title'), ovText: $('ov-text'), start: $('start'),
    toast: $('toast'), wrap: $('wrap'),
  };
  const cv = $('cv');
  const ctx = cv.getContext('2d');
  const KEY = 'word-hunt-best';
  let best = 0;
  try { best = parseInt(localStorage.getItem(KEY), 10) || 0; } catch (e) { best = 0; }
  ui.best.textContent = best;

  const THEMES = [
    { name: 'どうぶつ', words: ['いぬ', 'ねこ', 'うさぎ', 'きつね', 'たぬき', 'ぱんだ', 'ぞう', 'きりん', 'らいおん', 'ごりら', 'しまうま', 'かば', 'さる', 'くま', 'りす', 'ひつじ'] },
    { name: 'たべもの', words: ['すし', 'らーめん', 'かれー', 'おにぎり', 'てんぷら', 'うどん', 'そば', 'ぴざ', 'ぱん', 'けーき', 'もち', 'たまご', 'ぎょうざ', 'おでん'] },
    { name: 'くだもの', words: ['りんご', 'みかん', 'ばなな', 'いちご', 'ぶどう', 'めろん', 'もも', 'すいか', 'れもん', 'なし', 'かき', 'きうい', 'さくらんぼ'] },
    { name: 'のりもの', words: ['でんしゃ', 'ばす', 'ふね', 'ひこうき', 'じてんしゃ', 'たくしー', 'ろけっと', 'とらっく', 'ばいく', 'へりこぷたー', 'よっと'] },
    { name: 'しぜん', words: ['やま', 'かわ', 'うみ', 'そら', 'くも', 'あめ', 'ゆき', 'かぜ', 'にじ', 'たいよう', 'ほし', 'つき', 'もり', 'しま', 'たき'] },
    { name: 'ふゆ', words: ['さんた', 'ゆきだるま', 'こたつ', 'てぶくろ', 'まふらー', 'すけーと', 'すきー', 'つらら', 'しもばしら', 'おおみそか', 'としこし', 'かまくら'] },
    { name: 'がっこう', words: ['えんぴつ', 'けしごむ', 'のーと', 'こくばん', 'きょうしつ', 'たいいく', 'さんすう', 'きゅうしょく', 'らんどせる', 'ちょーく'] },
    { name: 'からだ', words: ['あたま', 'かお', 'みみ', 'はな', 'くち', 'ゆび', 'あし', 'ひざ', 'せなか', 'おなか', 'まゆげ', 'ほっぺ', 'かかと'] },
  ];
  const FILL = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわんがぎぐげござじずぜぞだでどばびぶべぼぱぴぷぺぽ';
  const DIRS8 = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]];
  const PALETTE = ['#ff8a65', '#4fc3f7', '#ba68c8', '#81c784', '#ffd54f', '#f06292', '#4db6ac', '#9575cd', '#aed581'];

  let state = 'title';
  let stage = 1, score = 0, timeLeft = 60, maxTime = 60;
  let N = 7, grid = [], targets = [], found = [], themeIdx = 0;
  let sel = null; // {r0,c0,r1,c1}
  let cursor = { r: 0, c: 0 }, keyAnchor = null;
  let hintCell = null, hintUntil = 0, shakeUntil = 0;
  let size = 300, cell = 40, dpr = 1, lastT = 0, usedThemes = [];
  let audioCtx = null;

  function beep(freq, dur, type = 'sine', vol = 0.12) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const t = audioCtx.currentTime;
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + dur);
    } catch (e) { /* no audio */ }
  }

  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function stageConfig(s) {
    if (s === 1) return { n: 7, count: 5, dirs: DIRS8.slice(0, 2), maxLen: 6 };
    if (s === 2) return { n: 8, count: 6, dirs: DIRS8.slice(0, 3), maxLen: 7 };
    if (s === 3) return { n: 8, count: 7, dirs: DIRS8.slice(0, 4), maxLen: 7 };
    return { n: 9, count: Math.min(9, 6 + Math.floor(s / 2)), dirs: DIRS8, maxLen: 8 };
  }

  function buildBoard() {
    const cfg = stageConfig(stage);
    N = cfg.n;
    if (usedThemes.length >= THEMES.length) usedThemes = [];
    const pool = THEMES.map((_, i) => i).filter((i) => !usedThemes.includes(i));
    themeIdx = pool[Math.random() * pool.length | 0];
    usedThemes.push(themeIdx);
    const theme = THEMES[themeIdx];
    for (let attempt = 0; attempt < 50; attempt++) {
      grid = Array.from({ length: N }, () => Array(N).fill(''));
      targets = [];
      const cands = shuffle(theme.words.filter((w) => [...w].length <= Math.min(N, cfg.maxLen)));
      cands.sort((a, b) => [...b].length - [...a].length);
      for (const w of cands) {
        if (targets.length >= cfg.count) break;
        if (place(w, cfg.dirs)) targets.push(w);
      }
      if (targets.length >= Math.min(cfg.count, cands.length)) break;
    }
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!grid[r][c]) grid[r][c] = FILL[Math.random() * FILL.length | 0];
    targets.sort((a, b) => [...a].length - [...b].length);
    found = targets.map(() => null);
    ui.theme.textContent = 'おだい：' + theme.name;
    cursor = { r: 0, c: 0 }; keyAnchor = null; sel = null; hintCell = null;
    renderWords();
    resize();
  }

  function place(word, dirs) {
    const ch = [...word];
    const L = ch.length;
    for (let t = 0; t < 120; t++) {
      const [dc, dr] = dirs[Math.random() * dirs.length | 0];
      const r0 = Math.random() * N | 0, c0 = Math.random() * N | 0;
      const r1 = r0 + dr * (L - 1), c1 = c0 + dc * (L - 1);
      if (r1 < 0 || r1 >= N || c1 < 0 || c1 >= N) continue;
      let ok = true, overlap = 0;
      for (let i = 0; i < L; i++) {
        const g = grid[r0 + dr * i][c0 + dc * i];
        if (g && g !== ch[i]) { ok = false; break; }
        if (g) overlap++;
      }
      if (!ok || overlap === L) continue;
      for (let i = 0; i < L; i++) grid[r0 + dr * i][c0 + dc * i] = ch[i];
      return true;
    }
    return false;
  }

  function renderWords() {
    ui.words.innerHTML = '';
    targets.forEach((w, i) => {
      const li = document.createElement('li');
      li.textContent = w;
      if (found[i]) { li.className = 'found'; li.style.color = found[i].color; }
      ui.words.appendChild(li);
    });
  }

  function resize() {
    const rect = ui.wrap.getBoundingClientRect();
    size = Math.max(160, Math.floor(Math.min(rect.width, rect.height)));
    cell = size / N;
    dpr = window.devicePixelRatio || 1;
    cv.style.width = size + 'px'; cv.style.height = size + 'px';
    cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr);
    draw(performance.now());
  }

  function cellsOf(s) {
    const dr = Math.sign(s.r1 - s.r0), dc = Math.sign(s.c1 - s.c0);
    const L = Math.max(Math.abs(s.r1 - s.r0), Math.abs(s.c1 - s.c0)) + 1;
    const out = [];
    for (let i = 0; i < L; i++) out.push([s.r0 + dr * i, s.c0 + dc * i]);
    return out;
  }

  function snap(r0, c0, rr, cc) {
    // snap free endpoint (fractional cell coords) to one of 8 directions
    const dx = cc - c0, dy = rr - r0;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return { r1: r0, c1: c0 };
    const ang = Math.atan2(dy, dx);
    const k = Math.round(ang / (Math.PI / 4));
    const ux = Math.round(Math.cos(k * Math.PI / 4)), uy = Math.round(Math.sin(k * Math.PI / 4));
    let len = Math.round(Math.abs(ux) && Math.abs(uy) ? (Math.abs(dx) + Math.abs(dy)) / 2 : Math.hypot(dx, dy));
    while (len > 0) {
      const r1 = r0 + uy * len, c1 = c0 + ux * len;
      if (r1 >= 0 && r1 < N && c1 >= 0 && c1 < N) return { r1, c1 };
      len--;
    }
    return { r1: r0, c1: c0 };
  }

  function evalSelection(s) {
    const cs = cellsOf(s);
    if (cs.length < 2) return;
    const str = cs.map(([r, c]) => grid[r][c]).join('');
    const rev = [...str].reverse().join('');
    const i = targets.findIndex((w, k) => !found[k] && (w === str || w === rev));
    if (i >= 0) {
      const color = PALETTE[found.filter(Boolean).length % PALETTE.length];
      found[i] = { s: { ...s }, color };
      const L = cs.length;
      const gain = 50 + L * 20 + stage * 10;
      score += gain;
      timeLeft = Math.min(maxTime + 30, timeLeft + 3 + L);
      hintCell = null;
      showToast(targets[i] + '！ +' + gain);
      [0, 1, 2].forEach((k) => setTimeout(() => beep(660 + k * 220, 0.12, 'triangle'), k * 70));
      renderWords(); updateHud();
      if (found.every(Boolean)) stageClear();
    } else {
      shakeUntil = performance.now() + 250;
      beep(160, 0.15, 'square', 0.06);
    }
  }

  function stageClear() {
    const bonus = Math.ceil(timeLeft) * 5 + stage * 50;
    score += bonus;
    showToast('ステージクリア！ +' + bonus, 1400);
    [523, 659, 784, 1046].forEach((f, k) => setTimeout(() => beep(f, 0.18, 'triangle'), k * 110));
    state = 'clear';
    updateHud();
    setTimeout(() => {
      if (state !== 'clear') return;
      stage++;
      timeLeft = Math.min(maxTime + 30, timeLeft + 15);
      state = 'play';
      buildBoard(); updateHud();
    }, 1400);
  }

  let toastTimer = 0;
  function showToast(t, ms = 900) {
    ui.toast.textContent = t; ui.toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => ui.toast.classList.remove('show'), ms);
  }

  function updateHud() {
    ui.stage.textContent = stage;
    ui.score.textContent = score;
    ui.time.textContent = Math.max(0, Math.ceil(timeLeft));
    ui.bar.style.width = Math.max(0, Math.min(100, timeLeft / maxTime * 100)) + '%';
    ui.bar.classList.toggle('low', timeLeft <= 10);
    ui.hint.disabled = state !== 'play';
    if (score > best) {
      best = score; ui.best.textContent = best;
      try { localStorage.setItem(KEY, String(best)); } catch (e) { /* ignore */ }
    }
  }

  function useHint() {
    if (state !== 'play') return;
    const i = found.findIndex((f) => !f);
    if (i < 0) return;
    const w = targets[i], first = [...w][0], L = [...w].length;
    // locate the word: find a start cell + direction that spells it
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (grid[r][c] !== first) continue;
      for (const [dc, dr] of DIRS8) {
        let ok = true;
        for (let k = 0; k < L && ok; k++) {
          const rr = r + dr * k, cc = c + dc * k;
          if (rr < 0 || rr >= N || cc < 0 || cc >= N || grid[rr][cc] !== [...w][k]) ok = false;
        }
        if (ok) {
          hintCell = { r, c }; hintUntil = performance.now() + 2500;
          score = Math.max(0, score - 30); updateHud(); beep(880, 0.1);
          return;
        }
      }
    }
  }

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = now < shakeUntil ? Math.sin(now / 20) * 4 : 0;
    ctx.clearRect(0, 0, size, size);
    ctx.save(); ctx.translate(sx, 0);
    ctx.fillStyle = '#f4efe2';
    roundRect(0, 0, size, size, 14); ctx.fill();
    // found highlights
    found.forEach((f) => { if (f) capsule(f.s, f.color, 0.55); });
    if (sel) capsule(sel, '#2fae7f', 0.45);
    if (hintCell && now < hintUntil) {
      const a = 0.5 + 0.5 * Math.sin(now / 120);
      ctx.strokeStyle = `rgba(233,150,30,${0.4 + a * 0.6})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc((hintCell.c + 0.5) * cell, (hintCell.r + 0.5) * cell, cell * 0.44, 0, Math.PI * 2); ctx.stroke();
    }
    if (keyAnchor || document.body.dataset.kb === '1') {
      ctx.strokeStyle = '#1d6f9f'; ctx.lineWidth = 3;
      roundRect(cursor.c * cell + 3, cursor.r * cell + 3, cell - 6, cell - 6, 8); ctx.stroke();
    }
    ctx.fillStyle = '#2a2f2c';
    ctx.font = `700 ${Math.floor(cell * 0.56)}px system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      ctx.fillText(grid[r][c] || '', (c + 0.5) * cell, (r + 0.5) * cell + 1);
    }
    ctx.restore();
  }

  function roundRect(x, y, w, h, rad) {
    ctx.beginPath(); ctx.moveTo(x + rad, y); ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad); ctx.arcTo(x, y + h, x, y, rad); ctx.arcTo(x, y, x + w, y, rad); ctx.closePath();
  }
  function capsule(s, color, alpha) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineCap = 'round';
    ctx.lineWidth = cell * 0.78;
    ctx.beginPath();
    ctx.moveTo((s.c0 + 0.5) * cell, (s.r0 + 0.5) * cell);
    ctx.lineTo((s.c1 + 0.5) * cell + 0.01, (s.r1 + 0.5) * cell);
    ctx.stroke(); ctx.restore();
  }

  function loop(t) {
    const dt = Math.min(0.1, (t - (lastT || t)) / 1000); lastT = t;
    if (state === 'play') {
      timeLeft -= dt;
      if (timeLeft <= 0) { timeLeft = 0; gameOver(); }
      updateHudThrottled(t);
    }
    draw(t);
    requestAnimationFrame(loop);
  }
  let lastHud = 0;
  function updateHudThrottled(t) { if (t - lastHud > 150) { lastHud = t; updateHud(); } }

  function startGame() {
    stage = 1; score = 0; maxTime = 60; timeLeft = 60; usedThemes = [];
    state = 'play';
    ui.overlay.classList.add('hide');
    buildBoard(); updateHud();
    beep(520, 0.1, 'triangle');
  }

  function gameOver() {
    state = 'over'; sel = null; keyAnchor = null;
    updateHud();
    const missed = targets.filter((_, i) => !found[i]);
    ui.ovTitle.textContent = 'タイムアップ！';
    ui.ovText.innerHTML = `ステージ <b class="hl">${stage}</b> ／ スコア <b class="hl">${score}</b><br>ベスト ${best}` +
      (missed.length ? `<br><small>見つけられなかったことば：${missed.join('・')}</small>` : '');
    ui.start.textContent = 'もう一度あそぶ';
    ui.overlay.classList.remove('hide');
    beep(300, 0.3, 'sawtooth', 0.08); setTimeout(() => beep(200, 0.4, 'sawtooth', 0.08), 200);
  }

  // pointer input
  function toCell(e) {
    const r = cv.getBoundingClientRect();
    return { rr: (e.clientY - r.top) / cell - 0.5, cc: (e.clientX - r.left) / cell - 0.5 };
  }
  let dragging = false;
  cv.addEventListener('pointerdown', (e) => {
    if (state !== 'play') return;
    e.preventDefault();
    document.body.dataset.kb = '0'; keyAnchor = null;
    const { rr, cc } = toCell(e);
    const r0 = Math.round(rr), c0 = Math.round(cc);
    if (r0 < 0 || r0 >= N || c0 < 0 || c0 >= N) return;
    dragging = true;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    sel = { r0, c0, r1: r0, c1: c0 };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!dragging || !sel) return;
    const { rr, cc } = toCell(e);
    Object.assign(sel, snap(sel.r0, sel.c0, rr, cc));
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    if (sel && state === 'play') evalSelection(sel);
    sel = null;
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', () => { dragging = false; sel = null; });

  // keyboard
  window.addEventListener('keydown', (e) => {
    if (state !== 'play') {
      if ((e.key === 'Enter' || e.key === ' ') && state !== 'clear') { e.preventDefault(); startGame(); }
      return;
    }
    const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (mv) {
      e.preventDefault(); document.body.dataset.kb = '1';
      cursor.r = Math.max(0, Math.min(N - 1, cursor.r + mv[0]));
      cursor.c = Math.max(0, Math.min(N - 1, cursor.c + mv[1]));
      if (keyAnchor) sel = { r0: keyAnchor.r, c0: keyAnchor.c, ...snap(keyAnchor.r, keyAnchor.c, cursor.r, cursor.c) };
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); document.body.dataset.kb = '1';
      if (!keyAnchor) { keyAnchor = { ...cursor }; sel = { r0: cursor.r, c0: cursor.c, r1: cursor.r, c1: cursor.c }; }
      else { if (sel) evalSelection(sel); keyAnchor = null; sel = null; }
    } else if (e.key === 'Escape') { keyAnchor = null; sel = null; }
    else if (e.key === 'h' || e.key === 'H') useHint();
  });

  ui.start.addEventListener('click', startGame);
  ui.hint.addEventListener('click', useHint);
  window.addEventListener('resize', resize);

  // title board preview
  stage = 1; buildBoard(); updateHud();
  requestAnimationFrame(loop);
})();

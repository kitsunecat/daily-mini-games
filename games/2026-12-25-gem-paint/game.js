(() => {
  'use strict';
  const KEY = 'gem-paint-best';
  const N = 12;
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const wrap = document.getElementById('wrap');
  const overlay = document.getElementById('overlay');
  const statusEl = document.getElementById('status');
  const paletteEl = document.getElementById('palette');
  const el = id => document.getElementById(id);

  // ---- pictures (original pixel art, 12x12) ----
  const ARTS = [
    { name: 'クリスマスツリー', pal: { '.': '#1e3a8a', g: '#16a34a', r: '#ef4444', y: '#facc15', b: '#92400e', w: '#f1f5f9' }, rows: [
      '.....yy.....',
      '....yyyy....',
      '.....gg.....',
      '....gggg....',
      '...ggrggg...',
      '..gggggggg..',
      '....gggg....',
      '...ggggyg...',
      '..grggggggg.',
      '.gggggggrgg.',
      '.....bb.....',
      'ww..wbbww.ww'] },
    { name: 'プレゼント', pal: { '.': '#fde68a', r: '#dc2626', y: '#facc15', p: '#7c3aed' }, rows: [
      '............',
      '...yy..yy...',
      '..y..yy..y..',
      '...yyyyyy...',
      '.rrrryyrrrr.',
      '.rrrryyrrrr.',
      '.yyyyyyyyyy.',
      '..rrryyrrr..',
      '..rrryyrrr..',
      '..rrryyrrr..',
      '..rrryyrrr..',
      'pppppppppppp'] },
    { name: 'ゆきだるま', pal: { '.': '#0f172a', w: '#f8fafc', k: '#334155', o: '#f97316', r: '#ef4444', s: '#93c5fd' }, rows: [
      '..s.....s...',
      '....kkkk....',
      '....kkkk.s..',
      '..kkkkkkkk..',
      '...wwwwww...',
      's..wkwwkw...',
      '...wwoowww..',
      '...rrrrrr...',
      '..wwwrwwww..',
      '.wwwwkwwwww.',
      '.wwwwkwwwww.',
      'ssssssssssss'] },
    { name: 'ながれぼし', pal: { '.': '#1e1b4b', y: '#fde047', o: '#fb923c', w: '#e0e7ff' }, rows: [
      '.w.......y..',
      '........yyy.',
      '......yyyyyy',
      '..w....yyyy.',
      '.......yy.y.',
      '.....o......',
      '....o...w...',
      '...o........',
      '..o.....w...',
      '.o..........',
      'o.....w.....',
      '..w.......w.'] },
    { name: 'キャンディ', pal: { '.': '#ecfccb', r: '#e11d48', w: '#ffffff', g: '#22c55e' }, rows: [
      '....rrww....',
      '...wwrrww...',
      '..rr....rr..',
      '..ww....ww..',
      '........rr..',
      '........ww..',
      '........rr..',
      '..g.....ww..',
      '.ggg....rr..',
      '..g.....ww..',
      '........rr..',
      'gggggggggggg'] },
    { name: 'まどあかり', pal: { '.': '#312e81', b: '#78350f', y: '#fbbf24', w: '#f1f5f9', r: '#b91c1c' }, rows: [
      'w...w....w..',
      '.....rr.....',
      '....rrrr....',
      '...rrrrrr...',
      '..rrrrrrrr..',
      '.rrrrrrrrrr.',
      '..bbbbbbbb..',
      '..byybbyyb..',
      '..byybbyyb..',
      '..bbbbbbbb..',
      '..bbbyybbb..',
      'wwwwwyywwwww'] },
    { name: 'おほしさまハート', pal: { '.': '#fce7f3', p: '#ec4899', r: '#be123c', w: '#ffffff', y: '#facc15' }, rows: [
      'y..........y',
      '..pp....pp..',
      '.pppp..pppp.',
      'ppwpppppppp.',
      'pwpppppppppp',
      'pppppppppppr',
      '.pppppppppr.',
      '..ppppppprr.',
      '...pppppr...',
      '....pppr....',
      '.....pr.....',
      'y..........y'] },
    { name: 'ふゆのねこ', pal: { '.': '#bae6fd', o: '#fb923c', w: '#ffffff', k: '#1f2937', p: '#f9a8d4', r: '#dc2626' }, rows: [
      '.o......o...',
      '.oo....oo...',
      '.oooooooo...',
      'oowooooowoo.',
      'ookoooookoo.',
      'ooooopoooo..',
      '.oowwwwoo...',
      '..rrrrrr....',
      '.oooooooo...',
      '.oooooooooo.',
      '.oowooowoo.o',
      'wwwwwwwwwwww'] },
  ];
  // build each art into grid of color indices
  ARTS.forEach(a => {
    const keys = [];
    a.grid = a.rows.map(r => r.padEnd(N, '.').slice(0, N).split('').map(ch => {
      let i = keys.indexOf(ch); if (i < 0) { keys.push(ch); i = keys.length - 1; } return i;
    }));
    a.colors = keys.map(k => a.pal[k] || '#888');
  });

  let W = 360, H = 500, dpr = 1, cell = 28, ox = 0, oy = 0;
  let best = 0;
  try { best = parseInt(localStorage.getItem(KEY), 10) || 0; } catch (e) { best = 0; }
  el('best').textContent = best;

  function resize() {
    const r = wrap.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(200, r.width); H = Math.max(200, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cell = Math.floor(Math.min((W - 12) / N, (H - 12) / N));
    ox = Math.floor((W - cell * N) / 2); oy = Math.floor((H - cell * N) / 2);
  }
  window.addEventListener('resize', resize);

  // ---- audio ----
  let ac = null;
  function beep(f, d, type, vol) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(vol || 0.06, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
    } catch (e) { /* noop */ }
  }
  const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319];

  // ---- state ----
  let state = 'title';
  let art = null, filled = null, wrongFlash = null, sel = 0, remain = [];
  let score = 0, combo = 0, maxCombo = 0, picNo = 0, timeLeft = 90, timeMax = 90;
  let lastT = 0, t = 0, sparks = [], doneAnim = 0, cursor = { x: 0, y: 0, show: false };
  let painting = false, strokeWrong = new Set();

  function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function shade(h, k) {
    const [r, g, b] = hex2rgb(h);
    const f = v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  }

  function updHud() {
    el('score').textContent = score;
    el('best').textContent = best;
    el('pic').textContent = picNo;
    el('cb').textContent = combo;
    el('time').textContent = Math.ceil(Math.max(0, timeLeft));
    const tb = el('timebar');
    tb.style.width = Math.max(0, Math.min(1, timeLeft / timeMax)) * 100 + '%';
    tb.classList.toggle('low', timeLeft < 10);
  }

  function flash(msg, ms) {
    statusEl.textContent = msg;
    clearTimeout(flash.tm);
    flash.tm = setTimeout(() => { statusEl.textContent = ''; }, ms || 1000);
  }

  function buildPalette() {
    paletteEl.innerHTML = '';
    art.colors.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.background = `radial-gradient(circle at 35% 30%, ${shade(c, .5)}, ${c} 55%, ${shade(c, -.35)})`;
      b.innerHTML = `${i + 1}<small></small>`;
      b.addEventListener('pointerdown', e => { e.preventDefault(); select(i); });
      paletteEl.appendChild(b);
    });
    refreshPalette();
  }
  function refreshPalette() {
    [...paletteEl.children].forEach((b, i) => {
      b.classList.toggle('sel', i === sel);
      b.classList.toggle('done', remain[i] === 0);
      b.querySelector('small').textContent = remain[i];
    });
  }
  function select(i) {
    if (!art || i < 0 || i >= art.colors.length) return;
    sel = i; refreshPalette(); beep(400 + i * 60, 0.05, 'triangle', 0.04);
  }

  function loadPicture() {
    art = ARTS[picNo % ARTS.length];
    picNo++;
    filled = art.grid.map(r => r.map(() => false));
    wrongFlash = art.grid.map(r => r.map(() => 0));
    remain = art.colors.map(() => 0);
    art.grid.forEach(r => r.forEach(v => remain[v]++));
    // start with the color that has the most cells
    sel = remain.indexOf(Math.max(...remain));
    doneAnim = 0;
    buildPalette();
    flash(`No.${picNo}「？？？」`, 1200);
    updHud();
  }

  function start() {
    resize();
    score = 0; combo = 0; maxCombo = 0; picNo = 0;
    timeMax = 90; timeLeft = 90;
    sparks = [];
    overlay.classList.add('hide');
    state = 'play';
    loadPicture();
    beep(660, .1, 'triangle'); setTimeout(() => beep(880, .12, 'triangle'), 90);
  }

  function cellAt(px, py) {
    const x = Math.floor((px - ox) / cell), y = Math.floor((py - oy) / cell);
    if (x < 0 || y < 0 || x >= N || y >= N) return null;
    return { x, y };
  }

  function tryFill(x, y) {
    if (state !== 'play' || doneAnim > 0 || filled[y][x]) return;
    const v = art.grid[y][x];
    if (v === sel) {
      filled[y][x] = true;
      remain[v]--;
      combo++; maxCombo = Math.max(maxCombo, combo);
      const mult = 1 + Math.floor(combo / 15);
      score += 10 * mult;
      beep(SCALE[combo % SCALE.length] * (mult > 1 ? 1.5 : 1), 0.06, 'sine', 0.035);
      for (let i = 0; i < 3; i++) sparks.push({ x: ox + (x + .5) * cell, y: oy + (y + .5) * cell, vx: (Math.random() - .5) * 120, vy: (Math.random() - .5) * 120 - 30, life: .5, c: art.colors[v] });
      if (combo % 15 === 0) flash(`COMBO ${combo}！ ×${mult}`, 700);
      if (remain[v] === 0) {
        score += 50;
        const next = remain.findIndex(n => n > 0);
        if (next >= 0) { sel = next; beep(1047, .12, 'triangle', .05); }
      }
      refreshPalette();
      if (remain.every(n => n === 0)) completePicture();
    } else {
      const k = x + ',' + y;
      if (strokeWrong.has(k)) return;
      strokeWrong.add(k);
      wrongFlash[y][x] = .5;
      combo = 0;
      timeLeft -= 2;
      beep(160, .15, 'square', .05);
      flash('ちがう番号！ −2秒', 600);
    }
    updHud();
  }

  function completePicture() {
    const add = Math.max(25, 45 - (picNo - 1) * 3);
    const bonus = 300 + picNo * 100 + Math.ceil(timeLeft) * 5;
    score += bonus;
    timeLeft = Math.min(timeLeft + add, 120); timeMax = Math.max(timeMax, timeLeft);
    doneAnim = 1.6;
    painting = false;
    flash(`「${art.name}」完成！ +${bonus}点 +${add}秒`, 1500);
    [0, 1, 2, 3].forEach(i => setTimeout(() => beep(SCALE[i * 2], .18, 'triangle', .06), i * 110));
    for (let i = 0; i < 40; i++) sparks.push({ x: ox + Math.random() * cell * N, y: oy + Math.random() * cell * N, vx: (Math.random() - .5) * 200, vy: -Math.random() * 200, life: 1.2, c: '#fff' });
  }

  function gameOver() {
    state = 'over';
    painting = false;
    let rec = false;
    if (score > best) { best = score; rec = true; try { localStorage.setItem(KEY, String(best)); } catch (e) { /* noop */ } }
    updHud();
    beep(330, .2, 'triangle'); setTimeout(() => beep(220, .35, 'triangle'), 180);
    overlay.innerHTML = `<h1>タイムアップ</h1>
      <div class="big">${score} 点</div>
      <div class="tally">完成した絵: ${picNo - 1} 枚<br>最大コンボ: ${maxCombo}${rec ? '<br><b class="hl">ハイスコア更新！</b>' : ''}</div>
      <button id="start" type="button">もういちど</button>`;
    overlay.classList.remove('hide');
    el('start').addEventListener('click', start);
  }

  // ---- input ----
  function pos(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  let lastCell = null;
  function paintTo(px, py) {
    const c = cellAt(px, py);
    if (!c) return;
    // interpolate between last cell and this one so fast drags don't skip
    if (lastCell) {
      const dx = c.x - lastCell.x, dy = c.y - lastCell.y, n = Math.max(Math.abs(dx), Math.abs(dy));
      for (let i = 1; i < n; i++) tryFill(Math.round(lastCell.x + dx * i / n), Math.round(lastCell.y + dy * i / n));
    }
    tryFill(c.x, c.y);
    lastCell = c;
  }
  cv.addEventListener('pointerdown', e => {
    if (state !== 'play') return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    painting = true; strokeWrong = new Set(); lastCell = null; cursor.show = false;
    paintTo(...pos(e));
  });
  cv.addEventListener('pointermove', e => { if (painting) paintTo(...pos(e)); });
  const endStroke = () => { painting = false; lastCell = null; };
  cv.addEventListener('pointerup', endStroke);
  cv.addEventListener('pointercancel', endStroke);

  window.addEventListener('keydown', e => {
    if (state !== 'play') {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start(); }
      return;
    }
    if (/^[1-9]$/.test(e.key)) { select(parseInt(e.key, 10) - 1); return; }
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mv) {
      e.preventDefault();
      cursor.show = true;
      cursor.x = Math.max(0, Math.min(N - 1, cursor.x + mv[0]));
      cursor.y = Math.max(0, Math.min(N - 1, cursor.y + mv[1]));
      if (e.shiftKey) { strokeWrong = new Set(); tryFill(cursor.x, cursor.y); }
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault(); cursor.show = true; strokeWrong = new Set(); tryFill(cursor.x, cursor.y);
    }
  });
  el('start').addEventListener('click', start);

  // ---- drawing ----
  function rr(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function drawGem(x, y, s, c, tw) {
    const p = Math.max(1, s * .06);
    const x0 = x + p, y0 = y + p, w = s - p * 2, m = w * .28;
    // facets: top light, left mid, right/bottom dark, center table
    ctx.fillStyle = shade(c, -.35); ctx.fillRect(x0, y0, w, w);
    ctx.fillStyle = shade(c, .35);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + w, y0); ctx.lineTo(x0 + w - m, y0 + m); ctx.lineTo(x0 + m, y0 + m); ctx.fill();
    ctx.fillStyle = shade(c, .1);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + m, y0 + m); ctx.lineTo(x0 + m, y0 + w - m); ctx.lineTo(x0, y0 + w); ctx.fill();
    ctx.fillStyle = shade(c, -.15);
    ctx.beginPath(); ctx.moveTo(x0 + w, y0); ctx.lineTo(x0 + w, y0 + w); ctx.lineTo(x0 + w - m, y0 + w - m); ctx.lineTo(x0 + w - m, y0 + m); ctx.fill();
    ctx.fillStyle = c; ctx.fillRect(x0 + m, y0 + m, w - m * 2, w - m * 2);
    if (tw > 0) {
      ctx.fillStyle = `rgba(255,255,255,${tw})`;
      ctx.beginPath(); ctx.arc(x0 + m * 1.3, y0 + m * 1.3, s * .1, 0, Math.PI * 2); ctx.fill();
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (!art) {
      // title backdrop: a scattered demo of gems
      const s = Math.min(W, H) / 10;
      for (let i = 0; i < 40; i++) {
        const c = ARTS[0].colors[i % ARTS[0].colors.length];
        drawGem((i * 73) % W, (i * 131 + t * 20) % H, s * .6, c, .4);
      }
      return;
    }
    const fs = Math.max(8, Math.floor(cell * .42));
    ctx.font = `700 ${fs}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // board backing
    ctx.fillStyle = '#efe9f7'; rr(ox - 4, oy - 4, cell * N + 8, cell * N + 8, 8); ctx.fill();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const v = art.grid[y][x], px = ox + x * cell, py = oy + y * cell;
      if (filled[y][x]) {
        const tw = Math.max(0, Math.sin(t * 2.2 + x * .9 + y * 1.3) - .7) * 2.5;
        drawGem(px, py, cell, art.colors[v], tw);
      } else {
        const on = v === sel;
        ctx.fillStyle = on ? `rgba(192,38,211,${.18 + .08 * Math.sin(t * 5)})` : ((x + y) % 2 ? '#e7e0f2' : '#f3eef9');
        ctx.fillRect(px, py, cell, cell);
        if (wrongFlash[y][x] > 0) { ctx.fillStyle = `rgba(239,68,68,${wrongFlash[y][x] * 1.6})`; ctx.fillRect(px, py, cell, cell); }
        ctx.fillStyle = on ? '#701a75' : '#8b7fa3';
        ctx.fillText(String(v + 1), px + cell / 2, py + cell / 2 + 1);
      }
    }
    ctx.strokeStyle = 'rgba(80,60,110,.12)'; ctx.lineWidth = 1;
    for (let i = 1; i < N; i++) {
      ctx.beginPath(); ctx.moveTo(ox + i * cell + .5, oy); ctx.lineTo(ox + i * cell + .5, oy + N * cell); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ox, oy + i * cell + .5); ctx.lineTo(ox + N * cell, oy + i * cell + .5); ctx.stroke();
    }
    if (cursor.show && state === 'play') {
      ctx.strokeStyle = '#c026d3'; ctx.lineWidth = 3;
      ctx.strokeRect(ox + cursor.x * cell + 1.5, oy + cursor.y * cell + 1.5, cell - 3, cell - 3);
    }
    if (doneAnim > 0) {
      const a = Math.min(1, doneAnim) * .5;
      const g = ctx.createLinearGradient(ox, oy, ox + cell * N, oy + cell * N);
      const p = (1.6 - doneAnim) / 1.6;
      g.addColorStop(Math.max(0, p - .15), 'rgba(255,255,255,0)');
      g.addColorStop(p, `rgba(255,255,255,${a})`);
      g.addColorStop(Math.min(1, p + .15), 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(ox, oy, cell * N, cell * N);
    }
    sparks.forEach(s => {
      ctx.globalAlpha = Math.max(0, s.life * 2);
      ctx.fillStyle = s.c;
      ctx.beginPath(); ctx.arc(s.x, s.y, 2.5, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - (lastT || now)) / 1000);
    lastT = now; t += dt;
    if (state === 'play') {
      if (doneAnim > 0) {
        doneAnim -= dt;
        if (doneAnim <= 0) loadPicture();
      } else {
        timeLeft -= dt;
      }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (wrongFlash[y][x] > 0) wrongFlash[y][x] -= dt;
      if (timeLeft <= 0) { timeLeft = 0; gameOver(); }
      updHud();
    }
    sparks.forEach(s => { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 300 * dt; s.life -= dt; });
    sparks = sparks.filter(s => s.life > 0);
    draw();
    requestAnimationFrame(frame);
  }

  resize();
  updHud();
  requestAnimationFrame(frame);
})();

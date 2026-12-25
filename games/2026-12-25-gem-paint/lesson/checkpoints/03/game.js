(() => {
  'use strict';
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

  // ---- state ----
  let state = 'title';
  let art = null, sel = 0, remain = [];
  let picNo = 0;
  let lastT = 0, t = 0;

  function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function shade(h, k) {
    const [r, g, b] = hex2rgb(h);
    const f = v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
    return `rgb(${f(r)},${f(g)},${f(b)})`;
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
    sel = i; refreshPalette();
  }

  function loadPicture() {
    art = ARTS[picNo % ARTS.length];
    picNo++;
    remain = art.colors.map(() => 0);
    art.grid.forEach(r => r.forEach(v => remain[v]++));
    // start with the color that has the most cells
    sel = remain.indexOf(Math.max(...remain));
    buildPalette();
  }

  function start() {
    resize();
    picNo = 0;
    overlay.classList.add('hide');
    state = 'play';
    loadPicture();
  }

  // ---- input ----
  window.addEventListener('keydown', e => {
    if (state !== 'play') return;
    if (/^[1-9]$/.test(e.key)) { select(parseInt(e.key, 10) - 1); return; }
  });
  el('start').addEventListener('click', start);

  // ---- drawing ----
  function rr(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (!art) return;
    const fs = Math.max(8, Math.floor(cell * .42));
    ctx.font = `700 ${fs}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // board backing
    ctx.fillStyle = '#efe9f7'; rr(ox - 4, oy - 4, cell * N + 8, cell * N + 8, 8); ctx.fill();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const v = art.grid[y][x], px = ox + x * cell, py = oy + y * cell;
      const on = v === sel;
      ctx.fillStyle = on ? `rgba(192,38,211,${.18 + .08 * Math.sin(t * 5)})` : ((x + y) % 2 ? '#e7e0f2' : '#f3eef9');
      ctx.fillRect(px, py, cell, cell);
      ctx.fillStyle = on ? '#701a75' : '#8b7fa3';
      ctx.fillText(String(v + 1), px + cell / 2, py + cell / 2 + 1);
    }
    ctx.strokeStyle = 'rgba(80,60,110,.12)'; ctx.lineWidth = 1;
    for (let i = 1; i < N; i++) {
      ctx.beginPath(); ctx.moveTo(ox + i * cell + .5, oy); ctx.lineTo(ox + i * cell + .5, oy + N * cell); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ox, oy + i * cell + .5); ctx.lineTo(ox + N * cell, oy + i * cell + .5); ctx.stroke();
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - (lastT || now)) / 1000);
    lastT = now; t += dt;
    draw();
    requestAnimationFrame(frame);
  }

  resize();
  requestAnimationFrame(frame);
})();

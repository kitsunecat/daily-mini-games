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
  let art = null;
  let lastT = 0, t = 0;

  function start() {
    resize();
    overlay.classList.add('hide');
    state = 'play';
    art = ARTS[0];
  }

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
      ctx.fillStyle = (x + y) % 2 ? '#e7e0f2' : '#f3eef9';
      ctx.fillRect(px, py, cell, cell);
      ctx.fillStyle = '#8b7fa3';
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

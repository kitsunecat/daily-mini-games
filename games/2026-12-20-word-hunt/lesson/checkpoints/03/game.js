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

  let state = 'title';
  let stage = 1;
  let N = 7, grid = [], targets = [], found = [], themeIdx = 0;
  let size = 300, cell = 40, dpr = 1, usedThemes = [];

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

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.fillStyle = '#f4efe2';
    roundRect(0, 0, size, size, 14); ctx.fill();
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
  function loop(t) {
    draw(t);
    requestAnimationFrame(loop);
  }

  function startGame() {
    state = 'play';
    ui.overlay.classList.add('hide');
    buildBoard();
  }

  ui.start.addEventListener('click', startGame);
  window.addEventListener('resize', resize);

  // title board preview
  buildBoard();
  requestAnimationFrame(loop);
})();

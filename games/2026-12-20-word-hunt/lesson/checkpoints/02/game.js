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

  const FILL = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわんがぎぐげござじずぜぞだでどばびぶべぼぱぴぷぺぽ';

  let state = 'title';
  let N = 7, grid = [];
  let size = 300, cell = 40, dpr = 1;

  function buildBoard() {
    grid = Array.from({ length: N }, () => Array(N).fill(''));
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!grid[r][c]) grid[r][c] = FILL[Math.random() * FILL.length | 0];
    resize();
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

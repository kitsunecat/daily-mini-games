(() => {
  'use strict';
  // ---- 定数 ----
  const W = 360, H = 560, RIVER = 280, BRIDGES = [80, 280];

  // ---- DOM ----
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d'), stage = $('stage');
  const elScore = $('score'), elTime = $('time'), elBest = $('best'), elRound = $('round'), elCrowns = $('crowns');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');
  const handEl = $('hand'), nextEl = $('next-card'), elixFill = $('elixir-fill'), elixNum = $('elixir-num'), toastEl = $('toast');

  // ---- 状態 ----
  let state = 'title'; // title | play | between | over
  let units, towers, shots, effects;
  let scale = 1, dpr = 1;

  // ---- レイアウト ----
  function resize() {
    const sw = stage.clientWidth, sh = stage.clientHeight;
    scale = Math.min(sw / W, sh / H);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.floor(W * scale), ch = Math.floor(H * scale);
    cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    cv.style.left = Math.floor((sw - cw) / 2) + 'px'; cv.style.top = Math.floor((sh - ch) / 2) + 'px';
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    draw();
  }
  window.addEventListener('resize', resize);

  // ---- 生成 ----
  function makeTower(team, kind, x, y) {
    const king = kind === 'king';
    return { tower: true, team, kind, x, y, r: king ? 22 : 17, hp: king ? 2600 : 1500, maxHp: king ? 2600 : 1500,
      dmg: king ? 70 : 55, rate: king ? 1.0 : 0.8, range: king ? 140 : 130, cd: 0, active: !king, target: null, flash: 0 };
  }
  function newMatch() {
    units = []; shots = []; effects = [];
    towers = [
      makeTower(0, 'princess', 80, 455), makeTower(0, 'princess', 280, 455), makeTower(0, 'king', 180, 515),
      makeTower(1, 'princess', 80, 105), makeTower(1, 'princess', 280, 105), makeTower(1, 'king', 180, 45),
    ];
  }
  function start() {
    if (state === 'play') return;
    newMatch();
    state = 'play';
    overlay.classList.add('hide');
  }

  // ---- 入力 ----
  startBtn.addEventListener('click', start);
  window.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && state !== 'play') { e.preventDefault(); start(); return; }
  });

  // ---- 描画 ----
  function drawTower(t) {
    const dead = t.hp <= 0, king = t.kind === 'king';
    const col = t.team ? '#c94848' : '#3e7ad6', roof = t.team ? '#8a2626' : '#1f4a90';
    const w = t.r * 2, h = king ? 36 : 30;
    ctx.save(); ctx.translate(t.x, t.y);
    if (dead) {
      ctx.fillStyle = '#6b6156'; ctx.beginPath(); ctx.ellipse(0, 6, t.r, t.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a433b'; ctx.fillRect(-t.r * 0.6, -2, t.r * 0.5, 8); ctx.fillRect(t.r * 0.1, 0, t.r * 0.4, 6);
      ctx.restore(); return;
    }
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, h * 0.45, t.r * 1.1, t.r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = t.flash > 0 ? '#fff' : '#d8d2c4'; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = '#b8b0a0'; for (let i = 0; i < 4; i++) ctx.fillRect(-w / 2 + i * w / 4 + 1, -h / 2 - 5, w / 8, 5);
    ctx.fillStyle = col; ctx.fillRect(-w / 2, -h / 2 + 6, w, 8);
    ctx.fillStyle = roof;
    if (king) { // 王冠
      ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.moveTo(-10, 2); ctx.lineTo(-10, -8); ctx.lineTo(-5, -3); ctx.lineTo(0, -10); ctx.lineTo(5, -3); ctx.lineTo(10, -8); ctx.lineTo(10, 2); ctx.closePath(); ctx.fill();
      if (!t.active) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-w / 2, -h / 2 - 5, w, h + 5); }
    } else {
      ctx.fillStyle = '#4b3a2a'; ctx.fillRect(-4, 2, 8, h / 2 - 2);
    }
    // HPバー
    const bw = w + 6, ratio = Math.max(0, t.hp / t.maxHp), by = t.team ? -h / 2 - 14 : h / 2 + 5;
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(-bw / 2, by, bw, 6);
    ctx.fillStyle = t.team ? '#ff6b6b' : '#62b4ff'; ctx.fillRect(-bw / 2 + 1, by + 1, (bw - 2) * ratio, 4);
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    // 地面
    ctx.fillStyle = '#5fae4e'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#58a448';
    for (let y = 0; y < H; y += 20) for (let x = (y / 20 % 2) * 20; x < W; x += 40) ctx.fillRect(x, y, 20, 20);
    // 道
    ctx.fillStyle = '#c8b58a';
    for (const bx of BRIDGES) { ctx.fillRect(bx - 9, 105, 18, 350); }
    ctx.fillRect(80, 40, 200, 14); ctx.fillRect(80, 508, 200, 14);
    // 川と橋
    ctx.fillStyle = '#3f8fd6'; ctx.fillRect(0, RIVER - 14, W, 28);
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    const ph = (performance.now() / 600) % 1;
    for (let x = -40; x < W; x += 40) ctx.fillRect(x + ph * 40, RIVER - 4, 16, 2);
    for (const bx of BRIDGES) {
      ctx.fillStyle = '#8a5f34'; ctx.fillRect(bx - 16, RIVER - 18, 32, 36);
      ctx.fillStyle = '#a8763f'; for (let i = 0; i < 6; i++) ctx.fillRect(bx - 16, RIVER - 18 + i * 6, 32, 4);
    }
    // 塔
    for (const t of towers) drawTower(t);
  }

  // ---- ループ ----
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    draw();
    requestAnimationFrame(loop);
  }

  newMatch();
  resize();
  requestAnimationFrame(loop);
})();

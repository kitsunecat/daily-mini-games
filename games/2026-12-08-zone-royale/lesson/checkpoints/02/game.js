(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const elAlive = $('alive'), elKills = $('kills'), elScore = $('score'), elBest = $('best');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), btn = $('start'), msgEl = $('msg');

  const WORLD = 1600, N = 20, VIEW_W = 470, GRACE = 5;

  let W = 0, H = 0, DPR = 1, scale = 1;
  function resize() {
    const r = cv.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    scale = W / VIEW_W;
  }
  window.addEventListener('resize', resize);

  const rnd = (a, b) => a + Math.random() * (b - a);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  let state = 'title', rocks, crates, loot, fighters, bullets, fx, player, zone, time, msgTimer = 0, endTimer = 0, rank = 0;

  function newGame() {
    rocks = []; crates = []; loot = []; bullets = []; fx = [];
    fighters = [];
    const x = rnd(120, WORLD - 120), y = rnd(120, WORLD - 120);
    fighters.push({ x, y, r: 13, hp: 100, armor: 0, lvl: 0, cool: 0, kills: 0, alive: true, isPlayer: true,
      name: 'あなた', hue: 45, face: 0, goal: null, think: 0, strafe: 1, hitFlash: 0 });
    player = fighters[0];
    time = 0; rank = 0; endTimer = 0;
  }

  function update(dt) {
    time += dt;
  }

  // ===== 描画 =====
  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#5b2a3a'; ctx.fillRect(0, 0, W, H);
    const camX = player.x - W / scale / 2, camY = player.y - H / scale / 2;
    ctx.save();
    ctx.scale(scale, scale); ctx.translate(-camX, -camY);
    // 地面
    ctx.fillStyle = '#4f8a3e'; ctx.fillRect(0, 0, WORLD, WORLD);
    ctx.strokeStyle = 'rgba(0,0,0,.07)'; ctx.lineWidth = 2;
    for (let g = 0; g <= WORLD; g += 100) { ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, WORLD); ctx.moveTo(0, g); ctx.lineTo(WORLD, g); ctx.stroke(); }
    ctx.fillStyle = 'rgba(214,190,120,.35)';
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(200 + i * 260, 300 + ((i * 397) % 1000), 90, 0, 7); ctx.fill(); }
    // キャラ
    for (const f of fighters) if (f.alive) drawFighter(f);
    ctx.restore();
  }

  function drawFighter(f) {
    ctx.save(); ctx.translate(f.x, f.y);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(3, 5, f.r, f.r * .8, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.rotate(f.face);
    ctx.fillStyle = ['#333', '#3b3f55', '#2d4a2d', '#d4a017'][f.lvl];
    ctx.fillRect(6, -3.5, 14 + f.lvl * 2, 7);
    ctx.restore();
    ctx.fillStyle = f.hitFlash > 0 ? '#fff' : `hsl(${f.hue},75%,${f.isPlayer ? 58 : 50}%)`;
    ctx.beginPath(); ctx.arc(0, 0, f.r, 0, 7); ctx.fill();
    ctx.lineWidth = f.isPlayer ? 3 : 2; ctx.strokeStyle = f.isPlayer ? '#fff' : 'rgba(0,0,0,.45)'; ctx.stroke();
    if (f.armor > 0) { ctx.strokeStyle = '#4aa8ff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, f.r + 3.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f.armor / 100); ctx.stroke(); }
    // 体力バー
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(-16, -f.r - 12, 32, 5);
    ctx.fillStyle = f.hp > 50 ? '#5be37d' : f.hp > 25 ? '#ffd166' : '#ff5470'; ctx.fillRect(-16, -f.r - 12, 32 * clamp(f.hp / 100, 0, 1), 5);
    if (f.isPlayer) { ctx.fillStyle = '#fff'; ctx.font = 'bold 10px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('YOU', 0, -f.r - 15); }
    ctx.restore();
  }

  // ===== 入力 =====
  btn.addEventListener('click', start);

  function start() {
    resize(); newGame();
    overlay.classList.add('hide'); state = 'play';
  }

  // タイトル背景用
  resize(); newGame();
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state === 'play') update(dt);
    else { time += dt; }
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();

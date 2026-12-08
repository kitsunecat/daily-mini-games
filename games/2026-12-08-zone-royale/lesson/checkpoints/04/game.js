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

  function freeSpot(r) {
    for (let t = 0; t < 200; t++) {
      const x = rnd(60, WORLD - 60), y = rnd(60, WORLD - 60);
      if (rocks.every(o => Math.hypot(o.x - x, o.y - y) > o.r + r + 8) && crates.every(o => Math.hypot(o.x - x, o.y - y) > o.r + r + 8)) return { x, y };
    }
    return { x: WORLD / 2, y: WORLD / 2 };
  }

  function newGame() {
    rocks = []; crates = []; loot = []; bullets = []; fx = [];
    for (let i = 0; i < 46; i++) { const p = { x: rnd(40, WORLD - 40), y: rnd(40, WORLD - 40), r: rnd(18, 42), tree: Math.random() < 0.55 }; rocks.push(p); }
    for (let i = 0; i < 40; i++) { const p = freeSpot(16); crates.push({ x: p.x, y: p.y, r: 15, hp: 30 }); }
    fighters = [];
    const x = rnd(120, WORLD - 120), y = rnd(120, WORLD - 120);
    rocks = rocks.filter(o => Math.hypot(o.x - x, o.y - y) > o.r + 30);
    fighters.push({ x, y, r: 13, hp: 100, armor: 0, lvl: 0, cool: 0, kills: 0, alive: true, isPlayer: true,
      name: 'あなた', hue: 45, face: 0, goal: null, think: 0, strafe: 1, hitFlash: 0 });
    player = fighters[0];
    time = 0; rank = 0; endTimer = 0;
    joy.active = false;
  }

  function collide(f) {
    for (const o of rocks.concat(crates)) {
      const dx = f.x - o.x, dy = f.y - o.y, d = Math.hypot(dx, dy), m = o.r + f.r;
      if (d < m && d > 0.01) { f.x = o.x + dx / d * m; f.y = o.y + dy / d * m; }
    }
    f.x = clamp(f.x, f.r, WORLD - f.r); f.y = clamp(f.y, f.r, WORLD - f.r);
  }

  function updateFighter(f, dt) {
    f.hitFlash = Math.max(0, f.hitFlash - dt);
    let mx = 0, my = 0;
    const speed = f.isPlayer ? 150 : 120;
    if (f.isPlayer) {
      if (joy.active && joy.mag > 0.15) { mx = joy.dx; my = joy.dy; }
      let kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (kx || ky) { const m = Math.hypot(kx, ky); mx = kx / m; my = ky / m; }
      if (mx || my) f.face = Math.atan2(my, mx);
    }
    f.x += mx * speed * dt; f.y += my * speed * dt;
    collide(f);
  }

  function update(dt) {
    time += dt;
    for (const f of fighters) if (f.alive) updateFighter(f, dt);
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
    // 箱
    for (const c of crates) {
      ctx.fillStyle = '#b0742f'; ctx.fillRect(c.x - c.r, c.y - c.r, c.r * 2, c.r * 2);
      ctx.strokeStyle = '#6e4519'; ctx.lineWidth = 3; ctx.strokeRect(c.x - c.r, c.y - c.r, c.r * 2, c.r * 2);
      ctx.beginPath(); ctx.moveTo(c.x - c.r, c.y - c.r); ctx.lineTo(c.x + c.r, c.y + c.r); ctx.moveTo(c.x + c.r, c.y - c.r); ctx.lineTo(c.x - c.r, c.y + c.r); ctx.stroke();
    }
    // キャラ
    for (const f of fighters) if (f.alive) drawFighter(f);
    // 岩・木（キャラの上に木の葉が重なる）
    for (const o of rocks) {
      if (o.tree) {
        ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.arc(o.x + 5, o.y + 6, o.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#2f6b2b'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#3e8636'; ctx.beginPath(); ctx.arc(o.x - o.r * .25, o.y - o.r * .25, o.r * .6, 0, 7); ctx.fill();
      } else {
        ctx.fillStyle = '#8a8f96'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#a5abb3'; ctx.beginPath(); ctx.arc(o.x - o.r * .25, o.y - o.r * .3, o.r * .55, 0, 7); ctx.fill();
      }
    }
    ctx.restore();

    drawJoystick();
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

  function drawJoystick() {
    if (!joy.active) return;
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 50, 0, 7); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(joy.ox + joy.dx * joy.mag * 50, joy.oy + joy.dy * joy.mag * 50, 20, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // ===== 入力 =====
  const joy = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0, mag: 0 };
  const keys = { left: false, right: false, up: false, down: false };
  function pos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  cv.addEventListener('pointerdown', e => {
    if (state !== 'play') return;
    e.preventDefault();
    const p = pos(e); joy.active = true; joy.id = e.pointerId; joy.ox = p.x; joy.oy = p.y; joy.dx = 0; joy.dy = 0; joy.mag = 0;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 無視 */ }
  });
  cv.addEventListener('pointermove', e => {
    if (!joy.active || e.pointerId !== joy.id) return;
    const p = pos(e), dx = p.x - joy.ox, dy = p.y - joy.oy, d = Math.hypot(dx, dy);
    if (d > 0) { joy.dx = dx / d; joy.dy = dy / d; }
    joy.mag = Math.min(1, d / 50);
    if (d > 70) { joy.ox = p.x - joy.dx * 70; joy.oy = p.y - joy.dy * 70; }
  });
  const endJoy = e => { if (e.pointerId === joy.id) { joy.active = false; joy.id = null; } };
  cv.addEventListener('pointerup', endJoy); cv.addEventListener('pointercancel', endJoy);
  const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
  window.addEventListener('keydown', e => {
    if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
  });
  window.addEventListener('keyup', e => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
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

(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const $score = document.getElementById('score');
  const $best = document.getElementById('best');
  const $lives = document.getElementById('lives');
  const $toast = document.getElementById('toast');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');

  const VH = 520;           // world units visible vertically
  const DEATH_Y = VH + 50;
  const GRAV = 1800, JUMP_V = 640, RUN = 205, MAX_FALL = 950;

  let W = 0, H = 0, scale = 1, viewW = 300, oy = 0, dpr = 1;

  // ---------- state ----------
  let state = 'title';
  let plats = [], coins = [];
  let gen = null, player = null, camX = 0, t = 0;
  let respawn = { x: 40, y: 300 };
  const input = { l: false, r: false, j: false, jPressed: false };

  const PALS = [['#3fb6ff', '#1f7dc4'], ['#6ad86a', '#3a9a3e'], ['#ffb43f', '#c97b12'], ['#c07bff', '#8546c9'], ['#ff7fb4', '#c94a80']];

  function resize() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    scale = Math.min(H / VH, W / 360); viewW = W / scale; oy = (H / scale - VH) * 0.4;
  }
  window.addEventListener('resize', resize);

  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function addPlat(x, y, w, kind, extra) {
    const p = Object.assign({ x, y, w, h: 18, kind: kind || 'solid', bx: x, by: y, dx: 0, dy: 0, px: x, py: y,
      fallT: -1, vy: 0, pal: gen.pal }, extra || {});
    plats.push(p); return p;
  }
  function addCoin(x, y) { coins.push({ x, y, got: false }); }

  function nextY(dy) { return clamp(gen.y + dy, 180, 420); }

  function genSeg() {
    const d = Math.min(1, gen.seg / 45);
    gen.seg++;
    const types = ['gap', 'gap', 'move', 'fall', 'lift', 'pad', 'steps'];
    const avail = types.slice(0, Math.min(types.length, 3 + Math.floor(gen.seg / 3)));
    const type = avail[Math.floor(Math.random() * avail.length)];
    if (type === 'gap') {
      const dy = rnd(-70, 60), up = dy < -20;
      const gap = up ? rnd(50, 80 + 15 * d) : rnd(55, 95 + 30 * d);
      const y = nextY(dy), w = rnd(110 - 55 * d, 160 - 60 * d), x = gen.x + gap;
      addPlat(x, y, w);
      addCoin(gen.x + gap / 2, Math.min(gen.y, y) - 70);
      gen.x = x + w; gen.y = y;
    } else if (type === 'move') {
      const y = nextY(rnd(-30, 30)), x = gen.x + rnd(55, 70), w = 72, amp = rnd(50, 80 + 30 * d);
      addPlat(x, y, w, 'move', { mx: amp, my: 0, spd: rnd(1.1, 1.6 + 0.9 * d), ph: Math.random() * 6 });
      addCoin(x + amp + w / 2, y - 50);
      gen.x = x + amp * 2 + w; gen.y = y;
      // landing pad after the mover
      const nx = gen.x + rnd(50, 70); addPlat(nx, y, 100); gen.x = nx + 100;
    } else if (type === 'lift') {
      const x = gen.x + rnd(55, 75), w = 70, rise = rnd(100, 150);
      const top = clamp(gen.y - rise, 180, 420);
      addPlat(x, gen.y, w, 'move', { mx: 0, my: (top - gen.y) / 2, spd: rnd(1.2, 1.7 + 0.8 * d), ph: Math.random() * 6 });
      // centre of vertical motion: shift base so it oscillates between gen.y and top
      const p = plats[plats.length - 1]; p.by = gen.y + p.my; p.y = p.by; p.my = -p.my;
      addCoin(x + w / 2, top - 50);
      const nx = x + w + rnd(55, 75); const ny = clamp(top - rnd(0, 20), 180, 420);
      addPlat(nx, ny, 110); gen.x = nx + 110; gen.y = ny;
    } else if (type === 'fall') {
      let x = gen.x, y = gen.y;
      const n = 3 + Math.floor(d * 2);
      for (let i = 0; i < n; i++) {
        x += rnd(55, 75); y = clamp(y + rnd(-35, 35), 180, 420);
        addPlat(x, y, 56, 'fall'); addCoin(x + 28, y - 45); x += 56;
      }
      const nx = x + rnd(55, 70); addPlat(nx, y, 110); gen.x = nx + 110; gen.y = y;
    } else if (type === 'pad') {
      const y = nextY(rnd(0, 40)), x = gen.x + rnd(55, 75);
      addPlat(x, y, 60, 'pad');
      const ty = clamp(y - rnd(130, 190), 180, 420);
      const nx = x + 60 + rnd(90, 130);
      addCoin(x + 60 + (nx - x - 60) / 2, ty - 90);
      addPlat(nx, ty, 120); gen.x = nx + 120; gen.y = ty;
    } else { // steps over a kill floor
      const y = nextY(rnd(-10, 30)), x0 = gen.x + 50;
      const n = 3 + Math.floor(d * 2);
      let x = x0;
      for (let i = 0; i < n; i++) { addPlat(x, y - (i % 2) * 30, 34); addCoin(x + 17, y - (i % 2) * 30 - 45); x += 34 + rnd(60, 80 + 15 * d); }
      addPlat(x, y, 110); gen.x = x + 110; gen.y = y;
    }
  }

  function newGame() {
    plats = []; coins = [];
    gen = { x: 0, y: 350, seg: 0, pal: PALS[0] };
    addPlat(-60, 350, 320, 'cp');
    gen.x = 260;
    t = 0;
    respawn = { x: 40, y: 350 };
    spawnPlayer();
    camX = player.x - viewW * 0.35;
    while (gen.x < camX + viewW + 700) genSeg();
  }

  function spawnPlayer() {
    player = { x: respawn.x - 11, y: respawn.y - 30, w: 22, h: 30, vx: 0, vy: 0, ground: null, coyote: 0, buf: 0, face: 1, anim: 0, squash: 0 };
    for (const p of plats) {
      if (p.kind === 'fall') { p.fallT = -1; p.vy = 0; p.x = p.bx; p.y = p.by; }
    }
  }

  function start() {
    resize(); newGame();
    state = 'play'; overlay.classList.add('hide');
    input.jPressed = false;
  }

  // ---------- update ----------
  function step(dt) {
    t += dt;
    // platforms
    for (const p of plats) {
      p.px = p.x; p.py = p.y;
      if (p.kind === 'move') {
        const s = (Math.sin(t * p.spd + p.ph) + 1) / 2; // 0..1
        p.x = p.bx + p.mx * 2 * s;
        p.y = p.my ? p.by + p.my * Math.sin(t * p.spd + p.ph) : p.by;
      } else if (p.kind === 'fall' && p.fallT >= 0) {
        p.fallT += dt;
        if (p.fallT > 0.4) { p.vy += GRAV * 0.7 * dt; p.y += p.vy * dt; }
      }
      p.dx = p.x - p.px; p.dy = p.y - p.py;
    }

    const P = player;
    // carry with platform
    if (P.ground) {
      const g = P.ground;
      P.x += g.dx;
      if (P.x + P.w > g.x + 2 && P.x < g.x + g.w - 2 && !(g.kind === 'fall' && g.fallT > 0.4)) P.y = g.y - P.h;
      else P.ground = null;
    }
    // horizontal
    const dir = (input.r ? 1 : 0) - (input.l ? 1 : 0);
    if (dir) P.face = dir;
    const acc = P.ground ? 1800 : 1100;
    const target = dir * RUN;
    if (P.vx < target) P.vx = Math.min(target, P.vx + acc * dt);
    else if (P.vx > target) P.vx = Math.max(target, P.vx - acc * dt);
    // jump
    if (input.jPressed) { P.buf = 0.12; input.jPressed = false; }
    P.buf -= dt;
    P.coyote = P.ground ? 0.09 : P.coyote - dt;
    if (P.buf > 0 && P.coyote > 0) {
      P.vy = -JUMP_V; P.ground = null; P.coyote = 0; P.buf = 0; P.squash = -0.25;
    }
    if (!input.j && P.vy < -260 && !P.padBoost) P.vy = -260;
    if (P.vy >= 0) P.padBoost = false;
    if (!P.ground) P.vy = Math.min(MAX_FALL, P.vy + GRAV * dt);
    else P.vy = 0;

    const prevBottom = P.y + P.h;
    P.x += P.vx * dt;
    if (!P.ground) P.y += P.vy * dt;
    // landing (one-way platforms)
    if (!P.ground && P.vy >= 0) {
      for (const p of plats) {
        if (p.kind === 'fall' && p.fallT > 0.4) continue;
        if (P.x + P.w > p.x + 2 && P.x < p.x + p.w - 2 && prevBottom <= p.py + 1 && P.y + P.h >= p.y) {
          P.y = p.y - P.h; P.vy = 0; P.ground = p; P.squash = 0.25;
          if (p.kind === 'fall' && p.fallT < 0) p.fallT = 0;
          if (p.kind === 'pad') { P.vy = -JUMP_V * 1.5; P.ground = null; P.padBoost = true; P.squash = -0.35; }
          break;
        }
      }
    }
    if (P.ground && P.ground.kind === 'fall' && P.ground.fallT < 0) P.ground.fallT = 0;
    P.anim += Math.abs(P.vx) * dt * 0.05;
    P.squash *= Math.pow(0.001, dt);

    // hazards
    if (P.y > DEATH_Y) { spawnPlayer(); return; }
  }

  function update(dt) {
    // camera
    const tx = (player ? player.x : 0) - viewW * 0.35;
    camX += (tx - camX) * Math.min(1, dt * 6);
    while (gen.x < camX + viewW + 700) genSeg();
  }

  // ---------- draw ----------
  function rr(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function drawBg() {
    const g = ctx.createLinearGradient(0, -oy, 0, VH);
    g.addColorStop(0, '#7fd0ff'); g.addColorStop(0.6, '#bfe8ff'); g.addColorStop(1, '#e8f6ff');
    ctx.fillStyle = g; ctx.fillRect(0, -oy - 1, viewW, H / scale + 2);
    // far floating islands (parallax)
    for (let layer = 0; layer < 2; layer++) {
      const f = layer ? 0.35 : 0.15, sz = layer ? 1 : 0.6;
      ctx.fillStyle = layer ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.55)';
      const off = camX * f, span = 260 * sz + 120;
      const i0 = Math.floor(off / span) - 1;
      for (let i = i0; i < i0 + viewW / span + 3; i++) {
        const h = Math.abs(Math.sin(i * 12.9898 + layer * 7) * 43758.5453) % 1;
        const x = i * span - off, y = 60 + h * 140 + layer * 40;
        rr(x, y, 90 * sz + h * 40, 26 * sz, 10); ctx.fill();
        rr(x + 20 * sz, y - 16 * sz, 50 * sz, 22 * sz, 10); ctx.fill();
      }
    }
    // void
    const bot = H / scale - oy;
    const v = ctx.createLinearGradient(0, VH - 70, 0, Math.max(VH, bot));
    v.addColorStop(0, 'rgba(40,60,120,0)'); v.addColorStop(1, 'rgba(30,40,90,.6)');
    ctx.fillStyle = v; ctx.fillRect(0, VH - 70, viewW, Math.max(70, bot - VH + 70));
  }

  function drawPlat(p) {
    const x = p.x - camX, y = p.y;
    if (x > viewW + 20 || x + p.w < -20) return;
    let top = p.pal[0], side = p.pal[1];
    if (p.kind === 'cp') { top = '#e9eef7'; side = '#9aa7bd'; }
    if (p.kind === 'move') { top = '#a989ff'; side = '#6a4fcf'; }
    if (p.kind === 'pad') { top = '#b6ff5a'; side = '#6ab21f'; }
    if (p.kind === 'fall') { top = '#ffb35a'; side = '#c46c1a'; }
    let sx = 0;
    if (p.kind === 'fall' && p.fallT >= 0 && p.fallT < 0.4) sx = Math.sin(p.fallT * 90) * 2;
    ctx.fillStyle = side; rr(x + sx, y, p.w, p.h + 6, 4); ctx.fill();
    ctx.fillStyle = top; rr(x + sx, y, p.w, p.h, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x + sx + 3, y + 2, p.w - 6, 3);
    // studs
    ctx.fillStyle = 'rgba(0,0,0,.08)';
    for (let i = x + sx + 10; i < x + sx + p.w - 6; i += 16) { ctx.beginPath(); ctx.arc(i, y + 10, 3, 0, 7); ctx.fill(); }
    if (p.kind === 'pad') {
      ctx.fillStyle = '#2d6b00';
      const cx = x + p.w / 2, b = 0.5 + 0.5 * Math.sin(t * 8);
      ctx.beginPath(); ctx.moveTo(cx, y - 16 - b * 4); ctx.lineTo(cx - 9, y - 4 - b * 4); ctx.lineTo(cx + 9, y - 4 - b * 4); ctx.fill();
    }
  }

  function drawCoin(c) {
    if (c.got) return;
    const x = c.x - camX;
    if (x > viewW + 20 || x < -20) return;
    const sx = Math.abs(Math.cos(t * 3 + c.x * 0.05));
    ctx.fillStyle = '#e0a400';
    ctx.beginPath(); ctx.ellipse(x, c.y, 9 * sx + 1.5, 10, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd84a';
    ctx.beginPath(); ctx.ellipse(x, c.y, 7 * sx + 1, 8, 0, 0, 7); ctx.fill();
  }

  function drawPlayer() {
    const P = player;
    const x = P.x - camX, y = P.y;
    const sq = P.squash;
    ctx.save();
    ctx.translate(x + P.w / 2, y + P.h);
    ctx.scale(1 + sq * 0.6, 1 - sq * 0.6);
    const leg = P.ground ? Math.sin(P.anim * 2) * 5 : 3;
    // legs
    ctx.fillStyle = '#2f9a4a';
    ctx.fillRect(-9, -10 + Math.max(0, leg) * 0.2, 8, 10);
    ctx.fillRect(1, -10 + Math.max(0, -leg) * 0.2, 8, 10);
    // body
    ctx.fillStyle = '#2f6dff'; ctx.fillRect(-11, -21, 22, 12);
    // arms
    ctx.fillStyle = '#ffcf3a';
    ctx.fillRect(-14, -21 + (P.ground ? leg * 0.4 : -6), 4, 10);
    ctx.fillRect(10, -21 + (P.ground ? -leg * 0.4 : -6), 4, 10);
    // head
    ctx.fillStyle = '#ffcf3a'; rr(-8, -33, 16, 13, 3); ctx.fill();
    ctx.fillStyle = '#1b1b2a';
    const ex = P.face * 2;
    ctx.fillRect(-4 + ex, -29, 2, 3); ctx.fillRect(2 + ex, -29, 2, 3);
    ctx.fillRect(-2 + ex, -24, 4, 1.5);
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, dpr * scale * oy);
    drawBg();
    for (const p of plats) drawPlat(p);
    for (const c of coins) drawCoin(c);
    if (player) drawPlayer();
  }

  let last = performance.now();
  function loop(now) {
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state === 'play') {
      const n = 2; for (let i = 0; i < n && state === 'play'; i++) step(dt / n);
      if (state === 'play') update(dt);
    } else if (state === 'title') {
      t += dt; if (player) camX += 20 * dt;
      if (gen) while (gen.x < camX + viewW + 700) genSeg();
    } else { t += dt; }
    draw();
    requestAnimationFrame(loop);
  }

  // ---------- input ----------
  function bindBtn(el, key) {
    const on = e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      if (key === 'j' && !input.j) input.jPressed = true; input[key] = true; el.classList.add('on'); };
    const off = e => { e.preventDefault(); input[key] = false; el.classList.remove('on'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('lostpointercapture', off);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  bindBtn(document.getElementById('bl'), 'l');
  bindBtn(document.getElementById('br'), 'r');
  bindBtn(document.getElementById('bj'), 'j');

  // tapping the play field also jumps (handy on phones)
  cv.addEventListener('pointerdown', e => { if (state !== 'play') return; e.preventDefault(); input.jPressed = true; input.j = true; });
  cv.addEventListener('pointerup', () => { input.j = false; });
  cv.addEventListener('pointercancel', () => { input.j = false; });

  const KEYS = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', Space: 'j', ArrowUp: 'j', KeyW: 'j' };
  window.addEventListener('keydown', e => {
    if (state !== 'play' && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); start(); return; }
    const k = KEYS[e.code]; if (!k) return;
    e.preventDefault();
    if (k === 'j' && !input.j) input.jPressed = true;
    input[k] = true;
  });
  window.addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) input[k] = false; });
  window.addEventListener('blur', () => { input.l = input.r = input.j = false; });

  startBtn.addEventListener('click', start);

  resize();
  newGame(); // background scenery for the title screen
  requestAnimationFrame(loop);
})();

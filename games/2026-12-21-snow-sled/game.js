(() => {
  'use strict';
  const KEY = 'dmg-snow-sled-best';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const wrap = document.getElementById('wrap');
  const $ = (id) => document.getElementById(id);
  const elDist = $('dist'), elScore = $('score'), elBest = $('best'), elGap = $('gap');
  const elBar = $('meterbar'), elStars = $('stars'), elStatus = $('status');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), btn = $('start');

  let best = 0;
  try { best = parseInt(localStorage.getItem(KEY), 10) || 0; } catch (e) { best = 0; }
  elBest.textContent = best;

  // ---------- 音 ----------
  let ac = null;
  function beep(freq, dur, type, vol) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.08, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + dur);
    } catch (e) { /* 音なしで続行 */ }
  }

  // ---------- 地形 ----------
  let ph = [0, 0, 0, 0];
  function amp(x) { return 1 + Math.min(Math.max(x, 0) / 25000, 1.1); }
  function h(x) {
    const a = amp(x);
    return -0.1 * x
      + a * (70 * Math.sin(x / 210 + ph[0]) + 34 * Math.sin(x / 97 + ph[1]))
      + 18 * Math.sin(x / 520 + ph[2]);
  }
  function dh(x) { return (h(x + 1) - h(x - 1)) / 2; }
  function hash(n) { const s = Math.sin(n * 127.1 + ph[3] * 311.7) * 43758.5453; return s - Math.floor(s); }

  // ---------- 状態 ----------
  const G = 620;
  let W = 0, H = 0, dpr = 1;
  let state = 'title';
  let p, cam, av, stars, pops, flakes, trail, holding = false;
  let score = 0, bonus = 0, starCount = 0, combo = 0, fever = 0, t = 0, nextStar = 0, statusTimer = 0;

  function resize() {
    const r = wrap.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);

  function reset() {
    ph = [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28, Math.random() * 10];
    let sx0 = 0;
    for (let x = 0; x < 450; x += 5) if (h(x) > h(sx0)) sx0 = x;
    p = { x: sx0, y: h(sx0) + 30, vx: 340, x0: sx0, vy: 0, ground: false, air: 0, ang: 0 };
    cam = { x: p.x, y: p.y, z: 1 };
    av = { x: p.x - 900, v: 200 };
    stars = []; pops = []; trail = [];
    score = 0; bonus = 0; starCount = 0; combo = 0; fever = 0; t = 0; nextStar = 500;
    flakes = [];
    for (let i = 0; i < 60; i++) flakes.push({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() * 1.5 });
  }

  function spawnStars() {
    while (nextStar < p.x + 2500) {
      const x = nextStar;
      const n = Math.random() < 0.4 ? 3 : 1;
      const lift = 35 + Math.random() * 130;
      for (let i = 0; i < n; i++) {
        const xx = x + i * 55;
        stars.push({ x: xx, y: h(xx) + lift + (n > 1 ? Math.sin(i / 2 * Math.PI) * 30 : 0), got: false });
      }
      nextStar += 380 + Math.random() * 420;
    }
    stars = stars.filter((s) => s.x > p.x - 600 && !s.got);
  }

  function pop(x, y, text, color) { pops.push({ x, y, text, color, life: 1.1 }); }
  function status(text) { elStatus.textContent = text; statusTimer = 1.4; }

  function land(vn, vt, slope) {
    const sp = Math.hypot(vn, vt) || 1;
    const ratio = Math.abs(vn) / sp;
    const down = slope < -0.08;
    if (ratio < 0.3 && down) {
      combo++;
      const pts = 30 * combo;
      bonus += fever > 0 ? pts * 2 : pts;
      pop(p.x, p.y + 50, 'ナイス着地 +' + pts, '#7ee08a');
      beep(660 + combo * 60, 0.15, 'triangle', 0.09);
      if (combo >= 3 && fever <= 0) { fever = 5; status('フィーバー！'); beep(990, 0.3, 'square', 0.05); }
      return vt * 1.12 + 40;
    }
    if (ratio > 0.55) {
      combo = 0;
      pop(p.x, p.y + 50, 'ドスン…', '#ff9a9a');
      beep(110, 0.2, 'sawtooth', 0.06);
      return vt * 0.65;
    }
    return vt;
  }

  function physics(dt) {
    const grav = G * (holding ? 2.6 : 1);
    p.vy -= grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const gy = h(p.x);
    if (p.y <= gy + 0.5) {
      const s = dh(p.x);
      const nl = Math.hypot(1, s);
      const tx = 1 / nl, ty = s / nl, nx = -s / nl, ny = 1 / nl;
      let vt = p.vx * tx + p.vy * ty;
      const vn = p.vx * nx + p.vy * ny;
      if (!p.ground && p.air > 0.3) vt = land(vn, vt, s);
      vt *= (1 - 0.1 * dt);
      if (fever > 0 && vt < 700) vt += 260 * dt;
      vt = Math.min(vt, 1300);
      p.vx = vt * tx; p.vy = vt * ty;
      p.y = gy; p.ground = true; p.air = 0;
    } else if (p.y > gy + 2) {
      p.ground = false;
      p.air += dt;
    }
  }

  function update(dt) {
    t += dt;
    for (let i = 0; i < 4; i++) physics(dt / 4);
    if (fever > 0) { fever -= dt; if (fever <= 0) combo = 0; }

    // 角度
    const target = p.ground ? Math.atan(dh(p.x)) : Math.atan2(p.vy, Math.max(p.vx, 1)) * 0.8;
    p.ang += (target - p.ang) * Math.min(1, dt * (p.ground ? 18 : 5));

    // なだれ
    av.v = Math.min(190 + t * 9, 1150);
    av.x += av.v * dt;
    av.x = Math.max(av.x, p.x - 1000);
    if (av.x >= p.x - 12) return gameOver();

    // ほし
    spawnStars();
    for (const s of stars) {
      if (!s.got && Math.hypot(s.x - p.x, s.y - (p.y + 18)) < 34) {
        s.got = true; starCount++;
        const pts = fever > 0 ? 100 : 50;
        bonus += pts;
        pop(s.x, s.y + 20, '+' + pts, '#ffd86b');
        beep(1200, 0.1, 'sine', 0.07);
      }
    }
    for (const q of pops) q.life -= dt;
    pops = pops.filter((q) => q.life > 0);

    trail.push({ x: p.x, y: p.y + 6 });
    if (trail.length > 26) trail.shift();

    // カメラ
    const alt = Math.max(0, p.y - h(p.x));
    const base = Math.min(W / 430, H / 520) * 1.05;
    const zt = base * Math.max(0.42, Math.min(1, (H * 0.4) / (alt + H * 0.4)));
    cam.z += (zt - cam.z) * Math.min(1, dt * 3);
    cam.x = p.x;
    cam.y += ((p.y + h(p.x)) / 2 - cam.y) * Math.min(1, dt * 6);

    score = Math.floor(Math.max(0, p.x - p.x0) / 10) + bonus;
    if (statusTimer > 0) { statusTimer -= dt; if (statusTimer <= 0) elStatus.textContent = ''; }
    hud();
  }

  function hud() {
    elDist.textContent = Math.floor(Math.max(0, p.x - p.x0) / 10) + 'm';
    elScore.textContent = score;
    elStars.textContent = starCount;
    const gap = Math.max(0, p.x - av.x);
    elGap.textContent = Math.floor(gap / 10) + 'm';
    elBar.style.width = Math.min(100, gap / 11) + '%';
  }

  // ---------- 描画 ----------
  const sx = (x) => (x - cam.x) * cam.z + W * 0.32;
  const sy = (y) => H * 0.58 - (y - cam.y) * cam.z;
  const wx = (px) => (px - W * 0.32) / cam.z + cam.x;

  function draw() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, fever > 0 ? '#3b2266' : '#1c2c5a');
    g.addColorStop(0.6, fever > 0 ? '#b0508a' : '#6d7fb8');
    g.addColorStop(1, '#f2b6a0');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // 月
    ctx.fillStyle = 'rgba(255,248,220,.9)';
    ctx.beginPath(); ctx.arc(W * 0.8, H * 0.15, 22, 0, 7); ctx.fill();

    // 遠くの山（視差）
    for (let layer = 0; layer < 2; layer++) {
      const f = layer ? 0.25 : 0.1;
      ctx.fillStyle = layer ? 'rgba(90,110,170,.75)' : 'rgba(130,140,195,.6)';
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W + 8; x += 8) {
        const u = (x + cam.x * f) / (layer ? 140 : 230);
        const y = H * (layer ? 0.55 : 0.45) - (Math.sin(u) * 40 + Math.sin(u * 2.3 + 1) * 22) - (layer ? 0 : 30);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    }

    // 地面
    ctx.beginPath(); ctx.moveTo(0, H + 5);
    for (let x = 0; x <= W + 4; x += 4) ctx.lineTo(x, sy(h(wx(x))));
    ctx.lineTo(W + 4, H + 5); ctx.closePath();
    const gg = ctx.createLinearGradient(0, H * 0.3, 0, H);
    gg.addColorStop(0, '#ffffff'); gg.addColorStop(1, '#a9c8ec');
    ctx.fillStyle = gg; ctx.fill();
    ctx.strokeStyle = '#d6e8ff'; ctx.lineWidth = 3; ctx.stroke();

    // 木
    const x0 = Math.floor(wx(-40) / 160), x1 = Math.ceil(wx(W + 40) / 160);
    for (let i = x0; i <= x1; i++) {
      if (hash(i) < 0.55) continue;
      const x = i * 160 + hash(i + 0.5) * 80;
      const bx = sx(x), by = sy(h(x)) + 4, s = cam.z * (0.8 + hash(i + 0.3) * 0.6);
      ctx.fillStyle = '#6b4a35'; ctx.fillRect(bx - 3 * s, by - 12 * s, 6 * s, 12 * s);
      ctx.fillStyle = '#2f6b5a';
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(bx, by - (60 - k * 14) * s);
        ctx.lineTo(bx - (14 + k * 6) * s, by - (24 - k * 6) * s - k * 8 * s);
        ctx.lineTo(bx + (14 + k * 6) * s, by - (24 - k * 6) * s - k * 8 * s);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(bx, by - 58 * s, 4 * s, 0, 7); ctx.fill();
    }

    // ほし
    for (const s of stars) {
      if (s.got) continue;
      drawStar(sx(s.x), sy(s.y), 13 * Math.max(cam.z, 0.6), t * 2 + s.x);
    }

    // 軌跡
    if (trail.length > 1) {
      ctx.strokeStyle = fever > 0 ? 'rgba(255,160,230,.8)' : 'rgba(255,255,255,.6)';
      ctx.lineWidth = 4 * cam.z; ctx.lineCap = 'round';
      ctx.beginPath();
      trail.forEach((q, i) => { const X = sx(q.x), Y = sy(q.y); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
      ctx.stroke();
    }

    drawRider();

    // なだれ
    const ax = sx(av.x);
    if (ax > -80) {
      const ag = ctx.createLinearGradient(ax - 120, 0, ax + 30, 0);
      ag.addColorStop(0, 'rgba(240,248,255,1)'); ag.addColorStop(1, 'rgba(240,248,255,0)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.moveTo(-10, H);
      for (let y = H; y >= -10; y -= 12) ctx.lineTo(ax + Math.sin(y / 18 + t * 9) * 14 + Math.sin(y / 7 + t * 5) * 6, y);
      ctx.lineTo(-10, -10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 14; i++) {
        const yy = (i * 61 + t * 140) % H;
        ctx.beginPath(); ctx.arc(ax - 10 + Math.sin(i * 3 + t * 6) * 18, yy, 6 + (i % 3) * 4, 0, 7); ctx.fill();
      }
    }

    // 雪
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (const f of flakes) {
      const X = ((f.x * W - cam.x * 0.3 * f.s) % W + W) % W;
      const Y = ((f.y * H + t * 30 * f.s) % H + H) % H;
      ctx.fillRect(X, Y, f.s * 1.6, f.s * 1.6);
    }

    // ポップ
    ctx.textAlign = 'center'; ctx.font = 'bold 16px system-ui,sans-serif';
    for (const q of pops) {
      ctx.globalAlpha = Math.min(1, q.life * 1.5);
      ctx.fillStyle = q.color; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 3;
      const Y = sy(q.y) - (1.1 - q.life) * 40;
      ctx.strokeText(q.text, sx(q.x), Y); ctx.fillText(q.text, sx(q.x), Y);
    }
    ctx.globalAlpha = 1;

    // 押しつけ表示
    if (state === 'play' && holding) {
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      ctx.fillRect(0, H - 6, W, 6);
    }
    if (fever > 0) {
      ctx.fillStyle = '#ffb0ee'; ctx.font = 'bold 13px system-ui,sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('FEVER ' + fever.toFixed(1), 10, H - 14);
    } else if (combo > 0 && state === 'play') {
      ctx.fillStyle = '#c9ffd2'; ctx.font = 'bold 13px system-ui,sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('ナイス着地 ×' + combo, 10, H - 14);
    }
  }

  function drawStar(x, y, r, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(rot) * 0.3);
    ctx.fillStyle = '#ffd86b'; ctx.strokeStyle = '#c98a1a'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }

  function drawRider() {
    const s = cam.z;
    ctx.save();
    ctx.translate(sx(p.x), sy(p.y));
    ctx.rotate(-p.ang);
    ctx.scale(s, s);
    // そり
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.moveTo(-22, -4); ctx.lineTo(18, -4);
    ctx.quadraticCurveTo(28, -4, 28, -14); ctx.lineTo(24, -14);
    ctx.quadraticCurveTo(24, -10, 16, -10); ctx.lineTo(-22, -10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-24, -1); ctx.lineTo(20, -1); ctx.quadraticCurveTo(30, -1, 30, -10); ctx.stroke();
    // からだ
    const lean = holding ? 6 : 0;
    ctx.fillStyle = '#2d7fd3';
    ctx.beginPath(); ctx.ellipse(-6 + lean, -22 + lean * 0.4, 9, 13, 0.2 + lean * 0.04, 0, 7); ctx.fill();
    // マフラー
    ctx.strokeStyle = fever > 0 ? '#ff8ae0' : '#ffd86b'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-2 + lean, -32 + lean * 0.5);
    ctx.quadraticCurveTo(-16 + lean, -34, -26 + lean, -28 + Math.sin(t * 20) * 3); ctx.stroke();
    // あたま
    ctx.fillStyle = '#ffe0c2';
    ctx.beginPath(); ctx.arc(-1 + lean * 1.2, -40 + lean * 0.7, 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#e94b6b';
    ctx.beginPath(); ctx.arc(-1 + lean * 1.2, -42 + lean * 0.7, 8, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-1 + lean * 1.2, -51 + lean * 0.7, 3, 0, 7); ctx.fill();
    ctx.restore();
  }

  // ---------- ループ ----------
  let last = 0;
  function loop(now) {
    const dt = Math.min(0.033, (now - last) / 1000 || 0);
    last = now;
    if (state === 'play') update(dt);
    else if (state === 'title') { t += dt; cam.x += 120 * dt; cam.y += ((h(cam.x) + 40) - cam.y) * Math.min(1, dt * 3); p.x = cam.x; p.y = h(p.x); p.ang = Math.atan(dh(p.x)); }
    draw();
    requestAnimationFrame(loop);
  }

  function start() {
    reset();
    resize();
    cam.z = Math.min(W / 430, H / 520) * 1.05;
    state = 'play';
    overlay.classList.add('hide');
    elStatus.textContent = '';
    beep(520, 0.12, 'triangle', 0.06);
  }

  function gameOver() {
    state = 'over';
    holding = false;
    beep(160, 0.5, 'sawtooth', 0.07);
    let rec = false;
    if (score > best) {
      best = score; rec = true;
      try { localStorage.setItem(KEY, String(best)); } catch (e) { /* noop */ }
      elBest.textContent = best;
    }
    ovTitle.textContent = 'なだれに のまれた！';
    ovText.innerHTML = 'きょり <b class="hl">' + Math.floor(Math.max(0, p.x - p.x0) / 10) + 'm</b>　ほし <b class="hl">' + starCount + '</b><br>' +
      'スコア <b class="hl">' + score + '</b>' + (rec ? '<br><b class="ok">ハイスコア更新！</b>' : '<br>ベスト ' + best);
    btn.textContent = 'もう一度';
    overlay.classList.remove('hide');
  }

  // ---------- 入力 ----------
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (state === 'play') holding = true; });
  const up = () => { holding = false; };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  window.addEventListener('blur', up);
  overlay.addEventListener('click', start);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowDown') {
      e.preventDefault();
      if (state === 'play') holding = true;
    } else if (e.code === 'Enter' && state !== 'play') {
      e.preventDefault(); start();
    }
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'ArrowDown') holding = false; });

  window.__sled = () => ({ x: p.x, vx: p.vx, av: av.x, t, ground: p.ground, slope: dh(p.x), state });
  reset();
  resize();
  cam.z = Math.min(W / 430, H / 520) * 1.05;
  requestAnimationFrame(loop);
})();

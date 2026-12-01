(() => {
  'use strict';
  const KEY = 'dmg-2026-12-01-fruit-slash-best';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');
  const scoreEl = document.getElementById('score');
  const lifeEl = document.getElementById('life');
  const bestEl = document.getElementById('best');
  const toastEl = document.getElementById('toast');

  let W = 0, H = 0, DPR = 1;
  let best = 0;
  try { best = parseInt(localStorage.getItem(KEY), 10) || 0; } catch (e) { best = 0; }
  bestEl.textContent = best;

  // ---- audio ----
  let ac = null;
  function audio() {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { ac = null; }
    return ac;
  }
  function noise(dur, freq, vol, type) {
    const a = ac; if (!a) return;
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq;
    const g = a.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(a.destination);
    src.start();
  }
  function tone(freq, dur, vol, type) {
    const a = ac; if (!a) return;
    const o = a.createOscillator(); const g = a.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur);
    o.connect(g); g.connect(a.destination);
    o.start(); o.stop(a.currentTime + dur);
  }
  const sfx = {
    slice() { noise(0.12, 2600, 0.25, 'highpass'); noise(0.1, 500, 0.3); },
    combo(n) { [0, 1, 2].forEach(i => setTimeout(() => tone(660 + i * 220 + n * 30, 0.15, 0.15, 'triangle'), i * 70)); },
    miss() { tone(220, 0.25, 0.2, 'square'); },
    boom() { noise(0.7, 120, 0.9, 'lowpass'); tone(70, 0.6, 0.4, 'sawtooth'); }
  };

  // ---- fruit types (original simple fruits drawn on canvas) ----
  const FRUITS = [
    { skin: '#e8343f', flesh: '#fff1d6', seed: '#6b3a1e', leaf: true },   // りんご
    { skin: '#ff9a1f', flesh: '#ffc76a', seed: '#ffe6b0', leaf: true },   // オレンジ
    { skin: '#7dc93a', flesh: '#d9f59a', seed: '#4d7a1e', leaf: false },  // ライム
    { skin: '#8a4fd1', flesh: '#e7d3ff', seed: '#5a2a90', leaf: false },  // ぶどう玉
    { skin: '#2e8b3e', flesh: '#ff5a6a', seed: '#2a1a10', leaf: false, big: true }, // すいか
    { skin: '#ffd83a', flesh: '#fff7c2', seed: '#c9a21a', leaf: true }    // レモン
  ];

  let state = 'title';
  let objs = [], halves = [], parts = [], trail = [], pops = [];
  let score = 0, lives = 3, time = 0, spawnT = 0, wave = 0;
  let flash = 0;
  let pointerDown = false, last = null;
  let streak = 0, streakT = 0, streakPos = null;
  let toastTimer = 0;

  function resize() {
    const r = stage.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  const G = () => H * 1.05; // gravity px/s^2
  const baseR = () => Math.max(22, Math.min(W, H) * 0.075);

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 700);
  }
  function updHud() {
    scoreEl.textContent = score;
    lifeEl.textContent = '♥'.repeat(Math.max(0, lives)) + '♡'.repeat(Math.max(0, 3 - lives));
  }

  function launch(isBomb) {
    const r0 = baseR();
    const f = FRUITS[Math.floor(Math.random() * FRUITS.length)];
    const r = isBomb ? r0 * 0.9 : r0 * (f.big ? 1.3 : 0.9 + Math.random() * 0.2);
    const x = W * (0.15 + Math.random() * 0.7);
    const peak = H * (0.12 + Math.random() * 0.35);
    const vy = -Math.sqrt(2 * G() * (H + r - peak));
    const tFlight = -vy / G();
    const targetX = W * (0.2 + Math.random() * 0.6);
    const vx = (targetX - x) / tFlight * 0.8;
    objs.push({ x, y: H + r, vx, vy, r, f, bomb: isBomb, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 5, cut: false });
  }

  function spawnWave() {
    wave++;
    const lvl = Math.min(wave / 8, 4);
    const n = 1 + Math.floor(Math.random() * (1.5 + lvl));
    const bombChance = Math.min(0.08 + wave * 0.012, 0.3);
    let bombs = 0;
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        if (state !== 'play') return;
        const b = wave > 2 && bombs < 2 && Math.random() < bombChance;
        if (b) bombs++;
        launch(b);
      }, i * (Math.random() < 0.5 ? 0 : 180));
    }
    spawnT = Math.max(0.75, 1.9 - wave * 0.04) + Math.random() * 0.4;
  }

  function start() {
    audio();
    state = 'play';
    objs = []; halves = []; parts = []; trail = []; pops = [];
    score = 0; lives = 3; time = 0; wave = 0; spawnT = 0.6; flash = 0;
    streak = 0; streakT = 0;
    updHud();
    overlay.classList.add('hide');
  }

  function gameOver(reason) {
    state = 'over';
    let nb = false;
    if (score > best) { best = score; nb = true; try { localStorage.setItem(KEY, String(best)); } catch (e) { /* ignore */ } }
    bestEl.textContent = best;
    setTimeout(() => {
      ovTitle.textContent = 'ゲームオーバー';
      ovText.innerHTML = reason + '<br>スコア <b class="hl">' + score + '</b>' + (nb ? '<br><b class="hl">ハイスコア更新！</b>' : '<br>ベスト ' + best);
      startBtn.textContent = 'もう一度';
      overlay.classList.remove('hide');
    }, reason.indexOf('爆弾') >= 0 ? 900 : 500);
  }

  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy || 1;
    let t = ((px - ax) * dx + (py - ay) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    const qx = ax + dx * t - px, qy = ay + dy * t - py;
    return Math.sqrt(qx * qx + qy * qy);
  }

  function cutFruit(o, ang) {
    o.cut = true;
    const nx = Math.cos(ang + Math.PI / 2), ny = Math.sin(ang + Math.PI / 2);
    const sp = 70;
    for (const s of [1, -1]) {
      halves.push({ x: o.x, y: o.y, vx: o.vx + nx * sp * s, vy: o.vy + ny * sp * s - 40, r: o.r, f: o.f, ang, side: s, rot: 0, vr: s * 3, life: 2.5 });
    }
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * 6.28, v = 60 + Math.random() * 220;
      parts.push({ x: o.x, y: o.y, vx: Math.cos(a) * v + o.vx * 0.3, vy: Math.sin(a) * v, r: 2 + Math.random() * 4, c: o.f.flesh === '#fff1d6' ? '#ffe4b0' : o.f.flesh, life: 0.6 + Math.random() * 0.4 });
    }
    // splat stain
    pops.push({ x: o.x, y: o.y, r: o.r * 1.3, c: o.f.flesh, life: 1.6, max: 1.6, splat: true });
    score += 1;
    streak++; streakT = 0.22; streakPos = { x: o.x, y: o.y };
    sfx.slice();
    updHud();
  }

  function hitBomb(o) {
    o.cut = true;
    flash = 1;
    sfx.boom();
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * 6.28, v = 100 + Math.random() * 400;
      parts.push({ x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 2 + Math.random() * 5, c: Math.random() < 0.5 ? '#ffd24a' : '#ff6a2a', life: 0.8 + Math.random() * 0.5 });
    }
    objs = objs.filter(x => x !== o);
    gameOver('爆弾を切ってしまった！');
  }

  function slash(ax, ay, bx, by) {
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 3) return;
    const ang = Math.atan2(by - ay, bx - ax);
    for (const o of objs) {
      if (o.cut || state !== 'play') continue;
      if (segDist(o.x, o.y, ax, ay, bx, by) < o.r * 0.95) {
        if (o.bomb) { hitBomb(o); return; }
        cutFruit(o, ang);
      }
    }
    objs = objs.filter(o => !o.cut);
  }

  function pos(e) {
    const r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    audio();
    pointerDown = true; last = pos(e);
    trail.push({ x: last.x, y: last.y, t: 0, brk: true });
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  cv.addEventListener('pointermove', e => {
    if (!pointerDown) return;
    e.preventDefault();
    const p = pos(e);
    if (state === 'play') slash(last.x, last.y, p.x, p.y);
    trail.push({ x: p.x, y: p.y, t: 0 });
    last = p;
  });
  const up = () => { pointerDown = false; last = null; };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);

  startBtn.addEventListener('click', start);
  window.addEventListener('keydown', e => {
    if ((e.code === 'Space' || e.code === 'Enter') && state !== 'play') { e.preventDefault(); start(); }
  });

  // ---- update ----
  function update(dt) {
    const g = G();
    if (state === 'play') {
      time += dt;
      spawnT -= dt;
      if (spawnT <= 0) spawnWave();
      if (streakT > 0) {
        streakT -= dt;
        if (streakT <= 0) {
          if (streak >= 3) {
            const bonus = streak;
            score += bonus; updHud();
            toast(streak + ' コンボ！ +' + bonus);
            pops.push({ x: streakPos.x, y: streakPos.y, txt: '+' + bonus, life: 0.9, max: 0.9 });
            sfx.combo(streak);
          }
          streak = 0;
        }
      }
    }
    for (const o of objs) {
      o.vy += g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.vr * dt;
      if (o.x < o.r && o.vx < 0) o.vx = -o.vx;
      if (o.x > W - o.r && o.vx > 0) o.vx = -o.vx;
    }
    const keep = [];
    for (const o of objs) {
      if (o.y - o.r > H + 10 && o.vy > 0) {
        if (!o.bomb && state === 'play') {
          lives--; updHud(); sfx.miss();
          pops.push({ x: Math.max(20, Math.min(W - 20, o.x)), y: H - 30, txt: '✕', miss: true, life: 0.9, max: 0.9 });
          if (lives <= 0) gameOver('フルーツを3個落としてしまった！');
        }
      } else keep.push(o);
    }
    objs = keep;
    for (const h of halves) { h.vy += g * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.vr * dt; h.life -= dt; }
    halves = halves.filter(h => h.life > 0 && h.y - h.r < H + 40);
    for (const p of parts) { p.vy += g * 0.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    parts = parts.filter(p => p.life > 0);
    for (const p of pops) { p.life -= dt; if (p.txt) p.y -= 30 * dt; }
    pops = pops.filter(p => p.life > 0);
    for (const t of trail) t.t += dt;
    trail = trail.filter(t => t.t < 0.18);
    if (flash > 0) flash = Math.max(0, flash - dt * 1.5);
  }

  // ---- draw ----
  function drawBg() {
    const gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#5a3418'); gr.addColorStop(1, '#3a200e');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    // wood planks
    ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = 2;
    const pw = W / 5;
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(i * pw, 0); ctx.lineTo(i * pw, H); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,220,170,.05)'; ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) {
      const x = i * pw + pw * 0.3 + ((i * 37 + j * 53) % 30);
      const y = (j + 0.5) * H / 6;
      ctx.beginPath(); ctx.ellipse(x, y, 6, 14, 0, 0, 6.28); ctx.stroke();
    }
  }

  function drawFruitBody(f, r) {
    ctx.fillStyle = f.skin;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.28); ctx.fill();
    if (f.big) {
      ctx.strokeStyle = '#1d5e28'; ctx.lineWidth = r * 0.12;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(i * r * 0.35, 0, r * 0.12, r * 0.95, 0, 0, 6.28); ctx.stroke(); }
    }
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.4, r * 0.25, r * 0.15, -0.6, 0, 6.28); ctx.fill();
    if (f.leaf) {
      ctx.fillStyle = '#3c9a3a';
      ctx.beginPath(); ctx.ellipse(r * 0.25, -r * 1.02, r * 0.28, r * 0.12, -0.5, 0, 6.28); ctx.fill();
      ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = Math.max(2, r * 0.08);
      ctx.beginPath(); ctx.moveTo(0, -r * 0.85); ctx.lineTo(r * 0.05, -r * 1.15); ctx.stroke();
    }
  }

  function drawBomb(o) {
    const r = o.r;
    ctx.save(); ctx.translate(o.x, o.y);
    ctx.fillStyle = '#1e1e26';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.28); ctx.fill();
    ctx.strokeStyle = '#ff4a4a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, r - 2, 0, 6.28); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.35, r * 0.22, r * 0.13, -0.7, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#555'; ctx.fillRect(-r * 0.22, -r * 1.15, r * 0.44, r * 0.3);
    ctx.strokeStyle = '#c9a06a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -r * 1.15); ctx.quadraticCurveTo(r * 0.3, -r * 1.5, r * 0.15, -r * 1.7); ctx.stroke();
    const fl = 0.6 + Math.random() * 0.6;
    ctx.fillStyle = '#ffd24a';
    ctx.beginPath(); ctx.arc(r * 0.15, -r * 1.72, r * 0.16 * fl, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold ' + Math.round(r * 0.8) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('✕', 0, 2);
    ctx.restore();
  }

  function drawHalf(h) {
    const r = h.r;
    ctx.save();
    ctx.globalAlpha = Math.min(1, h.life * 2);
    ctx.translate(h.x, h.y); ctx.rotate(h.ang + h.rot);
    ctx.beginPath();
    if (h.side > 0) ctx.arc(0, 0, r, 0, Math.PI); else ctx.arc(0, 0, r, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = h.f.skin; ctx.fill();
    ctx.beginPath();
    if (h.side > 0) ctx.arc(0, 0, r * 0.84, 0, Math.PI); else ctx.arc(0, 0, r * 0.84, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = h.f.flesh; ctx.fill();
    ctx.fillStyle = h.f.seed;
    const s = h.side;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.ellipse(i * r * 0.25, s * r * 0.35, r * 0.05, r * 0.09, 0, 0, 6.28); ctx.fill();
    }
    ctx.restore();
  }

  function draw() {
    drawBg();
    for (const p of pops) if (p.splat) {
      ctx.globalAlpha = 0.35 * (p.life / p.max);
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill();
      for (let i = 0; i < 5; i++) { const a = i * 1.26; ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * p.r * 1.1, p.y + Math.sin(a) * p.r * 1.1, p.r * 0.25, 0, 6.28); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    for (const h of halves) drawHalf(h);
    for (const o of objs) {
      if (o.bomb) { drawBomb(o); continue; }
      ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.rot * 0.4);
      drawFruitBody(o.f, o.r);
      ctx.restore();
    }
    for (const p of parts) {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // trail
    if (trail.length > 1) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1], b = trail[i];
        if (b.brk) continue;
        const k = 1 - b.t / 0.18;
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * k) + ')';
        ctx.lineWidth = 2 + 8 * k;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    for (const p of pops) if (p.txt) {
      ctx.globalAlpha = Math.min(1, p.life / p.max * 2);
      ctx.fillStyle = p.miss ? '#ff5a6a' : '#ffe27a';
      ctx.font = 'bold ' + (p.miss ? 34 : 28) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 4;
      ctx.strokeText(p.txt, p.x, p.y); ctx.fillText(p.txt, p.x, p.y);
      ctx.globalAlpha = 1;
    }
    if (flash > 0) { ctx.fillStyle = 'rgba(255,250,230,' + flash + ')'; ctx.fillRect(0, 0, W, H); }
  }

  // title demo: some fruits floating behind the overlay
  let demoT = 0;
  let prev = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, (now - prev) / 1000); prev = now;
    if (state === 'title') { demoT -= dt; if (demoT <= 0) { launch(false); demoT = 1.2; } }
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  updHud();
  requestAnimationFrame(loop);
})();

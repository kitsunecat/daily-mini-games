(() => {
  'use strict';

  // ---- 定数（論理座標：高さ 560 固定、幅は画面比率で可変）----
  const VH = 560;
  const U = 32;                 // 1マスの大きさ
  const FLOOR = 440;            // 地面の上端
  const CEIL = 120;             // 天井の下端
  const PS = 30;                // プレイヤーの大きさ
  const G = 2600;               // 重力
  const JUMP_V = 740;
  const PAD_V = 1000;
  const ORB_V = 720;
  const BASE_SPEED = 320;
  const MAX_SPEED = 520;
  const BPM = 128;
  const BEAT = 60 / BPM;
  const LS_BEST = 'beatdash-best';
  const LS_MUTE = 'beatdash-mute';

  const $ = (id) => document.getElementById(id);
  const cv = $('cv');
  const ctx = cv.getContext('2d');
  const wrap = $('wrap');
  const overlay = $('overlay');
  const ovTitle = $('ov-title');
  const ovText = $('ov-text');
  const startBtn = $('start');
  const statusEl = $('status');
  const distEl = $('dist'), scoreEl = $('score'), bestEl = $('best');
  const triesEl = $('tries'), starsEl = $('stars'), modeEl = $('mode');
  const muteBtn = $('mute');

  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) { /* 保存できなくても続行 */ } };

  let best = parseInt(lsGet(LS_BEST, '0'), 10) || 0;
  let muted = lsGet(LS_MUTE, '0') === '1';
  bestEl.textContent = best;
  muteBtn.classList.toggle('off', muted);

  // ---- 画面サイズ ----
  let scale = 1, VW = 360, dpr = 1, offY = 0;
  const MIN_VW = 420;           // 先が見えるよう、最低この幅は表示する
  function resize() {
    const r = wrap.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.max(1, Math.round(r.width * dpr));
    cv.height = Math.max(1, Math.round(r.height * dpr));
    scale = Math.min(cv.height / VH, cv.width / MIN_VW);
    VW = cv.width / scale;
    offY = (cv.height / scale - VH) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  // ---- サウンド（Web Audio で生成）----
  let ac = null, master = null, nextBeatTime = 0, beatIndex = 0, schedTimer = null;
  function initAudio() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ac.destination);
    } catch (e) { ac = null; }
  }
  function tone(freq, t, dur, type, vol, slideTo) {
    if (!ac) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(t, dur, vol, hp) {
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const f = ac.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = hp;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }
  const BASS = [55, 55, 65.4, 49, 55, 55, 73.4, 65.4];
  const LEAD = [440, 523, 659, 523, 587, 659, 784, 659];
  function scheduleBeat(t, i) {
    tone(150, t, 0.18, 'sine', 0.9, 45);                       // キック
    noise(t + BEAT / 2, 0.05, 0.25, 7000);                     // ハイハット
    tone(BASS[i % 8], t, BEAT * 0.9, 'sawtooth', 0.12);        // ベース
    if (i % 2 === 0) tone(LEAD[(i >> 1) % 8], t + BEAT / 2, 0.12, 'square', 0.05);
    if (i % 4 === 2) noise(t, 0.12, 0.35, 1500);               // スネア
  }
  function startMusic() {
    if (!ac) return;
    stopMusic();
    nextBeatTime = ac.currentTime + 0.05;
    beatIndex = 0;
    schedTimer = setInterval(() => {
      while (nextBeatTime < ac.currentTime + 0.15) {
        scheduleBeat(nextBeatTime, beatIndex++);
        nextBeatTime += BEAT;
      }
    }, 25);
  }
  function stopMusic() { if (schedTimer) { clearInterval(schedTimer); schedTimer = null; } }
  const sfx = {
    jump() { if (ac) tone(520, ac.currentTime, 0.08, 'square', 0.08, 880); },
    pad() { if (ac) tone(300, ac.currentTime, 0.2, 'triangle', 0.2, 1200); },
    orb() { if (ac) tone(700, ac.currentTime, 0.12, 'sine', 0.2, 1400); },
    star() { if (ac) { tone(988, ac.currentTime, 0.08, 'square', 0.08); tone(1319, ac.currentTime + 0.07, 0.12, 'square', 0.08); } },
    portal() { if (ac) tone(200, ac.currentTime, 0.3, 'sawtooth', 0.12, 800); },
    die() { if (ac) { noise(ac.currentTime, 0.45, 0.6, 200); tone(300, ac.currentTime, 0.4, 'sawtooth', 0.15, 60); } },
  };
  muteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    muted = !muted;
    lsSet(LS_MUTE, muted ? '1' : '0');
    muteBtn.classList.toggle('off', muted);
    if (master) master.gain.value = muted ? 0 : 0.5;
  });

  // ---- ゲーム状態 ----
  let state = 'title';          // title / play / dead
  let tries = 0;
  let p, objs, camX, genX, flipped, flipLeft, speed, time, stars, particles, deadTimer, shake, beatClock, lastMilestone, statusTimer;
  let holding = false, pressBuf = 0;

  function reset() {
    p = { x: 0, y: FLOOR - PS, vy: 0, grav: 1, grounded: true, rot: 0, trail: [] };
    objs = [];
    camX = -VW * 0.22;
    genX = U * 14;
    flipped = false;            // 生成中の重力の向き
    flipLeft = 0;
    speed = BASE_SPEED;
    time = 0;
    stars = 0;
    particles = [];
    deadTimer = 0;
    shake = 0;
    beatClock = 0;
    lastMilestone = 0;
    statusTimer = 0;
    statusEl.textContent = '';
    modeEl.textContent = '▼ ノーマル';
    modeEl.classList.remove('flip');
  }

  // ---- コース生成 ----
  // 各パターンは「地面からの高さ」で書き、反転中は天井側に鏡写しで置く
  const PATTERNS = [
    { min: 0, len: 1, items: [['spike', 0, 0]] },
    { min: 0, len: 2, items: [['spike', 0, 0], ['spike', 1, 0]] },
    { min: 0, len: 4, items: [['block', 0, 0, 4, 1], ['star', 2, 3]] },
    { min: 10, len: 3, items: [['spike', 0, 0], ['spike', 1, 0], ['spike', 2, 0]] },
    { min: 15, len: 9, items: [['block', 0, 0, 3, 1], ['block', 3, 0, 3, 2], ['block', 6, 0, 3, 3], ['star', 7.5, 5]] },
    { min: 20, len: 7, items: [['block', 0, 0, 1, 1], ['spike', 1, 0], ['spike', 2, 0], ['spike', 3, 0], ['block', 4, 0, 3, 1]] },
    { min: 25, len: 5, items: [['block', 0, 0, 5, 1], ['spike', 2, 1]] },
    { min: 30, len: 9, items: [['pad', 0, 0], ['block', 3, 0, 1, 4], ['star', 3.5 - 0.5, 5.5]] },
    { min: 45, len: 7, items: [['spike', 0, 0], ['spike', 1, 0], ['spike', 2, 0], ['spike', 3, 0], ['spike', 4, 0], ['spike', 5, 0], ['orb', 2.7, 2.6], ['star', 5, 3.2]] },
    { min: 60, len: 5, items: [['spike', 0, 0], ['block', 1, 0, 1, 1], ['spike', 2, 0], ['spike', 3, 0], ['block', 4, 0, 1, 1]] },
    { min: 80, len: 10, items: [['block', 0, 0, 3, 1], ['spike', 3, 0], ['spike', 4, 0], ['block', 5, 0, 2, 2], ['spike', 7, 0], ['spike', 8, 0], ['block', 9, 0, 1, 1]] },
  ];

  function place(type, cx, h, w, hh) {
    const x = genX + cx * U;
    let o;
    if (type === 'block') {
      const top = flipped ? CEIL + h * U : FLOOR - (h + hh) * U;
      o = { type, x, y: top, w: w * U, h: hh * U };
    } else if (type === 'spike') {
      const top = flipped ? CEIL + h * U : FLOOR - (h + 1) * U;
      o = { type, x, y: top, w: U, h: U, down: flipped };
    } else if (type === 'pad') {
      const top = flipped ? CEIL : FLOOR - 8;
      o = { type, x, y: top, w: U, h: 8, down: flipped, used: false };
    } else if (type === 'orb' || type === 'star') {
      const cy = flipped ? CEIL + h * U : FLOOR - h * U;
      o = { type, x: x + U / 2, y: cy, r: type === 'orb' ? 16 : 11, used: false };
    }
    objs.push(o);
  }

  function generate() {
    while (genX < camX + VW + U * 12) {
      const m = genX / U / 4;   // だいたいの距離(m)
      if (flipLeft === 0 && m > 50 && Math.random() < 0.18) {
        objs.push({ type: 'portal', x: genX, used: false });
        flipped = true;
        flipLeft = 2 + Math.floor(Math.random() * 3);
        genX += Math.round(11 * speed / BASE_SPEED) * U;
        continue;
      }
      const pool = PATTERNS.filter((pt) => pt.min <= m && !(flipped && pt.items.some((it) => it[0] === 'pad')));
      const pt = pool[Math.floor(Math.random() * pool.length)];
      for (const it of pt.items) place(it[0], it[1], it[2], it[3], it[4]);
      genX += pt.len * U;
      const sf = speed / BASE_SPEED;
      genX += Math.round((5 + Math.random() * 5) * sf) * U;
      if (flipped) {
        flipLeft--;
        if (flipLeft <= 0) {
          objs.push({ type: 'portal', x: genX, used: false });
          flipped = false;
          flipLeft = 0;
          genX += Math.round(11 * speed / BASE_SPEED) * U;
        }
      }
    }
    objs = objs.filter((o) => o.x + (o.w || 40) > camX - 80);
  }

  // ---- 入力 ----
  function press() {
    initAudio();
    if (state === 'play') { holding = true; pressBuf = 0.18; }
  }
  function release() { holding = false; }
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (state === 'play') press();
      else if (state !== 'dead' || deadTimer <= 0) startGame();
    } else if (e.code === 'Enter' && state !== 'play' && (state !== 'dead' || deadTimer <= 0)) {
      startGame();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') release();
  });
  startBtn.addEventListener('click', (e) => { e.stopPropagation(); startGame(); });
  overlay.addEventListener('pointerdown', (e) => { if (e.target === overlay) startGame(); });

  function startGame() {
    initAudio();
    tries++;
    triesEl.textContent = tries;
    reset();
    generate();
    overlay.classList.add('hide');
    state = 'play';
    holding = false;
    startMusic();
  }

  function flash(text, t) { statusEl.textContent = text; statusTimer = t || 1.2; }

  function die() {
    state = 'dead';
    deadTimer = 0.9;
    shake = 14;
    stopMusic();
    sfx.die();
    const cx = p.x + PS / 2, cy = p.y + PS / 2;
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * Math.PI * 2, s = 100 + Math.random() * 420;
      particles.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6 + Math.random() * 0.5, c: i % 3 ? '#5ce1ff' : '#ff4fd8', sz: 3 + Math.random() * 5 });
    }
    const sc = score();
    if (sc > best) { best = sc; lsSet(LS_BEST, best); bestEl.textContent = best; }
  }

  function showGameOver() {
    const m = meters();
    ovTitle.innerHTML = 'ゲーム<br>オーバー';
    ovText.innerHTML = `きょり <b class="hl">${m}m</b>　★ <b class="hl">${stars}</b><br>スコア <b class="hl">${score()}</b>（ベスト ${best}）<br>トライ ${tries} 回目`;
    startBtn.textContent = 'もう一回';
    overlay.classList.remove('hide');
  }

  const meters = () => Math.floor(Math.max(0, p.x) / U / 4);
  const score = () => meters() + stars * 20;

  // ---- 当たり判定 ----
  const overlap = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

  function update(dt) {
    time += dt;
    beatClock += dt;
    if (statusTimer > 0) { statusTimer -= dt; if (statusTimer <= 0) statusEl.textContent = ''; }
    if (pressBuf > 0) pressBuf -= dt;

    speed = Math.min(MAX_SPEED, BASE_SPEED + time * 3.2);
    const prevY = p.y;
    p.x += speed * dt;

    // ジャンプ（接地中に押している / 押した直後）
    if (p.grounded && (holding || pressBuf > 0)) {
      p.vy = -JUMP_V * p.grav;
      p.grounded = false;
      pressBuf = 0;
      sfx.jump();
    }

    p.vy += G * p.grav * dt;
    p.vy = Math.max(-1400, Math.min(1400, p.vy));
    p.y += p.vy * dt;
    p.grounded = false;

    // 地面・天井（常に支えになる）
    if (p.grav === 1 && p.y + PS >= FLOOR) { p.y = FLOOR - PS; p.vy = 0; p.grounded = true; }
    if (p.grav === -1 && p.y <= CEIL) { p.y = CEIL; p.vy = 0; p.grounded = true; }
    if (p.y + PS > FLOOR) { p.y = FLOOR - PS; p.vy = Math.min(p.vy, 0); }
    if (p.y < CEIL) { p.y = CEIL; p.vy = Math.max(p.vy, 0); }

    for (const o of objs) {
      if (o.x > p.x + 60 || (o.x + (o.w || 0) < p.x - 60 && o.type !== 'orb' && o.type !== 'star')) continue;
      if (o.type === 'block') {
        if (!overlap(p.x, p.y, PS, PS, o.x, o.y, o.w, o.h)) continue;
        if (p.grav === 1 && prevY + PS <= o.y + 1 && p.vy >= 0) {
          p.y = o.y - PS; p.vy = 0; p.grounded = true;
        } else if (p.grav === -1 && prevY >= o.y + o.h - 1 && p.vy <= 0) {
          p.y = o.y + o.h; p.vy = 0; p.grounded = true;
        } else if (overlap(p.x + 3, p.y + 4, PS - 6, PS - 8, o.x, o.y, o.w, o.h)) {
          die(); return;
        }
      } else if (o.type === 'spike') {
        const hy = o.down ? o.y : o.y + 12;
        if (overlap(p.x + 4, p.y + 4, PS - 8, PS - 8, o.x + 10, hy, U - 20, U - 12)) { die(); return; }
      } else if (o.type === 'pad') {
        if (!o.used && overlap(p.x, p.y, PS, PS, o.x, o.y - 4, o.w, o.h + 8)) {
          o.used = true; p.vy = -PAD_V * p.grav; p.grounded = false; sfx.pad();
        }
      } else if (o.type === 'orb') {
        const dx = p.x + PS / 2 - o.x, dy = p.y + PS / 2 - o.y;
        if (!o.used && dx * dx + dy * dy < 50 * 50 && pressBuf > 0 && !p.grounded) {
          o.used = true; pressBuf = 0; p.vy = -ORB_V * p.grav; sfx.orb();
        }
      } else if (o.type === 'star') {
        const dx = p.x + PS / 2 - o.x, dy = p.y + PS / 2 - o.y;
        if (!o.used && dx * dx + dy * dy < 34 * 34) {
          o.used = true; stars++; sfx.star(); flash('+20 ★', 0.7);
          for (let i = 0; i < 10; i++) {
            const a = Math.random() * Math.PI * 2;
            particles.push({ x: o.x, y: o.y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, life: 0.4, c: '#ffe35c', sz: 3 });
          }
        }
      } else if (o.type === 'portal') {
        if (!o.used && p.x + PS > o.x + 8) {
          o.used = true;
          p.grav *= -1;
          p.grounded = false;
          sfx.portal();
          const f = p.grav === -1;
          flash(f ? '重力反転！' : '重力もどった！', 1);
          modeEl.textContent = f ? '▲ 反転中' : '▼ ノーマル';
          modeEl.classList.toggle('flip', f);
        }
      }
    }

    // 回転
    if (p.grounded) {
      const target = Math.round(p.rot / (Math.PI / 2)) * (Math.PI / 2);
      p.rot += (target - p.rot) * Math.min(1, dt * 20);
    } else {
      p.rot += dt * 7.5 * p.grav;
    }
    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > 8) p.trail.shift();

    camX = p.x - VW * 0.22;
    generate();

    const m = meters();
    if (m >= lastMilestone + 100) { lastMilestone = Math.floor(m / 100) * 100; flash(lastMilestone + 'm！', 1.2); }
    distEl.textContent = m + 'm';
    scoreEl.textContent = score();
    starsEl.textContent = stars;
  }

  function updateParticles(dt) {
    for (const q of particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 600 * dt; q.life -= dt; }
    particles = particles.filter((q) => q.life > 0);
  }

  // ---- 描画 ----
  function beatPulse() {
    let t = beatClock;
    if (ac && schedTimer) t = ac.currentTime - (nextBeatTime - BEAT * beatIndex);
    const ph = ((t % BEAT) + BEAT) % BEAT / BEAT;
    return Math.pow(1 - ph, 3);
  }

  function draw() {
    const pulse = state === 'play' ? beatPulse() : 0.2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const hue = (260 + (camX / 40) % 360) % 360;
    const grad = ctx.createLinearGradient(0, 0, 0, cv.height);
    grad.addColorStop(0, `hsl(${hue},70%,${14 + pulse * 6}%)`);
    grad.addColorStop(1, `hsl(${(hue + 40) % 360},75%,${24 + pulse * 6}%)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cv.width, cv.height);

    let sx = 0, sy = 0;
    if (shake > 0) { sx = (Math.random() - 0.5) * shake; sy = (Math.random() - 0.5) * shake; }
    ctx.setTransform(scale, 0, 0, scale, sx * scale, (sy + offY) * scale);

    // 背景の四角（パララックス）
    ctx.strokeStyle = `rgba(255,255,255,${0.06 + pulse * 0.08})`;
    ctx.lineWidth = 2;
    const off = -(camX * 0.3) % 120;
    for (let x = off - 120; x < VW + 120; x += 120) {
      for (let y = CEIL + 20; y < FLOOR - 40; y += 120) {
        const s = 60 + pulse * 10;
        ctx.strokeRect(x + 30 - (s - 60) / 2, y + 10 - (s - 60) / 2, s, s);
      }
    }

    // 地面と天井
    ctx.fillStyle = 'rgba(8,4,24,.85)';
    ctx.fillRect(0, FLOOR, VW, VH - FLOOR + offY + 20);
    ctx.fillRect(0, -offY - 20, VW, CEIL + offY + 20);
    ctx.strokeStyle = '#5ce1ff';
    ctx.shadowColor = '#5ce1ff';
    ctx.shadowBlur = 10 + pulse * 10;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, FLOOR); ctx.lineTo(VW, FLOOR); ctx.moveTo(0, CEIL); ctx.lineTo(VW, CEIL); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(92,225,255,.18)';
    ctx.lineWidth = 2;
    const goff = -camX % 64;
    for (let x = goff; x < VW; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, FLOOR); ctx.lineTo(x - 30, VH + offY); ctx.moveTo(x, CEIL); ctx.lineTo(x - 30, -offY); ctx.stroke();
    }

    ctx.save();
    ctx.translate(-camX, 0);
    for (const o of objs) {
      if (o.x > camX + VW + 60 || o.x + (o.w || 60) < camX - 60) continue;
      if (o.type === 'block') {
        ctx.fillStyle = '#1a0f3d';
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeStyle = '#ff4fd8';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#ff4fd8'; ctx.shadowBlur = 6 + pulse * 8;
        for (let bx = o.x; bx < o.x + o.w - 1; bx += U) for (let by = o.y; by < o.y + o.h - 1; by += U) ctx.strokeRect(bx + 2, by + 2, U - 4, U - 4);
        ctx.shadowBlur = 0;
      } else if (o.type === 'spike') {
        ctx.fillStyle = '#0d0722';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (o.down) { ctx.moveTo(o.x + 2, o.y); ctx.lineTo(o.x + U - 2, o.y); ctx.lineTo(o.x + U / 2, o.y + U - 2); }
        else { ctx.moveTo(o.x + 2, o.y + U); ctx.lineTo(o.x + U - 2, o.y + U); ctx.lineTo(o.x + U / 2, o.y + 2); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (o.type === 'pad') {
        ctx.fillStyle = o.used ? '#a08a20' : '#ffe35c';
        ctx.shadowColor = '#ffe35c'; ctx.shadowBlur = 12;
        ctx.beginPath();
        if (o.down) ctx.ellipse(o.x + U / 2, o.y, U / 2, 7, 0, 0, Math.PI);
        else ctx.ellipse(o.x + U / 2, o.y + 8, U / 2, 7, 0, Math.PI, Math.PI * 2);
        ctx.fill(); ctx.shadowBlur = 0;
      } else if (o.type === 'orb') {
        ctx.strokeStyle = o.used ? 'rgba(125,255,176,.3)' : '#7dffb0';
        ctx.lineWidth = 4;
        ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = o.used ? 0 : 14;
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r + pulse * 4, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = o.used ? 'rgba(125,255,176,.2)' : 'rgba(125,255,176,.6)';
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      } else if (o.type === 'star') {
        if (o.used) continue;
        drawStar(o.x, o.y + Math.sin(time * 5 + o.x) * 3, o.r + pulse * 2);
      } else if (o.type === 'portal') {
        const g2 = ctx.createLinearGradient(o.x, 0, o.x + 24, 0);
        g2.addColorStop(0, 'rgba(214,155,255,0)');
        g2.addColorStop(0.5, `rgba(214,155,255,${0.55 + pulse * 0.3})`);
        g2.addColorStop(1, 'rgba(214,155,255,0)');
        ctx.fillStyle = g2;
        ctx.fillRect(o.x, CEIL, 24, FLOOR - CEIL);
        ctx.fillStyle = '#d69bff';
        ctx.font = 'bold 20px system-ui, sans-serif';
        ctx.textAlign = 'center';
        for (let y = CEIL + 40; y < FLOOR - 10; y += 60) ctx.fillText('⇅', o.x + 12, y);
      }
    }

    // プレイヤー
    if (state !== 'dead') {
      for (let i = 0; i < p.trail.length; i++) {
        const t = p.trail[i];
        ctx.fillStyle = `rgba(92,225,255,${(i / p.trail.length) * 0.25})`;
        ctx.fillRect(t.x - (p.trail.length - i) * 3, t.y + 6, PS - 12, PS - 12);
      }
      ctx.save();
      ctx.translate(p.x + PS / 2, p.y + PS / 2);
      ctx.rotate(p.rot);
      ctx.shadowColor = '#5ce1ff'; ctx.shadowBlur = 14;
      ctx.fillStyle = '#5ce1ff';
      ctx.fillRect(-PS / 2, -PS / 2, PS, PS);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0b0620';
      ctx.fillRect(-PS / 2 + 5, -PS / 2 + 5, PS - 10, PS - 10);
      ctx.fillStyle = '#ffe35c';
      ctx.fillRect(-PS / 2 + 9, -PS / 2 + 9, PS - 18, PS - 18);
      ctx.restore();
    }
    for (const q of particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, q.life * 2));
      ctx.fillStyle = q.c;
      ctx.fillRect(q.x - q.sz / 2, q.y - q.sz / 2, q.sz, q.sz);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawStar(x, y, r) {
    ctx.fillStyle = '#ffe35c';
    ctx.shadowColor = '#ffe35c'; ctx.shadowBlur = 10;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
  }

  // ---- タイトル画面用のデモ ----
  function titleDemo(dt) {
    p.x += BASE_SPEED * dt;
    camX = p.x - VW * 0.22;
    generate();
    const ahead = objs.find((o) => (o.type === 'spike' || o.type === 'block') && o.x > p.x + PS && o.x < p.x + PS + 40);
    if (ahead && p.grounded) { p.vy = -JUMP_V; p.grounded = false; }
    p.vy += G * dt; p.y += p.vy * dt;
    if (p.y + PS >= FLOOR) { p.y = FLOOR - PS; p.vy = 0; p.grounded = true; }
    if (!p.grounded) p.rot += dt * 7.5; else p.rot = Math.round(p.rot / (Math.PI / 2)) * (Math.PI / 2);
    if (!objs.length) demoCourse();
  }

  // ---- ループ ----
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (state === 'play') {
      // 高速時のすり抜けを防ぐため分割して更新
      const steps = 3;
      for (let i = 0; i < steps && state === 'play'; i++) update(dt / steps);
    } else if (state === 'dead') {
      deadTimer -= dt;
      if (deadTimer <= 0 && overlay.classList.contains('hide')) showGameOver();
    } else if (state === 'title') {
      titleDemo(dt);
      beatClock += dt;
    }
    if (shake > 0) shake = Math.max(0, shake - dt * 40);
    updateParticles(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // タイトルのデモはトゲだけの簡単なコースにする
  function demoCourse() {
    objs = [];
    for (let i = 0; i < 40; i++) objs.push({ type: 'spike', x: p.x + U * (14 + i * 9 + (i % 3) * 2), y: FLOOR - U, w: U, h: U, down: false });
    genX = Infinity;
  }
  reset();
  demoCourse();
  requestAnimationFrame(loop);
})();

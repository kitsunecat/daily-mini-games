(() => {
  'use strict';
  const COLS = 8, ROWS = 11, START_LIFE = 20, START_COIN = 120;
  // 道のウェイポイント（マス座標、画面外から入って画面外へ出る）
  const WAY = [[-1, 1], [6, 1], [6, 4], [1, 4], [1, 7], [6, 7], [6, 9], [3, 9], [3, 11]];

  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const stage = $('stage');
  const ui = {
    wave: $('wave'), coin: $('coin'), life: $('life'), score: $('score'),
    overlay: $('overlay'), ovTitle: $('ov-title'), ovText: $('ov-text'), ovBest: $('ov-best'),
    start: $('start'), go: $('go'), shop: $('shop'), info: $('info'), infoText: $('info-text'),
    up: $('up'), sell: $('sell'), close: $('close'), toast: $('toast'),
    tw: [...document.querySelectorAll('.tw')],
  };

  // ---- 道の計算 ----
  const pathCells = new Set();
  const segs = []; let pathLen = 0;
  for (let i = 0; i < WAY.length - 1; i++) {
    const [x1, y1] = WAY[i], [x2, y2] = WAY[i + 1];
    const len = Math.abs(x2 - x1) + Math.abs(y2 - y1);
    segs.push({ x1: x1 + 0.5, y1: y1 + 0.5, x2: x2 + 0.5, y2: y2 + 0.5, len, at: pathLen });
    pathLen += len;
    const dx = Math.sign(x2 - x1), dy = Math.sign(y2 - y1);
    for (let k = 0; k <= len; k++) {
      const cx = x1 + dx * k, cy = y1 + dy * k;
      if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) pathCells.add(cx + ',' + cy);
    }
  }
  function posAt(d) {
    for (const s of segs) {
      if (d <= s.at + s.len) {
        const t = (d - s.at) / s.len;
        return [s.x1 + (s.x2 - s.x1) * t, s.y1 + (s.y2 - s.y1) * t];
      }
    }
    const s = segs[segs.length - 1];
    return [s.x2, s.y2];
  }

  // ---- 状態 ----
  let S = null;
  let cell = 40, ox = 0, oy = 0, dpr = 1;
  let running = false;

  function newState() {
    return {
      wave: 0, coin: START_COIN, life: START_LIFE, score: 0,
      towers: [], enemies: [], shots: [], fx: [],
      spawnQ: [], spawnT: 0, inWave: false, autoT: 0, time: 0,
    };
  }

  function resize() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    cell = Math.floor(Math.min(r.width / COLS, r.height / ROWS));
    ox = Math.floor((r.width - cell * COLS) / 2);
    oy = Math.floor((r.height - cell * ROWS) / 2);
  }
  window.addEventListener('resize', resize);

  // ---- ウェーブ ----
  function buildWave(n) {
    const q = [];
    const count = 7 + n * 2;
    const hp = 6 * Math.pow(1.2, n - 1);
    for (let i = 0; i < count; i++) {
      let type = 'normal';
      if (n >= 2 && i % 4 === 3) type = 'fast';
      if (n >= 4 && i % 6 === 5) type = 'tank';
      q.push(type);
    }
    if (n % 5 === 0) q.push('boss');
    return { q, hp };
  }
  function startWave() {
    if (!running || S.inWave) return;
    S.wave++;
    const w = buildWave(S.wave);
    S.spawnQ = w.q; S.baseHp = w.hp; S.spawnT = 0.3; S.inWave = true;
    toast('WAVE ' + S.wave + (S.wave % 5 === 0 ? '  ボス出現！' : ''));
    beep(520, 0.12, 'square', 0.05);
    updateUI();
  }
  function spawn(type) {
    const base = S.baseHp;
    const def = {
      normal: { hp: base, sp: 1.15, r: 0.28, col: '#6fdc5a', rew: 4, dmg: 1 },
      fast: { hp: base * 0.6, sp: 2.1, r: 0.22, col: '#ffd34d', rew: 4, dmg: 1 },
      tank: { hp: base * 3.2, sp: 0.7, r: 0.36, col: '#b06ee8', rew: 9, dmg: 2 },
      boss: { hp: base * 14, sp: 0.55, r: 0.44, col: '#ff5a5a', rew: 40, dmg: 5 },
    }[type];
    S.enemies.push({ type, d: 0, hp: def.hp, max: def.hp, sp: def.sp, r: def.r, col: def.col, rew: def.rew + Math.floor(S.wave / 4), dmg: def.dmg, slowT: 0, slowF: 1, wob: Math.random() * 6 });
  }

  // ---- 更新 ----
  function update(dt) {
    S.time += dt;
    // スポーン
    if (S.inWave && S.spawnQ.length) {
      S.spawnT -= dt;
      if (S.spawnT <= 0) {
        const type = S.spawnQ.shift();
        spawn(type);
        S.spawnT = type === 'fast' ? 0.45 : 0.75;
      }
    }
    // 敵
    for (const e of S.enemies) {
      if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowF = 1; }
      e.d += e.sp * e.slowF * dt;
      e.wob += dt * 8;
      if (e.d >= pathLen) {
        e.dead = true; e.leaked = true;
        S.life = Math.max(0, S.life - e.dmg);
        flash = 0.3;
        beep(120, 0.2, 'sawtooth', 0.06);
      }
    }
    S.enemies = S.enemies.filter((e) => !e.dead);
    if (flash > 0) flash -= dt;

    // ウェーブ終了
    if (S.inWave && !S.spawnQ.length && !S.enemies.length && S.life > 0) {
      S.inWave = false;
      const bonus = 15 + S.wave * 4;
      S.coin += bonus; S.score += S.wave * 50;
      toast('WAVE ' + S.wave + ' クリア！ +' + bonus + 'コイン');
      beep(880, 0.15, 'triangle', 0.06);
      S.autoT = 6;
    }
    if (!S.inWave && S.wave > 0 && S.autoT > 0) {
      S.autoT -= dt;
      if (S.autoT <= 0) startWave();
    }
    updateUI();
  }

  // ---- 描画 ----
  let flash = 0;
  function draw() {
    const W = cv.width / dpr, H = cv.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#16241a'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(ox, oy);
    const c = cell;
    ctx.beginPath(); ctx.rect(0, 0, COLS * c, ROWS * c); ctx.clip();
    // 地面
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (pathCells.has(x + ',' + y)) continue;
      ctx.fillStyle = (x + y) % 2 ? '#3f7a3a' : '#468540';
      ctx.fillRect(x * c, y * c, c, c);
    }
    // 道
    ctx.strokeStyle = '#c9a66b'; ctx.lineWidth = c * 0.92; ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
    ctx.beginPath();
    WAY.forEach(([x, y], i) => { const px = (x + 0.5) * c, py = (y + 0.5) * c; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,90,50,.35)'; ctx.lineWidth = c * 0.08; ctx.setLineDash([c * 0.18, c * 0.22]);
    ctx.stroke(); ctx.setLineDash([]);
    // ゴールの門
    const [gx, gy] = WAY[WAY.length - 2];
    ctx.fillStyle = '#7a4a2a'; ctx.fillRect((gx + 0.05) * c, (gy + 1.5) * c, c * 0.9, c * 0.5);
    ctx.fillStyle = '#ffe08a'; ctx.font = `bold ${c * 0.28}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('とりで', (gx + 0.5) * c, (gy + 1.78) * c);
    // 敵
    for (const e of S.enemies) {
      const [ex, ey] = posAt(e.d);
      const x = ex * c, y = ey * c, r = e.r * c, sq = Math.sin(e.wob) * 0.08;
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.8, r, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = e.slowT > 0 ? '#9fe6ff' : e.col;
      ctx.beginPath(); ctx.ellipse(x, y, r * (1 + sq), r * (1 - sq), 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.4, r * 0.25, r * 0.15, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a1a1a';
      ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.05, r * 0.12, 0, Math.PI * 2); ctx.arc(x + r * 0.3, y - r * 0.05, r * 0.12, 0, Math.PI * 2); ctx.fill();
      if (e.type === 'boss') { ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.moveTo(x - r * 0.5, y - r * 0.8); ctx.lineTo(x - r * 0.3, y - r * 1.3); ctx.lineTo(x, y - r * 0.95); ctx.lineTo(x + r * 0.3, y - r * 1.3); ctx.lineTo(x + r * 0.5, y - r * 0.8); ctx.fill(); }
      if (e.hp < e.max) {
        const w = c * 0.6;
        ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x - w / 2, y - r - c * 0.16, w, c * 0.07);
        ctx.fillStyle = '#7dff6a'; ctx.fillRect(x - w / 2, y - r - c * 0.16, w * Math.max(0, e.hp / e.max), c * 0.07);
      }
    }
    ctx.restore();
    if (flash > 0) { ctx.fillStyle = `rgba(255,40,40,${flash})`; ctx.fillRect(0, 0, W, H); }
  }

  // ---- UI ----
  function updateUI() {
    ui.wave.textContent = S.wave; ui.coin.textContent = S.coin; ui.life.textContent = S.life; ui.score.textContent = S.score;
    ui.go.disabled = !running || S.inWave;
    ui.go.innerHTML = S.inWave ? 'ウェーブ<br>進行中' : (S.wave > 0 && S.autoT > 0 ? `次のウェーブ<br>${Math.ceil(S.autoT)}秒` : 'ウェーブ<br>開始');
  }
  let toastTimer = 0;
  function toast(msg, ms = 1400) {
    ui.toast.textContent = msg; ui.toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => ui.toast.classList.remove('show'), ms);
  }

  // ---- 音 ----
  let ac = null;
  function beep(f, d, type, vol) {
    try {
      if (!ac) return;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(vol, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
    } catch (e) { /* ignore */ }
  }

  // ---- 入力 ----
  ui.go.addEventListener('click', startWave);
  ui.start.addEventListener('click', start);

  function start() {
    try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; }
    S = newState();
    running = true; ui.overlay.classList.add('hide');
    toast('塔を建てて「ウェーブ開始」！', 1800);
    updateUI();
  }

  // ---- ループ ----
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (running) {
      update(dt * (window.__speed || 1));
    }
    draw();
    requestAnimationFrame(loop);
  }
  S = newState();
  resize(); updateUI();
  requestAnimationFrame(loop);
})();

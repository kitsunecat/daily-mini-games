(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const ui = {
    wave: $('wave'), score: $('score'), best: $('best'), hp: $('hp'), remain: $('remain'),
    ammo: $('ammo'), status: $('status'), overlay: $('overlay'), title: $('ov-title'),
    text: $('ov-text'), start: $('start')
  };
  const KEY = 'cover-shot-best';
  const MAX_HP = 5, MAX_AMMO = 10;
  const FIRE_GAP = 0.15;      // 連射間隔
  const RELOAD_DELAY = 0.15;  // 隠れてからリロード開始まで
  const RELOAD_STEP = 0.07;   // 1発ごとのリロード時間

  let best = 0;
  try { best = parseInt(localStorage.getItem(KEY), 10) || 0; } catch (e) { best = 0; }
  ui.best.textContent = best;

  let W = 0, H = 0, dpr = 1;
  function resize() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildSpots();
    if (cross.x === 0 && cross.y === 0) { cross.x = W / 2; cross.y = H * 0.45; }
  }

  // ---- 出現ポイント（奥の窓・中段の木箱・手前のドラム缶） ----
  let spots = [];
  function buildSpots() {
    const u = Math.min(W / 400, H / 620);
    const defs = [
      { x: 0.2, y: 0.25, s: 0.55, kind: 'win' }, { x: 0.5, y: 0.25, s: 0.55, kind: 'win' }, { x: 0.8, y: 0.25, s: 0.55, kind: 'win' },
      { x: 0.3, y: 0.5, s: 0.8, kind: 'crate' }, { x: 0.72, y: 0.5, s: 0.8, kind: 'crate' },
      { x: 0.13, y: 0.68, s: 1.0, kind: 'barrel' }, { x: 0.88, y: 0.68, s: 1.0, kind: 'barrel' }
    ];
    spots = defs.map((d, i) => ({ i, x: d.x * W, y: d.y * H, u: u * d.s, kind: d.kind, busy: spots[i] ? spots[i].busy : null }));
  }

  // ---- 状態 ----
  const cross = { x: 0, y: 0 };
  let state = 'title';
  let score = 0, hp = MAX_HP, wave = 1, ammo = MAX_AMMO;
  let peeking = false, holdPointer = false, holdKey = false;
  let fireCd = 0, hiddenT = 0, reloadAcc = 0, invuln = 0, shake = 0, redFlash = 0, peekAnim = 0;
  let actors = [], effects = [], texts = [];
  let toSpawn = 0, spawnCd = 0, maxAlive = 2, waveShots = 0, waveHits = 0, waveDamaged = false;
  let civiliansLeft = 0, statusT = 0, interT = 0;
  let last = 0;

  function setStatus(msg, warn, t) {
    ui.status.textContent = msg;
    ui.status.className = warn ? 'warn' : '';
    statusT = t || 1.4;
  }

  // ---- 音（Web Audio で生成） ----
  let ac = null;
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }
  function noise(dur, freq, vol) {
    const a = audio(); if (!a) return;
    try {
      const len = Math.floor(a.sampleRate * dur);
      const buf = a.createBuffer(1, len, a.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      const src = a.createBufferSource(); src.buffer = buf;
      const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
      const g = a.createGain(); g.gain.value = vol;
      src.connect(f); f.connect(g); g.connect(a.destination); src.start();
    } catch (e) { /* noop */ }
  }
  function tone(freq, dur, vol, type) {
    const a = audio(); if (!a) return;
    try {
      const o = a.createOscillator(), g = a.createGain();
      o.type = type || 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur);
      o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + dur);
    } catch (e) { /* noop */ }
  }

  // ---- ウェーブ ----
  function startWave() {
    toSpawn = 4 + wave * 2;
    maxAlive = Math.min(2 + Math.floor((wave - 1) / 2), 5);
    civiliansLeft = wave >= 2 ? Math.min(1 + Math.floor(wave / 2), 4) : 0;
    spawnCd = 0.8; waveShots = 0; waveHits = 0; waveDamaged = false;
    setStatus('WAVE ' + wave, false, 1.6);
    updateHud();
  }

  function freeSpot() {
    const free = spots.filter((s) => !s.busy);
    return free.length ? free[Math.floor(Math.random() * free.length)] : null;
  }

  function spawn() {
    const sp = freeSpot(); if (!sp) return false;
    const civ = civiliansLeft > 0 && Math.random() < 0.28;
    let a;
    if (civ) {
      civiliansLeft--;
      a = { type: 'civ', hp: 1, maxHp: 1, stay: 2.4 };
    } else {
      const armored = wave >= 3 && Math.random() < Math.min(0.15 + wave * 0.04, 0.45);
      a = { type: armored ? 'armor' : 'enemy', hp: armored ? 5 : 2, maxHp: armored ? 5 : 2 };
      toSpawn--;
    }
    a.spot = sp; a.rise = 0; a.phase = 'up'; a.t = 0; a.hitT = 0; a.dead = false; a.downT = 0;
    a.aimTime = Math.max(0.75, 1.9 - wave * 0.11) * (0.85 + Math.random() * 0.3);
    a.aim = 0; a.wait = 0.35 + Math.random() * 0.5;
    sp.busy = a;
    actors.push(a);
    return true;
  }

  function aliveEnemies() { return actors.filter((a) => a.type !== 'civ' && !a.dead).length; }

  // ---- 当たり判定用：敵の体の位置 ----
  function bodyOf(a) {
    const u = a.spot.u;
    const lift = (1 - a.rise) * 70 * u;
    const bx = a.spot.x, by = a.spot.y + lift;
    return {
      x: bx, y: by, u,
      body: { x: bx - 19 * u, y: by - 52 * u, w: 38 * u, h: 56 * u },
      head: { x: bx, y: by - 66 * u, r: 14 * u }
    };
  }

  function hitTest(x, y) {
    // 手前のものから判定
    const list = actors.filter((a) => !a.dead && a.rise > 0.6).sort((p, q) => q.spot.u - p.spot.u);
    for (const a of list) {
      const b = bodyOf(a);
      const dx = x - b.head.x, dy = y - b.head.y;
      if (dx * dx + dy * dy <= b.head.r * b.head.r * 1.2) return { a, head: true };
      if (x >= b.body.x && x <= b.body.x + b.body.w && y >= b.body.y && y <= b.body.y + b.body.h) return { a, head: false };
    }
    return null;
  }

  function fire() {
    if (ammo <= 0) { setStatus('隠れてリロード！', true, 0.8); return; }
    const hit = hitTest(cross.x, cross.y);
    if (!hit) return; // 照準が重なったときだけ自動発射
    ammo--; fireCd = FIRE_GAP; waveShots++;
    noise(0.12, 2400, 0.35);
    effects.push({ kind: 'spark', x: cross.x, y: cross.y, t: 0 });
    const a = hit.a;
    if (a.type === 'civ') {
      a.dead = true; a.downT = 0;
      hp--; shake = 0.35; redFlash = 0.5; waveDamaged = true;
      score = Math.max(0, score - 100);
      texts.push({ x: cross.x, y: cross.y - 20, s: '市民！ -100', c: '#ff7a7a', t: 0 });
      tone(160, 0.35, 0.2, 'sawtooth');
      setStatus('市民を撃っちゃった…', true, 1.2);
      if (hp <= 0) gameOver();
      updateHud();
      return;
    }
    waveHits++;
    const dmg = hit.head ? 2 : 1;
    a.hp -= dmg; a.hitT = 0.12;
    score += hit.head ? 20 : 10;
    if (a.hp <= 0) {
      a.dead = true; a.downT = 0;
      const pts = (a.type === 'armor' ? 200 : 100) + (hit.head ? 50 : 0);
      score += pts;
      texts.push({ x: a.spot.x, y: a.spot.y - 80 * a.spot.u, s: (hit.head ? 'HEADSHOT +' : '+') + pts, c: hit.head ? '#ffd27a' : '#fff', t: 0 });
      tone(hit.head ? 880 : 620, 0.12, 0.12, 'triangle');
    } else {
      tone(320, 0.05, 0.08, 'square');
    }
    updateHud();
  }

  function enemyShoot(a) {
    const b = bodyOf(a);
    effects.push({ kind: 'flash', x: b.x + 16 * b.u, y: b.y - 40 * b.u, u: b.u, t: 0 });
    noise(0.18, 900, 0.3);
    if (peeking && invuln <= 0) {
      hp--; invuln = 0.6; shake = 0.4; redFlash = 0.6; waveDamaged = true;
      tone(110, 0.3, 0.25, 'sawtooth');
      setStatus('被弾！ 早めに隠れて！', true, 1.1);
      updateHud();
      if (hp <= 0) gameOver();
    } else if (!peeking) {
      texts.push({ x: W / 2, y: H * 0.52, s: 'セーフ！', c: '#9ff0b4', t: 0 });
    }
  }

  // ---- 更新 ----
  function update(dt) {
    if (statusT > 0) { statusT -= dt; if (statusT <= 0) ui.status.textContent = ''; }
    if (shake > 0) shake -= dt;
    if (redFlash > 0) redFlash -= dt;
    if (invuln > 0) invuln -= dt;

    for (const e of effects) e.t += dt;
    effects = effects.filter((e) => e.t < 0.25);
    for (const t of texts) t.t += dt;
    texts = texts.filter((t) => t.t < 0.9);

    if (state !== 'play' && state !== 'inter') return;

    peeking = state === 'play' && (holdPointer || holdKey);
    peekAnim += ((peeking ? 1 : 0) - peekAnim) * Math.min(1, dt * 18);

    // リロード
    if (peeking) {
      hiddenT = 0; reloadAcc = 0;
      if (fireCd > 0) fireCd -= dt;
      if (fireCd <= 0) fire();
    } else {
      hiddenT += dt; fireCd = 0;
      if (hiddenT > RELOAD_DELAY && ammo < MAX_AMMO) {
        reloadAcc += dt;
        while (reloadAcc >= RELOAD_STEP && ammo < MAX_AMMO) {
          reloadAcc -= RELOAD_STEP; ammo++;
          if (ammo === MAX_AMMO) tone(1200, 0.06, 0.06, 'square');
        }
        updateAmmo();
      }
    }

    if (state === 'inter') {
      interT -= dt;
      if (interT <= 0) { state = 'play'; wave++; startWave(); }
    }

    // 出現
    if (state === 'play') {
      spawnCd -= dt;
      const alive = actors.filter((a) => !a.dead).length;
      if (spawnCd <= 0 && (toSpawn > 0 || civiliansLeft > 0) && alive < maxAlive + (civiliansLeft > 0 ? 1 : 0)) {
        if (toSpawn > 0 || civiliansLeft > 0) spawn();
        spawnCd = Math.max(0.35, 1.1 - wave * 0.06) * (0.7 + Math.random() * 0.6);
      }
    }

    // アクター
    for (const a of actors) {
      a.t += dt;
      if (a.hitT > 0) a.hitT -= dt;
      if (a.dead) {
        a.downT += dt; a.rise = Math.max(0, a.rise - dt * 3);
        continue;
      }
      if (a.phase === 'up') {
        a.rise = Math.min(1, a.rise + dt * 4);
        if (a.rise >= 1) { a.phase = a.type === 'civ' ? 'stay' : 'wait'; a.t = 0; }
      } else if (a.phase === 'stay') {
        if (a.t > a.stay) a.phase = 'leave';
      } else if (a.phase === 'leave') {
        a.rise -= dt * 3;
        if (a.rise <= 0) { a.dead = true; a.gone = true; }
      } else if (a.phase === 'wait') {
        if (state === 'play' && a.t > a.wait) { a.phase = 'aim'; a.t = 0; a.aim = 0; }
      } else if (a.phase === 'aim') {
        a.aim = a.t / a.aimTime;
        if (a.aim >= 1 && state === 'play') {
          enemyShoot(a);
          a.phase = 'wait'; a.t = 0; a.aim = 0; a.wait = 0.5 + Math.random() * 0.9;
        }
      }
    }
    actors = actors.filter((a) => {
      const keep = !(a.dead && (a.gone || a.downT > 0.6));
      if (!keep && a.spot.busy === a) a.spot.busy = null;
      return keep;
    });

    // ウェーブクリア
    if (state === 'play' && toSpawn <= 0 && aliveEnemies() === 0) {
      const acc = waveShots ? waveHits / waveShots : 0;
      let bonus = 200 + wave * 50;
      if (!waveDamaged) bonus += 300;
      score += bonus;
      if (hp < MAX_HP) hp++;
      setStatus('WAVE ' + wave + ' クリア！ +' + bonus + (waveDamaged ? '' : '（ノーダメージ）'), false, 2);
      // 残っている市民は退場
      for (const a of actors) if (a.type === 'civ' && !a.dead) a.phase = 'leave';
      civiliansLeft = 0;
      state = 'inter'; interT = 2.0;
      updateHud();
      void acc;
    }
  }

  // ---- 描画 ----
  function drawScene() {
    // 空と壁
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#f2a65a'); g.addColorStop(0.35, '#c46a3c'); g.addColorStop(0.36, '#6b4a3a'); g.addColorStop(1, '#3b2a22');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 夕日
    ctx.fillStyle = 'rgba(255,230,160,.55)';
    ctx.beginPath(); ctx.arc(W * 0.5, H * 0.09, H * 0.05, 0, Math.PI * 2); ctx.fill();
    // 建物（奥）
    ctx.fillStyle = '#7a5242'; ctx.fillRect(0, H * 0.12, W, H * 0.24);
    ctx.fillStyle = '#5c3b30'; ctx.fillRect(0, H * 0.12, W, 6);
    // 地面
    ctx.fillStyle = '#8a6a4a'; ctx.fillRect(0, H * 0.36, W, H * 0.64);
    ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 1;
    for (let i = 1; i < 7; i++) { const y = H * 0.36 + i * i * H * 0.014; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  }

  // 出現ポイントの「奥側」（窓の中の暗がり）
  function drawSpotBack(sp) {
    if (sp.kind !== 'win') return;
    const u = sp.u;
    ctx.fillStyle = '#2a1a14';
    ctx.fillRect(sp.x - 34 * u, sp.y - 100 * u, 68 * u, 100 * u);
  }

  // 出現ポイントの「手前側」（敵の下半身を隠す）
  function drawSpotFront(sp) {
    const u = sp.u;
    if (sp.kind === 'win') {
      ctx.fillStyle = '#7a5242'; ctx.fillRect(sp.x - 46 * u, sp.y, 92 * u, H * 0.36 - sp.y + 2);
      ctx.fillStyle = '#a8826a'; ctx.fillRect(sp.x - 42 * u, sp.y - 4 * u, 84 * u, 10 * u);
      ctx.strokeStyle = '#4a2f25'; ctx.lineWidth = 4 * u;
      ctx.strokeRect(sp.x - 34 * u, sp.y - 100 * u, 68 * u, 100 * u);
    } else if (sp.kind === 'crate') {
      const w = 92 * u, h = 56 * u;
      ctx.fillStyle = '#b07a3e'; ctx.fillRect(sp.x - w / 2, sp.y - 6 * u, w, h);
      ctx.strokeStyle = '#6e4720'; ctx.lineWidth = 4 * u;
      ctx.strokeRect(sp.x - w / 2, sp.y - 6 * u, w, h);
      ctx.beginPath(); ctx.moveTo(sp.x - w / 2, sp.y - 6 * u); ctx.lineTo(sp.x + w / 2, sp.y - 6 * u + h);
      ctx.moveTo(sp.x + w / 2, sp.y - 6 * u); ctx.lineTo(sp.x - w / 2, sp.y - 6 * u + h); ctx.stroke();
    } else {
      const w = 64 * u, h = 72 * u;
      ctx.fillStyle = '#3f6e8c'; ctx.fillRect(sp.x - w / 2, sp.y - 6 * u, w, h);
      ctx.fillStyle = '#2d5068';
      ctx.fillRect(sp.x - w / 2, sp.y + 10 * u, w, 5 * u); ctx.fillRect(sp.x - w / 2, sp.y + 40 * u, w, 5 * u);
      ctx.fillStyle = '#5a8fb0'; ctx.fillRect(sp.x - w / 2, sp.y - 10 * u, w, 7 * u);
    }
  }

  function drawActor(a) {
    const b = bodyOf(a);
    const u = b.u;
    ctx.save();
    // 窓・物かげの下に隠れる部分をクリップ
    ctx.beginPath(); ctx.rect(b.x - 80 * u, 0, 160 * u, a.spot.y + 2 * u); ctx.clip();
    const flash = a.hitT > 0;
    let jacket = a.type === 'armor' ? '#4b4f5a' : a.type === 'civ' ? '#3fae5a' : '#a33a3a';
    if (flash) jacket = '#fff';
    const tilt = a.dead ? Math.min(a.downT * 3, 1) * 0.6 : 0;
    ctx.translate(b.x, b.y); ctx.rotate(tilt); ctx.translate(-b.x, -b.y);
    // 体
    ctx.fillStyle = jacket;
    roundRect(b.body.x, b.body.y, b.body.w, b.body.h, 9 * u); ctx.fill();
    if (a.type === 'armor' && !flash) {
      ctx.fillStyle = '#7d8696'; roundRect(b.body.x + 5 * u, b.body.y + 6 * u, b.body.w - 10 * u, 30 * u, 5 * u); ctx.fill();
    }
    if (a.type === 'civ') {
      ctx.fillStyle = '#fff'; ctx.font = `bold ${16 * u}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('♡', b.x, b.body.y + 22 * u);
      // 手を上げる
      ctx.strokeStyle = flash ? '#fff' : '#f2c9a0'; ctx.lineWidth = 7 * u; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(b.body.x + 2 * u, b.body.y + 8 * u); ctx.lineTo(b.body.x - 8 * u, b.body.y - 22 * u);
      ctx.moveTo(b.body.x + b.body.w - 2 * u, b.body.y + 8 * u); ctx.lineTo(b.body.x + b.body.w + 8 * u, b.body.y - 22 * u); ctx.stroke();
    } else {
      // 銃
      ctx.fillStyle = '#222';
      ctx.fillRect(b.x + 6 * u, b.y - 40 * u, 24 * u, 8 * u);
      ctx.fillRect(b.x + 8 * u, b.y - 34 * u, 7 * u, 10 * u);
    }
    // 頭
    ctx.fillStyle = flash ? '#fff' : '#f2c9a0';
    ctx.beginPath(); ctx.arc(b.head.x, b.head.y, b.head.r, 0, Math.PI * 2); ctx.fill();
    if (a.type !== 'civ') {
      ctx.fillStyle = a.type === 'armor' ? '#30343c' : '#2b1d1a';
      ctx.beginPath(); ctx.arc(b.head.x, b.head.y - 2 * u, b.head.r + 1, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(b.head.x - 10 * u, b.head.y - 2 * u, 20 * u, 5 * u); // サングラス
    } else {
      ctx.fillStyle = '#5a3a20';
      ctx.beginPath(); ctx.arc(b.head.x, b.head.y - 4 * u, b.head.r, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(b.head.x - 5 * u, b.head.y + 1 * u, 2 * u, 0, 7); ctx.arc(b.head.x + 5 * u, b.head.y + 1 * u, 2 * u, 0, 7); ctx.fill();
    }
    ctx.restore();

    // 体力ゲージ（装甲兵）
    if (!a.dead && a.maxHp > 2 && a.rise > 0.6) {
      const w = 40 * u;
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(b.x - w / 2, b.head.y - b.head.r - 10 * u, w, 4 * u + 1);
      ctx.fillStyle = '#ffcf5a'; ctx.fillRect(b.x - w / 2, b.head.y - b.head.r - 10 * u, w * a.hp / a.maxHp, 4 * u + 1);
    }
  }

  function drawAimRing(a) {
    const b = bodyOf(a);
    const u = b.u;
    // 狙いのリング
    if (!a.dead && a.phase === 'aim') {
      const r = (1 - a.aim) * 46 * u + 18 * u;
      ctx.strokeStyle = `rgba(255,${Math.floor(120 * (1 - a.aim))},60,${0.5 + a.aim * 0.5})`;
      ctx.lineWidth = 3 + a.aim * 3;
      ctx.beginPath(); ctx.arc(b.head.x, b.head.y + 20 * u, r, 0, Math.PI * 2); ctx.stroke();
      if (a.aim > 0.7) {
        ctx.fillStyle = '#ff4040'; ctx.font = `900 ${22 * u + 6}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText('!', b.head.x, b.head.y - b.head.r - 4);
      }
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function drawCover() {
    // 手前の土のう壁。隠れているときは高く、顔を出すと下がる
    const topHidden = H * 0.6, topPeek = H * 0.84;
    const top = topHidden + (topPeek - topHidden) * peekAnim;
    ctx.fillStyle = '#5e5a4c'; ctx.fillRect(0, top, W, H - top);
    const bw = Math.max(48, W / 7), bh = 26;
    for (let row = 0; top + row * bh < H; row++) {
      const off = row % 2 ? bw / 2 : 0;
      for (let x = -bw + off; x < W + bw; x += bw) {
        const y = top + row * bh;
        ctx.fillStyle = row === 0 ? '#c8b38a' : '#b29d76';
        roundRect(x + 2, y + 2, bw - 4, bh - 3, 10); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(x + 8, y + bh - 8, bw - 16, 3);
      }
    }
    if (peekAnim < 0.5 && (state === 'play' || state === 'inter')) {
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const msg = ammo < MAX_AMMO ? 'リロード中… ' + ammo + '/' + MAX_AMMO : '押して顔を出す';
      ctx.fillText(msg, W / 2, top + (H - top) * 0.45);
    }
  }

  function drawCrosshair() {
    if (peekAnim < 0.6) return;
    const x = cross.x, y = cross.y;
    const on = hitTest(x, y);
    const col = !on ? '#ffffff' : on.a.type === 'civ' ? '#7ee08a' : '#ff4a4a';
    ctx.strokeStyle = col; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 26, y); ctx.lineTo(x - 8, y); ctx.moveTo(x + 8, y); ctx.lineTo(x + 26, y);
    ctx.moveTo(x, y - 26); ctx.lineTo(x, y - 8); ctx.moveTo(x, y + 8); ctx.lineTo(x, y + 26);
    ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill();
    if (ammo <= 0) {
      ctx.fillStyle = '#ff8080'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText('弾切れ', x, y + 30);
    }
  }

  function draw() {
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * 10 * shake, (Math.random() - 0.5) * 10 * shake);
    drawScene();
    const order = spots.slice().sort((p, q) => p.y - q.y);
    for (const sp of order) {
      drawSpotBack(sp);
      for (const a of actors) if (a.spot === sp) drawActor(a);
      drawSpotFront(sp);
    }
    for (const e of effects) {
      if (e.kind === 'spark') {
        ctx.fillStyle = `rgba(255,240,180,${1 - e.t * 4})`;
        ctx.beginPath(); ctx.arc(e.x, e.y, 6 + e.t * 40, 0, 7); ctx.fill();
      } else {
        ctx.fillStyle = `rgba(255,220,90,${1 - e.t * 4})`;
        ctx.beginPath(); ctx.arc(e.x + 18 * e.u, e.y, (14 + e.t * 60) * e.u, 0, 7); ctx.fill();
      }
    }
    // 隠れているときは少し暗く
    if (peekAnim < 1 && (state === 'play' || state === 'inter')) {
      ctx.fillStyle = `rgba(20,12,8,${0.25 * (1 - peekAnim)})`; ctx.fillRect(0, 0, W, H);
    }
    drawCover();
    for (const a of actors) drawAimRing(a);
    drawCrosshair();
    for (const t of texts) {
      ctx.globalAlpha = Math.max(0, 1 - t.t / 0.9);
      ctx.fillStyle = t.c; ctx.font = '900 18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)';
      ctx.strokeText(t.s, t.x, t.y - t.t * 30); ctx.fillText(t.s, t.x, t.y - t.t * 30);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (redFlash > 0) {
      const gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.7);
      gr.addColorStop(0, 'rgba(255,0,0,0)'); gr.addColorStop(1, `rgba(255,0,0,${redFlash})`);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    }
  }

  // ---- HUD ----
  function updateHud() {
    ui.wave.textContent = wave;
    ui.score.textContent = score;
    ui.hp.textContent = '♥'.repeat(Math.max(0, hp)) + '♡'.repeat(Math.max(0, MAX_HP - hp));
    ui.remain.textContent = Math.max(0, toSpawn + aliveEnemies());
    if (score > best) {
      best = score; ui.best.textContent = best;
      try { localStorage.setItem(KEY, String(best)); } catch (e) { /* noop */ }
    }
    updateAmmo();
  }
  let lastAmmo = -1;
  function updateAmmo() {
    if (lastAmmo === ammo) return;
    lastAmmo = ammo;
    let h = '';
    for (let i = 0; i < MAX_AMMO; i++) h += i < ammo ? '<i></i>' : '<i class="e"></i>';
    ui.ammo.innerHTML = h;
  }

  // ---- ゲーム進行 ----
  function startGame() {
    audio();
    score = 0; hp = MAX_HP; wave = 1; ammo = MAX_AMMO;
    actors = []; effects = []; texts = [];
    for (const s of spots) s.busy = null;
    invuln = 0; shake = 0; redFlash = 0; peekAnim = 0;
    holdPointer = false; holdKey = false;
    ui.overlay.classList.add('hide');
    state = 'play';
    startWave();
  }

  function gameOver() {
    state = 'over';
    peeking = false;
    updateHud();
    setTimeout(() => {
      ui.title.innerHTML = 'ゲームオーバー';
      ui.text.innerHTML = `WAVE <b class="hl">${wave}</b> で倒れた…<br>スコア <b class="hl">${score}</b><br>ベスト <b class="hl">${best}</b>`;
      ui.start.textContent = 'もう一度';
      ui.overlay.classList.remove('hide');
    }, 700);
  }

  // ---- 入力 ----
  function setCrossFromEvent(e) {
    const r = cv.getBoundingClientRect();
    const offset = e.pointerType === 'touch' ? 70 : 0; // 指で隠れないよう少し上
    cross.x = Math.max(4, Math.min(W - 4, e.clientX - r.left));
    cross.y = Math.max(4, Math.min(H - 4, e.clientY - r.top - offset));
  }
  let activePointer = null;
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state !== 'play' && state !== 'inter') return;
    audio();
    activePointer = e.pointerId;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    setCrossFromEvent(e);
    holdPointer = true;
  });
  cv.addEventListener('pointermove', (e) => {
    if (activePointer === null && e.pointerType !== 'mouse') return;
    if (activePointer !== null && e.pointerId !== activePointer) return;
    setCrossFromEvent(e);
  });
  const release = (e) => {
    if (activePointer !== null && e.pointerId !== activePointer) return;
    activePointer = null; holdPointer = false;
  };
  cv.addEventListener('pointerup', release);
  cv.addEventListener('pointercancel', release);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());

  const keys = {};
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if ((e.code === 'Enter' || e.code === 'Space') && state !== 'play' && state !== 'inter' && !ui.overlay.classList.contains('hide')) {
      startGame(); return;
    }
    keys[e.code] = true;
    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') holdKey = true;
  });
  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') holdKey = keys.Space || keys.ShiftLeft || keys.ShiftRight || false;
  });
  window.addEventListener('blur', () => { holdKey = false; holdPointer = false; for (const k in keys) keys[k] = false; });

  ui.start.addEventListener('click', startGame);
  window.addEventListener('resize', resize);

  function loop(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    const sp = 420 * dt;
    if (keys.ArrowLeft) cross.x = Math.max(4, cross.x - sp);
    if (keys.ArrowRight) cross.x = Math.min(W - 4, cross.x + sp);
    if (keys.ArrowUp) cross.y = Math.max(4, cross.y - sp);
    if (keys.ArrowDown) cross.y = Math.min(H - 4, cross.y + sp);
    update(dt);
    draw();
    if (state === 'play' || state === 'inter') {
      const r = Math.max(0, toSpawn + aliveEnemies());
      if (ui.remain.textContent !== String(r)) ui.remain.textContent = r;
    }
    requestAnimationFrame(loop);
  }

  resize();
  updateHud();
  requestAnimationFrame(loop);
})();

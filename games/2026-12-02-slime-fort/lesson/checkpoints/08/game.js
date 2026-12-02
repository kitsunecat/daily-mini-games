(() => {
  'use strict';
  const COLS = 8, ROWS = 11, START_LIFE = 20, START_COIN = 120;
  const BEST_KEY = 'slime-fort-best';
  // 道のウェイポイント（マス座標、画面外から入って画面外へ出る）
  const WAY = [[-1, 1], [6, 1], [6, 4], [1, 4], [1, 7], [6, 7], [6, 9], [3, 9], [3, 11]];
  const TOWERS = [
    { name: '矢の塔', cost: 50, range: 2.3, rate: 0.45, dmg: 3, speed: 10, color: '#d9a35c', dark: '#8a5a24' },
    { name: '大砲', cost: 80, range: 2.0, rate: 1.25, dmg: 7, speed: 6, splash: 0.95, color: '#7d8390', dark: '#3a3e48' },
    { name: '氷の塔', cost: 60, range: 1.9, rate: 0.9, dmg: 1, speed: 8, slow: 0.5, slowT: 1.6, color: '#8fe0ff', dark: '#3b8fc0' },
  ];
  const MAX_LV = 3;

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

  function loadBest() { try { return +localStorage.getItem(BEST_KEY) || 0; } catch (e) { return 0; } }
  function saveBest(v) { try { localStorage.setItem(BEST_KEY, String(v)); } catch (e) { /* ignore */ } }
  let best = loadBest();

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
  let selType = 0;
  let selTower = null;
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

  // ---- 塔 ----
  function towerStats(t) {
    const b = TOWERS[t.type], lv = t.lv;
    return {
      range: b.range + 0.3 * (lv - 1),
      rate: b.rate * Math.pow(0.85, lv - 1),
      dmg: b.dmg * Math.pow(1.7, lv - 1),
      splash: b.splash ? b.splash + 0.15 * (lv - 1) : 0,
      slow: b.slow ? Math.max(0.3, b.slow - 0.08 * (lv - 1)) : 0,
      slowT: b.slowT || 0, speed: b.speed,
    };
  }
  const upCost = (t) => Math.round(TOWERS[t.type].cost * 0.8 * t.lv);
  const sellVal = (t) => Math.floor(t.spent * 0.7);
  const towerAt = (cx, cy) => S.towers.find((t) => t.cx === cx && t.cy === cy);

  function tapCell(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) { selectTower(null); return; }
    const t = towerAt(cx, cy);
    if (t) { selectTower(t === selTower ? null : t); return; }
    if (selTower) { selectTower(null); return; }
    if (pathCells.has(cx + ',' + cy)) { toast('道には建てられない', 700); return; }
    const b = TOWERS[selType];
    if (S.coin < b.cost) { toast('コインが足りない', 700); beep(160, 0.1, 'sawtooth', 0.04); return; }
    S.coin -= b.cost;
    S.towers.push({ type: selType, cx, cy, lv: 1, cd: 0, spent: b.cost, ang: -Math.PI / 2 });
    puff(cx + 0.5, cy + 0.5, '#fff', 10);
    beep(660, 0.08, 'triangle', 0.06);
    updateUI();
  }
  function selectTower(t) {
    selTower = t;
    ui.shop.classList.toggle('hide', !!t);
    ui.info.classList.toggle('hide', !t);
    updateUI();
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
    // 塔
    for (const t of S.towers) {
      const st = towerStats(t);
      t.cd -= dt;
      const tx = t.cx + 0.5, ty = t.cy + 0.5;
      let target = null;
      for (const e of S.enemies) {
        if (e.dead) continue;
        const [ex, ey] = posAt(e.d);
        if ((ex - tx) ** 2 + (ey - ty) ** 2 <= st.range * st.range && (!target || e.d > target.d)) target = e;
      }
      if (target) {
        const [ex, ey] = posAt(target.d);
        t.ang = Math.atan2(ey - ty, ex - tx);
        if (t.cd <= 0) {
          t.cd = st.rate;
          S.shots.push({ x: tx, y: ty, tgt: target, tower: t.type, st, lx: ex, ly: ey });
          beep(t.type === 1 ? 180 : t.type === 2 ? 900 : 760, 0.04, t.type === 1 ? 'square' : 'triangle', 0.025);
        }
      }
    }
    // 弾
    for (const s of S.shots) {
      if (s.tgt && !s.tgt.dead) [s.lx, s.ly] = posAt(s.tgt.d);
      const dx = s.lx - s.x, dy = s.ly - s.y, dist = Math.hypot(dx, dy);
      const step = s.st.speed * dt;
      if (dist <= step) {
        s.done = true;
        hit(s);
      } else { s.x += dx / dist * step; s.y += dy / dist * step; }
    }
    S.shots = S.shots.filter((s) => !s.done);
    S.enemies = S.enemies.filter((e) => !e.dead);
    // エフェクト
    for (const f of S.fx) { f.t -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 4 * dt; }
    S.fx = S.fx.filter((f) => f.t > 0);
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
    if (S.life <= 0) gameOver();
    updateUI();
  }

  function hit(s) {
    const st = s.st;
    const dmgTo = (e, d) => {
      if (e.dead) return;
      e.hp -= d;
      if (st.slow) { e.slowF = Math.min(e.slowF, st.slow); e.slowT = st.slowT; }
      if (e.hp <= 0) {
        e.dead = true;
        S.coin += e.rew; S.score += e.rew * 10;
        const [x, y] = posAt(e.d);
        puff(x, y, e.col, e.type === 'boss' ? 24 : 8);
        beep(e.type === 'boss' ? 220 : 440 + Math.random() * 120, 0.06, 'sine', 0.05);
      }
    };
    if (st.splash) {
      puff(s.lx, s.ly, '#ffb060', 6);
      S.fx.push({ ring: true, x: s.lx, y: s.ly, vx: 0, vy: 0, t: 0.25, r: st.splash });
      for (const e of S.enemies) {
        const [x, y] = posAt(e.d);
        if ((x - s.lx) ** 2 + (y - s.ly) ** 2 <= st.splash * st.splash) dmgTo(e, st.dmg);
      }
    } else if (s.tgt && !s.tgt.dead) {
      dmgTo(s.tgt, st.dmg);
    }
  }

  function puff(x, y, col, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 0.8 + Math.random() * 1.8;
      S.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.8, t: 0.35 + Math.random() * 0.3, col });
    }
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

    // 選択中の塔の射程
    if (selTower) {
      const st = towerStats(selTower);
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc((selTower.cx + 0.5) * c, (selTower.cy + 0.5) * c, st.range * c, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // ホバー
    if (hover && running && !selTower && !towerAt(hover[0], hover[1]) && hover[0] >= 0 && hover[1] >= 0 && hover[0] < COLS && hover[1] < ROWS && !pathCells.has(hover[0] + ',' + hover[1])) {
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc((hover[0] + 0.5) * c, (hover[1] + 0.5) * c, TOWERS[selType].range * c, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(hover[0] * c, hover[1] * c, c, c);
    }
    // 塔
    for (const t of S.towers) {
      const b = TOWERS[t.type], x = (t.cx + 0.5) * c, y = (t.cy + 0.5) * c;
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + c * 0.3, c * 0.38, c * 0.12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = b.dark; ctx.beginPath(); ctx.arc(x, y, c * 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(x, y, c * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(x, y); ctx.rotate(t.ang);
      ctx.fillStyle = b.dark;
      if (t.type === 1) ctx.fillRect(0, -c * 0.1, c * 0.42, c * 0.2);
      else if (t.type === 0) { ctx.beginPath(); ctx.moveTo(c * 0.42, 0); ctx.lineTo(c * 0.1, -c * 0.12); ctx.lineTo(c * 0.1, c * 0.12); ctx.fill(); }
      else { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * c * 0.26, Math.sin(a) * c * 0.26); } ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.restore();
      // レベルの星
      ctx.fillStyle = '#fff2a8'; ctx.font = `bold ${c * 0.22}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('★'.repeat(t.lv), x, y - c * 0.42);
      if (t === selTower) { ctx.strokeStyle = '#fff2a8'; ctx.lineWidth = 2; ctx.strokeRect(t.cx * c + 1, t.cy * c + 1, c - 2, c - 2); }
    }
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
    // 弾
    for (const s of S.shots) {
      ctx.fillStyle = s.tower === 1 ? '#2a2a2a' : s.tower === 2 ? '#bff0ff' : '#ffe9b0';
      ctx.beginPath(); ctx.arc(s.x * c, s.y * c, c * (s.tower === 1 ? 0.11 : 0.07), 0, Math.PI * 2); ctx.fill();
    }
    // エフェクト
    for (const f of S.fx) {
      if (f.ring) {
        ctx.strokeStyle = `rgba(255,170,80,${f.t * 3})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(f.x * c, f.y * c, f.r * c * (1.2 - f.t * 2), 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.globalAlpha = Math.min(1, f.t * 3); ctx.fillStyle = f.col;
        ctx.beginPath(); ctx.arc(f.x * c, f.y * c, c * 0.07, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
    if (flash > 0) { ctx.fillStyle = `rgba(255,40,40,${flash})`; ctx.fillRect(0, 0, W, H); }
  }

  // ---- UI ----
  function updateUI() {
    ui.wave.textContent = S.wave; ui.coin.textContent = S.coin; ui.life.textContent = S.life; ui.score.textContent = S.score;
    ui.tw.forEach((b, i) => { b.classList.toggle('sel', i === selType); b.classList.toggle('poor', S.coin < TOWERS[i].cost); });
    ui.go.disabled = !running || S.inWave;
    ui.go.innerHTML = S.inWave ? 'ウェーブ<br>進行中' : (S.wave > 0 && S.autoT > 0 ? `次のウェーブ<br>${Math.ceil(S.autoT)}秒` : 'ウェーブ<br>開始');
    if (selTower) {
      const t = selTower, st = towerStats(t);
      const txt = `<b>${TOWERS[t.type].name} Lv${t.lv}</b><span>攻撃 ${st.dmg.toFixed(1)} / 射程 ${st.range.toFixed(1)}</span>`;
      if (ui.infoText.innerHTML !== txt) ui.infoText.innerHTML = txt;
      const max = t.lv >= MAX_LV;
      ui.up.disabled = max || S.coin < upCost(t);
      ui.up.textContent = max ? '最大' : `強化 ${upCost(t)}`;
      ui.sell.textContent = `売却 +${sellVal(t)}`;
    }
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
  let hover = null;
  function toCell(ev) {
    const r = cv.getBoundingClientRect();
    return [Math.floor((ev.clientX - r.left - ox) / cell), Math.floor((ev.clientY - r.top - oy) / cell)];
  }
  cv.addEventListener('pointerdown', (ev) => { if (!running) return; ev.preventDefault(); const [x, y] = toCell(ev); tapCell(x, y); });
  cv.addEventListener('pointermove', (ev) => { hover = ev.pointerType === 'mouse' ? toCell(ev) : null; });
  cv.addEventListener('pointerleave', () => { hover = null; });
  ui.tw.forEach((b, i) => b.addEventListener('click', () => { selType = i; updateUI(); }));
  ui.go.addEventListener('click', startWave);
  ui.up.addEventListener('click', () => {
    const t = selTower; if (!t || t.lv >= MAX_LV) return;
    const cost = upCost(t); if (S.coin < cost) return;
    S.coin -= cost; t.spent += cost; t.lv++;
    puff(t.cx + 0.5, t.cy + 0.5, '#fff2a8', 14); beep(990, 0.12, 'triangle', 0.06); updateUI();
  });
  ui.sell.addEventListener('click', () => {
    const t = selTower; if (!t) return;
    S.coin += sellVal(t); S.towers = S.towers.filter((x) => x !== t);
    puff(t.cx + 0.5, t.cy + 0.5, '#c9a66b', 10); selectTower(null);
  });
  ui.close.addEventListener('click', () => selectTower(null));
  ui.start.addEventListener('click', start);
  window.addEventListener('keydown', (ev) => {
    if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); running ? startWave() : start(); }
    else if (['1', '2', '3'].includes(ev.key)) { selType = +ev.key - 1; selectTower(null); }
    else if (ev.key === 'Escape') selectTower(null);
  });

  function start() {
    try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; }
    S = newState(); selType = 0; selectTower(null);
    running = true; ui.overlay.classList.add('hide');
    toast('塔を建てて「ウェーブ開始」！', 1800);
    updateUI();
  }
  function gameOver() {
    running = false;
    if (S.score > best) { best = S.score; saveBest(best); }
    selectTower(null);
    ui.ovTitle.textContent = 'とりで陥落…';
    ui.ovText.innerHTML = `WAVE <b class="hl">${S.wave}</b> まで守りきった！<br>スコア <b class="hl">${S.score}</b>`;
    ui.ovBest.textContent = 'ハイスコア ' + best;
    ui.start.textContent = 'もう一度';
    ui.overlay.classList.remove('hide');
    beep(140, 0.5, 'sawtooth', 0.07);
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
  ui.ovBest.textContent = best ? 'ハイスコア ' + best : '';
  resize(); updateUI();
  requestAnimationFrame(loop);
})();

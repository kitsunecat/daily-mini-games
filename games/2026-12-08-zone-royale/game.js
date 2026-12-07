(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const elAlive = $('alive'), elKills = $('kills'), elScore = $('score'), elBest = $('best');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), btn = $('start'), msgEl = $('msg');

  const WORLD = 1600, N = 20, VIEW_W = 470, GRACE = 5;
  const WEAPON = [ // 間隔, ダメージ, 射程, 弾速
    { iv: 0.5, dmg: 12, range: 250, spd: 560, name: 'ピストル' },
    { iv: 0.34, dmg: 13, range: 270, spd: 600, name: 'サブマシンガン' },
    { iv: 0.24, dmg: 15, range: 290, spd: 640, name: 'アサルトライフル' },
    { iv: 0.17, dmg: 17, range: 310, spd: 680, name: 'ゴールドライフル' }
  ];
  const ZONES = [ // 半径, 待ち, 縮小時間, 外ダメージ/秒
    { r: 1150, wait: 14, shrink: 14, dps: 3 },
    { r: 620, wait: 14, shrink: 14, dps: 5 },
    { r: 380, wait: 12, shrink: 12, dps: 8 },
    { r: 220, wait: 10, shrink: 10, dps: 12 },
    { r: 110, wait: 8, shrink: 10, dps: 16 },
    { r: 30, wait: 8, shrink: 10, dps: 22 },
    { r: 0, wait: 999, shrink: 1, dps: 30 }
  ];
  const NAMES = ['ハヤテ','コマチ','ゲンタ','ミオ','ソラ','リク','ナギ','ツバキ','カイ','ヒナ','ジン','ユズ','タクミ','アオイ','レン','サクラ','ケイ','モモ','トウマ','ルナ','イブキ','シオン'];

  let best = 0;
  try { best = parseInt(localStorage.getItem('zone-royale-best') || '0', 10) || 0; } catch (e) { best = 0; }
  elBest.textContent = best;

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

  // 自分（黄色）と見分けやすい色だけを使う
  function botHue(i) { let h = (i * 47 + 90) % 360; if (h > 20 && h < 80) h += 70; return h; }

  function newGame() {
    rocks = []; crates = []; loot = []; bullets = []; fx = [];
    for (let i = 0; i < 46; i++) { const p = { x: rnd(40, WORLD - 40), y: rnd(40, WORLD - 40), r: rnd(18, 42), tree: Math.random() < 0.55 }; rocks.push(p); }
    for (let i = 0; i < 40; i++) { const p = freeSpot(16); crates.push({ x: p.x, y: p.y, r: 15, hp: 30 }); }
    fighters = [];
    const names = NAMES.slice().sort(() => Math.random() - 0.5);
    for (let i = 0; i < N; i++) {
      // 降下地点：ほかの人と離れた場所をえらぶ
      let x = WORLD / 2, y = WORLD / 2;
      for (let t = 0; t < 300; t++) {
        x = rnd(120, WORLD - 120); y = rnd(120, WORLD - 120);
        const need = t < 150 ? 320 : 220;
        if (fighters.every(o => Math.hypot(o.x - x, o.y - y) > need)) break;
      }
      rocks = rocks.filter(o => Math.hypot(o.x - x, o.y - y) > o.r + 30);
      fighters.push({ x, y, r: 13, hp: 100, armor: 0, lvl: 0, cool: rnd(0.5, 1.5), kills: 0, alive: true, isPlayer: i === 0,
        name: i === 0 ? 'あなた' : names[i % names.length], hue: i === 0 ? 45 : botHue(i), face: 0, goal: null, think: 0, strafe: Math.random() < .5 ? 1 : -1, hitFlash: 0 });
    }
    player = fighters[0];
    zone = { cx: WORLD / 2, cy: WORLD / 2, r: ZONES[0].r, fromX: WORLD / 2, fromY: WORLD / 2, fromR: ZONES[0].r, toX: WORLD / 2, toY: WORLD / 2, toR: ZONES[0].r, phase: 0, t: 0, shrinking: false };
    planZone();
    time = 0; rank = 0; endTimer = 0;
    joy.active = false;
    updateHud();
  }

  function planZone() {
    const next = ZONES[Math.min(zone.phase + 1, ZONES.length - 1)];
    const maxOff = Math.max(0, zone.r - next.r) * 0.8;
    const a = rnd(0, Math.PI * 2), d = rnd(0, maxOff);
    zone.fromX = zone.cx; zone.fromY = zone.cy; zone.fromR = zone.r;
    zone.toX = clamp(zone.cx + Math.cos(a) * d, 100, WORLD - 100);
    zone.toY = clamp(zone.cy + Math.sin(a) * d, 100, WORLD - 100);
    zone.toR = next.r; zone.t = 0; zone.shrinking = false;
  }

  function updateZone(dt) {
    const cfg = ZONES[zone.phase];
    zone.t += dt;
    if (!zone.shrinking) {
      if (zone.t >= cfg.wait && zone.phase < ZONES.length - 1) { zone.shrinking = true; zone.t = 0; showMsg('安全地帯が縮小中！'); }
    } else {
      const k = Math.min(1, zone.t / cfg.shrink);
      zone.cx = zone.fromX + (zone.toX - zone.fromX) * k;
      zone.cy = zone.fromY + (zone.toY - zone.fromY) * k;
      zone.r = zone.fromR + (zone.toR - zone.fromR) * k;
      if (k >= 1) { zone.phase = Math.min(zone.phase + 1, ZONES.length - 1); planZone(); }
    }
  }

  function showMsg(t) { msgEl.textContent = t; msgEl.classList.add('show'); msgTimer = 2.2; }

  // 視線（岩・木が弾をさえぎる）
  function blocked(ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
    for (const o of rocks) {
      let t = ((o.x - ax) * dx + (o.y - ay) * dy) / L2; t = clamp(t, 0, 1);
      if (Math.hypot(ax + dx * t - o.x, ay + dy * t - o.y) < o.r) return true;
    }
    return false;
  }

  function collide(f) {
    for (const o of rocks.concat(crates)) {
      const dx = f.x - o.x, dy = f.y - o.y, d = Math.hypot(dx, dy), m = o.r + f.r;
      if (d < m && d > 0.01) { f.x = o.x + dx / d * m; f.y = o.y + dy / d * m; }
    }
    f.x = clamp(f.x, f.r, WORLD - f.r); f.y = clamp(f.y, f.r, WORLD - f.r);
  }

  function shoot(f, tx, ty, spread) {
    const w = WEAPON[f.lvl];
    const a = Math.atan2(ty - f.y, tx - f.x) + rnd(-spread, spread);
    f.face = a;
    bullets.push({ x: f.x + Math.cos(a) * 16, y: f.y + Math.sin(a) * 16, vx: Math.cos(a) * w.spd, vy: Math.sin(a) * w.spd, dmg: w.dmg, owner: f, life: w.range / w.spd + 0.05, gold: f.lvl === 3 });
    if (f.isPlayer || dist(f, player) < 300) sfx(f.isPlayer ? 520 : 380, 0.04, f.isPlayer ? 0.05 : 0.025, 'square');
  }

  function damage(f, amt, by) {
    if (!f.alive || (state === 'dying' && f.isPlayer)) return;
    if (f.armor > 0) { const a = Math.min(f.armor, amt * 0.6); f.armor -= a; amt -= a; }
    f.hp -= amt; f.hitFlash = 0.12;
    if (f.isPlayer) sfx(140, 0.08, 0.06, 'sawtooth');
    if (f.hp <= 0) {
      f.alive = false;
      const aliveN = fighters.filter(x => x.alive).length;
      for (let i = 0; i < 14; i++) fx.push({ x: f.x, y: f.y, vx: rnd(-120, 120), vy: rnd(-120, 120), life: 0.6, c: `hsl(${f.hue},80%,60%)` });
      // 倒れた位置に回復を落とす
      loot.push({ x: f.x, y: f.y, type: 'med' });
      if (f.lvl > 0) loot.push({ x: f.x + 18, y: f.y, type: 'gun' });
      if (by && by !== 'zone') {
        by.kills++;
        if (by.isPlayer) { showMsg(`${f.name} をたおした！`); sfx(880, 0.12, 0.06, 'triangle'); }
      }
      if (f.isPlayer) { rank = aliveN + 1; endTimer = 1.2; state = 'dying'; sfx(110, 0.5, 0.08, 'sawtooth'); }
      else if (aliveN === 1 && player.alive) { rank = 1; endTimer = 1.2; state = 'dying'; showMsg('ビクトリー！ 最後の1人！'); sfx(660, 0.3, 0.08, 'triangle'); setTimeout(() => sfx(990, 0.4, 0.08, 'triangle'), 150); }
      else if (player.alive && !f.isPlayer) { /* 生存数のみ更新 */ }
      updateHud();
    }
  }

  function pickLoot(f) {
    for (let i = loot.length - 1; i >= 0; i--) {
      const l = loot[i];
      if (Math.hypot(l.x - f.x, l.y - f.y) > f.r + 12) continue;
      if (l.type === 'med') { if (f.hp >= 100) continue; f.hp = Math.min(100, f.hp + 40); if (f.isPlayer) showMsg('回復 +40'); }
      else if (l.type === 'gun') { if (f.lvl >= 3) continue; f.lvl++; if (f.isPlayer) showMsg(`武器強化：${WEAPON[f.lvl].name}`); }
      else if (l.type === 'armor') { if (f.armor >= 100) continue; f.armor = Math.min(100, f.armor + 50); if (f.isPlayer) showMsg('アーマー +50'); }
      if (f.isPlayer) sfx(760, 0.1, 0.05, 'triangle');
      loot.splice(i, 1);
    }
  }

  function nearestEnemy(f, range) {
    if (time < GRACE) return null;
    let bestE = null, bd = range;
    for (const o of fighters) {
      if (o === f || !o.alive) continue;
      const d = dist(f, o);
      if (d < bd && !blocked(f.x, f.y, o.x, o.y)) { bd = d; bestE = o; }
    }
    return bestE;
  }

  function insideZone(p, margin) { return Math.hypot(p.x - zone.cx, p.y - zone.cy) < zone.r - (margin || 0); }

  function botThink(f) {
    // 目的地を決める
    const safeR = zone.shrinking ? zone.toR : zone.r;
    const sx = zone.shrinking ? zone.toX : zone.cx, sy = zone.shrinking ? zone.toY : zone.cy;
    if (Math.hypot(f.x - sx, f.y - sy) > safeR * 0.85 && safeR < 1000) {
      const a = rnd(0, Math.PI * 2), d = rnd(0, safeR * 0.6);
      f.goal = { x: sx + Math.cos(a) * d, y: sy + Math.sin(a) * d }; return;
    }
    let tgt = null, bd = 420;
    for (const l of loot) { const d = dist(f, l); if (d < bd && (l.type !== 'med' || f.hp < 90) && (l.type !== 'gun' || f.lvl < 3)) { bd = d; tgt = l; } }
    if (!tgt) for (const c of crates) { const d = dist(f, c); if (d < bd) { bd = d; tgt = { x: c.x, y: c.y, crate: c }; } }
    if (tgt) { f.goal = { x: tgt.x, y: tgt.y, crate: tgt.crate }; return; }
    const a = rnd(0, Math.PI * 2), d = rnd(0, Math.min(safeR, 700) * 0.7);
    f.goal = { x: sx + Math.cos(a) * d, y: sy + Math.sin(a) * d };
  }

  function updateFighter(f, dt) {
    const w = WEAPON[f.lvl];
    f.cool -= dt; f.hitFlash = Math.max(0, f.hitFlash - dt);
    let mx = 0, my = 0;
    const speed = f.isPlayer ? 150 : 120;
    const enemy = nearestEnemy(f, f.isPlayer ? w.range : w.range * 0.95);
    if (f.isPlayer) {
      if (joy.active && joy.mag > 0.15) { mx = joy.dx; my = joy.dy; }
      let kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (kx || ky) { const m = Math.hypot(kx, ky); mx = kx / m; my = ky / m; }
      if (mx || my) f.face = Math.atan2(my, mx);
      if (f.cool <= 0) {
        if (enemy) { shoot(f, enemy.x, enemy.y, 0.05); f.cool = w.iv; }
        else {
          const c = crates.find(c => dist(f, c) < 110);
          if (c) { shoot(f, c.x, c.y, 0.02); f.cool = w.iv; }
        }
      }
    } else {
      f.think -= dt;
      if (f.think <= 0 || !f.goal) { botThink(f); f.think = rnd(1.2, 2.5); }
      if (enemy) {
        const d = dist(f, enemy), a = Math.atan2(enemy.y - f.y, enemy.x - f.x);
        const want = f.hp < 35 ? 1 : d > 170 ? 1 : d < 120 ? -1 : 0;
        // 体力が少ないと逃げる
        const flee = f.hp < 30 && enemy.hp > f.hp;
        const fa = flee ? a + Math.PI : a;
        mx = Math.cos(fa) * (flee ? 1 : want) + Math.cos(a + Math.PI / 2) * f.strafe * 0.7;
        my = Math.sin(fa) * (flee ? 1 : want) + Math.sin(a + Math.PI / 2) * f.strafe * 0.7;
        if (Math.random() < dt * 0.6) f.strafe *= -1;
        if (f.cool <= 0 && !flee) {
          // 見つけてすぐは撃たない・ばらつきあり
          shoot(f, enemy.x, enemy.y, enemy.isPlayer ? 0.24 : 0.15);
          f.cool = w.iv * (enemy.isPlayer ? 2.1 : 1.3) + rnd(0, 0.25);
        }
        if (!insideZone(f, 20)) { mx = zone.cx - f.x; my = zone.cy - f.y; }
      } else if (f.goal) {
        const dx = f.goal.x - f.x, dy = f.goal.y - f.y, d = Math.hypot(dx, dy);
        if (f.goal.crate && crates.includes(f.goal.crate) && d < 100) {
          if (f.cool <= 0) { shoot(f, f.goal.crate.x, f.goal.crate.y, 0.05); f.cool = w.iv * 1.3; }
        } else if (d > 8) { mx = dx / d; my = dy / d; }
        else f.goal = null;
        if (f.goal && f.goal.crate && !crates.includes(f.goal.crate)) f.think = 0;
      }
      const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
      if (mx || my) { if (!enemy) f.face = Math.atan2(my, mx); }
    }
    f.x += mx * speed * dt; f.y += my * speed * dt;
    collide(f);
    pickLoot(f);
    if (!insideZone(f, 0)) damage(f, ZONES[Math.min(zone.phase, ZONES.length - 1)].dps * dt, 'zone');
  }

  function update(dt) {
    time += dt;
    updateZone(dt);
    for (const f of fighters) if (f.alive) updateFighter(f, dt);
    // 互いに重ならない
    for (let i = 0; i < fighters.length; i++) for (let j = i + 1; j < fighters.length; j++) {
      const a = fighters[i], b = fighters[j]; if (!a.alive || !b.alive) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = a.r + b.r;
      if (d < m && d > 0.01) { const p = (m - d) / 2; a.x -= dx / d * p; a.y -= dy / d * p; b.x += dx / d * p; b.y += dy / d * p; }
    }
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      let hit = b.life <= 0;
      if (!hit) for (const o of rocks) if (Math.hypot(b.x - o.x, b.y - o.y) < o.r) { hit = true; break; }
      if (!hit) for (let c = crates.length - 1; c >= 0; c--) {
        const cr = crates[c];
        if (Math.hypot(b.x - cr.x, b.y - cr.y) < cr.r + 2) {
          hit = true; cr.hp -= b.dmg;
          if (cr.hp <= 0) {
            crates.splice(c, 1);
            const r = Math.random();
            loot.push({ x: cr.x, y: cr.y, type: r < 0.4 ? 'gun' : r < 0.72 ? 'med' : 'armor' });
            for (let k = 0; k < 8; k++) fx.push({ x: cr.x, y: cr.y, vx: rnd(-90, 90), vy: rnd(-90, 90), life: 0.4, c: '#c58a43' });
            if (b.owner.isPlayer) sfx(300, 0.08, 0.05, 'triangle');
          }
          break;
        }
      }
      if (!hit) for (const f of fighters) {
        if (!f.alive || f === b.owner) continue;
        if (Math.hypot(b.x - f.x, b.y - f.y) < f.r + 2) { hit = true; damage(f, b.dmg, b.owner); break; }
      }
      if (hit) { fx.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.12, c: '#fff6c0', spark: true }); bullets.splice(i, 1); }
    }
    for (let i = fx.length - 1; i >= 0; i--) { const p = fx[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; if (p.life <= 0) fx.splice(i, 1); }
    if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) msgEl.classList.remove('show'); }
    updateHud();
  }

  function calcScore() {
    const r = rank || fighters.filter(f => f.alive).length;
    return player.kills * 100 + (N + 1 - r) * 30 + (rank === 1 ? 1000 : 0);
  }

  let hudCache = '';
  function updateHud() {
    const a = fighters.filter(f => f.alive).length, s = calcScore();
    const key = a + '|' + player.kills + '|' + s;
    if (key === hudCache) return; hudCache = key;
    elAlive.textContent = a; elKills.textContent = player.kills; elScore.textContent = s;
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
    // 次の安全地帯
    ctx.setLineDash([12, 10]); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(zone.toX, zone.toY, Math.max(zone.toR, 1), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    // ゾーン外（赤い霧）
    ctx.save();
    ctx.beginPath(); ctx.rect(-2000, -2000, WORLD + 4000, WORLD + 4000);
    ctx.arc(zone.cx, zone.cy, Math.max(zone.r, 0.5), 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(200,40,90,.32)'; ctx.fill('evenodd');
    ctx.restore();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(zone.cx, zone.cy, Math.max(zone.r, 0.5), 0, Math.PI * 2); ctx.stroke();
    // アイテム
    for (const l of loot) drawLoot(l);
    // 箱
    for (const c of crates) {
      ctx.fillStyle = '#b0742f'; ctx.fillRect(c.x - c.r, c.y - c.r, c.r * 2, c.r * 2);
      ctx.strokeStyle = '#6e4519'; ctx.lineWidth = 3; ctx.strokeRect(c.x - c.r, c.y - c.r, c.r * 2, c.r * 2);
      ctx.beginPath(); ctx.moveTo(c.x - c.r, c.y - c.r); ctx.lineTo(c.x + c.r, c.y + c.r); ctx.moveTo(c.x + c.r, c.y - c.r); ctx.lineTo(c.x - c.r, c.y + c.r); ctx.stroke();
    }
    // 弾
    for (const b of bullets) {
      ctx.strokeStyle = b.gold ? '#ffd34d' : '#fff4b0'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.025, b.y - b.vy * 0.025); ctx.stroke();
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
    for (const p of fx) {
      ctx.globalAlpha = clamp(p.life * 3, 0, 1); ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.spark ? 5 : 3.5, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // ゾーン外の警告
    if (player.alive && !insideZone(player, 0)) {
      ctx.fillStyle = 'rgba(255,40,80,' + (0.18 + 0.1 * Math.sin(time * 10)) + ')'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('安全地帯の外！ 白い円の中へ', W / 2, H - 70);
      // 方向矢印
      const a = Math.atan2(zone.cy - player.y, zone.cx - player.x);
      ctx.save(); ctx.translate(W / 2 + Math.cos(a) * 60, H / 2 + Math.sin(a) * 60); ctx.rotate(a);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    drawHudBars(); drawMinimap(); drawJoystick();
  }

  function drawLoot(l) {
    const bob = Math.sin(time * 4 + l.x) * 2;
    ctx.save(); ctx.translate(l.x, l.y + bob);
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.fill();
    if (l.type === 'med') {
      ctx.fillStyle = '#fff'; ctx.fillRect(-9, -9, 18, 18);
      ctx.fillStyle = '#2ecc71'; ctx.fillRect(-2.5, -7, 5, 14); ctx.fillRect(-7, -2.5, 14, 5);
    } else if (l.type === 'gun') {
      ctx.fillStyle = '#ffcc33'; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(9, 6); ctx.lineTo(-9, 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a4a00'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('▲', 0, 5);
    } else {
      ctx.fillStyle = '#4aa8ff'; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(9, -5); ctx.lineTo(7, 6); ctx.lineTo(0, 10); ctx.lineTo(-7, 6); ctx.lineTo(-9, -5); ctx.closePath(); ctx.fill();
    }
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

  function drawHudBars() {
    const x = 10, y = H - 34;
    ctx.fillStyle = 'rgba(0,0,0,.55)'; roundRect(x - 4, y - 22, 170, 50, 8); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px system-ui,sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(WEAPON[player.lvl].name, x + 2, y - 8);
    ctx.fillStyle = '#333'; ctx.fillRect(x + 2, y, 154, 8); ctx.fillRect(x + 2, y + 12, 154, 6);
    ctx.fillStyle = '#5be37d'; ctx.fillRect(x + 2, y, 154 * clamp(player.hp / 100, 0, 1), 8);
    ctx.fillStyle = '#4aa8ff'; ctx.fillRect(x + 2, y + 12, 154 * clamp(player.armor / 100, 0, 1), 6);
    // ゾーンタイマー
    const cfg = ZONES[zone.phase];
    const remain = zone.shrinking ? Math.ceil(cfg.shrink - zone.t) : Math.ceil(cfg.wait - zone.t);
    if (zone.phase < ZONES.length - 1) {
      ctx.fillStyle = 'rgba(0,0,0,.55)'; roundRect(10, 10, 132, 26, 8); ctx.fill();
      ctx.fillStyle = zone.shrinking ? '#ff8fa8' : '#fff'; ctx.font = 'bold 12px system-ui,sans-serif';
      ctx.fillText((zone.shrinking ? '縮小中 ' : '縮小まで ') + Math.max(0, remain) + '秒', 18, 28);
    }
  }

  function drawMinimap() {
    const s = 86, x = W - s - 10, y = 10, k = s / WORLD;
    ctx.fillStyle = 'rgba(20,50,20,.8)'; ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1; ctx.strokeRect(x, y, s, s);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, s, s); ctx.clip();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x + zone.cx * k, y + zone.cy * k, Math.max(zone.r * k, 0.5), 0, 7); ctx.stroke();
    ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(x + zone.toX * k, y + zone.toY * k, Math.max(zone.toR * k, 0.5), 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(x + player.x * k, y + player.y * k, 3, 0, 7); ctx.fill();
  }

  function drawJoystick() {
    if (!joy.active) return;
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 50, 0, 7); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(joy.ox + joy.dx * joy.mag * 50, joy.oy + joy.dy * joy.mag * 50, 20, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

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
    if ((e.code === 'Space' || e.code === 'Enter') && state !== 'play' && state !== 'dying' && !overlay.classList.contains('hide')) { e.preventDefault(); start(); }
  });
  window.addEventListener('keyup', e => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
  btn.addEventListener('click', start);

  // ===== 音 =====
  let actx = null;
  function sfx(freq, dur, vol, type) {
    try {
      if (!actx) return;
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
      o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + dur + 0.02);
    } catch (e) { /* 無視 */ }
  }

  function start() {
    try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { actx = null; }
    resize(); newGame();
    overlay.classList.add('hide'); state = 'play';
    showMsg('降下完了！ 5秒間は撃ち合いなし。箱を壊して装備を集めよう');
  }

  function gameOver() {
    state = 'over';
    const s = calcScore(); let isBest = false;
    if (s > best) { best = s; isBest = true; try { localStorage.setItem('zone-royale-best', String(best)); } catch (e) { /* 無視 */ } }
    elBest.textContent = best;
    ovTitle.textContent = rank === 1 ? 'ビクトリー！' : `${rank}位`;
    ovText.innerHTML = `${N}人中 <b class="hl">${rank}位</b> ／ キル <b class="hl">${player.kills}</b><br>スコア <b class="go">${s}</b>${isBest ? '（ハイスコア更新！）' : ''}<br><span style="opacity:.7">キル×100 ＋ 順位ボーナス${rank === 1 ? ' ＋ 優勝1000' : ''}</span>`;
    btn.textContent = 'もう一度';
    overlay.classList.remove('hide');
  }

  // タイトル背景用
  resize(); newGame();
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state === 'play') update(dt);
    else if (state === 'dying') { update(dt); endTimer -= dt; if (endTimer <= 0) gameOver(); }
    else { time += dt; }
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();

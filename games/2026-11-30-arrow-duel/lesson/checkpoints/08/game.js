(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stageEl = document.getElementById('stage');
  const scoreEl = document.getElementById('score');
  const stageNoEl = document.getElementById('stage-no');
  const bestEl = document.getElementById('best');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');
  const toastEl = document.getElementById('toast');

  const BEST_KEY = 'arrow-duel-best';
  const W = 400;            // 論理幅
  const G = 620;            // 重力
  const VMAX = 560;         // 最大初速
  const DRAG_FULL = 160;    // この長さ(論理px)引くと最大
  const HEAD_R = 11;
  const BODY_W = 18, BODY_H = 34;

  let H = 700, scale = 1, dpr = 1;
  let best = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { best = 0; }
  bestEl.textContent = best;

  const ENEMY_COLORS = ['#e76f51', '#9b5de5', '#f15bb5', '#ef476f', '#8338ec', '#fb5607'];

  let state = 'title'; // title, aim, fly, enemyAim, clear, over
  let score = 0, stageNo = 1;
  let player, enemy, wind = 0, groundY = 600;
  let arrow = null;       // 飛んでいる矢
  let stuck = [];         // 刺さった矢
  let particles = [];
  let floats = [];
  let aim = { angle: -0.7, power: 0.6, dragging: false, sx: 0, sy: 0, visible: false };
  let timer = 0;
  let enemyPlan = null;
  let lastTime = 0;
  let toastTimer = 0;
  let shake = 0;

  function resize() {
    const r = stageEl.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(r.width * dpr);
    cv.height = Math.round(r.height * dpr);
    scale = r.width / W;
    H = r.height / scale;
    groundY = H - 70;
    if (player) layout();
  }

  function layout() {
    player.x = 52; player.y = groundY - player.pillar;
    enemy.x = W - 52; enemy.y = groundY - enemy.pillar;
  }

  function makeFighter(isPlayer, hp, color) {
    return { isPlayer, hp, maxHp: hp, color, x: 0, y: 0, pillar: 40 + Math.random() * Math.min(160, H * 0.3), draw: 0, hurt: 0 };
  }

  function toast(msg, t = 1.1) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    toastTimer = t;
  }

  // ---- Web Audio ----
  let ac = null;
  function sfx(type) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      const t = ac.currentTime;
      const o = ac.createOscillator(), g = ac.createGain();
      o.connect(g); g.connect(ac.destination);
      if (type === 'shoot') { o.type = 'triangle'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(180, t + 0.15); g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.start(t); o.stop(t + 0.2); }
      else if (type === 'hit') { o.type = 'square'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.2); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.start(t); o.stop(t + 0.24); }
      else if (type === 'head') { o.type = 'sawtooth'; o.frequency.setValueAtTime(880, t); o.frequency.setValueAtTime(1320, t + 0.08); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.start(t); o.stop(t + 0.32); }
      else if (type === 'thud') { o.type = 'sine'; o.frequency.setValueAtTime(120, t); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.start(t); o.stop(t + 0.14); }
      else if (type === 'win') { o.type = 'triangle'; [523, 659, 784, 1046].forEach((f, i) => o.frequency.setValueAtTime(f, t + i * 0.1)); g.gain.setValueAtTime(0.14, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5); o.start(t); o.stop(t + 0.52); }
      else if (type === 'lose') { o.type = 'sawtooth'; o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(80, t + 0.6); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.65); o.start(t); o.stop(t + 0.68); }
    } catch (e) { /* 音が出せなくても続行 */ }
  }

  // ---- 進行 ----
  function startGame() {
    score = 0; stageNo = 1;
    player = makeFighter(true, 100, '#2ec4b6');
    overlay.classList.add('hide');
    newStage();
    sfx('thud');
  }

  function newStage() {
    const hp = 60 + stageNo * 20;
    enemy = makeFighter(false, hp, ENEMY_COLORS[(stageNo - 1) % ENEMY_COLORS.length]);
    player.pillar = 40 + Math.random() * Math.min(160, H * 0.3);
    layout();
    stuck = []; arrow = null; particles = []; floats = [];
    aim.angle = -0.75; aim.power = 0.6;
    updateHud();
    toast('STAGE ' + stageNo);
    playerTurn();
  }

  function rollWind() {
    const m = Math.min(30 + stageNo * 12, 140);
    wind = Math.round((Math.random() * 2 - 1) * m);
  }

  function playerTurn() { state = 'aim'; rollWind(); aim.visible = true; }

  function enemyTurn() {
    state = 'enemyAim';
    rollWind();
    timer = 0.9;
    enemyPlan = planShot();
  }

  // 敵AI: 角度を決めて、目標に届く強さを二分探索し、誤差を加える
  function simulateLanding(x, y, vx, vy, tx) {
    // 数値シミュレーションで、x が tx に達した時の y を返す
    const dt = 1 / 120;
    for (let t = 0; t < 6; t += dt) {
      vx += wind * dt; vy += G * dt;
      x += vx * dt; y += vy * dt;
      if ((vx < 0 && x <= tx) || (vx > 0 && x >= tx)) return y;
      if (y > H + 200) return Infinity;
    }
    return Infinity;
  }

  function planShot() {
    const sx = enemy.x - 10, sy = enemy.y - BODY_H * 0.6;
    const tx = player.x, ty = player.y - BODY_H * 0.55;
    const ang = (0.55 + Math.random() * 0.45); // 上向き角(rad)
    let lo = 0.15, hi = 1.0;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      const v = mid * VMAX;
      const yAt = simulateLanding(sx, sy, -Math.cos(ang) * v, -Math.sin(ang) * v, tx);
      if (yAt > ty) lo = mid; else hi = mid; // 下に落ちる→強く
    }
    const err = Math.max(0.03, 0.16 - stageNo * 0.012);
    const gauss = (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    const p = Math.min(1, Math.max(0.15, (lo + hi) / 2 * (1 + gauss * err * 1.6)));
    return { angle: Math.PI + ang, power: p }; // 左上向き
  }

  function fire(shooter, angle, power) {
    const v = power * VMAX;
    const dir = shooter.isPlayer ? 1 : -1;
    arrow = {
      x: shooter.x + dir * 10, y: shooter.y - BODY_H * 0.6,
      vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
      owner: shooter, age: 0, trail: []
    };
    shooter.draw = 0;
    state = 'fly';
    sfx('shoot');
  }

  function hitTest(f, x, y) {
    const hx = f.x, hy = f.y - BODY_H - HEAD_R + 2;
    if ((x - hx) ** 2 + (y - hy) ** 2 <= (HEAD_R + 2) ** 2) return 'head';
    if (x >= f.x - BODY_W / 2 - 2 && x <= f.x + BODY_W / 2 + 2 && y >= f.y - BODY_H && y <= f.y) return 'body';
    return null;
  }

  function solidAt(x, y) {
    if (y >= groundY) return true;
    for (const f of [player, enemy]) {
      if (Math.abs(x - f.x) <= 22 && y >= f.y && y <= groundY) return true;
    }
    return false;
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 180;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: 0.5 + Math.random() * 0.4, color });
    }
  }

  function endFlight(next) {
    arrow = null;
    timer = 0.55;
    state = 'wait';
    afterWait = next;
  }
  let afterWait = null;

  function onHit(target, part) {
    const speed = Math.hypot(arrow.vx, arrow.vy);
    let dmg = part === 'head' ? 45 : 22;
    dmg = Math.round(dmg * (0.85 + Math.min(speed, VMAX) / VMAX * 0.3));
    target.hp = Math.max(0, target.hp - dmg);
    target.hurt = 0.35;
    stuck.push({ owner: target, dx: arrow.x - target.x, dy: arrow.y - target.y, ang: Math.atan2(arrow.vy, arrow.vx) });
    burst(arrow.x, arrow.y, part === 'head' ? '#ffd166' : '#ff6b6b', part === 'head' ? 18 : 10);
    floats.push({ x: arrow.x, y: arrow.y - 10, text: '-' + dmg, life: 1, color: part === 'head' ? '#ffd166' : '#fff' });
    shake = part === 'head' ? 8 : 4;
    if (part === 'head') { sfx('head'); toast(target.isPlayer ? 'ヘッドショットされた！' : 'ヘッドショット！'); } else sfx('hit');
    if (!target.isPlayer) {
      score += dmg + (part === 'head' ? 50 : 0);
      updateHud();
    }
    const shooterIsPlayer = arrow.owner.isPlayer;
    if (target.hp <= 0) {
      if (target.isPlayer) endFlight(gameOver);
      else endFlight(stageClear);
    } else {
      endFlight(shooterIsPlayer ? enemyTurn : playerTurn);
    }
  }

  function stageClear() {
    state = 'clear';
    const bonus = 100 * stageNo;
    score += bonus;
    player.hp = Math.min(player.maxHp, player.hp + 30);
    updateHud();
    sfx('win');
    toast('撃破！ +' + bonus, 1.4);
    timer = 1.6;
  }

  function gameOver() {
    state = 'over';
    sfx('lose');
    let newBest = false;
    if (score > best) {
      best = score; newBest = true;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* 保存できなくても続行 */ }
    }
    updateHud();
    setTimeout(() => {
      ovTitle.textContent = 'ゲームオーバー';
      ovText.innerHTML = 'ステージ <b class="hl">' + stageNo + '</b> で力尽きた…<br>スコア <b class="hl">' + score + '</b>' + (newBest ? '<br>ハイスコア更新！' : '<br>ベスト ' + best);
      startBtn.textContent = 'もう一度';
      overlay.classList.remove('hide');
    }, 700);
  }

  function updateHud() {
    scoreEl.textContent = score;
    stageNoEl.textContent = stageNo;
    bestEl.textContent = best;
  }

  // ---- 更新 ----
  function update(dt) {
    if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) toastEl.classList.remove('show'); }
    if (shake > 0) shake = Math.max(0, shake - dt * 30);
    for (const f of [player, enemy]) if (f && f.hurt > 0) f.hurt -= dt;

    if (state === 'fly' && arrow) {
      const steps = 6, h = dt / steps;
      for (let i = 0; i < steps && arrow; i++) {
        arrow.vx += wind * h; arrow.vy += G * h;
        arrow.x += arrow.vx * h; arrow.y += arrow.vy * h;
        arrow.age += h;
        const target = arrow.owner === player ? enemy : player;
        const part = hitTest(target, arrow.x, arrow.y);
        if (part) { onHit(target, part); break; }
        if (solidAt(arrow.x, arrow.y)) {
          stuck.push({ owner: null, x: arrow.x, y: arrow.y, ang: Math.atan2(arrow.vy, arrow.vx) });
          burst(arrow.x, arrow.y, '#c9a26b', 6);
          sfx('thud');
          const next = arrow.owner === player ? enemyTurn : playerTurn;
          floats.push({ x: arrow.x, y: arrow.y - 14, text: 'MISS', life: 0.8, color: '#cfd8dc' });
          endFlight(next);
          break;
        }
        if (arrow.x < -60 || arrow.x > W + 60 || arrow.y > H + 40) {
          const next = arrow.owner === player ? enemyTurn : playerTurn;
          endFlight(next);
          break;
        }
      }
      if (arrow) {
        arrow.trail.push([arrow.x, arrow.y]);
        if (arrow.trail.length > 14) arrow.trail.shift();
      }
    } else if (state === 'wait') {
      timer -= dt;
      if (timer <= 0) { const f = afterWait; afterWait = null; f(); }
    } else if (state === 'enemyAim') {
      timer -= dt;
      enemy.draw = Math.min(1, enemy.draw + dt * 1.6);
      if (timer <= 0) fire(enemy, enemyPlan.angle, enemyPlan.power);
    } else if (state === 'clear') {
      timer -= dt;
      if (timer <= 0) { stageNo++; newStage(); }
    }

    for (const p of particles) { p.life -= dt; p.vy += 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    particles = particles.filter(p => p.life > 0);
    for (const f of floats) { f.life -= dt; f.y -= 30 * dt; }
    floats = floats.filter(f => f.life > 0);
  }

  // ---- 描画 ----
  function drawBg() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#24435c'); g.addColorStop(0.6, '#e9a46b'); g.addColorStop(1, '#f6c98a');
    ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);
    // 山
    ctx.fillStyle = 'rgba(40,60,80,.45)';
    ctx.beginPath(); ctx.moveTo(-20, groundY);
    for (let x = -20; x <= W + 20; x += 20) ctx.lineTo(x, groundY - 90 - Math.sin(x * 0.021) * 40 - Math.sin(x * 0.053) * 18);
    ctx.lineTo(W + 20, groundY); ctx.fill();
    // 地面
    ctx.fillStyle = '#5b8c3e'; ctx.fillRect(-20, groundY, W + 40, 10);
    ctx.fillStyle = '#6b4a2b'; ctx.fillRect(-20, groundY + 10, W + 40, H - groundY + 20);
  }

  function drawPillar(f) {
    const top = f.y;
    ctx.fillStyle = '#8d6e4f';
    ctx.fillRect(f.x - 22, top, 44, groundY - top);
    ctx.fillStyle = 'rgba(0,0,0,.15)';
    for (let y = top + 12; y < groundY; y += 16) ctx.fillRect(f.x - 22, y, 44, 2);
    ctx.fillStyle = '#a5845f'; ctx.fillRect(f.x - 25, top, 50, 6);
  }

  function drawFighter(f) {
    const dir = f.isPlayer ? 1 : -1;
    const hurt = f.hurt > 0;
    ctx.save();
    ctx.translate(f.x, f.y);
    // 体
    ctx.fillStyle = hurt ? '#fff' : f.color;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-BODY_W / 2, -BODY_H, BODY_W, BODY_H, 6) : ctx.rect(-BODY_W / 2, -BODY_H, BODY_W, BODY_H);
    ctx.fill();
    // 頭
    const hy = -BODY_H - HEAD_R + 2;
    ctx.fillStyle = hurt ? '#fff' : '#ffe0bd';
    ctx.beginPath(); ctx.arc(0, hy, HEAD_R, 0, Math.PI * 2); ctx.fill();
    // はちまき
    ctx.fillStyle = f.color;
    ctx.fillRect(-HEAD_R, hy - 6, HEAD_R * 2, 4);
    ctx.fillRect(-dir * HEAD_R - dir * 6, hy - 6, 6, 3);
    // 目
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(dir * 4, hy, 1.8, 0, Math.PI * 2); ctx.fill();
    // 弓
    let ang, draw;
    if (f.isPlayer) { ang = aim.angle; draw = state === 'aim' ? aim.power : 0; }
    else { ang = state === 'enemyAim' && enemyPlan ? enemyPlan.angle : Math.PI + 0.4; draw = state === 'enemyAim' ? enemy.draw * (enemyPlan ? enemyPlan.power : 0.5) : 0; }
    ctx.translate(dir * 6, -BODY_H * 0.6);
    ctx.rotate(ang);
    ctx.strokeStyle = '#7a4b1e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 16, -1.1, 1.1); ctx.stroke();
    const ex = Math.cos(1.1) * 16, ey = Math.sin(1.1) * 16;
    const pull = -draw * 12;
    ctx.strokeStyle = '#eee'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ex, -ey); ctx.lineTo(pull, 0); ctx.lineTo(ex, ey); ctx.stroke();
    if (draw > 0 || (f.isPlayer && state === 'aim')) drawArrowShape(pull + 26, 0, 0);
    ctx.restore();
  }

  function drawArrowShape(x, y, ang) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.strokeStyle = '#3b2a1a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(0, 0); ctx.stroke();
    ctx.fillStyle = '#cfd8dc';
    ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-4, -3.5); ctx.lineTo(-4, 3.5); ctx.fill();
    ctx.fillStyle = '#ef476f';
    ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(-31, -4); ctx.lineTo(-22, 0); ctx.lineTo(-31, 4); ctx.fill();
    ctx.restore();
  }

  function drawHp(f, x, align) {
    const w = 120, h = 10, y = 14;
    const x0 = align === 'left' ? x : x - w;
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(x0 - 2, y - 2, w + 4, h + 4);
    const r = f.hp / f.maxHp;
    ctx.fillStyle = r > 0.5 ? '#06d6a0' : r > 0.25 ? '#ffd166' : '#ef476f';
    ctx.fillRect(align === 'left' ? x0 : x0 + w * (1 - r), y, w * r, h);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px system-ui,sans-serif';
    ctx.textAlign = align; ctx.fillText((f.isPlayer ? 'あなた ' : '相手 ') + f.hp, x, y + h + 14);
  }

  function drawWind() {
    const cx = W / 2, y = 22;
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - 46, y - 12, 92, 34, 10) : ctx.rect(cx - 46, y - 12, 92, 34); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 10px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('風 ' + Math.abs(Math.round(wind / 10)), cx, y);
    const len = Math.min(36, Math.abs(wind) / 140 * 36);
    if (len > 1) {
      const d = Math.sign(wind);
      ctx.strokeStyle = '#9be7ff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - d * len, y + 11); ctx.lineTo(cx + d * len, y + 11); ctx.stroke();
      ctx.fillStyle = '#9be7ff';
      ctx.beginPath(); ctx.moveTo(cx + d * (len + 6), y + 11); ctx.lineTo(cx + d * len, y + 6); ctx.lineTo(cx + d * len, y + 16); ctx.fill();
    } else { ctx.fillText('なし', cx, y + 15); }
  }

  function drawAimGuide() {
    if (state !== 'aim') return;
    const v = aim.power * VMAX;
    let x = player.x + 10, y = player.y - BODY_H * 0.6;
    let vx = Math.cos(aim.angle) * v, vy = Math.sin(aim.angle) * v;
    const dt = 1 / 60;
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 22; i++) {
      vy += G * dt; x += vx * dt; y += vy * dt; // 風は表示しない
      if (i % 2 === 1) { ctx.globalAlpha = 1 - i / 24; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    // 強さゲージ
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(player.x - 22, player.y + 10, 44, 6);
    ctx.fillStyle = '#ffd166'; ctx.fillRect(player.x - 22, player.y + 10, 44 * aim.power, 6);
    if (aim.dragging) {
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(aim.sx, aim.sy); ctx.lineTo(aim.cx, aim.cy); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(aim.sx, aim.sy, 6, 0, Math.PI * 2); ctx.fill();
    }
  }

  function render() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawBg();
    if (!player) { return; }
    drawPillar(player); drawPillar(enemy);
    drawFighter(player); drawFighter(enemy);
    for (const s of stuck) {
      if (s.owner) drawArrowShape(s.owner.x + s.dx, s.owner.y + s.dy, s.ang);
      else drawArrowShape(s.x, s.y, s.ang);
    }
    if (arrow) {
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.beginPath();
      arrow.trail.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
      drawArrowShape(arrow.x, arrow.y, Math.atan2(arrow.vy, arrow.vx));
      if (arrow.y < 0) { // 画面上の目印
        ctx.fillStyle = '#ffd166';
        ctx.beginPath(); ctx.moveTo(arrow.x, 52); ctx.lineTo(arrow.x - 6, 62); ctx.lineTo(arrow.x + 6, 62); ctx.fill();
      }
    }
    drawAimGuide();
    for (const p of particles) { ctx.globalAlpha = Math.max(0, p.life * 1.6); ctx.fillStyle = p.color; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 16px system-ui,sans-serif'; ctx.textAlign = 'center';
    for (const f of floats) { ctx.globalAlpha = Math.min(1, f.life * 2); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y); }
    ctx.globalAlpha = 1;
    drawHp(player, 10, 'left'); drawHp(enemy, W - 10, 'right');
    drawWind();
    if (state === 'aim' && !aim.dragging) {
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = 'bold 13px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('引っぱって離すと発射！', W / 2, groundY + 42);
    } else if (state === 'enemyAim') {
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = 'bold 13px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('相手のターン…', W / 2, groundY + 42);
    }
  }

  function loop(t) {
    const dt = Math.min(0.033, (t - lastTime) / 1000 || 0);
    lastTime = t;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // ---- 入力 ----
  function toWorld(e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  }
  function applyDrag() {
    const dx = aim.sx - aim.cx, dy = aim.sy - aim.cy;
    const len = Math.hypot(dx, dy);
    if (len < 6) return;
    aim.angle = Math.atan2(dy, dx);
    aim.power = Math.max(0.12, Math.min(1, len / DRAG_FULL));
  }
  cv.addEventListener('pointerdown', e => {
    if (state !== 'aim') return;
    e.preventDefault();
    const p = toWorld(e);
    aim.dragging = true; aim.sx = aim.cx = p.x; aim.sy = aim.cy = p.y;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  });
  cv.addEventListener('pointermove', e => {
    if (!aim.dragging) return;
    const p = toWorld(e); aim.cx = p.x; aim.cy = p.y; applyDrag();
  });
  function release() {
    if (!aim.dragging) return;
    aim.dragging = false;
    const len = Math.hypot(aim.sx - aim.cx, aim.sy - aim.cy);
    if (state === 'aim' && len >= 12) fire(player, aim.angle, aim.power);
  }
  cv.addEventListener('pointerup', release);
  cv.addEventListener('pointercancel', () => { aim.dragging = false; });

  window.addEventListener('keydown', e => {
    if (!overlay.classList.contains('hide')) {
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startGame(); }
      return;
    }
    if (state !== 'aim') return;
    if (e.code === 'ArrowUp') { aim.angle = Math.max(-Math.PI / 2 + 0.05, aim.angle - 0.03); e.preventDefault(); }
    else if (e.code === 'ArrowDown') { aim.angle = Math.min(0.6, aim.angle + 0.03); e.preventDefault(); }
    else if (e.code === 'ArrowRight') { aim.power = Math.min(1, aim.power + 0.02); e.preventDefault(); }
    else if (e.code === 'ArrowLeft') { aim.power = Math.max(0.12, aim.power - 0.02); e.preventDefault(); }
    else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); fire(player, aim.angle, aim.power); }
  });

  startBtn.addEventListener('click', startGame);
  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(loop);
})();

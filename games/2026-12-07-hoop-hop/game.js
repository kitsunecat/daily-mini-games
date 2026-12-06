(() => {
  'use strict';

  // ---- 定数 ----
  const W = 360;          // ワールドの横幅（この幅を画面幅に合わせて拡大縮小）
  const R = 13;           // ボール半径
  const RIM = 36;         // リングの半幅
  const RIM_R = 4;        // リング端の当たり半径
  const G = 1500;         // 重力
  const MAX_DRAG = 140;   // 引っぱりの最大長さ
  const K = 6.9;          // 引っぱり → 初速の倍率
  const MIN_DRAG = 14;
  const STEP = 1 / 120;
  const BEST_KEY = 'hoop-hop-best';

  // ---- 要素 ----
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const comboEl = document.getElementById('combo');

  let best = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { best = 0; }
  bestEl.textContent = best;

  // ---- 画面サイズ ----
  let cssW = 360, cssH = 640, scale = 1, viewH = 640, dpr = 1;
  function resize() {
    const r = stage.getBoundingClientRect();
    cssW = Math.max(1, r.width); cssH = Math.max(1, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    scale = cssW / W;
    viewH = cssH / scale;
  }
  window.addEventListener('resize', resize);
  resize();

  // ---- 音 ----
  let actx = null;
  function beep(freq, dur, type, vol, slide) {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const t = actx.currentTime;
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(vol || 0.15, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* 音が出せない環境では無視 */ }
  }
  const sfx = {
    shoot() { beep(320, 0.12, 'triangle', 0.12, 640); },
    rim() { beep(180, 0.08, 'square', 0.06); },
    score() { beep(660, 0.1, 'sine', 0.15); setTimeout(() => beep(880, 0.12, 'sine', 0.15), 70); },
    swish(n) { const f = 700 + Math.min(n, 8) * 60; beep(f, 0.1, 'sine', 0.15); setTimeout(() => beep(f * 1.5, 0.16, 'sine', 0.15), 80); },
    over() { beep(400, 0.5, 'sawtooth', 0.1, 90); }
  };

  // ---- 状態 ----
  let state = 'title'; // title / rest / fly / over
  let score = 0, combo = 0;
  let baskets = [];     // [current, next]
  let cur = null, next = null;
  const ball = { x: 0, y: 0, vx: 0, vy: 0, rot: 0, spin: 0 };
  let touchedRim = false;
  let camY = 0, camTarget = 0;
  let trail = [];
  let particles = [];
  let fading = [];      // 消えていくゴール
  let aim = null;       // { dx, dy } ワールド単位の引っぱりベクトル（ボールから見た引く方向）
  let pointer = null;   // { id, sx, sy }
  let keyAim = { ang: -Math.PI / 4, pow: 0.6, active: false };
  let restT = 0;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function makeBasket(x, y, vx) {
    return { x, y, vx: vx || 0, tilt: 0, pop: 0 };
  }

  function spawnNext() {
    const left = cur.x > W / 2;
    const x = left ? rand(60, 140) : rand(220, 300);
    const maxDy = Math.min(230, viewH * 0.52);
    const dy = rand(Math.min(140, maxDy - 20), maxDy);
    let vx = 0;
    if (score >= 6 && Math.random() < Math.min(0.75, 0.2 + score * 0.025)) {
      vx = (Math.random() < 0.5 ? -1 : 1) * Math.min(120, 40 + score * 2.5);
    }
    next = makeBasket(x, cur.y - dy, vx);
    next.pop = 1;
  }

  function placeBallInBasket(b) {
    ball.x = b.x; ball.y = b.y + 12;
    ball.vx = 0; ball.vy = 0; ball.spin *= 0.3;
  }

  function startGame() {
    resize();
    score = 0; combo = 0;
    scoreEl.textContent = '0';
    cur = makeBasket(100, viewH * 0.72, 0);
    camY = 0; camTarget = 0;
    spawnNext();
    placeBallInBasket(cur);
    trail = []; particles = []; fading = [];
    aim = null; pointer = null; keyAim.active = false;
    state = 'rest';
    overlay.classList.add('hide');
    beep(520, 0.08, 'sine', 0.1);
  }

  function gameOver() {
    state = 'over';
    sfx.over();
    let newBest = false;
    if (score > best) {
      best = score; newBest = true;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* 保存できなくても続行 */ }
      bestEl.textContent = best;
    }
    setTimeout(() => {
      ovTitle.textContent = 'ゲームオーバー';
      ovText.innerHTML = 'スコア <b class="hl" style="font-size:28px">' + score + '</b>' +
        (newBest ? '<br><b class="go">ハイスコア更新！</b>' : '<br>ベスト ' + best) +
        '<br>落ちる前に、軌道をよく見て狙おう。';
      startBtn.textContent = 'もう一度';
      overlay.classList.remove('hide');
    }, 600);
  }

  function showCombo(text) {
    comboEl.textContent = text;
    comboEl.classList.add('show');
    clearTimeout(showCombo.t);
    showCombo.t = setTimeout(() => comboEl.classList.remove('show'), 700);
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(60, 260);
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, life: rand(0.4, 0.8), color });
    }
  }

  // ---- 発射 ----
  function launchVel(dx, dy) {
    // dx, dy: 引っぱった方向。飛ぶのはその逆向き
    let len = Math.hypot(dx, dy);
    if (len < 0.001) return { vx: 0, vy: 0, len: 0 };
    const c = Math.min(len, MAX_DRAG);
    return { vx: -dx / len * c * K, vy: -dy / len * c * K, len: c };
  }

  function fire(dx, dy) {
    const v = launchVel(dx, dy);
    if (v.len < MIN_DRAG) return false;
    ball.x = cur.x; ball.y = cur.y + 6;
    ball.vx = v.vx; ball.vy = v.vy;
    ball.spin = -v.vx * 0.02;
    touchedRim = false;
    trail = [];
    state = 'fly';
    cur.tilt = 0;
    sfx.shoot();
    return true;
  }

  function keyAimVec() {
    const len = MIN_DRAG + (MAX_DRAG - MIN_DRAG) * keyAim.pow;
    // ang は発射方向（上向きが -PI/2）。引っぱりはその逆
    return { dx: -Math.cos(keyAim.ang) * len, dy: -Math.sin(keyAim.ang) * len };
  }

  // ---- 入力 ----
  function toWorld(e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  }
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state !== 'rest' || pointer) return;
    const p = toWorld(e);
    pointer = { id: e.pointerId, sx: p.x, sy: p.y };
    aim = { dx: 0, dy: 0 };
    keyAim.active = false;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!pointer || e.pointerId !== pointer.id) return;
    const p = toWorld(e);
    aim = { dx: p.x - pointer.sx, dy: p.y - pointer.sy };
  });
  function endPointer(e) {
    if (!pointer || e.pointerId !== pointer.id) return;
    const p = toWorld(e);
    const dx = p.x - pointer.sx, dy = p.y - pointer.sy;
    pointer = null;
    if (state === 'rest') fire(dx, dy);
    aim = null;
  }
  cv.addEventListener('pointerup', endPointer);
  cv.addEventListener('pointercancel', () => { pointer = null; aim = null; });

  startBtn.addEventListener('click', (e) => { e.stopPropagation(); startGame(); });
  overlay.addEventListener('click', () => { if (state === 'title' || state === 'over') startGame(); });

  window.addEventListener('keydown', (e) => {
    if (state === 'title' || state === 'over') {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!overlay.classList.contains('hide')) startGame(); }
      return;
    }
    if (state !== 'rest') return;
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
      e.preventDefault();
      keyAim.active = true;
      if (k === 'ArrowLeft') keyAim.ang = Math.max(-Math.PI + 0.15, keyAim.ang - 0.06);
      if (k === 'ArrowRight') keyAim.ang = Math.min(-0.15, keyAim.ang + 0.06);
      if (k === 'ArrowUp') keyAim.pow = Math.min(1, keyAim.pow + 0.04);
      if (k === 'ArrowDown') keyAim.pow = Math.max(0, keyAim.pow - 0.04);
    } else if (k === ' ' || k === 'Enter') {
      e.preventDefault();
      const v = keyAimVec();
      fire(v.dx, v.dy);
      keyAim.active = false;
    }
  });

  // ---- 物理 ----
  function rimCollide(b) {
    const ends = [b.x - RIM, b.x + RIM];
    for (const ex of ends) {
      const dx = ball.x - ex, dy = ball.y - b.y;
      const d = Math.hypot(dx, dy);
      const minD = R + RIM_R;
      if (d < minD && d > 0.0001) {
        const nx = dx / d, ny = dy / d;
        ball.x = ex + nx * minD; ball.y = b.y + ny * minD;
        const vn = ball.vx * nx + ball.vy * ny;
        if (vn < 0) {
          ball.vx -= 1.55 * vn * nx;
          ball.vy -= 1.55 * vn * ny;
          ball.vx *= 0.92; ball.vy *= 0.92;
          ball.spin += (ball.vx * ny - ball.vy * nx) * 0.01;
          touchedRim = true;
          if (Math.abs(vn) > 60) sfx.rim();
        }
      }
    }
  }

  function physicsStep(dt) {
    // ゴールの移動
    for (const b of [cur, next]) {
      if (b && b.vx) {
        b.x += b.vx * dt;
        if (b.x < 50) { b.x = 50; b.vx = Math.abs(b.vx); }
        if (b.x > W - 50) { b.x = W - 50; b.vx = -Math.abs(b.vx); }
      }
    }
    if (state === 'rest') {
      placeBallInBasket(cur);
      return;
    }
    if (state !== 'fly') return;

    const py = ball.y;
    ball.vy += G * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.rot += ball.spin * dt * 10;

    if (ball.x < R) { ball.x = R; ball.vx = Math.abs(ball.vx) * 0.8; sfx.rim(); }
    if (ball.x > W - R) { ball.x = W - R; ball.vx = -Math.abs(ball.vx) * 0.8; sfx.rim(); }

    rimCollide(next);
    rimCollide(cur);

    // ゴールに入ったか（リングの線を上から下へ通過）
    for (const b of [next, cur]) {
      if (py < b.y && ball.y >= b.y && ball.vy > 0 && Math.abs(ball.x - b.x) < RIM - 3) {
        if (b === next) caught(); else { state = 'rest'; placeBallInBasket(cur); }
        return;
      }
    }

    if (ball.y - camY > viewH + 80) gameOver();
  }

  function caught() {
    const swish = !touchedRim;
    let pts = 1;
    if (swish) { combo++; pts = 1 + combo; } else { combo = 0; }
    score += pts;
    scoreEl.textContent = score;
    if (swish) { sfx.swish(combo); showCombo(combo > 1 ? 'SWISH ×' + combo + '  +' + pts : 'SWISH! +' + pts); }
    else { sfx.score(); showCombo('+1'); }
    burst(next.x, next.y + 10, swish ? '#ffd166' : '#ffffff', swish ? 22 : 10);
    fading.push({ b: cur, t: 1 });
    cur = next; cur.vx = 0; cur.pop = 1;
    spawnNext();
    camTarget = cur.y - viewH * 0.72;
    state = 'rest';
    placeBallInBasket(cur);
    restT = 0;
  }

  // ---- 描画 ----
  function sy(y) { return (y - camY); }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, viewH);
    const h = Math.min(1, Math.max(0, -camY / 6000));
    g.addColorStop(0, `hsl(${230 - h * 40},45%,${14 + h * 4}%)`);
    g.addColorStop(1, `hsl(${245 - h * 40},40%,${20 + h * 4}%)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, viewH);
    // 星（パララックス）
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 40; i++) {
      const x = (i * 97) % W;
      const yy = ((i * 173 - camY * 0.3) % (viewH + 40) + viewH + 40) % (viewH + 40) - 20;
      ctx.fillRect(x, yy, (i % 3) + 1, (i % 3) + 1);
    }
    // 高さの目盛り
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    const step = 200;
    const start = Math.floor(camY / step) * step;
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    for (let y = start; y < camY + viewH + step; y += step) {
      ctx.beginPath(); ctx.moveTo(0, sy(y)); ctx.lineTo(W, sy(y)); ctx.stroke();
      const m = Math.round((viewH * 0.72 - y) / 100);
      if (m > 0) ctx.fillText(m + 'm', 4, sy(y) - 4);
    }
  }

  function drawNetBack(b, alpha, isNext) {
    const y = sy(b.y);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(b.x, y);
    ctx.rotate(b.tilt);
    const s = 1 + b.pop * 0.25;
    ctx.scale(s, s);
    // 後ろ側のリング
    ctx.strokeStyle = isNext ? '#c75a12' : '#9c4a12';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, 0, RIM, 7, 0, Math.PI, Math.PI * 2); ctx.stroke();
    // ネット
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.5;
    const depth = 38, bot = RIM * 0.55;
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      ctx.beginPath();
      ctx.moveTo(-RIM + t * RIM * 2, 0);
      ctx.lineTo(-bot + t * bot * 2, depth);
      ctx.stroke();
    }
    for (let j = 1; j <= 3; j++) {
      const t = j / 3.4;
      const w = RIM - (RIM - bot) * t;
      ctx.beginPath(); ctx.moveTo(-w, depth * t); ctx.lineTo(w, depth * t); ctx.stroke();
    }
    ctx.restore();
  }

  function drawRimFront(b, alpha, isNext) {
    const y = sy(b.y);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(b.x, y);
    ctx.rotate(b.tilt);
    const s = 1 + b.pop * 0.25;
    ctx.scale(s, s);
    ctx.strokeStyle = isNext ? '#ff8a2a' : '#e2702a';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(0, 0, RIM, 7, 0, 0, Math.PI); ctx.stroke();
    ctx.fillStyle = '#ffb26b';
    ctx.beginPath(); ctx.arc(-RIM, 0, RIM_R, 0, Math.PI * 2); ctx.arc(RIM, 0, RIM_R, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawBall(x, y, rot) {
    ctx.save();
    ctx.translate(x, sy(y));
    ctx.rotate(rot);
    const g = ctx.createRadialGradient(-4, -5, 2, 0, 0, R);
    g.addColorStop(0, '#ffb15c');
    g.addColorStop(1, '#e0611a');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a2208';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-R, 0); ctx.lineTo(R, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -R); ctx.lineTo(0, R); ctx.stroke();
    ctx.beginPath(); ctx.arc(-R * 1.25, 0, R * 0.85, -0.75, 0.75); ctx.stroke();
    ctx.beginPath(); ctx.arc(R * 1.25, 0, R * 0.85, Math.PI - 0.75, Math.PI + 0.75); ctx.stroke();
    ctx.restore();
  }

  function currentAim() {
    if (state !== 'rest') return null;
    if (aim) return aim;
    if (keyAim.active) return keyAimVec();
    return null;
  }

  function drawAim(a) {
    const v = launchVel(a.dx, a.dy);
    if (v.len < MIN_DRAG) return;
    // 軌道の点（序盤だけ表示）
    let x = cur.x, y = cur.y + 6, vx = v.vx, vy = v.vy;
    const dots = 12;
    for (let i = 0; i < dots * 4; i++) {
      vy += G * (1 / 120) * 2; x += vx * (1 / 120) * 2; y += vy * (1 / 120) * 2;
      if (x < R) { x = R; vx = Math.abs(vx) * 0.8; }
      if (x > W - R) { x = W - R; vx = -Math.abs(vx) * 0.8; }
      if (i % 4 === 3) {
        const k = i / (dots * 4);
        ctx.fillStyle = `rgba(255,255,255,${0.85 - k * 0.7})`;
        ctx.beginPath(); ctx.arc(x, sy(y), 4 - k * 2, 0, Math.PI * 2); ctx.fill();
      }
    }
    // パワーゲージ
    const p = v.len / MAX_DRAG;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(cur.x - 30, sy(cur.y) + 50, 60, 6);
    ctx.fillStyle = p > 0.95 ? '#ff5a5a' : '#6ef0c0';
    ctx.fillRect(cur.x - 30, sy(cur.y) + 50, 60 * p, 6);
  }

  function render() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    drawBackground();
    if (!cur) return;

    for (const f of fading) { drawNetBack(f.b, f.t, false); drawRimFront(f.b, f.t, false); }

    const a = currentAim();
    // ゴールの傾き・ボールの引き位置
    let bx = ball.x, by = ball.y;
    if (a && state === 'rest') {
      const v = launchVel(a.dx, a.dy);
      const pull = Math.min(18, v.len * 0.13);
      if (v.len > 0.001) {
        const ux = -v.vx / Math.hypot(v.vx, v.vy), uy = -v.vy / Math.hypot(v.vx, v.vy);
        bx += ux * pull; by += Math.max(0, uy * pull);
        cur.tilt = Math.atan2(v.vx, -v.vy) * 0.6;
      }
    } else if (state === 'rest') {
      cur.tilt *= 0.8;
    }

    drawNetBack(next, 1, true);
    drawNetBack(cur, 1, false);

    // 軌跡
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      ctx.fillStyle = `rgba(255,170,90,${(i / trail.length) * 0.35})`;
      ctx.beginPath(); ctx.arc(t.x, sy(t.y), R * (0.4 + 0.5 * i / trail.length), 0, Math.PI * 2); ctx.fill();
    }

    // ボールがリングより下にいるかどうかで前後関係を変える
    drawBall(bx, by, ball.rot);
    drawRimFront(next, 1, true);
    drawRimFront(cur, 1, false);

    if (a) drawAim(a);

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life * 1.4);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, sy(p.y) - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // 操作ヒント
    if (state === 'rest' && score === 0 && !a) {
      restT += 1 / 60;
      const t = (Math.sin(restT * 3) + 1) / 2;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + t * 0.4) + ')';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('下に引っぱって離す ↓', W / 2, sy(cur.y) + 80);
      ctx.textAlign = 'left';
    }
  }

  // ---- ループ ----
  let last = performance.now(), acc = 0;
  function loop(now) {
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.1) dt = 0.1;
    if (state === 'rest' || state === 'fly') {
      acc += dt;
      while (acc >= STEP) { physicsStep(STEP); acc -= STEP; if (state !== 'fly' && state !== 'rest') break; }
      if (state === 'fly') {
        trail.push({ x: ball.x, y: ball.y });
        if (trail.length > 10) trail.shift();
      } else if (trail.length) trail.shift();
    } else if (state === 'over' && ball) {
      // 落ちていく演出
      ball.vy += G * dt; ball.y += ball.vy * dt * 0.3;
    }
    camY += (camTarget - camY) * Math.min(1, dt * 5);
    for (const b of [cur, next]) if (b) b.pop = Math.max(0, b.pop - dt * 4);
    for (const f of fading) f.t -= dt * 2;
    fading = fading.filter(f => f.t > 0);
    for (const p of particles) { p.vy += 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    particles = particles.filter(p => p.life > 0);
    render();
    requestAnimationFrame(loop);
  }

  // タイトル画面の背景用に配置だけしておく
  cur = makeBasket(100, viewH * 0.72, 0);
  spawnNext();
  placeBallInBasket(cur);
  requestAnimationFrame(loop);
})();

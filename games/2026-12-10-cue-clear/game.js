(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const $ = id => document.getElementById(id);
  const scoreEl = $('score'), bestEl = $('best'), rackEl = $('rack'), lifeEl = $('life');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start'), msgEl = $('msg');

  // テーブル（論理座標）
  const TW = 300, TH = 540, RAIL = 22, R = 9, PR = 17, MAXLIFE = 3;
  const MAXSPEED = 1500;
  const POCKETS = [
    { x: -3, y: -3 }, { x: TW + 3, y: -3 },
    { x: -7, y: TH / 2 }, { x: TW + 7, y: TH / 2 },
    { x: -3, y: TH + 3 }, { x: TW + 3, y: TH + 3 }
  ];
  const COLORS = ['#f2c230', '#2f6fdc', '#e04040', '#7b3fc4', '#f07a22', '#1f9a55', '#9b2c2c', '#222222',
    '#e8a0c8', '#36c2d8', '#b8d43a', '#c97b3a', '#5a5fd6', '#d94f8a', '#7f8c99'];

  let scale = 1, ox = 0, oy = 0, dpr = 1;
  let balls = [], cue = null, sinking = [], particles = [];
  let state = 'title'; // title | aim | roll | over
  let score = 0, best = 0, rack = 1, life = MAXLIFE;
  let aimAngle = -Math.PI / 2, kbPower = 0.6;
  let drag = null; // {sx,sy,cx,cy}
  let shotPotted = 0, shotScratch = false, shotFirstHit = false;
  let msgTimer = 0;

  try { best = parseInt(localStorage.getItem('cue-clear-best') || '0', 10) || 0; } catch (e) { best = 0; }
  bestEl.textContent = best;

  // ---------- 音 ----------
  let ac = null, lastClick = 0;
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(freq, dur, type, vol) {
    const a = ac; if (!a) return;
    const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function click(v) {
    const now = performance.now(); if (now - lastClick < 30) return; lastClick = now;
    tone(1800 + Math.random() * 400, 0.05, 'triangle', Math.min(0.25, 0.04 + v / 4000));
  }
  function thunk() { tone(140, 0.25, 'sine', 0.3); setTimeout(() => tone(90, 0.2, 'sine', 0.2), 60); }

  // ---------- レイアウト ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = stage.clientWidth, h = stage.clientHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    scale = Math.min((w - 8) / (TW + RAIL * 2), (h - 8) / (TH + RAIL * 2));
    ox = (w - TW * scale) / 2; oy = (h - TH * scale) / 2;
    draw();
  }
  window.addEventListener('resize', resize);

  // ---------- セットアップ ----------
  function makeBall(x, y, n) { return { x, y, vx: 0, vy: 0, n, color: n ? COLORS[(n - 1) % COLORS.length] : '#f7f5ee' }; }
  function rackSize(r) { return r === 1 ? 6 : r === 2 ? 10 : 15; }
  function setupRack() {
    balls = balls.filter(b => b === cue);
    const count = rackSize(rack);
    const rows = count === 6 ? 3 : count === 10 ? 4 : 5;
    const fx = TW / 2, fy = TH * 0.27;
    const nums = []; for (let i = 1; i <= count; i++) nums.push(i);
    for (let i = nums.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [nums[i], nums[j]] = [nums[j], nums[i]]; }
    let k = 0;
    for (let row = 0; row < rows; row++) {
      for (let i = 0; i <= row; i++) {
        const x = fx + (i - row / 2) * (2 * R + 0.6);
        const y = fy - row * (2 * R * 0.866 + 0.6);
        balls.push(makeBall(x, y, nums[k++]));
      }
    }
    rackEl.textContent = rack;
  }
  function placeCue() {
    let x = TW / 2, y = TH * 0.78;
    for (let tries = 0; tries < 50 && balls.some(b => b !== cue && Math.hypot(b.x - x, b.y - y) < 2 * R + 1); tries++) {
      x = R + Math.random() * (TW - 2 * R); y = TH * 0.65 + Math.random() * TH * 0.3;
    }
    if (!cue) { cue = makeBall(x, y, 0); }
    cue.x = x; cue.y = y; cue.vx = cue.vy = 0;
    if (!balls.includes(cue)) balls.push(cue);
  }
  function updateHud() {
    scoreEl.textContent = score;
    lifeEl.textContent = '●'.repeat(life) + '○'.repeat(MAXLIFE - life);
  }
  function startGame() {
    audio();
    score = 0; rack = 1; life = MAXLIFE; balls = []; cue = null; sinking = []; particles = [];
    aimAngle = -Math.PI / 2; kbPower = 0.6;
    placeCue(); setupRack(); updateHud();
    overlay.classList.add('hide');
    state = 'aim';
  }
  startBtn.addEventListener('click', e => { e.stopPropagation(); startGame(); });

  function showMsg(text, bad) {
    msgEl.textContent = text; msgEl.className = 'show' + (bad ? ' bad' : ''); msgTimer = 1.2;
  }

  // ---------- ショット ----------
  function shoot(angle, power) {
    if (state !== 'aim' || power < 0.03) return;
    audio();
    const sp = MAXSPEED * (0.12 + 0.88 * power);
    cue.vx = Math.cos(angle) * sp; cue.vy = Math.sin(angle) * sp;
    shotPotted = 0; shotScratch = false; shotFirstHit = false;
    tone(900, 0.06, 'square', 0.08);
    state = 'roll';
  }

  function pot(b, p) {
    sinking.push({ b, px: p.x, py: p.y, t: 0 });
    balls.splice(balls.indexOf(b), 1);
    thunk();
    if (b === cue) { shotScratch = true; return; }
    shotPotted++;
    const pts = 100 * shotPotted;
    score += pts;
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 80;
      particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6, color: b.color, text: null });
    }
    particles.push({ x: Math.min(TW - 30, Math.max(30, p.x)), y: Math.min(TH - 20, Math.max(20, p.y)), vx: 0, vy: -40, life: 0.9, color: '#ffd166', text: '+' + pts });
    updateHud();
  }

  function endShot() {
    const objLeft = balls.filter(b => b !== cue).length;
    if (shotScratch) {
      life--; showMsg('手玉が落ちた！', true);
    } else if (shotPotted === 0) {
      life--; showMsg(shotFirstHit ? 'ミス…' : '空振り…', true);
    } else if (shotPotted >= 2) {
      showMsg(shotPotted + ' コンボ！');
    }
    if (shotScratch || !balls.includes(cue)) placeCue();
    if (objLeft === 0 && life > 0) {
      const bonus = 500 * rack;
      score += bonus;
      life = Math.min(MAXLIFE, life + 1);
      rack++;
      showMsg('テーブルクリア！ +' + bonus);
      placeCue(); setupRack();
    }
    updateHud();
    if (life <= 0) { gameOver(); return; }
    state = 'aim';
  }

  function gameOver() {
    state = 'over';
    let newBest = false;
    if (score > best) { best = score; newBest = true; try { localStorage.setItem('cue-clear-best', String(best)); } catch (e) { /* ignore */ } }
    bestEl.textContent = best;
    tone(220, 0.4, 'sawtooth', 0.08);
    setTimeout(() => {
      ovTitle.textContent = 'ゲームオーバー';
      ovText.innerHTML = 'スコア <b class="hl">' + score + '</b>（ラック ' + rack + '）' + (newBest ? '<br><b class="go">ハイスコア更新！</b>' : '<br>ベスト ' + best);
      startBtn.textContent = 'もう一度';
      overlay.classList.remove('hide');
    }, 700);
  }

  // ---------- 物理 ----------
  function nearPocket(b) {
    for (const p of POCKETS) if (Math.hypot(b.x - p.x, b.y - p.y) < PR + R * 1.3) return true;
    return false;
  }
  function physics(dt) {
    for (const b of balls) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 0) {
        const ns = Math.max(0, sp - (110 + sp * 0.55) * dt);
        if (ns < 4) { b.vx = b.vy = 0; } else { b.vx *= ns / sp; b.vy *= ns / sp; }
      }
    }
    // 球同士
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], b = balls[j];
        const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 < 4 * R * R && d2 > 1e-6) {
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
          const ov = 2 * R - d;
          a.x -= nx * ov / 2; a.y -= ny * ov / 2; b.x += nx * ov / 2; b.y += ny * ov / 2;
          const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (rel > 0) {
            const imp = rel * 0.97;
            a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny;
            click(rel);
            if (a === cue || b === cue) shotFirstHit = true;
          }
        }
      }
    }
    // ポケットとクッション
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      let potted = null;
      for (const p of POCKETS) if (Math.hypot(b.x - p.x, b.y - p.y) < PR) { potted = p; break; }
      if (!potted && (b.x < -R * 2 || b.x > TW + R * 2 || b.y < -R * 2 || b.y > TH + R * 2)) {
        let bp = POCKETS[0], bd = 1e9;
        for (const p of POCKETS) { const d = Math.hypot(b.x - p.x, b.y - p.y); if (d < bd) { bd = d; bp = p; } }
        potted = bp;
      }
      if (potted) { pot(b, potted); continue; }
      if (nearPocket(b)) continue;
      if (b.x < R) { b.x = R; if (b.vx < 0) { b.vx = -b.vx * 0.78; click(Math.abs(b.vx) / 2); } }
      if (b.x > TW - R) { b.x = TW - R; if (b.vx > 0) { b.vx = -b.vx * 0.78; click(Math.abs(b.vx) / 2); } }
      if (b.y < R) { b.y = R; if (b.vy < 0) { b.vy = -b.vy * 0.78; click(Math.abs(b.vy) / 2); } }
      if (b.y > TH - R) { b.y = TH - R; if (b.vy > 0) { b.vy = -b.vy * 0.78; click(Math.abs(b.vy) / 2); } }
    }
  }

  // ---------- 狙いの予測線 ----------
  function predict(angle) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    let bestT = Infinity, hit = null;
    for (const b of balls) {
      if (b === cue) continue;
      const fx = b.x - cue.x, fy = b.y - cue.y;
      const t = fx * dx + fy * dy;
      if (t <= 0) continue;
      const perp2 = fx * fx + fy * fy - t * t;
      if (perp2 > 4 * R * R) continue;
      const tt = t - Math.sqrt(4 * R * R - perp2);
      if (tt < bestT) { bestT = tt; hit = b; }
    }
    // 壁
    let tw = Infinity;
    if (dx > 0) tw = Math.min(tw, (TW - R - cue.x) / dx); if (dx < 0) tw = Math.min(tw, (R - cue.x) / dx);
    if (dy > 0) tw = Math.min(tw, (TH - R - cue.y) / dy); if (dy < 0) tw = Math.min(tw, (R - cue.y) / dy);
    if (hit && bestT < tw) {
      const gx = cue.x + dx * bestT, gy = cue.y + dy * bestT;
      const nx = (hit.x - gx) / (2 * R), ny = (hit.y - gy) / (2 * R);
      return { gx, gy, hit, nx, ny };
    }
    return { gx: cue.x + dx * tw, gy: cue.y + dy * tw, hit: null };
  }

  // ---------- 入力 ----------
  function toTable(e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale };
  }
  function dragInfo() {
    const vx = drag.sx - drag.cx, vy = drag.sy - drag.cy;
    const len = Math.hypot(vx, vy);
    return { angle: Math.atan2(vy, vx), power: Math.min(1, len / 150), len };
  }
  cv.addEventListener('pointerdown', e => {
    if (state !== 'aim') return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const p = toTable(e);
    drag = { sx: p.x, sy: p.y, cx: p.x, cy: p.y, id: e.pointerId };
  });
  cv.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = toTable(e); drag.cx = p.x; drag.cy = p.y;
    const d = dragInfo();
    if (d.len > 6) { aimAngle = d.angle; kbPower = Math.max(0.05, d.power); }
  });
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = dragInfo(); drag = null;
    if (d.len > 10) shoot(d.angle, d.power);
  }
  cv.addEventListener('pointerup', release);
  cv.addEventListener('pointercancel', () => { drag = null; });

  window.addEventListener('keydown', e => {
    if (state === 'title' || state === 'over') {
      if ((e.key === 'Enter' || e.key === ' ') && !overlay.classList.contains('hide')) { e.preventDefault(); startGame(); }
      return;
    }
    if (state !== 'aim') return;
    const step = e.shiftKey ? 0.004 : 0.03;
    if (e.key === 'ArrowLeft') { aimAngle -= step; e.preventDefault(); }
    else if (e.key === 'ArrowRight') { aimAngle += step; e.preventDefault(); }
    else if (e.key === 'ArrowUp') { kbPower = Math.min(1, kbPower + 0.05); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { kbPower = Math.max(0.05, kbPower - 0.05); e.preventDefault(); }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); shoot(aimAngle, kbPower); }
  });

  // ---------- 描画 ----------
  function drawBall(b, x, y, s) {
    const r = R * (s == null ? 1 : s);
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.arc(1.6, 2.2, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    if (b.n > 8) { // ストライプ風
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = '#f7f5ee'; ctx.fillRect(-r, -r, r * 2, r * 0.55); ctx.fillRect(-r, r * 0.45, r * 2, r * 0.6);
      ctx.restore();
    }
    if (b.n) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111'; ctx.font = 'bold ' + (r * 0.75).toFixed(1) + 'px system-ui,sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.n, 0, 0.5);
    }
    const g = ctx.createRadialGradient(-r * 0.4, -r * 0.45, 0, -r * 0.4, -r * 0.45, r * 1.2);
    g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.35, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.25)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = cv.width / dpr, h = cv.height / dpr;
    ctx.fillStyle = '#1a1612'; ctx.fillRect(0, 0, w, h);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
    // レール（木枠）
    const wood = ctx.createLinearGradient(-RAIL, 0, TW + RAIL, 0);
    wood.addColorStop(0, '#6b3e1f'); wood.addColorStop(0.5, '#8a5428'); wood.addColorStop(1, '#6b3e1f');
    ctx.fillStyle = wood; roundRect(-RAIL, -RAIL, TW + RAIL * 2, TH + RAIL * 2, 14); ctx.fill();
    // 羅紗
    const cloth = ctx.createRadialGradient(TW / 2, TH / 2, 40, TW / 2, TH / 2, TH * 0.65);
    cloth.addColorStop(0, '#2a8a5a'); cloth.addColorStop(1, '#1c6a43');
    ctx.fillStyle = '#185c3a'; ctx.fillRect(-6, -6, TW + 12, TH + 12);
    ctx.fillStyle = cloth; ctx.fillRect(0, 0, TW, TH);
    // ダイヤマーク
    ctx.fillStyle = '#f0dfb0';
    for (let i = 1; i < 4; i++) { dot(TW * i / 4, -RAIL / 2); dot(TW * i / 4, TH + RAIL / 2); }
    for (let i = 1; i < 8; i++) { if (i === 4) continue; dot(-RAIL / 2, TH * i / 8); dot(TW + RAIL / 2, TH * i / 8); }
    // ヘッドライン
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, TH * 0.75); ctx.lineTo(TW, TH * 0.75); ctx.stroke();
    // ポケット
    for (const p of POCKETS) {
      ctx.fillStyle = '#0a0a0a'; ctx.beginPath(); ctx.arc(p.x, p.y, PR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2; ctx.stroke();
    }
    // 落ちていく球
    for (const s of sinking) {
      const k = Math.min(1, s.t / 0.25);
      drawBall(s.b, s.b.x + (s.px - s.b.x) * k, s.b.y + (s.py - s.b.y) * k, 1 - k * 0.7);
    }
    // 予測線
    if (state === 'aim' && cue) {
      const pr = predict(aimAngle);
      ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(cue.x, cue.y); ctx.lineTo(pr.gx, pr.gy); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.arc(pr.gx, pr.gy, R, 0, Math.PI * 2); ctx.stroke();
      if (pr.hit) {
        ctx.strokeStyle = 'rgba(255,209,102,.9)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(pr.hit.x, pr.hit.y); ctx.lineTo(pr.hit.x + pr.nx * 60, pr.hit.y + pr.ny * 60); ctx.stroke();
      }
    }
    for (const b of balls) drawBall(b, b.x, b.y);
    // キュー
    if (state === 'aim' && cue) {
      const pw = drag ? dragInfo().power : kbPower;
      const back = 12 + pw * 50;
      const c = Math.cos(aimAngle), s = Math.sin(aimAngle);
      const x1 = cue.x - c * (R + back), y1 = cue.y - s * (R + back);
      const x2 = x1 - c * 230, y2 = y1 - s * 230;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x1 + 3, y1 + 4); ctx.lineTo(x2 + 3, y2 + 4); ctx.stroke();
      const gr = ctx.createLinearGradient(x1, y1, x2, y2);
      gr.addColorStop(0, '#e9eef5'); gr.addColorStop(0.03, '#e9eef5'); gr.addColorStop(0.04, '#e8c98a'); gr.addColorStop(0.7, '#c08a4a'); gr.addColorStop(0.72, '#2b1a10'); gr.addColorStop(1, '#2b1a10');
      ctx.strokeStyle = gr; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.lineCap = 'butt';
      // パワーゲージ
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const col = pw < 0.5 ? '#6ef0c0' : pw < 0.8 ? '#ffd166' : '#ff6b6b';
      const below = oy + (TH + RAIL) * scale + 6;
      if (h - below >= 14) { // 台の下に横向きゲージ
        const gw = Math.min(220, w * 0.6), gx = (w - gw) / 2, gh = 8;
        ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(gx, below, gw, gh);
        ctx.fillStyle = col; ctx.fillRect(gx, below, gw * pw, gh);
      } else if (ox - RAIL * scale >= 16) { // 台の左に縦向きゲージ
        const gw = 8, gh = Math.min(200, h * 0.5), gx = (ox - RAIL * scale - gw) / 2, gy = (h - gh) / 2;
        ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(gx, gy, gw, gh);
        ctx.fillStyle = col; ctx.fillRect(gx, gy + gh * (1 - pw), gw, gh * pw);
      }
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
    }
    // パーティクル
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5));
      if (p.text) {
        ctx.fillStyle = p.color; ctx.font = 'bold 16px system-ui,sans-serif'; ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3; ctx.strokeText(p.text, p.x, p.y); ctx.fillText(p.text, p.x, p.y);
      } else { ctx.fillStyle = p.color; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); }
    }
    ctx.globalAlpha = 1;
  }
  function dot(x, y) { ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill(); }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ---------- ループ ----------
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state === 'roll') {
      const steps = 8;
      for (let i = 0; i < steps; i++) physics(dt / steps);
      if (balls.every(b => b.vx === 0 && b.vy === 0) && sinking.length === 0) endShot();
    }
    for (let i = sinking.length - 1; i >= 0; i--) { sinking[i].t += dt; if (sinking[i].t > 0.3) sinking.splice(i, 1); }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; if (p.life <= 0) particles.splice(i, 1);
    }
    if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) msgEl.className = ''; }
    draw();
    requestAnimationFrame(loop);
  }

  // タイトル画面の背景用に配置しておく
  placeCue(); setupRack();
  resize();
  requestAnimationFrame(loop);
})();

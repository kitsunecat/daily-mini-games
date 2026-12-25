(() => {
  'use strict';

  // ---------- 定数 ----------
  const SHOTS = 5;
  const G = 900;            // 重力 (px/s^2)
  const PX_PER_M = 10;      // 10px = 1m
  const CHUNK = 700;        // 地形の仕掛けを置く区間の長さ
  const CHUNK_START = 500;
  const DT = 1 / 120;
  const BEST_KEY = 'tinyLaunchBest';

  const UPGRADES = [
    { key: 'sling', icon: '🎯', name: 'ゴムパワー', desc: '発射スピード +14%' },
    { key: 'fuel', icon: '🔥', name: 'ブースト燃料', desc: 'ブースト時間 +0.5秒' },
    { key: 'tire', icon: '🛞', name: 'すべすべタイヤ', desc: '地面でへりにくい' },
  ];
  const MAX_LV = 6;
  const upCost = lv => Math.round(14 * Math.pow(1.6, lv));

  // ---------- DOM ----------
  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const wrap = $('wrap'), overlay = $('overlay'), statusEl = $('status');
  const shotEl = $('shot'), scoreEl = $('score'), bestEl = $('best');
  const distEl = $('dist'), fuelBar = $('fuelbar'), coinsEl = $('coins');

  let W = 300, H = 400, DPR = 1;
  function resize() {
    const r = wrap.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(100, r.width); H = Math.max(100, r.height);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    draw();
  }

  // ---------- ハイスコア ----------
  let best = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { best = 0; }
  function saveBest() { try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* ignore */ } }

  // ---------- 音 ----------
  let actx = null;
  function audio() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
    if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
    return actx;
  }
  function beep(freq, dur, type = 'sine', vol = 0.12, slide = 0) {
    const a = audio(); if (!a) return;
    try {
      const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* ignore */ }
  }

  // ---------- 乱数・地形 ----------
  let seed = 1;
  function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  let chunks = [];
  function chunkAt(i) {
    if (i < 0) return null;
    while (chunks.length <= i) {
      const r = rng(seed * 1000 + chunks.length);
      const n = chunks.length, a = CHUNK_START + n * CHUNK;
      const roll = r();
      let c;
      if (roll < 0.42) c = { type: 'ramp', a: a + 80 + r() * 250, L: 130 + r() * 110, H: 45 + r() * 55 + Math.min(40, n * 2), col: ['#ef4444', '#3b82f6', '#22c55e', '#a855f7', '#f59e0b'][Math.floor(r() * 5)] };
      else if (roll < 0.6) c = { type: 'spring', a: a + 100 + r() * 400, L: 34 };
      else if (roll < 0.76) c = { type: 'boost', a: a + 100 + r() * 400, L: 60 };
      else if (roll < 0.9) c = { type: 'puddle', a: a + 80 + r() * 300, L: 120 + r() * 120 };
      else c = { type: 'none', a: a, L: 0 };
      // 空中コインのアーチ
      c.coins = [];
      const cx = a + 150 + r() * 400, ch = 30 + r() * 130, cnt = 3 + Math.floor(r() * 4);
      for (let k = 0; k < cnt; k++) c.coins.push({ x: cx + k * 34, dy: ch + Math.sin(k / (cnt - 1 || 1) * Math.PI) * 30, got: false });
      chunks.push(c);
    }
    return chunks[i];
  }
  function featAt(x) {
    const c = chunkAt(Math.floor((x - CHUNK_START) / CHUNK));
    return c && x >= c.a && x < c.a + c.L ? c : null;
  }
  function baseH(x) {
    if (x <= 0) return 0;
    const e = Math.min(1, x / 700);
    return -0.03 * x + e * (34 * Math.sin(x / 260) + 12 * Math.sin(x / 95 + 1.3));
  }
  function baseS(x) {
    if (x <= 0) return 0;
    const e = Math.min(1, x / 700), de = x < 700 ? 1 / 700 : 0;
    const w = 34 * Math.sin(x / 260) + 12 * Math.sin(x / 95 + 1.3);
    const dw = 34 / 260 * Math.cos(x / 260) + 12 / 95 * Math.cos(x / 95 + 1.3);
    return -0.03 + de * w + e * dw;
  }
  function groundH(x) {
    const f = featAt(x);
    let h = baseH(x);
    if (f && f.type === 'ramp') h += f.H * (x - f.a) / f.L;
    return h;
  }
  function groundS(x) {
    const f = featAt(x);
    let s = baseS(x);
    if (f && f.type === 'ramp') s += f.H / f.L;
    return s;
  }

  // ---------- 状態 ----------
  const up = { sling: 0, fuel: 0, tire: 0 };
  let state = 'title';
  let shot = 0, total = 0, coins = 0, runCoins = 0, shotBest = 0;
  let car, cam, particles, popups;
  let aim = { active: false, sx: 0, sy: 0, ang: 0.6, pow: 0, keyCharge: false, dir: 1 };
  let boosting = false, fuel = 0, fuelMax = 1, stillTime = 0, rideTime = 0;
  let lastShotDist = 0;

  function slingMul() { return 1 + 0.14 * up.sling; }
  function rollRes() { return 70 * Math.pow(0.82, up.tire); }

  function newSession() {
    seed = Math.floor(Math.random() * 1e6) + 1;
    chunks = [];
    up.sling = up.fuel = up.tire = 0;
    shot = 0; total = 0; coins = 0; shotBest = 0; lastShotDist = 0;
    newShot();
  }
  function newShot() {
    shot++;
    for (const c of chunks) { c.used = false; for (const k of c.coins) k.got = false; }
    car = { x: 0, y: 66, vx: 0, vy: 0, ground: false, rot: 0, wheel: 0 };
    cam = { x: -W * 0.3, y: 0, z: 1 };
    particles = []; popups = [];
    fuelMax = 1.2 + 0.5 * up.fuel; fuel = fuelMax;
    boosting = false; stillTime = 0; rideTime = 0; runCoins = 0;
    aim.active = false; aim.pow = 0; aim.keyCharge = false; aim.ang = 0.6;
    state = 'aim';
    setStatus('うしろへ引っぱって はなそう！');
    updateHud();
  }

  function setStatus(t) { statusEl.textContent = t; }
  function updateHud() {
    shotEl.textContent = Math.min(shot, SHOTS) + '/' + SHOTS;
    scoreEl.textContent = total + 'm';
    bestEl.textContent = best + 'm';
    const d = car ? Math.max(0, Math.floor(car.x / PX_PER_M)) : 0;
    distEl.textContent = state === 'ride' ? d : (state === 'aim' ? 0 : lastShotDist);
    fuelBar.style.width = (fuelMax ? Math.max(0, fuel / fuelMax) * 100 : 0) + '%';
    coinsEl.textContent = coins;
  }

  // ---------- 発射 ----------
  function launchSpeed(p) { return (480 + 720 * p) * slingMul(); }
  function launch() {
    if (aim.pow < 0.06) { aim.pow = 0; aim.active = false; return; }
    const v = launchSpeed(aim.pow);
    car.x = 0; car.y = 66;
    car.vx = Math.cos(aim.ang) * v; car.vy = Math.sin(aim.ang) * v;
    car.ground = false;
    state = 'ride'; aim.active = false;
    setStatus('');
    beep(220, 0.35, 'sawtooth', 0.08, 500);
  }

  // ---------- 物理 ----------
  function step(dt) {
    rideTime += dt;
    const boostOn = boosting && fuel > 0;
    if (boostOn) {
      fuel = Math.max(0, fuel - dt);
      if (Math.random() < 0.6) particles.push({ x: car.x - Math.cos(car.rot) * 18, y: car.y + 6 - Math.sin(car.rot) * 18, vx: -car.vx * 0.2 - 60 + Math.random() * 40, vy: (Math.random() - 0.5) * 60, life: 0.35, max: 0.35, c: Math.random() < 0.5 ? '#fb923c' : '#fde047' });
    }
    if (!car.ground) {
      car.vy -= G * dt;
      if (boostOn) {
        const sp = Math.hypot(car.vx, car.vy) || 1;
        car.vx += (car.vx / sp) * 380 * dt + 120 * dt;
        car.vy += (car.vy / sp) * 380 * dt + 160 * dt;
      }
      const sp = Math.hypot(car.vx, car.vy);
      const drag = 1 - 0.00012 * sp * dt;
      car.vx *= drag; car.vy *= drag;
      car.x += car.vx * dt; car.y += car.vy * dt;
      const gh = groundH(car.x);
      if (car.y <= gh) land(gh);
    } else {
      const s = groundS(car.x), n = Math.sqrt(1 + s * s);
      const tx = 1 / n, ty = s / n;
      let sp = car.vx * tx + car.vy * ty;
      sp += -G * (s / n) * dt;
      const f = featAt(car.x);
      let rr = rollRes();
      if (f && f.type === 'puddle') rr *= 6;
      if (boostOn) sp += 520 * dt;
      const res = (rr + 0.00035 * sp * sp) * dt;
      if (Math.abs(sp) <= res) sp = 0; else sp -= Math.sign(sp) * res;
      if (f && f.type === 'boost' && !f.used) { f.used = true; sp = Math.max(sp, 0) + 380; popup('ダッシュ！', '#fde047'); beep(520, 0.25, 'square', 0.06, 400); }
      if (f && f.type === 'spring' && sp > 0) {
        car.vx = sp * tx + 60; car.vy = Math.max(sp * ty, 0) + 620;
        car.ground = false; car.y += 2;
        popup('ボヨーン！', '#86efac'); beep(300, 0.3, 'triangle', 0.1, 600);
        return;
      }
      car.vx = sp * tx; car.vy = sp * ty;
      const nx = car.x + car.vx * dt, ny = car.y + car.vy * dt;
      const gh = groundH(nx);
      if (car.vx < 0 && gh - ny > 10) { car.vx = 0; car.vy = 0; sp = 0; } // 本の段差にぶつかる
      else {
        car.x = nx; car.y = ny;
        if (car.y > gh + 2) car.ground = false; else car.y = gh;
      }
      if (car.x < 0) { car.x = 0; car.vx = Math.max(0, car.vx); }
      car.wheel += sp * dt / 6;
      if (Math.abs(sp) < 6 && !boostOn) stillTime += dt; else stillTime = 0;
      if (Math.random() < Math.min(0.5, Math.abs(sp) / 1500)) particles.push({ x: car.x - 14, y: car.y, vx: -sp * 0.1, vy: 30 + Math.random() * 40, life: 0.4, max: 0.4, c: 'rgba(120,90,60,.6)' });
    }
    // コイン
    const ci = Math.floor((car.x - CHUNK_START) / CHUNK);
    for (let i = ci - 1; i <= ci + 1; i++) {
      const c = chunkAt(i); if (!c) continue;
      for (const k of c.coins) {
        if (k.got) continue;
        const ky = baseH(k.x) + k.dy;
        if (Math.abs(k.x - car.x) < 34 && Math.abs(ky - (car.y + 10)) < 34) {
          k.got = true; coins++; runCoins++;
          beep(1200 + (runCoins % 5) * 120, 0.12, 'sine', 0.08);
          for (let j = 0; j < 6; j++) particles.push({ x: k.x, y: ky, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.3) * 200, life: 0.4, max: 0.4, c: '#fde047' });
        }
      }
    }
    if (!car.ground) car.wheel += 0.25;
    if (stillTime > 0.5 || rideTime > 60) endShot();
  }

  function land(gh) {
    const s = groundS(car.x), n = Math.sqrt(1 + s * s);
    const tx = 1 / n, ty = s / n, nx = -s / n, ny = 1 / n;
    let vt = car.vx * tx + car.vy * ty;
    const vn = car.vx * nx + car.vy * ny; // 負なら地面に向かっている
    const impact = Math.max(0, -vn);
    vt *= 1 - Math.min(0.35, impact / 2600);
    car.y = gh;
    if (impact > 380) {
      const b = impact * 0.28;
      car.vx = vt * tx + nx * b; car.vy = vt * ty + ny * b;
      car.y = gh + 1;
      car.ground = false;
      beep(110, 0.12, 'triangle', 0.1);
      for (let j = 0; j < 8; j++) particles.push({ x: car.x, y: gh, vx: (Math.random() - 0.5) * 220, vy: Math.random() * 160, life: 0.5, max: 0.5, c: 'rgba(140,110,80,.7)' });
    } else {
      car.vx = vt * tx; car.vy = vt * ty;
      car.ground = true;
    }
  }

  function popup(t, c) { popups.push({ t, c, x: car.x, y: car.y + 40, life: 1 }); }

  function endShot() {
    const d = Math.max(0, Math.floor(car.x / PX_PER_M));
    lastShotDist = d;
    total += d;
    const bonus = Math.floor(d / 10);
    coins += bonus;
    shotBest = Math.max(shotBest, car.x);
    boosting = false;
    beep(660, 0.15, 'sine', 0.1); setTimeout(() => beep(880, 0.2, 'sine', 0.1), 120);
    if (shot >= SHOTS) {
      state = 'over';
      const isNew = total > best;
      if (isNew) { best = total; saveBest(); }
      updateHud();
      showOver(d, isNew);
    } else {
      state = 'shop';
      updateHud();
      showShop(d, bonus);
    }
  }

  // ---------- パネル ----------
  function showShop(d, bonus) {
    overlay.innerHTML = `<h2>ショット ${shot} けっか</h2>
      <div class="big">${d}m</div>
      <p class="tally">合計 <b class="hl">${total}m</b>　／　コイン +${runCoins}（拾った）+${bonus}（きょり）</p>
      <div class="shop" id="shop"></div>
      <button class="btn" id="next" type="button">次のショットへ（${shot + 1}/${SHOTS}）</button>`;
    renderShop();
    $('next').addEventListener('click', () => { hidePanel(); newShot(); });
    overlay.classList.remove('hide');
  }
  function renderShop() {
    const box = $('shop'); if (!box) return;
    box.innerHTML = '';
    UPGRADES.forEach(u => {
      const lv = up[u.key], max = lv >= MAX_LV, cost = upCost(lv);
      const b = document.createElement('button');
      b.className = 'up'; b.type = 'button';
      b.disabled = max || coins < cost;
      b.innerHTML = `<i>${u.icon}</i><div><b>${u.name}</b> <span class="lv">Lv${lv}</span><small>${u.desc}</small></div><span class="cost">${max ? 'MAX' : '🪙' + cost}</span>`;
      b.addEventListener('click', () => {
        if (up[u.key] >= MAX_LV || coins < upCost(up[u.key])) return;
        coins -= upCost(up[u.key]); up[u.key]++;
        beep(880, 0.1, 'square', 0.06); setTimeout(() => beep(1320, 0.15, 'square', 0.06), 90);
        updateHud(); renderShop();
      });
      box.appendChild(b);
    });
  }
  function showOver(d, isNew) {
    overlay.innerHTML = `<h2>ゲーム終了！</h2>
      <p class="tally">最後のショット ${d}m</p>
      <div class="big">合計 ${total}m</div>
      <p class="tally">${isNew ? '<b class="ok">ハイスコア更新！</b>' : 'ベスト ' + best + 'm'}</p>
      <button class="btn" id="retry" type="button">もう一度あそぶ</button>`;
    $('retry').addEventListener('click', startGame);
    overlay.classList.remove('hide');
  }
  function hidePanel() { overlay.classList.add('hide'); }
  function startGame() { audio(); hidePanel(); newSession(); }
  $('start').addEventListener('click', startGame);

  // ---------- 入力 ----------
  function pos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    audio();
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const p = pos(e);
    if (state === 'aim') { aim.active = true; aim.sx = p.x; aim.sy = p.y; aim.pow = 0; }
    else if (state === 'ride') boosting = true;
  });
  cv.addEventListener('pointermove', e => {
    if (state !== 'aim' || !aim.active) return;
    const p = pos(e);
    const dx = aim.sx - p.x, dy = p.y - aim.sy; // 引っぱった逆向き（右上）へ飛ぶ
    const len = Math.hypot(dx, dy);
    aim.pow = Math.min(1, len / (Math.min(W, H) * 0.42));
    if (len > 8) aim.ang = Math.max(0.09, Math.min(1.3, Math.atan2(dy, Math.max(dx, 0.001))));
  });
  function release() {
    if (state === 'aim' && aim.active) launch();
    boosting = false;
  }
  cv.addEventListener('pointerup', release);
  cv.addEventListener('pointercancel', () => { aim.active = false; aim.pow = 0; boosting = false; });

  const keys = {};
  window.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      if (state === 'title' || state === 'over') { e.preventDefault(); startGame(); return; }
      if (state === 'shop') { e.preventDefault(); hidePanel(); newShot(); return; }
    }
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    keys[e.key] = true;
    if (e.key === ' ' && !e.repeat) {
      if (state === 'aim') { audio(); aim.keyCharge = true; aim.pow = 0; aim.dir = 1; }
      else if (state === 'ride') boosting = true;
    }
  });
  window.addEventListener('keyup', e => {
    keys[e.key] = false;
    if (e.key === ' ') {
      if (state === 'aim' && aim.keyCharge) { aim.keyCharge = false; launch(); }
      boosting = false;
    }
  });

  // ---------- 描画 ----------
  const zoneColors = [
    { at: 0, sky1: '#fde7c8', sky2: '#f8c99b', ground: '#b7804c', top: '#8a5a2e', name: 'へや' },
    { at: 3000, sky1: '#bfe6ff', sky2: '#e6f6ff', ground: '#5fae4a', top: '#3f8a2f', name: 'にわ' },
    { at: 7000, sky1: '#9ad0c0', sky2: '#d5efe2', ground: '#3f7a44', top: '#2a5a30', name: 'もり' },
  ];
  function zoneOf(x) { let z = zoneColors[0]; for (const c of zoneColors) if (x >= c.at) z = c; return z; }

  function sx(x) { return (x - cam.x) * cam.z; }
  function sy(y) { return H * 0.74 - (y - cam.y) * cam.z; }

  function drawBackground() {
    const z = zoneOf(cam.x + W / 2 / cam.z);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, z.sky1); g.addColorStop(1, z.sky2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 大きな背景の小物（パララックス）
    const par = 0.35, step = 260;
    const off = cam.x * par;
    const i0 = Math.floor(off / step) - 1, i1 = Math.ceil((off + W / Math.max(cam.z, 0.5)) / step) + 1;
    for (let i = i0; i <= i1; i++) {
      const r = rng(i * 7 + 3)();
      const x = (i * step - off) * Math.max(cam.z, 0.5) + r * 60;
      const wx = i * step / par;
      const zz = zoneOf(wx);
      const base = H * 0.74 + 10;
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#000';
      if (zz.name === 'へや') {
        if (r < 0.33) { ctx.fillRect(x, base - 160, 120, 80); ctx.fillRect(x - 10, base - 110, 140, 60); } // ソファ
        else if (r < 0.66) { ctx.fillRect(x + 40, base - 240, 8, 240); ctx.beginPath(); ctx.moveTo(x + 10, base - 240); ctx.lineTo(x + 78, base - 240); ctx.lineTo(x + 64, base - 290); ctx.lineTo(x + 24, base - 290); ctx.fill(); } // ランプ
        else { ctx.fillRect(x, base - 120, 70, 120); ctx.fillRect(x + 66, base - 100, 18, 40); } // マグカップ
      } else if (zz.name === 'にわ') {
        ctx.beginPath(); ctx.arc(x + 50, base - 150, 34, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(x + 47, base - 120, 6, 120);
        ctx.fillRect(x + 20 + r * 30, base - 60, 70, 60);
      } else {
        ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x + 50, base - 260 - r * 80); ctx.lineTo(x + 100, base); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawGround() {
    const x0 = cam.x - 20 / cam.z, x1 = cam.x + (W + 20) / cam.z;
    const stepW = Math.max(3, 4 / cam.z);
    const z = zoneOf(cam.x + W / 2 / cam.z);
    ctx.beginPath();
    ctx.moveTo(sx(x0), H + 10);
    for (let x = x0; x <= x1; x += stepW) ctx.lineTo(sx(x), sy(baseH(x)));
    ctx.lineTo(sx(x1), H + 10); ctx.closePath();
    ctx.fillStyle = z.ground; ctx.fill();
    ctx.beginPath();
    for (let x = x0; x <= x1; x += stepW) { const X = sx(x), Y = sy(baseH(x)); x === x0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); }
    ctx.strokeStyle = z.top; ctx.lineWidth = Math.max(3, 6 * cam.z); ctx.stroke();

    // きょり看板
    const m0 = Math.ceil(x0 / 500) * 500;
    ctx.font = `bold ${Math.max(10, 12 * cam.z)}px system-ui`;
    ctx.textAlign = 'center';
    for (let x = Math.max(500, m0); x <= x1; x += 500) {
      const X = sx(x), Y = sy(baseH(x));
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(X - 1, Y - 30 * cam.z, 2, 30 * cam.z);
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillText(x / PX_PER_M + 'm', X, Y - 34 * cam.z);
    }
    // このセッションのベスト旗
    if (shotBest > 0 && shotBest >= x0 && shotBest <= x1) {
      const X = sx(shotBest), Y = sy(groundH(shotBest));
      ctx.fillStyle = '#fff'; ctx.fillRect(X - 1.5, Y - 50 * cam.z, 3, 50 * cam.z);
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.moveTo(X + 1.5, Y - 50 * cam.z); ctx.lineTo(X + 24 * cam.z, Y - 42 * cam.z); ctx.lineTo(X + 1.5, Y - 34 * cam.z); ctx.fill();
    }

    // 仕掛け
    const c0 = Math.floor((x0 - CHUNK_START) / CHUNK) - 1, c1 = Math.floor((x1 - CHUNK_START) / CHUNK) + 1;
    for (let i = Math.max(0, c0); i <= c1; i++) {
      const c = chunkAt(i);
      if (c.type === 'ramp') {
        const a = c.a, b = c.a + c.L;
        // 本のジャンプ台
        ctx.beginPath();
        ctx.moveTo(sx(a), sy(baseH(a)));
        for (let x = a; x <= b; x += stepW) ctx.lineTo(sx(x), sy(groundH(x)));
        ctx.lineTo(sx(b), sy(baseH(b)));
        ctx.closePath();
        ctx.fillStyle = c.col; ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2; ctx.stroke();
        // ページの線
        ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = Math.max(1, 2 * cam.z);
        ctx.beginPath();
        const ex = b - 3, eh = groundH(b - 3);
        ctx.moveTo(sx(ex), sy(eh - 4)); ctx.lineTo(sx(ex), sy(baseH(b) + 4));
        ctx.stroke();
      } else if (c.type === 'spring') {
        const X = sx(c.a + c.L / 2), Y = sy(baseH(c.a + c.L / 2));
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = Math.max(2, 3 * cam.z);
        ctx.beginPath();
        for (let k = 0; k <= 6; k++) { const yy = Y - k * 3 * cam.z; ctx.lineTo(X + (k % 2 ? 10 : -10) * cam.z, yy); }
        ctx.stroke();
        ctx.fillStyle = '#22c55e'; ctx.fillRect(X - 18 * cam.z, Y - 24 * cam.z, 36 * cam.z, 6 * cam.z);
      } else if (c.type === 'boost') {
        ctx.fillStyle = c.used ? 'rgba(253,224,71,.35)' : '#facc15';
        for (let k = 0; k < 3; k++) {
          const x = c.a + 10 + k * 18, X = sx(x), Y = sy(baseH(x)) - 3 * cam.z;
          ctx.beginPath(); ctx.moveTo(X, Y - 8 * cam.z); ctx.lineTo(X + 10 * cam.z, Y - 3 * cam.z); ctx.lineTo(X, Y + 2 * cam.z); ctx.closePath(); ctx.fill();
        }
      } else if (c.type === 'puddle') {
        ctx.fillStyle = 'rgba(59,130,246,.6)';
        ctx.beginPath();
        const m = c.a + c.L / 2;
        ctx.ellipse(sx(m), sy(baseH(m)), c.L / 2 * cam.z, 6 * cam.z, Math.atan(-baseS(m)), 0, Math.PI * 2);
        ctx.fill();
      }
      // コイン
      for (const k of c.coins) {
        if (k.got) continue;
        const X = sx(k.x), Y = sy(baseH(k.x) + k.dy);
        if (X < -20 || X > W + 20) continue;
        const r = 9 * cam.z, wob = Math.abs(Math.cos(performance.now() / 300 + k.x));
        ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.ellipse(X, Y, r * (0.35 + 0.65 * wob), r, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
  }

  function drawSling() {
    const X = sx(0), Y = sy(0), z = cam.z;
    ctx.fillStyle = '#7c4a1e';
    ctx.fillRect(X - 4 * z, Y - 60 * z, 8 * z, 60 * z);
    ctx.fillRect(X - 16 * z, Y - 80 * z, 6 * z, 24 * z);
    ctx.fillRect(X + 10 * z, Y - 80 * z, 6 * z, 24 * z);
    ctx.fillRect(X - 16 * z, Y - 60 * z, 32 * z, 6 * z);
    if (state === 'aim') {
      const pull = aim.pow * 46;
      const cx = car.x - Math.cos(aim.ang) * pull, cy = car.y - Math.sin(aim.ang) * pull;
      ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 3 * z;
      ctx.beginPath(); ctx.moveTo(X - 13 * z, Y - 78 * z); ctx.lineTo(sx(cx - 12), sy(cy + 10)); ctx.lineTo(X + 13 * z, Y - 78 * z); ctx.stroke();
    }
  }

  function drawCar() {
    let x = car.x, y = car.y;
    if (state === 'aim') { const pull = aim.pow * 46; x -= Math.cos(aim.ang) * pull; y -= Math.sin(aim.ang) * pull; }
    const z = cam.z, X = sx(x), Y = sy(y);
    ctx.save();
    ctx.translate(X, Y);
    ctx.rotate(-car.rot);
    ctx.scale(z, z);
    if (boosting && fuel > 0 && state === 'ride') {
      ctx.fillStyle = Math.random() < 0.5 ? '#fb923c' : '#fde047';
      ctx.beginPath(); ctx.moveTo(-20, -9); ctx.lineTo(-34 - Math.random() * 12, -6); ctx.lineTo(-20, -3); ctx.fill();
    }
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-19, -18, 38, 12, 4) : ctx.rect(-19, -18, 38, 12); ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.moveTo(-8, -18); ctx.lineTo(-4, -26); ctx.lineTo(8, -26); ctx.lineTo(12, -18); ctx.fill();
    ctx.fillStyle = '#7dd3fc'; ctx.fillRect(-3, -24, 10, 5);
    ctx.fillStyle = '#fff'; ctx.fillRect(14, -15, 4, 3);
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-14, -26); ctx.lineTo(-17, -36); ctx.stroke(); // アンテナ
    for (const wx of [-11, 11]) {
      ctx.save(); ctx.translate(wx, -6); ctx.rotate(-car.wheel);
      ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.moveTo(0, -4); ctx.lineTo(0, 4); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawAim() {
    if (state !== 'aim' || aim.pow < 0.02) return;
    const v = launchSpeed(aim.pow);
    let x = 0, y = 66, vx = Math.cos(aim.ang) * v, vy = Math.sin(aim.ang) * v;
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    for (let i = 0; i < 26; i++) {
      for (let k = 0; k < 4; k++) { vy -= G * 0.012; x += vx * 0.012; y += vy * 0.012; }
      if (y < groundH(x)) break;
      ctx.beginPath(); ctx.arc(sx(x), sy(y), Math.max(1.5, (3.5 - i * 0.08) * cam.z), 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('パワー ' + Math.round(aim.pow * 100) + '%　角度 ' + Math.round(aim.ang * 180 / Math.PI) + '°', W / 2, H - 16);
  }

  function draw() {
    if (!car) { // タイトル用の背景
      car = { x: 0, y: 66, vx: 0, vy: 0, ground: false, rot: 0, wheel: 0 };
      cam = { x: -W * 0.3, y: 0, z: 1 }; particles = []; popups = [];
    }
    drawBackground();
    drawGround();
    drawSling();
    drawAim();
    for (const p of particles) { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 3 * cam.z + 1, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    drawCar();
    ctx.textAlign = 'center';
    for (const p of popups) { ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.c; ctx.font = 'bold 18px system-ui'; ctx.fillText(p.t, sx(p.x), sy(p.y)); }
    ctx.globalAlpha = 1;
    if (state === 'ride') {
      const z = zoneOf(car.x);
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'left';
      ctx.fillText('エリア: ' + z.name, 10, H - 12);
      if (car.y - groundH(car.x) > 40) { ctx.textAlign = 'right'; ctx.fillText('高さ ' + Math.round((car.y - groundH(car.x)) / PX_PER_M) + 'm', W - 10, H - 12); }
    }
  }

  // ---------- ループ ----------
  let last = performance.now(), acc = 0;
  function frame(now) {
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state === 'aim' && aim.keyCharge) {
      aim.pow += aim.dir * dt * 0.9;
      if (aim.pow >= 1) { aim.pow = 1; aim.dir = -1; } else if (aim.pow <= 0.05) { aim.pow = 0.05; aim.dir = 1; }
    }
    if (state === 'aim') {
      if (keys.ArrowUp || keys.ArrowLeft) aim.ang = Math.min(1.3, aim.ang + dt * 0.9);
      if (keys.ArrowDown || keys.ArrowRight) aim.ang = Math.max(0.09, aim.ang - dt * 0.9);
      if (keys.ArrowUp || keys.ArrowDown || keys.ArrowLeft || keys.ArrowRight) aim.pow = Math.max(aim.pow, aim.keyCharge ? aim.pow : 0.5);
      car.rot = aim.ang * 0.6;
    }
    if (state === 'ride') {
      if (keys.ArrowUp && !boosting) boosting = true;
      acc += dt;
      while (acc >= DT && state === 'ride') { step(DT); acc -= DT; }
      const target = car.ground ? Math.atan(groundS(car.x)) : Math.atan2(car.vy, Math.max(30, Math.abs(car.vx)));
      car.rot += (target - car.rot) * Math.min(1, dt * 10);
    } else acc = 0;
    // カメラ
    if (car && cam) {
      const gh = groundH(car.x);
      const above = Math.max(0, car.y - gh);
      const tz = Math.max(0.32, Math.min(1, (H * 0.58) / (above + 90)));
      cam.z += (tz - cam.z) * Math.min(1, dt * 3);
      const tx = car.x - W * 0.3 / cam.z;
      cam.x += (tx - cam.x) * (state === 'ride' ? Math.min(1, dt * 8) : 1);
      cam.y += (gh - cam.y) * Math.min(1, dt * 4);
    }
    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 300 * dt; p.life -= dt; }
    particles = particles.filter(p => p.life > 0);
    for (const p of popups) { p.y += 40 * dt; p.life -= dt; }
    popups = popups.filter(p => p.life > 0);
    if (state === 'ride' || state === 'aim') updateHud();
    draw();
    requestAnimationFrame(frame);
  }

  new ResizeObserver(resize).observe(wrap);
  resize();
  updateHud();
  requestAnimationFrame(frame);
})();

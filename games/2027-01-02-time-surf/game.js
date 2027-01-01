(() => {
  'use strict';
  const KEY = 'dmg-time-surf-best';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const wrap = document.getElementById('wrap');
  const $ = (id) => document.getElementById(id);
  const elDist = $('dist'), elScore = $('score'), elBest = $('best');
  const elCharges = $('charges'), elCoins = $('coins'), elStatus = $('status');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), btn = $('start');

  let best = 0;
  try { best = parseInt(localStorage.getItem(KEY), 10) || 0; } catch (e) { best = 0; }
  elBest.textContent = best;

  // ---------- 音 ----------
  let ac = null;
  function beep(freq, dur, type, vol, slide) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, ac.currentTime);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, ac.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.08, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + dur);
    } catch (e) { /* 音なしで続行 */ }
  }

  // ---------- 乱数（まきもどしで同じ未来にならないよう、状態に含めない） ----------
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---------- 画面 ----------
  let W = 1, H = 1, dpr = 1, PY = 1;
  function resize() {
    const r = wrap.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    PY = H * 0.76;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);

  // ---------- 状態 ----------
  const MAXC = 3, PR = 0.035; // プレイヤー半径（画面幅比）
  let mode = 'title';          // title / play / rewind / over
  let s;                       // まきもどし対象の状態
  let history = [], rewindLeft = 0, invuln = 0, charges = MAXC;
  let targetX = 0.5, keyDir = 0, frame = 0, statusTimer = 0, shake = 0;
  let particles = [];

  function newState() {
    return {
      x: 0.5, vx: 0, tilt: 0, dist: 0, speed: 0.55, t: 0,
      coins: 0, bonus: 0, obs: [], nextRow: 1.2, rowN: 0, trail: []
    };
  }
  function clone(st) {
    return {
      x: st.x, vx: st.vx, tilt: st.tilt, dist: st.dist, speed: st.speed, t: st.t,
      coins: st.coins, bonus: st.bonus, nextRow: st.nextRow, rowN: st.rowN,
      obs: st.obs.map((o) => Object.assign({}, o)),
      trail: st.trail.slice()
    };
  }
  const score = () => Math.floor(s.dist * 10) + s.coins * 10 + s.bonus;

  // ---------- 障害物の生成 ----------
  function spawnRow() {
    const y = s.nextRow;
    const lvl = Math.min(s.dist / 120, 1);
    s.rowN++;
    const kind = Math.random();
    if (s.rowN % 22 === 0) {
      s.obs.push({ k: 'glass', x: rnd(0.15, 0.85), y, r: 0.035, got: false });
    } else if (kind < 0.42) {
      // 岩の列（すき間を1つ空ける）
      const n = 2 + Math.floor(Math.random() * (2 + lvl * 2));
      const gap = rnd(0.15, 0.85), gw = 0.24 - lvl * 0.06;
      for (let i = 0; i < n; i++) {
        let x = rnd(0.06, 0.94);
        if (Math.abs(x - gap) < gw) x = gap + (x < gap ? -gw : gw);
        if (x < 0.04 || x > 0.96) continue;
        s.obs.push({ k: 'rock', x, y: y + rnd(-0.05, 0.05), r: rnd(0.04, 0.065), seed: Math.random() * 9 });
      }
      if (Math.random() < 0.5) s.obs.push({ k: 'coin', x: gap, y: y, r: 0.025, got: false });
    } else if (kind < 0.66) {
      // 左右にゆれるブイ
      s.obs.push({ k: 'buoy', bx: rnd(0.3, 0.7), amp: rnd(0.15, 0.3), ph: rnd(0, 6.28),
        w: rnd(1.2, 2) + lvl, y, r: 0.035, x: 0.5 });
    } else if (kind < 0.8 && s.dist > 15) {
      // うず潮（近づくと吸いこまれる）
      s.obs.push({ k: 'whirl', x: rnd(0.2, 0.8), y, r: 0.05, pull: 0.11 });
    } else {
      // コインのカーブ
      const cx = rnd(0.2, 0.8), a = rnd(0.1, 0.2), ph = rnd(0, 6.28);
      for (let i = 0; i < 6; i++) {
        s.obs.push({ k: 'coin', x: Math.min(0.92, Math.max(0.08, cx + a * Math.sin(ph + i * 0.7))), y: y + i * 0.09, r: 0.025, got: false });
      }
    }
    s.nextRow += rnd(0.42, 0.6) - lvl * 0.14;
  }

  // ---------- 入力 ----------
  function toX(e) {
    const r = cv.getBoundingClientRect();
    return Math.min(0.97, Math.max(0.03, (e.clientX - r.left) / r.width));
  }
  let dragging = false, lastPX = 0;
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (mode !== 'play' && mode !== 'rewind') return;
    dragging = true; lastPX = toX(e);
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  });
  cv.addEventListener('pointermove', (e) => {
    if (mode !== 'play') return;
    const px = toX(e);
    if (e.pointerType === 'mouse' && !dragging) { targetX = px; return; }
    if (!dragging) return;
    // 相対移動（指でボードを隠さない）
    targetX = Math.min(0.97, Math.max(0.03, targetX + (px - lastPX) * 1.4));
    lastPX = px;
  });
  const up = () => { dragging = false; };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { keyDir = -1; e.preventDefault(); }
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keyDir = 1; e.preventDefault(); }
    else if ((e.key === 'Enter' || e.key === ' ') && (mode === 'title' || mode === 'over')) { e.preventDefault(); start(); }
  });
  window.addEventListener('keyup', (e) => {
    if (['ArrowLeft', 'a', 'A'].includes(e.key) && keyDir < 0) keyDir = 0;
    if (['ArrowRight', 'd', 'D'].includes(e.key) && keyDir > 0) keyDir = 0;
  });
  btn.addEventListener('click', start);

  function start() {
    resize();
    s = newState();
    history = []; charges = MAXC; invuln = 1; rewindLeft = 0; particles = [];
    targetX = 0.5; frame = 0;
    while (s.nextRow < s.dist + 3) spawnRow();
    mode = 'play';
    overlay.classList.add('hide');
    beep(523, 0.12, 'triangle', 0.08); setTimeout(() => beep(784, 0.15, 'triangle', 0.08), 90);
    setStatus('GO!', 0.8);
    updateHUD();
  }

  function setStatus(t, sec) { elStatus.textContent = t; statusTimer = sec; }

  function updateHUD() {
    elDist.textContent = Math.floor(s.dist * 10) + 'm';
    elScore.textContent = score();
    elCoins.textContent = s.coins;
    elCharges.textContent = charges > 0 ? '⏳'.repeat(charges) + '・'.repeat(MAXC - charges) : 'なし！';
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = rnd(40, 160);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.4, 0.8), color });
    }
  }

  // ---------- 更新 ----------
  const DT = 1 / 60;
  function step() {
    s.t += DT;
    const lvl = Math.min(s.dist / 120, 1);
    s.speed = 0.55 + lvl * 0.75 + Math.min(s.dist / 400, 0.3);
    s.dist += s.speed * DT;

    if (keyDir) targetX = Math.min(0.97, Math.max(0.03, targetX + keyDir * 1.1 * DT));
    // うず潮の吸いこみ
    let pull = 0;
    for (const o of s.obs) {
      if (o.k !== 'whirl') continue;
      const dy = o.y - s.dist, dx = o.x - s.x;
      const d = Math.hypot(dx, dy);
      if (d < 0.28) pull += Math.sign(dx) * (0.28 - d) * 1.6;
    }
    const prevX = s.x;
    s.x += (targetX - s.x) * Math.min(1, DT * 12) + pull * DT;
    s.x = Math.min(0.97, Math.max(0.03, s.x));
    s.vx = (s.x - prevX) / DT;
    s.tilt += (Math.max(-1, Math.min(1, s.vx / 1.5)) - s.tilt) * 0.2;

    if (frame % 2 === 0) {
      s.trail.push({ x: s.x, y: s.dist });
      if (s.trail.length > 40) s.trail.shift();
    }

    while (s.nextRow < s.dist + 3) spawnRow();
    s.obs = s.obs.filter((o) => o.y > s.dist - 0.6);

    for (const o of s.obs) {
      if (o.k === 'buoy') o.x = o.bx + o.amp * Math.sin(o.ph + s.t * o.w);
      const dy = o.y - s.dist, dx = o.x - s.x;
      const d = Math.hypot(dx, dy);
      if ((o.k === 'coin' || o.k === 'glass') && !o.got && d < o.r + PR + 0.01) {
        o.got = true;
        if (o.k === 'coin') { s.coins++; beep(1320, 0.08, 'square', 0.04); }
        else {
          if (charges < MAXC) { charges++; setStatus('⏳ +1', 0.8); } else { s.bonus += 100; setStatus('+100', 0.8); }
          beep(660, 0.1, 'triangle', 0.08); setTimeout(() => beep(990, 0.18, 'triangle', 0.08), 80);
        }
        burst(o.x * W, PY, o.k === 'coin' ? '#ffd86b' : '#a8fff3', 10);
      } else if ((o.k === 'rock' || o.k === 'buoy' || o.k === 'whirl') && invuln <= 0) {
        const hitR = o.k === 'whirl' ? o.r * 0.55 : o.r * 0.85;
        if (d < hitR + PR) { crash(o); return; }
        // ニアミス
        if (!o.near && dy < 0 && dy > -0.05 && Math.abs(dx) < hitR + PR + 0.05 && o.k !== 'whirl') {
          o.near = true; s.bonus += 5; setStatus('ニアミス +5', 0.5); beep(880, 0.05, 'sine', 0.04);
        }
      }
    }

    // 履歴（3フレームに1回、約4秒分）
    if (frame % 3 === 0) {
      history.push(clone(s));
      if (history.length > 80) history.shift();
    }
  }

  function crash(o) {
    shake = 0.35;
    burst(s.x * W, PY, '#ffffff', 24);
    beep(140, 0.3, 'sawtooth', 0.1, 60);
    if (charges > 0 && history.length > 5) {
      charges--;
      mode = 'rewind';
      rewindLeft = Math.min(history.length - 1, 50); // 約2.5秒もどる
      dragging = false;
      setStatus('◀◀ まきもどし', 2);
      beep(900, 0.7, 'sine', 0.06, 200);
    } else {
      gameOver();
    }
    updateHUD();
  }

  function gameOver() {
    mode = 'over';
    const sc = score();
    let rec = false;
    if (sc > best) {
      best = sc; rec = true;
      try { localStorage.setItem(KEY, String(best)); } catch (e) { /* 保存できなくても続行 */ }
    }
    elBest.textContent = best;
    setTimeout(() => {
      ovTitle.innerHTML = 'ワイプアウト！';
      ovText.innerHTML = `きょり <b class="hl">${Math.floor(s.dist * 10)}m</b>・コイン <b class="hl">${s.coins}</b><br>スコア <b class="hl">${sc}</b>` +
        (rec ? '<br><b class="ok">ハイスコア更新！</b>' : `<br>ベスト ${best}`);
      btn.textContent = 'もう一度';
      overlay.classList.remove('hide');
    }, 700);
  }

  function rewindStep() {
    // 1フレームで2つずつ過去へ
    for (let i = 0; i < 2 && rewindLeft > 0; i++) {
      history.pop(); rewindLeft--;
    }
    s = clone(history[history.length - 1]);
    if (rewindLeft <= 0) {
      mode = 'play';
      invuln = 1.4;
      targetX = s.x;
      setStatus('もう一度！', 1);
      beep(600, 0.12, 'triangle', 0.08);
    }
  }

  // ---------- 描画 ----------
  const sy = (wy) => PY - (wy - s.dist) * W;

  function drawSea(t, dist) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0f6d92'); g.addColorStop(1, '#21a6c4');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 波の線
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2;
    const sp = W * 0.16;
    const off = (dist * W) % sp;
    for (let y = -sp + off; y < H + sp; y += sp) {
      const row = Math.round((y - off) / sp - dist * W / sp);
      ctx.beginPath();
      for (let x = -10; x <= W + 10; x += 10) {
        const yy = y + Math.sin(x / 38 + row * 1.7 + t * 1.5) * 5;
        if (x === -10) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // 岸（左右）
    ctx.fillStyle = '#f2d99b';
    for (const side of [0, 1]) {
      ctx.beginPath();
      ctx.moveTo(side ? W : 0, 0);
      for (let y = 0; y <= H; y += 12) {
        const wy = s ? s.dist + (PY - y) / W : 0;
        const w = 6 + 5 * Math.sin(wy * 9 + side * 2) + 3 * Math.sin(wy * 23);
        ctx.lineTo(side ? W - w : w, y);
      }
      ctx.lineTo(side ? W : 0, H); ctx.closePath(); ctx.fill();
    }
  }

  function drawRock(o, x, y, r) {
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.3, r * 1.25, r * 0.7, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#5b6673';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * 6.28, rr = r * (0.85 + 0.18 * Math.sin(o.seed + i * 2.3));
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.85;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8391a0';
    ctx.beginPath(); ctx.ellipse(x - r * 0.25, y - r * 0.3, r * 0.45, r * 0.3, -0.4, 0, 6.28); ctx.fill();
  }

  function drawObs(t) {
    for (const o of s.obs) {
      const x = o.x * W, y = sy(o.y), r = o.r * W;
      if (y < -60 || y > H + 60) continue;
      if (o.k === 'rock') drawRock(o, x, y, r);
      else if (o.k === 'buoy') {
        ctx.fillStyle = 'rgba(255,255,255,.3)';
        ctx.beginPath(); ctx.ellipse(x, y + r * 0.4, r * 1.3, r * 0.6, 0, 0, 6.28); ctx.fill();
        ctx.fillStyle = '#ff5a4e'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.28); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(x - r, y - r * 0.2, r * 2, r * 0.4);
        ctx.fillStyle = '#ffe36b'; ctx.beginPath(); ctx.arc(x, y - r * 0.9, r * 0.25, 0, 6.28); ctx.fill();
      } else if (o.k === 'whirl') {
        ctx.save(); ctx.translate(x, y);
        for (let i = 0; i < 4; i++) {
          ctx.strokeStyle = `rgba(230,255,255,${0.55 - i * 0.1})`; ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, r * (0.4 + i * 0.45), t * 4 + i, t * 4 + i + 4.2);
          ctx.stroke();
        }
        ctx.fillStyle = '#083d57'; ctx.beginPath(); ctx.arc(0, 0, r * 0.35, 0, 6.28); ctx.fill();
        ctx.restore();
      } else if (o.k === 'coin' && !o.got) {
        const sx = Math.abs(Math.cos(t * 4 + o.y * 5));
        ctx.fillStyle = '#ffcc33';
        ctx.beginPath(); ctx.ellipse(x, y, r * Math.max(0.25, sx), r, 0, 0, 6.28); ctx.fill();
        ctx.strokeStyle = '#c98a00'; ctx.lineWidth = 2; ctx.stroke();
      } else if (o.k === 'glass' && !o.got) {
        const bob = Math.sin(t * 3) * 4;
        ctx.save(); ctx.translate(x, y + bob);
        ctx.fillStyle = 'rgba(168,255,243,.3)'; ctx.beginPath(); ctx.arc(0, 0, r * 1.5, 0, 6.28); ctx.fill();
        ctx.fillStyle = '#7a4a1e'; ctx.fillRect(-r * 0.8, -r, r * 1.6, r * 0.22); ctx.fillRect(-r * 0.8, r * 0.78, r * 1.6, r * 0.22);
        ctx.fillStyle = '#e9fbff';
        ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.78); ctx.lineTo(r * 0.6, -r * 0.78); ctx.lineTo(0, 0);
        ctx.lineTo(r * 0.6, r * 0.78); ctx.lineTo(-r * 0.6, r * 0.78); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd86b';
        ctx.beginPath(); ctx.moveTo(-r * 0.35, r * 0.78); ctx.lineTo(r * 0.35, r * 0.78); ctx.lineTo(0, r * 0.3); ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawPlayer() {
    // 航跡
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineCap = 'round';
    for (let i = 1; i < s.trail.length; i++) {
      const a = s.trail[i - 1], b = s.trail[i];
      ctx.lineWidth = 2 + i / s.trail.length * 7;
      ctx.globalAlpha = i / s.trail.length * 0.8;
      ctx.beginPath(); ctx.moveTo(a.x * W, sy(a.y)); ctx.lineTo(b.x * W, sy(b.y)); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const x = s.x * W, r = PR * W;
    if (invuln > 0 && Math.floor(invuln * 10) % 2 === 0) ctx.globalAlpha = 0.45;
    ctx.save(); ctx.translate(x, PY); ctx.rotate(s.tilt * 0.35);
    // ボード
    ctx.fillStyle = '#fff7e0';
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.75, r * 1.9, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#ff7a45'; ctx.fillRect(-r * 0.12, -r * 1.7, r * 0.24, r * 3.4);
    // 人（上から）
    ctx.fillStyle = '#1d3b5c'; ctx.beginPath(); ctx.ellipse(0, r * 0.2, r * 0.6, r * 0.42, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#ffcf9e'; ctx.beginPath(); ctx.arc(0, -r * 0.35, r * 0.38, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#4a2c18'; ctx.beginPath(); ctx.arc(0, -r * 0.42, r * 0.34, Math.PI, 0); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawParticles(dt) {
    for (const p of particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color; ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    particles = particles.filter((p) => p.life > 0);
  }

  function drawRewindFx(t) {
    ctx.fillStyle = 'rgba(120,60,200,.22)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    for (let y = (t * 300) % 6; y < H; y += 6) ctx.fillRect(0, y, W, 2);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.font = 'bold 44px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('◀◀', W / 2, H * 0.42);
  }

  function drawTitleBg(t) {
    s = s || newState();
    drawSea(t, t * 0.3);
  }

  // ---------- ループ ----------
  let last = performance.now(), acc = 0, clock = 0;
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    clock += dt;
    if (W <= 1) resize();
    if (mode === 'play') {
      acc += dt;
      while (acc >= DT && mode === 'play') { step(); frame++; acc -= DT; }
      if (invuln > 0) invuln -= dt;
      if (frame % 6 === 0) updateHUD();
    } else if (mode === 'rewind') {
      rewindStep(); acc = 0;
    }
    if (statusTimer > 0) { statusTimer -= dt; if (statusTimer <= 0) elStatus.textContent = ''; }

    ctx.save();
    if (shake > 0) { shake -= dt; ctx.translate(rnd(-5, 5) * shake * 3, rnd(-5, 5) * shake * 3); }
    if (mode === 'title') drawTitleBg(clock);
    else {
      drawSea(s.t, s.dist);
      drawObs(s.t);
      drawPlayer();
      drawParticles(dt);
      if (mode === 'rewind') drawRewindFx(clock);
    }
    ctx.restore();
    requestAnimationFrame(loop);
  }
  resize();
  requestAnimationFrame(loop);
})();

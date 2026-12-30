(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const sheetEl = document.getElementById('sheet');
  const scoreEl = document.getElementById('score');
  const frameEl = document.getElementById('frame');
  const bestEl = document.getElementById('best');
  const hintEl = document.getElementById('hint');
  const BEST_KEY = 'strike-lane-best';

  // ---- world constants (lane units: width 100) ----
  const Y = 360, BALL_Y = 332, HEAD_Y = 98, ROW_DY = 25, PIN_DX = 29;
  const PIN_R = 5.6, BALL_R = 10.5, PIT_Y = 8, FOUL_Y = 346;

  let best = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch (e) { best = 0; }
  bestEl.textContent = best;

  // ---- layout / projection ----
  let W = 0, H = 0, DPR = 1, cx = 0, top = 0, sN = 3, sF = 1.5, kV = 0.8;
  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(200, r.width); H = Math.max(240, r.height);
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const avail = H - 44 - 13 * Math.min(W * 0.74, H * 0.5) / 100;
    let wNear = Math.min(W * 0.74, avail * 0.52);
    sN = wNear / 100; sF = sN * 0.5;
    kV = Math.min(1, avail / (Y * (sN + sF) / 2));
    const total = kV * Y * (sN + sF) / 2;
    const head = 26 * sF;
    cx = W / 2; top = head + Math.max(4, (H - 34 - total - head) / 2);
  }
  const sAt = y => sF + (sN - sF) * (y / Y);
  const syAt = y => top + kV * (sF * y + (sN - sF) * y * y / (2 * Y));
  const sxAt = (x, y) => cx + (x - 50) * sAt(y);

  // ---- audio ----
  let ac = null;
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }
  function tone(f, d, type, vol, delay) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + (delay || 0);
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.02);
  }
  let noiseBuf = null;
  function noise(d, freq, vol, q) {
    const a = audio(); if (!a) return null;
    if (!noiseBuf) {
      noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    }
    const s = a.createBufferSource(); s.buffer = noiseBuf;
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
    const g = a.createGain(); const t = a.currentTime;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(f).connect(g).connect(a.destination); s.start(t); s.stop(t + d + 0.05);
    return s;
  }
  let lastClack = 0;
  function clack(power) {
    const now = performance.now(); if (now - lastClack < 28) return; lastClack = now;
    noise(0.09, 1800 + Math.random() * 1500, Math.min(0.35, 0.06 + power * 0.004), 3);
  }
  function rollSound() {
    const a = audio(); if (!a) return;
    if (!noiseBuf) noise(0.01, 100, 0.0001);
    const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
    const g = a.createGain(); const t = a.currentTime;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.28, t + 0.15);
    g.gain.linearRampToValueAtTime(0.18, t + 1.2); g.gain.linearRampToValueAtTime(0.0001, t + 1.7);
    s.connect(f).connect(g).connect(a.destination); s.start(t); s.stop(t + 1.8);
  }

  // ---- game state ----
  let state = 'title';
  let rolls = [];          // flat rolls
  let frames = [];         // per-frame arrays of pins knocked
  let fi = 0;              // frame index
  let pins = [], ball = null;
  let aimX = 50, aimSpin = 0, kbUsed = false;
  let rollT = 0, settleT = 0, sweepT = 0, msg = null, parts = [], standingBefore = 10;

  function rackPins() {
    pins = [];
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i <= row; i++) {
        const x = 50 + (i - row / 2) * PIN_DX, y = HEAD_Y - row * ROW_DY;
        pins.push({ x, y, ox: x, oy: y, vx: 0, vy: 0, down: false, gone: false, ang: 0, spin: 0, fall: 0 });
      }
    }
  }
  function newBall() {
    ball = { x: aimX, y: BALL_Y, vx: 0, vy: 0, spin: 0, gutter: false, hit: false, rot: 0, live: false, gone: false };
  }
  function standingCount() { return pins.filter(p => !p.down && !p.gone).length; }

  function start() {
    audio();
    rolls = []; frames = [[]]; fi = 0; aimX = 50; aimSpin = 0;
    rackPins(); newBall(); parts = []; msg = null;
    state = 'aim'; overlay.classList.add('hide'); hintEl.style.display = '';
    renderSheet();
  }

  function throwBall(speed, angle, spin) {
    if (state !== 'aim') return;
    ball.vx = Math.sin(angle) * speed; ball.vy = -Math.cos(angle) * speed;
    ball.spin = spin; ball.live = true;
    standingBefore = standingCount();
    state = 'roll'; rollT = 0; settleT = 0; hintEl.style.display = 'none';
    rollSound();
  }

  // ---- physics ----
  function collide(a, b, ra, rb, ma, mb, e) {
    const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, rr = ra + rb;
    if (d2 >= rr * rr || d2 === 0) return 0;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = rr - d;
    const tm = ma + mb;
    a.x -= nx * ov * (mb / tm); a.y -= ny * ov * (mb / tm);
    b.x += nx * ov * (ma / tm); b.y += ny * ov * (ma / tm);
    const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rv >= 0) return 0;
    const j = -(1 + e) * rv / (1 / ma + 1 / mb);
    a.vx -= j * nx / ma; a.vy -= j * ny / ma;
    b.vx += j * nx / mb; b.vy += j * ny / mb;
    return -rv;
  }
  function knock(p, power) {
    if (!p.down) { p.down = true; p.ang = Math.atan2(p.vy, p.vx); p.spin = (Math.random() - 0.5) * 14; }
    if (power > 6) clack(power);
  }
  function step(dt) {
    // ball
    if (ball.live && !ball.gone) {
      const ramp = Math.max(0, Math.min(1, (BALL_Y - ball.y) / (BALL_Y - HEAD_Y)));
      if (!ball.gutter && !ball.hit && ball.y > HEAD_Y - 10) ball.vx += ball.spin * 110 * ramp * dt;
      ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      const sp = Math.hypot(ball.vx, ball.vy);
      ball.rot += sp * dt / BALL_R;
      const fr = Math.exp(-0.12 * dt); ball.vx *= fr; ball.vy *= fr;
      if (!ball.gutter && !ball.hit && (ball.x < 0 || ball.x > 100) && ball.y > PIT_Y + 30) {
        ball.gutter = true; ball.vx = 0; ball.x = ball.x < 50 ? -6 : 106;
        if (state === 'roll') noise(0.3, 300, 0.2, 1);
      }
      if (ball.hit) {
        if (ball.x < -6) { ball.x = -6; ball.vx = Math.abs(ball.vx) * 0.3; }
        if (ball.x > 106) { ball.x = 106; ball.vx = -Math.abs(ball.vx) * 0.3; }
      }
      if (ball.y < PIT_Y - 4) { ball.gone = true; noise(0.35, 120, 0.3, 0.7); }
    }
    // pins
    for (const p of pins) {
      if (p.gone) continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const fr = Math.exp(-(p.down ? 2.6 : 4) * dt); p.vx *= fr; p.vy *= fr;
      if (p.down) { p.ang += p.spin * dt; p.spin *= Math.exp(-1.5 * dt); p.fall = Math.min(1, p.fall + dt * 6); }
      if (p.x < -10) { p.x = -10; p.vx = Math.abs(p.vx) * 0.5; knock(p, 0); }
      if (p.x > 110) { p.x = 110; p.vx = -Math.abs(p.vx) * 0.5; knock(p, 0); }
      if (p.x < 0 || p.x > 100) knock(p, 0);
      if (p.y < PIT_Y) { p.gone = true; p.down = true; }
      if (p.y > HEAD_Y + 60) { p.vy = -Math.abs(p.vy) * 0.3; }
      if (!p.down && Math.hypot(p.x - p.ox, p.y - p.oy) > 3.5) knock(p, 0);
    }
    // ball vs pins
    if (ball.live && !ball.gone && !ball.gutter) {
      for (const p of pins) {
        if (p.gone) continue;
        const pw = collide(ball, p, BALL_R, p.down ? PIN_R * 1.25 : PIN_R, 6, 1, 0.55);
        if (pw > 0) {
          ball.hit = true; knock(p, pw);
          // a bit of scatter so pins fly sideways like real action
          p.vx += (Math.random() - 0.5) * pw * 0.35;
        }
      }
    }
    // pin vs pin
    for (let i = 0; i < pins.length; i++) {
      const a = pins[i]; if (a.gone) continue;
      for (let j = i + 1; j < pins.length; j++) {
        const b = pins[j]; if (b.gone) continue;
        const pw = collide(a, b, a.down ? PIN_R * 1.25 : PIN_R, b.down ? PIN_R * 1.25 : PIN_R, 1, 1, 0.5);
        if (pw > 7) {
          a.vx += (Math.random() - 0.5) * pw * 0.25; b.vx += (Math.random() - 0.5) * pw * 0.25;
          knock(a, pw); knock(b, pw);
        }
      }
    }
  }

  function moving() {
    if (ball.live && !ball.gone && Math.hypot(ball.vx, ball.vy) > 6 && !(ball.gutter && ball.y < HEAD_Y - 40)) return true;
    return pins.some(p => !p.gone && Math.hypot(p.vx, p.vy) > 4);
  }

  // ---- scoring ----
  function totals() {
    const out = []; let r = 0, sum = 0;
    for (let f = 0; f < 10; f++) {
      if (r >= rolls.length) break;
      if (f < 9) {
        if (rolls[r] === 10) {
          if (rolls.length < r + 3) break;
          sum += 10 + rolls[r + 1] + rolls[r + 2]; r += 1;
        } else {
          if (rolls.length < r + 2) break;
          const two = rolls[r] + rolls[r + 1];
          if (two === 10) { if (rolls.length < r + 3) break; sum += 10 + rolls[r + 2]; }
          else sum += two;
          r += 2;
        }
      } else {
        const fr = frames[9] || [];
        const need = (fr[0] === 10 || (fr[0] + fr[1]) === 10) ? 3 : 2;
        if (fr.length < need) break;
        sum += fr.reduce((s, v) => s + v, 0);
      }
      out.push(sum);
    }
    return out;
  }
  function runningScore() {
    const t = totals(); return t.length ? t[t.length - 1] : 0;
  }
  function marks(f) {
    const fr = frames[f] || [];
    const m = (v) => v === 0 ? '-' : String(v);
    if (f < 9) {
      if (fr[0] === 10) return ['', 'X'];
      const a = fr.length > 0 ? m(fr[0]) : '';
      const b = fr.length > 1 ? (fr[0] + fr[1] === 10 ? '/' : m(fr[1])) : '';
      return [a, b];
    }
    const res = [];
    let fresh = true, prev = 0;
    for (let i = 0; i < 3; i++) {
      if (i >= fr.length) { res.push(''); continue; }
      const v = fr[i];
      if (fresh) {
        res.push(v === 10 ? 'X' : m(v));
        if (v === 10) { fresh = true; } else { fresh = false; prev = v; }
      } else {
        res.push(prev + v === 10 ? '/' : m(v));
        fresh = true;
      }
    }
    return res;
  }
  function renderSheet() {
    const t = totals();
    let html = '';
    for (let f = 0; f < 10; f++) {
      const mk = marks(f);
      const cls = 'f' + (f === 9 ? ' last' : '') + (f === fi && state !== 'over' && state !== 'title' ? ' cur' : '');
      html += `<div class="${cls}"><div class="n">${f + 1}</div><div class="r">` +
        mk.map(s => `<i class="${s === 'X' ? 'x' : s === '/' ? 's' : ''}">${s}</i>`).join('') +
        `</div><div class="t">${t[f] !== undefined ? t[f] : ''}</div></div>`;
    }
    sheetEl.innerHTML = html;
    scoreEl.textContent = runningScore();
    frameEl.textContent = Math.min(10, fi + 1) + '/10';
  }

  function showMsg(text, color, big) {
    msg = { text, color: color || '#fff', t: 0, big: !!big };
  }
  function confetti() {
    const cols = ['#ff4fa3', '#ffd23f', '#7ee8ff', '#9dff7a', '#ffffff'];
    for (let i = 0; i < 70; i++) {
      parts.push({ x: W / 2, y: H * 0.35, vx: (Math.random() - 0.5) * 520, vy: -Math.random() * 420 - 80,
        c: cols[i % cols.length], life: 1.4 + Math.random() * 0.6, r: 2 + Math.random() * 3, a: Math.random() * 6 });
    }
  }

  function endRoll() {
    const left = standingCount();
    const knocked = standingBefore - left;
    const fr = frames[fi];
    fr.push(knocked); rolls.push(knocked);
    let reset = false, nextFrame = false, over = false;
    const firstOfRack = standingBefore === 10;
    if (left === 0 && firstOfRack) {
      showMsg('STRIKE!', '#ff4fa3', true); confetti();
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.16, i * 0.08));
    } else if (left === 0) {
      showMsg('SPARE!', '#7ee8ff', true);
      [587, 880].forEach((f, i) => tone(f, 0.2, 'triangle', 0.15, i * 0.09));
    } else if (knocked === 0) {
      showMsg(ball.gutter ? 'ガター…' : 'ミス…', '#aab', false); tone(196, 0.3, 'sawtooth', 0.06);
    } else {
      showMsg(knocked + '本！', '#ffd23f', false); tone(440 + knocked * 30, 0.12, 'square', 0.06);
    }
    if (fi < 9) {
      if (fr.length === 1 && knocked === 10) nextFrame = true;
      else if (fr.length === 2) nextFrame = true;
      reset = nextFrame;
    } else {
      if (left === 0) reset = true;
      if (fr.length === 3) over = true;
      else if (fr.length === 2 && fr[0] !== 10 && fr[0] + fr[1] < 10) over = true;
    }
    if (nextFrame) { fi++; frames[fi] = []; }
    state = 'sweep'; sweepT = 0;
    pendingReset = reset; pendingOver = over;
    renderSheet();
  }
  let pendingReset = false, pendingOver = false;

  function afterSweep() {
    if (pendingOver) { gameOver(); return; }
    if (pendingReset) rackPins();
    else pins = pins.filter(p => !p.down && !p.gone).map(p => Object.assign(p, { x: p.x, y: p.y, vx: 0, vy: 0 }));
    newBall(); state = 'aim'; hintEl.style.display = '';
    renderSheet();
  }

  function gameOver() {
    state = 'over';
    const s = runningScore();
    let rec = false;
    if (s > best) { best = s; rec = true; try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) {} }
    bestEl.textContent = best;
    renderSheet();
    const strikes = rolls.filter((v, i) => v === 10).length;
    overlay.innerHTML = `<h2>ゲーム終了</h2><div class="big">${s}</div>
      <p>${rec ? '<b class="warn">ハイスコア更新！</b><br>' : ''}ストライク ${strikes} 回 ／ BEST ${best}</p>
      <button id="retry" class="btn" type="button">もう一度</button>
      <a class="link" href="../../">← 一覧へもどる</a>`;
    overlay.classList.remove('hide');
    document.getElementById('retry').addEventListener('click', start);
    tone(392, 0.2, 'triangle', 0.12); tone(523, 0.3, 'triangle', 0.12, 0.15);
  }

  // ---- input ----
  let drag = null;
  function toLocal(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() }; }
  cv.addEventListener('pointerdown', e => {
    if (state !== 'aim') return;
    e.preventDefault(); audio();
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    const p = toLocal(e);
    drag = { pts: [p], id: e.pointerId };
    kbUsed = false; aimSpin = 0;
    ball.x = aimX = clampX(50 + (p.x - cx) / sAt(BALL_Y));
  });
  cv.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = toLocal(e); drag.pts.push(p);
    if (drag.pts.length > 200) drag.pts.splice(1, 1);
    const s = drag.pts[0];
    if (s.y - p.y < 18) { ball.x = aimX = clampX(50 + (p.x - cx) / sAt(BALL_Y)); drag.pts = [p]; }
  });
  const endDrag = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const pts = drag.pts; drag = null;
    if (state !== 'aim' || pts.length < 2) return;
    const s = pts[0], en = pts[pts.length - 1];
    const dxs = en.x - s.x, dys = en.y - s.y, len = Math.hypot(dxs, dys);
    if (-dys < 30) return;
    const dur = Math.max(0.04, (en.t - s.t) / 1000);
    const pxu = sAt(BALL_Y);
    const v = (len / pxu) / dur;
    const speed = Math.max(110, Math.min(290, v * 0.6));
    const angle = Math.max(-0.2, Math.min(0.2, Math.atan2(dxs, -dys) * 0.6));
    const dx = dxs / len, dy = dys / len, nx = -dy, ny = dx;
    let dev = 0;
    for (const p of pts) { const d = (p.x - s.x) * nx + (p.y - s.y) * ny; if (Math.abs(d) > Math.abs(dev)) dev = d; }
    let spin = Math.max(-1, Math.min(1, -dev / len * 3.2));
    if (Math.abs(spin) < 0.1) spin = 0;
    throwBall(speed, angle, spin);
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) drag = null; });
  function clampX(x) { return Math.max(BALL_R - 2, Math.min(100 - BALL_R + 2, x)); }

  const keys = {};
  window.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (state === 'title' || state === 'over')) { e.preventDefault(); start(); return; }
    if (state === 'title' && e.key === ' ') { e.preventDefault(); start(); return; }
    if (state !== 'aim') return;
    if (['ArrowLeft', 'ArrowRight', 'a', 'd', 'A', 'D', ' ', 'ArrowUp'].includes(e.key)) { e.preventDefault(); kbUsed = true; }
    keys[e.key.toLowerCase()] = true;
    if (e.key === 'a' || e.key === 'A') aimSpin = Math.max(-1, +(aimSpin - 0.25).toFixed(2));
    if (e.key === 'd' || e.key === 'D') aimSpin = Math.min(1, +(aimSpin + 0.25).toFixed(2));
    if (e.key === ' ' || e.key === 'ArrowUp') throwBall(215, 0, aimSpin);
  });
  window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
  document.getElementById('start').addEventListener('click', start);

  // ---- drawing ----
  function lanePoly(x0, x1, y0, y1) {
    ctx.beginPath();
    ctx.moveTo(sxAt(x0, y0), syAt(y0)); ctx.lineTo(sxAt(x1, y0), syAt(y0));
    ctx.lineTo(sxAt(x1, y1), syAt(y1)); ctx.lineTo(sxAt(x0, y1), syAt(y1)); ctx.closePath();
  }
  function drawLane() {
    // back wall
    const yb = syAt(0);
    ctx.fillStyle = '#05060f'; ctx.fillRect(sxAt(-16, 0), yb - 34 * sF, (132) * sF, 34 * sF);
    ctx.fillStyle = '#ff4fa3'; ctx.fillRect(sxAt(-16, 0), yb - 34 * sF, 132 * sF, 3);
    // gutters
    lanePoly(-14, 0, 0, Y); ctx.fillStyle = '#23263f'; ctx.fill();
    lanePoly(100, 114, 0, Y); ctx.fill();
    // lane
    lanePoly(0, 100, 0, Y);
    const g = ctx.createLinearGradient(0, syAt(0), 0, syAt(Y));
    g.addColorStop(0, '#b77a43'); g.addColorStop(0.35, '#d9a066'); g.addColorStop(1, '#e8b980');
    ctx.fillStyle = g; ctx.fill();
    // pit
    lanePoly(-14, 114, 0, PIT_Y); ctx.fillStyle = '#0a0b16'; ctx.fill();
    // boards
    ctx.strokeStyle = 'rgba(110,60,20,.22)'; ctx.lineWidth = 1;
    for (let b = 1; b < 20; b++) {
      const x = b * 5; ctx.beginPath(); ctx.moveTo(sxAt(x, PIT_Y), syAt(PIT_Y)); ctx.lineTo(sxAt(x, Y), syAt(Y)); ctx.stroke();
    }
    // shine
    lanePoly(30, 70, PIT_Y, Y); ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fill();
    // arrows
    ctx.fillStyle = '#7a3b1a';
    for (let i = -3; i <= 3; i++) {
      const ay = 250 + Math.abs(i) * 7, ax = 50 + i * 12;
      ctx.beginPath(); ctx.moveTo(sxAt(ax, ay - 7), syAt(ay - 7));
      ctx.lineTo(sxAt(ax + 2.2, ay + 2), syAt(ay + 2)); ctx.lineTo(sxAt(ax - 2.2, ay + 2), syAt(ay + 2)); ctx.fill();
    }
    for (let i = -2; i <= 2; i++) {
      const dx = 50 + i * 15, dy = 318; ctx.beginPath();
      ctx.ellipse(sxAt(dx, dy), syAt(dy), 1.2 * sAt(dy), 0.8 * sAt(dy) * kV, 0, 0, Math.PI * 2); ctx.fill();
    }
    // foul line
    ctx.fillStyle = '#1d1f3a'; lanePoly(-14, 114, FOUL_Y, FOUL_Y + 1.6); ctx.fill();
    // pin spots
    ctx.fillStyle = 'rgba(90,40,10,.35)';
    for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) {
      const x = 50 + (i - row / 2) * PIN_DX, y = HEAD_Y - row * ROW_DY;
      ctx.beginPath(); ctx.ellipse(sxAt(x, y), syAt(y), 2 * sAt(y), 1.3 * sAt(y) * kV, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  function drawPin(p) {
    const s = sAt(p.y), x = sxAt(p.x, p.y), y = syAt(p.y);
    if (p.down) {
      ctx.save(); ctx.translate(x, y - PIN_R * s * 0.6); ctx.rotate(p.ang);
      ctx.globalAlpha = p.gone ? 0 : 1;
      const L = PIN_R * 3.2 * s, R = PIN_R * s;
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, R * 0.6, L * 0.55, R * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f7f7fb'; ctx.beginPath();
      ctx.ellipse(-L * 0.18, 0, L * 0.34, R, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(0, -R * 0.4, L * 0.35, R * 0.8);
      ctx.beginPath(); ctx.arc(L * 0.38, 0, R * 0.62, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8336f'; ctx.fillRect(L * 0.08, -R * 0.45, R * 0.35, R * 0.9); ctx.fillRect(L * 0.2, -R * 0.42, R * 0.25, R * 0.84);
      ctx.restore();
      return;
    }
    const r = PIN_R * s, h = PIN_R * 4.2 * s;
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.1, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    const gr = ctx.createLinearGradient(x - r, 0, x + r, 0);
    gr.addColorStop(0, '#d9dbe8'); gr.addColorStop(0.4, '#ffffff'); gr.addColorStop(1, '#babdd0');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.55, y);
    ctx.quadraticCurveTo(x - r * 1.25, y - h * 0.3, x - r * 0.38, y - h * 0.62);
    ctx.quadraticCurveTo(x - r * 0.25, y - h * 0.72, x - r * 0.5, y - h * 0.86);
    ctx.arc(x, y - h * 0.86, r * 0.5, Math.PI, 0);
    ctx.quadraticCurveTo(x + r * 0.25, y - h * 0.72, x + r * 0.38, y - h * 0.62);
    ctx.quadraticCurveTo(x + r * 1.25, y - h * 0.3, x + r * 0.55, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8336f';
    ctx.fillRect(x - r * 0.36, y - h * 0.7, r * 0.72, h * 0.04);
    ctx.fillRect(x - r * 0.33, y - h * 0.64, r * 0.66, h * 0.04);
  }
  function drawBall() {
    if (!ball || ball.gone) return;
    const s = sAt(ball.y), x = sxAt(ball.x, ball.y), y = syAt(ball.y), r = BALL_R * s * 0.92;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.05, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 1.35, r * 0.1, x, y - r, r * 1.1);
    g.addColorStop(0, '#9ef0ff'); g.addColorStop(0.35, '#3b6cff'); g.addColorStop(1, '#1a1460');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - r, r, 0, Math.PI * 2); ctx.fill();
    // finger holes rotate
    const ph = ball.rot % (Math.PI * 2);
    const vis = Math.cos(ph);
    if (vis > -0.2) {
      ctx.fillStyle = 'rgba(5,5,30,.75)';
      const oy = y - r - Math.sin(ph) * r * 0.55;
      [[-0.22, 0], [0.22, 0], [0, 0.32]].forEach(([hx, hy]) => {
        ctx.beginPath(); ctx.ellipse(x + hx * r, oy + hy * r * vis, r * 0.11, r * 0.11 * Math.max(0.2, vis), 0, 0, Math.PI * 2); ctx.fill();
      });
    }
  }
  function drawAim() {
    if (state !== 'aim') return;
    const sp = kbUsed ? aimSpin : 0;
    ctx.save(); ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
    ctx.beginPath();
    let x = aimX, y = BALL_Y, vx = 0, vy = -215;
    ctx.moveTo(sxAt(x, y), syAt(y));
    for (let i = 0; i < 60 && y > HEAD_Y; i++) {
      const dt = 1 / 60; const ramp = Math.max(0, Math.min(1, (BALL_Y - y) / (BALL_Y - HEAD_Y)));
      vx += sp * 110 * ramp * dt; x += vx * dt; y += vy * dt;
      ctx.lineTo(sxAt(x, y), syAt(y));
    }
    ctx.stroke(); ctx.restore();
    if (kbUsed) {
      ctx.fillStyle = '#fff'; ctx.font = '12px system-ui,sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('曲がり ' + (aimSpin === 0 ? 'なし' : (aimSpin < 0 ? '← ' : '→ ') + Math.round(Math.abs(aimSpin) * 100) + '%'), 10, 18);
    }
  }
  function drawDrag() {
    if (!drag || drag.pts.length < 2) return;
    ctx.strokeStyle = 'rgba(126,232,255,.7)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); drag.pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
  }
  function drawFx(dt) {
    for (const q of parts) {
      q.vy += 600 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt; q.a += dt * 8;
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, q.life)); ctx.fillStyle = q.c;
      ctx.translate(q.x, q.y); ctx.rotate(q.a); ctx.fillRect(-q.r, -q.r * 0.5, q.r * 2, q.r); ctx.restore();
    }
    parts = parts.filter(q => q.life > 0);
    if (msg) {
      msg.t += dt;
      const a = msg.t < 0.2 ? msg.t / 0.2 : Math.max(0, 1 - (msg.t - 1.1) / 0.4);
      const sc = msg.big ? 1 + Math.max(0, 0.4 - msg.t) * 1.5 : 1;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, H * 0.36); ctx.scale(sc, sc);
      ctx.font = `900 ${msg.big ? 46 : 32}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 6; ctx.strokeStyle = '#0b0e1f'; ctx.strokeText(msg.text, 0, 0);
      ctx.fillStyle = msg.color; ctx.fillText(msg.text, 0, 0); ctx.restore();
      if (msg.t > 1.6) msg = null;
    }
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    drawLane();
    drawAim();
    const objs = pins.filter(p => !p.gone).map(p => ({ y: p.y, f: () => drawPin(p) }));
    if (ball && !ball.gone) objs.push({ y: ball.y + 1, f: drawBall });
    objs.sort((a, b) => a.y - b.y).forEach(o => o.f());
    drawDrag();
    drawFx(dt);
  }

  // ---- loop ----
  let last = performance.now();
  function loop(now) {
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state === 'aim') {
      if (keys['arrowleft']) { aimX = clampX(aimX - 60 * dt); ball.x = aimX; }
      if (keys['arrowright']) { aimX = clampX(aimX + 60 * dt); ball.x = aimX; }
    }
    if (state === 'roll' || state === 'sweep' || state === 'aim' || state === 'over') {
      const N = 6;
      if (state === 'roll') for (let i = 0; i < N; i++) step(dt / N);
    }
    if (state === 'roll') {
      rollT += dt;
      const done = (ball.gone || !moving()) && !moving();
      if (done || rollT > 7) { settleT += dt; if (settleT > 0.45 || rollT > 7) endRoll(); }
      else settleT = 0;
    } else if (state === 'sweep') {
      sweepT += dt;
      if (sweepT > 1.3) afterSweep();
    }
    draw(dt);
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  resize(); rackPins(); newBall(); frames = [[]]; renderSheet();
  requestAnimationFrame(loop);

  // expose for tests
  window.__strike = { throwBall: (s, a, sp) => throwBall(s, a, sp), get state() { return state; }, get score() { return runningScore(); }, get frame() { return fi; } };
})();

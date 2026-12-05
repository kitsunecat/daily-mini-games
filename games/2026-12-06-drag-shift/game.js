(() => {
  'use strict';
  const DIST = 201;
  const VMAX = [0, 13, 22, 31, 40, 49];   // m/s at redline per gear
  const ACC = [0, 11, 8.5, 6.5, 5, 4];     // base acceleration per gear
  const ZONE_LO = 0.85, ZONE_HI = 0.97;    // perfect shift zone (rpm ratio)
  const NITRO_T = 1.5, NITRO_MUL = 1.6;
  const KEY = 'drag-shift-best';

  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const roundEl = $('round'), scoreEl = $('score'), bestEl = $('best');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');

  let best = 0;
  try { best = parseInt(localStorage.getItem(KEY), 10) || 0; } catch (e) { best = 0; }
  bestEl.textContent = best;

  let W = 0, H = 0, roadH = 0, dashY = 0;
  let mode = 'title'; // title | race | between | over
  let round = 1, score = 0;
  let R = null; // current race
  let lastT = 0;
  let audio = null;

  function resize() {
    const r = cv.getBoundingClientRect();
    W = r.width; H = r.height;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    roadH = Math.round(H * 0.56);
    dashY = roadH;
  }
  window.addEventListener('resize', resize);

  function rivalTime(n) { return Math.max(7.8, 9.6 - (n - 1) * 0.25); }

  function newRace() {
    R = {
      phase: 'stage', clock: 0, // clock: time since stage start
      lights: 0, goAt: 1.9 + 0.4 + Math.random() * 0.7, goT: -1,
      started: false, react: 0,
      v: 0, x: 0, g: 1, clutch: 0, nitro: 0, nitroUsed: false, limiter: false,
      t: 0, finishT: 0, rx: 0, rT: rivalTime(round), rReact: 0.18 + Math.random() * 0.06, rFinish: 0,
      msg: '', msgCol: '#fff', msgT: 0, perfects: 0, endWait: 0, flames: [], shake: 0
    };
  }

  // ---------- audio ----------
  function initAudio() {
    if (audio) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = new AC();
      const osc = ac.createOscillator(); osc.type = 'sawtooth';
      const osc2 = ac.createOscillator(); osc2.type = 'square';
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      const gain = ac.createGain(); gain.gain.value = 0;
      osc.connect(lp); osc2.connect(lp); lp.connect(gain); gain.connect(ac.destination);
      osc.start(); osc2.start();
      audio = { ac, osc, osc2, gain };
    } catch (e) { audio = null; }
  }
  function engine(rpm, on) {
    if (!audio) return;
    const t = audio.ac.currentTime;
    const f = 45 + rpm * 140;
    audio.osc.frequency.setTargetAtTime(f, t, 0.03);
    audio.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.03);
    audio.gain.gain.setTargetAtTime(on ? 0.05 : 0, t, 0.08);
  }
  function beep(freq, dur, type, vol) {
    if (!audio) return;
    try {
      const ac = audio.ac, o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.06, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
    } catch (e) { /* ignore */ }
  }

  // ---------- input ----------
  function nitroRect() {
    const s = Math.min(W * 0.26, (H - dashY) * 0.36);
    return { x: W - s - 14, y: H - s - 14, w: s, h: s };
  }
  function inRect(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (mode !== 'race') return;
    const b = cv.getBoundingClientRect();
    const p = { x: e.clientX - b.left, y: e.clientY - b.top };
    if (inRect(p, nitroRect())) useNitro(); else tapShift();
  });
  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (mode !== 'race') {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); startBtn.click(); }
      return;
    }
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'Enter') { e.preventDefault(); tapShift(); }
    else if (e.code === 'KeyN' || e.code === 'KeyX') { e.preventDefault(); useNitro(); }
  });

  function say(text, col) { R.msg = text; R.msgCol = col; R.msgT = 1.1; }

  function tapShift() {
    if (R.phase === 'stage') {
      // jumped the start
      R.phase = 'foul'; R.endWait = 1.4;
      say('フライング！', '#ff6a6a'); beep(150, 0.5, 'sawtooth', 0.08);
      return;
    }
    if (R.phase !== 'run') return;
    if (!R.started) {
      R.started = true; R.react = R.clock - R.goT;
      let bonus = 0;
      if (R.react < 0.2) { bonus = 50; say('ロケットスタート！', '#5df08a'); R.v = 2.5; }
      else if (R.react < 0.35) { bonus = 20; say('ナイススタート', '#ffd166'); R.v = 1; }
      else say('スタート', '#ffffff');
      addScore(bonus); beep(660, 0.08, 'square');
      return;
    }
    if (R.g >= 5 || R.clutch > 0) return;
    const r = R.v / VMAX[R.g];
    let pts = 0;
    if (r >= ZONE_HI) { R.clutch = 0.1; say('おそい！', '#ff9a6a'); }
    else if (r >= ZONE_LO) { R.clutch = 0.04; pts = 20; R.perfects++; say('PERFECT!', '#5df08a'); beep(990, 0.09, 'triangle', 0.08); }
    else if (r >= 0.7) { R.clutch = 0.08; pts = 10; say('GOOD', '#ffd166'); }
    else { R.clutch = 0.15; say('はやすぎ…', '#ff9a6a'); }
    R.g++;
    addScore(pts);
    beep(220, 0.05, 'square', 0.05);
  }

  function useNitro() {
    if (R.phase !== 'run' || !R.started || R.nitroUsed) { if (R.phase === 'stage') tapShift(); return; }
    R.nitroUsed = true; R.nitro = NITRO_T; R.shake = 0.3;
    say('NITRO!!', '#5ad8ff'); beep(180, 0.5, 'sawtooth', 0.07);
  }

  function addScore(n) { score += n; scoreEl.textContent = score; }

  // ---------- update ----------
  function rivalPos(t) {
    const tt = t - R.rReact;
    if (tt <= 0) return 0;
    return DIST * Math.pow(tt / (R.rT - R.rReact), 1.55);
  }

  function update(dt) {
    if (!R) return;
    R.clock += dt;
    if (R.msgT > 0) R.msgT -= dt;
    if (R.shake > 0) R.shake -= dt;

    if (R.phase === 'stage') {
      const L = Math.min(3, Math.floor((R.clock - 0.4) / 0.6) + 1);
      if (L > R.lights && R.clock > 0.4) { R.lights = L; beep(440, 0.12, 'square', 0.05); }
      if (R.clock >= R.goAt) { R.phase = 'run'; R.goT = R.clock; beep(880, 0.25, 'square', 0.07); }
      engine(0.25 + Math.random() * 0.05, true);
      return;
    }
    if (R.phase === 'foul') {
      engine(0, false);
      R.endWait -= dt; if (R.endWait <= 0) endRace(false, 'foul');
      return;
    }
    // run / finish
    R.t = R.clock - R.goT;
    R.rx = rivalPos(R.t);
    if (R.rx >= DIST && !R.rFinish) R.rFinish = R.rT;

    if (R.started && R.phase === 'run') {
      if (R.clutch > 0) R.clutch -= dt;
      else {
        const r = R.v / VMAX[R.g];
        R.limiter = r >= ZONE_HI;
        let a = R.limiter ? 0 : ACC[R.g] * (0.45 + 0.55 * r);
        if (R.nitro > 0) { R.nitro -= dt; a = Math.max(a, ACC[R.g] * 0.6) * NITRO_MUL; }
        R.v = Math.min(R.v + a * dt, VMAX[R.g] * (R.nitro > 0 ? 1.0 : 0.98));
      }
      const px = R.x;
      R.x += R.v * dt;
      if (R.x >= DIST) {
        R.finishT = R.t - (R.x - DIST) / Math.max(R.v, 0.1) * 1;
        R.phase = 'finish'; R.endWait = 1.3;
        R.x = Math.max(px, DIST);
      }
      if (Math.random() < (R.nitro > 0 ? 0.9 : 0.25)) R.flames.push({ x: (Math.random() - 0.5) * 6, y: 0, life: 0.35, n: R.nitro > 0 });
    } else if (R.phase === 'finish') {
      R.v = Math.max(0, R.v - 18 * dt);
      R.x += R.v * dt;
      R.endWait -= dt;
      if (R.endWait <= 0) {
        const rf = R.rFinish || R.rT;
        endRace(R.finishT < rf, 'time');
      }
    }
    if (R.phase === 'run' && !R.started && R.t > 3) {
      // never launched
      R.phase = 'foul'; R.endWait = 0.8; say('スタートしてない…', '#ff6a6a');
    }
    R.flames.forEach(f => { f.life -= dt; f.y += 120 * dt; });
    R.flames = R.flames.filter(f => f.life > 0);
    const rpm = R.started ? Math.min(1, R.v / VMAX[R.g]) : 0.3;
    engine(R.phase === 'finish' ? rpm * 0.6 : rpm, R.phase === 'run' || R.phase === 'finish');
  }

  function endRace(win, why) {
    engine(0, false);
    const rf = (R.rFinish || R.rT).toFixed(2);
    if (win) {
      const pts = 300 + round * 100;
      addScore(pts);
      mode = 'between';
      ovTitle.textContent = `ROUND ${round} 勝利！`;
      ovText.innerHTML = `あなた <b class="go">${R.finishT.toFixed(2)} 秒</b> / ライバル ${rf} 秒<br>反応 ${R.react.toFixed(3)} 秒・PERFECT シフト ${R.perfects} 回<br>勝利ボーナス <b class="hl">+${pts}</b><br>次のライバルはもっと速いぞ！`;
      startBtn.textContent = '次のレースへ';
      overlay.classList.remove('hide');
      beep(784, 0.15, 'triangle', 0.08); setTimeout(() => beep(1046, 0.25, 'triangle', 0.08), 150);
    } else {
      mode = 'over';
      let nb = false;
      if (score > best) {
        best = score; nb = true;
        try { localStorage.setItem(KEY, String(best)); } catch (e) { /* ignore */ }
        bestEl.textContent = best;
      }
      ovTitle.textContent = why === 'foul' ? 'フライング負け' : 'まけた…';
      const detail = why === 'foul'
        ? 'シグナルが<b class="go">緑</b>になってからタップしよう。'
        : `あなた <b class="bad">${R.finishT.toFixed(2)} 秒</b> / ライバル ${rf} 秒`;
      ovText.innerHTML = `${detail}<br>到達ラウンド ${round}・スコア <b class="hl">${score}</b>${nb ? '<br><b class="hl">ハイスコア更新！</b>' : ''}<br>ベスト ${best}`;
      startBtn.textContent = 'もう一度';
      overlay.classList.remove('hide');
      beep(300, 0.35, 'sawtooth', 0.06);
    }
  }

  // ---------- draw ----------
  function rr(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function drawBike(cx, cy, s, body, accent, flames) {
    if (flames) {
      flames.forEach(f => {
        ctx.globalAlpha = Math.max(0, f.life / 0.35);
        ctx.fillStyle = f.n ? '#5ad8ff' : '#ff9a3a';
        ctx.beginPath(); ctx.arc(cx + f.x * s * 0.1, cy + s * 0.55 + f.y * s * 0.02, s * (f.n ? 0.12 : 0.07), 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    rr(cx - s * 0.16, cy - s * 0.48, s * 0.36, s * 1.0, s * 0.15); ctx.fill();
    // wheels
    ctx.fillStyle = '#1a1a1a';
    rr(cx - s * 0.07, cy - s * 0.55, s * 0.14, s * 0.26, s * 0.06); ctx.fill();
    rr(cx - s * 0.08, cy + s * 0.25, s * 0.16, s * 0.28, s * 0.06); ctx.fill();
    // body
    ctx.fillStyle = body;
    rr(cx - s * 0.13, cy - s * 0.36, s * 0.26, s * 0.66, s * 0.12); ctx.fill();
    ctx.fillStyle = accent;
    rr(cx - s * 0.05, cy - s * 0.34, s * 0.1, s * 0.6, s * 0.05); ctx.fill();
    // handlebar
    ctx.strokeStyle = '#ccc'; ctx.lineWidth = Math.max(2, s * 0.04);
    ctx.beginPath(); ctx.moveTo(cx - s * 0.2, cy - s * 0.25); ctx.lineTo(cx + s * 0.2, cy - s * 0.25); ctx.stroke();
    // rider
    ctx.fillStyle = '#2b2f3a';
    ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.02, s * 0.15, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(cx, cy - s * 0.12, s * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.arc(cx - s * 0.03, cy - s * 0.15, s * 0.04, 0, Math.PI * 2); ctx.fill();
  }

  function drawRoad() {
    const ppm = roadH / 34; // pixels per meter
    const camX = R ? R.x : 0;
    const baseY = roadH * 0.74; // player screen y
    const wy = m => baseY - (m - camX) * ppm;
    let sx = 0;
    if (R && R.shake > 0) sx = (Math.random() - 0.5) * 6;
    ctx.save(); ctx.translate(sx, 0);
    ctx.beginPath(); ctx.rect(-10, 0, W + 20, roadH); ctx.clip();
    // grass / stands
    ctx.fillStyle = '#20402a'; ctx.fillRect(-10, 0, W + 20, roadH);
    const rw = Math.min(W * 0.72, 300), rx = (W - rw) / 2;
    // side stripes (scroll)
    const stripe = 4;
    for (let m = Math.floor(camX - 12) - (Math.floor(camX - 12) % stripe); m < camX + 40; m += stripe) {
      const y = wy(m + stripe), h = stripe * ppm;
      ctx.fillStyle = (m / stripe) % 2 === 0 ? '#e9e9e9' : '#d0342c';
      ctx.fillRect(rx - 10, y, 10, h); ctx.fillRect(rx + rw, y, 10, h);
      ctx.fillStyle = (m / stripe) % 2 === 0 ? '#2a4d33' : '#1d3a26';
      ctx.fillRect(-10, y, rx - 10 + 10, h); ctx.fillRect(rx + rw + 10, y, W - rx - rw, h);
    }
    // asphalt
    const ag = ctx.createLinearGradient(rx, 0, rx + rw, 0);
    ag.addColorStop(0, '#34363d'); ag.addColorStop(0.5, '#3e4048'); ag.addColorStop(1, '#34363d');
    ctx.fillStyle = ag; ctx.fillRect(rx, 0, rw, roadH);
    // burnout marks near start
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    [0.25, 0.75].forEach(k => ctx.fillRect(rx + rw * k - 5, wy(25), 10, 25 * ppm + 4));
    // center dashed line
    ctx.fillStyle = '#f4f4f4';
    for (let m = Math.floor(camX - 12) - (Math.floor(camX - 12) % 6); m < camX + 40; m += 6) {
      ctx.fillRect(W / 2 - 2, wy(m + 3), 4, 3 * ppm);
    }
    // distance markers
    ctx.font = 'bold 12px system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (let m = 50; m < DIST; m += 50) {
      const y = wy(m);
      if (y < -20 || y > roadH + 20) continue;
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(rx, y - 1, rw, 2);
      ctx.fillStyle = '#ffd166'; ctx.fillText(m + 'm', rx + rw + 14, y);
    }
    // start line
    let y = wy(0);
    ctx.fillStyle = '#fff'; ctx.fillRect(rx, y - 2, rw, 4);
    // finish (checker)
    y = wy(DIST);
    if (y > -30 && y < roadH + 30) {
      const cs = 8;
      for (let i = 0; i * cs < rw; i++) for (let j = 0; j < 3; j++) {
        ctx.fillStyle = (i + j) % 2 ? '#111' : '#fff';
        ctx.fillRect(rx + i * cs, y - j * cs, Math.min(cs, rw - i * cs), cs);
      }
      ctx.fillStyle = '#ffd166'; ctx.fillText('GOAL', rx + rw + 14, y - 10);
    }
    // bikes
    const bs = Math.min(rw * 0.42, roadH * 0.2);
    const pLaneX = rx + rw * 0.75, rLaneX = rx + rw * 0.25;
    const rxm = R ? R.rx : 0;
    const ry = wy(rxm);
    if (ry > -bs && ry < roadH + bs) drawBike(rLaneX, ry, bs, '#3b6fe0', '#ffd166', null);
    drawBike(pLaneX, baseY, bs, '#ff5a36', '#ffffff', R ? R.flames : null);
    // rival offscreen indicator
    if (R && (ry < 8 || ry > roadH - 8)) {
      const gap = (rxm - R.x);
      const up = ry < 8;
      ctx.fillStyle = 'rgba(59,111,224,.9)';
      rr(rLaneX - 34, up ? 6 : roadH - 30, 68, 24, 12); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.fillText((up ? '▲ ' : '▼ ') + Math.abs(gap).toFixed(1) + 'm', rLaneX, up ? 18 : roadH - 18);
    }
    ctx.restore();

    // lights tree
    if (R && (R.phase === 'stage' || (R.phase === 'run' && R.t < 1.2) || R.phase === 'foul')) {
      const tw = 46, th = 130, tx = W / 2 - tw / 2, ty = 14;
      ctx.fillStyle = 'rgba(15,15,18,.9)'; rr(tx, ty, tw, th, 10); ctx.fill();
      for (let i = 0; i < 4; i++) {
        const cy = ty + 18 + i * 31;
        let col = '#333';
        if (i < 3 && R.lights > i && R.phase === 'stage') col = '#ffb03a';
        if (i < 3 && (R.phase === 'run')) col = '#5a3d10';
        if (i === 3 && R.phase === 'run') col = '#3dff7a';
        if (R.phase === 'foul') col = i === 3 ? '#ff3030' : '#333';
        ctx.fillStyle = col;
        if (col !== '#333' && col !== '#5a3d10') { ctx.shadowColor = col; ctx.shadowBlur = 16; }
        ctx.beginPath(); ctx.arc(W / 2, cy, 11, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
    // progress bar
    if (R) {
      const bw = W - 24, by = roadH - 8;
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(12, by, bw, 5);
      ctx.fillStyle = '#3b6fe0'; ctx.fillRect(12, by, bw * Math.min(1, R.rx / DIST), 2);
      ctx.fillStyle = '#ff5a36'; ctx.fillRect(12, by + 3, bw * Math.min(1, R.x / DIST), 2);
    }
    // message
    if (R && R.msgT > 0) {
      ctx.globalAlpha = Math.min(1, R.msgT * 3);
      ctx.font = `italic 900 ${Math.round(Math.min(34, W * 0.085))}px system-ui,sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.7)';
      const my = roadH * 0.42 - (1.1 - R.msgT) * 18;
      ctx.strokeText(R.msg, W / 2, my);
      ctx.fillStyle = R.msgCol; ctx.fillText(R.msg, W / 2, my);
      ctx.globalAlpha = 1;
    }
  }

  function drawDash() {
    const top = dashY, h = H - top;
    const g = ctx.createLinearGradient(0, top, 0, H);
    g.addColorStop(0, '#1d2029'); g.addColorStop(1, '#0e0f14');
    ctx.fillStyle = g; ctx.fillRect(0, top, W, h);
    ctx.fillStyle = '#ff5a36'; ctx.fillRect(0, top, W, 2);

    const nr = nitroRect();
    // tachometer
    const rad = Math.min(W * 0.27, h * 0.4);
    const cx = Math.max(rad * 1.12 + 6, Math.min(W * 0.36, (nr.x - 10) / 2)), cy = top + 14 + rad * 1.02;
    const a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
    const ang = r => a0 + (a1 - a0) * Math.max(0, Math.min(1.02, r));
    ctx.lineCap = 'butt';
    ctx.lineWidth = rad * 0.16;
    ctx.strokeStyle = '#2c303b'; ctx.beginPath(); ctx.arc(cx, cy, rad, a0, a1); ctx.stroke();
    ctx.strokeStyle = '#2fbf62'; ctx.beginPath(); ctx.arc(cx, cy, rad, ang(ZONE_LO), ang(ZONE_HI)); ctx.stroke();
    ctx.strokeStyle = '#d33a2c'; ctx.beginPath(); ctx.arc(cx, cy, rad, ang(ZONE_HI), a1); ctx.stroke();
    // ticks
    ctx.strokeStyle = '#cfd3dc'; ctx.lineWidth = 2;
    ctx.font = `bold ${Math.round(rad * 0.15)}px system-ui,sans-serif`; ctx.fillStyle = '#9aa0ad';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i <= 10; i++) {
      const a = ang(i / 10), c = Math.cos(a), s = Math.sin(a);
      ctx.beginPath(); ctx.moveTo(cx + c * rad * 0.74, cy + s * rad * 0.74); ctx.lineTo(cx + c * rad * 0.86, cy + s * rad * 0.86); ctx.stroke();
      if (i % 2 === 0) ctx.fillText(String(i), cx + c * rad * 0.6, cy + s * rad * 0.6);
    }
    // needle
    let rpm = 0;
    if (R) {
      if (R.phase === 'stage') rpm = 0.25 + Math.sin(R.clock * 30) * 0.02;
      else if (R.started) rpm = Math.min(1, R.v / VMAX[R.g]);
      else rpm = 0.22;
      if (R.limiter && R.phase === 'run') rpm = ZONE_HI + Math.random() * 0.03;
    }
    const na = ang(rpm);
    const inZone = rpm >= ZONE_LO && rpm < ZONE_HI && R && R.started && R.g < 5 && R.phase === 'run';
    ctx.strokeStyle = inZone ? '#5df08a' : '#ff8a5a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * rad * 0.9, cy + Math.sin(na) * rad * 0.9); ctx.stroke();
    ctx.fillStyle = '#e6e8ee'; ctx.beginPath(); ctx.arc(cx, cy, rad * 0.09, 0, Math.PI * 2); ctx.fill();
    // gear & speed
    ctx.fillStyle = '#fff';
    ctx.font = `italic 900 ${Math.round(rad * 0.42)}px system-ui,sans-serif`;
    ctx.fillText(R ? String(R.g) : '1', cx, cy + rad * 0.42);
    ctx.font = `bold ${Math.round(rad * 0.13)}px system-ui,sans-serif`; ctx.fillStyle = '#9aa0ad';
    ctx.fillText('GEAR', cx, cy + rad * 0.7);
    if (inZone) {
      ctx.fillStyle = '#5df08a'; ctx.font = `900 ${Math.round(rad * 0.16)}px system-ui,sans-serif`;
      ctx.fillText('SHIFT!', cx, cy - rad * 0.32);
    }

    // info column
    const ix = cx + rad + 14, iw = W - ix - 12;
    ctx.textAlign = 'left';
    if (iw > 60) {
      const kmh = R ? Math.round(R.v * 3.6) : 0;
      ctx.fillStyle = '#9aa0ad'; ctx.font = 'bold 11px system-ui,sans-serif';
      ctx.fillText('SPEED', ix, top + 22);
      ctx.fillStyle = '#fff'; ctx.font = 'italic 900 26px system-ui,sans-serif';
      ctx.fillText(kmh + '', ix, top + 46);
      ctx.font = 'bold 11px system-ui,sans-serif'; ctx.fillStyle = '#9aa0ad';
      ctx.fillText('km/h', ix + ctx.measureText('000').width * 2.1, top + 50);
      ctx.fillText('TIME', ix, top + 74);
      ctx.fillStyle = '#ffd166'; ctx.font = 'bold 18px system-ui,sans-serif';
      const tt = R && R.phase !== 'stage' && R.goT >= 0 ? (R.phase === 'finish' ? R.finishT : Math.max(0, R.t)) : 0;
      ctx.fillText(tt.toFixed(2) + 's', ix, top + 94);
      ctx.fillStyle = '#9aa0ad'; ctx.font = 'bold 11px system-ui,sans-serif';
      ctx.fillText('RIVAL ' + rivalTime(round).toFixed(2) + 's', ix, top + 116);
    }

    // nitro button
    const ready = R && !R.nitroUsed && R.started && R.phase === 'run';
    const active = R && R.nitro > 0;
    ctx.fillStyle = active ? '#5ad8ff' : (R && R.nitroUsed) ? '#2a2e38' : ready ? '#1f7fb0' : '#264a5e';
    rr(nr.x, nr.y, nr.w, nr.h, nr.w * 0.22); ctx.fill();
    ctx.strokeStyle = ready ? '#9be9ff' : 'rgba(255,255,255,.15)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = (R && R.nitroUsed && !active) ? '#666' : '#fff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `italic 900 ${Math.round(nr.w * 0.2)}px system-ui,sans-serif`;
    ctx.fillText('NITRO', nr.x + nr.w / 2, nr.y + nr.h * 0.45);
    ctx.font = `bold ${Math.round(nr.w * 0.11)}px system-ui,sans-serif`;
    ctx.fillText(R && R.nitroUsed ? (active ? '噴射中' : '使用済み') : '1回だけ', nr.x + nr.w / 2, nr.y + nr.h * 0.72);

    // tap hint
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = 'bold 12px system-ui,sans-serif'; ctx.textAlign = 'left';
    let hint = '';
    if (R && R.phase === 'stage') hint = '緑になったらタップ！';
    else if (R && R.phase === 'run' && !R.started) hint = 'いまタップ！';
    else if (R && R.phase === 'run' && R.g < 5) hint = '緑ゾーンでタップしてシフト';
    else if (R && R.phase === 'run') hint = 'トップギア！ 全開！';
    ctx.fillText(hint, 12, H - 14);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    drawRoad();
    drawDash();
  }

  function loop(t) {
    const dt = Math.min(0.05, (t - (lastT || t)) / 1000); lastT = t;
    if (mode === 'race') update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function beginRace() {
    initAudio();
    if (audio && audio.ac.state === 'suspended') audio.ac.resume();
    resize(); newRace();
    roundEl.textContent = round;
    mode = 'race';
    overlay.classList.add('hide');
  }

  startBtn.addEventListener('click', () => {
    if (mode === 'between') round++;
    else { round = 1; score = 0; scoreEl.textContent = 0; }
    beginRace();
  });

  resize(); newRace();
  requestAnimationFrame(loop);
})();

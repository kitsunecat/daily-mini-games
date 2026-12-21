(function () {
  'use strict';

  var W = 360, H = 560, GY = 500, CELL = 24, GRAV = 900;
  var CANNON = { x: 46, y: GY - 20 };
  var MAXV = 860, BALL_R = 9;
  var KEY = 'fort-smash-best';

  var cv = document.getElementById('cv');
  var ctx = cv.getContext('2d');
  var $ = function (id) { return document.getElementById(id); };
  var elStage = $('stage'), elScore = $('score'), elBest = $('best');
  var elShots = $('shots'), elCores = $('cores'), elBalls = $('balls');
  var elStatus = $('status'), overlay = $('overlay');
  var ovTitle = $('ov-title'), ovText = $('ov-text'), btn = $('start');

  var best = 0;
  try { best = parseInt(localStorage.getItem(KEY), 10) || 0; } catch (e) { best = 0; }
  elBest.textContent = best;

  var dpr = 1, cw = 0, ch = 0, sc = 1, ox = 0, oy = 0;
  function resize() {
    var r = cv.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = r.width; ch = r.height;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    sc = Math.min(cw / W, ch / H);
    ox = (cw - W * sc) / 2;
    oy = ch - H * sc;
  }
  window.addEventListener('resize', resize);

  // ---------- audio ----------
  var actx = null;
  function audio() {
    if (!actx) {
      try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; }
    }
    if (actx && actx.state === 'suspended') actx.resume();
    return actx;
  }
  function tone(freq, dur, type, vol, slide) {
    var a = actx; if (!a) return;
    var o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  var noiseBuf = null;
  function noise(dur, vol, freq) {
    var a = actx; if (!a) return;
    if (!noiseBuf) {
      noiseBuf = a.createBuffer(1, a.sampleRate * 0.6, a.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = freq || 1200;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(a.destination); s.start(t); s.stop(t + dur + 0.02);
  }

  // ---------- state ----------
  var TYPES = {
    wood: { hp: 1, pts: 10 },
    stone: { hp: 3, pts: 30 },
    core: { hp: 2, pts: 150 },
    tnt: { hp: 1, pts: 20 }
  };
  var state = 'title'; // title | ready | flying | settle | clear | over
  var stage = 1, score = 0, shots = 0, maxShots = 0;
  var blocks = [], ball = null, parts = [], texts = [], booms = [], trail = [];
  var aimAng = -0.75, aimPow = 0.7, aiming = false, dragStart = null;
  var shake = 0, settleT = 0, combo = 0, stateT = 0, clouds = [];

  for (var ci = 0; ci < 5; ci++) clouds.push({ x: Math.random() * W, y: 40 + Math.random() * 160, s: 0.6 + Math.random() * 0.8 });

  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }

  function makeBlock(c, row, x0, type) {
    return { c: c, x: x0 + c * CELL, y: GY - (row + 1) * CELL, vy: 0, type: type, hp: TYPES[type].hp, max: TYPES[type].hp, flash: 0 };
  }

  function buildStage(n) {
    blocks = [];
    var cols = Math.min(7, 4 + Math.floor(n / 2));
    var x0 = 348 - cols * CELL;
    var maxH = Math.min(12, 5 + n);
    var heights = [];
    for (var c = 0; c < cols; c++) {
      var h = randi(3, maxH);
      if (c === 0 || c === cols - 1) h = Math.min(12, h + randi(0, 2));
      heights.push(h);
    }
    var stoneP = Math.min(0.55, n >= 2 ? 0.15 + n * 0.06 : 0.05);
    var tntP = n >= 2 ? 0.07 : 0.04;
    var cells = [];
    for (c = 0; c < cols; c++) {
      for (var r = 0; r < heights[c]; r++) {
        var t = 'wood';
        var q = Math.random();
        if (q < tntP) t = 'tnt'; else if (q < tntP + stoneP) t = 'stone';
        if (r === 0 && n >= 4 && Math.random() < 0.5) t = 'stone';
        var b = makeBlock(c, r, x0, t);
        blocks.push(b); cells.push({ b: b, r: r, top: r === heights[c] - 1 });
      }
    }
    var nCores = Math.min(4, 1 + Math.floor(n / 2));
    var cand = cells.filter(function (o) { return !o.top || n <= 1; });
    if (cand.length < nCores) cand = cells.slice();
    for (var k = 0; k < nCores && cand.length; k++) {
      var i = randi(0, cand.length - 1);
      var o = cand.splice(i, 1)[0];
      o.b.type = 'core'; o.b.hp = o.b.max = TYPES.core.hp;
    }
    maxShots = Math.min(6, nCores + (n <= 3 ? 2 : 1));
    shots = maxShots;
  }

  function coresLeft() {
    var n = 0;
    for (var i = 0; i < blocks.length; i++) if (blocks[i].type === 'core') n++;
    return n;
  }

  function updateHud() {
    elStage.textContent = stage;
    elScore.textContent = score;
    elShots.textContent = shots;
    elCores.textContent = coresLeft();
    var html = '';
    for (var i = 0; i < maxShots; i++) html += '<i' + (i >= shots ? ' class="used"' : '') + '></i>';
    if (elBalls.innerHTML !== html) elBalls.innerHTML = html;
  }

  var statusTimer = 0;
  function status(msg, t) { elStatus.textContent = msg; statusTimer = t || 1.2; }

  function startGame() {
    audio();
    stage = 1; score = 0;
    overlay.classList.add('hide');
    beginStage();
  }
  function beginStage() {
    buildStage(stage);
    ball = null; parts = []; booms = []; texts = []; trail = [];
    state = 'ready'; stateT = 0;
    status('STAGE ' + stage, 1.4);
    updateHud();
  }

  // ---------- damage ----------
  function damage(b, d) {
    if (b.dead || d <= 0) return;
    b.hp -= d; b.flash = 0.15;
    if (b.hp <= 0) destroy(b);
    else tone(b.type === 'stone' ? 180 : 260, 0.08, 'square', 0.06);
  }

  function destroy(b) {
    b.dead = true;
    combo++;
    var pts = TYPES[b.type].pts + (combo - 1) * 5;
    if (b.type === 'core') pts = TYPES.core.pts + (combo - 1) * 20;
    score += pts;
    texts.push({ x: b.x + CELL / 2, y: b.y, t: 0.9, s: '+' + pts, c: b.type === 'core' ? '#ff6b6b' : '#fff' });
    var col = b.type === 'wood' ? '#b5783e' : b.type === 'stone' ? '#8e95a3' : b.type === 'core' ? '#ff4d5e' : '#e0402e';
    for (var i = 0; i < 9; i++) {
      parts.push({ x: b.x + rand(2, CELL - 2), y: b.y + rand(2, CELL - 2), vx: rand(-160, 160), vy: rand(-260, -40), t: rand(0.5, 1), sz: rand(3, 6), c: col });
    }
    if (b.type === 'core') {
      tone(880, 0.25, 'triangle', 0.14, 1.6); tone(1320, 0.3, 'sine', 0.08);
      shake = Math.max(shake, 6);
    } else if (b.type === 'tnt') {
      booms.push({ x: b.x + CELL / 2, y: b.y + CELL / 2, t: 0.1, r: 0, done: false });
    } else {
      noise(0.12, 0.15, b.type === 'stone' ? 700 : 1600);
    }
    if (navigator.vibrate && b.type === 'core') { try { navigator.vibrate(30); } catch (e) { /* noop */ } }
  }

  function explode(bm) {
    noise(0.5, 0.4, 500); tone(70, 0.4, 'sawtooth', 0.15, 0.5);
    shake = Math.max(shake, 12);
    var R = 58;
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (b.dead) continue;
      var dx = b.x + CELL / 2 - bm.x, dy = b.y + CELL / 2 - bm.y;
      if (dx * dx + dy * dy < R * R) damage(b, 3);
    }
    for (var k = 0; k < 24; k++) {
      var a = rand(0, Math.PI * 2), s = rand(80, 300);
      parts.push({ x: bm.x, y: bm.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, t: rand(0.3, 0.7), sz: rand(3, 7), c: Math.random() < 0.5 ? '#ffb347' : '#ffe066' });
    }
    if (ball) {
      var bx = ball.x - bm.x, by = ball.y - bm.y, d = Math.sqrt(bx * bx + by * by);
      if (d < R * 1.3 && d > 0) { ball.vx += bx / d * 300; ball.vy += by / d * 300; }
    }
  }

  // ---------- physics ----------
  function stepBlocks(dt) {
    var moving = false;
    blocks.sort(function (a, b) { return b.y - a.y; });
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (b.dead) continue;
      var support = GY, below = null;
      for (var j = 0; j < blocks.length; j++) {
        var o = blocks[j];
        if (o === b || o.dead || o.c !== b.c || o.y <= b.y) continue;
        if (o.y < support) { support = o.y; below = o; }
      }
      var bottom = b.y + CELL;
      if (bottom < support - 0.01 || b.vy < 0) {
        b.vy += GRAV * dt;
        b.y += b.vy * dt;
        moving = true;
        if (b.y + CELL >= support) {
          var v = b.vy;
          b.y = support - CELL;
          b.vy = 0;
          if (v > 420) {
            damage(b, v > 620 ? 2 : 1);
            if (below && v > 560) damage(below, 1);
            noise(0.08, 0.1, 900);
          }
        }
      } else {
        b.vy = 0;
        if (bottom > support) b.y = support - CELL;
      }
      if (b.flash > 0) b.flash -= dt;
    }
    blocks = blocks.filter(function (b) { return !b.dead; });
    return moving;
  }

  function stepBall(dt) {
    if (!ball) return;
    var sub = 5, h = dt / sub;
    for (var s = 0; s < sub && ball; s++) {
      ball.vy += GRAV * h;
      ball.x += ball.vx * h;
      ball.y += ball.vy * h;
      // blocks
      var hit = null, hd = 1e9, nx = 0, ny = 0;
      for (var i = 0; i < blocks.length; i++) {
        var b = blocks[i];
        if (b.dead || b === ball.ignore) continue;
        var cx = Math.max(b.x, Math.min(ball.x, b.x + CELL));
        var cy = Math.max(b.y, Math.min(ball.y, b.y + CELL));
        var dx = ball.x - cx, dy = ball.y - cy, d2 = dx * dx + dy * dy;
        if (d2 < BALL_R * BALL_R && d2 < hd) {
          hd = d2; hit = b;
          var d = Math.sqrt(d2);
          if (d > 0.001) { nx = dx / d; ny = dy / d; }
          else {
            var rx = ball.x - (b.x + CELL / 2), ry = ball.y - (b.y + CELL / 2);
            if (Math.abs(rx) > Math.abs(ry)) { nx = rx > 0 ? 1 : -1; ny = 0; } else { nx = 0; ny = ry > 0 ? 1 : -1; }
          }
        }
      }
      if (hit) {
        var spd = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
        var vn = ball.vx * nx + ball.vy * ny;
        var impact = -vn;
        var dmg = impact > 620 ? 3 : impact > 360 ? 2 : impact > 140 ? 1 : 0;
        damage(hit, dmg);
        if (dmg > 0) shake = Math.max(shake, 2 + dmg);
        if (hit.dead && impact > 300) {
          ball.vx *= 0.62; ball.vy *= 0.62;
          ball.ignore = hit;
        } else {
          var pen = BALL_R - Math.sqrt(hd);
          ball.x += nx * pen; ball.y += ny * pen;
          if (vn < 0) {
            ball.vx -= (1.35) * vn * nx;
            ball.vy -= (1.35) * vn * ny;
            ball.vx *= 0.85; ball.vy *= 0.85;
          }
        }
        if (spd < 1) ball.still += h;
      }
      // ground
      if (ball.y + BALL_R > GY) {
        ball.y = GY - BALL_R;
        if (ball.vy > 120) noise(0.06, 0.08, 400);
        ball.vy = -ball.vy * 0.3;
        ball.vx *= 0.9;
        if (Math.abs(ball.vy) < 40) ball.vy = 0;
      }
    }
    trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 14) trail.shift();
    var sp = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    ball.life += dt;
    if (sp < 45) ball.still += dt; else ball.still = 0;
    if (ball.x > W + 40 || ball.x < -40 || ball.still > 0.5 || ball.life > 7) {
      ball = null; trail = [];
    }
  }

  function fire() {
    if (state !== 'ready' || shots <= 0) return;
    audio();
    shots--;
    var v = MAXV * (0.3 + 0.7 * aimPow);
    var bx = CANNON.x + Math.cos(aimAng) * 30, by = CANNON.y + Math.sin(aimAng) * 30;
    ball = { x: bx, y: by, vx: Math.cos(aimAng) * v, vy: Math.sin(aimAng) * v, life: 0, still: 0, ignore: null };
    combo = 0;
    state = 'flying'; stateT = 0;
    noise(0.25, 0.3, 800); tone(110, 0.25, 'sine', 0.2, 0.5);
    shake = Math.max(shake, 4);
    for (var i = 0; i < 10; i++) parts.push({ x: bx, y: by, vx: Math.cos(aimAng) * rand(40, 140) + rand(-40, 40), vy: Math.sin(aimAng) * rand(40, 140) + rand(-40, 40), t: rand(0.3, 0.6), sz: rand(4, 8), c: 'rgba(230,230,230,0.8)' });
    updateHud();
  }

  function finishShot() {
    var left = coresLeft();
    if (combo >= 6) status('ナイス！ ' + combo + ' コンボ', 1.2);
    if (left === 0) {
      var bonus = shots * 300 + stage * 100;
      score += bonus;
      state = 'clear'; stateT = 0;
      status('STAGE CLEAR!  +' + bonus, 1.8);
      tone(660, 0.15, 'triangle', 0.12); setTimeout(function () { tone(880, 0.15, 'triangle', 0.12); }, 140); setTimeout(function () { tone(1175, 0.3, 'triangle', 0.12); }, 280);
    } else if (shots <= 0) {
      gameOver();
    } else {
      state = 'ready'; stateT = 0;
    }
    updateHud();
  }

  function gameOver() {
    state = 'over';
    var nb = false;
    if (score > best) {
      best = score; nb = true;
      try { localStorage.setItem(KEY, String(best)); } catch (e) { /* noop */ }
    }
    elBest.textContent = best;
    tone(300, 0.5, 'sawtooth', 0.1, 0.4);
    setTimeout(function () {
      ovTitle.innerHTML = '弾切れ！';
      ovText.innerHTML = 'STAGE <b class="hl">' + stage + '</b> まで到達<br>スコア <b class="hl">' + score + '</b>' + (nb ? '<br><b class="ok">ハイスコア更新！</b>' : '<br>ベスト ' + best);
      btn.textContent = 'もう一度';
      overlay.classList.remove('hide');
    }, 700);
  }

  // ---------- input ----------
  function toWorld(e) {
    var r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left - ox) / sc, y: (e.clientY - r.top - oy) / sc };
  }
  function setAimFromDrag(p) {
    var dx = dragStart.x - p.x, dy = dragStart.y - p.y;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < 6) return len;
    var a = Math.atan2(dy, dx);
    aimAng = Math.max(-1.45, Math.min(0.15, a));
    aimPow = Math.min(1, len / 120);
    return len;
  }
  cv.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    audio();
    if (state !== 'ready') return;
    aiming = true; dragStart = toWorld(e); dragStart.len = 0;
    try { cv.setPointerCapture(e.pointerId); } catch (er) { /* noop */ }
  });
  cv.addEventListener('pointermove', function (e) {
    if (!aiming) return;
    dragStart.len = setAimFromDrag(toWorld(e));
  });
  function release(e) {
    if (!aiming) return;
    aiming = false;
    var len = setAimFromDrag(toWorld(e));
    if (len >= 14) fire();
  }
  cv.addEventListener('pointerup', release);
  cv.addEventListener('pointercancel', function () { aiming = false; });

  window.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      if (state === 'title' || (state === 'over' && !overlay.classList.contains('hide'))) { e.preventDefault(); startGame(); }
      return;
    }
    if (state !== 'ready') return;
    if (e.key === 'ArrowLeft') { aimAng = Math.max(-1.45, aimAng - 0.03); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { aimAng = Math.min(0.15, aimAng + 0.03); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { aimPow = Math.min(1, aimPow + 0.02); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { aimPow = Math.max(0.05, aimPow - 0.02); e.preventDefault(); }
    else if (e.key === ' ') { e.preventDefault(); fire(); }
  });
  btn.addEventListener('click', startGame);

  // ---------- update ----------
  function update(dt) {
    stateT += dt;
    if (statusTimer > 0) { statusTimer -= dt; if (statusTimer <= 0) elStatus.textContent = ''; }
    for (var c = 0; c < clouds.length; c++) { clouds[c].x += dt * 6 * clouds[c].s; if (clouds[c].x > W + 60) clouds[c].x = -60; }
    if (state === 'title') return;

    for (var i = 0; i < booms.length; i++) {
      var bm = booms[i];
      if (!bm.done) { bm.t -= dt; if (bm.t <= 0) { bm.done = true; bm.life = 0.35; explode(bm); } }
      else bm.life -= dt;
    }
    booms = booms.filter(function (b) { return !b.done || b.life > 0; });

    stepBall(dt);
    var moving = stepBlocks(dt);

    if (state === 'flying') {
      var pending = booms.some(function (b) { return !b.done; });
      if (!ball && !moving && !pending) { settleT += dt; } else settleT = 0;
      if (settleT > 0.35) { settleT = 0; finishShot(); }
      elCores.textContent = coresLeft();
      elScore.textContent = score;
    } else if (state === 'clear' && stateT > 1.8) {
      stage++; beginStage();
    }

    for (i = 0; i < parts.length; i++) {
      var p = parts[i]; p.vy += GRAV * 0.7 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.t -= dt;
      if (p.y > GY) { p.y = GY; p.vy *= -0.3; p.vx *= 0.7; }
    }
    parts = parts.filter(function (p) { return p.t > 0; });
    for (i = 0; i < texts.length; i++) { texts[i].y -= 40 * dt; texts[i].t -= dt; }
    texts = texts.filter(function (t) { return t.t > 0; });
    shake = Math.max(0, shake - dt * 30);
  }

  // ---------- draw ----------
  function drawBlock(b) {
    var x = b.x, y = b.y, s = CELL;
    if (b.type === 'wood') {
      ctx.fillStyle = '#c8874a'; ctx.fillRect(x, y, s, s);
      ctx.fillStyle = '#a86a33'; ctx.fillRect(x, y + 7, s, 2); ctx.fillRect(x, y + 15, s, 2);
      ctx.strokeStyle = '#6e4220';
    } else if (b.type === 'stone') {
      ctx.fillStyle = '#9aa2b1'; ctx.fillRect(x, y, s, s);
      ctx.fillStyle = '#b8bfcc'; ctx.fillRect(x + 2, y + 2, s - 4, 5);
      ctx.strokeStyle = '#555b68';
    } else if (b.type === 'core') {
      ctx.fillStyle = '#5b2a3a'; ctx.fillRect(x, y, s, s);
      var g = 0.6 + 0.4 * Math.sin(performance.now() / 180);
      ctx.fillStyle = 'rgba(255,80,100,' + g + ')';
      ctx.beginPath(); ctx.moveTo(x + s / 2, y + 3); ctx.lineTo(x + s - 4, y + s / 2); ctx.lineTo(x + s / 2, y + s - 3); ctx.lineTo(x + 4, y + s / 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(x + s / 2 - 2, y + 8, 3, 3);
      ctx.strokeStyle = '#2b1019';
    } else {
      ctx.fillStyle = '#d63c2c'; ctx.fillRect(x, y, s, s);
      ctx.fillStyle = '#fff3c4'; ctx.fillRect(x, y + 8, s, 8);
      ctx.fillStyle = '#b02a1c'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('TNT', x + s / 2, y + 12.5);
      ctx.strokeStyle = '#6b150d';
    }
    ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, s - 1.5, s - 1.5);
    if (b.hp < b.max) {
      ctx.strokeStyle = 'rgba(30,20,20,0.75)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 5); ctx.lineTo(x + 11, y + 12); ctx.lineTo(x + 8, y + 19);
      if (b.max - b.hp >= 2) { ctx.moveTo(x + 20, y + 4); ctx.lineTo(x + 13, y + 11); ctx.lineTo(x + 18, y + 20); }
      ctx.stroke();
    }
    if (b.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (b.flash * 4) + ')'; ctx.fillRect(x, y, s, s); }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var sky = ctx.createLinearGradient(0, 0, 0, ch);
    sky.addColorStop(0, '#5fb0ea'); sky.addColorStop(1, '#cdeafc');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, cw, ch);

    var sx = shake > 0 ? rand(-shake, shake) * 0.5 : 0, sy = shake > 0 ? rand(-shake, shake) * 0.5 : 0;
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (ox + sx), dpr * (oy + sy));
    var left = -ox / sc - 20, right = (cw - ox) / sc + 20, top = -oy / sc;

    // clouds
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (var c = 0; c < clouds.length; c++) {
      var cl = clouds[c];
      ctx.beginPath(); ctx.arc(cl.x, cl.y, 16 * cl.s, 0, 7); ctx.arc(cl.x + 18 * cl.s, cl.y - 6 * cl.s, 20 * cl.s, 0, 7); ctx.arc(cl.x + 38 * cl.s, cl.y, 15 * cl.s, 0, 7); ctx.fill();
    }
    // hills
    ctx.fillStyle = '#8fcf8a';
    ctx.beginPath(); ctx.moveTo(left, GY);
    for (var hx = left; hx <= right; hx += 20) ctx.lineTo(hx, GY - 40 - Math.sin(hx / 50) * 18 - Math.sin(hx / 23) * 6);
    ctx.lineTo(right, GY); ctx.fill();
    // ground
    ctx.fillStyle = '#5aa64f'; ctx.fillRect(left, GY, right - left, 8);
    ctx.fillStyle = '#7b5634'; ctx.fillRect(left, GY + 8, right - left, H - GY + 40);
    ctx.fillStyle = '#6a482a';
    for (var gx = Math.floor(left / 30) * 30; gx < right; gx += 30) ctx.fillRect(gx + 8, GY + 22 + ((gx / 30) % 2) * 12, 10, 4);

    // trajectory preview
    if (state === 'ready') {
      var v = MAXV * (0.3 + 0.7 * aimPow);
      var px = CANNON.x + Math.cos(aimAng) * 30, py = CANNON.y + Math.sin(aimAng) * 30;
      var vx = Math.cos(aimAng) * v, vy = Math.sin(aimAng) * v;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (var k = 1; k <= 9; k++) {
        var t = k * 0.045;
        ctx.beginPath(); ctx.arc(px + vx * t, py + vy * t + 0.5 * GRAV * t * t, 2.6 - k * 0.18, 0, 7); ctx.fill();
      }
    }

    for (var i = 0; i < blocks.length; i++) drawBlock(blocks[i]);

    // cannon
    ctx.save(); ctx.translate(CANNON.x, CANNON.y); ctx.rotate(aimAng);
    ctx.fillStyle = '#3a3f4b'; ctx.fillRect(-6, -9, 38, 18);
    ctx.fillStyle = '#545b6b'; ctx.fillRect(-6, -9, 38, 5);
    ctx.fillStyle = '#2a2e37'; ctx.fillRect(28, -11, 7, 22);
    ctx.restore();
    ctx.fillStyle = '#7b4a26'; ctx.fillRect(CANNON.x - 18, CANNON.y + 4, 30, 10);
    ctx.fillStyle = '#4b2d17'; ctx.beginPath(); ctx.arc(CANNON.x - 4, CANNON.y + 10, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#a7743f'; ctx.beginPath(); ctx.arc(CANNON.x - 4, CANNON.y + 10, 4, 0, 7); ctx.fill();
    // power gauge
    if (state === 'ready') {
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(14, GY + 18, 64, 8);
      ctx.fillStyle = aimPow > 0.8 ? '#ff6b4a' : '#ffd166'; ctx.fillRect(14, GY + 18, 64 * aimPow, 8);
    }

    // trail + ball
    for (i = 0; i < trail.length; i++) {
      ctx.fillStyle = 'rgba(255,255,255,' + (i / trail.length * 0.4) + ')';
      ctx.beginPath(); ctx.arc(trail[i].x, trail[i].y, BALL_R * (i / trail.length), 0, 7); ctx.fill();
    }
    if (ball) {
      var bg = ctx.createRadialGradient(ball.x - 3, ball.y - 3, 1, ball.x, ball.y, BALL_R);
      bg.addColorStop(0, '#e6e9ef'); bg.addColorStop(1, '#3b404c');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(ball.x, ball.y, BALL_R, 0, 7); ctx.fill();
    }

    // booms
    for (i = 0; i < booms.length; i++) {
      var bm = booms[i];
      if (!bm.done) continue;
      var pr = 1 - bm.life / 0.35;
      ctx.fillStyle = 'rgba(255,200,80,' + (1 - pr) + ')';
      ctx.beginPath(); ctx.arc(bm.x, bm.y, 20 + pr * 45, 0, 7); ctx.fill();
    }
    for (i = 0; i < parts.length; i++) {
      var p = parts[i];
      ctx.globalAlpha = Math.min(1, p.t * 2); ctx.fillStyle = p.c; ctx.fillRect(p.x - p.sz / 2, p.y - p.sz / 2, p.sz, p.sz);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 13px sans-serif';
    for (i = 0; i < texts.length; i++) {
      var tx = texts[i];
      ctx.globalAlpha = Math.min(1, tx.t * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillText(tx.s, tx.x + 1, tx.y + 1);
      ctx.fillStyle = tx.c; ctx.fillText(tx.s, tx.x, tx.y);
    }
    ctx.globalAlpha = 1;

    if (state === 'ready' && stage === 1 && shots === maxShots && !aiming) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(40, top + 60, 280, 30);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif';
      ctx.fillText('うしろ（左下）へ引っぱって離すと発射！', 180, top + 75);
    }
  }

  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  resize();
  buildStage(1);
  updateHud();
  requestAnimationFrame(loop);
})();

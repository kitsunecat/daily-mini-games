(function () {
  'use strict';

  // ---- 論理座標 ----
  var W = 360, H = 560;
  var GLY = 150;          // ゴールラインのy
  var KY = 490;           // キック地点のy
  var GCX = 180;          // ゴール中央
  var GW = 230;           // ゴール幅
  var CB = 80;            // クロスバーの高さ(px, ゴールライン上)
  var WALL_D = 0.5, WALL_H = 0.6;
  var KEY = 'curve-kick-best';

  var cv = document.getElementById('cv');
  var ctx = cv.getContext('2d');
  var $ = function (id) { return document.getElementById(id); };
  var elGoals = $('goals'), elScore = $('score'), elBest = $('best');
  var elLives = $('lives'), elStreak = $('streak'), elStatus = $('status'), elHint = $('hint');
  var overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), btn = $('start');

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
    oy = Math.max(0, (ch - H * sc) * 0.7);
  }
  window.addEventListener('resize', resize);

  // ---- 音 ----
  var actx = null, noiseBuf = null;
  function audio() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
    if (actx && actx.state === 'suspended') actx.resume();
  }
  function tone(freq, dur, type, vol, slide) {
    var a = actx; if (!a) return;
    var o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, freq) {
    var a = actx; if (!a) return;
    if (!noiseBuf) {
      noiseBuf = a.createBuffer(1, a.sampleRate * 1.5, a.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq || 1200; f.Q.value = 0.7;
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(vol, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(a.destination); s.start(t); s.stop(t + dur + 0.05);
  }
  function sfxKick() { tone(140, 0.12, 'sine', 0.35, 0.4); noise(0.08, 0.2, 400); }
  function sfxGoal() { noise(1.4, 0.25, 900); tone(660, 0.12, 'square', 0.06); setTimeout(function () { tone(880, 0.25, 'square', 0.06); }, 120); }
  function sfxMiss() { noise(0.7, 0.12, 300); tone(220, 0.3, 'triangle', 0.1, 0.6); }
  function sfxHit() { tone(320, 0.08, 'square', 0.12, 0.5); }
  function sfxWhistle() { tone(2100, 0.22, 'sine', 0.08); }

  // ---- 状態 ----
  var state = 'title'; // title | aim | fly | result | over
  var score = 0, goals = 0, streak = 0, lives = 3;
  var ball, keeper, wall, target, shot, resultT = 0, net = 0;
  var trail = [], pops = [], confetti = [];
  var swipe = null;
  var kb = { aim: 0, h: 0.75, curve: 0, used: false };
  var crowd = [];
  for (var i = 0; i < 520; i++) crowd.push({ x: Math.random() * W, y: 82 - Math.pow(Math.random(), 0.7) * 380, c: ['#e94f4f', '#f2d24b', '#4f8de9', '#ffffff', '#6bd06b', '#222'][i % 6], p: Math.random() * 6 });

  function persp(d) { return 1.5 - 0.5 * d; }
  function depthY(d) { return KY + (GLY - KY) * d; }
  function ballScreen(b) {
    return { x: b.x, y: depthY(b.d) - b.z * CB * persp(b.d), r: 11 * (1 - 0.42 * Math.min(b.d, 1.2)), gy: depthY(b.d) };
  }

  function renderLives() {
    var h = '';
    for (var i = 0; i < Math.max(lives, 3); i++) h += '<i' + (i >= lives ? ' class="used"' : '') + '></i>';
    elLives.innerHTML = h;
  }
  function hud() {
    elGoals.textContent = goals; elScore.textContent = score; elStreak.textContent = streak; renderLives();
  }
  function status(t, sub) {
    elStatus.innerHTML = t ? t + (sub ? '<small>' + sub + '</small>' : '') : '';
  }

  function setupShot() {
    var bx = 110 + Math.random() * 140;
    ball = { x: bx, d: 0, z: 0, spin: 0 };
    keeper = { x: GCX + (bx - GCX) * 0.15, tx: GCX, lean: 0, jump: 0, moving: false };
    wall = [];
    if (goals >= 2) {
      var n = 2 + Math.min(3, Math.floor((goals - 2) / 3));
      var lineX = bx + (GCX - bx) * WALL_D;
      var shift = (bx < GCX ? -1 : 1) * 10;
      for (var i = 0; i < n; i++) wall.push({ x: lineX + shift + (i - (n - 1) / 2) * 23, jump: 0 });
    }
    target = { x: GCX + (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 55), z: 0.3 + Math.random() * 0.5, r: 17, hit: false };
    shot = null; trail = []; swipe = null; net = 0;
    kb.aim = (GCX - bx) * 0.5 + (bx < GCX ? 40 : -40); kb.h = 0.75; kb.curve = 0;
    state = 'aim';
    status('');
  }

  function startGame() {
    audio();
    score = 0; goals = 0; streak = 0; lives = 3;
    overlay.classList.add('hide');
    hud(); setupShot(); sfxWhistle();
    elHint.classList.remove('hide');
  }

  function kick(tx, h, bulge, T) {
    h = Math.max(0.05, Math.min(1.7, h));
    bulge = Math.max(-110, Math.min(110, bulge));
    shot = { x0: ball.x, tx: tx, h: h, bulge: bulge, T: T, t: 0, blocked: false, saved: false, done: false, vd: 0 };
    keeper.moving = false;
    state = 'fly';
    elHint.classList.add('hide');
    sfxKick();
  }

  function shotX(d) { return shot.x0 + (shot.tx - shot.x0) * d + 4 * shot.bulge * (d - d * d); }
  function shotZ(d) { var r = d / 0.7; return Math.max(0, shot.h * r * (2 - r)); }

  // ---- 入力 ----
  function toLogical(e) {
    var r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left - ox) / sc, y: (e.clientY - r.top - oy) / sc, t: performance.now() };
  }
  cv.addEventListener('pointerdown', function (e) {
    if (state !== 'aim') return;
    audio();
    swipe = { pts: [toLogical(e)], id: e.pointerId };
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    e.preventDefault();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    swipe.pts.push(toLogical(e));
    if (swipe.pts.length > 80) swipe.pts.splice(1, 1);
  });
  function endSwipe(e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    swipe.pts.push(toLogical(e));
    var pts = swipe.pts; swipe = null;
    if (state !== 'aim') return;
    // 最後の静止部分を除いた区間を使う
    var p0 = pts[0], pn = pts[pts.length - 1];
    var dx = pn.x - p0.x, dy = p0.y - pn.y;
    if (dy < 35) return;
    var len = Math.sqrt(dx * dx + dy * dy);
    // 速さ: 直近の動きを重視（最後の 160ms ぶん）
    var k = pts.length - 1;
    while (k > 0 && pn.t - pts[k].t < 160) k--;
    var seg = pts[k], sdx = pn.x - seg.x, sdy = pn.y - seg.y;
    var dt = Math.max(16, pn.t - seg.t);
    var speedRecent = Math.sqrt(sdx * sdx + sdy * sdy) / dt;
    var speedAll = len / Math.max(16, pn.t - p0.t);
    var speed = Math.max(speedAll, speedRecent * 0.8);
    // カーブ: 弦からのふくらみ
    var dev = 0;
    for (var i = 1; i < pts.length - 1; i++) {
      var cr = (dx * (pts[i].y - p0.y) - (-dy) * (pts[i].x - p0.x)) / len;
      if (Math.abs(cr) > Math.abs(dev)) dev = cr;
    }
    var dist = KY - GLY;
    var tx = ball.x + dx / dy * dist;
    var bulge = dev * dist / len * 0.9;
    if (Math.abs(bulge) < 6) bulge = 0;
    var h = (speed - 0.15) * 0.85;
    var T = Math.max(0.6, Math.min(0.95, 1.05 - speed * 0.25));
    kick(tx, h, bulge, T);
  }
  cv.addEventListener('pointerup', endSwipe);
  cv.addEventListener('pointercancel', function () { swipe = null; });

  window.addEventListener('keydown', function (e) {
    var k = e.key;
    if (state === 'title' || state === 'over') {
      if (k === 'Enter' || k === ' ') { e.preventDefault(); startGame(); }
      return;
    }
    if (state !== 'aim') return;
    var hit = true;
    if (k === 'ArrowLeft') kb.aim -= 6;
    else if (k === 'ArrowRight') kb.aim += 6;
    else if (k === 'ArrowUp') kb.h = Math.min(1.5, kb.h + 0.05);
    else if (k === 'ArrowDown') kb.h = Math.max(0.1, kb.h - 0.05);
    else if (k === 'z' || k === 'Z') kb.curve = Math.max(-100, kb.curve - 10);
    else if (k === 'x' || k === 'X') kb.curve = Math.min(100, kb.curve + 10);
    else if (k === ' ' || k === 'Enter') { audio(); kick(ball.x + kb.aim, kb.h, kb.curve, 0.8); }
    else hit = false;
    if (hit) { kb.used = true; e.preventDefault(); }
  });
  btn.addEventListener('click', startGame);

  // ---- 更新 ----
  function addPop(x, y, text, col) { pops.push({ x: x, y: y, text: text, col: col || '#fff', t: 0 }); }

  function finish(kind) {
    shot.done = true;
    state = 'result'; resultT = 0;
    if (kind === 'goal') {
      var pts = 100 + streak * 50, labels = [];
      var bx = ball.x;
      if (target.hit) { pts += 150; labels.push('ターゲット +150'); }
      if (Math.abs(shot.bulge) > 40) { pts += 50; labels.push('カーブ +50'); }
      if (Math.abs(bx - GCX) > 82) { pts += 50; labels.push('すみ +50'); }
      streak++; goals++; score += pts;
      if (goals % 5 === 0 && lives < 5) { lives++; labels.push('ボール +1'); }
      status('GOAL!', '+' + pts + (labels.length ? '　' + labels.join(' / ') : ''));
      sfxGoal(); net = 1;
      for (var i = 0; i < 40; i++) confetti.push({ x: GCX + (Math.random() - 0.5) * GW, y: GLY - CB, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 160, c: ['#ffd23f', '#ff5d5d', '#4fc3ff', '#fff'][i % 4], t: 0 });
    } else {
      streak = 0; lives--;
      var msg = { save: 'セーブされた…', wall: 'かべにブロック…', wide: 'わくの外…', over: 'バーの上…', post: 'ポスト…' }[kind] || 'ミス';
      status(msg, lives > 0 ? 'のこりボール ' + lives : '');
      sfxMiss();
    }
    hud();
  }

  function update(dt) {
    var i;
    for (i = pops.length - 1; i >= 0; i--) { pops[i].t += dt; pops[i].y -= 30 * dt; if (pops[i].t > 1.2) pops.splice(i, 1); }
    for (i = confetti.length - 1; i >= 0; i--) {
      var c = confetti[i]; c.t += dt; c.vy += 240 * dt; c.x += c.vx * dt; c.y += c.vy * dt;
      if (c.t > 1.6) confetti.splice(i, 1);
    }
    net = Math.max(0, net - dt * 1.2);
    if (!ball) return;

    // キーパーの待機ゆれ
    if (state === 'aim') {
      keeper.x += (GCX + (ball.x - GCX) * 0.15 + Math.sin(performance.now() / 500) * 10 - keeper.x) * Math.min(1, dt * 3);
    }

    if (state === 'fly' || (state === 'result' && shot && !shot.stopped)) {
      if (!shot.done) {
        shot.t += dt;
        var prevD = ball.d;
        var d = Math.min(1, shot.t / shot.T);
        ball.d = d; ball.x = shotX(d); ball.z = shotZ(d);
        ball.spin += dt * 20;
        trail.push({ x: ball.x, d: ball.d, z: ball.z });
        if (trail.length > 14) trail.shift();

        // キーパー反応
        var reactD = Math.max(0.33, 0.55 - goals * 0.015);
        var kspd = Math.min(215, 125 + goals * 7);
        if (d >= reactD) {
          keeper.moving = true;
          // キーパーは今の飛び方から着地点を予測する（カーブにはだまされる）
          var slope = (shot.tx - shot.x0) + 4 * shot.bulge * (1 - 2 * d);
          var pred = ball.x + slope * (1 - d);
          var diff = pred - keeper.x;
          var mv = Math.max(-kspd * dt, Math.min(kspd * dt, diff));
          keeper.x += mv;
          keeper.lean = Math.max(-1, Math.min(1, (keeper.lean + mv / 6)));
          var tz = shotZ(1);
          keeper.jump = Math.min(1, keeper.jump + dt * 3 * (tz > 0.5 ? 1 : 0.3));
        }

        // かべ
        if (prevD < WALL_D && d >= WALL_D && wall.length) {
          for (i = 0; i < wall.length; i++) {
            var r = ballScreen(ball).r;
            if (Math.abs(ball.x - wall[i].x) < 11 + r && ball.z < WALL_H) {
              shot.blocked = true; sfxHit();
              shot.vd = -0.6; shot.vx = (ball.x - wall[i].x) * 4;
              finish('wall'); return;
            }
          }
        }
        for (i = 0; i < wall.length; i++) if (d > 0.15 && d < WALL_D) wall[i].jump = Math.min(1, wall[i].jump + dt * 4);

        // ターゲット判定（ゴール面）
        if (d >= 1) {
          var br = ballScreen(ball).r;
          var half = GW / 2;
          var off = Math.abs(ball.x - GCX);
          if (ball.z >= 1 + 0.05) { shot.vd = 0.35; finish('over'); return; }
          if (off > half + br) { shot.vd = 0.35; finish('wide'); return; }
          if (off > half - br || (ball.z > 1 - 0.08 && off < half)) {
            // ポスト・バーに当たった
            if (off > half - br * 0.3 || ball.z > 1 - 0.03) { sfxHit(); shot.vd = -0.4; shot.vx = (ball.x - GCX) * 0.6; finish('post'); return; }
          }
          var kr = ballScreen(ball).r;
          var reach = 0.82 + keeper.jump * 0.2;
          if (Math.abs(ball.x - keeper.x) < 19 + kr && ball.z < reach) {
            sfxHit(); shot.vd = -0.5; shot.vx = (ball.x - keeper.x) * 5;
            finish('save'); return;
          }
          var tdx = ball.x - target.x, tdz = (ball.z - target.z) * CB;
          if (Math.sqrt(tdx * tdx + tdz * tdz) < target.r + br) target.hit = true;
          shot.vd = 0.12;
          finish('goal'); return;
        }
      } else {
        // 結果後の余韻
        ball.d += shot.vd * dt;
        if (shot.vx) ball.x += shot.vx * dt;
        shot.vd *= (1 - 2.5 * dt);
        if (ball.d > 1.04 && state === 'result' && net > 0) { ball.d = Math.min(ball.d, 1.06); }
        ball.z = Math.max(0, ball.z - dt * 1.2);
      }
    }

    if (state === 'result') {
      resultT += dt;
      keeper.lean *= 0.98;
      if (resultT > 1.7) {
        if (lives <= 0) gameOver();
        else setupShot();
      }
    }
  }

  function gameOver() {
    state = 'over';
    var nb = false;
    if (score > best) { best = score; nb = true; try { localStorage.setItem(KEY, String(best)); } catch (e) {} }
    elBest.textContent = best;
    status('');
    ovTitle.innerHTML = 'ゲームオーバー';
    ovText.innerHTML = 'ゴール <b class="hl">' + goals + '</b> 本<br>スコア <b class="hl">' + score + '</b>' + (nb ? '<br><b class="ok">ハイスコア更新！</b>' : '<br>ベスト ' + best);
    btn.textContent = 'もう一度';
    overlay.classList.remove('hide');
  }

  // ---- 描画 ----
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#1b6b37'; ctx.fillRect(0, 0, cw, ch);
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
    drawField();
    drawGoalBack();
    var ballFar = ball && ball.d >= 1;
    if (ballFar) drawBall();
    drawKeeper();
    drawGoalFront();
    if (ball && ball.d > WALL_D && !ballFar) drawBall();
    drawWall();
    if (ball && ball.d <= WALL_D) drawBall();
    drawAim();
    drawFx();
  }

  function drawField() {
    var t = performance.now() / 1000;
    // スタンド
    ctx.fillStyle = '#20263a'; ctx.fillRect(-200, -400, W + 400, 490);
    for (var i = 0; i < crowd.length; i++) {
      var c = crowd[i];
      var bob = state === 'result' && net > 0 ? Math.abs(Math.sin(t * 10 + c.p)) * 4 : Math.sin(t * 2 + c.p) * 0.6;
      ctx.fillStyle = c.c; ctx.beginPath(); ctx.arc(c.x, c.y - bob, 3.2, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#3a4056'; ctx.fillRect(-200, 86, W + 400, 6);
    // 広告ボード
    ctx.fillStyle = '#e9eef5'; ctx.fillRect(-200, 92, W + 400, 12);
    ctx.fillStyle = '#1f8f4a'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
    for (var j = 0; j < 4; j++) ctx.fillText('DAILY MINI GAMES', 45 + j * 90, 101);
    // 芝生（遠近ストライプ）
    var top = 104, bottom = H + 200;
    for (var s = 0; s < 12; s++) {
      var y0 = top + (bottom - top) * Math.pow(s / 12, 1.4);
      var y1 = top + (bottom - top) * Math.pow((s + 1) / 12, 1.4);
      ctx.fillStyle = s % 2 ? '#2f9a52' : '#38a85c';
      ctx.fillRect(-200, y0, W + 400, y1 - y0 + 1);
    }
    // ライン
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-200, GLY); ctx.lineTo(W + 200, GLY); ctx.stroke();
    // ペナルティエリア
    var bw0 = GW * 1.9, by = depthY(0.42), bw1 = GW * 2.4;
    ctx.beginPath();
    ctx.moveTo(GCX - bw0 / 2, GLY); ctx.lineTo(GCX - bw1 / 2, by); ctx.lineTo(GCX + bw1 / 2, by); ctx.lineTo(GCX + bw0 / 2, GLY);
    ctx.stroke();
    var gy2 = depthY(0.14);
    ctx.beginPath();
    ctx.moveTo(GCX - GW * 0.75, GLY); ctx.lineTo(GCX - GW * 0.82, gy2); ctx.lineTo(GCX + GW * 0.82, gy2); ctx.lineTo(GCX + GW * 0.75, GLY);
    ctx.stroke();
    // アーク
    ctx.beginPath(); ctx.ellipse(GCX, by, 60, 18, 0, 0.15, Math.PI - 0.15); ctx.stroke();
  }

  function goalPts() {
    var L = GCX - GW / 2, R = GCX + GW / 2, T = GLY - CB, back = 26;
    return { L: L, R: R, T: T, back: back };
  }

  function drawGoalBack() {
    var g = goalPts();
    var ripple = net * 8;
    // ネット背面
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,.08)';
    ctx.beginPath();
    ctx.moveTo(g.L + 10, g.T - g.back * 0.5); ctx.lineTo(g.R - 10, g.T - g.back * 0.5);
    ctx.lineTo(g.R, GLY - 4); ctx.lineTo(g.L, GLY - 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 0.8;
    var nx = 18, ny = 8;
    for (var i = 0; i <= nx; i++) {
      var f = i / nx;
      var xt = g.L + 10 + (g.R - g.L - 20) * f, xb = g.L + (g.R - g.L) * f;
      var bulge = ripple * Math.sin(f * Math.PI) * (ball ? Math.exp(-Math.pow((xb - ball.x) / 50, 2)) : 0);
      ctx.beginPath(); ctx.moveTo(xt, g.T - g.back * 0.5 - bulge); ctx.lineTo(xb, GLY - 4 - bulge * 0.3); ctx.stroke();
    }
    for (var j = 0; j <= ny; j++) {
      var fy = j / ny;
      var y = g.T - g.back * 0.5 + (GLY - 4 - (g.T - g.back * 0.5)) * fy;
      var inset = 10 * (1 - fy);
      ctx.beginPath(); ctx.moveTo(g.L + inset, y); ctx.lineTo(g.R - inset, y); ctx.stroke();
    }
    ctx.restore();
    // ターゲット
    if (target && state !== 'title') {
      var tx = target.x, ty = GLY - target.z * CB;
      var pulse = 1 + Math.sin(performance.now() / 180) * 0.08;
      ctx.save();
      ctx.globalAlpha = target.hit ? 1 : 0.9;
      ctx.strokeStyle = target.hit ? '#ffd23f' : '#ff6b5b'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(tx, ty, target.r * pulse, 0, 7); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tx, ty, target.r * 0.5 * pulse, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(255,107,91,.25)'; ctx.beginPath(); ctx.arc(tx, ty, target.r * pulse, 0, 7); ctx.fill();
      ctx.restore();
    }
  }

  function drawGoalFront() {
    var g = goalPts();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(g.L, GLY); ctx.lineTo(g.L, g.T); ctx.lineTo(g.R, g.T); ctx.lineTo(g.R, GLY); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.15)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(g.L + 2, GLY); ctx.lineTo(g.L + 2, g.T + 2); ctx.lineTo(g.R - 2, g.T + 2); ctx.stroke();
    ctx.lineCap = 'butt';
  }

  function drawPerson(x, footY, h, body, skin, lean, armsUp, jumpPx) {
    var s = h / 60;
    ctx.save();
    ctx.translate(x, footY - jumpPx);
    ctx.rotate(lean * 0.9);
    // 影は外で描画
    ctx.fillStyle = '#1d1d24';
    ctx.fillRect(-7 * s, -22 * s, 5 * s, 22 * s); ctx.fillRect(2 * s, -22 * s, 5 * s, 22 * s);
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-10 * s, -46 * s, 20 * s, 26 * s, 5 * s) : ctx.rect(-10 * s, -46 * s, 20 * s, 26 * s); ctx.fill();
    ctx.strokeStyle = body; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
    ctx.beginPath();
    if (armsUp) { ctx.moveTo(-9 * s, -42 * s); ctx.lineTo(-17 * s, -60 * s); ctx.moveTo(9 * s, -42 * s); ctx.lineTo(17 * s, -60 * s); }
    else { ctx.moveTo(-9 * s, -42 * s); ctx.lineTo(-11 * s, -26 * s); ctx.moveTo(9 * s, -42 * s); ctx.lineTo(11 * s, -26 * s); }
    ctx.stroke();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -52 * s, 7 * s, 0, 7); ctx.fill();
    ctx.restore();
  }

  function drawKeeper() {
    if (!keeper) return;
    var jumpPx = keeper.jump * 10;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(keeper.x, GLY, 16, 4, 0, 0, 7); ctx.fill();
    drawPerson(keeper.x, GLY, 66, '#ff9f1c', '#f1c27d', keeper.lean, true, jumpPx);
    // グローブ
    ctx.save(); ctx.translate(keeper.x, GLY - jumpPx); ctx.rotate(keeper.lean * 0.9);
    ctx.fillStyle = '#fff'; var s = 66 / 60;
    ctx.beginPath(); ctx.arc(-18 * s, -62 * s, 4 * s, 0, 7); ctx.arc(18 * s, -62 * s, 4 * s, 0, 7); ctx.fill();
    ctx.restore();
  }

  function drawWall() {
    if (!wall || !wall.length) return;
    var y = depthY(WALL_D), p = persp(WALL_D);
    var h = WALL_H * CB * p;
    for (var i = 0; i < wall.length; i++) {
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(wall[i].x, y, 12, 4, 0, 0, 7); ctx.fill();
    }
    for (i = 0; i < wall.length; i++) drawPerson(wall[i].x, y, h * 1.05, '#2c5fd6', '#e0ac69', 0, false, wall[i].jump * 4);
  }

  function drawBall() {
    if (!ball) return;
    var b = ballScreen(ball);
    // 軌跡
    if (state !== 'aim') {
      for (var i = 0; i < trail.length; i++) {
        var tp = ballScreen(trail[i]);
        ctx.fillStyle = 'rgba(255,255,255,' + (i / trail.length * 0.35) + ')';
        ctx.beginPath(); ctx.arc(tp.x, tp.y, tp.r * (0.4 + 0.5 * i / trail.length), 0, 7); ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(b.x, b.gy, b.r * 1.1, b.r * 0.35, 0, 0, 7); ctx.fill();
    var g = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.1, b.x, b.y, b.r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#c9cfd6');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
    // 五角形模様
    ctx.save(); ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.clip();
    ctx.fillStyle = '#222';
    for (var k = 0; k < 3; k++) {
      var a = ball.spin + k * 2.1;
      var px = b.x + Math.cos(a) * b.r * 0.62, py = b.y + Math.sin(a) * b.r * 0.62;
      pent(px, py, b.r * 0.32, a);
    }
    pent(b.x + Math.cos(ball.spin) * b.r * 0.1, b.y + Math.sin(ball.spin) * b.r * 0.1, b.r * 0.3, ball.spin);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.stroke();
  }
  function pent(x, y, r, a) {
    ctx.beginPath();
    for (var i = 0; i < 5; i++) {
      var t = a + i * Math.PI * 2 / 5;
      if (i) ctx.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r); else ctx.moveTo(x + Math.cos(t) * r, y + Math.sin(t) * r);
    }
    ctx.closePath(); ctx.fill();
  }

  function drawAim() {
    if (state !== 'aim') return;
    if (swipe && swipe.pts.length > 1) {
      ctx.strokeStyle = 'rgba(255,230,90,.85)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (var i = 0; i < swipe.pts.length; i++) {
        var p = swipe.pts[i]; if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
      }
      ctx.stroke();
    } else if (kb.used) {
      // キーボード用の予測ライン
      var save = shot;
      shot = { x0: ball.x, tx: ball.x + kb.aim, h: kb.h, bulge: kb.curve };
      ctx.fillStyle = 'rgba(255,230,90,.8)';
      for (var d = 0.08; d <= 1.001; d += 0.08) {
        var bp = ballScreen({ x: shotX(d), d: d, z: shotZ(d) });
        ctx.beginPath(); ctx.arc(bp.x, bp.y, 2.5, 0, 7); ctx.fill();
      }
      shot = save;
    } else {
      // スワイプのヒント（ボールの上に上向き矢印）
      var b = ballScreen(ball);
      var t = (performance.now() / 900) % 1;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - t)) + ')'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      var yy = b.y - 20 - t * 40;
      ctx.beginPath(); ctx.moveTo(b.x - 8, yy + 8); ctx.lineTo(b.x, yy); ctx.lineTo(b.x + 8, yy + 8); ctx.stroke();
    }
  }

  function drawFx() {
    for (var i = 0; i < confetti.length; i++) {
      var c = confetti[i]; ctx.fillStyle = c.c; ctx.fillRect(c.x, c.y, 4, 6);
    }
    ctx.textAlign = 'center'; ctx.font = 'bold 14px sans-serif';
    for (i = 0; i < pops.length; i++) {
      ctx.globalAlpha = Math.max(0, 1 - pops[i].t / 1.2); ctx.fillStyle = pops[i].col;
      ctx.fillText(pops[i].text, pops[i].x, pops[i].y);
    }
    ctx.globalAlpha = 1;
  }

  // ---- ループ ----
  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    update(dt); draw();
    requestAnimationFrame(loop);
  }
  resize();
  setupShot(); state = 'title';
  hud();
  requestAnimationFrame(loop);
})();

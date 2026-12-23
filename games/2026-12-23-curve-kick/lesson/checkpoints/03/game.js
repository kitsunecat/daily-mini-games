(function () {
  'use strict';

  // ---- 論理座標 ----
  var W = 360, H = 560;
  var GLY = 150;          // ゴールラインのy
  var KY = 490;           // キック地点のy
  var GCX = 180;          // ゴール中央
  var GW = 230;           // ゴール幅
  var CB = 80;            // クロスバーの高さ(px, ゴールライン上)

  var cv = document.getElementById('cv');
  var ctx = cv.getContext('2d');
  var $ = function (id) { return document.getElementById(id); };
  var elGoals = $('goals'), elScore = $('score'), elBest = $('best');
  var elLives = $('lives'), elStreak = $('streak'), elStatus = $('status'), elHint = $('hint');
  var overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), btn = $('start');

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

  // ---- 状態 ----
  var state = 'title'; // title | aim | fly | result | over
  var ball;
  var crowd = [];
  for (var i = 0; i < 520; i++) crowd.push({ x: Math.random() * W, y: 82 - Math.pow(Math.random(), 0.7) * 380, c: ['#e94f4f', '#f2d24b', '#4f8de9', '#ffffff', '#6bd06b', '#222'][i % 6], p: Math.random() * 6 });

  function persp(d) { return 1.5 - 0.5 * d; }
  function depthY(d) { return KY + (GLY - KY) * d; }
  function ballScreen(b) {
    return { x: b.x, y: depthY(b.d) - b.z * CB * persp(b.d), r: 11 * (1 - 0.42 * Math.min(b.d, 1.2)), gy: depthY(b.d) };
  }

  function setupShot() {
    var bx = 110 + Math.random() * 140;
    ball = { x: bx, d: 0, z: 0, spin: 0 };
    state = 'aim';
  }

  function startGame() {
    overlay.classList.add('hide');
    setupShot();
  }
  btn.addEventListener('click', startGame);

  // ---- 更新 ----
  function update(dt) {
  }

  // ---- 描画 ----
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#1b6b37'; ctx.fillRect(0, 0, cw, ch);
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
    drawField();
    drawGoalBack();
    drawGoalFront();
    drawBall();
  }

  function drawField() {
    var t = performance.now() / 1000;
    // スタンド
    ctx.fillStyle = '#20263a'; ctx.fillRect(-200, -400, W + 400, 490);
    for (var i = 0; i < crowd.length; i++) {
      var c = crowd[i];
      var bob = Math.sin(t * 2 + c.p) * 0.6;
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
      ctx.beginPath(); ctx.moveTo(xt, g.T - g.back * 0.5); ctx.lineTo(xb, GLY - 4); ctx.stroke();
    }
    for (var j = 0; j <= ny; j++) {
      var fy = j / ny;
      var y = g.T - g.back * 0.5 + (GLY - 4 - (g.T - g.back * 0.5)) * fy;
      var inset = 10 * (1 - fy);
      ctx.beginPath(); ctx.moveTo(g.L + inset, y); ctx.lineTo(g.R - inset, y); ctx.stroke();
    }
    ctx.restore();
  }

  function drawGoalFront() {
    var g = goalPts();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(g.L, GLY); ctx.lineTo(g.L, g.T); ctx.lineTo(g.R, g.T); ctx.lineTo(g.R, GLY); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.15)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(g.L + 2, GLY); ctx.lineTo(g.L + 2, g.T + 2); ctx.lineTo(g.R - 2, g.T + 2); ctx.stroke();
    ctx.lineCap = 'butt';
  }

  function drawBall() {
    if (!ball) return;
    var b = ballScreen(ball);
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

  // ---- ループ ----
  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    update(dt); draw();
    requestAnimationFrame(loop);
  }
  resize();
  setupShot(); state = 'title';
  requestAnimationFrame(loop);
})();

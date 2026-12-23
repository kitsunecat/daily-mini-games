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
  var crowd = [];
  for (var i = 0; i < 520; i++) crowd.push({ x: Math.random() * W, y: 82 - Math.pow(Math.random(), 0.7) * 380, c: ['#e94f4f', '#f2d24b', '#4f8de9', '#ffffff', '#6bd06b', '#222'][i % 6], p: Math.random() * 6 });

  function depthY(d) { return KY + (GLY - KY) * d; }

  function startGame() {
    overlay.classList.add('hide');
    state = 'aim';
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

  // ---- ループ ----
  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    update(dt); draw();
    requestAnimationFrame(loop);
  }
  resize();
  requestAnimationFrame(loop);
})();

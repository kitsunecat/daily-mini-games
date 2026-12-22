(function () {
  'use strict';

  var W = 360, H = 560, GY = 500, CELL = 24, GRAV = 900;
  var CANNON = { x: 46, y: GY - 20 };
  var MAXV = 860, BALL_R = 9;

  var cv = document.getElementById('cv');
  var ctx = cv.getContext('2d');
  var $ = function (id) { return document.getElementById(id); };
  var elStage = $('stage'), elScore = $('score'), elBest = $('best');
  var elShots = $('shots'), elCores = $('cores'), elBalls = $('balls');
  var elStatus = $('status'), overlay = $('overlay');
  var ovTitle = $('ov-title'), ovText = $('ov-text'), btn = $('start');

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

  // ---------- state ----------
  var state = 'title'; // title | ready | flying | settle | clear | over
  var aimAng = -0.75, aimPow = 0.7;
  var clouds = [];

  for (var ci = 0; ci < 5; ci++) clouds.push({ x: Math.random() * W, y: 40 + Math.random() * 160, s: 0.6 + Math.random() * 0.8 });

  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }

  function startGame() {
    overlay.classList.add('hide');
    state = 'ready';
  }

  // ---------- input ----------
  window.addEventListener('keydown', function (e) {
    if (state !== 'ready') return;
    if (e.key === 'ArrowLeft') { aimAng = Math.max(-1.45, aimAng - 0.03); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { aimAng = Math.min(0.15, aimAng + 0.03); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { aimPow = Math.min(1, aimPow + 0.02); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { aimPow = Math.max(0.05, aimPow - 0.02); e.preventDefault(); }
  });
  btn.addEventListener('click', startGame);

  // ---------- update ----------
  function update(dt) {
    for (var c = 0; c < clouds.length; c++) { clouds[c].x += dt * 6 * clouds[c].s; if (clouds[c].x > W + 60) clouds[c].x = -60; }
    if (state === 'title') return;
  }

  // ---------- draw ----------
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var sky = ctx.createLinearGradient(0, 0, 0, ch);
    sky.addColorStop(0, '#5fb0ea'); sky.addColorStop(1, '#cdeafc');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, cw, ch);

    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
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
  requestAnimationFrame(loop);
})();

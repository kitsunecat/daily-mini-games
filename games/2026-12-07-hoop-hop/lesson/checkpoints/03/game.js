(() => {
  'use strict';

  // ---- 定数 ----
  const W = 360;          // ワールドの横幅（この幅を画面幅に合わせて拡大縮小）
  const R = 13;           // ボール半径
  const RIM = 36;         // リングの半幅
  const RIM_R = 4;        // リング端の当たり半径

  // ---- 要素 ----
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const comboEl = document.getElementById('combo');

  // ---- 画面サイズ ----
  let cssW = 360, cssH = 640, scale = 1, viewH = 640, dpr = 1;
  function resize() {
    const r = stage.getBoundingClientRect();
    cssW = Math.max(1, r.width); cssH = Math.max(1, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
    scale = cssW / W;
    viewH = cssH / scale;
  }
  window.addEventListener('resize', resize);
  resize();

  // ---- 状態 ----
  let state = 'title'; // title / rest / fly / over
  let cur = null, next = null;
  const ball = { x: 0, y: 0, vx: 0, vy: 0, rot: 0, spin: 0 };
  let camY = 0, camTarget = 0;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function makeBasket(x, y, vx) {
    return { x, y, vx: vx || 0, tilt: 0, pop: 0 };
  }

  function spawnNext() {
    const left = cur.x > W / 2;
    const x = left ? rand(60, 140) : rand(220, 300);
    const maxDy = Math.min(230, viewH * 0.52);
    const dy = rand(Math.min(140, maxDy - 20), maxDy);
    let vx = 0;
    next = makeBasket(x, cur.y - dy, vx);
  }

  function placeBallInBasket(b) {
    ball.x = b.x; ball.y = b.y + 12;
    ball.vx = 0; ball.vy = 0; ball.spin *= 0.3;
  }

  function startGame() {
    resize();
    cur = makeBasket(100, viewH * 0.72, 0);
    camY = 0; camTarget = 0;
    spawnNext();
    placeBallInBasket(cur);
    state = 'rest';
    overlay.classList.add('hide');
  }

  // ---- 入力 ----
  startBtn.addEventListener('click', (e) => { e.stopPropagation(); startGame(); });

  // ---- 描画 ----
  function sy(y) { return (y - camY); }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, viewH);
    g.addColorStop(0, 'hsl(230,45%,14%)');
    g.addColorStop(1, 'hsl(245,40%,20%)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, viewH);
    // 星
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 40; i++) {
      const x = (i * 97) % W;
      const yy = (i * 173) % (viewH + 40) - 20;
      ctx.fillRect(x, yy, (i % 3) + 1, (i % 3) + 1);
    }
  }

  function drawNetBack(b, alpha, isNext) {
    const y = sy(b.y);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(b.x, y);
    ctx.rotate(b.tilt);
    const s = 1 + b.pop * 0.25;
    ctx.scale(s, s);
    // 後ろ側のリング
    ctx.strokeStyle = isNext ? '#c75a12' : '#9c4a12';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, 0, RIM, 7, 0, Math.PI, Math.PI * 2); ctx.stroke();
    // ネット
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.5;
    const depth = 38, bot = RIM * 0.55;
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      ctx.beginPath();
      ctx.moveTo(-RIM + t * RIM * 2, 0);
      ctx.lineTo(-bot + t * bot * 2, depth);
      ctx.stroke();
    }
    for (let j = 1; j <= 3; j++) {
      const t = j / 3.4;
      const w = RIM - (RIM - bot) * t;
      ctx.beginPath(); ctx.moveTo(-w, depth * t); ctx.lineTo(w, depth * t); ctx.stroke();
    }
    ctx.restore();
  }

  function drawRimFront(b, alpha, isNext) {
    const y = sy(b.y);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(b.x, y);
    ctx.rotate(b.tilt);
    const s = 1 + b.pop * 0.25;
    ctx.scale(s, s);
    ctx.strokeStyle = isNext ? '#ff8a2a' : '#e2702a';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(0, 0, RIM, 7, 0, 0, Math.PI); ctx.stroke();
    ctx.fillStyle = '#ffb26b';
    ctx.beginPath(); ctx.arc(-RIM, 0, RIM_R, 0, Math.PI * 2); ctx.arc(RIM, 0, RIM_R, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawBall(x, y, rot) {
    ctx.save();
    ctx.translate(x, sy(y));
    ctx.rotate(rot);
    const g = ctx.createRadialGradient(-4, -5, 2, 0, 0, R);
    g.addColorStop(0, '#ffb15c');
    g.addColorStop(1, '#e0611a');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a2208';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-R, 0); ctx.lineTo(R, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -R); ctx.lineTo(0, R); ctx.stroke();
    ctx.beginPath(); ctx.arc(-R * 1.25, 0, R * 0.85, -0.75, 0.75); ctx.stroke();
    ctx.beginPath(); ctx.arc(R * 1.25, 0, R * 0.85, Math.PI - 0.75, Math.PI + 0.75); ctx.stroke();
    ctx.restore();
  }

  function render() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    drawBackground();
    if (!cur) return;

    drawNetBack(next, 1, true);
    drawNetBack(cur, 1, false);

    // ボールは「ネットと奥のリング」と「手前のリング」の間に描く
    drawBall(ball.x, ball.y, ball.rot);
    drawRimFront(next, 1, true);
    drawRimFront(cur, 1, false);
  }

  // ---- ループ ----
  let last = performance.now();
  function loop(now) {
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.1) dt = 0.1;
    render();
    requestAnimationFrame(loop);
  }

  // タイトル画面の背景用に配置だけしておく
  cur = makeBasket(100, viewH * 0.72, 0);
  spawnNext();
  placeBallInBasket(cur);
  requestAnimationFrame(loop);
})();

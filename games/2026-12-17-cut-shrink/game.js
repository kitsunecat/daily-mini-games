(() => {
  'use strict';
  const W = 360, H = 540, BR = 11;
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const ui = {
    stage: $('stage-no'), score: $('score'), best: $('best'), bar: $('areabar'), mark: $('goalmark'),
    pct: $('areapct'), goal: $('goal'), cuts: $('cuts'), lives: $('lives'), msg: $('msg'),
    overlay: $('overlay'), ovTitle: $('ov-title'), ovText: $('ov-text'), start: $('start')
  };
  const KEY = 'dmg-cut-shrink-best';
  let best = 0;
  try { best = parseInt(localStorage.getItem(KEY), 10) || 0; } catch (e) { best = 0; }
  ui.best.textContent = best;

  // ---------- audio ----------
  let actx = null;
  function beep(freq, dur, type, vol, slide) {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur);
    } catch (e) { /* no audio */ }
  }

  // ---------- geometry ----------
  const cross = (ax, ay, bx, by) => ax * by - ay * bx;
  function area(p) {
    let s = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; }
    return s / 2;
  }
  function centroid(p) {
    let cx = 0, cy = 0, a = 0;
    for (let i = 0; i < p.length; i++) {
      const q = p[i], r = p[(i + 1) % p.length], f = q.x * r.y - r.x * q.y;
      a += f; cx += (q.x + r.x) * f; cy += (q.y + r.y) * f;
    }
    a *= 0.5;
    if (Math.abs(a) < 1e-6) return { x: p[0].x, y: p[0].y };
    return { x: cx / (6 * a), y: cy / (6 * a) };
  }
  function inside(p, x, y) {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[i], b = p[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  }
  function segInter(a, b, c, d) {
    const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y };
    const den = cross(r.x, r.y, s.x, s.y);
    if (Math.abs(den) < 1e-9) return null;
    const t = cross(c.x - a.x, c.y - a.y, s.x, s.y) / den;
    const u = cross(c.x - a.x, c.y - a.y, r.x, r.y) / den;
    return (t >= 0 && t <= 1 && u >= 0 && u <= 1) ? { x: a.x + r.x * t, y: a.y + r.y * t } : null;
  }
  // chord of infinite line a-b through convex polygon
  function chord(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, pts = [];
    for (let i = 0; i < p.length; i++) {
      const q = p[i], r = p[(i + 1) % p.length];
      const sq = cross(dx, dy, q.x - a.x, q.y - a.y), sr = cross(dx, dy, r.x - a.x, r.y - a.y);
      if ((sq > 0) !== (sr > 0)) { const t = sq / (sq - sr); pts.push({ x: q.x + (r.x - q.x) * t, y: q.y + (r.y - q.y) * t }); }
    }
    return pts.length >= 2 ? [pts[0], pts[1]] : null;
  }
  function split(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, A = [], B = [];
    for (let i = 0; i < p.length; i++) {
      const q = p[i], r = p[(i + 1) % p.length];
      const sq = cross(dx, dy, q.x - a.x, q.y - a.y), sr = cross(dx, dy, r.x - a.x, r.y - a.y);
      (sq > 0 ? A : B).push({ x: q.x, y: q.y });
      if ((sq > 0) !== (sr > 0)) {
        const t = sq / (sq - sr), m = { x: q.x + (r.x - q.x) * t, y: q.y + (r.y - q.y) * t };
        A.push(m); B.push({ x: m.x, y: m.y });
      }
    }
    return [A, B];
  }
  function distSeg(px, py, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
    let t = l ? ((px - a.x) * dx + (py - a.y) * dy) / l : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - a.x - dx * t, py - a.y - dy * t);
  }
  const side = (a, b, x, y) => cross(b.x - a.x, b.y - a.y, x - a.x, y - a.y) > 0;

  // ---------- state ----------
  let state = 'title';
  let stage = 1, score = 0, lives = 3, cuts = 6, goal = 40;
  let board = [], orig = [], origArea = 1, balls = [], falling = [], sparks = [];
  let drag = null, shake = 0, flash = 0, clearT = 0, msgT = 0;

  function makeShape(n) {
    const kinds = n === 1 ? [4] : [4, 5, 6, 6, 7, 8];
    const k = kinds[Math.floor(Math.random() * kinds.length)];
    const pts = [];
    if (k === 4) {
      const w = 140 + Math.random() * 20, h = 200 + Math.random() * 20, rot = n === 1 ? 0 : (Math.random() - 0.5) * 0.5;
      [[-w, -h], [w, -h], [w, h], [-w, h]].forEach(([x, y]) => {
        pts.push({ x: W / 2 + x * Math.cos(rot) - y * Math.sin(rot), y: H / 2 + x * Math.sin(rot) + y * Math.cos(rot) });
      });
    } else {
      const R = 168, rot = Math.random() * Math.PI * 2;
      for (let i = 0; i < k; i++) {
        const a = rot + i / k * Math.PI * 2;
        pts.push({ x: W / 2 + Math.cos(a) * R, y: H / 2 + Math.sin(a) * R * 1.35 });
      }
      // keep within world
      pts.forEach((q) => { q.x = Math.max(12, Math.min(W - 12, q.x)); q.y = Math.max(12, Math.min(H - 12, q.y)); });
    }
    if (area(pts) < 0) pts.reverse();
    return pts;
  }

  function setupStage() {
    board = makeShape(stage);
    orig = board.map((q) => ({ x: q.x, y: q.y }));
    origArea = Math.abs(area(board));
    goal = Math.max(12, 40 - (stage - 1) * 3);
    cuts = stage >= 6 ? 5 : 6;
    const n = Math.min(1 + Math.floor((stage - 1) / 2), 4);
    const sp = 95 + stage * 12;
    balls = [];
    for (let i = 0; i < n; i++) {
      let x, y, tries = 0;
      do {
        x = W / 2 + (Math.random() - 0.5) * 160; y = H / 2 + (Math.random() - 0.5) * 240; tries++;
      } while ((!inside(board, x, y) || balls.some((b) => Math.hypot(b.x - x, b.y - y) < BR * 3)) && tries < 50);
      const a = Math.random() * Math.PI * 2;
      balls.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, hit: 0, hue: [350, 200, 120, 280][i] });
    }
    falling = []; clearT = 0; state = 'play';
    showMsg('STAGE ' + stage, 1.1);
    updateHud();
  }

  function startGame() {
    stage = 1; score = 0; lives = 3;
    ui.overlay.classList.add('hide');
    beep(520, 0.12, 'triangle', 0.12, 780);
    setupStage();
  }

  function remainPct() { return Math.abs(area(board)) / origArea * 100; }

  function updateHud() {
    const p = remainPct();
    ui.stage.textContent = stage;
    ui.score.textContent = score;
    ui.pct.textContent = Math.ceil(p) + '%';
    ui.bar.style.width = Math.min(100, p) + '%';
    ui.bar.classList.toggle('ok', p <= goal);
    ui.mark.style.left = goal + '%';
    ui.goal.textContent = goal + '%';
    ui.cuts.textContent = cuts;
    ui.lives.textContent = '♥'.repeat(Math.max(0, lives)) + '♡'.repeat(Math.max(0, 3 - lives));
  }

  function showMsg(t, d) { ui.msg.textContent = t; ui.msg.classList.add('show'); msgT = d || 1; }

  function loseLife(text) {
    lives--; shake = 0.35; flash = 0.3;
    beep(160, 0.3, 'sawtooth', 0.12, 70);
    showMsg(text, 1.1);
  }

  function addFalling(poly, dir) {
    const c = centroid(poly);
    falling.push({
      pts: poly.map((q) => ({ x: q.x - c.x, y: q.y - c.y })), x: c.x, y: c.y,
      vx: dir * (40 + Math.random() * 60), vy: -60 - Math.random() * 60, ang: 0, va: dir * (1 + Math.random() * 2)
    });
  }

  function tryCut(a, b) {
    if (state !== 'play' || cuts <= 0) return;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 24) return;
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    const ea = { x: a.x - ux * 40, y: a.y - uy * 40 }, eb = { x: b.x + ux * 40, y: b.y + uy * 40 };
    let crosses = false;
    for (let i = 0; i < board.length && !crosses; i++) if (segInter(ea, eb, board[i], board[(i + 1) % board.length])) crosses = true;
    if (!crosses) return;
    const ch = chord(board, a, b);
    if (!ch) return;
    for (let i = 0; i < 14; i++) {
      const t = Math.random();
      sparks.push({ x: ch[0].x + (ch[1].x - ch[0].x) * t, y: ch[0].y + (ch[1].y - ch[0].y) * t,
        vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, life: 0.5, c: '#fff3c4' });
    }
    cuts--;
    const blocked = balls.filter((bl) => distSeg(bl.x, bl.y, ch[0], ch[1]) < BR + 2);
    if (blocked.length) {
      blocked.forEach((bl) => { bl.hit = 0.6; });
      loseLife('ボールに当たった！');
      afterCut(0);
      return;
    }
    const [A, B] = split(board, a, b);
    const aA = Math.abs(area(A)), aB = Math.abs(area(B));
    if (A.length < 3 || B.length < 3 || aA < 1 || aB < 1) { cuts++; return; }
    const inA = balls.filter((bl) => side(a, b, bl.x, bl.y)), inB = balls.filter((bl) => !side(a, b, bl.x, bl.y));
    let keepA = inA.length > inB.length || (inA.length === inB.length && aA >= aB);
    const keep = keepA ? A : B, drop = keepA ? B : A, lost = keepA ? inB : inA;
    const dc = centroid(drop), kc = centroid(keep);
    addFalling(drop, dc.x < kc.x ? -1 : 1);
    const removed = Math.abs(area(drop));
    board = keep;
    beep(880, 0.08, 'square', 0.07, 1400);
    beep(300, 0.25, 'triangle', 0.1, 120);
    if (lost.length) {
      lost.forEach((bl) => { bl.falling = true; bl.vy = -80; bl.vx *= 0.3; });
      falling.push(...lost.map((bl) => ({ ball: bl })));
      balls = balls.filter((bl) => !lost.includes(bl));
      for (let i = 0; i < lost.length; i++) lives--;
      shake = 0.35; flash = 0.3; beep(160, 0.3, 'sawtooth', 0.12, 70);
      showMsg('ボールが落ちた…', 1.1);
    }
    afterCut(removed);
  }

  function afterCut(removed) {
    const gain = Math.round(removed / origArea * 100) * 10;
    score += gain;
    updateHud();
    if (lives <= 0) { gameOver('♥がなくなった！'); return; }
    const p = remainPct();
    if (p <= goal) {
      const bonus = 200 + stage * 50 + cuts * 100 + Math.floor(goal - p) * 20;
      score += bonus;
      state = 'clear'; clearT = 1.4;
      if (stage % 3 === 0 && lives < 3) lives++;
      showMsg('クリア！ +' + bonus, 1.4);
      beep(660, 0.12, 'triangle', 0.12); setTimeout(() => beep(880, 0.12, 'triangle', 0.12), 110); setTimeout(() => beep(1175, 0.2, 'triangle', 0.12), 220);
      updateHud();
    } else if (cuts <= 0) {
      gameOver('カットを使い切った！');
    }
  }

  function gameOver(reason) {
    state = 'over';
    let isBest = false;
    if (score > best) {
      best = score; isBest = true;
      try { localStorage.setItem(KEY, String(best)); } catch (e) { /* ignore */ }
    }
    ui.best.textContent = best;
    setTimeout(() => {
      if (state !== 'over') return;
      ui.ovTitle.textContent = 'ゲームオーバー';
      ui.ovText.innerHTML = reason + '<br>STAGE <b class="hl">' + stage + '</b> ／ スコア <b class="hl">' + score + '</b>' +
        (isBest ? '<br><b class="ball">ハイスコア更新！</b>' : '<br>ベスト ' + best);
      ui.start.textContent = 'もう一度';
      ui.overlay.classList.remove('hide');
    }, 900);
  }

  // ---------- input ----------
  let view = { s: 1, ox: 0, oy: 0 }, dpr = 1;
  function resize() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const s = Math.min(r.width / W, r.height / H) * 0.96;
    view = { s, ox: (r.width - W * s) / 2, oy: (r.height - H * s) / 2 };
  }
  window.addEventListener('resize', resize);
  function toWorld(e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left - view.ox) / view.s, y: (e.clientY - r.top - view.oy) / view.s };
  }
  cv.addEventListener('pointerdown', (e) => {
    if (state !== 'play') return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const p = toWorld(e);
    drag = { a: p, b: p, id: e.pointerId };
  });
  cv.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) drag.b = toWorld(e); });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.b = toWorld(e);
    const d = drag; drag = null;
    tryCut(d.a, d.b);
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', () => { drag = null; });
  ui.start.addEventListener('click', startGame);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !ui.overlay.classList.contains('hide')) { e.preventDefault(); startGame(); }
  });

  // ---------- update ----------
  function stepBall(bl, dt) {
    bl.x += bl.vx * dt; bl.y += bl.vy * dt;
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < board.length; i++) {
        const p = board[i], q = board[(i + 1) % board.length];
        const ex = q.x - p.x, ey = q.y - p.y, el = Math.hypot(ex, ey) || 1;
        const nx = -ey / el, ny = ex / el; // inward for CCW in screen coords (area>0)
        const d = (bl.x - p.x) * nx + (bl.y - p.y) * ny;
        if (d < BR) {
          bl.x += nx * (BR - d); bl.y += ny * (BR - d);
          const vn = bl.vx * nx + bl.vy * ny;
          if (vn < 0) { bl.vx -= 2 * vn * nx; bl.vy -= 2 * vn * ny; }
        }
      }
    }
  }

  function update(dt) {
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) ui.msg.classList.remove('show'); }
    shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt);
    if (state === 'play' || state === 'clear') {
      // ensure orientation stays positive for normals
      if (area(board) < 0) board.reverse();
      balls.forEach((bl) => { stepBall(bl, dt); bl.hit = Math.max(0, bl.hit - dt); });
      // ball-ball bounce
      for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], b = balls[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d > 0 && d < BR * 2) {
          const nx = dx / d, ny = dy / d, o = (BR * 2 - d) / 2;
          a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
          const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rv < 0) { a.vx += rv * nx; a.vy += rv * ny; b.vx -= rv * nx; b.vy -= rv * ny; }
        }
      }
    }
    if (state === 'clear') {
      clearT -= dt;
      if (clearT <= 0) { stage++; setupStage(); }
    }
    falling.forEach((f) => {
      if (f.ball) { f.ball.vy += 1100 * dt; f.ball.x += f.ball.vx * dt; f.ball.y += f.ball.vy * dt; return; }
      f.vy += 1100 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.ang += f.va * dt;
    });
    falling = falling.filter((f) => (f.ball ? f.ball.y : f.y) < H + 300);
    sparks.forEach((s) => { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; });
    sparks = sparks.filter((s) => s.life > 0);
  }

  // ---------- draw ----------
  function polyPath(p) {
    ctx.beginPath(); ctx.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length; i++) ctx.lineTo(p[i].x, p[i].y);
    ctx.closePath();
  }
  function drawBoardShape(p, alpha) {
    ctx.save(); ctx.globalAlpha = alpha;
    polyPath(p);
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#ffd48a'); g.addColorStop(1, '#f19a4c');
    ctx.fillStyle = g; ctx.fill();
    ctx.clip();
    ctx.strokeStyle = 'rgba(160,90,30,.18)'; ctx.lineWidth = 2;
    for (let y = -H; y < H * 2; y += 18) { ctx.beginPath(); ctx.moveTo(-W, y); ctx.lineTo(W * 2, y + 40); ctx.stroke(); }
    ctx.restore();
    ctx.save(); ctx.globalAlpha = alpha;
    polyPath(p); ctx.strokeStyle = '#8a4b1c'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
  }
  function drawBall(bl) {
    const g = ctx.createRadialGradient(bl.x - 4, bl.y - 4, 2, bl.x, bl.y, BR);
    g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'hsl(' + bl.hue + ',90%,65%)'); g.addColorStop(1, 'hsl(' + bl.hue + ',80%,40%)');
    ctx.beginPath(); ctx.arc(bl.x, bl.y, BR, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    if (bl.hit > 0) { ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,60,60,' + bl.hit / 0.6 + ')'; ctx.beginPath(); ctx.arc(bl.x, bl.y, BR + 5, 0, Math.PI * 2); ctx.stroke(); }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    let sx = 0, sy = 0;
    if (shake > 0) { sx = (Math.random() - 0.5) * 10 * shake / 0.35; sy = (Math.random() - 0.5) * 10 * shake / 0.35; }
    ctx.translate(view.ox + sx * view.s, view.oy + sy * view.s);
    ctx.scale(view.s, view.s);
    if (board.length) {
      // original outline + goal hint
      ctx.save(); polyPath(orig); ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
      falling.forEach((f) => {
        if (f.ball) return;
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.ang); drawBoardShape(f.pts, 0.85); ctx.restore();
      });
      drawBoardShape(board, 1);
      balls.forEach(drawBall);
      falling.forEach((f) => { if (f.ball) drawBall(f.ball); });
      if (drag && state === 'play') {
        const len = Math.hypot(drag.b.x - drag.a.x, drag.b.y - drag.a.y);
        if (len > 8) {
          const ch = chord(board, drag.a, drag.b);
          if (ch) {
            const danger = balls.some((bl) => distSeg(bl.x, bl.y, ch[0], ch[1]) < BR + 2);
            ctx.save(); ctx.setLineDash([10, 7]); ctx.lineWidth = 3;
            ctx.strokeStyle = danger ? 'rgba(255,80,90,.95)' : 'rgba(255,255,255,.95)';
            ctx.beginPath(); ctx.moveTo(ch[0].x, ch[0].y); ctx.lineTo(ch[1].x, ch[1].y); ctx.stroke(); ctx.restore();
          }
          ctx.beginPath(); ctx.moveTo(drag.a.x, drag.a.y); ctx.lineTo(drag.b.x, drag.b.y);
          ctx.strokeStyle = 'rgba(255,240,200,.5)'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
        }
      }
      sparks.forEach((s) => { ctx.globalAlpha = Math.max(0, s.life / 0.5); ctx.fillStyle = s.c; ctx.fillRect(s.x - 2, s.y - 2, 4, 4); });
      ctx.globalAlpha = 1;
    }
    if (flash > 0) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = 'rgba(255,40,70,' + flash * 0.6 + ')'; ctx.fillRect(0, 0, cv.width, cv.height);
    }
  }

  // title demo board
  function demo() { stage = 1; board = makeShape(2); orig = board.map((q) => ({ x: q.x, y: q.y })); origArea = Math.abs(area(board)); balls = []; updateHud(); }

  let last = performance.now();
  function loop(t) {
    const dt = Math.min(0.033, (t - last) / 1000); last = t;
    update(dt); draw();
    requestAnimationFrame(loop);
  }
  resize(); demo();
  requestAnimationFrame(loop);
})();

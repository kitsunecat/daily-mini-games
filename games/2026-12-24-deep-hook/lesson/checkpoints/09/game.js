(() => {
  'use strict';
  const KEY = 'deep-hook-best';
  const M = 8; // 1m = 8px (world)
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const wrap = document.getElementById('wrap');
  const overlay = document.getElementById('overlay');
  const statusEl = document.getElementById('status');
  const el = id => document.getElementById(id);

  let W = 360, H = 600, dpr = 1;
  let best = 0;
  try { best = parseInt(localStorage.getItem(KEY), 10) || 0; } catch (e) { best = 0; }
  el('best').textContent = best;

  function resize() {
    const r = wrap.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(200, r.width); H = Math.max(300, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);

  // ---- audio ----
  let ac = null;
  function beep(f, d, type, vol) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(vol || 0.08, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
    } catch (e) { /* noop */ }
  }

  // ---- fish types ----
  const TYPES = [
    { name: 'こざかな', min: 0, val: 10, len: 18, col: '#9be7ff', fin: '#4fb3d9', sp: 40 },
    { name: 'しまうお', min: 25, val: 30, len: 24, col: '#ffd59b', fin: '#e89a3c', sp: 55 },
    { name: 'あおざかな', min: 55, val: 70, len: 30, col: '#7fa8ff', fin: '#3d5fd1', sp: 65 },
    { name: 'あかめ', min: 90, val: 150, len: 34, col: '#ff8a80', fin: '#c6403a', sp: 75 },
    { name: 'ちょうちん', min: 130, val: 300, len: 36, col: '#b48cff', fin: '#6e46c9', sp: 50, lamp: true },
  ];
  const GOLD = { name: 'きんのさかな', val: 800, len: 26, col: '#ffd700', fin: '#d4a000', sp: 110, gold: true };

  // ---- state ----
  let state = 'title';
  let score = 0, casts = 5, lineLen = 50, cap = 4, reach = 14;
  let hookX = 0, targetX = 0, hookY = 0, camY = 0, maxY = 0;
  let fish = [], caught = [], bubbles = [], pops = [];
  let lastT = 0, t = 0, shake = 0, deepest = 0, stun = 0;
  let keyL = false, keyR = false;

  function updHud() {
    el('casts').textContent = casts;
    el('score').textContent = score;
    el('best').textContent = best;
    el('depth').textContent = Math.max(0, Math.floor(hookY / M));
    el('line').textContent = lineLen;
    const fb = el('fishbar');
    if (fb.childElementCount !== cap) {
      fb.innerHTML = '';
      for (let i = 0; i < cap; i++) fb.appendChild(document.createElement('i'));
    }
    [...fb.children].forEach((c, i) => c.classList.toggle('on', i < caught.length));
  }

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function spawnFish() {
    fish = [];
    const bottom = (lineLen + 25) * M;
    let y = 14 * M;
    while (y < bottom) {
      const d = y / M;
      let f;
      if (d > 20 && Math.random() < Math.min(0.22, 0.06 + d / 900)) {
        f = { jelly: true, r: 13 + Math.random() * 5, sp: rnd(12, 28) };
      } else if (d > 40 && Math.random() < 0.035) {
        f = Object.assign({}, GOLD);
      } else {
        const ok = TYPES.filter(tp => tp.min <= d);
        let tp = ok[ok.length - 1];
        if (ok.length > 1 && Math.random() < 0.35) tp = ok[ok.length - 2];
        if (ok.length > 2 && Math.random() < 0.15) tp = ok[Math.floor(Math.random() * (ok.length - 2))];
        f = Object.assign({}, tp);
      }
      f.y = y; f.x = rnd(20, W - 20);
      f.dir = Math.random() < 0.5 ? -1 : 1;
      f.vx = (f.sp || 30) * rnd(0.7, 1.3) * f.dir;
      f.ph = Math.random() * 6;
      fish.push(f);
      y += rnd(34, 62) * (1 - Math.min(0.35, d / 500));
    }
  }

  function startGame() {
    score = 0; casts = 5; lineLen = 50; cap = 4; reach = 14;
    hideOverlay();
    newCast();
  }

  function newCast() {
    caught = []; pops = []; deepest = 0; stun = 0;
    hookX = targetX = W / 2; hookY = 0; camY = 0;
    maxY = lineLen * M;
    spawnFish();
    state = 'down';
    flash('しずめ！', 900);
    beep(520, 0.12, 'triangle');
    updHud();
  }

  let flashT = 0;
  function flash(txt, ms) { statusEl.textContent = txt; flashT = ms / 1000; }

  function startUp(msg) {
    state = 'up';
    flash(msg || 'まきあげ！ 魚にさわれ', 1000);
    beep(330, 0.15, 'square', 0.05);
  }

  function hookFish(f) {
    caught.push(f);
    f.caught = true;
    const v = Math.round(f.val * (1 + f.y / M / 100));
    f.score = v;
    pops.push({ x: f.x, y: f.y, txt: '+' + v, life: 1, col: f.gold ? '#ffd700' : '#fff' });
    beep(f.gold ? 1200 : 700 + caught.length * 80, 0.1, 'triangle');
    for (let i = 0; i < 6; i++) bubbles.push({ x: f.x, y: f.y, vy: -rnd(30, 80), vx: rnd(-20, 20), life: rnd(0.5, 1) });
  }

  function jellyHit(j) {
    j.hitCd = 1.2;
    shake = 0.3;
    stun = 0.5;
    beep(140, 0.25, 'sawtooth', 0.06);
    if (state === 'down') { startUp('ビリッ！ クラゲだ'); return; }
    let lost = 0;
    for (let i = 0; i < 2 && caught.length; i++) {
      const f = caught.pop(); f.caught = false; f.x = hookX; f.y = hookY + 10; f.vx = (i ? -1 : 1) * 120; f.dir = Math.sign(f.vx); f.flee = 1.5; lost++;
    }
    flash(lost ? 'ビリッ！ ' + lost + '匹にげた…' : 'ビリッ！', 900);
  }

  function finishCast() {
    state = 'result';
    let sum = 0;
    caught.forEach(f => { sum += f.score; });
    const full = caught.length >= cap;
    score += sum;
    casts -= 1;
    if (full) casts += 1;
    if (score > best) { best = score; try { localStorage.setItem(KEY, String(best)); } catch (e) { /* noop */ } }
    updHud();
    beep(880, 0.2, 'triangle'); setTimeout(() => beep(1175, 0.25, 'triangle'), 120);
    const list = caught.length ? caught.map(f => f.name + ' ' + f.score).join('、') : 'ボウズ…';
    const head = '<h1>' + (full ? 'フック満タン！' : caught.length ? 'つれた！' : 'ざんねん') + '</h1>' +
      '<p class="tally">最深 ' + Math.floor(deepest / M) + 'm<br>' + list + '</p>' +
      '<div class="big">+' + sum + '</div>' + (full ? '<p class="tally"><b class="ok">投数 +1！</b></p>' : '');
    if (casts <= 0) {
      setTimeout(() => {
        state = 'over';
        showOverlay(head.replace(/<h1>.*?<\/h1>/, '<h1>ゲームオーバー</h1>') +
          '<p class="tally">合計スコア <b class="hl">' + score + '</b>' + (score >= best && score > 0 ? '<br><b class="ok">ハイスコア更新！</b>' : '') + '</p>' +
          '<button id="start" type="button">もう一度</button>');
      }, 400);
      return;
    }
    const opts = [
      { k: 'line', t: 'ロングライン', d: 'ラインが 20m のびる（いまは ' + lineLen + 'm）' },
      { k: 'cap', t: 'ビッグフック', d: 'つれる数が +2（いまは ' + cap + '匹）' },
      { k: 'reach', t: 'マグネット', d: 'さわれる範囲が広がる' },
    ];
    setTimeout(() => {
      showOverlay(head + '<p class="tally">強化をひとつえらぼう（のこり ' + casts + '投）</p><div class="cards">' +
        opts.map(o => '<button class="card" type="button" data-up="' + o.k + '"><b>' + o.t + '</b>' + o.d + '</button>').join('') + '</div>');
    }, 400);
  }

  function applyUp(k) {
    if (k === 'line') lineLen += 20;
    else if (k === 'cap') cap += 2;
    else reach += 5;
    hideOverlay();
    newCast();
  }

  function showOverlay(html) { overlay.innerHTML = html; overlay.classList.remove('hide'); }
  function hideOverlay() { overlay.classList.add('hide'); }

  overlay.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'start') startGame();
    else if (b.dataset.up) applyUp(b.dataset.up);
  });

  // ---- input ----
  function setTarget(e) {
    const r = cv.getBoundingClientRect();
    targetX = Math.max(10, Math.min(W - 10, e.clientX - r.left));
  }
  cv.addEventListener('pointerdown', e => { setTarget(e); e.preventDefault(); });
  cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons || e.pressure > 0) setTarget(e); });
  window.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { keyL = true; e.preventDefault(); }
    if (e.key === 'ArrowRight') { keyR = true; e.preventDefault(); }
    if (e.key === 'Enter') {
      if (state === 'title' || state === 'over') startGame();
      else if (state === 'result' && !overlay.classList.contains('hide')) applyUp('line');
    }
    if (state === 'result' && !overlay.classList.contains('hide') && ['1', '2', '3'].includes(e.key)) applyUp(['line', 'cap', 'reach'][+e.key - 1]);
  });
  window.addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft') keyL = false;
    if (e.key === 'ArrowRight') keyR = false;
  });

  // ---- update ----
  const HOOK_SCREEN = 0.38;
  function update(dt) {
    t += dt;
    if (flashT > 0) { flashT -= dt; if (flashT <= 0) statusEl.textContent = ''; }
    if (shake > 0) shake -= dt;

    if (keyL) targetX = Math.max(10, targetX - 320 * dt);
    if (keyR) targetX = Math.min(W - 10, targetX + 320 * dt);

    for (const f of fish) {
      if (f.caught) continue;
      if (f.hitCd) f.hitCd = Math.max(0, f.hitCd - dt);
      const m = f.flee ? 2.5 : 1;
      if (f.flee) f.flee = Math.max(0, f.flee - dt);
      f.x += f.vx * dt * m;
      f.ph += dt * (f.jelly ? 2 : 8);
      if (f.jelly) f.y += Math.sin(f.ph) * 10 * dt;
      if (f.x < 14) { f.x = 14; f.vx = Math.abs(f.vx); f.dir = 1; }
      if (f.x > W - 14) { f.x = W - 14; f.vx = -Math.abs(f.vx); f.dir = -1; }
    }

    if (state === 'down' || state === 'up') {
      const follow = stun > 0 ? 2 : 10;
      if (stun > 0) stun -= dt;
      hookX += (targetX - hookX) * Math.min(1, follow * dt);
      if (state === 'down') {
        const sp = 150 + Math.min(120, hookY / 20);
        hookY += sp * dt;
        deepest = Math.max(deepest, hookY);
        if (hookY >= maxY) { hookY = maxY; startUp('ラインいっぱい！ まきあげ！'); }
      } else {
        hookY -= (260 + Math.min(160, hookY / 10)) * dt;
        if (hookY <= 0) { hookY = 0; finishCast(); }
      }
      // collisions
      for (const f of fish) {
        if (f.caught || f.flee) continue;
        const dx = f.x - hookX, dy = f.y - hookY;
        if (f.jelly) {
          if (!f.hitCd && dx * dx + dy * dy < (f.r + 6) * (f.r + 6)) jellyHit(f);
          continue;
        }
        const rr = (state === 'up' ? reach : 6) + f.len * 0.5;
        if (Math.abs(dx) < rr && Math.abs(dy) < rr * 0.55 + 4) {
          if (state === 'down') { hookFish(f); startUp('かかった！ まきあげ！'); break; }
          else if (caught.length < cap) {
            hookFish(f);
            if (caught.length === cap) flash('フック満タン！', 900);
          }
        }
      }
      updHud();
    }
    // camera
    const targetCam = hookY - H * HOOK_SCREEN;
    camY += (targetCam - camY) * Math.min(1, 8 * dt);
    if (state === 'title') camY = -H * 0.25 + Math.sin(t * 0.5) * 20;

    // caught fish dangle
    caught.forEach((f, i) => {
      f.x = hookX + Math.sin(t * 6 + i) * (6 + i * 1.5);
      f.y = hookY + 14 + i * 9;
    });
    for (const b of bubbles) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; }
    bubbles = bubbles.filter(b => b.life > 0);
    if (state === 'down' || state === 'up') {
      if (Math.random() < dt * 6) bubbles.push({ x: hookX + rnd(-4, 4), y: hookY, vy: -rnd(30, 60), vx: rnd(-8, 8), life: rnd(0.6, 1.2) });
    }
    for (const p of pops) { p.y -= 30 * dt; p.life -= dt; }
    pops = pops.filter(p => p.life > 0);
  }

  // ---- draw ----
  function drawFish(f) {
    const L = f.len, dir = f.dir || 1;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(dir, 1);
    if (f.caught) ctx.rotate(-Math.PI / 2 * dir * 0.9);
    const wag = Math.sin(f.ph) * 0.25;
    if (f.lamp) {
      ctx.strokeStyle = f.fin; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(L * 0.25, -L * 0.2); ctx.quadraticCurveTo(L * 0.5, -L * 0.6, L * 0.7, -L * 0.35); ctx.stroke();
      const g = ctx.createRadialGradient(L * 0.7, -L * 0.35, 0, L * 0.7, -L * 0.35, 14);
      g.addColorStop(0, 'rgba(255,250,170,.95)'); g.addColorStop(1, 'rgba(255,250,170,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(L * 0.7, -L * 0.35, 14, 0, 7); ctx.fill();
    }
    if (f.gold) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, L);
      g.addColorStop(0, 'rgba(255,230,100,.5)'); g.addColorStop(1, 'rgba(255,230,100,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, L, 0, 7); ctx.fill();
    }
    ctx.fillStyle = f.fin;
    ctx.beginPath();
    ctx.moveTo(-L * 0.4, 0);
    ctx.lineTo(-L * 0.75, -L * 0.28 + wag * L * 0.3);
    ctx.lineTo(-L * 0.75, L * 0.28 + wag * L * 0.3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = f.col;
    ctx.beginPath(); ctx.ellipse(0, 0, L * 0.5, L * 0.28, 0, 0, 7); ctx.fill();
    ctx.fillStyle = f.fin;
    ctx.beginPath(); ctx.moveTo(-L * 0.1, -L * 0.24); ctx.lineTo(L * 0.12, -L * 0.42); ctx.lineTo(L * 0.2, -L * 0.22); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(L * 0.28, -L * 0.06, L * 0.09, 0, 7); ctx.fill();
    ctx.fillStyle = '#123'; ctx.beginPath(); ctx.arc(L * 0.3, -L * 0.06, L * 0.045, 0, 7); ctx.fill();
    ctx.restore();
  }

  function drawJelly(j) {
    ctx.save();
    ctx.translate(j.x, j.y);
    const pulse = 1 + Math.sin(j.ph) * 0.08;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, j.r * 2);
    g.addColorStop(0, 'rgba(255,120,220,.35)'); g.addColorStop(1, 'rgba(255,120,220,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, j.r * 2, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,170,235,.8)'; ctx.lineWidth = 1.5;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(i * j.r * 0.35, 0);
      for (let k = 1; k <= 4; k++) ctx.lineTo(i * j.r * 0.35 + Math.sin(j.ph + k + i) * 3, k * j.r * 0.4);
      ctx.stroke();
    }
    ctx.fillStyle = j.hitCd ? '#fff' : '#ff8ad8';
    ctx.beginPath(); ctx.ellipse(0, 0, j.r * pulse, j.r * 0.75 / pulse, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.ellipse(-j.r * 0.35, -j.r * 0.4, j.r * 0.25, j.r * 0.15, -0.5, 0, 7); ctx.fill();
    ctx.restore();
  }

  function draw() {
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    if (shake > 0) ctx.translate(rnd(-4, 4), rnd(-4, 4));
    const surf = -camY; // screen y of water surface
    // sky
    if (surf > 0) {
      const sg = ctx.createLinearGradient(0, surf - 300, 0, surf);
      sg.addColorStop(0, '#1b3a6b'); sg.addColorStop(1, '#ffb07a');
      ctx.fillStyle = sg; ctx.fillRect(0, 0, W, surf);
      ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(W * 0.78, surf - 70, 22, 0, 7); ctx.fill();
    }
    // water: color by depth at top/bottom
    const depthCol = d => {
      const k = Math.max(0, Math.min(1, d / (220 * M)));
      const lerp = (a, b) => Math.round(a + (b - a) * k);
      return 'rgb(' + lerp(40, 3) + ',' + lerp(150, 8) + ',' + lerp(210, 30) + ')';
    };
    const top = Math.max(0, surf);
    const wg = ctx.createLinearGradient(0, top, 0, H);
    wg.addColorStop(0, depthCol(camY + top)); wg.addColorStop(1, depthCol(camY + H));
    ctx.fillStyle = wg; ctx.fillRect(0, top, W, H - top);
    // light rays near surface
    if (surf > -400) {
      ctx.fillStyle = 'rgba(255,255,255,.05)';
      for (let i = 0; i < 4; i++) {
        const x = (i * W / 3 + t * 8) % (W + 80) - 40;
        ctx.beginPath(); ctx.moveTo(x, surf); ctx.lineTo(x + 30, surf); ctx.lineTo(x - 40, surf + 380); ctx.lineTo(x - 90, surf + 380); ctx.fill();
      }
    }
    // depth marks
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.font = '11px system-ui'; ctx.textAlign = 'left';
    const step = 10 * M;
    for (let y = Math.ceil(camY / step) * step; y < camY + H; y += step) {
      if (y <= 0) continue;
      ctx.fillRect(0, y - camY, 8, 1);
      ctx.fillText(y / M + 'm', 10, y - camY + 4);
    }
    // line limit
    if (state === 'down' || state === 'up') {
      const ly = maxY - camY;
      if (ly < H) {
        ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(255,120,120,.6)';
        ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(W, ly); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,150,150,.8)'; ctx.textAlign = 'right'; ctx.fillText('ラインの限界', W - 6, ly - 4);
      }
    }
    ctx.save();
    ctx.translate(0, -camY);
    // fish
    for (const f of fish) {
      if (f.caught) continue;
      if (f.y < camY - 60 || f.y > camY + H + 60) continue;
      if (f.jelly) drawJelly(f); else drawFish(f);
    }
    // boat + line
    const boatX = W / 2;
    if (state !== 'title') {
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(boatX + 26, -30); ctx.quadraticCurveTo(boatX + 20, hookY * 0.5, hookX, hookY - 8); ctx.stroke();
    }
    // boat
    ctx.fillStyle = '#8d5a3b';
    ctx.beginPath(); ctx.moveTo(boatX - 42, -14); ctx.lineTo(boatX + 42, -14); ctx.lineTo(boatX + 30, 4); ctx.lineTo(boatX - 30, 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4e3c1'; ctx.fillRect(boatX - 42, -17, 84, 4);
    ctx.strokeStyle = '#5b3a24'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(boatX + 6, -14); ctx.lineTo(boatX + 26, -32); ctx.stroke();
    ctx.fillStyle = '#ffcc80'; ctx.beginPath(); ctx.arc(boatX - 8, -26, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#e53935'; ctx.fillRect(boatX - 15, -20, 14, 7);
    // waves
    ctx.fillStyle = 'rgba(200,240,255,.6)';
    for (let x = -20; x < W + 20; x += 24) { ctx.beginPath(); ctx.ellipse(x + Math.sin(t * 2 + x) * 3, 0, 14, 3, 0, 0, 7); ctx.fill(); }
    // hook + caught fish
    if (state === 'down' || state === 'up' || state === 'result') {
      caught.forEach(drawFish);
      if (state === 'up' && reach > 14) {
        ctx.strokeStyle = 'rgba(143,227,255,.25)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(hookX, hookY, reach + 6, 0, 7); ctx.stroke();
      }
      ctx.strokeStyle = '#e0e6ee'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(hookX, hookY - 10); ctx.lineTo(hookX, hookY + 3); ctx.arc(hookX - 5, hookY + 3, 5, 0, Math.PI); ctx.stroke();
      ctx.fillStyle = '#e53935'; ctx.beginPath(); ctx.arc(hookX, hookY - 12, 4, 0, 7); ctx.fill();
    }
    // bubbles
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1;
    for (const b of bubbles) { if (b.y > 0) { ctx.beginPath(); ctx.arc(b.x, b.y, 2.5, 0, 7); ctx.stroke(); } }
    // pops
    ctx.textAlign = 'center'; ctx.font = 'bold 16px system-ui';
    for (const p of pops) { ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.col; ctx.fillText(p.txt, p.x, p.y - 16); }
    ctx.globalAlpha = 1;
    ctx.restore();
    // state hint
    if (state === 'down' || state === 'up') {
      ctx.fillStyle = state === 'down' ? 'rgba(255,120,120,.9)' : 'rgba(140,240,140,.9)';
      ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'right';
      ctx.fillText(state === 'down' ? '▼ しずめ中：魚をよけろ' : '▲ まきあげ中：魚をとれ', W - 8, H - 10);
    }
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000 || 0);
    lastT = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  resize();
  hookX = targetX = W / 2;
  spawnFish();
  updHud();
  requestAnimationFrame(loop);
})();

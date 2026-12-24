(() => {
  'use strict';
  const M = 8; // 1m = 8px (world)
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const wrap = document.getElementById('wrap');
  const overlay = document.getElementById('overlay');
  const statusEl = document.getElementById('status');
  const el = id => document.getElementById(id);

  let W = 360, H = 600, dpr = 1;

  function resize() {
    const r = wrap.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(200, r.width); H = Math.max(300, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);

  // ---- state ----
  let state = 'title';
  let lineLen = 50;
  let hookX = 0, targetX = 0, hookY = 0, camY = 0, maxY = 0;
  let lastT = 0, t = 0, deepest = 0;
  let keyL = false, keyR = false;

  function updHud() {
    el('depth').textContent = Math.max(0, Math.floor(hookY / M));
    el('line').textContent = lineLen;
  }

  function startGame() {
    lineLen = 50;
    hideOverlay();
    newCast();
  }

  function newCast() {
    deepest = 0;
    hookX = targetX = W / 2; hookY = 0; camY = 0;
    maxY = lineLen * M;
    state = 'down';
    flash('しずめ！', 900);
    updHud();
  }

  let flashT = 0;
  function flash(txt, ms) { statusEl.textContent = txt; flashT = ms / 1000; }

  function startUp(msg) {
    state = 'up';
    flash(msg || 'まきあげ！ 魚にさわれ', 1000);
  }

  function finishCast() {
    state = 'result';
    flash('もどった！', 900);
    setTimeout(newCast, 1000);
  }

  function hideOverlay() { overlay.classList.add('hide'); }

  overlay.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'start') startGame();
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
    }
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

    if (keyL) targetX = Math.max(10, targetX - 320 * dt);
    if (keyR) targetX = Math.min(W - 10, targetX + 320 * dt);

    if (state === 'down' || state === 'up') {
      hookX += (targetX - hookX) * Math.min(1, 10 * dt);
      if (state === 'down') {
        const sp = 150 + Math.min(120, hookY / 20);
        hookY += sp * dt;
        deepest = Math.max(deepest, hookY);
        if (hookY >= maxY) { hookY = maxY; startUp('ラインいっぱい！ まきあげ！'); }
      } else {
        hookY -= (260 + Math.min(160, hookY / 10)) * dt;
        if (hookY <= 0) { hookY = 0; finishCast(); }
      }
      updHud();
    }
    // camera
    const targetCam = hookY - H * HOOK_SCREEN;
    camY += (targetCam - camY) * Math.min(1, 8 * dt);
    if (state === 'title') camY = -H * 0.25 + Math.sin(t * 0.5) * 20;
  }

  // ---- draw ----
  function draw() {
    ctx.save();
    ctx.clearRect(0, 0, W, H);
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
      ctx.strokeStyle = '#e0e6ee'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(hookX, hookY - 10); ctx.lineTo(hookX, hookY + 3); ctx.arc(hookX - 5, hookY + 3, 5, 0, Math.PI); ctx.stroke();
      ctx.fillStyle = '#e53935'; ctx.beginPath(); ctx.arc(hookX, hookY - 12, 4, 0, 7); ctx.fill();
    }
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
  updHud();
  requestAnimationFrame(loop);
})();

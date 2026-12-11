(() => {
  'use strict';

  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stageEl = document.getElementById('stage');
  const scoreEl = document.getElementById('score');
  const stageNoEl = document.getElementById('stage-no');
  const timeEl = document.getElementById('time');
  const bestEl = document.getElementById('best');
  const foundEl = document.getElementById('found');
  const hintBtn = document.getElementById('hint');
  const hintLeftEl = document.getElementById('hint-left');
  const msgEl = document.getElementById('msg');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');

  // ---------- random ----------
  let seed = 1;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  function rr(a, b) { return a + rnd() * (b - a); }
  function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }

  // ---------- themes ----------
  const THEMES = [
    {
      name: 'room', wall: '#f3dcc0', wall2: '#ead0b0', floor: '#b8835a', floor2: '#a5714b',
      objs: ['#d98c4e', '#c96f3b', '#e8b778', '#8f5a3a', '#f0d2a4', '#b65d43', '#6f8f6a', '#e6a96a'],
      cats: ['#e0954f', '#c9773e', '#f2d6ad', '#8a5536', '#f5f0e6'],
      types: ['box', 'books', 'plant', 'cushion', 'yarn', 'lamp', 'basket', 'box', 'cushion']
    },
    {
      name: 'garden', wall: '#bfe3f2', wall2: '#a9d6ea', floor: '#7cb35a', floor2: '#6aa04b',
      objs: ['#5d9a45', '#4c8238', '#8ab865', '#9a8f84', '#b7ab9c', '#e5c45a', '#d07a5a', '#6e6156'],
      cats: ['#7d746b', '#a69a8c', '#e5c45a', '#4b4540', '#f2efe7'],
      types: ['bush', 'bush', 'rock', 'pot', 'rock', 'bush', 'flower', 'basket', 'pot']
    },
    {
      name: 'night', wall: '#3a3560', wall2: '#332e57', floor: '#4b3b52', floor2: '#423348',
      objs: ['#5b5490', '#3f3a6b', '#7a6fb0', '#2c2846', '#8d7aa8', '#4f6a8f', '#6b4f7a', '#2f3a5a'],
      cats: ['#2a2640', '#4a4470', '#6c6398', '#1d1a2c', '#8d86b8'],
      types: ['box', 'books', 'cushion', 'plant', 'yarn', 'lamp', 'basket', 'box', 'cushion']
    }
  ];

  // ---------- state ----------
  const LW = 360; // logical width
  let LH = 640;
  let scene = null;
  let offscreen = document.createElement('canvas');
  let view = { s: 1, ox: 0, oy: 0, dpr: 1, w: 0, h: 0 };
  let running = false;
  let stageNo = 1;
  let lastT = 0;

  // ---------- scene generation ----------
  function generate(stage) {
    seed = (Date.now() ^ (stage * 7919)) >>> 0;
    const theme = THEMES[(stage - 1) % THEMES.length];
    const horizon = LH * 0.36;
    // wall decorations (non-occluding)
    const deco = [];
    if (theme.name === 'garden') {
      deco.push({ kind: 'fence', y: horizon });
      deco.push({ kind: 'sun', x: rr(40, LW - 40), y: rr(30, 60) });
    } else {
      const win = { kind: 'window', x: rr(60, LW - 60), y: rr(28, horizon * 0.45), w: rr(80, 110), h: rr(60, 80) };
      deco.push(win);
      const fx = win.x > LW / 2 ? rr(30, Math.max(31, win.x - win.w / 2 - 36)) : rr(Math.min(LW - 31, win.x + win.w / 2 + 36), LW - 30);
      deco.push({ kind: 'frame', x: fx, y: rr(24, horizon * 0.5), w: rr(30, 46), h: rr(30, 44), c: pick(theme.objs) });
    }
    // shelf line in room themes with small items on it
    let shelfY = null;
    if (theme.name !== 'garden') shelfY = horizon * rr(0.78, 0.92);
    return { theme, horizon, deco, shelfY, tufts: Array.from({ length: 40 }, () => ({ x: rr(0, LW), y: rr(horizon + 10, LH), h: rr(4, 9) })) };
  }

  // ---------- drawing primitives ----------
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, Math.round(r + amt))); g = Math.max(0, Math.min(255, Math.round(g + amt))); b = Math.max(0, Math.min(255, Math.round(b + amt)));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function drawBackground(g, sc) {
    const t = sc.theme;
    if (t.name === 'garden') {
      const grd = g.createLinearGradient(0, 0, 0, sc.horizon);
      grd.addColorStop(0, '#9fd4ee'); grd.addColorStop(1, '#d8f0f7');
      g.fillStyle = grd; g.fillRect(0, 0, LW, sc.horizon);
    } else {
      g.fillStyle = t.wall; g.fillRect(0, 0, LW, sc.horizon);
      g.fillStyle = t.wall2;
      for (let x = 0; x < LW; x += 24) g.fillRect(x, 0, 10, sc.horizon);
    }
    g.fillStyle = t.floor; g.fillRect(0, sc.horizon, LW, LH - sc.horizon);
    if (t.name === 'garden') {
      g.strokeStyle = t.floor2; g.lineWidth = 1.5;
      sc.tufts.forEach((p) => { g.beginPath(); g.moveTo(p.x - 3, p.y); g.lineTo(p.x, p.y - p.h); g.lineTo(p.x + 3, p.y); g.stroke(); });
    } else {
      g.strokeStyle = t.floor2; g.lineWidth = 2;
      for (let y = sc.horizon + 18; y < LH; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(LW, y); g.stroke(); }
      g.fillStyle = shade(t.floor, -25); g.fillRect(0, sc.horizon - 4, LW, 6);
    }
    sc.deco.forEach((d) => {
      if (d.kind === 'window') {
        g.fillStyle = t.name === 'night' ? '#1a2244' : '#cfeaf7';
        g.fillRect(d.x - d.w / 2, d.y, d.w, d.h);
        if (t.name === 'night') { g.fillStyle = '#f7f1c8'; g.beginPath(); g.arc(d.x + d.w * 0.22, d.y + d.h * 0.3, 9, 0, Math.PI * 2); g.fill(); }
        g.strokeStyle = shade(t.wall, -60); g.lineWidth = 4;
        g.strokeRect(d.x - d.w / 2, d.y, d.w, d.h);
        g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x, d.y + d.h); g.moveTo(d.x - d.w / 2, d.y + d.h / 2); g.lineTo(d.x + d.w / 2, d.y + d.h / 2); g.stroke();
      } else if (d.kind === 'frame') {
        g.fillStyle = shade(t.wall, -50); g.fillRect(d.x - d.w / 2 - 3, d.y - 3, d.w + 6, d.h + 6);
        g.fillStyle = d.c; g.fillRect(d.x - d.w / 2, d.y, d.w, d.h);
      } else if (d.kind === 'fence') {
        g.fillStyle = '#e9dcc3';
        for (let x = 4; x < LW; x += 22) { g.beginPath(); g.moveTo(x, d.y); g.lineTo(x, d.y - 40); g.lineTo(x + 7, d.y - 48); g.lineTo(x + 14, d.y - 40); g.lineTo(x + 14, d.y); g.fill(); }
        g.fillRect(0, d.y - 34, LW, 5); g.fillRect(0, d.y - 16, LW, 5);
      } else if (d.kind === 'sun') {
        g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(d.x, d.y, 18, 0, Math.PI * 2); g.fill();
      }
    });
    if (sc.shelfY) {
      g.fillStyle = shade(t.floor, -10); g.fillRect(0, sc.shelfY, LW, 7);
      g.fillStyle = shade(t.floor, -35); g.fillRect(0, sc.shelfY + 7, LW, 2);
    }
  }

  function renderScene() {
    if (!scene) return;
    const pw = Math.max(1, Math.round(LW * view.s * view.dpr));
    const ph = Math.max(1, Math.round(LH * view.s * view.dpr));
    offscreen.width = pw; offscreen.height = ph;
    const g = offscreen.getContext('2d');
    g.setTransform(view.s * view.dpr, 0, 0, view.s * view.dpr, 0, 0);
    g.lineJoin = 'round';
    drawBackground(g, scene);
  }

  // ---------- layout ----------
  function resize() {
    const r = stageEl.getBoundingClientRect();
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.w = r.width; view.h = r.height;
    cv.width = Math.round(r.width * view.dpr);
    cv.height = Math.round(r.height * view.dpr);
    fitView();
    renderScene();
  }
  function fitView() {
    view.s = Math.min(view.w / LW, view.h / LH);
    view.ox = (view.w - LW * view.s) / 2;
    view.oy = (view.h - LH * view.s) / 2;
  }
  function chooseLH() {
    const r = stageEl.getBoundingClientRect();
    const aspect = r.width > 0 ? r.height / r.width : 1.7;
    LH = Math.round(Math.max(480, Math.min(820, LW * aspect)));
  }

  // ---------- game flow ----------
  function startStage() {
    chooseLH();
    scene = generate(stageNo);
    fitView();
    renderScene();
  }

  function startGame() {
    stageNo = 1;
    running = true;
    overlay.classList.add('hide');
    startStage();
  }

  // ---------- input ----------
  startBtn.addEventListener('click', (e) => { e.preventDefault(); startGame(); });
  window.addEventListener('resize', resize);

  // ---------- loop ----------
  function frame(now) {
    const dt = Math.min(0.05, (now - (lastT || now)) / 1000);
    lastT = now;
    draw(dt);
    requestAnimationFrame(frame);
  }

  function draw(dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#241c2c';
    ctx.fillRect(0, 0, cv.width, cv.height);
    if (!scene) return;
    ctx.drawImage(offscreen, Math.round(view.ox * view.dpr), Math.round(view.oy * view.dpr));
    ctx.setTransform(view.s * view.dpr, 0, 0, view.s * view.dpr, view.ox * view.dpr, view.oy * view.dpr);
  }

  // title background scene
  resize();
  chooseLH();
  scene = generate(1);
  fitView();
  renderScene();
  requestAnimationFrame(frame);
})();

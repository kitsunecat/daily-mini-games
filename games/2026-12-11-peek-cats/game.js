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

  const BEST_KEY = 'peek-cats-best';
  let best = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch (e) { best = 0; }
  bestEl.textContent = best;

  // ---------- sound ----------
  let ac = null;
  function tone(freq, dur, type, vol, delay) {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
    if (!ac) return;
    const t = ac.currentTime + (delay || 0);
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  const sfx = {
    found() { tone(880, 0.12, 'triangle', 0.14); tone(1320, 0.16, 'triangle', 0.12, 0.08); },
    miss() { tone(160, 0.18, 'square', 0.07); },
    clear() { [660, 830, 990, 1320].forEach((f, i) => tone(f, 0.18, 'triangle', 0.12, i * 0.09)); },
    over() { [440, 370, 300, 220].forEach((f, i) => tone(f, 0.22, 'sawtooth', 0.06, i * 0.13)); },
    hint() { tone(1200, 0.1, 'sine', 0.08); tone(1500, 0.1, 'sine', 0.08, 0.1); }
  };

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
  let score = 0, stageNo = 1, timeLeft = 60, hintsLeft = 1;
  let marks = []; // effects
  let hintFx = null;
  let lastT = 0;
  let msgTimer = 0;

  function showMsg(text) {
    msgEl.textContent = text;
    msgEl.classList.add('show');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => msgEl.classList.remove('show'), 900);
  }

  // ---------- scene generation ----------
  function makeObject(theme, type, x, y, sc) {
    const c = pick(theme.objs);
    const c2 = pick(theme.objs);
    const o = { type, x, y, c, c2, parts: [] };
    switch (type) {
      case 'box': o.w = rr(44, 80) * sc; o.h = o.w * rr(0.6, 1.0); break;
      case 'books': {
        o.w = rr(42, 64) * sc; o.h = 0;
        const n = 3 + Math.floor(rnd() * 3);
        for (let i = 0; i < n; i++) { const bh = rr(7, 12) * sc; o.parts.push({ h: bh, dx: rr(-5, 5) * sc, w: o.w * rr(0.75, 1), c: pick(theme.objs) }); o.h += bh; }
        break;
      }
      case 'plant': case 'pot': {
        o.w = rr(40, 64) * sc; o.h = o.w * rr(1.3, 1.8);
        for (let i = 0; i < 7; i++) o.parts.push({ a: rr(-2.6, -0.5), l: rr(0.35, 0.55), r: rr(0.16, 0.24) });
        o.c = pick(['#c96f3b', '#b65d43', '#8f5a3a', '#d98c4e', '#6e6156', '#4f6a8f']);
        o.c2 = theme.name === 'night' ? '#3c5a4a' : pick(['#5d9a45', '#4c8238', '#6f8f6a']);
        break;
      }
      case 'cushion': o.w = rr(56, 90) * sc; o.h = o.w * rr(0.45, 0.6); break;
      case 'yarn': o.w = rr(26, 40) * sc; o.h = o.w; break;
      case 'lamp': o.w = rr(36, 50) * sc; o.h = o.w * rr(2.0, 2.6); break;
      case 'basket': o.w = rr(50, 80) * sc; o.h = o.w * rr(0.5, 0.7); break;
      case 'bush': {
        o.w = rr(60, 100) * sc; o.h = o.w * rr(0.6, 0.85);
        for (let i = 0; i < 6; i++) o.parts.push({ dx: rr(-0.35, 0.35), dy: rr(0.3, 0.65), r: rr(0.2, 0.32), c: pick(['#5d9a45', '#4c8238', '#6aa04b', '#8ab865']) });
        break;
      }
      case 'rock': o.w = rr(40, 76) * sc; o.h = o.w * rr(0.45, 0.65); o.c = pick(['#9a8f84', '#b7ab9c', '#7d746b', '#a69a8c']); break;
      case 'flower': {
        o.w = rr(30, 46) * sc; o.h = o.w * rr(1.4, 2.0);
        for (let i = 0; i < 3; i++) o.parts.push({ dx: rr(-0.3, 0.3), top: rr(0.55, 1), c: pick(['#e5c45a', '#d07a5a', '#f2efe7', '#e58fb0']) });
        break;
      }
    }
    o.depth = y;
    return o;
  }

  function bboxOf(o) { return { x0: o.x - o.w / 2, x1: o.x + o.w / 2, y0: o.y - o.h, y1: o.y }; }

  function generate(stage) {
    seed = (Date.now() ^ (stage * 7919)) >>> 0;
    const theme = THEMES[(stage - 1) % THEMES.length];
    const sc = Math.max(0.72, 1 - (stage - 1) * 0.035);
    const horizon = LH * 0.36;
    const objs = [];
    const nObj = Math.min(30 + stage * 4, 64);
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
    for (let i = 0; i < nObj; i++) {
      const type = pick(theme.types);
      let x, y;
      if (shelfY && i < 5) { x = rr(20, LW - 20); y = shelfY; }
      else { x = rr(-10, LW + 10); y = rr(horizon + 20, LH + 8); }
      const o = makeObject(theme, (shelfY && i < 5) ? pick(['books', 'yarn', 'plant', 'box']) : type, x, y, (shelfY && i < 5) ? sc * 0.7 : sc * (0.7 + 0.5 * (y / LH)));
      objs.push(o);
    }
    // cats
    const nCats = Math.min(3 + stage, 11);
    const cats = [];
    const catSize = Math.max(15, 27 - stage * 1.3);
    let tries = 0;
    while (cats.length < nCats && tries < 4000) {
      tries++;
      const s = catSize * rr(0.9, 1.15);
      const color = pick(theme.cats);
      const color2 = rnd() < 0.5 ? pick(theme.cats) : null;
      const eyesOpen = rnd() < Math.max(0.25, 0.9 - stage * 0.08);
      const dir = rnd() < 0.5 ? -1 : 1;
      const roll = rnd();
      let cat;
      if (roll < 0.4) {
        // peek over an object
        const host = pick(objs.filter((o) => o.h > s * 1.2 && o.y > horizon));
        if (!host) continue;
        const hx = host.x + rr(-host.w * 0.3, host.w * 0.3);
        const hy = host.y - host.h - s * 0.05;
        cat = { pose: 'peek', x: hx, y: hy, s, dir, color, color2, eyesOpen, depth: host.depth - 0.01, hit: { x: hx, y: hy - s * 0.18, r: s * 0.62 }, host };
      } else if (roll < 0.7) {
        const x = rr(20, LW - 20), y = rr(horizon + 30, LH - 6);
        cat = { pose: 'loaf', x, y, s, dir, color, color2, eyesOpen, depth: y, hit: { x: x + dir * s * 0.15, y: y - s * 0.4, r: s * 0.78 } };
      } else {
        const x = rr(20, LW - 20), y = rr(horizon + 30, LH - 6);
        cat = { pose: 'sit', x, y, s, dir, color, color2, eyesOpen, depth: y, hit: { x, y: y - s * 0.8, r: s * 0.78 } };
      }
      // inside visible area
      if (cat.hit.x < cat.s * 0.5 || cat.hit.x > LW - cat.s * 0.5 || cat.hit.y < 20 || cat.hit.y > LH - 6) continue;
      // keep apart from other cats
      if (cats.some((c) => Math.hypot(c.hit.x - cat.hit.x, c.hit.y - cat.hit.y) < (c.s + cat.s) * 1.3)) continue;
      // head must remain visible: no object in front covering the head point
      const head = headPoint(cat);
      const m = cat.s * 0.25;
      const blocked = objs.some((o) => {
        if (o.depth <= cat.depth) return false;
        const b = bboxOf(o);
        return head.x > b.x0 - m && head.x < b.x1 + m && head.y > b.y0 - m && head.y < b.y1 + m;
      });
      if (blocked) continue;
      cats.push(cat);
    }
    cats.forEach((c) => { c.found = false; c.foundAt = 0; });
    const items = objs.map((o) => ({ k: 'o', d: o.depth, o })).concat(cats.map((c) => ({ k: 'c', d: c.depth, o: c })));
    items.sort((a, b) => a.d - b.d);
    return { theme, horizon, deco, items, cats, shelfY, tufts: Array.from({ length: 40 }, () => ({ x: rr(0, LW), y: rr(horizon + 10, LH), h: rr(4, 9) })) };
  }

  function headPoint(c) {
    if (c.pose === 'peek') return { x: c.x, y: c.y - c.s * 0.2 };
    if (c.pose === 'loaf') return { x: c.x + c.dir * c.s * 0.5, y: c.y - c.s * 0.62 };
    return { x: c.x, y: c.y - c.s * 1.08 };
  }

  // ---------- drawing primitives ----------
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, Math.round(r + amt))); g = Math.max(0, Math.min(255, Math.round(g + amt))); b = Math.max(0, Math.min(255, Math.round(b + amt)));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function rrect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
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

  function drawObject(g, o) {
    const x0 = o.x - o.w / 2, y0 = o.y - o.h;
    g.lineWidth = 1.5;
    switch (o.type) {
      case 'box':
        g.fillStyle = o.c; g.fillRect(x0, y0, o.w, o.h);
        g.fillStyle = shade(o.c, -22); g.fillRect(x0, y0, o.w, o.h * 0.18);
        g.fillStyle = shade(o.c, 28); g.fillRect(o.x - o.w * 0.08, y0, o.w * 0.16, o.h * 0.5);
        g.strokeStyle = shade(o.c, -45); g.strokeRect(x0, y0, o.w, o.h);
        break;
      case 'books': {
        let y = o.y;
        o.parts.forEach((p) => {
          y -= p.h;
          g.fillStyle = p.c; g.fillRect(o.x - p.w / 2 + p.dx, y, p.w, p.h);
          g.fillStyle = shade(p.c, 40); g.fillRect(o.x - p.w / 2 + p.dx + 3, y + p.h * 0.35, p.w * 0.3, p.h * 0.3);
          g.strokeStyle = shade(p.c, -50); g.strokeRect(o.x - p.w / 2 + p.dx, y, p.w, p.h);
        });
        break;
      }
      case 'plant': case 'pot': {
        const ph = o.h * 0.38;
        g.fillStyle = o.c2;
        o.parts.forEach((p) => {
          const lx = o.x + Math.cos(p.a) * o.w * p.l, ly = o.y - ph + Math.sin(p.a) * o.h * p.l * 1.1;
          g.beginPath(); g.ellipse(lx, Math.max(ly, y0 + o.w * p.r), o.w * p.r, o.w * p.r * 0.7, p.a, 0, Math.PI * 2); g.fill();
        });
        g.fillStyle = shade(o.c2, -25);
        g.beginPath(); g.ellipse(o.x, o.y - ph - o.h * 0.12, o.w * 0.22, o.h * 0.14, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = o.c;
        g.beginPath(); g.moveTo(x0 + o.w * 0.15, o.y - ph); g.lineTo(x0 + o.w * 0.85, o.y - ph); g.lineTo(x0 + o.w * 0.75, o.y); g.lineTo(x0 + o.w * 0.25, o.y); g.closePath(); g.fill();
        g.fillStyle = shade(o.c, -25); g.fillRect(x0 + o.w * 0.12, o.y - ph, o.w * 0.76, ph * 0.22);
        break;
      }
      case 'cushion':
        g.fillStyle = o.c; rrect(g, x0, y0, o.w, o.h, o.h * 0.4); g.fill();
        g.strokeStyle = shade(o.c, -40); g.stroke();
        g.fillStyle = shade(o.c, -30); g.beginPath(); g.arc(o.x, o.y - o.h / 2, 3, 0, Math.PI * 2); g.fill();
        g.strokeStyle = shade(o.c, 30); g.beginPath(); g.moveTo(x0 + o.w * 0.2, y0 + o.h * 0.3); g.quadraticCurveTo(o.x, y0 + o.h * 0.15, x0 + o.w * 0.8, y0 + o.h * 0.3); g.stroke();
        break;
      case 'yarn': {
        const r = o.w / 2, cy = o.y - r;
        g.fillStyle = o.c; g.beginPath(); g.arc(o.x, cy, r, 0, Math.PI * 2); g.fill();
        g.strokeStyle = shade(o.c, -35);
        for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(o.x + i * r * 0.25, cy, r * 0.3, r * 0.92, 0.5, 0, Math.PI * 2); g.stroke(); }
        g.beginPath(); g.moveTo(o.x + r * 0.8, cy + r * 0.5); g.quadraticCurveTo(o.x + r * 1.0, o.y, o.x + r, o.y - 1); g.stroke();
        break;
      }
      case 'lamp': {
        g.fillStyle = shade(o.c2, -40);
        g.fillRect(o.x - o.w * 0.3, o.y - 6, o.w * 0.6, 6);
        g.fillRect(o.x - 2, y0 + o.h * 0.35, 4, o.h * 0.65);
        g.fillStyle = o.c;
        g.beginPath(); g.moveTo(o.x - o.w * 0.25, y0); g.lineTo(o.x + o.w * 0.25, y0); g.lineTo(o.x + o.w / 2, y0 + o.h * 0.38); g.lineTo(o.x - o.w / 2, y0 + o.h * 0.38); g.closePath(); g.fill();
        g.strokeStyle = shade(o.c, -40); g.stroke();
        break;
      }
      case 'basket': {
        g.fillStyle = '#c9965a';
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + o.w, y0); g.lineTo(x0 + o.w * 0.88, o.y); g.lineTo(x0 + o.w * 0.12, o.y); g.closePath(); g.fill();
        g.strokeStyle = '#9a6c38';
        for (let y = y0 + 5; y < o.y; y += 6) { g.beginPath(); g.moveTo(x0 + 2, y); g.lineTo(x0 + o.w - 2, y); g.stroke(); }
        g.fillStyle = '#b07d44'; g.fillRect(x0 - 2, y0 - 3, o.w + 4, 6);
        break;
      }
      case 'bush':
        o.parts.forEach((p) => {
          g.fillStyle = p.c;
          g.beginPath(); g.arc(o.x + p.dx * o.w, o.y - p.dy * o.h, Math.min(p.r * o.w, p.dy * o.h), 0, Math.PI * 2); g.fill();
        });
        g.fillStyle = '#4c8238'; g.fillRect(x0 + o.w * 0.1, o.y - o.h * 0.3, o.w * 0.8, o.h * 0.3);
        break;
      case 'rock':
        g.fillStyle = o.c; g.beginPath(); g.ellipse(o.x, o.y - o.h / 2, o.w / 2, o.h / 2, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = shade(o.c, 25); g.beginPath(); g.ellipse(o.x - o.w * 0.15, o.y - o.h * 0.7, o.w * 0.18, o.h * 0.12, -0.3, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x0 + o.w * 0.1, o.y - 3, o.w * 0.8, 3);
        break;
      case 'flower':
        o.parts.forEach((p) => {
          const fx = o.x + p.dx * o.w, fy = o.y - p.top * o.h + 6;
          g.strokeStyle = '#4c8238'; g.lineWidth = 2; g.beginPath(); g.moveTo(fx, o.y); g.lineTo(fx, fy); g.stroke();
          g.fillStyle = p.c;
          for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.beginPath(); g.arc(fx + Math.cos(a) * 4, fy + Math.sin(a) * 4, 3.5, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = '#f7e27a'; g.beginPath(); g.arc(fx, fy, 2.4, 0, Math.PI * 2); g.fill();
        });
        g.fillStyle = '#5d9a45'; g.beginPath(); g.ellipse(o.x, o.y - 4, o.w * 0.45, 6, 0, 0, Math.PI * 2); g.fill();
        break;
    }
  }

  function drawEars(g, hx, hy, r, color) {
    g.fillStyle = color;
    [-1, 1].forEach((side) => {
      g.beginPath();
      g.moveTo(hx + side * r * 0.95, hy - r * 0.15);
      g.lineTo(hx + side * r * 0.78, hy - r * 1.25);
      g.lineTo(hx + side * r * 0.2, hy - r * 0.75);
      g.closePath(); g.fill();
    });
  }
  function drawFace(g, c, hx, hy, r) {
    const dark = c.color === '#1d1a2c' || c.color === '#2a2640' || c.color === '#4b4540';
    if (c.eyesOpen) {
      g.fillStyle = c.pose === 'peek' || dark ? '#e8d866' : '#5a7a3a';
      [-1, 1].forEach((side) => { g.beginPath(); g.ellipse(hx + side * r * 0.38 + c.dir * r * 0.08, hy - r * 0.02, r * 0.17, r * 0.2, 0, 0, Math.PI * 2); g.fill(); });
      g.fillStyle = '#111';
      [-1, 1].forEach((side) => { g.fillRect(hx + side * r * 0.38 + c.dir * r * 0.08 - r * 0.04, hy - r * 0.15, r * 0.08, r * 0.26); });
    } else {
      g.strokeStyle = dark ? '#8a83b0' : 'rgba(0,0,0,.55)'; g.lineWidth = Math.max(1, r * 0.1);
      [-1, 1].forEach((side) => { g.beginPath(); g.arc(hx + side * r * 0.38, hy - r * 0.05, r * 0.16, 0.2, Math.PI - 0.2); g.stroke(); });
    }
    g.fillStyle = '#e88a8a';
    g.beginPath(); g.moveTo(hx - r * 0.1 + c.dir * r * 0.05, hy + r * 0.22); g.lineTo(hx + r * 0.1 + c.dir * r * 0.05, hy + r * 0.22); g.lineTo(hx + c.dir * r * 0.05, hy + r * 0.33); g.closePath(); g.fill();
  }

  function drawCat(g, c) {
    const s = c.s;
    const col = c.color;
    if (c.pose === 'peek') {
      const r = s * 0.42, hx = c.x, hy = c.y - s * 0.12;
      drawEars(g, hx, hy, r, col);
      g.fillStyle = col; g.beginPath(); g.arc(hx, hy, r, 0, Math.PI * 2); g.fill();
      if (c.color2) { g.fillStyle = c.color2; g.beginPath(); g.arc(hx - r * 0.35, hy - r * 0.45, r * 0.38, 0, Math.PI * 2); g.fill(); }
      drawFace(g, c, hx, hy, r);
      return;
    }
    if (c.pose === 'loaf') {
      const bx = c.x, by = c.y - s * 0.32;
      // tail
      g.strokeStyle = col; g.lineWidth = s * 0.16; g.lineCap = 'round';
      g.beginPath(); g.moveTo(bx - c.dir * s * 0.55, by + s * 0.1); g.quadraticCurveTo(bx - c.dir * s * 0.2, c.y + s * 0.02, bx + c.dir * s * 0.25, c.y - s * 0.04); g.stroke();
      g.fillStyle = col; g.beginPath(); g.ellipse(bx, by, s * 0.62, s * 0.34, 0, 0, Math.PI * 2); g.fill();
      if (c.color2) { g.fillStyle = c.color2; g.beginPath(); g.ellipse(bx - c.dir * s * 0.2, by - s * 0.08, s * 0.25, s * 0.16, 0, 0, Math.PI * 2); g.fill(); }
      const r = s * 0.34, hx = bx + c.dir * s * 0.5, hy = c.y - s * 0.6;
      drawEars(g, hx, hy, r, col);
      g.fillStyle = col; g.beginPath(); g.arc(hx, hy, r, 0, Math.PI * 2); g.fill();
      drawFace(g, c, hx, hy, r);
      return;
    }
    // sit
    const bx = c.x, by = c.y - s * 0.45;
    g.strokeStyle = col; g.lineWidth = s * 0.15; g.lineCap = 'round';
    g.beginPath(); g.moveTo(bx - c.dir * s * 0.3, c.y - s * 0.08); g.quadraticCurveTo(bx - c.dir * s * 0.85, c.y - s * 0.1, bx - c.dir * s * 0.7, c.y - s * 0.7); g.stroke();
    g.fillStyle = col; g.beginPath(); g.ellipse(bx, by, s * 0.42, s * 0.48, 0, 0, Math.PI * 2); g.fill();
    if (c.color2) { g.fillStyle = c.color2; g.beginPath(); g.ellipse(bx + c.dir * s * 0.08, by + s * 0.05, s * 0.2, s * 0.3, 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = shade(col, -20);
    g.beginPath(); g.ellipse(bx - s * 0.15, c.y - s * 0.05, s * 0.12, s * 0.07, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(bx + s * 0.15, c.y - s * 0.05, s * 0.12, s * 0.07, 0, 0, Math.PI * 2); g.fill();
    const r = s * 0.36, hx = bx, hy = c.y - s * 1.06;
    drawEars(g, hx, hy, r, col);
    g.fillStyle = col; g.beginPath(); g.arc(hx, hy, r, 0, Math.PI * 2); g.fill();
    drawFace(g, c, hx, hy, r);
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
    scene.items.forEach((it) => { if (it.k === 'o') drawObject(g, it.o); else drawCat(g, it.o); });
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

  // ---------- HUD ----------
  function updateHud() {
    scoreEl.textContent = score;
    stageNoEl.textContent = stageNo;
    timeEl.textContent = Math.max(0, Math.ceil(timeLeft));
    timeEl.classList.toggle('low', timeLeft <= 10);
    bestEl.textContent = best;
    hintLeftEl.textContent = hintsLeft;
    hintBtn.disabled = !running || hintsLeft <= 0;
  }
  function updateFound() {
    if (!scene) { foundEl.innerHTML = ''; return; }
    foundEl.innerHTML = scene.cats.map((c) => '<i class="' + (c.found ? 'on' : '') + '">🐱</i>').join('');
  }

  // ---------- game flow ----------
  function startStage() {
    chooseLH();
    scene = generate(stageNo);
    hintsLeft = 1;
    marks = [];
    hintFx = null;
    fitView();
    renderScene();
    updateFound();
    updateHud();
    showMsg('STAGE ' + stageNo + '  ねこ×' + scene.cats.length);
  }

  function startGame() {
    score = 0; stageNo = 1; timeLeft = 60;
    running = true;
    overlay.classList.add('hide');
    startStage();
  }

  function stageClear() {
    const bonus = Math.ceil(timeLeft) * 10 + stageNo * 50;
    score += bonus;
    sfx.clear();
    showMsg('クリア！ +' + bonus);
    running = false;
    updateHud();
    setTimeout(() => {
      stageNo++;
      timeLeft = 40 + Math.min(30, timeLeft * 0.5);
      running = true;
      startStage();
    }, 1300);
  }

  function gameOver() {
    running = false;
    sfx.over();
    scene.cats.forEach((c) => { if (!c.found) marks.push({ kind: 'reveal', x: c.hit.x, y: c.hit.y, r: c.hit.r, t: 0 }); });
    let newBest = false;
    if (score > best) { best = score; newBest = true; try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* ignore */ } }
    updateHud();
    setTimeout(() => {
      ovTitle.textContent = 'タイムアップ！';
      const left = scene.cats.filter((c) => !c.found).length;
      ovText.innerHTML = 'ステージ <b class="hl">' + stageNo + '</b> で見つけられなかったねこ: ' + left + 'ひき<br>スコア <b class="hl">' + score + '</b>' + (newBest ? '<br><b class="hl">ハイスコア更新！</b>' : '<br>ベスト ' + best);
      startBtn.textContent = 'もう一度あそぶ';
      overlay.classList.remove('hide');
    }, 1800);
  }

  function toLogical(clientX, clientY) {
    const r = cv.getBoundingClientRect();
    return { x: (clientX - r.left - view.ox) / view.s, y: (clientY - r.top - view.oy) / view.s };
  }

  function tapAt(x, y) {
    if (!running || !scene) return;
    let hitCat = null, bestD = Infinity;
    scene.cats.forEach((c) => {
      if (c.found) return;
      const d = Math.hypot(c.hit.x - x, c.hit.y - y);
      const tol = Math.max(c.hit.r * 1.15, 16);
      if (d < tol && d < bestD) { bestD = d; hitCat = c; }
    });
    if (hitCat) {
      hitCat.found = true;
      score += 100;
      marks.push({ kind: 'found', x: hitCat.hit.x, y: hitCat.hit.y, r: hitCat.hit.r, t: 0 });
      marks.push({ kind: 'pop', x: hitCat.hit.x, y: hitCat.hit.y - hitCat.hit.r, t: 0, text: '+100' });
      if (hintFx && hintFx.cat === hitCat) hintFx = null;
      sfx.found();
      updateFound();
      updateHud();
      if (scene.cats.every((c) => c.found)) stageClear();
    } else {
      // tapping an already-found cat is not a miss
      if (scene.cats.some((c) => c.found && Math.hypot(c.hit.x - x, c.hit.y - y) < c.hit.r * 1.2)) return;
      timeLeft -= 3;
      marks.push({ kind: 'miss', x, y, t: 0 });
      marks.push({ kind: 'pop', x, y: y - 14, t: 0, text: '−3秒', bad: true });
      sfx.miss();
      if (navigator.vibrate) { try { navigator.vibrate(40); } catch (e) { /* ignore */ } }
      updateHud();
      if (timeLeft <= 0) { timeLeft = 0; gameOver(); }
    }
  }

  function useHint() {
    if (!running || hintsLeft <= 0 || !scene) return;
    const left = scene.cats.filter((c) => !c.found);
    if (!left.length) return;
    hintsLeft--;
    timeLeft = Math.max(1, timeLeft - 5);
    const c = left[Math.floor(Math.random() * left.length)];
    const a = Math.random() * Math.PI * 2, off = 18 + Math.random() * 14;
    hintFx = { cat: c, x: c.hit.x + Math.cos(a) * off, y: c.hit.y + Math.sin(a) * off, t: 0 };
    sfx.hint();
    updateHud();
  }

  // ---------- input ----------
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const p = toLogical(e.clientX, e.clientY);
    tapAt(p.x, p.y);
  });
  hintBtn.addEventListener('click', (e) => { e.preventDefault(); useHint(); });
  startBtn.addEventListener('click', (e) => { e.preventDefault(); startGame(); });
  window.addEventListener('keydown', (e) => {
    if (!overlay.classList.contains('hide')) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startGame(); }
      return;
    }
    if (e.key === 'h' || e.key === 'H') useHint();
  });
  window.addEventListener('resize', resize);

  // ---------- loop ----------
  function frame(now) {
    const dt = Math.min(0.05, (now - (lastT || now)) / 1000);
    lastT = now;
    if (running) {
      const before = Math.ceil(timeLeft);
      timeLeft -= dt;
      if (Math.ceil(timeLeft) !== before) updateHud();
      if (timeLeft <= 0) { timeLeft = 0; updateHud(); gameOver(); }
    }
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
    // found rings stay
    marks.forEach((m) => { m.t += dt; });
    marks = marks.filter((m) => m.kind === 'found' || m.kind === 'reveal' || m.t < 0.9);
    marks.forEach((m) => {
      if (m.kind === 'found') {
        const k = Math.min(1, m.t / 0.25);
        ctx.strokeStyle = '#ff5d7a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(m.x, m.y, m.r * (1.6 - 0.45 * k), 0, Math.PI * 2); ctx.stroke();
      } else if (m.kind === 'reveal') {
        const p = 0.5 + 0.5 * Math.sin(m.t * 8);
        ctx.strokeStyle = 'rgba(255,215,90,' + (0.5 + 0.5 * p) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 1.2, 0, Math.PI * 2); ctx.stroke();
      } else if (m.kind === 'miss') {
        const a = 1 - m.t / 0.9;
        ctx.strokeStyle = 'rgba(255,80,80,' + a + ')'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(m.x - 9, m.y - 9); ctx.lineTo(m.x + 9, m.y + 9); ctx.moveTo(m.x + 9, m.y - 9); ctx.lineTo(m.x - 9, m.y + 9); ctx.stroke();
      } else if (m.kind === 'pop') {
        const a = 1 - m.t / 0.9;
        ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,' + a * 0.6 + ')';
        ctx.strokeText(m.text, m.x, m.y - m.t * 26);
        ctx.fillStyle = m.bad ? 'rgba(255,120,120,' + a + ')' : 'rgba(255,230,120,' + a + ')';
        ctx.fillText(m.text, m.x, m.y - m.t * 26);
      }
    });
    if (hintFx) {
      hintFx.t += dt;
      if (hintFx.t > 3) hintFx = null;
      else {
        const p = 0.5 + 0.5 * Math.sin(hintFx.t * 10);
        ctx.strokeStyle = 'rgba(120,220,255,' + (0.45 + 0.45 * p) + ')'; ctx.lineWidth = 3;
        ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.arc(hintFx.x, hintFx.y, 56 + p * 6, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  // title background scene
  resize();
  chooseLH();
  scene = generate(1);
  fitView();
  renderScene();
  updateFound();
  updateHud();
  requestAnimationFrame(frame);
})();

(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const stage = $('stage');
  const BEST_KEY = 'neat-nook-best';

  // ---------- サウンド（Web Audio で生成） ----------
  let ac = null;
  function beep(freq, dur, type = 'sine', vol = 0.12, slide = 0) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur);
    } catch (e) { /* 音が出せない環境では無視 */ }
  }
  const sfx = {
    pick: () => beep(520, 0.06, 'triangle', 0.08),
    place: (c) => { beep(660 + c * 40, 0.09, 'triangle', 0.12); setTimeout(() => beep(990 + c * 50, 0.12, 'sine', 0.1), 60); },
    trash: () => beep(300, 0.18, 'square', 0.06, -180),
    miss: () => beep(180, 0.22, 'sawtooth', 0.08, -60),
    clear: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'triangle', 0.12), i * 110)),
    over: () => [392, 330, 262].forEach((f, i) => setTimeout(() => beep(f, 0.25, 'triangle', 0.12), i * 160)),
  };

  // ---------- 描画するモノ ----------
  // 影（ghost）のときは色をすべて半透明の茶色にする
  let ghost = false;
  const C = (c) => (ghost ? 'rgba(110,70,40,.20)' : c);
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function circ(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
  function fill(c) { ctx.fillStyle = C(c); ctx.fill(); }

  const book = (col, band) => () => {
    rr(-10, -22, 20, 44, 3); fill(col);
    ctx.fillStyle = C(band); ctx.fillRect(-10, -14, 20, 4); ctx.fillRect(-10, 10, 20, 4);
  };
  const DRAW = {
    bookR: book('#d9534f', '#f7d06b'),
    bookB: book('#3f7fd1', '#e9f1ff'),
    bookG: book('#4caf6a', '#fff3c4'),
    mug: () => {
      ctx.lineWidth = 5; ctx.strokeStyle = C('#e46f9c'); circ(13, 0, 8); ctx.stroke();
      rr(-14, -14, 26, 30, 5); fill('#f48fb1');
      if (!ghost) { ctx.fillStyle = '#fff'; circ(-1, 1, 5); ctx.fill(); }
    },
    plant: () => {
      ctx.fillStyle = C('#5cb85c');
      for (const a of [-0.9, -0.3, 0.3, 0.9]) { ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, -14, 6, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      ctx.beginPath(); ctx.moveTo(-13, 2); ctx.lineTo(13, 2); ctx.lineTo(9, 22); ctx.lineTo(-9, 22); ctx.closePath(); fill('#c8743b');
    },
    ball: () => {
      circ(0, 0, 19); fill('#ff7043');
      if (!ghost) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 19, -0.6, 0.6); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-19, 0); ctx.lineTo(19, 0); ctx.stroke(); }
    },
    bear: () => {
      circ(-12, -12, 7); fill('#b07b4f'); circ(12, -12, 7); fill('#b07b4f');
      circ(0, 2, 17); fill('#c48a5a');
      if (!ghost) { ctx.fillStyle = '#f0d2b0'; circ(0, 8, 7); ctx.fill(); ctx.fillStyle = '#3a2618'; circ(-6, -2, 2.2); ctx.fill(); circ(6, -2, 2.2); ctx.fill(); circ(0, 6, 2.4); ctx.fill(); }
    },
    clock: () => {
      circ(0, 0, 19); fill('#ffd54f'); circ(0, 0, 14); fill('#fffdf5');
      if (!ghost) { ctx.strokeStyle = '#333'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -10); ctx.moveTo(0, 0); ctx.lineTo(7, 3); ctx.stroke(); }
    },
    lamp: () => {
      ctx.beginPath(); ctx.moveTo(-14, -4); ctx.lineTo(14, -4); ctx.lineTo(8, -22); ctx.lineTo(-8, -22); ctx.closePath(); fill('#fff176');
      ctx.fillStyle = C('#8d6e63'); ctx.fillRect(-2, -4, 4, 20); rr(-11, 15, 22, 6, 3); fill('#6d4c41');
    },
    cube: () => {
      rr(-17, -17, 34, 34, 5); fill('#7e57c2');
      if (!ghost) { ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('A', 0, 1); }
    },
    frame: () => {
      rr(-17, -20, 34, 40, 3); fill('#a1887f'); ctx.fillStyle = C('#bde3ff'); ctx.fillRect(-12, -15, 24, 30);
      if (!ghost) { ctx.fillStyle = '#66bb6a'; ctx.beginPath(); ctx.moveTo(-12, 15); ctx.lineTo(-3, 0); ctx.lineTo(4, 9); ctx.lineTo(8, 4); ctx.lineTo(12, 15); ctx.fill(); ctx.fillStyle = '#ffca28'; circ(6, -8, 3.5); ctx.fill(); }
    },
    shoe: () => {
      ctx.beginPath(); ctx.moveTo(-20, 10); ctx.lineTo(-20, -8); ctx.quadraticCurveTo(-12, -14, -4, -8); ctx.quadraticCurveTo(4, 0, 18, 2); ctx.quadraticCurveTo(22, 6, 20, 10); ctx.closePath(); fill('#29b6f6');
      ctx.fillStyle = C('#fafafa'); ctx.fillRect(-20, 9, 40, 5);
    },
    duck: () => {
      ctx.beginPath(); ctx.ellipse(0, 8, 18, 11, 0, 0, Math.PI * 2); fill('#ffeb3b');
      circ(-6, -9, 10); fill('#ffeb3b');
      ctx.beginPath(); ctx.moveTo(-15, -9); ctx.lineTo(-23, -6); ctx.lineTo(-15, -4); ctx.closePath(); fill('#ff9800');
      if (!ghost) { ctx.fillStyle = '#333'; circ(-9, -11, 1.8); ctx.fill(); }
    },
    vase: () => {
      ctx.beginPath(); ctx.moveTo(-6, -22); ctx.lineTo(6, -22); ctx.quadraticCurveTo(4, -12, 14, 4); ctx.quadraticCurveTo(14, 22, 0, 22); ctx.quadraticCurveTo(-14, 22, -14, 4); ctx.quadraticCurveTo(-4, -12, -6, -22); ctx.closePath(); fill('#26a69a');
      if (!ghost) { ctx.strokeStyle = '#b2dfdb'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-12, 6); ctx.lineTo(12, 6); ctx.stroke(); }
    },
    // ゴミ
    paper: () => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? 11 : 15; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); fill('#e0e0e0'); ctx.strokeStyle = C('#9e9e9e'); ctx.lineWidth = 1.5; ctx.stroke();
    },
    can: () => { rr(-8, -15, 16, 30, 3); fill('#ef5350'); ctx.fillStyle = C('#cfd8dc'); ctx.fillRect(-8, -15, 16, 4); ctx.fillRect(-8, 11, 16, 4); },
    peel: () => {
      ctx.fillStyle = C('#ffe066'); ctx.strokeStyle = C('#a07c1a'); ctx.lineWidth = 1.5;
      for (const a of [-0.9, 0, 0.9]) { ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, 8, 5, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore(); }
      ctx.fillStyle = C('#6d4c1a'); ctx.fillRect(-3, -6, 6, 6);
    },
  };
  const KEEP = ['bookR', 'bookB', 'bookG', 'mug', 'plant', 'ball', 'bear', 'clock', 'lamp', 'cube', 'frame', 'shoe', 'duck', 'vase'];
  const TRASH = ['paper', 'can', 'peel'];

  // ---------- レイアウト（仮想座標 360 幅） ----------
  let scale = 1, VW = 360, VH = 640, OX = 0, dpr = 1;
  const COLS = 5, ROWS = 3, CW = 64, RH = 76, TOP = 14;
  let floorTop = 0, floorBot = 0, bin = { x: 0, y: 0 };
  function slotPos(i) {
    const c = i % COLS, r = Math.floor(i / COLS);
    return { x: OX + 20 + CW * c + CW / 2, y: TOP + RH * r + RH / 2 - 2 };
  }
  function resize() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    scale = Math.min(r.width / 360, r.height / 520);
    VW = r.width / scale; VH = r.height / scale; OX = (VW - 360) / 2;
    floorTop = TOP + RH * ROWS + 70; floorBot = VH - 52;
    bin = { x: OX + 318, y: TOP + RH * ROWS + 36 };
    if (state && state.items) for (const it of state.items) if (!it.done) clampFloor(it);
  }

  // ---------- ゲーム状態 ----------
  let state = null, best = 0, raf = 0, last = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { best = 0; }
  $('best').textContent = best;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function clampFloor(it) {
    it.x = Math.max(OX + 26, Math.min(OX + 334, it.x));
    it.y = Math.max(floorTop + 10, Math.min(floorBot - 6, it.y));
  }

  function buildRoom(level) {
    const k = Math.min(15, 4 + level * 2);
    const t = Math.min(5, 1 + Math.floor(level / 2));
    const cells = shuffle([...Array(COLS * ROWS).keys()]).slice(0, k);
    const kinds = shuffle(KEEP.slice());
    const slots = cells.map((cell, i) => {
      // レベルが上がると同じ形のモノが複数出る
      const kind = kinds[i % Math.min(kinds.length, 6 + level)];
      return { ...slotPos(cell), cell, kind, filled: false };
    });
    const items = [];
    slots.forEach((s) => items.push({ kind: s.kind, trash: false }));
    for (let i = 0; i < t; i++) items.push({ kind: TRASH[i % 3], trash: true });
    shuffle(items).forEach((it, i) => {
      it.x = rand(OX + 30, OX + 330); it.y = rand(floorTop + 14, floorBot - 10);
      it.rot = rand(-1.2, 1.2); it.z = i; it.done = false; it.s = 1; it.shake = 0;
    });
    state.slots = slots; state.items = items;
    state.time = state.maxTime = Math.max(k * 2.4 + 6, 14 + k * 3.4 + t * 2 - level * 1.2);
    state.combo = 0; state.comboT = 0; state.hint = null; state.clearT = 0;
    $('level').textContent = level;
    updateLeft();
  }

  function newGame() {
    state = { level: 1, score: 0, items: [], slots: [], drag: null, fx: [], running: true, over: false, zc: 100 };
    resize();
    buildRoom(1);
    $('score').textContent = 0;
    $('overlay').classList.add('hide');
    toast('ROOM 1');
  }

  function updateLeft() { $('leftn').textContent = state.items.filter((i) => !i.done).length; }

  let toastT = 0;
  function toast(msg) {
    const el = $('toast'); el.textContent = msg; el.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 900);
  }

  function addScore(n) { state.score += n; $('score').textContent = state.score; }

  function burst(x, y, col, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(40, 140);
      state.fx.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.6, col });
    }
  }
  function floatText(x, y, text, col) { x = Math.max(OX + 50, Math.min(OX + 310, x)); state.fx.push({ x, y, vx: 0, vy: -40, life: 0.9, text, col }); }

  // ---------- 入力 ----------
  function toVirtual(e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  }
  function hitItem(p) {
    let hit = null;
    for (const it of state.items) {
      if (it.done) continue;
      const dx = p.x - it.x, dy = p.y - it.y;
      if (dx * dx + dy * dy < 26 * 26 && (!hit || it.z > hit.z)) hit = it;
    }
    return hit;
  }
  cv.addEventListener('pointerdown', (e) => {
    if (!state || !state.running || state.clearT) return;
    const p = toVirtual(e), it = hitItem(p);
    if (!it) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    const lift = e.pointerType === 'touch' ? 34 : 0; // 指でモノが隠れないよう少し上に持ち上げる
    state.drag = { it, id: e.pointerId, ox: it.x - p.x, oy: it.y - p.y - lift };
    it.z = ++state.zc; it.x = p.x + state.drag.ox; it.y = p.y + state.drag.oy;
    sfx.pick();
  });
  cv.addEventListener('pointermove', (e) => {
    const d = state && state.drag;
    if (!d || d.id !== e.pointerId) return;
    const p = toVirtual(e);
    d.it.x = Math.max(OX + 4, Math.min(OX + 356, p.x + d.ox));
    d.it.y = Math.max(4, Math.min(VH - 4, p.y + d.oy));
  });
  const endDrag = (e) => {
    const d = state && state.drag;
    if (!d || d.id !== e.pointerId) return;
    state.drag = null;
    drop(d.it);
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);

  function nearestSlot(it) {
    let bestS = null, bd = 40 * 40;
    for (const s of state.slots) {
      if (s.filled) continue;
      const dx = it.x - s.x, dy = it.y - s.y, d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; bestS = s; }
    }
    return bestS;
  }
  function slotFor(it) {
    // 近くにある「同じ形の空き場所」を優先
    let bestS = null, bd = 42 * 42;
    for (const s of state.slots) {
      if (s.filled || s.kind !== it.kind) continue;
      const dx = it.x - s.x, dy = it.y - s.y, d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; bestS = s; }
    }
    return bestS;
  }

  function success(it, x, y) {
    state.combo = state.comboT > 0 ? state.combo + 1 : 1;
    state.comboT = 3.2;
    const pts = 100 * Math.min(state.combo, 8);
    addScore(pts);
    floatText(x, y - 26, state.combo > 1 ? `+${pts} ×${state.combo}` : `+${pts}`, '#c9682e');
    if (state.combo >= 3 && state.combo % 3 === 0) toast(`${state.combo} コンボ！`);
    if (state.hint && state.hint.it === it) state.hint = null;
    updateLeft();
    if (state.items.every((i) => i.done)) roomClear();
  }

  function drop(it) {
    if (it.trash) {
      const dx = it.x - bin.x, dy = it.y - bin.y;
      if (dx * dx + dy * dy < 44 * 44) {
        it.done = true; it.anim = { x: bin.x, y: bin.y - 6, t: 0, shrink: true };
        burst(bin.x, bin.y - 10, '#9e9e9e', 8); sfx.trash();
        success(it, bin.x, bin.y);
        return;
      }
    } else {
      const s = slotFor(it);
      if (s) {
        s.filled = true; it.done = true; it.anim = { x: s.x, y: s.y, t: 0 };
        burst(s.x, s.y, '#ffd54f', 12); sfx.place(Math.min(state.combo, 8));
        success(it, s.x, s.y);
        return;
      }
    }
    // ちがう場所に置いた？
    const wrong = it.y < floorTop - 20 && (nearestSlot(it) || (Math.hypot(it.x - bin.x, it.y - bin.y) < 44));
    if (wrong) {
      state.time = Math.max(0, state.time - 2); state.combo = 0; state.comboT = 0;
      floatText(it.x, it.y - 20, '−2秒', '#d23b3b'); sfx.miss();
    }
    if (it.y < floorTop) { it.y = floorTop + rand(14, 40); it.shake = 0.4; }
    clampFloor(it);
  }

  function roomClear() {
    const bonus = Math.ceil(state.time) * 20;
    addScore(bonus);
    state.clearT = 1.6;
    toast(`おかたづけ完了！ +${bonus}`);
    sfx.clear();
  }

  function useHint() {
    if (!state || !state.running || state.clearT) return;
    const it = state.items.find((i) => !i.done);
    if (!it) return;
    const target = it.trash ? { x: bin.x, y: bin.y } : state.slots.find((s) => !s.filled && s.kind === it.kind);
    state.hint = { it, target, t: 2.5 };
    state.time = Math.max(0, state.time - 3);
    floatText(VW / 2, floorTop - 6, 'ヒント −3秒', '#d23b3b');
  }
  $('hintbtn').addEventListener('click', useHint);

  function gameOver() {
    state.running = false; state.over = true; state.drag = null;
    sfx.over();
    let rec = false;
    if (state.score > best) {
      best = state.score; rec = true;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* 保存できなくても続行 */ }
      $('best').textContent = best;
    }
    $('ov-title').textContent = 'タイムアップ！';
    $('ov-text').innerHTML = `ROOM <b class="hl">${state.level}</b> まで片づけた<br>スコア <b class="hl" style="font-size:24px">${state.score}</b>${rec ? '<br><b class="hl">ハイスコア更新！</b>' : `<br>BEST ${best}`}`;
    $('start').textContent = 'もう一度';
    $('overlay').classList.remove('hide');
  }

  // ---------- ループ ----------
  function update(dt) {
    if (!state) return;
    for (const f of state.fx) { f.x += f.vx * dt; f.y += f.vy * dt; if (!f.text) f.vy += 200 * dt; f.life -= dt; }
    state.fx = state.fx.filter((f) => f.life > 0);
    for (const it of state.items) {
      if (it.anim && it.anim.t < 1) {
        it.anim.t = Math.min(1, it.anim.t + dt * 6);
        it.x += (it.anim.x - it.x) * Math.min(1, dt * 18); it.y += (it.anim.y - it.y) * Math.min(1, dt * 18);
        it.rot += (0 - it.rot) * Math.min(1, dt * 18);
        if (it.anim.shrink) it.s = 1 - it.anim.t;
      }
      if (it.shake > 0) it.shake -= dt;
      if (state.drag && state.drag.it === it) it.rot += (0 - it.rot) * Math.min(1, dt * 14);
    }
    if (!state.running) return;
    if (state.hint) { state.hint.t -= dt; if (state.hint.t <= 0) state.hint = null; }
    if (state.clearT) {
      state.clearT -= dt;
      if (state.clearT <= 0) { state.level++; buildRoom(state.level); toast(`ROOM ${state.level}`); }
      return;
    }
    if (state.comboT > 0) state.comboT -= dt;
    state.time -= dt;
    if (state.time <= 0) { state.time = 0; gameOver(); }
  }

  function drawItem(it, gh) {
    ctx.save();
    ctx.translate(it.x, it.y);
    let r = it.rot || 0;
    if (it.shake > 0) r += Math.sin(it.shake * 50) * 0.2;
    ctx.rotate(r);
    const lifted = state && state.drag && state.drag.it === it;
    const sc = (it.s ?? 1) * (lifted ? 1.15 : 1);
    ctx.scale(sc, sc);
    if (!gh && !it.done) { ctx.save(); ghost = true; ctx.translate(lifted ? 4 : 2, lifted ? 8 : 3); DRAW[it.kind](); ghost = false; ctx.restore(); }
    ghost = !!gh;
    DRAW[it.kind]();
    ghost = false;
    ctx.restore();
  }

  function drawRoom() {
    // 壁
    ctx.fillStyle = '#fbeedd'; ctx.fillRect(0, 0, VW, floorTop);
    ctx.fillStyle = '#f5e2c8';
    for (let x = (OX % 24) - 24; x < VW; x += 24) ctx.fillRect(x, 0, 10, floorTop);
    // 棚
    ctx.fillStyle = '#c99566'; rr(OX + 12, TOP - 6, 336, RH * ROWS + 8, 8); ctx.fill();
    ctx.fillStyle = '#ead1b0'; ctx.fillRect(OX + 20, TOP, 320, RH * ROWS - 6);
    for (let r = 1; r <= ROWS; r++) {
      ctx.fillStyle = '#b07a4c'; ctx.fillRect(OX + 14, TOP + RH * r - 8, 332, 8);
    }
    for (let c = 1; c < COLS; c++) { ctx.fillStyle = 'rgba(160,110,70,.25)'; ctx.fillRect(OX + 20 + CW * c - 1, TOP, 2, RH * ROWS - 6); }
    // ゴミ箱
    const bx = bin.x, by = bin.y;
    ctx.fillStyle = '#90a4ae'; ctx.beginPath(); ctx.moveTo(bx - 22, by - 22); ctx.lineTo(bx + 22, by - 22); ctx.lineTo(bx + 17, by + 24); ctx.lineTo(bx - 17, by + 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#607d8b'; rr(bx - 25, by - 27, 50, 7, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; for (const dx of [-9, 0, 9]) ctx.fillRect(bx + dx - 1.5, by - 14, 3, 30);
    ctx.fillStyle = '#7a5a40'; ctx.font = 'bold 12px system-ui,sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText('ゴミはここ →', bx - 32, by);
    // 床
    ctx.fillStyle = '#d9a774'; ctx.fillRect(0, floorTop, VW, VH - floorTop);
    ctx.fillStyle = '#c99462'; ctx.fillRect(0, floorTop, VW, 6);
    ctx.strokeStyle = 'rgba(120,70,30,.18)'; ctx.lineWidth = 2;
    for (let y = floorTop + 34; y < VH; y += 34) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VW, y); ctx.stroke(); }
    // ラグ
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.beginPath(); ctx.ellipse(OX + 180, (floorTop + floorBot) / 2, 140, Math.max(30, (floorBot - floorTop) / 2 - 6), 0, 0, Math.PI * 2); ctx.fill();
  }

  function render() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    ctx.clearRect(0, 0, VW, VH);
    drawRoom();
    if (!state) return;
    // 置き場所の影
    for (const s of state.slots) if (!s.filled) drawItem({ x: s.x, y: s.y, kind: s.kind, rot: 0 }, true);
    // ヒント
    if (state.hint) {
      const a = 0.5 + 0.5 * Math.sin(performance.now() / 120);
      ctx.strokeStyle = `rgba(255,170,0,${a})`; ctx.lineWidth = 4;
      for (const p of [state.hint.it, state.hint.target]) if (p) { circ(p.x, p.y, 30); ctx.stroke(); }
    }
    // 片づけ済み → 床のモノ（重なり順）
    for (const it of state.items) if (it.done && (it.s ?? 1) > 0.02) drawItem(it, false);
    const floor = state.items.filter((i) => !i.done).sort((a, b) => a.z - b.z);
    for (const it of floor) drawItem(it, false);
    // エフェクト
    for (const f of state.fx) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.4));
      if (f.text) {
        ctx.font = 'bold 18px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, f.y);
      } else { ctx.fillStyle = f.col; circ(f.x, f.y, 3); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    // コンボの残り時間
    if (state.combo > 1 && state.comboT > 0) {
      ctx.fillStyle = 'rgba(201,104,46,.85)'; rr(OX + 12, floorTop - 20, 96 * (state.comboT / 3.2), 6, 3); ctx.fill();
      ctx.fillStyle = '#7a4a2a'; ctx.font = 'bold 12px system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText(`COMBO ×${state.combo}`, OX + 12, floorTop - 23);
    }
  }

  function hud() {
    if (!state) return;
    const p = Math.max(0, state.time / state.maxTime);
    const f = $('timefill');
    f.style.width = (p * 100).toFixed(1) + '%';
    f.classList.toggle('low', state.time < 8);
    $('timetxt').textContent = `のこり ${Math.ceil(state.time)} 秒`;
  }

  function loop(t) {
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    update(dt); render(); hud();
    raf = requestAnimationFrame(loop);
  }

  // ---------- 開始 ----------
  $('start').addEventListener('click', newGame);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (!state || state.over)) { e.preventDefault(); newGame(); }
    if ((e.key === 'h' || e.key === 'H') && state && state.running) useHint();
  });
  window.addEventListener('resize', resize);
  resize();
  raf = requestAnimationFrame(loop);
  window.__neatNook = () => state; // 動作確認用
})();

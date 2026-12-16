(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const stage = $('stage');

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
  function resize() {
    const r = stage.getBoundingClientRect();
    dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    scale = Math.min(r.width / 360, r.height / 520);
    VW = r.width / scale; VH = r.height / scale; OX = (VW - 360) / 2;
    floorTop = TOP + RH * ROWS + 70; floorBot = VH - 52;
    bin = { x: OX + 318, y: TOP + RH * ROWS + 36 };
  }

  // ---------- ゲーム状態 ----------
  let state = null, raf = 0, last = 0;

  function newGame() {
    $('overlay').classList.add('hide');
  }

  // ---------- ループ ----------
  function update(dt) {
    if (!state) return;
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
    // 【おためし】棚に影を5つ、床にすべてのモノを並べる（ステップ4で消します）
    KEEP.slice(0, 5).forEach((kind, c) => drawItem({ x: OX + 20 + CW * c + CW / 2, y: TOP + RH / 2 - 2, kind, rot: 0 }, true));
    [...KEEP, ...TRASH].forEach((kind, i) => {
      drawItem({ x: OX + 40 + (i % 6) * 56, y: floorTop + 34 + Math.floor(i / 6) * 56, kind, rot: 0 }, false);
    });
    if (!state) return;
  }

  function loop(t) {
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    update(dt); render();
    raf = requestAnimationFrame(loop);
  }

  // ---------- 開始 ----------
  $('start').addEventListener('click', newGame);
  window.addEventListener('resize', resize);
  resize();
  raf = requestAnimationFrame(loop);
})();

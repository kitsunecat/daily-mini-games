(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const stage = $('stage');

  // ---------- 描画の道具 ----------
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function circ(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }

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

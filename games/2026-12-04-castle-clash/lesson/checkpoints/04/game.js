(() => {
  'use strict';
  // ---- 定数 ----
  const W = 360, H = 560, RIVER = 280, BRIDGES = [80, 280];
  const MATCH_TIME = 90, DOUBLE_AT = 30, MAX_ELIXIR = 10, ELIXIR_SEC = 2.6;

  const CARDS = {
    knight:  { name: 'ナイト',   cost: 3, count: 1, hp: 720, dmg: 80, rate: 1.1, range: 14, speed: 34, r: 10, sight: 110 },
    archers: { name: 'アーチャー', cost: 3, count: 2, hp: 230, dmg: 44, rate: 1.1, range: 100, speed: 36, r: 8, sight: 120, ranged: true },
    giant:   { name: 'ゴーレム', cost: 5, count: 1, hp: 2100, dmg: 130, rate: 1.5, range: 14, speed: 24, r: 14, sight: 0, towersOnly: true },
    goblins: { name: 'ゴブリン', cost: 2, count: 3, hp: 150, dmg: 50, rate: 0.9, range: 12, speed: 62, r: 7, sight: 100 },
    fireball:{ name: 'ファイア', cost: 4, spell: true, radius: 55, dmg: 300, towerDmg: 120 },
  };
  const DECK = Object.keys(CARDS);

  // ---- DOM ----
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d'), stage = $('stage');
  const elScore = $('score'), elTime = $('time'), elBest = $('best'), elRound = $('round'), elCrowns = $('crowns');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');
  const handEl = $('hand'), nextEl = $('next-card'), elixFill = $('elixir-fill'), elixNum = $('elixir-num'), toastEl = $('toast');

  // ---- 状態 ----
  let state = 'title'; // title | play | between | over
  let units, towers, shots, effects, timeLeft, elixir, hand, queue, selected;
  let crowns = [0, 0], round = 1, scale = 1, dpr = 1;

  // ---- レイアウト ----
  function resize() {
    const sw = stage.clientWidth, sh = stage.clientHeight;
    scale = Math.min(sw / W, sh / H);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.floor(W * scale), ch = Math.floor(H * scale);
    cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    cv.style.left = Math.floor((sw - cw) / 2) + 'px'; cv.style.top = Math.floor((sh - ch) / 2) + 'px';
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    draw();
  }
  window.addEventListener('resize', resize);

  // ---- 生成 ----
  function makeTower(team, kind, x, y) {
    const king = kind === 'king';
    return { tower: true, team, kind, x, y, r: king ? 22 : 17, hp: king ? 2600 : 1500, maxHp: king ? 2600 : 1500,
      dmg: king ? 70 : 55, rate: king ? 1.0 : 0.8, range: king ? 140 : 130, cd: 0, active: !king, target: null, flash: 0 };
  }
  function newMatch() {
    units = []; shots = []; effects = [];
    towers = [
      makeTower(0, 'princess', 80, 455), makeTower(0, 'princess', 280, 455), makeTower(0, 'king', 180, 515),
      makeTower(1, 'princess', 80, 105), makeTower(1, 'princess', 280, 105), makeTower(1, 'king', 180, 45),
    ];
    timeLeft = MATCH_TIME; elixir = 5; crowns = [0, 0];
    queue = shuffle(DECK.slice()); hand = queue.splice(0, 4); selected = -1;
    renderHand(); updateHud();
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---- 更新 ----
  function update(dt) {
    timeLeft -= dt;
    const dbl = timeLeft <= DOUBLE_AT ? 2 : 1;
    elixir = Math.min(MAX_ELIXIR, elixir + dt / ELIXIR_SEC * dbl);

    if (timeLeft <= 0) timeLeft = 0;
    updateHud();
  }

  function start() {
    if (state === 'play') return;
    newMatch();
    state = 'play';
    overlay.classList.add('hide');
    toast(`第${round}戦 バトル開始！`);
  }

  // ---- HUD・手札 ----
  let lastHudKey = '';
  function updateHud() {
    const t = Math.ceil(timeLeft), m = Math.floor(t / 60), s = t % 60;
    elTime.textContent = `${m}:${String(s).padStart(2, '0')}`;
    elTime.classList.toggle('low', timeLeft <= DOUBLE_AT);
    elRound.textContent = `第${round}戦${timeLeft <= DOUBLE_AT && state === 'play' ? '・エリクサー2倍！' : ''}`;
    elCrowns.innerHTML = `<b class="blue">${crowns[0]}</b> 👑 <b class="red">${crowns[1]}</b>`;
    elixFill.style.width = (elixir / MAX_ELIXIR * 100) + '%';
    elixNum.textContent = Math.floor(elixir);
    const key = hand.map(k => CARDS[k].cost <= elixir ? 1 : 0).join('');
    if (key !== lastHudKey) { lastHudKey = key; [...handEl.children].forEach((el, i) => el.classList.toggle('poor', CARDS[hand[i]].cost > elixir)); }
  }

  function icon(key, size) {
    const c = document.createElement('canvas');
    c.width = c.height = size * 2;
    const g = c.getContext('2d'); g.scale(2, 2);
    drawFigure(g, key, size / 2, size / 2 + 1, size / 2.6, 0, 0);
    return c;
  }
  function renderHand() {
    handEl.innerHTML = '';
    hand.forEach((k, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'card' + (i === selected ? ' sel' : '') + (CARDS[k].cost > elixir ? ' poor' : '');
      b.appendChild(icon(k, 38));
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = CARDS[k].name; b.appendChild(nm);
      const cs = document.createElement('span'); cs.className = 'cost'; cs.textContent = CARDS[k].cost; b.appendChild(cs);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); selectCard(i); });
      handEl.appendChild(b);
    });
    lastHudKey = '';
    nextEl.innerHTML = '';
    if (queue && queue[0]) { nextEl.appendChild(icon(queue[0], 28)); const s = document.createElement('span'); s.textContent = CARDS[queue[0]].cost; nextEl.appendChild(s); }
  }
  function selectCard(i) {
    if (state !== 'play') return;
    selected = selected === i ? -1 : i;
    renderHand();
  }

  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('show'), 1100);
  }

  // ---- 入力 ----
  startBtn.addEventListener('click', start);
  window.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && state !== 'play') { e.preventDefault(); start(); return; }
    if (state === 'play' && e.key >= '1' && e.key <= '4') selectCard(+e.key - 1);
    if (state === 'play' && e.key === 'Escape') { selected = -1; renderHand(); }
  });

  // ---- 描画 ----
  function drawFigure(g, key, x, y, r, team, swing) {
    const body = team === 1 ? '#e05a5a' : '#4a8fe8', dark = team === 1 ? '#8e2a2a' : '#1f4f94';
    g.save(); g.translate(x, y);
    if (key === 'fireball') {
      const gr = g.createRadialGradient(0, 0, 1, 0, 0, r * 1.2);
      gr.addColorStop(0, '#fff6b0'); gr.addColorStop(0.5, '#ff9a2e'); gr.addColorStop(1, '#d1301e');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 1.1, 0, Math.PI * 2); g.fill();
      g.restore(); return;
    }
    // 体
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, r * 0.85, r * 0.9, r * 0.35, 0, 0, Math.PI * 2); g.fill();
    const skin = key === 'goblins' ? '#7fcf5a' : key === 'giant' ? '#a89a86' : '#f3c9a0';
    g.fillStyle = body; g.strokeStyle = dark; g.lineWidth = Math.max(1, r * 0.15);
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = skin; g.beginPath(); g.arc(0, -r * 0.15, r * 0.55, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#222'; g.fillRect(-r * 0.25, -r * 0.25, r * 0.12, r * 0.15); g.fillRect(r * 0.13, -r * 0.25, r * 0.12, r * 0.15);
    if (key === 'knight') { // かぶと＋剣
      g.fillStyle = '#c9d2de'; g.beginPath(); g.arc(0, -r * 0.35, r * 0.6, Math.PI, 0); g.fill();
      g.save(); g.rotate(swing ? -0.9 : 0.3); g.fillStyle = '#e6eef8'; g.fillRect(r * 0.8, -r * 1.1, r * 0.2, r * 1.1); g.fillStyle = '#8a6a2a'; g.fillRect(r * 0.65, -r * 0.05, r * 0.5, r * 0.15); g.restore();
    } else if (key === 'archers') { // 弓
      g.strokeStyle = '#8a5a2a'; g.lineWidth = Math.max(1, r * 0.18);
      g.beginPath(); g.arc(r * 0.9, 0, r * 0.7, -Math.PI / 2, Math.PI / 2); g.stroke();
      g.fillStyle = team === 1 ? '#ff9ad0' : '#ffd36a'; g.beginPath(); g.arc(0, -r * 0.45, r * 0.5, Math.PI, 0); g.fill();
    } else if (key === 'giant') { // こぶし
      g.fillStyle = skin; g.beginPath(); g.arc(-r * 0.95, r * 0.2, r * 0.35, 0, Math.PI * 2); g.arc(r * 0.95, r * 0.2, r * 0.35, 0, Math.PI * 2); g.fill();
    } else if (key === 'goblins') { // とがった耳
      g.fillStyle = skin; g.beginPath(); g.moveTo(-r * 0.5, -r * 0.2); g.lineTo(-r * 1.0, -r * 0.6); g.lineTo(-r * 0.45, -r * 0.45); g.fill();
      g.beginPath(); g.moveTo(r * 0.5, -r * 0.2); g.lineTo(r * 1.0, -r * 0.6); g.lineTo(r * 0.45, -r * 0.45); g.fill();
    }
    g.restore();
  }

  function drawTower(t) {
    const dead = t.hp <= 0, king = t.kind === 'king';
    const col = t.team ? '#c94848' : '#3e7ad6', roof = t.team ? '#8a2626' : '#1f4a90';
    const w = t.r * 2, h = king ? 36 : 30;
    ctx.save(); ctx.translate(t.x, t.y);
    if (dead) {
      ctx.fillStyle = '#6b6156'; ctx.beginPath(); ctx.ellipse(0, 6, t.r, t.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a433b'; ctx.fillRect(-t.r * 0.6, -2, t.r * 0.5, 8); ctx.fillRect(t.r * 0.1, 0, t.r * 0.4, 6);
      ctx.restore(); return;
    }
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, h * 0.45, t.r * 1.1, t.r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = t.flash > 0 ? '#fff' : '#d8d2c4'; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = '#b8b0a0'; for (let i = 0; i < 4; i++) ctx.fillRect(-w / 2 + i * w / 4 + 1, -h / 2 - 5, w / 8, 5);
    ctx.fillStyle = col; ctx.fillRect(-w / 2, -h / 2 + 6, w, 8);
    ctx.fillStyle = roof;
    if (king) { // 王冠
      ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.moveTo(-10, 2); ctx.lineTo(-10, -8); ctx.lineTo(-5, -3); ctx.lineTo(0, -10); ctx.lineTo(5, -3); ctx.lineTo(10, -8); ctx.lineTo(10, 2); ctx.closePath(); ctx.fill();
      if (!t.active) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-w / 2, -h / 2 - 5, w, h + 5); }
    } else {
      ctx.fillStyle = '#4b3a2a'; ctx.fillRect(-4, 2, 8, h / 2 - 2);
    }
    // HPバー
    const bw = w + 6, ratio = Math.max(0, t.hp / t.maxHp), by = t.team ? -h / 2 - 14 : h / 2 + 5;
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(-bw / 2, by, bw, 6);
    ctx.fillStyle = t.team ? '#ff6b6b' : '#62b4ff'; ctx.fillRect(-bw / 2 + 1, by + 1, (bw - 2) * ratio, 4);
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    // 地面
    ctx.fillStyle = '#5fae4e'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#58a448';
    for (let y = 0; y < H; y += 20) for (let x = (y / 20 % 2) * 20; x < W; x += 40) ctx.fillRect(x, y, 20, 20);
    // 自陣ハイライト
    if (state === 'play' && selected >= 0 && !CARDS[hand[selected]].spell) {
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(0, RIVER + 16, W, H - RIVER - 16);
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.setLineDash([6, 6]); ctx.strokeRect(2, RIVER + 16, W - 4, H - RIVER - 18); ctx.setLineDash([]);
    }
    // 道
    ctx.fillStyle = '#c8b58a';
    for (const bx of BRIDGES) { ctx.fillRect(bx - 9, 105, 18, 350); }
    ctx.fillRect(80, 40, 200, 14); ctx.fillRect(80, 508, 200, 14);
    // 川と橋
    ctx.fillStyle = '#3f8fd6'; ctx.fillRect(0, RIVER - 14, W, 28);
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    const ph = (performance.now() / 600) % 1;
    for (let x = -40; x < W; x += 40) ctx.fillRect(x + ph * 40, RIVER - 4, 16, 2);
    for (const bx of BRIDGES) {
      ctx.fillStyle = '#8a5f34'; ctx.fillRect(bx - 16, RIVER - 18, 32, 36);
      ctx.fillStyle = '#a8763f'; for (let i = 0; i < 6; i++) ctx.fillRect(bx - 16, RIVER - 18 + i * 6, 32, 4);
    }
    // 塔
    for (const t of towers) drawTower(t);
  }

  // ---- ループ ----
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state === 'play') update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  newMatch();
  resize();
  requestAnimationFrame(loop);
})();

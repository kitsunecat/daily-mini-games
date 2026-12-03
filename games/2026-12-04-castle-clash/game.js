(() => {
  'use strict';
  // ---- 定数 ----
  const W = 360, H = 560, RIVER = 280, BRIDGES = [80, 280];
  const MATCH_TIME = 90, DOUBLE_AT = 30, MAX_ELIXIR = 10, ELIXIR_SEC = 2.6;
  const BEST_KEY = 'castle-clash-best';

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

  let best = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { best = 0; }
  elBest.textContent = best;

  // ---- 状態 ----
  let state = 'title'; // title | play | between | over
  let units, towers, shots, effects, timeLeft, elixir, aiElixir, aiTimer, hand, queue, selected;
  let crowns = [0, 0], round = 1, totalCrowns = 0, scale = 1, dpr = 1;

  // ---- 効果音（Web Audio）----
  let actx = null;
  function beep(freq, dur, type = 'square', vol = 0.06) {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + dur);
    } catch (e) { /* 音が出なくても続行 */ }
  }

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
    timeLeft = MATCH_TIME; elixir = 5; aiElixir = 5; aiTimer = 1.5; crowns = [0, 0];
    queue = shuffle(DECK.slice()); hand = queue.splice(0, 4); selected = -1;
    renderHand(); updateHud();
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function spawn(team, key, x, y) {
    const c = CARDS[key];
    if (c.spell) { fireball(team, x, y); return; }
    const offs = c.count === 1 ? [[0, 0]] : c.count === 2 ? [[-10, 0], [10, 0]] : [[-12, 4], [12, 4], [0, -10]];
    const lv = team === 1 ? 1 + (round - 1) * 0.08 : 1;
    for (const [ox, oy] of offs) {
      units.push({ team, key, x: clamp(x + ox, 10, W - 10), y: y + (team ? -oy : oy), r: c.r, hp: c.hp * lv, maxHp: c.hp * lv,
        dmg: c.dmg * lv, rate: c.rate, range: c.range, speed: c.speed, sight: c.sight, ranged: !!c.ranged,
        towersOnly: !!c.towersOnly, cd: 0.4, target: null, deploy: 0.6, flash: 0, step: Math.random() * 6 });
    }
    effects.push({ type: 'ring', x, y, t: 0, life: 0.4, color: team ? '#ff8a8a' : '#7ec0ff' });
    beep(team ? 300 : 520, 0.08, 'triangle');
  }
  function fireball(team, x, y) {
    const c = CARDS.fireball;
    effects.push({ type: 'boom', x, y, t: 0, life: 0.5, r: c.radius });
    for (const u of units) if (u.team !== team && dist(u, { x, y }) < c.radius + u.r) hit(u, c.dmg, team);
    for (const t of towers) if (t.team !== team && t.hp > 0 && dist(t, { x, y }) < c.radius + t.r) hit(t, c.towerDmg, team);
    beep(110, 0.35, 'sawtooth', 0.09);
  }

  // ---- ユーティリティ ----
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function alive(e) { return e && e.hp > 0; }

  function hit(e, dmg, byTeam) {
    if (e.hp <= 0) return;
    e.hp -= dmg; e.flash = 0.12;
    if (e.tower && e.kind === 'king') e.active = true;
    if (e.hp <= 0 && e.tower) towerDown(e, byTeam);
  }
  function towerDown(t, byTeam) {
    t.hp = 0;
    effects.push({ type: 'boom', x: t.x, y: t.y, t: 0, life: 0.7, r: 40 });
    beep(80, 0.5, 'sawtooth', 0.1);
    if (t.kind === 'king') {
      crowns[byTeam] = 3;
      for (const o of towers) if (o.team === t.team) o.hp = 0;
      updateHud(); endMatch();
      return;
    }
    crowns[byTeam]++;
    for (const o of towers) if (o.team === t.team && o.kind === 'king') o.active = true;
    toast(byTeam === 0 ? '塔をこわした！' : '塔がこわされた…');
    updateHud();
  }

  // ---- 更新 ----
  function findTarget(u) {
    let bestE = null, bd = Infinity;
    if (!u.towersOnly) {
      for (const o of units) {
        if (o.team === u.team || o.hp <= 0) continue;
        const d = dist(u, o);
        if (d < u.sight + o.r && d < bd) { bd = d; bestE = o; }
      }
      if (bestE) return bestE;
    }
    for (const t of towers) {
      if (t.team === u.team || t.hp <= 0) continue;
      // 王の塔は同じ側のプリンセス塔が残っている間は後回し
      let d = dist(u, t);
      if (t.kind === 'king' && towers.some(p => p.team === t.team && p.kind !== 'king' && p.hp > 0 && Math.abs(p.x - u.x) < 110)) d += 1000;
      if (d < bd) { bd = d; bestE = t; }
    }
    return bestE;
  }

  function moveToward(u, tx, ty, dt) {
    const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy) || 1;
    const s = Math.min(u.speed * dt, d);
    u.x += dx / d * s; u.y += dy / d * s; u.step += dt * 10;
  }

  function updateUnit(u, dt) {
    if (u.deploy > 0) { u.deploy -= dt; return; }
    u.cd -= dt;
    if (!alive(u.target) || (!u.target.tower && dist(u, u.target) > u.sight + 40) || (u.target.tower && !u.towersOnly && Math.random() < 0.05)) u.target = findTarget(u);
    const t = u.target;
    if (!t) return;
    const d = dist(u, t);
    if (d <= u.range + u.r + t.r) {
      if (u.cd <= 0) {
        u.cd = u.rate;
        if (u.ranged) shots.push({ x: u.x, y: u.y, target: t, dmg: u.dmg, team: u.team, speed: 260, color: u.team ? '#ffb0b0' : '#bfe0ff' });
        else { hit(t, u.dmg, u.team); u.swing = 0.15; beep(u.team ? 180 : 240, 0.03, 'square', 0.025); }
      }
      return;
    }
    // 川をまたぐときは橋を通る
    const needCross = (u.y - RIVER) * (t.y - RIVER) < 0;
    const bridge = Math.abs(u.x - BRIDGES[0]) < Math.abs(u.x - BRIDGES[1]) ? BRIDGES[0] : BRIDGES[1];
    if (Math.abs(u.y - RIVER) < 18 && Math.abs(u.x - bridge) < 16) {
      moveToward(u, bridge, u.y + (t.y > u.y ? 40 : -40), dt);
    } else if (needCross) {
      moveToward(u, bridge, RIVER, dt);
    } else {
      moveToward(u, t.x, t.y, dt);
    }
  }

  function updateTower(t, dt) {
    if (t.hp <= 0 || !t.active) return;
    t.cd -= dt;
    if (!alive(t.target) || dist(t, t.target) > t.range + t.target.r) {
      t.target = null; let bd = Infinity;
      for (const u of units) {
        if (u.team === t.team || u.hp <= 0 || u.deploy > 0) continue;
        const d = dist(t, u);
        if (d <= t.range + u.r && d < bd) { bd = d; t.target = u; }
      }
    }
    if (t.target && t.cd <= 0) {
      t.cd = t.rate;
      shots.push({ x: t.x, y: t.y - 10, target: t.target, dmg: t.dmg, team: t.team, speed: 300, color: t.team ? '#ffd0a0' : '#ffe9a0' });
    }
  }

  function separate() {
    for (let i = 0; i < units.length; i++) {
      const a = units[i];
      for (let j = i + 1; j < units.length; j++) {
        const b = units[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, m = a.r + b.r - 2;
        if (d < m) { const p = (m - d) / 2, nx = dx / d, ny = dy / d; a.x -= nx * p; a.y -= ny * p; b.x += nx * p; b.y += ny * p; }
      }
      for (const t of towers) {
        if (t.hp <= 0) continue;
        const dx = a.x - t.x, dy = a.y - t.y, d = Math.hypot(dx, dy) || 0.01, m = a.r + t.r;
        if (d < m) { a.x = t.x + dx / d * m; a.y = t.y + dy / d * m; }
      }
      a.x = clamp(a.x, 8, W - 8); a.y = clamp(a.y, 8, H - 8);
    }
  }

  function aiThink() {
    const rate = Math.min(1.7, 0.7 + (round - 1) * 0.2);
    aiTimer = 0.8 / rate;
    const affordable = DECK.filter(k => CARDS[k].cost <= aiElixir);
    if (!affordable.length) return;
    // ファイアボール：かたまりを狙う
    if (aiElixir >= 4) {
      for (const u of units) {
        if (u.team !== 0) continue;
        const near = units.filter(o => o.team === 0 && dist(o, u) < 45);
        if (near.length >= 3 || near.reduce((s, o) => s + o.hp, 0) > 900 && near.length >= 2) {
          aiElixir -= 4; spawn(1, 'fireball', u.x, u.y); return;
        }
      }
    }
    // 守り：自陣に入ってきた敵
    const threat = units.filter(u => u.team === 0 && u.y < RIVER + 30 && (round > 1 || u.y < RIVER - 40)).sort((a, b) => a.y - b.y)[0];
    if (threat) {
      const opts = ['knight', 'archers', 'goblins'].filter(k => CARDS[k].cost <= aiElixir);
      if (opts.length) {
        const k = threat.towersOnly && opts.includes('goblins') && Math.random() < 0.6 ? 'goblins' : opts[Math.random() * opts.length | 0];
        aiElixir -= CARDS[k].cost;
        spawn(1, k, clamp(threat.x + (Math.random() * 40 - 20), 20, W - 20), clamp(threat.y - 70, 40, RIVER - 20));
        return;
      }
    }
    // 攻め
    const want = 7 + Math.random() * 3 - Math.min(3, (round - 1) * 0.7);
    if (aiElixir >= want) {
      const atk = DECK.filter(k => !CARDS[k].spell && CARDS[k].cost <= aiElixir);
      const k = atk[Math.random() * atk.length | 0];
      if (!k) return;
      const weak = towers.filter(t => t.team === 0 && t.kind !== 'king' && t.hp > 0).sort((a, b) => a.hp - b.hp)[0];
      const lane = weak && Math.random() < 0.6 ? weak.x : BRIDGES[Math.random() * 2 | 0];
      aiElixir -= CARDS[k].cost;
      spawn(1, k, lane + (Math.random() * 30 - 15), k === 'giant' ? 150 : 200 + Math.random() * 50);
    }
  }

  function update(dt) {
    timeLeft -= dt;
    const dbl = timeLeft <= DOUBLE_AT ? 2 : 1;
    elixir = Math.min(MAX_ELIXIR, elixir + dt / ELIXIR_SEC * dbl);
    aiElixir = Math.min(MAX_ELIXIR, aiElixir + dt / ELIXIR_SEC * dbl * Math.min(1.4, 0.78 + (round - 1) * 0.12));
    aiTimer -= dt; if (aiTimer <= 0) aiThink();

    for (const u of units) updateUnit(u, dt);
    for (const t of towers) updateTower(t, dt);
    for (const s of shots) {
      if (!alive(s.target)) { s.done = true; continue; }
      const dx = s.target.x - s.x, dy = s.target.y - s.y, d = Math.hypot(dx, dy);
      const st = s.speed * dt;
      if (d <= st + 2) { s.done = true; hit(s.target, s.dmg, s.team); } else { s.x += dx / d * st; s.y += dy / d * st; }
    }
    if (state !== 'play') return;
    shots = shots.filter(s => !s.done);
    for (const u of units) { if (u.hp <= 0) effects.push({ type: 'puff', x: u.x, y: u.y, t: 0, life: 0.35 }); u.flash = Math.max(0, u.flash - dt); u.swing = Math.max(0, (u.swing || 0) - dt); }
    for (const t of towers) t.flash = Math.max(0, t.flash - dt);
    units = units.filter(u => u.hp > 0);
    separate();
    if (timeLeft <= 0) { timeLeft = 0; endMatch(); }
    updateHud();
  }

  function towerRatio(team) { return towers.filter(t => t.team === team).reduce((s, t) => s + Math.max(0, t.hp) / t.maxHp, 0); }

  function endMatch() {
    if (state !== 'play') return;
    let win;
    if (crowns[0] !== crowns[1]) win = crowns[0] > crowns[1];
    else win = towerRatio(0) > towerRatio(1);
    totalCrowns += crowns[0];
    elScore.textContent = totalCrowns;
    selected = -1; renderHand();
    if (win) {
      state = 'between';
      beep(660, 0.15, 'triangle', 0.08); setTimeout(() => beep(880, 0.25, 'triangle', 0.08), 150);
      showOverlay('勝利！', `👑 ${crowns[0]} − ${crowns[1]}${crowns[0] === crowns[1] ? '（塔の残り体力で判定勝ち）' : ''}<br>ここまでの王冠：<b class="hl">${totalCrowns}</b><br>次の相手はもっと強いぞ。`, `第${round + 1}戦へ`);
    } else {
      state = 'over';
      if (totalCrowns > best) { best = totalCrowns; try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* 保存できなくても続行 */ } }
      elBest.textContent = best;
      beep(220, 0.3, 'sawtooth', 0.07); setTimeout(() => beep(150, 0.4, 'sawtooth', 0.07), 200);
      showOverlay('ゲームオーバー', `第${round}戦で敗北（👑 ${crowns[0]} − ${crowns[1]}）<br>${round - 1}勝・獲得した王冠 <b class="hl">${totalCrowns}</b><br>ベスト：${best}`, 'もう一度');
    }
  }

  function showOverlay(title, text, btn) {
    ovTitle.textContent = title; ovText.innerHTML = text; startBtn.textContent = btn;
    overlay.classList.remove('hide');
  }

  function start() {
    if (state === 'play') return;
    if (state === 'between') round++;
    else { round = 1; totalCrowns = 0; elScore.textContent = 0; }
    newMatch();
    state = 'play';
    overlay.classList.add('hide');
    toast(`第${round}戦 バトル開始！`);
    beep(520, 0.1, 'triangle', 0.07);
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
  let hover = null;
  function toWorld(e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }
  function canPlace(key, p) {
    if (CARDS[key].spell) return true;
    return p.y > RIVER + 16 && p.y < H - 6 && p.x > 6 && p.x < W - 6;
  }
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state !== 'play') return;
    const p = toWorld(e);
    if (selected < 0) { toast('先にカードを選んでね'); return; }
    const key = hand[selected];
    if (!canPlace(key, p)) { toast('川の下に置いてね'); return; }
    if (CARDS[key].cost > elixir) { toast('エリクサー不足'); return; }
    elixir -= CARDS[key].cost;
    spawn(0, key, p.x, p.y);
    queue.push(key); hand[selected] = queue.shift(); selected = -1;
    renderHand(); updateHud();
  });
  cv.addEventListener('pointermove', (e) => { hover = toWorld(e); });
  cv.addEventListener('pointerleave', () => { hover = null; });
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
    // 塔（奥から）
    const ents = [...towers.map(t => ({ e: t, y: t.y, tw: true })), ...units.map(u => ({ e: u, y: u.y }))].sort((a, b) => a.y - b.y);
    for (const o of ents) {
      if (o.tw) { drawTower(o.e); continue; }
      const u = o.e, bob = Math.sin(u.step) * 1.2;
      ctx.globalAlpha = u.deploy > 0 ? 0.5 : 1;
      drawFigure(ctx, u.key, u.x, u.y + bob, u.r, u.team, u.swing);
      if (u.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(u.x, u.y + bob, u.r, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
      if (u.hp < u.maxHp) {
        const bw = u.r * 2 + 4;
        ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(u.x - bw / 2, u.y - u.r - 7, bw, 4);
        ctx.fillStyle = u.team ? '#ff6b6b' : '#62b4ff'; ctx.fillRect(u.x - bw / 2, u.y - u.r - 7, bw * Math.max(0, u.hp / u.maxHp), 4);
      }
    }
    // 弾
    for (const s of shots) { ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.x, s.y, 2.6, 0, Math.PI * 2); ctx.fill(); }
    // エフェクト
    for (const f of effects) {
      const k = f.t / f.life;
      if (f.type === 'ring') { ctx.strokeStyle = f.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.x, f.y, 10 + k * 22, 0, Math.PI * 2); ctx.stroke(); }
      else if (f.type === 'boom') { ctx.globalAlpha = 1 - k; const g = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, f.r); g.addColorStop(0, '#fff3a0'); g.addColorStop(0.5, '#ff9a2e'); g.addColorStop(1, 'rgba(210,50,30,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.6 + k * 0.5), 0, Math.PI * 2); ctx.fill(); }
      else if (f.type === 'puff') { ctx.globalAlpha = 1 - k; ctx.fillStyle = '#eee'; for (let i = 0; i < 5; i++) { const a = i * 1.26; ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * k * 14, f.y + Math.sin(a) * k * 14, 4 * (1 - k) + 1, 0, Math.PI * 2); ctx.fill(); } }
      ctx.globalAlpha = 1;
    }
    // 配置プレビュー
    if (state === 'play' && selected >= 0 && hover) {
      const key = hand[selected], ok = canPlace(key, hover);
      ctx.globalAlpha = 0.55;
      if (CARDS[key].spell) { ctx.strokeStyle = '#ffb040'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hover.x, hover.y, CARDS[key].radius, 0, Math.PI * 2); ctx.stroke(); }
      else if (ok) drawFigure(ctx, key, hover.x, hover.y, CARDS[key].r, 0, 0);
      ctx.globalAlpha = 1;
    }
  }

  // ---- ループ ----
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state === 'play') update(dt);
    if (effects) { for (const f of effects) f.t += dt; effects = effects.filter(f => f.t < f.life); }
    draw();
    requestAnimationFrame(loop);
  }

  newMatch();
  resize();
  requestAnimationFrame(loop);
})();

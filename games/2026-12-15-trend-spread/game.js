(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const canvas = $('map');
  const ctx = canvas.getContext('2d');
  const BEST_KEY = 'trend-spread-best';
  const DAY_MS = 380;

  // ---- 世界のデータ（架空の地域） ----
  // clim: 0=寒い 1=温暖 2=暑い / city: 都市か
  const REGIONS = [
    { name: '北の氷原', x: .22, y: .13, pop: 40, clim: 0, city: false, nb: [1, 2] },
    { name: '霧の港町', x: .66, y: .13, pop: 110, clim: 0, city: true, port: true, air: true, nb: [0, 3] },
    { name: '高原の村', x: .17, y: .39, pop: 60, clim: 0, city: false, nb: [0, 5] },
    { name: '森の国', x: .52, y: .35, pop: 80, clim: 1, city: false, nb: [1, 4, 5] },
    { name: '大都市圏', x: .83, y: .40, pop: 200, clim: 1, city: true, air: true, nb: [3, 6] },
    { name: '平原連邦', x: .33, y: .60, pop: 130, clim: 1, city: false, air: true, nb: [2, 3, 7] },
    { name: '湾岸シティ', x: .72, y: .63, pop: 90, clim: 1, city: true, port: true, nb: [4, 8] },
    { name: '砂の王国', x: .20, y: .84, pop: 90, clim: 2, city: false, nb: [5, 8] },
    { name: '熱帯都市', x: .54, y: .86, pop: 140, clim: 2, city: true, port: true, air: true, nb: [6, 7] },
    { name: '南の島々', x: .87, y: .87, pop: 60, clim: 2, city: false, port: true, nb: [] },
  ];
  const TOTAL = REGIONS.reduce((s, r) => s + r.pop, 0);

  const UPGRADES = [
    { id: 'sns', tab: 0, name: 'SNS映え', desc: '都市で広まりやすい', cost: [3, 5, 8] },
    { id: 'word', tab: 0, name: '口コミ', desc: '地方・陸続きに広まる', cost: [3, 5, 8] },
    { id: 'video', tab: 0, name: '動画配信', desc: '空港から遠くへ飛ぶ', cost: [4, 7, 10] },
    { id: 'goods', tab: 0, name: '海外グッズ', desc: '港から海をこえる', cost: [4, 7, 10] },
    { id: 'winter', tab: 1, name: '冬バージョン', desc: '寒い地域で広まる', cost: [3, 6, 9] },
    { id: 'summer', tab: 1, name: '夏バージョン', desc: '暑い地域で広まる', cost: [3, 6, 9] },
    { id: 'update', tab: 1, name: '新作アプデ', desc: '飽きられる速さダウン', cost: [5, 9, 13] },
    { id: 'classic', tab: 1, name: '定番化', desc: '飽きゲージを12%戻す', cost: [7, 11, 15] },
    { id: 'dance', tab: 2, name: 'ダンス動画', desc: '広まる力↑ ♥+1 注目↑', cost: [4, 7, 10] },
    { id: 'celeb', tab: 2, name: '有名人が紹介', desc: '広まる力↑↑ 注目↑', cost: [6, 10, 14] },
    { id: 'collab', tab: 2, name: '限定コラボ', desc: '♥がよく出る 注目↑', cost: [6, 10, 14] },
  ];

  let S = null; // 状態
  let tab = 0;
  let best = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { best = 0; }
  $('best').textContent = best;

  function newState() {
    const lv = {};
    UPGRADES.forEach((u) => { lv[u.id] = 0; });
    return {
      phase: 'pick', // pick / run / over
      day: 0, acc: 0, speed: 1, paused: false,
      fans: REGIONS.map(() => 0), reached: REGIONS.map(() => false), half: REGIONS.map(() => false),
      points: 2, lv, bore: 0, boreOn: false, peak: 0,
      bubbles: [], movers: [], floats: [], won: false,
    };
  }

  const hype = () => S.lv.dance + S.lv.celeb + S.lv.collab;
  const totalFans = () => S.fans.reduce((a, b) => a + b, 0);

  function rate(r) {
    const L = S.lv;
    let k = 0.07;
    if (r.city) k += 0.045 * L.sns; else k += 0.045 * L.word;
    if (r.clim === 0) k += -0.04 + 0.04 * L.winter;
    if (r.clim === 2) k += -0.04 + 0.04 * L.summer;
    k += 0.02 * L.dance + 0.035 * L.celeb + 0.01 * L.collab;
    return Math.max(0.012, k);
  }

  function seed(i, from, kind) {
    if (S.fans[i] > 0) return;
    S.fans[i] = 0.3;
    if (from != null) S.movers.push({ a: from, b: i, t: 0, kind });
    if (!S.reached[i]) {
      S.reached[i] = true;
      if (from != null) addBubble(i, 3, true);
    }
  }

  function stepDay() {
    S.day++;
    const L = S.lv;
    const shares = REGIONS.map((r, i) => S.fans[i] / r.pop);
    // 地域内の増加
    REGIONS.forEach((r, i) => {
      const f = S.fans[i];
      if (f <= 0) return;
      const g = f * rate(r) * (1 - f / r.pop) + 0.05;
      S.fans[i] = Math.min(r.pop, f + g);
      if (!S.half[i] && S.fans[i] >= r.pop * 0.5) { S.half[i] = true; addBubble(i, 2, false); }
    });
    // 地域間の広がり
    REGIONS.forEach((r, i) => {
      const sh = shares[i];
      if (sh <= 0.02) return;
      r.nb.forEach((j) => {
        if (S.fans[j] > 0) return;
        if (Math.random() < sh * (0.06 + 0.05 * L.word)) seed(j, i, 'land');
      });
      if (r.air) REGIONS.forEach((q, j) => {
        if (j === i || !q.air || S.fans[j] > 0) return;
        if (Math.random() < sh * (0.003 + 0.03 * L.video)) seed(j, i, 'air');
      });
      if (r.port) REGIONS.forEach((q, j) => {
        if (j === i || !q.port || S.fans[j] > 0) return;
        if (Math.random() < sh * (0.002 + 0.03 * L.goods)) seed(j, i, 'sea');
      });
    });
    // ♥ 出現
    const inf = REGIONS.map((_, i) => i).filter((i) => S.fans[i] > 0);
    if (inf.length && S.bubbles.length < 5 && Math.random() < 0.2 + 0.07 * L.collab + 0.02 * inf.length) {
      addBubble(inf[Math.floor(Math.random() * inf.length)], 1 + L.dance + (Math.random() < 0.3 ? 1 : 0), false);
    }
    // 飽き
    const tf = totalFans();
    S.peak = Math.max(S.peak, tf);
    if (!S.boreOn && (tf / TOTAL > 0.06 || hype() >= 3 || S.day > 40)) {
      S.boreOn = true; hint('世間が少し飽きはじめた…！');
    }
    if (S.boreOn) {
      const v = (0.5 + 0.12 * hype() + 0.8 * tf / TOTAL) * (1 - 0.2 * L.update);
      S.bore = Math.min(100, S.bore + v);
    }
    S.bubbles.forEach((b) => { b.life--; });
    S.bubbles = S.bubbles.filter((b) => b.life > 0);
    if (tf >= TOTAL * 0.995) { S.fans = REGIONS.map((r) => r.pop); S.peak = TOTAL; endGame(true); }
    else if (S.bore >= 100) endGame(false);
  }

  function addBubble(i, v, special) {
    const r = REGIONS[i];
    const ang = Math.random() * Math.PI * 2;
    const d = Math.random() * 0.05;
    S.bubbles.push({ x: r.x + Math.cos(ang) * d, y: r.y + Math.sin(ang) * d - 0.05, v, special, life: special ? 12 : 9, born: performance.now() });
  }

  // ---- 描画 ----
  let W = 0, H = 0, dpr = 1;
  function resize() {
    const rc = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = rc.width; H = rc.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const px = (x) => 14 + x * (W - 28);
  const py = (y) => 40 + y * (H - 64);
  const radius = (r) => Math.sqrt(r.pop) * Math.min(W, H) * 0.0105 + 10;

  // 地域の形（いくつかの円を重ねる・固定）
  const BLOBS = REGIONS.map((r, i) => {
    const arr = [];
    let s = (i + 1) * 9301;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    for (let k = 0; k < 5; k++) arr.push({ dx: (rnd() - .5) * 1.1, dy: (rnd() - .5) * .8, rr: .55 + rnd() * .35 });
    return arr;
  });
  const LAND = ['#cfe3f0', '#a7cf8a', '#e6c98a'];

  function routes() {
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 6]);
    for (let i = 0; i < REGIONS.length; i++) for (let j = i + 1; j < REGIONS.length; j++) {
      const a = REGIONS[i], b = REGIONS[j];
      if (a.port && b.port) {
        ctx.strokeStyle = 'rgba(160,220,255,.35)';
        ctx.beginPath(); ctx.moveTo(px(a.x), py(a.y)); ctx.lineTo(px(b.x), py(b.y)); ctx.stroke();
      }
      if (a.air && b.air) {
        ctx.strokeStyle = 'rgba(255,255,255,.22)';
        const mx = (px(a.x) + px(b.x)) / 2, my = (py(a.y) + py(b.y)) / 2 - 30;
        ctx.beginPath(); ctx.moveTo(px(a.x), py(a.y)); ctx.quadraticCurveTo(mx, my, px(b.x), py(b.y)); ctx.stroke();
      }
    }
    ctx.setLineDash([]);
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1f5c8c'); g.addColorStop(1, '#174872');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 陸のつながり
    ctx.strokeStyle = 'rgba(210,190,140,.55)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    REGIONS.forEach((r, i) => r.nb.forEach((j) => {
      if (j < i) return;
      ctx.beginPath(); ctx.moveTo(px(r.x), py(r.y)); ctx.lineTo(px(REGIONS[j].x), py(REGIONS[j].y)); ctx.stroke();
    }));
    routes();
    // 地域
    REGIONS.forEach((r, i) => {
      const R = radius(r), cx = px(r.x), cy = py(r.y);
      const sh = S ? S.fans[i] / r.pop : 0;
      ctx.save();
      ctx.beginPath();
      BLOBS[i].forEach((b) => { ctx.moveTo(cx + b.dx * R + b.rr * R, cy + b.dy * R); ctx.arc(cx + b.dx * R, cy + b.dy * R, b.rr * R, 0, Math.PI * 2); });
      ctx.fillStyle = LAND[r.clim]; ctx.fill();
      ctx.clip();
      if (sh > 0) {
        // ファンの割合だけ下からピンクで満たす
        const top = cy + R * 1.1 - sh * R * 2.3;
        ctx.fillStyle = 'rgba(255,79,147,.78)';
        ctx.fillRect(cx - R * 2, top, R * 4, R * 3);
      }
      ctx.restore();
      if (S && S.phase === 'pick') {
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 + 0.4 * Math.sin(now / 200)) + ')';
        ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R * 1.15, 0, Math.PI * 2); ctx.stroke();
      }
      // アイコン
      ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      const icons = (r.air ? '✈' : '') + (r.port ? '⚓' : '');
      if (icons) { ctx.fillStyle = 'rgba(20,40,60,.8)'; ctx.fillText(icons, cx, cy - R * 0.55); }
      ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.font = 'bold 11px sans-serif';
      ctx.strokeText(r.name, cx, cy + 2);
      ctx.fillStyle = '#10233b';
      ctx.fillText(r.name, cx, cy + 2);
      ctx.font = 'bold 12px sans-serif';
      ctx.strokeText(Math.floor(sh * 100) + '%', cx, cy + 16);
      ctx.fillStyle = sh > 0 ? '#c2185b' : '#3b5068';
      ctx.fillText(Math.floor(sh * 100) + '%', cx, cy + 16);
    });
    if (!S) return;
    // 移動アニメ
    S.movers.forEach((m) => {
      const a = REGIONS[m.a], b = REGIONS[m.b];
      const t = m.t, x = px(a.x) + (px(b.x) - px(a.x)) * t;
      let y = py(a.y) + (py(b.y) - py(a.y)) * t;
      if (m.kind === 'air') y -= Math.sin(t * Math.PI) * 30;
      ctx.fillStyle = m.kind === 'air' ? '#fff' : m.kind === 'sea' ? '#bfe9ff' : '#ff4f93';
      ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ff4f93'; ctx.lineWidth = 2; ctx.stroke();
    });
    // ♥
    S.bubbles.forEach((b) => {
      const x = px(b.x), y = py(b.y);
      const age = (now - b.born) / 1000;
      const s = Math.max(0.05, Math.min(1, age * 4)) * (1 + 0.08 * Math.sin(now / 150));
      const blink = b.life <= 2 ? (Math.sin(now / 60) > 0 ? 1 : 0.4) : 1;
      ctx.globalAlpha = blink;
      ctx.fillStyle = b.special ? '#ffb020' : '#ff4f93';
      ctx.beginPath(); ctx.arc(x, y, 17 * s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold ' + Math.round(15 * s) + 'px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('♥' + b.v, x, y + 5 * s);
      ctx.globalAlpha = 1;
    });
    S.floats.forEach((f) => {
      ctx.globalAlpha = Math.max(0, 1 - f.t);
      ctx.fillStyle = '#ffe08a'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y - f.t * 30);
      ctx.globalAlpha = 1;
    });
  }

  // ---- UI ----
  let hintTimer = 0;
  function hint(t, ms) {
    const el = $('hint');
    el.textContent = t; el.style.opacity = 1;
    clearTimeout(hintTimer);
    if (ms !== 0) hintTimer = setTimeout(() => { el.style.opacity = 0; }, ms || 2200);
  }

  function renderUpgrades() {
    const box = $('upgrades');
    box.innerHTML = '';
    UPGRADES.filter((u) => u.tab === tab).forEach((u, k) => {
      const lv = S ? S.lv[u.id] : 0;
      const max = lv >= u.cost.length;
      const cost = max ? 0 : u.cost[lv];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'up' + (max ? ' max' : (!S || S.points < cost ? ' cant' : ''));
      b.innerHTML = '<span class="nm">' + (k + 1) + '. ' + u.name + '</span><span class="ds">' + u.desc + '</span>' +
        '<span class="lv">' + u.cost.map((_, i) => '<i class="' + (i < lv ? 'f' : '') + '"></i>').join('') + '</span>' +
        '<span class="cs">' + (max ? 'MAX' : '♥' + cost) + '</span>';
      b.addEventListener('click', () => buy(u.id, b));
      box.appendChild(b);
    });
  }

  function buy(id, el) {
    if (!S || S.phase !== 'run') { if (S && S.phase === 'pick') hint('まず地域をタップしてね'); return; }
    const u = UPGRADES.find((q) => q.id === id);
    const lv = S.lv[id];
    if (lv >= u.cost.length) return;
    const c = u.cost[lv];
    if (S.points < c) { hint('♥ が足りない（あと ' + (c - S.points) + '）'); return; }
    S.points -= c; S.lv[id]++;
    if (id === 'classic') S.bore = Math.max(0, S.bore - 12);
    hint(u.name + ' Lv' + S.lv[id] + '！', 1200);
    renderUpgrades(); updateHud();
    const nb = $('upgrades').children[UPGRADES.filter((q) => q.tab === tab).indexOf(u)];
    if (nb) nb.classList.add('buy');
  }

  let lastPts = -1;
  function updateHud() {
    if (!S) return;
    const tf = totalFans();
    $('day').textContent = S.day;
    $('score').textContent = Math.floor(tf);
    $('fanpct').textContent = Math.floor(tf / TOTAL * 100) + '%';
    $('fanbar').style.width = (tf / TOTAL * 100) + '%';
    $('borepct').textContent = Math.floor(S.bore) + '%';
    $('borebar').style.width = S.bore + '%';
    $('points').textContent = S.points;
    if (lastPts !== S.points) { lastPts = S.points; renderUpgrades(); }
  }

  function setTab(t) {
    tab = t;
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', +b.dataset.tab === t));
    renderUpgrades();
  }
  document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => setTab(+b.dataset.tab)));

  function tapAt(x, y) {
    if (!S) return;
    if (S.phase === 'pick') {
      let bestI = -1, bd = 1e9;
      REGIONS.forEach((r, i) => {
        const d = Math.hypot(px(r.x) - x, py(r.y) - y);
        if (d < radius(r) * 1.4 && d < bd) { bd = d; bestI = i; }
      });
      if (bestI >= 0) {
        S.phase = 'run'; S.reached[bestI] = true; S.fans[bestI] = 1;
        hint(REGIONS[bestI].name + 'でブーム誕生！ ♥をタップして集めよう', 3000);
        renderUpgrades();
      }
      return;
    }
    if (S.phase !== 'run') return;
    let hit = -1, bd = 1e9;
    S.bubbles.forEach((b, i) => {
      const d = Math.hypot(px(b.x) - x, py(b.y) - y);
      if (d < 30 && d < bd) { bd = d; hit = i; }
    });
    if (hit >= 0) {
      const b = S.bubbles.splice(hit, 1)[0];
      S.points += b.v;
      S.floats.push({ x: px(b.x), y: py(b.y), t: 0, text: '+♥' + b.v });
      beep(660 + b.v * 80);
      updateHud();
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const rc = canvas.getBoundingClientRect();
    tapAt(e.clientX - rc.left, e.clientY - rc.top);
  });

  function togglePause() {
    if (!S || S.phase !== 'run') return;
    S.paused = !S.paused;
    $('pause').textContent = S.paused ? '▶' : '❚❚';
    if (S.paused) hint('一時停止中', 0); else hint('再開！', 800);
  }
  function toggleFast() {
    if (!S) return;
    S.speed = S.speed === 1 ? 2 : S.speed === 2 ? 3 : 1;
    $('fast').textContent = '×' + S.speed;
  }
  $('pause').addEventListener('click', togglePause);
  $('fast').addEventListener('click', toggleFast);

  document.addEventListener('keydown', (e) => {
    if ($('overlay').classList.contains('hide') === false) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start(); }
      return;
    }
    if (e.key === ' ') { e.preventDefault(); togglePause(); }
    else if (e.key === 'f' || e.key === 'F') toggleFast();
    else if (e.key === 't' || e.key === 'T' || e.key === 'ArrowRight') setTab((tab + 1) % 3);
    else if (e.key === 'ArrowLeft') setTab((tab + 2) % 3);
    else if (/^[1-4]$/.test(e.key)) {
      const list = UPGRADES.filter((u) => u.tab === tab);
      const u = list[+e.key - 1];
      if (u) buy(u.id);
    }
  });

  // ---- 音 ----
  let ac = null;
  function beep(f) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.12, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.18);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.2);
    } catch (e) { /* 音なしで続行 */ }
  }

  // ---- 進行 ----
  function start() {
    S = newState();
    lastPts = -1;
    $('overlay').classList.add('hide');
    $('pause').textContent = '❚❚'; $('fast').textContent = '×1';
    setTab(0); updateHud();
    hint('ブームを起こす地域をタップ！', 0);
    beep(520);
  }

  function endGame(win) {
    S.phase = 'over';
    const score = Math.floor(S.peak) + (win ? 1000 + Math.max(0, 300 - S.day) * 5 : 0);
    let rec = false;
    if (score > best) {
      best = score; rec = true;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* 保存できなくても続行 */ }
      $('best').textContent = best;
    }
    setTimeout(() => {
      $('ov-title').textContent = win ? '世界中がブームに！' : 'ブームが去った…';
      $('ov-text').innerHTML = (win
        ? '<b class="hl">' + S.day + '日</b>で全世界をファンにした！<br>'
        : '飽きゲージが100%に。ファンは最大 <b class="hl">' + Math.floor(S.peak) + '万人</b>（' + Math.floor(S.peak / TOTAL * 100) + '%）でした。<br>') +
        'スコア <b class="hl" style="font-size:24px">' + score + '</b>' + (rec ? '<br><b class="heart">ハイスコア更新！</b>' : '') +
        '<br><small>スコア = 最大ファン数' + (win ? ' + 制覇ボーナス（早いほど大きい）' : '') + '</small>';
      $('start').textContent = 'もう一度あそぶ';
      $('overlay').classList.remove('hide');
    }, 700);
    beep(win ? 880 : 220);
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(100, now - last); last = now;
    if (S && S.phase === 'run' && !S.paused) {
      S.acc += dt * S.speed;
      while (S.acc >= DAY_MS && S.phase === 'run') { S.acc -= DAY_MS; stepDay(); }
      updateHud();
    }
    if (S) {
      S.movers.forEach((m) => { m.t += dt / 900; });
      S.movers = S.movers.filter((m) => m.t < 1);
      S.floats.forEach((f) => { f.t += dt / 700; });
      S.floats = S.floats.filter((f) => f.t < 1);
    }
    draw(now);
    requestAnimationFrame(loop);
  }

  $('start').addEventListener('click', start);
  window.addEventListener('resize', resize);
  resize();
  renderUpgrades();
  requestAnimationFrame(loop);
  // テスト用
  window.__trend = { get state() { return S; }, stepDay: () => stepDay(), tapAt, buy, REGIONS, px, py };
})();

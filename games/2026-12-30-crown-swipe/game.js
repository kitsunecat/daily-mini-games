(() => {
  'use strict';
  const BEST_KEY = 'crown-swipe-best';
  const NAMES = ['民', '兵', '金', '食'];
  const ENDINGS = [
    ['民の心がはなれ、だれも王さまの言うことを聞かなくなった…', '民がよろこびすぎて祭りが終わらず、王さまは玉座をゆずることに…'],
    ['兵がいなくなり、となりの国にあっさり攻めこまれた…', '強くなりすぎた将軍が、王さまを城から追い出した…'],
    ['金庫がからっぽ。お城まで借金のかたに取られてしまった…', '金貨の山をねらって、盗賊団が城をのっとった…'],
    ['食べ物がつきて、国じゅうがおなかペコペコ。王さまは逃げ出した…', '食べすぎた王さまは、もう玉座から立ち上がれない…']
  ];
  // role: 見た目の種類, L/R: [ラベル, [民,兵,金,食]]
  const CARDS = [
    { who: '大臣', role: 'minister', t: '王さま、税金を上げれば金庫がうるおいますぞ。', L: ['やめておく', [5, 0, -5, 0]], R: ['上げよう', [-15, 0, 20, 0]] },
    { who: '将軍', role: 'general', t: '兵が足りません！村から若者を集めてよろしいか？', L: ['ならぬ', [5, -10, 0, 0]], R: ['集めよ', [-10, 15, 0, -5]] },
    { who: '農民', role: 'farmer', t: '新しい畑を切りひらきたいんです。道具代を出してもらえませんか？', L: ['自分でやれ', [-10, 0, 0, 0]], R: ['出そう', [5, 0, -10, 15]] },
    { who: '商人', role: 'merchant', t: '遠い国の香辛料、まとめて買いませんか？きっと高く売れますよ。', L: ['いらない', [0, 0, 0, 0]], R: ['買う', [0, 0, -15, 5]] },
    { who: '料理長', role: 'chef', t: 'お城で大宴会をひらきましょう！みんな大よろこびです。', L: ['質素にいく', [-5, 0, 5, 5]], R: ['ひらこう', [15, 5, -10, -15]] },
    { who: '神官', role: 'priest', t: '神殿の屋根がもりまして…直していただけませんか。', L: ['あとで', [-5, 0, 0, 0]], R: ['直そう', [10, 0, -15, 0]] },
    { who: '隣国の使者', role: 'envoy', t: 'わが国と同盟を結びませんか？そのかわり金貨を少々…', L: ['断る', [0, -10, 0, 0]], R: ['結ぼう', [0, 10, -15, 0]] },
    { who: '密偵', role: 'spy', t: '盗賊のかくれ家を見つけました。兵を送りますか？', L: ['ほうっておく', [-10, 0, -5, 0]], R: ['送れ', [10, -10, 10, 0]] },
    { who: '姫', role: 'princess', t: 'お父さま、町に学校をつくってほしいの！', L: ['まだ早い', [-5, 0, 0, 0]], R: ['つくろう', [15, 0, -15, 0]] },
    { who: '魔法使い', role: 'wizard', t: '雨をふらせる魔法、ためしてみましょうか？ちょっと失敗するかもですが。', L: ['やめて', [0, 0, 0, 0]], R: ['たのむ', [0, 0, -5, 15]] },
    { who: '将軍', role: 'general', t: '新しい剣と盾を全軍にそろえたいのですが！', L: ['古いので十分', [0, -10, 5, 0]], R: ['そろえよ', [0, 15, -15, 0]] },
    { who: '農民', role: 'farmer', t: '今年は大豊作！倉に入りきりません。どうします？', L: ['売ってしまえ', [0, 0, 15, -10]], R: ['民にくばる', [15, 0, 0, -10]] },
    { who: '大臣', role: 'minister', t: '金貨を新しく作って配れば、みんなお金持ちですぞ！', L: ['あやしい', [0, 0, 0, 0]], R: ['作れ！', [10, 0, 15, -10]] },
    { who: '旅人', role: 'traveler', t: '旅の途中で珍しい種を手に入れました。お城の庭にいかが？', L: ['いらぬ', [0, 0, 0, 0]], R: ['もらおう', [0, 0, -5, 10]] },
    { who: '商人', role: 'merchant', t: '市場の場所代を安くしてくれたら、商人がたくさん集まりますよ！', L: ['そのまま', [0, 0, 5, 0]], R: ['安くする', [10, 0, -10, 5]] },
    { who: '子ども', role: 'kid', t: '王さまー！お城の兵隊さんと遊んでもいい？', L: ['だめだぞ', [-5, 5, 0, 0]], R: ['いいよ', [10, -5, 0, 0]] },
    { who: '神官', role: 'priest', t: 'お祈りの日をつくり、その日はみんな仕事をお休みにしましょう。', L: ['働かせる', [-10, 0, 10, 5]], R: ['休もう', [15, 0, -5, -5]] },
    { who: '密偵', role: 'spy', t: '大臣がこっそり金貨を持ち出しているようです…', L: ['信じない', [0, 0, -15, 0]], R: ['つかまえろ', [10, -5, 10, 0]] },
    { who: '将軍', role: 'general', t: 'となりの国の砦が手うすです。いまなら攻め取れます！', L: ['平和が一番', [5, -5, 0, 0]], R: ['攻めよ！', [-10, -15, 20, 10]] },
    { who: '料理長', role: 'chef', t: '兵隊さんの食事、もっと豪華にしたらやる気が出ますよ。', L: ['今のままで', [0, -5, 0, 5]], R: ['豪華に', [0, 15, 0, -15]] },
    { who: '隣国の使者', role: 'envoy', t: 'わが国はききんで困っています。食べ物を分けてください！', L: ['分けられぬ', [0, -5, 0, 0]], R: ['分けよう', [5, 5, 5, -20]] },
    { who: '魔法使い', role: 'wizard', t: '鉛を金に変える研究をしたい。研究費をくだされ。', L: ['あやしい', [0, 0, 0, 0]], R: ['まかせた', [0, 0, -15, 0], { chance: 0.4, win: [0, 0, 35, 0] }] },
    { who: '姫', role: 'princess', t: '騎士団に入りたいの！わたしも国を守りたい！', L: ['あぶない', [-5, 0, 0, 0]], R: ['がんばれ', [10, 10, -5, 0]] },
    { who: '農民', role: 'farmer', t: 'イナゴの大群がやってきた！畑が食べられちゃう！', L: ['祈るしかない', [-5, 0, 0, -20]], R: ['兵を出して', [5, -10, 0, -5]] },
    { who: '大臣', role: 'minister', t: '道を石だたみにすれば、商売がはかどりますぞ。', L: ['土の道で十分', [-5, 0, 0, 0]], R: ['しこう', [10, 0, -20, 5]] },
    { who: '旅人', role: 'traveler', t: '吟遊詩人の一座です。広場で歌わせてください！', L: ['うるさい', [-10, 0, 0, 0]], R: ['歌ってよし', [10, 0, -5, 0]] },
    { who: '商人', role: 'merchant', t: '武器を高く買いたいという外国の客がいまして…', L: ['売らない', [0, 0, 0, 0]], R: ['売ろう', [0, -15, 20, 0]] },
    { who: '子ども', role: 'kid', t: 'お菓子の日をつくってよー！', L: ['ぜいたくだ', [-10, 0, 0, 0]], R: ['いいだろう', [15, 0, -5, -10]] },
    { who: '神官', role: 'priest', t: '彗星が見えました…不吉なしるし。お祓いを大きく行いましょう。', L: ['気にしない', [-10, 0, 0, 0]], R: ['お祓いを', [10, 0, -10, -5]] },
    { who: '将軍', role: 'general', t: '兵たちが休暇をほしがっています。', L: ['訓練を続けよ', [0, -10, 0, 0]], R: ['休ませよ', [5, 5, 0, -5]] },
    { who: '料理長', role: 'chef', t: '保存食を大量に作っておきませんか？冬にそなえて。', L: ['必要ない', [0, 0, 5, -5]], R: ['作ろう', [0, 0, -10, 15]] },
    { who: '密偵', role: 'spy', t: '城下で反乱のうわさが…先にリーダーを捕まえますか？', L: ['話を聞こう', [10, -5, -5, 0]], R: ['捕まえろ', [-15, 10, 0, 0]] },
    { who: '隣国の使者', role: 'envoy', t: 'わが国の王子と、そちらの姫の結婚はいかがでしょう？', L: ['まだ早い', [0, -5, 0, 0]], R: ['めでたい！', [15, 10, -15, -5]] },
    { who: '魔法使い', role: 'wizard', t: 'ドラゴンが山に住みついた！退治しますか？', L: ['そっとしておく', [-10, 0, 0, -5]], R: ['討伐だ！', [10, -20, 15, 0]] }
  ];

  const $ = id => document.getElementById(id);
  const card = $('card'), face = $('face'), fctx = face.getContext('2d');
  const meters = [...document.querySelectorAll('.meter')];
  let stats, days, best = 0, cur = null, recent = [], playing = false, busy = false;
  let drag = null, dx = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { best = 0; }
  $('best').textContent = best + '日';

  // --- 音 ---
  let ac = null;
  function beep(f, d = 0.08, type = 'triangle', v = 0.08) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = f; g.gain.value = v;
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
    } catch (e) { /* ignore */ }
  }

  // --- 似顔絵 ---
  const LOOK = {
    minister: { robe: '#4a6fa5', hat: 'tall', hatc: '#2c3e66', beard: '#ddd' },
    general: { robe: '#8b2e2e', hat: 'helmet', hatc: '#9aa3ad', beard: '#5a3a1a' },
    farmer: { robe: '#7a8b3a', hat: 'straw', hatc: '#e0c060' },
    merchant: { robe: '#b0602a', hat: 'turban', hatc: '#e8d070' },
    chef: { robe: '#ffffff', hat: 'chef', hatc: '#ffffff' },
    priest: { robe: '#e8e0c8', hat: 'hood', hatc: '#c8b890', beard: '#eee' },
    envoy: { robe: '#2f7a6a', hat: 'cap', hatc: '#1a4a40' },
    spy: { robe: '#333344', hat: 'hood', hatc: '#222230', mask: true },
    princess: { robe: '#d8609a', hat: 'tiara', hatc: '#ffd34d', hair: '#e8b040' },
    wizard: { robe: '#5a3a9a', hat: 'wizard', hatc: '#3a2070', beard: '#f0f0f0' },
    traveler: { robe: '#8a6a4a', hat: 'cap', hatc: '#5a4030' },
    kid: { robe: '#4aa0d8', hat: 'none', hair: '#6a3a1a' }
  };
  function drawFace(role, seed) {
    const L = LOOK[role] || LOOK.traveler, c = fctx, W = 240;
    c.clearRect(0, 0, W, W);
    const skins = ['#f5d0a8', '#e8b48a', '#c98e62', '#f0c8a0'];
    const skin = skins[seed % skins.length];
    // 体
    c.fillStyle = L.robe; c.beginPath(); c.ellipse(120, 250, 95, 80, 0, Math.PI, 0); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 3; c.stroke();
    // 髪
    if (L.hair) { c.fillStyle = L.hair; c.beginPath(); c.ellipse(120, 120, 62, 70, 0, 0, Math.PI * 2); c.fill(); }
    // 顔
    c.fillStyle = skin; c.beginPath(); c.arc(120, 125, 52, 0, Math.PI * 2); c.fill(); c.stroke();
    // ひげ
    if (L.beard) { c.fillStyle = L.beard; c.beginPath(); c.ellipse(120, 160, 40, 30, 0, 0, Math.PI); c.fill(); }
    // 目
    c.fillStyle = '#2a1a10';
    if (L.mask) { c.fillStyle = '#111'; c.fillRect(70, 105, 100, 22); c.fillStyle = '#fff'; }
    c.beginPath(); c.arc(100, 118, 6, 0, 7); c.arc(140, 118, 6, 0, 7); c.fill();
    // 口
    c.strokeStyle = '#7a3a2a'; c.lineWidth = 3; c.beginPath(); c.arc(120, 140, 12, 0.2, Math.PI - 0.2); c.stroke();
    // ほっぺ
    c.fillStyle = 'rgba(230,100,100,.3)'; c.beginPath(); c.arc(88, 138, 8, 0, 7); c.arc(152, 138, 8, 0, 7); c.fill();
    // 帽子
    c.fillStyle = L.hatc; c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 3;
    c.beginPath();
    switch (L.hat) {
      case 'tall': c.rect(80, 30, 80, 55); c.fill(); c.stroke(); c.beginPath(); c.rect(70, 78, 100, 12); break;
      case 'helmet': c.arc(120, 105, 58, Math.PI, 0); c.lineTo(178, 112); c.lineTo(62, 112); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.rect(116, 40, 8, 30); c.fillStyle = '#c33'; break;
      case 'straw': c.ellipse(120, 82, 90, 18, 0, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.ellipse(120, 72, 45, 28, 0, Math.PI, 0); break;
      case 'turban': c.ellipse(120, 78, 62, 34, 0, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.arc(120, 50, 8, 0, 7); c.fillStyle = '#c33'; break;
      case 'chef': c.ellipse(120, 45, 50, 32, 0, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.rect(80, 50, 80, 35); break;
      case 'hood': c.arc(120, 125, 66, Math.PI * 0.95, Math.PI * 0.05); c.lineTo(178, 70); c.quadraticCurveTo(120, 40, 62, 70); c.closePath(); break;
      case 'cap': c.ellipse(120, 82, 58, 26, 0, Math.PI, 0); c.fill(); c.stroke(); c.beginPath(); c.ellipse(150, 84, 34, 8, 0, 0, 7); break;
      case 'tiara': c.moveTo(85, 80); c.lineTo(95, 55); c.lineTo(108, 72); c.lineTo(120, 45); c.lineTo(132, 72); c.lineTo(145, 55); c.lineTo(155, 80); c.closePath(); break;
      case 'wizard': c.moveTo(60, 88); c.lineTo(180, 88); c.lineTo(135, 0); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.fillStyle = '#ffd34d'; c.arc(125, 50, 7, 0, 7); break;
      default: c.ellipse(120, 82, 54, 22, 0, Math.PI, 0); c.fillStyle = L.hair || '#333';
    }
    c.fill();
  }

  // --- 表示 ---
  function renderMeters(changes) {
    meters.forEach((m, i) => {
      const v = stats[i];
      m.querySelector('.fill').style.height = v + '%';
      m.classList.toggle('danger', v <= 20 || v >= 80);
      if (changes && changes[i]) {
        m.classList.remove('up', 'down'); void m.offsetWidth;
        m.classList.add(changes[i] > 0 ? 'up' : 'down');
      }
    });
  }
  function showDots(eff) {
    meters.forEach((m, i) => {
      const d = m.querySelector('.dot');
      const a = eff ? Math.abs(eff[i]) : 0;
      d.className = 'dot' + (a === 0 ? '' : a >= 15 ? ' l' : ' s');
    });
  }
  function pickCard() {
    let idx, tries = 0;
    do { idx = Math.floor(Math.random() * CARDS.length); tries++; } while (recent.includes(idx) && tries < 50);
    recent.push(idx); if (recent.length > 12) recent.shift();
    cur = CARDS[idx];
    $('who').textContent = cur.who + '（' + (days + 1) + '日目）';
    $('text').textContent = cur.t;
    $('labelL').textContent = cur.L[0];
    $('labelR').textContent = cur.R[0];
    $('btnLtxt').textContent = cur.L[0];
    $('btnRtxt').textContent = cur.R[0];
    drawFace(cur.role, idx);
    card.classList.remove('anim');
    card.style.transform = 'translateY(30px) scale(.9)'; card.style.opacity = '0';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      card.classList.add('anim'); card.style.transform = ''; card.style.opacity = '1';
    }));
  }
  function setDrag(x) {
    dx = x;
    card.style.transform = `translateX(${x}px) rotate(${x / 18}deg)`;
    const k = Math.min(1, Math.abs(x) / 60);
    $('labelL').style.opacity = x < 0 ? k : 0;
    $('labelR').style.opacity = x > 0 ? k : 0;
    showDots(Math.abs(x) > 25 ? (x < 0 ? cur.L[1] : cur.R[1]) : null);
  }

  function choose(side) {
    if (!playing || busy || !cur) return;
    busy = true;
    const opt = side < 0 ? cur.L : cur.R;
    let eff = opt[1].slice();
    if (opt[2] && Math.random() < opt[2].chance) eff = eff.map((v, i) => v + opt[2].win[i]);
    // 日がたつほど振れ幅が少し大きくなる
    const mul = 1 + Math.min(0.5, days / 120);
    eff = eff.map(v => Math.round(v * mul));
    card.classList.add('anim');
    card.style.transform = `translateX(${side * 420}px) rotate(${side * 30}deg)`;
    card.style.opacity = '0';
    $('labelL').style.opacity = 0; $('labelR').style.opacity = 0;
    showDots(null);
    beep(side < 0 ? 440 : 560, 0.1);
    stats = stats.map((v, i) => Math.max(0, Math.min(100, v + eff[i])));
    days++;
    // 10日ごとに国の食べ物が少しへる
    if (days % 10 === 0) { stats[3] = Math.max(0, stats[3] - 5); }
    renderMeters(eff);
    $('days').textContent = days + '日';
    setTimeout(() => {
      const dead = stats.findIndex(v => v <= 0 || v >= 100);
      busy = false;
      if (dead >= 0) return gameOver(dead, stats[dead] >= 100 ? 1 : 0);
      pickCard();
    }, 330);
  }

  function gameOver(i, high) {
    playing = false;
    beep(220, 0.3, 'sawtooth', 0.06); setTimeout(() => beep(160, 0.4, 'sawtooth', 0.06), 200);
    let nb = false;
    if (days > best) { best = days; nb = true; try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* ignore */ } }
    $('best').textContent = best + '日';
    const ov = $('overlay');
    ov.innerHTML = `<h2>王国おしまい</h2>
      <p>「${NAMES[i]}」が${high ? '満タン' : '0'}になってしまった！<br>${ENDINGS[i][high]}</p>
      <div>在位</div><div class="big">${days}日</div>
      <p>${nb ? '🎉 新記録！' : 'ベスト: ' + best + '日'}</p>
      <button id="start" class="btn" type="button">もう一度王さまになる</button>`;
    ov.classList.remove('hide');
    $('start').addEventListener('click', start);
  }

  function start() {
    stats = [50, 50, 50, 50]; days = 0; recent = []; playing = true; busy = false;
    $('overlay').classList.add('hide');
    $('days').textContent = '0日';
    renderMeters(); showDots(null);
    beep(660, 0.1); setTimeout(() => beep(880, 0.15), 100);
    pickCard();
  }

  // --- 入力 ---
  card.addEventListener('pointerdown', e => {
    if (!playing || busy) return;
    drag = { x: e.clientX, id: e.pointerId };
    card.classList.remove('anim');
    try { card.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  card.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) setDrag(e.clientX - drag.x); });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    const th = Math.min(90, card.offsetWidth * 0.3);
    if (Math.abs(dx) > th) choose(dx < 0 ? -1 : 1);
    else { card.classList.add('anim'); setDrag(0); card.style.transform = ''; }
    dx = 0;
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
  $('btnL').addEventListener('click', () => choose(-1));
  $('btnR').addEventListener('click', () => choose(1));
  ['btnL', 'btnR'].forEach((id, k) => {
    const b = $(id);
    b.addEventListener('pointerenter', () => { if (playing && cur && !busy) showDots(k ? cur.R[1] : cur.L[1]); });
    b.addEventListener('pointerleave', () => showDots(null));
  });
  $('start').addEventListener('click', start);
  window.addEventListener('keydown', e => {
    if (!playing) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start(); } return; }
    if (e.key === 'ArrowLeft') choose(-1);
    else if (e.key === 'ArrowRight') choose(1);
  });

  // タイトル用の絵
  stats = [50, 50, 50, 50]; renderMeters();
  drawFace('minister', 0);
})();

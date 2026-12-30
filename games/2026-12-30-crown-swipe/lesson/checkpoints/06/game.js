(() => {
  'use strict';
  const NAMES = ['民', '兵', '金', '食'];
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
  const card = $('card');
  const meters = [...document.querySelectorAll('.meter')];
  let stats, days, cur = null, recent = [], playing = false, busy = false;
  let drag = null, dx = 0;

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
    card.classList.add('anim');
    card.style.transform = `translateX(${side * 420}px) rotate(${side * 30}deg)`;
    card.style.opacity = '0';
    $('labelL').style.opacity = 0; $('labelR').style.opacity = 0;
    showDots(null);
    stats = stats.map((v, i) => Math.max(0, Math.min(100, v + eff[i])));
    days++;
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
    const ov = $('overlay');
    ov.innerHTML = `<h2>王国おしまい</h2>
      <p>「${NAMES[i]}」が${high ? '満タン' : '0'}になってしまった！</p>
      <div>在位</div><div class="big">${days}日</div>
      <button id="start" class="btn" type="button">もう一度王さまになる</button>`;
    ov.classList.remove('hide');
    $('start').addEventListener('click', start);
  }

  function start() {
    stats = [50, 50, 50, 50]; days = 0; recent = []; playing = true; busy = false;
    $('overlay').classList.add('hide');
    $('days').textContent = '0日';
    renderMeters(); showDots(null);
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
})();

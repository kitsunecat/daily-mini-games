(() => {
  'use strict';
  const BEST_KEY = 'dmg-hand-charm-best';
  const SUITS = [
    { s: '♠', red: false, k: 'spade' },
    { s: '♥', red: true, k: 'heart' },
    { s: '♦', red: true, k: 'dia' },
    { s: '♣', red: false, k: 'club' },
  ];
  const RANK_LABEL = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const HANDS = {
    sf: { name: 'ストレートフラッシュ', chips: 100, mult: 8 },
    four: { name: 'フォーカード', chips: 60, mult: 7 },
    full: { name: 'フルハウス', chips: 40, mult: 4 },
    flush: { name: 'フラッシュ', chips: 35, mult: 4 },
    straight: { name: 'ストレート', chips: 30, mult: 4 },
    three: { name: 'スリーカード', chips: 30, mult: 3 },
    two: { name: 'ツーペア', chips: 20, mult: 2 },
    pair: { name: 'ワンペア', chips: 10, mult: 2 },
    high: { name: 'ハイカード', chips: 5, mult: 1 },
  };
  const HAS_PAIR = ['pair', 'two', 'three', 'full', 'four'];
  // チャーム: ctx = { key, scored, discards, lastHand }
  const CHARMS = [
    { id: 'big', ic: '💪', name: 'ちからこぶ', desc: 'いつでも 倍率+4', fx: c => { c.mult += 4; } },
    { id: 'coin', ic: '🪙', name: 'つみ金貨', desc: 'いつでも チップ+40', fx: c => { c.chips += 40; } },
    { id: 'bell', ic: '🔔', name: 'ペアの鈴', desc: 'ペアをふくむ役で 倍率+6', fx: c => { if (HAS_PAIR.includes(c.key)) c.mult += 6; } },
    { id: 'road', ic: '🛤️', name: '並びの道', desc: 'ストレートをふくむ役で 倍率+12', fx: c => { if (c.key === 'straight' || c.key === 'sf') c.mult += 12; } },
    { id: 'brush', ic: '🖌️', name: 'ひと色の筆', desc: 'フラッシュをふくむ役で 倍率+10', fx: c => { if (c.key === 'flush' || c.key === 'sf') c.mult += 10; } },
    { id: 'trio', ic: '🎎', name: '三つ子人形', desc: 'スリーカード以上の同じ数字で 倍率×2', fx: c => { if (['three', 'full', 'four'].includes(c.key)) c.x *= 2; } },
    { id: 'heart', ic: '🔥', name: 'ほのおの印', desc: '得点に入った♥1枚ごとに 倍率+3', fx: c => { c.mult += 3 * c.scored.filter(x => x.suit === 1).length; } },
    { id: 'spade', ic: '🌙', name: 'つきの印', desc: '得点に入った♠1枚ごとに 倍率+3', fx: c => { c.mult += 3 * c.scored.filter(x => x.suit === 0).length; } },
    { id: 'dia', ic: '✨', name: 'ほしの印', desc: '得点に入った♦1枚ごとに 倍率+3', fx: c => { c.mult += 3 * c.scored.filter(x => x.suit === 2).length; } },
    { id: 'club', ic: '🍀', name: 'はっぱの印', desc: '得点に入った♣1枚ごとに 倍率+3', fx: c => { c.mult += 3 * c.scored.filter(x => x.suit === 3).length; } },
    { id: 'face', ic: '🎭', name: 'かおの仮面', desc: '得点に入った J・Q・K 1枚ごとに チップ+30', fx: c => { c.chips += 30 * c.scored.filter(x => x.rank >= 11 && x.rank <= 13).length; } },
    { id: 'even', ic: '⚖️', name: 'ぐうすう天秤', desc: '得点に入った 2・4・6・8・10 1枚ごとに 倍率+4', fx: c => { c.mult += 4 * c.scored.filter(x => x.rank <= 10 && x.rank % 2 === 0).length; } },
    { id: 'odd', ic: '🎲', name: 'きすうサイコロ', desc: '得点に入った A・3・5・7・9 1枚ごとに チップ+25', fx: c => { c.chips += 25 * c.scored.filter(x => x.rank === 14 || (x.rank <= 9 && x.rank % 2 === 1)).length; } },
    { id: 'saver', ic: '🐷', name: 'ちょきん箱', desc: 'のこり捨て回数1回ごとに 倍率+3', fx: c => { c.mult += 3 * c.discards; } },
    { id: 'last', ic: '⏳', name: 'さいごの砂時計', desc: 'ラウンド最後の手番で 倍率×3', fx: c => { if (c.lastHand) c.x *= 3; } },
    { id: 'small', ic: '🐭', name: 'ちびっこネズミ', desc: '3枚以下で出したとき 倍率+10', fx: c => { if (c.count <= 3) c.mult += 10; } },
  ];
  const HAND_SIZE = 8, MAX_SEL = 5, MAX_CHARMS = 4, HANDS_PER_ROUND = 4, DISCARDS_PER_ROUND = 3;

  const $ = id => document.getElementById(id);
  const el = {
    round: $('round'), score: $('score'), best: $('best'), target: $('target'), now: $('now'), bar: $('barfill'),
    hands: $('hands'), discards: $('discards'), deckn: $('deckn'), charms: $('charms'), pvName: $('pv-name'),
    pvChips: $('pv-chips'), pvMult: $('pv-mult'), hand: $('hand'), sort: $('sort'), discard: $('discard'), play: $('play'),
    msg: $('msg'), shop: $('shop'), offers: $('offers'), skip: $('skip'), overlay: $('overlay'), ovTitle: $('ov-title'),
    ovText: $('ov-text'), start: $('start'), table: $('hands-table'),
  };

  let best = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { best = 0; }

  let deck = [], hand = [], sel = new Set(), charms = [];
  let round = 1, score = 0, roundScore = 0, handsLeft = 0, discardsLeft = 0;
  let sortBy = 'rank', playing = false, busy = false, uid = 0;

  const targetFor = r => Math.round(150 * Math.pow(1.6, r - 1) / 10) * 10;
  const cardChips = c => (c.rank === 14 ? 11 : Math.min(c.rank, 10));
  const rankLabel = r => RANK_LABEL[r] || String(r);

  el.table.innerHTML = Object.values(HANDS).map(h => `<tr><td>${h.name}</td><td><b class="chips">${h.chips}</b> × <b class="mult">${h.mult}</b></td></tr>`).join('');

  function newDeck() {
    const d = [];
    for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ id: uid++, suit: s, rank: r });
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }

  function evaluate(cards) {
    if (!cards.length) return null;
    const byRank = new Map();
    cards.forEach(c => { if (!byRank.has(c.rank)) byRank.set(c.rank, []); byRank.get(c.rank).push(c); });
    const groups = [...byRank.values()].sort((a, b) => b.length - a.length || b[0].rank - a[0].rank);
    const five = cards.length === 5;
    const flush = five && cards.every(c => c.suit === cards[0].suit);
    let straight = false;
    if (five && byRank.size === 5) {
      const rs = [...byRank.keys()].sort((a, b) => a - b);
      straight = rs[4] - rs[0] === 4 || rs.join() === '2,3,4,5,14';
    }
    let key, scored;
    if (straight && flush) { key = 'sf'; scored = cards; }
    else if (groups[0].length === 4) { key = 'four'; scored = groups[0]; }
    else if (groups[0].length === 3 && groups[1] && groups[1].length === 2) { key = 'full'; scored = cards; }
    else if (flush) { key = 'flush'; scored = cards; }
    else if (straight) { key = 'straight'; scored = cards; }
    else if (groups[0].length === 3) { key = 'three'; scored = groups[0]; }
    else if (groups[0].length === 2 && groups[1] && groups[1].length === 2) { key = 'two'; scored = groups[0].concat(groups[1]); }
    else if (groups[0].length === 2) { key = 'pair'; scored = groups[0]; }
    else { key = 'high'; scored = [cards.reduce((a, b) => (b.rank > a.rank ? b : a))]; }
    const h = HANDS[key];
    const ctx = {
      key, scored, count: cards.length, discards: discardsLeft, lastHand: handsLeft === 1,
      chips: h.chips + scored.reduce((s, c) => s + cardChips(c), 0), mult: h.mult, x: 1,
    };
    charms.forEach(ch => ch.fx(ctx));
    const mult = ctx.mult * ctx.x;
    return { key, name: h.name, scored, chips: ctx.chips, mult, total: ctx.chips * mult };
  }

  function draw() {
    while (hand.length < HAND_SIZE && deck.length) hand.push(deck.pop());
    sortHand();
  }
  function sortHand() {
    hand.sort(sortBy === 'rank'
      ? (a, b) => b.rank - a.rank || a.suit - b.suit
      : (a, b) => a.suit - b.suit || b.rank - a.rank);
  }

  function selected() { return hand.filter(c => sel.has(c.id)); }

  function render() {
    el.round.textContent = round;
    el.score.textContent = score;
    el.best.textContent = best;
    const t = targetFor(round);
    el.target.textContent = t;
    el.now.textContent = roundScore;
    el.bar.style.width = Math.min(100, roundScore / t * 100) + '%';
    el.hands.textContent = handsLeft;
    el.discards.textContent = discardsLeft;
    el.deckn.textContent = deck.length;
    renderCharms();
    renderHand();
    renderPreview();
    const n = sel.size;
    el.play.disabled = busy || !playing || n === 0;
    el.discard.disabled = busy || !playing || n === 0 || discardsLeft === 0;
    el.sort.disabled = busy || !playing;
    el.sort.textContent = sortBy === 'rank' ? 'マーク順' : '数字順';
  }

  function renderCharms() {
    el.charms.innerHTML = '';
    for (let i = 0; i < MAX_CHARMS; i++) {
      const ch = charms[i];
      const d = document.createElement('div');
      d.className = 'charm' + (ch ? ' on' : '');
      d.dataset.i = i;
      d.innerHTML = ch ? `<span class="ic">${ch.ic}</span>${ch.name}` : 'チャーム<br>空き';
      if (ch) d.addEventListener('click', () => flash(`${ch.ic} ${ch.desc}`, 1600, 18));
      el.charms.appendChild(d);
    }
  }

  function renderHand() {
    el.hand.innerHTML = '';
    hand.forEach((c, i) => {
      const su = SUITS[c.suit];
      const d = document.createElement('div');
      d.className = 'card' + (su.red ? ' red' : '') + (sel.has(c.id) ? ' sel' : '');
      d.dataset.id = c.id;
      d.innerHTML = `<span class="tl">${i + 1}</span><span class="r">${rankLabel(c.rank)}</span><span class="s">${su.s}</span>`;
      d.addEventListener('click', () => toggle(c.id));
      el.hand.appendChild(d);
    });
  }

  function renderPreview() {
    const ev = evaluate(selected());
    if (!ev) { el.pvName.textContent = playing ? 'カードを選んでね（最大5枚）' : '—'; el.pvChips.textContent = 0; el.pvMult.textContent = 0; return; }
    el.pvName.textContent = `${ev.name}　→ ${ev.total} 点`;
    el.pvChips.textContent = ev.chips;
    el.pvMult.textContent = ev.mult;
  }

  function toggle(id) {
    if (!playing || busy) return;
    if (sel.has(id)) sel.delete(id);
    else if (sel.size < MAX_SEL) sel.add(id);
    else { flash('5枚までだよ', 700, 20); return; }
    tone(sel.has(id) ? 660 : 440, 0.05);
    render();
  }

  let msgTimer = 0;
  function flash(text, ms = 1000, size = 26) {
    el.msg.textContent = text;
    el.msg.style.fontSize = size + 'px';
    el.msg.classList.add('show');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => el.msg.classList.remove('show'), ms);
  }

  function removeSelected(cb) {
    const ids = new Set(sel);
    el.hand.querySelectorAll('.card').forEach(d => { if (ids.has(+d.dataset.id)) d.classList.add('gone'); });
    setTimeout(() => {
      hand = hand.filter(c => !ids.has(c.id));
      sel.clear();
      draw();
      cb && cb();
    }, 300);
  }

  function doPlay() {
    if (!playing || busy || !sel.size) return;
    const ev = evaluate(selected());
    busy = true;
    const scoredIds = new Set(ev.scored.map(c => c.id));
    el.hand.querySelectorAll('.card').forEach(d => { if (scoredIds.has(+d.dataset.id)) d.classList.add('scored'); });
    render();
    el.hand.querySelectorAll('.card').forEach(d => { if (scoredIds.has(+d.dataset.id)) d.classList.add('scored'); });
    flash(`${ev.name}\n${ev.chips} × ${ev.mult} = ${ev.total}`, 1100, 24);
    tone(520, 0.08); setTimeout(() => tone(780, 0.12), 120);
    setTimeout(() => {
      roundScore += ev.total;
      score += ev.total;
      handsLeft--;
      if (score > best) {
        best = score;
        try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* ignore */ }
      }
      removeSelected(() => {
        busy = false;
        afterHand();
      });
    }, 900);
  }

  function doDiscard() {
    if (!playing || busy || !sel.size || discardsLeft <= 0) return;
    busy = true;
    discardsLeft--;
    tone(300, 0.08);
    removeSelected(() => { busy = false; render(); });
  }

  function afterHand() {
    const t = targetFor(round);
    if (roundScore >= t) {
      render();
      flash('クリア！', 900, 34);
      chime();
      setTimeout(openShop, 900);
    } else if (handsLeft <= 0 || hand.length === 0) {
      gameOver();
    } else render();
  }

  function openShop() {
    playing = false;
    render();
    el.offers.innerHTML = '';
    const pool = CHARMS.filter(c => !charms.some(o => o.id === c.id));
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const full = charms.length >= MAX_CHARMS;
    el.shop.querySelector('p').textContent = full ? 'チャームがいっぱい。えらぶと一番古いものと入れかわるよ' : 'チャームを1つえらぼう（最大4つ）';
    pool.slice(0, 3).forEach((ch, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'offer';
      b.innerHTML = `<span class="ic">${ch.ic}</span><span><b>${i + 1}. ${ch.name}</b>${ch.desc}</span>`;
      b.addEventListener('click', () => pick(ch));
      el.offers.appendChild(b);
    });
    el.shop.classList.remove('hide');
  }

  function pick(ch) {
    if (ch) {
      if (charms.length >= MAX_CHARMS) charms.shift();
      charms.push(ch);
      tone(880, 0.1);
    }
    el.shop.classList.add('hide');
    round++;
    startRound();
    if (ch) {
      const d = el.charms.children[charms.length - 1];
      if (d) d.classList.add('pop');
    }
  }

  function startRound() {
    deck = newDeck();
    hand = [];
    sel.clear();
    roundScore = 0;
    handsLeft = HANDS_PER_ROUND;
    discardsLeft = DISCARDS_PER_ROUND;
    playing = true;
    busy = false;
    draw();
    render();
    flash(`ROUND ${round}　目標 ${targetFor(round)}`, 1100, 22);
  }

  function start() {
    round = 1; score = 0; charms = [];
    el.overlay.classList.add('hide');
    el.shop.classList.add('hide');
    initAudio();
    startRound();
  }

  function gameOver() {
    playing = false;
    render();
    tone(220, 0.25);
    el.ovTitle.textContent = 'ゲームオーバー';
    el.ovText.innerHTML = `ROUND <b class="hl">${round}</b> で目標 ${targetFor(round)} に届かなかった…<br>（今回 ${roundScore} 点）<br>合計スコア <b class="hl">${score}</b>　ベスト <b class="hl">${best}</b>`;
    el.start.textContent = 'もう一度あそぶ';
    setTimeout(() => el.overlay.classList.remove('hide'), 500);
  }

  // ---- sound ----
  let ac = null;
  function initAudio() {
    if (ac) return;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; }
  }
  function tone(f, d) {
    if (!ac) return;
    try {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.08, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d + 0.05);
      o.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + d + 0.06);
    } catch (e) { /* ignore */ }
  }
  function chime() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.12), i * 90)); }

  el.play.addEventListener('click', doPlay);
  el.discard.addEventListener('click', doDiscard);
  el.sort.addEventListener('click', () => { sortBy = sortBy === 'rank' ? 'suit' : 'rank'; sortHand(); render(); });
  el.start.addEventListener('click', start);
  el.skip.addEventListener('click', () => pick(null));
  window.addEventListener('keydown', e => {
    if (!el.overlay.classList.contains('hide')) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start(); }
      return;
    }
    if (!el.shop.classList.contains('hide')) {
      const n = parseInt(e.key, 10);
      const bs = el.offers.querySelectorAll('.offer');
      if (n >= 1 && n <= bs.length) bs[n - 1].click();
      else if (e.key === 'Escape') pick(null);
      return;
    }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= hand.length) toggle(hand[n - 1].id);
    else if (e.key === 'Enter') { e.preventDefault(); doPlay(); }
    else if (e.key === 'd' || e.key === 'D') doDiscard();
    else if (e.key === 's' || e.key === 'S') el.sort.click();
    else if (e.key === 'Escape') { sel.clear(); render(); }
  });

  render();
})();

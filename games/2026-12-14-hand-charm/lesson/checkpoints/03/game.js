(() => {
  'use strict';
  const SUITS = [
    { s: '♠', red: false, k: 'spade' },
    { s: '♥', red: true, k: 'heart' },
    { s: '♦', red: true, k: 'dia' },
    { s: '♣', red: false, k: 'club' },
  ];
  const RANK_LABEL = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const HAND_SIZE = 8, MAX_SEL = 5, MAX_CHARMS = 4, HANDS_PER_ROUND = 4, DISCARDS_PER_ROUND = 3;

  const $ = id => document.getElementById(id);
  const el = {
    round: $('round'), score: $('score'), best: $('best'), target: $('target'), now: $('now'), bar: $('barfill'),
    hands: $('hands'), discards: $('discards'), deckn: $('deckn'), charms: $('charms'), pvName: $('pv-name'),
    pvChips: $('pv-chips'), pvMult: $('pv-mult'), hand: $('hand'), sort: $('sort'), discard: $('discard'), play: $('play'),
    msg: $('msg'), shop: $('shop'), offers: $('offers'), skip: $('skip'), overlay: $('overlay'), ovTitle: $('ov-title'),
    ovText: $('ov-text'), start: $('start'), table: $('hands-table'),
  };

  let deck = [], hand = [], sel = new Set(), charms = [];
  let round = 1, score = 0, roundScore = 0, handsLeft = 0, discardsLeft = 0;
  let sortBy = 'rank', playing = false, busy = false, uid = 0;

  const rankLabel = r => RANK_LABEL[r] || String(r);

  function newDeck() {
    const d = [];
    for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ id: uid++, suit: s, rank: r });
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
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
    el.hands.textContent = handsLeft;
    el.discards.textContent = discardsLeft;
    el.deckn.textContent = deck.length;
    renderHand();
    const n = sel.size;
    el.play.disabled = busy || !playing || n === 0;
    el.discard.disabled = busy || !playing || n === 0 || discardsLeft === 0;
    el.sort.disabled = busy || !playing;
    el.sort.textContent = sortBy === 'rank' ? 'マーク順' : '数字順';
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
  }

  function start() {
    round = 1; score = 0; charms = [];
    el.overlay.classList.add('hide');
    el.shop.classList.add('hide');
    initAudio();
    startRound();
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

  el.sort.addEventListener('click', () => { sortBy = sortBy === 'rank' ? 'suit' : 'rank'; sortHand(); render(); });
  el.start.addEventListener('click', start);

  render();
})();

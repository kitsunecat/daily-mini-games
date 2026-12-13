(() => {
  'use strict';
  const CATS = [
    { name: 'くだもの', words: ['りんご', 'みかん', 'ぶどう', 'もも', 'いちご', 'バナナ', 'メロン'] },
    { name: 'どうぶつ', words: ['いぬ', 'ねこ', 'ぞう', 'きりん', 'うさぎ', 'パンダ', 'ライオン'] },
    { name: 'のりもの', words: ['でんしゃ', 'バス', 'ひこうき', 'ふね', 'じてんしゃ', 'タクシー', 'ロケット'] },
    { name: 'いろ', words: ['あか', 'あお', 'みどり', 'きいろ', 'しろ', 'くろ', 'むらさき'] },
    { name: 'がっき', words: ['ピアノ', 'ギター', 'ドラム', 'ラッパ', 'バイオリン', 'ふえ', 'たいこ'] },
    { name: 'スポーツ', words: ['サッカー', 'やきゅう', 'テニス', 'すいえい', 'バスケ', 'たっきゅう', 'じゅうどう'] },
    { name: 'てんき', words: ['はれ', 'あめ', 'くもり', 'ゆき', 'かみなり', 'にじ', 'きり'] },
    { name: 'おかし', words: ['ケーキ', 'クッキー', 'プリン', 'ドーナツ', 'せんべい', 'ゼリー', 'だんご'] },
    { name: 'ぶんぼうぐ', words: ['えんぴつ', 'けしゴム', 'ノート', 'はさみ', 'のり', 'じょうぎ', 'ふでばこ'] },
    { name: 'うちゅう', words: ['たいよう', 'つき', 'ほし', 'ちきゅう', 'かせい', 'すいせい', 'ぎんが'] },
    { name: 'うみのいきもの', words: ['いるか', 'くじら', 'たこ', 'いか', 'かに', 'くらげ', 'さめ'] },
    { name: 'からだ', words: ['あたま', 'て', 'あし', 'め', 'みみ', 'はな', 'くち'] },
    { name: 'やさい', words: ['にんじん', 'トマト', 'キャベツ', 'なす', 'ピーマン', 'たまねぎ', 'だいこん'] },
    { name: 'しごと', words: ['いしゃ', 'けいさつ', 'コック', 'せんせい', 'パイロット', 'だいく', 'かしゅ'] },
  ];
  const $ = id => document.getElementById(id);
  const el = { score: $('score'), level: $('level'), moves: $('moves'), best: $('best'), found: $('found'), stock: $('stock'), waste: $('waste'), tableau: $('tableau'), left: $('left'), msg: $('msg'), overlay: $('overlay'), ovTitle: $('ov-title'), ovText: $('ov-text'), start: $('start'), table: $('table') };

  let S = null; // game state
  let playing = false;

  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function newGame() {
    S = { score: 0, level: 0 };
    nextLevel();
  }

  function nextLevel() {
    S.level++;
    const nCats = Math.min(3 + S.level, 8);
    const k = S.level < 3 ? 4 : 5; // words per category
    const cats = shuffle(CATS.slice()).slice(0, nCats);
    const deck = [];
    cats.forEach((c, ci) => {
      deck.push({ cat: ci, isCat: true, text: c.name, up: false });
      shuffle(c.words.slice()).slice(0, k).forEach(w => deck.push({ cat: ci, isCat: false, text: w, up: false }));
    });
    shuffle(deck);
    // make sure at least one category card is reachable early: put one on top of stock if none are on column tops
    const cols = [[], [], [], []];
    const lens = [2, 3, 4, 5];
    for (let c = 0; c < 4; c++) for (let i = 0; i < lens[c]; i++) cols[c].push(deck.pop());
    cols.forEach(col => { col[col.length - 1].up = true; });
    const stock = deck;
    S.cats = cats; S.k = k; S.cols = cols; S.stock = stock; S.waste = [];
    S.found = [null, null, null, null]; // {cat, count}
    S.left = nCats;
    S.moves = Math.round((nCats * (k + 1)) * 2.0) + 12;
    S.sel = null;
    S.busy = false;
    render();
  }

  // ---------- render ----------
  function cardEl(card, selected) {
    const d = document.createElement('div');
    d.className = 'card' + (card.up ? '' : ' down') + (card.up && card.isCat ? ' cat' : '') + (selected ? ' sel' : '');
    if (!card.up) return d;
    const w = document.createElement('span'); w.className = 'w'; w.textContent = card.text; d.appendChild(w);
    if (card.isCat) { const s = document.createElement('small'); s.textContent = `なかま ×${S.k}`; d.appendChild(s); }
    return d;
  }

  function layoutSize() {
    const w = el.tableau.clientWidth || 360;
    const colW = (w - 18) / 4;
    const ch = Math.max(52, Math.min(78, Math.round(colW * 0.8)));
    el.table.style.setProperty('--ch', ch + 'px');
    return ch;
  }

  function render() {
    if (!S) return;
    const ch = layoutSize();
    el.score.textContent = S.score;
    el.level.textContent = S.level;
    el.moves.textContent = Math.max(0, S.moves);
    el.moves.classList.toggle('low', S.moves <= 10);
    el.left.textContent = S.left;
    // tableau
    el.tableau.innerHTML = '';
    const availH = el.tableau.clientHeight || 400;
    S.cols.forEach((col, c) => {
      const d = document.createElement('div');
      d.className = 'col';
      let downOff = Math.round(ch * 0.22), upOff = Math.round(ch * 0.42);
      const need = col.reduce((s, card, i) => i === col.length - 1 ? s : s + (card.up ? upOff : downOff), 0) + ch;
      if (need > availH) { const r = (availH - ch) / (need - ch); downOff *= r; upOff *= r; }
      let y = 0;
      col.forEach((card, i) => {
        const ce = cardEl(card, false);
        ce.style.top = y + 'px';
        ce.style.zIndex = i + 1;
        d.appendChild(ce);
        y += card.up ? upOff : downOff;
      });
      el.tableau.appendChild(d);
    });
  }

  function start() {
    el.overlay.classList.add('hide');
    playing = true;
    newGame();
  }

  el.start.addEventListener('click', start);
  window.addEventListener('resize', () => render());
})();

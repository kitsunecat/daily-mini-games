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
  const BEST_KEY = 'word-kin-solitaire-best';
  const $ = id => document.getElementById(id);
  const el = { score: $('score'), level: $('level'), moves: $('moves'), best: $('best'), found: $('found'), stock: $('stock'), waste: $('waste'), tableau: $('tableau'), left: $('left'), msg: $('msg'), overlay: $('overlay'), ovTitle: $('ov-title'), ovText: $('ov-text'), start: $('start'), table: $('table') };

  let best = 0;
  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { best = 0; }
  el.best.textContent = best;

  let S = null; // game state
  let playing = false;

  // ---------- audio ----------
  let ac = null;
  function beep(freq, dur = 0.08, type = 'triangle', vol = 0.12) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
    } catch (e) { /* no audio */ }
  }
  const sfx = {
    pick: () => beep(660, 0.05),
    place: () => beep(520, 0.07),
    bad: () => beep(160, 0.12, 'square', 0.08),
    flip: () => beep(880, 0.04, 'sine', 0.06),
    done: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.12), i * 80)); },
  };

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
    // category cards never hide face-down in the columns: swap them with words from the stock
    cols.forEach(col => {
      for (let i = 0; i < col.length - 1; i++) {
        if (!col[i].isCat) continue;
        const j = stock.findIndex(c => !c.isCat);
        if (j < 0) break;
        [col[i], stock[j]] = [stock[j], col[i]];
      }
    });
    shuffle(stock);
    // and one category card is always ready on top of the stock if none is visible
    if (!cols.some(col => col[col.length - 1].isCat)) {
      const idx = stock.findIndex(c => c.isCat);
      if (idx >= 0) { const [c] = stock.splice(idx, 1); stock.push(c); }
    }
    S.cats = cats; S.k = k; S.cols = cols; S.stock = stock; S.waste = [];
    S.found = [null, null, null, null]; // {cat, count}
    S.left = nCats;
    S.moves = Math.round((nCats * (k + 1)) * 2.0) + 12;
    S.sel = null;
    S.busy = false;
    render();
    flash(`LEVEL ${S.level}`);
  }

  // ---------- helpers ----------
  function runFrom(col, idx) {
    const cards = S.cols[col].slice(idx);
    if (!cards.length || !cards[0].up) return null;
    const c0 = cards[0].cat;
    for (let i = 0; i < cards.length; i++) {
      if (!cards[i].up || cards[i].cat !== c0) return null;
      if (i > 0 && cards[i].isCat) return null;
    }
    return cards;
  }
  function selCards() {
    if (!S.sel) return null;
    if (S.sel.src === 'waste') return S.waste.length ? [S.waste[S.waste.length - 1]] : null;
    return runFrom(S.sel.col, S.sel.idx);
  }
  function canFound(cards, f) {
    const slot = S.found[f];
    if (!slot) return cards[0].isCat;
    return cards.every(c => !c.isCat && c.cat === slot.cat);
  }
  function canCol(cards, c) {
    if (S.sel && S.sel.src === 'col' && S.sel.col === c) return false;
    const col = S.cols[c];
    if (!col.length) return true;
    const top = col[col.length - 1];
    return top.up && !cards[0].isCat && top.cat === cards[0].cat;
  }
  function removeSel() {
    if (S.sel.src === 'waste') return [S.waste.pop()];
    const col = S.cols[S.sel.col];
    const cards = col.splice(S.sel.idx);
    if (col.length && !col[col.length - 1].up) { col[col.length - 1].up = true; setTimeout(sfx.flip, 90); }
    return cards;
  }
  function spend() {
    S.moves--;
  }

  function moveToFound(f) {
    const cards = selCards();
    if (!cards || !canFound(cards, f)) return false;
    removeSel();
    if (!S.found[f]) S.found[f] = { cat: cards[0].cat, count: cards.length - 1 };
    else S.found[f].count += cards.length;
    S.score += 10 * cards.filter(c => !c.isCat).length;
    S.sel = null; spend(); sfx.place();
    if (S.found[f].count >= S.k) completeGroup(f);
    afterMove();
    return true;
  }
  function moveToCol(c) {
    const cards = selCards();
    if (!cards || !canCol(cards, c)) return false;
    removeSel();
    S.cols[c].push(...cards);
    S.sel = null; spend(); sfx.place();
    afterMove();
    return true;
  }
  function completeGroup(f) {
    const name = S.cats[S.found[f].cat].name;
    S.score += 50 + S.level * 10;
    S.left--;
    sfx.done();
    flash(`「${name}」完成！`);
    S.found[f].done = true;
    setTimeout(() => {
      if (!S || !S.found[f] || !S.found[f].done) return;
      S.found[f] = null;
      render();
      const slot = el.found.children[f];
      if (slot) slot.classList.add('done');
    }, 450);
  }
  function afterMove() {
    render();
    if (S.left <= 0) {
      const bonus = S.moves * 5;
      S.score += bonus;
      render();
      S.busy = true;
      flash(`クリア！ 残り手数ボーナス +${bonus}`);
      setTimeout(() => { if (playing) nextLevel(); }, 1500);
      return;
    }
    if (S.moves <= 0) { setTimeout(gameOver, 400); }
  }

  function drawStock() {
    if (S.busy) return;
    S.sel = null;
    if (S.stock.length) {
      const c = S.stock.pop(); c.up = true; S.waste.push(c); sfx.flip();
    } else if (S.waste.length) {
      S.stock = S.waste.reverse().map(c => (c.up = false, c)); S.waste = []; sfx.pick();
    } else { sfx.bad(); return; }
    spend();
    afterMove();
  }

  function autoMove() {
    const cards = selCards();
    if (!cards) return false;
    // prefer a foundation slot with the same category, then an empty one (for category card)
    for (let f = 0; f < 4; f++) if (S.found[f] && !S.found[f].done && canFound(cards, f)) return moveToFound(f);
    if (cards[0].isCat) for (let f = 0; f < 4; f++) if (!S.found[f]) return moveToFound(f);
    for (let c = 0; c < 4; c++) if (S.cols[c].length && canCol(cards, c)) return moveToCol(c);
    if (!(S.sel.src === 'col' && S.sel.idx === 0)) for (let c = 0; c < 4; c++) if (!S.cols[c].length && canCol(cards, c)) return moveToCol(c);
    return false;
  }

  // ---------- input ----------
  function tapCol(c, idx) {
    if (!playing || S.busy) return;
    if (S.sel) {
      const same = S.sel.src === 'col' && S.sel.col === c;
      if (same && idx === S.sel.idx) { if (!autoMove()) { sfx.bad(); S.sel = null; render(); } return; }
      if (!same) {
        if (moveToCol(c)) return;
        // otherwise maybe select this card instead
      }
    }
    if (idx >= 0 && runFrom(c, idx)) { S.sel = { src: 'col', col: c, idx }; sfx.pick(); }
    else if (S.sel) { sfx.bad(); S.sel = null; }
    render();
  }
  function tapWaste() {
    if (!playing || S.busy || !S.waste.length) return;
    if (S.sel && S.sel.src === 'waste') { if (!autoMove()) { sfx.bad(); S.sel = null; render(); } return; }
    S.sel = { src: 'waste' }; sfx.pick(); render();
  }
  function tapFound(f) {
    if (!playing || S.busy) return;
    if (!S.sel) return;
    if (S.found[f] && S.found[f].done) return;
    if (!moveToFound(f)) { sfx.bad(); S.sel = null; render(); }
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
    if (S.score > best) {
      best = S.score; el.best.textContent = best;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* ignore */ }
    }
    // foundations
    el.found.innerHTML = '';
    S.found.forEach((slot, f) => {
      const d = document.createElement('div');
      d.className = 'slot fslot';
      if (!slot) d.textContent = 'なかまカードを置く';
      else {
        const c = cardEl({ cat: slot.cat, isCat: true, text: S.cats[slot.cat].name, up: true }, false);
        d.appendChild(c);
        const p = document.createElement('span'); p.className = 'prog'; p.textContent = `${slot.count}/${S.k}`; d.appendChild(p);
      }
      d.addEventListener('click', () => tapFound(f));
      el.found.appendChild(d);
    });
    // stock
    el.stock.innerHTML = '';
    if (S.stock.length) {
      const c = cardEl({ up: false, text: '' }, false); c.style.top = '0'; el.stock.appendChild(c);
      const n = document.createElement('span'); n.className = 'cnt'; n.textContent = S.stock.length; el.stock.appendChild(n);
    } else {
      const r = document.createElement('span'); r.className = 're'; r.textContent = S.waste.length ? '↻' : ''; el.stock.appendChild(r);
    }
    // waste
    el.waste.innerHTML = '';
    if (S.waste.length) {
      const c = cardEl(S.waste[S.waste.length - 1], S.sel && S.sel.src === 'waste'); c.style.top = '0'; el.waste.appendChild(c);
    }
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
        const selected = S.sel && S.sel.src === 'col' && S.sel.col === c && i >= S.sel.idx;
        const ce = cardEl(card, selected);
        ce.style.top = y + 'px';
        ce.style.zIndex = i + 1;
        ce.addEventListener('click', ev => { ev.stopPropagation(); tapCol(c, i); });
        d.appendChild(ce);
        y += card.up ? upOff : downOff;
      });
      d.addEventListener('click', () => tapCol(c, -1));
      el.tableau.appendChild(d);
    });
  }

  let msgT = 0;
  function flash(t) {
    el.msg.textContent = t; el.msg.classList.add('show');
    clearTimeout(msgT); msgT = setTimeout(() => el.msg.classList.remove('show'), 1100);
  }

  function start() {
    el.overlay.classList.add('hide');
    playing = true;
    newGame();
  }
  function gameOver() {
    if (!playing || S.moves > 0) return;
    playing = false;
    sfx.bad();
    el.ovTitle.textContent = 'ゲームオーバー';
    el.ovText.innerHTML = `手数がなくなった！<br>LEVEL <b class="hl">${S.level}</b>・スコア <b class="hl">${S.score}</b><br>ベスト ${best}`;
    el.start.textContent = 'もう一度あそぶ';
    el.overlay.classList.remove('hide');
  }

  el.stock.addEventListener('click', () => { if (playing) drawStock(); });
  el.waste.addEventListener('click', tapWaste);
  el.start.addEventListener('click', start);
  window.addEventListener('keydown', e => {
    if (!playing) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start(); } return; }
    if (e.key === ' ' || e.key === 'd' || e.key === 'D') { e.preventDefault(); drawStock(); }
    else if (e.key === 'Escape') { S.sel = null; render(); }
  });
  window.addEventListener('resize', () => render());
  if (/[?&]debug\b/.test(location.search)) window.__wordKin = { get S() { return S; } };
})();

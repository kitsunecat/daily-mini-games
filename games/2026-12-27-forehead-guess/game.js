(() => {
  'use strict';
  const WORDS = {
    '食べもの': ['カレーライス','おにぎり','ラーメン','すし','たこやき','ハンバーガー','オムライス','やきとり','ぎょうざ','ホットケーキ','ソフトクリーム','みそしる','からあげ','スパゲッティ','せんべい','ピザ','いちご大福','やきそば','かき氷','てんぷら','バナナ','とうもろこし','チョコレート','おでん','すきやき','ポップコーン','わたあめ','たまごやき','ドーナツ','メロンパン'],
    '動物': ['ゾウ','キリン','ペンギン','カンガルー','ライオン','ゴリラ','ウサギ','パンダ','ヘビ','カエル','タコ','フラミンゴ','ニワトリ','コアラ','ワニ','イルカ','ナマケモノ','カメ','ネコ','イヌ','クマ','サル','ブタ','ウマ','カニ','フクロウ','クジャク','ラッコ','カバ','リス'],
    'スポーツ': ['サッカー','野球','テニス','水泳','ボウリング','すもう','バスケットボール','スキー','卓球','ゴルフ','ボクシング','バレーボール','マラソン','柔道','スケート','なわとび','ドッジボール','アーチェリー','サーフィン','フェンシング','けん玉','つなひき','剣道','ラグビー','体操','カーリング','バドミントン','ヨガ','重量あげ','スノーボード'],
    'しごと': ['警察官','消防士','お医者さん','パン屋さん','先生','美容師','パイロット','コック','歌手','大工さん','郵便屋さん','宇宙飛行士','手品師','カメラマン','漁師','運転手','忍者','画家','歯医者さん','ダンサー','農家','探偵','指揮者','駅員さん','看護師','花屋さん','お笑い芸人','庭師','漫画家','すし職人'],
    'のりもの': ['自転車','新幹線','飛行機','ヘリコプター','消防車','救急車','船','ロケット','バス','タクシー','パトカー','スケートボード','気球','観覧車','ジェットコースター','潜水艦','一輪車','エスカレーター','エレベーター','ロープウェイ','トラクター','ショベルカー','人力車','馬車','ヨット','バイク','三輪車','そり','カヌー','モノレール'],
  };
  const CATS = [...Object.keys(WORDS), 'ミックス'];
  const $ = id => document.getElementById(id);
  const el = { time:$('time'), score:$('score'), best:$('best'), bar:$('timebar'), word:$('word'), cat:$('cat'), card:$('card'), flash:$('flash'),
    title:$('title'), ready:$('ready'), count:$('count'), over:$('over'), final:$('final'), newbest:$('newbest'), log:$('log'), play:$('play'), tilt:$('tilt') };

  let cat = 'ミックス', dur = 60, state = 'title', score = 0, left = 0, endAt = 0, deck = [], cur = null, history = [], lockUntil = 0, timerId = 0, lastBeep = -1;
  let best = 0, tiltOn = false, tiltArmed = true;
  try { best = parseInt(localStorage.getItem('forehead-guess-best') || '0', 10) || 0; } catch (e) {}
  el.best.textContent = best;

  // --- audio ---
  let ac = null;
  function tone(f, d = 0.12, type = 'sine', v = 0.15, delay = 0) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
    } catch (e) {}
  }
  const sOk = () => { tone(784, .1, 'triangle'); tone(1175, .18, 'triangle', .15, .08); };
  const sPass = () => tone(220, .2, 'sawtooth', .08);
  const sTick = () => tone(1000, .06, 'square', .06);
  const sEnd = () => { tone(523, .2, 'square', .1); tone(392, .2, 'square', .1, .2); tone(262, .4, 'square', .1, .4); };

  // --- menu ---
  function buildButtons(box, list, getSel, setSel, fmt) {
    box.innerHTML = '';
    list.forEach(v => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = fmt(v);
      if (v === getSel()) b.classList.add('sel');
      b.addEventListener('click', () => { setSel(v); [...box.children].forEach(c => c.classList.toggle('sel', c === b)); });
      box.appendChild(b);
    });
  }
  buildButtons($('cats'), CATS, () => cat, v => cat = v, v => v);
  buildButtons($('times'), [30, 60, 90], () => dur, v => { dur = v; el.time.textContent = v; }, v => v + '秒');

  el.tilt.addEventListener('click', async () => {
    if (!tiltOn && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try { if (await DeviceOrientationEvent.requestPermission() !== 'granted') return; } catch (e) { return; }
    }
    tiltOn = !tiltOn;
    el.tilt.textContent = '傾き操作：' + (tiltOn ? 'ON（うなずく＝正解／見上げる＝パス）' : 'OFF');
    el.tilt.classList.toggle('on', tiltOn);
  });
  window.addEventListener('deviceorientation', e => {
    if (!tiltOn || state !== 'play' || e.beta == null) return;
    const b = e.beta; // 画面を外に向けておでこに当てる: 立てて約90°
    if (tiltArmed) {
      if (b > 140) { tiltArmed = false; answer(true); }
      else if (b < 40) { tiltArmed = false; answer(false); }
    } else if (b > 65 && b < 115) tiltArmed = true;
  });

  // --- game ---
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function makeDeck() {
    const keys = cat === 'ミックス' ? Object.keys(WORDS) : [cat];
    return shuffle(keys.flatMap(k => WORDS[k].map(w => ({ w, k }))));
  }
  function show(p) { ['title','ready','over'].forEach(n => el[n].classList.toggle('hide', n !== p)); }

  function begin() {
    if (state === 'ready' || state === 'play') return;
    tone(0.0001, .01, 'sine', 0.0001); // iOS でオーディオを解錠
    state = 'ready'; score = 0; history = []; deck = makeDeck();
    el.score.textContent = 0; el.time.textContent = dur; el.bar.style.width = '100%'; el.bar.classList.remove('low');
    show('ready');
    let n = 3; el.count.textContent = n; sTick();
    const iv = setInterval(() => {
      n--;
      if (n > 0) { el.count.textContent = n; sTick(); }
      else { clearInterval(iv); tone(1320, .25, 'triangle'); startPlay(); }
    }, 800);
  }
  function startPlay() {
    state = 'play'; show(null); tiltArmed = true; lastBeep = -1;
    endAt = performance.now() + dur * 1000;
    next();
    lockUntil = performance.now() + 300;
    timerId = setInterval(tick, 100);
  }
  function next() {
    if (!deck.length) deck = makeDeck();
    cur = deck.pop();
    el.word.textContent = cur.w;
    el.cat.textContent = cur.k;
    const len = cur.w.length;
    el.word.style.fontSize = (len <= 4 ? 56 : len <= 6 ? 44 : len <= 8 ? 36 : 30) + 'px';
    el.card.classList.add('pop'); setTimeout(() => el.card.classList.remove('pop'), 150);
  }
  function tick() {
    left = Math.max(0, (endAt - performance.now()) / 1000);
    const s = Math.ceil(left);
    el.time.textContent = s;
    el.bar.style.width = (left / dur * 100) + '%';
    el.bar.classList.toggle('low', left <= 10);
    if (s <= 5 && s > 0 && s !== lastBeep) { lastBeep = s; sTick(); }
    if (left <= 0) finish();
  }
  function answer(ok) {
    if (state !== 'play') return;
    const now = performance.now();
    if (now < lockUntil) return;
    lockUntil = now + 550;
    history.push({ w: cur.w, ok });
    if (ok) { score++; el.score.textContent = score; sOk(); } else sPass();
    el.flash.className = ok ? 'ok' : 'pass';
    el.flash.textContent = ok ? '正解！' : 'パス';
    requestAnimationFrame(() => requestAnimationFrame(() => { el.flash.className = ''; }));
    setTimeout(() => { if (state === 'play') next(); }, 250);
    if (navigator.vibrate) try { navigator.vibrate(ok ? 40 : [20, 40, 20]); } catch (e) {}
  }
  function finish() {
    clearInterval(timerId); state = 'over'; sEnd();
    el.flash.className = ''; el.flash.textContent = '';
    el.final.textContent = score;
    let nb = false;
    if (score > best) { best = score; nb = score > 0; try { localStorage.setItem('forehead-guess-best', String(best)); } catch (e) {} }
    el.best.textContent = best;
    el.newbest.textContent = nb ? '★ ハイスコア更新！' : 'ベスト ' + best + ' 問';
    el.log.innerHTML = '';
    history.forEach(h => { const li = document.createElement('li'); li.className = h.ok ? 'o' : 'x'; li.textContent = (h.ok ? '○ ' : '× ') + h.w; el.log.appendChild(li); });
    if (!history.length) { const li = document.createElement('li'); li.textContent = '（お題なし）'; el.log.appendChild(li); }
    show('over');
  }

  el.play.addEventListener('pointerdown', e => {
    if (state !== 'play') return;
    const r = el.play.getBoundingClientRect();
    answer(e.clientX - r.left > r.width / 2);
  });
  $('start').addEventListener('click', begin);
  $('retry').addEventListener('click', begin);
  $('back').addEventListener('click', () => { state = 'title'; show('title'); });
  window.addEventListener('keydown', e => {
    if (state === 'play') {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); answer(true); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); answer(false); }
    } else if (e.key === 'Enter' && (state === 'title' || state === 'over')) { e.preventDefault(); begin(); }
  });
})();

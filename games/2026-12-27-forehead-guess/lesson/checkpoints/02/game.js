(() => {
  'use strict';
  const WORDS = {
    '食べもの': ['カレーライス','おにぎり','ラーメン','すし','たこやき','ハンバーガー','オムライス','やきとり','ぎょうざ','ホットケーキ','ソフトクリーム','みそしる','からあげ','スパゲッティ','せんべい','ピザ','いちご大福','やきそば','かき氷','てんぷら','バナナ','とうもろこし','チョコレート','おでん','すきやき','ポップコーン','わたあめ','たまごやき','ドーナツ','メロンパン'],
    '動物': ['ゾウ','キリン','ペンギン','カンガルー','ライオン','ゴリラ','ウサギ','パンダ','ヘビ','カエル','タコ','フラミンゴ','ニワトリ','コアラ','ワニ','イルカ','ナマケモノ','カメ','ネコ','イヌ','クマ','サル','ブタ','ウマ','カニ','フクロウ','クジャク','ラッコ','カバ','リス'],
    'スポーツ': ['サッカー','野球','テニス','水泳','ボウリング','すもう','バスケットボール','スキー','卓球','ゴルフ','ボクシング','バレーボール','マラソン','柔道','スケート','なわとび','ドッジボール','アーチェリー','サーフィン','フェンシング','けん玉','つなひき','剣道','ラグビー','体操','カーリング','バドミントン','ヨガ','重量あげ','スノーボード'],
    'しごと': ['警察官','消防士','お医者さん','パン屋さん','先生','美容師','パイロット','コック','歌手','大工さん','郵便屋さん','宇宙飛行士','手品師','カメラマン','漁師','運転手','忍者','画家','歯医者さん','ダンサー','農家','探偵','指揮者','駅員さん','看護師','花屋さん','お笑い芸人','庭師','漫画家','すし職人'],
    'のりもの': ['自転車','新幹線','飛行機','ヘリコプター','消防車','救急車','船','ロケット','バス','タクシー','パトカー','スケートボード','気球','観覧車','ジェットコースター','潜水艦','一輪車','エスカレーター','エレベーター','ロープウェイ','トラクター','ショベルカー','人力車','馬車','ヨット','バイク','三輪車','そり','カヌー','モノレール'],
  };
  const $ = id => document.getElementById(id);
  const el = { time:$('time'), score:$('score'), best:$('best'), bar:$('timebar'), word:$('word'), cat:$('cat'), card:$('card'), flash:$('flash'),
    title:$('title'), ready:$('ready'), count:$('count'), over:$('over'), final:$('final'), newbest:$('newbest'), log:$('log'), play:$('play'), tilt:$('tilt') };

  let cat = 'ミックス', deck = [], cur = null;

  // --- game ---
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function makeDeck() {
    const keys = cat === 'ミックス' ? Object.keys(WORDS) : [cat];
    return shuffle(keys.flatMap(k => WORDS[k].map(w => ({ w, k }))));
  }
  function show(p) { ['title','ready','over'].forEach(n => el[n].classList.toggle('hide', n !== p)); }

  function next() {
    if (!deck.length) deck = makeDeck();
    cur = deck.pop();
    el.word.textContent = cur.w;
    el.cat.textContent = cur.k;
    const len = cur.w.length;
    el.word.style.fontSize = (len <= 4 ? 56 : len <= 6 ? 44 : len <= 8 ? 36 : 30) + 'px';
    el.card.classList.add('pop'); setTimeout(() => el.card.classList.remove('pop'), 150);
  }

  el.play.addEventListener('pointerdown', () => next());
  $('start').addEventListener('click', () => { deck = makeDeck(); show(null); next(); });
})();

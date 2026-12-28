(() => {
  'use strict';
  // [年, できごと]（紀元前はマイナス。ごろ＝おおよその年）
  const EVENTS = [
    [-2560, 'ギザの大ピラミッドが完成（ごろ）'],
    [-221, '秦の始皇帝が中国を統一'],
    [-44, 'ユリウス・カエサルが暗殺される'],
    [57, '奴国の王が漢から金印をさずかる'],
    [239, '卑弥呼が魏に使いを送る'],
    [607, '法隆寺が建てられる'],
    [710, '都が平城京に移る'],
    [794, '都が平安京に移る'],
    [1185, '壇ノ浦の戦いで平氏がほろびる'],
    [1192, '源頼朝が征夷大将軍になる'],
    [1274, '元の大軍が九州にせめてくる（文永の役）'],
    [1338, '足利尊氏が征夷大将軍になる'],
    [1397, '足利義満が金閣を建てる'],
    [1450, 'グーテンベルクが活版印刷を発明（ごろ）'],
    [1492, 'コロンブスがアメリカ大陸に到達'],
    [1517, 'ルターが宗教改革をはじめる'],
    [1543, '種子島に鉄砲が伝わる'],
    [1582, '本能寺の変がおこる'],
    [1600, '関ヶ原の戦い'],
    [1603, '徳川家康が江戸幕府をひらく'],
    [1610, 'ガリレオが望遠鏡で木星の衛星を見つける'],
    [1687, 'ニュートンが『プリンキピア』を出版'],
    [1752, 'フランクリンが凧で雷の実験'],
    [1774, '杉田玄白らが『解体新書』を出版'],
    [1776, 'アメリカ独立宣言'],
    [1789, 'フランス革命がはじまる'],
    [1804, 'ナポレオンが皇帝になる'],
    [1825, 'イギリスで世界初の公共鉄道が開業'],
    [1853, 'ペリーが浦賀に来航'],
    [1859, 'ダーウィンが『種の起源』を出版'],
    [1867, '大政奉還'],
    [1868, '元号が明治になる'],
    [1872, '新橋〜横浜に日本初の鉄道が開業'],
    [1876, 'ベルが電話の特許をとる'],
    [1879, 'エジソンが長くもつ白熱電球を完成'],
    [1889, 'パリのエッフェル塔が完成'],
    [1894, '日清戦争がはじまる'],
    [1895, 'レントゲンがX線を発見'],
    [1896, '第1回近代オリンピック（アテネ）'],
    [1903, 'ライト兄弟が動力飛行に成功'],
    [1905, 'アインシュタインが特殊相対性理論を発表'],
    [1912, 'タイタニック号が沈没'],
    [1914, '第一次世界大戦がはじまる'],
    [1927, 'リンドバーグが大西洋を単独無着陸横断'],
    [1928, 'フレミングがペニシリンを発見'],
    [1939, '第二次世界大戦がはじまる'],
    [1946, '日本国憲法が公布される'],
    [1953, '日本でテレビの本放送がはじまる'],
    [1955, 'アメリカでディズニーランドが開園'],
    [1956, '日本が国際連合に加盟'],
    [1958, '東京タワーが完成'],
    [1961, 'ガガーリンが人類初の宇宙飛行'],
    [1964, '東海道新幹線が開業'],
    [1969, 'アポロ11号が月に着陸'],
    [1970, '大阪で日本万国博覧会がひらかれる'],
    [1972, '沖縄が日本に返還される'],
    [1983, '東京ディズニーランドが開園'],
    [1989, 'ベルリンの壁がこわされる'],
    [1991, 'ソビエト連邦が解体する'],
    [1995, 'Windows 95 が発売される'],
    [1998, '長野冬季オリンピック'],
    [2002, '日韓共同開催のサッカーW杯'],
    [2007, '初代 iPhone が発売される'],
    [2012, '東京スカイツリーが開業'],
    [2019, '元号が令和になる'],
    [2021, '東京オリンピック（1年延期で開催）']
  ];
  const KEY = 'dmg-year-line-best';
  const $ = id => document.getElementById(id);
  const lineEl = $('line'), evEl = $('ev'), cardEl = $('card'), bar = $('timebar'), toast = $('toast');
  let best = 0;
  try { best = parseInt(localStorage.getItem(KEY), 10) || 0; } catch (e) {}
  $('best').textContent = best;

  let pool, line, cur, score, lives, streak, placed, limit, left, playing, busy, cursor, lastT, raf;

  // ---- 効果音 ----
  let ac = null;
  function beep(f, d, type = 'sine', v = .15, slide = 0) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.linearRampToValueAtTime(f + slide, t + d);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
    } catch (e) {}
  }
  const sOk = () => { beep(660, .12, 'triangle'); setTimeout(() => beep(990, .18, 'triangle'), 90); };
  const sNg = () => beep(220, .35, 'sawtooth', .12, -90);

  const fmt = y => y < 0 ? '前' + (-y) : String(y);

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function hud() {
    $('score').textContent = score;
    $('life').textContent = '♥'.repeat(lives) + '♡'.repeat(3 - lives);
    $('count').textContent = placed + ' まい';
    $('streak').textContent = streak >= 2 ? streak + ' れんぞく！' : '';
  }

  function render(newIdx, cls) {
    lineEl.innerHTML = '';
    const slots = [];
    const addSlot = i => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'slot'; b.textContent = '＋ ここに入れる';
      b.dataset.i = i; b.disabled = !playing || busy;
      b.addEventListener('click', () => place(i));
      lineEl.appendChild(b); slots.push(b);
    };
    let newEl = null;
    line.forEach((e, i) => {
      addSlot(i);
      const li = document.createElement('li');
      li.className = 'ev';
      li.innerHTML = '<span class="y"></span><span class="t"></span>';
      li.firstChild.textContent = fmt(e[0]);
      li.lastChild.textContent = e[1];
      if (i === newIdx) { li.classList.add('new', cls); newEl = li; }
      lineEl.appendChild(li);
    });
    addSlot(line.length);
    if (playing && !busy) {
      cursor = Math.min(cursor, line.length);
      slots[cursor].classList.add('cur');
    }
    if (newEl) newEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function moveCursor(d) {
    if (!playing || busy) return;
    cursor = Math.max(0, Math.min(line.length, cursor + d));
    const slots = lineEl.querySelectorAll('.slot');
    slots.forEach((s, i) => s.classList.toggle('cur', i === cursor));
    slots[cursor].scrollIntoView({ block: 'nearest' });
  }

  function showToast(text, cls) {
    toast.textContent = text; toast.className = 'show ' + cls;
    clearTimeout(showToast.t);
    showToast.t = setTimeout(() => { toast.className = cls; }, 700);
  }

  function nextCard() {
    if (!pool.length) { finish(true); return; }
    cur = pool.pop();
    evEl.textContent = cur[1];
    cardEl.classList.add('pop'); setTimeout(() => cardEl.classList.remove('pop'), 150);
    limit = Math.max(8, 15 - placed * 0.25);
    left = limit;
    busy = false;
    render(-1);
  }

  function insertPos(y) {
    let i = 0;
    while (i < line.length && line[i][0] <= y) i++;
    return i;
  }

  function place(i) {
    if (!playing || busy) return;
    busy = true;
    const y = cur[0];
    const lo = i > 0 ? line[i - 1][0] : -Infinity;
    const hi = i >= 0 && i < line.length ? line[i][0] : Infinity;
    const ok = i >= 0 && lo <= y && y <= hi;
    let idx;
    if (ok) {
      line.splice(i, 0, cur); idx = i;
      streak++; placed++;
      const gain = Math.round((100 + Math.ceil(left) * 10) * Math.min(2, 1 + (streak - 1) * 0.1));
      score += gain;
      sOk(); showToast('+' + gain, 'ok');
      cursor = i;
    } else {
      idx = insertPos(y); line.splice(idx, 0, cur);
      streak = 0; lives--;
      sNg(); showToast(i < 0 ? '時間切れ！ ' + fmt(y) + '年' : 'ざんねん… ' + fmt(y) + '年', 'ng');
      if (navigator.vibrate) try { navigator.vibrate(80); } catch (e) {}
    }
    hud();
    render(idx, ok ? 'good' : 'bad');
    evEl.textContent = cur[1] + '（' + fmt(y) + '年）';
    setTimeout(() => {
      if (lives <= 0) finish(false); else nextCard();
    }, ok ? 800 : 1500);
  }

  function loop(t) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(.1, (t - lastT) / 1000); lastT = t;
    if (!playing || busy) return;
    left -= dt;
    bar.style.width = Math.max(0, left / limit * 100) + '%';
    bar.classList.toggle('low', left < 4);
    if (left <= 0) place(-1);
  }

  function start() {
    pool = shuffle(EVENTS.slice());
    line = [pool.pop()];
    score = 0; lives = 3; streak = 0; placed = 0; cursor = 0;
    playing = true;
    $('title').classList.add('hide'); $('over').classList.add('hide');
    hud(); nextCard();
    beep(520, .1, 'triangle');
    lastT = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }

  function finish(clear) {
    playing = false; busy = true;
    render(-1);
    $('final').textContent = score;
    document.querySelector('#over .lead').textContent = clear ? 'ぜんぶならべた！' : 'ゲームオーバー';
    $('placed').textContent = '正しくならべたカード：' + placed + ' まい';
    let nb = '';
    if (score > best) {
      best = score; nb = 'ハイスコア更新！';
      try { localStorage.setItem(KEY, best); } catch (e) {}
      $('best').textContent = best;
    }
    $('newbest').textContent = nb;
    setTimeout(() => $('over').classList.remove('hide'), 600);
  }

  $('start').addEventListener('click', start);
  $('retry').addEventListener('click', start);
  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp') { e.preventDefault(); moveCursor(-1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); moveCursor(1); }
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!playing && !$('title').classList.contains('hide')) start();
      else if (!playing && !$('over').classList.contains('hide')) start();
      else place(cursor);
    }
  });

  // タイトル背景用に見本の年表を出しておく
  line = [EVENTS[19], EVENTS[31], EVENTS[53]]; playing = false; busy = true; cursor = 0;
  render(-1);
})();

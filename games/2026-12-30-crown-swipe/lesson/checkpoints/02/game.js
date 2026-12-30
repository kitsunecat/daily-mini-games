(() => {
  'use strict';
  const NAMES = ['民', '兵', '金', '食'];

  const $ = id => document.getElementById(id);
  const meters = [...document.querySelectorAll('.meter')];
  let stats, days, playing = false;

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

  function start() {
    stats = [50, 50, 50, 50]; days = 0; playing = true;
    $('overlay').classList.add('hide');
    $('days').textContent = '0日';
    renderMeters();
  }

  // --- 入力 ---
  $('start').addEventListener('click', start);

  // タイトル用の絵
  stats = [50, 50, 50, 50]; renderMeters();
})();

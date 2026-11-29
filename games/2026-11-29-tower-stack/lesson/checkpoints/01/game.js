(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const $score = document.getElementById('score');
  const $combo = document.getElementById('combo');
  const $best = document.getElementById('best');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');
  const toast = document.getElementById('toast');

  // ---- 状態 ----
  let state = 'title';   // title | play | over

  // ---- 開始とゲームオーバー ----
  function start() {
    state = 'play';
    overlay.classList.add('hide');
  }

  // ---- 入力 ----
  window.addEventListener('keydown', e => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat) return;
    if (state === 'play') { /* ステップ4でブロックを止める */ }
    else if (!overlay.classList.contains('hide')) start();
  });
  startBtn.addEventListener('click', start);
})();

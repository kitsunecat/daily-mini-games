(() => {
  'use strict';

  // ---- 要素 ----
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const comboEl = document.getElementById('combo');

  function startGame() {
    overlay.classList.add('hide');
  }

  // ---- 入力 ----
  startBtn.addEventListener('click', (e) => { e.stopPropagation(); startGame(); });
})();

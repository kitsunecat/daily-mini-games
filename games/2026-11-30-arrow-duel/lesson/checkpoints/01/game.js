(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stageEl = document.getElementById('stage');
  const scoreEl = document.getElementById('score');
  const stageNoEl = document.getElementById('stage-no');
  const bestEl = document.getElementById('best');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');
  const toastEl = document.getElementById('toast');

  let state = 'title'; // title, aim, fly, enemyAim, clear, over

  // ---- 進行 ----
  function startGame() {
    overlay.classList.add('hide');
  }

  // ---- 入力 ----
  window.addEventListener('keydown', e => {
    if (!overlay.classList.contains('hide')) {
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); startGame(); }
      return;
    }
  });

  startBtn.addEventListener('click', startGame);
})();

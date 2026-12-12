(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const $score = document.getElementById('score');
  const $best = document.getElementById('best');
  const $lives = document.getElementById('lives');
  const $toast = document.getElementById('toast');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');

  // ---------- state ----------
  let state = 'title';

  function start() {
    state = 'play'; overlay.classList.add('hide');
  }

  // ---------- input ----------
  startBtn.addEventListener('click', start);
})();

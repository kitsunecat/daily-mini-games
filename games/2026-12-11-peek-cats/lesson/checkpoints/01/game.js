(() => {
  'use strict';

  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stageEl = document.getElementById('stage');
  const scoreEl = document.getElementById('score');
  const stageNoEl = document.getElementById('stage-no');
  const timeEl = document.getElementById('time');
  const bestEl = document.getElementById('best');
  const foundEl = document.getElementById('found');
  const hintBtn = document.getElementById('hint');
  const hintLeftEl = document.getElementById('hint-left');
  const msgEl = document.getElementById('msg');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');

  // ---------- state ----------
  let running = false;

  // ---------- game flow ----------
  function startGame() {
    running = true;
    overlay.classList.add('hide');
  }

  // ---------- input ----------
  startBtn.addEventListener('click', (e) => { e.preventDefault(); startGame(); });
})();

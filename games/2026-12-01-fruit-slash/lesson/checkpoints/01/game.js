(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');
  const scoreEl = document.getElementById('score');
  const lifeEl = document.getElementById('life');
  const bestEl = document.getElementById('best');
  const toastEl = document.getElementById('toast');

  let state = 'title';

  function start() {
    state = 'play';
    overlay.classList.add('hide');
  }

  startBtn.addEventListener('click', start);
  window.addEventListener('keydown', e => {
    if ((e.code === 'Space' || e.code === 'Enter') && state !== 'play') { e.preventDefault(); start(); }
  });
})();

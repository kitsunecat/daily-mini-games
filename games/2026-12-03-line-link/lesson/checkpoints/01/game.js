(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const scoreEl = $('score'), timeEl = $('time'), bestEl = $('best');
  const levelEl = $('level'), fillEl = $('fill'), toastEl = $('toast');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');

  let state = 'title';

  // ---------- input ----------
  startBtn.addEventListener('click', start);

  // ---------- flow ----------
  function start() {
    state = 'play';
    overlay.classList.add('hide');
  }
})();

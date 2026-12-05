(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const scoreEl = $('score'), timeEl = $('time'), bestEl = $('best');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start'), toast = $('toast');

  function start() {
    overlay.classList.add('hide');
  }

  startBtn.addEventListener('click', start);
})();

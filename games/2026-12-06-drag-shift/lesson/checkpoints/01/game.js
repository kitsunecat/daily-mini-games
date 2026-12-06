(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const roundEl = $('round'), scoreEl = $('score'), bestEl = $('best');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');

  startBtn.addEventListener('click', () => {
    overlay.classList.add('hide');
  });
})();

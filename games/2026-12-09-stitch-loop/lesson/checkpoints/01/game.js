(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start'), msgEl = $('msg');

  let state = 'title';

  function startGame() {
    state = 'play';
    overlay.classList.add('hide');
  }

  // ---------- input ----------
  startBtn.addEventListener('click', startGame);
})();

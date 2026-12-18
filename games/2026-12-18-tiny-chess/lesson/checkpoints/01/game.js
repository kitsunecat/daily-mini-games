(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const overlay = $('overlay'), startBtn = $('start');

  startBtn.addEventListener('click', () => {
    overlay.classList.add('hide');
  });
})();

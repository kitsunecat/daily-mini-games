(() => {
  'use strict';
  const overlay = document.getElementById('overlay');
  document.getElementById('start').addEventListener('click', () => {
    overlay.classList.add('hide');
  });
})();

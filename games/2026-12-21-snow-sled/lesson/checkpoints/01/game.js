(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const overlay = $('overlay');

  overlay.addEventListener('click', () => {
    overlay.classList.add('hide');
  });
})();

(() => {
  'use strict';
  const overlay = document.getElementById('overlay');
  const el = id => document.getElementById(id);

  function start() {
    overlay.classList.add('hide');
  }

  el('start').addEventListener('click', start);
})();

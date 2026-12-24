(() => {
  'use strict';
  const overlay = document.getElementById('overlay');

  function startGame() {
    hideOverlay();
  }

  function hideOverlay() { overlay.classList.add('hide'); }

  overlay.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'start') startGame();
  });
})();

(() => {
  'use strict';

  // ---------- DOM ----------
  const $ = id => document.getElementById(id);
  const overlay = $('overlay');

  // ---------- パネル ----------
  function hidePanel() { overlay.classList.add('hide'); }
  function startGame() { hidePanel(); }
  $('start').addEventListener('click', startGame);
})();

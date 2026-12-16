(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);

  function newGame() {
    $('overlay').classList.add('hide');
  }

  // ---------- 開始 ----------
  $('start').addEventListener('click', newGame);
})();

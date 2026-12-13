(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = { score: $('score'), level: $('level'), moves: $('moves'), best: $('best'), found: $('found'), stock: $('stock'), waste: $('waste'), tableau: $('tableau'), left: $('left'), msg: $('msg'), overlay: $('overlay'), ovTitle: $('ov-title'), ovText: $('ov-text'), start: $('start'), table: $('table') };

  let S = null; // game state
  let playing = false;

  function start() {
    el.overlay.classList.add('hide');
    playing = true;
  }

  el.start.addEventListener('click', start);
})();

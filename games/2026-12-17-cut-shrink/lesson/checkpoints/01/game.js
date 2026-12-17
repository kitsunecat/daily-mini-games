(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ui = {
    stage: $('stage-no'), score: $('score'), best: $('best'), bar: $('areabar'), mark: $('goalmark'),
    pct: $('areapct'), goal: $('goal'), cuts: $('cuts'), lives: $('lives'), msg: $('msg'),
    overlay: $('overlay'), ovTitle: $('ov-title'), ovText: $('ov-text'), start: $('start')
  };

  function startGame() {
    ui.overlay.classList.add('hide');
  }

  // ---------- input ----------
  ui.start.addEventListener('click', startGame);
})();

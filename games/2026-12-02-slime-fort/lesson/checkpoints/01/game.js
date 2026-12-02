(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const stage = $('stage');
  const ui = {
    wave: $('wave'), coin: $('coin'), life: $('life'), score: $('score'),
    overlay: $('overlay'), ovTitle: $('ov-title'), ovText: $('ov-text'), ovBest: $('ov-best'),
    start: $('start'), go: $('go'), shop: $('shop'), info: $('info'), infoText: $('info-text'),
    up: $('up'), sell: $('sell'), close: $('close'), toast: $('toast'),
    tw: [...document.querySelectorAll('.tw')],
  };

  // ---- 状態 ----
  let running = false;

  // ---- 入力 ----
  ui.start.addEventListener('click', start);

  function start() {
    running = true; ui.overlay.classList.add('hide');
  }
})();

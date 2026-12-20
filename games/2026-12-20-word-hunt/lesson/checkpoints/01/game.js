(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ui = {
    stage: $('stage'), score: $('score'), best: $('best'), theme: $('theme'),
    time: $('time'), bar: $('timebar'), words: $('words'), hint: $('hint'),
    overlay: $('overlay'), ovTitle: $('ov-title'), ovText: $('ov-text'), start: $('start'),
    toast: $('toast'), wrap: $('wrap'),
  };

  ui.start.addEventListener('click', () => {
    ui.overlay.classList.add('hide');
  });
})();

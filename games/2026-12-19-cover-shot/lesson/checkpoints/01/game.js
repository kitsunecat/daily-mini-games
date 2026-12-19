(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ui = {
    wave: $('wave'), score: $('score'), best: $('best'), hp: $('hp'), remain: $('remain'),
    ammo: $('ammo'), status: $('status'), overlay: $('overlay'), title: $('ov-title'),
    text: $('ov-text'), start: $('start')
  };

  ui.start.addEventListener('click', () => {
    ui.overlay.classList.add('hide');
  });
})();

(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = {
    round: $('round'), score: $('score'), best: $('best'), target: $('target'), now: $('now'), bar: $('barfill'),
    hands: $('hands'), discards: $('discards'), deckn: $('deckn'), charms: $('charms'), pvName: $('pv-name'),
    pvChips: $('pv-chips'), pvMult: $('pv-mult'), hand: $('hand'), sort: $('sort'), discard: $('discard'), play: $('play'),
    msg: $('msg'), shop: $('shop'), offers: $('offers'), skip: $('skip'), overlay: $('overlay'), ovTitle: $('ov-title'),
    ovText: $('ov-text'), start: $('start'), table: $('hands-table'),
  };

  let playing = false;

  function start() {
    el.overlay.classList.add('hide');
    el.shop.classList.add('hide');
    playing = true;
  }

  el.start.addEventListener('click', start);
})();

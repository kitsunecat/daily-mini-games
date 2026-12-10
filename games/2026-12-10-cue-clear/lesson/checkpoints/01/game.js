(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const $ = id => document.getElementById(id);
  const scoreEl = $('score'), bestEl = $('best'), rackEl = $('rack'), lifeEl = $('life');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start'), msgEl = $('msg');

  let state = 'title'; // title | aim | roll | over

  function startGame() {
    overlay.classList.add('hide');
    state = 'aim';
  }
  startBtn.addEventListener('click', e => { e.stopPropagation(); startGame(); });
})();

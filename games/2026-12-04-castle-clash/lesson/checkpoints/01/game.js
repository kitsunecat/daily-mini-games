(() => {
  'use strict';
  // ---- DOM ----
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d'), stage = $('stage');
  const elScore = $('score'), elTime = $('time'), elBest = $('best'), elRound = $('round'), elCrowns = $('crowns');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), startBtn = $('start');
  const handEl = $('hand'), nextEl = $('next-card'), elixFill = $('elixir-fill'), elixNum = $('elixir-num'), toastEl = $('toast');

  // ---- 状態 ----
  let state = 'title'; // title | play | between | over

  function start() {
    if (state === 'play') return;
    state = 'play';
    overlay.classList.add('hide');
  }

  // ---- 入力 ----
  startBtn.addEventListener('click', start);
  window.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && state !== 'play') { e.preventDefault(); start(); return; }
  });
})();

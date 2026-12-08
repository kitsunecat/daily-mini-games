(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const elAlive = $('alive'), elKills = $('kills'), elScore = $('score'), elBest = $('best');
  const overlay = $('overlay'), ovTitle = $('ov-title'), ovText = $('ov-text'), btn = $('start'), msgEl = $('msg');

  let state = 'title';

  // ===== 入力 =====
  btn.addEventListener('click', start);

  function start() {
    overlay.classList.add('hide'); state = 'play';
  }
})();

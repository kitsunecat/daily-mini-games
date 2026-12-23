(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var overlay = $('overlay'), btn = $('start');

  function startGame() {
    overlay.classList.add('hide');
  }
  btn.addEventListener('click', startGame);
})();

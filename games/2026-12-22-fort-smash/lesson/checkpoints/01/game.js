(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var overlay = $('overlay'), btn = $('start');

  btn.addEventListener('click', function () {
    overlay.classList.add('hide');
  });
})();

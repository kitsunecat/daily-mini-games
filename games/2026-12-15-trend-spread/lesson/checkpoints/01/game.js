(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);

  function start() {
    $('overlay').classList.add('hide');
  }

  $('start').addEventListener('click', start);
})();

(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = { title:$('title') };

  $('start').addEventListener('click', () => { el.title.classList.add('hide'); });
})();

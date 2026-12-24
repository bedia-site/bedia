/* Bédia: o site abre sempre em modo claro. O escuro só se a pessoa o escolher. */
(function () {
  var tema = 'light';
  try { if (localStorage.getItem('bedia:theme') === 'dark') tema = 'dark'; } catch (e) {}
  document.documentElement.dataset.theme = tema;

  /* esconde imagens que não carregam (a segurança do site bloqueia o onerror no HTML) */
  document.addEventListener('error', function (e) {
    var el = e.target;
    if (el.tagName === 'IMG' && el.hasAttribute('onerror')) el.hidden = true;
  }, true);
})();
/* Sem zoom de pinça nem de toque duplo no app (iPhone ignora user-scalable=no). */
    (function () {
      var bloq = function (e) { e.preventDefault(); };
      document.addEventListener('gesturestart', bloq, { passive: false });
      document.addEventListener('gesturechange', bloq, { passive: false });
      document.addEventListener('gestureend', bloq, { passive: false });
      document.addEventListener('touchmove', function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
      var ultimo = 0;
      document.addEventListener('touchend', function (e) {
        var agora = Date.now();
        if (agora - ultimo < 300 && !(e.target.closest && e.target.closest('input,textarea,select,[contenteditable]'))) e.preventDefault();
        ultimo = agora;
      }, { passive: false });
    })();
/* olho da senha do login (antes era onclick inline; CSP sem unsafe-inline) */
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('.senha-olho');
  if (!b) return;
  var i = document.getElementById('login-senha');
  if (!i) return;
  var v = i.type === 'password';
  i.type = v ? 'text' : 'password';
  b.setAttribute('aria-label', v ? 'Esconder senha' : 'Mostrar senha');
  b.classList.toggle('on', v);
  i.focus();
});

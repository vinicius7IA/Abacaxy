/* ==========================================================================
   videos.js — vídeos automáticos do Caxy sem o botão de play do iPhone.
   No iOS em Modo de Pouca Energia (e em alguns navegadores) o autoplay é
   bloqueado e aparece um botão de play gigante por cima do vídeo.
   Solução: cada <video autoplay> ganha por cima a foto oficial (o poster).
   A foto só some quando o vídeo começa a tocar de verdade; se ele nunca
   tocar, a foto continua lá e o botão de play fica escondido atrás dela.
   Vale também para vídeos criados depois (MutationObserver).
   ========================================================================== */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;

  var css = document.createElement('style');
  css.textContent =
    '.vcapa{position:relative;overflow:hidden}' +
    '.vcapa>video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit;margin:0;box-shadow:none;background:#000}' +
    '.vcapa>img.vcapa-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit;margin:0;z-index:1;pointer-events:none;transition:opacity .35s ease}' +
    '.vcapa.tocando>img.vcapa-img{opacity:0}' +
    'video::-webkit-media-controls-start-playback-button,video::-webkit-media-controls-overlay-play-button{display:none!important;-webkit-appearance:none}';
  document.head.appendChild(css);

  function preparar(v) {
    if (v.__vcapa || !v.hasAttribute('autoplay')) return;
    var poster = v.getAttribute('poster');
    if (!poster || !v.parentNode) return;
    v.__vcapa = true;
    var estilo = window.getComputedStyle(v);
    var caixa = document.createElement('span');
    caixa.className = 'vcapa ' + v.className;
    if (v.getAttribute('aria-label')) { caixa.setAttribute('role', 'img'); caixa.setAttribute('aria-label', v.getAttribute('aria-label')); }
    if (v.getAttribute('aria-hidden')) caixa.setAttribute('aria-hidden', v.getAttribute('aria-hidden'));
    if (estilo.display === 'inline') caixa.style.display = 'inline-block';
    if (estilo.position !== 'static' && estilo.position !== 'relative') caixa.style.position = estilo.position;
    var img = document.createElement('img');
    img.className = 'vcapa-img'; img.src = poster; img.alt = ''; img.setAttribute('aria-hidden', 'true');
    v.parentNode.insertBefore(caixa, v);
    caixa.appendChild(v); caixa.appendChild(img);
    v.removeAttribute('class'); v.removeAttribute('poster');
    v.setAttribute('aria-hidden', 'true'); v.setAttribute('disablepictureinpicture', ''); v.setAttribute('disableremoteplayback', '');
    v.muted = true; v.playsInline = true;
    var marcar = function () { if (!v.paused && v.currentTime > 0) caixa.classList.add('tocando'); };
    v.addEventListener('playing', function () { setTimeout(marcar, 60); });
    v.addEventListener('timeupdate', marcar);
    v.addEventListener('ended', function () { /* fica no último quadro (vídeo sem loop) */ });
    var p = v.play && v.play();
    if (p && p.catch) p.catch(function () { /* bloqueado: a foto continua por cima */ });
  }

  function varrer(raiz) {
    if (!raiz || !raiz.querySelectorAll) return;
    if (raiz.tagName === 'VIDEO') preparar(raiz);
    var lista = raiz.querySelectorAll('video[autoplay]');
    for (var i = 0; i < lista.length; i++) preparar(lista[i]);
  }

  function iniciar() {
    varrer(document.body);
    new MutationObserver(function (muds) {
      muds.forEach(function (m) { for (var i = 0; i < m.addedNodes.length; i++) varrer(m.addedNodes[i]); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();

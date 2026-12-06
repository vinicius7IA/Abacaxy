/* biblioteca.js — #/biblioteca · Vídeos, fotos do Baxi, Brand e pastas. */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var esc = A.utils.escapeHtml;
  var aba = 'videos';
  var CORES = [['#A3E635', 'Verde principal'], ['#0B0F14', 'Preto principal'], ['#161B22', 'Cinza escuro'], ['#FFFFFF', 'Branco'], ['#7C3AED', 'Roxo secundário'], ['#FFD23F', 'Amarelo']];
  var FOTOS = [['baxi-head.png', 'Baxi — rosto (avatar)'], ['baxi-corpo.png', 'Baxi — corpo inteiro'], ['painel-desktop.png', 'Painel — desktop'], ['painel-mobile.png', 'Painel — celular'], ['favicon.png', 'Favicon']];

  function videos() {
    var b = ((A.data['producao-extra'] || {}).biblioteca) || [];
    if (!b.length) return '<div class="empty-state"><h3>Nenhum vídeo publicado</h3><p>Os vídeos publicados aparecem aqui.</p></div>';
    return '<div class="media-grid">' + b.map(function (v) {
      var th = v.youtube_id ? '<img src="https://i.ytimg.com/vi/' + esc(v.youtube_id) + '/hqdefault.jpg" alt="" loading="lazy" onerror="this.remove()">' : '';
      return '<a class="media" href="' + esc(v.url_original) + '" target="_blank" rel="noopener"><div class="media-th"><span>' + esc((v.titulo || '?').charAt(0)) + '</span>' + th + '</div><b>' + esc(v.titulo) + '</b><small>' + esc(v.plataforma || '') + ' · ' + esc(v.duracao || '') + '</small></a>';
    }).join('') + '</div>';
  }
  function fotos() {
    return '<div class="media-grid">' + FOTOS.map(function (f) {
      return '<div class="media"><div class="media-th fit"><img src="assets/img/' + f[0] + '" alt="' + esc(f[1]) + '" loading="lazy"></div><b>' + esc(f[1]) + '</b><a class="btn btn-secondary btn-sm" href="assets/img/' + f[0] + '" download>Baixar</a></div>';
    }).join('') + '</div><p class="caption mt-4">Para enviar novas fotos e vídeos do Baxi, coloque os arquivos em <code>assets/img/</code> ou na pasta do Drive configurada em Conta.</p>';
  }
  function brand() {
    return '<div class="grid grid-2"><div class="card"><h3 class="card-title">Logo e mascote</h3><div class="brand-row"><div class="brand-tile dark"><span class="bl">Abacaxy</span></div><div class="brand-tile"><img src="assets/img/baxi-head.png" alt="Baxi"></div></div><p class="caption mt-2">Use sempre o Baxi para representar a marca. Não alterar cores, distorcer ou aplicar efeitos exagerados.</p></div>' +
      '<div class="card"><h3 class="card-title">Cores oficiais</h3><div class="swatches">' + CORES.map(function (c) { return '<button type="button" class="sw" data-cor="' + c[0] + '"><i style="background:' + c[0] + '"></i><b>' + c[0] + '</b><small>' + c[1] + '</small></button>'; }).join('') + '</div></div>' +
      '<div class="card"><h3 class="card-title">Tipografia</h3><p style="font-size:28px;font-weight:800;letter-spacing:-.04em">Satoshi Bold</p><p class="caption">Logo · tracking −2%. Títulos: General Sans Semibold. Corpo: Inter Regular (usada no painel).</p></div>' +
      '<div class="card"><h3 class="card-title">Manuais</h3><div class="attn-list"><a class="attn" href="brand-book.html" target="_blank" rel="noopener"><div class="ico" style="background:var(--brand)"></div><div><b>Brand Book dos canais (YouTube)</b><span>Identidade de cada canal dark</span></div></a><a class="attn" href="docs/brand-book.md" target="_blank" rel="noopener"><div class="ico" style="background:var(--brand)"></div><div><b>Brand Book — versão texto</b><span>docs/brand-book.md</span></div></a></div></div></div>';
  }
  function pastas() {
    var drive = ''; try { drive = localStorage.getItem('abacaxy_drive') || ''; } catch (e) {}
    var pasta = function (n, d) { return '<div class="folder"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg><div><b>' + n + '</b><small>' + d + '</small></div></div>'; };
    return '<div class="folders">' + pasta('Vídeos', 'Publicados e em produção') + pasta('Fotos do Baxi', 'assets/img') + pasta('Brand', 'Cores, logo, tipografia') + pasta('Thumbnails', 'Por canal') + pasta('Áudios', 'TTS dos episódios') + '</div>' +
      '<div class="card mt-4"><h3 class="card-title">Pasta do Google Drive</h3>' + (drive ? '<p class="mt-2"><a href="' + esc(drive) + '" target="_blank" rel="noopener">' + esc(drive) + '</a></p>' : '<p class="caption mt-2">Nenhuma pasta vinculada. Configure o link em Conta e configurações.</p>') + '</div>';
  }
  function render(params, mount) {
    var tabs = [['videos', 'Vídeos'], ['fotos', 'Fotos e Baxi'], ['brand', 'Brand'], ['pastas', 'Pastas']];
    var corpo = aba === 'videos' ? videos() : aba === 'fotos' ? fotos() : aba === 'brand' ? brand() : pastas();
    mount.innerHTML = '<div class="page-bar"><h1 class="page-title">Biblioteca e Brand</h1></div><div class="tabs" role="tablist">' + tabs.map(function (t) { return '<button role="tab" type="button" data-aba="' + t[0] + '" aria-selected="' + (aba === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div><div class="mt-4">' + corpo + '</div>';
    mount.querySelectorAll('[data-aba]').forEach(function (b) { b.addEventListener('click', function () { aba = b.getAttribute('data-aba'); render(params, mount); }); });
    mount.querySelectorAll('.sw').forEach(function (b) { b.addEventListener('click', function () { if (navigator.clipboard) navigator.clipboard.writeText(b.getAttribute('data-cor')); b.classList.add('ok'); setTimeout(function () { b.classList.remove('ok'); }, 900); }); });
  }
  A.registerPage({ id: 'biblioteca', rota: '/biblioteca', titulo: 'Biblioteca e Brand', data: ['producao-extra', 'episodios', 'canais'], render: render });
})();

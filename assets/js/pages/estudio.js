/* estudio.js · #/estudio · O estúdio: os vídeos que estão sendo feitos agora, cada um na sua mesa,
   com a etapa em que está e o que já ficou pronto. Só dados reais do quadro de Produção (episodios):
   sem capa ainda = mostra a etapa sendo gerada, nunca uma imagem inventada. */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var esc = A.utils.escapeHtml;
  var LIMITE = 24;

  function eps() { return (A.data.episodios && A.data.episodios.episodios) || []; }
  function canais() { return (A.data.canais && A.data.canais.canais) || []; }
  function ha(iso) {
    if (!iso) return '';
    var min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return min < 1 ? 'agora' : min < 60 ? 'há ' + min + ' min' : min < 1440 ? 'há ' + Math.round(min / 60) + ' h' : 'há ' + Math.round(min / 1440) + ' d';
  }
  /* a etapa que está sendo feita: a registrada como "fazendo" ou, sem registro, a etapa do quadro */
  function etapaAgora(ep, ETAPAS) {
    var p = ep.producao || {};
    for (var i = 0; i < ETAPAS.length; i++) { var x = p[ETAPAS[i].k]; if (x && x.status === 'fazendo') return { e: ETAPAS[i], fazendo: true }; }
    var e = ETAPAS.filter(function (x) { return x.n === ep.etapa; })[0] || ETAPAS[0];
    return { e: e, fazendo: false };
  }

  function mesaHTML(ep, L) {
    var ag = etapaAgora(ep, L.etapas), th = L.thumbDe(ep), c = canais().filter(function (x) { return x.id === ep.canal_id; })[0] || {};
    var passos = L.etapas.filter(function (e) { return e.n <= 9; }).map(function (e) {
      var cls = e.n < ep.etapa ? 'ok' : e.n === ep.etapa ? 'agora' : '';
      return '<span class="' + cls + '" title="' + esc(e.nome) + '"></span>';
    }).join('');
    var midia = th
      ? '<img src="' + esc(th) + '" alt="" loading="lazy">'
      : '<span class="es-gerando">' + L.icone(ag.e.k) + '<small>' + (ag.fazendo ? 'Fazendo' : 'Na etapa') + ': ' + esc(ag.e.nome.toLowerCase()) + '</small></span>';
    return '<button type="button" class="es-mesa' + (ag.fazendo ? ' viva' : '') + (ep.travado ? ' travada' : '') + '" data-ep="' + esc(ep.id) + '">' +
      '<span class="es-midia' + (th ? '' : ' vazia') + '">' + midia + '<span class="es-scan" aria-hidden="true"></span>' +
      (c.logo_url ? '<img class="es-canal" src="' + esc(c.logo_url) + '" alt="' + esc(c.nome || '') + '">' : '') + '</span>' +
      '<span class="es-info"><b>' + esc(ep.titulo || '—') + '</b>' +
      '<span class="es-passos" aria-label="Etapa ' + ep.etapa + ' de 12">' + passos + '</span>' +
      '<small>' + (ep.travado ? '<em>Travado</em> · ' : '') + esc(ag.e.nome) + (ep.atualizado_em ? ' · ' + ha(ep.atualizado_em) : '') + '</small></span></button>';
  }

  function render(params, mount) {
    var L = A.linha;
    if (!L || !L.etapas) { mount.innerHTML = '<p class="caption">Carregando…</p>'; return; }
    var filtro = '', limite = LIMITE;
    var todos = eps().slice();
    var emProd = todos.filter(function (e) { return e.etapa >= 1 && e.etapa <= 9; })
      .sort(function (a, b) { return (b.atualizado_em || '') < (a.atualizado_em || '') ? -1 : 1; });
    var prontos = todos.filter(function (e) { return e.etapa >= 10 && L.thumbDe(e); })
      .sort(function (a, b) { return (b.atualizado_em || '') < (a.atualizado_em || '') ? -1 : 1; }).slice(0, 14);
    var fazendo = emProd.filter(function (e) { return etapaAgora(e, L.etapas).fazendo; }).length;
    var cs = canais().filter(function (c) { return emProd.some(function (e) { return e.canal_id === c.id; }); });

    var html = '<div class="page-head es-head"><div><h1 class="page-title">Estúdio</h1>' +
      '<p>Os vídeos sendo feitos agora, cada um na sua mesa: em que etapa está e o que já ficou pronto.</p></div>' +
      '<div class="es-num"><span><b>' + emProd.length + '</b> em produção</span><span class="es-vivo"><i></i><b>' + fazendo + '</b> sendo feitos agora</span></div></div>';

    if (prontos.length) {
      var fita = prontos.map(function (e) { return '<img src="' + esc(L.thumbDe(e)) + '" alt="' + esc(e.titulo || '') + '" title="' + esc(e.titulo || '') + '" loading="lazy">'; }).join('');
      html += '<div class="es-forno"><span class="es-forno-t">Saindo do forno</span><div class="es-fita" aria-label="Últimos vídeos prontos"><div class="es-trilho">' + fita + fita + '</div></div></div>';
    }

    html += '<div class="agx-barra"><div class="agx-filtros" role="group" aria-label="Filtrar por canal">' +
      '<button type="button" class="agx-f on" data-canal="" aria-pressed="true">Todos <b>' + emProd.length + '</b></button>' +
      cs.map(function (c) { var n = emProd.filter(function (e) { return e.canal_id === c.id; }).length; return '<button type="button" class="agx-f" data-canal="' + esc(c.id) + '" aria-pressed="false">' + esc(c.nome.replace(/\s*\(Kids\)$/, '')) + ' <b>' + n + '</b></button>'; }).join('') +
      '</div></div><div class="es-grade" id="es-grade"></div><div class="lg-pe"><button type="button" class="btn btn-secondary btn-sm" id="es-mais" hidden>Ver mais</button></div>' +
      '<dialog id="es-dlg" class="dlg ag-dlg"></dialog>';
    mount.innerHTML = html;

    var grade = mount.querySelector('#es-grade'), mais = mount.querySelector('#es-mais'), dlg = mount.querySelector('#es-dlg');
    function pintar() {
      var l = emProd.filter(function (e) { return !filtro || e.canal_id === filtro; });
      grade.innerHTML = l.length ? l.slice(0, limite).map(function (e) { return mesaHTML(e, L); }).join('')
        : '<div class="card"><div class="empty-state"><h3>Nenhum vídeo em produção</h3><p>Quando o Muse começar um vídeo, ele aparece aqui na mesa dele.</p></div></div>';
      mais.hidden = l.length <= limite;
      grade.querySelectorAll('[data-ep]').forEach(function (b) {
        b.addEventListener('click', function () { var ep = todos.filter(function (e) { return e.id === b.getAttribute('data-ep'); })[0]; if (ep) L.abrirVideo(dlg, ep, function () { render(params, mount); }); });
      });
    }
    mount.querySelectorAll('[data-canal]').forEach(function (b) {
      b.addEventListener('click', function () {
        mount.querySelectorAll('[data-canal]').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
        b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); filtro = b.getAttribute('data-canal'); limite = LIMITE; pintar();
      });
    });
    mais.addEventListener('click', function () { limite += LIMITE; pintar(); });
    pintar();
  }

  A.registerPage({ id: 'estudio', rota: '/estudio', titulo: 'Estúdio', data: ['episodios', 'canais', 'agentes'], render: render });
})();

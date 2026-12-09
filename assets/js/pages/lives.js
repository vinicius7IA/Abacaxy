/* lives.js · #/lives · Lives no YouTube, TikTok e Shopee: agenda, produtos, roteiro e resultado.
   Só aparece o que você cadastra. Nada de número inventado: o resultado é preenchido depois da live. */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var esc = A.utils.escapeHtml;
  var PLAT = {
    youtube: { nome: 'YouTube Live', logo: '/assets/img/marcas/youtube-logo.webp', cor: '#FF0000', nota: 'Lives nos seus canais · as que você cadastrar aparecem aqui', btn: ['Ver canais', '#/canais'] },
    tiktok: { nome: 'TikTok LIVE', logo: '/assets/img/marcas/tiktok-logo.webp', cor: '#25F4EE' },
    shopee: { nome: 'Shopee Live', logo: '/assets/img/marcas/shopee-logo.webp', cor: '#EE4D2D' }
  };
  var STATUS = { agendada: 'Agendada', aovivo: 'Ao vivo agora', feita: 'Feita', cancelada: 'Cancelada' };
  var filtro = 'todas';
  var CAMPOS = [
    { k: 'titulo', rot: 'Título da live', obrig: true, dica: 'Ex.: Achadinhos de cozinha até R$ 50' },
    { k: 'plataforma', rot: 'Onde', tipo: 'select', op: [['youtube', 'YouTube Live'], ['tiktok', 'TikTok LIVE'], ['shopee', 'Shopee Live']], meia: true },
    { k: 'quando', rot: 'Data e hora', tipo: 'datetime-local', obrig: true, meia: true },
    { k: 'duracao', rot: 'Duração (minutos)', tipo: 'number', meia: true, dica: '60' },
    { k: 'status', rot: 'Situação', tipo: 'select', op: [['agendada', 'Agendada'], ['aovivo', 'Ao vivo agora'], ['feita', 'Feita'], ['cancelada', 'Cancelada']], meia: true },
    { k: 'produtos', rot: 'Produtos (um por linha, com link se tiver)', tipo: 'textarea', linhas: 4 },
    { k: 'roteiro', rot: 'Roteiro e ofertas', tipo: 'textarea', linhas: 4, dica: 'Abertura, ordem dos produtos, cupons, chamadas…' },
    { k: 'espectadores', rot: 'Espectadores (depois da live)', tipo: 'number', meia: true },
    { k: 'vendas', rot: 'Vendas em R$ (depois da live)', tipo: 'number', meia: true }
  ];
  function quando(iso) {
    if (!iso) return 'sem data';
    var d = new Date(iso); if (isNaN(d)) return iso;
    return d.toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' ·');
  }
  function brl(v) { return v == null || v === '' ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function cartao(it) {
    var d = it.dados || {}, p = PLAT[d.plataforma] || PLAT.tiktok, st = d.status || 'agendada';
    var nProd = String(d.produtos || '').split('\n').filter(function (l) { return l.trim(); }).length;
    return '<button type="button" class="lv-card st-' + esc(st) + '" data-live="' + esc(it.id) + '">' +
      '<span class="lv-plat"><img src="' + p.logo + '" alt="" width="22" height="22">' + esc(p.nome) + '</span>' +
      '<b class="lv-t">' + esc(d.titulo || 'Sem título') + '</b>' +
      '<span class="lv-q">' + esc(quando(d.quando)) + (d.duracao ? ' · ' + esc(d.duracao) + ' min' : '') + '</span>' +
      '<span class="lv-rod"><span class="lv-st">' + esc(STATUS[st] || st) + '</span><span>' + nProd + ' produto' + (nProd === 1 ? '' : 's') + '</span>' +
      (st === 'feita' ? '<span>' + (d.espectadores != null ? esc(d.espectadores) + ' espectadores · ' : '') + brl(d.vendas) + '</span>' : '') + '</span></button>';
  }
  function render(params, mount) {
    mount.innerHTML = '<div class="page-bar"><div><h1 class="page-title">Lives</h1><p class="caption">YouTube, TikTok e Shopee: agende, organize os produtos e registre o resultado.</p></div><button type="button" class="btn btn-primary btn-sm" data-nova>+ Agendar live</button></div>' +
      '<div class="lv-plats">' + Object.keys(PLAT).map(function (k) {
        var p = PLAT[k];
        return '<div class="lv-plat-card"><img src="' + p.logo + '" alt="" width="36" height="36"><div><b>' + p.nome + '</b><small>' + (p.nota || 'Conta não conectada · as lives que você cadastrar aparecem aqui') + '</small></div><a class="btn btn-ghost btn-sm" href="' + (p.btn ? p.btn[1] : '#/integracoes') + '">' + (p.btn ? p.btn[0] : 'Conectar') + '</a></div>';
      }).join('') + '</div>' +
      '<div class="tabs mt-4" role="tablist">' + [['todas', 'Todas'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['shopee', 'Shopee']].map(function (t) { return '<button type="button" role="tab" data-f="' + t[0] + '" aria-selected="' + (filtro === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<div class="lv-corpo mt-4"><p class="caption">Carregando…</p></div><dialog class="dlg" id="lv-dlg"></dialog>';
    var dlg = mount.querySelector('#lv-dlg'), corpo = mount.querySelector('.lv-corpo'), itens = [];
    function pintar() {
      var l = itens.filter(function (it) { return filtro === 'todas' || (it.dados || {}).plataforma === filtro; });
      if (!l.length) { corpo.innerHTML = '<div class="empty-state"><h3>Nenhuma live cadastrada</h3><p>Clique em <b>Agendar live</b> para montar a primeira: data, produtos e roteiro.</p></div>'; return; }
      var agora = Date.now();
      var prox = l.filter(function (it) { var d = it.dados || {}; return d.status === 'aovivo' || (d.status !== 'feita' && d.status !== 'cancelada' && new Date(d.quando).getTime() >= agora - 3 * 3600e3); })
        .sort(function (a, b) { return String(a.dados.quando).localeCompare(String(b.dados.quando)); });
      var resto = l.filter(function (it) { return prox.indexOf(it) < 0; }).sort(function (a, b) { return String(b.dados.quando).localeCompare(String(a.dados.quando)); });
      var feitas = resto.filter(function (it) { return it.dados.status === 'feita'; });
      var soma = feitas.reduce(function (s, it) { return s + (Number(it.dados.vendas) || 0); }, 0);
      corpo.innerHTML = '<h2 class="section-title">Próximas</h2>' + (prox.length ? '<div class="lv-grid">' + prox.map(cartao).join('') + '</div>' : '<p class="caption">Nenhuma live marcada.</p>') +
        '<h2 class="section-title mt-4">Histórico</h2>' + (resto.length ? '<p class="caption">' + feitas.length + ' feita' + (feitas.length === 1 ? '' : 's') + (feitas.length ? ' · ' + brl(soma) + ' em vendas registradas' : '') + '</p><div class="lv-grid mt-2">' + resto.map(cartao).join('') + '</div>' : '<p class="caption">As lives que já passaram aparecem aqui.</p>');
    }
    function carregar(forcar) { A.itens.listar('live', forcar).then(function (l) { itens = l; pintar(); }).catch(function (e) { corpo.innerHTML = '<p class="caption">Não consegui carregar as lives (' + esc(e.message) + ').</p>'; }); }
    function abrir(it) {
      var v = it ? Object.assign({}, it.dados) : { plataforma: filtro === 'todas' ? 'youtube' : filtro, status: 'agendada', duracao: 60 };
      A.itens.formulario(dlg, it ? 'Editar live' : 'Agendar live', 'Lives', CAMPOS, v,
        function (d) { return A.itens.salvar('live', d, it && it.id).then(function () { carregar(true); }); },
        it ? function () { return A.itens.remover('live', it.id).then(function () { carregar(true); }); } : null);
    }
    mount.querySelector('[data-nova]').onclick = function () { abrir(null); };
    mount.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { filtro = b.getAttribute('data-f'); mount.querySelectorAll('[data-f]').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); }); pintar(); }; });
    corpo.addEventListener('click', function (ev) { var b = ev.target.closest('[data-live]'); if (!b) return; var it = itens.filter(function (x) { return x.id === b.getAttribute('data-live'); })[0]; if (it) abrir(it); });
    carregar(false);
  }
  A.registerPage({ id: 'lives', rota: '/lives', titulo: 'Lives', data: [], render: render });
})();

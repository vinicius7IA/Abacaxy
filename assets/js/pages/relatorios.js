/* relatorios.js — #/relatorios · Relatório executivo gerado a partir dos dados reais. Imprimir/PDF, JSON e CSV. */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var U = A.utils, esc = U.escapeHtml;

  function dados() {
    var D = A.data, sn = (D.metricas && D.metricas.snapshots) || [], s = sn[sn.length - 1] || {};
    var eps = (D.episodios && D.episodios.episodios) || [], etapas = {};
    eps.forEach(function (e) { etapas[e.etapa_label] = (etapas[e.etapa_label] || 0) + 1; });
    var ags = (D.agentes && D.agentes.agentes) || [];
    return { gerado_em: new Date().toISOString(), snapshot: s.data || null, fonte: s.fonte || null,
      youtube: s.youtube || null, instagram: s.instagram || null, afiliados: s.shopee || null,
      canais: ((D.canais && D.canais.canais) || []).map(function (c) { return { nome: c.nome, status: c.status_label, bloqueadores: c.bloqueadores || [] }; }),
      videos_por_etapa: etapas, total_videos: eps.length,
      agentes: ags.map(function (a) { return { nome: a.nome, status: a.status, execucoes_registradas: (a.execucoes || []).length }; }),
      metas: ((D.metas && D.metas.metas) || []).map(function (m) { return { titulo: m.titulo, atual: m.atual, alvo: m.alvo }; }) };
  }
  function baixar(nome, tipo, texto) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: tipo })); a.download = nome; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 500); }
  function csv(d) {
    var l = [['secao', 'item', 'valor']];
    var yt = d.youtube || {}; ['inscritos', 'views_total', 'horas_exibicao'].forEach(function (k) { l.push(['youtube', k, yt[k] == null ? '' : yt[k]]); });
    l.push(['instagram', 'seguidores', (d.instagram || {}).seguidores]); l.push(['afiliados', 'vendas_brl', (d.afiliados || {}).vendas_brl]);
    Object.keys(d.videos_por_etapa).forEach(function (k) { l.push(['producao', k, d.videos_por_etapa[k]]); });
    d.canais.forEach(function (c) { l.push(['canal', c.nome, c.status]); });
    return l.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
  }

  function render(params, mount) {
    var d = dados(), yt = d.youtube || {};
    var li = function (k, v) { return '<div class="dl-row"><dt>' + esc(k) + '</dt><dd>' + v + '</dd></div>'; };
    mount.innerHTML =
      '<div class="page-bar"><h1 class="page-title">Relatórios</h1><div class="bar-filters"><button class="btn btn-secondary btn-sm" id="r-csv" type="button">Baixar CSV</button><button class="btn btn-secondary btn-sm" id="r-json" type="button">Baixar JSON</button><button class="btn btn-primary btn-sm" id="r-pdf" type="button">Imprimir / PDF</button></div></div>' +
      '<div class="card report"><div class="report-head"><div><div class="eyebrow-s">Relatório executivo</div><h2>Operação de canais dark</h2></div><div class="caption">Snapshot de ' + U.fmtDate(d.snapshot) + '<br>Gerado em ' + U.fmtDateTime(d.gerado_em) + '</div></div>' +
      '<h3 class="rs">Audiência</h3><dl class="dl">' + li('Inscritos YouTube', U.fmtInt(yt.inscritos)) + li('Visualizações', U.fmtInt(yt.views_total)) + li('Horas de exibição', U.fmtHoras(yt.horas_exibicao)) + li('Seguidores Instagram', U.fmtInt((d.instagram || {}).seguidores)) + li('Comentários, engajamento e retenção', '<span class="secondary">não disponível — conecte o YouTube Analytics</span>') + '</dl>' +
      '<h3 class="rs">Receita</h3><dl class="dl">' + li('Monetização dos canais', '<span class="secondary">bloqueada (canal não monetizado)</span>') + li('Afiliados (Shopee)', U.fmtBRL((d.afiliados || {}).vendas_brl)) + '</dl>' +
      '<h3 class="rs">Produção — ' + d.total_videos + ' vídeos</h3><dl class="dl">' + Object.keys(d.videos_por_etapa).map(function (k) { return li(k, d.videos_por_etapa[k]); }).join('') + '</dl>' +
      '<h3 class="rs">Canais</h3><dl class="dl">' + d.canais.map(function (c) { return li(esc(c.nome), esc(c.status) + (c.bloqueadores.length ? '<br><span class="secondary">' + esc(c.bloqueadores[0]) + '</span>' : '')); }).join('') + '</dl>' +
      '<h3 class="rs">Agentes</h3><dl class="dl">' + d.agentes.map(function (a) { return li(esc(a.nome), esc(a.status) + ' · ' + a.execucoes_registradas + ' execução(ões)'); }).join('') + '</dl>' +
      '<p class="source-line">Fonte: ' + esc(d.fonte || '—') + '. Dados sincronizados periodicamente, não em tempo real.</p></div>';
    mount.querySelector('#r-pdf').addEventListener('click', function () { window.print(); });
    mount.querySelector('#r-json').addEventListener('click', function () { baixar('relatorio-abacaxy-' + (d.snapshot || 'dados') + '.json', 'application/json', JSON.stringify(d, null, 2)); });
    mount.querySelector('#r-csv').addEventListener('click', function () { baixar('relatorio-abacaxy-' + (d.snapshot || 'dados') + '.csv', 'text/csv', csv(d)); });
  }
  A.registerPage({ id: 'relatorios', rota: '/relatorios', titulo: 'Relatórios', data: ['metricas', 'metas', 'canais', 'episodios', 'agentes', 'afiliados', 'rotinas'], render: render });
})();

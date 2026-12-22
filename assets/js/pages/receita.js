/* receita.js · #/receita · Monetização dos canais.
   Tudo vem de dados reais: canais (página pública do YouTube + histórico diário), metas, afiliados e episódios.
   A receita do canal só "desbloqueia" quando o YouTube aprova a monetização; antes disso mostra o caminho.
   Sem dado → "não disponível". Nada é estimado. */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var U = A.utils, esc = U.escapeHtml;
  var ALVO_INSC = 1000, ALVO_HORAS = 4000;

  function snap() { var s = (A.data.metricas && A.data.metricas.snapshots) || []; return s[s.length - 1] || null; }
  function fmtData(t) { var d = new Date(t); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
  function dm(iso) { return String(iso).slice(8, 10) + '/' + String(iso).slice(5, 7); }
  var LOCK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

  /* Anel de progresso (atual/alvo). Sem dado: anel vazio com "não disponível". */
  function anel(rotulo, atual, alvo, fmt) {
    var R = 44, C = 2 * Math.PI * R, tem = atual != null;
    var pct = tem ? Math.min(1, atual / alvo) : 0, arco = tem ? Math.max(pct, 0.012) : 0;
    return '<div class="mn-anel"><svg viewBox="0 0 108 108" aria-hidden="true"><circle class="mn-anel-f" cx="54" cy="54" r="' + R + '"/>' +
      (tem ? '<circle class="mn-anel-v" cx="54" cy="54" r="' + R + '" data-estilo="--c:' + C.toFixed(1) + ';--o:' + (C * (1 - arco)).toFixed(1) + '"/>' : '') + '</svg>' +
      '<div class="mn-anel-t">' + (tem ? '<b>' + fmt(atual) + '</b><small>de ' + fmt(alvo) + '</small>' : '<b class="mn-nd">—</b><small>não disponível</small>') + '</div>' +
      '<span class="mn-anel-r">' + esc(rotulo) + (tem ? ' · ' + (pct * 100).toFixed(pct < 0.1 ? 1 : 0).replace('.', ',') + '%' : '') + '</span></div>';
  }

  /* Área de views por dia (histórico real do canal). Com 1 ponto: só o marcador. */
  function areaViews(c) {
    var h = (c.historico || []).filter(function (x) { return x.views_total != null; });
    if (!h.length) return '<div class="mn-graf-vazio">Views: não disponível</div>';
    var W = 320, H = 96, L = 6, R = 6, T = 18, B = 20;
    var max = Math.max.apply(null, h.map(function (x) { return x.views_total; })) * 1.2 || 1;
    var x = function (i) { return h.length === 1 ? W / 2 : L + (W - L - R) * i / (h.length - 1); };
    var y = function (v) { return T + (H - T - B) * (1 - v / max); };
    var pts = h.map(function (p, i) { return [x(i), y(p.views_total)]; });
    var linha = pts.map(function (q, i) { return (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' ');
    var area = pts.length > 1 ? '<path class="mn-area" d="' + linha + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + y(0) + ' L' + pts[0][0].toFixed(1) + ' ' + y(0) + ' Z"/>' + '<path class="mn-linha" d="' + linha + '"/>' : '';
    var marc = h.map(function (p, i) {
      return '<circle class="series-point mn-pt" cx="' + pts[i][0].toFixed(1) + '" cy="' + pts[i][1].toFixed(1) + '" r="4.5" tabindex="0" data-tt-data="' + esc(p.data.split('-').reverse().join('/')) + '" data-tt-valor="' + esc(U.fmtInt(p.views_total) + ' views') + '" data-tt-fonte="página pública do YouTube"/>' +
        '<text class="mn-rot" x="' + pts[i][0].toFixed(1) + '" y="' + (pts[i][1] - 9).toFixed(1) + '" text-anchor="' + (h.length > 1 && i === 0 ? 'start' : h.length > 1 && i === h.length - 1 ? 'end' : 'middle') + '">' + U.fmtInt(p.views_total) + '</text>' +
        '<text class="mn-eixo" x="' + pts[i][0].toFixed(1) + '" y="' + (H - 4) + '" text-anchor="' + (h.length > 1 && i === 0 ? 'start' : h.length > 1 && i === h.length - 1 ? 'end' : 'middle') + '">' + dm(p.data) + '</text>';
    }).join('');
    return '<div class="chart-wrap mn-graf"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Views somadas do canal por dia"><line class="mn-base" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(0) + '" y2="' + y(0) + '"/>' + area + marc + '</svg><div class="chart-tooltip" hidden></div></div>';
  }

  function previsao(c) {
    var P = A.previsao; if (!P) return '';
    var r = P.calcular(c, ALVO_INSC);
    if (r.monetizado) return '<div class="mn-prev ok"><b>Canal monetizado</b></div>';
    if (!r.ok) return '<div class="mn-prev"><span class="mn-prev-t">Previsão de 1.000 inscritos</span><b class="mn-prev-sem">Sem previsão</b><small>' + esc(r.motivo) + '</small></div>';
    return '<div class="mn-prev"><div class="mn-prev-l"><span class="mn-prev-t">1.000 inscritos previstos para</span><b>' + fmtData(r.data) + '</b><small>' + r.ritmo.toFixed(1).replace('.', ',') + ' inscritos/dia · ' + r.n + ' checagens</small></div>' +
      '<span class="pv-conf c-' + (r.confianca === 'média' ? 'media' : r.confianca) + '">confiança ' + r.confianca + '</span>' +
      '<div class="pv-cont mn-cont" data-sem-contar data-contador="' + Math.round(r.data) + '"></div></div>';
  }

  function cartaoCanal(c, aprovados) {
    var m = c.metricas || {}, h = A.previsao ? A.previsao.horas(c) : { atual: null };
    var logo = c.logo_url ? '<img class="mn-logo" src="' + esc(c.logo_url) + '" alt="" loading="lazy">' : '<span class="mn-logo">' + esc((c.nome || '?').charAt(0)) + '</span>';
    var noAr = c.status === 'no_ar';
    var selo = c.monetizado === true ? '<span class="badge badge-success">Monetizado</span>' : noAr ? '<span class="badge badge-warning">Em preparação</span>' : '<span class="badge badge-neutral">' + esc(c.status_label || 'Criado') + '</span>';
    return '<article class="card mn-card"><header class="mn-top">' + logo + '<div><h3>' + esc(c.nome) + '</h3><small>' + U.fmtInt(m.videos_publicos) + ' vídeos públicos · ' + U.fmtInt(m.views_total) + ' views</small></div>' + selo + '</header>' +
      '<div class="mn-aneis">' + anel('Inscritos', m.inscritos != null ? m.inscritos : null, ALVO_INSC, U.fmtInt) + anel('Horas de exibição', h.atual, ALVO_HORAS, U.fmtInt) + '</div>' +
      '<div class="mn-sub"><span>Views por dia</span></div>' + areaViews(c) +
      previsao(c) +
      (aprovados ? '<a class="mn-acao" href="#/producao"><b>' + aprovados + '</b> ' + (aprovados === 1 ? 'vídeo aprovado esperando' : 'vídeos aprovados esperando') + ' publicação →</a>' : '') +
      (c.proximo_passo ? '<p class="mn-passo"><span>Próximo passo</span>' + esc(c.proximo_passo) + '</p>' : '') +
      '</article>';
  }

  /* Barras horizontais grandes (magnitude: um tom só). */
  function barras(titulo, sub, itens, fmt) {
    var max = Math.max.apply(null, itens.map(function (i) { return i.v || 0; })) || 1;
    return '<div class="card mn-barras"><div class="card-head"><div><h3 class="card-title">' + esc(titulo) + '</h3><p class="caption">' + esc(sub) + '</p></div></div>' +
      itens.map(function (i) {
        var tem = i.v != null;
        return '<div class="mn-bar"><span class="mn-bar-n">' + esc(i.nome) + '</span><div class="mn-bar-t">' + (tem ? '<i data-estilo="--w:' + Math.max(1.5, i.v / max * 100).toFixed(1) + '%"></i>' : '') + '</div><b class="mn-bar-v' + (tem ? '' : ' mn-nd') + '">' + (tem ? fmt(i.v) : 'não disponível') + '</b></div>';
      }).join('') + '</div>';
  }

  function render(params, mount) {
    var s = snap(), sh = s ? s.shopee : {};
    var canais = (A.data.canais && A.data.canais.canais) || [];
    var af = A.data.afiliados || {}, plats = af.plataformas || [];
    var vendas = (af.vendas || []).reduce(function (t, v) { return t + (Number(v.valor_brl) || 0); }, 0);
    var comissoes = plats.reduce(function (t, p) { return t + (Number(p.comissoes_brl) || 0); }, 0);
    var links = plats.reduce(function (t, p) { return t + (Number(p.links_ativos) || 0); }, 0);
    var eps = (A.data.episodios && A.data.episodios.episodios) || [];
    var aprov = {}; eps.forEach(function (e) { if (e.etapa === 9) aprov[e.canal_id] = (aprov[e.canal_id] || 0) + 1; });
    var monet = canais.filter(function (c) { return c.monetizado === true; }).length;
    var views = canais.reduce(function (t, c) { return t + (Number((c.metricas || {}).views_total) || 0); }, 0);
    var receitaCanal = null; /* sem YouTube Analytics conectado → não disponível */

    var kpi = function (rot, val, sub, extra) { return '<div class="card kpi-card mn-kpi"><div class="kpi-label">' + rot + '</div><div class="kpi-value' + (extra || '') + '">' + val + '</div><div class="kpi-sub">' + sub + '</div></div>'; };

    mount.classList.remove('mn-on');
    mount.innerHTML =
      '<div class="page-bar"><div><h1 class="page-title">Monetização</h1><p class="page-sub">O caminho de cada canal até o YouTube pagar, com os números reais da última sincronização.</p></div><div class="bar-filters"><a class="btn btn-secondary btn-sm" href="#/afiliados">Ver afiliados →</a></div></div>' +
      '<div class="kpi-grid mn-kpis">' +
      kpi('Receita total', U.fmtBRL((receitaCanal || 0) + comissoes), 'canais + comissões de afiliados', ' num') +
      kpi('Canais monetizados', '<span class="num">' + monet + '</span> <small>de ' + canais.length + '</small>', monet ? 'aprovados pelo YouTube' : 'nenhum aprovado ainda', '') +
      kpi('Views somadas', '<span class="num">' + U.fmtInt(views) + '</span>', 'vídeos públicos de todos os canais', '') +
      kpi('Afiliados', U.fmtBRL(comissoes), U.fmtInt(links) + ' links ativos · ' + U.fmtBRL(vendas) + ' em vendas', ' num') +
      '</div>' +
      '<div class="mn-cab"><h2>Caminho para monetizar</h2><details class="pv-metodo"><summary>Como a previsão é feita</summary><p><b>Regressão linear por mínimos quadrados</b> sobre as checagens diárias reais de inscritos de cada canal. A inclinação da reta é o ritmo (inscritos por dia); a data é quando a reta cruza 1.000. Confiança: baixa com menos de 7 dias de dados, média até 13, alta com 14 ou mais. As 4.000 horas de exibição só entram com 2 ou mais leituras do YouTube Studio. Sem dado, não há previsão.</p></details></div>' +
      '<div class="mn-grade">' + canais.map(function (c) { return cartaoCanal(c, aprov[c.id] || 0); }).join('') + '</div>' +
      '<div class="layout-2 mn-comp">' +
      barras('Views por canal', 'Soma das views dos vídeos públicos', canais.map(function (c) { return { nome: c.nome, v: (c.metricas || {}).views_total }; }), U.fmtInt) +
      barras('Inscritos por canal', 'Meta do YouTube: 1.000 por canal', canais.map(function (c) { return { nome: c.nome, v: (c.metricas || {}).inscritos }; }), U.fmtInt) +
      '</div>' +
      '<div class="card"><div class="card-head"><div><h3 class="card-title">Receita por canal</h3><p class="caption">A receita do YouTube só aparece com o YouTube Analytics conectado. Até lá fica “bloqueada”, nunca estimada.</p></div></div><div class="table-wrap"><table><thead><tr><th>Canal</th><th>Monetização</th><th>Inscritos</th><th>Views</th><th>Receita do canal</th></tr></thead><tbody>' +
      canais.map(function (c) {
        var m = c.metricas || {}, noAr = c.status === 'no_ar';
        return '<tr><td><b>' + esc(c.nome) + '</b></td><td>' + (c.monetizado === true ? '<span class="badge badge-success">Monetizado</span>' : noAr ? '<span class="badge badge-warning">Em preparação</span>' : '<span class="badge badge-neutral">' + esc(c.status_label) + '</span>') + '</td><td class="num">' + (m.inscritos != null ? U.fmtInt(m.inscritos) : '<span class="secondary">não disponível</span>') + '</td><td class="num">' + U.fmtInt(m.views_total) + '</td><td class="secondary"><span class="mn-lock">' + LOCK + ' bloqueada</span></td></tr>';
      }).join('') + '</tbody></table></div></div>';

    if (A.previsao) A.previsao.ligarContadores(mount);
    if (window.AbacaxiCharts) window.AbacaxiCharts.bindTooltips(mount);
    /* anéis e barras crescem ao abrir */
    requestAnimationFrame(function () { requestAnimationFrame(function () { mount.classList.add('mn-on'); }); });
  }
  A.registerPage({ id: 'receita', rota: '/receita', titulo: 'Monetização', data: ['metricas', 'metas', 'canais', 'afiliados', 'episodios'], render: render });
})();

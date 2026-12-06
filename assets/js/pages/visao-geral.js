/* ==========================================================================
   visao-geral.js — Dashboard principal do Abacaxy. Rota: #/visao-geral
   Dados: metricas, metas, canais, episodios (Supabase via /api/data ou JSON).
   REGRA DE OURO: nenhum número inventado. Só 1 snapshot real existe (06/12/2026):
   gráficos mostram o ponto real + a meta; ausência de dado vira estado vazio.
   ========================================================================== */
(function () {
  'use strict';
  var ROOT = typeof window !== 'undefined' ? window : globalThis;
  if (!ROOT.Abacaxi || typeof ROOT.Abacaxi.registerPage !== 'function') return;
  var U = ROOT.Abacaxi.utils;
  var esc = U.escapeHtml;
  var ROTULO_CURTO = { dobra: 'Dobra', 'explicando-financas': 'Explicando', 'goat-gta6': 'GOAT', 'infantil-cristao': 'Kids' };
  var periodo = { tipo: '30' };
  var custom = { inicio: '', fim: '' };

  function D() { return ROOT.Abacaxi.data; }
  function metaPorId(id) { var m = (D().metas && D().metas.metas) || []; for (var i = 0; i < m.length; i++) if (m[i].id === id) return m[i]; return null; }
  function snaps() { return (D().metricas && D().metricas.snapshots) || []; }
  function ultimo() { var s = snaps(); return s.length ? s[s.length - 1] : null; }
  function pctDe(m) {
    var keys = ['alvo_inscritos', 'alvo_seguidores', 'alvo_vendas_brl', 'alvo_views', 'alvo_horas'];
    for (var i = 0; i < keys.length; i++) {
      if (m[keys[i]] != null && m.atual) {
        var a = m.atual[keys[i].replace('alvo_', '')];
        if (a == null) return null;
        return Math.min(100, a / m[keys[i]] * 100);
      }
    }
    return null;
  }
  function saudacao() { var h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; }

  function kpi(label, valor, sub, opts) {
    opts = opts || {};
    var prog = opts.pct != null
      ? '<div class="progress" title="' + esc(U.fmtPct(opts.pct, opts.pct < 1 ? 2 : 1)) + ' da meta"><i style="width:' + Math.max(opts.pct, 0.6).toFixed(2) + '%"></i></div>'
      : '';
    return '<div class="card kpi-card"><div class="kpi-label">' + esc(label) + '</div>' +
      '<div class="kpi-value num">' + valor + '</div>' +
      (opts.chip ? '<div class="mt-2">' + opts.chip + '</div>' : '') +
      '<div class="kpi-sub">' + sub + '</div>' + prog +
      (opts.fonte ? '<p class="source-line">' + esc(opts.fonte) + '</p>' : '') + '</div>';
  }

  function chartCard(titulo, subtitulo, corpo, rodape, extra) {
    return '<div class="card chart-card"><div class="card-head"><div><h3 class="card-title">' + esc(titulo) + '</h3>' +
      (subtitulo ? '<p class="caption">' + esc(subtitulo) + '</p>' : '') + '</div>' + (extra || '') + '</div>' + corpo +
      (rodape ? '<p class="source-line">' + esc(rodape) + '</p>' : '') + '</div>';
  }

  function pipeline() {
    var eps = (D().episodios && D().episodios.episodios) || [];
    var mapa = {}, ordem = [];
    eps.forEach(function (e) { var k = e.etapa; if (!mapa[k]) { mapa[k] = { n: 0, label: e.etapa_label }; ordem.push(k); } mapa[k].n++; });
    ordem.sort(function (a, b) { return a - b; });
    var max = Math.max.apply(null, ordem.map(function (k) { return mapa[k].n; }).concat([1]));
    if (!ordem.length) return '<div class="empty-state"><h3>Sem vídeos cadastrados</h3><p>Os episódios aparecem aqui assim que entrarem na produção.</p></div>';
    return '<div class="hbars">' + ordem.map(function (k) {
      return '<div class="hbar"><div class="hbar-top"><span class="hbar-label">' + k + '. ' + esc(mapa[k].label) + '</span><span class="hbar-pct num">' + mapa[k].n + '</span></div>' +
        '<div class="hbar-track"><div class="hbar-fill" style="width:' + (mapa[k].n / max * 100).toFixed(1) + '%"></div></div></div>';
    }).join('') + '</div>';
  }

  function atencao() {
    var itens = [];
    ((D().canais && D().canais.canais) || []).forEach(function (c) {
      (c.bloqueadores || []).forEach(function (b) { itens.push({ t: c.nome, d: b, danger: false }); });
    });
    ((D().episodios && D().episodios.episodios) || []).forEach(function (e) {
      if (e.travado) itens.push({ t: 'Ep' + e.numero + ' — ' + e.titulo, d: e.travado_motivo || 'Travado', danger: true });
    });
    if (!itens.length) return '<div class="empty-state"><h3>Nada travado</h3><p>Sem pendências registradas.</p></div>';
    return '<div class="attn-list">' + itens.slice(0, 4).map(function (i) {
      return '<div class="attn' + (i.danger ? ' danger' : '') + '"><div class="ico"></div><div><b>' + esc(i.t) + '</b><span>' + esc(i.d) + '</span></div></div>';
    }).join('') + '</div>' + (itens.length > 4 ? '<p class="caption mt-2">+ ' + (itens.length - 4) + ' pendências · <a href="#/canais">ver canais</a></p>' : '');
  }

  function graficos(mount) {
    var box = mount.querySelector('#vg-graficos');
    var C = ROOT.AbacaxiCharts;
    if (!box || !C) return;
    var p = periodo.tipo === 'custom' ? { tipo: 'custom', inicio: custom.inicio || null, fim: custom.fim || null } : { tipo: periodo.tipo };
    var f = U.filtrarSnapshots(snaps(), p);
    var pts = f.pontos;
    var fonte = pts.length ? pts[pts.length - 1].fonte : '';
    var vazio = '<div class="empty-state"><h3>Sem snapshots neste período</h3><p>A série histórica começa em 06/12/2026 e cresce a cada checagem diária.</p></div>';
    var mMonet = metaPorId('monetizacao-dobra'), mViews = metaPorId('dobra-1m-views-100-reels');
    var canais = (D().canais && D().canais.canais) || [];
    var barras = function (campo) {
      return canais.map(function (c) { return { rotulo: c.nome, rotuloCurto: ROTULO_CURTO[c.slug] || c.nome, valor: c.metricas ? c.metricas[campo] : null, fonte: c.metricas ? c.metricas.fonte : '', nota: 'não criado' }; });
    };
    var itensMetas = ((D().metas && D().metas.metas) || []).map(function (m) {
      var pc = pctDe(m); return pc == null ? null : { rotulo: m.titulo, pct: pc, texto: m.alvo, fonte: m.fonte };
    }).filter(Boolean).slice(0, 6);

    var h = '<div class="toolbar"><div><h2 class="section-title">Desempenho</h2><p class="caption">Dados sincronizados periodicamente (checagem diária) — não é tempo real.</p></div><div id="vg-filtro"></div></div>';
    if (periodo.tipo === 'custom') {
      h += '<div class="card mb-4"><div class="toolbar" style="margin:0"><div class="field"><label for="vg-inicio">De</label><input id="vg-inicio" class="input" type="date" value="' + esc(custom.inicio) + '"></div>' +
        '<div class="field"><label for="vg-fim">Até</label><input id="vg-fim" class="input" type="date" value="' + esc(custom.fim) + '"></div>' +
        '<button class="btn btn-secondary" type="button" id="vg-aplicar">Aplicar</button></div></div>';
    }
    h += '<div class="layout-2">' +
      chartCard('Inscritos no YouTube', 'Crescimento até a meta de monetização',
        pts.length ? C.serieTemporal({ pontos: pts.map(function (s) { return { data: s.data, valor: s.youtube.inscritos, fonte: s.fonte }; }), meta: 1000, metaLabel: 'Monetização · 1.000', cor: '#A3E635', formato: U.fmtInt, serieLabel: 'Inscritos', ariaLabel: 'Inscritos no YouTube' }) : vazio,
        (pts.length === 1 ? 'Só há 1 medição (' + U.fmtDate(pts[0].data) + '). ' : '') + (fonte ? 'Fonte: ' + fonte : '')) +
      '<div class="card"><div class="card-head"><h3 class="card-title">Precisa de atenção</h3><a class="card-action" href="#/producao">Produção →</a></div>' + atencao() + '</div></div>';

    h += '<div class="grid grid-2 mb-4" style="margin-bottom:14px">' +
      chartCard('Visualizações', 'Total acumulado do canal',
        pts.length ? C.serieTemporal({ pontos: pts.map(function (s) { return { data: s.data, valor: s.youtube.views_total, fonte: s.fonte }; }), meta: mViews ? mViews.alvo_views : null, metaLabel: 'Meta · 1 mi', cor: '#FFD23F', formato: U.fmtInt, serieLabel: 'Views', ariaLabel: 'Visualizações' }) : vazio,
        '21 das 52 views não têm origem identificada (YouTube Studio).') +
      chartCard('Receita de afiliados', 'Shopee · comissão por período',
        pts.length ? C.barrasVerticais({ itens: pts.map(function (s) { return { rotulo: U.fmtDate(s.data), rotuloCurto: U.fmtDate(s.data).slice(0, 5), valor: s.shopee.vendas_brl, fonte: s.fonte }; }), formato: U.fmtBRL, cor: '#A3E635', ariaLabel: 'Receita Shopee' }) : vazio,
        '30 links ativos · 0 vendas registradas. Pendência: dados de pagamento/fiscais da Shopee.') + '</div>';

    h += '<div class="grid grid-2">' +
      chartCard('Inscritos por canal', 'Comparativo entre canais', C.barrasVerticais({ itens: barras('inscritos'), cor: '#A3E635', formato: U.fmtInt, ariaLabel: 'Inscritos por canal' }), 'Só o Dobra da Página está no ar; os demais aguardam a verificação de identidade do YouTube.') +
      chartCard('Metas × resultado', 'Progresso real sobre cada objetivo', C.barrasHorizontaisPct({ itens: itensMetas, ariaLabel: 'Metas e resultado' }), 'Detalhe de prazo e ritmo em Rotinas e Objetivos.') + '</div>';

    box.innerHTML = h;
    var slot = box.querySelector('#vg-filtro');
    if (slot) { var flt = U.criarFiltroPeriodo(function (np) { periodo.tipo = np.tipo; graficos(mount); }, periodo.tipo); if (flt) slot.appendChild(flt); }
    var ap = box.querySelector('#vg-aplicar');
    if (ap) ap.addEventListener('click', function () { custom.inicio = box.querySelector('#vg-inicio').value; custom.fim = box.querySelector('#vg-fim').value; graficos(mount); });
    C.bindTooltips(box);
  }

  function render(params, mount) {
    var s = ultimo();
    var yt = s ? s.youtube : {}, ig = s ? s.instagram : {}, sh = s ? s.shopee : {};
    var canais = (D().canais && D().canais.canais) || [];
    var noAr = canais.filter(function (c) { return c.status === 'no_ar'; }).length;
    var eps = (D().episodios && D().episodios.episodios) || [];
    var publicados = eps.filter(function (e) { return e.etapa === 11; }).length;
    var emProd = eps.filter(function (e) { return e.etapa < 11; }).length;
    var data = s ? U.fmtDate(s.data) : '—';
    var mMonet = metaPorId('monetizacao-dobra');
    var travados = eps.filter(function (e) { return e.travado; }).length;

    var html = '<div class="hero"><div><h1>' + saudacao() + ', Vinícius. <em>Sua operação em um só lugar.</em></h1>' +
      '<p>' + canais.length + ' canais cadastrados, ' + noAr + ' no ar. ' + publicados + ' vídeo publicado, ' + emProd + ' em produção' + (travados ? ', ' + travados + ' travado' : '') + '. Dados do snapshot de ' + data + '.</p>' +
      '<div class="mt-4" style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-primary" href="#/producao">Abrir produção</a><a class="btn btn-secondary" href="#/agentes">Ver agentes</a></div></div>' +
      '<video class="caxy-vid hero-vid" autoplay muted loop playsinline preload="metadata" poster="assets/img/caxy/caxy-trabalhando.webp" aria-label="Caxy, o mascote da Abacaxy"><source src="assets/video/caxy-trabalhando.mp4" type="video/mp4"></video></div>';

    html += '<div class="kpi-grid">' +
      kpi('Canais', U.fmtInt(canais.length), noAr + ' no ar · ' + (canais.length - noAr) + ' em preparação · 0 monetizados', { fonte: 'canais.json · ' + data }) +
      kpi('Inscritos YouTube', U.fmtInt(yt.inscritos), 'Faltam <strong>' + U.fmtInt(1000 - (yt.inscritos || 0)) + '</strong> para 1.000', { pct: (yt.inscritos || 0) / 10, fonte: 'YouTube Studio · ' + data }) +
      kpi('Horas de exibição', U.fmtHoras(yt.horas_exibicao), 'Faltam <strong>' + U.fmtHoras(4000 - (yt.horas_exibicao || 0)) + '</strong> para 4.000 h', { pct: (yt.horas_exibicao || 0) / 40, fonte: 'YouTube Studio · ' + data }) +
      kpi('Visualizações', U.fmtInt(yt.views_total), '<span class="attention">' + U.fmtInt(yt.views_sem_origem_identificada) + ' sem origem identificada</span>', { fonte: 'YouTube Studio · ' + data }) +
      kpi('Seguidores Instagram', U.fmtInt(ig.seguidores), U.fmtInt(ig.posts) + ' posts · @dobradapaginaoficial', { fonte: 'instagram-cli · ' + data }) +
      kpi('Receita de afiliados', U.fmtBRL(sh.vendas_brl), '<span class="delta flat">0 vendas</span> ' + U.fmtInt(sh.links_ativos) + ' links ativos', { fonte: 'Shopee · ' + data }) +
      '</div>';

    html += '<div id="vg-graficos" class="section"></div>';
    html += '<div class="layout-2"><div class="card"><div class="card-head"><div><h3 class="card-title">Pipeline de produção</h3><p class="caption">' + eps.length + ' vídeos por etapa</p></div><a class="card-action" href="#/producao">Kanban →</a></div>' + pipeline() + '<p class="source-line">Fonte: episodios.json (quadro de produção)</p></div>' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Próximos passos</h3></div><div class="attn-list">' +
      canais.filter(function (c) { return c.proximo_passo; }).map(function (c) { return '<div class="attn" style="--x:1"><div class="ico" style="background:var(--brand)"></div><div><b>' + esc(c.nome) + '</b><span>' + esc(c.proximo_passo) + '</span></div></div>'; }).join('') +
      '</div></div></div>';

    mount.innerHTML = html;
    graficos(mount);
  }

  ROOT.Abacaxi.registerPage({ id: 'visao-geral', rota: '/visao-geral', titulo: 'Visão geral', data: ['metricas', 'metas', 'canais', 'episodios'], render: render });
})();

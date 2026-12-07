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
  var ROTULO_CURTO = { dobra: 'Dobra', 'prima-rica': 'Prima Rica', 'infantil-cristao': 'Bíblia Kids', 'professor-historia': 'Prof. História' };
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

  function graficos(mount, comMetricas) {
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

    var nomesM = (comMetricas || []).map(function (c) { return c.nome; }).join(', ');
    var h = '<div class="toolbar"><div><h2 class="section-title">Desempenho' + (nomesM ? ' — ' + esc(nomesM) : '') + '</h2><p class="caption">Só canais que já estão no ar têm números. Checagem diária — não é tempo real.</p></div><div id="vg-filtro"></div></div>';
    if (periodo.tipo === 'custom') {
      h += '<div class="card mb-4"><div class="toolbar" style="margin:0"><div class="field"><label for="vg-inicio">De</label><input id="vg-inicio" class="input" type="date" value="' + esc(custom.inicio) + '"></div>' +
        '<div class="field"><label for="vg-fim">Até</label><input id="vg-fim" class="input" type="date" value="' + esc(custom.fim) + '"></div>' +
        '<button class="btn btn-secondary" type="button" id="vg-aplicar">Aplicar</button></div></div>';
    }
    var ult = pts.length ? pts[pts.length - 1] : null;
    var semOrigem = ult && ult.youtube && ult.youtube.views_sem_origem_identificada;
    var shp = (ult && ult.shopee) || {};
    h += '<div class="grid grid-2 mb-4" style="margin-bottom:14px">' +
      chartCard('Inscritos no YouTube', 'Crescimento até a meta de monetização (1.000)',
        pts.length ? C.serieTemporal({ pontos: pts.map(function (s) { return { data: s.data, valor: s.youtube.inscritos, fonte: s.fonte }; }), meta: 1000, metaLabel: 'Monetização · 1.000', cor: '#A3E635', formato: U.fmtInt, serieLabel: 'Inscritos', ariaLabel: 'Inscritos no YouTube' }) : vazio,
        (pts.length === 1 ? 'Só há 1 medição (' + U.fmtDate(pts[0].data) + ') — a linha aparece a partir da 2ª checagem. ' : '') + (fonte ? 'Fonte: ' + fonte : '')) +
      chartCard('Visualizações', 'Total acumulado',
        pts.length ? C.serieTemporal({ pontos: pts.map(function (s) { return { data: s.data, valor: s.youtube.views_total, fonte: s.fonte }; }), meta: mViews ? mViews.alvo_views : null, metaLabel: 'Meta', cor: '#FFD23F', formato: U.fmtInt, serieLabel: 'Views', ariaLabel: 'Visualizações' }) : vazio,
        semOrigem != null && ult.youtube.views_total != null ? U.fmtInt(semOrigem) + ' das ' + U.fmtInt(ult.youtube.views_total) + ' views não têm origem identificada (YouTube Studio).' : '') + '</div>';

    h += '<div class="grid grid-2">' +
      chartCard('Receita de afiliados', 'Shopee · vendas por checagem',
        pts.length ? C.barrasVerticais({ itens: pts.map(function (s) { return { rotulo: U.fmtDate(s.data), rotuloCurto: U.fmtDate(s.data).slice(0, 5), valor: s.shopee.vendas_brl, fonte: s.fonte }; }), formato: U.fmtBRL, cor: '#A3E635', ariaLabel: 'Receita Shopee' }) : vazio,
        (shp.links_ativos != null ? U.fmtInt(shp.links_ativos) + ' links ativos · ' : '') + (shp.vendas_brl != null ? U.fmtBRL(shp.vendas_brl) + ' em vendas · ' + U.fmtBRL(shp.comissoes_brl) + ' de comissão.' : 'vendas: não disponível.')) +
      chartCard('Metas × resultado', 'Progresso real sobre cada objetivo', itensMetas.length ? C.barrasHorizontaisPct({ itens: itensMetas, ariaLabel: 'Metas e resultado' }) : '<div class="empty-state"><h3>Sem metas com progresso medido</h3></div>', 'Prazos e ritmo em Objetivos.') + '</div>';

    box.innerHTML = h;
    var slot = box.querySelector('#vg-filtro');
    if (slot) { var flt = U.criarFiltroPeriodo(function (np) { periodo.tipo = np.tipo; graficos(mount, comMetricas); }, periodo.tipo); if (flt) slot.appendChild(flt); }
    var ap = box.querySelector('#vg-aplicar');
    if (ap) ap.addEventListener('click', function () { custom.inicio = box.querySelector('#vg-inicio').value; custom.fim = box.querySelector('#vg-fim').value; graficos(mount, comMetricas); });
    C.bindTooltips(box);
  }

  /* ---------------------------------------------------------------- visão por canal */
  var FASES = [
    { id: 'plano', rotulo: 'Plano' },
    { id: 'criacao', rotulo: 'Em criação' },
    { id: 'no_ar', rotulo: 'No ar' },
    { id: 'monet', rotulo: 'Monetizado' }
  ];
  function faseDe(c) {
    if (c.monetizado === true) return 3;
    if (c.status === 'no_ar') return 2;
    if (c.status === 'em_criacao' || c.status === 'ep1_pronto' || c.status === 'canal_criado') return 1;
    return 0;
  }
  function nomeUsuario() {
    try {
      var t = String((ROOT.Abacaxi.token && ROOT.Abacaxi.token()) || '').split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
      return t ? (JSON.parse(decodeURIComponent(escape(atob(t)))).nome || '') : '';
    } catch (e) { return ''; }
  }
  function prodDoCanal(id) {
    var eps = ((D().episodios && D().episodios.episodios) || []).filter(function (e) { return e.canal_id === id; });
    var r = { total: eps.length, producao: 0, revisao: 0, prontos: 0, publicados: 0, travados: 0, eps: eps };
    eps.forEach(function (e) {
      if (e.travado) r.travados++;
      if (e.etapa === 11) r.publicados++;
      else if (e.etapa >= 9) r.prontos++;
      else if (e.etapa === 8) r.revisao++;
      else r.producao++;
    });
    return r;
  }
  /* Bloqueios iguais em vários canais (ex.: verificação de identidade do YouTube) aparecem uma vez só. */
  function chaveBloqueio(b) {
    var t = String(b).toLowerCase();
    if (t.indexOf('verifica') !== -1 && t.indexOf('identidade') !== -1) return 'verificacao';
    if (t.indexOf('limite di') !== -1) return 'limite';
    return null;
  }
  var TITULO_BLOQ = { verificacao: 'Verificação de identidade do YouTube pendente', limite: 'Limite diário de envios do YouTube atingido' };
  function detalheBloq(b) {
    var d = String(b).replace(/^[^(—]*/, '').replace(/^\(([^)]*)\)\s*—?\s*/, '$1 — ').replace(/^—\s*/, '').trim();
    return d ? d.charAt(0).toUpperCase() + d.slice(1) : '';
  }
  function pendencias(canais) {
    var grupos = {}, soltos = [];
    canais.forEach(function (c) {
      (c.bloqueadores || []).forEach(function (b) {
        var k = chaveBloqueio(b);
        if (!k) { soltos.push({ canal: c, texto: b }); return; }
        grupos[k] = grupos[k] || { titulo: TITULO_BLOQ[k], canais: [], detalhe: b };
        if (grupos[k].canais.indexOf(c) === -1) grupos[k].canais.push(c);
        if (c.status === 'no_ar') grupos[k].detalhe = b;
      });
    });
    return { grupos: Object.keys(grupos).map(function (k) { return grupos[k]; }), soltos: soltos };
  }

  function logoCanal(c, cls) {
    return c.logo_url
      ? '<img class="' + cls + '" src="' + esc(c.logo_url) + '" alt="" loading="lazy">'
      : '<span class="' + cls + ' vg-logo-vazio" aria-hidden="true">' + esc((c.nome || '?').charAt(0)) + '</span>';
  }

  function blocoPrecisa(canais, eps) {
    var itens = [];
    var revisao = eps.filter(function (e) { return e.etapa === 8; });
    if (revisao.length) {
      var porCanal = {};
      revisao.forEach(function (e) { porCanal[e.canal_id] = (porCanal[e.canal_id] || 0) + 1; });
      var nomes = canais.filter(function (c) { return porCanal[c.id]; }).map(function (c) { return c.nome + ' (' + porCanal[c.id] + ')'; });
      itens.push({ tipo: 'voce', titulo: revisao.length + (revisao.length > 1 ? ' vídeos esperam sua aprovação' : ' vídeo espera sua aprovação'),
        texto: nomes.join(' · ') + '. Só você aprova — nenhum agente publica sem isso.', link: '#/producao', acao: 'Revisar agora' });
    }
    eps.filter(function (e) { return e.travado; }).forEach(function (e) {
      var c = canais.filter(function (x) { return x.id === e.canal_id; })[0];
      itens.push({ tipo: 'travado', titulo: 'Travado: ' + (e.numero != null ? 'Ep' + e.numero + ' — ' : '') + e.titulo, texto: (c ? c.nome + ' · ' : '') + (e.travado_motivo || 'motivo não registrado'), link: '#/producao', acao: 'Ver cartão' });
    });
    var p = pendencias(canais);
    p.grupos.forEach(function (g) {
      itens.push({ tipo: 'bloqueio', titulo: g.titulo, texto: 'Trava ' + (g.canais.length === canais.length ? 'os ' + g.canais.length + ' canais' : g.canais.length + (g.canais.length > 1 ? ' canais' : ' canal')) + ': ' + g.canais.map(function (c) { return c.nome; }).join(', ') + '. ' + detalheBloq(g.detalhe), canaisLogos: g.canais });
    });
    p.soltos.forEach(function (s) { itens.push({ tipo: 'bloqueio', titulo: s.canal.nome, texto: s.texto, link: '#/canais/' + s.canal.slug, acao: 'Abrir canal' }); });
    if (!itens.length) return '<div class="card vg-ok"><strong>Tudo em dia.</strong> Nenhuma aprovação pendente, nada travado e nenhum bloqueio registrado.</div>';
    return '<div class="vg-precisa">' + itens.map(function (it) {
      return '<div class="vg-p vg-p-' + it.tipo + '"><span class="vg-p-ico" aria-hidden="true">' + (it.tipo === 'voce' ? '✋' : it.tipo === 'travado' ? '⛔' : '🔒') + '</span>' +
        '<div class="vg-p-txt"><b>' + esc(it.titulo) + '</b><span>' + esc(it.texto) + '</span>' +
        (it.canaisLogos ? '<span class="vg-p-logos">' + it.canaisLogos.map(function (c) { return logoCanal(c, 'vg-mini-logo'); }).join('') + '</span>' : '') + '</div>' +
        (it.link ? '<a class="btn btn-sm ' + (it.tipo === 'voce' ? 'btn-primary' : 'btn-secondary') + '" href="' + it.link + '">' + esc(it.acao) + '</a>' : '') + '</div>';
    }).join('') + '</div>';
  }

  function cartaoCanal(c) {
    var f = faseDe(c), pr = prodDoCanal(c.id), m = c.metricas || null;
    var estagios = '<ol class="vg-fases" aria-label="Fase do canal: ' + esc(FASES[f].rotulo) + '">' + FASES.map(function (x, i) {
      return '<li class="' + (i < f ? 'feito' : i === f ? 'atual' : '') + '"><span></span>' + esc(x.rotulo) + '</li>';
    }).join('') + '</ol>';
    var semVideos = c.status === 'canal_criado' && !pr.publicados;
    var numeros = semVideos
      ? '<div class="vg-nao-existe">Canal criado no YouTube, ainda sem vídeos publicados.</div>'
      : m
      ? '<div class="vg-nums"><div><b class="num">' + (m.inscritos == null ? '—' : U.fmtInt(m.inscritos)) + '</b><span>inscritos</span></div><div><b class="num">' + (m.views_total == null ? '—' : U.fmtInt(m.views_total)) + '</b><span>views</span></div><div><b class="num">' + U.fmtInt(pr.publicados) + '</b><span>publicados</span></div></div>' +
        (m.inscritos != null && c.monetizado !== true ? '<div class="vg-monet"><div class="vg-monet-top"><span>Rumo à monetização</span><span class="num">' + U.fmtInt(m.inscritos) + ' / 1.000 inscritos</span></div><div class="progress"><i style="width:' + Math.max(0.8, Math.min(100, m.inscritos / 10)).toFixed(1) + '%"></i></div></div>' : '')
      : '<div class="vg-nao-existe">Ainda não existe no YouTube — sem inscritos nem views para mostrar.</div>';
    var prod = pr.total
      ? '<div class="vg-prod">' +
          '<span title="Em produção (etapas 1–7)"><b class="num">' + pr.producao + '</b> produzindo</span>' +
          '<span class="' + (pr.revisao ? 'alerta' : '') + '" title="Esperando sua aprovação"><b class="num">' + pr.revisao + '</b> p/ revisar</span>' +
          '<span title="Aprovados, prontos para subir ou agendados"><b class="num">' + pr.prontos + '</b> prontos</span>' +
          '<span title="Já publicados"><b class="num">' + pr.publicados + '</b> no ar</span></div>'
      : '<div class="vg-prod vazio">Nenhum vídeo na fila de produção ainda.</div>';
    var bloq = (c.bloqueadores || [])[0];
    return '<article class="vg-canal">' +
      '<a class="vg-canal-capa" href="#/canais/' + esc(c.slug) + '" aria-label="Abrir ' + esc(c.nome) + '"' + (c.banner_url ? ' style="background-image:url(\'' + esc(c.banner_url) + '\')"' : '') + '></a>' +
      '<div class="vg-canal-corpo">' +
        '<div class="vg-canal-id">' + logoCanal(c, 'vg-logo') + '<div><h3><a href="#/canais/' + esc(c.slug) + '">' + esc(c.nome) + '</a></h3><p>' + esc(c.descricao_curta || c.plataforma || '') + '</p></div>' +
        '<span class="vg-status s-' + esc(c.status) + '">' + esc(c.status_label || c.status) + '</span></div>' +
        estagios + numeros + prod +
        (bloq ? '<p class="vg-linha vg-bloq"><b>Bloqueio:</b> ' + esc(bloq) + ((c.bloqueadores || []).length > 1 ? ' <em>(+' + (c.bloqueadores.length - 1) + ')</em>' : '') + '</p>' : '') +
        (c.proximo_passo ? '<p class="vg-linha vg-prox"><b>Próximo passo:</b> ' + esc(c.proximo_passo) + '</p>' : '') +
        '<div class="vg-canal-pe">' + (c.url ? '<a class="btn btn-ghost btn-sm" href="' + esc(c.url) + '" target="_blank" rel="noopener">Ver no YouTube ↗</a>' : '<span class="caption">Canal ainda não criado</span>') +
        '<a class="btn btn-secondary btn-sm" href="#/canais/' + esc(c.slug) + '">Detalhes →</a></div>' +
      '</div></article>';
  }

  function tabelaComparativa(canais) {
    return '<div class="card vg-tabela-card"><div class="card-head"><div><h3 class="card-title">Comparativo dos canais</h3><p class="caption">Uma linha por canal — "—" quando o dado não existe.</p></div></div>' +
      '<div class="table-wrap"><table class="table vg-tabela"><thead><tr><th>Canal</th><th>Fase</th><th class="r">Inscritos</th><th class="r">Views</th><th class="r">Produzindo</th><th class="r">P/ revisar</th><th class="r">Prontos</th><th class="r">No ar</th><th class="r">Bloqueios</th></tr></thead><tbody>' +
      canais.map(function (c) {
        var pr = prodDoCanal(c.id), m = c.metricas || {};
        var n = function (v) { return v == null ? '<span class="secondary">—</span>' : U.fmtInt(v); };
        return '<tr><td><a class="vg-tab-canal" href="#/canais/' + esc(c.slug) + '">' + logoCanal(c, 'vg-mini-logo') + esc(c.nome) + '</a></td>' +
          '<td><span class="vg-status s-' + esc(c.status) + '">' + esc(FASES[faseDe(c)].rotulo) + '</span></td>' +
          '<td class="r num">' + n(m.inscritos) + '</td><td class="r num">' + n(m.views_total) + '</td>' +
          '<td class="r num">' + pr.producao + '</td><td class="r num' + (pr.revisao ? ' attention' : '') + '">' + pr.revisao + '</td>' +
          '<td class="r num">' + pr.prontos + '</td><td class="r num">' + pr.publicados + '</td>' +
          '<td class="r num' + ((c.bloqueadores || []).length ? ' attention' : '') + '">' + (c.bloqueadores || []).length + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  function proximas(canais, eps) {
    var nome = {}; canais.forEach(function (c) { nome[c.id] = c; });
    var lista = eps.filter(function (e) { return e.etapa < 11 && e.data_prevista; })
      .sort(function (a, b) { return a.data_prevista < b.data_prevista ? -1 : a.data_prevista > b.data_prevista ? 1 : (a.numero || 0) - (b.numero || 0); }).slice(0, 6);
    var corpo = lista.length ? '<ul class="vg-lista">' + lista.map(function (e) {
      var c = nome[e.canal_id] || {};
      return '<li>' + (c.nome ? logoCanal(c, 'vg-mini-logo') : '') + '<div><b>' + esc((e.numero != null ? 'Ep' + e.numero + ' — ' : '') + e.titulo) + '</b><span>' + esc((c.nome || e.canal_id) + ' · ' + (e.etapa_label || 'etapa ' + e.etapa)) + '</span></div><time>' + esc(U.fmtDate(e.data_prevista)) + '</time></li>';
    }).join('') + '</ul>' : '<div class="empty-state"><h3>Sem datas previstas</h3><p>Os vídeos com data prevista aparecem aqui.</p></div>';
    return '<div class="card"><div class="card-head"><div><h3 class="card-title">Próximas publicações</h3><p class="caption">Pela data prevista de cada vídeo</p></div><a class="card-action" href="#/producao">Produção →</a></div>' + corpo + '</div>';
  }

  function ultimasAtividades() {
    var at = (ROOT.Abacaxi.atividades || []).slice(0, 7);
    var corpo = at.length ? '<ul class="vg-lista vg-ativ">' + at.map(function (a) {
      return '<li><span class="vg-dot"></span><div><b>' + esc(a.mensagem || a.tipo || 'Atividade') + '</b><span>' + esc(a.ator || 'sistema') + '</span></div><time>' + esc(U.fmtDateTime ? U.fmtDateTime(a.quando) : a.quando) + '</time></li>';
    }).join('') + '</ul>' : '<div class="empty-state"><h3>Nenhuma atividade registrada</h3><p>Quando um agente ou você fizer algo, aparece aqui.</p></div>';
    return '<div class="card"><div class="card-head"><div><h3 class="card-title">O que aconteceu por último</h3><p class="caption">Agentes e pessoas, em ordem</p></div><a class="card-action" href="#/escritorio">Escritório →</a></div>' + corpo + '</div>';
  }

  function render(params, mount) {
    var canais = (D().canais && D().canais.canais) || [];
    var eps = (D().episodios && D().episodios.episodios) || [];
    var noAr = canais.filter(function (c) { return c.status === 'no_ar'; });
    var monet = canais.filter(function (c) { return c.monetizado === true; }).length;
    var revisao = eps.filter(function (e) { return e.etapa === 8; }).length;
    var prontos = eps.filter(function (e) { return e.etapa === 9 || e.etapa === 10; }).length;
    var publicados = eps.filter(function (e) { return e.etapa === 11; }).length;
    var s = ultimo();
    var nome = nomeUsuario();

    var frase = [];
    frase.push('<b>' + noAr.length + ' de ' + canais.length + '</b> canais no ar');
    frase.push('<b>' + monet + '</b> monetizado' + (monet === 1 ? '' : 's'));
    frase.push('<b>' + publicados + '</b> vídeo' + (publicados === 1 ? '' : 's') + ' publicado' + (publicados === 1 ? '' : 's'));
    frase.push('<b>' + prontos + '</b> pronto' + (prontos === 1 ? '' : 's') + ' para subir');

    var html = '<div class="hero vg-hero"><div><h1>' + saudacao() + (nome ? ', ' + esc(nome.split(' ')[0]) : '') + '. <em>' +
      (revisao ? revisao + (revisao > 1 ? ' vídeos esperam você.' : ' vídeo espera você.') : 'Sua operação em um só lugar.') + '</em></h1>' +
      '<p class="vg-frase">' + frase.join(' · ') + '.</p>' +
      '<div class="mt-4" style="display:flex;gap:10px;flex-wrap:wrap">' +
        (revisao ? '<a class="btn btn-primary" href="#/producao">Revisar ' + revisao + ' vídeo' + (revisao > 1 ? 's' : '') + '</a>' : '<a class="btn btn-primary" href="#/producao">Abrir produção</a>') +
        '<a class="btn btn-secondary" href="#/chat">Perguntar ao Caxy</a></div></div>' +
      '<video class="caxy-vid hero-vid" autoplay muted loop playsinline preload="metadata" poster="assets/img/caxy/caxy-trabalhando.webp" aria-label="Caxy, o mascote da Abacaxy"><source src="assets/video/caxy-trabalhando.mp4" type="video/mp4"></video></div>';

    html += '<section class="section"><div class="vg-sec-tit"><h2 class="section-title">Precisa de você agora</h2></div>' + blocoPrecisa(canais, eps) + '</section>';

    html += '<section class="section"><div class="vg-sec-tit"><h2 class="section-title">Seus ' + canais.length + ' canais</h2><a class="card-action" href="#/canais">Ver todos →</a></div>' +
      '<div class="vg-canais">' + canais.map(cartaoCanal).join('') + '</div></section>';

    html += '<section class="section">' + tabelaComparativa(canais) + '</section>';
    html += '<section class="section layout-2 vg-duas">' + proximas(canais, eps) + ultimasAtividades() + '</section>';

    var comMetricas = canais.filter(function (c) { return c.metricas && c.metricas.inscritos != null; });
    html += '<div id="vg-graficos" class="section"></div>';
    html += '<p class="caption vg-rodape">Números de ' + (s ? 'checagem de ' + esc(U.fmtDate(s.data)) : 'checagem: não disponível') +
      ' · Métricas existem para ' + comMetricas.length + ' de ' + canais.length + ' canais (' + esc(comMetricas.map(function (c) { return c.nome; }).join(', ') || 'nenhum') + ').</p>';

    mount.innerHTML = html;
    graficos(mount, comMetricas);
  }

  ROOT.Abacaxi.registerPage({ id: 'visao-geral', rota: '/visao-geral', titulo: 'Visão geral', data: ['metricas', 'metas', 'canais', 'episodios'], render: render });
})();

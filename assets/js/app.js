/* ==========================================================================
   app.js — Fundação do Abacaxi (Caxy)
   Bootstrap: portão de senha, roteador por hash, carregamento dos JSONs,
   renderização da sidebar, utilitários (formatação, marcos, filtros).
   NÃO contém dados: todo número, link e nome de episódio vive em data/*.json.
   Páginas (módulos) se registram em window.Abacaxi.registerPage() — ver
   build/CONTRACT.md. Rotas sem módulo registrado usam o render provisório
   da fundação (Visão geral) ou o placeholder "módulo em construção".
   Sem CDN, sem libs externas. Fonte única: Inter (carregada no index.html).
   ========================================================================== */
(function () {
  'use strict';

  var ROOT = typeof window !== 'undefined' ? window : globalThis;
  var DOC = typeof document !== 'undefined' ? document : null;

  /* ------------------------------------------------------------------ utils */
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtInt(value) {
    if (value == null) return '—';
    return Number(value).toLocaleString('pt-BR');
  }

  function fmtBRL(value) {
    if (value == null) return '—';
    return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function fmtPct(value, casas) {
    if (value == null) return '—';
    return Number(value).toLocaleString('pt-BR', {
      minimumFractionDigits: casas == null ? 2 : casas,
      maximumFractionDigits: casas == null ? 2 : casas
    }) + '%';
  }

  /* '2026-12-06' -> '06/12/2026'. Entrada inválida volta como está. */
  function fmtDate(iso) {
    if (!iso) return '—';
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    if (!m) return String(iso);
    return m[3] + '/' + m[2] + '/' + m[1];
  }

  /* '2026-12-06T09:00:00-03:00' -> '06/12/2026 09:00' */
  function fmtDateTime(iso) {
    if (!iso) return '—';
    var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(iso));
    if (!m) return fmtDate(iso);
    return m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4] + ':' + m[5];
  }

  /* segundos -> '31:32' (mm:ss) ou '1:05:09' (h:mm:ss) */
  function fmtDuration(segundos) {
    if (segundos == null) return '—';
    var s = Math.round(Number(segundos));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var r = s % 60;
    var mm = h > 0 ? String(m).padStart(2, '0') : String(m);
    var ss = String(r).padStart(2, '0');
    return h > 0 ? h + ':' + mm + ':' + ss : mm + ':' + ss;
  }

  /* horas decimais pt-BR: 2.7 -> '2,7 h' */
  function fmtHoras(horas) {
    if (horas == null) return '—';
    return Number(horas).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' h';
  }

  /* Dias entre duas datas 'YYYY-MM-DD' (dataB - dataA). */
  function diasEntre(dataA, dataB) {
    var a = new Date(dataA + 'T00:00:00-03:00');
    var b = new Date(dataB + 'T00:00:00-03:00');
    return Math.round((b - a) / 86400000);
  }

  /* ------------------------------------------------------------------ marcos */
  var ALVO_KEYS = ['alvo_inscritos', 'alvo_seguidores', 'alvo_vendas_brl', 'alvo_views', 'alvo_reels', 'alvo_horas'];

  /*
   * Marcos de uma meta: valor = min(alvo, atual + ritmo x dias desde o
   * snapshot), arredondado para baixo. NUNCA digitados: o cálculo vive aqui.
   * dataReferencia = data do snapshot atual ('YYYY-MM-DD').
   * Retorna [{ data, valor }] ou [] quando a meta não tem ritmo/prazo.
   */
  function calcularMarcos(meta, dataReferencia) {
    if (!meta || !meta.marcos_calculados_em_js || !meta.ritmo_necessario_dia || !meta.marcos_datas) return [];
    var alvoKey = null;
    for (var i = 0; i < ALVO_KEYS.length; i++) {
      if (meta[ALVO_KEYS[i]] != null) { alvoKey = ALVO_KEYS[i]; break; }
    }
    if (!alvoKey) return [];
    var atualKey = alvoKey.replace('alvo_', '');
    var atual = meta.atual && meta.atual[atualKey];
    if (atual == null) return [];
    var alvo = meta[alvoKey];
    var ritmo = Number(meta.ritmo_necessario_dia);
    return meta.marcos_datas.map(function (data) {
      /* O marco na data do prazo é o próprio alvo, por definição. */
      if (meta.prazo && data === meta.prazo) return { data: data, valor: alvo };
      var dias = diasEntre(dataReferencia, data);
      var valor = Math.floor(Number(atual) + ritmo * dias);
      if (valor > alvo) valor = alvo;
      if (valor < Number(atual)) valor = Number(atual);
      return { data: data, valor: valor };
    });
  }

  /* ------------------------------------------------------------------ filtros de período */
  var PERIODOS = [
    { id: 'hoje', label: 'Hoje' },
    { id: '7', label: '7 dias' },
    { id: '30', label: '30 dias' },
    { id: '90', label: '90 dias' },
    { id: 'custom', label: 'Personalizado' }
  ];

  /*
   * Filtra snapshots por período, SEM inventar pontos: devolve só os
   * snapshots reais dentro do intervalo. A referência é a data do snapshot
   * mais recente (os dados são manuais, não ao vivo).
   * periodo: { tipo: 'hoje'|'7'|'30'|'90'|'custom', inicio?, fim? }
   * Retorna { pontos: [...], nota: string|null }.
   */
  function filtrarSnapshots(snapshots, periodo) {
    var lista = (snapshots || []).slice().sort(function (a, b) {
      return a.data < b.data ? -1 : 1;
    });
    if (lista.length === 0) {
      return { pontos: [], nota: 'Sem snapshots. A série histórica começa em 06/12/2026.' };
    }
    var ref = lista[lista.length - 1].data;
    var inicio = null;
    var fim = ref;
    if (periodo.tipo === 'hoje') {
      inicio = ref;
    } else if (periodo.tipo === '7' || periodo.tipo === '30' || periodo.tipo === '90') {
      var dias = Number(periodo.tipo) - 1;
      var d = new Date(ref + 'T00:00:00-03:00');
      d.setDate(d.getDate() - dias);
      inicio = d.toISOString().slice(0, 10);
    } else if (periodo.tipo === 'custom') {
      inicio = periodo.inicio || null;
      fim = periodo.fim || ref;
    }
    var pontos = lista.filter(function (s) {
      return (!inicio || s.data >= inicio) && (!fim || s.data <= fim);
    });
    var nota = null;
    if (pontos.length === 0) {
      nota = 'Sem snapshots neste período. A série histórica começa em 06/12/2026.';
    } else if (pontos.length === 1) {
      nota = 'Série histórica começa em ' + fmtDate(pontos[0].data) + ' — 1 ponto. A linha da meta é referência, não dado.';
    }
    return { pontos: pontos, nota: nota };
  }

  /* ------------------------------------------------------------------ dados */
  var DATA_FILES = {
    meta: 'data/meta.json',
    canais: 'data/canais.json',
    episodios: 'data/episodios.json',
    metricas: 'data/metricas.json',
    afiliados: 'data/afiliados.json',
    rotinas: 'data/rotinas.json',
    agentes: 'data/agentes.json',
    metas: 'data/metas.json',
    integracoes: 'data/integracoes.json',
    'producao-extra': 'data/producao-extra.json'
  };

  var cache = {};
  var failed = {};

  function loadJSON(nome) {
    if (cache[nome]) return Promise.resolve(cache[nome]);
    if (failed[nome]) return Promise.reject(failed[nome]);
    return fetch(DATA_FILES[nome])
      .then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status + ' ao carregar ' + DATA_FILES[nome]);
        return resp.json();
      })
      .then(function (json) {
        cache[nome] = json;
        return json;
      })
      .catch(function (err) {
        failed[nome] = err;
        throw err;
      });
  }

  function loadAll(nomes) {
    return Promise.all(nomes.map(function (n) { return loadJSON(n); }));
  }

  function retryData(nomes) {
    nomes.forEach(function (n) { delete failed[n]; delete cache[n]; });
    return loadAll(nomes);
  }

  /* ------------------------------------------------------------------ ícones (SVG inline, sem emoji) */
  var ICONS = {
    visao: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    canais: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M8 21h8M12 19v2"/></svg>',
    producao: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M12 2v20"/></svg>',
    agentes: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
    afiliados: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    integracoes: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 2v6M15 2v6M7 8h10v4a5 5 0 0 1-10 0V8zM12 17v5"/></svg>',
    rotinas: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    alerta: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
    vazio: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/></svg>',
    cadeado: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
  };

  /* ------------------------------------------------------------------ navegação */
  var NAV = [
    { id: 'visao-geral', rota: '/visao-geral', label: 'Visão geral', icon: 'visao' },
    { id: 'canais', rota: '/canais', label: 'Canais', icon: 'canais', submenu: true },
    { id: 'producao', rota: '/producao', label: 'Produção', icon: 'producao', badge: 'producao' },
    { id: 'agentes', rota: '/agentes', label: 'Agentes', icon: 'agentes' },
    { id: 'chat', rota: '/chat', label: 'Chat', icon: 'chat' },
    { id: 'afiliados', rota: '/afiliados', label: 'Afiliados', icon: 'afiliados' },
    { id: 'integracoes', rota: '/integracoes', label: 'Integrações', icon: 'integracoes' },
    { id: 'rotinas', rota: '/rotinas', label: 'Rotinas e Objetivos', icon: 'rotinas', badge: 'rotinas' }
  ];

  /* Nomes dos canais para o submenu, antes dos JSONs carregarem. */
  var CANAIS_FALLBACK = [
    { slug: 'dobra', nome: 'Dobra da Página' },
    { slug: 'explicando-financas', nome: 'Explicando Finanças' },
    { slug: 'goat-gta6', nome: 'GOAT Momentos GTA 6' },
    { slug: 'infantil-cristao', nome: 'Durma com a Bíblia (Kids)' }
  ];

  var badges = { producao: 0, rotinas: 0 };

  function rotaAtiva() {
    var hash = (ROOT.location && ROOT.location.hash) || '';
    var path = hash.replace(/^#/, '') || '/visao-geral';
    if (path.charAt(0) !== '/') path = '/' + path;
    return path;
  }

  function renderSidebar() {
    if (!DOC) return;
    var nav = DOC.getElementById('sidebar-nav');
    if (!nav) return;
    var path = rotaAtiva();
    var canais = (cache.canais && cache.canais.canais) || null;
    var subs = canais
      ? canais.map(function (c) { return { slug: c.slug, nome: c.nome }; })
      : CANAIS_FALLBACK;

    var html = NAV.map(function (item) {
      var ativo = path === item.rota || (item.id !== 'visao-geral' && path.indexOf(item.rota + '/') === 0) || (item.id === 'canais' && path.indexOf('/canais') === 0);
      var badgeHtml = '';
      if (item.badge === 'producao' && badges.producao > 0) {
        badgeHtml = '<span class="nav-badge"><span class="dot"></span>' + badges.producao + ' travado</span>';
      }
      if (item.badge === 'rotinas' && badges.rotinas > 0) {
        badgeHtml = '<span class="nav-badge"><span class="dot"></span>pendente</span>';
      }
      var out = '<a class="nav-item' + (ativo ? ' active' : '') + '" href="#' + item.rota + '"' +
        (ativo ? ' aria-current="page"' : '') + '>' +
        (ICONS[item.icon] || '') + '<span>' + escapeHtml(item.label) + '</span>' + badgeHtml + '</a>';
      if (item.submenu) {
        out += '<div class="nav-sub">' + subs.map(function (c) {
          var subAtivo = path === '/canais/' + c.slug;
          return '<a class="nav-item' + (subAtivo ? ' active' : '') + '" href="#/canais/' + c.slug + '"' +
            (subAtivo ? ' aria-current="page"' : '') + '><span>' + escapeHtml(c.nome) + '</span></a>';
        }).join('') + '</div>';
      }
      return out;
    }).join('');
    nav.innerHTML = html;
  }

  /* Atualiza os badges de atenção a partir dos dados reais. */
  function atualizarBadges() {
    var travados = 0;
    if (cache.episodios && cache.episodios.episodios) {
      travados = cache.episodios.episodios.filter(function (e) { return e.travado; }).length;
    }
    var verifPendente = false;
    if (cache.integracoes && cache.integracoes.integracoes) {
      verifPendente = cache.integracoes.integracoes.some(function (i) {
        return i.id === 'verificacao-identidade-youtube' && i.status === 'pendente';
      });
    }
    badges = { producao: travados, rotinas: verifPendente ? 1 : 0 };
    renderSidebar();
  }

  /* ------------------------------------------------------------------ roteador */
  var pages = {};
  var ROUTE_DATA = {
    '/visao-geral': ['metricas', 'metas', 'canais', 'episodios'],
    '/canais': ['canais', 'episodios', 'metricas'],
    '/producao': ['episodios', 'canais', 'producao-extra'],
    '/agentes': ['agentes'],
    '/chat': ['metricas', 'episodios', 'metas', 'afiliados', 'agentes', 'rotinas', 'canais', 'integracoes'],
    '/afiliados': ['afiliados', 'episodios', 'metricas', 'metas'],
    '/integracoes': ['integracoes'],
    '/rotinas': ['rotinas', 'metas', 'agentes']
  };

  function matchRoute(pattern, path) {
    var pParts = pattern.split('/').filter(Boolean);
    var parts = path.split('/').filter(Boolean);
    if (pParts.length !== parts.length) return null;
    var params = {};
    for (var i = 0; i < pParts.length; i++) {
      if (pParts[i].charAt(0) === ':') params[pParts[i].slice(1)] = decodeURIComponent(parts[i]);
      else if (pParts[i] !== parts[i]) return null;
    }
    return params;
  }

  function encontrarPagina(path) {
    var ids = Object.keys(pages);
    for (var i = 0; i < ids.length; i++) {
      var page = pages[ids[i]];
      var params = matchRoute(page.rota, path);
      if (params) return { page: page, params: params };
    }
    return null;
  }

  function registerPage(def) {
    if (!def || !def.id || !def.rota || typeof def.render !== 'function') {
      throw new Error('registerPage: definição inválida (id, rota e render são obrigatórios). Ver build/CONTRACT.md.');
    }
    pages[def.id] = def;
  }

  function skeletonHTML() {
    return '<div class="section">' +
      '<div class="skeleton skeleton-title mb-4"></div>' +
      '<div class="kpi-grid"><div class="card"><div class="skeleton skeleton-kpi mb-2"></div><div class="skeleton skeleton-text"></div></div>' +
      '<div class="card"><div class="skeleton skeleton-kpi mb-2"></div><div class="skeleton skeleton-text"></div></div>' +
      '<div class="card"><div class="skeleton skeleton-kpi mb-2"></div><div class="skeleton skeleton-text"></div></div>' +
      '<div class="card"><div class="skeleton skeleton-kpi mb-2"></div><div class="skeleton skeleton-text"></div></div></div>' +
      '<p class="caption mt-4">Carregando dados…</p></div>';
  }

  function erroHTML(nomes, err) {
    return '<div class="notice notice-danger"><strong>Não foi possível carregar ' +
      escapeHtml(nomes.join(', ')) + '.</strong> Última atualização conhecida: 06/12/2026.' +
      (err ? '<br><span class="caption">' + escapeHtml(err.message || String(err)) + '</span>' : '') + '</div>' +
      '<button class="btn btn-secondary" type="button" data-retry> Tentar novamente</button>';
  }

  function placeholderHTML(titulo, texto) {
    return '<div class="page-head"><h1 class="page-title">' + escapeHtml(titulo) + '</h1></div>' +
      '<div class="card"><div class="empty-state">' + ICONS.vazio +
      '<h3>Módulo em construção</h3><p>' + escapeHtml(texto) + '</p>' +
      '<a class="btn btn-secondary" href="#/visao-geral">Voltar à Visão geral</a>' +
      '</div></div>';
  }

  /* Render provisório da fundação para a Visão geral — o módulo Visão geral
     (parte 2) o substitui ao se registrar via registerPage(). */
  function renderVisaoGeralProvisoria(mount) {
    var snap = (cache.metricas && cache.metricas.snapshots && cache.metricas.snapshots[cache.metricas.snapshots.length - 1]) || null;
    var yt = snap ? snap.youtube : { inscritos: 7, views_total: 52, horas_exibicao: 2.7, views_por_video: { ep1: 26, trailer: 5 }, views_sem_origem_identificada: 21 };
    var ig = snap ? snap.instagram : { seguidores: 1, posts: 4 };
    var bloqueadores = [];
    (cache.canais && cache.canais.canais || []).forEach(function (c) {
      (c.bloqueadores || []).forEach(function (b) { bloqueadores.push({ canal: c.nome, texto: b }); });
    });
    var travado = (cache.episodios && cache.episodios.episodios || []).filter(function (e) { return e.travado; })[0];
    mount.innerHTML =
      '<div class="page-head"><h1 class="page-title">Visão geral</h1>' +
      '<p>Resumo do dia a partir do snapshot de ' + fmtDate(snap ? snap.data : '2026-12-06') + '. Os módulos de cada área (gráficos, Kanban, Chat) chegam nas próximas partes da Fase 4.</p></div>' +
      '<div class="kpi-grid">' +
      '<div class="card"><div class="kpi-label">Inscritos YouTube</div><div class="kpi-value num">' + fmtInt(yt.inscritos) + '</div><div class="kpi-sub">de 1.000 para monetizar · faltam <strong>993</strong></div><p class="source-line">Fonte: YouTube Studio · ' + fmtDate(snap ? snap.data : '2026-12-06') + '</p></div>' +
      '<div class="card"><div class="kpi-label">Horas de exibição</div><div class="kpi-value num">' + fmtHoras(yt.horas_exibicao) + '</div><div class="kpi-sub">de 4.000 h para monetizar · faltam <strong>3.997,3 h</strong></div><p class="source-line">Fonte: YouTube Studio · ' + fmtDate(snap ? snap.data : '2026-12-06') + '</p></div>' +
      '<div class="card"><div class="kpi-label">Visualizações</div><div class="kpi-value num">' + fmtInt(yt.views_total) + '</div><div class="kpi-sub">ep1: ' + fmtInt(yt.views_por_video.ep1) + ' · trailer: ' + fmtInt(yt.views_por_video.trailer) + ' · <span class="attention">' + fmtInt(yt.views_sem_origem_identificada) + ' sem origem identificada</span></div><p class="source-line">Fonte: YouTube Studio · ' + fmtDate(snap ? snap.data : '2026-12-06') + '</p></div>' +
      '<div class="card"><div class="kpi-label">Seguidores Instagram</div><div class="kpi-value num">' + fmtInt(ig.seguidores) + '</div><div class="kpi-sub">@dobradapaginaoficial · ' + fmtInt(ig.posts) + ' posts</div><p class="source-line">Fonte: instagram-cli · ' + fmtDate(snap ? snap.data : '2026-12-06') + '</p></div>' +
      '</div>' +
      (bloqueadores.length || travado
        ? '<div class="section"><h2 class="section-title">Bloqueadores</h2><div class="grid mt-4">' +
          bloqueadores.map(function (b) {
            return '<div class="card card-blocker-warning"><div class="card-head"><h3 class="card-title">' + escapeHtml(b.canal) + '</h3><span class="badge badge-warning">Pendente</span></div><p>' + escapeHtml(b.texto) + '</p></div>';
          }).join('') +
          (travado
            ? '<div class="card card-blocker-danger"><div class="card-head"><h3 class="card-title">Ep' + travado.numero + ' — ' + escapeHtml(travado.titulo) + '</h3><span class="badge badge-danger">Travado</span></div><p>' + escapeHtml(travado.travado_motivo || '') + '</p></div>'
            : '') +
          '</div></div>'
        : '') +
      '<p class="caption">Render provisório da fundação — o módulo Visão geral substitui esta tela ao se registrar. Dados: data/metricas.json, data/canais.json, data/episodios.json.</p>';
  }

  function render() {
    if (!DOC) return;
    var mount = DOC.getElementById('app');
    if (!mount) return;
    var path = rotaAtiva();
    if (path === '/') {
      ROOT.location.hash = '#/visao-geral';
      return;
    }
    var achado = encontrarPagina(path);
    var base = path.split('/').slice(0, 2).join('/') || '/visao-geral';
    var nomes = (achado && achado.page.data) || ROUTE_DATA[base] || ROUTE_DATA['/visao-geral'];
    var titulo = 'Área';

    mount.innerHTML = skeletonHTML();
    renderSidebar();
    fecharMenuMobile();

    loadAll(nomes)
      .then(function () {
        atualizarBadges();
        if (achado) {
          mount.innerHTML = '';
          achado.page.render(achado.params, mount);
          return;
        }
        if (path === '/visao-geral') {
          renderVisaoGeralProvisoria(mount);
          return;
        }
        var item = null;
        NAV.forEach(function (n) { if (n.rota === base) item = n; });
        titulo = item ? item.label : 'Área';
        if (base === '/canais' && path.split('/').length === 3) {
          var slug = path.split('/')[2];
          var canal = (cache.canais && cache.canais.canais || []).filter(function (c) { return c.slug === slug; })[0];
          if (!canal) {
            ROOT.location.hash = '#/canais';
            return;
          }
          titulo = canal.nome;
        }
        mount.innerHTML = placeholderHTML(titulo,
          'O módulo "' + titulo + '" ainda não foi construído. Ele será montado sobre esta fundação (roteador, JSONs e design system) e registrado em window.Abacaxi.registerPage().');
      })
      .catch(function (err) {
        mount.innerHTML = erroHTML(nomes, err);
        var btn = mount.querySelector('[data-retry]');
        if (btn) btn.addEventListener('click', function () { retryData(nomes).then(render, render); });
      });
  }

  /* ------------------------------------------------------------------ menu mobile */
  function fecharMenuMobile() {
    if (!DOC) return;
    DOC.body.classList.remove('nav-open');
    var btn = DOC.getElementById('menu-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function initMenuMobile() {
    if (!DOC) return;
    var btn = DOC.getElementById('menu-btn');
    var overlay = DOC.getElementById('sidebar-overlay');
    if (btn) btn.addEventListener('click', function () {
      var aberto = DOC.body.classList.toggle('nav-open');
      btn.setAttribute('aria-expanded', aberto ? 'true' : 'false');
    });
    if (overlay) overlay.addEventListener('click', fecharMenuMobile);
    DOC.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') fecharMenuMobile();
    });
    var nav = DOC.getElementById('sidebar-nav');
    if (nav) nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) fecharMenuMobile();
    });
  }

  /* ------------------------------------------------------------------ mascote */
  var MASCOTE_FALLBACK = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">' +
    '<rect width="72" height="72" rx="36" fill="#161b22"/>' +
    '<text x="36" y="46" font-family="Inter,sans-serif" font-size="32" font-weight="800" fill="#a3e635" text-anchor="middle">C</text></svg>'
  );

  function injetarMascote() {
    if (!DOC) return;
    var aplicar = function (src) {
      var imgs = DOC.querySelectorAll('[data-mascote]');
      for (var i = 0; i < imgs.length; i++) imgs[i].src = src;
    };
    fetch('assets/img/caxy-mascote.txt')
      .then(function (resp) { if (!resp.ok) throw new Error('HTTP ' + resp.status); return resp.text(); })
      .then(function (txt) { aplicar(txt.trim()); })
      .catch(function () { aplicar(MASCOTE_FALLBACK); });
  }

  /* ------------------------------------------------------------------ rodapé */
  function atualizarRodape() {
    if (!DOC) return;
    loadJSON('meta').then(function (meta) {
      var data = fmtDate(meta.atualizado_em);
      var el1 = DOC.getElementById('footer-updated');
      var el2 = DOC.getElementById('sidebar-updated');
      if (el1) el1.textContent = 'Dados atualizados em ' + data;
      if (el2) el2.textContent = 'Última atualização dos dados: ' + data;
    }).catch(function () { /* mantém o texto estático do HTML */ });
  }

  /* ------------------------------------------------------------------ tooltip */
  function initTooltip() {
    if (!DOC) return;
    var tip = null;
    function mostrar(alvo) {
      var texto = alvo.getAttribute('data-tooltip');
      if (!texto) return;
      esconder();
      tip = DOC.createElement('div');
      tip.className = 'abacaxi-tooltip';
      tip.setAttribute('role', 'tooltip');
      tip.textContent = texto;
      DOC.body.appendChild(tip);
      var r = alvo.getBoundingClientRect();
      var tw = tip.offsetWidth;
      var th = tip.offsetHeight;
      var left = Math.max(8, Math.min(r.left + (r.width - tw) / 2, ROOT.innerWidth - tw - 8));
      var top = r.bottom + 8;
      if (top + th > ROOT.innerHeight - 8) top = r.top - th - 8;
      tip.style.left = left + 'px';
      tip.style.top = (top + (ROOT.scrollY || 0)) + 'px';
    }
    function esconder() {
      if (tip && tip.parentNode) tip.parentNode.removeChild(tip);
      tip = null;
    }
    DOC.addEventListener('mouseover', function (e) {
      var alvo = e.target.closest ? e.target.closest('[data-tooltip]') : null;
      if (alvo) mostrar(alvo);
      else esconder();
    });
    DOC.addEventListener('focusin', function (e) {
      var alvo = e.target.closest ? e.target.closest('[data-tooltip]') : null;
      if (alvo) mostrar(alvo);
    });
    DOC.addEventListener('focusout', esconder);
    DOC.addEventListener('click', esconder);
  }

  /* ------------------------------------------------------------------ filtro de período (componente) */
  function criarFiltroPeriodo(onChange, inicial) {
    if (!DOC) return null;
    var wrap = DOC.createElement('div');
    wrap.className = 'period-filter';
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Filtro de período');
    var atual = inicial || '30';
    var botoes = {};
    PERIODOS.forEach(function (p) {
      var b = DOC.createElement('button');
      b.type = 'button';
      b.textContent = p.label;
      b.setAttribute('data-periodo', p.id);
      if (p.id === atual) b.classList.add('active');
      b.addEventListener('click', function () {
        atual = p.id;
        Object.keys(botoes).forEach(function (k) { botoes[k].classList.toggle('active', k === atual); });
        if (onChange) onChange({ tipo: p.id });
      });
      botoes[p.id] = b;
      wrap.appendChild(b);
    });
    /* Inputs de data para "Personalizado" — o módulo dono os exibe quando o tipo for custom. */
    wrap.getPeriodo = function () { return { tipo: atual }; };
    return wrap;
  }

  /* ------------------------------------------------------------------ portão de senha */
  var SENHA = 'caxy123';

  function mostrarShell() {
    if (!DOC) return;
    var gate = DOC.getElementById('login-gate');
    var shell = DOC.getElementById('shell');
    if (gate) gate.hidden = true;
    if (shell) shell.hidden = false;
  }

  function mostrarGate() {
    if (!DOC) return;
    var gate = DOC.getElementById('login-gate');
    var shell = DOC.getElementById('shell');
    if (gate) gate.hidden = false;
    if (shell) shell.hidden = true;
  }

  function initGate() {
    if (!DOC) return;
    var form = DOC.getElementById('login-form');
    var input = DOC.getElementById('login-senha');
    var erro = DOC.getElementById('login-erro');
    if (!form || !input) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (input.value === SENHA) {
        try { ROOT.localStorage.setItem('caxy_autenticado', 'sim'); } catch (err) { /* sem storage: sessão só */ }
        mostrarShell();
        boot();
      } else {
        if (erro) erro.textContent = 'Senha incorreta.';
        input.select();
      }
    });
    input.focus();
  }

  /* ------------------------------------------------------------------ boot */
  var iniciado = false;
  function boot() {
    if (iniciado || !DOC) return;
    iniciado = true;
    injetarMascote();
    initMenuMobile();
    initTooltip();
    atualizarRodape();
    renderSidebar();
    render();
    ROOT.addEventListener('hashchange', render);
    /* Carrega em segundo plano os JSONs dos badges (episódios + integrações). */
    loadAll(['episodios', 'integracoes']).then(atualizarBadges).catch(function () { /* badges ficam zerados */ });
  }

  /* ------------------------------------------------------------------ API pública */
  var Abacaxi = {
    versao: 'fundacao-1.0.0',
    data: cache,
    pages: pages,
    registerPage: registerPage,
    loadJSON: loadJSON,
    loadAll: loadAll,
    retryData: retryData,
    utils: {
      fmtInt: fmtInt, fmtBRL: fmtBRL, fmtPct: fmtPct,
      fmtDate: fmtDate, fmtDateTime: fmtDateTime,
      fmtDuration: fmtDuration, fmtHoras: fmtHoras,
      escapeHtml: escapeHtml, diasEntre: diasEntre,
      calcularMarcos: calcularMarcos,
      filtrarSnapshots: filtrarSnapshots,
      criarFiltroPeriodo: criarFiltroPeriodo,
      PERIODOS: PERIODOS
    }
  };
  ROOT.Abacaxi = Abacaxi;

  /* Boot no navegador: portão primeiro; shell só depois da senha. */
  if (DOC) {
    var autenticado = false;
    try { autenticado = ROOT.localStorage.getItem('caxy_autenticado') === 'sim'; } catch (err) { autenticado = false; }
    if (autenticado) {
      mostrarShell();
      boot();
    } else {
      mostrarGate();
      injetarMascote();
      initGate();
    }
  }
})();

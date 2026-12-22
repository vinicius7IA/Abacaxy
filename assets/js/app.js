/* ==========================================================================
   app.js · Fundação do Abacaxi (Caxy)
   Bootstrap: portão de senha, roteador por hash, carregamento dos JSONs,
   renderização da sidebar, utilitários (formatação, marcos, filtros).
   NÃO contém dados: todo número, link e nome de episódio vive em data/*.json.
   Páginas (módulos) se registram em window.Abacaxi.registerPage() · ver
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
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
      .replace(/\s+—\s+/g, ' · ');  /* sem travessão longo na tela: vira ponto médio */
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
      nota = 'Série histórica começa em ' + fmtDate(pontos[0].data) + ' · 1 ponto. A linha da meta é referência, não dado.';
    }
    return { pontos: pontos, nota: nota };
  }

  /* ------------------------------------------------------------------ dados */
  var cache = {};
  var failed = {};

  /* Os dados vêm SÓ do servidor (/api/data, com login). Nada de arquivo estático público. */
  function loadJSON(nome) {
    if (cache[nome]) return Promise.resolve(cache[nome]);
    var err = failed[nome] || new Error('Dados de "' + nome + '" não disponíveis agora.');
    failed[nome] = err;
    return Promise.reject(err);
  }

  function loadAll(nomes) {
    return Promise.all(nomes.map(function (n) { return loadJSON(n); }));
  }

  function retryData(nomes) {
    nomes.forEach(function (n) { delete failed[n]; });
    return (backend ? carregarDoBackend() : Promise.resolve()).then(function () { return loadAll(nomes); });
  }

  /* ------------------------------------------------------------------ ícones (SVG inline, sem emoji) */
  var ICONS = {
    visao: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7.5" height="9" rx="2.2"/><rect x="13.5" y="12" width="7.5" height="9" rx="2.2"/><rect x="3" y="15" width="7.5" height="6" rx="2.2"/><rect class="ac" x="13.5" y="3" width="7.5" height="6" rx="2.2"/></svg>',
    canais: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6.5" width="19" height="13" rx="3.2"/><path d="M8.5 3 12 6.5 15.5 3"/><rect class="ac" x="6" y="10" width="7" height="2.4" rx="1.2"/></svg>',
    producao: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="3.2"/><path d="M8 21h8M12 17v4"/><path class="ac" d="M10.3 8.2v4.6l4-2.3z"/></svg>',
    agentes: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="7.5" width="15" height="12" rx="3.6"/><path d="M12 4.6v2.9M2.5 12.5v2.5M21.5 12.5V15"/><circle cx="9.3" cy="13" r="1.1"/><circle cx="14.7" cy="13" r="1.1"/><circle class="ac" cx="12" cy="3.4" r="1.7"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.6c0 4.3-3.8 7.7-8.5 7.7-1.2 0-2.3-.2-3.3-.6L3.5 20.5l1.4-4.1A7.3 7.3 0 0 1 3.5 11.6C3.5 7.4 7.3 4 12 4s8.5 3.4 8.5 7.6z"/><circle class="ac" cx="8.4" cy="11.6" r="1.3"/><circle class="ac" cx="12" cy="11.6" r="1.3"/><circle class="ac" cx="15.6" cy="11.6" r="1.3"/></svg>',
    afiliados: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11.6V4.8c0-.7.6-1.3 1.3-1.3h6.8c.4 0 .7.1.9.4l8.6 8.6c.5.5.5 1.3 0 1.8l-6.8 6.8c-.5.5-1.3.5-1.8 0l-8.6-8.6a1.3 1.3 0 0 1-.4-.9z"/><circle class="ac" cx="8" cy="8" r="1.9"/></svg>',
    integracoes: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 2.5v5M15 2.5v5M6.5 7.5h11v3.8a5.5 5.5 0 0 1-11 0z"/><path d="M12 16.8v4.7"/><circle class="ac" cx="12" cy="11.4" r="1.8"/></svg>',
    rotinas: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M9.5 2.5h5M12 9v4l2.7 1.7"/><circle class="ac" cx="18.6" cy="5.4" r="1.7"/></svg>',
    alerta: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
    vazio: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/></svg>',
    reuniao: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6.5" cy="6.5" r="2.2"/><circle cx="17.5" cy="6.5" r="2.2"/><circle cx="12" cy="19.3" r="2.2"/><rect class="ac" x="6" y="11" width="12" height="4.2" rx="2.1"/></svg>',
    escritorio: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 21V8.2L12 3.5l7.5 4.7V21M2.5 21h19M8.5 10.5h1.5M14 10.5h1.5M8.5 14h1.5M14 14h1.5"/><rect class="ac" x="10.4" y="16.5" width="3.2" height="4.5" rx="1"/></svg>',
    receita: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3.5V20h16.5"/><path d="M7.5 15.5l3.8-4 3 3 4.2-5"/><circle class="ac" cx="18.6" cy="9.4" r="1.8"/></svg>',
    objetivos: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="4"/><path d="M14 10l5.5-5.5M17 3.5h3.5V7"/><circle class="ac" cx="11" cy="13" r="1.7"/></svg>',
    biblioteca: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.2c0-1.2.9-2.2 2.1-2.2h4.1l2 2.2h7.7c1.2 0 2.1.9 2.1 2.1v8.6c0 1.2-.9 2.1-2.1 2.1H5.1C3.9 20 3 19 3 17.9z"/><rect class="ac" x="7" y="12" width="10" height="2.4" rx="1.2"/></svg>',
    relatorios: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3h8.2l4.3 4.3V19c0 1.1-.9 2-2 2h-10.5c-1.1 0-2-.9-2-2V5c0-1.1.9-2 2-2z"/><path d="M14.5 3v4.5H19"/><rect class="ac" x="8" y="14" width="2.2" height="4" rx="1"/><rect class="ac" x="11.4" y="11.5" width="2.2" height="6.5" rx="1"/></svg>',
    conta: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="8" r="4"/><path d="M3.5 20.5a7.5 7.5 0 0 1 11.6-6.3"/><circle class="ac" cx="18.2" cy="18" r="2.6"/></svg>',
    muse: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.2 5.3L20 9l-4.2 3.9L17 19l-5-2.9L7 19l1.2-6.1L4 9l5.8-.7L12 3z"/></svg>',
    lives: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 8a5.7 5.7 0 0 0 0 8M16 8a5.7 5.7 0 0 1 0 8M5.2 5.2a9.6 9.6 0 0 0 0 13.6M18.8 5.2a9.6 9.6 0 0 1 0 13.6"/><circle class="ac" cx="12" cy="12" r="2.4"/></svg>',
    prompts: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3.2"/><path d="M7 9.2l3 2.8-3 2.8"/><rect class="ac" x="12.5" y="14" width="5" height="2.2" rx="1.1"/></svg>',
    brand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-1.2-1-1.6-1-2.6 0-.9.7-1.6 1.6-1.6H16a5 5 0 0 0 5-5C21 6.4 17 3 12 3z"/><circle class="ac" cx="7.6" cy="11" r="1.4"/><circle class="ac" cx="10.4" cy="7.2" r="1.4"/><circle class="ac" cx="15" cy="7.6" r="1.4"/></svg>',
    estudio: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="18" height="11.5" rx="2.6"/><path d="M3.6 9 5.4 4.3h13.2L20.4 9M9.4 4.3 8 9M14.6 4.3 13.2 9"/><circle class="ac" cx="16.6" cy="15" r="1.9"/></svg>',
    config: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h3M13 17h7"/><circle class="ac" cx="16" cy="7" r="2.3"/><circle class="ac" cx="10" cy="17" r="2.3"/></svg>',
    logs: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6.5h10M9.5 12h10M9.5 17.5h7"/><circle class="ac" cx="5" cy="6.5" r="1.6"/><circle class="ac" cx="5" cy="12" r="1.6"/><circle class="ac" cx="5" cy="17.5" r="1.6"/></svg>',
    monet: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M14.6 9.4c-.5-.9-1.5-1.4-2.6-1.4-1.4 0-2.5.8-2.5 2s1.1 1.6 2.5 1.9 2.5.8 2.5 2-1.1 2.1-2.5 2.1c-1.2 0-2.2-.6-2.7-1.5M12 6.3V8M12 16v1.7"/><path class="ac" d="M19.4 1.8l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z"/></svg>',
    cadeado: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10.5" width="16" height="10.5" rx="3"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/><rect class="ac" x="10.8" y="14" width="2.4" height="4" rx="1.2"/></svg>',
  };

  /* ------------------------------------------------------------------ navegação */
  var NAV = [
    { secao: 'Operação' },
    { id: 'visao-geral', rota: '/visao-geral', label: 'Visão geral', icon: 'visao', mobile: true },
    { id: 'producao', rota: '/producao', label: 'Produção', icon: 'producao', badge: 'producao', mobile: true },
    { id: 'estudio', rota: '/estudio', label: 'Estúdio', icon: 'estudio' },
    { id: 'canais', rota: '/canais', label: 'Canais', icon: 'canais', submenu: true, mobile: true },
    { id: 'lives', rota: '/lives', label: 'Lives', icon: 'lives' },
    { id: 'escritorio', rota: '/escritorio', label: 'Escritório', icon: 'escritorio', mobile: true },
    { id: 'reuniao', rota: '/reuniao', label: 'Sala de Reunião', icon: 'reuniao', mobile: true },
    { secao: 'Equipe' },
    { id: 'agentes', rota: '/agentes', label: 'Agentes', icon: 'agentes', mobile: true },
    { id: 'rotinas', rota: '/rotinas', label: 'Rotinas', icon: 'rotinas' },
    { id: 'objetivos', rota: '/objetivos', label: 'Metas e marcos', icon: 'objetivos' },
    { secao: 'Financeiro' },
    { id: 'financeiro', rota: '/financeiro', label: 'Financeiro', icon: 'receita' },
    { id: 'receita', rota: '/receita', label: 'Monetização', icon: 'monet' },
    { id: 'afiliados', rota: '/afiliados', label: 'Afiliados', icon: 'afiliados' },
    { secao: 'Conteúdo' },
    { id: 'biblioteca', rota: '/biblioteca', label: 'Biblioteca', icon: 'biblioteca' },
    { id: 'prompts', rota: '/prompts', label: 'Templates', icon: 'prompts' },
    { id: 'brand', rota: '/brand', label: 'Brand book', icon: 'brand' },
    { id: 'relatorios', rota: '/relatorios', label: 'Relatórios', icon: 'relatorios' },
    { secao: 'Sistema' },
    { id: 'integracoes', rota: '/integracoes', label: 'Integrações', icon: 'integracoes' },
    { id: 'conta', rota: '/conta', label: 'Conta', icon: 'conta' },
    { id: 'configuracoes', rota: '/configuracoes', label: 'Configurações', icon: 'config' },
    { id: 'logs', rota: '/logs', label: 'Logs', icon: 'logs', admin: true }
  ];

  /* Nomes dos canais para o submenu, antes dos JSONs carregarem. */
  var CANAIS_FALLBACK = [
    { slug: 'dobra', nome: 'Dobra da Página' },
    { slug: 'prima-rica', nome: 'A Prima Rica' },
    { slug: 'infantil-cristao', nome: 'Durma com a Bíblia (Kids)' },
    { slug: 'professor-historia', nome: 'Aquele Professor de História' },
    { slug: 'meditacao-do-dia', nome: 'Meditação do Dia' }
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

    var lista = modoAdmin() ? [{ secao: 'Administração' }, { id: 'admin', rota: '/admin', label: 'Clientes e acessos', icon: 'cadeado' }].concat(NAV) : NAV.filter(function (it) { return !it.admin; }); /* Logs só no modo administrador */
    var html = lista.map(function (item) {
      if (item.secao) return '<div class="nav-section">' + escapeHtml(item.secao) + '</div>';
      var ativo = path === item.rota || (item.id !== 'visao-geral' && path.indexOf(item.rota + '/') === 0) || (item.id === 'canais' && path.indexOf('/canais') === 0) || (item.id === 'integracoes' && path.indexOf('/muse') === 0);
      var badgeHtml = '';
      if (item.badge === 'producao' && badges.producao > 0) {
        badgeHtml = '<span class="nav-badge"><span class="dot"></span>' + badges.producao + ' travado</span>';
      }
      if (item.badge === 'rotinas' && badges.rotinas > 0) {
        badgeHtml = '<span class="nav-badge"><span class="dot"></span>pendente</span>';
      }
      var icone = item.baxi ? '<img class="nav-baxi" src="assets/img/caxy/caxy-busto.webp" alt="" width="26" height="26">' : (item.museLogo ? '<img class="nav-muse" src="/assets/img/marcas/muse-logo.svg" alt="">' : (ICONS[item.icon] || ''));
      var out = '<a class="nav-item' + (item.baxi ? ' nav-chat' : '') + (ativo ? ' active' : '') + '" href="#' + item.rota + '" title="' + escapeHtml(item.label) + '"' +
        (ativo ? ' aria-current="page"' : '') + '>' +
        icone + '<span>' + escapeHtml(item.label) + '</span>' + '' + badgeHtml + '</a>';
      if (item.submenu && path.indexOf('/canais') === 0) {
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
    '/producao': ['episodios', 'canais', 'agentes'],
    '/agentes': ['agentes'],
    '/chat': ['metricas', 'episodios', 'metas', 'afiliados', 'agentes', 'rotinas', 'canais', 'integracoes'],
    '/afiliados': ['afiliados', 'episodios', 'metricas', 'metas'],
    '/integracoes': ['metricas', 'canais'],
    '/rotinas': ['rotinas', 'metas', 'agentes'],
    '/muse': ['agentes'],
    '/objetivos': ['rotinas', 'metas', 'agentes', 'metricas', 'canais'],
    '/escritorio': ['agentes', 'rotinas', 'episodios'],
    '/reuniao': ['agentes', 'rotinas', 'episodios', 'canais'],
    '/receita': ['metricas', 'metas', 'canais', 'afiliados'],
    '/financeiro': ['canais', 'episodios', 'metricas'],
    '/biblioteca': ['producao-extra', 'episodios', 'canais'],
    '/brand': ['canais'],
    '/prompts': ['canais'],
    '/lives': [],
    '/relatorios': ['metricas', 'metas', 'canais', 'episodios', 'agentes', 'afiliados', 'rotinas'],
    '/conta': ['canais', 'integracoes', 'meta'],
    '/configuracoes': ['canais', 'integracoes', 'meta'],
    '/estudio': ['episodios', 'canais', 'agentes'],
    '/logs': [],
    '/admin': []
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
      escapeHtml(nomes.join(', ')) + '.</strong>' +
      (err ? '<br><span class="caption">' + escapeHtml(err.message || String(err)) + '</span>' : '') + '</div>' +
      '<button class="btn btn-secondary" type="button" data-retry> Tentar novamente</button>';
  }

  function placeholderHTML(titulo, texto) {
    return '<div class="page-head"><h1 class="page-title">' + escapeHtml(titulo) + '</h1></div>' +
      '<div class="card"><div class="empty-state">' + ICONS.vazio +
      '<h3>Esta página não existe</h3><p>' + escapeHtml(texto) + '</p>' +
      '<a class="btn btn-secondary" href="#/visao-geral">Ir para a Visão geral</a>' +
      '</div></div>';
  }

  /* Render provisório da fundação para a Visão geral · o módulo Visão geral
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
            ? '<div class="card card-blocker-danger"><div class="card-head"><h3 class="card-title">Ep' + travado.numero + ' · ' + escapeHtml(travado.titulo) + '</h3><span class="badge badge-danger">Travado</span></div><p>' + escapeHtml(travado.travado_motivo || '') + '</p></div>'
            : '') +
          '</div></div>'
        : '') +
      '<p class="caption">Render provisório da fundação · o módulo Visão geral substitui esta tela ao se registrar. Dados: data/metricas.json, data/canais.json, data/episodios.json.</p>';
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

    DOC.body.setAttribute('data-rota', base.replace(/^\//, ''));
    mount.innerHTML = skeletonHTML();
    renderSidebar();
    fecharMenuMobile();

    loadAll(nomes)
      .then(function () {
        atualizarBadges();
        if (achado) {
          mount.innerHTML = '';
          achado.page.render(achado.params, mount);
          esconderBoot();
          if (animarNumerosProx) {
            animarNumerosProx = false;
            [0, 450, 1100].forEach(function (ms) { setTimeout(function () { animarNumeros(mount); }, ms); });
          }
          return;
        }
        if (path === '/visao-geral') {
          renderVisaoGeralProvisoria(mount);
          return;
        }
        var item = null;
        NAV.forEach(function (n) { if (n.rota === base) item = n; });
        titulo = item ? item.label : 'Página não encontrada';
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
          'O endereço que você abriu não leva a nenhuma tela do Abacaxy. Pode ser um link antigo. Use o menu ao lado ou volte para a Visão geral.');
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
    var imgs = DOC.querySelectorAll('[data-mascote]');
    for (var i = 0; i < imgs.length; i++) imgs[i].src = 'assets/img/caxy/caxy-cabeca.webp';
  }

  /* ------------------------------------------------------------------ rodapé */
  /* Muse conectado? Última chamada real ao MCP (ou, sem ela, a última execução registrada por um agente). */
  function museStatus() {
    var c = (ROOT.Abacaxi && ROOT.Abacaxi.conexoes) || {}, ultima = c.ultima || null, fonte = 'mcp';
    if (!ultima) {
      var ags = (cache.agentes && cache.agentes.agentes) || [];
      var ids = {}; ags.forEach(function (a) { ids[a.id] = 1; (a.execucoes || []).forEach(function (x) { var t = x.fim || x.inicio; if (t && (!ultima || t > ultima)) ultima = t; }); });
      ((ROOT.Abacaxi && ROOT.Abacaxi.atividades) || []).forEach(function (x) { if ((ids[x.ator] || x.ator === 'agente') && x.quando && (!ultima || x.quando > ultima)) ultima = x.quando; });
      fonte = 'execucao';
    }
    if (!ultima) return { estado: 'nunca', texto: 'Muse: nenhum registro ainda', ultima: null };
    var min = Math.max(0, Math.round((Date.now() - new Date(ultima).getTime()) / 60000));
    var quando = min < 1 ? 'agora' : min < 60 ? 'há ' + min + ' min' : min < 1440 ? 'há ' + Math.round(min / 60) + ' h' : 'há ' + Math.round(min / 1440) + ' d';
    var estado = min <= 15 ? 'ativo' : min <= 1440 ? 'conectado' : 'parado';
    var txt = estado === 'ativo' ? 'Muse ativo · ' + quando : estado === 'conectado' ? 'Muse · ' + quando : 'Muse sem sinal · ' + quando;
    return { estado: estado, texto: txt, ultima: ultima, fonte: fonte, minutos: min };
  }
  function atualizarRodape() {
    if (!DOC) return;
    var modo = DOC.getElementById('data-mode');
    if (!modo) return;
    if (!(ROOT.Abacaxi && ROOT.Abacaxi.origem === 'supabase')) { modo.innerHTML = '<span class="dot-off"></span>Sem conexão com o banco'; return; }
    var st = museStatus();
    modo.innerHTML = '<span class="' + (st.estado === 'ativo' || st.estado === 'conectado' ? 'dot-live' : 'dot-off') + '"></span>' + escapeHtml(st.texto);
  }
  setInterval(function () { atualizarRodape(); }, 60000);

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
    /* Inputs de data para "Personalizado" · o módulo dono os exibe quando o tipo for custom. */
    wrap.getPeriodo = function () { return { tipo: atual }; };
    return wrap;
  }

  /* ------------------------------------------------------------------ portão de login (conferido só no servidor) */

  /* tela de carregamento do F5 (index.html #boot): some com um fade quando algo real aparece */
  function esconderBoot() {
    var b = DOC && DOC.getElementById('boot');
    if (!b || b.classList.contains('fora')) return;
    b.classList.add('fora'); setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 400);
  }

  /* Números subindo: ao abrir uma tela, os números grandes contam de 0 até o valor real (só o efeito; o valor é o mesmo). */
  var animarNumerosProx = true;
  var RE_NUM = /^(R\$\s?|US\$\s?)?([-+]?\d{1,3}(?:\.\d{3})*(?:,\d+)?|[-+]?\d+(?:,\d+)?)(\s?(?:%|mil|mi|k|h|x))?$/;
  function animarNumeros(root) {
    if (!root || !ROOT.requestAnimationFrame) return;
    try { if (ROOT.matchMedia && ROOT.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) {}
    var els = root.querySelectorAll('*'), alvo = [];
    for (var i = 0; i < els.length && alvo.length < 40; i++) {
      var el = els[i];
      if (el.__contou || el.children.length || /^(SCRIPT|STYLE|INPUT|TEXTAREA|SELECT|OPTION|BUTTON|CODE|TIME)$/.test(el.tagName)) continue;
      if (el.closest('[data-sem-contar],[contenteditable],dialog,.tb-card,.ag-cel')) continue;
      var t = (el.textContent || '').trim(), m = t.match(RE_NUM);
      if (!m || /^0\d/.test(m[2]) || /^(19|20)\d\d$/.test(m[2])) continue;
      var v = parseFloat(m[2].replace(/\./g, '').replace(',', '.'));
      if (!isFinite(v) || Math.abs(v) < 2) continue;
      var fs = parseFloat(ROOT.getComputedStyle(el).fontSize) || 0;
      if (fs < 17) continue;
      var r = el.getBoundingClientRect(); if (!r.width) continue;
      el.__contou = true;
      alvo.push({ el: el, v: v, pre: m[1] || '', suf: m[3] || '', dec: (m[2].split(',')[1] || '').length, sep: m[2].indexOf('.') >= 0 || Math.abs(v) >= 10000, orig: t });
    }
    if (!alvo.length) return;
    var t0 = null, dur = 900;
    function fmt(a, x) {
      var s = a.dec ? x.toFixed(a.dec).replace('.', ',') : String(Math.round(x));
      if (a.sep) { var p = s.split(','); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.'); s = p.join(','); }
      return a.pre + s + a.suf;
    }
    alvo.forEach(function (a) { a.el.style.fontVariantNumeric = 'tabular-nums'; a.el.textContent = fmt(a, 0); });
    function passo(ts) {
      if (t0 === null) t0 = ts;
      var k = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      alvo.forEach(function (a) { if (a.el.isConnected) a.el.textContent = k >= 1 ? a.orig : fmt(a, a.v * e); });
      if (k < 1) ROOT.requestAnimationFrame(passo);
    }
    ROOT.requestAnimationFrame(passo);
  }

  function mostrarShell() {
    if (!DOC) return;
    setTimeout(esconderBoot, 1200);
    var gate = DOC.getElementById('login-gate');
    var shell = DOC.getElementById('shell');
    if (gate) gate.hidden = true;
    if (shell) shell.hidden = false;
  }

  function mostrarGate() {
    if (!DOC) return;
    esconderBoot();
    var gate = DOC.getElementById('login-gate');
    var shell = DOC.getElementById('shell');
    if (gate) gate.hidden = false;
    if (shell) shell.hidden = true;
  }

  /* Backend (Vercel + Supabase): quando /api/health responde com auth configurada, a senha é
     validada NO SERVIDOR e os dados vêm de /api/data. Sem backend, cai no modo estático (JSON). */
  var backend = null; /* null = não checado; false = indisponível; objeto = health */
  function token() { try { return ROOT.localStorage.getItem('abacaxy_token') || ''; } catch (e) { return ''; } }
  /* Sessão vencida (ex.: voltou ao app dias depois): limpa e volta ao login com um aviso, sem tela quebrada. */
  var saindoSessao = false;
  function sessaoFim() {
    if (saindoSessao) return; saindoSessao = true;
    salvarToken(''); try { ROOT.sessionStorage.setItem('abacaxy_sessao_fim', '1'); } catch (e) {}
    ROOT.location.reload();
  }
  function tokenVencido() {
    var t = token(); if (!t) return false;
    try { var b = t.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'); var d = JSON.parse(atob(b + '==='.slice((b.length + 3) % 4))); return typeof d.exp === 'number' && d.exp <= Date.now(); } catch (e) { return false; }
  }
  function salvarToken(t) { try { if (t) ROOT.localStorage.setItem('abacaxy_token', t); else ROOT.localStorage.removeItem('abacaxy_token'); } catch (e) {} }
  function checarBackend() {
    if (!ROOT.fetch || location.protocol === 'file:') return Promise.resolve(false);
    var ctl = ROOT.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
    return fetch('/api/health', ctl ? { signal: ctl.signal } : {}).then(function (r) { return r.ok ? r.json() : false; })
      .then(function (h) { clearTimeout(t); return h && h.config && h.config.auth && h.banco === 'ok' ? h : false; })
      .catch(function () { clearTimeout(t); return false; });
  }
  function carregarDoBackend(tentativa) {
    /* timeout de 20 s + 1 retry: leitura pesada pendurada não pode travar a abertura (ordem 22/12) */
    var ctl = ROOT.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, 20000);
    var op = { headers: { Authorization: 'Bearer ' + token() } };
    if (ctl) op.signal = ctl.signal;
    return fetch('/api/data', op).then(function (r) { clearTimeout(t);
      if (r.status === 401) { salvarToken(''); throw Object.assign(new Error('sessao'), { sessao: true }); }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (all) {
      Object.keys(all.datasets || {}).forEach(function (n) { cache[n] = all.datasets[n].payload; });
      Abacaxi.atividades = all.atividades || []; Abacaxi.chat = all.chat || []; Abacaxi.financeiro = all.financeiro || []; Abacaxi.tarefas = all.tarefas || [];
      Abacaxi.conexoes = all.conexoes || {}; Abacaxi.problemas = all.problemas || [];
      Abacaxi.entregas = all.entregas || []; Abacaxi.relatoriosDaily = all.relatorios_daily || [];
      Abacaxi.origem = 'supabase';
    }).catch(function (e) {
      clearTimeout(t);
      if (!tentativa && !(e && e.sessao)) return carregarDoBackend(1);
      throw e;
    });
  }
  function api(caminho, corpo) {
    return fetch(caminho, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(corpo || {}) })
      .then(function (r) {
        if (r.status === 401 && token()) { sessaoFim(); throw new Error('Sua sessão terminou. Entre de novo.'); }
        return r.json().then(function (j) { if (!r.ok) throw new Error(j.erro || ('HTTP ' + r.status)); return j; });
      });
  }

  /* Login: enquanto confere, o cartão vira a animação do Caxy (sem texto vermelho). */
  function carregandoLogin(on) {
    var card = DOC.querySelector('.login-card'); if (!card) return;
    var ov = card.querySelector('.login-carregando');
    if (!ov) {
      ov = DOC.createElement('div'); ov.className = 'login-carregando'; ov.setAttribute('role', 'status');
      ov.innerHTML = '<video class="lg-cx" autoplay muted loop playsinline poster="/assets/video/caxy/caxy-trabalhando.webp"><source src="/assets/video/caxy/caxy-trabalhando.mp4" type="video/mp4"></video>' +
        '<p>Abrindo o seu escritório<span class="pontos"><i></i><i></i><i></i></span></p><div class="barra-load"><i></i></div>';
      card.appendChild(ov);
    }
    card.classList.toggle('carregando', !!on);
    var v = ov.querySelector('video'); if (v) { try { on ? v.play() : v.pause(); } catch (e) {} }
  }
  /* ---------- Login estilo stories + Face ID (WebAuthn: a biometria fica no aparelho, o servidor guarda só a chave pública) */
  var b64u = {
    de: function (s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; },
    para: function (buf) { var u = new Uint8Array(buf), bin = ''; for (var i = 0; i < u.length; i++) bin += String.fromCharCode(u[i]); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  };
  function nomeBiometria() {
    var ua = (ROOT.navigator && navigator.userAgent) || '';
    if (/iPhone|iPad|iPod/.test(ua)) return 'Face ID';
    if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return 'Face ID';
    if (/Macintosh/.test(ua)) return 'Touch ID';
    if (/Android/.test(ua)) return 'biometria';
    if (/Windows/.test(ua)) return 'Windows Hello';
    return 'biometria';
  }
  function fidSalvo() { try { var v = JSON.parse(ROOT.localStorage.getItem('abacaxy_fid') || 'null'); return v && v.id && v.email ? v : null; } catch (e) { return null; } }
  function fidPossivel() {
    if (!ROOT.PublicKeyCredential || !navigator.credentials || !ROOT.isSecureContext) return Promise.resolve(false);
    try { return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; }); } catch (e) { return Promise.resolve(false); }
  }
  function postLogin(corpo, tok) {
    var h = { 'Content-Type': 'application/json' }; if (tok) h.Authorization = 'Bearer ' + tok;
    return fetch('/api/login', { method: 'POST', headers: h, body: JSON.stringify(corpo) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var x = new Error(j.erro || ('HTTP ' + r.status)); x.j = j; throw x; } return j; }); });
  }

  function initStories() {
    var palco = DOC.getElementById('st-palco'); if (!palco) return;
    var slides = palco.querySelectorAll('.st-slide'), barras = palco.querySelectorAll('.st-barras i');
    var i = 0, ini = 0, gasto = 0, pausado = false, raf = 0;
    var reduz = ROOT.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function dur() { return +slides[i].getAttribute('data-dur') || 6000; }
    function ir(n) {
      i = (n + slides.length) % slides.length; gasto = 0; ini = performance.now();
      for (var k = 0; k < slides.length; k++) {
        slides[k].classList.toggle('on', k === i);
        barras[k].classList.toggle('feito', k < i); barras[k].firstChild.style.width = k < i ? '100%' : '0';
        var v = slides[k].querySelector('video');
        if (v) { if (k === i) { try { v.currentTime = 0; var pp = v.play(); if (pp && pp.catch) pp.catch(function () {}); } catch (e) {} } else { try { v.pause(); } catch (e) {} } }
      }
    }
    function tique(t) {
      raf = ROOT.requestAnimationFrame(tique);
      if (DOC.getElementById('login-gate').hidden) return;
      if (pausado || DOC.hidden) { ini = t - gasto; return; }
      gasto = t - ini;
      var f = Math.min(1, gasto / dur());
      barras[i].firstChild.style.width = (f * 100) + '%';
      if (f >= 1) ir(i + 1);
    }
    palco.addEventListener('click', function (e) { var b = e.target.closest('[data-st]'); if (b) ir(i + (+b.getAttribute('data-st'))); });
    /* segurar pausa, como nos stories */
    var segura = 0;
    palco.addEventListener('pointerdown', function () { segura = setTimeout(function () { pausado = true; }, 180); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { palco.addEventListener(ev, function () { clearTimeout(segura); if (pausado) { pausado = false; } }); });
    DOC.addEventListener('keydown', function (e) {
      if (DOC.getElementById('login-gate').hidden || /INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) return;
      if (e.key === 'ArrowRight') ir(i + 1); else if (e.key === 'ArrowLeft') ir(i - 1);
    });
    ir(0);
    if (!reduz) raf = ROOT.requestAnimationFrame(tique);
  }

  function initGate() {
    if (!DOC) return;
    var form = DOC.getElementById('login-form');
    var input = DOC.getElementById('login-senha');
    var erro = DOC.getElementById('login-erro');
    var folha = DOC.getElementById('lg-folha');
    if (!form || !input) return;
    var emf = DOC.getElementById('login-email');
    var bio = nomeBiometria();
    var desafio = null; /* desafio do servidor já pronto (o iPhone exige que o Face ID abra direto no toque) */
    var oferta = null;

    function medir() {
      if (!folha || ROOT.innerWidth >= 900) return;
      var g = DOC.getElementById('login-gate');
      g.style.setProperty('--lg-folha-h', folha.offsetHeight + 'px');
      g.classList.toggle('folha-alta', folha.offsetHeight > ROOT.innerHeight * 0.5);
    }
    function passo(nome) {
      [].forEach.call(folha.querySelectorAll('.lg-passo'), function (p) { p.hidden = p.getAttribute('data-passo') !== nome; });
      medir();
      if (nome === 'email') setTimeout(function () { (emf && !emf.value ? emf : input).focus(); }, 60);
    }
    if (ROOT.ResizeObserver && folha) new ResizeObserver(medir).observe(folha);
    ROOT.addEventListener('resize', medir);

    function pegarDesafio() {
      return postLogin({ acao: 'fid_desafio' }).then(function (d) { d.ate = Date.now() + 100000; desafio = d; return d; }).catch(function () { desafio = null; });
    }

    /* tela inicial: com Face ID salvo neste aparelho, ele vira o botão principal */
    var salvo = fidSalvo();
    var btFid = DOC.getElementById('lg-fid');
    DOC.getElementById('lg-fid-txt').textContent = 'Entrar com ' + bio;
    if (salvo) {
      fidPossivel().then(function (ok) {
        if (!ok) return;
        btFid.hidden = false; DOC.getElementById('lg-outra').hidden = false;
        var ola = DOC.getElementById('lg-ola'); ola.hidden = false;
        DOC.getElementById('lg-ola-nome').textContent = 'Olá' + (salvo.nome ? ', ' + String(salvo.nome).split(' ')[0] : '') + '!';
        DOC.getElementById('lg-ola-email').textContent = salvo.email;
        DOC.getElementById('lg-ini').textContent = (salvo.nome || salvo.email).trim().charAt(0).toUpperCase();
        DOC.getElementById('lg-tit').hidden = true;
        if (emf) emf.value = salvo.email;
        medir(); pegarDesafio();
      });
    }
    DOC.getElementById('lg-email-bt').onclick = function () { passo('email'); };
    folha.addEventListener('click', function (e) {
      if (e.target.closest('[data-voltar]')) { try { ROOT.localStorage.removeItem('abacaxy_cod'); } catch (er) {} return passo('inicio'); }
      var ir = e.target.closest('[data-ir]'); if (ir) return passo(ir.getAttribute('data-ir'));
      var cd = e.target.closest('[data-cod]'); if (cd) abrirCodigo(cd.getAttribute('data-cod'));
    });

    /* Criar conta / Esqueci a senha: código de 6 números no e-mail + senha nova */
    var cod = { modo: 'cadastro', token: '', email: '', timer: 0 };
    var ce = DOC.getElementById('cod-email');
    function abrirCodigo(modo) {
      cod.modo = modo;
      DOC.getElementById('cod-tit').textContent = modo === 'cadastro' ? 'Criar conta' : 'Esqueci a senha';
      DOC.getElementById('cod-sub').textContent = modo === 'cadastro' ? 'Use o mesmo e-mail da sua compra. Vamos mandar um código de 6 números.' : 'Digite o e-mail da sua conta. Vamos mandar um código de 6 números para criar uma senha nova.';
      DOC.getElementById('cod-ok').textContent = modo === 'cadastro' ? 'Criar conta' : 'Salvar senha e entrar';
      DOC.getElementById('cod-erro1').textContent = ''; DOC.getElementById('cod-sememail').hidden = true;
      if (!ce.value && emf && emf.value) ce.value = emf.value;
      passo('cod1'); setTimeout(function () { ce.focus(); }, 60);
    }
    function reenvioEm(seg) {
      var bt = DOC.getElementById('cod-reenviar'); clearInterval(cod.timer); bt.disabled = true;
      cod.timer = setInterval(function () {
        seg--; bt.textContent = seg > 0 ? 'Reenviar código em ' + seg + 's' : 'Reenviar código';
        if (seg <= 0) { clearInterval(cod.timer); bt.disabled = false; }
      }, 1000);
      bt.textContent = 'Reenviar código em ' + seg + 's';
    }
    function pedirCodigo(bt) {
      var er = DOC.getElementById('cod-erro1'), av = DOC.getElementById('cod-sememail'); er.textContent = ''; av.hidden = true;
      var email = ce.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { er.textContent = 'Confira o e-mail.'; medir(); return Promise.resolve(false); }
      if (bt) bt.disabled = true;
      return postLogin({ acao: 'codigo_pedir', email: email }).then(function (j) {
        if (bt) bt.disabled = false;
        if (!j.ok && j.erro === 'email_nao_configurado') {
          av.innerHTML = cod.modo === 'cadastro'
            ? 'O envio de código por e-mail ainda não está ligado. Por enquanto, volte e toque em <b>Entrar com e-mail</b>: use o e-mail da compra e a senha temporária individual que você recebeu (ou peça uma no grupo de alunos do WhatsApp).'
            : 'O envio de código por e-mail ainda não está ligado. Peça a troca de senha no grupo de alunos do WhatsApp.';
          av.hidden = false; medir(); return false;
        }
        cod.token = j.token; cod.email = email;
        try { ROOT.localStorage.setItem('abacaxy_cod', JSON.stringify({ modo: cod.modo, token: j.token, email: email, t: Date.now() })); } catch (e) {}
        DOC.getElementById('cod-para').textContent = email;
        DOC.getElementById('cod-erro2').textContent = '';
        passo('cod2'); reenvioEm(45);
        setTimeout(function () { DOC.getElementById('cod-num').focus(); }, 60);
        return true;
      }).catch(function (err) {
        if (bt) bt.disabled = false;
        er.textContent = err.message === 'muitas_tentativas' ? 'Muitos pedidos seguidos. Espere 15 minutos e tente de novo.' : err.message === 'email_invalido' ? 'Confira o e-mail.' : 'Não deu para enviar agora. Tente de novo em instantes.';
        medir(); return false;
      });
    }
    function retomarCodigo() {
      var c = null; try { c = JSON.parse(ROOT.localStorage.getItem('abacaxy_cod') || 'null'); } catch (e) {}
      if (!c || !c.token || Date.now() - c.t > 15 * 60 * 1000) { try { ROOT.localStorage.removeItem('abacaxy_cod'); } catch (e) {} return; }
      abrirCodigo(c.modo); ce.value = c.email; cod.token = c.token; cod.email = c.email;
      DOC.getElementById('cod-para').textContent = c.email; passo('cod2');
      var falta = 45 - Math.round((Date.now() - c.t) / 1000); if (falta > 0) reenvioEm(falta);
      return true;
    }
    DOC.getElementById('cod-f1').addEventListener('submit', function (e) { e.preventDefault(); pedirCodigo(this.querySelector('button[type=submit]')); });
    DOC.getElementById('cod-reenviar').onclick = function () { pedirCodigo(null); };
    DOC.getElementById('cod-num').addEventListener('input', function () { this.value = this.value.replace(/\D/g, '').slice(0, 6); });
    DOC.getElementById('cod-f2').addEventListener('submit', function (e) {
      e.preventDefault();
      var er = DOC.getElementById('cod-erro2'), bt = DOC.getElementById('cod-ok'); er.textContent = '';
      var n = DOC.getElementById('cod-num').value, s1 = DOC.getElementById('cod-senha').value, s2 = DOC.getElementById('cod-senha2').value;
      if (n.length !== 6) { er.textContent = 'O código tem 6 números.'; medir(); return; }
      if (s1 !== s2) { er.textContent = 'As duas senhas não são iguais.'; medir(); return; }
      bt.disabled = true; carregandoLogin(true);
      postLogin({ acao: 'codigo_confirmar', token: cod.token, codigo: n, senha: s1 })
        .then(function (j) { DOC.getElementById('cod-senha').value = DOC.getElementById('cod-senha2').value = ''; try { ROOT.localStorage.removeItem('abacaxy_cod'); } catch (e) {} return oferecer(j, cod.email); })
        .catch(function (err) {
          bt.disabled = false; carregandoLogin(false);
          var m = err.message, j = err.j || {};
          er.textContent = m === 'senha_fraca' ? (j.msg || 'Escolha uma senha mais forte.')
            : m === 'codigo_invalido' ? 'Código errado. Confira o e-mail e digite de novo.'
            : m === 'codigo_expirado' ? 'Esse código venceu ou já foi usado. Peça um novo.'
            : m === 'muitas_tentativas' ? 'Muitas tentativas. Peça um código novo daqui a 15 minutos.'
            : 'Não deu para concluir agora. Tente de novo.';
          medir();
        });
    });
    var mais = DOC.getElementById('lg-mais');
    mais.onclick = function () { var op = DOC.getElementById('lg-opcoes'); op.hidden = !op.hidden; mais.setAttribute('aria-expanded', op.hidden ? 'false' : 'true'); medir(); };
    DOC.getElementById('lg-outra').onclick = function () {
      try { ROOT.localStorage.removeItem('abacaxy_fid'); } catch (e) {}
      btFid.hidden = true; this.hidden = true; DOC.getElementById('lg-ola').hidden = true; DOC.getElementById('lg-tit').hidden = false;
      DOC.getElementById('lg-tit').textContent = 'Entre na sua conta'; if (emf) emf.value = '';
      passo('email');
    };

    /* depois de entrar (senha ou Face ID): dono abre o painel, cliente vai para a área dele */
    function concluir(j) {
      if (j.tipo === 'cliente') { try { ROOT.localStorage.setItem('abacaxy_cliente', j.token); } catch (e) {} ROOT.location.href = j.destino || '/comecar'; return Promise.resolve(); }
      salvarToken(j.token);
      try { if (ROOT.history && ROOT.history.replaceState) ROOT.history.replaceState(null, '', '#/visao-geral'); else ROOT.location.hash = '#/visao-geral'; } catch (e) {}
      return carregarDoBackend().then(function () { if (erro) erro.textContent = ''; mostrarShell(); boot(); });
    }
    function falha(err, alvo) {
      var j = err.j || {};
      carregandoLogin(false);
      if (!alvo) return;
      alvo.textContent = err.message === 'use_email' ? 'Agora o acesso é por e-mail: preencha o e-mail e a senha.'
        : (err.message === 'login_invalido' || err.message === 'senha_invalida') ? 'E-mail ou senha incorretos.' + (j.restam > 0 && j.restam <= 3 ? ' Restam ' + j.restam + ' tentativas antes do bloqueio de 15 minutos.' : '')
        : err.message === 'muitas_tentativas' ? 'Muitas tentativas erradas. Por segurança, o acesso deste aparelho está bloqueado por ' + Math.ceil((j.espera_s || 900) / 60) + ' min.'
        : err.message === 'faceid_desconhecido' ? 'Este ' + bio + ' não está mais ligado à conta. Entre com e-mail e senha.'
        : /^faceid/.test(err.message) ? 'Não deu para confirmar com ' + bio + '. Tente de novo ou entre com e-mail.'
        : 'Não foi possível entrar agora.';
      medir();
    }

    /* Face ID: entrar */
    btFid.onclick = function () {
      var ef = DOC.getElementById('lg-fid-erro'); ef.textContent = '';
      var s = fidSalvo(); if (!s) return;
      function abrir(d) {
        return navigator.credentials.get({ publicKey: { challenge: b64u.de(d.desafio), rpId: d.rp, timeout: 60000, userVerification: 'required',
          allowCredentials: [{ type: 'public-key', id: b64u.de(s.id), transports: ['internal', 'hybrid'] }] } })
          .then(function (c) {
            carregandoLogin(true);
            return postLogin({ acao: 'fid_entrar', desafio_token: d.desafio_token, id: b64u.para(c.rawId),
              client_data: b64u.para(c.response.clientDataJSON), auth_data: b64u.para(c.response.authenticatorData), assinatura: b64u.para(c.response.signature) });
          });
      }
      var d = desafio && desafio.ate > Date.now() ? desafio : null; desafio = null;
      (d ? abrir(d) : pegarDesafio().then(function (n) { if (!n) throw new Error('indisponivel'); return abrir(n); }))
        .then(concluir)
        .catch(function (err) {
          carregandoLogin(false);
          if (err && (err.name === 'NotAllowedError' || err.name === 'AbortError')) { pegarDesafio(); return; } /* a pessoa cancelou */
          if (err && err.message === 'faceid_desconhecido') { try { ROOT.localStorage.removeItem('abacaxy_fid'); } catch (e) {} }
          falha(err || new Error('x'), ef); pegarDesafio();
        });
    };

    /* oferta de Face ID logo depois do login com senha (só se o aparelho tiver biometria) */
    function oferecer(j, email) {
      return fidPossivel().then(function (ok) {
        var s = fidSalvo();
        var recusou = false; try { recusou = ROOT.localStorage.getItem('abacaxy_fid_nao') === email; } catch (e) {}
        if (!ok || recusou || (s && s.email === email)) return concluir(j);
        return postLogin({ acao: 'fid_opcoes', email: email }, j.token).then(function (o) {
          oferta = { j: j, email: email, o: o };
          carregandoLogin(false);
          DOC.getElementById('lg-of-tit').textContent = 'Entrar com ' + bio + ' da próxima vez?';
          DOC.getElementById('lg-of-sim').textContent = 'Ativar ' + bio;
          passo('oferta');
        }).catch(function () { return concluir(j); });
      });
    }
    DOC.getElementById('lg-of-nao').onclick = function () {
      if (!oferta) return; try { ROOT.localStorage.setItem('abacaxy_fid_nao', oferta.email); } catch (e) {}
      carregandoLogin(true); concluir(oferta.j);
    };
    DOC.getElementById('lg-of-sim').onclick = function () {
      if (!oferta) return; var of = oferta, o = of.o, ef = DOC.getElementById('lg-of-erro'); ef.textContent = '';
      navigator.credentials.create({ publicKey: {
        challenge: b64u.de(o.desafio), rp: { name: 'Abacaxy', id: o.rp },
        user: { id: b64u.de(o.usuario.id), name: o.usuario.nome, displayName: o.usuario.exibir },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
        attestation: 'none', timeout: 60000 } })
        .then(function (c) {
          var r = c.response;
          if (!r.getPublicKey || !r.getAuthenticatorData) throw new Error('navegador_antigo');
          carregandoLogin(true);
          var id = b64u.para(c.rawId);
          return postLogin({ acao: 'fid_ativar', email: of.email, desafio_token: o.desafio_token, id: id, alg: r.getPublicKeyAlgorithm(),
            chave_publica: b64u.para(r.getPublicKey()), client_data: b64u.para(r.clientDataJSON), auth_data: b64u.para(r.getAuthenticatorData()), aparelho: bio + ' · ' + (navigator.platform || '') }, of.j.token)
            .then(function () { try { ROOT.localStorage.setItem('abacaxy_fid', JSON.stringify({ id: id, email: of.email, nome: of.j.nome || o.usuario.exibir || '' })); ROOT.localStorage.removeItem('abacaxy_fid_nao'); } catch (e) {} });
        })
        .then(function () { return concluir(of.j); })
        .catch(function (err) {
          carregandoLogin(false);
          ef.textContent = err && err.name === 'NotAllowedError' ? 'Cancelado. Você pode ativar depois.' : err && err.message === 'navegador_antigo' ? 'Este navegador não permite ' + bio + '. Atualize o sistema e tente de novo.' : 'Não deu para ativar agora.';
          DOC.getElementById('lg-of-sim').textContent = 'Tentar de novo';
          /* o desafio vale 2 min: pega um novo para a próxima tentativa */
          postLogin({ acao: 'fid_opcoes', email: of.email }, of.j.token).then(function (n) { of.o = n; }).catch(function () {});
          medir();
        });
    };

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (backend) {
        if (erro) erro.textContent = '';
        carregandoLogin(true);
        var email = emf ? emf.value.trim().toLowerCase() : '';
        var totpEl = DOC.getElementById('login-totp');
        var dados = email ? { email: email, senha: input.value } : { senha: input.value };
        if (totpEl && totpEl.value) dados.totp = totpEl.value.replace(/\D/g, '');
        postLogin(dados)
          .then(function (j) { input.value = ''; if (totpEl) totpEl.value = ''; return email && j.token ? oferecer(j, email) : concluir(j); })
          .catch(function (err) {
            if (err.message === 'totp_necessario' || err.message === 'totp_invalido') {
              var campo = DOC.getElementById('login-totp-campo'); if (campo) campo.hidden = false;
              carregandoLogin(false);
              if (erro) erro.textContent = err.message === 'totp_necessario' ? 'Digite o código de 6 números do seu app autenticador e toque em Entrar de novo.' : 'Código do autenticador incorreto ou já usado. Confira e tente de novo.';
              medir(); if (totpEl) { totpEl.value = ''; totpEl.focus(); }
              return;
            }
            falha(err, erro); input.select();
          });
        return;
      }
      if (erro) erro.textContent = 'O servidor não respondeu. Confira a internet e tente de novo em instantes.';
      checarBackend().then(function (h) { backend = h; });
    });
    initStories();
    if (!retomarCodigo()) passo('inicio');
    medir();
  }

  /* ------------------------------------------------------------------ boot */
  var iniciado = false;
  /* Sair: apaga a sessão deste aparelho e volta para o login (com a animação de saída). */
  function sair() {
    salvarToken('');
    try { ROOT.localStorage.removeItem('caxy_autenticado'); } catch (e) {}
    DOC.body.classList.add('saindo');
    setTimeout(function () { ROOT.location.hash = ''; ROOT.location.reload(); }, 450);
  }
  function dadosDaSessao() {
    try {
      var bin = atob(token().split('.')[0].replace(/-/g, '+').replace(/_/g, '/'));
      var txt = bin;
      try { txt = new TextDecoder('utf-8').decode(Uint8Array.from(bin, function (c) { return c.charCodeAt(0); })); } catch (e2) {}
      return JSON.parse(txt) || {};
    } catch (e) { return {}; }
  }
  function ehDono() { var d = dadosDaSessao(); return !!d.uid && d.papel === 'dono'; }
  function modoAdmin() { try { return ehDono() && ROOT.localStorage.getItem('abacaxy_modo') === 'admin'; } catch (e) { return false; } }
  function aplicarModo(navegar) {
    var b = DOC.getElementById('modo-admin'); if (!b) return;
    b.hidden = !ehDono();
    var on = modoAdmin();
    b.setAttribute('aria-checked', on ? 'true' : 'false'); b.classList.toggle('on', on);
    DOC.body.classList.toggle('modo-admin-on', on);
    renderSidebar();
    if (navegar) ROOT.location.hash = on ? '#/admin' : '#/';
  }
  /* Foto de perfil (guardada no servidor) e nome completo */
  function carregarPerfil() {
    api('/api/conta', { acao: 'eu' }).then(function (eu) {
      var f = DOC.getElementById('u-foto'); if (f && eu.foto) f.src = eu.foto;
      var un = DOC.getElementById('u-nome'); if (un && eu.nome) un.textContent = eu.nome.split(' ')[0];
      ROOT.Abacaxi.eu = eu;
    }).catch(function () {});
  }
  /* menu recolhível no PC (só ícones) · a escolha fica guardada neste navegador */
  function initRecolher() {
    var b = DOC.getElementById('sb-recolher'); if (!b) return;
    function aplicar(mini) {
      DOC.body.classList.toggle('sb-mini', mini);
      b.setAttribute('aria-label', mini ? 'Abrir menu' : 'Recolher menu'); b.title = mini ? 'Abrir menu' : 'Recolher menu';
      try { ROOT.localStorage.setItem('abacaxy_menu_mini', mini ? '1' : '0'); } catch (e) {}
    }
    var ini = false; try { ini = ROOT.localStorage.getItem('abacaxy_menu_mini') === '1'; } catch (e) {}
    aplicar(ini);
    b.addEventListener('click', function () { aplicar(!DOC.body.classList.contains('sb-mini')); });
  }
  /* trocar a foto direto pelo menu: reduz no navegador (160 px, JPEG) e guarda no servidor */
  function initFotoRapida() {
    var bt = DOC.getElementById('u-foto-bt'), arq = DOC.getElementById('u-foto-arq'); if (!bt || !arq) return;
    bt.addEventListener('click', function () { arq.click(); });
    arq.addEventListener('change', function () {
      var f = arq.files && arq.files[0]; if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        var im = new Image();
        im.onload = function () {
          var L = 160, c = DOC.createElement('canvas'); c.width = L; c.height = L;
          var lado = Math.min(im.width, im.height);
          c.getContext('2d').drawImage(im, (im.width - lado) / 2, (im.height - lado) / 2, lado, lado, 0, 0, L, L);
          var url = c.toDataURL('image/jpeg', 0.82);
          api('/api/conta', { acao: 'foto', foto: url }).then(function () {
            var u = DOC.getElementById('u-foto'); if (u) u.src = url;
            if (ROOT.Abacaxi.eu) ROOT.Abacaxi.eu.foto = url;
            if (ROOT.Abacaxi.toast) ROOT.Abacaxi.toast('Foto atualizada.');
          }).catch(function (e) { alert('Não consegui salvar a foto: ' + e.message); });
        };
        im.onerror = function () { alert('Não consegui ler essa imagem.'); };
        im.src = fr.result;
      };
      fr.readAsDataURL(f); arq.value = '';
    });
  }
  function nomeDaSessao() {
    try {
      var bin = atob(token().split('.')[0].replace(/-/g, '+').replace(/_/g, '/'));
      var txt = bin;
      try { txt = new TextDecoder('utf-8').decode(Uint8Array.from(bin, function (c) { return c.charCodeAt(0); })); } catch (e2) {}
      var p = JSON.parse(txt); return p.nome || '';
    } catch (e) { return ''; }
  }
  function boot() {
    if (iniciado || !DOC) return;
    iniciado = true;
    var bs = DOC.getElementById('sair-btn'); if (bs) bs.addEventListener('click', sair);
    /* tema claro (azul e branco) x escuro · fica guardado neste aparelho */
    var bt = DOC.getElementById('tema-btn');
    function marcarTema() {
      var claro = DOC.documentElement.getAttribute('data-tema') === 'claro';
      if (bt) { bt.setAttribute('aria-label', claro ? 'Tema escuro' : 'Tema claro'); bt.title = claro ? 'Tema escuro' : 'Tema claro'; }
      var m = DOC.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', claro ? '#f4f7fb' : '#050605');
    }
    Abacaxi.trocarTema = function (claro) {
      if (claro === undefined) claro = DOC.documentElement.getAttribute('data-tema') !== 'claro';
      DOC.documentElement.classList.add('tema-trocando');
      if (claro) DOC.documentElement.setAttribute('data-tema', 'claro'); else DOC.documentElement.removeAttribute('data-tema');
      try { ROOT.localStorage.setItem('abacaxy_tema', claro ? 'claro' : 'escuro'); } catch (e) {}
      marcarTema(); setTimeout(function () { DOC.documentElement.classList.remove('tema-trocando'); }, 400);
      try { ROOT.dispatchEvent(new Event('hashchange')); } catch (e) {}
    };
    if (bt) bt.addEventListener('click', function () { Abacaxi.trocarTema(); });
    marcarTema();
    var un = DOC.getElementById('u-nome'); var nm = nomeDaSessao(); if (un && nm) un.textContent = nm.split(' ')[0];
    var bm = DOC.getElementById('modo-admin');
    if (bm) bm.addEventListener('click', function () { try { ROOT.localStorage.setItem('abacaxy_modo', modoAdmin() ? 'usuario' : 'admin'); } catch (e) {} aplicarModo(true); });
    carregarPerfil();
    initRecolher();
    initFotoRapida();
    DOC.body.classList.add('entrando'); setTimeout(function () { DOC.body.classList.remove('entrando'); }, 900);
    injetarMascote();
    initMenuMobile();
    initTooltip();
    atualizarRodape();
    aplicarModo(false);
    render();
    ROOT.addEventListener('hashchange', function () { animarNumerosProx = true; render(); });
    iniciarTempoReal();
    sincronizarYoutube();
    /* Carrega em segundo plano os JSONs dos badges (episódios + integrações). */
    loadAll(['episodios', 'integracoes']).then(atualizarBadges).catch(function () { /* badges ficam zerados */ });
  }

  /* ------------------------------------------------------------------ tempo real
     A cada 12 s (aba visível) pergunta ao servidor só a versão dos dados. Se mudou · por exemplo, o Caxy
     registrou algo pelo MCP · recarrega os dados e redesenha a tela atual. Não interrompe quem está
     digitando ou com uma janela aberta: espera o próximo ciclo. */
  var versaoAtual = null, sincronizando = false;
  /* Página com atualização própria (o Escritório não recarrega o prédio): só troca os dados na tela. */
  function atualizarTela() {
    var mount = DOC.getElementById('app'), achado = encontrarPagina(rotaAtiva());
    if (mount && achado && achado.page.atualizar && mount.firstChild && !mount.querySelector('.skeleton')) {
      var base = rotaAtiva().split('/').slice(0, 2).join('/');
      var nomes = achado.page.data || ROUTE_DATA[base] || [];
      return loadAll(nomes).then(function () { achado.page.atualizar(achado.params, mount); }).catch(render);
    }
    render();
  }
  /* Números do YouTube ao vivo: ao abrir o app (no máximo a cada 15 min) o servidor lê o YouTube e grava no banco. */
  /* versão nova publicada: o app se atualiza sozinho (sem esperar o celular recarregar) · mas nunca no meio de uma reunião */
  var VERSAO_APP = null;
  function checarVersao() {
    fetch('/api/health?v=1', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.versao || j.versao === 'local') return;
      if (!VERSAO_APP) { VERSAO_APP = j.versao; return; }
      if (j.versao === VERSAO_APP) return;
      var foco = document.activeElement, ocupado = document.body.classList.contains('meet-on') || document.querySelector('dialog[open]') || (foco && /INPUT|TEXTAREA|SELECT/.test(foco.tagName) && foco.value);
      if (ocupado) avisoVersao(); else atualizarApp();
    }).catch(function () {});
  }
  /* aviso animado: "Atualizando o Abacaxy" e recarrega; se a pessoa está no meio de algo, só avisa e espera o toque */
  function atualizarApp() {
    if (document.getElementById('upd-tela')) return;
    var av = document.getElementById('upd-aviso'); if (av) av.remove();
    var t = document.createElement('div'); t.id = 'upd-tela'; t.setAttribute('role', 'status');
    t.innerHTML = '<i class="upd-linha"></i><div class="upd-pilula"><span class="upd-gira"></span>Atualizando</div>';
    document.body.appendChild(t);
    try { sessionStorage.setItem('abacaxy_atualizado', '1'); } catch (e) {}
    setTimeout(function () { location.reload(); }, 1200);
  }
  function avisoVersao() {
    if (document.getElementById('upd-aviso')) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'upd-aviso'; b.className = 'upd-aviso';
    b.innerHTML = '<i></i>Versão nova · <b>Atualizar</b>';
    b.onclick = function () { b.remove(); atualizarApp(); };
    document.body.appendChild(b);
  }
  try {
    if (sessionStorage.getItem('abacaxy_atualizado')) {
      sessionStorage.removeItem('abacaxy_atualizado');
      setTimeout(function () { var ok = document.createElement('div'); ok.className = 'upd-ok'; ok.setAttribute('role', 'status'); ok.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>Atualizado'; document.body.appendChild(ok); setTimeout(function () { ok.classList.add('sai'); setTimeout(function () { ok.remove(); }, 350); }, 1800); }, 300);
    }
  } catch (e) {}
  checarVersao(); setInterval(checarVersao, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checarVersao(); });

  function sincronizarYoutube() {
    if (!backend) return;
    var ult = 0; try { ult = Number(ROOT.localStorage.getItem('abacaxy_sync_yt') || 0); } catch (e) {}
    if (Date.now() - ult < 15 * 60 * 1000) return;
    try { ROOT.localStorage.setItem('abacaxy_sync_yt', String(Date.now())); } catch (e) {}
    fetch('/api/sync', { method: 'POST', headers: { Authorization: 'Bearer ' + token() } }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (!j || !j.ok) return; return carregarDoBackend().then(function () { atualizarTela(); atualizarRodape(); }); })
      .catch(function () {});
  }
  DOC && DOC.addEventListener('visibilitychange', function () { if (DOC && !DOC.hidden && iniciado) sincronizarYoutube(); });
  function iniciarTempoReal() {
    if (!backend) return;
    var ciclo = function () {
      if (sincronizando || DOC.hidden) return;
      var foco = DOC.activeElement, ocupado = (foco && /INPUT|TEXTAREA|SELECT/.test(foco.tagName)) || DOC.querySelector('dialog[open]') || DOC.querySelector('[data-sem-tempo-real]');
      if (tokenVencido()) return sessaoFim();
      fetch('/api/data?versao=1', { headers: { Authorization: 'Bearer ' + token() } }).then(function (r) { if (r.status === 401) { sessaoFim(); return null; } return r.ok ? r.json() : null; }).then(function (v) {
        if (!v) return;
        if (v.mcp && ROOT.Abacaxi) { ROOT.Abacaxi.conexoes = ROOT.Abacaxi.conexoes || {}; if (v.mcp !== ROOT.Abacaxi.conexoes.ultima) { ROOT.Abacaxi.conexoes.ultima = v.mcp; atualizarRodape(); } }
        var chave = v.versao + '|' + v.atividades;
        if (versaoAtual === null) { versaoAtual = chave; return; }
        if (chave === versaoAtual || ocupado) return;
        sincronizando = true;
        return carregarDoBackend().then(function () { versaoAtual = chave; atualizarTela(); atualizarRodape(); loadAll(['episodios', 'integracoes']).then(atualizarBadges).catch(function () {}); });
      }).catch(function () {}).then(function () { sincronizando = false; });
    };
    /* Realtime (Supabase Broadcast): o banco avisa "algo mudou" (sem dados) e o painel relê só o que mudou pelo mesmo
       caminho do polling (versão -> carregarDoBackend -> atualizarTela). Com o canal aberto, o polling vira só rede de
       segurança (a cada ~48 s); se o canal cair, volta aos 12 s sozinho. A chave pública do canal só vem para quem tem sessão. */
    var rtAberto = false, rtTick = 0, rtTimer = null, rtEspera = 1500, rtWs = null;
    var rtAviso = function () { clearTimeout(rtTimer); rtTimer = setTimeout(ciclo, 350); };
    function rtConectar() {
      if (!ROOT.WebSocket || tokenVencido()) return;
      fetch('/api/data?realtime=1', { headers: { Authorization: 'Bearer ' + token() } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (c) {
        if (!c || !c.ativo) return;
        var ws = new WebSocket(c.url + '?apikey=' + encodeURIComponent(c.apikey) + '&vsn=1.0.0'), hb = null, ref = 1;
        rtWs = ws;
        var env = function (topic, event, payload) { try { ws.send(JSON.stringify({ topic: topic, event: event, payload: payload, ref: String(ref++), join_ref: '1' })); } catch (e) {} };
        ws.onopen = function () {
          env('realtime:' + c.topico, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, postgres_changes: [], private: false } });
          hb = setInterval(function () { env('phoenix', 'heartbeat', {}); }, 25000);
        };
        ws.onmessage = function (m) {
          var d; try { d = JSON.parse(m.data); } catch (e) { return; }
          if (d.event === 'phx_reply' && d.topic === 'realtime:' + c.topico && d.payload && d.payload.status === 'ok') { rtAberto = true; rtEspera = 1500; rtAviso(); }
          else if (d.event === 'broadcast' && d.payload && d.payload.event === 'mudou') rtAviso();
        };
        ws.onclose = function () { clearInterval(hb); rtAberto = false; if (rtWs === ws) { rtWs = null; setTimeout(rtConectar, rtEspera); rtEspera = Math.min(rtEspera * 2, 60000); } };
        ws.onerror = function () { try { ws.close(); } catch (e) {} };
      }).catch(function () { setTimeout(rtConectar, rtEspera); rtEspera = Math.min(rtEspera * 2, 60000); });
    }
    ciclo(); setInterval(function () { if (rtAberto && (++rtTick % 4)) return; ciclo(); }, 12000);
    DOC.addEventListener('visibilitychange', function () { if (!DOC.hidden) ciclo(); });
    rtConectar();
  }

  /* ------------------------------------------------------------------ rascunhos
     Campo com data-rascunho="chave" guarda o texto no aparelho enquanto você digita. Se o iPhone fechar o app
     (ligação, troca de app, bateria), o texto volta quando o campo aparece de novo. Some ao enviar. */
  var RASC = 'abacaxy_rasc:';
  var rascunho = {
    limpar: function (k) { try { ROOT.localStorage.removeItem(RASC + k); } catch (e) {} },
    restaurar: function (raiz) {
      if (!raiz || !raiz.querySelectorAll) return;
      var els = [].slice.call(raiz.querySelectorAll('[data-rascunho]')); if (raiz.hasAttribute && raiz.hasAttribute('data-rascunho')) els.push(raiz);
      els.forEach(function (el) {
        if (el.value) return;
        try { var v = ROOT.localStorage.getItem(RASC + el.getAttribute('data-rascunho')); if (v) { el.value = v; el.dispatchEvent(new Event('rascunho', { bubbles: true })); } } catch (e) {}
      });
    }
  };
  if (DOC && ROOT.MutationObserver) {
    DOC.addEventListener('input', function (e) {
      var el = e.target; if (!el || !el.getAttribute || !el.hasAttribute('data-rascunho')) return;
      try { var k = RASC + el.getAttribute('data-rascunho'); if (el.value.trim()) ROOT.localStorage.setItem(k, el.value.slice(0, 5000)); else ROOT.localStorage.removeItem(k); } catch (er) {}
    }, true);
    new MutationObserver(function (ms) { ms.forEach(function (m) { [].forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) rascunho.restaurar(n); }); }); })
      .observe(DOC.documentElement, { childList: true, subtree: true });
  }


  /* ------------------------------------------------------------------ retrato ilustrado (sem foto real, sem serviço externo)
     Cada pessoa ganha sempre o mesmo rosto desenhado, calculado do id: pele, cabelo, roupa, óculos. Nada inventado sobre a pessoa:
     é um desenho fixo para reconhecer quem é quem. */
  function hashTxt(t) { var h = 2166136261; t = String(t || ''); for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  var AV_PELE = ['#f6d3b3', '#eec19a', '#d9a07a', '#c08159', '#9a6340', '#6f4529'];
  var AV_CAB = ['#1d1a19', '#3b2618', '#6b3f22', '#a8692f', '#d9b26a', '#8d8d93', '#3a2a40'];
  var AV_ROUPA = ['#2f6fed', '#0ea5a4', '#7c5cff', '#e0663a', '#2b9b5d', '#c03c74', '#334155', '#b58a1c'];
  var AV_FUNDO = ['#dbe7ff', '#d5f3ef', '#e7e0ff', '#ffe3d6', '#daf2e3', '#fbdbe8', '#e2e8f0', '#f6ebcc'];
  var AV_CABELOS = {
    curto: 'M19 30C18 16 26 11 33 11C41 11 47 17 45 30C44 24 40 20 33 20C26 20 21 23 19 30Z',
    lado: 'M19 31C17 17 25 11 34 11C43 11 47 18 45 31C43 22 36 18 28 21C24 23 21 26 19 31Z',
    raspado: 'M19.5 28C19.5 17 26 14 32 14C38 14 44.5 17 44.5 28C42 21 37 19 32 19C27 19 22 21 19.5 28Z',
    franja: 'M18.5 31C17 15 26 10 32 10C40 10 48 15 45.5 31C44 25 42 22 40 21C36 24 28 25 22 23C20 25 19 28 18.5 31Z'
  };
  function avatarSVG(id, opts) {
    opts = opts || {};
    var h = hashTxt(id), r = function (n, s) { return Math.floor(h / (s || 1)) % n; };
    var pele = AV_PELE[r(6)], cab = AV_CAB[r(7, 7)], ci = r(8, 49), roupa = AV_ROUPA[ci], fundo = AV_FUNDO[ci];
    var est = ['curto', 'lado', 'longo', 'coque', 'cacheado', 'raspado', 'franja', 'longo'][r(8, 392)];
    var oculos = r(5, 3136) === 0, barba = r(6, 15680) === 0 && est !== 'longo' && est !== 'coque';
    var tras = '', frente = '';
    if (est === 'longo') { tras = '<path d="M17 32C15 14 27 9 33 9C41 9 50 14 48 32L49.5 53Q32 57 14.5 53Z" fill="' + cab + '"/>'; frente = AV_CABELOS.franja; }
    else if (est === 'coque') { tras = '<circle cx="32" cy="9.5" r="6.5" fill="' + cab + '"/>'; frente = AV_CABELOS.curto; }
    else if (est === 'cacheado') frente = '';
    else frente = AV_CABELOS[est];
    var cachos = est === 'cacheado' ? [[20, 25, 6], [23, 18, 6.5], [31, 14, 7.5], [40, 17, 6.5], [44.5, 24, 6], [32, 19, 6]].map(function (c) { return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="' + cab + '"/>'; }).join('') : '';
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="5 4 54 54"' + (opts.titulo ? ' role="img" aria-label="' + escapeHtml(opts.titulo) + '"' : ' aria-hidden="true"') + '>' +
      (opts.semFundo ? '' : '<rect width="64" height="64" fill="' + fundo + '"/>') + tras +
      '<path d="M7 66C8 52 18 46.5 32 46.5S56 52 57 66Z" fill="' + roupa + '"/>' +
      '<path d="M26 46.5Q32 52 38 46.5" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1.6"/>' +
      '<rect x="27" y="37" width="10" height="11" rx="4" fill="' + pele + '"/><rect x="27" y="40" width="10" height="3" fill="rgba(0,0,0,.08)"/>' +
      '<ellipse cx="19.3" cy="31.5" rx="2.6" ry="3.6" fill="' + pele + '"/><ellipse cx="44.7" cy="31.5" rx="2.6" ry="3.6" fill="' + pele + '"/>' +
      '<ellipse cx="32" cy="30" rx="13" ry="15" fill="' + pele + '"/>' +
      (barba ? '<path d="M19.5 32C20.5 45 27 47.5 32 47.5S43.5 45 44.5 32C42.5 39.5 37.5 41.5 32 41.5S21.5 39.5 19.5 32Z" fill="' + cab + '"/>' : '') +
      cachos + (frente ? '<path d="' + frente + '" fill="' + cab + '"/>' : '') +
      '<path d="M24.6 26.6Q27 25.3 29.4 26.4M34.6 26.4Q37 25.3 39.4 26.6" fill="none" stroke="' + (cab === '#d9b26a' || cab === '#8d8d93' ? '#7a5a3a' : cab) + '" stroke-width="1.4" stroke-linecap="round"/>' +
      '<circle cx="27" cy="31" r="1.8" fill="#1f2430"/><circle cx="37" cy="31" r="1.8" fill="#1f2430"/><circle cx="27.6" cy="30.4" r=".55" fill="#fff"/><circle cx="37.6" cy="30.4" r=".55" fill="#fff"/>' +
      '<circle cx="23.5" cy="35.5" r="2.4" fill="#f08a8a" opacity=".22"/><circle cx="40.5" cy="35.5" r="2.4" fill="#f08a8a" opacity=".22"/>' +
      '<path d="M31 33.5Q32 35 33 33.5" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="1.1" stroke-linecap="round"/>' +
      (barba ? '' : '<path d="M28.3 37.6Q32 40.6 35.7 37.6" fill="none" stroke="#9b4a43" stroke-width="1.5" stroke-linecap="round"/>') +
      (oculos ? '<g fill="none" stroke="#2a2f3a" stroke-width="1.2"><circle cx="27" cy="31" r="4"/><circle cx="37" cy="31" r="4"/><path d="M31 31h2M23 30.5l-3.2-1M41 30.5l3.2-1"/></g>' : '') +
      '</svg>';
    return s;
  }
  function avatarURL(id) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(avatarSVG(id)); }
  /* cores do retrato (pele, roupa, fundo) para quem desenha o mesmo personagem fazendo uma tarefa (cenas.js) */
  function avatarCores(id) { var h = hashTxt(id), r = function (n, d) { return Math.floor(h / (d || 1)) % n; }, ci = r(8, 49); return { pele: AV_PELE[r(6)], roupa: AV_ROUPA[ci], fundo: AV_FUNDO[ci] }; }

  /* ------------------------------------------------------------------ API pública */
  var Abacaxi = {
    versao: 'abacaxy-2.0.0',
    origem: 'json',
    data: cache,
    pages: pages,
    registerPage: registerPage,
    rascunho: rascunho,
    loadJSON: loadJSON,
    loadAll: loadAll,
    retryData: retryData,
    api: api, ehDono: ehDono, modoAdmin: modoAdmin, aplicarModo: aplicarModo, carregarPerfil: carregarPerfil,
    temBackend: function () { return !!backend; },
    museStatus: museStatus,
    avatar: avatarSVG, avatarURL: avatarURL, avatarCores: avatarCores,
    token: token,
    sair: sair,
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
  Abacaxi.testarAtualizacao = function (ocupado) { if (ocupado) avisoVersao(); else atualizarApp(); };

  /* Boot no navegador: portão primeiro; shell só depois da senha. */
  if (DOC) {
    /* Espera todos os scripts de página se registrarem (DOMContentLoaded), senão a 1ª rota cai no render provisório. */
    var iniciar = function () {
      checarBackend().then(function (h) {
        backend = h;
        if (tokenVencido()) { salvarToken(''); try { ROOT.sessionStorage.setItem('abacaxy_sessao_fim', '1'); } catch (e) {} }
        if (backend && token()) {
          carregarDoBackend().then(function () { mostrarShell(); boot(); })
            .catch(function () { mostrarGate(); injetarMascote(); initGate(); });
          return;
        }
        mostrarGate(); injetarMascote(); initGate();
        try { if (ROOT.sessionStorage.getItem('abacaxy_sessao_fim')) { ROOT.sessionStorage.removeItem('abacaxy_sessao_fim'); var se = DOC.getElementById('lg-sessao'); if (se) { se.hidden = false; ROOT.dispatchEvent(new Event('resize')); } } } catch (e) {}
        if (!backend) { var e = DOC.getElementById('login-erro'); if (e) e.textContent = 'O servidor não respondeu. Tente de novo em instantes.'; }
      });
    };
    if (DOC.readyState === 'loading') DOC.addEventListener('DOMContentLoaded', iniciar); else iniciar();
    /* service worker só para os avisos no celular (sem cache de páginas) */
    if (ROOT.navigator && 'serviceWorker' in ROOT.navigator && ROOT.isSecureContext) {
      ROOT.addEventListener('load', function () { ROOT.navigator.serviceWorker.register('/sw.js').catch(function () {}); });
    }
  }
})();

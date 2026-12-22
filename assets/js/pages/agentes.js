/* ==========================================================================
   pages/agentes.js · Agentes
   Rota: #/agentes · dados: agentes + empresa (cargos e áreas)
   Cartões compactos agrupados por área; toque abre o perfil com as execuções.
   REGRA DURA: nunca simular agentes trabalhando. Tudo aqui reflete o estado
   real a partir dos registros do workspace (crons em crons/ + execuções em
   hidden_files/, espelhados em data/agentes.json). Sem registro = estado
   vazio profissional ("sem execuções registradas" / "sem dados").
   O site é estático e não tem heartbeat: não há "online em tempo real".
   ========================================================================== */
(function () {
  'use strict';

  var ICON_LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  var ICON_SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/></svg>';

  /* ------------------------------------------------------------------ helpers */
  function esc(v) { return Abacaxi.utils.escapeHtml(v); }
  function fmtDT(v) { return Abacaxi.utils.fmtDateTime(v); }
  function fmtDate(v) { return Abacaxi.utils.fmtDate(v); }

  function badgeResultado(resultado) {
    if (resultado === 'concluido') return '<span class="badge badge-success">Concluído</span>';
    if (resultado === 'parcial') return '<span class="badge badge-warning">Parcial</span>';
    if (resultado === 'em_execucao') return '<span class="badge badge-info">Em execução</span>';
    if (resultado === 'falhou') return '<span class="badge badge-danger">Falhou</span>';
    if (resultado === 'bloqueado') return '<span class="badge badge-warning">' + ICON_LOCK + 'Bloqueado</span>';
    return '<span class="badge badge-neutral-dim">Sem dados</span>';
  }

  /* Duração em minutos entre dois ISO; null quando o término não foi registrado. */
  function duracaoMin(inicio, fim) {
    if (!inicio || !fim) return null;
    var ms = new Date(fim) - new Date(inicio);
    if (isNaN(ms) || ms < 0) return null;
    return Math.round(ms / 60000);
  }

  function fmtDuracaoMin(min) {
    if (min == null) return 'não registrada';
    if (min < 60) return min + ' min';
    var h = Math.floor(min / 60);
    var r = min % 60;
    return r === 0 ? h + ' h' : h + ' h ' + r + ' min';
  }

  /*
   * Próxima ocorrência de um cron diário "HH:MM[:SS]" (America/Bahia),
   * calculada a partir do horário atual · o cron é recorrente, então a
   * próxima execução é sempre hoje (se o horário ainda não passou) ou
   * amanhã. Nunca inventa uma execução: é a agenda do cron, não um fato.
   */
  function proximaExecucaoDiaria(horario) {
    if (!horario) return null;
    var partes = String(horario).split(':');
    var hh = Number(partes[0]);
    var mm = Number(partes[1] || 0);
    if (isNaN(hh)) return null;
    var agoraBahia;
    try {
      var fmt = new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hour12: false
      });
      var p = {};
      fmt.formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
      agoraBahia = new Date(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
    } catch (e) {
      agoraBahia = new Date();
    }
    var prox = new Date(agoraBahia.getFullYear(), agoraBahia.getMonth(), agoraBahia.getDate(), hh, mm);
    var hoje = prox.getTime() > agoraBahia.getTime();
    if (!hoje) prox.setDate(prox.getDate() + 1);
    var dd = String(prox.getDate()).padStart(2, '0');
    var mo = String(prox.getMonth() + 1).padStart(2, '0');
    return (hoje ? 'hoje' : 'amanhã') + ' ' + dd + '/' + mo + '/' + prox.getFullYear() + ' às ' +
      String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  }

  function proximaExecucao(agente) {
    if (agente.tipo === 'cron_intervalo') {
      var freq = agente.frequencia || '2h';
      var freqTxt = freq.indexOf('a cada') === 0 ? freq : 'a cada ' + freq;
      return freqTxt + ' · próxima checagem não programável a partir dos dados';
    }
    if (agente.tipo === 'cron_diaria' && agente.horario) {
      return proximaExecucaoDiaria(agente.horario) + ' (cron diário ' + esc(agente.horario.slice(0, 5)) + ')';
    }
    return '—';
  }

  /* ------------------------------------------------------------------ modelo */
  var COR_AREA = { topo: '#8b7bd1', youtube: '#e0463f', instagram: '#d04a95', afiliados: '#f0643c', marketing: '#e0a526',
    vendas: '#3fb06c', atendimento: '#3aa7c9', tecnologia: '#6f8cff', financeiro: '#9bd13c', juridico: '#b0a27a', rh: '#c77dd6', dados: '#4cc2b0' };
  var ST = {
    trabalhando: { t: 'Trabalhando agora', c: 'ok' },
    pendencia: { t: 'Com pendência', c: 'alerta' },
    espera: { t: 'Disponível', c: 'neutro' },
    sem: { t: 'Sem execução ainda', c: 'vazio' },
    vaga: { t: 'Aguardando contratação', c: 'vazio' }
  };

  function execsOrdenadas(ag) {
    return (ag.execucoes || []).slice().sort(function (a, b) { return (a.inicio || '') < (b.inicio || '') ? 1 : -1; });
  }
  /* mesmo critério do Escritório: execução aberta há menos de 2 h = trabalhando;
     sem início válido nunca é "trabalhando" (antes NaN prendia o agente trabalhando p/ sempre) */
  function estado(ag) {
    if (ag.aguardando_contratacao) return { k: 'vaga', ex: null };
    var ex = execsOrdenadas(ag)[0];
    if (!ex) return { k: 'sem', ex: null };
    if (ex.resultado === 'em_execucao' || (!ex.fim && !ex.resultado)) {
      var ini = ex.inicio ? new Date(ex.inicio).getTime() : NaN;
      if (!isFinite(ini)) return { k: 'sem', ex: ex, semFim: 0 };
      var horas = (Date.now() - ini) / 36e5;
      return { k: horas > 2 ? 'sem' : 'trabalhando', ex: ex, semFim: horas > 2 ? Math.round(horas) : 0 };
    }
    if ((ex.resultado === 'bloqueado' || ex.resultado === 'falhou') && !ex.resolvido) return { k: 'pendencia', ex: ex };
    return { k: 'espera', ex: ex };
  }

  function modelo() {
    var dados = Abacaxi.data.agentes || {}, emp = Abacaxi.data.empresa || {};
    var cargos = {}, cargoDoAgente = {};
    (emp.cargos || []).forEach(function (c) { cargos[c.id] = c; (c.agentes || []).forEach(function (id) { cargoDoAgente[id] = c; }); });
    var nomesArea = emp.areas || {};
    var todos = (dados.agentes || []);
    var ativos = todos.filter(function (a) { return !a.arquivado; });
    var pessoas = ativos.map(function (a) {
      var c = (a.cargo_id && cargos[a.cargo_id]) || cargoDoAgente[a.id] || null;
      var area = (c && c.area) || 'sem-area';
      return { a: a, c: c, area: area, st: estado(a), execs: execsOrdenadas(a), nome: a.nome_pessoa || a.nome || a.id };
    });
    var ordemArea = ['topo', 'youtube', 'instagram', 'tiktok', 'afiliados', 'tiktok-shop', 'lives', 'marketing', 'vendas', 'atendimento', 'operacoes', 'dados', 'financeiro', 'tecnologia', 'juridico', 'rh'];
    var grupos = {};
    pessoas.forEach(function (p) { (grupos[p.area] = grupos[p.area] || []).push(p); });
    var areas = Object.keys(grupos).sort(function (x, y) {
      var ix = ordemArea.indexOf(x), iy = ordemArea.indexOf(y);
      return (ix < 0 ? 99 : ix) - (iy < 0 ? 99 : iy);
    }).map(function (id) {
      return { id: id, nome: nomesArea[id] || (id === 'sem-area' ? 'Sem área no organograma' : id), cor: COR_AREA[id] || '#8a93a3', pessoas: grupos[id] };
    });
    return { dados: dados, pessoas: pessoas, areas: areas, arquivados: todos.length - ativos.length };
  }

  function avatar(p, cls) {
    var cor = COR_AREA[p.area] || '#8a93a3';
    return '<span class="agx-av' + (cls ? ' ' + cls : '') + '" data-estilo="--c:' + cor + '" aria-hidden="true">' + esc((p.nome || '?').trim().charAt(0).toUpperCase()) + '</span>';
  }
  function rotinaCurta(a) {
    if (a.horario) return 'todo dia ' + esc(String(a.horario).slice(0, 5));
    if (a.tipo === 'cron_intervalo') return 'a cada ' + esc(a.frequencia || '2h');
    return 'sem horário fixo';
  }
  function fazendoAgora(p) {
    var ex = p.st.ex;
    if (p.st.k === 'vaga') return 'Vaga aberta: falta conectar o agente no Muse.';
    if (!ex) return 'Ainda não registrou nenhuma execução.';
    if (p.st.k === 'trabalhando') return ex.tarefa || 'execução aberta';
    if (p.st.semFim) return 'Começou ' + fmtDT(ex.inicio) + ' e não registrou o fim.';
    return 'Última: ' + (ex.tarefa || '—');
  }

  function cardHTML(p) {
    var st = ST[p.st.k], erros = p.execs.filter(function (e) { return e.erro; }).length;
    var busca = [p.nome, p.a.nome, p.c && p.c.titulo, p.a.especialidade, p.area].join(' ').toLowerCase();
    return '<button type="button" class="agx-card" data-ag="' + esc(p.a.id) + '" data-st="' + p.st.k + '" data-busca="' + esc(busca) + '">' +
      '<span class="agx-top">' + avatar(p) +
      '<span class="agx-nm"><b>' + esc(p.nome) + '</b><small>' + esc((p.c && p.c.titulo) || p.a.nome || '') + '</small></span>' +
      '<i class="agx-st st-' + st.c + '" title="' + esc(st.t) + '"></i></span>' +
      '<span class="agx-agora' + (p.st.k === 'trabalhando' ? ' viva' : '') + '">' + esc(fazendoAgora(p)) + '</span>' +
      '<span class="agx-pe"><span>' + rotinaCurta(p.a) + '</span><span>' + p.execs.length + ' exec.' + (erros ? ' · <em>' + erros + ' erro' + (erros > 1 ? 's' : '') + '</em>' : '') + '</span></span>' +
      '</button>';
  }

  function abrirAgente(dlg, p) {
    var st = ST[p.st.k], a = p.a;
    var html = '<div class="dlg-head"><div class="agx-dh">' + avatar(p, 'g') + '<div><span class="agx-cargo">' + esc((p.c && p.c.titulo) || 'Sem cargo') + '</span>' +
      '<h3>' + esc(p.nome) + '</h3><span class="agx-pill st-' + st.c + '">' + esc(st.t) + '</span></div></div>' +
      '<button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>';
    var rot = String(a.objetivo || '').match(/^ROTINA DI[ÁA]RIA\s+\d{1,2}:\d{2}\s*[—-]\s*([\s\S]*?)(?:\s*Entrega do dia:\s*([\s\S]*))?$/i);
    if (rot) {
      html += '<p class="agx-obj"><b>Tarefa do dia:</b> ' + esc(rot[1].trim()) + '</p>' + (rot[2] ? '<p class="agx-obj"><b>Entrega:</b> ' + esc(rot[2].trim()) + '</p>' : '');
    } else if (a.objetivo) html += '<p class="agx-obj">' + esc(a.objetivo) + '</p>';
    var cargoT = (p.c && p.c.titulo) || '';
    html += '<div class="kv-list">' +
      (a.nome && a.nome !== cargoT ? '<div class="kv-row"><span class="kv-key">Agente</span><span class="kv-value">' + esc(a.nome) + '</span></div>' : '') +
      (a.especialidade && a.especialidade !== cargoT && a.especialidade !== a.nome ? '<div class="kv-row"><span class="kv-key">Especialidade</span><span class="kv-value">' + esc(a.especialidade) + '</span></div>' : '') +
      '<div class="kv-row"><span class="kv-key">Próxima execução</span><span class="kv-value">' + (a.horario ? esc(proximaExecucaoDiaria(a.horario) || '—') : esc(proximaExecucao(a))) + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Onde roda</span><span class="kv-value">' + esc(a.plataforma || 'não disponível') + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Execuções registradas</span><span class="kv-value">' + p.execs.length + '</span></div>' +
      '</div>';
    html += '<h4 class="mt-4 mb-2">Últimas execuções</h4>';
    if (!p.execs.length) {
      html += '<p class="caption">Nenhuma execução registrada ainda. Ela aparece aqui quando o agente avisar o painel pelo MCP.' + (a.nota ? ' ' + esc(a.nota) : '') + '</p>';
    } else {
      html += '<ol class="agx-ex">' + p.execs.slice(0, 6).map(function (e) {
        return '<li><div class="agx-ex-h"><b>' + esc(e.tarefa || '—') + '</b>' + badgeResultado(e.resultado) + '</div>' +
          '<small>' + fmtDT(e.inicio) + ' · ' + fmtDuracaoMin(duracaoMin(e.inicio, e.fim)) + '</small>' +
          (e.resumo ? '<p>' + esc(e.resumo) + '</p>' : '') +
          (e.erro ? '<p class="agx-erro">Erro: ' + esc(e.erro) + '</p>' : '') + '</li>';
      }).join('') + '</ol>' + (p.execs.length > 6 ? '<p class="caption">Mais ' + (p.execs.length - 6) + ' no histórico abaixo.</p>' : '');
    }
    html += '<div class="agx-dlg-acoes"><a class="btn btn-secondary btn-sm" href="#/escritorio">Ver no Escritório</a><a class="btn btn-ghost btn-sm" href="#/rotinas">Rotinas</a></div>';
    dlg.className = 'dlg agx-dlg'; dlg.innerHTML = html;
    if (!dlg.open) dlg.showModal();
    dlg.querySelectorAll('[data-fechar], .agx-dlg-acoes a').forEach(function (b) { b.addEventListener('click', function () { dlg.close(); }); });
  }

  /* ------------------------------------------------------------------ render */
  function render(params, mount) {
    var m = modelo();
    var atualizadoEm = m.dados.atualizado_em;
    var todasExecs = [];
    m.pessoas.forEach(function (p) { p.execs.forEach(function (e) { todasExecs.push({ agente: p.a, nome: p.nome, exec: e }); }); });
    todasExecs.sort(function (x, y) { return (x.exec.inicio || '') < (y.exec.inicio || '') ? 1 : -1; });
    var conta = { trabalhando: 0, pendencia: 0, sem: 0, espera: 0, vaga: 0 };
    m.pessoas.forEach(function (p) { conta[p.st.k]++; });
    var comErro = todasExecs.filter(function (i) { return i.exec.erro; }).length;

    var filtros = [['', 'Todos', m.pessoas.length], ['trabalhando', 'Trabalhando', conta.trabalhando], ['pendencia', 'Com pendência', conta.pendencia],
      ['espera', 'Disponíveis', conta.espera], ['sem', 'Sem execução', conta.sem + conta.vaga]];

    var html = '<div class="page-head agx-head"><div><h1 class="page-title">Agentes</h1>' +
      '<p>Quem trabalha nos seus canais, o que está fazendo agora e o que já entregou. Quem executa é o Muse; cada execução fica no nome do agente.</p></div>' +
      '<div class="agx-num"><b>' + todasExecs.length + '</b><span>execuções registradas' + (comErro ? ' · ' + comErro + ' com erro' : '') + '</span></div></div>';

    html += '<div class="agx-barra"><div class="agx-filtros" role="group" aria-label="Filtrar agentes">' + filtros.map(function (f, i) {
      return '<button type="button" class="agx-f' + (i === 0 ? ' on' : '') + (f[0] ? ' f-' + f[0] : '') + '" data-f="' + f[0] + '" aria-pressed="' + (i === 0) + '">' + f[1] + ' <b>' + f[2] + '</b></button>';
    }).join('') + '</div>' +
      '<input class="input agx-busca" type="search" placeholder="Buscar agente ou cargo" aria-label="Buscar agente ou cargo"></div>';

    if (!m.pessoas.length) {
      html += '<div class="card"><div class="empty-state">' + ICON_SEARCH + '<h3>Nenhum agente ainda</h3><p>Conecte o Muse em Integrações e peça para ele assumir um cargo. O agente aparece aqui quando se registrar.</p><a class="btn btn-primary btn-sm mt-3" href="#/integracoes">Ir para Integrações</a></div></div>';
    } else {
      html += '<div class="agx-areas">' + m.areas.map(function (ar) {
        return '<section class="agx-area" data-area="' + esc(ar.id) + '"><h2 class="agx-ah"><i data-estilo="background:' + ar.cor + '"></i>' + esc(ar.nome) + ' <small>' + ar.pessoas.length + '</small></h2>' +
          '<div class="agx-grid">' + ar.pessoas.map(cardHTML).join('') + '</div></section>';
      }).join('') + '</div><p class="caption agx-vazio" hidden>Nenhum agente com esse filtro.</p>';
    }
    if (m.arquivados) html += '<p class="caption mt-2">' + m.arquivados + ' agente' + (m.arquivados > 1 ? 's' : '') + ' arquivado' + (m.arquivados > 1 ? 's' : '') + ' não aparece' + (m.arquivados > 1 ? 'm' : '') + ' aqui.</p>';

    /* ---- Histórico pesquisável ---- */
    html += '<div class="section"><h2 class="section-title">Histórico de execuções</h2>' +
      '<div class="filters-row agx-hf">' +
      '<div class="field"><label for="hist-busca">Buscar</label><input class="input" id="hist-busca" type="search" placeholder="Texto, agente ou data (ex.: 06/12)"></div>' +
      '<div class="field"><label for="hist-agente">Agente</label><select class="select" id="hist-agente"><option value="">Todos</option>' +
      m.pessoas.filter(function (p) { return p.execs.length; }).map(function (p) { return '<option value="' + esc(p.a.id) + '">' + esc(p.nome) + ' · ' + esc(p.a.nome || '') + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="field"><label for="hist-resultado">Resultado</label><select class="select" id="hist-resultado">' +
      '<option value="">Todos</option><option value="concluido">Concluído</option><option value="parcial">Parcial</option><option value="falhou">Falhou</option><option value="bloqueado">Bloqueado</option>' +
      '</select></div></div>' +
      '<div id="hist-resultado-wrap"></div>' +
      '<p class="source-line">Fonte: registros dos próprios agentes (MCP)' + (atualizadoEm ? ' · ' + fmtDate(atualizadoEm) : '') + '. Sem registro, nada aparece: o painel não inventa execução.</p></div>';

    html += '<dialog class="dlg agx-dlg" id="agx-dlg"></dialog>';
    mount.innerHTML = html;

    /* ---- cartões: filtro, busca, abrir ---- */
    var dlg = mount.querySelector('#agx-dlg');
    var porId = {}; m.pessoas.forEach(function (p) { porId[p.a.id] = p; });
    var fAtual = '', bAtual = '';
    function filtrar() {
      var algum = false;
      mount.querySelectorAll('.agx-area').forEach(function (sec) {
        var n = 0;
        sec.querySelectorAll('.agx-card').forEach(function (c) {
          var st = c.getAttribute('data-st');
          var okF = !fAtual || st === fAtual || (fAtual === 'sem' && st === 'vaga');
          var ok = okF && (!bAtual || c.getAttribute('data-busca').indexOf(bAtual) >= 0);
          c.hidden = !ok; if (ok) n++;
        });
        sec.hidden = !n; if (n) algum = true;
      });
      var v = mount.querySelector('.agx-vazio'); if (v) v.hidden = algum;
    }
    mount.querySelectorAll('.agx-f').forEach(function (b) {
      b.addEventListener('click', function () {
        mount.querySelectorAll('.agx-f').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
        b.classList.add('on'); b.setAttribute('aria-pressed', 'true');
        fAtual = b.getAttribute('data-f'); filtrar();
      });
    });
    var bEl = mount.querySelector('.agx-busca');
    if (bEl) bEl.addEventListener('input', function () { bAtual = bEl.value.trim().toLowerCase(); filtrar(); });
    mount.querySelectorAll('.agx-card').forEach(function (c) {
      c.addEventListener('click', function () { var p = porId[c.getAttribute('data-ag')]; if (p) abrirAgente(dlg, p); });
    });

    /* ---- Filtros do histórico ---- */
    var buscaEl = mount.querySelector('#hist-busca');
    var agenteEl = mount.querySelector('#hist-agente');
    var resultadoEl = mount.querySelector('#hist-resultado');
    var wrap = mount.querySelector('#hist-resultado-wrap');
    var limite = 15;

    function renderHistorico() {
      var q = (buscaEl.value || '').trim().toLowerCase();
      var ag = agenteEl.value;
      var res = resultadoEl.value;
      var lista = todasExecs.filter(function (item) {
        if (ag && item.agente.id !== ag) return false;
        if (res && item.exec.resultado !== res) return false;
        if (q) {
          var texto = [item.nome, item.agente.nome, item.exec.tarefa, item.exec.resumo, item.exec.erro,
            fmtDT(item.exec.inicio), fmtDate(item.exec.inicio), item.exec.resultado].join(' ').toLowerCase();
          if (texto.indexOf(q) === -1) return false;
        }
        return true;
      });
      if (lista.length === 0) {
        wrap.innerHTML = '<div class="card"><div class="empty-state">' + ICON_SEARCH +
          '<h3>Nenhuma execução encontrada</h3><p>' + (todasExecs.length ? 'Nada corresponde aos filtros.' : 'Nenhum agente registrou execução ainda.') + '</p></div></div>';
        return;
      }
      var vis = lista.slice(0, limite);
      wrap.innerHTML = '<ol class="agx-hist">' + vis.map(function (item) {
        var e = item.exec;
        return '<li><span class="agx-hd num">' + fmtDT(e.inicio) + '</span>' +
          '<span class="agx-hq"><b>' + esc(item.nome) + '</b> · ' + esc(e.tarefa || '—') +
          (e.erro ? '<small class="agx-erro">Erro: ' + esc(e.erro) + '</small>' : '') + '</span>' +
          '<span class="agx-hr">' + badgeResultado(e.resultado) + '</span></li>';
      }).join('') + '</ol>' +
        '<p class="caption mt-2">' + vis.length + ' de ' + lista.length + ' execuções' + (lista.length > vis.length ? ' · <button type="button" class="btn btn-ghost btn-sm agx-mais">Mostrar mais</button>' : '') + '</p>';
      var mais = wrap.querySelector('.agx-mais');
      if (mais) mais.addEventListener('click', function () { limite += 30; renderHistorico(); });
    }

    [buscaEl, agenteEl, resultadoEl].forEach(function (el) {
      el.addEventListener('input', function () { limite = 15; renderHistorico(); });
      el.addEventListener('change', function () { limite = 15; renderHistorico(); });
    });
    renderHistorico();
  }

  Abacaxi.registerPage({
    id: 'agentes',
    rota: '/agentes',
    titulo: 'Agentes',
    data: ['agentes'],
    render: render
  });
})();

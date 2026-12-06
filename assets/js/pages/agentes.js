/* ==========================================================================
   pages/agentes.js — Central de Agentes (Fase 4, parte 2)
   Rota: #/agentes · JSONs: agentes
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
    if (resultado === 'falhou') return '<span class="badge badge-danger">Falhou</span>';
    if (resultado === 'bloqueado') return '<span class="badge badge-warning">' + ICON_LOCK + 'Bloqueado</span>';
    return '<span class="badge badge-neutral-dim">Sem dados</span>';
  }

  function badgeStatusAgente(status) {
    if (status === 'ativo') return '<span class="badge badge-success">Ativo</span>';
    if (status === 'sem dados') return '<span class="badge badge-neutral-dim">Sem dados</span>';
    return '<span class="badge badge-neutral">' + esc(status) + '</span>';
  }

  function dotClass(resultado) {
    if (resultado === 'concluido') return 'dot-success';
    if (resultado === 'parcial' || resultado === 'bloqueado') return 'dot-warning';
    if (resultado === 'falhou') return 'dot-danger';
    return '';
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
   * calculada a partir do horário atual — o cron é recorrente, então a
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
      return freqTxt + ' — próxima checagem não programável a partir dos dados';
    }
    if (agente.tipo === 'cron_diaria' && agente.horario) {
      return proximaExecucaoDiaria(agente.horario) + ' (cron diário ' + esc(agente.horario.slice(0, 5)) + ')';
    }
    return '—';
  }

  function inicial(nome) {
    var letra = (nome || '?').trim().charAt(0).toUpperCase();
    return '<span class="agent-initial" aria-hidden="true">' + esc(letra) + '</span>';
  }

  function execucaoHTML(exec, agenteNome) {
    var dur = duracaoMin(exec.inicio, exec.fim);
    var html = '<div class="kv-list">' +
      '<div class="kv-row"><span class="kv-key">Tarefa</span><span class="kv-value">' + esc(exec.tarefa || '—') + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Início</span><span class="kv-value">' + fmtDT(exec.inicio) + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Término</span><span class="kv-value">' +
      (exec.fim ? fmtDT(exec.fim) : 'não registrado') + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Duração</span><span class="kv-value">' + fmtDuracaoMin(dur) + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Resultado</span><span class="kv-value">' + badgeResultado(exec.resultado) + '</span></div>' +
      '</div>';
    if (exec.resumo) html += '<p class="mt-3">' + esc(exec.resumo) + '</p>';
    if (exec.erro) {
      html += '<div class="notice notice-danger mt-3"><strong>Erro registrado:</strong><br>' + esc(exec.erro) + '</div>';
    }
    if (exec.registro_fonte) {
      html += '<p class="caption mt-3">Registro-fonte: <span class="mono">' + esc(exec.registro_fonte) + '</span></p>';
    }
    return html;
  }

  function agenteCardHTML(agente) {
    var execs = (agente.execucoes || []).slice().sort(function (a, b) {
      return (a.inicio || '') < (b.inicio || '') ? 1 : -1;
    });
    var ultima = execs[0] || null;
    var erros = execs.filter(function (e) { return e.erro; }).length;

    var html = '<article class="card' + (ultima && ultima.resultado === 'bloqueado' ? ' card-blocker-warning' : '') + '">' +
      '<div class="agent-head">' + inicial(agente.nome) +
      '<div class="agent-titles"><h3 class="card-title">' + esc(agente.nome) + '</h3>' +
      '<p class="caption">' + esc(agente.especialidade || '') + '</p></div>' +
      badgeStatusAgente(agente.status) + '</div>' +
      '<p>' + esc(agente.objetivo || '') + '</p>' +
      '<div class="kv-list mt-3">' +
      '<div class="kv-row"><span class="kv-key">Tarefa atual</span><span class="kv-value">' +
      (ultima ? esc(ultima.tarefa) : 'sem tarefa registrada') + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Última execução</span><span class="kv-value">' +
      (ultima ? fmtDT(ultima.inicio) : 'sem execuções registradas') + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Próxima execução</span><span class="kv-value">' + esc(proximaExecucao(agente)) + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Execuções registradas</span><span class="kv-value">' + execs.length + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Erros</span><span class="kv-value">' + erros + '</span></div>' +
      '</div>';

    if (ultima) {
      html += '<h4 class="mt-4 mb-2">Última execução — ' + fmtDT(ultima.inicio) + '</h4>' + execucaoHTML(ultima);
    } else {
      html += '<div class="empty-state mt-3">' + ICON_SEARCH +
        '<h3>Nenhuma execução registrada ainda</h3>' +
        '<p>A primeira execução deste agente ainda não deixou registro no workspace.' +
        (agente.nota ? ' ' + esc(agente.nota) : '') + '</p></div>';
    }
    html += '<p class="source-line">Fonte: ' + esc(agente.fonte || 'crons/ + hidden_files/') + ' · ' + fmtDate(agente.atualizado_em) + '</p>';
    html += '</article>';
    return html;
  }

  /* ------------------------------------------------------------------ render */
  function render(params, mount) {
    var dados = Abacaxi.data.agentes || {};
    var agentes = (dados.agentes || []).slice();
    var atualizadoEm = dados.atualizado_em || '2026-12-06';

    /* Todas as execuções, com o nome do agente, ordenadas por início (desc). */
    var todasExecs = [];
    agentes.forEach(function (a) {
      (a.execucoes || []).forEach(function (e) {
        todasExecs.push({ agente: a, exec: e });
      });
    });
    todasExecs.sort(function (x, y) {
      return (x.exec.inicio || '') < (y.exec.inicio || '') ? 1 : -1;
    });

    /* "Em execução agora": só existe se houver execução com início e sem
       término E sem resultado registrado. Hoje nenhuma execução está nesse
       estado: as 2 com fim null já têm resultado "concluido" (término não
       registrado no arquivo, não execução em andamento). */
    var emExecucao = todasExecs.filter(function (item) {
      return item.exec.fim == null && !item.exec.resultado;
    });

    var comExec = agentes.filter(function (a) { return (a.execucoes || []).length > 0; }).length;
    var semDados = agentes.length - comExec;
    var concluidas = todasExecs.filter(function (i) { return i.exec.resultado === 'concluido'; }).length;
    var bloqueadas = todasExecs.filter(function (i) { return i.exec.resultado === 'bloqueado'; }).length;
    var comErro = todasExecs.filter(function (i) { return i.exec.erro; }).length;
    var duracoes = todasExecs
      .map(function (i) { return duracaoMin(i.exec.inicio, i.exec.fim); })
      .filter(function (d) { return d != null; });
    var tempoMedio = duracoes.length
      ? Math.round(duracoes.reduce(function (s, d) { return s + d; }, 0) / duracoes.length)
      : null;

    var html = '<div class="page-head"><h1 class="page-title">Central de Agentes</h1>' +
      '<p>Os 6 agentes são os crons reais do workspace — não uma simulação. Cada cartão mostra o que o agente faz, o que já executou (com registro-fonte) e a próxima execução programada. Onde não há registro, a página diz que não há registro.</p></div>' +
      '<div class="notice notice-neutral"><strong>Como ler esta página.</strong> O site é estático e não tem verificação em tempo real: um agente só aparece como "em execução" se houver um registro com início e sem término no workspace. Status "sem dados" significa que o cron existe e foi verificado, mas nenhuma execução deixou registro até ' + fmtDate(atualizadoEm) + '.</div>';

    /* ---- Em execução agora ---- */
    html += '<div class="section"><h2 class="section-title">Em execução agora</h2>';
    if (emExecucao.length === 0) {
      html += '<div class="card"><div class="empty-state">' + ICON_SEARCH +
        '<h3>Nenhum agente em execução no momento</h3>' +
        '<p>Última verificação dos registros: ' + fmtDate(atualizadoEm) + '. Nenhuma execução com início registrado e término pendente foi encontrada no workspace. Este painel só mostra algo quando houver uma execução real em andamento.</p></div></div>';
    } else {
      html += '<div class="grid grid-2">' + emExecucao.map(function (item) {
        return '<div class="card"><div class="card-head"><h3 class="card-title">' + esc(item.agente.nome) + '</h3>' +
          '<span class="badge badge-info">Em execução</span></div>' +
          '<p>' + esc(item.exec.tarefa || '') + ' — em execução desde ' + fmtDT(item.exec.inicio) + '.</p></div>';
      }).join('') + '</div>';
    }
    html += '</div>';

    /* ---- KPIs ---- */
    html += '<div class="kpi-grid">' +
      '<div class="card"><div class="kpi-label">Agentes</div><div class="kpi-value num">' + agentes.length + '</div><div class="kpi-sub">crons reais verificados em crons/</div><p class="source-line">Fonte: data/agentes.json · ' + fmtDate(atualizadoEm) + '</p></div>' +
      '<div class="card"><div class="kpi-label">Com execução registrada</div><div class="kpi-value num">' + comExec + '</div><div class="kpi-sub">' + semDados + ' sem dados — nenhuma execução registrada</div><p class="source-line">Fonte: data/agentes.json · ' + fmtDate(atualizadoEm) + '</p></div>' +
      '<div class="card"><div class="kpi-label">Execuções registradas</div><div class="kpi-value num">' + todasExecs.length + '</div><div class="kpi-sub">' + concluidas + ' concluídas · ' + bloqueadas + ' bloqueadas</div><p class="source-line">Fonte: hidden_files/ · ' + fmtDate(atualizadoEm) + '</p></div>' +
      '<div class="card"><div class="kpi-label">Execuções com erro</div><div class="kpi-value num">' + comErro + '</div><div class="kpi-sub">erro literal registrado, sem suavizar</div><p class="source-line">Fonte: hidden_files/ · ' + fmtDate(atualizadoEm) + '</p></div>' +
      '</div>';

    /* ---- Cartões dos agentes ---- */
    html += '<div class="section"><h2 class="section-title">Agentes</h2>' +
      '<div class="grid grid-2">' + agentes.map(agenteCardHTML).join('') + '</div></div>';

    /* ---- Linha do tempo ---- */
    html += '<div class="section"><h2 class="section-title">Linha do tempo de atividades</h2>';
    if (todasExecs.length === 0) {
      html += '<div class="card"><div class="empty-state">' + ICON_SEARCH +
        '<h3>Sem atividades registradas</h3><p>Nenhum agente deixou registro de execução no workspace até ' + fmtDate(atualizadoEm) + '.</p></div></div>';
    } else {
      html += '<div class="card"><ol class="timeline">' + todasExecs.map(function (item) {
        var e = item.exec;
        return '<li class="timeline-item"><span class="timeline-dot ' + dotClass(e.resultado) + '" aria-hidden="true"></span>' +
          '<div class="timeline-time">' + fmtDT(e.inicio) + '</div>' +
          '<div class="mt-1"><strong>' + esc(item.agente.nome) + '</strong> — ' + esc(e.tarefa || '') + ' ' + badgeResultado(e.resultado) + '</div>' +
          (e.resumo ? '<p class="mt-1">' + esc(e.resumo) + '</p>' : '') +
          (e.erro ? '<p class="mt-1"><span class="attention">Erro:</span> ' + esc(e.erro) + '</p>' : '') +
          '</li>';
      }).join('') + '</ol>' +
        '<p class="source-line">Fonte: hidden_files/ dos goals · ' + fmtDate(atualizadoEm) + '. A linha do tempo só cresce quando uma nova execução deixa registro.</p></div>';
    }
    html += '</div>';

    /* ---- Histórico pesquisável ---- */
    html += '<div class="section"><h2 class="section-title">Histórico de execuções</h2>' +
      '<div class="filters-row">' +
      '<div class="field"><label for="hist-busca">Buscar</label><input class="input" id="hist-busca" type="search" placeholder="Texto, agente ou data (ex.: 06/12, caça, bloqueado)"></div>' +
      '<div class="field"><label for="hist-agente">Agente</label><select class="select" id="hist-agente"><option value="">Todos os agentes</option>' +
      agentes.map(function (a) { return '<option value="' + esc(a.id) + '">' + esc(a.nome) + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="field"><label for="hist-resultado">Resultado</label><select class="select" id="hist-resultado">' +
      '<option value="">Todos os resultados</option><option value="concluido">Concluído</option><option value="parcial">Parcial</option><option value="falhou">Falhou</option><option value="bloqueado">Bloqueado</option>' +
      '</select></div></div>' +
      '<div id="hist-resultado-wrap"></div></div>';

    /* ---- Indicadores de produtividade ---- */
    html += '<div class="section"><h2 class="section-title">Indicadores de produtividade</h2>' +
      '<div class="card"><div class="kv-list">' +
      '<div class="kv-row"><span class="kv-key">Execuções registradas (06/12/2026)</span><span class="kv-value">' + todasExecs.length + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Concluídas</span><span class="kv-value">' + concluidas + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Bloqueadas</span><span class="kv-value">' + bloqueadas + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Com erro literal registrado</span><span class="kv-value">' + comErro + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Tempo médio de execução</span><span class="kv-value">' +
      (tempoMedio != null
        ? fmtDuracaoMin(tempoMedio) + ' (média das ' + duracoes.length + ' execuções com término registrado: 55 min + 2 min)'
        : 'sem dados — nenhuma execução com término registrado') + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Agentes sem nenhuma execução registrada</span><span class="kv-value">' + semDados + ' (Coordenador de Produção, Produção Noturna)</span></div>' +
      '</div>' +
      '<p class="source-line mt-3">Fonte: data/agentes.json + hidden_files/ · ' + fmtDate(atualizadoEm) + '. Não há uptime, latência nem contagem de tarefas além do que os registros mostram — o site não inventa métricas de produtividade.</p>' +
      '<p class="caption mt-2">O que falta para ter mais dados aqui: cada agente registrar o início e o término de cada execução em hidden_files/ (com registro_fonte em data/agentes.json), como já fazem o Check Diário, a Caça de Oportunidades e a Verificação de Identidade.</p></div></div>';

    mount.innerHTML = html;

    /* ---- Filtros do histórico (JS sobre os dados já carregados) ---- */
    var buscaEl = mount.querySelector('#hist-busca');
    var agenteEl = mount.querySelector('#hist-agente');
    var resultadoEl = mount.querySelector('#hist-resultado');
    var wrap = mount.querySelector('#hist-resultado-wrap');

    function renderHistorico() {
      var q = (buscaEl.value || '').trim().toLowerCase();
      var ag = agenteEl.value;
      var res = resultadoEl.value;
      var lista = todasExecs.filter(function (item) {
        if (ag && item.agente.id !== ag) return false;
        if (res && item.exec.resultado !== res) return false;
        if (q) {
          var texto = [
            item.agente.nome, item.exec.tarefa, item.exec.resumo, item.exec.erro,
            fmtDT(item.exec.inicio), fmtDate(item.exec.inicio), item.exec.resultado
          ].join(' ').toLowerCase();
          if (texto.indexOf(q) === -1) return false;
        }
        return true;
      });
      if (lista.length === 0) {
        wrap.innerHTML = '<div class="card"><div class="empty-state">' + ICON_SEARCH +
          '<h3>Nenhuma execução encontrada</h3><p>Nada corresponde aos filtros. Limpe a busca ou escolha outro agente/resultado.</p></div></div>';
        return;
      }
      wrap.innerHTML = '<div class="table-wrap table-cards"><table><thead><tr>' +
        '<th scope="col">Data/hora</th><th scope="col">Agente</th><th scope="col">Tarefa</th>' +
        '<th scope="col">Resultado</th><th scope="col" class="num">Duração</th><th scope="col">Erro</th>' +
        '</tr></thead><tbody>' + lista.map(function (item) {
          var e = item.exec;
          return '<tr><td data-label="Data/hora" class="num">' + fmtDT(e.inicio) + '</td>' +
            '<td data-label="Agente">' + esc(item.agente.nome) + '</td>' +
            '<td data-label="Tarefa">' + esc(e.tarefa || '—') + '</td>' +
            '<td data-label="Resultado">' + badgeResultado(e.resultado) + '</td>' +
            '<td data-label="Duração" class="num">' + fmtDuracaoMin(duracaoMin(e.inicio, e.fim)) + '</td>' +
            '<td data-label="Erro">' + (e.erro ? esc(e.erro) : '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<p class="caption mt-2">' + lista.length + ' de ' + todasExecs.length + ' execuções registradas.</p>';
    }

    [buscaEl, agenteEl, resultadoEl].forEach(function (el) {
      el.addEventListener('input', renderHistorico);
      el.addEventListener('change', renderHistorico);
    });
    renderHistorico();
  }

  Abacaxi.registerPage({
    id: 'agentes',
    rota: '/agentes',
    titulo: 'Central de Agentes',
    data: ['agentes'],
    render: render
  });
})();

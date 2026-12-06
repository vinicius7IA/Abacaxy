/* ==========================================================================
   pages/rotinas.js — Central de Rotinas e Objetivos (Fase 4, parte 2)
   Rota: #/rotinas · JSONs: rotinas, metas, agentes
   (a) ROTINAS = os crons reais de data/rotinas.json, com última execução,
       próxima execução, status, resultado, duração e erros — onde a última
       execução não é conhecida, mostra "não registrada" (nunca inventada).
   (b) OBJETIVOS = as 7 metas reais de data/metas.json, com % de conclusão,
       prazo, ritmo e evolução. Marcos calculados em JS pelo ritmo real
       (Abacaxi.utils.calcularMarcos): IG 31/12 = 20.501 e 31/01 = 45.921 —
       os valores do dashboard antigo estavam errados e não aparecem.
   (c) PROSPECÇÃO 7 DIAS = a fila real de 21 empresas (07–13/12/2026).
   ========================================================================== */
(function () {
  'use strict';

  var ICON_SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/></svg>';

  /* ------------------------------------------------------------------ helpers */
  function esc(v) { return Abacaxi.utils.escapeHtml(v); }
  function fmtDT(v) { return Abacaxi.utils.fmtDateTime(v); }
  function fmtDate(v) { return Abacaxi.utils.fmtDate(v); }
  function fmtInt(v) { return Abacaxi.utils.fmtInt(v); }
  function fmtBRL(v) { return Abacaxi.utils.fmtBRL(v); }

  function badgeResultado(resultado) {
    if (resultado === 'concluido') return '<span class="badge badge-success">Concluído</span>';
    if (resultado === 'parcial') return '<span class="badge badge-warning">Parcial</span>';
    if (resultado === 'falhou') return '<span class="badge badge-danger">Falhou</span>';
    if (resultado === 'bloqueado') return '<span class="badge badge-warning">Bloqueado</span>';
    return '<span class="badge badge-neutral-dim">Sem dados</span>';
  }

  function badgeStatusRotina(status) {
    if (status === 'ativa') return '<span class="badge badge-success">Ativa</span>';
    if (status === 'sem dados') return '<span class="badge badge-neutral-dim">Sem dados</span>';
    if (status === 'a_verificar') return '<span class="badge badge-warning">A verificar</span>';
    return '<span class="badge badge-neutral">' + esc(status) + '</span>';
  }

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

  /* Próxima ocorrência de um cron diário "HH:MM[:SS]" (America/Bahia). */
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

  function frequenciaLabel(r) {
    if (r.tipo === 'diaria') return 'Diária · ' + esc((r.horario || '').slice(0, 5));
    if (r.tipo === 'intervalo') return 'Intervalo · ' + esc(r.frequencia || '—');
    if (r.tipo === 'runonce') return 'Única · ' + esc(r.horario || '');
    return esc(r.tipo || '—');
  }

  function proximaExecucaoRotina(r) {
    if (r.tipo === 'diaria' && r.horario) {
      var prox = proximaExecucaoDiaria(r.horario);
      return prox ? prox + ' (cron diário ' + esc(r.horario.slice(0, 5)) + ')' : '—';
    }
    if (r.tipo === 'intervalo') {
      var freq = r.frequencia || '2h';
      var freqTxt = freq.indexOf('a cada') === 0 ? freq : 'a cada ' + freq;
      return freqTxt + ' — próxima checagem não programável a partir dos dados';
    }
    if (r.tipo === 'runonce') {
      var quando = r.horario ? fmtDT(r.horario.replace(' ', 'T') + ':00-03:00') : '—';
      var passou = false;
      if (r.horario) {
        var dt = new Date(r.horario.replace(' ', 'T') + ':00-03:00');
        passou = !isNaN(dt) && dt.getTime() < Date.now();
      }
      return quando + (passou ? ' — horário passou sem registro de execução' : '');
    }
    return '—';
  }

  /* % com casas suficientes para valores muito pequenos (ex.: 0,002%). */
  function fmtPctReal(pct) {
    if (pct == null || isNaN(pct)) return '—';
    var casas = pct < 0.01 && pct > 0 ? 3 : 2;
    return Number(pct).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%';
  }

  /* Medidas de uma meta: [{ rotulo, atual, alvo, unidade, pct }] — sem inventar. */
  var ALVO_UNIDADES = [
    { alvo: 'alvo_inscritos', atual: 'inscritos', rotulo: 'Inscritos', unidade: 'int' },
    { alvo: 'alvo_seguidores', atual: 'seguidores', rotulo: 'Seguidores', unidade: 'int' },
    { alvo: 'alvo_vendas_brl', atual: 'vendas_brl', rotulo: 'Vendas', unidade: 'brl' },
    { alvo: 'alvo_views', atual: 'views', rotulo: 'Visualizações', unidade: 'int' },
    { alvo: 'alvo_reels', atual: 'reels', rotulo: 'Reels', unidade: 'int' },
    { alvo: 'alvo_horas', atual: 'horas', rotulo: 'Horas de exibição', unidade: 'horas' }
  ];

  function medidasMeta(meta) {
    var out = [];
    ALVO_UNIDADES.forEach(function (u) {
      if (meta[u.alvo] == null) return;
      var atual = meta.atual ? meta.atual[u.atual] : null;
      if (atual == null) return;
      var alvo = Number(meta[u.alvo]);
      out.push({
        rotulo: u.rotulo, atual: Number(atual), alvo: alvo, unidade: u.unidade,
        pct: alvo > 0 ? (Number(atual) / alvo) * 100 : 0
      });
    });
    return out;
  }

  function fmtValorMedida(valor, unidade) {
    if (unidade === 'brl') return fmtBRL(valor);
    if (unidade === 'horas') return Abacaxi.utils.fmtHoras(valor);
    return fmtInt(valor);
  }

  /* ------------------------------------------------------------------ render */
  function render(params, mount, modo) {
    var rotinasDados = Abacaxi.data.rotinas || {};
    var metasDados = Abacaxi.data.metas || {};
    var agentesDados = Abacaxi.data.agentes || {};
    var rotinas = (rotinasDados.rotinas || []).slice();
    var metas = (metasDados.metas || []).slice();
    var atualizadoEm = rotinasDados.atualizado_em || metasDados.atualizado_em || '2026-12-06';
    var snapshotData = metasDados.atualizado_em || '2026-12-06';

    /* Última execução registrada por rotina (junção com agentes.json por id). */
    var execPorRotina = {};
    (agentesDados.agentes || []).forEach(function (a) {
      var execs = (a.execucoes || []).slice().sort(function (x, y) {
        return (x.inicio || '') < (y.inicio || '') ? 1 : -1;
      });
      if (execs.length) execPorRotina[a.id] = execs[0];
    });

    var diarias = rotinas.filter(function (r) { return r.tipo !== 'runonce'; });
    var runonce = rotinas.filter(function (r) { return r.tipo === 'runonce'; });
    var erros = [];
    rotinas.forEach(function (r) {
      var e = execPorRotina[r.id];
      if (e && e.erro) erros.push({ rotina: r, exec: e });
    });

    var html = '<div class="page-head"><h1 class="page-title">Rotinas e Objetivos</h1>' +
      '<p>As rotinas são os crons reais do workspace; os objetivos são as 7 metas reais dos goals. Onde a última execução não foi registrada, a página mostra "não registrada" — nunca uma execução inventada.</p></div>' +
      '<div class="notice notice-neutral"><strong>Leitura honesta.</strong> "Ativa" significa que o arquivo do cron existe e está habilitado — não que a última execução foi um sucesso. O resultado de cada rotina vem da execução registrada em hidden_files/ (via data/agentes.json). Sem registro, não há resultado.</div>';

    /* ============================ (a) ROTINAS ============================ */
    html += '<div class="section"><h2 class="section-title">Rotinas</h2>';

    /* Diárias + intervalo */
    html += '<h3 class="mt-4 mb-2">Diárias e por intervalo (' + diarias.length + ')</h3>' +
      '<div class="table-wrap table-cards"><table><thead><tr>' +
      '<th scope="col">Rotina</th><th scope="col">Frequência</th><th scope="col">Próxima execução</th>' +
      '<th scope="col">Última execução</th><th scope="col">Status</th><th scope="col">Resultado</th><th scope="col" class="num">Duração</th>' +
      '</tr></thead><tbody>' + diarias.map(function (r) {
        var e = execPorRotina[r.id] || null;
        var ultima = r.ultima_execucao
          ? fmtDT(r.ultima_execucao)
          : 'não registrada' + (r.id === 'dobra-prospeccao-7-dias' ? ' — primeira rodada em 07/12/2026' : '');
        return '<tr><td data-label="Rotina"><strong>' + esc(r.nome) + '</strong><br><span class="caption">' + esc(r.funcao || '') + '</span>' +
          (r.periodo ? '<br><span class="caption">Período: ' + esc(r.periodo) + '</span>' : '') +
          (r.nota ? '<br><span class="caption">' + esc(r.nota) + '</span>' : '') + '</td>' +
          '<td data-label="Frequência">' + frequenciaLabel(r) + '</td>' +
          '<td data-label="Próxima execução">' + esc(proximaExecucaoRotina(r)) + '</td>' +
          '<td data-label="Última execução">' + ultima + '</td>' +
          '<td data-label="Status">' + badgeStatusRotina(r.status) + '</td>' +
          '<td data-label="Resultado">' + (e ? badgeResultado(e.resultado) : '<span class="badge badge-neutral-dim">Sem dados</span>') + '</td>' +
          '<td data-label="Duração" class="num">' + (e ? fmtDuracaoMin(duracaoMin(e.inicio, e.fim)) : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="source-line">Fonte: data/rotinas.json + data/agentes.json · ' + fmtDate(atualizadoEm) + '. Duração só existe quando o registro traz início e término.</p>';

    /* Runonce */
    html += '<h3 class="mt-5 mb-2">Execuções únicas — 06/12/2026 (' + runonce.length + ')</h3>' +
      '<div class="table-wrap table-cards"><table><thead><tr>' +
      '<th scope="col">Rotina</th><th scope="col">Horário programado</th><th scope="col">Última execução</th><th scope="col">Status</th>' +
      '</tr></thead><tbody>' + runonce.map(function (r) {
        return '<tr><td data-label="Rotina"><strong>' + esc(r.nome) + '</strong><br><span class="caption">' + esc(r.funcao || '') + '</span>' +
          (r.nota ? '<br><span class="caption">' + esc(r.nota) + '</span>' : '') + '</td>' +
          '<td data-label="Horário programado">' + esc(proximaExecucaoRotina(r)) + '</td>' +
          '<td data-label="Última execução">não registrada</td>' +
          '<td data-label="Status">' + badgeStatusRotina(r.status) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="source-line">Fonte: data/rotinas.json · ' + fmtDate(atualizadoEm) + '. Os 5 runonce de 06/12 não deixaram registro de execução no workspace.</p>';

    /* Erros registrados */
    html += '<h3 class="mt-5 mb-2">Erros registrados</h3>';
    if (erros.length === 0) {
      html += '<div class="card"><div class="empty-state">' + ICON_SEARCH +
        '<h3>Nenhum erro registrado</h3><p>Nenhuma rotina deixou erro literal registrado até ' + fmtDate(atualizadoEm) + '.</p></div></div>';
    } else {
      html += erros.map(function (item) {
        return '<div class="notice notice-danger"><strong>' + esc(item.rotina.nome) + ' — ' + fmtDT(item.exec.inicio) + ':</strong><br>' +
          esc(item.exec.erro) + '</div>';
      }).join('');
    }
    html += '</div>';

    /* ============================ (b) OBJETIVOS ============================ */
    html += '<div class="section"><h2 class="section-title">Objetivos</h2>' +
      '<p class="caption mb-4">Evolução: só existe 1 snapshot de métricas (06/12/2026). Não há série histórica — a evolução de cada meta ganha um ponto novo a cada snapshot diário, nunca por projeção.</p>' +
      '<div class="grid grid-2">';

    metas.forEach(function (meta) {
      var medidas = medidasMeta(meta);
      var marcos = Abacaxi.utils.calcularMarcos(meta, snapshotData);
      html += '<article class="card">' +
        '<div class="card-head"><h3 class="card-title">' + esc(meta.titulo) + '</h3>' +
        (meta.prazo ? '<span class="caption">até ' + fmtDate(meta.prazo) + '</span>' : '<span class="caption">sem prazo</span>') + '</div>' +
        '<p><strong>Meta:</strong> ' + esc(meta.alvo) + '</p>' +
        '<div class="kv-list mt-3">';

      medidas.forEach(function (m) {
        html += '<div class="kv-row"><span class="kv-key">' + esc(m.rotulo) + ' — atual</span><span class="kv-value">' +
          fmtValorMedida(m.atual, m.unidade) + ' de ' + fmtValorMedida(m.alvo, m.unidade) + ' (' + fmtPctReal(m.pct) + ')</span></div>' +
          '<div class="mt-2 mb-2"><div class="progress" role="img" aria-label="' + esc(m.rotulo) + ': ' + fmtPctReal(m.pct) + ' da meta"><div class="progress-bar' + (m.pct === 0 ? ' progress-neutral' : '') + '" style="width:' + Math.min(m.pct, 100) + '%"></div></div></div>';
      });

      if (meta.falta) {
        var faltaTxt = Object.keys(meta.falta).map(function (k) {
          var unidade = k === 'vendas_brl' ? 'brl' : (k === 'horas' ? 'horas' : 'int');
          return fmtValorMedida(meta.falta[k], unidade);
        }).join(' · ');
        html += '<div class="kv-row"><span class="kv-key">Falta</span><span class="kv-value">' + faltaTxt + '</span></div>';
      }
      html += '<div class="kv-row"><span class="kv-key">Prazo</span><span class="kv-value">' +
        (meta.prazo ? fmtDate(meta.prazo) : 'não definido') + '</span></div>';
      if (meta.prazo_fonte) html += '<div class="kv-row"><span class="kv-key">Origem do prazo</span><span class="kv-value" style="font-weight:400">' + esc(meta.prazo_fonte) + '</span></div>';
      html += '<div class="kv-row"><span class="kv-key">Ritmo necessário</span><span class="kv-value">' +
        (meta.ritmo_necessario_dia != null
          ? (meta.ritmo_unidade === 'R$/dia'
              ? '~' + fmtBRL(meta.ritmo_necessario_dia) + '/dia'
              : '~' + fmtInt(meta.ritmo_necessario_dia) + ' ' + esc(meta.ritmo_unidade || '/dia'))
          : 'não calculável — sem prazo definido') + '</span></div>';
      html += '</div>';

      if (meta.pendencia) html += '<div class="notice notice-warning mt-3"><strong>Pendência:</strong> ' + esc(meta.pendencia) + '</div>';

      if (marcos.length) {
        html += '<h4 class="mt-4 mb-2">Marcos (calculados pelo ritmo real)</h4>' +
          '<div class="table-wrap"><table class="tabela-curta"><thead><tr><th scope="col">Data</th><th scope="col" class="num">Marco</th></tr></thead><tbody>' +
          marcos.map(function (mc) {
            var unidade = medidas.length ? medidas[0].unidade : 'int';
            return '<tr><td data-label="Data">' + fmtDate(mc.data) + '</td><td data-label="Marco" class="num">' + fmtValorMedida(mc.valor, unidade) + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<p class="caption mt-2">Marco = atual + ritmo × dias desde ' + fmtDate(snapshotData) + ', com teto no alvo.</p>';
      } else {
        html += '<p class="caption mt-3">Sem marcos: meta sem prazo/ritmo definido — marcos só existem quando há ritmo diário calculável.</p>';
      }

      html += '<p class="source-line">Fonte: ' + esc(meta.fonte || '') + ' · ' + fmtDate(meta.atualizado_em) + '</p>';
      html += '</article>';
    });
    html += '</div></div>';

    /* ============================ (c) PROSPECÇÃO 7 DIAS ============================ */
    var prosp = rotinasDados.prospeccao_7_dias || null;
    html += '<div class="section"><h2 class="section-title">Prospecção 7 dias — clínicas e empresas (Salvador)</h2>';
    if (!prosp) {
      html += '<div class="card"><div class="empty-state">' + ICON_SEARCH +
        '<h3>Sem dados de prospecção</h3><p>A fila de prospecção não está registrada em data/rotinas.json.</p></div></div>';
    } else {
      var totalFila = 0;
      (prosp.fila || []).forEach(function (d) { totalFila += (d.empresas || []).length; });
      html += '<div class="card"><div class="kv-list">' +
        '<div class="kv-row"><span class="kv-key">Período</span><span class="kv-value">' + esc(prosp.periodo || '—') + '</span></div>' +
        '<div class="kv-row"><span class="kv-key">Meta</span><span class="kv-value">' + esc(prosp.meta || '—') + '</span></div>' +
        '<div class="kv-row"><span class="kv-key">Empresas na fila</span><span class="kv-value">' + totalFila + '</span></div>' +
        '<div class="kv-row"><span class="kv-key">Abordadas até 06/12/2026</span><span class="kv-value">' + (prosp.abordadas_ate_06_12 != null ? prosp.abordadas_ate_06_12 : '—') + '</span></div>' +
        '<div class="kv-row"><span class="kv-key">Respostas até 06/12/2026</span><span class="kv-value">' + (prosp.respostas_ate_06_12 != null ? prosp.respostas_ate_06_12 : '—') + '</span></div>' +
        '<div class="kv-row"><span class="kv-key">Planilha</span><span class="kv-value" style="font-weight:400">' + esc(prosp.planilha_nome || 'Prospecção') + ' <span class="mono">' + esc(prosp.planilha_id || '') + '</span></span></div>' +
        '</div>' +
        '<p class="caption mt-3">Rotina: ' + esc('dobra-prospeccao-7-dias') + ' — diária às 10:02:52, 07–13/12/2026, 3 empresas/dia, 3 mensagens humanizadas cada, sem preço na DM. Status: ativa (cron verificado), última execução não registrada — a primeira rodada é em 07/12.</p>' +
        '<p class="source-line">Fonte: ' + esc(prosp.fonte || '') + ' · ' + fmtDate(prosp.atualizado_em) + '</p></div>';

      html += '<div class="table-wrap table-cards mt-4"><table><thead><tr>' +
        '<th scope="col">Dia</th><th scope="col">Empresa</th><th scope="col">Instagram</th><th scope="col">Status</th>' +
        '</tr></thead><tbody>' + (prosp.fila || []).map(function (dia) {
          return (dia.empresas || []).map(function (emp) {
            return '<tr><td data-label="Dia">' + fmtDate(dia.dia) + '</td>' +
              '<td data-label="Empresa">' + esc(emp.nome) + '</td>' +
              '<td data-label="Instagram"><span class="mono">' + esc(emp.handle || '—') + '</span></td>' +
              '<td data-label="Status"><span class="badge badge-neutral-dim">Pendente</span></td></tr>';
          }).join('');
        }).join('') + '</tbody></table></div>';

      if (prosp.ja_abordadas_03_12 && prosp.ja_abordadas_03_12.length) {
        html += '<div class="notice notice-neutral mt-4"><strong>Já abordadas em 03/12 — não reenviar (' + prosp.ja_abordadas_03_12.length + '):</strong> ' +
          prosp.ja_abordadas_03_12.map(esc).join(', ') + '.</div>';
      }
      if (prosp.pacotes_ia_brl) {
        html += '<p class="caption mt-3">Pacotes de IA (preço só na call): Essencial ' + fmtBRL(prosp.pacotes_ia_brl.essencial) +
          ' · Profissional ' + fmtBRL(prosp.pacotes_ia_brl.profissional) +
          ' · Premium ' + esc(prosp.pacotes_ia_brl.premium) + '.</p>';
      }
    }
    html += '</div>';

    /* ---- O que falta para ter o dado ---- */
    html += '<div class="section"><div class="card"><h3 class="card-title mb-2">O que falta para ter o dado</h3>' +
      '<p>Última execução "não registrada" em 3 rotinas diárias (Prospecção 7 dias, Coordenador de Produção, Produção Noturna) e nos 5 runonce de 06/12: nenhuma delas deixou registro de execução no workspace até ' + fmtDate(atualizadoEm) + '. O registro aparece aqui quando o agente que executa a rotina escrever o resultado em hidden_files/ e ele for espelhado em data/agentes.json (com registro_fonte). As metas ganham evolução quando o check diário publicar um novo snapshot em data/historico/.</p>' +
      '<p class="source-line">Fontes: data/rotinas.json, data/metas.json, data/agentes.json · ' + fmtDate(atualizadoEm) + '</p></div></div>';

    mount.innerHTML = html;
    /* Rotinas e Objetivos são páginas separadas: mantém só as seções do modo. */
    var secoes = mount.querySelectorAll('.section');
    var ph = mount.querySelector('.page-head h1');
    var quer = modo === 'objetivos' ? /Objetivos|Prospec/ : /^Rotinas$/;
    for (var i = 0; i < secoes.length; i++) {
      var t = secoes[i].querySelector('.section-title');
      var ok = t ? quer.test(t.textContent) : false;
      if (!ok) secoes[i].remove();
    }
    var nt = mount.querySelector('.notice'); if (nt) nt.remove();
    var pp = mount.querySelector('.page-head p'); if (pp) pp.remove();
    if (ph) ph.textContent = modo === 'objetivos' ? 'Objetivos' : 'Rotinas';
  }

  Abacaxi.registerPage({
    id: 'rotinas',
    rota: '/rotinas',
    titulo: 'Rotinas',
    data: ['rotinas', 'metas', 'agentes'],
    render: function (p, m) { render(p, m, 'rotinas'); }
  });
  Abacaxi.registerPage({
    id: 'objetivos',
    rota: '/objetivos',
    titulo: 'Objetivos',
    data: ['rotinas', 'metas', 'agentes'],
    render: function (p, m) { render(p, m, 'objetivos'); }
  });
})();

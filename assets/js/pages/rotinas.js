/* ==========================================================================
   pages/rotinas.js · Central de Rotinas e Objetivos (Fase 4, parte 2)
   Rota: #/rotinas · JSONs: rotinas, metas, agentes
   (a) ROTINAS = os crons reais de data/rotinas.json, com última execução,
       próxima execução, status, resultado, duração e erros · onde a última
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
      return freqTxt + ' · próxima checagem não programável a partir dos dados';
    }
    if (r.tipo === 'runonce') {
      var quando = r.horario ? fmtDT(r.horario.replace(' ', 'T') + ':00-03:00') : '—';
      var passou = false;
      if (r.horario) {
        var dt = new Date(r.horario.replace(' ', 'T') + ':00-03:00');
        passou = !isNaN(dt) && dt.getTime() < Date.now();
      }
      return quando + (passou ? ' · horário passou sem registro de execução' : '');
    }
    return '—';
  }

  /* % com casas suficientes para valores muito pequenos (ex.: 0,002%). */
  function fmtPctReal(pct) {
    if (pct == null || isNaN(pct)) return '—';
    var casas = pct < 0.01 && pct > 0 ? 3 : 2;
    return Number(pct).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%';
  }

  /* Medidas de uma meta: [{ rotulo, atual, alvo, unidade, pct }] · sem inventar. */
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
      '<p>As rotinas são os crons reais do workspace; os objetivos são as metas da empresa (as mesmas do mural do Escritório). Onde a última execução não foi registrada, a página mostra "não registrada" · nunca uma execução inventada.</p></div>' +
      '<div class="notice notice-neutral"><strong>Leitura honesta.</strong> "Ativa" significa que o arquivo do cron existe e está habilitado · não que a última execução foi um sucesso. O resultado de cada rotina vem da execução registrada em hidden_files/ (via data/agentes.json). Sem registro, não há resultado.</div>';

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
          : 'não registrada' + (r.id === 'dobra-prospeccao-7-dias' ? ' · primeira rodada em 07/12/2026' : '');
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
    html += '<h3 class="mt-5 mb-2">Execuções únicas · 06/12/2026 (' + runonce.length + ')</h3>' +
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
        return '<div class="notice notice-danger"><strong>' + esc(item.rotina.nome) + ' · ' + fmtDT(item.exec.inicio) + ':</strong><br>' +
          esc(item.exec.erro) + '</div>';
      }).join('');
    }
    html += '</div>';

    /* ============================ (b) OBJETIVOS ============================ */
    /* As metas certas da empresa · o MESMO cálculo e o mesmo cartão do mural do Escritório (assets/js/metas.js). */
    html += '<div class="section"><h2 class="section-title">Objetivos</h2>' +
      '<p class="caption mb-4">As metas da empresa, iguais às do mural do Escritório: cada canal com 10 mil inscritos e monetizado, cada Instagram com 50 mil seguidores, Shopee R$ 100 mil em 6 meses e os planos do Muse a pagar. Números reais do painel; sem dado = não disponível.</p>' +
      '<div class="mural mural-obj"><div class="mural-guirlanda" aria-hidden="true"></div>' + (Abacaxi.metas ? Abacaxi.metas.html() : '<p class="caption">Metas não disponíveis.</p>') + '</div></div>';

    /* ============================ (c) PROSPECÇÃO 7 DIAS ============================ */
    var prosp = rotinasDados.prospeccao_7_dias || null;
    html += '<div class="section"><h2 class="section-title">Prospecção 7 dias · clínicas e empresas (Salvador)</h2>';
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
        '<div class="kv-row"><span class="kv-key">Planilha</span><span class="kv-value" data-estilo="font-weight:400">' + esc(prosp.planilha_nome || 'Prospecção') + ' <span class="mono">' + esc(prosp.planilha_id || '') + '</span></span></div>' +
        '</div>' +
        '<p class="caption mt-3">Rotina: ' + esc('dobra-prospeccao-7-dias') + ' · diária às 10:02:52, 07–13/12/2026, 3 empresas/dia, 3 mensagens humanizadas cada, sem preço na DM. Status: ativa (cron verificado), última execução não registrada · a primeira rodada é em 07/12.</p>' +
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
        html += '<div class="notice notice-neutral mt-4"><strong>Já abordadas em 03/12 · não reenviar (' + prosp.ja_abordadas_03_12.length + '):</strong> ' +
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
    if (modo === 'rotinas' && Abacaxi.rotinaDia) {
      /* Topo: agenda de reuniões, relatório da daily, rotina de hoje por time e POPs. As rotinas automáticas (crons) ficam embaixo. */
      var wrap = document.createElement('div'); wrap.className = 'rd-wrap'; wrap.innerHTML = Abacaxi.rotinaDia.html();
      var head = mount.querySelector('.page-head');
      if (head && head.nextSibling) head.parentNode.insertBefore(wrap, head.nextSibling); else mount.insertBefore(wrap, mount.firstChild);
      var velha = mount.querySelector('.section:not(.rd) .section-title'); if (velha && /^Rotinas$/.test(velha.textContent)) velha.textContent = 'Rotinas automáticas';
      Abacaxi.rotinaDia.bind(mount);
    }
  }


  /* ======================= AGENDA (Rotinas) ======================= */
  function hojeBahia() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function agoraMinBahia() {
    try {
      var p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bahia', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
      return Number(p.hour) * 60 + Number(p.minute);
    } catch (e) { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  }
  function hhmm(h) { var m = /^(\d{1,2}):(\d{2})/.exec(String(h || '')); return m ? (m[1].length === 1 ? '0' + m[1] : m[1]) + ':' + m[2] : null; }
  function diaBahia(iso) { if (!iso) return ''; try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(new Date(iso)); } catch (e) { return String(iso).slice(0, 10); } }

  function itensAgenda() {
    var agentes = ((Abacaxi.data.agentes || {}).agentes || []);
    var rotinas = ((Abacaxi.data.rotinas || {}).rotinas || []);
    var porId = {}; agentes.forEach(function (a) { porId[a.id] = a; });
    var vistos = {}, out = [];
    function ultimaExec(a) {
      var ex = ((a && a.execucoes) || []).slice().sort(function (x, y) { return (x.inicio || '') < (y.inicio || '') ? 1 : -1; });
      return ex[0] || null;
    }
    rotinas.forEach(function (r) {
      if (r.tipo === 'runonce') return;
      var a = porId[r.id] || null;
      vistos[r.id] = true;
      out.push({ id: r.id, hora: hhmm(r.horario), freq: r.tipo === 'intervalo' ? (r.frequencia || 'por intervalo') : 'todo dia', titulo: r.nome, faz: r.funcao || (a && a.objetivo) || '', pessoa: a ? (a.nome_pessoa || '') : '', cargo: a ? a.nome : '', status: r.status, ultima: (ultimaExec(a) || {}).inicio || r.ultima_execucao || null, resultado: (ultimaExec(a) || {}).resultado || null });
    });
    agentes.forEach(function (a) {
      if (vistos[a.id] || !hhmm(a.horario)) return;
      var e = ultimaExec(a);
      out.push({ id: a.id, hora: hhmm(a.horario), freq: 'todo dia', titulo: a.nome, faz: a.objetivo || a.especialidade || '', pessoa: a.nome_pessoa || '', cargo: a.nome, status: a.status, ultima: e ? e.inicio : null, resultado: e ? e.resultado : null });
    });
    return out;
  }
  function estadoHoje(it, hoje, agora) {
    if (it.ultima && diaBahia(it.ultima) === hoje) return ['feita', 'Rodou hoje'];
    if (!it.hora) return ['neutro', it.freq];
    var hm = it.hora.split(':'); var min = Number(hm[0]) * 60 + Number(hm[1]);
    if (min > agora) return ['proxima', 'Às ' + it.hora];
    return ['falta', 'Sem registro hoje'];
  }
  var filtroAgenda = 'todas';
  function renderAgenda(params, mount) {
    var itens = itensAgenda(), hoje = hojeBahia(), agora = agoraMinBahia();
    var pessoas = {}; itens.forEach(function (i) { var k = i.pessoa || 'Sem responsável'; pessoas[k] = (pessoas[k] || 0) + 1; });
    var lista = itens.filter(function (i) { return filtroAgenda === 'todas' || (filtroAgenda === 'relatorios' ? /relat|anális|analista|check/i.test(i.titulo + ' ' + i.faz) : (i.pessoa || 'Sem responsável') === filtroAgenda); });
    var comHora = lista.filter(function (i) { return i.hora; }).sort(function (a, b) { return a.hora < b.hora ? -1 : 1; });
    var semHora = lista.filter(function (i) { return !i.hora; });
    var feitas = itens.filter(function (i) { return estadoHoje(i, hoje, agora)[0] === 'feita'; }).length;
    var faltas = itens.filter(function (i) { return estadoHoje(i, hoje, agora)[0] === 'falta'; }).length;
    var proximas = itens.filter(function (i) { return estadoHoje(i, hoje, agora)[0] === 'proxima'; }).length;
    var horas = {}; comHora.forEach(function (i) { var h = i.hora.slice(0, 2); (horas[h] = horas[h] || []).push(i); });
    var agoraH = ('0' + Math.floor(agora / 60)).slice(-2);
    function cartao(i) {
      var st = estadoHoje(i, hoje, agora);
      return '<article class="ag-item ag-' + st[0] + '"><div class="ag-hora">' + esc(i.hora || '—') + '</div><div class="ag-corpo">' +
        '<div class="ag-topo"><b>' + esc(i.titulo) + '</b><span class="ag-st">' + esc(st[1]) + '</span></div>' +
        (i.faz ? '<p>' + esc(String(i.faz).replace(/^ROTINA (DIÁRIA|SEMANAL)[^—–-]*[—–-]\s*/i, '')) + '</p>' : '') +
        '<div class="ag-meta"><span class="ag-quem">' + (i.pessoa ? '<i>' + esc(i.pessoa.charAt(0)) + '</i>' + esc(i.pessoa) + (i.cargo && i.cargo !== i.pessoa ? ' · ' + esc(i.cargo) : '') : '<i>?</i>Responsável não definido') + '</span>' +
        '<span>' + esc(i.freq) + '</span><span>Última: ' + (i.ultima ? esc(fmtDT(i.ultima)) : 'não registrada') + '</span></div></div></article>';
    }
    var chips = [['todas', 'Todas (' + itens.length + ')'], ['relatorios', 'Relatórios e checagens']].concat(Object.keys(pessoas).sort().map(function (k) { return [k, k + ' (' + pessoas[k] + ')']; }));
    mount.innerHTML = '<div class="page-head"><h1 class="page-title">Rotinas</h1><p>A agenda do dia da sua equipe: quem faz o quê, a que horas, e se já rodou hoje.</p></div>' +
      '<div class="ag-kpis"><div class="card"><span class="kpi-label">Rotinas na agenda</span><div class="kpi-value">' + itens.length + '</div></div>' +
      '<div class="card"><span class="kpi-label">Rodaram hoje</span><div class="kpi-value ag-v-ok">' + feitas + '</div></div>' +
      '<div class="card"><span class="kpi-label">Ainda vão rodar</span><div class="kpi-value">' + proximas + '</div></div>' +
      '<div class="card"><span class="kpi-label">Sem registro hoje</span><div class="kpi-value ag-v-falta">' + faltas + '</div></div></div>' +
      '<div class="ag-filtros" role="tablist">' + chips.map(function (c) { return '<button type="button" class="ag-chip' + (filtroAgenda === c[0] ? ' on' : '') + '" data-f="' + esc(c[0]) + '">' + esc(c[1]) + '</button>'; }).join('') + '</div>' +
      '<div class="ag-dia card"><div class="ag-dia-h"><h2>Hoje</h2><span class="caption">' + esc(fmtDate(hoje)) + ' · horário da Bahia</span></div>' +
      (Object.keys(horas).length ? Object.keys(horas).sort().map(function (h) {
        return '<div class="ag-slot' + (h === agoraH ? ' ag-agora' : '') + '"><div class="ag-slot-h">' + h + 'h' + (h === agoraH ? '<small>agora</small>' : '') + '</div><div class="ag-slot-c">' + horas[h].map(cartao).join('') + '</div></div>';
      }).join('') : '<p class="caption">Nenhuma rotina neste filtro.</p>') +
      (semHora.length ? '<div class="ag-slot"><div class="ag-slot-h">Intervalo</div><div class="ag-slot-c">' + semHora.map(cartao).join('') + '</div></div>' : '') +
      '</div><div class="rd-wrap mt-5"></div>' +
      '<p class="source-line">"Rodou hoje" só aparece quando existe execução registrada hoje. Sem registro, a agenda mostra "Sem registro hoje", nunca um resultado inventado.</p>';
    mount.querySelectorAll('.ag-chip').forEach(function (b) { b.addEventListener('click', function () { filtroAgenda = b.getAttribute('data-f'); renderAgenda(params, mount); }); });
    var w = mount.querySelector('.rd-wrap');
    if (w && Abacaxi.rotinaDia) { w.innerHTML = '<details class="card ag-extra"><summary><b>Reuniões, relatório da daily e POPs</b></summary>' + Abacaxi.rotinaDia.html() + '</details>'; Abacaxi.rotinaDia.bind(mount); }
  }

  /* ======================= MARCOS (iguais para tudo) =======================
     A mesma escada para inscritos, seguidores e faturamento de TODOS os canais:
     100 → 1 mil → 10 mil → 50 mil → 100 mil → 500 mil → 1 milhão → 5 mi → 10 mi…
     Números reais: inscritos/seguidores do painel, faturamento = receitas lançadas no Financeiro
     com o canal. Sem dado = "não disponível"; nunca estimado. */
  var ESCADAS = {
    inscritos: [100, 1e3, 1e4, 5e4, 1e5, 5e5, 1e6, 2e6, 5e6, 1e7],
    views: [1e3, 1e4, 5e4, 1e5, 5e5, 1e6, 1e7],
    horas: [100, 500, 1e3, 4e3, 1e4, 5e4, 1e5],
    faturamento: [100, 500, 1e3, 5e3, 1e4, 5e4, 1e5]
  };
  var DESTAQUE = { horas: 4e3 }; /* 4 mil horas = monetização */
  function escadaAte(v, tipo) { return ESCADAS[tipo] || ESCADAS.inscritos; }
  function curto(v, brl) {
    var t = v >= 1e6 ? (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + (v === 1e6 ? ' milhão' : ' mi') : v >= 1e3 ? (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : String(v);
    return (brl ? 'R$ ' : '') + t;
  }
  function serieCampo(c, campo) {
    if (Abacaxi.previsao && campo === 'inscritos') return Abacaxi.previsao.serie(c, 'inscritos');
    var mapa = {};
    (c.historico || []).forEach(function (h) { if (h.data && h[campo] != null) mapa[String(h.data).slice(0, 10)] = Number(h[campo]); });
    var m = c.metricas || {}; if (m.data && m[campo] != null) mapa[String(m.data).slice(0, 10)] = Number(m[campo]);
    return Object.keys(mapa).sort().map(function (d) { return { d: d, v: mapa[d] }; });
  }
  /* data em que cada marco foi batido (primeira leitura >= marco) e previsão do próximo pelo ritmo real */
  function quandoBateu(serie, alvo) { for (var i = 0; i < serie.length; i++) if (serie[i].v >= alvo) return serie[i].d; return null; }
  function previsaoProx(serie, alvo) {
    if (!Abacaxi.previsao || serie.length < 2) return null;
    var r = Abacaxi.previsao.regressao(serie); if (!r || r.b <= 0) return null;
    var ult = serie[serie.length - 1], t = new Date(ult.d + 'T12:00:00').getTime() + (alvo - ult.v) / r.b * 864e5;
    return isFinite(t) ? t : null;
  }
  function trilha(rot, logo, atual, serie, brl, faltaMotivo, tipo) {
    var esc_ = escadaAte(atual, tipo), tem = atual != null;
    var bat = tem ? esc_.filter(function (m) { return atual >= m; }).length : 0, prox = esc_[bat];
    var ant = bat ? esc_[bat - 1] : 0;
    var pct = tem && prox ? Math.max(0, Math.min(100, (atual - ant) / (prox - ant) * 100)) : 0;
    var pv = tem && prox ? previsaoProx(serie, prox) : null;
    var fmtV = brl ? fmtBRL : tipo === 'horas' ? function (v) { return Abacaxi.utils.fmtHoras ? Abacaxi.utils.fmtHoras(v) : fmtInt(v) + ' h'; } : fmtInt;
    return '<div class="mc-trilha' + (tem ? '' : ' mc-nd') + '"><div class="mc-t-h"><img src="' + logo + '" alt=""><b>' + rot + (brl ? ' <small>(R$)</small>' : '') + '</b>' +
      '<span class="mc-atual">' + (tem ? fmtV(atual) : 'não disponível') + '</span>' +
      (tem ? '<span class="mc-cont">' + bat + ' de ' + esc_.length + ' marcos</span>' : '') + '</div>' +
      (!tem ? '' : '<ol class="mc-escada">' + esc_.map(function (m, i) {
        var feito = tem && atual >= m, ag = tem && i === bat, d = feito ? quandoBateu(serie, m) : null;
        return '<li class="' + (feito ? 'ok' : ag ? 'at' : '') + (DESTAQUE[tipo] === m ? ' mc-dest' : '') + '"' + (ag ? ' data-estilo="--pc:' + pct.toFixed(1) + '%"' : '') + ' title="' + esc(curto(m, brl)) + (DESTAQUE[tipo] === m ? ' · monetização' : '') + (d ? ' · batido em ' + esc(fmtDate(d)) : '') + '">' +
          '<i>' + (feito ? '✓' : '') + '</i><span>' + curto(m, false).replace(' milhão', ' mi') + '</span></li>';
      }).join('') + '</ol>') +
      '<p class="mc-rodape">' + (!tem ? esc(faltaMotivo) : !prox ? 'Todos os marcos batidos.' :
        'Próximo: <b>' + curto(prox, brl) + (DESTAQUE[tipo] === prox ? ' (monetização)' : '') + '</b> · faltam ' + (tipo === 'horas' ? fmtInt(Math.ceil(prox - atual)) + ' h' : fmtV(prox - atual)) + (pv ? ' · previsão ' + fmtDate(new Date(pv).toISOString().slice(0, 10)) : '')) + '</p></div>';
  }
  function marcosHtml() {
    var canais = ((Abacaxi.data.canais || {}).canais || []);
    var fin = (Abacaxi.financeiro || []).filter(function (f) { return f.tipo === 'receita' && f.status !== 'previsto'; });
    var mesAtual = new Date().toISOString().slice(0, 7);
    /* faturamento do MÊS atual por canal (receitas lançadas no Financeiro); sem lançamento no mês = R$ 0, sem nenhum lançamento nunca = não disponível */
    function fatur(id) { var todas = fin.filter(function (f) { return f.canal_id === id; }), l = todas.filter(function (f) { return String(f.data || '').slice(0, 7) === mesAtual; }); return { v: todas.length ? l.reduce(function (s, f) { return s + Number(f.valor || 0); }, 0) : null, serie: serieFat(l) }; }
    function serieFat(l) { var acc = 0; return l.slice().sort(function (a, b) { return a.data < b.data ? -1 : 1; }).map(function (f) { acc += Number(f.valor || 0); return { d: String(f.data).slice(0, 10), v: acc }; }); }
    var tot = { insc: null, views: null, horas: null, ig: null, tt: null, fat: null }, conq = 0, total = 0;
    var soma = function (k, v) { if (v != null) tot[k] = (tot[k] || 0) + Number(v); };
    var cards = canais.map(function (c) {
      var m = c.metricas || {}, f = fatur(c.id);
      var ig = c.instagram ? m.instagram_seguidores : null, tt = c.tiktok ? m.tiktok_seguidores : null;
      var hP = Abacaxi.previsao ? Abacaxi.previsao.horas(c) : null;
      var hs = m.horas_exibicao != null ? Number(m.horas_exibicao) : hP && hP.atual != null ? Number(hP.atual) : null, vw = m.views_total != null ? Number(m.views_total) : null;
      soma('insc', m.inscritos); soma('views', vw); soma('horas', hs); soma('ig', ig); soma('tt', tt); soma('fat', f.v);
      [[m.inscritos, 'inscritos'], [vw, 'views'], [hs, 'horas'], [ig, 'inscritos'], [tt, 'inscritos'], [f.v, 'faturamento']].forEach(function (x) { if (x[0] != null) { var e = escadaAte(x[0], x[1]); total += e.length; conq += e.filter(function (y) { return x[0] >= y; }).length; } });
      return '<article class="card mc-card"><header class="mc-cab">' + (c.logo_url ? '<img src="' + esc(c.logo_url) + '" alt="">' : '') + '<div><h3>' + esc(c.nome) + '</h3><small>' + esc(c.handle || '') + '</small></div></header>' +
        trilha('Inscritos no YouTube', '/assets/img/marcas/youtube-logo.webp', m.inscritos != null ? Number(m.inscritos) : null, serieCampo(c, 'inscritos'), false, m.nota_inscritos || 'O YouTube não mostra os inscritos deste canal.', 'inscritos') +
        trilha('Visualizações', '/assets/img/marcas/youtube-logo.webp', vw, serieCampo(c, 'views_total'), false, 'Sem leitura de visualizações ainda.', 'views') +
        trilha('Horas de exibição', '/assets/img/marcas/youtube-logo.webp', hs, serieCampo(c, 'horas_exibicao'), false, 'Horas: não disponível (sem leitura do YouTube Studio).', 'horas') +
        trilha('Seguidores no Instagram', '/assets/img/marcas/instagram-logo.webp', ig != null ? Number(ig) : null, serieCampo(c, 'instagram_seguidores'), false, c.instagram ? 'Sem leitura de seguidores ainda.' : 'Instagram não cadastrado neste canal.', 'inscritos') +
        trilha('Seguidores no TikTok', '/assets/img/marcas/tiktok-logo.webp', tt != null ? Number(tt) : null, serieCampo(c, 'tiktok_seguidores'), false, c.tiktok ? 'Sem leitura de seguidores ainda.' : 'TikTok não cadastrado neste canal.', 'inscritos') +
        trilha('Faturamento do mês', '/assets/img/marcas/abacaxy-simbolo.png', f.v, f.serie, true, 'Nenhuma receita deste canal lançada no Financeiro.', 'faturamento') +
        '</article>';
    });
    var kp = function (rot, v, brl) { return '<div class="card"><span class="kpi-label">' + rot + '</span><div class="kpi-value">' + (v == null ? '<small class="mc-ndv">não disponível</small>' : brl ? fmtBRL(v) : fmtInt(v)) + '</div></div>'; };
    return '<div class="section mc"><div class="mc-head"><h2 class="section-title">Marcos</h2><p class="caption">A mesma escada para todos os canais. Inscritos e seguidores: 100 → 1 mil → 10 mil → 50 mil → 100 mil → 500 mil → 1 mi → 2 mi → 5 mi → 10 mi. Views: 1 mil → 10 mi. Horas: 100 → 100 mil (4 mil = monetização). Faturamento do mês: R$ 100 → R$ 100 mil, pelas receitas lançadas no Financeiro com o canal.</p></div>' +
      '<div class="mc-kpis">' + '<div class="card mc-k-conq"><span class="kpi-label">Marcos batidos</span><div class="kpi-value">' + conq + ' <small>de ' + total + '</small></div></div>' +
      kp('Inscritos', tot.insc) + kp('Visualizações', tot.views) + kp('Horas de exibição', tot.horas) + kp('Seguidores (IG + TikTok)', tot.ig == null && tot.tt == null ? null : (tot.ig || 0) + (tot.tt || 0)) + kp('Faturamento do mês', tot.fat, true) + '</div>' +
      (cards.length ? '<div class="mc-grade">' + cards.join('') + '</div>' : '<div class="card"><p class="caption">Nenhum canal cadastrado.</p></div>') + '</div>';
  }

  /* ======================= PAINEL DE METAS (Objetivos) ======================= */
  var GRUPO_NOME = { youtube: 'Canais do YouTube', instagram: 'Instagram', shopee: 'Shopee', planos: 'Planos a pagar' };
  function renderObjetivos(params, mount) {
    var ms = Abacaxi.metas ? Abacaxi.metas.calcular() : [];
    function pctMeta(m) {
      var ps = (m.barras || []).filter(function (b) { return b.atual != null && b.alvo; }).map(function (b) { return Math.min(100, b.atual / b.alvo * 100); });
      return ps.length ? ps.reduce(function (a, b) { return a + b; }, 0) / ps.length : null;
    }
    var comDado = ms.filter(function (m) { return pctMeta(m) != null; });
    var concl = comDado.filter(function (m) { return pctMeta(m) >= 100; }).length;
    var media = comDado.length ? comDado.reduce(function (a, m) { return a + pctMeta(m); }, 0) / comDado.length : null;
    var hoje = Date.now();
    var vencendo = ms.filter(function (m) { if (!m.prazo) return false; var d = (new Date(m.prazo + 'T23:59:59-03:00').getTime() - hoje) / 864e5; return d >= 0 && d <= 30 && (pctMeta(m) || 0) < 100; }).length;
    function pctTxt(v) { return v == null ? 'não disponível' : (v < 10 ? v.toFixed(1).replace('.', ',') : Math.round(v)) + '%'; }
    var grupos = {}; ms.forEach(function (m) { (grupos[m.grupo] = grupos[m.grupo] || []).push(m); });
    var anel = media == null ? 0 : media;
    var html = '<div class="page-head"><h1 class="page-title">Metas e marcos</h1><p>Os marcos de cada canal e as metas da empresa, com números reais. Sem dado, aparece "não disponível".</p></div>' + marcosHtml() +
      '<h2 class="section-title mt-5">Metas da empresa</h2>' +
      '<div class="ob-topo"><div class="card ob-anel-card"><div class="ob-anel" data-estilo="--p:' + anel.toFixed(1) + '"><div><b>' + pctTxt(media) + '</b><small>progresso médio</small></div></div></div>' +
      '<div class="ob-kpis"><div class="card"><span class="kpi-label">Metas</span><div class="kpi-value">' + ms.length + '</div></div>' +
      '<div class="card"><span class="kpi-label">Concluídas</span><div class="kpi-value ag-v-ok">' + concl + '</div></div>' +
      '<div class="card"><span class="kpi-label">Em andamento</span><div class="kpi-value">' + (comDado.length - concl) + '</div></div>' +
      '<div class="card"><span class="kpi-label">Prazo em até 30 dias</span><div class="kpi-value ag-v-falta">' + vencendo + '</div></div></div></div>';
    if (!ms.length) html += '<div class="card"><p class="caption">Metas não disponíveis.</p></div>';
    Object.keys(grupos).forEach(function (g) {
      html += '<div class="card ob-grupo"><div class="card-head"><h2 class="card-title">' + esc(GRUPO_NOME[g] || g) + '</h2><span class="caption">' + grupos[g].length + ' meta' + (grupos[g].length > 1 ? 's' : '') + '</span></div>' +
        grupos[g].map(function (m) {
          var dias = m.prazo ? Math.ceil((new Date(m.prazo + 'T23:59:59-03:00').getTime() - hoje) / 864e5) : null;
          return '<div class="ob-linha"><div class="ob-nome">' + (m.logo ? '<img src="' + esc(m.logo) + '" alt="" loading="lazy">' : '') + '<div><b>' + esc(m.titulo) + '</b><small>' + esc(m.sub || '') + (dias != null ? ' · ' + (dias >= 0 ? dias + ' dias até ' + fmtDate(m.prazo) : 'prazo vencido em ' + fmtDate(m.prazo)) : '') + '</small></div></div>' +
            '<div class="ob-barras">' + (m.barras || []).map(function (b) {
              var tem = b.atual != null, pc = tem && b.alvo ? Math.min(100, b.atual / b.alvo * 100) : 0;
              return '<div class="ob-b"><div class="ob-b-l"><span>' + esc(b.rot) + '</span><b>' + (tem ? b.fmt(b.atual) : 'não disponível') + ' <small>/ ' + b.fmt(b.alvo) + '</small></b></div><div class="ob-bar"><i data-estilo="width:' + (tem ? Math.max(pc, 1) : 0) + '%"></i></div></div>';
            }).join('') + '</div><div class="ob-pct">' + (pctMeta(m) == null ? '<span class="caption">sem dado</span>' : pctTxt(pctMeta(m))) + '</div></div>';
        }).join('') + '</div>';
    });
    mount.innerHTML = html;
  }
  Abacaxi.registerPage({
    id: 'rotinas',
    rota: '/rotinas',
    titulo: 'Rotinas',
    data: ['rotinas', 'metas', 'agentes', 'empresa'],
    render: renderAgenda,
    atualizar: function (p, m) {
      if (m.querySelector('details[open]') && document.activeElement && m.contains(document.activeElement)) return;
      renderAgenda(p, m);
    }
  });
  Abacaxi.registerPage({
    id: 'objetivos',
    rota: '/objetivos',
    titulo: 'Metas e marcos',
    data: ['rotinas', 'metas', 'agentes', 'canais', 'metricas'],
    render: renderObjetivos
  });
})();

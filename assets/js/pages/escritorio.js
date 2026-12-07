/* escritorio.js — #/escritorio · O coração da empresa Abacaxy (a primeira tela do app): o Presidente toca tudo daqui.
   Aba Escritório: o prédio em pixel art visto de cima (Habblaud, MIT), com uma sala por área e por canal, copa,
   lounge, elevador — alimentado pelos dados REAIS do painel (os agentes do Abacaxy e as execuções deles).
     • Trabalhando = execução real aberta (registrada pelo agente via MCP, até 6 h) → sentado na mesa digitando.
     • Quem não está trabalhando circula pelo prédio (copa, ping-pong, lounge). Ninguém fica parado.
     • Quando uma execução nova termina, sai confete na sala de quem terminou.
     • Toque numa pessoa: perfil, execuções reais, conversa, tarefa, mover. Arraste até outra sala: muda o cargo.
     • Toque numa sala para entrar nela. Mural de metas com progresso REAL (assets/js/metas.js).
   Aba Organograma: a árvore da empresa, com instruções prontas para criar cada agente no Muse. */
(function () {
  'use strict';
  var A = window.Abacaxi;
  if (!A) return;
  var esc = A.utils.escapeHtml;
  /* ---------------------------------------------------------------- organograma (aba) */
  var aba = 'escritorio'; /* o app sempre abre no prédio; o Organograma é a segunda aba */
  function abas() {
    return '<div class="org-abas" role="tablist">' +
      '<button type="button" role="tab" data-aba="escritorio" aria-selected="' + (aba === 'escritorio') + '">🏢 Escritório</button>' +
      '<button type="button" role="tab" data-aba="organograma" aria-selected="' + (aba === 'organograma') + '">🧭 Organograma</button></div>';
  }
  function ligarAbas(params, mount) {
    mount.querySelectorAll('[data-aba]').forEach(function (b) {
      b.onclick = function () { aba = b.getAttribute('data-aba'); render(params, mount); };
    });
  }
  function ocupacao(cg, agentesPorId) {
    if (cg.plataforma === 'humano') return { k: 'humano', t: 'Você' };
    var reais = agentesReais(cg, agentesPorId); /* agentes do painel ligados ao cargo */
    if (reais.length) return { k: 'ocupado', t: 'Ocupado', ags: reais };
    if (cg.fase === 'fase2') return { k: 'fase2', t: 'Fase 2' };
    if (cg.plataforma === 'Claude Code') return { k: 'ocupado', t: 'Claude Code' };
    return { k: 'vaga', t: cg.fase === 'leve' ? 'Vaga (leve)' : 'Vaga aberta' };
  }
  function instrucaoMuse(cg, emp, porId) {
    var chefe = porId[cg.chefe], equipe = emp.cargos.filter(function (x) { return x.chefe === cg.id; });
    var l = [];
    l.push('Você é o ' + cg.titulo + ' da empresa Abacaxy (canais dark no YouTube, Instagram, afiliados Shopee e o app Abacaxy).');
    l.push('Área: ' + (emp.areas[cg.area] || cg.area) + '.' + (chefe ? ' Você responde a: ' + chefe.titulo + '.' : ''));
    if (equipe.length) l.push('Sua equipe: ' + equipe.map(function (x) { return x.titulo; }).join(', ') + '.');
    l.push('');
    l.push('SUA FUNÇÃO: ' + cg.funcao);
    l.push('O QUE VOCÊ ENTREGA: ' + cg.entrega);
    l.push('');
    l.push('REGRAS:');
    (cg.regras || []).concat(emp.regras_gerais || []).forEach(function (r) { l.push('- ' + r); });
    l.push('');
    l.push('PRIMEIRO PASSO (uma vez só): chame abacaxy_take_role com cargo_id "' + cg.id + '" e um agente_id fixo seu (ex.: "' + cg.id + '-muse"). Isso coloca você na sua mesa no Escritório do Abacaxy.');
    l.push('SEMPRE: ao começar uma tarefa, abacaxy_report_agent_run com resultado "em_execucao"; ao terminar, o mesmo id com "concluido", "parcial", "falhou" ou "bloqueado" e um resumo. É isso que mostra você trabalhando de verdade.');
    l.push('A CADA EXECUÇÃO: chame abacaxy_inbox com o seu agente_id. Lá estão as tarefas que o Presidente deu para você e as mensagens dele. Atualize cada tarefa com abacaxy_update_task e responda as mensagens com abacaxy_reply_president.');
    l.push('FERRAMENTAS: conector MCP do Abacaxy. Use abacaxy_org_chart (seu cargo, chefe e equipe) e abacaxy_overview (situação geral).');
    return l.join('\n');
  }

  function ligarDialogoCargo(mount, emp, agentesPorId, extra) {
    var porId = {}; emp.cargos.forEach(function (c) { porId[c.id] = c; });
    var occ = {}; emp.cargos.forEach(function (c) { occ[c.id] = ocupacao(c, agentesPorId); });
    var dlg = mount.querySelector('#org-dlg');
    if (mount._orgH) mount.removeEventListener('click', mount._orgH);
    mount._orgH = function (ev) {
      var b = ev.target.closest('[data-cargo]'); if (!b || !document.body.contains(dlg)) return;
      var c = porId[b.getAttribute('data-cargo')], o = occ[c.id], chefe = porId[c.chefe];
      var equipe = emp.cargos.filter(function (x) { return x.chefe === c.id; });
      var instr = c.plataforma === 'Muse' ? instrucaoMuse(c, emp, porId) : '';
      dlg.innerHTML = '<div class="dlg-head"><div><span class="kc-canal">' + esc(emp.areas[c.area] || c.area) + ' · ' + esc(o.t) + '</span><h3>' + c.emoji + ' ' + esc(c.titulo) + '</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
        '<dl class="dl"><dt>Função</dt><dd>' + esc(c.funcao) + '</dd><dt>Entrega</dt><dd>' + esc(c.entrega) + '</dd>' +
        (chefe ? '<dt>Responde a</dt><dd>' + chefe.emoji + ' ' + esc(chefe.titulo) + '</dd>' : '') +
        (equipe.length ? '<dt>Equipe</dt><dd>' + equipe.map(function (x) { return x.emoji + ' ' + esc(x.titulo); }).join('<br>') + '</dd>' : '') +
        '<dt>Quem ocupa</dt><dd>' + (o.ags ? o.ags.map(function (a) { return esc(nomeDe(a)) + ' <span class="caption">(' + esc(a.id) + ')</span>'; }).join('<br>') : esc(c.plataforma === 'humano' ? 'Vinícius' : c.plataforma === 'Claude Code' ? 'Claude Code (desenvolvimento do app)' : 'ninguém ainda')) + '</dd>' +
        '<dt>Fase</dt><dd>' + esc(emp.fases[c.fase] || c.fase) + '</dd></dl>' +
        (instr ? '<h4 class="mt-3">Instruções para criar no Muse</h4><p class="caption">Copie e cole como instrução do agente no Muse. Ele lê o resto pelo conector do Abacaxy.</p><textarea class="input org-instr" rows="10" readonly>' + esc(instr) + '</textarea>' : '') +
        '<div class="dlg-acoes"><span></span><div>' + (instr ? '<button type="button" class="btn btn-primary btn-sm" data-copiar>Copiar instruções</button> ' : '') + '<a class="btn btn-secondary btn-sm" href="#/muse">Conectar agentes</a></div></div>';
      dlg.showModal();
      dlg.querySelector('[data-fechar]').onclick = function () { dlg.close(); };
      var cp = dlg.querySelector('[data-copiar]');
      if (cp) cp.onclick = function () {
        var ta = dlg.querySelector('.org-instr');
        (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(function () { cp.textContent = 'Copiado ✓'; })
          .catch(function () { ta.select(); try { document.execCommand('copy'); cp.textContent = 'Copiado ✓'; } catch (e) { cp.textContent = 'Selecione e copie'; } });
      };
    };
    mount.addEventListener('click', mount._orgH);
  }

  function renderOrganograma(params, mount) {
    var emp = A.data.empresa;
    if (!emp || !emp.cargos) {
      mount.innerHTML = '<div class="page-bar"><div><h1 class="page-title">Escritório</h1></div></div>' + abas() + '<div class="empty-state"><h3>Organograma não disponível</h3><p>Os dados da empresa ainda não foram carregados.</p></div>';
      ligarAbas(params, mount); return;
    }
    var agentesPorId = {}; ((A.data.agentes && A.data.agentes.agentes) || []).forEach(function (a) { agentesPorId[a.id] = a; });
    var porId = {}; emp.cargos.forEach(function (c) { porId[c.id] = c; });
    var occ = {}; emp.cargos.forEach(function (c) { occ[c.id] = ocupacao(c, agentesPorId); });
    var n = { ocupado: 0, vaga: 0, fase2: 0 };
    emp.cargos.forEach(function (c) { var k = occ[c.id].k; if (n[k] != null) n[k]++; });
    var semCargo = Object.keys(agentesPorId).filter(function (id) { return !emp.cargos.some(function (c) { return (c.agentes || []).indexOf(id) >= 0; }); });

    function pessoa(c, grande) {
      var o = occ[c.id];
      return '<button type="button" class="org-p' + (grande ? ' g' : '') + ' o-' + o.k + '" data-cargo="' + esc(c.id) + '">' +
        '<span class="org-em" aria-hidden="true">' + c.emoji + '</span><span class="org-tx"><b>' + esc(c.titulo) + '</b>' +
        '<small>' + esc(o.ags ? o.ags.map(function (a) { return nomeDe(a); }).join(', ') : o.t) + '</small></span><i class="org-dot" title="' + esc(o.t) + '"></i></button>';
    }
    function area(chefeId) {
      var g = porId[chefeId], eq = emp.cargos.filter(function (c) { return c.chefe === chefeId; });
      return '<div class="org-area"><div class="org-area-t">' + esc(emp.areas[g.area] || g.area) + '</div>' + pessoa(g, true) +
        (eq.length ? '<div class="org-eq">' + eq.map(function (c) { return pessoa(c); }).join('') + '</div>' : '') + '</div>';
    }
    var ceoFilhos = emp.cargos.filter(function (c) { return c.chefe === 'ceo' && c.id !== 'supervisor'; });
    var grupo = function (gid) {
      var lista = ceoFilhos.filter(function (c) { return c.grupo === gid; });
      return '<section class="org-grupo"><h2 class="org-grupo-t">' + esc(emp.grupos[gid]) + '</h2><div class="org-areas">' + lista.map(function (c) { return area(c.id); }).join('') + '</div></section>';
    };

    mount.innerHTML =
      '<div class="page-bar"><div><h1 class="page-title">Escritório</h1><p class="page-sub">A empresa Abacaxy: quem faz o quê e a quem responde. Os agentes rodam no Muse.</p></div></div>' + abas() +
      '<div class="org-kpis"><div><b class="num">' + emp.cargos.length + '</b><span>cargos</span></div><div class="k-ok"><b class="num">' + n.ocupado + '</b><span>ocupados</span></div><div class="k-vaga"><b class="num">' + n.vaga + '</b><span>vagas abertas</span></div><div><b class="num">' + n.fase2 + '</b><span>fase 2</span></div></div>' +
      '<div class="org-topo">' + pessoa(porId.presidente, true) + '<span class="org-seta" aria-hidden="true"></span>' + pessoa(porId.ceo, true) + '<span class="org-seta" aria-hidden="true"></span>' + pessoa(porId.supervisor, true) + '</div>' +
      '<p class="caption org-fluxo"><b>Como um vídeo anda:</b> Pauteiro → Roteirista → Copywriter → Diretor de Arte → Locutor → Editor (sobe Não listado) → Supervisor (nota e recomendação) → <b>você aprova</b> → Publicador → Social Media.</p>' +
      grupo('canais') + grupo('saas') + grupo('base') +
      (semCargo.length ? '<section class="org-grupo"><h2 class="org-grupo-t">Agentes sem cargo no organograma</h2><p class="caption">' + semCargo.map(function (id) { return esc(agentesPorId[id].nome); }).join(', ') + '</p></section>' : '') +
      '<div class="px-legend"><span><i style="background:#4ade80"></i>Ocupado: há um agente do painel neste cargo</span><span><i style="background:#fbbf24"></i>Vaga aberta: crie o agente no Muse</span><span><i style="background:#6b7280"></i>Fase 2: liga quando o Abacaxy for vender</span></div>' +
      '<p class="source-line">Fonte: ' + esc(emp.fonte || '') + '</p><dialog class="dlg" id="org-dlg"></dialog>';
    ligarAbas(params, mount);

    ligarDialogoCargo(mount, emp, agentesPorId, {});
  }

  /* ================================================================ O ESCRITÓRIO (prédio pixel, visto de cima)
     O desenho é o Habblaud (MIT, © 2026 Márcio Junior — /habblaud/LICENSE.txt), embutido aqui. Esta página
     é a dona dos dados: monta o modelo (salas, mesas, pessoas, status reais) e manda para o prédio; o prédio
     devolve cliques (perfil, sala) e arrastos (mudar de sala). */
  var SALAS = [
    { id: 'direcao', t: 'Direção', areas: ['topo'], cor: '#6d5ba8' },
    { id: 'youtube', t: 'YouTube', areas: ['youtube'], cor: '#c4302b' },
    { id: 'canal-dobra', canal: 'dobra', cor: '#111111' },
    { id: 'canal-prima-rica', canal: 'prima-rica', cor: '#de4f95' },
    { id: 'canal-infantil-cristao', canal: 'infantil-cristao', cor: '#1B2A52' },
    { id: 'canal-professor-historia', canal: 'professor-historia', cor: '#2f4f3a' },
    { id: 'instagram', t: 'Instagram', areas: ['instagram'], cor: '#b5307a' },
    { id: 'afiliados', t: 'Afiliados', areas: ['afiliados'], cor: '#e8492a' },
    { id: 'marketing', t: 'Marketing', areas: ['marketing'], cor: '#cf8f12' },
    { id: 'vendas', t: 'Vendas', areas: ['vendas'], cor: '#2b9256' },
    { id: 'atendimento', t: 'Atendimento', areas: ['atendimento'], cor: '#2783b8' },
    { id: 'tecnologia', t: 'Tecnologia', areas: ['tecnologia'], cor: '#3d4b7a' },
    { id: 'dados', t: 'Dados', areas: ['dados'], cor: '#14757e' },
    { id: 'financeiro', t: 'Financeiro', areas: ['financeiro'], cor: '#4a8530' },
    { id: 'juridico', t: 'Jurídico', areas: ['juridico'], cor: '#76664b' },
    { id: 'rh', t: 'RH de IA', areas: ['rh'], cor: '#8a55ad' }
  ];
  var HB_VERSAO = '20261207e'; /* troque a cada build do prédio (cache do iframe) */
  var SALA_DEF = {}; SALAS.forEach(function (s) { SALA_DEF[s.id] = s; });
  var MUNDO = { params: null, mount: null, ctx: null, pronto: false };
  var RETRATOS = {}; /* id do agente → retrato (o mesmo boneco do prédio), enviado pelo prédio */
  var SEM_CARGO = { id: 'sem-cargo', area: 'topo', titulo: 'Sem cargo no organograma', emoji: '❔', funcao: 'Ainda sem cargo no organograma.', entrega: '—', plataforma: 'Muse' };

  function estado(ag) {
    var ex = (ag.execucoes || []).slice().sort(function (a, b) { return (a.inicio || '') < (b.inicio || '') ? 1 : -1; })[0];
    if (!ex) return { k: 'sem', t: 'Sem execução registrada ainda', ex: null };
    if (ex.resultado === 'em_execucao') {
      var horas = (Date.now() - new Date(ex.inicio).getTime()) / 36e5;
      if (horas > 6) return { k: 'sem', t: 'Sem fim registrado há ' + Math.round(horas) + ' h', ex: ex };
      return { k: 'trabalhando', t: 'Trabalhando', ex: ex };
    }
    if ((ex.resultado === 'bloqueado' || ex.resultado === 'falhou') && !ex.resolvido) return { k: 'pendencia', t: ex.resultado === 'falhou' ? 'Falhou' : 'Bloqueado', ex: ex };
    return { k: 'espera', t: 'Sem tarefa aberta agora', ex: ex };
  }
  /* agentes do painel ligados ao cargo (não arquivados) */
  function agentesReais(cg, agentesPorId) {
    return (cg.agentes || []).map(function (id) { return agentesPorId[id]; }).filter(function (a) { return a && !a.arquivado; });
  }
  function nomeDe(ag) { return ag.nome_pessoa || ag.nome || ag.id; }
  function salaDoCargo(cg) {
    var m = /^(roteirista|social)-(.+)$/.exec(cg.id);
    if (m && SALA_DEF['canal-' + m[2]]) return 'canal-' + m[2];
    for (var i = 0; i < SALAS.length; i++) if ((SALAS[i].areas || []).indexOf(cg.area) >= 0) return SALAS[i].id;
    return 'direcao';
  }
  function quando(iso) {
    if (!iso) return '—';
    var d = new Date(iso); if (isNaN(d)) return String(iso);
    return d.toLocaleString('pt-BR', { timeZone: 'America/Bahia', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  }
  var ROT_RES = { em_execucao: 'em execução', concluido: 'concluído', parcial: 'parcial', falhou: 'falhou', bloqueado: 'bloqueado' };
  var ROT_TAREFA = { aberta: 'na fila', em_execucao: 'em execução', concluida: 'concluída', bloqueada: 'bloqueada', cancelada: 'cancelada' };

  /* ---------------------------------------------------------------- modelo: salas, mesas e pessoas (dados reais) */
  function montar(emp, agentesPorId, canais) {
    var ordem = {}; emp.cargos.forEach(function (c, i) { ordem[c.id] = i; });
    var salas = SALAS.map(function (s) {
      var canal = s.canal ? canais.filter(function (c) { return c.id === s.canal; })[0] : null;
      return { s: s, id: s.id, titulo: s.canal ? (canal ? canal.nome.replace(/\s*\(Kids\)$/, '') : s.canal) : s.t, canal: canal, mesas: [] };
    });
    var porSala = {}; salas.forEach(function (x) { porSala[x.id] = x; });
    var todos = [], vistos = {};
    function pessoa(ag, cg, x, ms) {
      var p = { id: ag.id, ag: ag, cg: cg, mesa: ms, sala: x, st: estado(ag), nome: nomeDe(ag) };
      ms.p = p; vistos[ag.id] = 1; todos.push(p); return p;
    }
    emp.cargos.forEach(function (cg) {
      var x = porSala[salaDoCargo(cg)];
      var lider = emp.cargos.some(function (o) { return o.chefe === cg.id && salaDoCargo(o) === x.id; });
      if (cg.plataforma === 'humano') {
        var mp = { cg: cg, tipo: 'presidente', lider: true, sala: x }; x.mesas.push(mp);
        mp.p = { id: 'presidente', presidente: true, cg: cg, mesa: mp, sala: x, st: { k: 'chefe', t: 'Presidente' }, nome: 'Vinícius' }; todos.push(mp.p);
        return;
      }
      var reais = agentesReais(cg, agentesPorId);
      if (reais.length) reais.forEach(function (ag) { var ms = { cg: cg, tipo: 'agente', lider: lider, sala: x }; x.mesas.push(ms); pessoa(ag, cg, x, ms); });
      else x.mesas.push({ cg: cg, tipo: cg.plataforma === 'Claude Code' ? 'demanda' : cg.fase === 'fase2' ? 'fase2' : 'vaga', lider: lider, sala: x });
    });
    /* agentes do painel que não estão em nenhum cargo: entram pela Direção (ou pela área do cargo_id) */
    var porCg = {}; emp.cargos.forEach(function (c) { porCg[c.id] = c; });
    Object.keys(agentesPorId).forEach(function (id) {
      var ag = agentesPorId[id]; if (ag.arquivado || vistos[id]) return;
      var cg = (ag.cargo_id && porCg[ag.cargo_id]) || SEM_CARGO, x = porSala[salaDoCargo(cg)];
      var ms = { cg: cg, tipo: 'agente', lider: false, sala: x }; x.mesas.push(ms); pessoa(ag, cg, x, ms);
    });
    salas.forEach(function (x) { x.mesas.sort(function (a, b) { return ((b.lider ? 1 : 0) - (a.lider ? 1 : 0)) || ((ordem[a.cg.id] || 999) - (ordem[b.cg.id] || 999)); }); });
    todos.forEach(function (p, i) { p.i = i; });
    var porCargo = {}, porId = {};
    todos.forEach(function (p) { (porCargo[p.cg.id] = porCargo[p.cg.id] || []).push(p); porId[p.id] = p; });
    return { salas: salas.filter(function (x) { return x.mesas.length; }), porSala: porSala, todos: todos, porCargo: porCargo, porId: porId };
  }

  /* o que vai para o prédio: só o necessário, tudo real */
  function dadosDoPredio(m) {
    var tarefas = A.tarefas || [];
    return {
      salas: m.salas.map(function (x) { return { id: x.id, nome: x.titulo }; }),
      agentes: m.todos.map(function (p) {
        var k = p.st.k;
        return {
          id: p.id, nome: p.nome, cargo: p.cg.titulo, titulo: p.ag ? p.ag.nome : 'Presidente (Dono)', sala: p.sala.id,
          status: k === 'trabalhando' ? 'working' : k === 'pendencia' ? 'waiting' : 'idle',
          espera: k === 'pendencia' ? p.st.t + ': precisa do Presidente' : undefined,
          execucoes: p.ag ? (p.ag.execucoes || []).map(function (e) { return { id: e.id, inicio: e.inicio, fim: e.fim, resultado: e.resultado, tarefa: e.tarefa, resumo: e.resumo, erro: e.erro }; }) : [],
          tarefas: tarefas.filter(function (t) { return p.ag && t.agente_id === p.ag.id && t.status !== 'cancelada'; }).map(function (t) { return { id: t.id, titulo: t.titulo, status: t.status }; })
        };
      })
    };
  }
  function predio(ctx) { var f = ctx && ctx.mount.querySelector('.esc-hb iframe'); return f && f.contentWindow ? f.contentWindow : null; }
  function paraPredio(ctx, msg) { var w = predio(ctx); if (w) w.postMessage(msg, location.origin); }
  function enviarDados(ctx) { if (MUNDO.pronto) paraPredio(ctx, { tipo: 'abx-dados', dados: dadosDoPredio(ctx.m) }); }

  /* mensagens do prédio (mesma origem): pronto, clique em pessoa/sala, arrasto, retratos */
  window.addEventListener('message', function (ev) {
    var ctx = MUNDO.ctx;
    if (ev.origin !== location.origin || !ctx || ev.source !== predio(ctx)) return;
    var d = ev.data || {};
    if (d.tipo === 'abx-pronto') { MUNDO.pronto = true; enviarDados(ctx); var ld = ctx.mount.querySelector('.esc-hb-load'); if (ld) ld.hidden = true; }
    else if (d.tipo === 'abx-agente') { var p = ctx.m.porId[d.id]; if (p) abrirPerfil(ctx, p, 'perfil'); }
    else if (d.tipo === 'abx-sala') { abrirSala(ctx, ctx.m.porSala[d.id]); }
    else if (d.tipo === 'abx-mover') {
      var q = ctx.m.porId[d.agente], s = d.sala ? ctx.m.porSala[d.sala] : null;
      if (!q || q.presidente) return;
      if (!s) { avisar('Solte a pessoa dentro de uma sala para mudar o cargo dela.'); return; }
      if (s !== q.sala) confirmarMover(ctx, q, s);
    } else if (d.tipo === 'abx-retratos' && d.mapa) {
      Object.keys(d.mapa).forEach(function (k) { RETRATOS[k] = d.mapa[k]; });
      document.querySelectorAll('[data-av]').forEach(function (el) { var u = RETRATOS[el.getAttribute('data-av')]; if (u && !el.querySelector('img')) el.innerHTML = '<img src="' + u + '" alt="">'; });
    }
  });
  function avisar(t) { if (A.toast) A.toast(t); else alert(t); }

  /* ---------------------------------------------------------------- partes da página */
  function corStatus(k) { return { trabalhando: '#4ade80', pendencia: '#f87171', espera: '#93c5fd', sem: '#9ca3af', chefe: '#fbbf24' }[k] || '#9ca3af'; }
  function tarefasDe(p) {
    return (A.tarefas || []).filter(function (t) { return p.ag ? (t.agente_id === p.ag.id || (!t.agente_id && t.cargo_id === p.cg.id)) : t.cargo_id === p.cg.id; });
  }
  function abertas(lst) { return lst.filter(function (t) { return t.status === 'aberta' || t.status === 'em_execucao' || t.status === 'bloqueada'; }); }
  function htmlMural() {
    return '<section class="mural" aria-label="Mural de metas"><div class="mural-guirlanda" aria-hidden="true"></div>' +
      '<div class="mural-topo"><h2 class="mural-t">📌 Mural de metas</h2><span class="caption">Números reais do painel. Sem dado = não disponível.</span></div>' +
      (A.metas ? A.metas.html() : '<p class="caption">Metas não disponíveis.</p>') + '</section>';
  }
  function htmlTopo(ctx) {
    var m = ctx.m, ag = m.todos.filter(function (p) { return !p.presidente; });
    var cont = function (k) { return ag.filter(function (p) { return p.st.k === k; }).length; };
    var vagas = []; m.salas.forEach(function (x) { x.mesas.forEach(function (ms) { if (ms.tipo === 'vaga') vagas.push(ms); }); });
    var nTarefas = abertas(A.tarefas || []).length;
    return '<div class="org-kpis esc-kpis"><div class="k-ok"><b class="num">' + cont('trabalhando') + '</b><span>trabalhando agora</span></div>' +
      '<div><b class="num">' + ag.length + '</b><span>agentes no prédio' + (cont('sem') ? ' · ' + cont('sem') + ' sem execução aberta' : '') + '</span></div>' +
      '<div' + (cont('pendencia') ? ' class="k-alerta"' : '') + '><b class="num">' + cont('pendencia') + '</b><span>bloqueados ou com falha</span></div>' +
      '<div class="k-vaga"><b class="num">' + vagas.length + '</b><span>mesas vagas</span></div>' +
      '<div><b class="num">' + nTarefas + ' · ' + ctx.emRevisao + '</b><span>tarefas abertas · vídeos p/ você</span></div></div>' +
      (vagas.length ? '<div class="esc-vagas"><span class="caption">Quem tem que entrar:</span>' + vagas.map(function (ms) { return '<button type="button" class="chip-vaga" data-sala="' + ms.sala.id + '">' + ms.cg.emoji + ' ' + esc(ms.cg.titulo) + '</button>'; }).join('') + '</div>' : '');
  }
  function htmlLinha() {
    var atv = (A.atividades || []).slice(0, 6);
    return '<div class="px-win px-chat org-tl"><div class="px-win-bar"><span>Linha do tempo</span><span aria-hidden="true">▭ ✕</span></div><div class="px-chat-body">' +
      (atv.length ? atv.map(function (a) { return '<p><b>' + esc(a.ator || 'sistema') + ':</b> ' + esc(String(a.mensagem || '').slice(0, 140)) + '</p>'; }).join('') : '<p class="px-dim">Sem atividades registradas ainda.</p>') +
      '</div><a class="px-chat-input" href="#/chat"><span>Falar com o Caxy…</span><span aria-hidden="true">➤</span></a></div>';
  }
  function novoCtx(params, mount) {
    var emp = A.data.empresa;
    var agentesPorId = {}; ((A.data.agentes && A.data.agentes.agentes) || []).forEach(function (a) { agentesPorId[a.id] = a; });
    var canais = (A.data.canais && A.data.canais.canais) || [];
    var eps = (A.data.episodios && A.data.episodios.episodios) || [];
    return { m: montar(emp, agentesPorId, canais), emp: emp, agentesPorId: agentesPorId, mount: mount, params: params, emRevisao: eps.filter(function (e) { return e.etapa === 8; }).length };
  }
  function ligarPartes(ctx) {
    ctx.mount.querySelectorAll('.esc-topo [data-sala]').forEach(function (b) { b.onclick = function () { abrirSala(ctx, ctx.m.porSala[b.getAttribute('data-sala')]); }; });
  }

  function renderPredio(params, mount) {
    var emp = A.data.empresa;
    if (!emp || !emp.cargos) { aba = 'organograma'; return renderOrganograma(params, mount); }
    var ctx = novoCtx(params, mount);
    MUNDO.params = params; MUNDO.mount = mount; MUNDO.ctx = ctx; MUNDO.pronto = false;
    mount.innerHTML =
      '<div class="page-bar"><div><h1 class="page-title">Escritório</h1><p class="page-sub">Daqui você toca a empresa. Só aparece trabalhando quem registrou execução real pelo Muse.</p></div></div>' + abas() +
      '<div class="esc-hb"><iframe src="/habblaud/index.html?v=' + HB_VERSAO + '" title="Escritório da Abacaxy visto de cima: salas, pessoas e o que cada uma está fazendo" allow="vibrate"></iframe>' +
      '<div class="esc-hb-load">Abrindo o escritório…</div>' +
      '<div class="esc-hb-ctl" role="group" aria-label="Câmera"><button type="button" data-cam="menos" aria-label="Afastar">−</button><button type="button" data-cam="mais" aria-label="Aproximar">+</button><button type="button" data-cam="inicio" aria-label="Voltar à vista inicial">⌂</button><button type="button" data-cam="visao" aria-label="Ver o prédio inteiro">⤢</button></div></div>' +
      '<p class="caption esc-dica">Toque numa pessoa para abrir o perfil (conversar, dar tarefa, mover). Arraste uma pessoa até outra sala para mudar o cargo dela (no celular: segure e arraste). Toque numa sala para entrar. <span class="esc-cred">Prédio: <a href="/habblaud/LICENSE.txt" target="_blank" rel="noopener">Habblaud</a> (MIT).</span></p>' +
      '<div class="esc-topo">' + htmlTopo(ctx) + '</div>' +
      '<div class="px-legend"><span><i style="background:#4ade80"></i>Trabalhando: execução real aberta (até 6 h)</span><span><i style="background:#93c5fd"></i>Sem execução aberta: circulando pelo prédio</span><span><i style="background:#f87171"></i>Bloqueado ou falhou: precisa de você</span><span><i style="background:#fbbf24"></i>Mesa vaga</span></div>' +
      '<div class="esc-mural">' + htmlMural() + '</div>' +
      '<div class="esc-linha">' + htmlLinha() + '</div>' +
      '<dialog class="dlg esc-dlg" id="esc-dlg"></dialog><dialog class="dlg" id="org-dlg"></dialog>';
    ligarAbas(params, mount);
    ligarPartes(ctx);
    mount.querySelectorAll('[data-cam]').forEach(function (b) {
      b.onclick = function () { var c = b.getAttribute('data-cam'); paraPredio(ctx, c === 'visao' ? { tipo: 'abx-visao' } : c === 'inicio' ? { tipo: 'abx-inicio' } : { tipo: 'abx-zoom', f: c === 'mais' ? 1.25 : 0.8 }); };
    });
  }
  /* tempo real: atualiza números, mural e o prédio SEM recarregar o prédio */
  function atualizar(params, mount) {
    if (aba !== 'escritorio' || !mount.querySelector('.esc-hb iframe') || !A.data.empresa) return render(params, mount);
    var ctx = novoCtx(params, mount);
    MUNDO.ctx = ctx; MUNDO.params = params;
    mount.querySelector('.esc-topo').innerHTML = htmlTopo(ctx);
    mount.querySelector('.esc-mural').innerHTML = htmlMural();
    mount.querySelector('.esc-linha').innerHTML = htmlLinha();
    ligarPartes(ctx);
    enviarDados(ctx);
  }

  /* ---------------------------------------------------------------- janelas: perfil, mover, sala */
  function dlg(ctx) { return ctx.mount.querySelector('#esc-dlg'); }
  function abrirDlg(d, html, cls) {
    d.className = 'dlg esc-dlg' + (cls ? ' ' + cls : ''); d.innerHTML = html;
    if (!d.open) d.showModal();
    d.querySelectorAll('[data-fechar]').forEach(function (b) { b.onclick = function () { d.close(); }; });
  }
  function avatarHTML(p) {
    var u = RETRATOS[p.id];
    return '<span class="pf-av" data-av="' + esc(p.id) + '" aria-hidden="true">' + (u ? '<img src="' + u + '" alt="">' : '<b>' + esc((p.nome || '?').charAt(0)) + '</b>') + '</span>';
  }
  function agoraFazendo(p) {
    if (p.presidente) return 'Na Direção';
    if (p.st.k === 'trabalhando') return 'Trabalhando: ' + ((p.st.ex && p.st.ex.tarefa) || 'execução aberta');
    if (p.st.k === 'pendencia') return p.st.t + ': ' + ((p.st.ex && p.st.ex.tarefa) || '');
    return 'Circulando pelo prédio (sem execução aberta)';
  }

  function abrirPerfil(ctx, p, guia) {
    var d = dlg(ctx), emp = ctx.emp, porId = {}; emp.cargos.forEach(function (c) { porId[c.id] = c; });
    paraPredio(ctx, { tipo: 'abx-foco-agente', id: p.id });
    if (p.presidente) {
      var dadas = (A.tarefas || []).length;
      abrirDlg(d, '<div class="dlg-head"><div class="pf-top">' + avatarHTML(p) + '<div><span class="kc-canal">Direção</span><h3>Vinícius</h3><p class="caption">Presidente (Dono). Você aprova o que o Supervisor recomenda.</p></div></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
        '<dl class="dl"><dt>Esperando você</dt><dd>' + ctx.emRevisao + ' vídeo(s) em Revisão humana · <a href="#/producao">abrir Produção</a></dd><dt>Tarefas que você deu</dt><dd>' + dadas + ' no total · ' + abertas(A.tarefas || []).length + ' abertas</dd></dl>' +
        '<p class="caption">Nada é publicado sem a sua aprovação.</p>', 'pf');
      return;
    }
    var cg = p.cg, chefeC = porId[cg.chefe], chefeP = chefeC ? (ctx.m.porCargo[chefeC.id] || [])[0] : null;
    var ts = tarefasDe(p), ab = abertas(ts), exs = (p.ag.execucoes || []).slice().sort(function (a, b) { return (a.inicio || '') < (b.inicio || '') ? 1 : -1; });
    var guias = [['perfil', 'Perfil'], ['conversa', 'Conversar'], ['tarefa', 'Dar tarefa'], ['mover', 'Mover']];
    var areaN = emp.areas[cg.area] || cg.area;
    abrirDlg(d, '<div class="dlg-head"><div class="pf-top">' + avatarHTML(p) + '<div><span class="kc-canal">' + esc(p.sala.titulo === areaN ? p.sala.titulo : p.sala.titulo + ' · ' + areaN) + '</span><h3>' + esc(p.nome) + '</h3>' +
      '<p class="caption">' + cg.emoji + ' ' + esc(cg.titulo) + (chefeC ? ' · responde a ' + esc(chefeP ? chefeP.nome + ' (' + chefeC.titulo + ')' : chefeC.titulo) : '') + '</p>' +
      '<p class="pf-st"><i style="background:' + corStatus(p.st.k) + '"></i>' + esc(p.st.t) + (p.st.ex ? ' · última execução ' + quando(p.st.ex.inicio) : '') + '</p></div></div>' +
      '<button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
      '<div class="pf-guias" role="tablist">' + guias.map(function (g) { return '<button type="button" role="tab" data-guia="' + g[0] + '" aria-selected="' + (g[0] === guia) + '">' + g[1] + (g[0] === 'tarefa' && ab.length ? ' <span class="pf-n">' + ab.length + '</span>' : '') + '</button>'; }).join('') + '</div>' +
      '<div class="pf-corpo"></div>', 'pf');
    var corpo = d.querySelector('.pf-corpo');
    function ir(g) {
      d.querySelectorAll('[data-guia]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-guia') === g)); });
      if (g === 'perfil') {
        corpo.innerHTML = '<dl class="dl"><dt>Agora</dt><dd>' + esc(agoraFazendo(p)) + '</dd><dt>Cargo</dt><dd>' + cg.emoji + ' ' + esc(cg.titulo) + ' · ' + esc(areaN) + '</dd><dt>Chefe</dt><dd>' + (chefeC ? esc(chefeP ? chefeP.nome + ' — ' + chefeC.titulo : chefeC.titulo + ' (vago)') : '—') + '</dd><dt>Função</dt><dd>' + esc(cg.funcao) + '</dd><dt>Entrega</dt><dd>' + esc(cg.entrega) + '</dd><dt>Agente</dt><dd>' + esc(p.ag.nome || p.ag.id) + ' · ' + esc(p.ag.plataforma || 'Muse') + '</dd></dl>' +
          '<h4 class="mt-3">Tarefas (' + ab.length + ' abertas)</h4>' + listaTarefas(ts.slice(0, 8)) +
          '<h4 class="mt-3">Execuções reais (' + exs.length + ')</h4>' +
          (exs.length ? '<ul class="pf-ex">' + exs.slice(0, 8).map(function (e) { return '<li><span class="pf-r r-' + esc(e.resultado) + '">' + esc(ROT_RES[e.resultado] || e.resultado) + '</span><b>' + esc(e.tarefa || '') + '</b><small>' + quando(e.inicio) + (e.fim ? ' → ' + quando(e.fim) : '') + '</small>' + (e.resumo ? '<p>' + esc(String(e.resumo).slice(0, 260)) + '</p>' : '') + (e.erro ? '<p class="pf-erro">' + esc(String(e.erro).slice(0, 200)) + '</p>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="caption">Nenhuma execução registrada ainda.</p>');
        ligarCancelar(corpo);
      } else if (g === 'conversa') {
        corpo.innerHTML = '<div class="cv-fio" aria-live="polite"><p class="caption">Carregando conversa…</p></div>' +
          '<form class="cv-form"><textarea class="input" rows="2" maxlength="4000" placeholder="Escreva para ' + esc(p.nome) + '…" required></textarea><button class="btn btn-primary btn-sm" type="submit">Enviar</button></form>' +
          '<p class="caption">A mensagem vai para a caixa de entrada de ' + esc(p.nome) + '. O agente lê e responde quando rodar no Muse (abacaxy_inbox → abacaxy_reply_president). A resposta aparece aqui.</p>';
        var fio = corpo.querySelector('.cv-fio');
        function mostrar(msgs) {
          fio.innerHTML = msgs.length ? msgs.map(function (x) { return '<div class="cv-m ' + (x.de === 'presidente' ? 'eu' : 'ele') + '"><p>' + esc(x.texto) + '</p><small>' + (x.de === 'presidente' ? 'Você' : esc(p.nome)) + ' · ' + quando(x.quando) + '</small></div>'; }).join('') : '<p class="caption">Nenhuma mensagem ainda. Comece a conversa.</p>';
          fio.scrollTop = fio.scrollHeight;
        }
        A.api('/api/acao', { acao: 'agente_conversa', agente_id: p.ag.id }).then(function (r) { mostrar(r.mensagens || []); }).catch(function (e) { fio.innerHTML = '<p class="caption">Não consegui abrir a conversa (' + esc(e.message) + ').</p>'; });
        corpo.querySelector('.cv-form').onsubmit = function (ev) {
          ev.preventDefault(); var ta = this.querySelector('textarea'), bt = this.querySelector('button'), txt = ta.value.trim(); if (!txt) return;
          bt.disabled = true;
          A.api('/api/acao', { acao: 'agente_msg', agente_id: p.ag.id, texto: txt })
            .then(function () { ta.value = ''; return A.api('/api/acao', { acao: 'agente_conversa', agente_id: p.ag.id }); })
            .then(function (r) { mostrar(r.mensagens || []); }).catch(function (e) { alert('Não enviei: ' + e.message); }).then(function () { bt.disabled = false; });
        };
      } else if (g === 'tarefa') {
        corpo.innerHTML = '<form class="tf-form"><label class="caption" for="tf-t">O que ' + esc(p.nome) + ' tem que fazer</label><input id="tf-t" class="input" maxlength="200" required placeholder="Ex.: Roteiro do episódio 5 do Dobra">' +
          '<label class="caption" for="tf-d">Detalhes (opcional)</label><textarea id="tf-d" class="input" rows="3" maxlength="4000"></textarea>' +
          '<button class="btn btn-primary btn-sm" type="submit">Mandar para a fila de ' + esc(p.nome) + '</button></form>' +
          '<p class="caption">A tarefa entra na caixa de entrada do agente (abacaxy_inbox). Quando ele começar, registra a execução pelo MCP e aparece trabalhando aqui.</p>' +
          '<h4 class="mt-3">Na fila</h4>' + listaTarefas(ab);
        ligarCancelar(corpo);
        corpo.querySelector('.tf-form').onsubmit = function (ev) {
          ev.preventDefault(); var f = this, bt = f.querySelector('button');
          var titulo = f.querySelector('#tf-t').value.trim(), desc = f.querySelector('#tf-d').value.trim(); if (!titulo) return;
          bt.disabled = true;
          var cargoId = cg.id === 'sem-cargo' ? null : cg.id;
          A.api('/api/acao', { acao: 'tarefa_criar', cargo_id: cargoId, agente_id: p.ag.id, titulo: titulo, descricao: desc })
            .then(function (r) { (A.tarefas = A.tarefas || []).unshift({ id: r.id, cargo_id: cargoId, agente_id: p.ag.id, titulo: titulo, descricao: desc, status: 'aberta', criado_em: new Date().toISOString() }); ts = tarefasDe(p); ab = abertas(ts); ir('tarefa'); enviarDados(ctx); })
            .catch(function (e) { alert('Não criei a tarefa: ' + e.message); bt.disabled = false; });
        };
      } else if (g === 'mover') {
        var grupos = ctx.m.salas.map(function (x) {
          return '<optgroup label="' + esc(x.titulo) + '">' + x.mesas.filter(function (ms) { return ms.tipo !== 'presidente' && ms.cg.id !== 'sem-cargo'; }).reduce(function (acc, ms) { if (acc.ids[ms.cg.id]) return acc; acc.ids[ms.cg.id] = 1; acc.h += '<option value="' + esc(ms.cg.id) + '"' + (ms.cg.id === cg.id ? ' selected' : '') + '>' + esc(ms.cg.titulo) + (ms.tipo === 'vaga' ? ' (vaga)' : '') + '</option>'; return acc; }, { ids: {}, h: '' }).h + '</optgroup>';
        }).join('');
        corpo.innerHTML = '<form class="mv-form"><label class="caption" for="mv-c">Cargo / sala</label><select id="mv-c" class="input">' + (cg.id === 'sem-cargo' ? '<option value="" selected>Escolha o cargo…</option>' : '') + grupos + '</select>' +
          '<label class="caption" for="mv-n">Nome da pessoa</label><input id="mv-n" class="input" maxlength="40" value="' + esc(p.nome) + '">' +
          '<button class="btn btn-primary btn-sm" type="submit">Salvar</button></form><p class="caption">Também dá para arrastar a pessoa no prédio até outra sala. As tarefas abertas dela vão junto.</p>';
        corpo.querySelector('.mv-form').onsubmit = function (ev) {
          ev.preventDefault(); var novo = this.querySelector('#mv-c').value, nome = this.querySelector('#mv-n').value.trim();
          salvarAgente(ctx, p, novo && novo !== cg.id ? novo : null, nome && nome !== p.nome ? nome : null);
        };
      }
    }
    d.querySelectorAll('[data-guia]').forEach(function (b) { b.onclick = function () { ir(b.getAttribute('data-guia')); }; });
    ir(guia || 'perfil');
  }
  function listaTarefas(ts) {
    if (!ts.length) return '<p class="caption">Nenhuma tarefa.</p>';
    return '<ul class="pf-tf">' + ts.map(function (t) {
      return '<li><span class="pf-r r-' + esc(t.status) + '">' + esc(ROT_TAREFA[t.status] || t.status) + '</span><b>' + esc(t.titulo) + '</b><small>' + quando(t.criado_em) + (t.atualizado_por && t.status !== 'aberta' ? ' · ' + esc(t.atualizado_por) : '') + '</small>' +
        (t.resumo ? '<p>' + esc(String(t.resumo).slice(0, 240)) + '</p>' : '') + (t.status === 'aberta' ? '<button type="button" class="btn btn-ghost btn-sm" data-cancelar="' + t.id + '">Cancelar</button>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  function ligarCancelar(raiz) {
    raiz.querySelectorAll('[data-cancelar]').forEach(function (b) {
      b.onclick = function () {
        var id = +b.getAttribute('data-cancelar'); b.disabled = true;
        A.api('/api/acao', { acao: 'tarefa_status', id: id, status: 'cancelada' }).then(function () {
          (A.tarefas || []).forEach(function (t) { if (t.id === id) t.status = 'cancelada'; }); b.closest('li').querySelector('.pf-r').textContent = 'cancelada'; b.remove();
        }).catch(function (e) { alert(e.message); b.disabled = false; });
      };
    });
  }
  function salvarAgente(ctx, p, cargo, nome) {
    if (!cargo && !nome) { dlg(ctx).close(); return; }
    A.api('/api/acao', { acao: 'agente_editar', agente_id: p.ag.id, cargo_id: cargo, nome_pessoa: nome }).then(function () {
      /* reflete na hora; o tempo real confirma com o banco em seguida */
      var ag = p.ag; if (nome) ag.nome_pessoa = nome;
      if (cargo) {
        ag.cargo_id = cargo;
        ctx.emp.cargos.forEach(function (c) { c.agentes = (c.agentes || []).filter(function (id) { return id !== ag.id; }); if (c.id === cargo) c.agentes.push(ag.id); });
      }
      dlg(ctx).close(); atualizar(MUNDO.params, MUNDO.mount);
    }).catch(function (e) { alert('Não salvei: ' + e.message); });
  }
  function confirmarMover(ctx, p, s) {
    var d = dlg(ctx), opcoes = {};
    s.mesas.forEach(function (ms) { if (ms.tipo !== 'presidente' && ms.cg.id !== 'sem-cargo') opcoes[ms.cg.id] = opcoes[ms.cg.id] || { cg: ms.cg, vaga: ms.tipo === 'vaga' || ms.tipo === 'fase2' || ms.tipo === 'demanda', rot: ms.tipo === 'demanda' ? 'sem agente (Claude Code)' : ms.tipo === 'fase2' ? 'vaga · fase 2' : 'vaga' }; });
    var lst = Object.keys(opcoes).map(function (k) { return opcoes[k]; });
    if (!lst.length) { avisar('Esta sala não tem cargo para receber ' + p.nome + '.'); return; }
    var pre = lst.filter(function (o) { return o.vaga; })[0] || lst[0];
    abrirDlg(d, '<div class="dlg-head"><div><span class="kc-canal">Mudar de sala</span><h3>' + esc(p.nome) + ' → ' + esc(s.titulo) + '</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
      '<p class="caption">Hoje: ' + esc(p.cg.titulo) + ' (' + esc(p.sala.titulo) + '). Escolha o novo cargo:</p><form class="mv-lista">' +
      lst.map(function (o) { return '<label class="mv-op"><input type="radio" name="cg" value="' + esc(o.cg.id) + '"' + (o === pre ? ' checked' : '') + '> <span>' + o.cg.emoji + ' ' + esc(o.cg.titulo) + '</span><small>' + (o.vaga ? o.rot : 'ocupado: ' + esc((ctx.m.porCargo[o.cg.id] || []).map(function (q) { return q.nome; }).join(', '))) + '</small></label>'; }).join('') +
      '<div class="dlg-acoes"><button type="button" class="btn btn-ghost btn-sm" data-fechar>Cancelar</button><button class="btn btn-primary btn-sm" type="submit">Mover</button></div></form>');
    d.querySelector('.mv-lista').onsubmit = function (ev) { ev.preventDefault(); var v = this.querySelector('input:checked'); if (v) salvarAgente(ctx, p, v.value, null); };
  }

  /* entrar na sala: a câmera do prédio vai até ela e abre quem está lá, com conversa e tarefa */
  function abrirSala(ctx, s) {
    if (!s) return;
    var d = dlg(ctx), m = ctx.m, porId = {}; ctx.emp.cargos.forEach(function (c) { porId[c.id] = c; });
    paraPredio(ctx, { tipo: 'abx-foco-sala', id: s.id });
    var nPessoas = s.mesas.filter(function (ms) { return ms.p && !ms.p.presidente; }).length, nTrab = s.mesas.filter(function (ms) { return ms.p && ms.p.st.k === 'trabalhando'; }).length;
    var linhas = '<ul class="sl-lista">' + s.mesas.map(function (ms) {
      if (ms.p) return pessoaLinha(ms.p);
      var rot = ms.tipo === 'vaga' ? 'Mesa vaga' : ms.tipo === 'fase2' ? 'Fase 2 · vaga' : 'Claude Code · sob demanda';
      return '<li class="sl-vaga"><span class="sl-dot" style="background:' + (ms.tipo === 'vaga' ? '#fbbf24' : '#9ca3af') + '"></span><div><b>' + ms.cg.emoji + ' ' + esc(ms.cg.titulo) + '</b><small>' + rot + ': nenhum agente neste cargo</small></div>' +
        '<div class="sl-acoes">' + (ms.cg.plataforma === 'Muse' ? '<button type="button" class="btn btn-secondary btn-sm" data-instr="' + esc(ms.cg.id) + '">Instruções p/ o Muse</button>' : '') + '<button type="button" class="btn btn-ghost btn-sm" data-tarefa-cargo="' + esc(ms.cg.id) + '">Dar tarefa</button></div></li>';
    }).join('') + '</ul>';
    abrirDlg(d, '<div class="sl-head" style="--sala:' + s.s.cor + '">' + (s.canal && s.canal.logo_url ? '<img src="' + esc(s.canal.logo_url) + '" alt="">' : '') + '<div><span>' + (s.canal ? 'Sala do canal' : 'Sala') + ' · ' + nPessoas + ' pessoa' + (nPessoas === 1 ? '' : 's') + ' · ' + nTrab + ' trabalhando</span><h3>' + esc(s.titulo) + '</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
      '<p class="caption">Você entrou na sala: o prédio mostra ela de perto. Converse com quem está aqui ou dê uma tarefa.</p>' + linhas + '<div class="sl-form"></div>', 'sl');
    d.querySelectorAll('[data-perfil]').forEach(function (b) { b.onclick = function () { abrirPerfil(ctx, m.todos[+b.getAttribute('data-perfil')], b.getAttribute('data-g') || 'perfil'); }; });
    d.querySelectorAll('[data-instr]').forEach(function (b) {
      b.onclick = function () {
        var cg = porId[b.getAttribute('data-instr')], txt = instrucaoMuse(cg, ctx.emp, porId), f = d.querySelector('.sl-form');
        f.innerHTML = '<h4 class="mt-3">' + cg.emoji + ' ' + esc(cg.titulo) + ': instruções para criar no Muse</h4><textarea class="input org-instr" rows="9" readonly>' + esc(txt) + '</textarea><button type="button" class="btn btn-primary btn-sm" data-copiar>Copiar instruções</button>';
        var cp = f.querySelector('[data-copiar]'), ta = f.querySelector('textarea');
        cp.onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(function () { cp.textContent = 'Copiado ✓'; }).catch(function () { ta.select(); try { document.execCommand('copy'); cp.textContent = 'Copiado ✓'; } catch (e) { cp.textContent = 'Selecione e copie'; } }); };
        f.scrollIntoView({ block: 'nearest' });
      };
    });
    d.querySelectorAll('[data-tarefa-cargo]').forEach(function (b) {
      b.onclick = function () {
        var cg = porId[b.getAttribute('data-tarefa-cargo')], f = d.querySelector('.sl-form');
        f.innerHTML = '<form class="tf-form"><h4 class="mt-3">Tarefa para o cargo ' + esc(cg.titulo) + '</h4><input class="input" maxlength="200" required placeholder="O que tem que ser feito"><textarea class="input" rows="2" maxlength="4000" placeholder="Detalhes (opcional)"></textarea><button class="btn btn-primary btn-sm" type="submit">Deixar na fila do cargo</button><p class="caption">Fica esperando: o primeiro agente que assumir este cargo recebe na caixa de entrada.</p></form>';
        f.querySelector('form').onsubmit = function (ev) {
          ev.preventDefault(); var fm = this, bt = fm.querySelector('button'), titulo = fm.querySelector('input').value.trim(), desc = fm.querySelector('textarea').value.trim(); bt.disabled = true;
          A.api('/api/acao', { acao: 'tarefa_criar', cargo_id: cg.id, titulo: titulo, descricao: desc }).then(function (r) {
            (A.tarefas = A.tarefas || []).unshift({ id: r.id, cargo_id: cg.id, agente_id: null, titulo: titulo, status: 'aberta', criado_em: new Date().toISOString() });
            f.innerHTML = '<p class="caption">✓ Tarefa na fila do cargo ' + esc(cg.titulo) + '.</p>';
          }).catch(function (e) { alert(e.message); bt.disabled = false; });
        };
      };
    });
  }
  function pessoaLinha(p) {
    var i = p.i, ab = abertas(tarefasDe(p)).length;
    return '<li>' + avatarHTML(p).replace('class="pf-av"', 'class="pf-av sl-av"') + '<div><b>' + esc(p.nome) + '</b><small><span class="sl-dot" style="background:' + corStatus(p.st.k) + '"></span>' + p.cg.emoji + ' ' + esc(p.cg.titulo) + ' · ' + esc(p.st.t) + (ab ? ' · 📋 ' + ab : '') + '</small><small class="sl-agora">' + esc(agoraFazendo(p)) + '</small></div>' +
      '<div class="sl-acoes"><button type="button" class="btn btn-secondary btn-sm" data-perfil="' + i + '" data-g="conversa"' + (p.presidente ? ' hidden' : '') + '>Conversar</button><button type="button" class="btn btn-ghost btn-sm" data-perfil="' + i + '"' + (p.presidente ? ' data-g="perfil"' : ' data-g="tarefa"') + '>' + (p.presidente ? 'Perfil' : 'Dar tarefa') + '</button>' + (p.presidente ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-perfil="' + i + '" data-g="perfil">Perfil</button>') + '</div></li>';
  }

  function render(params, mount) {
    if (aba === 'organograma') { MUNDO.ctx = null; return renderOrganograma(params, mount); }
    return renderPredio(params, mount);
  }

  A.registerPage({ id: 'escritorio', rota: '/escritorio', titulo: 'Escritório', data: ['agentes', 'rotinas', 'episodios', 'empresa', 'canais', 'metas'], render: render, atualizar: atualizar });
})();

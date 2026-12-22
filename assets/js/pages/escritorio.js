/* escritorio.js · #/escritorio · O coração da empresa Abacaxy (a primeira tela do app): o Presidente toca tudo daqui.
   Aba Escritório: o prédio em pixel art visto de cima (Habblaud, MIT), com uma sala por área e por canal, copa,
   lounge, elevador · alimentado pelos dados REAIS do painel (os agentes do Abacaxy e as execuções deles).
     • Trabalhando = execução real aberta (registrada pelo agente via MCP, até 6 h) → sentado na mesa digitando.
     • Quem não está trabalhando circula pelo prédio (copa, ping-pong, lounge). Ninguém fica parado.
     • Quando uma execução nova termina, sai confete na sala de quem terminou.
     • Toque numa pessoa: perfil, execuções reais, conversa, tarefa, mover. Arraste até outra sala: muda o cargo.
     • Toque numa sala para entrar nela. (O mural de metas fica em Objetivos.)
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
  /* quadro de pessoas: meta (100), quem existe de verdade e as vagas abertas */
  function vagasDe(cg) { return Math.max(1, +cg.vagas || 1); }
  function quadro(emp, agentesPorId) {
    var q = { meta: (emp.quadro && emp.quadro.meta) || null, pessoas: 0, abertas: 0, vagas: 0 };
    emp.cargos.forEach(function (cg) {
      if (cg.plataforma === 'humano') return;
      var r = agentesReais(cg, agentesPorId).length; q.pessoas += r; q.vagas += vagasDe(cg);
      if (cg.plataforma !== 'Claude Code') q.abertas += Math.max(0, vagasDe(cg) - r);
    });
    return q;
  }
  function ocupacao(cg, agentesPorId) {
    if (cg.plataforma === 'humano') return { k: 'humano', t: 'Você' };
    var reais = agentesReais(cg, agentesPorId); /* agentes do painel ligados ao cargo */
    var falta = Math.max(0, vagasDe(cg) - reais.length);
    if (reais.length) return { k: 'ocupado', t: falta ? reais.length + ' de ' + vagasDe(cg) + ' (' + falta + ' vaga' + (falta > 1 ? 's' : '') + ')' : 'Ocupado', ags: reais, falta: falta };
    if (cg.fase === 'fase2') return { k: 'fase2', t: 'Fase 2' };
    if (cg.plataforma === 'Claude Code') return { k: 'ocupado', t: 'Claude Code' };
    return { k: 'vaga', t: (vagasDe(cg) > 1 ? vagasDe(cg) + ' vagas abertas' : cg.fase === 'leve' ? 'Vaga (leve)' : 'Vaga aberta'), falta: vagasDe(cg) };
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
    var n = { ocupado: 0, vaga: 0, fase2: 0 }, q = quadro(emp, agentesPorId);
    emp.cargos.forEach(function (c) { var k = occ[c.id].k; if (n[k] != null) n[k]++; });
    var semCargo = Object.keys(agentesPorId).filter(function (id) { return !emp.cargos.some(function (c) { return (c.agentes || []).indexOf(id) >= 0; }); });

    function pessoa(c, grande) {
      var o = occ[c.id];
      return '<button type="button" class="org-p' + (grande ? ' g' : '') + ' o-' + o.k + '" data-cargo="' + esc(c.id) + '">' +
        '<span class="org-em" aria-hidden="true">' + c.emoji + '</span><span class="org-tx"><b>' + esc(c.titulo) + '</b>' +
        '<small>' + esc(o.ags ? o.ags.map(function (a) { return nomeDe(a); }).join(', ') + (o.falta ? ' · +' + o.falta + ' vaga' + (o.falta > 1 ? 's' : '') : '') : o.t) + '</small></span><i class="org-dot" title="' + esc(o.t) + '"></i></button>';
    }
    function area(chefeId) {
      var g = porId[chefeId], eq = [], fila = [chefeId];
      while (fila.length) { var id = fila.shift(); emp.cargos.forEach(function (c) { if (c.chefe === id) { eq.push(c); fila.push(c.id); } }); }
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
      '<div class="org-kpis"><div class="k-ok"><b class="num">' + q.pessoas + (q.meta ? '<small> / ' + q.meta + '</small>' : '') + '</b><span>colaboradores (meta ' + (q.meta || 'não definida') + ')</span></div><div class="k-vaga"><b class="num">' + q.abertas + '</b><span>vagas abertas</span></div><div><b class="num">' + emp.cargos.length + '</b><span>cargos</span></div><div><b class="num">' + n.fase2 + '</b><span>cargos fase 2</span></div></div>' +
      (q.meta ? '<div class="quadro-barra" role="img" aria-label="' + q.pessoas + ' de ' + q.meta + ' colaboradores"><i data-estilo="width:' + Math.min(100, Math.round(q.pessoas / q.meta * 100)) + '%"></i></div><p class="caption">Contratação aos poucos: o Caxy e o RH de IA criam o agente no Muse e ele assume a vaga com <code>abacaxy_take_role</code>. Só aparece aqui quem existe de verdade.</p>' : '') +
      '<div class="org-topo">' + pessoa(porId.presidente, true) + '<span class="org-seta" aria-hidden="true"></span>' + pessoa(porId.ceo, true) + '<span class="org-seta" aria-hidden="true"></span>' + pessoa(porId.supervisor, true) + '</div>' +
      '<p class="caption org-fluxo"><b>Como um vídeo anda:</b> Pauteiro → Roteirista → Copywriter → Diretor de Arte → Locutor → Editor (sobe Não listado) → Supervisor (nota e recomendação) → <b>você aprova</b> → Publicador → Social Media.</p>' +
      grupo('canais') + grupo('saas') + grupo('base') +
      (semCargo.length ? '<section class="org-grupo"><h2 class="org-grupo-t">Agentes sem cargo no organograma</h2><p class="caption">' + semCargo.map(function (id) { return esc(agentesPorId[id].nome); }).join(', ') + '</p></section>' : '') +
      '<div class="px-legend"><span><i data-estilo="background:#4ade80"></i>Ocupado: há um agente do painel neste cargo</span><span><i data-estilo="background:#fbbf24"></i>Vaga aberta: o Caxy contrata (cria o agente no Muse)</span><span><i data-estilo="background:#6b7280"></i>Fase 2: liga quando o Abacaxy for vender</span></div>' +
      '<p class="source-line">Fonte: ' + esc(emp.fonte || '') + '</p><dialog class="dlg" id="org-dlg"></dialog>';
    ligarAbas(params, mount);

    ligarDialogoCargo(mount, emp, agentesPorId, {});
  }

  /* ================================================================ O ESCRITÓRIO (prédio pixel, visto de cima)
     O desenho é o Habblaud (MIT, © 2026 Márcio Junior · /habblaud/LICENSE.txt), embutido aqui. Esta página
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
    { id: 'tiktok', t: 'TikTok', areas: ['tiktok'], cor: '#25b8c4' },
    { id: 'afiliados', t: 'Afiliados Shopee', areas: ['afiliados'], cor: '#e8492a' },
    { id: 'tiktok-shop', t: 'TikTok Shop', areas: ['tiktok-shop'], cor: '#e0245e' },
    { id: 'lives', t: 'Estúdio de Lives', areas: ['lives'], cor: '#a3366f' },
    { id: 'site', t: 'Site e Vendas Online', areas: ['site'], cor: '#3f7f5c' },
    { id: 'marketing', t: 'Marketing', areas: ['marketing'], cor: '#cf8f12' },
    { id: 'vendas', t: 'Vendas', areas: ['vendas'], cor: '#2b9256' },
    { id: 'atendimento', t: 'Atendimento', areas: ['atendimento'], cor: '#2783b8' },
    { id: 'tecnologia', t: 'Tecnologia', areas: ['tecnologia'], cor: '#3d4b7a' },
    { id: 'dados', t: 'Dados', areas: ['dados'], cor: '#14757e' },
    { id: 'ciberseguranca', t: 'Cibersegurança', areas: ['ciberseguranca'], cor: '#334155' },
    { id: 'operacoes', t: 'Operações', areas: ['operacoes'], cor: '#7c6a3a' },
    { id: 'financeiro', t: 'Financeiro', areas: ['financeiro'], cor: '#4a8530' },
    { id: 'juridico', t: 'Jurídico', areas: ['juridico'], cor: '#76664b' },
    { id: 'rh', t: 'RH de IA', areas: ['rh'], cor: '#8a55ad' }
  ];
  var HB_VERSAO = '20261207h'; /* troque a cada build do prédio (cache do iframe) */
  var SALA_DEF = {}; SALAS.forEach(function (s) { SALA_DEF[s.id] = s; });
  var MUNDO = { params: null, mount: null, ctx: null, pronto: false };
  var RETRATOS = {}; /* id do agente → retrato (o mesmo boneco do prédio), enviado pelo prédio */
  var SEM_CARGO = { id: 'sem-cargo', area: 'topo', titulo: 'Sem cargo no organograma', emoji: '❔', funcao: 'Ainda sem cargo no organograma.', entrega: '—', plataforma: 'Muse' };

  function estado(ag) {
    var ex = (ag.execucoes || []).slice().sort(function (a, b) { return (a.inicio || '') < (b.inicio || '') ? 1 : -1; })[0];
    if (!ex) return { k: 'sem', t: 'Sem execução registrada ainda', ex: null };
    if (ex.resultado === 'em_execucao') {
      /* sem início válido não dá para afirmar que está trabalhando (antes: NaN = trabalhando p/ sempre);
         execução aberta há mais de 2 h sem fim expira na tela — animação só com execução recente */
      var ini = ex.inicio ? new Date(ex.inicio).getTime() : NaN;
      if (!isFinite(ini)) return { k: 'sem', t: 'Execução aberta sem início registrado', ex: ex };
      var horas = (Date.now() - ini) / 36e5;
      if (horas > 2) return { k: 'sem', t: 'Sem fim registrado há ' + Math.round(horas) + ' h', ex: ex };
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
      reais.forEach(function (ag) { var ms = { cg: cg, tipo: 'agente', lider: lider, sala: x }; x.mesas.push(ms); pessoa(ag, cg, x, ms); });
      var tipoVago = cg.plataforma === 'Claude Code' ? 'demanda' : cg.fase === 'fase2' ? 'fase2' : 'vaga';
      var vazias = tipoVago === 'demanda' ? (reais.length ? 0 : 1) : Math.max(0, vagasDe(cg) - reais.length);
      for (var vz = 0; vz < vazias; vz++) x.mesas.push({ cg: cg, tipo: tipoVago, lider: lider && !reais.length && vz === 0, sala: x });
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
    /* cada sala do prédio tem 6 mesas: time maior ganha uma sala vizinha (ex.: "YouTube 2") */
    var salas = [], salaDe = {};
    m.salas.forEach(function (x) {
      var ps = x.mesas.filter(function (ms) { return ms.p; }).map(function (ms) { return ms.p; });
      var n = Math.max(1, Math.ceil(ps.length / POR_SALA));
      for (var i = 0; i < n; i++) {
        var id = i ? x.id + '~' + (i + 1) : x.id;
        salas.push({ id: id, nome: i ? x.titulo + ' ' + (i + 1) : x.titulo });
        ps.slice(i * POR_SALA, (i + 1) * POR_SALA).forEach(function (p) { salaDe[p.id] = id; });
      }
    });
    /* sala de reunião do prédio: quem está numa reunião agora (presença real) senta lá; sem reunião, fica vazia */
    var salasReu = [], usado = {};
    AO_VIVO.lista.forEach(function (r) {
      var suf = sufixoReu(r.reuniao); if (suf === null) return;
      var ps = (r.presentes || []).map(function (p) { return p.quem; }).filter(function (q) { return m.porId[q] && !usado[q]; });
      if (!ps.length) return;
      var base = 'reu-' + (suf || 'geral'), nome = 'Reunião: ' + nomeReuCurto(suf);
      for (var i = 0; i < Math.ceil(ps.length / POR_SALA); i++) {
        var id = i ? base + '~' + (i + 1) : base;
        salasReu.push({ id: id, nome: i ? nome + ' ' + (i + 1) : nome });
        ps.slice(i * POR_SALA, (i + 1) * POR_SALA).forEach(function (q) { usado[q] = 1; salaDe[q] = id; });
      }
    });
    if (!salasReu.length) salasReu.push({ id: 'reu', nome: 'Sala de Reunião' });
    salas.splice.apply(salas, [Math.min(1, salas.length), 0].concat(salasReu));
    return {
      salas: salas,
      agentes: m.todos.map(function (p) {
        var k = p.st.k;
        return {
          id: p.id, nome: p.nome, cargo: p.cg.titulo, titulo: p.ag ? p.ag.nome : 'Presidente (Dono)', sala: salaDe[p.id] || p.sala.id,
          status: k === 'trabalhando' ? 'working' : k === 'pendencia' ? 'waiting' : 'idle',
          espera: k === 'pendencia' ? p.st.t + ': precisa do Presidente' : undefined,
          execucoes: p.ag ? (p.ag.execucoes || []).map(function (e) { return { id: e.id, inicio: e.inicio, fim: e.fim, resultado: e.resultado, tarefa: e.tarefa, resumo: e.resumo, erro: e.erro }; }) : [],
          tarefas: tarefas.filter(function (t) { return p.ag && t.agente_id === p.ag.id && t.status !== 'cancelada'; }).map(function (t) { return { id: t.id, titulo: t.titulo, status: t.status }; })
        };
      })
    };
  }
  var POR_SALA = 6;
  function salaBase(id) { return id ? String(id).split('~')[0] : id; }

  /* ---------------------------------------------------------------- reuniões ao vivo dentro do escritório */
  var AO_VIVO = { lista: [], chave: '', timer: null };
  /* 'reuniao-2026-12-08-daily-youtube' → 'daily-youtube'; geral → ''; formato estranho → null */
  function sufixoReu(id) { var mm = /^reuniao-\d{4}-\d{2}-\d{2}(?:-([a-z0-9][a-z0-9-]{0,40}))?$/.exec(String(id || '')); return mm ? (mm[1] || '') : null; }
  function salaValida(suf) { return /^(daily-[a-z0-9-]{2,30}|direcao|weekly|monthly)$/.test(suf || '') ? suf : ''; }
  function nomeReuCurto(suf) { var emp = A.data.empresa; return salaValida(suf) ? nomeSala(salaValida(suf), emp) : 'geral'; }
  function nomeReuLongo(suf) { var emp = A.data.empresa, ag = agendaHoje(emp); return salaValida(suf) ? nomeSala(salaValida(suf), emp) : (ag ? ag.titulo : 'Reunião geral'); }
  function destravarVoz() { if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (e) {} } }
  /* abre a Sala de Reunião; com assistir=true entra direto vendo e ouvindo, sem aparecer para os outros */
  function abrirReuniao(suf, assistir) {
    destravarVoz(); REU.autoAssistir = !!assistir;
    var s = salaValida(suf); location.hash = '#/reuniao' + (s ? '/' + s : '');
  }
  function quemNome(id) { var c = MUNDO.ctx, p = c && c.m.porId[id]; return id === 'presidente' ? 'Você' : p ? p.nome : id; }
  function htmlAoVivo() {
    var l = AO_VIVO.lista.filter(function (r) { return sufixoReu(r.reuniao) !== null && (r.presentes || []).length; });
    if (!l.length) return '<div class="esc-live vazio"><span class="lv-dot"></span><span>Nenhuma reunião acontecendo agora. Quando alguém entrar numa reunião, ele aparece sentado na <b>Sala de Reunião</b> do prédio.</span><button type="button" class="btn btn-ghost btn-sm" data-reu-ir="">Abrir Sala de Reunião</button></div>';
    return l.map(function (r) {
      var suf = sufixoReu(r.reuniao), ps = r.presentes || [], uf = r.ultima_fala;
      return '<div class="esc-live"><span class="lv-tag"><span class="lv-dot on"></span>AO VIVO</span>' +
        '<div class="lv-tx"><b>' + esc(nomeReuLongo(suf)) + '</b><small>' + ps.length + (ps.length === 1 ? ' pessoa' : ' pessoas') + ': ' + esc(ps.slice(0, 4).map(function (p) { return quemNome(p.quem); }).join(', ') + (ps.length > 4 ? ' e mais ' + (ps.length - 4) : '')) + ' · ' + (r.falas || 0) + ' fala' + (r.falas === 1 ? '' : 's') + '</small>' +
        (uf ? '<p>“' + esc(quemNome(uf.quem) + ': ' + uf.texto) + '”</p>' : '<p class="caption">Ninguém falou ainda.</p>') + '</div>' +
        '<button type="button" class="btn btn-primary btn-sm" data-reu-ver="' + esc(suf) + '">🎧 Ver e ouvir</button></div>';
    }).join('');
  }
  function buscarAoVivo() {
    var c = MUNDO.ctx;
    if (!c || !document.body.contains(c.mount) || !c.mount.querySelector('.esc-hb iframe')) { clearInterval(AO_VIVO.timer); AO_VIVO.timer = null; return; }
    if (document.hidden) return;
    A.api('/api/acao', { acao: 'reunioes_ativas' }).then(function (r) {
      var lista = (r && r.reunioes) || [], chave = JSON.stringify(lista);
      if (chave === AO_VIVO.chave) return;
      AO_VIVO.chave = chave; AO_VIVO.lista = lista;
      var c2 = MUNDO.ctx; if (!c2) return;
      var box = c2.mount.querySelector('.esc-aovivo'); if (box) box.innerHTML = htmlAoVivo();
      enviarDados(c2);
    }).catch(function () {});
  }
  function ligarAoVivo(mount) {
    if (mount._lvH) mount.removeEventListener('click', mount._lvH);
    mount.addEventListener('click', mount._lvH = function (ev) {
      var b = ev.target.closest('[data-reu-ver],[data-reu-ir]'); if (!b) return;
      if (b.hasAttribute('data-reu-ver')) abrirReuniao(b.getAttribute('data-reu-ver'), true); else abrirReuniao('', false);
    });
    clearInterval(AO_VIVO.timer); AO_VIVO.timer = setInterval(buscarAoVivo, 8000); buscarAoVivo();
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
    else if (d.tipo === 'abx-sala') {
      var bs = salaBase(d.id);
      if (bs === 'reu') abrirReuniao('', false);
      else if (/^reu-/.test(bs)) abrirReuniao(bs === 'reu-geral' ? '' : bs.slice(4), true);
      else { var sx = ctx.m.porSala[bs]; if (sx) abrirSala(ctx, sx); }
    }
    else if (d.tipo === 'abx-mover') {
      var q = ctx.m.porId[d.agente], s = d.sala ? ctx.m.porSala[salaBase(d.sala)] : null;
      if (!q || q.presidente) return;
      if (d.sala && /^reu/.test(salaBase(d.sala))) { avisar('Para chamar alguém para a reunião, abra a Sala de Reunião e use 👥 Chamar. Ele aparece aqui quando entrar de verdade.'); return; }
      if (!s) { avisar('Solte a pessoa dentro de uma sala para mudar o cargo dela.'); return; }
      if (s !== q.sala) confirmarMover(ctx, q, s);
    } else if (d.tipo === 'abx-retratos' && d.mapa) {
      Object.keys(d.mapa).forEach(function (k) { RETRATOS[k] = d.mapa[k]; });
      document.querySelectorAll('[data-av]').forEach(function (el) { var u = RETRATOS[el.getAttribute('data-av')]; if (u && !el.querySelector('img')) el.innerHTML = '<img src="' + u + '" alt="">'; });
      var rh = ctx.mount.querySelector('.reu-hb'); if (rh) setTimeout(function () { rh.innerHTML = ''; }, 300);
    }
  });
  function avisar(t) { if (A.toast) A.toast(t); else alert(t); }

  /* ---------------------------------------------------------------- partes da página */
  function corStatus(k) { return { trabalhando: '#4ade80', pendencia: '#f87171', espera: '#93c5fd', sem: '#9ca3af', chefe: '#fbbf24' }[k] || '#9ca3af'; }
  function tarefasDe(p) {
    return (A.tarefas || []).filter(function (t) { return p.ag ? (t.agente_id === p.ag.id || (!t.agente_id && t.cargo_id === p.cg.id)) : t.cargo_id === p.cg.id; });
  }
  function abertas(lst) { return lst.filter(function (t) { return t.status === 'aberta' || t.status === 'em_execucao' || t.status === 'bloqueada'; }); }
  function htmlTopo(ctx) {
    var m = ctx.m, ag = m.todos.filter(function (p) { return !p.presidente; });
    var cont = function (k) { return ag.filter(function (p) { return p.st.k === k; }).length; };
    var vagas = []; m.salas.forEach(function (x) { x.mesas.forEach(function (ms) { if (ms.tipo === 'vaga') vagas.push(ms); }); });
    return '<div class="esc-status"><span><i data-estilo="background:#4ade80"></i><b>' + cont('trabalhando') + '</b> trabalhando agora</span>' +
      '<span' + (cont('pendencia') ? ' class="alerta"' : '') + '><i data-estilo="background:#f87171"></i><b>' + cont('pendencia') + '</b> bloqueados</span>' +
      '<span><i data-estilo="background:#9ca3af"></i><b>' + ag.length + '</b> no prédio</span>' +
      (ctx.q && ctx.q.meta ? '<span class="quadro"><b>' + ctx.q.pessoas + '</b> de ' + ctx.q.meta + ' colaboradores · <b>' + vagas.length + '</b> vagas abertas</span>' : vagas.length ? '<span><i data-estilo="background:#fbbf24"></i><b>' + vagas.length + '</b> vagas abertas</span>' : '') + '</div>';
  }
  function novoCtx(params, mount) {
    var emp = A.data.empresa;
    var agentesPorId = {}; ((A.data.agentes && A.data.agentes.agentes) || []).forEach(function (a) { agentesPorId[a.id] = a; });
    var canais = (A.data.canais && A.data.canais.canais) || [];
    var eps = (A.data.episodios && A.data.episodios.episodios) || [];
    return { m: montar(emp, agentesPorId, canais), q: quadro(emp, agentesPorId), emp: emp, agentesPorId: agentesPorId, mount: mount, params: params, emRevisao: eps.filter(function (e) { return e.etapa === 8; }).length };
  }
  function ligarPartes(ctx) {
    var ag = ctx.mount.querySelector('.esc-agora');
    var redesenhar = function () { var x = ctx.mount.querySelector('.esc-agora'); if (x) { x.innerHTML = A.linha.html(); A.linha.ligar(x, ctx.mount.querySelector('#ag-dlg'), redesenhar); } };
    if (ag && A.linha) A.linha.ligar(ag, ctx.mount.querySelector('#ag-dlg'), redesenhar);
    ctx.mount.querySelectorAll('[data-ir-sala]').forEach(function (b) { b.onclick = function () { var x = ctx.m.porSala[b.getAttribute('data-ir-sala')]; if (x) { var f = ctx.mount.querySelector('.esc-hb'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'center' }); abrirSala(ctx, x); } }; });
    ctx.mount.querySelectorAll('.esc-topo [data-sala]').forEach(function (b) { b.onclick = function () { abrirSala(ctx, ctx.m.porSala[b.getAttribute('data-sala')]); }; });
  }

  function renderPredio(params, mount) {
    var emp = A.data.empresa;
    if (!emp || !emp.cargos) { aba = 'organograma'; return renderOrganograma(params, mount); }
    var ctx = novoCtx(params, mount);
    MUNDO.params = params; MUNDO.mount = mount; MUNDO.ctx = ctx; MUNDO.pronto = false;
    mount.innerHTML =
      '<div class="page-bar"><div><h1 class="page-title">Escritório</h1></div></div>' + abas() +
      '<div class="esc-aovivo" aria-live="polite">' + htmlAoVivo() + '</div>' +
      '<div class="esc-hb"><iframe src="/habblaud/index.html?v=' + HB_VERSAO + '" title="Escritório da Abacaxy visto de cima: salas, pessoas e o que cada uma está fazendo" allow="vibrate"></iframe>' +
      '<div class="esc-hb-load">Abrindo o escritório…</div>' +
      '<div class="esc-hb-ctl" role="group" aria-label="Câmera"><button type="button" data-cam="menos" aria-label="Afastar">−</button><button type="button" data-cam="mais" aria-label="Aproximar">+</button><button type="button" data-cam="inicio" aria-label="Voltar à vista inicial">⌂</button><button type="button" data-cam="visao" aria-label="Ver o prédio inteiro">⤢</button></div></div>' +
      '<div class="esc-topo">' + htmlTopo(ctx) + '</div>' +
      '<div class="esc-salas" role="group" aria-label="Ir direto para uma sala"><span class="caption">Entrar na sala:</span>' + ctx.m.salas.map(function (x) { return '<button type="button" class="chip-sala" data-ir-sala="' + esc(x.id) + '">' + esc(x.titulo) + ' <b>' + x.mesas.filter(function (ms) { return ms.p; }).length + '</b>' + (function (v) { return v ? '<small>+' + v + ' vaga' + (v > 1 ? 's' : '') + '</small>' : ''; })(x.mesas.filter(function (ms) { return ms.tipo === 'vaga'; }).length) + '</button>'; }).join('') + '</div>' +
      '<p class="caption esc-dica">Toque numa pessoa para conversar, dar tarefa ou mover. Arraste (no celular: segure e arraste) para mudar de sala. <span class="esc-cred">Prédio: <a href="/habblaud/LICENSE.txt" target="_blank" rel="noopener">Habblaud</a> (MIT).</span></p>' +
      '<dialog class="dlg ag-dlg" id="ag-dlg"></dialog>' +
      '<dialog class="dlg esc-dlg" id="esc-dlg"></dialog><dialog class="dlg" id="org-dlg"></dialog>';
    ligarAbas(params, mount);
    ligarPartes(ctx);
    ligarAoVivo(mount);
    /* prédio sem resposta em 12 s: nunca deixar "Abrindo o escritório…" eterno (ordem 22/12) */
    clearTimeout(MUNDO.prazoPredio);
    MUNDO.prazoPredio = setTimeout(function () {
      if (MUNDO.pronto || MUNDO.ctx !== ctx) return;
      var ld = mount.querySelector('.esc-hb-load'); if (!ld) return;
      ld.innerHTML = 'O prédio não respondeu. A equipe continua visível no organograma e nas salas abaixo.<br>' +
        '<button type="button" class="chip-sala" data-predio-retry>Tentar abrir o prédio de novo</button> ' +
        '<button type="button" class="chip-sala" data-predio-org>Ver o organograma</button>';
      var br = ld.querySelector('[data-predio-retry]'), bo = ld.querySelector('[data-predio-org]');
      if (br) br.onclick = function () { renderPredio(params, mount); };
      if (bo) bo.onclick = function () { aba = 'organograma'; renderOrganograma(params, mount); };
    }, 12000);
    mount.querySelectorAll('[data-cam]').forEach(function (b) {
      b.onclick = function () { var c = b.getAttribute('data-cam'); paraPredio(ctx, c === 'visao' ? { tipo: 'abx-visao' } : c === 'inicio' ? { tipo: 'abx-inicio' } : { tipo: 'abx-zoom', f: c === 'mais' ? 1.25 : 0.8 }); };
    });
  }
  /* tempo real: atualiza números e o prédio SEM recarregar o prédio */
  function atualizar(params, mount) {
    if (aba !== 'escritorio' || !mount.querySelector('.esc-hb iframe') || !A.data.empresa) return render(params, mount);
    var ctx = novoCtx(params, mount);
    MUNDO.ctx = ctx; MUNDO.params = params;
    mount.querySelector('.esc-topo').innerHTML = htmlTopo(ctx);
    var ag = mount.querySelector('.esc-agora'), agDlg = mount.querySelector('#ag-dlg');
    if (ag && A.linha && !(agDlg && agDlg.open)) ag.innerHTML = A.linha.html();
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
  /* rosto da pessoa: o Presidente usa a foto da conta (se tiver); os agentes, o retrato ilustrado fixo de cada um */
  function rostoHTML(id) {
    if (id === 'caxy') return '<img src="assets/img/caxy/caxy-cabeca.webp" alt="" class="nopx">';
    if (id === 'presidente' && A.eu && A.eu.foto) return '<img src="' + esc(A.eu.foto) + '" alt="">';
    return A.avatar ? A.avatar(id) : '<b>' + esc(String(id).charAt(0).toUpperCase()) + '</b>';
  }
  function avatarHTML(p) {
    return '<span class="pf-av" aria-hidden="true">' + rostoHTML(p.presidente ? 'presidente' : p.id) + '</span>';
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
      '<p class="pf-st"><i data-estilo="background:' + corStatus(p.st.k) + '"></i>' + esc(p.st.t) + (p.st.ex ? ' · última execução ' + quando(p.st.ex.inicio) : '') + '</p></div></div>' +
      '<button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
      '<div class="pf-guias" role="tablist">' + guias.map(function (g) { return '<button type="button" role="tab" data-guia="' + g[0] + '" aria-selected="' + (g[0] === guia) + '">' + g[1] + (g[0] === 'tarefa' && ab.length ? ' <span class="pf-n">' + ab.length + '</span>' : '') + '</button>'; }).join('') + '</div>' +
      '<div class="pf-corpo"></div>', 'pf');
    var corpo = d.querySelector('.pf-corpo');
    function ir(g) {
      d.querySelectorAll('[data-guia]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-guia') === g)); });
      if (g === 'perfil') {
        corpo.innerHTML = '<dl class="dl"><dt>Agora</dt><dd>' + esc(agoraFazendo(p)) + '</dd><dt>Cargo</dt><dd>' + cg.emoji + ' ' + esc(cg.titulo) + ' · ' + esc(areaN) + '</dd><dt>Chefe</dt><dd>' + (chefeC ? esc(chefeP ? chefeP.nome + ' · ' + chefeC.titulo : chefeC.titulo + ' (vago)') : '—') + '</dd><dt>Função</dt><dd>' + esc(cg.funcao) + '</dd><dt>Entrega</dt><dd>' + esc(cg.entrega) + '</dd><dt>Agente</dt><dd>' + esc(p.ag.nome || p.ag.id) + ' · ' + esc(p.ag.plataforma || 'Muse') + '</dd></dl>' +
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
      dlg(ctx).close(); if (MUNDO.mount && MUNDO.mount.querySelector('.meet')) atualizarReuniao(MUNDO.params, MUNDO.mount); else atualizar(MUNDO.params, MUNDO.mount);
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
      return '<li class="sl-vaga"><span class="sl-dot" data-estilo="background:' + (ms.tipo === 'vaga' ? '#fbbf24' : '#9ca3af') + '"></span><div><b>' + ms.cg.emoji + ' ' + esc(ms.cg.titulo) + '</b><small>' + rot + ': nenhum agente neste cargo</small></div>' +
        '<div class="sl-acoes">' + (ms.cg.plataforma === 'Muse' ? '<button type="button" class="btn btn-secondary btn-sm" data-instr="' + esc(ms.cg.id) + '">Instruções p/ o Muse</button>' : '') + '<button type="button" class="btn btn-ghost btn-sm" data-tarefa-cargo="' + esc(ms.cg.id) + '">Dar tarefa</button></div></li>';
    }).join('') + '</ul>';
    abrirDlg(d, '<div class="sl-head" data-estilo="--sala:' + s.s.cor + '">' + (s.canal && s.canal.logo_url ? '<img src="' + esc(s.canal.logo_url) + '" alt="">' : '') + '<div><span>' + (s.canal ? 'Sala do canal' : 'Sala') + ' · ' + nPessoas + ' pessoa' + (nPessoas === 1 ? '' : 's') + ' · ' + nTrab + ' trabalhando</span><h3>' + esc(s.titulo) + '</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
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
    return '<li>' + avatarHTML(p).replace('class="pf-av"', 'class="pf-av sl-av"') + '<div><b>' + esc(p.nome) + '</b><small><span class="sl-dot" data-estilo="background:' + corStatus(p.st.k) + '"></span>' + p.cg.emoji + ' ' + esc(p.cg.titulo) + ' · ' + esc(p.st.t) + (ab ? ' · 📋 ' + ab : '') + '</small><small class="sl-agora">' + esc(agoraFazendo(p)) + '</small></div>' +
      '<div class="sl-acoes"><button type="button" class="btn btn-secondary btn-sm" data-perfil="' + i + '" data-g="conversa"' + (p.presidente ? ' hidden' : '') + '>Conversar</button><button type="button" class="btn btn-ghost btn-sm" data-perfil="' + i + '"' + (p.presidente ? ' data-g="perfil"' : ' data-g="tarefa"') + '>' + (p.presidente ? 'Perfil' : 'Dar tarefa') + '</button>' + (p.presidente ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-perfil="' + i + '" data-g="perfil">Perfil</button>') + '</div></li>';
  }

  /* ================================================================ SALA DE REUNIÃO (#/reuniao) · estilo videochamada
     Só aparece quem ENTROU de verdade (tabela reuniao_eventos): o Presidente entra pelo app; os agentes entram pelo
     MCP (abacaxy_reuniao) e o Caxy do app entra junto com o Presidente quando a IA está ligada. As falas chegam ao
     vivo e são lidas em voz alta; mão levantada, microfone e quem está falando aparecem nos quadros. */
  var REU = { ctx: null, mount: null, est: null, entrou: false, mic: false, audio: localStorage.getItem('abacaxy_reu_voz') !== '0', painel: null,
    ultimo: 0, falas: [], fila: [], falando: null, timer: null, ping: null, sr: null, ouvindo: false, naoLidas: 0, ia: false, pensando: false, chave: '', cam: null };
  function hojeISO() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Bahia' }); }
  /* Salas: '' = reunião geral; daily-<área> = daily do time; direcao; weekly; monthly (agenda em empresa.ritos). */
  function idReuniao() {
    var t = localStorage.getItem('abacaxy_reu_teste'), suf = REU.sala || '';
    if (t && /^[a-z0-9]{1,12}$/.test(t)) suf = suf ? suf + '-' + t : t; /* sufixo só para teste técnico */
    return 'reuniao-' + hojeISO() + (suf ? '-' + suf : '');
  }
  function nomeSala(sala, emp) {
    var areas = (emp && emp.areas) || {};
    if (!sala) return null;
    if (sala.indexOf('daily-') === 0) return 'Daily · ' + (areas[sala.slice(6)] || sala.slice(6));
    return { direcao: 'Reunião de direção', weekly: 'Weekly', monthly: 'Monthly' }[sala] || sala;
  }
  function ritoDaSala(sala, emp) {
    var l = ((emp && emp.ritos && emp.ritos.lista) || []), id = !sala ? null : sala.indexOf('daily-') === 0 ? 'daily' : sala;
    return l.filter(function (r) { return r.id === id; })[0] || null;
  }
  function salasHTML(emp) {
    var areas = (emp && emp.areas) || {}, comGente = {};
    ((emp && emp.cargos) || []).forEach(function (c) { if ((c.agentes || []).length) comGente[c.area] = 1; });
    var op = function (v, t) { return '<option value="' + esc(v) + '"' + ((REU.sala || '') === v ? ' selected' : '') + '>' + esc(t) + '</option>'; };
    return '<label class="meet-salas"><span>Sala</span><select class="select" data-sala>' + op('', 'Reunião geral') +
      '<optgroup label="Todo dia">' + op('direcao', 'Reunião de direção (08:15)') + '</optgroup>' +
      '<optgroup label="Daily de cada time (08:00)">' + Object.keys(areas).filter(function (k) { return comGente[k]; }).sort(function (a, b) { return String(areas[a]).localeCompare(String(areas[b])); })
        .map(function (k) { return op('daily-' + k, areas[k]); }).join('') + '</optgroup>' +
      '<optgroup label="Periódicas">' + op('weekly', 'Weekly (dias 1 e 16)') + op('monthly', 'Monthly (dia 1)') + '</optgroup></select></label>';
  }
  function agendaHoje(emp) { return ((emp && emp.reunioes) || []).filter(function (r) { return r.dia === hojeISO(); })[0] || null; }
  function horaAgora() { return new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Bahia', hour: '2-digit', minute: '2-digit' }); }
  function pessoaReu(quem) {
    var c = REU.ctx, p = c && c.m.porId[quem];
    if (quem === 'presidente') return { id: 'presidente', nome: 'Vinícius', cargo: 'Presidente', p: p || null, eu: true };
    if (p) return { id: quem, nome: p.nome, cargo: p.cg.titulo, p: p };
    return { id: quem, nome: quem, cargo: 'agente', p: null };
  }
  function corDe(id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360; return 'hsl(' + h + ' 28% 24%)'; }
  function avatarGrande(pp) { return '<span class="av-rosto">' + rostoHTML(pp.id) + '</span>'; }
  var SVG_MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  var SVG_MUDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M4 4l16 16"/></svg>';
  var SVG_CAM = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="M16 10.5l5-3v9l-5-3z"/></svg>';
  var SVG_CAM_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="M16 10.5l5-3v9l-5-3zM3 3l18 18"/></svg>';
  /* webcam do PC: só aparece aqui, no seu quadro (não é enviada para ninguém) */
  function camHTML() { return REU.cam ? '<video class="mt-cam" autoplay muted playsinline></video>' : ''; }
  function ligarVideoCam() {
    if (!REU.mount || !REU.cam) return;
    REU.mount.querySelectorAll('video.mt-cam').forEach(function (v) { if (v.srcObject !== REU.cam) { v.srcObject = REU.cam; var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } });
  }
  function desligarCam() {
    if (REU.cam) { try { REU.cam.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} }
    REU.cam = null; botaoCam();
  }
  function botaoCam() {
    var m = REU.mount; if (!m) return;
    m.querySelectorAll('[data-mc="cam"]').forEach(function (b) { b.classList.toggle('off', !REU.cam); b.innerHTML = (REU.cam ? SVG_CAM : SVG_CAM_OFF) + (b.classList.contains('mc-b') ? '' : '<span>' + (REU.cam ? 'Desligar câmera' : 'Ligar câmera') + '</span>'); b.setAttribute('aria-label', REU.cam ? 'Desligar câmera' : 'Ligar câmera'); });
  }
  function alternarCam() {
    if (REU.cam) { desligarCam(); REU.chave = ''; var pl = REU.mount.querySelector('.meet-palco'); if (pl) pl._h = null; pintarPalco(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { avisar('Este navegador não deixa abrir a câmera aqui. Use o Chrome ou o Edge no computador.'); return; }
    navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false }).then(function (st) {
      REU.cam = st; REU.chave = ''; var pl = REU.mount.querySelector('.meet-palco'); if (pl) pl._h = null; pintarPalco(); botaoCam();
    }).catch(function (e) {
      avisar(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'A câmera foi bloqueada. Clique no cadeado ao lado do endereço do site e permita a câmera.' : e && e.name === 'NotFoundError' ? 'Nenhuma câmera encontrada neste computador.' : 'Não consegui abrir a câmera. Veja se outro programa está usando ela.');
    });
  }
  function micDe(id) { return id === 'presidente' ? REU.mic : REU.falando === id; }

  /* ---------- quadros (câmeras) */
  function quadroHTML(pr) {
    var pp = pessoaReu(pr.quem), fala = REU.falando === pr.quem || (pr.quem === 'caxy' && REU.pensando);
    return '<div class="mt' + (fala ? ' falando' : '') + (pr.mao ? ' mao' : '') + '" data-q="' + esc(pr.quem) + '" data-estilo="--bg:' + corDe(pr.quem) + '" role="button" tabindex="0" aria-label="' + esc(pp.nome + ', ' + pp.cargo) + '">' +
      (pr.quem === 'presidente' && REU.cam ? camHTML() : '<div class="mt-av">' + avatarGrande(pp) + '</div>') +
      '<span class="mt-mic' + (micDe(pr.quem) ? ' on' : '') + '">' + (micDe(pr.quem) ? SVG_MIC : SVG_MUDO) + '</span>' +
      '<span class="mt-mao" aria-label="levantou a mão">✋</span>' +
      '<span class="mt-pens">' + (pr.quem === 'caxy' && REU.pensando ? 'pensando…' : '') + '</span>' +
      '<span class="mt-nome"><span class="mt-ondas" aria-hidden="true"><i></i><i></i><i></i></span>' + esc(pp.eu ? 'Você' : pp.nome) + '<small>' + esc(pp.cargo) + '</small></span></div>';
  }
  function presentes() { return (REU.est && REU.est.presentes) || []; }
  function pintarPalco() {
    var m = REU.mount; if (!m) return;
    var palco = m.querySelector('.meet-palco'); if (!palco) return;
    var nTop = m.querySelector('.meet-n'), np = presentes().length; if (nTop && !REU.entrou) nTop.textContent = np ? np + (np === 1 ? ' pessoa' : ' pessoas') + ' na sala' : 'sala vazia';
    if (!REU.entrou) { var lh = lobbyHTML(); if (palco._h !== lh) { palco.innerHTML = lh; palco._h = lh; botaoCam(); } ligarVideoCam(); return; }
    palco._h = null;
    var ps = presentes().slice();
    if (!REU.assistindo && !ps.some(function (p) { return p.quem === 'presidente'; })) ps.unshift({ quem: 'presidente', tipo: 'humano' });
    var chave = ps.map(function (p) { return p.quem; }).join(',');
    var n = ps.length, larg = palco.clientWidth || innerWidth;
    var cols = larg < 700 ? (n <= 1 ? 1 : 2) : n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
    if (chave !== REU.chave || !palco.querySelector('.mt-grade')) {
      REU.chave = chave;
      palco.innerHTML = '<div class="mt-grade" data-estilo="--cols:' + cols + ';--rows:' + Math.ceil(n / cols) + '">' + ps.map(quadroHTML).join('') + '</div>' +
        (REU.assistindo && !n ? '<div class="mt-so">Ninguém está nesta reunião agora. Você está só assistindo: quando alguém entrar e falar, aparece aqui e você ouve.</div>' : '') +
        (!REU.assistindo && n === 1 ? '<div class="mt-so">Só você na sala por enquanto. Para chamar um agente, toque em 👥 e escolha quem: o convite vai para a caixa de entrada dele e ele aparece aqui quando o Muse entrar na reunião.</div>' : '');
    } else {
      ps.forEach(function (pr) {
        var el = palco.querySelector('.mt[data-q="' + CSS.escape(pr.quem) + '"]'); if (!el) return;
        var fala = REU.falando === pr.quem || (pr.quem === 'caxy' && REU.pensando);
        el.classList.toggle('falando', fala); el.classList.toggle('mao', !!pr.mao);
        var mic = el.querySelector('.mt-mic'), on = micDe(pr.quem);
        if (mic.classList.contains('on') !== on) { mic.classList.toggle('on', on); mic.innerHTML = on ? SVG_MIC : SVG_MUDO; }
        el.querySelector('.mt-pens').textContent = pr.quem === 'caxy' && REU.pensando ? 'pensando…' : '';
      });
    }
    ligarVideoCam();
    var cont = m.querySelector('[data-mc-n]'); if (cont) cont.textContent = ps.length;
    var top = m.querySelector('.meet-n'); if (top) top.textContent = ps.length + (ps.length === 1 ? ' pessoa' : ' pessoas') + ' na sala' + (REU.assistindo ? ' · você está assistindo' : '');
  }
  function tituloSala() { var emp = REU.ctx && REU.ctx.emp, ag = !REU.sala && agendaHoje(emp); return nomeSala(REU.sala, emp) || (ag ? ag.titulo : 'Reunião de hoje'); }
  function subSala() {
    var emp = REU.ctx && REU.ctx.emp;
    if (!REU.sala) { var ag = agendaHoje(emp); return ag ? 'Hoje às ' + ag.hora + ' · ' : ''; }
    var r = ritoDaSala(REU.sala, emp); return r ? (r.hora ? r.quando + ' às ' + r.hora : r.quando) + ' · ' : '';
  }
  function lobbyHTML() {
    var ps = presentes();
    var nomes = ps.map(function (p) { return pessoaReu(p.quem).nome; });
    return '<div class="meet-lobby"><div class="mt lobby" data-estilo="--bg:' + corDe('presidente') + '">' + (REU.cam ? camHTML() : '<div class="mt-av">' + avatarGrande(pessoaReu('presidente')) + '</div>') + '<span class="mt-mic">' + SVG_MUDO + '</span><span class="mt-nome">Você<small>microfone começa mudo</small></span><button type="button" class="mt-cam-bt" data-mc="cam"></button></div>' +
      '<div class="meet-lobby-tx">' + salasHTML(REU.ctx && REU.ctx.emp) + '<h2>' + esc(tituloSala()) + '</h2><p class="caption">' + esc(subSala()) + 'Sala de Reunião do Abacaxy</p>' +
      '<div class="meet-quem">' + (ps.length ? '<div class="meet-avs">' + ps.slice(0, 5).map(function (p) { return '<span class="meet-mini">' + avatarGrande(pessoaReu(p.quem)) + '</span>'; }).join('') + '</div><p>' + esc(nomes.slice(0, 3).join(', ') + (nomes.length > 3 ? ' e mais ' + (nomes.length - 3) : '')) + (nomes.length > 1 ? ' estão' : ' está') + ' na reunião</p>' : '<p>Ninguém entrou ainda.</p>') + '</div>' +
      '<div class="meet-bts"><button type="button" class="btn btn-primary meet-entrar" data-mc="entrar">Participar agora</button>' +
      '<button type="button" class="btn meet-assistir" data-mc="assistir">🎧 Só assistir e ouvir</button></div>' +
      '<p class="caption">Assistindo, você vê e ouve a conversa sem aparecer na sala. Só aparece quem entrar de verdade: os agentes entram pelo Muse quando você chama' + (REU.ia ? ' e o Caxy entra junto com você' : '') + '. Tudo que for falado e decidido fica no <button type="button" class="link-bt" data-mc="historico">histórico</button>.</p></div></div>';
  }

  /* ---------- painel lateral (chat, pessoas, decisões) */
  function falaHTML(f) {
    var pp = pessoaReu(f.quem);
    return '<li class="' + (f.quem === 'presidente' ? 'eu' : '') + '"><b>' + esc(pp.eu ? 'Você' : pp.nome) + '</b> <small>' + quando(f.quando).split(' ')[1] + '</small><p>' + esc(f.texto).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>') + '</p></li>';
  }
  function painelHTML() {
    var t = REU.painel;
    if (t === 'chat') return '<div class="ml-cab"><h3>Mensagens na reunião</h3><button type="button" class="btn btn-ghost btn-icon" data-mc="fechar" aria-label="Fechar">✕</button></div>' +
      '<ul class="ml-chat">' + (REU.falas.length ? REU.falas.map(falaHTML).join('') : '<li class="vazio">As falas da reunião aparecem aqui.</li>') + '</ul>' +
      (REU.assistindo ? '<div class="ml-assist"><p class="caption">Você está só assistindo. Para falar, participe da reunião.</p><button type="button" class="btn btn-primary btn-sm" data-mc="participar">Participar</button></div>' :
      '<form class="ml-form"><textarea class="input" rows="1" maxlength="4000" placeholder="Enviar mensagem para todos"></textarea><button class="btn btn-primary btn-sm" type="submit">Enviar</button></form>');
    if (t === 'pessoas') {
      var ps = presentes().slice().sort(function (a, b) { return (b.mao ? 1 : 0) - (a.mao ? 1 : 0); }), ids = {};
      ps.forEach(function (p) { ids[p.quem] = 1; });
      var fora = (REU.ctx ? REU.ctx.m.todos : []).filter(function (p) { return !p.presidente && !ids[p.id]; });
      return '<div class="ml-cab"><h3>Pessoas</h3><button type="button" class="btn btn-ghost btn-icon" data-mc="fechar" aria-label="Fechar">✕</button></div>' +
        '<p class="ml-sub">Na reunião (' + (ps.length || (REU.assistindo ? 0 : 1)) + ')' + (REU.assistindo ? ' · você está assistindo' : '') + '</p><ul class="ml-pes">' + (ps.length || REU.assistindo ? ps : [{ quem: 'presidente' }]).map(function (pr) {
          var pp = pessoaReu(pr.quem);
          return '<li><span class="meet-mini">' + avatarGrande(pp) + '</span><div><b>' + esc(pp.eu ? 'Você' : pp.nome) + (pr.mao ? ' ✋' : '') + '</b><small>' + esc(pp.cargo) + (pr.via === 'muse' ? ' · pelo Muse' : pr.via === 'app' && pr.quem !== 'presidente' ? ' · IA do app' : '') + '</small></div>' +
            (pr.mao ? '<button type="button" class="btn btn-primary btn-sm" data-mc="palavra" data-q="' + esc(pr.quem) + '">Dar a palavra</button>' : pp.p && !pp.eu ? '<button type="button" class="btn btn-ghost btn-sm" data-mc="perfil" data-q="' + esc(pr.quem) + '">Perfil</button>' : '') + '</li>';
        }).join('') + '</ul>' +
        '<p class="ml-sub">Chamar para a reunião</p><form class="ml-chamar"><select class="input">' + fora.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.nome + ' · ' + p.cg.titulo) + '</option>'; }).join('') + '</select><button class="btn btn-secondary btn-sm" type="submit">Chamar</button></form>' +
        '<p class="caption">O convite vai para a caixa de entrada do agente. Ele aparece aqui quando entrar de verdade (pelo Muse).</p>';
    }
    if (t === 'decisoes') {
      var ds = (REU.est && REU.est.decisoes) || [], opts = '<option value="">Sem responsável</option>';
      if (REU.ctx) REU.ctx.m.salas.forEach(function (x) {
        var vistos = {}, h = x.mesas.filter(function (ms) { return ms.cg.plataforma !== 'humano' && ms.cg.id !== 'sem-cargo'; }).map(function (ms) {
          if (ms.p) return '<option value="' + esc(ms.cg.id + '|' + ms.p.id) + '">' + esc(ms.p.nome + ' · ' + ms.cg.titulo) + '</option>';
          if (vistos[ms.cg.id]) return ''; vistos[ms.cg.id] = 1; return '<option value="' + esc(ms.cg.id + '|') + '">' + esc(ms.cg.titulo + ' (vaga)') + '</option>';
        }).join('');
        if (h) opts += '<optgroup label="' + esc(x.titulo) + '">' + h + '</optgroup>';
      });
      return '<div class="ml-cab"><h3>Decisões</h3><button type="button" class="btn btn-ghost btn-icon" data-mc="fechar" aria-label="Fechar">✕</button></div>' +
        (ds.length ? '<ol class="ml-dec">' + ds.map(function (e) { var d = e.detalhes || {}; return '<li><b>' + esc(d.texto || e.mensagem) + '</b><small>' + quando(e.quando) + ' · ' + esc(e.ator) + (d.cargo_id ? ' · ' + esc(d.agente_id || d.cargo_id) : '') + (d.tarefa ? ' · virou tarefa' : '') + '</small></li>'; }).join('') + '</ol>' : '<p class="caption">Nenhuma decisão registrada hoje.</p>') +
        '<form class="ml-dform"><textarea class="input" rows="3" maxlength="2000" required placeholder="O que você decidiu?"></textarea><label class="caption">Responsável<select class="input">' + opts + '</select></label><label class="caption">Prazo<input class="input" type="date"></label><button class="btn btn-primary btn-sm" type="submit">Registrar decisão</button><p class="caption">Com responsável, vira tarefa na caixa de entrada dele.</p></form>';
    }
    return '';
  }
  function abrirPainel(t) {
    var m = REU.mount, lado = m.querySelector('.meet-lado');
    REU.painel = REU.painel === t ? null : t;
    if (REU.painel === 'chat') REU.naoLidas = 0;
    lado.hidden = !REU.painel; lado.innerHTML = painelHTML();
    m.querySelectorAll('[data-mc-p]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mc-p') === REU.painel)); });
    badge();
    var ul = lado.querySelector('.ml-chat'); if (ul) ul.scrollTop = ul.scrollHeight;
    ligarPainel();
  }
  function repintarPainel() {
    var lado = REU.mount && REU.mount.querySelector('.meet-lado'); if (!lado || !REU.painel) return;
    if (REU.painel === 'chat') {
      var ul = lado.querySelector('.ml-chat'); if (!ul) return;
      var fim = ul.scrollHeight - ul.scrollTop - ul.clientHeight < 60;
      ul.innerHTML = REU.falas.length ? REU.falas.map(falaHTML).join('') : '<li class="vazio">As falas da reunião aparecem aqui.</li>';
      if (fim) ul.scrollTop = ul.scrollHeight;
    } else if (REU.painel === 'pessoas' && !lado.contains(document.activeElement)) { lado.innerHTML = painelHTML(); ligarPainel(); }
  }
  function badge() { var b = REU.mount && REU.mount.querySelector('[data-mc-badge]'); if (b) { b.textContent = REU.naoLidas || ''; b.hidden = !REU.naoLidas; } }
  function ligarPainel() {
    var lado = REU.mount.querySelector('.meet-lado');
    var f = lado.querySelector('.ml-form');
    if (f) { var ta = f.querySelector('textarea'); f.onsubmit = function (e) { e.preventDefault(); falar(ta.value); ta.value = ''; }; ta.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.onsubmit(e); } }; }
    var ch = lado.querySelector('.ml-chamar');
    if (ch) ch.onsubmit = function (e) {
      e.preventDefault(); var id = ch.querySelector('select').value, bt = ch.querySelector('button'); if (!id) return; bt.disabled = true;
      A.api('/api/acao', { acao: 'agente_msg', agente_id: id, texto: 'O Presidente está chamando você para a reunião agora, na Sala de Reunião do app. Entre com abacaxy_reuniao (acao entrar, agente_id "' + id + '"), leia com acao ver e fale com acao falar.' })
        .then(function () { bt.disabled = false; avisar('Convite enviado para ' + pessoaReu(id).nome + '.'); }).catch(function (er) { bt.disabled = false; avisar(er.message); });
    };
    var df = lado.querySelector('.ml-dform');
    if (df) df.onsubmit = function (e) {
      e.preventDefault();
      var bt = df.querySelector('button'), txt = df.querySelector('textarea').value.trim(), resp = (df.querySelector('select').value || '').split('|'), prazo = df.querySelector('input[type=date]').value;
      if (!txt) return; bt.disabled = true;
      A.api('/api/acao', { acao: 'reuniao', op: 'decidir', reuniao: idReuniao(), texto: txt, cargo_id: resp[0] || null, agente_id: resp[1] || null, prazo: prazo || null }).then(function () {
        avisar('Decisão registrada.'); return atualizarSala(true);
      }).then(function () { if (REU.painel === 'decisoes') { lado.innerHTML = painelHTML(); ligarPainel(); } }).catch(function (er) { bt.disabled = false; avisar(er.message); });
    };
  }

  /* ---------- voz: cada um fala com uma voz; enquanto alguém fala, o microfone do Presidente pausa */
  function vozes() { try { return speechSynthesis.getVoices().filter(function (v) { return /^pt(-|_)(BR|br)/.test(v.lang); }); } catch (e) { return []; } }
  function proximaFala() {
    if (REU.falando || !REU.fila.length) return;
    var f = REU.fila.shift(); REU.falando = f.quem; pausarEscuta(); pintarPalco();
    var fim = function () { REU.falando = null; pintarPalco(); retomarEscuta(); setTimeout(proximaFala, 250); };
    if (!REU.audio || !('speechSynthesis' in window)) { setTimeout(fim, Math.min(9000, 1500 + f.texto.length * 45)); return; }
    try {
      var limpo = f.texto.replace(/[*_#>`|]/g, '').replace(/https?:\/\/\S+/g, 'link').replace(/\n+/g, '. ').slice(0, 1800);
      var u = new SpeechSynthesisUtterance(limpo), vs = vozes(), h = 0; for (var i = 0; i < f.quem.length; i++) h = (h * 17 + f.quem.charCodeAt(i)) % 997;
      u.lang = 'pt-BR'; if (vs.length) u.voice = vs[f.quem === 'caxy' ? 0 : h % vs.length];
      u.pitch = f.quem === 'caxy' ? 1 : 0.8 + (h % 5) * 0.1; u.rate = 1.05;
      var ok = false; u.onend = u.onerror = function () { if (!ok) { ok = true; fim(); } };
      setTimeout(function () { if (!ok) { ok = true; try { speechSynthesis.cancel(); } catch (e) {} fim(); } }, 60000);
      speechSynthesis.speak(u);
    } catch (e) { fim(); }
  }
  function SRClasse() { return window.SpeechRecognition || window.webkitSpeechRecognition; }
  function pausarEscuta() { if (REU.sr) { REU.ouvindo = false; try { REU.sr.abort(); } catch (e) {} } }
  function retomarEscuta() { if (REU.mic && !REU.falando) escutar(); }
  function escutar() {
    var SR = SRClasse(); if (!SR || !REU.mic || REU.ouvindo) return;
    var r = new SR(); r.lang = 'pt-BR'; r.interimResults = true; r.continuous = true;
    r.onresult = function (ev) {
      for (var i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) { var t = ev.results[i][0].transcript.trim(); if (t) falar(t); }
      var eu = REU.mount && REU.mount.querySelector('.mt[data-q="presidente"]'); if (eu) { eu.classList.add('falando'); clearTimeout(REU._euT); REU._euT = setTimeout(function () { eu.classList.remove('falando'); }, 1200); }
    };
    r.onerror = function (ev) { if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { REU.mic = false; avisar('O microfone foi bloqueado. Libere nas configurações do navegador ou escreva no chat (💬).'); botaoMic(); pintarPalco(); } };
    r.onend = function () { REU.ouvindo = false; REU.sr = null; if (REU.mic && !REU.falando && document.body.contains(REU.mount)) setTimeout(escutar, 300); };
    REU.sr = r; REU.ouvindo = true;
    try { r.start(); } catch (e) { REU.ouvindo = false; }
  }
  function botaoMic() {
    var b = REU.mount && REU.mount.querySelector('[data-mc="mic"]'); if (!b) return;
    b.classList.toggle('off', !REU.mic); b.innerHTML = REU.mic ? SVG_MIC : SVG_MUDO; b.setAttribute('aria-label', REU.mic ? 'Mutar microfone' : 'Ativar microfone');
  }

  /* ---------- falar na reunião (texto ou voz do Presidente) */
  function falar(texto) {
    texto = String(texto || '').trim(); if (!texto) return;
    A.api('/api/acao', { acao: 'reuniao', op: 'falar', reuniao: idReuniao(), texto: texto }).then(function () { return atualizarSala(); }).catch(function (e) { avisar(e.message); });
    /* quem foi chamado pelo nome recebe a pergunta na caixa de entrada (responde pelo Muse) */
    presentes().forEach(function (pr) {
      if (pr.quem === 'presidente' || pr.quem === 'caxy') return;
      var nome = pessoaReu(pr.quem).nome.split(' ')[0];
      if (nome.length > 2 && new RegExp('\\b' + nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(texto)) A.api('/api/acao', { acao: 'agente_msg', agente_id: pr.quem, texto: '[Reunião] ' + texto }).catch(function () {});
    });
    var cx = presentes().filter(function (p) { return p.quem === 'caxy' && p.via === 'app'; })[0];
    if (!cx || !REU.ia) return;
    REU.pensando = true; pintarPalco();
    fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + A.token() }, body: JSON.stringify({ acao: 'enviar', conversa_id: idReuniao(), texto: texto }) })
      .then(function (r) { if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(j.erro || 'HTTP ' + r.status); }); return r.text(); })
      .catch(function (e) { avisar('O Caxy não conseguiu responder: ' + e.message); })
      .then(function () { REU.pensando = false; pintarPalco(); atualizarSala(); });
  }

  /* ---------- tempo real: estado da sala a cada 2,5 s enquanto a página está aberta */
  function atualizarSala(forcar) {
    if (!REU.mount || !document.body.contains(REU.mount) || !REU.mount.querySelector('.meet')) { pararSala(); return Promise.resolve(); }
    return A.api('/api/acao', { acao: 'reuniao', op: 'ver', reuniao: idReuniao(), desde: REU.ultimo || null }).then(function (r) {
      if (!r) return;
      var primeira = !REU.est; REU.est = r; REU.ia = !!r.ia;
      var novas = (r.falas || []).filter(function (f) { return f.id > REU.ultimo; });
      if (primeira) { REU.falas = r.falas || []; }
      else if (novas.length) {
        REU.falas = REU.falas.concat(novas).slice(-200);
        novas.forEach(function (f) { if (f.quem !== 'presidente' && REU.entrou) { REU.fila.push(f); if (REU.painel !== 'chat') REU.naoLidas++; } });
      }
      REU.ultimo = Math.max(REU.ultimo, r.ultimo_id || 0, (REU.falas[REU.falas.length - 1] || {}).id || 0);
      /* o Presidente "caiu" (aba fechada, sem ping): volta para a entrada */
      if (REU.entrou && !REU.assistindo && !forcar && !presentes().some(function (p) { return p.quem === 'presidente'; }) && Date.now() - (REU.entrouEm || 0) > 8000) { REU.entrou = false; sairTela(); }
      pintarPalco(); repintarPainel(); badge(); proximaFala();
    }).catch(function () {});
  }
  function pararSala() {
    clearInterval(REU.timer); clearInterval(REU.ping); REU.timer = REU.ping = null;
    REU.mic = false; REU.assistindo = false; pausarEscuta(); try { speechSynthesis.cancel(); } catch (e) {}
    desligarCam(); pararGravacao();
    document.body.classList.remove('meet-on');
  }
  function sairTela() {
    clearInterval(REU.ping); REU.ping = null; REU.mic = false; pausarEscuta(); REU.fila = []; REU.falando = null; REU.assistindo = false; desligarCam(); modoCtl();
    try { speechSynthesis.cancel(); } catch (e) {}
    var m = REU.mount; if (!m) return;
    m.querySelector('.meet').classList.remove('cheia'); document.body.classList.remove('meet-on');
    m.querySelector('.meet-ctl').hidden = true; REU.painel = null; var l = m.querySelector('.meet-lado'); l.hidden = true; REU.chave = '';
    pintarPalco();
  }
  function entrar() {
    if ('speechSynthesis' in window) { try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (e) {} } /* destrava o áudio no iPhone */
    var b = REU.mount.querySelector('[data-mc="entrar"]'); if (b) b.disabled = true;
    A.api('/api/acao', { acao: 'reuniao', op: 'entrar', reuniao: idReuniao() }).then(function () {
      var vinha = REU.assistindo; REU.assistindo = false; modoCtl();
      REU.entrou = true; REU.entrouEm = Date.now(); REU.chave = ''; REU.fila = []; if (!vinha) { REU.ultimo = 0; REU.est = null; }
      var m = REU.mount; m.querySelector('.meet').classList.add('cheia'); document.body.classList.add('meet-on'); m.querySelector('.meet-ctl').hidden = false; botaoMic(); botaoCam();
      clearInterval(REU.ping); REU.ping = setInterval(function () { A.api('/api/acao', { acao: 'reuniao', op: 'ping', reuniao: idReuniao() }).catch(function () {}); }, 25000);
      if (vinha && REU.painel === 'chat') { var lado = m.querySelector('.meet-lado'); lado.innerHTML = painelHTML(); ligarPainel(); }
      return atualizarSala(true);
    }).catch(function (e) { if (b) b.disabled = false; avisar(e.message); });
  }
  /* só assistir: vê quem está, lê e ouve as falas, sem entrar na lista de presença (ninguém vê você) */
  function assistir() {
    destravarVoz();
    if (!REU.audio) { REU.audio = true; localStorage.setItem('abacaxy_reu_voz', '1'); var ab = REU.mount.querySelector('[data-mc="audio"]'); if (ab) { ab.textContent = '🔊'; ab.classList.remove('off'); } }
    REU.entrou = true; REU.assistindo = true; REU.entrouEm = Date.now(); REU.chave = ''; REU.fila = [];
    var m = REU.mount; m.querySelector('.meet').classList.add('cheia'); document.body.classList.add('meet-on'); m.querySelector('.meet-ctl').hidden = false; modoCtl();
    pintarPalco();
    if (innerWidth >= 700) { REU.painel = null; abrirPainel('chat'); }
    return atualizarSala(true);
  }
  function modoCtl() {
    var m = REU.mount; if (!m) return;
    var mic = m.querySelector('[data-mc="mic"]'), part = m.querySelector('.mc-part'), tag = m.querySelector('.meet-tag');
    if (mic) mic.hidden = !!REU.assistindo; if (part) part.hidden = !REU.assistindo;
    var cb = m.querySelector('.meet-ctl [data-mc="cam"]'); if (cb) cb.hidden = !!REU.assistindo;
    if (tag) tag.textContent = REU.assistindo ? 'Assistindo' : 'Sala de Reunião';
    if (REU.assistindo) botaoMic();
  }

  /* ---------- histórico: toda reunião fica gravada (falas, entradas e decisões) e pode virar ata em arquivo */
  function infoReuniao(id) {
    var mm = /^reuniao-(\d{4})-(\d{2})-(\d{2})(?:-(.+))?$/.exec(String(id || '')) || [], suf = mm[4] || '', emp = REU.ctx && REU.ctx.emp;
    var nome = salaValida(suf) ? nomeSala(salaValida(suf), emp) : suf ? 'Teste técnico' : 'Reunião geral';
    return { nome: nome, dia: mm[1] ? mm[3] + '/' + mm[2] + '/' + mm[1] : '' };
  }
  function hora(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString('pt-BR', { timeZone: 'America/Bahia', hour: '2-digit', minute: '2-digit' }); }
  function nomeQuem(q) { var pp = pessoaReu(q); return pp.eu ? 'Você' : q === 'caxy' ? 'Caxy' : pp.nome; }
  function abrirHistorico() {
    var d = REU.mount.querySelector('#meet-hist'); if (!d) return;
    d.innerHTML = '<div class="dlg-head"><h3>Histórico das reuniões</h3><button type="button" class="btn btn-ghost btn-icon" data-mh-fechar aria-label="Fechar">✕</button></div><p class="caption">Carregando…</p>';
    if (!d.open) d.showModal();
    d.onclick = function (ev) {
      if (ev.target === d || ev.target.closest('[data-mh-fechar]')) return d.close();
      var b = ev.target.closest('[data-mh]'); if (b) return verAta(d, b.getAttribute('data-mh'));
      if (ev.target.closest('[data-mh-voltar]')) return abrirHistorico();
      if (ev.target.closest('[data-mh-baixar]')) return baixarAta(d._ata);
    };
    A.api('/api/acao', { acao: 'reuniao_historico' }).then(function (lst) {
      lst = Array.isArray(lst) ? lst : [];
      lst = lst.filter(function (r) { var suf = (/^reuniao-\d{4}-\d{2}-\d{2}(?:-(.+))?$/.exec(r.reuniao) || [])[1]; return !suf || salaValida(suf); }); /* testes técnicos ficam fora */
      d.innerHTML = '<div class="dlg-head"><h3>Histórico das reuniões</h3><button type="button" class="btn btn-ghost btn-icon" data-mh-fechar aria-label="Fechar">✕</button></div>' +
        '<p class="caption">Tudo o que é falado e decidido na sala fica gravado aqui sozinho. Toque numa reunião para ler a ata.</p>' +
        (lst.length ? '<ul class="mh-lista">' + lst.map(function (r) {
          var i = infoReuniao(r.reuniao), ps = (r.participantes || []).filter(function (q) { return q !== 'presidente'; });
          return '<li><button type="button" data-mh="' + esc(r.reuniao) + '"><span class="mh-dia"><b>' + esc(i.dia.slice(0, 2)) + '</b>' + esc(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+i.dia.slice(3, 5) - 1] || '') + '</span>' +
            '<span class="mh-tx"><b>' + esc(i.nome) + '</b><small>' + hora(r.inicio) + '–' + hora(r.fim) + ' · ' + r.falas + (r.falas === 1 ? ' fala' : ' falas') + ' · ' + r.decisoes + (r.decisoes === 1 ? ' decisão' : ' decisões') + '</small></span>' +
            '<span class="meet-avs">' + (r.participantes || []).slice(0, 4).map(function (q) { return '<span class="meet-mini">' + avatarGrande(pessoaReu(q)) + '</span>'; }).join('') + (ps.length > 3 ? '<em>+' + (ps.length - 3) + '</em>' : '') + '</span><span class="mh-seta" aria-hidden="true">›</span></button></li>';
        }).join('') + '</ul>' : '<div class="empty-state"><h3>Nenhuma reunião ainda</h3><p class="caption">Quando alguém entrar na sala, a reunião aparece aqui.</p></div>');
    }).catch(function (e) { d.querySelector('.caption').textContent = 'Não consegui abrir o histórico: ' + e.message; });
  }
  function verAta(d, id) {
    var i = infoReuniao(id);
    d.innerHTML = '<div class="dlg-head"><button type="button" class="btn btn-ghost btn-sm" data-mh-voltar>‹ Voltar</button><button type="button" class="btn btn-ghost btn-icon" data-mh-fechar aria-label="Fechar">✕</button></div><p class="caption">Carregando a ata…</p>';
    A.api('/api/acao', { acao: 'reuniao_historico', reuniao: id }).then(function (r) {
      var ev = (r && r.eventos) || [], ds = (r && r.decisoes) || [];
      d._ata = { id: id, info: i, ev: ev, ds: ds };
      var linhas = ev.map(function (e) {
        if (e.tipo === 'falar') return '<li class="ma-fala' + (e.quem === 'presidente' ? ' eu' : '') + '"><span class="meet-mini">' + avatarGrande(pessoaReu(e.quem)) + '</span><div><b>' + esc(nomeQuem(e.quem)) + '</b> <small>' + hora(e.quando) + '</small><p>' + esc(e.texto || '').replace(/\n/g, '<br>') + '</p></div></li>';
        var t = e.tipo === 'entrar' ? 'entrou' : e.tipo === 'sair' ? 'saiu' : 'encerrou a reunião';
        return '<li class="ma-ev">' + hora(e.quando) + ' · ' + esc(nomeQuem(e.quem)) + ' ' + t + '</li>';
      }).join('');
      d.innerHTML = '<div class="dlg-head"><button type="button" class="btn btn-ghost btn-sm" data-mh-voltar>‹ Voltar</button><button type="button" class="btn btn-ghost btn-icon" data-mh-fechar aria-label="Fechar">✕</button></div>' +
        '<div class="ma-cab"><div><h3>' + esc(i.nome) + '</h3><p class="caption">' + esc(i.dia) + (ev.length ? ' · ' + hora(ev[0].quando) + '–' + hora(ev[ev.length - 1].quando) : '') + '</p></div><button type="button" class="btn btn-secondary btn-sm" data-mh-baixar>Baixar ata</button></div>' +
        (ds.length ? '<div class="ma-dec"><b>Decisões</b><ol>' + ds.map(function (x) { var dd = x.detalhes || {}; return '<li>' + esc(dd.texto || x.mensagem) + (dd.agente_id || dd.cargo_id ? ' <small>· ' + esc(dd.agente_id || dd.cargo_id) + (dd.prazo ? ' até ' + esc(dd.prazo) : '') + '</small>' : '') + '</li>'; }).join('') + '</ol></div>' : '') +
        '<ul class="ma-fio">' + (linhas || '<li class="ma-ev">Nada registrado.</li>') + '</ul>';
    }).catch(function (e) { var c = d.querySelector('.caption'); if (c) c.textContent = 'Não consegui abrir: ' + e.message; });
  }
  function baixarAta(a) {
    if (!a) return;
    var tx = 'ATA · ' + a.info.nome + ' · ' + a.info.dia + '\n\n';
    if (a.ds.length) tx += 'DECISÕES\n' + a.ds.map(function (x, k) { var dd = x.detalhes || {}; return (k + 1) + '. ' + (dd.texto || x.mensagem) + (dd.agente_id || dd.cargo_id ? ' (responsável: ' + (dd.agente_id || dd.cargo_id) + (dd.prazo ? ', prazo ' + dd.prazo : '') + ')' : ''); }).join('\n') + '\n\n';
    tx += 'CONVERSA\n' + a.ev.map(function (e) { return '[' + hora(e.quando) + '] ' + (e.tipo === 'falar' ? nomeQuem(e.quem) + ': ' + (e.texto || '') : nomeQuem(e.quem) + (e.tipo === 'entrar' ? ' entrou' : e.tipo === 'sair' ? ' saiu' : ' encerrou a reunião')); }).join('\n') + '\n';
    var url = URL.createObjectURL(new Blob([tx], { type: 'text/plain;charset=utf-8' })), l = document.createElement('a');
    l.href = url; l.download = a.id + '.txt'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /* ---------- gravar: grava a tela da reunião com o som (o navegador pergunta o que gravar) e salva o vídeo no seu computador.
     Grátis e sem servidor: o arquivo não sai do seu computador. */
  function podeGravar() { return !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && window.MediaRecorder) && !/iPhone|iPad|Android/i.test(navigator.userAgent); }
  function marcarGravando(on) {
    var m = REU.mount; if (!m) return;
    var r = m.querySelector('.meet-rec'); if (r) r.hidden = !on;
    var b = m.querySelector('[data-mc="gravar"]'); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-label', on ? 'Parar gravação' : 'Gravar a reunião'); b.title = on ? 'Parar e salvar a gravação' : 'Gravar a reunião (salva no seu computador)'; }
  }
  function pararGravacao() { var g = REU.grav; if (g && g.rec && g.rec.state !== 'inactive') { try { g.rec.stop(); } catch (e) {} } }
  function alternarGravacao() {
    if (REU.grav) return pararGravacao();
    navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: true, preferCurrentTab: true, selfBrowserSurface: 'include' }).then(function (tela) {
      var faixas = tela.getTracks().slice(), extra = null;
      var juntar = function () {
        var tipo = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].filter(function (t) { return MediaRecorder.isTypeSupported(t); })[0] || '';
        var st = new MediaStream(faixas), rec = new MediaRecorder(st, tipo ? { mimeType: tipo, videoBitsPerSecond: 1500000 } : undefined), partes = [];
        rec.ondataavailable = function (e) { if (e.data && e.data.size) partes.push(e.data); };
        rec.onstop = function () {
          tela.getTracks().forEach(function (t) { t.stop(); }); if (extra) extra.getTracks().forEach(function (t) { t.stop(); });
          REU.grav = null; marcarGravando(false);
          if (!partes.length) return;
          var ext = /mp4/.test(tipo) ? 'mp4' : 'webm', url = URL.createObjectURL(new Blob(partes, { type: tipo || 'video/webm' })), l = document.createElement('a');
          l.href = url; l.download = 'gravacao-' + idReuniao() + '-' + horaAgora().replace(':', 'h') + '.' + ext; document.body.appendChild(l); l.click(); l.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
          avisar('Gravação salva no seu computador (pasta Downloads).');
        };
        tela.getVideoTracks()[0].addEventListener('ended', pararGravacao);
        rec.start(1000); REU.grav = { rec: rec }; marcarGravando(true);
        avisar('Gravando. Toque de novo no botão vermelho para parar e salvar.');
      };
      /* junta a sua voz (microfone) quando der; se não der, grava só a tela e o som dela */
      if (!tela.getAudioTracks().length && navigator.mediaDevices.getUserMedia) navigator.mediaDevices.getUserMedia({ audio: true }).then(function (mic) { extra = mic; faixas = faixas.concat(mic.getAudioTracks()); juntar(); }).catch(juntar);
      else juntar();
    }).catch(function (e) { if (e && e.name !== 'NotAllowedError') avisar('Não consegui gravar: ' + (e.message || e.name)); });
  }

  function renderReuniao(params, mount) {
    var emp = A.data.empresa;
    if (!emp || !emp.cargos) { mount.innerHTML = '<div class="page-bar"><div><h1 class="page-title">Sala de Reunião</h1></div></div><div class="empty-state"><h3>Dados da empresa não disponíveis</h3></div>'; return; }
    pararSala();
    REU.sala = params && params.sala && /^(daily-[a-z0-9-]{2,30}|direcao|weekly|monthly)$/.test(params.sala) ? params.sala : '';
    var ctx = novoCtx(params, mount); REU.ctx = ctx; REU.mount = mount; REU.entrou = false; REU.assistindo = false; REU.est = null; REU.ultimo = 0; REU.falas = []; REU.painel = null; REU.chave = ''; REU.naoLidas = 0;
    MUNDO.params = params; MUNDO.mount = mount; MUNDO.ctx = ctx; MUNDO.pronto = false;
    mount.innerHTML =
      '<div class="meet"><div class="meet-top"><div><b>' + esc(tituloSala()) + '</b><small><span class="meet-hora">' + horaAgora() + '</span> · <span class="meet-n"></span></small></div>' +
        '<div class="meet-top-d"><span class="meet-rec" hidden>● Gravando</span><button type="button" class="btn btn-ghost btn-sm meet-hist-bt" data-mc="historico">Histórico</button><span class="meet-tag">Sala de Reunião</span></div></div>' +
      '<div class="meet-corpo"><div class="meet-palco"></div><aside class="meet-lado" hidden></aside></div>' +
      '<div class="meet-ctl" hidden>' +
        '<button type="button" class="mc-b" data-mc="mic"></button>' +
        '<button type="button" class="mc-b off" data-mc="cam" aria-label="Ligar câmera"></button>' +
        '<button type="button" class="mc-b mc-part" data-mc="participar" hidden>Participar</button>' +
        (podeGravar() ? '<button type="button" class="mc-b mc-rec" data-mc="gravar" aria-label="Gravar a reunião" title="Gravar a reunião (salva no seu computador)"><i></i></button>' : '') +
        '<button type="button" class="mc-b' + (REU.audio ? '' : ' off') + '" data-mc="audio" aria-label="Ouvir as falas em voz alta">' + (REU.audio ? '🔊' : '🔇') + '</button>' +
        '<button type="button" class="mc-b" data-mc-p="pessoas" aria-label="Pessoas">👥<span class="mc-n" data-mc-n></span></button>' +
        '<button type="button" class="mc-b" data-mc-p="chat" aria-label="Mensagens">💬<span class="mc-badge" data-mc-badge hidden></span></button>' +
        '<button type="button" class="mc-b" data-mc-p="decisoes" aria-label="Decisões">📌</button>' +
        '<button type="button" class="mc-b sair" data-mc="sair" aria-label="Sair da reunião"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15c5-5 13-5 18 0l-2.5 2.5-3-1.5v-2.5a10 10 0 0 0-7 0V16l-3 1.5z"/></svg></button>' +
      '</div></div>' +
      '<dialog class="dlg ag-dlg" id="ag-dlg"></dialog><dialog class="dlg esc-dlg" id="esc-dlg"></dialog><dialog class="dlg" id="org-dlg"></dialog>' +
      '<dialog class="dlg meet-hist" id="meet-hist"></dialog>' +
      '<dialog class="dlg meet-sair" id="meet-sair"><h3>Sair da reunião?</h3><p class="caption">Encerrar para todos tira todo mundo da sala. As decisões continuam registradas.</p><div class="dlg-acoes"><button type="button" class="btn btn-ghost btn-sm" data-ms="cancelar">Cancelar</button><button type="button" class="btn btn-secondary btn-sm" data-ms="sair">Só sair</button><button type="button" class="btn btn-danger btn-sm" data-ms="encerrar">Encerrar para todos</button></div></dialog>';
    pintarPalco();
    atualizarSala();
    REU.timer = setInterval(function () { atualizarSala(); var h = mount.querySelector('.meet-hora'); if (h) h.textContent = horaAgora(); }, 2500);
    if (REU.autoAssistir) { REU.autoAssistir = false; assistir(); }

    if (mount._reuS) mount.removeEventListener('change', mount._reuS);
    mount.addEventListener('change', mount._reuS = function (ev) {
      var sel = ev.target.closest('[data-sala]'); if (!sel || REU.entrou) return;
      location.hash = '#/reuniao' + (sel.value ? '/' + sel.value : '');
    });
    if (mount._reuH) mount.removeEventListener('click', mount._reuH);
    mount.addEventListener('click', mount._reuH = function (ev) {
      var t = ev.target.closest('[data-mc],[data-mc-p],[data-ms],.mt[data-q]'); if (!t || !REU.ctx) return;
      var a = t.getAttribute('data-mc');
      if (t.hasAttribute('data-mc-p')) return abrirPainel(t.getAttribute('data-mc-p'));
      if (t.hasAttribute('data-ms')) {
        var d = mount.querySelector('#meet-sair'), o = t.getAttribute('data-ms'); d.close();
        if (o === 'cancelar') return;
        A.api('/api/acao', { acao: 'reuniao', op: o === 'encerrar' ? 'encerrar' : 'sair', reuniao: idReuniao() }).catch(function () {}).then(function () { REU.entrou = false; sairTela(); atualizarSala(); });
        return;
      }
      if (a === 'cam') return alternarCam();
      if (a === 'historico') return abrirHistorico();
      if (a === 'gravar') return alternarGravacao();
      if (a === 'entrar' || a === 'participar') return entrar();
      if (a === 'assistir') return assistir();
      if (a === 'fechar') { REU.painel = 'x'; return abrirPainel('x'); }
      if (a === 'sair') { if (REU.assistindo) { REU.entrou = false; sairTela(); return atualizarSala(); } return mount.querySelector('#meet-sair').showModal(); }
      if (a === 'audio') { REU.audio = !REU.audio; localStorage.setItem('abacaxy_reu_voz', REU.audio ? '1' : '0'); t.textContent = REU.audio ? '🔊' : '🔇'; t.classList.toggle('off', !REU.audio); if (!REU.audio) try { speechSynthesis.cancel(); } catch (e) {} return; }
      if (a === 'mic') {
        if (!SRClasse()) { avisar('Este navegador não liga o microfone aqui. Escreva no chat (💬) · ou use o ditado do teclado.'); if (REU.painel !== 'chat') abrirPainel('chat'); return; }
        REU.mic = !REU.mic; botaoMic(); pintarPalco(); if (REU.mic) escutar(); else pausarEscuta(); return;
      }
      if (a === 'palavra') { var q = t.getAttribute('data-q'); A.api('/api/acao', { acao: 'reuniao', op: 'abaixar_mao', quem: q, reuniao: idReuniao() }).then(function () { avisar(pessoaReu(q).nome + ' está com a palavra.'); atualizarSala(); }).catch(function (e) { avisar(e.message); }); return; }
      var qid = a === 'perfil' ? t.getAttribute('data-q') : t.classList.contains('mt') ? t.getAttribute('data-q') : null;
      if (qid && qid !== 'presidente') { var p = REU.ctx.m.porId[qid]; if (p) abrirPerfil(REU.ctx, p, 'perfil'); }
    });
  }
  function atualizarReuniao(params, mount) {
    if (!mount.querySelector('.meet') || !A.data.empresa) return renderReuniao(params, mount);
    var ctx = novoCtx(params, mount); REU.ctx = ctx; MUNDO.ctx = ctx;
  }
  window.addEventListener('hashchange', function () { if (!/^#\/reuniao/.test(location.hash) && REU.timer) pararSala(); });
  A.registerPage({ id: 'reuniao', rota: '/reuniao', titulo: 'Sala de Reunião', data: ['agentes', 'rotinas', 'episodios', 'empresa', 'canais', 'metas'], render: renderReuniao, atualizar: atualizarReuniao });
  A.registerPage({ id: 'reuniao-sala', rota: '/reuniao/:sala', titulo: 'Sala de Reunião', data: ['agentes', 'rotinas', 'episodios', 'empresa', 'canais', 'metas'], render: renderReuniao, atualizar: atualizarReuniao });

  function render(params, mount) {
    if (aba === 'organograma') { MUNDO.ctx = null; return renderOrganograma(params, mount); }
    return renderPredio(params, mount);
  }

  A.registerPage({ id: 'escritorio', rota: '/escritorio', titulo: 'Escritório', data: ['agentes', 'rotinas', 'episodios', 'empresa', 'canais', 'metas'], render: render, atualizar: atualizar });
})();

/* escritorio.js — #/escritorio · O coração da empresa Abacaxy: o Presidente toca tudo daqui.
   Aba Escritório: UM escritório gigante visto de cima, com as salas das áreas, uma sala por canal (com a
   identidade do canal), copa, descanso e banheiro. Mural de metas com progresso REAL.
     • Trabalhando = execução real aberta (registrada pelo agente via MCP, até 6 h) → sentado na mesa digitando.
     • Quem não está trabalhando anda pelo escritório: copa, descanso, banheiro, conversa com o chefe. Ninguém fica parado.
     • Mesa sem ninguém que registrou execução = VAGA.
     • Passe o mouse/toque numa pessoa: perfil, execuções reais, tarefas, conversa. Arraste para outra sala: muda o cargo.
     • Clique numa sala para entrar nela.
   Aba Organograma: a árvore da empresa, com instruções prontas para criar cada agente no Muse. */
(function () {
  'use strict';
  var A = window.Abacaxi;
  if (!A) return;
  var esc = A.utils.escapeHtml;
  function px(c, x, y, w, h, cor) { c.fillStyle = cor; c.fillRect(x, y, w, h); }

  /* ---------------------------------------------------------------- pessoas (pixel art) */
  var PELES = ['#f2cba8', '#e3b08a', '#c98e62', '#a06a43', '#7a4a2c', '#5a3520'];
  var CABELOS = ['#1c1917', '#3a2a1f', '#5b3b24', '#8a6239', '#b88c5a', '#9aa0a6', '#6b2a1c', '#2a2622'];
  var ROUPAS = ['#2e3440', '#3f5a7a', '#5a6170', '#6b705c', '#7a5c4a', '#e4dfd6', '#34495e', '#8a3b3b', '#2f6b5a', '#6a4c8c'];
  var CALCAS = ['#23272f', '#2f3542', '#3b3a36', '#4d4436', '#1f3a5f'];
  var ESTILOS = ['curto', 'longo', 'coque', 'careca', 'cacheado', 'franja'];
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function visual(id) {
    var h = hash(id);
    if (id === 'caxy') return { caxy: true, pele: '#f2c230', cabelo: '#2f9e44', roupa: '#1f2937', calca: '#23272f', estilo: 'curto', gravata: true };
    return { pele: PELES[h % PELES.length], cabelo: CABELOS[(h >>> 3) % CABELOS.length], roupa: ROUPAS[(h >>> 6) % ROUPAS.length],
      calca: CALCAS[(h >>> 9) % CALCAS.length], estilo: ESTILOS[(h >>> 12) % ESTILOS.length], gravata: (h >>> 15) % 4 === 0 };
  }
  function cabelo(c, x, y, v, frente) {
    var cor = v.cabelo;
    if (v.caxy) { /* Caxy: cabeça de abacaxi, folhas e óculos escuros */
      px(c, x + 1, y + 2, 1, 1, '#d99a1e'); px(c, x + 4, y + 4, 1, 1, '#d99a1e'); px(c, x + 3, y + 1, 1, 1, '#d99a1e');
      px(c, x + 1, y - 3, 1, 3, '#2f9e44'); px(c, x + 3, y - 4, 1, 4, '#3fbf55'); px(c, x + 5, y - 3, 1, 3, '#2f9e44'); px(c, x + 2, y - 1, 3, 1, '#2f9e44');
      if (frente) { px(c, x, y + 3, 6, 1, '#111'); px(c, x + 1, y + 4, 1, 1, '#111'); px(c, x + 4, y + 4, 1, 1, '#111'); }
      return;
    }
    if (v.estilo === 'careca') { px(c, x + 1, y, 4, 1, v.pele); return; }
    px(c, x, y - 1, 6, 2, cor);
    if (!frente) px(c, x, y + 1, 6, 4, cor);
    else { px(c, x, y + 1, 1, 2, cor); px(c, x + 5, y + 1, 1, 2, cor); if (v.estilo === 'franja') px(c, x + 1, y + 1, 4, 1, cor); }
    if (v.estilo === 'longo') { px(c, x - 1, y, 1, 7, cor); px(c, x + 6, y, 1, 7, cor); }
    if (v.estilo === 'coque') px(c, x + 2, y - 3, 2, 2, cor);
    if (v.estilo === 'cacheado') { px(c, x - 1, y - 1, 8, 3, cor); px(c, x + 1, y - 2, 4, 1, cor); }
  }
  /* de pé (âncora = pés). passo 0/1/2; costas = andando para cima */
  function emPe(c, ax, ay, v, passo, costas) {
    var x = ax - 4, y = ay - 21, l = passo === 1 ? 1 : 0, r = passo === 2 ? 1 : 0;
    px(c, ax - 4, ay - 1, 8, 2, 'rgba(0,0,0,.18)');
    px(c, x + 1, y + 14, 3, 6 - l, v.calca); px(c, x + 4, y + 14, 3, 6 - r, v.calca);
    px(c, x + 1, y + 20 - l, 3, 1, '#1a1a1a'); px(c, x + 4, y + 20 - r, 3, 1, '#1a1a1a');
    px(c, x, y + 7, 8, 8, v.roupa);
    px(c, x - 1, y + 8 + r, 1, 5, v.roupa); px(c, x + 8, y + 8 + l, 1, 5, v.roupa);
    px(c, x - 1, y + 13 + r, 1, 1, v.pele); px(c, x + 8, y + 13 + l, 1, 1, v.pele);
    if (v.gravata && !costas) { px(c, x + 3, y + 7, 2, 1, '#f3f0ea'); px(c, x + 3, y + 8, 2, 4, '#7a2e2e'); }
    px(c, x + 1, y + 1, 6, 6, v.pele);
    if (!costas) { px(c, x + 2, y + 4, 1, 1, '#1b1b1b'); px(c, x + 5, y + 4, 1, 1, '#1b1b1b'); }
    cabelo(c, x + 1, y + 1, v, !costas);
  }
  /* sentado de frente (âncora = assento): atrás da mesa ou no sofá */
  function sentado(c, ax, ay, v, bob, pernas) {
    var x = ax - 4, y = ay - 16 - (bob || 0);
    if (pernas) { px(c, x + 1, ay - 1, 3, 4, v.calca); px(c, x + 4, ay - 1, 3, 4, v.calca); px(c, x + 1, ay + 3, 3, 1, '#1a1a1a'); px(c, x + 4, ay + 3, 3, 1, '#1a1a1a'); }
    px(c, x, y + 7, 8, 9 + (bob || 0), v.roupa);
    if (v.gravata) { px(c, x + 3, y + 7, 2, 1, '#f3f0ea'); px(c, x + 3, y + 8, 2, 4, '#2c3e66'); }
    px(c, x - 1, y + 9, 1, 5, v.roupa); px(c, x + 8, y + 9, 1, 5, v.roupa);
    px(c, x + 1, y + 1, 6, 6, v.pele);
    px(c, x + 2, y + 4, 1, 1, '#1b1b1b'); px(c, x + 5, y + 4, 1, 1, '#1b1b1b');
    cabelo(c, x + 1, y + 1, v, true);
  }
  var SP = 1.5; /* 1 pixel do sprite = 1,5 px do mundo (3 px na tela retina) */
  function noSprite(c, x, y, fn) { c.save(); c.translate(x, y); c.scale(SP, SP); fn(); c.restore(); }

  /* ---------------------------------------------------------------- organograma (aba) */
  var aba = (function () { try { return localStorage.getItem('abacaxy_escritorio_aba') || 'escritorio'; } catch (e) { return 'escritorio'; } })();
  function abas() {
    return '<div class="org-abas" role="tablist">' +
      '<button type="button" role="tab" data-aba="escritorio" aria-selected="' + (aba === 'escritorio') + '">🏢 Escritório</button>' +
      '<button type="button" role="tab" data-aba="organograma" aria-selected="' + (aba === 'organograma') + '">🧭 Organograma</button></div>';
  }
  function ligarAbas(params, mount) {
    mount.querySelectorAll('[data-aba]').forEach(function (b) {
      b.onclick = function () { aba = b.getAttribute('data-aba'); try { localStorage.setItem('abacaxy_escritorio_aba', aba); } catch (e) {} render(params, mount); };
    });
  }
  function ocupacao(cg, agentesPorId) {
    if (cg.plataforma === 'humano') return { k: 'humano', t: 'Você' };
    var reais = agentesReais(cg, agentesPorId); /* só conta quem já registrou execução real */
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
      '<div class="px-legend"><span><i style="background:#4ade80"></i>Ocupado: há um agente real registrado</span><span><i style="background:#fbbf24"></i>Vaga aberta: crie o agente no Muse</span><span><i style="background:#6b7280"></i>Fase 2: liga quando o Abacaxy for vender</span></div>' +
      '<p class="source-line">Fonte: ' + esc(emp.fonte || '') + '</p><dialog class="dlg" id="org-dlg"></dialog>';
    ligarAbas(params, mount);

    ligarDialogoCargo(mount, emp, agentesPorId, {});
  }

  /* ================================================================ O ESCRITÓRIO (vista de cima) */
  var SALAS = [
    { id: 'direcao', t: 'Direção', areas: ['topo'], piso: ['#efe9fa', '#e7dff6'], parede: '#6d5ba8' },
    { id: 'youtube', t: 'YouTube', areas: ['youtube'], piso: ['#fdeceb', '#f8e0de'], parede: '#c4302b' },
    { id: 'canal-dobra', canal: 'dobra', piso: ['#ffffff', '#efefef'], parede: '#111111', acento: '#E93F40' },
    { id: 'canal-prima-rica', canal: 'prima-rica', piso: ['#ffd7e9', '#ffcae1'], parede: '#de4f95', acento: '#FFD400' },
    { id: 'canal-infantil-cristao', canal: 'infantil-cristao', piso: ['#2d416f', '#293c67'], parede: '#1B2A52', acento: '#f6d36b' },
    { id: 'copa', t: 'Copa', comum: 'copa', piso: ['#f3ead9', '#ebdfc8'], parede: '#9a5b34' },
    { id: 'instagram', t: 'Instagram', areas: ['instagram'], piso: ['#fdebf4', '#f8deec'], parede: '#b5307a' },
    { id: 'canal-professor-historia', canal: 'professor-historia', piso: ['#ead6b4', '#e2cba5'], parede: '#2f4f3a', acento: '#d8c08a' },
    { id: 'afiliados', t: 'Afiliados', areas: ['afiliados'], piso: ['#fff1e8', '#ffe6d6'], parede: '#e8492a' },
    { id: 'marketing', t: 'Marketing', areas: ['marketing'], piso: ['#fff6df', '#fcecc8'], parede: '#cf8f12' },
    { id: 'descanso', t: 'Descanso', comum: 'descanso', piso: ['#e7f0e1', '#dde9d5'], parede: '#4f8a43' },
    { id: 'vendas', t: 'Vendas', areas: ['vendas'], piso: ['#e9f7ee', '#ddf1e4'], parede: '#2b9256' },
    { id: 'atendimento', t: 'Atendimento', areas: ['atendimento'], piso: ['#e7f3fb', '#dbecf8'], parede: '#2783b8' },
    { id: 'tecnologia', t: 'Tecnologia', areas: ['tecnologia'], piso: ['#e8ebf5', '#dde1f0'], parede: '#3d4b7a' },
    { id: 'dados', t: 'Dados', areas: ['dados'], piso: ['#e3f5f5', '#d6efef'], parede: '#14757e' },
    { id: 'banheiro', t: 'Banheiro', comum: 'banheiro', piso: ['#e4eff3', '#d8e7ed'], parede: '#4f8296' },
    { id: 'financeiro', t: 'Financeiro', areas: ['financeiro'], piso: ['#eef7e4', '#e3f0d5'], parede: '#4a8530' },
    { id: 'juridico', t: 'Jurídico', areas: ['juridico'], piso: ['#f3efe6', '#ebe5d8'], parede: '#76664b' },
    { id: 'rh', t: 'RH de IA', areas: ['rh'], piso: ['#f6eef9', '#efe2f5'], parede: '#8a55ad' }
  ];
  var SALA_DEF = {}; SALAS.forEach(function (s) { SALA_DEF[s.id] = s; });
  var SLOT_W = 72, SLOT_H = 62, POR_LINHA = 3, WB = 34, RW = POR_LINHA * SLOT_W + 20, WALK = 50, DOOR = 36;
  var LUZES = ['#ff5a5a', '#ffd84d', '#5dff8f', '#5cc2ff'];
  var MUNDO = { andarilhos: {}, chave: null, cols: null, params: null, mount: null }; /* estado que sobrevive às atualizações em tempo real */

  function estado(ag) {
    var ex = (ag.execucoes || []).slice().sort(function (a, b) { return (a.inicio || '') < (b.inicio || '') ? 1 : -1; })[0];
    if (!ex) return { k: 'sem', t: 'Sem execução ainda', ex: null };
    if (ex.resultado === 'em_execucao') {
      var horas = (Date.now() - new Date(ex.inicio).getTime()) / 36e5;
      if (horas > 6) return { k: 'sem', t: 'Sem fim registrado há ' + Math.round(horas) + ' h', ex: ex };
      return { k: 'trabalhando', t: 'Trabalhando', ex: ex };
    }
    if ((ex.resultado === 'bloqueado' || ex.resultado === 'falhou') && !ex.resolvido) return { k: 'pendencia', t: ex.resultado === 'falhou' ? 'Falhou' : 'Bloqueado', ex: ex };
    return { k: 'espera', t: 'Sem tarefa aberta agora', ex: ex };
  }
  /* agentes que ocupam o cargo DE VERDADE: ligados ao cargo, não arquivados e com pelo menos uma execução registrada */
  function agentesReais(cg, agentesPorId) {
    return (cg.agentes || []).map(function (id) { return agentesPorId[id]; })
      .filter(function (a) { return a && !a.arquivado && (a.execucoes || []).length; });
  }
  function nomeDe(ag) { return ag.nome_pessoa || ag.nome || ag.id; }
  function salaDoCargo(cg) {
    var m = /^(roteirista|social)-(.+)$/.exec(cg.id);
    if (m && SALA_DEF['canal-' + m[2]]) return 'canal-' + m[2];
    for (var i = 0; i < SALAS.length; i++) if ((SALAS[i].areas || []).indexOf(cg.area) >= 0) return SALAS[i].id;
    return null;
  }
  function quando(iso) {
    if (!iso) return '—';
    var d = new Date(iso); if (isNaN(d)) return String(iso);
    return d.toLocaleString('pt-BR', { timeZone: 'America/Bahia', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  }
  var ROT_RES = { em_execucao: 'em execução', concluido: 'concluído', parcial: 'parcial', falhou: 'falhou', bloqueado: 'bloqueado' };
  var ROT_TAREFA = { aberta: 'na fila', em_execucao: 'em execução', concluida: 'concluída', bloqueada: 'bloqueada', cancelada: 'cancelada' };

  /* ---------------------------------------------------------------- planta: monta salas, mesas e pessoas */
  function montar(emp, agentesPorId, canais, largura) {
    var cols = largura >= 980 ? 5 : largura >= 620 ? 3 : 2;
    var G = cols === 2 ? 26 : 40, M = cols === 2 ? 18 : 34;
    var ordem = {}; emp.cargos.forEach(function (c, i) { ordem[c.id] = i; });
    var salas = SALAS.map(function (s) {
      var canal = s.canal ? canais.filter(function (c) { return c.id === s.canal; })[0] : null;
      return { s: s, id: s.id, titulo: s.canal ? (canal ? canal.nome.replace(/\s*\(Kids\)$/, '') : s.canal) : s.t, canal: canal, mesas: [] };
    });
    var porSala = {}; salas.forEach(function (x) { porSala[x.id] = x; });
    emp.cargos.forEach(function (cg) {
      var sid = salaDoCargo(cg); if (!sid) return;
      var sala = porSala[sid];
      var lider = emp.cargos.some(function (x) { return x.chefe === cg.id && salaDoCargo(x) === sid; });
      if (cg.plataforma === 'humano') { sala.mesas.push({ cg: cg, tipo: 'presidente', lider: true }); return; }
      var reais = agentesReais(cg, agentesPorId);
      if (reais.length) reais.forEach(function (ag) { sala.mesas.push({ cg: cg, ag: ag, tipo: 'agente', lider: lider }); });
      else sala.mesas.push({ cg: cg, tipo: cg.plataforma === 'Claude Code' ? 'demanda' : cg.fase === 'fase2' ? 'fase2' : 'vaga', lider: lider });
    });
    salas.forEach(function (x) { x.mesas.sort(function (a, b) { return ((b.lider ? 1 : 0) - (a.lider ? 1 : 0)) || (ordem[a.cg.id] - ordem[b.cg.id]); }); });
    var alt = [];
    salas.forEach(function (x, i) {
      x.col = i % cols; x.lin = Math.floor(i / cols);
      var nl = x.s.comum ? 2 : Math.max(1, Math.ceil(x.mesas.length / POR_LINHA));
      alt[x.lin] = Math.max(alt[x.lin] || 0, WB + 20 + nl * SLOT_H + WALK);
    });
    var y0 = [], acc = M + 6;
    for (var l = 0; l < alt.length; l++) { y0[l] = acc; acc += alt[l] + G; }
    var W = M * 2 + cols * RW + (cols - 1) * G, H = acc - G + M, todos = [];
    salas.forEach(function (x) {
      x.x = M + x.col * (RW + G); x.y = y0[x.lin]; x.w = RW; x.h = alt[x.lin];
      x.dentro = [x.x + RW / 2, x.y + x.h - 18]; x.corr = [x.x + RW / 2, x.y + x.h + G / 2];
      x.mesas.forEach(function (m, i) {
        var linha = Math.floor(i / POR_LINHA), naLinha = Math.min(POR_LINHA, x.mesas.length - linha * POR_LINHA);
        m.sx = x.x + (RW - naLinha * SLOT_W) / 2 + (i % POR_LINHA) * SLOT_W; m.sy = x.y + WB + 20 + linha * SLOT_H;
        m.assento = [m.sx + 36, m.sy + 36]; m.frente = [m.sx + 64, m.sy + 56]; m.sala = x;
        if (m.ag) { m.p = { id: m.ag.id, ag: m.ag, cg: m.cg, mesa: m, sala: x, st: estado(m.ag), v: visual(m.ag.id), nome: nomeDe(m.ag) }; todos.push(m.p); }
        if (m.tipo === 'presidente') { m.p = { id: 'presidente', presidente: true, cg: m.cg, mesa: m, sala: x, st: { k: 'chefe', t: 'Presidente' }, v: visual('vinicius-presidente-abacaxy'), nome: 'Vinícius' }; todos.push(m.p); }
      });
      x.spots = spotsDaSala(x);
    });
    todos.forEach(function (p, i) { p.i = i; });
    var porCargo = {}; todos.forEach(function (p) { (porCargo[p.cg.id] = porCargo[p.cg.id] || []).push(p); });
    return { cols: cols, G: G, M: M, W: W, H: H, salas: salas, porSala: porSala, todos: todos, porCargo: porCargo, chave: cols + '|' + W + '|' + H };
  }

  /* lugares onde as pessoas fazem alguma coisa */
  function spotsDaSala(x) {
    var X = x.x, Y = x.y, b = Y + WB, h = x.h;
    if (x.s.comum === 'copa') return [
      { p: [X + 42, b + 40], e: '☕', t: 'tomando café na copa' }, { p: [X + 66, b + 40], e: '☕', t: 'pegando café na copa' },
      { p: [X + RW - 30, b + 46], e: '🥪', t: 'fazendo um lanche' }, { p: [X + RW / 2 - 26, Y + h * 0.66], e: '💬', t: 'conversando na copa' },
      { p: [X + RW / 2 + 26, Y + h * 0.66], e: '💬', t: 'conversando na copa' }, { p: [X + 24, Y + h - 34], e: '💧', t: 'bebendo água' }];
    if (x.s.comum === 'descanso') return [
      { p: [X + 34, b + 42], e: '🛋️', t: 'descansando no sofá', sofa: true }, { p: [X + 58, b + 42], e: '📱', t: 'descansando no sofá', sofa: true },
      { p: [X + 82, b + 42], e: '🛋️', t: 'descansando no sofá', sofa: true }, { p: [X + RW - 40, b + 92], e: '🎄', t: 'olhando a árvore de Natal' },
      { p: [X + RW / 2, Y + h - 40], e: '📖', t: 'lendo no pufe' }, { p: [X + 36, Y + h - 30], e: '🌿', t: 'esticando as pernas' }];
    if (x.s.comum === 'banheiro') return [
      { p: [X + 27, b + 46], e: '🚻', t: 'no banheiro', cabine: true }, { p: [X + 63, b + 46], e: '🚻', t: 'no banheiro', cabine: true },
      { p: [X + RW - 62, b + 44], e: '🧼', t: 'lavando as mãos' }, { p: [X + RW - 32, b + 44], e: '🧼', t: 'lavando as mãos' }];
    return [];
  }
  function jit(p, n) { n = n || 5; return [p[0] + (Math.random() * 2 - 1) * n, p[1] + (Math.random() * 2 - 1) * n * 0.5]; }
  function naFaixa(x) { return [x.x + 22 + Math.random() * (RW - 44), x.y + x.h - WALK + 14 + Math.random() * (WALK - 30)]; }

  /* caminho pelos corredores: sai pela porta, anda no corredor, entra pela porta da outra sala */
  function rota(m, de, ponto, para, alvo) {
    if (de === para) return [alvo];
    var r = [de.dentro, de.corr];
    if (de.lin !== para.lin) {
      var k = para.col > de.col ? de.col + 1 : para.col < de.col ? de.col : (de.col + 1 <= m.cols - 1 ? de.col + 1 : de.col);
      var xv = m.M + k * (RW + m.G) - m.G / 2;
      r.push([xv, de.corr[1]], [xv, para.corr[1]]);
    }
    r.push(para.corr, para.dentro, alvo);
    return r;
  }
  function chefeDe(p, m) {
    var lst = m.porCargo[p.cg.chefe]; return lst && lst.length ? lst[0] : null;
  }
  function escolher(p, m) {
    var r = Math.random(), chefe = chefeDe(p, m);
    function comum(id) { var s = m.porSala[id], sp = s.spots[Math.floor(Math.random() * s.spots.length)]; return { sala: s, ponto: jit(sp.p, sp.sofa || sp.cabine ? 0.5 : 6), e: sp.e, t: sp.t, sofa: sp.sofa, cabine: sp.cabine, dur: 3.5 + Math.random() * 4 }; }
    if (p.st.k === 'pendencia' && chefe && r < 0.55) return { sala: chefe.sala, ponto: jit(chefe.mesa.frente, 3), e: '❗', t: 'pedindo ajuda a ' + chefe.nome + ' com o bloqueio', dur: 5 };
    if (r < 0.27) return comum('copa');
    if (r < 0.47) return comum('descanso');
    if (r < 0.56) return comum('banheiro');
    if (r < 0.74 && chefe && chefe !== p) return { sala: chefe.sala, ponto: jit(chefe.mesa.frente, 3), e: '💬', t: 'conversando com ' + chefe.nome, dur: 4 + Math.random() * 3 };
    var col = m.todos.filter(function (q) { return q.sala === p.sala && q !== p && !q.presidente; });
    if (col.length && r < 0.88) { var q = col[Math.floor(Math.random() * col.length)]; return { sala: q.sala, ponto: jit(q.mesa.frente, 3), e: '💬', t: 'falando com ' + q.nome, dur: 4 + Math.random() * 3 }; }
    return { sala: p.sala, ponto: naFaixa(p.sala), e: '📝', t: 'organizando as coisas na sala ' + p.sala.titulo, dur: 3 + Math.random() * 3 };
  }
  function andarilho(p, m) {
    var w = MUNDO.andarilhos[p.id];
    if (w && w.chave === m.chave && m.porSala[w.salaId]) { w.sala = m.porSala[w.salaId]; return w; }
    /* começa saindo da própria mesa e logo vai fazer alguma coisa */
    var f = jit(p.mesa.frente, 3);
    w = { chave: m.chave, x: f[0], y: f[1], sala: p.sala, salaId: p.sala.id, rota: [], fazendo: { sala: p.sala, e: '', t: 'saindo da mesa', dur: 1 }, ate: performance.now() + 300 + Math.random() * 2500, passo: 0, costas: false };
    MUNDO.andarilhos[p.id] = w; return w;
  }
  function moverAndarilho(p, w, m, agora, dt) {
    if (w.rota.length) {
      var alvo = w.rota[0], dx = alvo[0] - w.x, dy = alvo[1] - w.y, d = Math.sqrt(dx * dx + dy * dy), v = 46 * dt;
      if (d <= v) { w.x = alvo[0]; w.y = alvo[1]; w.rota.shift(); if (!w.rota.length) { w.sala = w.prox; w.salaId = w.prox.id; w.ate = agora + w.fazendo.dur * 1000; } }
      else { w.x += dx / d * v; w.y += dy / d * v; }
      if (Math.abs(dy) > Math.abs(dx)) w.costas = dy < 0;
      w.passo = 1 + (Math.floor(agora / 160) % 2);
      return;
    }
    w.passo = 0;
    if (agora >= w.ate) {
      var a = escolher(p, m);
      w.fazendo = a; w.prox = a.sala; w.rota = rota(m, w.sala, [w.x, w.y], a.sala, a.ponto);
    }
  }
  function andando(w) { return w.rota.length > 0; }

  /* ---------------------------------------------------------------- desenho estático (pisos, paredes, móveis) */
  function escurecer(hex, f) {
    var n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgb(' + Math.round(r * f) + ',' + Math.round(g * f) + ',' + Math.round(b * f) + ')';
  }
  function clarear(hex, f) {
    var n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgb(' + Math.round(r + (255 - r) * f) + ',' + Math.round(g + (255 - g) * f) + ',' + Math.round(b + (255 - b) * f) + ')';
  }
  function telaNova(m) { var cv = document.createElement('canvas'); cv.width = m.W * 2; cv.height = m.H * 2; var c = cv.getContext('2d'); c.setTransform(2, 0, 0, 2, 0, 0); c.imageSmoothingEnabled = false; return { cv: cv, c: c }; }

  function desenharFundo(m) {
    var t = telaNova(m), c = t.c, W = m.W, H = m.H, i, j;
    px(c, 0, 0, W, H, '#151b27');
    /* chão do prédio = corredores */
    var b0 = m.M * 0.35;
    var a, bb;
    for (a = 0, i = b0; i < W - b0; i += 20, a++) for (bb = 0, j = b0; j < H - b0; j += 20, bb++) px(c, i, j, Math.min(20, W - b0 - i), Math.min(20, H - b0 - j), (a + bb) % 2 ? '#d8d2c8' : '#d0c9be');
    c.strokeStyle = '#2c3344'; c.lineWidth = 6; c.strokeRect(b0, b0, W - b0 * 2, H - b0 * 2);
    /* plantas nos cruzamentos dos corredores */
    m.salas.forEach(function (x) { if (x.col < m.cols - 1) vaso(c, x.x + RW + m.G / 2 - 6, x.y + x.h + m.G / 2 - 12); });
    m.salas.forEach(function (x) { sala(c, x); });
    return t.cv;
  }
  function vaso(c, x, y) {
    px(c, x + 2, y + 10, 8, 7, '#b5793f'); px(c, x + 2, y + 10, 8, 2, '#c98c4f');
    px(c, x, y + 2, 12, 8, '#2f7a3a'); px(c, x + 3, y - 2, 6, 5, '#3d9447'); px(c, x - 1, y + 5, 3, 3, '#256b31'); px(c, x + 10, y + 4, 3, 3, '#256b31');
  }
  function sala(c, x) {
    var X = x.x, Y = x.y, s = x.s, h = x.h, parede = s.parede, i, j;
    var tile = s.comum === 'banheiro' ? 10 : 16;
    var a, bb;
    for (a = 0, i = 0; i < RW; i += tile, a++) for (bb = 0, j = WB; j < h; j += tile, bb++) px(c, X + i, Y + j, Math.min(tile, RW - i), Math.min(tile, h - j), s.piso[(a + bb) % 2]);
    /* sombra da parede no chão */
    px(c, X, Y + WB, RW, 5, 'rgba(0,0,0,.10)');
    /* parede do fundo (faixa onde ficam placa, logo e luzes) */
    px(c, X - 4, Y, RW + 8, WB, parede);
    px(c, X - 4, Y, RW + 8, 3, clarear(parede, 0.25));
    px(c, X - 4, Y + WB - 4, RW + 8, 4, escurecer(parede, 0.72));
    if (s.canal === 'infantil-cristao') { [[18, 8], [60, 20], [120, 10], [170, 24], [210, 12], [95, 26]].forEach(function (e) { px(c, X + e[0], Y + e[1], 2, 2, '#f6d36b'); }); px(c, X + RW - 70, Y + 9, 9, 9, '#f6d36b'); px(c, X + RW - 67, Y + 8, 7, 8, parede); }
    if (s.canal === 'professor-historia') { px(c, X + RW / 2 - 40, Y + 6, 80, 20, '#24402f'); px(c, X + RW / 2 - 42, Y + 5, 84, 2, '#8a6a3c'); px(c, X + RW / 2 - 42, Y + 25, 84, 2, '#8a6a3c'); px(c, X + RW / 2 - 30, Y + 12, 26, 1, '#e8e8e8'); px(c, X + RW / 2 - 30, Y + 17, 40, 1, '#cfd8cf'); }
    if (s.canal === 'dobra') { px(c, X - 4, Y + WB - 7, RW + 8, 3, '#E93F40'); }
    if (s.canal === 'prima-rica') { for (i = 6; i < RW; i += 22) px(c, X + i, Y + WB - 9, 6, 3, '#FFD400'); }
    if (s.id === 'direcao') guirlanda(c, X + RW - 56, Y + 17);
    if (!s.canal && !s.comum && s.id !== 'direcao') { quadro(c, X + RW - 52, Y + 8, s.parede); }
    /* paredes laterais e da frente (com porta) */
    var pe = escurecer(parede, 0.55);
    px(c, X - 4, Y + WB, 4, h - WB + 4, pe); px(c, X + RW, Y + WB, 4, h - WB + 4, pe);
    px(c, X - 4, Y + h, RW / 2 - DOOR / 2 + 4, 4, pe); px(c, X + RW / 2 + DOOR / 2, Y + h, RW / 2 - DOOR / 2 + 4, 4, pe);
    px(c, X + RW / 2 - DOOR / 2 + 3, Y + h - 6, DOOR - 6, 8, 'rgba(90,70,50,.35)');
    if (s.comum === 'copa') copa(c, x); else if (s.comum === 'descanso') descanso(c, x); else if (s.comum === 'banheiro') banheiro(c, x);
    else { vaso(c, X + 6, Y + h - 26); x.mesas.forEach(function (m) { cadeira(c, m); }); }
  }
  function quadro(c, x, y, cor) { px(c, x, y, 34, 18, '#f5f2ea'); px(c, x + 2, y + 2, 30, 14, clarear(cor, 0.55)); px(c, x + 5, y + 10, 6, 4, cor); px(c, x + 13, y + 7, 6, 7, cor); px(c, x + 21, y + 5, 6, 9, cor); }
  function guirlanda(c, cx, cy) {
    for (var a = 0; a < 24; a++) { var t = a / 24 * Math.PI * 2; px(c, cx + Math.cos(t) * 9 - 2, cy + Math.sin(t) * 9 - 2, 5, 5, a % 2 ? '#2f7a3a' : '#3d9447'); }
    [[0, -9], [7, 5], [-8, 4]].forEach(function (e) { px(c, cx + e[0] - 1, cy + e[1] - 1, 3, 3, '#e53935'); });
    px(c, cx - 4, cy + 8, 3, 3, '#c62828'); px(c, cx + 1, cy + 8, 3, 3, '#c62828'); px(c, cx - 1, cy + 9, 2, 2, '#ef5350');
  }
  function cadeira(c, m) { px(c, m.sx + 27, m.sy + 8, 18, 18, '#2b3446'); px(c, m.sx + 27, m.sy + 8, 18, 3, '#3c475e'); px(c, m.sx + 25, m.sy + 18, 2, 10, '#222a38'); px(c, m.sx + 45, m.sy + 18, 2, 10, '#222a38'); }
  function mesa(c, m) {
    var x = m.sx, y = m.sy, lider = m.lider || m.tipo === 'presidente';
    var tampo = lider ? '#a7683b' : '#cf9a62', frente = lider ? '#7e4c2a' : '#a8743f';
    px(c, x + 6, y + 32, 60, 14, tampo); px(c, x + 6, y + 32, 60, 2, 'rgba(255,255,255,.18)'); px(c, x + 6, y + 46, 60, 6, frente);
    px(c, x + 8, y + 52, 3, 5, '#5b3b22'); px(c, x + 61, y + 52, 3, 5, '#5b3b22');
    /* monitor (de costas para nós) */
    px(c, x + 7, y + 20, 19, 14, '#2a2f38'); px(c, x + 7, y + 20, 19, 2, '#3a404b'); px(c, x + 14, y + 33, 4, 3, '#2a2f38');
    /* caneca ou planta */
    if (hash(m.cg.id) % 2) { px(c, x + 52, y + 34, 5, 6, '#f1f1f1'); px(c, x + 57, y + 35, 2, 3, '#f1f1f1'); }
    else { px(c, x + 51, y + 34, 7, 6, '#b5793f'); px(c, x + 50, y + 28, 9, 6, '#3d9447'); }
    if (m.tipo === 'vaga' || m.tipo === 'fase2' || m.tipo === 'demanda') {
      var cor = m.tipo === 'vaga' ? '#fbbf24' : '#9ca3af';
      px(c, x + 33, y + 22, 16, 12, cor); px(c, x + 35, y + 25, 12, 1, 'rgba(0,0,0,.4)'); px(c, x + 35, y + 28, 9, 1, 'rgba(0,0,0,.4)'); px(c, x + 40, y + 34, 2, 3, '#555');
    }
  }
  function copa(c, x) {
    var X = x.x, b = x.y + WB, h = x.h, Y = x.y;
    px(c, X + 8, b + 2, RW - 54, 20, '#d9dde3'); px(c, X + 8, b + 2, RW - 54, 3, '#eef1f4'); px(c, X + 8, b + 22, RW - 54, 5, '#9aa3ad');
    px(c, X + 34, b - 6, 16, 22, '#2a2f38'); px(c, X + 37, b + 2, 10, 6, '#111'); px(c, X + 45, b - 3, 2, 2, '#ef4444');
    px(c, X + 60, b + 6, 7, 8, '#f1f1f1'); px(c, X + 70, b + 6, 7, 8, '#f1f1f1');
    px(c, X + 100, b + 6, 22, 10, '#b8c2cc'); px(c, X + 108, b + 2, 3, 6, '#8a949e');
    px(c, X + RW - 42, b - 12, 30, 44, '#f4f6f8'); px(c, X + RW - 42, b + 8, 30, 2, '#c9d0d6'); px(c, X + RW - 16, b - 4, 2, 8, '#9aa3ad'); px(c, X + RW - 16, b + 14, 2, 8, '#9aa3ad');
    var cx = X + RW / 2, cy = Y + h * 0.66 - 14;
    px(c, cx - 16, cy - 2, 32, 16, '#cf9a62'); px(c, cx - 16, cy + 14, 32, 4, '#a8743f');
    [[-28, 4], [22, 4]].forEach(function (e) { px(c, cx + e[0], cy + e[1], 6, 8, '#c0392b'); });
    px(c, X + 16, Y + h - 58, 14, 24, '#cfe8f7'); px(c, X + 16, Y + h - 58, 14, 10, '#7cc4ee'); px(c, X + 18, Y + h - 34, 10, 2, '#8a949e');
  }
  function descanso(c, x) {
    var X = x.x, b = x.y + WB, h = x.h, Y = x.y;
    px(c, X + 30, b + 52, RW - 80, Math.max(30, h - WB - 100), '#c9b8e8'); px(c, X + 34, b + 56, RW - 88, Math.max(22, h - WB - 108), '#d8caf0');
    px(c, X + 16, b + 14, 84, 10, '#3f7a5a'); px(c, X + 16, b + 24, 84, 16, '#4f9a70'); px(c, X + 12, b + 14, 6, 28, '#3f7a5a'); px(c, X + 98, b + 14, 6, 28, '#3f7a5a');
    px(c, X + 44, b + 25, 1, 14, '#3f7a5a'); px(c, X + 70, b + 25, 1, 14, '#3f7a5a');
    px(c, X + RW / 2 - 10, Y + h - 46, 22, 14, '#e07a5f'); px(c, X + RW / 2 - 8, Y + h - 48, 18, 4, '#f08c70');
    px(c, X + 120, b + 2, 30, 34, '#8a6239'); for (var i = 0; i < 3; i++) { px(c, X + 122, b + 5 + i * 10, 26, 2, '#6b4a2a'); px(c, X + 124 + i * 7, b - 2 + i * 10 + 4, 4, 6, ['#e53935', '#1e88e5', '#fbc02d'][i]); }
    arvore(c, X + RW - 40, b + 8);
    vaso(c, X + 8, Y + h - 30);
  }
  function arvore(c, x, y) { /* árvore de Natal pequena no canto */
    px(c, x + 13, y + 52, 6, 8, '#6b4a2a');
    px(c, x + 4, y + 58, 24, 6, '#c62828'); px(c, x + 14, y + 58, 4, 6, '#ffd84d');
    for (var k = 0; k < 4; k++) { var w = 10 + k * 7, yy = y + 8 + k * 11; px(c, x + 16 - w / 2, yy, w, 12, k % 2 ? '#2e7d32' : '#388e3c'); px(c, x + 16 - w / 2, yy + 10, w, 2, '#1b5e20'); }
    px(c, x + 14, y + 1, 4, 4, '#ffd84d'); px(c, x + 13, y + 2, 6, 2, '#ffd84d');
  }
  function banheiro(c, x) {
    var X = x.x, b = x.y + WB;
    for (var i = 0; i < 3; i++) { var sx = X + 10 + i * 36; px(c, sx, b, 34, 34, '#b8c7cf'); px(c, sx + 3, b + 3, 28, 30, '#8fb3c4'); px(c, sx + 24, b + 18, 3, 3, '#e8eef1'); px(c, sx, b, 2, 34, '#7a8d97'); }
    px(c, X + RW - 80, b - 22, 62, 18, '#cfe3ec'); px(c, X + RW - 78, b - 20, 58, 14, '#e8f4f9');
    px(c, X + RW - 80, b + 2, 62, 14, '#f4f6f8'); px(c, X + RW - 70, b + 5, 14, 7, '#cfd8dc'); px(c, X + RW - 40, b + 5, 14, 7, '#cfd8dc');
    vaso(c, X + RW - 22, x.y + x.h - 30);
  }

  /* ---------------------------------------------------------------- quadro a quadro (pessoas e Natal) */
  function desenharQuadro(c, m, bg, fg, agora, dt, reduz) {
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(bg, 0, 0); c.setTransform(2, 0, 0, 2, 0, 0); c.imageSmoothingEnabled = false;
    var tick = Math.floor(agora / 120);
    /* quem está na mesa: trabalhando (execução real aberta) ou o Presidente */
    var sentados = m.todos.filter(function (p) { return p.presidente || p.st.k === 'trabalhando'; });
    sentados.forEach(function (p) { var a = p.mesa.assento, bob = p.presidente ? 0 : ((tick + hash(p.id)) % 6 === 0 ? 1 : 0); noSprite(c, a[0], a[1], function () { sentado(c, 0, 0, p.v, bob); }); });
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(fg, 0, 0); c.setTransform(2, 0, 0, 2, 0, 0);
    sentados.forEach(function (p) {
      if (p.presidente) return;
      var x = p.mesa.sx, y = p.mesa.sy, f = (tick + hash(p.id)) % 2;
      px(c, x + 29, y + 33 + f, 4, 2, p.v.pele); px(c, x + 39, y + 34 - f, 4, 2, p.v.pele); /* mãos no teclado */
      px(c, x + 10, y + 22, 2, 2, (tick % 4) ? '#4ade80' : '#16a34a'); /* LED do monitor ligado */
      c.fillStyle = 'rgba(120,200,255,.10)'; c.fillRect(x + 30, y + 12, 12, 10); /* luz da tela no rosto */
    });
    /* quem não está trabalhando anda pelo escritório */
    var anda = m.todos.filter(function (p) { return !p.presidente && p.st.k !== 'trabalhando'; });
    anda.forEach(function (p) { var w = andarilho(p, m); if (!reduz) moverAndarilho(p, w, m, agora, dt); p.w = w; });
    anda.slice().sort(function (a, b) { return a.w.y - b.w.y; }).forEach(function (p) {
      var w = p.w; if (!andando(w) && w.fazendo.cabine) return;
      if (!andando(w) && w.fazendo.sofa) { noSprite(c, w.x, w.y - 4, function () { sentado(c, 0, 0, p.v, (tick + hash(p.id)) % 10 === 0 ? 1 : 0, true); }); return; }
      var bob = !andando(w) && ((tick + hash(p.id)) % 8 < 4) ? 1 : 0;
      if (p.st.k === 'pendencia') { px(c, w.x - 9, w.y - 34, 3, 3, (tick % 4) < 2 ? '#ef4444' : '#7f1d1d'); }
      noSprite(c, w.x, w.y - bob, function () { emPe(c, 0, 0, p.v, w.passo, w.costas && andando(w)); });
    });
    /* Natal: pisca-pisca nas paredes, árvore e vapor do café */
    m.salas.forEach(function (x) {
      var n = Math.floor((RW - 10) / 14);
      for (var i = 0; i <= n; i++) {
        var bx = x.x + 5 + i * 14, by = x.y + 4 + Math.sin(Math.PI * (i % 4) / 4) * 3;
        px(c, bx, by - 1, 14, 1, 'rgba(20,30,20,.55)');
        var aceso = reduz || (i + Math.floor(tick / 5)) % 3 !== 0, cor = LUZES[i % 4];
        if (aceso) { c.fillStyle = cor; c.globalAlpha = 0.25; c.fillRect(bx - 2, by - 1, 7, 7); c.globalAlpha = 1; }
        px(c, bx + 1, by, 3, 4, aceso ? cor : 'rgba(255,255,255,.18)');
      }
      if (x.s.comum === 'descanso') {
        var ax = x.x + RW - 40, ay = x.y + WB + 8;
        [[10, 20], [20, 26], [8, 34], [22, 40], [14, 44], [26, 50], [6, 50]].forEach(function (e, k) { px(c, ax + e[0], ay + e[1], 3, 3, (k + Math.floor(tick / 4)) % 3 ? LUZES[k % 4] : '#1b5e20'); });
      }
      if (x.s.comum === 'copa' && !reduz) {
        for (var k = 0; k < 3; k++) { var fase = (tick + k * 3) % 9; c.globalAlpha = 0.5 - fase * 0.05; px(c, x.x + 40 + (k % 2) * 3, x.y + WB - 10 - fase * 2, 2, 2, '#ffffff'); }
        c.globalAlpha = 1;
      }
    });
  }

  /* ---------------------------------------------------------------- mural de metas (números reais) */
  function metasDoMural() {
    var metas = (A.data.metas && A.data.metas.metas) || [], porId = {}; metas.forEach(function (m) { porId[m.id] = m; });
    var canais = (A.data.canais && A.data.canais.canais) || [], fin = A.financeiro || [];
    var dobra = canais.filter(function (c) { return c.id === 'dobra'; })[0] || {}, dm = dobra.metricas || {};
    var hoje = new Date(), mesAtual = hoje.toISOString().slice(0, 7);
    var receitas = fin.filter(function (f) { return f.tipo === 'receita' && f.status !== 'previsto'; });
    var lista = [];
    var md = porId['monetizacao-dobra'];
    if (md) {
      var ins = dm.inscritos != null ? dm.inscritos : (md.atual || {}).inscritos, horas = dm.horas_exibicao != null ? dm.horas_exibicao : (md.atual || {}).horas;
      lista.push({ id: md.id, titulo: 'Monetizar o Dobra', emoji: '💰', prazo: md.prazo, barras: [
        { rot: 'Inscritos', atual: ins, alvo: md.alvo_inscritos || 1000, fmt: A.utils.fmtInt },
        { rot: 'Horas de exibição', atual: horas, alvo: md.alvo_horas || 4000, fmt: function (v) { return v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' h'; } }],
        fonte: 'Inscritos: YouTube ' + A.utils.fmtDate(dm.data || md.atualizado_em) + (dm.horas_exibicao == null ? ' · horas: YouTube Studio 06/12 (sem leitura nova)' : '') });
    }
    var yk = porId['youtube-10k'];
    if (yk) {
      var yt = canais.filter(function (c) { return c.plataforma === 'YouTube'; }), conh = yt.filter(function (c) { return c.metricas && c.metricas.inscritos != null; });
      var soma = conh.reduce(function (s, c) { return s + c.metricas.inscritos; }, 0);
      lista.push({ id: yk.id, titulo: 'YouTube 10 mil inscritos', emoji: '▶️', prazo: yk.prazo, barras: [{ rot: 'Inscritos (todos os canais)', atual: conh.length ? soma : (yk.atual || {}).inscritos, alvo: yk.alvo_inscritos || 10000, fmt: A.utils.fmtInt }],
        fonte: conh.length ? conh.length + ' de ' + yt.length + ' canais mostram inscritos no YouTube; os outros: não disponível' : 'meta atualizada em ' + A.utils.fmtDate(yk.atualizado_em) });
    }
    var ig = porId['instagram-50k'];
    if (ig) lista.push({ id: ig.id, titulo: 'Instagram 50 mil seguidores', emoji: '📸', prazo: ig.prazo, barras: [{ rot: 'Seguidores @dobradapaginaoficial', atual: (ig.atual || {}).seguidores, alvo: ig.alvo_seguidores || 50000, fmt: A.utils.fmtInt }], fonte: 'Atualizado em ' + A.utils.fmtDate(ig.atualizado_em) });
    var sh = porId['shopee-100k'];
    if (sh) {
      var vendas = receitas.filter(function (f) { return /shopee|afiliad/i.test((f.categoria || '') + ' ' + (f.descricao || '')); });
      var tot = vendas.reduce(function (s, f) { return s + f.valor; }, 0);
      lista.push({ id: sh.id, titulo: 'Shopee R$ 100 mil em 6 meses', emoji: '🛒', prazo: sh.prazo, barras: [{ rot: 'Vendas por links de afiliado', atual: vendas.length ? tot : (sh.atual || {}).vendas_brl, alvo: sh.alvo_vendas_brl || 100000, fmt: A.utils.fmtBRL }],
        fonte: vendas.length ? vendas.length + ' lançamentos no Financeiro' : 'Nenhuma venda registrada ainda', alerta: sh.pendencia || null });
    }
    var mu = porId['caxy-539-mes'];
    if (mu) {
      var doMes = receitas.filter(function (f) { return String(f.data).slice(0, 7) === mesAtual; }), tm = doMes.reduce(function (s, f) { return s + f.valor; }, 0);
      lista.push({ id: mu.id, titulo: 'Muse Maximum: R$ 539/mês', emoji: '🤖', prazo: mu.prazo, barras: [{ rot: 'Receita realizada neste mês', atual: tm, alvo: 539, fmt: A.utils.fmtBRL }],
        fonte: doMes.length ? doMes.length + ' receitas lançadas em ' + mesAtual.split('-').reverse().join('/') : 'Nenhuma receita lançada em ' + mesAtual.split('-').reverse().join('/') });
    }
    return lista;
  }
  function htmlMural() {
    var ms = metasDoMural();
    if (!ms.length) return '<section class="mural"><div class="mural-guirlanda" aria-hidden="true"></div><h2 class="mural-t">📌 Mural de metas</h2><p class="caption">Metas não disponíveis.</p></section>';
    var hoje = Date.now();
    return '<section class="mural" aria-label="Mural de metas"><div class="mural-guirlanda" aria-hidden="true"></div>' +
      '<div class="mural-topo"><h2 class="mural-t">📌 Mural de metas</h2><span class="caption">Números reais do painel. Sem dado = não disponível.</span></div><div class="mural-grade">' +
      ms.map(function (mt) {
        var dias = mt.prazo ? Math.ceil((new Date(mt.prazo + 'T23:59:59-03:00').getTime() - hoje) / 864e5) : null;
        return '<article class="meta-card"><div class="meta-h"><span class="meta-em" aria-hidden="true">' + mt.emoji + '</span><h3>' + esc(mt.titulo) + '</h3></div>' +
          mt.barras.map(function (b) {
            var tem = b.atual != null, pct = tem ? Math.min(100, b.atual / b.alvo * 100) : 0, falta = tem ? Math.max(0, b.alvo - b.atual) : null;
            return '<div class="meta-b"><div class="meta-l"><span>' + esc(b.rot) + '</span><b>' + (tem ? b.fmt(b.atual) : 'não disponível') + ' <small>/ ' + b.fmt(b.alvo) + '</small></b></div>' +
              '<div class="meta-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct.toFixed(1) + '"><i style="width:' + (tem ? Math.max(pct, 0.8) : 0) + '%"></i></div>' +
              '<div class="meta-f"><span>' + (tem ? (pct < 10 ? pct.toFixed(1).replace('.', ',') : Math.round(pct)) + '%' : '—') + '</span><span>' + (falta != null ? 'Faltam ' + b.fmt(falta) : '') + '</span></div></div>';
          }).join('') +
          '<p class="meta-p">' + (dias != null ? (dias >= 0 ? '⏳ ' + dias + ' dias · até ' + A.utils.fmtDate(mt.prazo) : '⚠️ prazo vencido em ' + A.utils.fmtDate(mt.prazo)) : 'Sem prazo definido') + '</p>' +
          (mt.alerta ? '<p class="meta-alerta">⚠️ ' + esc(mt.alerta) + '</p>' : '') +
          '<p class="meta-fonte">' + esc(mt.fonte) + '</p></article>';
      }).join('') + '</div></section>';
  }

  /* ---------------------------------------------------------------- página */
  function corStatus(k) { return { trabalhando: '#4ade80', pendencia: '#f87171', espera: '#93c5fd', sem: '#9ca3af', chefe: '#fbbf24' }[k] || '#9ca3af'; }
  function tarefasDe(p) {
    return (A.tarefas || []).filter(function (t) { return p.ag ? (t.agente_id === p.ag.id || (!t.agente_id && t.cargo_id === p.cg.id)) : t.cargo_id === p.cg.id; });
  }
  function abertas(lst) { return lst.filter(function (t) { return t.status === 'aberta' || t.status === 'em_execucao' || t.status === 'bloqueada'; }); }

  function renderPredio(params, mount) {
    var emp = A.data.empresa;
    if (!emp || !emp.cargos) { aba = 'organograma'; return renderOrganograma(params, mount); }
    MUNDO.params = params; MUNDO.mount = mount;
    var agentesPorId = {}; ((A.data.agentes && A.data.agentes.agentes) || []).forEach(function (a) { agentesPorId[a.id] = a; });
    var canais = (A.data.canais && A.data.canais.canais) || [];
    var eps = (A.data.episodios && A.data.episodios.episodios) || [];
    var emRevisao = eps.filter(function (e) { return e.etapa === 8; }).length;
    var m = montar(emp, agentesPorId, canais, mount.clientWidth || window.innerWidth);
    MUNDO.cols = m.cols;
    var cont = function (k) { return m.todos.filter(function (p) { return p.st.k === k; }).length; };
    var vagas = []; m.salas.forEach(function (x) { x.mesas.forEach(function (ms) { if (ms.tipo === 'vaga') vagas.push(ms); }); });
    var fase2 = 0; m.salas.forEach(function (x) { x.mesas.forEach(function (ms) { if (ms.tipo === 'fase2') fase2++; }); });
    var nTarefas = abertas(A.tarefas || []).length;
    var atv = (A.atividades || []).slice(0, 6);
    var pct = function (v, t) { return (v / t * 100).toFixed(3) + '%'; };

    var placas = m.salas.map(function (x) {
      var reais = x.mesas.filter(function (ms) { return ms.p && !ms.p.presidente; }).length, total = x.mesas.length;
      return '<button type="button" class="sl-placa' + (x.s.escuro ? ' esc' : '') + '" data-sala="' + x.id + '" style="left:' + pct(x.x + 6, m.W) + ';top:' + pct(x.y + 9, m.H) + '">' +
        (x.canal && x.canal.logo_url ? '<img src="' + esc(x.canal.logo_url) + '" alt="" loading="lazy">' : '') + '<span>' + esc(x.titulo) + '</span>' +
        (x.s.comum ? '' : '<small>' + reais + '/' + total + '</small>') + '</button>' +
        (x.canal && x.canal.logo_url ? '<img class="sl-logo" src="' + esc(x.canal.logo_url) + '" alt="Logo ' + esc(x.titulo) + '" style="left:' + pct(x.x + RW - 40, m.W) + ';top:' + pct(x.y + 3, m.H) + ';width:' + pct(28, m.W) + '">' : '');
    }).join('');
    var pessoas = m.todos.map(function (p, i) {
      return '<button type="button" class="pz t-' + p.st.k + '" data-i="' + i + '" style="width:' + pct(18, m.W) + ';height:' + pct(34, m.H) + '" aria-label="' + esc(p.nome + ', ' + p.cg.titulo + ': ' + p.st.t) + '">' +
        '<span class="pz-b" hidden></span><span class="pz-n"><i style="background:' + corStatus(p.st.k) + '"></i>' + esc(p.nome) + '</span></button>';
    }).join('');

    mount.innerHTML =
      '<div class="page-bar"><div><h1 class="page-title">Escritório</h1><p class="page-sub">Daqui você toca a empresa: veja quem está trabalhando, fale com quem precisa e veja quem tem que entrar. Só aparece trabalhando quem registrou execução real pelo Muse.</p></div><a class="btn btn-primary" href="/habblaud/index.html" target="_blank" rel="noopener">🏢 Abrir escritório pixel</a></div>' + abas() +
      htmlMural() +
      '<div class="org-kpis esc-kpis"><div class="k-ok"><b class="num">' + cont('trabalhando') + '</b><span>trabalhando agora</span></div>' +
      '<div><b class="num">' + (cont('espera') + cont('sem') + cont('pendencia')) + '</b><span>circulando, sem execução aberta' + (cont('pendencia') ? ' · ' + cont('pendencia') + ' com bloqueio' : '') + '</span></div>' +
      '<div class="k-vaga"><b class="num">' + vagas.length + '</b><span>mesas vagas' + (fase2 ? ' (+' + fase2 + ' da fase 2)' : '') + '</span></div>' +
      '<div><b class="num">' + nTarefas + ' · ' + emRevisao + '</b><span>tarefas abertas · vídeos p/ você</span></div></div>' +
      (vagas.length ? '<div class="esc-vagas"><span class="caption">Quem tem que entrar:</span>' + vagas.map(function (ms) { return '<button type="button" class="chip-vaga" data-sala="' + ms.sala.id + '">' + ms.cg.emoji + ' ' + esc(ms.cg.titulo) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="esc-wrap"><div class="esc-mapa" style="aspect-ratio:' + m.W + ' / ' + m.H + '"><canvas width="' + m.W * 2 + '" height="' + m.H * 2 + '" role="img" aria-label="Escritório da Abacaxy visto de cima: ' + m.salas.length + ' salas, copa, descanso e banheiro"></canvas>' +
      '<div class="esc-camada">' + placas + pessoas + '<div class="pz-card" hidden></div></div></div></div>' +
      '<p class="caption esc-dica">Passe o mouse ou toque numa pessoa para abrir o perfil. Arraste uma pessoa para outra sala para mudar o cargo dela' + (m.cols === 2 ? ' (no celular: segure e arraste)' : '') + '. Clique numa sala para entrar.</p>' +
      '<div class="px-legend"><span><i style="background:#4ade80"></i>Trabalhando: execução real aberta (até 6 h)</span><span><i style="background:#93c5fd"></i>Sem execução aberta: circulando pelo escritório</span><span><i style="background:#f87171"></i>Bloqueado ou falhou</span><span><i style="background:#9ca3af"></i>Sem execução / sem fim registrado</span><span><i style="background:#fbbf24"></i>Mesa vaga</span></div>' +
      '<div class="px-win px-chat org-tl"><div class="px-win-bar"><span>Linha do tempo</span><span aria-hidden="true">▭ ✕</span></div><div class="px-chat-body">' +
      (atv.length ? atv.map(function (a) { return '<p><b>' + esc(a.ator || 'sistema') + ':</b> ' + esc(String(a.mensagem || '').slice(0, 140)) + '</p>'; }).join('') : '<p class="px-dim">Sem atividades registradas ainda.</p>') +
      '</div><a class="px-chat-input" href="#/chat"><span>Falar com o Caxy…</span><span aria-hidden="true">➤</span></a></div>' +
      '<dialog class="dlg esc-dlg" id="esc-dlg"></dialog><dialog class="dlg" id="org-dlg"></dialog>';
    ligarAbas(params, mount);

    var cv = mount.querySelector('.esc-mapa canvas'), c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    var bg = desenharFundo(m), fg = telaNova(m); m.salas.forEach(function (x) { x.mesas.forEach(function (ms) { mesa(fg.c, ms); }); });
    var camada = mount.querySelector('.esc-camada'), els = camada.querySelectorAll('.pz'), card = camada.querySelector('.pz-card');
    var reduz = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var ctx = { m: m, emp: emp, agentesPorId: agentesPorId, mount: mount, cv: cv, emRevisao: emRevisao, arrastando: null };

    function posicionar() {
      m.todos.forEach(function (p, i) {
        var el = els[i]; if (!el || el === (ctx.arrastando && ctx.arrastando.el)) return;
        var x, y, b = el.firstChild, oc = false;
        if (p.presidente || p.st.k === 'trabalhando') { x = p.mesa.assento[0]; y = p.mesa.assento[1]; }
        else if (p.w) { x = p.w.x; y = p.w.y; oc = !andando(p.w) && p.w.fazendo.cabine; var e = !andando(p.w) ? p.w.fazendo.e : ''; if (b.textContent !== e) b.textContent = e; b.hidden = !e; }
        else return;
        el.style.left = (x / m.W * 100) + '%'; el.style.top = (y / m.H * 100) + '%'; el.style.zIndex = 10 + Math.round(y);
        el.classList.toggle('oculto', !!oc);
      });
    }
    var ultimo = performance.now(), ultimoQ = 0;
    function loop(agora) {
      if (!document.body.contains(cv)) return;
      if (agora - ultimoQ >= 55) {
        var dt = Math.min(0.12, (agora - ultimo) / 1000); ultimo = agora; ultimoQ = agora;
        desenharQuadro(c, m, bg, fg.cv, agora, dt, false); posicionar(); vistaSala(ctx);
      }
      requestAnimationFrame(loop);
    }
    desenharQuadro(c, m, bg, fg.cv, performance.now(), 0, true); posicionar();
    if (!reduz) requestAnimationFrame(loop);
    ligarEscritorio(ctx, els, card);
  }

  /* ---------------------------------------------------------------- interação: perfil, sala, arrastar */
  function mundoDe(ctx, ev) { var r = ctx.cv.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * ctx.m.W, (ev.clientY - r.top) / r.height * ctx.m.H]; }
  function salaEm(m, pt) { return m.salas.filter(function (x) { return pt[0] >= x.x - 4 && pt[0] <= x.x + RW + 4 && pt[1] >= x.y && pt[1] <= x.y + x.h + 4; })[0] || null; }

  function ligarEscritorio(ctx, els, card) {
    var m = ctx.m, mount = ctx.mount;
    mount.querySelectorAll('[data-sala]').forEach(function (b) { b.onclick = function () { abrirSala(ctx, m.porSala[b.getAttribute('data-sala')]); }; });
    ctx.cv.addEventListener('click', function (ev) { var s = salaEm(m, mundoDe(ctx, ev)); if (s) abrirSala(ctx, s); });
    ctx.cv.addEventListener('mousemove', function (ev) { ctx.cv.style.cursor = salaEm(m, mundoDe(ctx, ev)) ? 'pointer' : 'default'; });
    els.forEach(function (el) {
      var p = m.todos[+el.getAttribute('data-i')], ini = null, timer = null;
      el.addEventListener('pointerenter', function (ev) { if (ev.pointerType === 'mouse' && !ctx.arrastando) mostrarCard(ctx, card, p, el); });
      el.addEventListener('pointerleave', function () { card.hidden = true; });
      el.addEventListener('pointerdown', function (ev) {
        if (p.presidente || ev.button > 0) return;
        ini = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, toque: ev.pointerType !== 'mouse', pronto: ev.pointerType === 'mouse' };
        if (ini.toque) timer = setTimeout(function () { if (ini) { ini.pronto = true; el.classList.add('pegando'); if (navigator.vibrate) navigator.vibrate(15); } }, 380);
      });
      el.addEventListener('pointermove', function (ev) {
        if (!ini) return;
        var d = Math.abs(ev.clientX - ini.x) + Math.abs(ev.clientY - ini.y);
        if (!ctx.arrastando) {
          if (!ini.pronto) { if (d > 10) { clearTimeout(timer); ini = null; } return; }
          if (d < 6) return;
          ctx.arrastando = { el: el, p: p }; el.classList.add('arrastando'); card.hidden = true; mount.setAttribute('data-sem-tempo-real', '');
          try { el.setPointerCapture(ev.pointerId); } catch (e) {}
        }
        var pt = mundoDe(ctx, ev);
        el.style.left = (pt[0] / m.W * 100) + '%'; el.style.top = (pt[1] / m.H * 100) + '%'; el.style.zIndex = 9999;
        var s = salaEm(m, pt); mount.querySelectorAll('.sl-placa').forEach(function (b) { b.classList.toggle('alvo', !!s && b.getAttribute('data-sala') === s.id); });
      });
      el.addEventListener('touchmove', function (ev) { if (ctx.arrastando || (ini && ini.pronto)) ev.preventDefault(); }, { passive: false });
      function fim(ev, cancelado) {
        clearTimeout(timer); el.classList.remove('pegando');
        var arr = ctx.arrastando && ctx.arrastando.el === el;
        if (arr) {
          ctx.arrastando = null; el.classList.remove('arrastando'); mount.removeAttribute('data-sem-tempo-real');
          mount.querySelectorAll('.sl-placa.alvo').forEach(function (b) { b.classList.remove('alvo'); });
          var s = cancelado ? null : salaEm(m, mundoDe(ctx, ev));
          el._semClique = true; setTimeout(function () { el._semClique = false; }, 50);
          if (s && s !== p.sala && !s.s.comum) confirmarMover(ctx, p, s);
          else if (s && s.s.comum && !cancelado) A.toast ? A.toast('Copa, descanso e banheiro são áreas comuns: não têm cargo.') : null;
        }
        ini = null;
      }
      el.addEventListener('pointerup', function (ev) { fim(ev, false); });
      el.addEventListener('pointercancel', function (ev) { fim(ev, true); });
      el.addEventListener('click', function () { if (el._semClique) return; card.hidden = true; abrirPerfil(ctx, p, 'perfil'); });
      el.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    });
  }
  function agoraFazendo(p) {
    if (p.presidente) return 'Na mesa da Direção';
    if (p.st.k === 'trabalhando') return 'Trabalhando: ' + ((p.st.ex && p.st.ex.tarefa) || 'execução aberta');
    if (p.w && p.w.fazendo) return andando(p.w) ? 'Indo ' + (p.w.fazendo.t.indexOf('conversando') === 0 || p.w.fazendo.t.indexOf('falando') === 0 || p.w.fazendo.t.indexOf('pedindo') === 0 ? 'até a sala ' + p.w.fazendo.sala.titulo : 'para ' + p.w.fazendo.sala.titulo) : p.w.fazendo.t.charAt(0).toUpperCase() + p.w.fazendo.t.slice(1);
    return '';
  }
  function mostrarCard(ctx, card, p, el) {
    var ab = abertas(tarefasDe(p)).length;
    card.innerHTML = '<b>' + esc(p.nome) + '</b><span>' + esc(p.cg.titulo) + '</span><span class="pz-card-st"><i style="background:' + corStatus(p.st.k) + '"></i>' + esc(p.st.t) + '</span>' +
      '<span class="pz-card-a">' + esc(agoraFazendo(p)) + '</span>' + (ab ? '<span>📋 ' + ab + ' tarefa' + (ab > 1 ? 's' : '') + ' na fila</span>' : '') + '<small>Clique para abrir o perfil' + (p.presidente ? '' : ' · arraste para mudar de sala') + '</small>';
    card.style.left = el.style.left; card.style.top = el.style.top; var tp = parseFloat(el.style.top), lf = parseFloat(el.style.left);
    card.classList.toggle('abaixo', tp < 30); card.classList.toggle('esq', lf < 12); card.classList.toggle('dir', lf > 88); card.hidden = false;
  }

  function dlg(ctx) { return ctx.mount.querySelector('#esc-dlg'); }
  function abrirDlg(d, html, cls) {
    d.className = 'dlg esc-dlg' + (cls ? ' ' + cls : ''); d.innerHTML = html;
    if (!d.open) d.showModal();
    d.querySelectorAll('[data-fechar]').forEach(function (b) { b.onclick = function () { d.close(); }; });
  }
  function avatarHTML(p) { return '<canvas class="pf-av" width="64" height="72" data-av="' + esc(p.id) + '" aria-hidden="true"></canvas>'; }
  function pintarAvatares(raiz, ctx) {
    raiz.querySelectorAll('canvas[data-av]').forEach(function (cv) {
      var p = ctx.m.todos.filter(function (q) { return q.id === cv.getAttribute('data-av'); })[0]; if (!p) return;
      var c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.fillStyle = clarear(p.sala.s.parede, 0.75); c.fillRect(0, 0, 64, 72);
      c.save(); c.translate(32, 68); c.scale(2.5, 2.5); emPe(c, 0, 0, p.v, 0, false); c.restore();
    });
  }

  function abrirPerfil(ctx, p, guia) {
    var d = dlg(ctx), emp = ctx.emp, porId = {}; emp.cargos.forEach(function (c) { porId[c.id] = c; });
    ctx.salaAberta = null;
    if (p.presidente) {
      var dadas = (A.tarefas || []).length;
      abrirDlg(d, '<div class="dlg-head"><div class="pf-top">' + avatarHTML(p) + '<div><span class="kc-canal">Direção</span><h3>Vinícius</h3><p class="caption">Presidente (Dono). Você aprova o que o Supervisor recomenda.</p></div></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
        '<dl class="dl"><dt>Esperando você</dt><dd>' + ctx.emRevisao + ' vídeo(s) em Revisão humana · <a href="#/producao">abrir Produção</a></dd><dt>Tarefas que você deu</dt><dd>' + dadas + ' no total · ' + abertas(A.tarefas || []).length + ' abertas</dd></dl>' +
        '<p class="caption">Nada é publicado sem a sua aprovação.</p>', 'pf');
      pintarAvatares(d, ctx); return;
    }
    var cg = p.cg, chefeC = porId[cg.chefe], chefeP = chefeC ? (ctx.m.porCargo[chefeC.id] || [])[0] : null;
    var ts = tarefasDe(p), ab = abertas(ts), exs = (p.ag.execucoes || []).slice().sort(function (a, b) { return (a.inicio || '') < (b.inicio || '') ? 1 : -1; });
    var guias = [['perfil', 'Perfil'], ['conversa', 'Conversar'], ['tarefa', 'Dar tarefa'], ['mover', 'Mover']];
    abrirDlg(d, '<div class="dlg-head"><div class="pf-top">' + avatarHTML(p) + '<div><span class="kc-canal">' + esc(p.sala.titulo === (emp.areas[cg.area] || cg.area) ? p.sala.titulo : p.sala.titulo + ' · ' + (emp.areas[cg.area] || cg.area)) + '</span><h3>' + esc(p.nome) + '</h3>' +
      '<p class="caption">' + cg.emoji + ' ' + esc(cg.titulo) + (chefeC ? ' · responde a ' + esc(chefeP ? chefeP.nome + ' (' + chefeC.titulo + ')' : chefeC.titulo) : '') + '</p>' +
      '<p class="pf-st"><i style="background:' + corStatus(p.st.k) + '"></i>' + esc(p.st.t) + (p.st.ex ? ' · última execução ' + quando(p.st.ex.inicio) : '') + '</p></div></div>' +
      '<button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
      '<div class="pf-guias" role="tablist">' + guias.map(function (g) { return '<button type="button" role="tab" data-guia="' + g[0] + '" aria-selected="' + (g[0] === guia) + '">' + g[1] + (g[0] === 'tarefa' && ab.length ? ' <span class="pf-n">' + ab.length + '</span>' : '') + '</button>'; }).join('') + '</div>' +
      '<div class="pf-corpo"></div>', 'pf');
    pintarAvatares(d, ctx);
    var corpo = d.querySelector('.pf-corpo');
    function ir(g) {
      d.querySelectorAll('[data-guia]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-guia') === g)); });
      if (g === 'perfil') {
        corpo.innerHTML = '<dl class="dl"><dt>Agora</dt><dd>' + esc(agoraFazendo(p) || '—') + '</dd><dt>Função</dt><dd>' + esc(cg.funcao) + '</dd><dt>Entrega</dt><dd>' + esc(cg.entrega) + '</dd><dt>Agente</dt><dd>' + esc(p.ag.id) + ' · ' + esc(p.ag.plataforma || 'Muse') + '</dd></dl>' +
          '<h4 class="mt-3">Tarefas (' + ab.length + ' abertas)</h4>' + listaTarefas(ts.slice(0, 8)) +
          '<h4 class="mt-3">Execuções reais (' + exs.length + ')</h4>' +
          (exs.length ? '<ul class="pf-ex">' + exs.slice(0, 8).map(function (e) { return '<li><span class="pf-r r-' + esc(e.resultado) + '">' + esc(ROT_RES[e.resultado] || e.resultado) + '</span><b>' + esc(e.tarefa || '') + '</b><small>' + quando(e.inicio) + (e.fim ? ' → ' + quando(e.fim) : '') + '</small>' + (e.resumo ? '<p>' + esc(String(e.resumo).slice(0, 260)) + '</p>' : '') + (e.erro ? '<p class="pf-erro">' + esc(String(e.erro).slice(0, 200)) + '</p>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="caption">Nenhuma execução registrada.</p>');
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
          A.api('/api/acao', { acao: 'tarefa_criar', cargo_id: cg.id, agente_id: p.ag.id, titulo: titulo, descricao: desc })
            .then(function (r) { (A.tarefas = A.tarefas || []).unshift({ id: r.id, cargo_id: cg.id, agente_id: p.ag.id, titulo: titulo, descricao: desc, status: 'aberta', criado_em: new Date().toISOString() }); ts = tarefasDe(p); ab = abertas(ts); ir('tarefa'); })
            .catch(function (e) { alert('Não criei a tarefa: ' + e.message); bt.disabled = false; });
        };
      } else if (g === 'mover') {
        var grupos = ctx.m.salas.filter(function (x) { return !x.s.comum; }).map(function (x) {
          return '<optgroup label="' + esc(x.titulo) + '">' + x.mesas.filter(function (ms) { return ms.tipo !== 'presidente'; }).reduce(function (acc, ms) { if (acc.ids[ms.cg.id]) return acc; acc.ids[ms.cg.id] = 1; acc.h += '<option value="' + esc(ms.cg.id) + '"' + (ms.cg.id === cg.id ? ' selected' : '') + '>' + esc(ms.cg.titulo) + (ms.tipo === 'vaga' ? ' (vaga)' : '') + '</option>'; return acc; }, { ids: {}, h: '' }).h + '</optgroup>';
        }).join('');
        corpo.innerHTML = '<form class="mv-form"><label class="caption" for="mv-c">Cargo / sala</label><select id="mv-c" class="input">' + grupos + '</select>' +
          '<label class="caption" for="mv-n">Nome da pessoa</label><input id="mv-n" class="input" maxlength="40" value="' + esc(p.nome) + '">' +
          '<button class="btn btn-primary btn-sm" type="submit">Salvar</button></form><p class="caption">Também dá para arrastar a pessoa no mapa até outra sala. As tarefas abertas dela vão junto.</p>';
        corpo.querySelector('.mv-form').onsubmit = function (ev) {
          ev.preventDefault(); var novo = this.querySelector('#mv-c').value, nome = this.querySelector('#mv-n').value.trim();
          salvarAgente(ctx, p, novo !== cg.id ? novo : null, nome && nome !== p.nome ? nome : null);
        };
      }
    }
    d.querySelectorAll('[data-guia]').forEach(function (b) { b.onclick = function () { ir(b.getAttribute('data-guia')); }; });
    ir(guia || 'perfil');
  }
  function listaTarefas(ts) {
    if (!ts.length) return '<p class="caption">Nenhuma tarefa.</p>';
    return '<ul class="pf-tf">' + ts.map(function (t) {
      var aberta = t.status === 'aberta' || t.status === 'em_execucao' || t.status === 'bloqueada';
      return '<li><span class="pf-r r-' + esc(t.status) + '">' + esc(ROT_TAREFA[t.status] || t.status) + '</span><b>' + esc(t.titulo) + '</b><small>' + quando(t.criado_em) + (t.atualizado_por && t.status !== 'aberta' ? ' · ' + esc(t.atualizado_por) : '') + '</small>' +
        (t.resumo ? '<p>' + esc(String(t.resumo).slice(0, 240)) + '</p>' : '') + (aberta && t.status === 'aberta' ? '<button type="button" class="btn btn-ghost btn-sm" data-cancelar="' + t.id + '">Cancelar</button>' : '') + '</li>';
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
        delete MUNDO.andarilhos[ag.id];
      }
      dlg(ctx).close(); render(MUNDO.params, MUNDO.mount);
    }).catch(function (e) { alert('Não salvei: ' + e.message); });
  }
  function confirmarMover(ctx, p, s) {
    var d = dlg(ctx), opcoes = {}; s.mesas.forEach(function (ms) { if (ms.tipo !== 'presidente') opcoes[ms.cg.id] = opcoes[ms.cg.id] || { cg: ms.cg, vaga: ms.tipo === 'vaga' || ms.tipo === 'fase2' || ms.tipo === 'demanda', rot: ms.tipo === 'demanda' ? 'sem agente (Claude Code)' : ms.tipo === 'fase2' ? 'vaga · fase 2' : 'vaga' }; });
    var lst = Object.keys(opcoes).map(function (k) { return opcoes[k]; });
    var pre = lst.filter(function (o) { return o.vaga; })[0] || lst[0];
    ctx.salaAberta = null;
    abrirDlg(d, '<div class="dlg-head"><div><span class="kc-canal">Mudar de sala</span><h3>' + esc(p.nome) + ' → ' + esc(s.titulo) + '</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
      '<p class="caption">Hoje: ' + esc(p.cg.titulo) + ' (' + esc(p.sala.titulo) + '). Escolha o novo cargo:</p><form class="mv-lista">' +
      lst.map(function (o) { return '<label class="mv-op"><input type="radio" name="cg" value="' + esc(o.cg.id) + '"' + (o === pre ? ' checked' : '') + '> <span>' + o.cg.emoji + ' ' + esc(o.cg.titulo) + '</span><small>' + (o.vaga ? o.rot : 'ocupado: ' + esc((ctx.m.porCargo[o.cg.id] || []).map(function (q) { return q.nome; }).join(', '))) + '</small></label>'; }).join('') +
      '<div class="dlg-acoes"><button type="button" class="btn btn-ghost btn-sm" data-fechar>Cancelar</button><button class="btn btn-primary btn-sm" type="submit">Mover</button></div></form>');
    d.querySelector('.mv-lista').onsubmit = function (ev) { ev.preventDefault(); var v = this.querySelector('input:checked'); if (v) salvarAgente(ctx, p, v.value, null); };
  }

  function abrirSala(ctx, s) {
    if (!s) return;
    var d = dlg(ctx), m = ctx.m, porId = {}; ctx.emp.cargos.forEach(function (c) { porId[c.id] = c; });
    var cor = s.s.parede, larg = 520, alt = Math.round(larg * s.h / RW);
    var linhas;
    if (s.s.comum) {
      var aqui = m.todos.filter(function (p) { return p.w && p.w.sala === s && !p.presidente && p.st.k !== 'trabalhando'; });
      linhas = '<h4>Quem está aqui agora</h4>' + (aqui.length ? '<ul class="sl-lista">' + aqui.map(function (p) { return pessoaLinha(p); }).join('') + '</ul>' : '<p class="caption">Ninguém agora.</p>') +
        '<p class="caption">Áreas comuns: quem não tem execução aberta circula por aqui.</p>';
    } else {
      linhas = '<ul class="sl-lista">' + s.mesas.map(function (ms) {
        if (ms.p) return pessoaLinha(ms.p);
        var rot = ms.tipo === 'vaga' ? 'Mesa vaga' : ms.tipo === 'fase2' ? 'Fase 2 · vaga' : 'Claude Code · sob demanda';
        return '<li class="sl-vaga"><span class="sl-dot" style="background:' + (ms.tipo === 'vaga' ? '#fbbf24' : '#9ca3af') + '"></span><div><b>' + ms.cg.emoji + ' ' + esc(ms.cg.titulo) + '</b><small>' + rot + ': ninguém registrou execução neste cargo</small></div>' +
          '<div class="sl-acoes">' + (ms.cg.plataforma === 'Muse' ? '<button type="button" class="btn btn-secondary btn-sm" data-instr="' + esc(ms.cg.id) + '">Instruções p/ o Muse</button>' : '') + '<button type="button" class="btn btn-ghost btn-sm" data-tarefa-cargo="' + esc(ms.cg.id) + '">Dar tarefa</button></div></li>';
      }).join('') + '</ul>';
    }
    abrirDlg(d, '<div class="sl-head" style="--sala:' + cor + '">' + (s.canal && s.canal.logo_url ? '<img src="' + esc(s.canal.logo_url) + '" alt="">' : '') + '<div><span>' + (s.s.comum ? 'Área comum' : s.canal ? 'Sala do canal' : 'Sala') + '</span><h3>' + esc(s.titulo) + '</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
      '<canvas class="sl-vista" width="' + larg + '" height="' + alt + '" aria-label="Vista ao vivo da sala ' + esc(s.titulo) + '"></canvas>' + linhas + '<div class="sl-form"></div>', 'sl');
    ctx.salaAberta = s; ctx.vista = d.querySelector('.sl-vista'); vistaSala(ctx);
    d.addEventListener('close', function () { ctx.salaAberta = null; }, { once: true });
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
    var i = p.i != null ? p.i : null, ab = abertas(tarefasDe(p)).length;
    return '<li><span class="sl-dot" style="background:' + corStatus(p.st.k) + '"></span><div><b>' + esc(p.nome) + '</b><small>' + p.cg.emoji + ' ' + esc(p.cg.titulo) + ' · ' + esc(p.st.t) + (ab ? ' · 📋 ' + ab : '') + '</small><small class="sl-agora">' + esc(agoraFazendo(p)) + '</small></div>' +
      '<div class="sl-acoes"><button type="button" class="btn btn-secondary btn-sm" data-perfil="' + i + '" data-g="conversa"' + (p.presidente ? ' hidden' : '') + '>Conversar</button><button type="button" class="btn btn-ghost btn-sm" data-perfil="' + i + '"' + (p.presidente ? ' data-g="perfil"' : ' data-g="tarefa"') + '>' + (p.presidente ? 'Perfil' : 'Dar tarefa') + '</button>' + (p.presidente ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-perfil="' + i + '" data-g="perfil">Perfil</button>') + '</div></li>';
  }
  function vistaSala(ctx) {
    var s = ctx.salaAberta, v = ctx.vista; if (!s || !v || !document.body.contains(v)) return;
    var c = v.getContext('2d'); c.imageSmoothingEnabled = false;
    c.drawImage(ctx.cv, (s.x - 4) * 2, s.y * 2, (RW + 8) * 2, (s.h + 4) * 2, 0, 0, v.width, v.height);
  }

  function render(params, mount) {
    if (aba === 'organograma') return renderOrganograma(params, mount);
    return renderPredio(params, mount);
  }
  /* troca o desenho (5, 3 ou 2 colunas) quando a largura da tela muda de faixa */
  var tRes = null;
  window.addEventListener('resize', function () {
    clearTimeout(tRes); tRes = setTimeout(function () {
      var mt = MUNDO.mount; if (!mt || !document.body.contains(mt) || aba !== 'escritorio' || document.querySelector('dialog[open]')) return;
      if (!mt.querySelector('.esc-mapa')) return;
      var w = mt.clientWidth, cols = w >= 980 ? 5 : w >= 620 ? 3 : 2;
      if (cols !== MUNDO.cols) render(MUNDO.params, mt);
    }, 200);
  });

  A.registerPage({ id: 'escritorio', rota: '/escritorio', titulo: 'Escritório', data: ['agentes', 'rotinas', 'episodios', 'empresa', 'canais', 'metas'], render: render });
})();

/* escritorio.js — #/escritorio · A empresa Abacaxy em pixel art isométrica.
   Aba Escritório: um prédio com uma sala por área do organograma (dataset empresa); cada cargo tem
   a sua mesa. O que cada um FAZ vem do status REAL dos agentes (execuções registradas via MCP pelo Muse):
     em execução → sentado digitando · bloqueado/falhou → na mesa com alerta vermelho
     ocupado sem tarefa agora → de pé ao lado da mesa · sem registro → de pé, apagado
     mesa vaga → cadeira vazia com etiqueta "VAGA ABERTA". Nada simulado.
   Aba Organograma: a árvore da empresa, com instruções prontas para criar cada agente no Muse. */
(function () {
  'use strict';
  var A = window.Abacaxi;
  if (!A) return;
  var esc = A.utils.escapeHtml;

  /* ---------------------------------------------------------------- geometria isométrica */
  var W = 500, H = 300, TW = 32, TH = 16, OX = 13 * 16 + 12, OY = 58;
  function P(x, y, z) { return [Math.round(OX + (x - y) * TW / 2), Math.round(OY + (x + y) * TH / 2 - (z || 0))]; }
  function poly(c, pts, cor) { c.fillStyle = cor; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.fill(); }
  /* caixa: x,y no chão (tiles), w,d tamanho, z altura da base, h altura (px). cores [topo, frente(y+d), lado(x+w)] */
  function caixa(c, x, y, w, d, z, h, cor) {
    var t = z + h;
    poly(c, [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, t), P(x + w, y, t)], cor[2]);
    poly(c, [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, t), P(x, y + d, t)], cor[1]);
    poly(c, [P(x, y, t), P(x + w, y, t), P(x + w, y + d, t), P(x, y + d, t)], cor[0]);
  }
  function chao(c, x, y, w, d, cor, z) { z = z || 0; poly(c, [P(x, y, z), P(x + w, y, z), P(x + w, y + d, z), P(x, y + d, z)], cor); }
  function faceY(c, x0, x1, y, z0, z1, cor) { poly(c, [P(x0, y, z0), P(x1, y, z0), P(x1, y, z1), P(x0, y, z1)], cor); }
  function faceX(c, x, y0, y1, z0, z1, cor) { poly(c, [P(x, y0, z0), P(x, y1, z0), P(x, y1, z1), P(x, y0, z1)], cor); }
  function sprite(c, a, fn) { c.save(); c.translate(a[0], a[1]); c.scale(1.5, 1.5); fn([0, 0]); c.restore(); }
  function px(c, x, y, w, h, cor) { c.fillStyle = cor; c.fillRect(Math.round(x), Math.round(y), w, h); }

  /* ---------------------------------------------------------------- paleta natural */
  var MESA = ['#d38a45', '#a9632d', '#8c5025'], DIVISORIA = ['#cbd6de', '#8ea5b7', '#7a8fa1'], ARMARIO = ['#b9bec4', '#9097a0', '#7c838c'];
  var CADEIRA = ['#3a4a73', '#2b3858', '#24304c'], MONITOR = ['#2a2f38', '#1d2129', '#262b33'];
  var VIDRO = ['rgba(200,225,235,.9)', 'rgba(170,205,220,.45)', 'rgba(150,190,205,.5)'];
  var MADEIRA = ['#9a4f2c', '#7a3d21', '#6a341c'];
  var PELES = ['#f2cba8', '#e3b08a', '#c98e62', '#a06a43', '#7a4a2c', '#5a3520'];
  var CABELOS = ['#1c1917', '#3a2a1f', '#5b3b24', '#8a6239', '#b88c5a', '#9aa0a6', '#6b2a1c', '#2a2622'];
  var ROUPAS = ['#2e3440', '#3f4a5a', '#5a6170', '#6b705c', '#7a5c4a', '#e4dfd6', '#34495e', '#4a4a4a'];
  var CALCAS = ['#23272f', '#2f3542', '#3b3a36', '#4d4436'];
  var ESTILOS = ['curto', 'longo', 'coque', 'careca', 'cacheado', 'franja'];

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function visual(id) {
    var h = hash(id);
    return { pele: PELES[h % PELES.length], cabelo: CABELOS[(h >>> 3) % CABELOS.length], roupa: ROUPAS[(h >>> 6) % ROUPAS.length],
      calca: CALCAS[(h >>> 9) % CALCAS.length], estilo: ESTILOS[(h >>> 12) % ESTILOS.length], gravata: (h >>> 15) % 3 === 0 };
  }

  /* ---------------------------------------------------------------- personagens pixel a pixel */
  function cabelo(c, x, y, v, frente) {
    var cor = v.cabelo;
    if (v.estilo === 'careca') { px(c, x + 1, y, 4, 1, v.pele); return; }
    px(c, x, y - 1, 6, 2, cor);
    if (!frente) px(c, x, y + 1, 6, 4, cor);
    else { px(c, x, y + 1, 1, 2, cor); px(c, x + 5, y + 1, 1, 2, cor); if (v.estilo === 'franja') px(c, x + 1, y + 1, 4, 1, cor); }
    if (v.estilo === 'longo') { px(c, x - 1, y, 1, 7, cor); px(c, x + 6, y, 1, 7, cor); }
    if (v.estilo === 'coque') px(c, x + 2, y - 3, 2, 2, cor);
    if (v.estilo === 'cacheado') { px(c, x - 1, y - 1, 8, 3, cor); px(c, x + 1, y - 2, 4, 1, cor); }
  }
  /* sentado de costas olhando o monitor (âncora = assento) */
  function sentadoCostas(c, a, v, t, digitando) {
    var x = a[0] - 4, y = a[1] - 17, b = digitando ? ((t >> 1) & 1) : 0, cab = digitando ? ((t >> 3) & 1) : 0;
    px(c, x, y + 8, 8, 9, v.roupa); px(c, x, y + 8, 8, 1, 'rgba(255,255,255,.12)');
    px(c, x - 1, y + 9 + b, 2, 5, v.roupa); px(c, x + 7, y + 10 - b, 2, 5, v.roupa);
    px(c, x + 3, y + 7, 2, 1, v.pele);
    px(c, x + 1, y + 1 - cab, 6, 6, v.pele);
    cabelo(c, x + 1, y + 1 - cab, v, false);
  }
  /* de pé, de frente (âncora = pés). passo 0 parado, 1/2 alterna */
  function emPe(c, a, v, passo, apagado) {
    if (apagado) c.globalAlpha = 0.55;
    var x = a[0] - 4, y = a[1] - 21, l = passo === 1 ? 1 : 0, r = passo === 2 ? 1 : 0;
    px(c, a[0] - 4, a[1] - 1, 8, 2, 'rgba(0,0,0,.18)');
    px(c, x + 1, y + 14, 3, 6 - l, v.calca); px(c, x + 4, y + 14, 3, 6 - r, v.calca);
    px(c, x + 1, y + 20 - l, 3, 1, '#1a1a1a'); px(c, x + 4, y + 20 - r, 3, 1, '#1a1a1a');
    px(c, x, y + 7, 8, 8, v.roupa);
    px(c, x - 1, y + 8 + r, 1, 5, v.roupa); px(c, x + 8, y + 8 + l, 1, 5, v.roupa);
    px(c, x - 1, y + 13 + r, 1, 1, v.pele); px(c, x + 8, y + 13 + l, 1, 1, v.pele);
    if (v.gravata) { px(c, x + 3, y + 7, 2, 1, '#f3f0ea'); px(c, x + 3, y + 8, 2, 4, '#7a2e2e'); }
    px(c, x + 1, y + 1, 6, 6, v.pele);
    px(c, x + 2, y + 4, 1, 1, '#1b1b1b'); px(c, x + 5, y + 4, 1, 1, '#1b1b1b');
    cabelo(c, x + 1, y + 1, v, true);
    c.globalAlpha = 1;
  }
  function sentadoFrente(c, a, v) {
    var x = a[0] - 4, y = a[1] - 16;
    px(c, x, y + 7, 8, 9, v.roupa);
    px(c, x + 3, y + 7, 2, 1, '#f3f0ea'); px(c, x + 3, y + 8, 2, 4, '#2c3e66');
    px(c, x - 1, y + 9, 1, 5, v.roupa); px(c, x + 8, y + 9, 1, 5, v.roupa);
    px(c, x + 1, y + 1, 6, 6, v.pele);
    px(c, x + 2, y + 4, 1, 1, '#1b1b1b'); px(c, x + 5, y + 4, 1, 1, '#1b1b1b');
    cabelo(c, x + 1, y + 1, v, true);
  }

  /* ---------------------------------------------------------------- móveis */
  function monitor(c, x, y, ligado, t, seed) {
    caixa(c, x + 0.32, y + 0.05, 0.16, 0.12, 10, 3, MONITOR);
    caixa(c, x, y, 0.8, 0.1, 13, 10, MONITOR);
    var d = y + 0.1;
    faceY(c, x + 0.08, x + 0.72, d, 14.5, 21.5, ligado ? '#10291d' : '#161c26');
    if (ligado) for (var i = 0; i < 4; i++) {
      var len = 0.12 + ((hash(seed + i + ((t >> 3) % 6)) % 40) / 100);
      faceY(c, x + 0.14, x + 0.14 + len, d, 20 - i * 1.6, 20.6 - i * 1.6, i % 2 ? '#4ade80' : '#7dd3fc');
    }
  }
  function cadeiraAssento(c, x, y) { caixa(c, x - 0.05, y - 0.05, 0.1, 0.1, 0, 6, ['#444', '#333', '#2a2a2a']); caixa(c, x - 0.32, y - 0.32, 0.64, 0.64, 6, 3, CADEIRA); }
  function cadeiraEncosto(c, x, y) { caixa(c, x - 0.3, y + 0.24, 0.6, 0.1, 9, 9, CADEIRA); }
  function planta(c, x, y) {
    caixa(c, x, y, 0.5, 0.5, 0, 7, ['#b5793f', '#8d5a2b', '#7a4c24']);
    var p = P(x + 0.25, y + 0.25, 7);
    px(c, p[0] - 5, p[1] - 9, 10, 8, '#2f7a3a'); px(c, p[0] - 3, p[1] - 13, 6, 5, '#3d9447'); px(c, p[0] - 6, p[1] - 5, 3, 3, '#256b31'); px(c, p[0] + 3, p[1] - 7, 3, 3, '#256b31');
  }

  /* ---------------------------------------------------------------- planta baixa */
  var GX = 17, GY = 13;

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
        '<dt>Quem ocupa</dt><dd>' + (o.ags ? o.ags.map(function (a) { return esc(a.nome) + ' <span class="caption">(' + esc(a.id) + ')</span>'; }).join('<br>') : esc(c.plataforma === 'humano' ? 'Vinícius' : c.plataforma === 'Claude Code' ? 'Claude Code (desenvolvimento do app)' : 'ninguém ainda')) + '</dd>' +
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
        '<small>' + esc(o.ags ? o.ags.map(function (a) { return a.nome; }).join(', ') : o.t) + '</small></span><i class="org-dot" title="' + esc(o.t) + '"></i></button>';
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

  /* ---------------------------------------------------------------- UM escritório gigante com as 12 salas dentro */
  var SALAS = [
    { id: 'direcao', titulo: 'Direção', areas: ['topo'], piso: ['#cfc2e6', '#c4b6de'] },
    { id: 'youtube', titulo: 'YouTube', areas: ['youtube'], piso: ['#e6c4c0', '#dcb7b2'] },
    { id: 'instagram', titulo: 'Instagram', areas: ['instagram'], piso: ['#e6c6dd', '#dbb8d1'] },
    { id: 'afiliados', titulo: 'Afiliados', areas: ['afiliados'], piso: ['#e8d4b5', '#ddc7a5'] },
    { id: 'tecnologia', titulo: 'Tecnologia', areas: ['tecnologia'], piso: ['#bfd3e6', '#b1c7dc'] },
    { id: 'dados', titulo: 'Dados', areas: ['dados'], piso: ['#c3e0e3', '#b5d5d9'] },
    { id: 'financeiro', titulo: 'Financeiro', areas: ['financeiro'], piso: ['#c6e3c5', '#b8d8b6'] },
    { id: 'juridico', titulo: 'Jurídico', areas: ['juridico'], piso: ['#d9d4c4', '#cec8b6'] },
    { id: 'rh', titulo: 'RH de IA', areas: ['rh'], piso: ['#d7e6bf', '#cadbb0'] },
    { id: 'marketing', titulo: 'Marketing', areas: ['marketing'], piso: ['#f0d6b8', '#e6c9a7'] },
    { id: 'vendas', titulo: 'Vendas', areas: ['vendas'], piso: ['#f1e2b0', '#e8d69f'] },
    { id: 'atendimento', titulo: 'Atendimento', areas: ['atendimento'], piso: ['#f0cbcf', '#e6bcc1'] }
  ];
  var CEL_X = 3.1, CEL_Y = 3.3, CORR = 1.4, LARG_MAX = 34;

  function estado(ag) {
    var ex = (ag.execucoes || []).slice().sort(function (a, b) { return (a.inicio || '') < (b.inicio || '') ? 1 : -1; })[0];
    if (!ex) return { k: 'sem', t: 'Sem execução ainda', ex: null };
    if (ex.resultado === 'em_execucao') {
      var horas = (Date.now() - new Date(ex.inicio).getTime()) / 36e5;
      if (horas > 6) return { k: 'sem', t: 'Sem fim registrado há ' + Math.round(horas) + ' h', ex: ex };
      return { k: 'trabalhando', t: 'Trabalhando', ex: ex };
    }
    if ((ex.resultado === 'bloqueado' || ex.resultado === 'falhou') && !ex.resolvido) return { k: 'pendencia', t: ex.resultado === 'falhou' ? 'Falhou' : 'Bloqueado', ex: ex };
    return { k: 'espera', t: 'Aguardando próxima tarefa', ex: ex };
  }

  /* agentes que ocupam o cargo DE VERDADE: ligados ao cargo, não arquivados e com pelo menos uma execução registrada */
  function agentesReais(cg, agentesPorId) {
    return (cg.agentes || []).map(function (id) { return agentesPorId[id]; })
      .filter(function (a) { return a && !a.arquivado && (a.execucoes || []).length; });
  }

  function estadoCargo(cg, agentesPorId) {
    if (cg.plataforma === 'humano') return { k: 'chefe', t: 'Você', ags: [] };
    var ags = agentesReais(cg, agentesPorId);
    if (ags.length) {
      var sts = ags.map(estado), ordem = ['trabalhando', 'pendencia', 'espera', 'sem'];
      sts.sort(function (a, b) { return ordem.indexOf(a.k) - ordem.indexOf(b.k); });
      return { k: sts[0].k, t: sts[0].t, ex: sts[0].ex, ags: ags };
    }
    if (cg.plataforma === 'Claude Code') return { k: 'espera', t: 'Sob demanda', ags: [] };
    if (cg.fase === 'fase2') return { k: 'fase2', t: 'Fase 2 · vaga', ags: [] };
    return { k: 'vaga', t: 'Vaga aberta', ags: [] };
  }

  function montarMapa(emp, agentesPorId) {
    var salas = SALAS.map(function (s) {
      var gente = emp.cargos.filter(function (c) { return s.areas.indexOf(c.area) >= 0; });
      var chefes = {}; gente.forEach(function (c) { if (gente.some(function (x) { return x.chefe === c.id; })) chefes[c.id] = true; });
      gente.sort(function (a, b) { return (chefes[b.id] ? 1 : 0) - (chefes[a.id] ? 1 : 0); });
      var n = gente.length, cols = n <= 3 ? n : (n <= 6 ? 3 : 4), rows = Math.ceil(n / cols);
      return { sala: s, gente: gente, cols: cols, w: cols * CEL_X + 0.7, d: rows * CEL_Y + 1.0, fase2: gente.length && gente.every(function (c) { return c.fase === 'fase2'; }) };
    }).filter(function (s) { return s.gente.length; });
    var x = 0, y = 0, linha = 0;
    salas.forEach(function (s) {
      if (x > 0 && x + s.w > LARG_MAX) { x = 0; y += linha + CORR; linha = 0; }
      s.x = x; s.y = y; x += s.w + CORR; linha = Math.max(linha, s.d);
    });
    var gx = Math.max.apply(null, salas.map(function (s) { return s.x + s.w; })), gy = y + linha;
    var pad = 16, todos = [];
    salas.forEach(function (s) {
      s.pessoas = s.gente.map(function (c, i) {
        var p = { cg: c, st: estadoCargo(c, agentesPorId), v: visual(c.id), i: todos.length, sala: s,
          mesa: [s.x + 0.4 + (i % s.cols) * CEL_X, s.y + 0.75 + Math.floor(i / s.cols) * CEL_Y] };
        todos.push(p); return p;
      });
    });
    return { salas: salas, todos: todos, gx: gx, gy: gy, w: Math.ceil((gx + gy) * TW / 2 + pad * 2), h: Math.ceil(60 + (gx + gy) * TH / 2 + pad), ox: gy * TW / 2 + pad, oy: 60 };
  }

  function desenharMapa(c, m, t) {
    OX = m.ox; OY = m.oy;
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.fillStyle = '#121822'; c.fillRect(0, 0, m.w, m.h);
    /* chão do prédio (corredores) e paredes externas */
    for (var x = 0; x < Math.ceil(m.gx); x++) for (var y = 0; y < Math.ceil(m.gy); y++) chao(c, x, y, Math.min(1, m.gx - x), Math.min(1, m.gy - y), (x + y) % 2 ? '#5d6878' : '#566170');
    caixa(c, -0.3, -0.3, m.gx + 0.3, 0.3, 0, 44, ['#e3ebe8', '#a9bcb8', '#93a7a3']);
    caixa(c, -0.3, 0, 0.3, m.gy, 0, 44, ['#e3ebe8', '#a9bcb8', '#97aba7']);
    for (var j = 1; j + 1.6 < m.gx; j += 3.2) { faceY(c, j, j + 1.8, 0, 20, 37, '#2d3d58'); faceY(c, j + 0.1, j + 0.6, 0, 22, 35, '#40567a'); }
    /* salas: piso próprio + paredes baixas de vidro */
    m.salas.forEach(function (s) {
      for (var a = 0; a < Math.ceil(s.w); a++) for (var b = 0; b < Math.ceil(s.d); b++) chao(c, s.x + a, s.y + b, Math.min(1, s.w - a), Math.min(1, s.d - b), s.fase2 ? ((a + b) % 2 ? '#8a8f98' : '#828790') : s.sala.piso[(a + b) % 2]);
      caixa(c, s.x, s.y, s.w, 0.08, 0, 16, VIDRO);
      caixa(c, s.x, s.y, 0.08, s.d, 0, 16, VIDRO);
    });
    /* mesas e pessoas em ordem de profundidade */
    m.todos.slice().sort(function (a, b) { return (a.mesa[0] + a.mesa[1]) - (b.mesa[0] + b.mesa[1]); }).forEach(function (p) { mesaPessoa(c, p, t); });
    /* vidro da frente das salas por cima (fecha cada sala) */
    m.salas.forEach(function (s) {
      caixa(c, s.x, s.y + s.d - 0.08, s.w, 0.08, 0, 16, VIDRO);
      caixa(c, s.x + s.w - 0.08, s.y, 0.08, s.d - 1.4, 0, 16, VIDRO);
    });
  }

  function mesaPessoa(c, p, t) {
    var x = p.mesa[0], y = p.mesa[1], k = p.st.k, sentado = k === 'trabalhando' || k === 'pendencia' || k === 'chefe';
    caixa(c, x, y, 2.1, 0.1, 0, 18, DIVISORIA);
    caixa(c, x + 0.2, y + 0.2, 1.7, 0.8, 0, 10, k === 'chefe' ? ['#a8643a', '#7f4a29', '#6b3e22'] : MESA);
    monitor(c, x + 0.6, y + 0.28, sentado, t, p.cg.id);
    var cx = x + 1.05, cy = y + 1.55;
    cadeiraAssento(c, cx, cy);
    if (sentado) sprite(c, P(cx, cy, 9), function (o) { sentadoCostas(c, o, p.v, t + p.i * 5, k !== 'chefe'); });
    cadeiraEncosto(c, cx, cy);
    if (k === 'pendencia') { var q = P(x + 1.7, y + 0.6, 10); px(c, q[0] - 2, q[1] - 6, 5, 6, (t >> 2) & 1 ? '#ef4444' : '#b91c1c'); px(c, q[0], q[1] - 5, 1, 3, '#fff'); px(c, q[0], q[1] - 1, 1, 1, '#fff'); }
    if (sentado) { var hc = P(cx, cy, 9); p.cabeca = [hc[0], hc[1] - 30]; return; }
    if (k === 'espera' || k === 'sem') { var a = P(x + 2.05, y + 1.5, 0); sprite(c, a, function (o) { emPe(c, o, p.v, 0, k === 'sem'); }); p.cabeca = [a[0], a[1] - 36]; return; }
    var e = P(cx, cy, 12); p.cabeca = [e[0], e[1] - 14];
  }

  function tagPessoa(p) {
    var cls = { trabalhando: 'px-st-ok', pendencia: 'px-st-bad', espera: 'px-st-wait', sem: 'px-st-off', vaga: 'px-st-vaga', fase2: 'px-st-off', chefe: 'px-st-ok' }[p.st.k];
    var nome = p.cg.titulo.replace(/ — Caxy$/, '').replace(/^Social Media /, 'Social ').replace(/^Roteirista /, 'Rot. ').replace(/^Gerente de /, 'Ger. ');
    return '<button type="button" class="px-tag org-tag t-' + p.st.k + '" data-cargo="' + esc(p.cg.id) + '" title="' + esc(p.cg.titulo + ' — ' + p.st.t) + '"><span class="px-name ' + cls + '"><i class="org-tag-dot"></i>' + esc(nome.toUpperCase()) + '</span></button>';
  }

  function renderPredio(params, mount) {
    var emp = A.data.empresa;
    if (!emp || !emp.cargos) { aba = 'organograma'; return renderOrganograma(params, mount); }
    var agentesPorId = {}; ((A.data.agentes && A.data.agentes.agentes) || []).forEach(function (a) { agentesPorId[a.id] = a; });
    var eps = (A.data.episodios && A.data.episodios.episodios) || [];
    var emRevisao = eps.filter(function (e) { return e.etapa === 8; }).length;
    var emProducao = eps.filter(function (e) { return e.etapa >= 1 && e.etapa <= 7; }).length;
    var m = montarMapa(emp, agentesPorId);
    m.todos.forEach(function (p) { if (p.st.k === 'chefe') p.st.t = emRevisao ? emRevisao + ' p/ revisar' : 'Em dia'; });
    var cont = function (k) { return m.todos.filter(function (p) { return p.st.k === k; }).length; };
    var atv = (A.atividades || []).slice(0, 5);
    var placas = m.salas.map(function (s) { OX = m.ox; OY = m.oy; var q = P(s.x + 0.15, s.y + 0.15, 20); return '<span class="sala-placa' + (s.fase2 ? ' f2' : '') + '" style="left:' + (q[0] / m.w * 100) + '%;top:' + (q[1] / m.h * 100) + '%">' + esc(s.sala.titulo.toUpperCase()) + (s.fase2 ? ' · FASE 2' : '') + '</span>'; }).join('');

    mount.innerHTML =
      '<div class="page-bar"><div><h1 class="page-title">Escritório</h1><p class="page-sub">Um escritório só, com as 12 salas da empresa. Cada agente aparece trabalhando apenas quando registra uma execução real pelo Muse.</p></div></div>' + abas() +
      '<div class="org-kpis"><div class="k-ok"><b class="num">' + cont('trabalhando') + '</b><span>trabalhando agora</span></div><div><b class="num">' + (cont('espera') + cont('sem') + cont('pendencia')) + '</b><span>ocupados, sem tarefa aberta</span></div><div class="k-vaga"><b class="num">' + (cont('vaga') + cont('fase2')) + '</b><span>mesas vagas</span></div><div><b class="num">' + emProducao + ' · ' + emRevisao + '</b><span>em produção · p/ você</span></div></div>' +
      '<div class="px-wrap mapa-wrap"><div class="px-scroll"><div class="px-office mapa" style="aspect-ratio:' + m.w + ' / ' + m.h + '"><canvas width="' + m.w * 2 + '" height="' + m.h * 2 + '" role="img" aria-label="Escritório da Abacaxy com 12 salas"></canvas>' +
      '<div class="px-labels">' + placas + m.todos.map(tagPessoa).join('') + '</div></div></div></div>' +
      '<div class="px-win px-chat org-tl"><div class="px-win-bar"><span>Linha do tempo</span><span aria-hidden="true">▭ ✕</span></div><div class="px-chat-body">' +
      (atv.length ? atv.map(function (a) { return '<p><b>' + esc(a.ator || 'sistema') + ':</b> ' + esc(String(a.mensagem || '').slice(0, 120)) + '</p>'; }).join('') : '<p class="px-dim">Sem atividades registradas ainda.</p>') +
      '</div><a class="px-chat-input" href="#/chat"><span>Falar com o Caxy…</span><span aria-hidden="true">➤</span></a></div>' +
      '<div class="px-legend"><span><i style="background:#4ade80"></i>Trabalhando: execução aberta (últimas 6 h)</span><span><i style="background:#f87171"></i>Bloqueado ou falhou</span><span><i style="background:#93c5fd"></i>Ocupado, sem tarefa aberta</span><span><i style="background:#9ca3af"></i>Sem execução / sem fim registrado</span><span><i style="background:#fbbf24"></i>Mesa vaga: ninguém registrou execução neste cargo</span></div>' +
      '<dialog class="dlg" id="org-dlg"></dialog>';
    ligarAbas(params, mount);

    var cv = mount.querySelector('.mapa canvas'), c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    var tags = mount.querySelectorAll('.mapa .org-tag');
    var reduz = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function quadro(t) {
      desenharMapa(c, m, t);
      m.todos.forEach(function (p, i) { var el = tags[i]; if (el && p.cabeca) { el.style.left = (p.cabeca[0] / m.w * 100) + '%'; el.style.top = (p.cabeca[1] / m.h * 100) + '%'; el.style.zIndex = Math.round(p.cabeca[1]); } });
    }
    var t = 0, ultimo = 0;
    function loop(ts) { if (!document.body.contains(cv)) return; if (ts - ultimo > 90) { ultimo = ts; t++; quadro(t); } requestAnimationFrame(loop); }
    quadro(0); if (!reduz) requestAnimationFrame(loop);
    var scr = mount.querySelector('.mapa-wrap .px-scroll'); if (scr && scr.scrollWidth > scr.clientWidth) scr.scrollLeft = (scr.scrollWidth - scr.clientWidth) * 0.35;
    ligarDialogoCargo(mount, emp, agentesPorId, { revisao: emRevisao });
  }

  function render(params, mount) {
    if (aba === 'organograma') return renderOrganograma(params, mount);
    return renderPredio(params, mount);
  }

  A.registerPage({ id: 'escritorio', rota: '/escritorio', titulo: 'Escritório', data: ['agentes', 'rotinas', 'episodios', 'empresa'], render: render });
})();

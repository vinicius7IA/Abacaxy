/* ==========================================================================
   rotina-dia.js — Agenda de reuniões, relatório da daily, rotina de hoje por time e POPs.
   Usado no topo de #/rotinas. Tudo vem do banco (dados reais):
   - agenda: empresa.ritos (definida pelo Presidente em 07/12/2026; começa 08/12 às 08:00)
   - rotina de cada agente: agentes[].horario + objetivo ("ROTINA DIÁRIA HH:MM — … Entrega do dia: …")
   - entregas: tabela rotina_entregas (o agente registra com abacaxy_entregar_rotina)
   - relatório da daily: abacaxy_relatorio_daily (por time e o consolidado ao Presidente às 08:30)
   - POPs: dataset pops (abacaxy_salvar_pop)
   Sem registro = "sem entrega registrada" / "ainda não chegou" — nunca inventado.
   ========================================================================== */
(function () {
  'use strict';
  var A = window.Abacaxi;
  var FUSO = 'America/Bahia';
  var estado = { area: 'todas', pop: null };

  function esc(v) { return A.utils.escapeHtml(v); }
  function hojeISO() { return new Date().toLocaleDateString('sv-SE', { timeZone: FUSO }); }
  function agoraHM() { return new Date().toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hour12: false }); }
  function hora(iso) { return iso ? new Date(iso).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }) : ''; }
  function dataBR(iso) { var p = String(iso || '').slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; }
  function md(t) {
    return esc(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/^#{1,6}\s*(.+)$/gm, '<b>$1</b>').replace(/^\s*[-*]\s+/gm, '• ').replace(/\n/g, '<br>');
  }

  function parseRotina(a, cargo) {
    var o = String(a.objetivo || ''), m = o.match(/^ROTINA DI[ÁA]RIA\s+(\d{1,2}:\d{2})\s*[—-]\s*([\s\S]*?)(?:\s*Entrega do dia:\s*([\s\S]*))?$/i);
    return { horario: a.horario || (m && m[1]) || null, tarefa: m ? m[2].trim() : (o || null), entrega: m && m[3] ? m[3].trim() : ((cargo && cargo.entrega) || null), temRotina: !!m || !!a.horario };
  }

  function dados() {
    var emp = A.data.empresa || {}, ags = ((A.data.agentes && A.data.agentes.agentes) || []).filter(function (a) { return !a.arquivado; });
    var cargos = {}; (emp.cargos || []).forEach(function (c) { cargos[c.id] = c; });
    var hoje = hojeISO(), ent = (A.entregas || []).filter(function (e) { return e.dia === hoje; });
    var porAg = {}; ent.forEach(function (e) { (porAg[e.agente_id] = porAg[e.agente_id] || []).push(e); });
    var agora = agoraHM();
    var pessoas = ags.map(function (a) {
      var c = cargos[a.cargo_id] || null, r = parseRotina(a, c), es = (porAg[a.id] || []).slice().sort(function (x, y) { return x.quando < y.quando ? 1 : -1; });
      var st = es.length ? es[0].status : (r.horario && r.horario <= agora ? 'aguardando' : 'mais-tarde');
      return { a: a, c: c, area: (c && c.area) || 'sem-area', r: r, entregas: es, st: st };
    }).filter(function (p) { return p.r.temRotina || p.entregas.length; });
    pessoas.sort(function (x, y) { return String(x.r.horario || '99').localeCompare(String(y.r.horario || '99')); });
    return { emp: emp, pessoas: pessoas, hoje: hoje, agora: agora };
  }

  /* ---------------- agenda */
  function agendaHTML(emp, hoje) {
    var r = emp.ritos;
    if (!r || !r.lista) return '<div class="card"><p class="caption">Agenda de reuniões não disponível.</p></div>';
    var dia = Number(hoje.slice(8)), comecou = hoje >= r.inicio, link = function (suf) { return '#/reuniao' + (suf ? '/' + suf : ''); };
    var cards = r.lista.map(function (x) {
      var hojeTem = x.dias_mes ? x.dias_mes.indexOf(dia) >= 0 : true;
      var sala = x.id === 'daily' ? null : x.sufixo;
      var acao = x.id === 'relatorio' ? '<a class="btn btn-ghost btn-sm" href="#rd-relatorio">Ver relatório</a>'
        : x.id === 'daily' ? '<span class="caption">Escolha o time abaixo</span>'
        : '<a class="btn btn-secondary btn-sm" href="' + link(sala) + '">Abrir sala</a>';
      return '<li class="rd-rito' + (hojeTem && comecou ? ' hoje' : '') + '"><div class="rd-h">' + esc(x.hora || '—') + '</div><div class="rd-t"><b>' + esc(x.nome) + '</b><small>' + esc(x.quando) + (x.hora ? '' : ' · horário não informado') + (x.como ? ' · ' + esc(x.como) : '') + '</small></div><div class="rd-a">' + acao + '</div></li>';
    }).join('');
    var areas = emp.areas || {}, comGente = {};
    (emp.cargos || []).forEach(function (c) { if ((c.agentes || []).length) comGente[c.area] = 1; });
    var dailies = Object.keys(areas).filter(function (k) { return comGente[k]; }).sort(function (a, b) { return String(areas[a]).localeCompare(String(areas[b])); })
      .map(function (k) { return '<a class="chip-sala" href="' + link('daily-' + k) + '">' + esc(areas[k]) + '</a>'; }).join('');
    return '<div class="card rd-agenda">' +
      (comecou ? '' : '<div class="notice notice-neutral mb-3">A agenda começa em <b>' + dataBR(r.inicio) + ' às 08:00</b>.</div>') +
      '<ul class="rd-ritos">' + cards + '</ul>' +
      '<p class="rd-sub">Salas da daily (08:00, todos os times ao mesmo tempo)</p><div class="esc-salas rd-dailies">' + dailies + '</div>' +
      '<p class="source-line">Fonte: ' + esc(r.fonte || 'Presidente') + ' · fuso ' + esc(r.fuso || FUSO) + '</p></div>';
  }

  /* ---------------- relatório da daily */
  function relatorioHTML(emp, hoje) {
    var rel = (A.relatoriosDaily || []).filter(function (x) { return x.detalhes && x.detalhes.dia === hoje; });
    var geral = rel.filter(function (x) { return x.detalhes.area === 'geral'; })[0];
    var times = rel.filter(function (x) { return x.detalhes.area !== 'geral'; });
    var areas = emp.areas || {};
    var h = '<div class="card" id="rd-relatorio">';
    if (geral) {
      h += '<div class="rd-rel-cab"><b>Relatório de hoje para o Presidente</b><span class="caption">' + esc(geral.ator) + ' · ' + hora(geral.quando) + (geral.detalhes.whatsapp_enviado ? ' · <span class="badge badge-success">Resumo enviado no WhatsApp</span>' : ' · <span class="badge badge-neutral-dim">WhatsApp não confirmado</span>') + '</span></div>' +
        '<div class="rd-rel-txt">' + md(geral.detalhes.texto) + '</div>';
    } else {
      h += '<div class="empty-state"><h3>O relatório de hoje ainda não chegou</h3><p>Chega às 08:30, depois das dailies e da reunião de direção. O Caxy registra no app e manda o resumo no seu WhatsApp.</p></div>';
    }
    if (times.length) {
      h += '<p class="rd-sub">Dailies dos times hoje (' + times.length + ')</p>' + times.map(function (x) {
        return '<details class="rd-det"><summary><b>' + esc(areas[x.detalhes.area] || x.detalhes.area) + '</b> <span class="caption">' + esc(x.ator) + ' · ' + hora(x.quando) + '</span></summary><div class="rd-rel-txt">' + md(x.detalhes.texto) + '</div></details>';
      }).join('');
    }
    var antes = (A.relatoriosDaily || []).filter(function (x) { return x.detalhes && x.detalhes.area === 'geral' && x.detalhes.dia !== hoje; }).slice(0, 6);
    if (antes.length) h += '<p class="rd-sub">Dias anteriores</p>' + antes.map(function (x) {
      return '<details class="rd-det"><summary><b>' + dataBR(x.detalhes.dia) + '</b> <span class="caption">' + esc(x.ator) + '</span></summary><div class="rd-rel-txt">' + md(x.detalhes.texto) + '</div></details>';
    }).join('');
    return h + '</div>';
  }

  /* ---------------- rotina de hoje */
  var ROT = { entregue: ['Entregue', 'badge-success'], parcial: ['Parcial', 'badge-warning'], bloqueado: ['Bloqueado', 'badge-danger'], aguardando: ['Sem entrega registrada', 'badge-warning'], 'mais-tarde': ['Mais tarde', 'badge-neutral-dim'] };
  function pessoaHTML(p) {
    var nome = p.a.nome_pessoa || p.a.nome || p.a.id, s = ROT[p.st] || ROT['mais-tarde'];
    var ult = p.entregas[0];
    return '<li class="rd-p st-' + p.st + '"><div class="rd-h">' + esc(p.r.horario || '—') + '</div><div class="rd-t"><b>' + esc(nome) + '</b> <span class="caption">' + esc((p.c && p.c.titulo) || p.a.cargo_id || '') + '</span>' +
      '<small>' + esc(p.r.tarefa || '') + '</small>' + (p.r.entrega ? '<small class="rd-ent"><b>Entrega do dia:</b> ' + esc(p.r.entrega) + '</small>' : '') +
      (ult ? '<div class="rd-feito"><span class="caption">' + hora(ult.quando) + '</span> ' + esc(ult.texto) + (ult.url ? ' <a href="' + esc(ult.url) + '" target="_blank" rel="noopener">abrir ↗</a>' : '') + (p.entregas.length > 1 ? ' <span class="caption">(+' + (p.entregas.length - 1) + ' registro' + (p.entregas.length > 2 ? 's' : '') + ' hoje)</span>' : '') + '</div>' : '') +
      '</div><div class="rd-a"><span class="badge ' + s[1] + '">' + s[0] + '</span></div></li>';
  }
  function rotinaHTML(d) {
    var areas = d.emp.areas || {}, grupos = {};
    d.pessoas.forEach(function (p) { (grupos[p.area] = grupos[p.area] || []).push(p); });
    var tot = d.pessoas.length, ok = d.pessoas.filter(function (p) { return p.st === 'entregue'; }).length,
      parc = d.pessoas.filter(function (p) { return p.st === 'parcial'; }).length, bloq = d.pessoas.filter(function (p) { return p.st === 'bloqueado'; }).length,
      aguard = d.pessoas.filter(function (p) { return p.st === 'aguardando'; }).length;
    var ks = Object.keys(grupos).sort(function (a, b) { return String(areas[a] || a).localeCompare(String(areas[b] || b)); });
    if (estado.area !== 'todas' && !grupos[estado.area]) estado.area = 'todas';
    var chips = '<button type="button" class="chip-sala' + (estado.area === 'todas' ? ' on' : '') + '" data-rd-area="todas">Todos os times</button>' + ks.map(function (k) {
      var g = grupos[k], e = g.filter(function (p) { return p.st === 'entregue'; }).length;
      return '<button type="button" class="chip-sala' + (estado.area === k ? ' on' : '') + '" data-rd-area="' + esc(k) + '">' + esc(areas[k] || (k === 'sem-area' ? 'Sem área' : k)) + ' <b>' + e + '/' + g.length + '</b></button>';
    }).join('');
    var lista = ks.filter(function (k) { return estado.area === 'todas' || estado.area === k; }).map(function (k) {
      return '<div class="rd-grupo"><h4>' + esc(areas[k] || (k === 'sem-area' ? 'Sem área' : k)) + ' <a class="caption" href="#/reuniao/daily-' + esc(k) + '">sala da daily ↗</a></h4><ul class="rd-lista">' + grupos[k].map(pessoaHTML).join('') + '</ul></div>';
    }).join('');
    return '<div class="statbar rd-kpis"><span class="stat"><b>' + ok + '</b> de ' + tot + ' entregaram</span>' + (parc ? '<span class="stat"><b>' + parc + '</b> parcial</span>' : '') +
      (bloq ? '<span class="stat bad"><b>' + bloq + '</b> bloqueado' + (bloq > 1 ? 's' : '') + '</span>' : '') + '<span class="stat"><b>' + aguard + '</b> passaram do horário sem registro</span><span class="stat">agora ' + esc(d.agora) + '</span></div>' +
      (d.hoje === '2026-12-07' ? '<p class="caption mb-3">O registro de entregas no app começou hoje (07/12). O que foi feito antes disso não aparece aqui como entrega.</p>' : '') +
      '<div class="esc-salas rd-areas">' + chips + '</div>' + lista +
      '<p class="source-line">Rotina: cadastro de cada agente (horário + entrega do dia). Entregas: registradas pelo próprio agente com abacaxy_entregar_rotina. Hoje = ' + dataBR(d.hoje) + ' (' + FUSO + ').</p>';
  }

  /* ---------------- POPs */
  function popsHTML() {
    var p = A.data.pops, pops = (p && p.pops) || [];
    if (!pops.length) return '<div class="card"><div class="empty-state"><h3>Nenhum POP registrado ainda</h3><p>Os 7 POPs (publicar vídeo, revisão, segurança dos comentários, prospecção, afiliados, financeiro e atendimento) aparecem aqui quando o Caxy registrar cada um com <code>abacaxy_salvar_pop</code>, com o texto completo do arquivo.</p></div></div>';
    return '<div class="rd-pops">' + pops.slice().sort(function (a, b) { return String(a.titulo).localeCompare(String(b.titulo)); }).map(function (x) {
      return '<details class="card rd-pop"' + (estado.pop === x.id ? ' open' : '') + ' data-pop="' + esc(x.id) + '"><summary><b>' + esc(x.titulo) + '</b><span class="caption">' + (x.area ? esc(x.area) + ' · ' : '') + 'v' + esc(x.versao) + ' · ' + dataBR(x.atualizado_em) + (x.responsavel ? ' · ' + esc(x.responsavel) : '') + '</span></summary><div class="rd-rel-txt">' + md(x.conteudo) + '</div>' + (x.arquivo ? '<p class="source-line">Arquivo: ' + esc(x.arquivo) + '</p>' : '') + '</details>';
    }).join('') + '</div>';
  }

  function html() {
    var d = dados();
    return '<div class="section rd"><h2 class="section-title">Agenda de reuniões</h2>' + agendaHTML(d.emp, d.hoje) + '</div>' +
      '<div class="section rd"><h2 class="section-title">Relatório da daily</h2>' + relatorioHTML(d.emp, d.hoje) + '</div>' +
      '<div class="section rd"><h2 class="section-title">Rotina de hoje</h2><div class="rd-rot">' + rotinaHTML(d) + '</div></div>' +
      '<div class="section rd"><h2 class="section-title">POPs — como fazer</h2>' + popsHTML() + '</div>';
  }

  function bind(mount) {
    if (mount._rdH) mount.removeEventListener('click', mount._rdH);
    mount.addEventListener('click', mount._rdH = function (ev) {
      var b = ev.target.closest('[data-rd-area]'); if (!b) return;
      estado.area = b.getAttribute('data-rd-area');
      var box = mount.querySelector('.rd-rot'); if (box) box.innerHTML = rotinaHTML(dados());
    });
    mount.addEventListener('toggle', function (ev) { var d = ev.target; if (d && d.matches && d.matches('.rd-pop')) estado.pop = d.open ? d.getAttribute('data-pop') : null; }, true);
  }

  A.rotinaDia = { html: html, bind: bind };
})();

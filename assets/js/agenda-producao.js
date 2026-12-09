/* agenda-producao.js · Produção › Agenda, estilo Google Agenda (dia, semana, mês, ano).
   Só datas reais dos vídeos: publicado (data_publicacao), agendado (agendado_para) e prazo (data_prevista).
   Nada é inventado: vídeo sem data não aparece na agenda. */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var esc = function (v) { return A.utils.escapeHtml(v); };
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var MES_C = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var TIPO = { publicado: 'Publicado', agendado: 'Agendado', prazo: 'Prazo' };
  var EST = { vista: localStorage.getItem('abacaxy_agenda_vista') || 'mes', ref: new Date(), canal: '' };
  var HORA_INI = 6, HORA_FIM = 24, ALT_H = 44;

  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dia(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function somaDias(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function inicioSemana(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - x.getDay()); return x; }
  function mesmoDia(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function celular() { return window.innerWidth < 761; }

  /* episódios -> eventos {ep, tipo, dia (YYYY-MM-DD), hora (min desde 0h) | null} */
  function eventos(eps) {
    var out = [];
    eps.forEach(function (ep) {
      if (EST.canal && ep.canal_id !== EST.canal) return;
      var ag = ep.agendado_para ? new Date(ep.agendado_para) : null;
      if (ag && isNaN(ag)) ag = null;
      if (ep.etapa >= 11) {
        var d = ep.data_publicacao || (ag ? iso(ag) : null);
        if (d) out.push({ ep: ep, tipo: 'publicado', dia: d.slice(0, 10), hora: ag && iso(ag) === d.slice(0, 10) ? ag.getHours() * 60 + ag.getMinutes() : null });
      } else if (ag) {
        out.push({ ep: ep, tipo: 'agendado', dia: iso(ag), hora: ag.getHours() * 60 + ag.getMinutes() });
      } else if (ep.data_prevista) {
        out.push({ ep: ep, tipo: 'prazo', dia: ep.data_prevista.slice(0, 10), hora: null });
      }
    });
    out.sort(function (a, b) { return (a.dia + (a.hora == null ? '-' : String(a.hora).padStart(4, '0'))).localeCompare(b.dia + (b.hora == null ? '-' : String(b.hora).padStart(4, '0'))); });
    return out;
  }
  function porDia(evs) { var m = {}; evs.forEach(function (e) { (m[e.dia] = m[e.dia] || []).push(e); }); return m; }
  function hhmm(min) { return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }

  function chip(e, o) {
    var cor = o.cor(e.ep.canal_id), atr = e.tipo === 'prazo' && e.dia < iso(new Date());
    return '<button type="button" class="ag-ev t-' + e.tipo + (atr ? ' atr' : '') + '" data-ev="' + esc(e.ep.id) + '" style="--c:' + cor + '" title="' + esc(TIPO[e.tipo] + ' · ' + o.nome(e.ep.canal_id) + ' · ' + e.ep.titulo) + '">' +
      (e.hora != null ? '<time>' + hhmm(e.hora) + '</time>' : '') + '<span>' + esc(e.ep.titulo) + '</span></button>';
  }

  function titulo() {
    var r = EST.ref;
    if (EST.vista === 'ano') return String(r.getFullYear());
    if (EST.vista === 'mes') return MESES[r.getMonth()] + ' de ' + r.getFullYear();
    if (EST.vista === 'dia') return SEM[r.getDay()] + ', ' + r.getDate() + ' de ' + MESES[r.getMonth()] + ' de ' + r.getFullYear();
    var a = inicioSemana(r), b = somaDias(a, 6);
    return a.getMonth() === b.getMonth() ? a.getDate() + ' a ' + b.getDate() + ' de ' + MESES[a.getMonth()] + ' de ' + a.getFullYear()
      : a.getDate() + ' ' + MES_C[a.getMonth()] + ' a ' + b.getDate() + ' ' + MES_C[b.getMonth()] + ' ' + b.getFullYear();
  }

  /* ---------- mês */
  function vistaMes(m, o) {
    var r = EST.ref, ini = inicioSemana(new Date(r.getFullYear(), r.getMonth(), 1)), hoje = new Date(), cel = celular(), h = '';
    h += '<div class="ag-mes"><div class="ag-sem">' + SEM.map(function (s) { return '<span>' + s + '</span>'; }).join('') + '</div><div class="ag-grade">';
    for (var i = 0; i < 42; i++) {
      var d = somaDias(ini, i), k = iso(d), l = m[k] || [], fora = d.getMonth() !== r.getMonth();
      if (i === 35 && fora) break;
      h += '<div class="ag-cel' + (fora ? ' fora' : '') + (mesmoDia(d, hoje) ? ' hoje' : '') + '"><button type="button" class="ag-n" data-dia="' + k + '" aria-label="Abrir o dia ' + d.getDate() + '">' + d.getDate() + '</button>';
      if (cel) h += l.length ? '<button type="button" class="ag-pts" data-dia="' + k + '" aria-label="' + l.length + ' itens">' + l.slice(0, 4).map(function (e) { return '<i class="t-' + e.tipo + '" style="--c:' + o.cor(e.ep.canal_id) + '"></i>'; }).join('') + '</button>' : '';
      else h += l.slice(0, 3).map(function (e) { return chip(e, o); }).join('') + (l.length > 3 ? '<button type="button" class="ag-mais" data-dia="' + k + '">+' + (l.length - 3) + ' mais</button>' : '');
      h += '</div>';
    }
    return h + '</div></div>';
  }

  /* ---------- semana e dia (grade de horas) */
  function vistaHoras(m, o, dias) {
    var hoje = new Date(), h = '<div class="ag-horas" style="--n:' + dias.length + '">';
    h += '<div class="ag-hcab"><span></span>' + dias.map(function (d) { return '<button type="button" class="ag-hd' + (mesmoDia(d, hoje) ? ' hoje' : '') + '" data-dia="' + iso(d) + '"><small>' + SEM[d.getDay()] + '</small><b>' + d.getDate() + '</b></button>'; }).join('') + '</div>';
    h += '<div class="ag-hdia"><span>dia todo</span>' + dias.map(function (d) { var l = (m[iso(d)] || []).filter(function (e) { return e.hora == null; }); return '<div>' + l.map(function (e) { return chip(e, o); }).join('') + '</div>'; }).join('') + '</div>';
    h += '<div class="ag-hcorpo"><div class="ag-hgrade" style="height:' + (HORA_FIM - HORA_INI) * ALT_H + 'px"><div class="ag-hrot">';
    for (var x = HORA_INI; x < HORA_FIM; x++) h += '<span style="top:' + (x - HORA_INI) * ALT_H + 'px">' + String(x).padStart(2, '0') + ':00</span>';
    h += '</div>' + dias.map(function (d) {
      var l = (m[iso(d)] || []).filter(function (e) { return e.hora != null; });
      var agora = mesmoDia(d, hoje) ? '<i class="ag-agora" style="top:' + Math.max(0, (hoje.getHours() * 60 + hoje.getMinutes() - HORA_INI * 60) / 60 * ALT_H) + 'px"></i>' : '';
      return '<div class="ag-hcol">' + agora + l.map(function (e) { var top = Math.max(0, (e.hora - HORA_INI * 60) / 60 * ALT_H); return '<div class="ag-hev" style="top:' + top + 'px">' + chip(e, o) + '</div>'; }).join('') + '</div>';
    }).join('') + '</div></div></div>';
    return h;
  }

  /* semana no celular: lista por dia (7 colunas não cabem sem arrastar para o lado) */
  function vistaLista(m, o, dias) {
    var hoje = new Date();
    return '<div class="ag-lista">' + dias.map(function (d) {
      var l = m[iso(d)] || [];
      return '<section class="' + (mesmoDia(d, hoje) ? 'hoje' : '') + '"><button type="button" class="ag-ld" data-dia="' + iso(d) + '"><b>' + d.getDate() + '</b><small>' + SEM[d.getDay()] + '</small></button><div>' +
        (l.length ? l.map(function (e) { return chip(e, o); }).join('') : '<p class="ag-vazio">Nada neste dia</p>') + '</div></section>';
    }).join('') + '</div>';
  }

  /* ---------- ano */
  function vistaAno(m) {
    var a = EST.ref.getFullYear(), hoje = new Date(), h = '<div class="ag-ano">';
    for (var mm = 0; mm < 12; mm++) {
      var ini = inicioSemana(new Date(a, mm, 1)), n = 0;
      var cel = '';
      for (var i = 0; i < 42; i++) {
        var d = somaDias(ini, i), k = iso(d), fora = d.getMonth() !== mm, q = fora ? 0 : (m[k] || []).length;
        if (i === 35 && fora) break;
        n += q;
        cel += fora ? '<span></span>' : '<button type="button" data-dia="' + k + '" class="' + (mesmoDia(d, hoje) ? 'hoje ' : '') + (q ? 'tem q' + Math.min(q, 4) : '') + '" title="' + d.getDate() + ' ' + MES_C[mm] + (q ? ' · ' + q + ' vídeo' + (q > 1 ? 's' : '') : '') + '">' + d.getDate() + '</button>';
      }
      h += '<div class="ag-mini"><button type="button" class="ag-mt" data-mes="' + mm + '">' + MESES[mm] + (n ? '<small>' + n + '</small>' : '') + '</button><div class="ag-ms">' + SEM.map(function (s) { return '<span>' + s[0] + '</span>'; }).join('') + '</div><div class="ag-mg">' + cel + '</div></div>';
    }
    return h + '</div>';
  }

  function render(box, o) {
    var evs = eventos(o.eps()), m = porDia(evs), r = EST.ref, corpo;
    if (EST.vista === 'mes') corpo = vistaMes(m, o);
    else if (EST.vista === 'ano') corpo = vistaAno(m);
    else if (EST.vista === 'dia') corpo = vistaHoras(m, o, [new Date(r.getFullYear(), r.getMonth(), r.getDate())]);
    else { var s = inicioSemana(r), dias = []; for (var i = 0; i < 7; i++) dias.push(somaDias(s, i)); corpo = celular() ? vistaLista(m, o, dias) : vistaHoras(m, o, dias); }
    var canais = o.canais();
    box.innerHTML = '<div class="ag-bar"><div class="ag-nav"><button type="button" class="btn btn-secondary btn-sm" data-hoje>Hoje</button>' +
      '<button type="button" class="ag-seta" data-pass="-1" aria-label="Anterior"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button><button type="button" class="ag-seta" data-pass="1" aria-label="Próximo"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>' +
      '<h2 class="ag-tit">' + esc(cap(titulo())) + '</h2></div><div class="ag-ctl">' +
      '<select class="select ag-canal" aria-label="Canal"><option value="">Todos os canais</option>' + canais.map(function (c) { return '<option value="' + esc(c.id) + '"' + (EST.canal === c.id ? ' selected' : '') + '>' + esc(c.nome) + '</option>'; }).join('') + '</select>' +
      '<div class="ag-vistas" role="tablist">' + [['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês'], ['ano', 'Ano']].map(function (v) { return '<button type="button" role="tab" data-vista="' + v[0] + '" aria-selected="' + (EST.vista === v[0]) + '">' + v[1] + '</button>'; }).join('') + '</div></div></div>' +
      '<div class="ag-leg"><span class="t-publicado">Publicado</span><span class="t-agendado">Agendado</span><span class="t-prazo">Prazo de produção</span><span class="ag-leg-n">' + evs.length + ' vídeos com data' + (EST.canal ? ' neste canal' : '') + '</span></div>' +
      '<div class="ag-corpo">' + corpo + '</div><dialog class="dlg ag-pop" id="ag-pop"></dialog>';
    var hc = box.querySelector('.ag-hcorpo');
    if (hc) { var alvo = evs.filter(function (e) { return e.hora != null; })[0]; hc.scrollTop = Math.max(0, (8 - HORA_INI) * ALT_H - 8); if (EST.vista === 'dia') { var h0 = (m[iso(r)] || []).filter(function (e) { return e.hora != null; })[0]; if (h0) hc.scrollTop = Math.max(0, (h0.hora / 60 - HORA_INI - 1) * ALT_H); } void alvo; }
    ligar(box, o, m);
  }

  function ligar(box, o, m) {
    var mudar = function () { localStorage.setItem('abacaxy_agenda_vista', EST.vista); render(box, o); };
    box.querySelector('[data-hoje]').onclick = function () { EST.ref = new Date(); mudar(); };
    box.querySelectorAll('[data-pass]').forEach(function (b) {
      b.onclick = function () {
        var n = +b.getAttribute('data-pass'), r = new Date(EST.ref);
        if (EST.vista === 'dia') r.setDate(r.getDate() + n);
        else if (EST.vista === 'semana') r.setDate(r.getDate() + 7 * n);
        else if (EST.vista === 'mes') { r.setDate(1); r.setMonth(r.getMonth() + n); }
        else r.setFullYear(r.getFullYear() + n);
        EST.ref = r; mudar();
      };
    });
    box.querySelectorAll('[data-vista]').forEach(function (b) { b.onclick = function () { EST.vista = b.getAttribute('data-vista'); mudar(); }; });
    box.querySelector('.ag-canal').onchange = function (e) { EST.canal = e.target.value; mudar(); };
    var pop = box.querySelector('#ag-pop');
    box.querySelector('.ag-corpo').addEventListener('click', function (ev) {
      var e = ev.target.closest('[data-ev]');
      if (e) { abrir(pop, o, e.getAttribute('data-ev')); return; }
      var d = ev.target.closest('[data-dia]');
      if (d) { EST.ref = dia(d.getAttribute('data-dia')); EST.vista = 'dia'; mudar(); return; }
      var mm = ev.target.closest('[data-mes]');
      if (mm) { EST.ref = new Date(EST.ref.getFullYear(), +mm.getAttribute('data-mes'), 1); EST.vista = 'mes'; mudar(); }
    });
    void m;
  }

  function abrir(pop, o, id) {
    var ep = o.eps().filter(function (x) { return x.id === id; })[0]; if (!ep) return;
    var e = eventos([ep])[0], capa = o.capa(ep);
    var quando = e ? (e.dia.split('-').reverse().join('/') + (e.hora != null ? ' às ' + hhmm(e.hora) : '')) : '';
    pop.innerHTML = '<div class="ag-pop-in">' + (capa ? '<img src="' + esc(capa) + '" alt="" loading="lazy">' : '') +
      '<button type="button" class="tb-x" data-fechar aria-label="Fechar">✕</button><div class="ag-pop-c">' +
      '<span class="ag-pop-t t-' + (e ? e.tipo : '') + '" style="--c:' + o.cor(ep.canal_id) + '">' + esc(e ? TIPO[e.tipo] : '') + ' · ' + esc(quando) + '</span>' +
      '<h3>' + esc(ep.titulo) + '</h3><p class="tb-dim">' + esc(o.nome(ep.canal_id)) + ' · etapa: ' + esc(ep.etapa_label || o.etapa(ep.etapa) || '—') + '</p>' +
      '<div class="ag-pop-a">' + (ep.url_publica ? '<a class="btn btn-secondary btn-sm" href="' + esc(ep.url_publica) + '" target="_blank" rel="noopener">Ver no YouTube ↗</a>' : '') +
      '<button type="button" class="btn btn-primary btn-sm" data-noquadro>Abrir no quadro</button></div></div></div>';
    pop.querySelector('[data-fechar]').onclick = function () { pop.close(); };
    pop.querySelector('[data-noquadro]').onclick = function () { pop.close(); o.abrirNoQuadro(ep); };
    pop.onclick = function (ev) { if (ev.target === pop) pop.close(); };
    pop.showModal();
  }

  A.agendaProd = { render: render };
})();

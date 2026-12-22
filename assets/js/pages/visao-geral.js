/* ==========================================================================
   visao-geral.js · Dashboard principal do Abacaxy. Rota: #/visao-geral
   Dados: metricas, metas, canais, episodios (Supabase via /api/data ou JSON).
   REGRA DE OURO: nenhum número inventado. Dado que não existe aparece como
   "não disponível"; série diária só onde há checagens guardadas.
   ========================================================================== */
(function () {
  'use strict';
  var ROOT = typeof window !== 'undefined' ? window : globalThis;
  if (!ROOT.Abacaxi || typeof ROOT.Abacaxi.registerPage !== 'function') return;
  var U = ROOT.Abacaxi.utils;
  var esc = U.escapeHtml;
  var ROTULO_CURTO = { dobra: 'Dobra', 'prima-rica': 'Prima Rica', 'infantil-cristao': 'Bíblia Kids', 'professor-historia': 'Prof. História', 'meditacao-do-dia': 'Meditação' };

  function D() { return ROOT.Abacaxi.data; }
  function snaps() { return (D().metricas && D().metricas.snapshots) || []; }
  function ultimo() { var s = snaps(); return s.length ? s[s.length - 1] : null; }
  /* ---------------------------------------------------------------- painel (dashboard) */
  /* Cor por canal: segue o canal (nunca a posição), ordem fixa validada para fundo escuro. */
  var COR_CANAL = ['#338ced', '#e76624', '#00a888', '#d28e05', '#8b5cf6', '#e93f40', '#0ea5e9', '#65a30d'];
  var ICP = {
    voce: '<svg viewBox="0 0 24 24"><path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="9"/></svg>',
    travado: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>',
    bloqueio: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
  };
  var vd = { canal: 'todos', dias: '30', serie: 'inscritos', fmt: '', de: '', ate: '' };
  var FORMATOS = { longo: 'Vídeo longo', short: 'Short', reel: 'Reel', carrossel: 'Carrossel', post: 'Post', story: 'Story', trailer: 'Trailer' };

  function corDe(canais, id) { for (var i = 0; i < canais.length; i++) if (canais[i].id === id) return COR_CANAL[i % COR_CANAL.length]; return '#8a8f86'; }
  function nomeCurto(c) { return ROTULO_CURTO[c.slug] || c.nome; }
  function hojeISO() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function somaDias(iso, n) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
  function dataPub(e) { return String(e.data_publicacao || '').slice(0, 10); }
  /* período: hoje, 7, 30, 90 dias, tudo ou datas escolhidas (de/até) */
  function faixa() {
    var h = hojeISO();
    if (vd.dias === 'tudo') return null;
    if (vd.dias === 'hoje') return [h, h];
    if (vd.dias === 'custom') return [vd.de || '0000-01-01', vd.ate || '9999-12-31'];
    return [somaDias(h, -(Number(vd.dias) - 1)), h];
  }
  function noPeriodo(iso) {
    if (!iso) return false;
    var f = faixa(); if (!f) return true;
    iso = String(iso).slice(0, 10);
    return iso >= f[0] && iso <= f[1];
  }
  function rotPeriodo() {
    var f = faixa();
    if (!f) return 'todo o período';
    if (vd.dias === 'hoje') return 'hoje';
    if (vd.dias === 'custom') return (vd.de ? dm(vd.de) + '/' + vd.de.slice(2, 4) : 'início') + ' a ' + (vd.ate ? dm(vd.ate) + '/' + vd.ate.slice(2, 4) : 'hoje');
    return 'últimos ' + vd.dias + ' dias';
  }
  function semana(iso) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - d.getDay()); return d.toISOString().slice(0, 10); }
  /* barras horizontais em HTML (rótulo, barra, valor) com tooltip */
  function hbarras(itens, opts) {
    opts = opts || {};
    var max = Math.max.apply(null, itens.map(function (i) { return i.v; }).concat([1]));
    return '<div class="chart-wrap vd-wrap"><ul class="vd-hb">' + itens.map(function (i) {
      return '<li tabindex="0" data-tt-data="' + esc(i.nome) + '" data-tt-valor="' + esc(i.txt || String(i.v)) + '"' + (i.fonte ? ' data-tt-fonte="' + esc(i.fonte) + '"' : '') + '><span class="vd-hb-n">' + esc(i.nome) + '</span><span class="vd-hb-t"><i data-estilo="width:' + (i.v ? Math.max(2, i.v / max * 100) : 0).toFixed(1) + '%;background:' + (i.cor || opts.cor || '#338ced') + '"></i></span><b class="num">' + (i.rot != null ? i.rot : U.fmtInt(i.v)) + '</b></li>';
    }).join('') + '</ul><div class="chart-tooltip" hidden></div></div>';
  }
  function dm(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }
  function nd(v, f) { return v == null ? '<span class="vd-nd">não disponível</span>' : (f || U.fmtInt)(v); }

  function wrap(svg, aria, tabela) {
    return '<div class="chart-wrap vd-wrap" role="img" aria-label="' + esc(aria) + '">' + svg + '<div class="chart-tooltip" hidden></div></div>' +
      (tabela ? '<details class="vd-tab"><summary>Ver em tabela</summary>' + tabela + '</details>' : '');
  }
  function card(cls, titulo, sub, corpo, extra) {
    return '<section class="card vd-card ' + (cls || '') + '"><header class="vd-ch"><div><h3>' + esc(titulo) + '</h3>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (extra || '') + '</header>' + corpo + '</section>';
  }
  function vazio(t, d) { return '<div class="vd-vazio"><b>' + esc(t) + '</b>' + (d ? '<span>' + esc(d) + '</span>' : '') + '</div>'; }
  function legenda(itens) {
    return '<ul class="vd-leg">' + itens.map(function (i) { return '<li><i data-estilo="background:' + i.cor + '"></i>' + esc(i.nome) + (i.valor != null ? ' <b class="num">' + i.valor + '</b>' : '') + '</li>'; }).join('') + '</ul>';
  }

  /* Linha (uma série, um eixo) a partir dos snapshots diários. */
  function linha(pts, campo, rotulo, fonte) {
    var W = 520, H = 190, L = 40, R = 14, T = 14, B = 26;
    var vals = pts.map(function (p) { return p.v; });
    var max = Math.max.apply(null, vals.concat([1]));
    var passo = Math.pow(10, Math.floor(Math.log10(max)));
    var topo = Math.ceil(max * 1.1 / passo) * passo;
    var x = function (i) { return pts.length < 2 ? (L + W - R) / 2 : L + (W - L - R) * i / (pts.length - 1); };
    var y = function (v) { return T + (H - T - B) * (1 - v / topo); };
    var g = '';
    [0, .5, 1].forEach(function (f) { var v = topo * f; g += '<line class="vd-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="vd-ax" x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + C().fmtCurto(v) + '</text>'; });
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1); }).join(' ');
    var area = pts.length > 1 ? '<path class="vd-area" d="' + d + ' L' + x(pts.length - 1) + ' ' + y(0) + ' L' + x(0) + ' ' + y(0) + 'Z"/>' : '';
    var pontos = pts.map(function (p, i) {
      return '<g class="vd-pt" tabindex="0" data-tt-data="' + esc(U.fmtDate(p.d)) + '" data-tt-valor="' + esc(U.fmtInt(p.v) + ' ' + rotulo) + '" data-tt-fonte="' + esc(fonte) + '"><rect x="' + (x(i) - 18) + '" y="' + T + '" width="36" height="' + (H - T - B) + '" fill="transparent"/><circle cx="' + x(i) + '" cy="' + y(p.v) + '" r="4"/></g>' +
        '<text class="vd-ax" x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + dm(p.d) + '</text>';
    }).join('');
    var ultimo = pts[pts.length - 1];
    var rot = '<text class="vd-lbl" x="' + Math.min(x(pts.length - 1), W - R - 4) + '" y="' + (y(ultimo.v) - 10) + '" text-anchor="end">' + U.fmtInt(ultimo.v) + '</text>';
    return '<svg class="vd-svg" viewBox="0 0 ' + W + ' ' + H + '">' + g + area + '<path class="vd-line" d="' + d + '"/>' + pontos + rot + '</svg>';
  }

  /* Barras empilhadas por dia (segmento = canal). */
  function empilhadas(dias, series, canais) {
    var W = 520, H = 190, L = 28, R = 8, T = 12, B = 26;
    var tot = dias.map(function (d) { return series.reduce(function (s, c) { return s + (c.porDia[d] || 0); }, 0); });
    var max = Math.max.apply(null, tot.concat([1]));
    var topo = Math.max(2, Math.ceil(max / 2) * 2);
    var bw = (W - L - R) / dias.length;
    var barra = Math.max(4, Math.min(34, bw - 6));
    var y = function (v) { return T + (H - T - B) * (1 - v / topo); };
    var g = '';
    [0, topo / 2, topo].forEach(function (v) { g += '<line class="vd-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="vd-ax" x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>'; });
    var cada = Math.ceil(dias.length / 9);
    var barras = dias.map(function (d, i) {
      var cx = L + bw * i + bw / 2, acc = 0, seg = '';
      var vivos = series.filter(function (c) { return c.porDia[d]; });
      vivos.forEach(function (c, k) {
        var v = c.porDia[d], y0 = y(acc), y1 = y(acc + v);
        var h = Math.max(1, y0 - y1 - (k < vivos.length - 1 ? 2 : 0));
        var topoSeg = k === vivos.length - 1;
        seg += '<path fill="' + c.cor + '" d="' + caminhoBarra(cx - barra / 2, y0 - h, barra, h, topoSeg ? 3 : 0) + '"/>';
        acc += v;
      });
      var tt = vivos.map(function (c) { return c.nome + ': ' + c.porDia[d]; }).join(' · ') || 'nenhum vídeo';
      return '<g class="vd-bar" tabindex="0" data-tt-data="' + esc(U.fmtDate(d)) + '" data-tt-valor="' + esc(tot[i] + (tot[i] === 1 ? ' vídeo publicado' : ' vídeos publicados') + (vivos.length ? ' · ' + tt : '')) + '"><rect x="' + (cx - bw / 2) + '" y="' + T + '" width="' + bw + '" height="' + (H - T - B) + '" fill="transparent"/>' + seg + '</g>' +
        ((i % cada === 0 && (dias.length - 1 - i >= cada || i === dias.length - 1)) || i === dias.length - 1 ? '<text class="vd-ax" x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle">' + dm(d) + '</text>' : '');
    }).join('');
    return '<svg class="vd-svg" viewBox="0 0 ' + W + ' ' + H + '">' + g + barras + '</svg>';
  }
  /* barras agrupadas por semana: entraram x foram ao ar */
  function agrupadas(semanas, sem) {
    var W = 520, H = 190, L = 28, R = 8, T = 12, B = 26;
    var max = 1; semanas.forEach(function (k) { max = Math.max(max, sem[k].ent, sem[k].pub); });
    var topo = Math.max(2, Math.ceil(max / 2) * 2);
    var bw = (W - L - R) / semanas.length, barra = Math.max(4, Math.min(22, (bw - 10) / 2));
    var y = function (v) { return T + (H - T - B) * (1 - v / topo); };
    var g = '';
    [0, topo / 2, topo].forEach(function (v) { g += '<line class="vd-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="vd-ax" x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>'; });
    var cada = Math.ceil(semanas.length / 8);
    return '<svg class="vd-svg" viewBox="0 0 ' + W + ' ' + H + '">' + g + semanas.map(function (k, i) {
      var cx = L + bw * i + bw / 2, a = sem[k].ent, b = sem[k].pub;
      var b1 = a ? '<path fill="#6aa9ee" d="' + caminhoBarra(cx - barra - 1, y(a), barra, y(0) - y(a), 3) + '"/>' : '';
      var b2 = b ? '<path fill="#00a888" d="' + caminhoBarra(cx + 1, y(b), barra, y(0) - y(b), 3) + '"/>' : '';
      return '<g class="vd-bar" tabindex="0" data-tt-data="Semana de ' + dm(k) + '" data-tt-valor="' + a + ' entraram · ' + b + ' foram ao ar"><rect x="' + (cx - bw / 2) + '" y="' + T + '" width="' + bw + '" height="' + (H - T - B) + '" fill="transparent"/>' + b1 + b2 + '</g>' +
        (i % cada === 0 || i === semanas.length - 1 ? '<text class="vd-ax" x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle">' + dm(k) + '</text>' : '');
    }).join('') + '</svg>';
  }
  function caminhoBarra(x, y, w, h, r) {
    r = Math.min(r, w / 2, h);
    if (!r) return 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + (-w) + 'Z';
    return 'M' + x + ' ' + (y + h) + 'V' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) + 'V' + (y + h) + 'Z';
  }

  /* Rosca (parte de um todo), com 2px de separação entre fatias. */
  function rosca(itens, centro, centroSub) {
    var tot = itens.reduce(function (s, i) { return s + i.v; }, 0);
    var R0 = 54, R1 = 38, cx = 64, cy = 64, a = -Math.PI / 2, gap = itens.filter(function (i) { return i.v; }).length > 1 ? 0.035 : 0;
    var arcos = itens.filter(function (i) { return i.v > 0; }).map(function (i) {
      var ang = i.v / tot * Math.PI * 2, a0 = a + gap / 2, a1 = a + ang - gap / 2; a += ang;
      if (ang >= Math.PI * 2 - 0.001) return '<g tabindex="0" data-tt-data="' + esc(i.nome) + '" data-tt-valor="' + esc(i.txt) + '"' + (i.fonte ? ' data-tt-fonte="' + esc(i.fonte) + '"' : '') + '><circle cx="' + cx + '" cy="' + cy + '" r="' + ((R0 + R1) / 2) + '" fill="none" stroke="' + i.cor + '" stroke-width="' + (R0 - R1) + '"/></g>';
      var big = a1 - a0 > Math.PI ? 1 : 0;
      var p = function (r, t) { return (cx + r * Math.cos(t)).toFixed(2) + ' ' + (cy + r * Math.sin(t)).toFixed(2); };
      return '<path tabindex="0" fill="' + i.cor + '" data-tt-data="' + esc(i.nome) + '" data-tt-valor="' + esc(i.txt) + '"' + (i.fonte ? ' data-tt-fonte="' + esc(i.fonte) + '"' : '') + ' d="M' + p(R0, a0) + ' A' + R0 + ' ' + R0 + ' 0 ' + big + ' 1 ' + p(R0, a1) + ' L' + p(R1, a1) + ' A' + R1 + ' ' + R1 + ' 0 ' + big + ' 0 ' + p(R1, a0) + 'Z"/>';
    }).join('');
    return '<svg class="vd-rosca" viewBox="0 0 128 128">' + (tot ? arcos : '<circle cx="64" cy="64" r="46" fill="none" class="vd-rosca-vazia" stroke-width="16"/>') +
      '<text x="64" y="64" text-anchor="middle" class="vd-rosca-n">' + esc(centro) + '</text><text x="64" y="80" text-anchor="middle" class="vd-rosca-s">' + esc(centroSub) + '</text></svg>';
  }

  function C() { return ROOT.AbacaxiCharts; }

  function prevTxt(c) {
    var P = ROOT.Abacaxi.previsao; if (!P) return '';
    var r = P.calcular(c, 1000);
    if (r.ok) { var d = new Date(r.data); return 'Previsão: 1.000 inscritos em ' + ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear() + ' · <a href="#/receita">ver previsor</a>'; }
    return 'Previsão: ' + esc(r.motivo || 'não disponível');
  }
  function painel(mount) {
    var box = mount.querySelector('#vd-painel');
    if (!box) return;
    var canais = (D().canais && D().canais.canais) || [];
    var epsTodos = (D().episodios && D().episodios.episodios) || [];
    var sel = canais.filter(function (c) { return vd.canal === 'todos' || c.id === vd.canal; });
    var ids = sel.map(function (c) { return c.id; });
    var eps = epsTodos.filter(function (e) { return ids.indexOf(e.canal_id) !== -1 && (!vd.fmt || (e.formato || 'longo') === vd.fmt); });
    var um = vd.canal !== 'todos' ? sel[0] : null;

    /* números */
    var soma = function (campo) { var t = null; sel.forEach(function (c) { var v = c.metricas && c.metricas[campo]; if (v != null) t = (t || 0) + Number(v); }); return t; };
    var inscritos = soma('inscritos'), views = soma('views_total');
    var semInscr = sel.filter(function (c) { return !c.metricas || c.metricas.inscritos == null; }).length;
    var publicados = eps.filter(function (e) { return e.etapa === 11; });
    var pubPer = publicados.filter(function (e) { return noPeriodo(dataPub(e)); }).length;
    var producao = eps.filter(function (e) { return e.etapa >= 1 && e.etapa <= 7; }).length;
    var revisao = eps.filter(function (e) { return e.etapa === 8; }).length;
    var monet = sel.filter(function (c) { return c.monetizado === true; }).length;
    var af = (D().afiliados && D().afiliados.plataformas) || [];
    var vendas = null, comissoes = null, links = 0;
    af.forEach(function (p) { if (p.vendas_brl != null) vendas = (vendas || 0) + Number(p.vendas_brl); if (p.comissoes_brl != null) comissoes = (comissoes || 0) + Number(p.comissoes_brl); links += Number(p.links_ativos || 0); });
    var fin = (ROOT.Abacaxi.financeiro || []);
    var sn = snaps();
    /* Snapshot antigo guardava UM canal no topo (youtube.inscritos = Dobra) e o detalhe em youtube.canais.
       Valor certo: canal selecionado lê youtube.canais[id]; "todos" soma youtube.canais. Sem detalhe, topo só vale p/ Dobra. */
    var valorSnap = function (snap, campo) {
      var yt = (snap && snap.youtube) || {};
      if (um) { var m = yt.canais && yt.canais[um.id]; if (m && m[campo] != null) return Number(m[campo]); return um.slug === 'dobra' && yt[campo] != null ? Number(yt[campo]) : null; }
      if (yt.canais) { var t = null; Object.keys(yt.canais).forEach(function (k) { var v = yt.canais[k] && yt.canais[k][campo]; if (v != null) t = (t || 0) + Number(v); }); return t; }
      return yt[campo] != null ? Number(yt[campo]) : null;
    };
    var delta = function (campo) {
      if (sn.length < 2) return '';
      var a = valorSnap(sn[sn.length - 2], campo), b = valorSnap(sn[sn.length - 1], campo);
      if (a == null || b == null) return '';
      var dlt = b - a; return '<em class="' + (dlt > 0 ? 'up' : dlt < 0 ? 'down' : '') + '">' + (dlt > 0 ? '+' : '') + U.fmtInt(dlt) + ' desde ' + dm(sn[sn.length - 2].data) + '</em>';
    };
    var tile = function (rot, val, sub, extra) { return '<div class="vd-kpi"><span>' + esc(rot) + '</span><b class="num">' + val + '</b><small>' + (sub || '') + '</small>' + (extra || '') + '</div>'; };
    var kpis = '<div class="vd-kpis">' +
      tile('Inscritos', nd(inscritos), (semInscr ? semInscr + (semInscr > 1 ? ' canais ocultam' : ' canal oculta') + ' o número' : 'no YouTube'), delta('inscritos')) +
      tile('Visualizações', nd(views), 'soma dos vídeos públicos', delta('views_total')) +
      tile('Publicados', U.fmtInt(pubPer), (faixa() ? rotPeriodo() + ' · ' + U.fmtInt(publicados.length) + ' no total' : 'todo o período')) +
      tile('Em produção', U.fmtInt(producao), revisao ? '<a href="#/producao">' + revisao + ' esperando você</a>' : 'nenhum esperando você') +
      tile('Monetizados', monet + ' de ' + sel.length, 'meta: 1.000 inscritos + 4.000 h') +
      tile('Vendas afiliados', nd(vendas, U.fmtBRL), links ? links + ' links ativos' : 'sem links ativos') +
      tile('Comissões', nd(comissoes, U.fmtBRL), 'Shopee e outras') +
      '</div>';

    /* crescimento (série diária) */
    var cresc;
    {
      var campoSerie = vd.serie === 'views' ? 'views_total' : 'inscritos';
      var pts = sn.filter(function (s) { return noPeriodo(s.data); }).map(function (s) { return { d: s.data, v: valorSnap(s, campoSerie) }; }).filter(function (p) { return p.v != null; });
      if (!pts.length) cresc = vazio('Série diária não disponível' + (um ? ' para este canal' : ''), 'A série nasce dos snapshots diários por canal; canal novo entra a partir da primeira checagem.');
      else cresc = wrap(linha(pts, vd.serie, vd.serie === 'views' ? 'visualizações' : 'inscritos', 'YouTube · página pública'), 'Crescimento de ' + vd.serie,
        '<table class="vd-t"><tr><th>Data</th><th>' + (vd.serie === 'views' ? 'Visualizações' : 'Inscritos') + '</th></tr>' + pts.map(function (p) { return '<tr><td>' + U.fmtDate(p.d) + '</td><td class="num">' + U.fmtInt(p.v) + '</td></tr>'; }).join('') + '</table>')
    }
    var togSerie = '<div class="vd-seg" role="group" aria-label="Série">' + [['inscritos', 'Inscritos'], ['views', 'Views']].map(function (o) { return '<button type="button" data-serie="' + o[0] + '" aria-pressed="' + (vd.serie === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>';

    /* publicações por dia */
    var datas = publicados.map(dataPub).filter(noPeriodo).sort();
    var dias = [];
    if (datas.length) {
      var fx = faixa(), ini = fx && fx[0] > '0000-01-01' && vd.dias !== 'custom' ? fx[0] : datas[0];
      var fimD = fx && fx[1] < '9999-12-31' ? (fx[1] > hojeISO() ? hojeISO() : fx[1]) : hojeISO();
      if (datas[0] > ini && vd.dias === 'custom' && vd.de) ini = vd.de;
      for (var d = ini; d <= fimD; d = somaDias(d, 1)) dias.push(d);
      if (dias.length > 92) dias = dias.slice(-92);
    }
    var series = sel.map(function (c) { var pd = {}; publicados.forEach(function (e) { if (e.canal_id === c.id) { var k = dataPub(e); if (k) pd[k] = (pd[k] || 0) + 1; } }); return { nome: nomeCurto(c), cor: corDe(canais, c.id), porDia: pd }; });
    var pubCorpo = datas.length ? wrap(empilhadas(dias, series, canais), 'Vídeos publicados por dia',
      '<table class="vd-t"><tr><th>Dia</th>' + series.map(function (s) { return '<th>' + esc(s.nome) + '</th>'; }).join('') + '</tr>' + dias.filter(function (d) { return series.some(function (s) { return s.porDia[d]; }); }).map(function (d) { return '<tr><td>' + dm(d) + '</td>' + series.map(function (s) { return '<td class="num">' + (s.porDia[d] || 0) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>') +
      (series.length > 1 ? legenda(series.map(function (s) { return { nome: s.nome, cor: s.cor }; })) : '')
      : vazio('Nenhum vídeo publicado neste período');

    /* rosca: views por canal */
    var vItens = sel.map(function (c) { var v = c.metricas && c.metricas.views_total; return { nome: c.nome, curto: nomeCurto(c), v: v == null ? 0 : Number(v), nd: v == null, cor: corDe(canais, c.id), txt: v == null ? 'não disponível' : U.fmtInt(v) + ' visualizações', fonte: c.metricas && c.metricas.fonte }; });
    var vTot = vItens.reduce(function (s, i) { return s + i.v; }, 0);
    var roscaViews = '<div class="vd-rosca-box">' + wrap(rosca(vItens, C().fmtCurto(vTot), 'views'), 'Visualizações por canal') +
      legenda(vItens.map(function (i) { return { nome: i.curto, cor: i.cor, valor: i.nd ? '—' : (vTot ? Math.round(i.v / vTot * 100) + '%' : '0%') }; })) + '</div>';

    /* rosca: fila de produção (ordinal → uma cor só, clara → escura) */
    var fases = [
      { nome: 'Produzindo', f: function (e) { return e.etapa >= 1 && e.etapa <= 7; }, cor: '#a9cdf5' },
      { nome: 'Sua revisão', f: function (e) { return e.etapa === 8; }, cor: '#6aa9ee' },
      { nome: 'Prontos/agendados', f: function (e) { return e.etapa === 9 || e.etapa === 10; }, cor: '#338ced' },
      { nome: 'Publicados', f: function (e) { return e.etapa === 11; }, cor: '#1c5fae' }
    ].map(function (x) { var n = eps.filter(x.f).length; return { nome: x.nome, curto: x.nome, v: n, cor: x.cor, txt: n + (n === 1 ? ' vídeo' : ' vídeos') }; });
    var roscaFila = '<div class="vd-rosca-box">' + wrap(rosca(fases, String(eps.length), 'vídeos'), 'Vídeos por fase') +
      legenda(fases.map(function (i) { return { nome: i.nome, cor: i.cor, valor: i.v }; })) + '</div>';

    /* monetização por canal */
    var monetCorpo = '<ul class="vd-monet">' + sel.map(function (c) {
      var m = c.metricas || {}, ins = m.inscritos, pct = ins == null ? null : Math.min(100, ins / 10);
      return '<li><div class="vd-monet-top">' + logoCanal(c, 'vd-ico') + '<b>' + esc(nomeCurto(c)) + '</b><span class="num">' + (c.monetizado === true ? 'monetizado' : ins == null ? 'inscritos: não disponível' : U.fmtInt(ins) + ' / 1.000') + '</span></div>' +
        '<div class="vd-trilho"><i data-estilo="width:' + (c.monetizado === true ? 100 : pct == null ? 0 : Math.max(1, pct)).toFixed(1) + '%;background:' + corDe(canais, c.id) + '"></i></div>' +
        '<small>' + prevTxt(c) + '</small></li>';
    }).join('') + '</ul>';

    /* top vídeos */
    var top = eps.filter(function (e) { return e.metricas && e.metricas.views != null; }).sort(function (a, b) { return b.metricas.views - a.metricas.views; }).slice(0, 8);
    var maxV = top.length ? top[0].metricas.views || 1 : 1;
    var topCorpo = top.length ? '<ol class="vd-top">' + top.map(function (e) {
      var c = canais.filter(function (x) { return x.id === e.canal_id; })[0] || {};
      return '<li><span class="vd-top-t" title="' + esc(e.titulo) + '"><i data-estilo="background:' + corDe(canais, e.canal_id) + '"></i>' + esc(e.titulo) + '</span><span class="vd-top-b"><i data-estilo="width:' + Math.max(2, e.metricas.views / maxV * 100).toFixed(1) + '%"></i></span><b class="num">' + U.fmtInt(e.metricas.views) + '</b>' + (c.nome ? '<small>' + esc(nomeCurto(c)) + '</small>' : '') + '</li>';
    }).join('') + '</ol>' : vazio('Sem visualizações por vídeo', 'Aparecem depois da checagem diária do YouTube.');

    /* vendas e comissões */
    var entradas = fin.filter(function (l) { return (l.tipo === 'entrada' || l.tipo === 'receita') && l.status !== 'cancelado'; });
    var vendasCorpo = '<ul class="vd-af">' + af.map(function (p) {
      return '<li><b>' + esc(p.nome) + '</b><span>' + (p.status === 'ativo' ? 'ativo' : esc(p.status || '—')) + '</span><span class="num">Vendas ' + nd(p.vendas_brl, U.fmtBRL) + '</span><span class="num">Comissão ' + nd(p.comissoes_brl, U.fmtBRL) + '</span></li>';
    }).join('') + '</ul>' +
      '<p class="vd-nota">' + (entradas.length ? entradas.length + ' entradas lançadas no Financeiro · ' + U.fmtBRL(entradas.reduce(function (s, l) { return s + Number(l.valor || l.valor_brl || 0); }, 0)) : 'Nenhuma entrada lançada no Financeiro ainda.') + ' <a href="#/financeiro">Financeiro →</a></p>';

    /* mapa (sem dado de país → não inventa) */
    var mapa = '<div class="vd-mapa"><svg viewBox="0 0 120 60" aria-hidden="true"><ellipse cx="60" cy="30" rx="56" ry="27"/><path d="M4 30h112M60 3v54M18 14c28 8 56 8 84 0M18 46c28-8 56-8 84 0M60 3c-18 14-18 40 0 54M60 3c18 14 18 40 0 54"/></svg>' +
      '<div><b>País e cidade da audiência: não disponível</b><span>O YouTube só mostra isso no Studio. Aparece aqui quando o YouTube Analytics for conectado em Integrações.</span><a href="#/integracoes">Integrações →</a></div></div>';

    /* funil: quantos itens estão em cada etapa agora */
    var ETAPAS = ['', 'Pauta', 'Roteiro', 'Capa', 'Thumbnail', 'Descrição', 'Áudio', 'Montagem', 'Revisão', 'Aprovado', 'Agendado', 'No ar'];
    var funil = [];
    for (var et = 1; et <= 11; et++) (function (n) { var q = eps.filter(function (e) { return e.etapa === n; }).length; funil.push({ nome: ETAPAS[n], v: q, txt: q + (q === 1 ? ' item' : ' itens') + ' nesta etapa', cor: n === 8 ? '#d28e05' : n >= 9 ? '#00a888' : '#338ced' }); })(et);
    var funilCorpo = eps.length ? hbarras(funil) : vazio('Nada na produção com este filtro');

    /* formatos: o que está sendo produzido e o que foi publicado no período */
    var porFmt = {};
    eps.forEach(function (e) { var f = e.formato || 'longo'; porFmt[f] = porFmt[f] || { total: 0, pub: 0 }; porFmt[f].total++; if (e.etapa === 11 && noPeriodo(dataPub(e))) porFmt[f].pub++; });
    var fmtItens = Object.keys(FORMATOS).filter(function (f) { return porFmt[f]; }).map(function (f) { return { nome: FORMATOS[f], v: porFmt[f].total, rot: U.fmtInt(porFmt[f].total) + '<small> · ' + porFmt[f].pub + ' no ar</small>', txt: porFmt[f].total + ' no total · ' + porFmt[f].pub + ' publicados em ' + rotPeriodo() }; });
    var fmtCorpo = fmtItens.length ? hbarras(fmtItens, { cor: '#e76624' }) + '<p class="vd-nota">Formatos sem nenhum item não aparecem.</p>' : vazio('Nenhum conteúdo com este filtro');

    /* prazos e aprovações */
    var hoje = hojeISO(), em7 = somaDias(hoje, 7);
    var abertos = eps.filter(function (e) { return e.etapa < 9; });
    var atras = abertos.filter(function (e) { return e.data_prevista && e.data_prevista.slice(0, 10) < hoje; }).length;
    var vence7 = abertos.filter(function (e) { return e.data_prevista && e.data_prevista.slice(0, 10) >= hoje && e.data_prevista.slice(0, 10) <= em7; }).length;
    var depois = abertos.filter(function (e) { return e.data_prevista && e.data_prevista.slice(0, 10) > em7; }).length;
    var semPrazo = abertos.filter(function (e) { return !e.data_prevista; }).length;
    var revs = eps.filter(function (e) { return e.revisao && noPeriodo(String(e.revisao.em || '').slice(0, 10)); });
    var apHum = revs.filter(function (e) { return e.revisao.status === 'aprovado' && e.revisao.tipo !== 'agente'; }).length;
    var apAg = revs.filter(function (e) { return e.revisao.status === 'aprovado' && e.revisao.tipo === 'agente'; }).length;
    var ajustes = revs.filter(function (e) { return e.revisao.status === 'ajuste'; }).length;
    var mini = function (rot, v, cls) { return '<div class="vd-mini' + (cls ? ' ' + cls : '') + '"><b class="num">' + U.fmtInt(v) + '</b><span>' + rot + '</span></div>'; };
    var prazoCorpo = '<div class="vd-minis">' + mini('atrasados', atras, atras ? 'mau' : '') + mini('vencem em 7 dias', vence7, vence7 ? 'aviso' : '') + mini('depois', depois) + mini('sem prazo', semPrazo) + '</div>' +
      '<h4 class="vd-sub">Aprovações · ' + esc(rotPeriodo()) + '</h4>' +
      (revs.length ? hbarras([{ nome: 'Você aprovou', v: apHum, cor: '#00a888' }, { nome: 'Assistente aprovou', v: apAg, cor: '#338ced' }, { nome: 'Ajustes pedidos', v: ajustes, cor: '#d28e05' }]) : vazio('Nenhuma aprovação registrada no período'));

    /* ritmo semanal: entraram na fila x foram ao ar (mesma unidade, mesmo eixo) */
    var sem = {};
    eps.forEach(function (e) {
      var c = String(e.criado_em || '').slice(0, 10), p = dataPub(e);
      if (c && noPeriodo(c)) { var k = semana(c); sem[k] = sem[k] || { ent: 0, pub: 0 }; sem[k].ent++; }
      if (p && e.etapa === 11 && noPeriodo(p)) { var k2 = semana(p); sem[k2] = sem[k2] || { ent: 0, pub: 0 }; sem[k2].pub++; }
    });
    var semanas = Object.keys(sem).sort().slice(-12);
    var ritmoCorpo = semanas.length ? wrap(agrupadas(semanas, sem), 'Entraram na fila e foram ao ar por semana',
      '<table class="vd-t"><tr><th>Semana de</th><th>Entraram</th><th>Foram ao ar</th></tr>' + semanas.map(function (k) { return '<tr><td>' + dm(k) + '</td><td class="num">' + sem[k].ent + '</td><td class="num">' + sem[k].pub + '</td></tr>'; }).join('') + '</table>') +
      legenda([{ nome: 'Entraram na fila', cor: '#6aa9ee' }, { nome: 'Foram ao ar', cor: '#00a888' }]) : vazio('Sem datas de entrada ou publicação no período');

    /* consistência: calendário das últimas 12 semanas (um tom, claro → escuro) */
    var porDiaPub = {}; publicados.forEach(function (e) { var k = dataPub(e); if (k) porDiaPub[k] = (porDiaPub[k] || 0) + 1; });
    var fimC = faixa() && vd.dias === 'custom' && vd.ate && vd.ate < hoje ? vd.ate : hoje;
    var iniC = somaDias(semana(fimC), -77), cels = '', maxD = 1, diasAtivos = 0;
    for (var dd = iniC; dd <= fimC; dd = somaDias(dd, 1)) maxD = Math.max(maxD, porDiaPub[dd] || 0);
    for (var dc = iniC; dc <= fimC; dc = somaDias(dc, 1)) {
      var q = porDiaPub[dc] || 0; if (q) diasAtivos++;
      var nv = q ? Math.min(4, Math.ceil(q / maxD * 4)) : 0;
      cels += '<i class="n' + nv + '" tabindex="0" data-tt-data="' + esc(U.fmtDate(dc)) + '" data-tt-valor="' + q + (q === 1 ? ' publicação' : ' publicações') + '"></i>';
    }
    var consCorpo = '<div class="chart-wrap vd-wrap"><div class="vd-heat">' + cels + '</div><div class="chart-tooltip" hidden></div></div>' +
      '<p class="vd-nota">' + diasAtivos + ' de 84 dias com pelo menos uma publicação · <span class="vd-heat-leg">menos <i class="n0"></i><i class="n1"></i><i class="n2"></i><i class="n3"></i><i class="n4"></i> mais</span></p>';


    /* outras redes: Instagram, TikTok, Facebook (snapshot redes_sociais) */
    var redes = {};
    sn.forEach(function (s) { (s.redes_sociais || []).forEach(function (c) { redes[c.rede + ':' + c.handle] = Object.assign({}, c, { data: s.data }); }); });
    var redesLista = Object.keys(redes).map(function (k) { return redes[k]; }).sort(function (a, b) { return (b.seguidores || 0) - (a.seguidores || 0); });
    var NOME_REDE = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook' };
    var redesCorpo = redesLista.length ? '<ul class="vd-af">' + redesLista.map(function (c) {
      var num = c.status === 'sem_acesso' || c.seguidores == null ? 'sem acesso' : U.fmtInt(c.seguidores) + ' seguidores';
      var extra = [c.posts != null ? U.fmtInt(c.posts) + ' posts' : null, c.views != null ? U.fmtInt(c.views) + ' views' : null, c.curtidas != null ? U.fmtInt(c.curtidas) + ' curtidas' : null].filter(Boolean).join(' · ');
      return '<li><b>' + esc(NOME_REDE[c.rede] || c.rede) + ' ' + esc(c.handle) + '</b><span>' + esc(extra || c.fonte || '') + '</span><span class="num">' + num + '</span><span>' + esc(U.fmtDate(c.atualizado_em || c.data)) + '</span></li>';
    }).join('') + '</ul><p class="vd-nota">Última leitura por conta · fonte registrada em cada snapshot. Sem acesso aparece sem número, nunca estimado.</p>'
      : vazio('Outras redes ainda sem leitura', 'Instagram, TikTok e Facebook aparecem aqui depois da primeira coleta registrada.');

    var h = kpis + card('', 'Outras redes', 'Instagram · TikTok · Facebook — seguidores, posts e views por conta', redesCorpo) +
      '<div class="vd-g2">' +
        card('', 'Crescimento', um ? 'Checagem diária · ' + um.nome : 'Checagem diária · soma de todos os canais', cresc, togSerie) +
        card('', 'Publicações por dia', 'Vídeos que foram ao ar', pubCorpo) +
      '</div><div class="vd-g3">' +
        card('', 'Visualizações por canal', 'Participação no total', roscaViews) +
        card('', 'Fila de produção', 'Vídeos por fase', roscaFila) +
        card('', 'Rumo à monetização', '1.000 inscritos e 4.000 h · previsão pelo ritmo real', monetCorpo) +
      '</div><div class="vd-g3">' +
        card('', 'Funil de produção', 'Itens em cada etapa agora', funilCorpo) +
        card('', 'Por formato', 'Vídeo, short, reel, carrossel, post…', fmtCorpo) +
        card('', 'Prazos e aprovações', 'Itens ainda não aprovados', prazoCorpo) +
      '</div><div class="vd-g2">' +
        card('', 'Ritmo semanal', 'Entraram na fila × foram ao ar', ritmoCorpo) +
        card('', 'Consistência de postagem', 'Publicações por dia · 12 semanas', consCorpo) +
      '</div><div class="vd-g2">' +
        card('', 'Vídeos mais vistos', 'Top 8 por visualizações', topCorpo) +
        card('', 'Vendas e comissões', 'Afiliados e Financeiro', vendasCorpo + mapa) +
      '</div>';
    box.innerHTML = h;
    box.querySelectorAll('[data-serie]').forEach(function (b) { b.addEventListener('click', function () { vd.serie = b.getAttribute('data-serie'); painel(mount); }); });
    C().bindTooltips(box);
  }

  function filtros(canais) {
    return '<div class="vd-filtros"><div class="vd-canais" role="group" aria-label="Filtrar por canal">' +
      '<button type="button" class="vd-cf vd-cf-todos" data-canal="todos" aria-pressed="' + (vd.canal === 'todos') + '">Todos</button>' +
      canais.map(function (c, i) {
        return '<button type="button" class="vd-cf" data-canal="' + esc(c.id) + '" aria-pressed="' + (vd.canal === c.id) + '" title="' + esc(c.nome) + '" aria-label="' + esc(c.nome) + '" data-estilo="--c:' + COR_CANAL[i % COR_CANAL.length] + '">' + logoCanal(c, 'vd-ico') + '</button>';
      }).join('') + '</div>' +
      '<label class="pf' + (vd.fmt ? ' on' : '') + '"><span>Formato</span><select data-vfmt><option value="">Todos</option>' + Object.keys(FORMATOS).map(function (f) { return '<option value="' + f + '"' + (vd.fmt === f ? ' selected' : '') + '>' + FORMATOS[f] + '</option>'; }).join('') + '</select></label>' +
      '<div class="vd-seg" role="group" aria-label="Período">' + [['hoje', 'Hoje'], ['7', '7 dias'], ['30', '30 dias'], ['90', '90 dias'], ['tudo', 'Tudo'], ['custom', 'Personalizado']].map(function (o) { return '<button type="button" data-dias="' + o[0] + '" aria-pressed="' + (vd.dias === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="vd-datas"' + (vd.dias === 'custom' ? '' : ' hidden') + '><label><span>De</span><input type="date" data-de value="' + esc(vd.de) + '" max="' + hojeISO() + '"></label><label><span>Até</span><input type="date" data-ate value="' + esc(vd.ate) + '"></label></div></div>';
  }

  /* ---------------------------------------------------------------- visão por canal */
  var FASES = [
    { id: 'plano', rotulo: 'Plano' },
    { id: 'criacao', rotulo: 'Em criação' },
    { id: 'no_ar', rotulo: 'No ar' },
    { id: 'monet', rotulo: 'Monetizado' }
  ];
  function faseDe(c) {
    if (c.monetizado === true) return 3;
    if (c.status === 'no_ar') return 2;
    if (c.status === 'em_criacao' || c.status === 'ep1_pronto' || c.status === 'canal_criado') return 1;
    return 0;
  }
  function prodDoCanal(id) {
    var eps = ((D().episodios && D().episodios.episodios) || []).filter(function (e) { return e.canal_id === id; });
    var r = { total: eps.length, producao: 0, revisao: 0, prontos: 0, publicados: 0, travados: 0, eps: eps };
    eps.forEach(function (e) {
      if (e.travado) r.travados++;
      if (e.etapa === 11) r.publicados++;
      else if (e.etapa >= 9) r.prontos++;
      else if (e.etapa === 8) r.revisao++;
      else r.producao++;
    });
    return r;
  }
  /* Bloqueios iguais em vários canais (ex.: verificação de identidade do YouTube) aparecem uma vez só. */
  function chaveBloqueio(b) {
    var t = String(b).toLowerCase();
    if (t.indexOf('verifica') !== -1 && t.indexOf('identidade') !== -1) return 'verificacao';
    if (t.indexOf('limite di') !== -1) return 'limite';
    return null;
  }
  var TITULO_BLOQ = { verificacao: 'Verificação de identidade do YouTube pendente', limite: 'Limite diário de envios do YouTube atingido' };
  function detalheBloq(b) {
    var d = String(b).replace(/^[^(—]*/, '').replace(/^\(([^)]*)\)\s*—?\s*/, '$1 · ').replace(/^—\s*/, '').trim();
    return d ? d.charAt(0).toUpperCase() + d.slice(1) : '';
  }
  function pendencias(canais) {
    var grupos = {}, soltos = [];
    canais.forEach(function (c) {
      (c.bloqueadores || []).forEach(function (b) {
        var k = chaveBloqueio(b);
        if (!k) { soltos.push({ canal: c, texto: b }); return; }
        grupos[k] = grupos[k] || { titulo: TITULO_BLOQ[k], canais: [], detalhe: b };
        if (grupos[k].canais.indexOf(c) === -1) grupos[k].canais.push(c);
        if (c.status === 'no_ar') grupos[k].detalhe = b;
      });
    });
    return { grupos: Object.keys(grupos).map(function (k) { return grupos[k]; }), soltos: soltos };
  }

  function logoCanal(c, cls) {
    return c.logo_url
      ? '<img class="' + cls + '" src="' + esc(c.logo_url) + '" alt="" loading="lazy">'
      : '<span class="' + cls + ' vg-logo-vazio" aria-hidden="true">' + esc((c.nome || '?').charAt(0)) + '</span>';
  }

  function blocoPrecisa(canais, eps) {
    var itens = [];
    var revisao = eps.filter(function (e) { return e.etapa === 8; });
    if (revisao.length) {
      var porCanal = {};
      revisao.forEach(function (e) { porCanal[e.canal_id] = (porCanal[e.canal_id] || 0) + 1; });
      var nomes = canais.filter(function (c) { return porCanal[c.id]; }).map(function (c) { return c.nome + ' (' + porCanal[c.id] + ')'; });
      itens.push({ tipo: 'voce', titulo: revisao.length + (revisao.length > 1 ? ' vídeos esperam sua aprovação' : ' vídeo espera sua aprovação'),
        texto: nomes.join(' · ') + '. Só você aprova · nenhum agente publica sem isso.', link: '#/producao', acao: 'Revisar agora' });
    }
    eps.filter(function (e) { return e.travado; }).forEach(function (e) {
      var c = canais.filter(function (x) { return x.id === e.canal_id; })[0];
      itens.push({ tipo: 'travado', titulo: 'Travado: ' + (e.numero != null ? 'Ep' + e.numero + ' · ' : '') + e.titulo, texto: (c ? c.nome + ' · ' : '') + (e.travado_motivo || 'motivo não registrado'), link: '#/producao', acao: 'Ver cartão' });
    });
    var p = pendencias(canais);
    p.grupos.forEach(function (g) {
      itens.push({ tipo: 'bloqueio', titulo: g.titulo, texto: 'Trava ' + (g.canais.length === canais.length ? 'os ' + g.canais.length + ' canais' : g.canais.length + (g.canais.length > 1 ? ' canais' : ' canal')) + ': ' + g.canais.map(function (c) { return c.nome; }).join(', ') + '. ' + detalheBloq(g.detalhe), canaisLogos: g.canais });
    });
    p.soltos.forEach(function (s) { itens.push({ tipo: 'bloqueio', titulo: s.canal.nome, texto: s.texto, link: '#/canais/' + s.canal.slug, acao: 'Abrir canal' }); });
    if (!itens.length) return '<div class="card vg-ok"><strong>Tudo em dia.</strong> Nenhuma aprovação pendente, nada travado e nenhum bloqueio registrado.</div>';
    return '<div class="vg-precisa">' + itens.map(function (it) {
      return '<div class="vg-p vg-p-' + it.tipo + '"><span class="vg-p-ico" aria-hidden="true">' + ICP[it.tipo] + '</span>' +
        '<div class="vg-p-txt"><b>' + esc(it.titulo) + '</b><span>' + esc(it.texto) + '</span>' +
        (it.canaisLogos ? '<span class="vg-p-logos">' + it.canaisLogos.map(function (c) { return logoCanal(c, 'vg-mini-logo'); }).join('') + '</span>' : '') + '</div>' +
        (it.link ? '<a class="btn btn-sm ' + (it.tipo === 'voce' ? 'btn-primary' : 'btn-secondary') + '" href="' + it.link + '">' + esc(it.acao) + '</a>' : '') + '</div>';
    }).join('') + '</div>';
  }

  function tabelaComparativa(canais) {
    return '<div class="card vg-tabela-card"><div class="card-head"><div><h3 class="card-title">Comparativo dos canais</h3><p class="caption">Uma linha por canal · "—" quando o dado não existe.</p></div></div>' +
      '<div class="table-wrap"><table class="table vg-tabela"><thead><tr><th>Canal</th><th>Fase</th><th class="r">Inscritos</th><th class="r">Views</th><th class="r">Produzindo</th><th class="r">P/ revisar</th><th class="r">Prontos</th><th class="r">No ar</th><th class="r">Bloqueios</th></tr></thead><tbody>' +
      canais.map(function (c) {
        var pr = prodDoCanal(c.id), m = c.metricas || {};
        var n = function (v) { return v == null ? '<span class="secondary">—</span>' : U.fmtInt(v); };
        return '<tr><td><a class="vg-tab-canal" href="#/canais/' + esc(c.slug) + '">' + logoCanal(c, 'vg-mini-logo') + esc(c.nome) + '</a></td>' +
          '<td><span class="vg-status s-' + esc(c.status) + '">' + esc(FASES[faseDe(c)].rotulo) + '</span></td>' +
          '<td class="r num">' + n(m.inscritos) + '</td><td class="r num">' + n(m.views_total) + '</td>' +
          '<td class="r num">' + pr.producao + '</td><td class="r num' + (pr.revisao ? ' attention' : '') + '">' + pr.revisao + '</td>' +
          '<td class="r num">' + pr.prontos + '</td><td class="r num">' + pr.publicados + '</td>' +
          '<td class="r num' + ((c.bloqueadores || []).length ? ' attention' : '') + '">' + (c.bloqueadores || []).length + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  function proximas(canais, eps) {
    var nome = {}; canais.forEach(function (c) { nome[c.id] = c; });
    var lista = eps.filter(function (e) { return e.etapa < 11 && e.data_prevista; })
      .sort(function (a, b) { return a.data_prevista < b.data_prevista ? -1 : a.data_prevista > b.data_prevista ? 1 : (a.numero || 0) - (b.numero || 0); }).slice(0, 6);
    var corpo = lista.length ? '<ul class="vg-lista">' + lista.map(function (e) {
      var c = nome[e.canal_id] || {};
      return '<li>' + (c.nome ? logoCanal(c, 'vg-mini-logo') : '') + '<div><b>' + esc((e.numero != null ? 'Ep' + e.numero + ' · ' : '') + e.titulo) + '</b><span>' + esc((c.nome || e.canal_id) + ' · ' + (e.etapa_label || 'etapa ' + e.etapa)) + '</span></div><time>' + esc(U.fmtDate(e.data_prevista)) + '</time></li>';
    }).join('') + '</ul>' : '<div class="empty-state"><h3>Sem datas previstas</h3><p>Os vídeos com data prevista aparecem aqui.</p></div>';
    return '<div class="card"><div class="card-head"><div><h3 class="card-title">Próximas publicações</h3><p class="caption">Pela data prevista de cada vídeo</p></div><a class="card-action" href="#/producao">Produção →</a></div>' + corpo + '</div>';
  }

  function ultimasAtividades() {
    var at = (ROOT.Abacaxi.atividades || []).slice(0, 7);
    var corpo = at.length ? '<ul class="vg-lista vg-ativ">' + at.map(function (a) {
      return '<li><span class="vg-dot"></span><div><b>' + esc(a.mensagem || a.tipo || 'Atividade') + '</b><span>' + esc(a.ator || 'sistema') + '</span></div><time>' + esc(U.fmtDateTime ? U.fmtDateTime(a.quando) : a.quando) + '</time></li>';
    }).join('') + '</ul>' : '<div class="empty-state"><h3>Nenhuma atividade registrada</h3><p>Quando um agente ou você fizer algo, aparece aqui.</p></div>';
    return '<div class="card"><div class="card-head"><div><h3 class="card-title">O que aconteceu por último</h3><p class="caption">Agentes e pessoas, em ordem</p></div><a class="card-action" href="#/escritorio">Escritório →</a></div>' + corpo + '</div>';
  }

  function render(params, mount) {
    var canais = (D().canais && D().canais.canais) || [];
    var eps = (D().episodios && D().episodios.episodios) || [];
    var s = ultimo();
    if (vd.canal !== 'todos' && !canais.some(function (c) { return c.id === vd.canal; })) vd.canal = 'todos';

    var html = '<div class="vd-topo"><div><h1>Visão geral</h1><p>' + (s ? 'Números da checagem de ' + esc(U.fmtDate(s.data)) : 'Checagem: não disponível') + ' · não é tempo real</p></div>' + filtros(canais) + '</div>';
    html += '<div id="vd-painel"></div>';
    html += '<section class="section"><div class="vg-sec-tit"><h2 class="section-title">Precisa de você agora</h2></div>' + blocoPrecisa(canais, eps) + '</section>';
    html += '<section class="section">' + tabelaComparativa(canais) + '</section>';
    html += '<section class="section layout-2 vg-duas">' + proximas(canais, eps) + ultimasAtividades() + '</section>';

    mount.innerHTML = html;
    mount.querySelectorAll('[data-canal]').forEach(function (b) {
      b.addEventListener('click', function () {
        vd.canal = b.getAttribute('data-canal');
        mount.querySelectorAll('[data-canal]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        painel(mount);
      });
    });
    mount.querySelectorAll('[data-dias]').forEach(function (b) {
      b.addEventListener('click', function () {
        vd.dias = b.getAttribute('data-dias');
        mount.querySelectorAll('[data-dias]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        var ds = mount.querySelector('.vd-datas'); if (ds) ds.hidden = vd.dias !== 'custom';
        if (vd.dias === 'custom' && !vd.de) { vd.de = somaDias(hojeISO(), -29); vd.ate = hojeISO(); mount.querySelector('[data-de]').value = vd.de; mount.querySelector('[data-ate]').value = vd.ate; }
        painel(mount);
      });
    });
    var fsel = mount.querySelector('[data-vfmt]');
    if (fsel) fsel.onchange = function () { vd.fmt = fsel.value; fsel.parentNode.classList.toggle('on', !!vd.fmt); painel(mount); };
    ['de', 'ate'].forEach(function (k) {
      var inp = mount.querySelector('[data-' + k + ']');
      if (inp) inp.onchange = function () { vd[k] = inp.value; if (vd.de && vd.ate && vd.de > vd.ate) { var t = vd.de; vd.de = vd.ate; vd.ate = t; mount.querySelector('[data-de]').value = vd.de; mount.querySelector('[data-ate]').value = vd.ate; } painel(mount); };
    });
    painel(mount);
  }

  ROOT.Abacaxi.registerPage({ id: 'visao-geral', rota: '/visao-geral', titulo: 'Visão geral', data: ['metricas', 'metas', 'canais', 'episodios'], render: render });
})();

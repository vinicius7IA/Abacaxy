/* ==========================================================================
   charts.js — Gráficos SVG inline do Abacaxi (Caxy)
   Sem CDN, sem libs. Desenha SÓ os pontos reais dos snapshots — nunca
   inventa pontos. A linha da meta é sempre tracejada cinza (referência,
   não dado). Tooltip via atributo data-tt-* (ver bindTooltips).
   Depende de window.Abacaxi.utils apenas para formatação (com fallback
   próprio se o app.js ainda não carregou). Carregar DEPOIS do app.js e
   ANTES das páginas que usam gráficos (ver README.md desta pasta).
   ========================================================================== */
(function () {
  'use strict';

  var ROOT = typeof window !== 'undefined' ? window : globalThis;
  var DOC = typeof document !== 'undefined' ? document : null;

  function U() {
    return (ROOT.Abacaxi && ROOT.Abacaxi.utils) || null;
  }

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtInt(v) {
    var u = U();
    if (u) return u.fmtInt(v);
    if (v == null) return '—';
    return Number(v).toLocaleString('pt-BR');
  }

  function fmtDate(iso) {
    var u = U();
    if (u) return u.fmtDate(iso);
    if (!iso) return '—';
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : String(iso);
  }

  /* 1.000.000 -> "1 mi" · 52.000 -> "52 mil" · 999 -> "999" */
  function fmtCurto(v) {
    if (v == null) return '—';
    v = Number(v);
    if (v >= 1000000) {
      var mi = v / 1000000;
      return (mi % 1 === 0 ? String(mi) : mi.toLocaleString('pt-BR', { maximumFractionDigits: 1 })) + ' mi';
    }
    if (v >= 10000) {
      var mil = v / 1000;
      return (mil % 1 === 0 ? String(mil) : mil.toLocaleString('pt-BR', { maximumFractionDigits: 1 })) + ' mil';
    }
    return fmtInt(v);
  }

  /* Percentual fino: 0,7% -> "0,70%" · 0,002% -> "0,002%" · 0 -> "0%" */
  function fmtPctFino(pct) {
    if (pct == null || isNaN(pct)) return '—';
    if (pct === 0) return '0%';
    var casas = pct < 0.01 ? 3 : 2;
    return Number(pct).toLocaleString('pt-BR', {
      minimumFractionDigits: casas, maximumFractionDigits: casas
    }) + '%';
  }

  var COR_EIXO = '#7d8896';
  var COR_FUNDO = '#0B0F14';
  var W = 720;
  var H = 280;
  var PL = 52;
  var PR = 20;
  var PT = 20;
  var PB = 34;
  var uid = 0;

  /* Escala "bonita": 4 divisões em números redondos (1/2/2,5/5 × 10^n). */
  function escalaBonita(max) {
    if (!(max > 0)) return { max: 1, passo: 0.25 };
    var bruto = max / 4;
    var mag = Math.pow(10, Math.floor(Math.log(bruto) / Math.LN10));
    var f = bruto / mag;
    var passo = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
    return { max: passo * 4, passo: passo };
  }

  function svgAbrir(ariaLabel, id) {
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' +
      esc(ariaLabel) + '" preserveAspectRatio="xMidYMid meet">' +
      '<defs>' +
      '<linearGradient id="ga' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--c' + id + ')" stop-opacity="0.34"/><stop offset="100%" stop-color="var(--c' + id + ')" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="gb' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--c' + id + ')" stop-opacity="1"/><stop offset="100%" stop-color="var(--c' + id + ')" stop-opacity="0.45"/></linearGradient>' +
      '</defs>';
  }

  function gradeHorizontal(esc_, yPara) {
    var s = '';
    for (var i = 0; i <= 4; i++) {
      var v = esc_.passo * i;
      var y = yPara(v);
      s += '<line class="grid-line" x1="' + PL + '" y1="' + y.toFixed(1) + '" x2="' + (W - PR) +
        '" y2="' + y.toFixed(1) + '"' + (i === 0 ? ' data-base="1"' : '') + '/>' +
        '<text class="axis-label" x="' + (PL - 10) + '" y="' + (y + 4).toFixed(1) +
        '" text-anchor="end">' + esc(fmtCurto(v)) + '</text>';
    }
    return s;
  }

  function linhaMeta(yPara, meta, metaLabel) {
    if (meta == null) return '';
    var y = yPara(meta);
    var txt = esc(metaLabel);
    return '<line class="goal-line" x1="' + PL + '" y1="' + y.toFixed(1) + '" x2="' + (W - PR) +
      '" y2="' + y.toFixed(1) + '"/>' +
      '<g class="goal-tag" transform="translate(' + (W - PR) + ' ' + (y - 11).toFixed(1) + ')">' +
      '<rect x="' + (-(txt.length * 5.6 + 14)).toFixed(0) + '" y="-10" width="' + (txt.length * 5.6 + 14).toFixed(0) + '" height="20" rx="10"/>' +
      '<text x="' + (-(txt.length * 2.8 + 7)).toFixed(0) + '" y="4" text-anchor="middle">' + txt + '</text></g>';
  }

  function tMs(iso) { return new Date(String(iso).slice(0, 10) + 'T12:00:00Z').getTime(); }

  /* Curva suave monotônica (Catmull-Rom → Bézier com tangentes limitadas). */
  function caminhoSuave(pts) {
    if (pts.length < 3) return pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      var t = 0.18;
      var c1x = p1[0] + (p2[0] - p0[0]) * t, c1y = p1[1] + (p2[1] - p0[1]) * t;
      var c2x = p2[0] - (p3[0] - p1[0]) * t, c2y = p2[1] - (p3[1] - p1[1]) * t;
      var lo = Math.min(p1[1], p2[1]), hi = Math.max(p1[1], p2[1]);
      c1y = Math.max(lo, Math.min(hi, c1y)); c2y = Math.max(lo, Math.min(hi, c2y));
      d += ' C' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d;
  }

  /*
   * Série temporal premium. opts:
   *   pontos: [{ data, valor, fonte }]      — SÓ dados medidos (linha sólida + marcadores)
   *   referencia: [{ data, valor }]         — trajetória-meta/ritmo necessário (tracejada, NÃO é dado)
   *   referenciaLabel · meta · metaLabel · cor · area · formato · ariaLabel
   * Eixo X em escala de tempo real. Com 1 ponto: só o marcador (sem linha inventada).
   */
  function serieTemporal(opts) {
    var id = ++uid;
    var pontos = opts.pontos || [];
    var ref = opts.referencia || [];
    var formato = opts.formato || fmtInt;
    var meta = opts.meta != null ? Number(opts.meta) : null;
    var cor = opts.cor || '#A3E635';
    var maxV = 0;
    pontos.concat(ref).forEach(function (p) { if (Number(p.valor) > maxV) maxV = Number(p.valor); });
    var topo = meta != null ? Math.max(meta, maxV) : maxV * 1.15;
    var esc_ = escalaBonita(topo);
    var yMax = esc_.max;
    var yPara = function (v) { return PT + (H - PT - PB) * (1 - v / yMax); };

    var tempos = pontos.concat(ref).map(function (p) { return tMs(p.data); });
    var t0 = Math.min.apply(null, tempos), t1 = Math.max.apply(null, tempos);
    var xPara = function (iso) {
      if (t1 === t0) return PL + (W - PL - PR) / 2;
      return PL + (W - PL - PR) * (tMs(iso) - t0) / (t1 - t0);
    };

    var s = svgAbrir(opts.ariaLabel || 'Gráfico', id).replace('<svg ', '<svg data-estilo="--c' + id + ':' + cor + '" ');
    s += gradeHorizontal(esc_, yPara);

    /* Rótulos do eixo X: até 5 datas redondas. */
    var vistos = {};
    var xs_lbl = pontos.concat(ref).map(function (p) { return p.data; }).sort();
    var passoLbl = Math.max(1, Math.ceil(xs_lbl.length / 5));
    xs_lbl.forEach(function (d, i) {
      if (vistos[d] || i % passoLbl) return; vistos[d] = 1;
      s += '<text class="axis-label" x="' + xPara(d).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="' +
        (t1 === t0 ? 'middle' : (i === 0 ? 'start' : 'middle')) + '">' + esc(fmtDate(d).slice(0, 5)) + '</text>';
    });

    s += linhaMeta(yPara, meta, opts.metaLabel || '');

    if (ref.length >= 2) {
      var rp = ref.map(function (p) { return [xPara(p.data), yPara(Number(p.valor))]; });
      s += '<path class="ref-line" d="' + rp.map(function (q, i) { return (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' ') + '"/>';
    }

    var pp = pontos.map(function (p) { return [xPara(p.data), yPara(Number(p.valor))]; });
    if (pp.length >= 2) {
      var d = caminhoSuave(pp);
      if (opts.area !== false) {
        s += '<path d="' + d + ' L' + pp[pp.length - 1][0].toFixed(1) + ' ' + yPara(0).toFixed(1) + ' L' + pp[0][0].toFixed(1) + ' ' + yPara(0).toFixed(1) + ' Z" fill="url(#ga' + id + ')" stroke="none"/>';
      }
      s += '<path class="series-line" d="' + d + '" stroke="' + cor + '"/>';
    }

    pontos.forEach(function (p, i) {
      var cx = pp[i][0], cy = pp[i][1];
      var rotulo = formato(p.valor);
      var ly = cy - 16; if (ly < PT + 4) ly = cy + 26;
      s += '<line class="drop-line" x1="' + cx.toFixed(1) + '" y1="' + cy.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y2="' + yPara(0).toFixed(1) + '" stroke="' + cor + '"/>';
      s += '<circle class="series-halo" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="11" fill="' + cor + '"/>';
      s += '<circle class="series-point" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) +
        '" r="5" fill="' + cor + '" stroke="' + COR_FUNDO + '" stroke-width="2" tabindex="0"' +
        ' data-tt-data="' + esc(fmtDate(p.data)) + '"' +
        ' data-tt-valor="' + esc(rotulo) + '"' +
        ' data-tt-fonte="' + esc(p.fonte || '') + '"/>';
      if (pontos.length <= 8) s += '<text class="point-label" x="' + cx.toFixed(1) + '" y="' + ly.toFixed(1) + '" text-anchor="middle">' + esc(rotulo) + '</text>';
    });

    if (ref.length) {
      s += '<g class="legend" transform="translate(' + PL + ' ' + (H - 28 + 0) + ')"></g>';
    }
    s += '</svg>';
    var leg = '';
    if (opts.legenda !== false && (ref.length || pontos.length)) {
      leg = '<div class="chart-legend">' +
        '<span><i data-estilo="background:' + cor + '"></i>' + esc(opts.serieLabel || 'Medido') + '</span>' +
        (ref.length ? '<span><i class="dash"></i>' + esc(opts.referenciaLabel || 'Ritmo necessário (referência, não é dado)') + '</span>' : '') +
        (meta != null ? '<span><i class="dash gray"></i>Meta</span>' : '') + '</div>';
    }
    return '<div class="chart-wrap">' + s + '<div class="chart-tooltip" hidden></div></div>' + leg;
  }

  /* Barras verticais com topo arredondado, gradiente e rótulo de valor. */
  function barrasVerticais(opts) {
    var id = ++uid;
    var itens = opts.itens || [];
    var formato = opts.formato || fmtInt;
    var meta = opts.meta != null ? Number(opts.meta) : null;
    var cor = opts.cor || '#A3E635';
    var maxV = 0;
    itens.forEach(function (it) { if (it.valor != null && Number(it.valor) > maxV) maxV = Number(it.valor); });
    var topo = meta != null ? Math.max(meta, maxV) : maxV * 1.15;
    var esc_ = escalaBonita(topo);
    var yMax = esc_.max;
    var yPara = function (v) { return PT + (H - PT - PB) * (1 - v / yMax); };
    var n = Math.max(itens.length, 1);
    var slot = (W - PL - PR) / n;
    var barW = Math.min(64, slot * 0.46);

    var s = svgAbrir(opts.ariaLabel || 'Gráfico de barras', id).replace('<svg ', '<svg data-estilo="--c' + id + ':' + cor + '" ');
    s += gradeHorizontal(esc_, yPara);
    s += linhaMeta(yPara, meta, opts.metaLabel || '');

    itens.forEach(function (it, i) {
      var cx = PL + slot * i + slot / 2;
      if (it.valor != null) {
        var y = yPara(Number(it.valor));
        var h = Math.max(yPara(0) - y, 2);
        var x = cx - barW / 2, r = Math.min(8, barW / 2, h);
        var path = 'M' + x.toFixed(1) + ' ' + (y + h).toFixed(1) + ' V' + (y + r).toFixed(1) + ' Q' + x.toFixed(1) + ' ' + y.toFixed(1) + ' ' + (x + r).toFixed(1) + ' ' + y.toFixed(1) +
          ' H' + (x + barW - r).toFixed(1) + ' Q' + (x + barW).toFixed(1) + ' ' + y.toFixed(1) + ' ' + (x + barW).toFixed(1) + ' ' + (y + r).toFixed(1) + ' V' + (y + h).toFixed(1) + ' Z';
        s += '<path class="bar" d="' + path + '" fill="url(#gb' + id + ')" tabindex="0"' +
          ' data-tt-data="' + esc(it.rotulo) + '"' +
          ' data-tt-valor="' + esc(formato(it.valor)) + '"' +
          ' data-tt-fonte="' + esc(it.fonte || '') + '"/>';
        s += '<text class="point-label" x="' + cx.toFixed(1) + '" y="' + (y - 9).toFixed(1) + '" text-anchor="middle">' + esc(formato(it.valor)) + '</text>';
      } else {
        s += '<rect class="bar-ghost" x="' + (cx - barW / 2).toFixed(1) + '" y="' + (yPara(0) - 3).toFixed(1) + '" width="' + barW.toFixed(1) + '" height="3" rx="1.5"/>';
        s += '<text class="axis-label muted" x="' + cx.toFixed(1) + '" y="' + (yPara(0) - 12).toFixed(1) + '" text-anchor="middle">' + esc(it.nota || 'sem dados') + '</text>';
      }
      s += '<text class="axis-label" x="' + cx.toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle">' + esc(it.rotuloCurto || it.rotulo) + '</text>';
    });

    s += '</svg>';
    return '<div class="chart-wrap">' + s + '<div class="chart-tooltip" hidden></div></div>';
  }

  /* Barras horizontais de progresso (% da meta) com trilha, valor e rótulo. */
  function barrasHorizontaisPct(opts) {
    var itens = opts.itens || [];
    var html = '<div class="hbars" role="img" aria-label="' + esc(opts.ariaLabel || 'Metas x resultado') + '">';
    itens.forEach(function (it) {
      var pct = Math.max(0, Math.min(100, Number(it.pct) || 0));
      html += '<div class="hbar" tabindex="0" data-tt-data="' + esc(it.rotulo) + '" data-tt-valor="' + esc(it.texto || '') + '" data-tt-fonte="' + esc(it.fonte || '') + '">' +
        '<div class="hbar-top"><span class="hbar-label">' + esc(it.rotulo) + '</span><span class="hbar-pct num">' + esc(fmtPctFino(pct)) + '</span></div>' +
        '<div class="hbar-track"><div class="hbar-fill" data-estilo="width:' + (pct > 0 ? Math.max(pct, 1.5) : 0) + '%"></div></div>' +
        (it.texto ? '<div class="hbar-sub">' + esc(it.texto) + '</div>' : '') + '</div>';
    });
    html += '</div>';
    return '<div class="chart-wrap">' + html + '<div class="chart-tooltip" hidden></div></div>';
  }

  /* Sparkline minimalista para cartões de KPI (só pontos medidos). */
  function sparkline(valores, cor) {
    cor = cor || '#A3E635';
    if (!valores || valores.length < 2) return '';
    var w = 120, h = 36, min = Math.min.apply(null, valores), max = Math.max.apply(null, valores);
    var pts = valores.map(function (v, i) { return [w * i / (valores.length - 1), h - 4 - (h - 8) * (max === min ? 0.5 : (v - min) / (max - min))]; });
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><path d="' + caminhoSuave(pts) + '" fill="none" stroke="' + cor + '" stroke-width="2" stroke-linecap="round"/></svg>';
  }

  /* ------------------------------------------------------------------ tooltip */
  var tooltipBound = false;

  function esconderTooltips(raiz) {
    var tips = (raiz || DOC).querySelectorAll('.chart-tooltip');
    for (var i = 0; i < tips.length; i++) tips[i].hidden = true;
  }

  function mostrarTooltip(alvo) {
    var wrap = alvo.closest ? alvo.closest('.chart-wrap') : null;
    if (!wrap) return;
    var tip = wrap.querySelector('.chart-tooltip');
    if (!tip) return;
    esconderTooltips(wrap.parentNode);
    tip.innerHTML =
      '<div class="tt-date">' + esc(alvo.getAttribute('data-tt-data') || '') + '</div>' +
      '<div class="tt-value">' + esc(alvo.getAttribute('data-tt-valor') || '') + '</div>' +
      (alvo.getAttribute('data-tt-fonte')
        ? '<div class="tt-source">Fonte: ' + esc(alvo.getAttribute('data-tt-fonte')) + '</div>'
        : '');
    tip.hidden = false;
    var wr = wrap.getBoundingClientRect();
    var ar = alvo.getBoundingClientRect();
    var tw = tip.offsetWidth;
    var th = tip.offsetHeight;
    var left = ar.left - wr.left + ar.width / 2 - tw / 2;
    left = Math.max(4, Math.min(left, wr.width - tw - 4));
    var top = ar.top - wr.top - th - 8;
    if (top < 4) top = ar.bottom - wr.top + 8;
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }

  /*
   * Liga o tooltip (hover, foco e toque) a todos os pontos/barras com
   * data-tt-valor dentro de `raiz`. Chamado após cada render dos gráficos.
   */
  function bindTooltips(raiz) {
    if (!DOC || !raiz) return;
    if (raiz.dataset && raiz.dataset.tooltipsBound === '1') return;
    if (raiz.dataset) raiz.dataset.tooltipsBound = '1';

    raiz.addEventListener('mouseover', function (e) {
      var alvo = e.target && e.target.closest ? e.target.closest('[data-tt-valor]') : null;
      if (alvo) mostrarTooltip(alvo);
    });
    raiz.addEventListener('mouseout', function (e) {
      var alvo = e.target && e.target.closest ? e.target.closest('[data-tt-valor]') : null;
      if (alvo && !(e.relatedTarget && alvo.contains(e.relatedTarget))) esconderTooltips(raiz);
    });
    raiz.addEventListener('focusin', function (e) {
      var alvo = e.target && e.target.closest ? e.target.closest('[data-tt-valor]') : null;
      if (alvo) mostrarTooltip(alvo);
    });
    raiz.addEventListener('focusout', function () { esconderTooltips(raiz); });
    raiz.addEventListener('click', function (e) {
      var alvo = e.target && e.target.closest ? e.target.closest('[data-tt-valor]') : null;
      if (alvo) mostrarTooltip(alvo);
      else esconderTooltips(raiz);
    });
    raiz.addEventListener('mouseleave', function () { esconderTooltips(raiz); });
  }

  ROOT.AbacaxiCharts = {
    serieTemporal: serieTemporal,
    barrasVerticais: barrasVerticais,
    barrasHorizontaisPct: barrasHorizontaisPct,
    sparkline: sparkline,
    bindTooltips: bindTooltips,
    fmtCurto: fmtCurto,
    fmtPctFino: fmtPctFino,
    /* Nota padrão dos gráficos com 1 snapshot — usar em todo gráfico de série. */
    NOTA_SERIE_UNICA: 'Só há 1 medição; o histórico cresce a cada snapshot diário. A linha tracejada é a meta (referência, não dado).'
  };
})();

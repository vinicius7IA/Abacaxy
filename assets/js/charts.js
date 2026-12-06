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

  var COR_TEXTO = '#FFFFFF';
  var COR_EIXO = '#8A96A5';
  var COR_FUNDO = '#0B0F14';
  var W = 640;
  var H = 240;
  var PL = 58;   /* esquerda (rótulos do eixo Y) */
  var PR = 20;
  var PT = 18;
  var PB = 32;   /* baixo (rótulos do eixo X) */

  function yTicks(yMax) {
    var out = [];
    for (var i = 0; i <= 4; i++) out.push(yMax * i / 4);
    return out;
  }

  function svgAbrir(ariaLabel) {
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' +
      esc(ariaLabel) + '" preserveAspectRatio="xMidYMid meet">';
  }

  function gradeHorizontal(yMax, yPara) {
    var s = '';
    yTicks(yMax).forEach(function (v) {
      var y = yPara(v);
      s += '<line class="grid-line" x1="' + PL + '" y1="' + y.toFixed(1) + '" x2="' + (W - PR) +
        '" y2="' + y.toFixed(1) + '"/>' +
        '<text class="axis-label" x="' + (PL - 8) + '" y="' + (y + 4).toFixed(1) +
        '" text-anchor="end">' + esc(fmtCurto(v)) + '</text>';
    });
    return s;
  }

  function linhaMeta(yPara, meta, metaLabel) {
    if (meta == null) return '';
    var y = yPara(meta);
    return '<line class="goal-line" x1="' + PL + '" y1="' + y.toFixed(1) + '" x2="' + (W - PR) +
      '" y2="' + y.toFixed(1) + '"/>' +
      '<text class="goal-label" x="' + (W - PR) + '" y="' + (y - 6).toFixed(1) +
      '" text-anchor="end">' + esc(metaLabel) + '</text>';
  }

  function posicoesX(n) {
    var xs = [];
    if (n === 1) {
      xs.push(PL + (W - PL - PR) / 2);
    } else {
      for (var i = 0; i < n; i++) xs.push(PL + (W - PL - PR) * i / (n - 1));
    }
    return xs;
  }

  /*
   * Série temporal (linha ou área). opts:
   *   pontos: [{ data:'2026-12-06', valor:7, fonte:'...' }]
   *   meta: number|null · metaLabel: 'Meta: 1.000'
   *   cor: '#A3E635' · area: true|false
   *   formato: fn(valor)->string (rótulo do ponto) · ariaLabel
   * Com 1 ponto, desenha só o ponto + rótulo (sem linha inventada).
   */
  function serieTemporal(opts) {
    var pontos = opts.pontos || [];
    var formato = opts.formato || fmtInt;
    var meta = opts.meta != null ? Number(opts.meta) : null;
    var cor = opts.cor || '#A3E635';
    var maxV = 0;
    pontos.forEach(function (p) { if (Number(p.valor) > maxV) maxV = Number(p.valor); });
    var yMax = meta != null ? Math.max(meta, maxV * 1.2) : (maxV > 0 ? maxV * 1.2 : 1);
    if (yMax <= 0) yMax = 1;

    var yPara = function (v) { return PT + (H - PT - PB) * (1 - v / yMax); };
    var xs = posicoesX(pontos.length);

    var s = svgAbrir(opts.ariaLabel || 'Gráfico');
    s += gradeHorizontal(yMax, yPara);
    s += linhaMeta(yPara, meta, opts.metaLabel || '');

    if (opts.area && pontos.length >= 2) {
      var poly = '';
      pontos.forEach(function (p, i) {
        poly += xs[i].toFixed(1) + ',' + yPara(Number(p.valor)).toFixed(1) + ' ';
      });
      poly += xs[pontos.length - 1].toFixed(1) + ',' + yPara(0).toFixed(1) + ' ' +
        xs[0].toFixed(1) + ',' + yPara(0).toFixed(1);
      s += '<polygon points="' + poly + '" fill="' + cor + '" fill-opacity="0.12" stroke="none"/>';
    }

    if (pontos.length >= 2) {
      var d = '';
      pontos.forEach(function (p, i) {
        d += (i === 0 ? 'M' : 'L') + xs[i].toFixed(1) + ' ' + yPara(Number(p.valor)).toFixed(1) + ' ';
      });
      s += '<path class="series-line" d="' + d + '" stroke="' + cor + '"/>';
    }

    pontos.forEach(function (p, i) {
      var cx = xs[i];
      var cy = yPara(Number(p.valor));
      var rotulo = formato(p.valor);
      var ly = cy - 10;
      if (ly < PT + 2) ly = cy + 20;
      s += '<text class="axis-label" x="' + cx.toFixed(1) + '" y="' + ly.toFixed(1) +
        '" text-anchor="middle" fill="' + COR_TEXTO + '" font-weight="700">' + esc(rotulo) + '</text>';
      s += '<circle class="series-point" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) +
        '" r="5" fill="' + cor + '" stroke="' + COR_FUNDO + '" stroke-width="1.5" tabindex="0"' +
        ' data-tt-data="' + esc(fmtDate(p.data)) + '"' +
        ' data-tt-valor="' + esc(rotulo) + '"' +
        ' data-tt-fonte="' + esc(p.fonte || '') + '"/>';
      s += '<text class="axis-label" x="' + cx.toFixed(1) + '" y="' + (H - 10) +
        '" text-anchor="middle">' + esc(fmtDate(p.data)) + '</text>';
    });

    s += '</svg>';
    return '<div class="chart-wrap">' + s + '<div class="chart-tooltip" hidden></div></div>';
  }

  /*
   * Barras verticais (comparação entre categorias). opts:
   *   itens: [{ rotulo, rotuloCurto, valor:number|null, fonte, nota }]
   *   meta, metaLabel, cor, formato, ariaLabel
   *   valor null = sem dados (sem barra; texto "sem dados").
   */
  function barrasVerticais(opts) {
    var itens = opts.itens || [];
    var formato = opts.formato || fmtInt;
    var meta = opts.meta != null ? Number(opts.meta) : null;
    var cor = opts.cor || '#A3E635';
    var maxV = 0;
    itens.forEach(function (it) { if (it.valor != null && Number(it.valor) > maxV) maxV = Number(it.valor); });
    var yMax = meta != null ? Math.max(meta, maxV * 1.2) : (maxV > 0 ? maxV * 1.2 : 1);
    if (yMax <= 0) yMax = 1;

    var yPara = function (v) { return PT + (H - PT - PB) * (1 - v / yMax); };
    var n = Math.max(itens.length, 1);
    var slot = (W - PL - PR) / n;
    var barW = Math.min(56, slot * 0.55);

    var s = svgAbrir(opts.ariaLabel || 'Gráfico de barras');
    s += gradeHorizontal(yMax, yPara);
    s += linhaMeta(yPara, meta, opts.metaLabel || '');

    itens.forEach(function (it, i) {
      var cx = PL + slot * i + slot / 2;
      if (it.valor != null) {
        var y = yPara(Number(it.valor));
        var h = Math.max(yPara(0) - y, 1);
        s += '<rect class="bar" x="' + (cx - barW / 2).toFixed(1) + '" y="' + y.toFixed(1) +
          '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) +
          '" fill="' + cor + '" rx="3" tabindex="0"' +
          ' data-tt-data="' + esc(it.rotulo) + '"' +
          ' data-tt-valor="' + esc(formato(it.valor)) + '"' +
          ' data-tt-fonte="' + esc(it.fonte || '') + '"/>';
        s += '<text class="axis-label" x="' + cx.toFixed(1) + '" y="' + (y - 8).toFixed(1) +
          '" text-anchor="middle" fill="' + COR_TEXTO + '" font-weight="700">' + esc(formato(it.valor)) + '</text>';
      } else {
        s += '<text class="axis-label" x="' + cx.toFixed(1) + '" y="' + (yPara(0) - 8).toFixed(1) +
          '" text-anchor="middle">' + esc(it.nota || 'sem dados') + '</text>';
      }
      s += '<text class="axis-label" x="' + cx.toFixed(1) + '" y="' + (H - 10) +
        '" text-anchor="middle">' + esc(it.rotuloCurto || it.rotulo) + '</text>';
    });

    s += '</svg>';
    return '<div class="chart-wrap">' + s + '<div class="chart-tooltip" hidden></div></div>';
  }

  /*
   * Barras horizontais de % da meta (Metas x resultado). opts:
   *   itens: [{ rotulo, pct (0..100), texto, fonte }]
   *   ariaLabel
   */
  function barrasHorizontaisPct(opts) {
    var itens = opts.itens || [];
    var rotW = 170;              /* coluna do rótulo */
    var trkX = PL + rotW;        /* início da trilha — PL vira margem esquerda */
    var trkW = W - trkX - 90;    /* trilha; 90px reservados p/ o valor à direita */
    var rowH = 46;
    var h = Math.max(120, PT + itens.length * rowH + 14);
    var W2 = W;

    var s = '<svg class="chart" viewBox="0 0 ' + W2 + ' ' + h +
      '" style="height:' + h + 'px" role="img" aria-label="' +
      esc(opts.ariaLabel || 'Metas x resultado') + '" preserveAspectRatio="xMidYMid meet">';

    itens.forEach(function (it, i) {
      var y = PT + i * rowH;
      var cy = y + 20;
      var pct = Math.max(0, Math.min(100, Number(it.pct) || 0));
      var fillW = pct > 0 ? Math.max(3, trkW * pct / 100) : 0;
      var cor = pct >= 100 ? '#A3E635' : (pct > 0 ? '#A3E635' : '#8A96A5');
      s += '<text class="axis-label" x="' + (trkX - 10) + '" y="' + (cy + 4) +
        '" text-anchor="end" fill="' + COR_TEXTO + '">' + esc(it.rotulo) + '</text>';
      s += '<rect x="' + trkX + '" y="' + (cy - 9) + '" width="' + trkW + '" height="18" rx="3" fill="#1C232D"/>';
      if (fillW > 0) {
        s += '<rect x="' + trkX + '" y="' + (cy - 9) + '" width="' + fillW.toFixed(1) +
          '" height="18" rx="3" fill="' + cor + '" tabindex="0"' +
          ' data-tt-data="' + esc(it.rotulo) + '"' +
          ' data-tt-valor="' + esc(it.texto || '') + '"' +
          ' data-tt-fonte="' + esc(it.fonte || '') + '"/>';
      }
      s += '<text class="axis-label" x="' + (trkX + trkW + 10) + '" y="' + (cy + 4) +
        '" fill="' + COR_TEXTO + '" font-weight="700">' + esc(fmtPctFino(pct)) + '</text>';
    });

    s += '</svg>';
    return '<div class="chart-wrap">' + s + '<div class="chart-tooltip" hidden></div></div>';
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
    bindTooltips: bindTooltips,
    fmtCurto: fmtCurto,
    fmtPctFino: fmtPctFino,
    /* Nota padrão dos gráficos com 1 snapshot — usar em todo gráfico de série. */
    NOTA_SERIE_UNICA: 'Só há 1 medição; o histórico cresce a cada snapshot diário. A linha tracejada é a meta (referência, não dado).'
  };
})();

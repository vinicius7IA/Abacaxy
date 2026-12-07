/* escritorio.js — #/escritorio · Escritório dos agentes em pixel art isométrica.
   Cada agente é um personagem único (pele, cabelo e roupa fixos pelo id) com mesa própria.
   O que cada um FAZ vem do status REAL (agentes.json / execuções registradas pelo MCP):
     em execução → sentado digitando · bloqueado/falhou → na mesa com alerta vermelho
     aguardando → andando pelo corredor · sem registro → parado na copa, apagado.
   Sala do diretor = você: mostra quantos vídeos esperam revisão humana (etapa 8).
   Só o movimento é animação. "Simular" liga todos trabalhando, com aviso explícito. */
(function () {
  'use strict';
  var A = window.Abacaxi;
  if (!A) return;
  var esc = A.utils.escapeHtml;
  var simular = false;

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
  var POSTOS = [[6.4, 0.7], [10.0, 0.7], [13.6, 0.7], [6.4, 7.0], [10.0, 7.0], [13.6, 7.0], [10.0, 10.3], [13.6, 10.3]];
  var CORREDOR = [[5.0, 12.2], [5.0, 5.0], [9.2, 5.0], [16.2, 5.0], [9.2, 5.0], [5.0, 5.0], [5.0, 2.4], [2.6, 2.4], [5.0, 2.4], [5.0, 12.2]];
  var COPA = [[1.3, 4.3], [3.6, 5.9], [3.5, 3.3], [1.6, 6.6]];
  var MESA_DIRETOR = [1.0, 9.0];

  function estado(ag) {
    var ex = (ag.execucoes || []).slice().sort(function (a, b) { return (a.inicio || '') < (b.inicio || '') ? 1 : -1; })[0];
    if (simular) return { k: 'trabalhando', t: 'Trabalhando', ex: ex };
    if (ex && ex.resultado === 'em_execucao') return { k: 'trabalhando', t: 'Trabalhando', ex: ex };
    if (ex && (ex.resultado === 'bloqueado' || ex.resultado === 'falhou')) return { k: 'pendencia', t: ex.resultado === 'falhou' ? 'Falhou' : 'Bloqueado', ex: ex };
    if (ag.status === 'sem dados' || !ex) return { k: 'sem', t: 'Sem registro', ex: ex };
    return { k: 'espera', t: 'Aguardando', ex: ex };
  }

  function cena(agentes, emRevisao) {
    var copa = 0;
    return agentes.map(function (ag, i) {
      var st = estado(ag), p = { ag: ag, st: st, v: visual(ag.id), posto: POSTOS[i % POSTOS.length], i: i };
      if (st.k === 'espera') p.fase = (i * 0.37) % 1;
      if (st.k === 'sem') p.copa = COPA[copa++ % COPA.length];
      return p;
    }).concat([{ diretor: true, v: { pele: '#c98e62', cabelo: '#1c1917', roupa: '#2e3440', calca: '#23272f', estilo: 'curto', gravata: true }, emRevisao: emRevisao }]);
  }

  var SEGS = (function () {
    var s = [], tot = 0;
    for (var i = 0; i < CORREDOR.length - 1; i++) { var a = CORREDOR[i], b = CORREDOR[i + 1], l = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]); s.push([a, b, l]); tot += l; }
    s.total = tot; return s;
  })();
  function posCorredor(fase) {
    var d = fase * SEGS.total;
    for (var j = 0; j < SEGS.length; j++) { var s = SEGS[j]; if (d <= s[2]) { var f = s[2] ? d / s[2] : 0; return [s[0][0] + (s[1][0] - s[0][0]) * f, s[0][1] + (s[1][1] - s[0][1]) * f]; } d -= s[2]; }
    return CORREDOR[0];
  }

  function desenharFundo(c) {
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.fillStyle = '#121822'; c.fillRect(0, 0, W, H);
    for (var x = 0; x < GX; x++) for (var y = 0; y < GY; y++) chao(c, x, y, 1, 1, (x + y) % 2 ? '#cbc3b0' : '#c2baa6');
    chao(c, 4.4, 0, 1.2, GY, '#5d7088'); chao(c, 4.55, 0, 0.9, GY, '#687c95');
    chao(c, 5.6, 4.4, GX - 5.6, 1.2, '#5d7088'); chao(c, 5.6, 4.55, GX - 5.6, 0.9, '#687c95');
    chao(c, 0.3, 7.6, 3.8, 5.1, '#4a4e86'); chao(c, 0.5, 7.8, 3.4, 4.7, '#555a96');
    caixa(c, -0.35, -0.35, GX + 0.35, 0.35, 0, 46, ['#e3ebe8', '#a9bcb8', '#93a7a3']);
    caixa(c, -0.35, 0, 0.35, GY, 0, 46, ['#e3ebe8', '#a9bcb8', '#97aba7']);
    faceY(c, 0, GX, 0, 0, 3, '#7f918d'); faceX(c, 0, 0, GY, 0, 3, '#7f918d');
    for (var j = 0; j < 5; j++) { var wx = 6.6 + j * 2.1; faceY(c, wx, wx + 1.5, 0, 20, 38, '#2d3d58'); faceY(c, wx + 0.1, wx + 0.5, 0, 22, 36, '#40567a'); }
    faceX(c, 0, 1.0, 3.4, 18, 36, '#e9efe9'); faceX(c, 0, 1.1, 3.3, 19, 35, '#f7faf7');
    for (var k = 0; k < 3; k++) faceX(c, 0, 1.3 + k * 0.7, 1.75 + k * 0.7, 27 - k * 2, 31 - k * 2, ['#4ade80', '#f59e0b', '#60a5fa'][k]);
    faceX(c, 0, 8.0, 11.6, 30, 38, '#273449');
  }

  function desenharPosto(c, p, t) {
    var x = p.posto[0], y = p.posto[1], st = p.st, sentado = st.k === 'trabalhando' || st.k === 'pendencia';
    caixa(c, x, y, 3, 0.14, 0, 26, DIVISORIA);
    caixa(c, x, y + 0.14, 0.14, 2.0, 0, 26, DIVISORIA);
    caixa(c, x + 2.4, y + 0.3, 0.5, 0.5, 0, 16, ARMARIO);
    caixa(c, x + 0.3, y + 0.3, 2.0, 0.95, 0, 10, MESA);
    caixa(c, x + 0.35, y + 0.95, 0.5, 0.25, 0, 9, ['#c07a3c', '#9b5a27', '#7f4a20']);
    monitor(c, x + 0.5, y + 0.38, sentado, t, p.ag.id + 'a');
    monitor(c, x + 1.35, y + 0.38, sentado, t, p.ag.id + 'b');
    chao(c, x + 0.9, y + 0.75, 0.6, 0.18, '#3b4049', 10);
    if (st.k === 'pendencia') { var q = P(x + 2.1, y + 0.7, 10); px(c, q[0] - 2, q[1] - 6, 5, 6, (t >> 2) & 1 ? '#ef4444' : '#b91c1c'); px(c, q[0], q[1] - 5, 1, 3, '#fff'); px(c, q[0], q[1] - 1, 1, 1, '#fff'); }
    var cx = x + 1.3, cy = y + 1.75;
    cadeiraAssento(c, cx, cy);
    if (sentado) sprite(c, P(cx, cy, 9), function (o) { sentadoCostas(c, o, p.v, t + p.i * 5, st.k === 'trabalhando'); });
    cadeiraEncosto(c, cx, cy);
    if (sentado) { var hc = P(cx, cy, 9); p.cabeca = [hc[0], hc[1] - 30]; }
  }

  function desenharDiretor(c, p) {
    var x = MESA_DIRETOR[0], y = MESA_DIRETOR[1];
    caixa(c, x + 1.0, y - 0.9, 0.7, 0.7, 6, 14, ['#2a2f3a', '#20242d', '#1a1e26']);
    caixa(c, x + 1.0, y - 0.9, 0.7, 0.7, 0, 6, ['#333', '#2a2a2a', '#222']);
    sprite(c, P(x + 1.35, y - 0.4, 11), function (o) { sentadoFrente(c, o, p.v); });
    caixa(c, x, y, 2.8, 1.1, 0, 11, ['#a8643a', '#7f4a29', '#6b3e22']);
    caixa(c, x + 0.25, y + 0.25, 0.6, 0.45, 11, 1, ['#e8ecf0', '#c9ced4', '#b7bcc2']);
    for (var i = 0; i < Math.min(p.emRevisao || 0, 6); i++) caixa(c, x + 1.75, y + 0.32, 0.42, 0.3, 11 + i * 1.5, 1, ['#fde68a', '#e5c76b', '#d4b65a']);
    caixa(c, x + 0.5, y + 1.9, 0.6, 0.6, 0, 5, MADEIRA); caixa(c, x + 0.5, y + 2.4, 0.6, 0.12, 5, 8, MADEIRA);
    caixa(c, x + 1.7, y + 1.9, 0.6, 0.6, 0, 5, MADEIRA); caixa(c, x + 1.7, y + 2.4, 0.6, 0.12, 5, 8, MADEIRA);
    var hd = P(x + 1.35, y - 0.4, 11); p.cabeca = [hd[0], hd[1] - 28];
  }

  function desenharDecor(c) {
    caixa(c, 0.2, 0.3, 0.7, 0.6, 0, 22, ARMARIO); caixa(c, 0.95, 0.3, 0.7, 0.6, 0, 22, ARMARIO);
    caixa(c, 0.25, 5.6, 0.6, 0.6, 0, 18, ['#d1d5db', '#9ca3af', '#8b929b']);
    var cf = P(0.55, 5.9, 18); px(c, cf[0] - 2, cf[1] - 4, 4, 3, '#7c2d12');
    caixa(c, 0.2, 6.3, 0.6, 0.6, 0, 12, ['#7dd3fc', '#38bdf8', '#0ea5e9']);
    planta(c, 3.6, 0.3); planta(c, 16.3, 0.3); planta(c, 0.3, 12.3);
    caixa(c, 6.6, 10.6, 0.7, 0.7, 0, 30, ['#3a3f47', '#2b2f36', '#24282e']); caixa(c, 7.5, 10.6, 0.7, 0.7, 0, 30, ['#3a3f47', '#2b2f36', '#24282e']);
    for (var i = 0; i < 6; i++) { faceY(c, 6.7, 7.2, 11.3, 6 + i * 4, 7 + i * 4, i % 2 ? '#22c55e' : '#334155'); faceY(c, 7.6, 8.1, 11.3, 6 + i * 4, 7 + i * 4, i % 3 ? '#334155' : '#22c55e'); }
    caixa(c, 0, 7.4, 4.3, 0.08, 0, 22, VIDRO);
    caixa(c, 4.22, 7.48, 0.08, 1.4, 0, 22, VIDRO);
    caixa(c, 4.22, 10.6, 0.08, 2.4, 0, 22, VIDRO);
  }

  /* ---------------------------------------------------------------- render */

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
    var reais = (cg.agentes || []).filter(function (id) { return agentesPorId[id]; });
    if (reais.length) return { k: 'ocupado', t: 'Ocupado', ags: reais.map(function (id) { return agentesPorId[id]; }) };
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
    l.push('FERRAMENTAS: use o conector MCP do Abacaxy. Comece com abacaxy_org_chart (seu cargo, chefe e equipe) e abacaxy_overview (situação geral).');
    return l.join('\n');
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

  function render(params, mount) {
    if (aba === 'organograma') return renderOrganograma(params, mount);
    var agentes = ((A.data.agentes && A.data.agentes.agentes) || []).slice(0, POSTOS.length);
    var eps = (A.data.episodios && A.data.episodios.episodios) || [];
    var emRevisao = eps.filter(function (e) { return e.etapa === 8; }).length;
    var emProducao = eps.filter(function (e) { return e.etapa >= 1 && e.etapa <= 7; }).length;
    var pessoas = cena(agentes, emRevisao);
    var trab = pessoas.filter(function (p) { return p.st && p.st.k === 'trabalhando'; }).length;
    var pend = pessoas.filter(function (p) { return p.st && p.st.k === 'pendencia'; }).length;
    var atv = (A.atividades || []).slice(0, 4);
    var placa = P(0, 9.6, 41);

    mount.innerHTML =
      '<div class="page-bar"><div><h1 class="page-title">Escritório</h1><p class="page-sub">Cada agente na sua mesa, fazendo o que está registrado agora.</p></div>' +
      '<div class="bar-filters"><label class="switch"><input type="checkbox" id="of-sim"' + (simular ? ' checked' : '') + '> Simular todos trabalhando</label></div></div>' +
      abas() +
      (simular ? '<div class="local-note">Simulação ligada: as posições abaixo não refletem o status real.</div>' : '') +
      '<div class="px-wrap"><div class="px-scroll"><div class="px-office">' +
      '<canvas width="' + (W * 2) + '" height="' + (H * 2) + '" role="img" aria-label="Escritório isométrico com ' + agentes.length + ' agentes"></canvas>' +
      '<div class="px-labels"></div>' +
      '<div class="px-sign" style="left:' + (placa[0] / W * 100) + '%;top:' + (placa[1] / H * 100) + '%">SALA DO<br>DIRETOR</div>' +
      '</div></div>' +
      '<div class="px-win px-chat"><div class="px-win-bar"><span>Linha do tempo</span><span aria-hidden="true">▭ ✕</span></div><div class="px-chat-body">' +
      (atv.length ? atv.map(function (a) { return '<p><b>' + esc(a.ator || 'sistema') + ':</b> ' + esc(String(a.mensagem || '').slice(0, 90)) + '</p>'; }).join('') : '<p class="px-dim">Sem atividades registradas ainda.</p>') +
      '</div><a class="px-chat-input" href="#/chat"><span>Falar com o Caxy…</span><span aria-hidden="true">➤</span></a></div>' +
      '<div class="px-win px-board"><div class="px-board-t">PAINEL DE CONTROLE</div>' +
      '<p><span>AGENTES ATIVOS:</span><b>' + trab + '/' + agentes.length + '</b></p>' +
      '<p><span>EM PRODUÇÃO:</span><b>' + emProducao + '</b></p>' +
      '<p><span>P/ REVISAR:</span><b class="' + (emRevisao ? 'px-warn' : '') + '">' + emRevisao + '</b></p>' +
      '<p><span>ESTADO:</span><b class="' + (pend ? 'px-bad' : 'px-ok') + '">' + (pend ? 'ATENÇÃO' : 'OPERANTE') + '</b></p></div>' +
      '</div>' +
      '<div class="px-legend"><span><i style="background:#4ade80"></i>Trabalhando: execução em andamento</span><span><i style="background:#f87171"></i>Bloqueado ou falhou</span><span><i style="background:#93c5fd"></i>Aguardando a próxima rotina</span><span><i style="background:#9ca3af"></i>Sem registro de execução</span></div>' +
      '<dialog class="dlg" id="of-dlg"></dialog>';

    var cv = mount.querySelector('canvas'), c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    var labels = mount.querySelector('.px-labels');
    labels.innerHTML = pessoas.map(function (p, i) {
      if (p.diretor) return '<button type="button" class="px-tag" data-i="' + i + '"><span class="px-name">VOCÊ</span><span class="px-st ' + (p.emRevisao ? 'px-st-bad' : 'px-st-ok') + '">' + (p.emRevisao ? p.emRevisao + ' P/ REVISAR' : 'EM DIA') + '</span></button>';
      var cls = { trabalhando: 'px-st-ok', pendencia: 'px-st-bad', espera: 'px-st-wait', sem: 'px-st-off' }[p.st.k];
      return '<button type="button" class="px-tag" data-i="' + i + '"><span class="px-name">' + esc(p.ag.nome.toUpperCase()) + '</span><span class="px-st ' + cls + '">' + esc(p.st.t.toUpperCase()) + '</span></button>';
    }).join('');
    var tags = labels.querySelectorAll('.px-tag');
    var reduz = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function quadro(t) {
      desenharFundo(c);
      var objs = [{ k: 0.5, f: function () { desenharDecor(c); } }];
      pessoas.forEach(function (p) {
        if (p.diretor) { objs.push({ k: MESA_DIRETOR[0] + MESA_DIRETOR[1], f: function () { desenharDiretor(c, p); } }); return; }
        objs.push({ k: p.posto[0] + p.posto[1] + 2.5, f: function () { desenharPosto(c, p, t); } });
        if (p.st.k === 'espera') {
          var pos = posCorredor(reduz ? p.fase : (p.fase + t / 2400) % 1);
          objs.push({ k: pos[0] + pos[1], f: function () { var a = P(pos[0], pos[1], 0); sprite(c, a, function (o) { emPe(c, o, p.v, reduz ? 0 : 1 + ((t >> 2) & 1)); }); p.cabeca = [a[0], a[1] - 36]; } });
        }
        if (p.st.k === 'sem') objs.push({ k: p.copa[0] + p.copa[1], f: function () { var a = P(p.copa[0], p.copa[1], 0); sprite(c, a, function (o) { emPe(c, o, p.v, 0, true); }); p.cabeca = [a[0], a[1] - 36]; } });
      });
      objs.sort(function (a, b) { return a.k - b.k; }).forEach(function (o) { o.f(); });
      /* posiciona as etiquetas e empurra para cima as que colidirem */
      var cw = cv.clientWidth, ch = cv.clientHeight, k = cw / W, caixas = [];
      pessoas.map(function (p, i) { return { p: p, el: tags[i] }; }).filter(function (o) { return o.p.cabeca && o.el; })
        .sort(function (a, b) { return b.p.cabeca[1] - a.p.cabeca[1]; })
        .forEach(function (o) {
          var w = o.el.offsetWidth, h = o.el.offsetHeight, x = o.p.cabeca[0] * k, y = o.p.cabeca[1] * k, mexeu = true, n = 0;
          while (mexeu && n++ < 12) {
            mexeu = false;
            for (var j = 0; j < caixas.length; j++) { var q = caixas[j];
              if (Math.abs(q.x - x) < (q.w + w) / 2 + 4 && y > q.y - q.h - 2 && y - h < q.y + 2) { y = q.y - q.h - 3; mexeu = true; } }
          }
          caixas.push({ x: x, y: y, w: w, h: h });
          o.el.style.left = x + 'px'; o.el.style.top = Math.max(h, y) + 'px';
        });
      void ch;
    }

    var t = 0, ultimo = 0;
    function loop(ts) {
      if (!document.body.contains(cv)) return;
      if (ts - ultimo > 80) { ultimo = ts; t++; quadro(t); }
      requestAnimationFrame(loop);
    }
    quadro(0);
    var scr = mount.querySelector('.px-scroll'); if (scr && scr.scrollWidth > scr.clientWidth) scr.scrollLeft = (scr.scrollWidth - scr.clientWidth) * 0.45;
    if (!reduz) requestAnimationFrame(loop);

    var dlg = mount.querySelector('#of-dlg');
    labels.addEventListener('click', function (ev) {
      var b = ev.target.closest('.px-tag'); if (!b) return;
      var p = pessoas[+b.getAttribute('data-i')];
      if (p.diretor) {
        dlg.innerHTML = '<div class="dlg-head"><div><span class="kc-canal">Sala do diretor</span><h3>Você</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
          '<p>' + (p.emRevisao ? '<b>' + p.emRevisao + ' vídeo(s)</b> esperando sua revisão. Nada é publicado sem a sua aprovação.' : 'Nenhum vídeo esperando revisão agora.') + '</p>' +
          '<div class="dlg-acoes"><span></span><a class="btn btn-primary btn-sm" href="#/producao">Abrir a fila de produção</a></div>';
      } else {
        var ex = p.st.ex;
        dlg.innerHTML = '<div class="dlg-head"><div><span class="kc-canal">' + esc(p.st.t) + '</span><h3>' + esc(p.ag.nome) + '</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
          '<dl class="dl"><dt>Especialidade</dt><dd>' + esc(p.ag.especialidade || '—') + '</dd><dt>Objetivo</dt><dd>' + esc(p.ag.objetivo || '—') + '</dd>' +
          '<dt>Agenda</dt><dd>' + esc(p.ag.horario ? 'todo dia às ' + p.ag.horario : (p.ag.tipo || '—')) + '</dd>' +
          '<dt>Última execução</dt><dd>' + (ex ? esc(ex.tarefa || '') + ' · ' + esc(A.utils.fmtDateTime ? A.utils.fmtDateTime(ex.inicio) : ex.inicio) + '<br><span class="caption">' + esc(ex.resumo || ex.erro || '') + '</span>' : 'nenhuma registrada') + '</dd></dl>' +
          '<div class="dlg-acoes"><span></span><a class="btn btn-secondary btn-sm" href="#/agentes">Ver em Agentes</a></div>';
      }
      dlg.showModal();
      dlg.querySelector('[data-fechar]').onclick = function () { dlg.close(); };
    });
    mount.querySelector('#of-sim').onchange = function (e) { simular = e.target.checked; render(params, mount); };
    ligarAbas(params, mount);
  }

  A.registerPage({ id: 'escritorio', rota: '/escritorio', titulo: 'Escritório', data: ['agentes', 'rotinas', 'episodios', 'empresa'], render: render });
})();

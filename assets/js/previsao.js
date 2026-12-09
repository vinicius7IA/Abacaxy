/* previsao.js · Motor do previsor de monetização (YouTube: 1.000 inscritos + 4.000 h).
   Método: regressão linear por mínimos quadrados sobre as checagens diárias reais de inscritos
   (histórico do canal + snapshots diários). A reta dá o ritmo (inscritos/dia) e a data em que
   o canal cruza o alvo. A faixa vem de dois ritmos reais: o do último intervalo e o da reta.
   Sem 2 checagens, ou com ritmo zero/negativo, NÃO há previsão (nada é inventado).
   Horas de exibição: só entram na previsão quando houver 2 ou mais leituras do YouTube Studio. */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var DIA = 864e5;

  function ms(iso) { return new Date(String(iso).slice(0, 10) + 'T12:00:00').getTime(); }

  /* Série diária de inscritos do canal: histórico + snapshots que citam o canal + leitura atual. */
  function serie(canal, campo) {
    campo = campo || 'inscritos';
    var mapa = {};
    var por = function (d, v) { if (d && v != null && !isNaN(Number(v))) mapa[String(d).slice(0, 10)] = Number(v); };
    (canal.historico || []).forEach(function (h) { por(h.data, h[campo]); });
    var snaps = (A.data.metricas && A.data.metricas.snapshots) || [];
    snaps.forEach(function (s) {
      var f = String(s.fonte || '').toLowerCase();
      if (campo === 'inscritos' && s.youtube && (f.indexOf(String(canal.nome).toLowerCase()) !== -1 || f.indexOf(String(canal.id).toLowerCase() + '-') !== -1)) por(s.data, s.youtube.inscritos);
    });
    var m = canal.metricas || {};
    if (m.data) por(m.data, m[campo]);
    return Object.keys(mapa).sort().map(function (d) { return { d: d, v: mapa[d] }; });
  }

  /* Mínimos quadrados: v = a + b·t (t em dias desde o 1º ponto). */
  function regressao(pts) {
    var t0 = ms(pts[0].d), n = pts.length, sx = 0, sy = 0, sxx = 0, sxy = 0;
    pts.forEach(function (p) { var x = (ms(p.d) - t0) / DIA; sx += x; sy += p.v; sxx += x * x; sxy += x * p.v; });
    var den = n * sxx - sx * sx;
    if (!den) return null;
    var b = (n * sxy - sx * sy) / den, a = (sy - b * sx) / n;
    var ssr = 0, sst = 0, my = sy / n;
    pts.forEach(function (p) { var x = (ms(p.d) - t0) / DIA, e = p.v - (a + b * x); ssr += e * e; sst += (p.v - my) * (p.v - my); });
    return { a: a, b: b, t0: t0, r2: sst ? 1 - ssr / sst : 1 };
  }

  function calcular(canal, alvo) {
    alvo = alvo || 1000;
    var pts = serie(canal, 'inscritos');
    var r = { canal: canal, alvo: alvo, pontos: pts, n: pts.length, atual: pts.length ? pts[pts.length - 1].v : null, ok: false };
    if (canal.monetizado === true) { r.motivo = 'Canal já monetizado.'; r.monetizado = true; return r; }
    if (r.atual != null && r.atual >= alvo) { r.motivo = 'Já passou de ' + alvo + ' inscritos.'; r.atingiu = true; return r; }
    if (pts.length < 2) { r.motivo = pts.length ? 'Só há 1 checagem de inscritos. A previsão começa na 2ª.' : 'O YouTube não mostra os inscritos deste canal na página pública.'; return r; }
    var reg = regressao(pts);
    if (!reg || reg.b <= 0) { r.ritmo = reg ? reg.b : 0; r.motivo = 'Sem crescimento de inscritos entre as checagens. Com ritmo zero não há data.'; return r; }
    var ult = pts[pts.length - 1], pen = pts[pts.length - 2];
    var rUlt = (ult.v - pen.v) / Math.max(1, (ms(ult.d) - ms(pen.d)) / DIA);
    var falta = alvo - ult.v;
    var quando = function (ritmo) { return ritmo > 0 ? ms(ult.d) + falta / ritmo * DIA : null; };
    r.ok = true;
    r.ritmo = reg.b;
    r.ritmoUltimo = rUlt;
    r.r2 = reg.r2;
    r.falta = falta;
    r.data = quando(reg.b);
    var otim = Math.max(reg.b, rUlt), pess = Math.min(reg.b, rUlt);
    r.dataOtimista = quando(otim);
    r.dataPessimista = pess > 0 ? quando(pess) : null;
    r.confianca = pts.length >= 14 ? 'alta' : pts.length >= 7 ? 'média' : 'baixa';
    r.dias = (ms(ult.d) - ms(pts[0].d)) / DIA;
    return r;
  }

  /* Horas de exibição: precisa de 2+ leituras com data (meta.atual.horas é 1 leitura só). */
  function horas(canal) {
    var metas = (A.data.metas && A.data.metas.metas) || [];
    var m = metas.filter(function (x) { return x.canal_id === canal.id && x.alvo_horas; })[0];
    var leituras = serie(canal, 'horas_exibicao');
    var ultima = m && m.atual && m.atual.horas != null ? { v: m.atual.horas, d: m.atualizado_em } : null;
    if (leituras.length >= 2) {
      var reg = regressao(leituras), ult = leituras[leituras.length - 1];
      if (reg && reg.b > 0) return { ok: true, atual: ult.v, alvo: 4000, data: ms(ult.d) + (4000 - ult.v) / reg.b * DIA, ritmo: reg.b };
      return { ok: false, atual: ult.v, alvo: 4000, motivo: 'Horas sem crescimento entre as leituras.' };
    }
    return { ok: false, atual: ultima ? ultima.v : null, quando: ultima ? ultima.d : null, alvo: 4000,
      motivo: ultima ? 'Só 1 leitura de horas (YouTube Studio). Precisa de 2 para prever.' : 'Horas de exibição: não disponível (só no YouTube Studio).' };
  }

  /* Contador regressivo: "151d 04h 12m 33s". */
  function contador(alvoMs, agora) {
    var s = Math.max(0, Math.floor((alvoMs - (agora || Date.now())) / 1000));
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    var z = function (n) { return (n < 10 ? '0' : '') + n; };
    return { d: d, h: z(h), m: z(m), s: z(s) };
  }

  /* Liga todos os [data-contador="ms"] dentro de raiz; para sozinho quando a raiz sai da tela. */
  function ligarContadores(raiz) {
    var els = raiz.querySelectorAll('[data-contador]');
    if (!els.length) return;
    var tic = function () {
      if (!raiz.isConnected) { clearInterval(id); return; }
      els.forEach(function (el) {
        var c = contador(Number(el.getAttribute('data-contador')));
        el.innerHTML = '<span><b>' + c.d + '</b><i>dias</i></span><span><b>' + c.h + '</b><i>h</i></span><span><b>' + c.m + '</b><i>min</i></span><span><b>' + c.s + '</b><i>s</i></span>';
      });
    };
    var id = setInterval(tic, 1000); tic();
  }

  A.previsao = { serie: serie, regressao: regressao, calcular: calcular, horas: horas, contador: contador, ligarContadores: ligarContadores };
})();

/* receita.js · #/receita · Receita DOS CANAIS (monetização) + resumo geral.
   A receita do canal só "desbloqueia" quando o canal é monetizado; antes disso mostra o que falta.
   Requisitos vêm de metas.json (configuráveis). Sem dado → "não disponível". */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var U = A.utils, esc = U.escapeHtml;
  function snap() { var s = (A.data.metricas && A.data.metricas.snapshots) || []; return s[s.length - 1] || null; }


  /* ---- Previsor de monetização (motor em assets/js/previsao.js) */
  function fmtData(t) { var d = new Date(t); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
  function grafico(r) {
    var P = A.previsao, pts = r.pontos, reg = P.regressao(pts); if (!reg) return '';
    var W = 260, H = 70, L = 4, R = 4, T = 8, B = 14, DIA = 864e5;
    var t0 = reg.t0, ultD = (new Date(pts[pts.length - 1].d + 'T12:00:00').getTime() - t0) / DIA, fim = ultD + 14;
    var yMax = Math.max.apply(null, pts.map(function (p) { return p.v; }).concat([reg.a + reg.b * fim])) * 1.15 || 1;
    var x = function (d) { return L + (W - L - R) * d / fim; }, y = function (v) { return T + (H - T - B) * (1 - v / yMax); };
    var pontos = pts.map(function (p) { var d = (new Date(p.d + 'T12:00:00').getTime() - t0) / DIA; return '<circle cx="' + x(d).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="3.2"><title>' + p.d.split('-').reverse().join('/') + ': ' + p.v + ' inscritos</title></circle>'; }).join('');
    return '<svg class="pv-graf" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Checagens reais de inscritos e tendência">' +
      '<line class="pv-base" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(0) + '" y2="' + y(0) + '"/>' +
      '<line class="pv-reta" x1="' + x(0) + '" y1="' + y(reg.a) + '" x2="' + x(ultD) + '" y2="' + y(reg.a + reg.b * ultD) + '"/>' +
      '<line class="pv-proj" x1="' + x(ultD) + '" y1="' + y(reg.a + reg.b * ultD) + '" x2="' + x(fim) + '" y2="' + y(reg.a + reg.b * fim) + '"/>' +
      pontos + '<text x="' + (W - R) + '" y="' + (H - 2) + '" text-anchor="end">+14 dias</text></svg>';
  }
  function previsorHTML(canais) {
    var P = A.previsao; if (!P) return '';
    var cards = canais.map(function (c) {
      var r = P.calcular(c, 1000), h = P.horas(c);
      var logo = c.logo_url ? '<img class="pv-logo" src="' + esc(c.logo_url) + '" alt="" loading="lazy">' : '<span class="pv-logo">' + esc((c.nome || '?').charAt(0)) + '</span>';
      var topo = '<header class="pv-top">' + logo + '<div><b>' + esc(c.nome) + '</b><small>' + (r.atual != null ? U.fmtInt(r.atual) + ' / 1.000 inscritos' : 'inscritos: não disponível') + '</small></div>' +
        '</header>';
      var corpo;
      if (r.monetizado) corpo = '<div class="pv-ok">Canal monetizado.</div>';
      else if (!r.ok) corpo = '<div class="pv-sem"><b>Sem previsão</b><span>' + esc(r.motivo) + '</span></div>';
      else corpo =
        '<div class="pv-data"><div><small>1.000 inscritos previstos para</small><b>' + fmtData(r.data) + '</b></div><span class="pv-conf c-' + (r.confianca === 'média' ? 'media' : r.confianca) + '" title="Baseada em ' + r.n + ' checagens">confiança ' + r.confianca + '</span></div>' +
        '<div class="pv-cont" data-contador="' + Math.round(r.data) + '"></div>' +
        '<p class="pv-faixa">Faixa: ' + fmtData(r.dataOtimista) + (r.dataPessimista ? ' a ' + fmtData(r.dataPessimista) : ' (ritmo recente parado: sem limite final)') + '</p>' +
        grafico(r) +
        '<ul class="pv-nums"><li><b class="num">' + r.ritmo.toFixed(1).replace('.', ',') + '</b><span>inscritos/dia (reta)</span></li><li><b class="num">' + r.ritmoUltimo.toFixed(1).replace('.', ',') + '</b><span>último intervalo</span></li><li><b class="num">' + U.fmtInt(r.falta) + '</b><span>faltam</span></li><li><b class="num">' + r.n + '</b><span>checagens</span></li></ul>';
      var horas = '<p class="pv-horas">' + (h.ok ? 'Horas: ' + U.fmtInt(h.atual) + ' / 4.000 · previstas para ' + fmtData(h.data) : (h.atual != null ? 'Horas: ' + String(h.atual).replace('.', ',') + ' / 4.000 · ' : '') + esc(h.motivo)) + '</p>';
      return '<article class="pv-card">' + topo + corpo + horas + '</article>';
    }).join('');
    return '<section class="pv"><div class="pv-cab"><div><h2>Previsor de monetização</h2><p>Quando cada canal chega a 1.000 inscritos, no ritmo real das checagens diárias.</p></div>' +
      '<details class="pv-metodo"><summary>Método</summary><p><b>Regressão linear por mínimos quadrados</b> sobre as checagens diárias reais de inscritos de cada canal. A inclinação da reta é o ritmo (inscritos por dia); a data é quando a reta cruza 1.000. A faixa usa dois ritmos reais: o da reta e o do último intervalo entre checagens. Confiança: baixa com menos de 7 dias de dados, média até 13, alta com 14 ou mais. A monetização também exige 4.000 horas de exibição: elas só entram quando houver 2 ou mais leituras do YouTube Studio. Sem dado, não há previsão.</p></details></div>' +
      '<div class="pv-grade">' + cards + '</div></section>';
  }

  function render(params, mount) {
    var s = snap(), yt = s ? s.youtube : {}, sh = s ? s.shopee : {};
    var metas = (A.data.metas && A.data.metas.metas) || [];
    var mon = metas.filter(function (m) { return m.id === 'monetizacao-dobra'; })[0] || { alvo_inscritos: 1000, alvo_horas: 4000 };
    var canais = (A.data.canais && A.data.canais.canais) || [];
    var pi = Math.min(100, (yt.inscritos || 0) / mon.alvo_inscritos * 100), ph = Math.min(100, (yt.horas_exibicao || 0) / mon.alvo_horas * 100);
    var monetizado = false; /* só é true quando o YouTube confirmar o YPP · nunca por um indicador isolado */
    var receitaCanal = null; /* sem integração com YouTube Analytics → não disponível */
    var afiliado = sh.vendas_brl;

    var lock = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
    var req = function (nome, atual, alvo, pct, fmt) {
      return '<div class="req"><div class="req-top"><span>' + esc(nome) + '</span><b class="num">' + fmt(atual) + ' <small>/ ' + fmt(alvo) + '</small></b></div><div class="progress"><i style="width:' + Math.max(pct, 0.6).toFixed(2) + '%"></i></div></div>';
    };

    mount.innerHTML =
      '<div class="page-bar"><h1 class="page-title">Monetização dos canais</h1><div class="bar-filters"><a class="btn btn-secondary btn-sm" href="#/afiliados">Ver afiliados →</a></div></div>' +
      previsorHTML(canais) +
      '<div class="kpi-grid">' +
      '<div class="card kpi-card"><div class="kpi-label">Receita total</div><div class="kpi-value num">' + U.fmtBRL((receitaCanal || 0) + (afiliado || 0)) + '</div><div class="kpi-sub">canais (monetização) + afiliados</div></div>' +
      '<div class="card kpi-card"><div class="kpi-label">Monetização dos canais</div><div class="kpi-value kpi-texto" style="display:flex;align-items:center;gap:10px"><span class="lock">' + lock + '</span> Bloqueada</div><div class="kpi-sub">Desbloqueia quando o YouTube aprovar a monetização</div></div>' +
      '<div class="card kpi-card"><div class="kpi-label">Afiliados</div><div class="kpi-value num">' + U.fmtBRL(afiliado) + '</div><div class="kpi-sub">' + U.fmtInt(sh.links_ativos) + ' links Shopee ativos</div></div></div>' +
      '<div class="layout-2"><div class="card"><div class="card-head"><div><h3 class="card-title">Dobra da Página · caminho para monetizar</h3><p class="caption">Requisitos configuráveis em metas.json · snapshot ' + (s ? U.fmtDate(s.data) : '—') + '</p></div><span class="badge badge-warning">Em preparação</span></div>' +
      req('Inscritos', yt.inscritos || 0, mon.alvo_inscritos, pi, U.fmtInt) +
      req('Horas públicas de exibição', yt.horas_exibicao || 0, mon.alvo_horas, ph, U.fmtHoras) +
      '<div class="req-state"><span class="lock">' + lock + '</span><div><b>Receita do canal bloqueada</b><span>Mesmo cumprindo os números, o canal só é monetizado após a análise do YouTube. Este painel nunca marca “monetizado” por um indicador isolado.</span></div></div></div>' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Próximas ações</h3></div><div class="attn-list">' +
      '<div class="attn"><div class="ico" style="background:var(--brand)"></div><div><b>Concluir verificação de identidade</b><span>Desbloqueia uploads e o limite diário de envios.</span></div></div>' +
      '<div class="attn"><div class="ico" style="background:var(--brand)"></div><div><b>Publicar os 24 vídeos prontos</b><span>São a principal fonte de horas de exibição.</span></div></div>' +
      '<div class="attn"><div class="ico" style="background:var(--brand)"></div><div><b>Conectar o YouTube Analytics</b><span>Traz receita, retenção e engajamento reais para cá.</span></div></div></div></div></div>' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Receita por canal</h3></div><div class="table-wrap"><table><thead><tr><th>Canal</th><th>Plataforma</th><th>Monetização</th><th>Receita do canal</th><th>Afiliados</th></tr></thead><tbody>' +
      canais.map(function (c) {
        var criado = c.status === 'no_ar';
        return '<tr><td><b>' + esc(c.nome) + '</b></td><td>' + esc(c.plataforma) + '</td><td>' + (criado ? '<span class="badge badge-warning">Em preparação</span>' : '<span class="badge badge-neutral">' + esc(c.status_label) + '</span>') + '</td><td class="secondary">' + (criado ? 'bloqueada' : '—') + '</td><td>' + (criado ? U.fmtBRL(afiliado) : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="source-line">Receita de monetização exige YouTube Analytics conectado (Integrações). Até lá aparece “bloqueada”, nunca um valor estimado.</p></div>';
    if (A.previsao) A.previsao.ligarContadores(mount);
  }
  A.registerPage({ id: 'receita', rota: '/receita', titulo: 'Monetização', data: ['metricas', 'metas', 'canais', 'afiliados'], render: render });
})();

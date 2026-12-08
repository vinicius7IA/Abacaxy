/* receita.js · #/receita · Receita DOS CANAIS (monetização) + resumo geral.
   A receita do canal só "desbloqueia" quando o canal é monetizado; antes disso mostra o que falta.
   Requisitos vêm de metas.json (configuráveis). Sem dado → "não disponível". */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var U = A.utils, esc = U.escapeHtml;
  function snap() { var s = (A.data.metricas && A.data.metricas.snapshots) || []; return s[s.length - 1] || null; }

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
  }
  A.registerPage({ id: 'receita', rota: '/receita', titulo: 'Monetização', data: ['metricas', 'metas', 'canais', 'afiliados'], render: render });
})();

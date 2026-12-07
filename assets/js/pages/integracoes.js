/* integracoes.js — #/integracoes · O que está conectado AGORA (ao vivo), sem texto antigo.
   Muse (MCP): última chamada real · Banco: /api/health · YouTube: última sincronização · Studio/Instagram: último snapshot.
   Problemas do app reportados pelo Muse (abacaxy_reportar_problema) aparecem aqui. */
(function () {
  'use strict';
  var A = window.Abacaxi;
  var esc = A.utils.escapeHtml;
  function ha(iso) {
    if (!iso) return null;
    var min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return min < 1 ? 'agora' : min < 60 ? 'há ' + min + ' min' : min < 1440 ? 'há ' + Math.round(min / 60) + ' h' : 'há ' + Math.round(min / 1440) + ' d';
  }
  function linha(estado, nome, detalhe, extra) {
    var rot = { ok: 'Conectado', aviso: 'Atenção', off: 'Não conectado', manual: 'Manual' }[estado];
    return '<div class="int-row ' + estado + '"><span class="int-dot"></span><div class="int-main"><b>' + esc(nome) + '</b><span>' + detalhe + '</span>' + (extra || '') + '</div><span class="int-tag">' + rot + '</span></div>';
  }
  function ultimaAtv(filtro) { var l = (A.atividades || []).filter(filtro); return l.length ? l[0].quando : null; }

  function render(params, mount) {
    var muse = A.museStatus ? A.museStatus() : { estado: 'nunca', texto: '' };
    var con = A.conexoes || {}, ags = con.agentes || [];
    var snaps = (A.data.metricas && A.data.metricas.snapshots) || [];
    var snapStudio = snaps.filter(function (s) { return /studio/i.test(s.fonte || ''); }).slice(-1)[0];
    var snapInsta = snaps.filter(function (s) { return s.instagram && /instagram/i.test(s.fonte || ''); }).slice(-1)[0];
    var syncYt = ultimaAtv(function (a) { return /YouTube sincronizado/i.test(a.mensagem || ''); });
    var snapSync = snaps.filter(function (s) { return /Sincroniza/i.test(s.fonte || ''); }).slice(-1)[0];
    var problemas = (A.problemas || []).filter(function (p) { return p.status === 'aberto'; });

    var museDet = muse.estado === 'nunca' ? 'Nenhuma chamada registrada ainda.' : esc(muse.texto) + (con.n_24h ? ' · ' + con.n_24h + ' chamadas nas últimas 24 h' : '') + (muse.fonte === 'execucao' ? ' (pela última execução registrada)' : '');
    var agHtml = ags.length ? '<ul class="int-ags">' + ags.slice(0, 12).map(function (a) { return '<li><b>' + esc(a.agente) + '</b> · ' + esc(a.ferramenta || '') + ' · ' + ha(a.ultima) + '</li>'; }).join('') + '</ul>' : '';

    mount.innerHTML =
      '<div class="page-head"><h1 class="page-title">Integrações</h1><p>O que está ligado agora. Verde = recebendo dados de verdade.</p></div>' +
      '<div class="int-lista">' +
        linha(muse.estado === 'ativo' || muse.estado === 'conectado' ? 'ok' : muse.estado === 'parado' ? 'aviso' : 'off', 'Muse (agentes via MCP)', museDet, agHtml) +
        '<div id="int-banco">' + linha('aviso', 'Banco de dados', 'verificando…') + '</div>' +
        linha(syncYt || snapSync ? 'ok' : 'off', 'YouTube (números públicos)', syncYt ? 'Inscritos, views e vídeos lidos do YouTube ' + ha(syncYt) + '. Atualiza sozinho ao abrir o app.' : snapSync ? 'Última leitura em ' + esc(A.utils.fmtDate(snapSync.data)) + '. Atualiza sozinho ao abrir o app.' : 'Ainda não sincronizado.') +
        linha(snapStudio ? 'manual' : 'off', 'YouTube Studio (horas de exibição)', snapStudio ? 'Último número enviado pelo Muse em ' + esc(A.utils.fmtDate(snapStudio.data)) + '. O YouTube não mostra horas publicamente: o Muse precisa enviar (abacaxy_report_metrics_snapshot).' : 'Nenhum número enviado.') +
        linha(snapInsta ? 'manual' : 'off', 'Instagram', snapInsta ? 'Último número enviado pelo Muse em ' + esc(A.utils.fmtDate(snapInsta.data)) + '.' : 'Nenhum número enviado.') +
        linha('manual', 'Shopee Afiliados', 'Vendas entram como lançamento no Financeiro (pelo Muse ou por você).') +
      '</div>' +
      '<div class="section mt-4"><h2 class="section-title">Problemas do app reportados pelo Muse' + (problemas.length ? ' <span class="badge badge-warning">' + problemas.length + '</span>' : '') + '</h2>' +
        (problemas.length ? '<div class="int-probs">' + problemas.map(function (p) { return '<div class="card"><b>' + esc(p.titulo) + '</b><p class="caption">' + esc(p.de) + (p.pagina ? ' · ' + esc(p.pagina) : '') + ' · ' + ha(p.criado_em) + '</p>' + (p.detalhe ? '<p>' + esc(p.detalhe) + '</p>' : '') + '</div>'; }).join('') + '</div>'
          : '<p class="caption">Nenhum problema aberto. O Muse reporta com <code>abacaxy_reportar_problema</code> e o desenvolvedor corrige.</p>') +
      '</div>';

    fetch('/api/health').then(function (r) { return r.json(); }).then(function (h) {
      var ok = h.banco === 'ok';
      mount.querySelector('#int-banco').innerHTML = linha(ok ? 'ok' : 'off', 'Banco de dados', ok ? 'Respondendo agora.' : 'Sem resposta: ' + esc(h.banco || ''));
    }).catch(function () { var el = mount.querySelector('#int-banco'); if (el) el.innerHTML = linha('off', 'Banco de dados', 'Sem resposta do servidor.'); });
  }

  A.registerPage({ id: 'integracoes', rota: '/integracoes', titulo: 'Integrações', data: ['metricas', 'canais'], render: render });
})();

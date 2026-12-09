/* integracoes.js · #/integracoes · Cada ferramenta com a sua logo e o estado REAL agora.
   Clique abre "como conectar". A aba "Como um cliente vê" mostra a tela de quem ainda não conectou nada
   (prévia, não muda a sua conta). Estados: Muse (última chamada MCP), Banco (/api/health), YouTube (última
   sincronização), Studio/Instagram (último snapshot enviado). Problemas reportados pelo Muse ficam no fim. */
(function () {
  'use strict';
  var A = window.Abacaxi;
  var esc = A.utils.escapeHtml;
  var vista = 'minha';
  var URL_MCP = location.origin + '/api/mcp';

  function ha(iso) {
    if (!iso) return null;
    var min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return min < 1 ? 'agora' : min < 60 ? 'há ' + min + ' min' : min < 1440 ? 'há ' + Math.round(min / 60) + ' h' : 'há ' + Math.round(min / 1440) + ' d';
  }
  function ultimaAtv(filtro) { var l = (A.atividades || []).filter(filtro); return l.length ? l[0].quando : null; }
  var ROT = { ok: 'Conectado', aviso: 'Atenção', off: 'Não conectado', manual: 'Manual' };

  /* O que cada ferramenta faz e como se conecta (dono e cliente). Sem chaves nem tokens na tela. */
  var FERR = [
    { id: 'muse', nome: 'Muse', logo: '/assets/img/marcas/muse-logo.webp', faz: 'Os agentes que pesquisam, escrevem, narram, editam e fazem a thumbnail de cada vídeo.',
      dono: ['No Muse, abra Conectores e adicione um conector MCP.', 'Endereço: <code>' + esc(URL_MCP) + '</code>', 'Token: o mesmo guardado na Vercel como INGEST_TOKEN. Por segurança ele não aparece aqui.', 'Peça a um agente: “veja a minha rotina no Abacaxy”. A primeira chamada deixa este cartão verde.'],
      cliente: ['Na área do cliente, passo 2, cole a chave de API da conta do Muse. O Abacaxy testa antes de salvar.', 'No Muse, adicione um conector MCP com o endereço e o token que aparecem nesse passo (cada empresa tem o seu).', 'Peça ao agente: “verifique as minhas tarefas no Abacaxy”. Quando ele entrar, o passo fica verde sozinho.'] },
    { id: 'youtube', nome: 'YouTube', logo: '/assets/img/marcas/youtube-logo.webp', faz: 'Lê inscritos, views e vídeos públicos de cada canal. Para clientes, também envia os vídeos como não listados.',
      dono: ['Em Canais, cada canal precisa ter o ID do canal (começa com UC).', 'Ao abrir o app, o Abacaxy lê a página pública e o feed do canal e grava os números.', 'Nada é publicado ou mudado no canal por essa leitura.'],
      cliente: ['Na área do cliente, passo 3, toque em “Conectar com o Google”.', 'Escolha a conta do canal e autorize no próprio Google.', 'Pronto: os vídeos sobem como NÃO LISTADOS e só são publicados depois da aprovação.'] },
    { id: 'studio', nome: 'YouTube Studio', logo: '/assets/img/marcas/youtube-logo.webp', faz: 'Horas de exibição e números que o YouTube não mostra em público (necessários para a monetização).',
      dono: ['O YouTube não mostra horas de exibição publicamente.', 'Um agente do Muse lê no Studio e envia com a ferramenta <code>abacaxy_report_metrics_snapshot</code>.', 'Cada envio vira um ponto no gráfico, com data e fonte.'],
      cliente: ['Vem junto com a conexão do YouTube (passo 3).', 'O Abacaxy só mostra o número depois que ele chega de verdade. Antes disso aparece “não disponível”.'] },
    { id: 'instagram', nome: 'Instagram', logo: '/assets/img/marcas/instagram-logo.webp', faz: 'Seguidores e posts do perfil. Para clientes, os Shorts aprovados também viram Reels.',
      dono: ['Um agente do Muse envia os números do perfil com <code>abacaxy_report_metrics_snapshot</code>.', 'O último envio aparece aqui com a data.'],
      cliente: ['Na área do cliente, passo 4, toque em “Conectar com o Instagram”.', 'A conta precisa ser profissional (criador ou empresa).', 'Dá para seguir sem Instagram e conectar depois.'] },
    { id: 'shopee', nome: 'Shopee Afiliados', logo: '/assets/img/marcas/shopee-logo.webp', faz: 'Links de afiliado reais na descrição dos vídeos e as vendas no Financeiro.',
      dono: ['As vendas entram como lançamento no Financeiro, pelo Muse (<code>abacaxy_add_transaction</code>) ou por você.', 'Os links ficam em Afiliados, cada um ligado ao vídeo.'],
      cliente: ['Na área do cliente, passo 5, cole o App ID e a Senha (Secret) do portal de afiliados da Shopee (área Open API).', 'O Abacaxy testa antes de salvar e guarda tudo cifrado.', 'Sem a Shopee, a descrição vai sem links.'] },
    { id: 'banco', nome: 'Banco de dados', logo: '/assets/img/marcas/abacaxy-simbolo.png', faz: 'Onde ficam vídeos, canais, rotinas e o financeiro. Já vem pronto: ninguém precisa conectar.',
      dono: ['Já ligado pelo Abacaxy. Se ficar vermelho, o app mostra os dados salvos e tenta de novo sozinho.'],
      cliente: ['Já vem pronto para cada cliente. Não precisa fazer nada.'] }
  ];

  function estados() {
    var muse = A.museStatus ? A.museStatus() : { estado: 'nunca', texto: '' };
    var con = A.conexoes || {};
    var snaps = (A.data.metricas && A.data.metricas.snapshots) || [];
    var snapStudio = snaps.filter(function (s) { return /studio/i.test(s.fonte || ''); }).slice(-1)[0];
    var snapInsta = snaps.filter(function (s) { return s.instagram && /instagram/i.test(s.fonte || ''); }).slice(-1)[0];
    var syncYt = ultimaAtv(function (a) { return /YouTube sincronizado/i.test(a.mensagem || ''); });
    var snapSync = snaps.filter(function (s) { return /Sincroniza/i.test(s.fonte || ''); }).slice(-1)[0];
    return {
      muse: { e: muse.estado === 'ativo' || muse.estado === 'conectado' ? 'ok' : muse.estado === 'parado' ? 'aviso' : 'off',
        d: muse.estado === 'nunca' ? 'Nenhuma chamada registrada ainda.' : esc(muse.texto) + (con.n_24h ? ' · ' + con.n_24h + ' chamadas em 24 h' : '') },
      youtube: { e: syncYt || snapSync ? 'ok' : 'off', d: syncYt ? 'Números lidos ' + ha(syncYt) + '.' : snapSync ? 'Última leitura em ' + esc(A.utils.fmtDate(snapSync.data)) + '.' : 'Nenhuma leitura ainda.' },
      studio: { e: snapStudio ? 'manual' : 'off', d: snapStudio ? 'Último envio em ' + esc(A.utils.fmtDate(snapStudio.data)) + '.' : 'Nenhum número enviado.' },
      instagram: { e: snapInsta ? 'manual' : 'off', d: snapInsta ? 'Último envio em ' + esc(A.utils.fmtDate(snapInsta.data)) + '.' : 'Nenhum número enviado.' },
      shopee: { e: 'manual', d: 'Vendas entram pelo Financeiro.' },
      banco: { e: 'aviso', d: 'verificando…' }
    };
  }

  function cartao(f, st) {
    return '<button type="button" class="ig-card ' + st.e + '" data-ferr="' + f.id + '">' +
      '<span class="ig-logo' + (f.id === 'muse' ? ' sem' : '') + '"><img src="' + f.logo + '" alt="" width="44" height="44" loading="lazy"></span>' +
      '<span class="ig-txt"><span class="ig-top"><b>' + esc(f.nome) + '</b><span class="ig-tag"><i></i>' + ROT[st.e] + '</span></span><span class="ig-det" data-det="' + f.id + '">' + st.d + '</span></span>' +
      '<span class="ig-seta" aria-hidden="true">›</span></button>';
  }

  function abrir(dlg, f, st, cliente) {
    var con = A.conexoes || {}, ags = con.agentes || [];
    var vivo = !cliente && f.id === 'muse' && ags.length ? '<h4>Agentes que chamaram nos últimos 7 dias</h4><ul class="ig-ags">' + ags.slice(0, 12).map(function (a) { return '<li><b>' + esc(a.agente) + '</b><span>' + esc(a.ferramenta || '') + ' · ' + ha(a.ultima) + '</span></li>'; }).join('') + '</ul>' : '';
    dlg.className = 'dlg ig-dlg';
    dlg.innerHTML = '<div class="dlg-head"><div class="ig-dh"><span class="ig-logo g' + (f.id === 'muse' ? ' sem' : '') + '"><img src="' + f.logo + '" alt="" width="56" height="56"></span><div><h3>' + esc(f.nome) + '</h3>' +
      '<span class="ig-tag ' + st.e + '"><i></i>' + ROT[st.e] + '</span></div></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
      '<p class="ig-faz">' + esc(f.faz) + '</p>' + (cliente ? '' : '<p class="caption">' + st.d + '</p>') +
      '<h4>' + (cliente ? 'Como o cliente conecta' : 'Como está conectado') + '</h4><ol class="ig-passos">' + (cliente ? f.cliente : f.dono).map(function (p) { return '<li>' + p + '</li>'; }).join('') + '</ol>' + vivo;
    dlg.querySelector('[data-fechar]').onclick = function () { dlg.close(); };
    if (!dlg.open) dlg.showModal();
  }

  function render(params, mount) {
    var cliente = vista === 'cliente';
    var st = estados();
    if (cliente) FERR.forEach(function (f) { st[f.id] = f.id === 'banco' ? { e: 'ok', d: 'Já vem pronto.' } : { e: 'off', d: 'Toque para ver como conectar.' }; });
    var problemas = (A.problemas || []).filter(function (p) { return p.status === 'aberto'; });
    var nOk = FERR.filter(function (f) { return st[f.id].e === 'ok' || st[f.id].e === 'manual'; }).length;

    mount.innerHTML =
      '<div class="page-bar"><div><h1 class="page-title">Integrações</h1><p class="caption">Toque numa ferramenta para ver como ela se conecta. Verde = recebendo dados de verdade.</p></div>' +
        '<div class="tabs" role="tablist"><button type="button" role="tab" data-vista="minha" aria-selected="' + !cliente + '">Minha conta</button><button type="button" role="tab" data-vista="cliente" aria-selected="' + cliente + '">Como um cliente vê</button></div></div>' +
      (cliente ? '<div class="ig-aviso">Prévia: é assim que um cliente novo vê esta tela antes de conectar. Nada aqui muda a sua conta.</div>' : '<p class="caption ig-resumo">' + nOk + ' de ' + FERR.length + ' ferramentas trazendo dados.</p>') +
      '<div class="ig-grade">' + FERR.map(function (f) { return cartao(f, st[f.id]); }).join('') + '</div>' +
      (cliente ? '' : '<div class="section mt-4"><h2 class="section-title">Problemas do app reportados pelo Muse' + (problemas.length ? ' <span class="badge badge-warning">' + problemas.length + '</span>' : '') + '</h2>' +
        (problemas.length ? '<div class="int-probs">' + problemas.map(function (p) { return '<div class="card"><b>' + esc(p.titulo) + '</b><p class="caption">' + esc(p.de) + (p.pagina ? ' · ' + esc(p.pagina) : '') + ' · ' + ha(p.criado_em) + '</p>' + (p.detalhe ? '<p>' + esc(p.detalhe) + '</p>' : '') + '</div>'; }).join('') + '</div>'
          : '<p class="caption">Nenhum problema aberto. O Muse reporta com <code>abacaxy_reportar_problema</code> e o desenvolvedor corrige.</p>') + '</div>') +
      '<dialog class="dlg" id="ig-dlg"></dialog>';

    var dlg = mount.querySelector('#ig-dlg');
    mount.querySelectorAll('[data-vista]').forEach(function (b) { b.onclick = function () { vista = b.getAttribute('data-vista'); render(params, mount); }; });
    mount.querySelectorAll('[data-ferr]').forEach(function (b) {
      b.onclick = function () { var f = FERR.filter(function (x) { return x.id === b.getAttribute('data-ferr'); })[0]; abrir(dlg, f, st[f.id], cliente); };
    });

    if (cliente) return;
    fetch('/api/health').then(function (r) { return r.json(); }).then(function (h) {
      var ok = h.banco === 'ok'; st.banco = { e: ok ? 'ok' : 'off', d: ok ? 'Respondendo agora.' : 'Sem resposta agora.' };
    }).catch(function () { st.banco = { e: 'off', d: 'Sem resposta do servidor.' }; }).then(function () {
      var c = mount.querySelector('[data-ferr="banco"]'); if (!c || vista !== 'minha') return;
      c.className = 'ig-card ' + st.banco.e; c.querySelector('[data-det="banco"]').textContent = st.banco.d;
      c.querySelector('.ig-tag').innerHTML = '<i></i>' + ROT[st.banco.e];
    });
  }

  A.registerPage({ id: 'integracoes', rota: '/integracoes', titulo: 'Integrações', data: ['metricas', 'canais'], render: render });
})();

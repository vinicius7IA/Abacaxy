/* ==========================================================================
   pages/integracoes.js — Central de Integrações (Fase 4, parte 2)
   Fonte de verdade: data/integracoes.json (catálogo e status). A página
   renderiza a lista a partir do JSON — para adicionar uma integração nova,
   basta um objeto no JSON (ver seção "Como adicionar uma integração nova").
   Itens de Infraestrutura/Redes sociais que ainda NÃO estão no JSON
   (Facebook, GitHub, Vercel, armazenamento, IA/processamento) aparecem
   como "Não registrado" — sem status, sincronização ou permissão inventados.
   Nunca expor tokens/chaves no frontend: nenhum campo de credencial é
   exibido nem existe nos JSONs.
   ========================================================================== */
(function () {
  'use strict';

  var U = Abacaxi.utils;
  var esc = U.escapeHtml;

  /* ------------------------------------------------------------------ grupos */
  /* Grupos exibidos na página. Cada integração do JSON é mapeada para um
     grupo pelo seu `id` (ou pela categoria, quando não houver mapeamento).
     Itens sem registro no JSON entram com status 'nao_registrado'. */
  var GRUPOS = [
    {
      id: 'redes-sociais',
      titulo: 'Redes sociais',
      descricao: 'Canais de publicação e métricas de audiência.',
      ids: ['youtube-studio', 'instagram'],
      extras: [
        {
          id: 'facebook', nome: 'Facebook', status: 'nao_registrado', conta: null,
          ultima_sync: null, permissoes: [], erros: [],
          nota: 'Nenhum dado no workspace — não há conta, métrica ou publicação registrada para o Facebook em data/integracoes.json.',
          fonte: null, atualizado_em: null, nao_registrado: true
        }
      ]
    },
    {
      id: 'afiliados',
      titulo: 'Afiliados',
      descricao: 'Plataformas de links de afiliado e comissões.',
      ids: ['shopee-afiliados', 'mercado-livre', 'amazon'],
      extras: []
    },
    {
      id: 'infraestrutura',
      titulo: 'Infraestrutura',
      descricao: 'Código, deploy, armazenamento e processamento. Nada aqui está registrado em data/integracoes.json ainda.',
      ids: [],
      extras: [
        {
          id: 'github', nome: 'GitHub', status: 'nao_registrado',
          conta: 'vinicius7IA/Abacaxy (branch main)',
          ultima_sync: null, permissoes: [], erros: [],
          nota: 'Repositório do site existe (HEAD 10cd63d2, 06/12/2026), mas a integração não está registrada em data/integracoes.json — status, sincronização e permissões não têm fonte.',
          fonte: 'dados-reais.json', atualizado_em: '2026-12-06', nao_registrado: true
        },
        {
          id: 'vercel', nome: 'Vercel', status: 'nao_registrado',
          conta: 'projeto abacaxy — abacaxy.vercel.app',
          ultima_sync: null, permissoes: [], erros: [],
          nota: 'Deploy automático a partir da branch main. Status do deploy não verificado na auditoria — e a integração não está registrada em data/integracoes.json.',
          fonte: 'dados-reais.json', atualizado_em: '2026-12-06', nao_registrado: true
        },
        {
          id: 'armazenamento', nome: 'Armazenamento', status: 'nao_registrado', conta: null,
          ultima_sync: null, permissoes: [], erros: [],
          nota: 'Não há registro de provedor de armazenamento em data/integracoes.json.',
          fonte: null, atualizado_em: null, nao_registrado: true
        },
        {
          id: 'ia-processamento', nome: 'IA / processamento', status: 'nao_registrado', conta: null,
          ultima_sync: null, permissoes: [], erros: [],
          nota: 'Não há registro de provedor de IA/processamento em data/integracoes.json.',
          fonte: null, atualizado_em: null, nao_registrado: true
        }
      ]
    },
    {
      id: 'outras',
      titulo: 'Comunicação e publicação',
      descricao: 'Ferramentas de operação do dia a dia e o bloqueio atual do canal.',
      ids: ['google-planilha-prospeccao', 'whatsapp', 'spotify', 'verificacao-identidade-youtube'],
      extras: []
    }
  ];

  var STATUS_LABEL = {
    conectada: 'Conectada',
    manual: 'Manual',
    pendente: 'Pendente',
    nao_conectada: 'Não conectada',
    erro: 'Erro',
    nao_registrado: 'Não registrado'
  };

  var STATUS_BADGE = {
    conectada: 'badge-success',
    manual: 'badge-neutral',
    pendente: 'badge-warning',
    nao_conectada: 'badge-neutral-dim',
    erro: 'badge-danger',
    nao_registrado: 'badge-neutral-dim'
  };

  function proximaSync(item) {
    if (item.status === 'nao_conectada' || item.status === 'nao_registrado') return '—';
    if (item.id === 'verificacao-identidade-youtube') {
      return 'Aguardando revisão do Google — janela de até 24h (fecha ~09:49 de 07/12); checagem automática a cada 2h';
    }
    if (item.status === 'manual') return 'Não agendada — sincronização manual (dados entram à mão)';
    if (item.status === 'pendente') return 'Não agendada — aguardando ação';
    return 'Não registrada';
  }

  function cardIntegracao(item, destaque) {
    var badge = STATUS_BADGE[item.status] || 'badge-neutral';
    var label = STATUS_LABEL[item.status] || item.status;
    var ultima = item.ultima_sync ? U.fmtDateTime(item.ultima_sync) : 'Não registrada — sem sincronização automática';
    var conta = item.conta ? esc(item.conta) : '—';
    var perms = (item.permissoes && item.permissoes.length)
      ? item.permissoes.map(esc).join(', ')
      : 'Nenhuma permissão registrada';
    var erros = (item.erros && item.erros.length)
      ? '<ul>' + item.erros.map(function (e) {
          return '<li>' + U.fmtDate(e.data) + ' — ' + esc(e.mensagem) + '</li>';
        }).join('') + '</ul>'
      : 'Nenhum erro registrado';
    var cardClass = destaque === 'danger' ? 'card card-blocker-danger'
      : destaque === 'warning' ? 'card card-blocker-warning' : 'card';

    return '<div class="' + cardClass + '">' +
      '<div class="card-head"><h3 class="card-title">' + esc(item.nome) + '</h3>' +
      '<span class="badge ' + badge + '">' + esc(label) + '</span></div>' +
      '<div class="kv-list">' +
      '<div class="kv-row"><span class="kv-key">Conta conectada</span><span class="kv-value">' + conta + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Última sincronização</span><span class="kv-value">' + esc(ultima) + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Próxima sincronização</span><span class="kv-value">' + esc(proximaSync(item)) + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Permissões</span><span class="kv-value">' + perms + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Erros</span><span class="kv-value">' + erros + '</span></div>' +
      '<div class="kv-row"><span class="kv-key">Histórico de sincronizações</span><span class="kv-value">Não registrado</span></div>' +
      '</div>' +
      (item.nota ? '<p class="mt-3">' + esc(item.nota) + '</p>' : '') +
      (item.nao_registrado
        ? '<p class="caption mt-2">Para registrar esta integração, adicione um objeto a data/integracoes.json (ver "Como adicionar uma integração nova" abaixo).</p>'
        : '') +
      (item.fonte
        ? '<p class="source-line">Fonte: ' + esc(item.fonte) + ' · ' + U.fmtDate(item.atualizado_em) + '</p>'
        : '<p class="source-line">Sem fonte registrada</p>') +
      '</div>';
  }

  /* ------------------------------------------------------------------ render */
  function render(params, mount) {
    var dados = Abacaxi.data.integracoes || {};
    var lista = dados.integracoes || [];
    var atualizado = dados.atualizado_em || '2026-12-06';

    var porId = {};
    lista.forEach(function (it) { porId[it.id] = it; });

    /* Resumo por status — calculado a partir do JSON, nunca digitado. */
    var contagem = { conectada: 0, manual: 0, pendente: 0, nao_conectada: 0, erro: 0 };
    lista.forEach(function (it) { if (contagem[it.status] != null) contagem[it.status]++; });
    var naoRegistrados = GRUPOS.reduce(function (acc, g) { return acc + g.extras.length; }, 0);

    var html = '';

    html += '<div class="page-head"><h1 class="page-title">Integrações</h1>' +
      '<p>Catálogo de integrações e seu status real. <strong>Nenhuma integração está "conectada" hoje</strong> — todas as métricas entram à mão. Onde não há registro, a página diz que não há registro.</p></div>';

    /* Verificação de identidade — bloqueador em destaque */
    var verif = porId['verificacao-identidade-youtube'];
    if (verif && verif.status === 'pendente') {
      html += '<div class="notice notice-warning mb-4"><strong>Bloqueador ativo:</strong> a verificação de identidade do YouTube está pendente (enviada 06/12 ~09:49; revisão em até 24h). Enquanto não for aprovada, ficam bloqueados: uploads no YouTube (ep2 + Shorts), fixar comentários, links clicáveis na descrição e a criação de novos canais.</div>';
    }

    /* Resumo */
    html += '<div class="kpi-grid">' +
      '<div class="card"><div class="kpi-label">Conectadas</div><div class="kpi-value num">' + contagem.conectada + '</div>' +
      '<div class="kpi-sub">API/ferramenta ligada, sincroniza sozinha</div></div>' +
      '<div class="card"><div class="kpi-label">Manuais</div><div class="kpi-value num">' + contagem.manual + '</div>' +
      '<div class="kpi-sub">Existem, mas os dados entram à mão</div></div>' +
      '<div class="card"><div class="kpi-label">Pendentes</div><div class="kpi-value num">' + contagem.pendente + '</div>' +
      '<div class="kpi-sub">Aguardando ação do Vinícius</div></div>' +
      '<div class="card"><div class="kpi-label">Não conectadas / não registradas</div><div class="kpi-value num">' + (contagem.nao_conectada + naoRegistrados) + '</div>' +
      '<div class="kpi-sub">' + contagem.nao_conectada + ' sem dados no JSON · ' + naoRegistrados + ' sem registro no JSON</div></div>' +
      '</div>' +
      '<p class="source-line">Fonte: data/integracoes.json · ' + U.fmtDate(atualizado) + '</p>';

    /* Grupos */
    GRUPOS.forEach(function (grupo) {
      var itens = grupo.ids.map(function (id) { return porId[id]; }).filter(Boolean);
      itens = itens.concat(grupo.extras);
      if (!itens.length) return;
      html += '<div class="section"><h2 class="section-title">' + esc(grupo.titulo) + '</h2>' +
        '<p class="caption mt-2">' + esc(grupo.descricao) + '</p><div class="grid mt-4">' +
        itens.map(function (it) {
          var destaque = null;
          if (it.id === 'verificacao-identidade-youtube' && it.status === 'pendente') destaque = 'warning';
          if (it.status === 'erro') destaque = 'danger';
          return cardIntegracao(it, destaque);
        }).join('') +
        '</div></div>';
    });

    /* Documentação: como adicionar uma integração nova */
    html += '<div class="section"><h2 class="section-title">Como adicionar uma integração nova</h2>' +
      '<div class="card mt-4"><div class="card-head"><h3 class="card-title">Contrato — basta um objeto em data/integracoes.json</h3></div>' +
      '<p>Esta página renderiza a lista a partir do JSON. Para adicionar uma integração, acrescente um objeto ao array <code>integracoes</code> — sem tocar em HTML ou JS:</p>' +
      '<pre class="mt-3" style="white-space:pre-wrap;word-break:break-word;font-size:13px;line-height:1.5;">{' +
      '\n  "id": "slug-unico",' +
      '\n  "nome": "Nome exibido",' +
      '\n  "categoria": "metricas | afiliados | publicacao | comunicacao | prospeccao | pagamentos",' +
      '\n  "status": "conectada | manual | pendente | nao_conectada | erro",' +
      '\n  "conta": "qual conta/handle (ou null)",' +
      '\n  "ultima_sync": "YYYY-MM-DDTHH:MM:SS-03:00 ou null",' +
      '\n  "permissoes": ["ler métricas", "publicar"],' +
      '\n  "erros": [ { "data": "YYYY-MM-DD", "mensagem": "..." } ],' +
      '\n  "nota": "texto curto e honesto sobre o estado real"' +
      '\n}</pre>' +
      '<p class="mt-3"><strong>Status possíveis:</strong> <span class="badge badge-success">Conectada</span> API ligada, sincroniza sozinha · ' +
      '<span class="badge badge-neutral">Manual</span> dados entram à mão · ' +
      '<span class="badge badge-warning">Pendente</span> aguardando ação do Vinícius · ' +
      '<span class="badge badge-neutral-dim">Não conectada</span> sem dados, sem link, sem conta · ' +
      '<span class="badge badge-danger">Erro</span> estava ligada e falhou.</p>' +
      '<p class="mt-3"><strong>Importante:</strong> uma integração "conectada" de verdade (ex.: API do YouTube) exigiria, além do registro, um passo de sincronização (script ou função serverless) — trabalho futuro, decisão do Vinícius. E <strong>nunca</strong> coloque tokens, chaves ou senhas no JSON nem no frontend: credenciais ficam fora do repositório.</p>' +
      '<p class="source-line">Fonte: planejamento.md §7 · ' + U.fmtDate(atualizado) + '</p></div></div>';

    mount.innerHTML = html;
  }

  Abacaxi.registerPage({
    id: 'integracoes',
    rota: '/integracoes',
    titulo: 'Integrações',
    data: ['integracoes'],
    render: render
  });
})();

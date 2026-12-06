/* muse.js — #/muse · Conectar o Abacaxy ao Muse via MCP.
   Nunca exibe segredos: o token (INGEST_TOKEN) fica só nas env vars da Vercel e no Muse. */
(function () {
  'use strict';
  var ROOT = window;
  if (!ROOT.Abacaxi) return;
  var esc = ROOT.Abacaxi.utils.escapeHtml;
  var TOOLS = [
    ['abacaxy_overview', 'Lê', 'Resumo da operação: canais, métricas, vídeos por etapa, metas e atividades.'],
    ['abacaxy_list_channels', 'Lê', 'Canais com status, métricas e bloqueadores.'],
    ['abacaxy_list_videos', 'Lê', 'Vídeos da produção, filtráveis por etapa ou canal.'],
    ['abacaxy_list_agents', 'Lê', 'Agentes e execuções registradas.'],
    ['abacaxy_report_agent_run', 'Escreve', 'Registra uma execução real de agente (início, fim, resultado, erro).'],
    ['abacaxy_report_metrics_snapshot', 'Escreve', 'Snapshot diário de métricas (imutável por data).'],
    ['abacaxy_report_routine_run', 'Escreve', 'Execução de uma rotina automática.'],
    ['abacaxy_log_activity', 'Escreve', 'Evento na linha do tempo da operação.']
  ];

  var plat = 'muse';
  function render(params, mount) {
    var url = location.origin + '/api/mcp';
    var P = {
      muse: { nome: 'Muse', nota: 'Conector MCP remoto.', passos: ['No Muse, abra Conectores / MCP e adicione um servidor remoto.', 'Cole o endpoint e informe o header Authorization com o token.', 'Peça: “use abacaxy_overview e me diga o estado dos canais”.'], code: JSON.stringify({ mcpServers: { abacaxy: { type: 'http', url: url, headers: { Authorization: 'Bearer <INGEST_TOKEN>' } } } }, null, 2) },
      claude: { nome: 'Claude Code', nota: 'Adicione pelo terminal.', passos: ['Rode o comando abaixo no terminal do projeto.', 'Verifique com /mcp dentro do Claude Code.'], code: 'claude mcp add --transport http abacaxy ' + url + ' \\\n  --header "Authorization: Bearer <INGEST_TOKEN>"' },
      chatgpt: { nome: 'ChatGPT / Codex', nota: 'Conector MCP remoto (disponibilidade depende do plano).', passos: ['Em Configurações → Conectores, ative o modo desenvolvedor e adicione um servidor MCP remoto.', 'URL do servidor: o endpoint abaixo; autenticação: Bearer com o token.', 'Para Codex CLI, adicione o servidor no config.toml (seção mcp_servers).'], code: '[mcp_servers.abacaxy]\nurl = "' + url + '"\nbearer_token_env_var = "ABACAXY_TOKEN"' },
      grok: { nome: 'Grok', nota: 'Via ferramenta MCP remota da API da xAI.', passos: ['Na chamada da API, declare uma ferramenta do tipo mcp apontando para o endpoint.', 'Envie o token no cabeçalho de autorização da ferramenta.'], code: JSON.stringify({ tools: [{ type: 'mcp', server_url: url, server_label: 'abacaxy', headers: { Authorization: 'Bearer <INGEST_TOKEN>' } }] }, null, 2) },
      http: { nome: 'Qualquer bot (HTTP)', nota: 'Sem MCP? Envie eventos por POST.', passos: ['Faça POST em /api/ingest com o header Authorization.', 'Tipos: agente_execucao, metricas_snapshot, rotina_execucao, integracao_sync, atividade.'], code: 'curl -X POST ' + location.origin + '/api/ingest \\\n  -H "Authorization: Bearer <INGEST_TOKEN>" -H "Content-Type: application/json" \\\n  -d \'{"tipo":"agente_execucao","payload":{"id":"run-001","agente_id":"meu-agente","plataforma":"claude-code","tarefa":"Pesquisar tendências","resultado":"concluido"}}\'' }
    };
    var cur = P[plat];
    var mascote = 'assets/img/caxy/caxy-cabeca.webp';
    mount.innerHTML =
      '<div class="hero"><div><div class="muse-badge"><span class="muse-mark"><img class="muse-logo" src="assets/img/muse-logo.svg" alt="" onerror="this.remove()">Muse</span><span class="muse-link">⇄</span><span class="muse-mark abx">Abacaxy</span></div>' +
      '<h1 style="margin-top:14px">Conecte seus <em>agentes</em> ao Abacaxy</h1>' +
      '<p>Muse, Claude Code, ChatGPT/Codex, Grok ou qualquer bot: todos leem a operação e registram execuções reais pelo mesmo servidor MCP.</p></div>' +
      '<video class="caxy-vid hero-vid" autoplay muted loop playsinline preload="metadata" poster="assets/img/caxy/caxy-criando.webp" aria-label="Caxy, o mascote da Abacaxy"><source src="assets/video/caxy-criando.mp4" type="video/mp4"></video></div>' +
      '<div class="grid grid-2"><div class="card"><div class="card-head"><h3 class="card-title">Status do backend</h3></div><div id="muse-status"><div class="skeleton skeleton-text"></div></div></div>' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Endpoint MCP</h3></div><div class="copy-row"><code id="muse-url">' + esc(url) + '</code><button class="btn btn-secondary btn-sm" data-copy="#muse-url" type="button">Copiar</button></div><p class="caption mt-2">HTTP (JSON-RPC) · autenticação Bearer com o token de integração.</p></div></div>' +
      '<div class="section mt-4"><div class="tabs" role="tablist">' + Object.keys(P).map(function (k) { return '<button role="tab" type="button" data-plat="' + k + '" aria-selected="' + (k === plat) + '">' + esc(P[k].nome) + '</button>'; }).join('') + '</div>' +
      '<div class="card mt-4"><div class="card-head"><div><h3 class="card-title">' + esc(cur.nome) + '</h3><p class="caption">' + esc(cur.nota) + ' Compatível via MCP/HTTP — confirme o passo a passo na documentação da plataforma.</p></div><button class="btn btn-secondary btn-sm" data-copy="#muse-cfg" type="button">Copiar</button></div>' +
      '<ol class="steps">' + cur.passos.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol><pre id="muse-cfg" class="code">' + esc(cur.code) + '</pre><p class="caption mt-2">Troque <code>&lt;INGEST_TOKEN&gt;</code> pelo token real (definido nas variáveis da Vercel).</p></div></div>' +
      '<div class="section"><h2 class="section-title">Ferramentas</h2><div class="table-wrap"><table><thead><tr><th>Ferramenta</th><th>Tipo</th><th>O que faz</th></tr></thead><tbody>' +
      TOOLS.map(function (t) { return '<tr><td><code>' + t[0] + '</code></td><td><span class="badge ' + (t[1] === 'Lê' ? 'badge-info' : 'badge-success') + '">' + t[1] + '</span></td><td>' + esc(t[2]) + '</td></tr>'; }).join('') + '</tbody></table></div><p class="caption mt-2">Cada execução registra a plataforma de origem (muse, claude-code, chatgpt, grok…). Só eventos reais; snapshots são imutáveis.</p></div>';

    mount.querySelectorAll('[data-plat]').forEach(function (b) { b.addEventListener('click', function () { plat = b.getAttribute('data-plat'); render(params, mount); }); });
    mount.querySelectorAll('[data-copy]').forEach(function (b) { b.addEventListener('click', function () {
      var el = mount.querySelector(b.getAttribute('data-copy'));
      if (el && navigator.clipboard) navigator.clipboard.writeText(el.textContent).then(function () { b.textContent = 'Copiado'; setTimeout(function () { b.textContent = 'Copiar'; }, 1500); });
    }); });

    var box = mount.querySelector('#muse-status');
    fetch('/api/health').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (h) {
      var row = function (ok, t) { return '<div class="status-row"><span class="' + (ok ? 'dot-live' : 'dot-off') + '"></span>' + esc(t) + '</div>'; };
      box.innerHTML = row(h.banco === 'ok', 'Banco Supabase: ' + (h.banco === 'ok' ? 'respondendo' : h.banco.replace('_', ' '))) + row(h.config.auth, 'Login do painel: ' + (h.config.auth ? 'configurado' : 'pendente')) + row(h.config.ingest, 'Token de integração: ' + (h.config.ingest ? 'configurado' : 'pendente')) +
        '<p class="caption mt-2">Checado às ' + new Date(h.hora).toLocaleTimeString('pt-BR') + '. A conexão de cada agente aparece na linha do tempo quando ele registrar o primeiro evento.</p>';
    }).catch(function () {
      box.innerHTML = '<div class="status-row"><span class="dot-off"></span>Backend não alcançado — painel em modo estático.</div><p class="caption mt-2">Publique na Vercel com as variáveis de ambiente para ativar o MCP.</p>';
    });
  }
  ROOT.Abacaxi.registerPage({ id: 'muse', rota: '/muse', titulo: 'Conectar agentes', data: ['integracoes'], render: render });
})();

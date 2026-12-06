// POST /api/mcp — servidor MCP (Streamable HTTP, JSON-RPC 2.0) do Abacaxy.
// O Muse conecta aqui com: URL https://<seu-dominio>/api/mcp + header Authorization: Bearer <INGEST_TOKEN>.
// Leitura = datasets do Supabase. Escrita = eventos REAIS (execuções, snapshots, rotinas) — nunca dados inventados.
const { env, bearer, safeEqual, rpc } = require('./_lib');

const SERVER = { name: 'abacaxy', version: '2.0.0' };
const tx = (o) => ({ content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o, null, 2) }] });
const ds = (all, n) => (all.datasets[n] ? all.datasets[n].payload : null);

const TOOLS = [
  { name: 'abacaxy_overview', description: 'Resumo da operação: canais, último snapshot de métricas, vídeos por etapa, metas, atividades recentes. Use primeiro.', inputSchema: { type: 'object', properties: {} },
    run: async () => {
      const all = await rpc('abacaxi_read', {});
      const canais = (ds(all, 'canais') || {}).canais || [];
      const snaps = (ds(all, 'metricas') || {}).snapshots || [];
      const eps = (ds(all, 'episodios') || {}).episodios || [];
      const etapas = {}; eps.forEach((e) => { etapas[e.etapa_label] = (etapas[e.etapa_label] || 0) + 1; });
      return tx({ atualizado_em: (all.datasets.meta || {}).updated_at, canais: canais.map((c) => ({ id: c.id, nome: c.nome, plataforma: c.plataforma, status: c.status_label, bloqueadores: c.bloqueadores || [] })), ultimo_snapshot: snaps[snaps.length - 1] || null, videos_por_etapa: etapas, metas: ((ds(all, 'metas') || {}).metas || []).map((m) => ({ id: m.id, titulo: m.titulo, atual: m.atual, alvo: m.alvo })), atividades_recentes: all.atividades.slice(0, 10) });
    } },
  { name: 'abacaxy_list_channels', description: 'Lista os canais com status, métricas e bloqueadores.', inputSchema: { type: 'object', properties: {} },
    run: async () => tx(((ds(await rpc('abacaxi_read', {}), 'canais')) || {}).canais || []) },
  { name: 'abacaxy_list_videos', description: 'Lista vídeos/episódios da produção. Filtro opcional por etapa (1-11) ou canal_id.', inputSchema: { type: 'object', properties: { etapa: { type: 'integer' }, canal_id: { type: 'string' } } },
    run: async (a) => tx((((ds(await rpc('abacaxi_read', {}), 'episodios')) || {}).episodios || []).filter((e) => (a.etapa == null || e.etapa === a.etapa) && (!a.canal_id || e.canal_id === a.canal_id)).map((e) => ({ id: e.id, canal_id: e.canal_id, numero: e.numero, titulo: e.titulo, etapa: e.etapa, etapa_label: e.etapa_label, travado: e.travado, url_publica: e.url_publica, views: e.metricas && e.metricas.views }))) },
  { name: 'abacaxy_list_agents', description: 'Lista agentes e suas execuções registradas.', inputSchema: { type: 'object', properties: {} },
    run: async () => tx(((ds(await rpc('abacaxi_read', {}), 'agentes')) || {}).agentes || []) },
  { name: 'abacaxy_report_agent_run', description: 'Registra uma execução REAL de agente (início/fim/resultado). resultado: em_execucao|concluido|parcial|falhou|bloqueado. Use o mesmo id para atualizar.',
    inputSchema: { type: 'object', required: ['id', 'agente_id', 'tarefa', 'resultado'], properties: { id: { type: 'string' }, agente_id: { type: 'string' }, tarefa: { type: 'string' }, inicio: { type: 'string' }, fim: { type: 'string' }, resultado: { type: 'string' }, resumo: { type: 'string' }, erro: { type: 'string' }, registro_fonte: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_ingest', { p_tipo: 'agente_execucao', p_payload: a })) },
  { name: 'abacaxy_report_metrics_snapshot', description: 'Registra o snapshot diário de métricas (imutável por data). Campos desconhecidos = null, nunca 0.',
    inputSchema: { type: 'object', required: ['data', 'fonte'], properties: { data: { type: 'string', description: 'YYYY-MM-DD' }, fonte: { type: 'string' }, youtube: { type: 'object' }, instagram: { type: 'object' }, shopee: { type: 'object' } } },
    run: async (a) => tx(await rpc('abacaxi_ingest', { p_tipo: 'metricas_snapshot', p_payload: a })) },
  { name: 'abacaxy_report_routine_run', description: 'Registra a execução de uma rotina automática.',
    inputSchema: { type: 'object', required: ['rotina_id', 'resultado'], properties: { rotina_id: { type: 'string' }, resultado: { type: 'string' }, inicio: { type: 'string' }, fim: { type: 'string' }, duracao_s: { type: 'integer' }, resumo: { type: 'string' }, erro: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_ingest', { p_tipo: 'rotina_execucao', p_payload: a })) },
  { name: 'abacaxy_production_queue', description: 'Fila de produção por coluna (estilo Trello): pauta, produção, revisão humana, aprovados (prontos para publicar), agendados e publicados, com o responsável de cada vídeo.', inputSchema: { type: 'object', properties: { canal_id: { type: 'string' } } },
    run: async (a) => {
      const eps = ((ds(await rpc('abacaxi_read', {}), 'episodios')) || {}).episodios || [];
      const col = (e) => e.etapa <= 1 ? 'pauta' : e.etapa <= 7 ? 'producao' : e.etapa === 8 ? 'revisao_humana' : e.etapa === 9 ? 'aprovados' : e.etapa === 10 ? 'agendados' : 'publicados';
      const out = { pauta: [], producao: [], revisao_humana: [], aprovados: [], agendados: [], publicados: [] };
      eps.filter((e) => !a.canal_id || e.canal_id === a.canal_id).forEach((e) => out[col(e)].push({ id: e.id, canal_id: e.canal_id, titulo: e.titulo, etapa: e.etapa, etapa_label: e.etapa_label, responsavel: e.responsavel || null, revisao: e.revisao || null, travado: e.travado }));
      return tx(out);
    } },
  { name: 'abacaxy_move_video', description: 'Move um vídeo no fluxo de produção. Agentes podem mover entre as etapas 1-8 (8 = enviar para Revisão humana). Agente NUNCA aprova (etapa 9 é exclusiva de humano). Etapas 10 (agendado) e 11 (publicado) só para vídeos já aprovados — informe url_publica ao publicar. O banco recusa transições inválidas.',
    inputSchema: { type: 'object', required: ['video_id', 'etapa', 'ator'], properties: { video_id: { type: 'string' }, etapa: { type: 'integer', minimum: 1, maximum: 11 }, ator: { type: 'string', description: 'id do agente que está agindo' }, responsavel: { type: 'string' }, nota: { type: 'string' }, url_publica: { type: 'string' }, agendado_para: { type: 'string' }, data_publicacao: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_video_etapa', { p_payload: { ...a, ator_tipo: 'agente' } })) },
  { name: 'abacaxy_video_history', description: 'Histórico de movimentos/aprovações de um vídeo.', inputSchema: { type: 'object', required: ['video_id'], properties: { video_id: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_video_historico', { p_video: a.video_id })) },
  { name: 'abacaxy_log_activity', description: 'Registra uma atividade na linha do tempo (quem fez o quê).',
    inputSchema: { type: 'object', required: ['ator', 'mensagem'], properties: { ator: { type: 'string' }, tipo: { type: 'string' }, entidade: { type: 'string' }, entidade_id: { type: 'string' }, mensagem: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_ingest', { p_tipo: 'atividade', p_payload: a })) },
];

async function handle(msg) {
  const { id, method, params } = msg;
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  const err = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  if (method === 'initialize') return ok({ protocolVersion: (params && params.protocolVersion) || '2025-03-26', capabilities: { tools: {} }, serverInfo: SERVER, instructions: 'Abacaxy: central de canais dark. Leia com abacaxy_overview. Fluxo: produza (etapas 1-7), envie para revisão (8) com abacaxy_move_video; um humano aprova; publique só o que estiver em aprovados (abacaxy_production_queue) e registre com etapa 11 + url_publica. Escreva apenas eventos reais.' });
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: TOOLS.map(({ run, ...t }) => t) });
  if (method === 'tools/call') {
    const t = TOOLS.find((x) => x.name === params.name);
    if (!t) return err(-32602, 'ferramenta desconhecida');
    try { return ok(await t.run(params.arguments || {})); }
    catch (e) { return ok({ isError: true, content: [{ type: 'text', text: 'Erro: ' + e.message }] }); }
  }
  if (id === undefined) return null; // notificação
  return err(-32601, 'método não suportado');
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(405).json({ erro: 'use POST (JSON-RPC)', server: SERVER });
  if (req.method !== 'POST') return res.status(405).end();
  if (!env('INGEST_TOKEN') || !safeEqual(bearer(req), env('INGEST_TOKEN'))) return res.status(401).setHeader('WWW-Authenticate', 'Bearer').json({ erro: 'nao_autorizado' });
  const body = req.body;
  const batch = Array.isArray(body);
  const out = (await Promise.all((batch ? body : [body]).map(handle))).filter(Boolean);
  if (!out.length) return res.status(202).end();
  res.status(200).json(batch ? out : out[0]);
};

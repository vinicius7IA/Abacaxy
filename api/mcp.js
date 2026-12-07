// POST /api/mcp — servidor MCP (Streamable HTTP, JSON-RPC 2.0) do Abacaxy.
// O Muse conecta aqui com: URL https://<seu-dominio>/api/mcp + header Authorization: Bearer <INGEST_TOKEN>.
// Leitura = datasets do Supabase. Escrita = eventos REAIS (execuções, snapshots, rotinas) — nunca dados inventados.
const { env, bearer, safeEqual, rpc, salvarImagem } = require('./_lib');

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
      return tx({ atualizado_em: (all.datasets.meta || {}).updated_at, canais: canais.map((c) => ({ id: c.id, nome: c.nome, plataforma: c.plataforma, status: c.status_label, handle: c.handle || null, logo_url: c.logo_url || null, banner_url: c.banner_url || null, bloqueadores: c.bloqueadores || [] })), ultimo_snapshot: snaps[snaps.length - 1] || null, videos_por_etapa: etapas, metas: ((ds(all, 'metas') || {}).metas || []).map((m) => ({ id: m.id, titulo: m.titulo, atual: m.atual, alvo: m.alvo })), atividades_recentes: all.atividades.slice(0, 10) });
    } },
  { name: 'abacaxy_list_channels', description: 'Lista os canais com status, métricas e bloqueadores.', inputSchema: { type: 'object', properties: {} },
    run: async () => tx(((ds(await rpc('abacaxi_read', {}), 'canais')) || {}).canais || []) },
  { name: 'abacaxy_list_videos', description: 'Lista vídeos/episódios da produção. Filtro opcional por etapa (1-11) ou canal_id.', inputSchema: { type: 'object', properties: { etapa: { type: 'integer' }, canal_id: { type: 'string' } } },
    run: async (a) => tx((((ds(await rpc('abacaxi_read', {}), 'episodios')) || {}).episodios || []).filter((e) => (a.etapa == null || e.etapa === a.etapa) && (!a.canal_id || e.canal_id === a.canal_id)).map((e) => ({ id: e.id, canal_id: e.canal_id, numero: e.numero, titulo: e.titulo, formato: e.formato || 'longo', etapa: e.etapa, etapa_label: e.etapa_label, travado: e.travado, url_publica: e.url_publica, thumb_url: e.thumb_url || null, views: e.metricas && e.metricas.views }))) },
  { name: 'abacaxy_org_chart', description: 'Organograma da empresa Abacaxy: cargos, função, o que cada um entrega, a quem responde, equipe e regras. Passe cargo_id (ex.: editor, supervisor, roteirista-dobra) para ver só o seu cargo, seu chefe e sua equipe. Agentes rodam no Muse.',
    inputSchema: { type: 'object', properties: { cargo_id: { type: 'string' } } },
    run: async (a) => {
      const emp = ds(await rpc('abacaxi_read', {}), 'empresa') || {};
      const cargos = emp.cargos || [];
      if (!a.cargo_id) return tx({ regras_gerais: emp.regras_gerais, areas: emp.areas, cargos: cargos.map((c) => ({ id: c.id, titulo: c.titulo, area: c.area, chefe: c.chefe, fase: c.fase, agentes: c.agentes })) });
      const c = cargos.find((x) => x.id === a.cargo_id);
      if (!c) return tx({ erro: 'cargo não encontrado', cargos: cargos.map((x) => x.id) });
      return tx({ cargo: c, chefe: cargos.find((x) => x.id === c.chefe) || null, equipe: cargos.filter((x) => x.chefe === c.id), regras_gerais: emp.regras_gerais });
    } },
  { name: 'abacaxy_take_role', description: 'PRIMEIRA COISA que um agente novo faz: assume o seu cargo no organograma da Abacaxy. Registra você em Agentes e senta você na mesa do cargo no Escritório. Use um agente_id fixo e único (minúsculas e hífen, ex.: roteirista-dobra-muse) e use o MESMO id em abacaxy_report_agent_run. Veja os cargos em abacaxy_org_chart. liberar=true tira você do cargo.',
    inputSchema: { type: 'object', required: ['cargo_id', 'agente_id'], properties: { cargo_id: { type: 'string', description: 'id do cargo, ex.: supervisor, roteirista-dobra, editor' }, agente_id: { type: 'string' }, nome: { type: 'string', description: 'nome do agente como aparece no Escritório' }, especialidade: { type: 'string' }, objetivo: { type: 'string' }, horario: { type: 'string', description: 'HH:MM se roda em horário fixo' }, liberar: { type: 'boolean' } } },
    run: async (a) => tx(await rpc('abacaxi_assumir_cargo', { p_payload: a })) },
  { name: 'abacaxy_inbox', description: 'SUA CAIXA DE ENTRADA: tarefas que o Presidente (Vinícius) deu para você ou para o seu cargo e mensagens dele ainda sem resposta. Chame no começo de cada execução. Para cada tarefa: abacaxy_update_task (em_execucao ao começar, concluida/bloqueada ao terminar) e registre a execução com abacaxy_report_agent_run. Responda as mensagens com abacaxy_reply_president.',
    inputSchema: { type: 'object', required: ['agente_id'], properties: { agente_id: { type: 'string', description: 'o seu agente_id (o mesmo do abacaxy_take_role)' } } },
    run: async (a) => tx(await rpc('abacaxi_inbox', { p_agente: String(a.agente_id || '') })) },
  { name: 'abacaxy_update_task', description: 'Atualiza uma tarefa da sua caixa de entrada: status em_execucao, concluida ou bloqueada, com resumo do que foi feito (ou do bloqueio). Só fatos reais.',
    inputSchema: { type: 'object', required: ['id', 'agente_id', 'status'], properties: { id: { type: 'integer' }, agente_id: { type: 'string' }, status: { type: 'string', enum: ['em_execucao', 'concluida', 'bloqueada'] }, resumo: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_tarefa_atualizar', { p_payload: { id: a.id, status: a.status, resumo: a.resumo || null, ator: a.agente_id, ator_tipo: 'agente' } })) },
  { name: 'abacaxy_reply_president', description: 'Responde ao Presidente na conversa do Escritório (aparece no chat da sua sala). Curto, direto e só com fatos reais.',
    inputSchema: { type: 'object', required: ['agente_id', 'texto'], properties: { agente_id: { type: 'string' }, texto: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_agente_msg', { p_payload: { agente_id: a.agente_id, texto: a.texto, de: 'agente' } })) },
  { name: 'abacaxy_list_agents', description: 'Lista agentes e suas execuções registradas.', inputSchema: { type: 'object', properties: {} },
    run: async () => tx(((ds(await rpc('abacaxi_read', {}), 'agentes')) || {}).agentes || []) },
  { name: 'abacaxy_report_agent_run', description: 'Registra uma execução REAL de agente. Ao COMEÇAR uma tarefa envie resultado em_execucao (você aparece sentado trabalhando no Escritório); ao TERMINAR envie o mesmo id com concluido, parcial, falhou ou bloqueado e um resumo. Use o agente_id do abacaxy_take_role.',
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
      eps.filter((e) => !a.canal_id || e.canal_id === a.canal_id).forEach((e) => out[col(e)].push({ id: e.id, canal_id: e.canal_id, titulo: e.titulo, formato: e.formato || 'longo', thumb_url: e.thumb_url || null, video_revisao_url: e.video_revisao_url || null, etapa: e.etapa, etapa_label: e.etapa_label, responsavel: e.responsavel || null, revisao: e.revisao || null, travado: e.travado }));
      return tx(out);
    } },
  { name: 'abacaxy_move_video', description: 'Move um vídeo no fluxo de produção. Agentes podem mover entre as etapas 1-8 (8 = enviar para Revisão humana; exige video_revisao_url gravado antes, via abacaxy_add_video). Agente NUNCA aprova (etapa 9 é exclusiva de humano). Etapas 10 (agendado) e 11 (publicado) só para vídeos já aprovados — informe url_publica ao publicar. O banco recusa transições inválidas.',
    inputSchema: { type: 'object', required: ['video_id', 'etapa', 'ator'], properties: { video_id: { type: 'string' }, etapa: { type: 'integer', minimum: 1, maximum: 11 }, ator: { type: 'string', description: 'id do agente que está agindo' }, responsavel: { type: 'string' }, nota: { type: 'string' }, url_publica: { type: 'string' }, agendado_para: { type: 'string' }, data_publicacao: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_video_etapa', { p_payload: { ...a, ator_tipo: 'agente' } })) },
  { name: 'abacaxy_video_history', description: 'Histórico de movimentos/aprovações de um vídeo.', inputSchema: { type: 'object', required: ['video_id'], properties: { video_id: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_video_historico', { p_video: a.video_id })) },
  { name: 'abacaxy_update_channel', description: 'Atualiza o cadastro de um canal: nome, url, handle, instagram, logo_url, banner_url, status, status_label, descricao_curta, identidade (objeto, mesclado), bloqueadores, proximo_passo. Só dados reais. Métricas NÃO entram aqui (use abacaxy_report_metrics_snapshot). Para enviar a imagem em si use abacaxy_upload_image.',
    inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string', description: 'dobra | prima-rica | infantil-cristao | professor-historia' }, ator: { type: 'string' }, nome: { type: 'string' }, url: { type: 'string' }, handle: { type: 'string' }, instagram: { type: 'string' }, logo_url: { type: 'string' }, banner_url: { type: 'string' }, status: { type: 'string' }, status_label: { type: 'string' }, descricao_curta: { type: 'string' }, identidade: { type: 'object' }, bloqueadores: { type: 'array', items: { type: 'string' } }, proximo_passo: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_update_canal', { p_payload: { ator: 'agente', ...a } })) },
  { name: 'abacaxy_upload_image', description: 'Envia uma imagem para o Storage do Abacaxy e grava a URL no registro. Canal: canal_id + campo logo_url (quadrada) ou banner_url (2560x1440). Vídeo: video_id + campo thumb_url. Envie image_url (https público) OU image_base64 (PNG/JPG/WEBP/GIF, até 10 MB). Retorna a URL pública.',
    inputSchema: { type: 'object', required: ['campo'], properties: { canal_id: { type: 'string' }, video_id: { type: 'string' }, campo: { type: 'string', enum: ['logo_url', 'banner_url', 'thumb_url'] }, image_url: { type: 'string' }, image_base64: { type: 'string' }, ator: { type: 'string' } } },
    run: async (a) => tx(await salvarImagem(a, a.ator || 'agente')) },
  { name: 'abacaxy_add_video', description: 'Coloca um vídeo NOVO na fila de produção (longo, short, reel ou trailer), entre as etapas 1 e 8. Também atualiza cadastro de vídeo existente (titulo, formato, thumb_url, video_revisao_url, data_prevista, duracao_segundos, observacoes, responsavel) — para mudar etapa use abacaxy_move_video. ANTES de mandar para Revisão humana: suba o vídeo final (a versão -upload.mp4, a mesma que vai ao ar) no YouTube como NÃO LISTADO e grave o link em video_revisao_url — sem esse link o banco recusa a etapa 8. id: minúsculas e hífen, ex.: dobra-short1-ep02.',
    inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, canal_id: { type: 'string' }, titulo: { type: 'string' }, formato: { type: 'string', enum: ['longo', 'short', 'reel', 'trailer'] }, etapa: { type: 'integer', minimum: 1, maximum: 8 }, numero: { type: 'integer' }, thumb_url: { type: 'string' }, video_revisao_url: { type: 'string', description: 'link https do vídeo final para o humano assistir e aprovar (YouTube Não listado)' }, data_prevista: { type: 'string' }, duracao_segundos: { type: 'integer' }, responsavel: { type: 'string' }, observacoes: { type: 'array', items: { type: 'string' } }, ator: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_upsert_video', { p_payload: { ator: 'agente', ...a } })) },
  { name: 'abacaxy_finance_summary', description: 'Financeiro real: lançamentos de receita e despesa (R$), totais do mês atual e dos últimos 12 meses, por categoria e por canal. Sem lançamento = sem valor (nunca estimado).', inputSchema: { type: 'object', properties: { meses: { type: 'integer', description: 'janela em meses (padrão 12)' } } },
    run: async (a) => {
      const fin = (await rpc('abacaxi_read', {})).financeiro || [];
      const n = a.meses || 12; const lim = new Date(); lim.setMonth(lim.getMonth() - n + 1); const ini = lim.toISOString().slice(0, 7);
      const mes = {}, cat = {}, canal = {};
      fin.filter((f) => f.data.slice(0, 7) >= ini).forEach((f) => {
        const k = f.data.slice(0, 7), s = f.tipo === 'receita' ? 1 : -1;
        mes[k] = mes[k] || { receita: 0, despesa: 0 }; mes[k][f.tipo] += f.valor;
        cat[f.categoria] = (cat[f.categoria] || 0) + s * f.valor; const c = f.canal_id || 'geral'; canal[c] = (canal[c] || 0) + s * f.valor;
      });
      return tx({ moeda: 'BRL', meses: mes, saldo_por_categoria: cat, saldo_por_canal: canal, lancamentos: fin.slice(0, 50) });
    } },
  { name: 'abacaxy_add_transaction', description: 'Registra um lançamento financeiro REAL (receita ou despesa) com valor em reais. Só valores com comprovante/fonte — nunca estimativas como realizado (use status previsto). Informe id para editar.',
    inputSchema: { type: 'object', required: ['data', 'tipo', 'descricao', 'valor'], properties: { id: { type: 'string' }, data: { type: 'string', description: 'YYYY-MM-DD' }, tipo: { type: 'string', enum: ['receita', 'despesa'] }, categoria: { type: 'string', description: 'ex.: adsense, afiliados, ferramentas, ia, voz, infraestrutura, freelancer, anuncios, outros' }, canal_id: { type: 'string' }, descricao: { type: 'string' }, valor: { type: 'number' }, recorrencia: { type: 'string', enum: ['nenhuma', 'mensal', 'anual'] }, status: { type: 'string', enum: ['previsto', 'realizado'] }, fonte: { type: 'string' }, ator: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_fin_lancar', { p_payload: { ...a, ator: a.ator || 'agente', ator_tipo: 'agente' } })) },
  { name: 'abacaxy_comment_video', description: 'Comenta no cartão de um vídeo da fila (aparece no detalhe do cartão, estilo Trello).', inputSchema: { type: 'object', required: ['video_id', 'texto'], properties: { video_id: { type: 'string' }, texto: { type: 'string' }, ator: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_video_comentar', { p_payload: { video_id: a.video_id, texto: a.texto, ator: a.ator || 'agente', ator_tipo: 'agente' } })) },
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

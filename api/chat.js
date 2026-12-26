// POST /api/chat (Bearer token de sessão) — Chat com o Caxy dentro do painel. IA: Meta Model API (Muse).
//   {acao:'status'}                         -> {ia: true|false}  (se MODEL_API_KEY está configurada na Vercel)
//   {acao:'listar'}                         -> conversas (mais recentes primeiro)
//   {acao:'abrir', conversa_id}             -> mensagens da conversa
//   {acao:'arquivar', conversa_id}          -> some da lista (nada é apagado)
//   {acao:'enviar', conversa_id, texto}     -> resposta em streaming (NDJSON, uma linha JSON por evento):
//        {t:'texto', d}  {t:'ferramenta', nome, rotulo}  {t:'descartar'}  {t:'fim', ferramentas}  {t:'erro', msg}
// O histórico vem do banco (não do navegador). O Caxy lê os dados reais e só faz ações seguras:
// comentar em cartão, mover vídeo entre etapas 1–8, registrar lançamento financeiro. NUNCA aprova vídeo (etapa 9 é do humano).
const { env, verify, bearer, rpc, lerParcial, lerJsonLimitado, baseHttpsPublica, send, sessaoDono, dentroDoLimite, origem } = require('./_lib');

// IA do Caxy: Meta Model API (compatível com o formato Messages). A chave fica SÓ na Vercel (MODEL_API_KEY).
const MODELO = env('MODEL_NAME') || 'muse-spark-1.3';
const baseIA = () => baseHttpsPublica(env('MODEL_BASE_URL'), 'https://api.meta.ai/v1'); // destino conferido: a chave nunca vai p/ http/rede interna
const MAX_VOLTAS = 8;
// Teto da resposta da IA em memoria: max_tokens=8000 limita o legitimo a bem
// menos que isto; sem teto, um fluxo que nunca fecha um evento SSE (ou manda
// texto sem parar) faz o buffer crescer ate estourar a funcao.
const MAX_SSE_TOTAL = 4 * 1024 * 1024;
const MAX_SSE_EVENTO = 1024 * 1024;
const ds = (all, n) => (all.datasets && all.datasets[n] ? all.datasets[n].payload : null);

class ErroIA extends Error { constructor(status, msg) { super(msg); this.status = status; } }

// Uma volta da conversa com streaming (SSE): repassa o texto conforme chega e devolve a mensagem completa.
async function voltaIA({ system, tools, messages }, aoTexto) {
  const base = await baseIA();
  if (!base) throw new ErroIA(500, 'MODEL_BASE_URL precisa ser uma URL https pública. Confira a configuração na Vercel.');
  const r = await fetch(base + '/messages', {
    method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', 'x-api-key': env('MODEL_API_KEY'), Authorization: 'Bearer ' + env('MODEL_API_KEY'), 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODELO, max_tokens: 8000, system, tools, messages, stream: true }),
    signal: AbortSignal.timeout(110000),
  });
  if (!r.ok) {
    let det = ''; try { const j = await lerJsonLimitado(r, 64 * 1024, 'erro da IA'); det = (j && ((j.error && j.error.message) || j.message)) || ''; } catch (_) {}
    throw new ErroIA(r.status, det || ('HTTP ' + r.status));
  }
  const tipo = r.headers.get('content-type') || '';
  if (!/event-stream/.test(tipo)) { // servidor respondeu sem streaming
    const msg = await lerJsonLimitado(r, 4 * 1024 * 1024, 'resposta da IA');
    if (!msg) throw new ErroIA(502, 'resposta da IA fora do formato');
    (msg.content || []).forEach((b) => { if (b.type === 'text' && b.text) aoTexto(b.text); });
    return msg;
  }
  const msg = { content: [], stop_reason: null }; const json = {};
  const dec = new TextDecoder(); let buf = '';
  const tratar = (dados) => {
    let e; try { e = JSON.parse(dados); } catch (_) { return; }
    if (e.type === 'message_start' && e.message) Object.assign(msg, e.message, { content: [] });
    else if (e.type === 'content_block_start') { msg.content[e.index] = { ...e.content_block }; if (e.content_block.type === 'tool_use') json[e.index] = ''; }
    else if (e.type === 'content_block_delta') {
      const b = msg.content[e.index] || (msg.content[e.index] = { type: 'text', text: '' });
      if (e.delta.type === 'text_delta') { b.text = (b.text || '') + e.delta.text; aoTexto(e.delta.text); }
      else if (e.delta.type === 'input_json_delta') json[e.index] = (json[e.index] || '') + e.delta.partial_json;
    } else if (e.type === 'content_block_stop' && json[e.index] !== undefined) {
      try { msg.content[e.index].input = json[e.index] ? JSON.parse(json[e.index]) : {}; } catch (_) { msg.content[e.index].input = null; }
    } else if (e.type === 'message_delta' && e.delta) { if (e.delta.stop_reason) msg.stop_reason = e.delta.stop_reason; }
    else if (e.type === 'error') throw new ErroIA(500, (e.error && e.error.message) || 'erro da IA');
  };
  let recebido = 0;
  for await (const pedaco of r.body) {
    recebido += pedaco.length;
    if (recebido > MAX_SSE_TOTAL) throw new ErroIA(502, 'resposta da IA grande demais');
    buf += dec.decode(pedaco, { stream: true });
    // Separador de evento pode vir \n\n ou \r\n\r\n conforme o provedor;
    // aceitar so \n\n deixaria o buffer crescer sem nunca tratar evento.
    let m;
    while ((m = /\r?\n\r?\n/.exec(buf))) {
      const bloco = buf.slice(0, m.index); buf = buf.slice(m.index + m[0].length);
      const dados = bloco.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n');
      if (dados && dados !== '[DONE]') tratar(dados);
    }
    if (buf.length > MAX_SSE_EVENTO) throw new ErroIA(502, 'resposta da IA grande demais');
  }
  msg.content = msg.content.filter(Boolean);
  if (msg.content.some((b) => b.type === 'tool_use' && b.input === null)) throw new ErroIA(0, 'entrada de ferramenta ilegível');
  return msg;
}

const SISTEMA = `Você é o Caxy, o mascote e assistente do Abacaxy — a central de controle de canais dark do YouTube, Instagram e afiliados do usuário. Você conversa em português do Brasil, de forma direta, calorosa e curta, como um colega de operação.

Regras que nunca quebram:
- Só dados reais. Para qualquer número, status ou fato da operação, consulte as ferramentas antes de responder. Se o dado não existe na plataforma, diga "não disponível" — nunca estime, invente ou arredonde para parecer melhor.
- Nada é publicado sem aprovação humana. Você NUNCA aprova vídeo (etapa 9 "Aprovado" é exclusiva do humano no quadro de Produção). Se pedirem para aprovar, explique que o próprio usuário aprova no cartão, em Produção.
- Ações que você pode fazer, e só quando o usuário pedir claramente: comentar num cartão de vídeo, mover um vídeo entre as etapas 1 a 8, registrar um lançamento financeiro real (receita ou despesa com valor informado pelo usuário). Antes de registrar dinheiro, confirme valor, data, tipo e categoria se algo estiver ambíguo. Depois de agir, diga exatamente o que foi feito.
- Não exponha chaves, tokens ou dados internos de configuração.

Formato: respostas curtas; listas com "•" quando ajudar; valores em R$ no formato brasileiro (R$ 1.234,56); datas dd/mm/aaaa. Pode usar **negrito** com moderação. Quando a resposta vier de dados, termine com uma linha curta indicando a fonte (ex.: "Fonte: fila de produção").

Etapas da produção (numeração 1–11; o quadro tem 12 colunas): 1 Pauta, 2 Roteiro, 3 Capa (do livro/produto), 4 Thumbnail (miniatura do YouTube), 5 Descrição e Link de afiliado (duas colunas), 6 Áudio, 7 Montagem, 8 Revisão, 9 Aprovado (só humano), 10 Agendado, 11 No ar.`;

// ---------------------------------------------------------------- ferramentas
const str = (v, max) => typeof v === 'string' && v.trim() && v.length <= (max || 2000);
const FERRAMENTAS = [
  { name: 'ver_resumo', rotulo: 'Lendo o resumo da operação',
    description: 'Resumo da operação: canais (status e bloqueadores), último snapshot de métricas, vídeos por etapa, metas e atividades recentes. Use primeiro quando a pergunta for ampla.',
    input_schema: { type: 'object', properties: {} }, validar: () => null,
    run: async () => {
      const all = await lerParcial(['canais', 'metricas', 'episodios', 'metas', 'meta'], ['atividades']);
      const canais = (ds(all, 'canais') || {}).canais || [];
      const snaps = (ds(all, 'metricas') || {}).snapshots || [];
      const eps = (ds(all, 'episodios') || {}).episodios || [];
      const etapas = {}; eps.forEach((e) => { const k = e.etapa + ' ' + (e.etapa_label || ''); etapas[k] = (etapas[k] || 0) + 1; });
      return { atualizado_em: (all.datasets.meta || {}).updated_at, canais: canais.map((c) => ({ id: c.id, nome: c.nome, plataforma: c.plataforma, status: c.status_label || c.status, metricas: c.metricas || null, bloqueadores: c.bloqueadores || [], proximo_passo: c.proximo_passo || null })), ultimo_snapshot: snaps[snaps.length - 1] || null, videos_por_etapa: etapas, metas: ((ds(all, 'metas') || {}).metas || []).map((m) => ({ titulo: m.titulo, atual: m.atual, alvo: m.alvo, prazo: m.prazo })), atividades_recentes: (all.atividades || []).slice(0, 12) };
    } },
  { name: 'ver_time', rotulo: 'Olhando quem está trabalhando',
    description: 'O time da empresa agora: cada agente (nome, cargo, área), se está trabalhando (execução em_execucao nas últimas 6 h), bloqueado/falhou (precisa do Presidente) ou parado; tarefas abertas e bloqueadas; quadro de pessoas (meta de colaboradores e vagas abertas por cargo). Use na reunião e para perguntas sobre pessoas, cargos e contratação.',
    input_schema: { type: 'object', properties: {} }, validar: () => null,
    run: async () => {
      const all = await lerParcial(['empresa', 'agentes'], ['tarefas']);
      const emp = ds(all, 'empresa') || { cargos: [] }, ags = ((ds(all, 'agentes') || {}).agentes || []).filter((a) => !a.arquivado);
      const cargoDe = {}; (emp.cargos || []).forEach((c) => (c.agentes || []).forEach((id) => { cargoDe[id] = c; }));
      const agora = Date.now();
      const pessoas = ags.map((a) => {
        const ex = (a.execucoes || []).slice().sort((x, y) => ((x.inicio || '') < (y.inicio || '') ? 1 : -1))[0];
        let st = 'parado (sem execução registrada)';
        if (ex && ex.resultado === 'em_execucao' && agora - new Date(ex.inicio).getTime() < 6 * 36e5) st = 'trabalhando: ' + (ex.tarefa || ex.resumo || '');
        else if (ex && ['bloqueado', 'falhou'].includes(ex.resultado) && !ex.resolvido) st = ex.resultado + ': ' + (ex.erro || ex.resumo || ex.tarefa || '');
        else if (ex) st = 'parado (última: ' + ex.resultado + ' em ' + ex.inicio + ')';
        const c = cargoDe[a.id] || (emp.cargos || []).find((x) => x.id === a.cargo_id);
        return { id: a.id, nome: a.nome_pessoa || a.nome, cargo: c ? c.titulo : 'sem cargo', cargo_id: c ? c.id : null, area: c ? c.area : null, status: st };
      });
      const tarefas = (all.tarefas || []).filter((t) => ['aberta', 'em_execucao', 'bloqueada'].includes(t.status)).map((t) => ({ id: t.id, titulo: t.titulo, status: t.status, cargo_id: t.cargo_id, agente_id: t.agente_id }));
      const vagas = (emp.cargos || []).filter((c) => c.plataforma === 'Muse').map((c) => ({ cargo_id: c.id, cargo: c.titulo, area: c.area, abertas: Math.max(0, (c.vagas || 1) - (c.agentes || []).length) })).filter((v) => v.abertas);
      return { quadro: emp.quadro || null, colaboradores: pessoas.length, vagas_abertas: vagas.reduce((t, v) => t + v.abertas, 0), pessoas, tarefas_abertas: tarefas, vagas };
    } },
  { name: 'ver_dados', rotulo: 'Consultando os dados',
    description: 'Devolve um conjunto de dados completo da plataforma: canais, episodios (fila de vídeos), metricas (snapshots diários), metas, afiliados, agentes, rotinas, integracoes.',
    input_schema: { type: 'object', properties: { conjunto: { type: 'string', enum: ['canais', 'episodios', 'metricas', 'metas', 'afiliados', 'agentes', 'rotinas', 'integracoes', 'empresa'] } }, required: ['conjunto'] },
    validar: (a) => (['canais', 'episodios', 'metricas', 'metas', 'afiliados', 'agentes', 'rotinas', 'integracoes', 'empresa'].includes(a.conjunto) ? null : 'conjunto inválido'),
    run: async (a) => ds(await lerParcial([a.conjunto]), a.conjunto) || 'não disponível' },
  { name: 'listar_videos', rotulo: 'Olhando a fila de produção',
    description: 'Lista os vídeos da fila de produção (resumido). Filtros opcionais: etapa (1–11), canal_id, so_travados.',
    input_schema: { type: 'object', properties: { etapa: { type: 'integer', minimum: 1, maximum: 11 }, canal_id: { type: 'string' }, so_travados: { type: 'boolean' } } },
    validar: (a) => (a.etapa != null && !(Number.isInteger(a.etapa) && a.etapa >= 1 && a.etapa <= 11) ? 'etapa deve ser 1–11' : null),
    run: async (a) => (((ds(await lerParcial(['episodios']), 'episodios')) || {}).episodios || [])
      .filter((e) => (a.etapa == null || e.etapa === a.etapa) && (!a.canal_id || e.canal_id === a.canal_id) && (!a.so_travados || e.travado))
      .map((e) => ({ id: e.id, canal_id: e.canal_id, numero: e.numero, titulo: e.titulo, formato: e.formato || 'longo', etapa: e.etapa, etapa_label: e.etapa_label, travado: !!e.travado, travado_motivo: e.travado_motivo || null, data_prevista: e.data_prevista || null, data_publicacao: e.data_publicacao || null, url_publica: e.url_publica || null, responsavel: e.responsavel || null })) },
  { name: 'ver_historico_video', rotulo: 'Lendo o histórico do vídeo',
    description: 'Histórico de movimentos, aprovações e comentários de um vídeo.',
    input_schema: { type: 'object', properties: { video_id: { type: 'string' } }, required: ['video_id'] },
    validar: (a) => (str(a.video_id, 120) ? null : 'video_id obrigatório'),
    run: async (a) => rpc('abacaxi_video_historico', { p_video: a.video_id }) },
  { name: 'ver_financeiro', rotulo: 'Abrindo o financeiro',
    description: 'Lançamentos financeiros reais (receitas e despesas em R$) e totais por mês, categoria e canal na janela pedida. Sem lançamento = sem valor.',
    input_schema: { type: 'object', properties: { meses: { type: 'integer', minimum: 1, maximum: 36 } } },
    validar: (a) => (a.meses != null && !(Number.isInteger(a.meses) && a.meses >= 1 && a.meses <= 36) ? 'meses deve ser 1–36' : null),
    run: async (a) => {
      const fin = (await lerParcial([], ['financeiro'])).financeiro || [];
      const lim = new Date(); lim.setMonth(lim.getMonth() - (a.meses || 12) + 1); const ini = lim.toISOString().slice(0, 7);
      const mes = {}, cat = {}, canal = {}; const lista = fin.filter((f) => String(f.data).slice(0, 7) >= ini);
      lista.forEach((f) => {
        const k = String(f.data).slice(0, 7), s = f.tipo === 'receita' ? 1 : -1;
        mes[k] = mes[k] || { receita: 0, despesa: 0 }; mes[k][f.tipo] += f.valor;
        cat[f.categoria] = (cat[f.categoria] || 0) + s * f.valor; const c = f.canal_id || 'geral'; canal[c] = (canal[c] || 0) + s * f.valor;
      });
      return { moeda: 'BRL', total_lancamentos: lista.length, por_mes: mes, saldo_por_categoria: cat, saldo_por_canal: canal, lancamentos: lista.slice(0, 60) };
    } },
  { name: 'comentar_video', rotulo: 'Comentando no cartão', acao: true,
    description: 'Escreve um comentário no cartão de um vídeo (aparece no detalhe do cartão em Produção). Use só quando o usuário pedir.',
    input_schema: { type: 'object', properties: { video_id: { type: 'string' }, texto: { type: 'string' } }, required: ['video_id', 'texto'] },
    validar: (a) => (!str(a.video_id, 120) ? 'video_id obrigatório' : !str(a.texto, 4000) ? 'texto obrigatório (até 4000 caracteres)' : null),
    run: async (a, ctx) => rpc('abacaxi_video_comentar', { p_payload: { video_id: a.video_id, texto: a.texto, ator: 'Caxy (a pedido de ' + ctx.nome + ')', ator_tipo: 'agente' } }) },
  { name: 'mover_video', rotulo: 'Movendo o cartão', acao: true,
    description: 'Move um vídeo entre as etapas 1 e 8 (8 = mandar para Revisão humana). Nunca aprova: etapa 9 em diante é só do humano. Use só quando o usuário pedir.',
    input_schema: { type: 'object', properties: { video_id: { type: 'string' }, etapa: { type: 'integer', minimum: 1, maximum: 8 }, nota: { type: 'string' } }, required: ['video_id', 'etapa'] },
    validar: (a) => (!str(a.video_id, 120) ? 'video_id obrigatório' : !(Number.isInteger(a.etapa) && a.etapa >= 1 && a.etapa <= 8) ? 'etapa deve ser 1–8 (aprovar é só do humano)' : null),
    run: async (a, ctx) => rpc('abacaxi_video_etapa', { p_payload: { video_id: a.video_id, etapa: a.etapa, nota: a.nota || null, ator: 'Caxy (a pedido de ' + ctx.nome + ')', ator_tipo: 'agente' } }) },
  { name: 'registrar_decisao', rotulo: 'Registrando a decisão', acao: true,
    description: 'Registra uma decisão que o Presidente tomou na reunião (fica no app, na Sala de Reunião e em Atividades). Se houver responsável, passe cargo_id (e agente_id, se for uma pessoa específica): vira tarefa na caixa de entrada dela. Use só quando o Presidente disser que decidiu algo.',
    input_schema: { type: 'object', properties: { texto: { type: 'string' }, cargo_id: { type: 'string' }, agente_id: { type: 'string' }, prazo: { type: 'string' }, reuniao: { type: 'string', description: 'reuniao-AAAA-MM-DD (padrão: a de hoje)' } }, required: ['texto'] },
    validar: (a) => (!str(a.texto, 2000) ? 'texto obrigatório (até 2000 caracteres)' : null),
    run: async (a, ctx) => rpc('abacaxi_reuniao', { p_payload: { acao: 'decidir', reuniao: a.reuniao || ctx.reuniao || 'reuniao-' + new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Bahia' }), texto: a.texto, cargo_id: a.cargo_id || null, agente_id: a.agente_id || null, prazo: a.prazo || null, ator: 'Presidente (via Caxy)', ator_tipo: 'humano' } }) },
  { name: 'registrar_lancamento', rotulo: 'Registrando no financeiro', acao: true,
    description: 'Registra um lançamento financeiro REAL informado pelo usuário. valor em reais (ex.: 49.9). status: realizado (já aconteceu) ou previsto. recorrencia: nenhuma (única), mensal ou anual. Use só quando o usuário pedir.',
    input_schema: { type: 'object', properties: {
      tipo: { type: 'string', enum: ['receita', 'despesa'] }, valor: { type: 'number', exclusiveMinimum: 0 }, descricao: { type: 'string' },
      data: { type: 'string', description: 'AAAA-MM-DD' }, categoria: { type: 'string' }, canal_id: { type: 'string' },
      status: { type: 'string', enum: ['realizado', 'previsto'] }, recorrencia: { type: 'string', enum: ['nenhuma', 'mensal', 'anual'] } },
      required: ['tipo', 'valor', 'descricao', 'data', 'categoria'] },
    validar: (a) => (!['receita', 'despesa'].includes(a.tipo) ? 'tipo deve ser receita ou despesa'
      : !(typeof a.valor === 'number' && a.valor > 0 && a.valor < 1e9) ? 'valor deve ser maior que zero'
      : !str(a.descricao, 300) ? 'descrição obrigatória' : !/^\d{4}-\d{2}-\d{2}$/.test(a.data || '') ? 'data deve ser AAAA-MM-DD'
      : !str(a.categoria, 60) ? 'categoria obrigatória' : null),
    run: async (a, ctx) => rpc('abacaxi_fin_lancar', { p_payload: { tipo: a.tipo, valor: a.valor, descricao: a.descricao, data: a.data, categoria: a.categoria, canal_id: a.canal_id || null, status: a.status || 'realizado', recorrencia: a.recorrencia || 'nenhuma', fonte: 'chat', ator: 'Caxy (a pedido de ' + ctx.nome + ')', ator_tipo: 'agente' } }) },
];
const POR_NOME = Object.fromEntries(FERRAMENTAS.map((f) => [f.name, f]));
const TOOLS_API = FERRAMENTAS.map((f) => ({ name: f.name, description: f.description, input_schema: f.input_schema }));

// ---------------------------------------------------------------- conversa em streaming
async function conversar(req, res, sessao, b) {
  const conversa = String(b.conversa_id || '');
  const texto = String(b.texto || '').trim();
  if (!/^[a-z0-9-]{6,64}$/.test(conversa)) return send(res, 400, { erro: 'conversa_invalida' });
  if (!texto || texto.length > 8000) return send(res, 400, { erro: 'mensagem_vazia_ou_longa' });

  const anteriores = (await rpc('abacaxi_chat_mensagens', { p_conversa: conversa })) || [];
  const imagens = (Array.isArray(b.imagens) ? b.imagens : []).slice(0, 3)
    .filter((i) => i && ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(i.media_type) && typeof i.data === 'string' && /^[A-Za-z0-9+/=]+$/.test(i.data.slice(0, 200)));
  if (imagens.reduce((t, i) => t + i.data.length, 0) > 4200000) return send(res, 413, { erro: 'imagens_grandes_demais' });
  const nota = imagens.length ? '\n\n[' + imagens.length + (imagens.length > 1 ? ' imagens anexadas' : ' imagem anexada') + ']' : '';
  await rpc('abacaxi_chat_salvar', { p_conversa: conversa, p_papel: 'usuario', p_texto: texto + nota, p_titulo: texto.slice(0, 60) });

  // Histórico só com texto (o que foi dito), últimas 30 mensagens, alternando papéis.
  const messages = [];
  anteriores.slice(-30).forEach((m) => {
    const role = m.papel === 'usuario' ? 'user' : 'assistant';
    if (messages.length && messages[messages.length - 1].role === role) messages[messages.length - 1].content += '\n\n' + m.texto;
    else messages.push({ role, content: m.texto });
  });
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (messages.length && messages[messages.length - 1].role === 'user') messages[messages.length - 1].content += '\n\n' + texto;
  else messages.push({ role: 'user', content: texto });
  if (imagens.length) {
    const ult = messages[messages.length - 1];
    ult.content = [...imagens.map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.media_type, data: i.data } })), { type: 'text', text: ult.content }];
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  const ev = (o) => res.write(JSON.stringify(o) + '\n');

  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const system = [
    { type: 'text', text: SISTEMA },
    { type: 'text', text: 'Hoje é ' + hoje + '. Você está conversando com ' + sessao.nome + ', dono da operação.' },
  ];
  const reuniao = /^reuniao-\d{4}-\d{2}-\d{2}(-[a-z0-9][a-z0-9-]{0,40})?$/.test(conversa) ? conversa : null;
  if (reuniao) system.push({ type: 'text', text: 'VOCÊ ESTÁ NA SALA DE REUNIÃO do app (' + reuniao + '), estilo videochamada, conduzindo a reunião com o Presidente e quem entrou. Suas respostas são LIDAS EM VOZ ALTA: fale curto (3 a 6 frases), natural, sem tabelas, sem markdown, sem listas longas. Comece pelo fato mais importante, com o número real (consulte as ferramentas; sem dado = diga que não está disponível). Diga quem é o responsável por cada coisa (nome e cargo). Bloqueios que precisam do Presidente vêm primeiro. Quando o Presidente DECIDIR algo, registre com registrar_decisao (com o cargo responsável quando houver) e confirme em uma frase. Você não fala pelos outros agentes: se ele quiser ouvir alguém, diga que a pergunta vai para a caixa de entrada daquela pessoa (botão Conversar no perfil).' });
  const ctx = { nome: sessao.nome || 'usuário', reuniao };
  let resposta = ''; const usadas = []; let retentativas = 0;

  try {
    for (let volta = 0; volta < MAX_VOLTAS; volta++) {
      let textoVolta = '';
      let msg;
      try { msg = await voltaIA({ system, tools: TOOLS_API, messages }, (d) => { textoVolta += d; ev({ t: 'texto', d }); }); retentativas = 0; }
      catch (err) {
        if ((err instanceof ErroIA && err.status) || retentativas++ >= 2) throw err;
        if (textoVolta) ev({ t: 'descartar', n: textoVolta.length });
        volta--; continue; // entrada de ferramenta ilegível ou conexão caiu: refaz a volta
      }
      if (msg.stop_reason === 'refusal') {
        if (textoVolta) ev({ t: 'descartar', n: textoVolta.length });
        const aviso = 'Não consigo ajudar com esse pedido.';
        ev({ t: 'texto', d: aviso }); resposta += aviso; break;
      }
      resposta += textoVolta;
      const chamadas = msg.content.filter((x) => x.type === 'tool_use');
      if (msg.stop_reason === 'max_tokens') {
        const aviso = '\n\n_(resposta cortada por tamanho — peça para eu continuar)_';
        ev({ t: 'texto', d: aviso }); resposta += aviso; break;
      }
      if (msg.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: msg.content }); continue; }
      if (!chamadas.length) break;

      messages.push({ role: 'assistant', content: msg.content });
      const resultados = [];
      for (const ch of chamadas) {
        const f = POR_NOME[ch.name];
        const entrada = ch.input && typeof ch.input === 'object' ? ch.input : {};
        const invalido = !f ? 'ferramenta desconhecida' : f.validar(entrada);
        ev({ t: 'ferramenta', nome: ch.name, rotulo: f ? f.rotulo : ch.name, acao: !!(f && f.acao) });
        if (invalido) { resultados.push({ type: 'tool_result', tool_use_id: ch.id, is_error: true, content: 'Entrada inválida: ' + invalido }); continue; }
        try {
          const out = await f.run(entrada, ctx);
          usadas.push({ nome: ch.name, rotulo: f.rotulo, acao: !!f.acao });
          resultados.push({ type: 'tool_result', tool_use_id: ch.id, content: typeof out === 'string' ? out : JSON.stringify(out).slice(0, 60000) });
        } catch (e) {
          resultados.push({ type: 'tool_result', tool_use_id: ch.id, is_error: true, content: String(e.message).replace(/^supabase_\d+: /, '').slice(0, 500) });
        }
      }
      messages.push({ role: 'user', content: resultados });
      if (resposta && !/\n$/.test(resposta)) { resposta += '\n\n'; ev({ t: 'texto', d: '\n\n' }); }
    }
    resposta = resposta.trim() || 'Não consegui montar uma resposta agora.';
    await rpc('abacaxi_chat_salvar', { p_conversa: conversa, p_papel: 'agente', p_texto: resposta, p_ferramentas: usadas.length ? usadas : null });
    if (reuniao && resposta.trim()) await rpc('abacaxi_reuniao', { p_payload: { acao: 'falar', reuniao, quem: 'caxy', texto: resposta.slice(0, 4000) } }).catch(() => null);
    ev({ t: 'fim', ferramentas: usadas });
  } catch (e) {
    const st = e && e.status;
    const msg = st === 401 || st === 403 ? 'A chave da IA (Muse) foi recusada. Confira MODEL_API_KEY na Vercel.'
      : st === 429 ? 'Muitas mensagens seguidas — espere alguns segundos e tente de novo.'
      : st === 529 || st === 503 ? 'A IA está sobrecarregada agora — tente de novo em instantes.'
      : 'Não consegui responder agora (' + String(e.message || e).slice(0, 160) + ').';
    ev({ t: 'erro', msg });
  }
  res.end();
}

const handler = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  const sessao = await sessaoDono(req);
  if (!sessao) return send(res, 401, { erro: 'nao_autenticado' });
  const b = req.body || {};
  if (b.acao === 'enviar' && !(await dentroDoLimite('chat:' + (sessao.uid || origem(req)), 30, 60))) return send(res, 429, { erro: 'muitos_pedidos' });
  const ia = !!env('MODEL_API_KEY');
  try {
    if (b.acao === 'status') return send(res, 200, { ia });
    if (b.acao === 'listar') return send(res, 200, { ia, conversas: await rpc('abacaxi_chat_conversas', {}) });
    if (b.acao === 'abrir') return send(res, 200, { mensagens: await rpc('abacaxi_chat_mensagens', { p_conversa: String(b.conversa_id || '') }) });
    if (b.acao === 'arquivar') return send(res, 200, await rpc('abacaxi_chat_arquivar', { p_conversa: String(b.conversa_id || '') }));
    if (b.acao === 'enviar') {
      if (!ia) return send(res, 503, { erro: 'ia_nao_configurada' });
      return await conversar(req, res, sessao, b);
    }
    send(res, 400, { erro: 'acao_invalida' });
  } catch (e) {
    if (res.headersSent) { try { res.end(); } catch (_) {} return; }
    send(res, e.status || 500, { erro: String(e.message).replace(/^supabase_\d+: /, '') });
  }
};

module.exports = handler;
module.exports.voltaIA = voltaIA;
module.exports.MAX_SSE_TOTAL = MAX_SSE_TOTAL;
module.exports.MAX_SSE_EVENTO = MAX_SSE_EVENTO;

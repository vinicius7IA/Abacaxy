// POST /api/mcp — servidor MCP (Streamable HTTP, JSON-RPC 2.0) do Abacaxy.
// O Muse conecta aqui com: URL https://<seu-dominio>/api/mcp + header Authorization: Bearer <INGEST_TOKEN>.
// Leitura = datasets do Supabase. Escrita = eventos REAIS (execuções, snapshots, rotinas) — nunca dados inventados.
const { env, bearer, safeEqual, rpc, salvarImagem, origem, dentroDoLimite } = require('./_lib');
const { despachar } = require('./_push');

const SERVER = { name: 'abacaxy', version: '2.0.0' };
// 12 etapas ÚNICAS (nenhuma combina duas coisas). `etapa` = posição 1–12 = coluna do quadro. Cada uma tem campo, status, responsável e critério de pronto;
// o cartão só avança quando a etapa de onde sai está 100% concluída (o banco recusa o contrário e diz o que falta).
const FASES = ['pauta', 'roteiro', 'capa', 'thumbnail', 'descricao', 'afiliado', 'audio', 'montagem', 'revisao', 'aprovado', 'agendado', 'no_ar'];
const FASE_NOMES = ['Pauta', 'Roteiro', 'Capa', 'Thumbnail', 'Descrição', 'Link de afiliado', 'Áudio', 'Montagem', 'Revisão', 'Aprovado', 'Agendado', 'No ar'];
const ETAPAS = [
  { etapa: 1, fase: 'pauta', nome: 'Pauta', responsavel: 'pauteiro', campo: 'producao.pauta', pronto_quando: 'entrega pronta com o texto da pauta (mín. 20 caracteres)' },
  { etapa: 2, fase: 'roteiro', nome: 'Roteiro', responsavel: 'roteirista-<canal>', campo: 'producao.roteiro', pronto_quando: 'entrega pronta com o texto do roteiro' },
  { etapa: 3, fase: 'capa', nome: 'Capa', responsavel: 'diretor-arte', campo: 'capa_url', pronto_quando: 'imagem https da CAPA do livro/produto; diferente da thumbnail' },
  { etapa: 4, fase: 'thumbnail', nome: 'Thumbnail', responsavel: 'diretor-arte', campo: 'thumb_url', pronto_quando: 'imagem https da MINIATURA do YouTube; diferente da capa' },
  { etapa: 5, fase: 'descricao', nome: 'Descrição', responsavel: 'social-infantil-cristao', campo: 'producao.descricao', pronto_quando: 'entrega pronta com título, descrição e tags (texto)' },
  { etapa: 6, fase: 'afiliado', nome: 'Link de afiliado', responsavel: 'gerente-afiliados', campo: 'afiliado', pronto_quando: 'afiliado.url (https) + afiliado.sub_id + afiliado.comissao_pct' },
  { etapa: 7, fase: 'audio', nome: 'Áudio', responsavel: 'locutor', campo: 'producao.audio', pronto_quando: 'link https do ARQUIVO do áudio (status pronto sem arquivo não vale)' },
  { etapa: 8, fase: 'montagem', nome: 'Montagem', responsavel: 'editor', campo: 'producao.montagem + video_revisao_url', pronto_quando: 'link https do ARQUIVO do vídeo final + vídeo Não listado no YouTube em video_revisao_url' },
  { etapa: 9, fase: 'revisao', nome: 'Revisão', responsavel: 'humano (Presidente ou Assistente de Aprovação)', campo: 'revisao', pronto_quando: 'vídeo assistido e aprovado (abacaxy_aprovar_video); ajuste devolve para Montagem com nota' },
  { etapa: 10, fase: 'aprovado', nome: 'Aprovado', responsavel: 'humano', campo: 'revisao + checklist de upload', pronto_quando: 'aprovação registrada + video_revisao_url + thumb_url + descrição pronta + afiliado.url' },
  { etapa: 11, fase: 'agendado', nome: 'Agendado', responsavel: 'publicador', campo: 'agendado_para', pronto_quando: 'data e hora REAIS do agendamento no Studio (agendado_para, ISO 8601)' },
  { etapa: 12, fase: 'no_ar', nome: 'No ar', responsavel: 'publicador', campo: 'url_publica + data_publicacao', pronto_quando: 'link público do vídeo + data de publicação' }
];
const TABELA_ETAPAS = ETAPAS.map((e) => e.etapa + ' ' + e.fase).join(' · ');
// resumo comum de um vídeo: etapa única, o que falta nela, responsável, status de cada etapa e alertas de auditoria
const faseDe = (e) => FASES[(e.etapa || 1) - 1];
const visao = (e) => ({ id: e.id, canal_id: e.canal_id, numero: e.numero, titulo: e.titulo, formato: e.formato || 'longo', etapa: e.etapa, fase: faseDe(e), etapa_label: FASE_NOMES[(e.etapa || 1) - 1],
  etapa_pronta: !!e.etapa_pronta, falta: e.falta || [], responsavel_etapa: e.responsavel_etapa || null, etapas_status: e.etapas_status || null, alertas: e.alertas || [], etapa_sub: e.etapa_sub || null,
  capa_url: e.capa_url || null, thumb_url: e.thumb_url || null, afiliado: e.afiliado || null, video_revisao_url: e.video_revisao_url || null, agendado_para: e.agendado_para || null, url_publica: e.url_publica || null, data_publicacao: e.data_publicacao || null,
  travado: !!e.travado, travado_motivo: e.travado_motivo || null });
const erroNumeracao = () => new Error('A numeração das etapas MUDOU: agora são 12 etapas únicas (' + TABELA_ETAPAS + '). Envie fase = ' + FASES.join(' | ') + '. (um número antigo como 7=Montagem agora seria Áudio; por segurança o servidor não adivinha.)');
const tx = (o) => ({ content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o, null, 2) }] });
const ds = (all, n) => (all.datasets[n] ? all.datasets[n].payload : null);
// Resumo das entregas por etapa (sem os textos longos).
const resumoProducao = (p) => { if (!p) return null; const o = {}; Object.keys(p).forEach((k) => { o[k] = { status: p[k].status, url: p[k].url || null, tem_texto: !!p[k].texto, por: p[k].por, em: p[k].em }; }); return o; };

const TOOLS = [
  { name: 'abacaxy_overview', description: 'Resumo da operação: canais, último snapshot de métricas, vídeos por etapa, metas, atividades recentes. Use primeiro.', inputSchema: { type: 'object', properties: {} },
    run: async () => {
      const all = await rpc('abacaxi_read', {});
      const canais = (ds(all, 'canais') || {}).canais || [];
      const snaps = (ds(all, 'metricas') || {}).snapshots || [];
      const eps = (ds(all, 'episodios') || {}).episodios || [];
      const etapas = {}; eps.forEach((e) => { const k = e.etapa + ' ' + FASE_NOMES[(e.etapa || 1) - 1]; etapas[k] = (etapas[k] || 0) + 1; });
      const porFase = {}; FASES.forEach((f) => { porFase[f] = 0; }); eps.forEach((e) => { const f = faseDe(e); if (f) porFase[f]++; });
      const auditoria = {}; eps.forEach((e) => (e.alertas || []).forEach((a) => { auditoria[a] = (auditoria[a] || 0) + 1; }));
      return tx({ atualizado_em: (all.datasets.meta || {}).updated_at, videos_por_fase: porFase, auditoria_quadro: auditoria, canais: canais.map((c) => ({ id: c.id, nome: c.nome, plataforma: c.plataforma, status: c.status_label, handle: c.handle || null, logo_url: c.logo_url || null, banner_url: c.banner_url || null, bloqueadores: c.bloqueadores || [] })), ultimo_snapshot: snaps[snaps.length - 1] || null, videos_por_etapa: etapas, metas: ((ds(all, 'metas') || {}).metas || []).map((m) => ({ id: m.id, titulo: m.titulo, atual: m.atual, alvo: m.alvo })), atividades_recentes: all.atividades.slice(0, 10) });
    } },
  { name: 'abacaxy_list_channels', description: 'Lista os canais com status, métricas e bloqueadores.', inputSchema: { type: 'object', properties: {} },
    run: async () => tx(((ds(await rpc('abacaxi_read', {}), 'canais')) || {}).canais || []) },
  { name: 'abacaxy_list_videos', description: 'Lista vídeos/episódios da produção. CADA VÍDEO ESTÁ EM UMA ETAPA ÚNICA (12: pauta, roteiro, capa, thumbnail, descricao, afiliado, audio, montagem, revisao, aprovado, agendado, no_ar): vem fase, etapa (1-12), etapa_pronta, falta (o que falta para fechar a etapa), responsavel_etapa, etapas_status (de cada etapa: pronta | fazendo | pendente | sem_prova) e alertas de auditoria (capa_igual_thumb, aprovado_sem_agendamento, audio_pronto_sem_arquivo, montagem_pronta_sem_arquivo, sem_afiliado). Também capa_url (capa do livro/produto) ≠ thumb_url (miniatura do YouTube), afiliado {url, sub_id, comissao_pct...}, video_revisao_url, agendado_para, url_publica. Filtros: fase, etapa (1-12), canal_id, alerta. Para textos completos use abacaxy_get_video.', inputSchema: { type: 'object', properties: { fase: { type: 'string', enum: FASES }, etapa: { type: 'integer', minimum: 1, maximum: 12 }, canal_id: { type: 'string' }, alerta: { type: 'string' } } },
    run: async (a) => tx((((ds(await rpc('abacaxi_read', {}), 'episodios')) || {}).episodios || []).filter((e) => (a.etapa == null || e.etapa === a.etapa) && (!a.fase || faseDe(e) === a.fase) && (!a.canal_id || e.canal_id === a.canal_id) && (!a.alerta || (e.alertas || []).includes(a.alerta))).map((e) => ({ ...visao(e), producao: resumoProducao(e.producao), views: e.metricas && e.metricas.views, revisao: e.revisao || null, data_prevista: e.data_prevista || null }))) },
  { name: 'abacaxy_etapas', description: 'As 12 etapas ÚNICAS do quadro de Produção, na ordem, cada uma com responsável, campo e critério de pronto. Nenhuma etapa junta duas coisas. O cartão só avança quando a etapa em que está fecha 100% (o banco recusa e diz o que falta).', inputSchema: { type: 'object', properties: {} },
    run: async () => tx({ etapas: ETAPAS, regra: 'O cartão só avança quando a etapa anterior está 100% concluída. Etapa pronta exige entrega conferível (texto, imagem ou arquivo https). Capa ≠ thumbnail. Aprovado ≠ Agendado ≠ No ar.' }) },
  { name: 'abacaxy_get_video', description: 'Tudo de um vídeo: cadastro, entregas de cada etapa (com textos completos de pauta, roteiro, descrição), links e revisão.', inputSchema: { type: 'object', required: ['video_id'], properties: { video_id: { type: 'string' } } },
    run: async (a) => {
      const e = ((((ds(await rpc('abacaxi_read', {}), 'episodios')) || {}).episodios) || []).find((x) => x.id === a.video_id);
      if (!e) return tx({ erro: 'vídeo não encontrado' });
      /* A leitura geral traz só o começo dos textos longos; aqui o agente recebe o texto completo de cada etapa. */
      const p = e.producao || {};
      await Promise.all(Object.keys(p).filter((k) => p[k] && p[k].texto_parcial).map((k) => rpc('abacaxi_entrega_texto', { p_video: e.id, p_etapa: k })
        .then((t) => { p[k] = Object.assign({}, p[k], { texto: t.texto }); delete p[k].texto_parcial; delete p[k].texto_tam; }).catch(() => {})));
      return tx(e);
    } },
  { name: 'abacaxy_registrar_etapa', description: 'USE A CADA ETAPA DA PRODUÇÃO. Registra a entrega de UMA etapa única: etapa = pauta | roteiro | capa | thumbnail | descricao | afiliado | audio | montagem; status = fazendo (começou) ou pronto (terminou). PRONTO SÓ VALE COM ENTREGA CONFERÍVEL: pauta/roteiro/descricao = texto; capa = url https da imagem da CAPA do livro/produto; thumbnail = url https da MINIATURA do YouTube (imagem DIFERENTE da capa); afiliado = url https + afiliado {sub_id, comissao_pct}; audio e montagem = url https do ARQUIVO (pronto sem arquivo é recusado). O cartão só aceita a etapa em que está (ou além, para refazer): não dá para pular — se a anterior não fechou, o erro diz o que falta. Quando a etapa fecha 100% o cartão avança sozinho (e segue enquanto a próxima já estiver completa, até Revisão). Montagem pronta: grave também o link Não listado em video_revisao_url (abacaxy_add_video) — sem ele a Montagem não fecha. Ver critérios: abacaxy_etapas.',
    inputSchema: { type: 'object', required: ['video_id', 'etapa', 'status', 'agente_id'], properties: { video_id: { type: 'string' }, etapa: { type: 'string', enum: ['pauta', 'roteiro', 'capa', 'thumbnail', 'descricao', 'afiliado', 'audio', 'montagem'] }, status: { type: 'string', enum: ['fazendo', 'pronto'] }, url: { type: 'string', description: 'link https do arquivo entregue (capa/thumbnail: a imagem; audio/montagem: o arquivo; afiliado: o link de afiliado)' }, afiliado: { type: 'object', description: 'só em etapa=afiliado: {url, sub_id, comissao_pct, comissao_por_venda_brl, loja, preco_brl, plataforma}' }, texto: { type: 'string', description: 'texto da entrega (pauta, roteiro, descrição)' }, arquivo: { type: 'string', description: 'nome do arquivo, se houver' }, agente_id: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_video_producao', { p_payload: { video_id: a.video_id, etapa: a.etapa, status: a.status, url: a.url || null, texto: a.texto || null, arquivo: a.arquivo || null, afiliado: a.afiliado || null, ator: a.agente_id } })) },
  { name: 'abacaxy_aprovar_video', description: 'Só para o Assistente de Aprovação do Presidente (cargo assistente-aprovacao, assuma com abacaxy_take_role). Depois de ASSISTIR o vídeo de revisão (video_revisao_url) inteiro: decisao aprovar (vai para Aprovado, etapa 10) ou ajuste (volta para Montagem, etapa 8; nota obrigatória dizendo o que corrigir). O banco recusa qualquer outro agente.',
    inputSchema: { type: 'object', required: ['video_id', 'agente_id', 'decisao'], properties: { video_id: { type: 'string' }, agente_id: { type: 'string' }, decisao: { type: 'string', enum: ['aprovar', 'ajuste'] }, nota: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_video_etapa', { p_payload: { video_id: a.video_id, etapa: a.decisao === 'aprovar' ? 10 : 8, nota: a.nota || null, ator: a.agente_id, ator_tipo: 'agente' } })) },
  { name: 'abacaxy_reuniao', description: 'SALA DE REUNIÃO do app (estilo videochamada). Só aparece na sala quem ENTRA de verdade. acao: entrar (você aparece na sala), ver (quem está presente, últimas falas e decisões — leia antes de falar), falar (texto curto, como numa reunião: o app lê em voz alta para o Presidente), levantar_mao (pede a palavra), abaixar_mao, sair. Use o seu agente_id (o mesmo do abacaxy_take_role). reuniao padrão: a reunião geral de hoje (reuniao-AAAA-MM-DD). Daily do seu time: reuniao-AAAA-MM-DD-daily-<area> (08:00); direção: reuniao-AAAA-MM-DD-direcao (08:15); weekly/monthly: -weekly / -monthly. Veja abacaxy_agenda_reunioes. Ao terminar sua participação, saia.',
    inputSchema: { type: 'object', required: ['acao', 'agente_id'], properties: { acao: { type: 'string', enum: ['entrar', 'ver', 'falar', 'levantar_mao', 'abaixar_mao', 'sair'] }, agente_id: { type: 'string' }, texto: { type: 'string' }, reuniao: { type: 'string' }, desde: { type: 'integer', description: 'em ver: só falas depois deste id' } } },
    run: async (a) => {
      const reuniao = a.reuniao || 'reuniao-' + new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Bahia' });
      const acao = { entrar: 'entrar', ver: 'listar', falar: 'falar', levantar_mao: 'mao', abaixar_mao: 'abaixar', sair: 'sair', listar: 'listar', mao: 'mao', abaixar: 'abaixar' }[a.acao];
      if (!acao) throw new Error('ação inválida — use: entrar, ver, falar, levantar_mao, abaixar_mao ou sair');
      return tx(await rpc('abacaxi_reuniao', { p_payload: { acao, reuniao, quem: a.agente_id, texto: a.texto || null, desde: a.desde || null, via: 'muse', ator: a.agente_id } }));
    } },
  { name: 'abacaxy_reportar_problema', description: 'Reporte um problema DO APP Abacaxy (tela errada, dado que não aparece, ferramenta que falhou, algo confuso). Vai para a lista que o desenvolvedor (Claude) lê e corrige. Seja específico: página, o que esperava, o que viu.',
    inputSchema: { type: 'object', required: ['titulo', 'agente_id'], properties: { titulo: { type: 'string' }, detalhe: { type: 'string' }, pagina: { type: 'string' }, agente_id: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_problema', { p_payload: { titulo: a.titulo, detalhe: a.detalhe || null, pagina: a.pagina || null, de: a.agente_id } })) },
  { name: 'abacaxy_list_problemas', description: 'Lista os problemas do app já reportados (abertos primeiro) e as respostas do desenvolvedor. Veja antes de reportar para não repetir.', inputSchema: { type: 'object', properties: {} },
    run: async () => tx((await rpc('abacaxi_read', {})).problemas || []) },
  { name: 'abacaxy_org_chart', description: 'Organograma da empresa Abacaxy: cargos, função, o que cada um entrega, a quem responde, equipe e regras. Passe cargo_id (ex.: editor, supervisor, roteirista-dobra) para ver só o seu cargo, seu chefe e sua equipe. Agentes rodam no Muse.',
    inputSchema: { type: 'object', properties: { cargo_id: { type: 'string' } } },
    run: async (a) => {
      const emp = ds(await rpc('abacaxi_read', {}), 'empresa') || {};
      const cargos = emp.cargos || [];
      if (!a.cargo_id) return tx({ regras_gerais: emp.regras_gerais, areas: emp.areas, quadro: emp.quadro || null, vagas_abertas: cargos.reduce((t, c) => t + (c.plataforma === 'Muse' ? Math.max(0, (c.vagas || 1) - (c.agentes || []).length) : 0), 0), cargos: cargos.map((c) => ({ id: c.id, titulo: c.titulo, area: c.area, chefe: c.chefe, fase: c.fase, vagas: c.vagas || 1, agentes: c.agentes, vagas_abertas: Math.max(0, (c.vagas || 1) - (c.agentes || []).length) })) });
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
  { name: 'abacaxy_report_metrics_snapshot', description: 'Registra o snapshot diário de métricas (se o dia já existe, atualiza os campos enviados; null não apaga valor existente). Campos desconhecidos = null, nunca 0.',
    inputSchema: { type: 'object', required: ['data', 'fonte'], properties: { data: { type: 'string', description: 'YYYY-MM-DD' }, fonte: { type: 'string' }, youtube: { type: 'object' }, instagram: { type: 'object' }, shopee: { type: 'object' } } },
    run: async (a) => tx(await rpc('abacaxi_ingest', { p_tipo: 'metricas_snapshot', p_payload: a })) },
  { name: 'abacaxy_report_routine_run', description: 'Registra a execução de uma rotina automática.',
    inputSchema: { type: 'object', required: ['rotina_id', 'resultado'], properties: { rotina_id: { type: 'string' }, resultado: { type: 'string' }, inicio: { type: 'string' }, fim: { type: 'string' }, duracao_s: { type: 'integer' }, resumo: { type: 'string' }, erro: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_ingest', { p_tipo: 'rotina_execucao', p_payload: a })) },
  { name: 'abacaxy_production_queue', description: 'Fila de produção por coluna (estilo Trello). `colunas` = as 12 etapas ÚNICAS na ordem (pauta, roteiro, capa, thumbnail, descricao, afiliado, audio, montagem, revisao, aprovado, agendado, no_ar) com total e os vídeos de cada uma, cada vídeo com o que FALTA para fechar a etapa, o responsável da etapa e alertas. Agendado traz agendado_para (data/hora real) e No ar traz url_publica. Os grupos antigos (pauta, producao, revisao_humana, aprovados, agendados, publicados) continuam no resultado.', inputSchema: { type: 'object', properties: { canal_id: { type: 'string' } } },
    run: async (a) => {
      const eps = (((ds(await rpc('abacaxi_read', {}), 'episodios')) || {}).episodios || []).filter((e) => !a.canal_id || e.canal_id === a.canal_id);
      const col = (e) => e.etapa <= 1 ? 'pauta' : e.etapa <= 8 ? 'producao' : e.etapa === 9 ? 'revisao_humana' : e.etapa === 10 ? 'aprovados' : e.etapa === 11 ? 'agendados' : 'publicados';
      const out = { pauta: [], producao: [], revisao_humana: [], aprovados: [], agendados: [], publicados: [] };
      const colunas = FASES.map((f, i) => ({ etapa: i + 1, fase: f, nome: FASE_NOMES[i], total: 0, videos: [] }));
      eps.forEach((e) => { const v = { ...visao(e), responsavel: e.responsavel || null, revisao: e.revisao || null, producao: resumoProducao(e.producao) }; colunas[(e.etapa || 1) - 1].videos.push(v); colunas[(e.etapa || 1) - 1].total++; out[col(e)].push(v); });
      out.colunas = colunas;
      return tx(out);
    } },
  { name: 'abacaxy_move_video', description: 'Move um vídeo no fluxo de produção, por FASE (etapa única): pauta | roteiro | capa | thumbnail | descricao | afiliado | audio | montagem | revisao | aprovado | agendado | no_ar. REGRA: o cartão só avança quando a etapa de onde sai está 100% concluída (o banco recusa e lista o que falta; ver abacaxy_etapas). Voltar etapa é livre entre as 8 primeiras. Agentes movem de pauta até revisao (revisao exige video_revisao_url gravado antes, via abacaxy_add_video). aprovado: só o Presidente ou o agente do cargo assistente-aprovacao (use abacaxy_aprovar_video). agendado exige agendado_para (data/hora reais do Studio); no_ar exige url_publica. ATENÇÃO: a numeração antiga (1–11) acabou; números sozinhos são recusados.',
    inputSchema: { type: 'object', required: ['video_id', 'fase', 'ator'], properties: { video_id: { type: 'string' }, fase: { type: 'string', enum: FASES }, etapa: { type: 'integer', minimum: 1, maximum: 12, description: 'opcional, só para conferência: deve ser a posição da fase' }, ator: { type: 'string', description: 'id do agente que está agindo' }, responsavel: { type: 'string' }, nota: { type: 'string' }, url_publica: { type: 'string' }, agendado_para: { type: 'string', description: 'ISO 8601, data/hora reais do agendamento' }, data_publicacao: { type: 'string' } } },
    run: async (a) => {
      if (a.fase == null) throw erroNumeracao();
      if (!FASES.includes(a.fase)) throw new Error('fase inválida: ' + a.fase + ' — use ' + FASES.join(' | '));
      if (a.etapa != null && a.etapa !== FASES.indexOf(a.fase) + 1) throw new Error('etapa ' + a.etapa + ' não é a posição de "' + a.fase + '" (' + (FASES.indexOf(a.fase) + 1) + '). ' + TABELA_ETAPAS);
      const { etapa, ...resto } = a;
      return tx(await rpc('abacaxi_video_fase', { p_payload: { ...resto, ator_tipo: 'agente' } }));
    } },
  { name: 'abacaxy_video_history', description: 'Histórico de movimentos/aprovações de um vídeo.', inputSchema: { type: 'object', required: ['video_id'], properties: { video_id: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_video_historico', { p_video: a.video_id })) },
  { name: 'abacaxy_update_channel', description: 'Atualiza o cadastro de um canal: nome, url, handle, instagram, logo_url, banner_url, status, status_label, descricao_curta, identidade (objeto, mesclado), bloqueadores, proximo_passo. Só dados reais. Métricas NÃO entram aqui (use abacaxy_report_metrics_snapshot). Para enviar a imagem em si use abacaxy_upload_image.',
    inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string', description: 'dobra | prima-rica | infantil-cristao | professor-historia' }, ator: { type: 'string' }, nome: { type: 'string' }, url: { type: 'string' }, handle: { type: 'string' }, instagram: { type: 'string' }, logo_url: { type: 'string' }, banner_url: { type: 'string' }, status: { type: 'string' }, status_label: { type: 'string' }, descricao_curta: { type: 'string' }, identidade: { type: 'object' }, bloqueadores: { type: 'array', items: { type: 'string' } }, proximo_passo: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_update_canal', { p_payload: { ator: 'agente', ...a } })) },
  { name: 'abacaxy_upload_image', description: 'Envia uma imagem para o Storage do Abacaxy e grava a URL no registro. Canal: canal_id + campo logo_url (quadrada) ou banner_url (2560x1440). Vídeo: video_id + campo thumb_url. Envie image_url (https público) OU image_base64 (PNG/JPG/WEBP/GIF, até 10 MB). Retorna a URL pública.',
    inputSchema: { type: 'object', required: ['campo'], properties: { canal_id: { type: 'string' }, video_id: { type: 'string' }, campo: { type: 'string', enum: ['logo_url', 'banner_url', 'thumb_url'] }, image_url: { type: 'string' }, image_base64: { type: 'string' }, ator: { type: 'string' } } },
    run: async (a) => tx(await salvarImagem(a, a.ator || 'agente')) },
  { name: 'abacaxy_add_video', description: 'Coloca um conteúdo NOVO na fila de produção (vídeo longo, short, reel, carrossel, post, story ou trailer), começando em uma etapa única entre pauta e revisao (padrão: pauta). Também atualiza cadastro de vídeo existente (titulo, formato, capa_url (capa do livro/produto), thumb_url (miniatura do YouTube), afiliado {url, sub_id, comissao_pct...}, video_revisao_url, data_prevista, duracao_segundos, observacoes, responsavel) — para mudar de etapa use abacaxy_move_video (por fase). ANTES de mandar para Revisão humana: suba o vídeo final (a versão -upload.mp4, a mesma que vai ao ar) no YouTube como NÃO LISTADO e grave o link em video_revisao_url — sem esse link o banco recusa a etapa 8. id: minúsculas e hífen, ex.: dobra-short1-ep02.',
    inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, canal_id: { type: 'string' }, titulo: { type: 'string' }, formato: { type: 'string', enum: ['longo', 'short', 'reel', 'carrossel', 'post', 'story', 'trailer'] }, fase: { type: 'string', enum: FASES.slice(0, 9), description: 'etapa única em que o cartão nasce (padrão pauta)' }, numero: { type: 'integer' }, capa_url: { type: 'string', description: 'capa do livro/produto (não é a thumbnail)' }, thumb_url: { type: 'string', description: 'miniatura do YouTube' }, afiliado: { type: 'object', description: '{url, sub_id, comissao_pct, comissao_por_venda_brl, loja, preco_brl, plataforma}' }, video_revisao_url: { type: 'string', description: 'link https do vídeo final para o humano assistir e aprovar (YouTube Não listado)' }, data_prevista: { type: 'string' }, duracao_segundos: { type: 'integer' }, responsavel: { type: 'string' }, observacoes: { type: 'array', items: { type: 'string' } }, travado: { type: 'boolean', description: 'true = travado (diga o motivo); false = trava resolvida' }, travado_motivo: { type: 'string' }, agendado_para: { type: 'string' }, ator: { type: 'string' } } },
    run: async (a) => { if (a.etapa != null) throw erroNumeracao(); return tx(await rpc('abacaxi_upsert_video', { p_payload: { ator: 'agente', ...a } })); } },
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

  /* ---------- Rotina do dia, reuniões e POPs (estrutura definida pelo Presidente em 07/12/2026) */
  { name: 'abacaxy_minha_rotina', description: 'USE AO COMEÇAR O DIA. Mostra a SUA rotina diária (horário, o que fazer, entrega do dia), o que você já entregou hoje, as reuniões do seu time hoje (sala da daily às 08:00) e os POPs da sua área. Depois de fazer o trabalho, registre com abacaxy_entregar_rotina.',
    inputSchema: { type: 'object', required: ['agente_id'], properties: { agente_id: { type: 'string' } } },
    run: async (a) => {
      const all = await rpc('abacaxi_read', {});
      const ag = (((ds(all, 'agentes') || {}).agentes) || []).find((x) => x.id === a.agente_id);
      if (!ag) return tx({ erro: 'agente ' + a.agente_id + ' não existe no painel — assuma um cargo com abacaxy_take_role' });
      const emp = ds(all, 'empresa') || {}; const cargo = (emp.cargos || []).find((c) => c.id === ag.cargo_id) || {};
      const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Bahia' });
      const m = String(ag.objetivo || '').match(/^ROTINA DI[ÁA]RIA\s+(\d{1,2}:\d{2})\s*[—-]\s*([\s\S]*?)(?:\s*Entrega do dia:\s*([\s\S]*))?$/i);
      const ritos = (emp.ritos && emp.ritos.lista) || [];
      return tx({ agente: { id: ag.id, nome: ag.nome_pessoa || ag.nome, cargo: cargo.titulo || ag.cargo_id, area: cargo.area || null },
        rotina: { horario: ag.horario || (m && m[1]) || null, tarefa: m ? m[2] : (ag.objetivo || null), entrega_do_dia: m && m[3] ? m[3] : (cargo.entrega || null) },
        entregas_de_hoje: (all.entregas || []).filter((e) => e.agente_id === ag.id && e.dia === hoje),
        reunioes_de_hoje: { inicio_da_agenda: emp.ritos && emp.ritos.inicio, daily_do_time: cargo.area ? { hora: '08:00', reuniao: 'reuniao-' + hoje + '-daily-' + cargo.area } : null, direcao: { hora: '08:15', reuniao: 'reuniao-' + hoje + '-direcao' }, geral: (emp.reunioes || []).filter((r) => r.dia === hoje) , ritos },
        pops_da_area: (((ds(all, 'pops') || {}).pops) || []).filter((p) => !p.area || p.area === cargo.area).map((p) => ({ id: p.id, titulo: p.titulo, versao: p.versao })) });
    } },
  { name: 'abacaxy_entregar_rotina', description: 'Registra a ENTREGA DO DIA da sua rotina diária (o que você fez/entregou hoje). Aparece no app em Rotinas → Rotina de hoje, no seu cartão e no relatório. status: entregue | parcial | bloqueado (se bloqueado, diga o motivo e o que precisa). url: link https da entrega, se houver. Pode registrar mais de uma vez no dia (ex.: segunda passada).',
    inputSchema: { type: 'object', required: ['agente_id', 'texto'], properties: { agente_id: { type: 'string' }, texto: { type: 'string', description: 'o que foi entregue (números e links reais)' }, status: { type: 'string', enum: ['entregue', 'parcial', 'bloqueado'] }, url: { type: 'string' }, dia: { type: 'string', description: 'AAAA-MM-DD (padrão: hoje)' } } },
    run: async (a) => tx(await rpc('abacaxi_rotina_entregar', { p_payload: { agente_id: a.agente_id, texto: a.texto, status: a.status || 'entregue', url: a.url || null, dia: a.dia || null } })) },
  { name: 'abacaxy_agenda_reunioes', description: 'Agenda fixa de reuniões da empresa: daily de cada time às 08:00 (todas ao mesmo tempo, cada time na sua sala), reunião de direção às 08:15, relatório da daily ao Presidente às 08:30, weekly nos dias 1 e 16, monthly no dia 1. Devolve os ids das salas de hoje para usar em abacaxy_reuniao.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => {
      const all = await rpc('abacaxi_read', {});
      const emp = ds(all, 'empresa') || {}; const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Bahia' }); const dia = Number(hoje.slice(8));
      const comGente = {}; (emp.cargos || []).forEach((c) => { if ((c.agentes || []).length) comGente[c.area] = 1; });
      return tx({ hoje, ritos: emp.ritos || null,
        salas_de_hoje: { daily: Object.keys(emp.areas || {}).filter((k) => comGente[k]).map((k) => ({ area: k, time: emp.areas[k], reuniao: 'reuniao-' + hoje + '-daily-' + k, hora: '08:00' })),
          direcao: { reuniao: 'reuniao-' + hoje + '-direcao', hora: '08:15' }, geral: (emp.reunioes || []).filter((r) => r.dia === hoje).map((r) => ({ ...r, reuniao: 'reuniao-' + hoje })),
          weekly: [1, 16].includes(dia) ? { reuniao: 'reuniao-' + hoje + '-weekly' } : null, monthly: dia === 1 ? { reuniao: 'reuniao-' + hoje + '-monthly' } : null },
        relatorio_daily: 'Às 08:30 o Caxy registra o consolidado com abacaxy_relatorio_daily (area geral) e manda o resumo no WhatsApp do Presidente.' });
    } },
  { name: 'abacaxy_relatorio_daily', description: 'Registra o relatório da daily. Gerente de cada time: area = id da área (ex.: youtube) com o resumo da daily do time. Caxy às 08:30: area = geral, o consolidado para o Presidente (o que andou, o que travou, o que ele precisa decidir hoje) — depois mande o resumo no WhatsApp dele e marque whatsapp_enviado: true. Reenviar no mesmo dia substitui.',
    inputSchema: { type: 'object', required: ['agente_id', 'texto'], properties: { agente_id: { type: 'string' }, texto: { type: 'string' }, area: { type: 'string', description: 'geral (padrão) ou id da área do organograma' }, whatsapp_enviado: { type: 'boolean' }, dia: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_relatorio_daily', { p_payload: { agente_id: a.agente_id, texto: a.texto, area: a.area || 'geral', whatsapp_enviado: !!a.whatsapp_enviado, dia: a.dia || null } })) },
  { name: 'abacaxy_salvar_pop', description: 'Registra ou atualiza um POP (procedimento operacional padrão) no app, com o texto COMPLETO do arquivo (ex.: ~/workspace/abacaxy/pops/publicar-video.md). id curto (publicar-video, revisao, seguranca-comentarios, prospeccao, afiliados, financeiro, atendimento). Salvar de novo cria nova versão.',
    inputSchema: { type: 'object', required: ['agente_id', 'id', 'titulo', 'conteudo'], properties: { agente_id: { type: 'string' }, id: { type: 'string' }, titulo: { type: 'string' }, conteudo: { type: 'string', description: 'texto completo do POP (markdown)' }, area: { type: 'string' }, responsavel: { type: 'string', description: 'cargo responsável' }, arquivo: { type: 'string', description: 'nome do arquivo de origem' } } },
    run: async (a) => tx(await rpc('abacaxi_pop_salvar', { p_payload: { agente_id: a.agente_id, id: a.id, titulo: a.titulo, conteudo: a.conteudo, area: a.area || null, responsavel: a.responsavel || null, arquivo: a.arquivo || null } })) },
  { name: 'abacaxy_ver_pops', description: 'Lista os POPs registrados no app (id, título, área, versão). Com id, devolve o texto completo do POP — siga o POP ao executar a tarefa.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } } },
    run: async (a) => { const pops = (((ds(await rpc('abacaxi_read', {}), 'pops')) || {}).pops) || []; if (a.id) return tx(pops.find((p) => p.id === a.id) || { erro: 'POP não encontrado' }); return tx(pops.map(({ conteudo, ...r }) => r)); } },
];

// O Caxy (CEO) tem um id só: caxy. Quem ainda mandar 'ceo' é tratado como caxy (não recria o agente duplicado).
const APELIDOS = { ceo: 'caxy' };
function unificar(a) {
  const o = { ...a };
  ['agente_id', 'ator', 'de', 'quem'].forEach((k) => { if (typeof o[k] === 'string' && APELIDOS[o[k].trim().toLowerCase()]) o[k] = APELIDOS[o[k].trim().toLowerCase()]; });
  return o;
}

async function handle(msg) {
  const { id, method, params } = msg;
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  const err = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  if (method === 'initialize') { await rpc('abacaxi_mcp_log', { p_ferramenta: 'conectou', p_agente: (params && params.clientInfo && params.clientInfo.name) || '' }).catch(() => {}); }
  if (method === 'initialize') return ok({ protocolVersion: (params && params.protocolVersion) || '2025-03-26', capabilities: { tools: {} }, serverInfo: SERVER, instructions: 'Abacaxy: central de canais dark. O painel só mostra o que você REGISTRA aqui. Leia com abacaxy_overview. A cada etapa de um vídeo chame abacaxy_registrar_etapa (fazendo ao começar, pronto com o texto ou link ao terminar). O quadro tem 12 ETAPAS ÚNICAS (abacaxy_etapas): pauta, roteiro, capa, thumbnail, descricao, afiliado, audio, montagem, revisao, aprovado, agendado, no_ar — sem etapa combinada; o cartão só avança quando a etapa em que está fecha 100% e pronto só vale com entrega conferível (texto, imagem ou arquivo https). Capa ≠ thumbnail. Mova por fase (a numeração antiga 1–11 acabou). Montagem pronta: arquivo em abacaxy_registrar_etapa e link Não listado em video_revisao_url (abacaxy_add_video). Aprova só o Presidente ou o Assistente de Aprovação (abacaxy_aprovar_video). Agende com agendado_para real do Studio e publique só o que está aprovado, com fase no_ar + url_publica. Registre execuções com abacaxy_report_agent_run. Problema no app: abacaxy_reportar_problema. Escreva apenas eventos reais.' });
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: TOOLS.map(({ run, ...t }) => t) });
  if (method === 'tools/call') {
    const t = TOOLS.find((x) => x.name === params.name);
    if (!t) return err(-32602, 'ferramenta desconhecida');
    const args = unificar(params.arguments || {});
    const log = rpc('abacaxi_mcp_log', { p_ferramenta: t.name, p_agente: String(args.agente_id || args.ator || args.de || '') }).catch(() => {});
    try { const r = await t.run(args); await log; return ok(r); }
    catch (e) { await log; return ok({ isError: true, content: [{ type: 'text', text: 'Erro: ' + e.message }] }); }
  }
  if (id === undefined) return null; // notificação
  return err(-32601, 'método não suportado');
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(405).json({ erro: 'use POST (JSON-RPC)', server: SERVER });
  if (req.method !== 'POST') return res.status(405).end();
  const o = origem(req);
  if (!env('INGEST_TOKEN') || !safeEqual(bearer(req), env('INGEST_TOKEN'))) {
    // quem erra o token várias vezes fica bloqueado por 15 min (tentativa de adivinhar)
    if (!(await dentroDoLimite('mcpfalha:' + o, 20, 900))) return res.status(429).json({ erro: 'muitas_tentativas' });
    return res.status(401).setHeader('WWW-Authenticate', 'Bearer').json({ erro: 'nao_autorizado' });
  }
  if (!(await dentroDoLimite('mcp:' + o, 900, 60))) return res.status(429).json({ erro: 'muitos_pedidos', dica: 'espere 1 minuto' });
  const body = req.body;
  const batch = Array.isArray(body);
  if (!body || typeof body !== 'object' || (batch && (!body.length || body.length > 20))) return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'pedido inválido (lote de 1 a 20 chamadas)' } });
  const out = (await Promise.all((batch ? body : [body]).map(handle))).filter(Boolean);
  if ((batch ? body : [body]).some((m) => m && m.method === 'tools/call')) await despachar().catch(() => {});
  if (!out.length) return res.status(202).end();
  res.status(200).json(batch ? out : out[0]);
};

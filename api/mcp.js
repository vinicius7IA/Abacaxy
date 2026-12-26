// POST /api/mcp — servidor MCP (Streamable HTTP, JSON-RPC 2.0) do Abacaxy.
// O Muse conecta aqui com: URL https://<seu-dominio>/api/mcp + header Authorization: Bearer <INGEST_TOKEN>.
// Leitura = datasets do Supabase. Escrita = eventos REAIS (execuções, snapshots, rotinas) — nunca dados inventados.
const { env, bearer, safeEqual, rpc, lerParcial, salvarImagem, origem, dentroDoLimite, RESULTADOS_EXECUCAO, erroResultadoExecucao, comInicioExecucao } = require('./_lib');
const { despachar } = require('./_push');
const { despacharCaxy } = require('./_caxy');
const { executarSync, ultimaSincronizacao } = require('./sync');
const { renovarCanais } = require('./eventos');
const { validarRedesSociais, ultimasRedes } = require('./_redes');

const SERVER = { name: 'abacaxy', version: '2.0.0' };
// Quadro de 12 etapas. `etapa` (1–11) segue igual para agentes antigos; `fase` é a coluna nova (Descrição e Link de afiliado são ambas etapa 5).
const FASES = ['pauta', 'roteiro', 'capa', 'thumbnail', 'descricao', 'afiliado', 'audio', 'montagem', 'revisao', 'aprovado', 'agendado', 'no_ar'];
const FASE_NOMES = ['Pauta', 'Roteiro', 'Capa', 'Thumbnail', 'Descrição', 'Link de afiliado', 'Áudio', 'Montagem', 'Revisão', 'Aprovado', 'Agendado', 'No ar'];
const FASE_ETAPA = [1, 2, 3, 4, 5, 5, 6, 7, 8, 9, 10, 11];
const faseDe = (e) => (e.fase && FASES.includes(e.fase) && FASE_ETAPA[FASES.indexOf(e.fase)] === e.etapa) ? e.fase : FASES[FASE_ETAPA.indexOf(e.etapa)];
const tx = (o) => ({ content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o, null, 2) }] });
const ds = (all, n) => (all.datasets[n] ? all.datasets[n].payload : null);
// Resumo das entregas por etapa (sem os textos longos).
const resumoProducao = (p) => { if (!p) return null; const o = {}; Object.keys(p).forEach((k) => { o[k] = { status: p[k].status, url: p[k].url || null, tem_texto: !!p[k].texto, por: p[k].por, em: p[k].em }; }); return o; };
const capaUrl = (e) => e.capa_url || (e.producao && e.producao.capa && e.producao.capa.url) || null;
const thumbUrl = (e) => e.thumb_url || (e.producao && e.producao.thumbnail && e.producao.thumbnail.url) || null;
const numOuNull = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
// Soma um campo só dos canais que têm o número; canal sem métrica fica fora da soma e é contado à parte (nunca vira 0 inventado).
const somarCanais = (lista, campo) => { let t = null, com = 0; lista.forEach((c) => { const v = numOuNull(c && c.metricas && c.metricas[campo]); if (v != null) { t = (t || 0) + v; com++; } }); return { total: t, canais_com_dado: com, canais_sem_dado: lista.length - com }; };
const metricasCanal = (c) => { const m = c.metricas || {}; return { inscritos: numOuNull(m.inscritos), views_total: numOuNull(m.views_total), videos_publicos: numOuNull(m.videos_publicos), data: m.data || null, fonte: m.fonte || null, sincronizado_em: m.sincronizado_em || null }; };
// Snapshot antigo guardava o YouTube de UM canal no topo (youtube.inscritos = Dobra) e o detalhe em youtube.canais.
// Normaliza: total = soma de youtube.canais quando existe; sem detalhe, mantém o topo e marca a fonte.
const normalizarSnapshot = (snap) => {
  if (!snap) return null;
  const yt = snap.youtube || {}; const porCanal = yt.canais && typeof yt.canais === 'object' ? yt.canais : null;
  const soma = (campo) => { if (!porCanal) return numOuNull(yt[campo]); let t = null; Object.values(porCanal).forEach((m) => { const v = numOuNull(m && m[campo]); if (v != null) t = (t || 0) + v; }); return t; };
  return { ...snap, youtube: { ...yt, inscritos: soma('inscritos'), views_total: soma('views_total'), videos_publicos: soma('videos_publicos'),
    total_de: porCanal ? 'soma de youtube.canais (' + Object.keys(porCanal).length + ' canais)' : 'campo único do snapshot (sem detalhe por canal)' } };
};


// Paginação opt-in das leituras grandes (490+ cartões e crescendo): sem limite/deslocamento
// a resposta é EXATAMENTE a de antes (lista inteira); com limite, devolve a fatia + total
// e proximo_deslocamento (null quando acabou), para o agente ler em páginas sem estourar contexto.
const inteiro = (v, min, max, padrao) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao; };
function paginar(lista, a) {
  if (!a || (a.limite == null && a.deslocamento == null)) return null;
  const limite = inteiro(a.limite, 1, 500, 100);
  const deslocamento = inteiro(a.deslocamento, 0, lista.length, 0);
  const fatia = lista.slice(deslocamento, deslocamento + limite);
  const proximo = deslocamento + fatia.length;
  return { total: lista.length, limite, deslocamento, proximo_deslocamento: proximo < lista.length ? proximo : null, itens: fatia };
}

// Resposta do desenvolvedor a um problema do app (abacaxy_responder_problema): o banco
// (abacaxi_problema, migration 012) já aceitava id+status+resposta, mas nenhuma ferramenta
// MCP expunha — problema corrigido (id4/id5/id6) seguia "aberto" para sempre e a lista
// virava ruído. Fechar exige resposta com a evidência; reabrir (status aberto) também exige
// resposta dizendo o que voltou. Nada é apagado.
// Entrega de arquivo (capa/thumbnail/audio/montagem) com link de afiliado/loja no
// campo url: anomalia real de 13/12 (12 cartões da Prima + shorts com montagem.url =
// link Shopee) — o painel mostrava "montagem pronta" apontando para a loja, e o
// arquivo de verdade ficava sem registro. Link de afiliado vai na etapa afiliado;
// nas etapas de arquivo, url tem que ser https do arquivo (YouTube/Supabase/CDN).
const HOSTS_AFILIADO = /(^|\.)(shopee\.[a-z.]+|amazon\.[a-z.]+|amzn\.[a-z]+|mercadolivre\.[a-z.]+|mercadolibre\.[a-z.]+|magazineluiza\.[a-z.]+|aliexpress\.[a-z.]+)$/i;
function validarUrlEtapa(etapa, url) {
  if (!url) return null;
  let u; try { u = new URL(String(url)); } catch (_) { throw new Error('url inválida na etapa ' + etapa + ': ' + url); }
  if (u.protocol !== 'https:') throw new Error('url da etapa ' + etapa + ' tem que ser https: ' + url);
  if (['capa', 'thumbnail', 'audio', 'montagem'].includes(etapa) && HOSTS_AFILIADO.test(u.hostname)) {
    throw new Error('url da etapa ' + etapa + ' é link de afiliado/loja (' + u.hostname + '), não o arquivo entregue — registre o link na etapa afiliado (objeto {url, sub_id, comissao_pct}) e aqui mande o https do arquivo');
  }
  return String(url);
}
// Tags estruturadas do cartão (pendência 11/12: get_video não expunha tags; viviam
// só no texto da descrição). Regra do Vinícius 16/12: encher até perto dos 500
// caracteres do YouTube. Valida na borda: array de textos, sem duplicada, cada
// uma até 100 chars, soma (com separadores) até 500. [] limpa de propósito.
function validarTags(tags) {
  if (tags == null) return null;
  if (!Array.isArray(tags)) throw new Error('tags tem que ser um array de textos, ex.: ["hábitos atômicos", "resumo de livro"]');
  const vistas = new Set(); const limpas = [];
  for (const t of tags) {
    const v = String(t == null ? '' : t).trim().replace(/\s+/g, ' ');
    if (!v) continue;
    if (v.length > 100) throw new Error('tag longa demais (máx. 100 caracteres): ' + v.slice(0, 60) + '…');
    const chave = v.toLowerCase();
    if (vistas.has(chave)) continue;
    vistas.add(chave); limpas.push(v);
  }
  const total = limpas.join(', ').length;
  if (total > 500) throw new Error('tags somam ' + total + ' caracteres — o limite do YouTube é 500; corte as menos relevantes');
  return limpas;
}
const tagsDe = (e) => (Array.isArray(e.tags) ? e.tags : null);
function validarRespostaProblema(a) {
  const id = Math.floor(Number(a && a.id));
  if (!Number.isFinite(id) || id < 1) throw new Error('id do problema obrigatório (número de abacaxy_list_problemas)');
  const status = String((a && a.status) || 'resolvido');
  if (!['aberto', 'resolvido', 'descartado'].includes(status)) throw new Error('status inválido — use aberto, resolvido ou descartado');
  const resposta = String((a && a.resposta) || '').trim();
  if (resposta.length < 10) throw new Error('resposta obrigatória (mín. 10 caracteres): o que foi feito e a evidência, ou por que descartou/reabriu');
  if (!String((a && a.agente_id) || '').trim()) throw new Error('agente_id obrigatório');
  return { id, status, resposta: resposta.slice(0, 4000) };
}


// Arquivar cartão (abacaxy_arquivar_video, problema id1): duplicado/substituído (ex.:
// compilação v1 ao lado da v2) ficava para sempre na coluna contando como trabalho.
// Arquivar NÃO apaga: marca arquivado+motivo+quem/quando, sai de overview/fila/lista
// (lista volta com incluir_arquivados=true), get_video segue lendo e desarquivar
// (arquivado=false) devolve o cartão à coluna em que estava. Motivo é obrigatório.
const cartaoAtivo = (e) => !(e && e.arquivado);
function validarArquivar(a) {
  const video_id = String((a && a.video_id) || '').trim();
  if (!video_id) throw new Error('video_id obrigatório');
  if (!String((a && a.agente_id) || '').trim()) throw new Error('agente_id obrigatório');
  const motivo = String((a && a.motivo) || '').trim();
  if (motivo.length < 10) throw new Error('motivo obrigatório (mín. 10 caracteres): por que arquivar/desarquivar (ex.: duplicado da v2 aprovada)');
  return { video_id, arquivado: !(a && a.arquivado === false), motivo: motivo.slice(0, 1000), ator: String(a.agente_id).trim() };
}

// Atualização de meta do painel (abacaxy_atualizar_meta): metas vivem no dataset
// `metas` e nenhuma ferramenta MCP editava — meta desatualizada (ex.: inscritos
// velhos) só mudava mexendo no banco na mão. Só atualiza meta EXISTENTE (id de
// abacaxy_overview), mescla `atual` sem apagar as outras chaves, número atual
// exige fonte (dado real, nunca inventado) e nada é apagado.
const META_ATUAL_CAMPOS = ['inscritos', 'horas', 'seguidores', 'vendas_brl', 'views'];
const META_ALVO_CAMPOS = ['alvo_inscritos', 'alvo_horas', 'alvo_seguidores', 'alvo_vendas_brl', 'valor_mensal_brl'];
function mesclarMeta(meta, a, agora) {
  if (!meta || !meta.id) throw new Error('meta não encontrada');
  if (!String((a && a.agente_id) || '').trim()) throw new Error('agente_id obrigatório');
  const out = { ...meta };
  let mudou = false;
  if (a.titulo != null) { const t = String(a.titulo).trim(); if (!t) throw new Error('titulo vazio'); out.titulo = t.slice(0, 200); mudou = true; }
  if (a.prazo != null) {
    if (a.prazo !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(String(a.prazo))) throw new Error('prazo deve ser YYYY-MM-DD (ou vazio para limpar)');
    out.prazo = a.prazo || null; mudou = true;
  }
  if (a.pendencia != null) { out.pendencia = String(a.pendencia).trim().slice(0, 500) || null; mudou = true; }
  for (const c of META_ALVO_CAMPOS) {
    if (a[c] == null) continue;
    const n = Number(a[c]);
    if (!Number.isFinite(n) || n <= 0) throw new Error(c + ' deve ser número maior que zero');
    out[c] = n; mudou = true;
  }
  if (a.atual != null) {
    if (typeof a.atual !== 'object' || Array.isArray(a.atual)) throw new Error('atual deve ser objeto {inscritos, horas, seguidores, vendas_brl, views}');
    const chaves = Object.keys(a.atual);
    if (!chaves.length) throw new Error('atual vazio — informe ao menos um número lido de verdade');
    for (const k of chaves) {
      if (!META_ATUAL_CAMPOS.includes(k)) throw new Error('atual.' + k + ' desconhecido — use ' + META_ATUAL_CAMPOS.join(', '));
      const n = Number(a.atual[k]);
      if (!Number.isFinite(n) || n < 0) throw new Error('atual.' + k + ' deve ser número >= 0 (sem leitura, não envie o campo)');
    }
    if (!String(a.fonte || '').trim()) throw new Error('fonte obrigatória ao atualizar número atual (de onde o número foi lido)');
    out.atual = { ...(meta.atual || {}) };
    for (const k of chaves) out.atual[k] = Number(a.atual[k]);
    mudou = true;
  }
  if (a.fonte != null && String(a.fonte).trim()) { out.fonte = String(a.fonte).trim().slice(0, 300); mudou = true; }
  if (!mudou) throw new Error('nada para atualizar — informe titulo, prazo, alvo_*, pendencia ou atual+fonte');
  out.atualizado_em = agora || new Date().toISOString();
  out.atualizado_por = String(a.agente_id).trim();
  return out;
}

// Criação de meta (abacaxy_criar_meta): canal novo (ex.: Meditação do Dia,
// 16/12) nasce sem as metas youtube-10k/monetizacao/instagram dos demais e a
// atualização só mexe em meta existente. Cria com id slug único, grupo válido
// e pelo menos um alvo; número atual continua exigindo fonte (mesclarMeta).
const META_GRUPOS = ['youtube', 'instagram', 'shopee', 'planos', 'outros'];
function montarMetaNova(a, agora) {
  const id = String((a && a.id) || '').trim();
  if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(id)) throw new Error('id da meta deve ser slug minúsculo com hífens (ex.: youtube-10k-meditacao-do-dia)');
  const titulo = String((a && a.titulo) || '').trim();
  if (!titulo) throw new Error('titulo obrigatório');
  const grupo = String((a && a.grupo) || '').trim();
  if (!META_GRUPOS.includes(grupo)) throw new Error('grupo deve ser um de: ' + META_GRUPOS.join(', '));
  if (!META_ALVO_CAMPOS.some((c) => a[c] != null)) throw new Error('informe ao menos um alvo (alvo_inscritos, alvo_horas, alvo_seguidores, alvo_vendas_brl ou valor_mensal_brl)');
  const base = { id, titulo: titulo.slice(0, 200), grupo, atual: {} };
  if (a.canal_id != null && String(a.canal_id).trim()) base.canal_id = String(a.canal_id).trim().slice(0, 80);
  if (a.instagram != null && String(a.instagram).trim()) base.instagram = String(a.instagram).trim().slice(0, 80);
  if (a.tipo != null && String(a.tipo).trim()) base.tipo = String(a.tipo).trim().slice(0, 40);
  const nova = mesclarMeta(base, { ...a, titulo: base.titulo }, agora);
  nova.criado_em = nova.atualizado_em;
  nova.criado_por = nova.atualizado_por;
  return nova;
}

const TOOLS = [
  { name: 'abacaxy_overview', description: 'Resumo da operação: canais, último snapshot de métricas, vídeos por etapa, metas, atividades recentes. Use primeiro.', inputSchema: { type: 'object', properties: {} },
    run: async () => {
      const all = await lerParcial(['canais','metricas','episodios','metas','meta'], ['atividades']);
      const canais = (ds(all, 'canais') || {}).canais || [];
      const snaps = (ds(all, 'metricas') || {}).snapshots || [];
      const epsTodos = (ds(all, 'episodios') || {}).episodios || []; const eps = epsTodos.filter(cartaoAtivo);
      const etapas = {}; eps.forEach((e) => { etapas[e.etapa_label] = (etapas[e.etapa_label] || 0) + 1; });
      const porFase = {}; FASES.forEach((f) => { porFase[f] = 0; }); eps.forEach((e) => { const f = faseDe(e); if (f) porFase[f]++; });
      const videosPorCanal = {}; canais.forEach((c) => { videosPorCanal[c.id] = { total: 0, no_ar: 0, agendado: 0 }; });
      eps.forEach((e) => { const v = videosPorCanal[e.canal_id] || (videosPorCanal[e.canal_id] = { total: 0, no_ar: 0, agendado: 0 }); v.total++; const f = faseDe(e); if (f === 'no_ar') v.no_ar++; if (f === 'agendado') v.agendado++; });
      return tx({ atualizado_em: (all.datasets.meta || {}).updated_at, ultima_sincronizacao_youtube: ultimaSincronizacao(canais), videos_por_fase: porFase, total_cartoes: eps.length, total_arquivados: epsTodos.length - eps.length,
        metricas_totais: { inscritos: somarCanais(canais, 'inscritos'), views_total: somarCanais(canais, 'views_total'), videos_publicos: somarCanais(canais, 'videos_publicos'), nota: 'Soma das métricas atuais de TODOS os canais do banco (dataset canais, atualizado pelo /api/sync). Canal sem métrica não entra na soma.' },
        canais: canais.map((c) => ({ id: c.id, nome: c.nome, plataforma: c.plataforma, status: c.status_label, handle: c.handle || null, channel_id: c.channel_id || null, logo_url: c.logo_url || null, banner_url: c.banner_url || null, metricas: metricasCanal(c), videos: videosPorCanal[c.id] || { total: 0, no_ar: 0, agendado: 0 }, bloqueadores: c.bloqueadores || [] })),
        redes_sociais: ultimasRedes(snaps), ultimo_snapshot: normalizarSnapshot(snaps[snaps.length - 1] || null), videos_por_etapa: etapas, metas: ((ds(all, 'metas') || {}).metas || []).map((m) => ({ id: m.id, titulo: m.titulo, atual: m.atual, alvo: m.alvo })), atividades_recentes: all.atividades.slice(0, 10) });
    } },
  { name: 'abacaxy_sync_youtube', description: 'Puxa o YouTube agora (página pública + feed dos 5 canais) e grava inscritos/views/vídeos públicos no banco; vídeo da fila já público sai da fila. Trava no servidor: no máximo 1 leitura a cada 15 min — chamar toda rodada do cron de 5 min é seguro, ele pula se já sincronizou. forcar=true ignora a trava (uso pontual). Nunca publica/agenda/aprova vídeo.', inputSchema: { type: 'object', properties: { forcar: { type: 'boolean' } } },
    run: async (a) => { const r = await executarSync('agente (MCP)', { forcar: !!(a && a.forcar) }); if (r.status >= 400) throw new Error((r.corpo && r.corpo.erro) || ('sync falhou: ' + r.status)); return tx(r.corpo); } },
  { name: 'abacaxy_renovar_websub', description: 'Reassina os 5 canais no hub WebSub do YouTube (notificação de vídeo publicado/atualizado, lease de 5 dias). Renovar 1x por dia é suficiente; o cron diário da Vercel também faz isso. Devolve status por canal (202/204 = aceito pelo hub).', inputSchema: { type: 'object', properties: {} },
    run: async () => { const r = await renovarCanais(); if (r.status >= 400) throw new Error('renovação WebSub falhou: ' + JSON.stringify(r.corpo)); return tx(r.corpo); } },
  { name: 'abacaxy_list_channels', description: 'Lista os canais com status, métricas e bloqueadores.', inputSchema: { type: 'object', properties: {} },
    run: async () => tx(((ds(await lerParcial(['canais']), 'canais')) || {}).canais || []) },
  { name: 'abacaxy_list_videos', description: 'Lista vídeos/episódios da produção com etapa, link do vídeo para revisão (video_revisao_url), link publicado, trava e o que cada etapa já entregou (producao: pauta, roteiro, capa, thumbnail, descricao, audio, montagem). Filtro opcional por etapa (1-11, numeração antiga), fase (pauta | roteiro | capa | thumbnail | descricao | afiliado | audio | montagem | revisao | aprovado | agendado | no_ar) ou canal_id. Cada vídeo traz fase e fase_ordem (1-12), capa_url (capa do livro/produto) e thumb_url (miniatura do YouTube) separados, afiliado {url, sub_id, comissao_pct...} e agendado_para (data/hora real do agendamento). Para ver os textos completos use abacaxy_get_video. PAGINAÇÃO (opcional): limite (1-500) + deslocamento devolvem {total, limite, deslocamento, proximo_deslocamento, videos} em vez da lista inteira — use em fases grandes (ex.: montagem) e siga proximo_deslocamento até null. Sem limite/deslocamento, devolve a lista inteira como antes.', inputSchema: { type: 'object', properties: { etapa: { type: 'integer' }, fase: { type: 'string', enum: FASES }, canal_id: { type: 'string' }, incluir_arquivados: { type: 'boolean', description: 'true traz também cartões arquivados (padrão: fora)' }, limite: { type: 'integer', minimum: 1, maximum: 500 }, deslocamento: { type: 'integer', minimum: 0 } } },
    run: async (a) => { const lista = ((((ds(await lerParcial(['episodios']), 'episodios')) || {}).episodios || []).filter((e) => (a.incluir_arquivados || cartaoAtivo(e)) && (a.etapa == null || e.etapa === a.etapa) && (!a.fase || faseDe(e) === a.fase) && (!a.canal_id || e.canal_id === a.canal_id)).map((e) => ({ id: e.id, canal_id: e.canal_id, numero: e.numero, titulo: e.titulo, formato: e.formato || 'longo', etapa: e.etapa, etapa_label: e.etapa_label, fase: faseDe(e), fase_ordem: FASES.indexOf(faseDe(e)) + 1, etapa_sub: e.etapa_sub || null, capa_url: capaUrl(e), tags: tagsDe(e), afiliado: e.afiliado || null, travado: !!e.travado, travado_motivo: e.travado_motivo || null, arquivado: !!e.arquivado, arquivado_motivo: e.arquivado_motivo || null, video_revisao_url: e.video_revisao_url || null, url_publica: e.url_publica || null, thumb_url: thumbUrl(e), data_prevista: e.data_prevista || null, agendado_para: e.agendado_para || null, revisao: e.revisao || null, producao: resumoProducao(e.producao), views: e.metricas && e.metricas.views }))); const pg = paginar(lista, a); return tx(pg ? { total: pg.total, limite: pg.limite, deslocamento: pg.deslocamento, proximo_deslocamento: pg.proximo_deslocamento, videos: pg.itens } : lista); } },
  { name: 'abacaxy_get_video', description: 'Tudo de um vídeo: cadastro, entregas de cada etapa (com textos completos de pauta, roteiro, descrição), links e revisão.', inputSchema: { type: 'object', required: ['video_id'], properties: { video_id: { type: 'string' } } },
    run: async (a) => {
      const e = ((((ds(await lerParcial(['episodios']), 'episodios')) || {}).episodios) || []).find((x) => x.id === a.video_id);
      if (!e) return tx({ erro: 'vídeo não encontrado' });
      /* A leitura geral traz só o começo dos textos longos; aqui o agente recebe o texto completo de cada etapa. */
      const p = e.producao || {};
      await Promise.all(Object.keys(p).filter((k) => p[k] && p[k].texto_parcial).map((k) => rpc('abacaxi_entrega_texto', { p_video: e.id, p_etapa: k })
        .then((t) => { p[k] = Object.assign({}, p[k], { texto: t.texto }); delete p[k].texto_parcial; delete p[k].texto_tam; }).catch(() => {})));
      return tx(Object.assign({}, e, { capa_url: capaUrl(e), thumb_url: thumbUrl(e), tags: tagsDe(e) }));
    } },
  { name: 'abacaxy_registrar_etapa', description: 'USE A CADA ETAPA DA PRODUÇÃO. Registra o que foi entregue numa etapa do vídeo para aparecer no painel na hora: etapa = pauta | roteiro | capa | thumbnail | descricao | afiliado | audio | montagem (capa = capa do livro/produto, vira capa_url; thumbnail = miniatura do YouTube, vira thumb_url; afiliado = link de afiliado: nesta etapa o objeto afiliado {url, sub_id, comissao_pct} é OBRIGATÓRIO; nas outras etapas NÃO envie afiliado (o que já está gravado no cartão é preservado, nunca apagado); status = fazendo (começou) ou pronto (terminou, com url e/ou texto da entrega). Roteiro/pauta/descrição: mande o texto. Capa/thumbnail/áudio/montagem: mande o link https do arquivo. Descrição pronta sem link de afiliado deixa o cartão esperando na coluna Link de afiliado até alguém registrar o afiliado (se o texto da descrição já traz o link da Shopee/Amazon, o cartão segue direto para o Áudio). O cartão anda sozinho até Montagem. Montagem pronta: grave o link Não listado com abacaxy_add_video (video_revisao_url) e mova para 8 com abacaxy_move_video. Nas etapas de arquivo (capa/thumbnail/áudio/montagem) a url tem que ser o https do arquivo — link de afiliado/loja (Shopee/Amazon/etc.) é recusado aqui e vai na etapa afiliado. Registrar etapa NÃO destrava o cartão: travado/travado_motivo são preservados; destravar é explícito com abacaxy_add_video travado=false.',
    inputSchema: { type: 'object', required: ['video_id', 'etapa', 'status', 'agente_id'], properties: { video_id: { type: 'string' }, etapa: { type: 'string', enum: ['pauta', 'roteiro', 'capa', 'thumbnail', 'descricao', 'afiliado', 'audio', 'montagem'] }, status: { type: 'string', enum: ['fazendo', 'pronto'] }, url: { type: 'string', description: 'link https do arquivo entregue (em afiliado: o link de afiliado)' }, afiliado: { type: 'object', description: 'só em etapa=afiliado: {url, sub_id, comissao_pct, comissao_por_venda_brl, loja, preco_brl, plataforma}' }, texto: { type: 'string', description: 'texto da entrega (roteiro, pauta, descrição)' }, arquivo: { type: 'string', description: 'nome do arquivo, se houver' }, agente_id: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_video_producao', { p_payload: { video_id: a.video_id, etapa: a.etapa, status: a.status, url: validarUrlEtapa(a.etapa, a.url), texto: a.texto || null, arquivo: a.arquivo || null, ...(a.etapa === 'afiliado' || a.afiliado ? { afiliado: a.afiliado || null } : {}), ator: a.agente_id } })) },
  { name: 'abacaxy_aprovar_video', description: 'Só para o Assistente de Aprovação do Presidente (cargo assistente-aprovacao, assuma com abacaxy_take_role). Depois de ASSISTIR o vídeo de revisão (video_revisao_url) inteiro: decisao aprovar (vai para Aprovados) ou ajuste (volta para Montagem; nota obrigatória dizendo o que corrigir). O banco recusa qualquer outro agente.',
    inputSchema: { type: 'object', required: ['video_id', 'agente_id', 'decisao'], properties: { video_id: { type: 'string' }, agente_id: { type: 'string' }, decisao: { type: 'string', enum: ['aprovar', 'ajuste'] }, nota: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_video_etapa', { p_payload: { video_id: a.video_id, etapa: a.decisao === 'aprovar' ? 9 : 7, nota: a.nota || null, ator: a.agente_id, ator_tipo: 'agente' } })) },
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
    run: async () => tx((await lerParcial([], ['problemas'])).problemas || []) },
  { name: 'abacaxy_responder_problema', description: 'Responde um problema do app (id de abacaxy_list_problemas) e muda o status: resolvido (corrigido, resposta com a evidência: PR/deploy/teste/leitura de volta), descartado (não é problema/duplicado, resposta com o motivo) ou aberto (reabrir, resposta dizendo o que voltou). Resposta é obrigatória — problema nunca fecha sem evidência e nada é apagado.', inputSchema: { type: 'object', required: ['id', 'resposta', 'agente_id'], properties: { id: { type: 'integer', description: 'id do problema em abacaxy_list_problemas' }, status: { type: 'string', enum: ['resolvido', 'descartado', 'aberto'], description: 'padrão resolvido' }, resposta: { type: 'string', description: 'o que foi feito + evidência (ou motivo do descarte/reabertura)' }, agente_id: { type: 'string' } } },
    run: async (a) => { const v = validarRespostaProblema(a); return tx(await rpc('abacaxi_problema', { p_payload: { id: v.id, status: v.status, resposta: v.resposta, de: a.agente_id } })); } },
  { name: 'abacaxy_atualizar_meta', description: 'Atualiza uma meta EXISTENTE do painel (id vem de abacaxy_overview, ex.: youtube-10k-dobra, monetizacao-dobra, shopee-100k): titulo, prazo (YYYY-MM-DD), alvos (alvo_inscritos, alvo_horas, alvo_seguidores, alvo_vendas_brl, valor_mensal_brl), pendencia e o número atual (atual: {inscritos, horas, seguidores, vendas_brl, views} — mescla sem apagar as outras chaves). Número atual exige fonte (de onde foi lido de verdade); sem leitura, não envie o campo — nunca invente. Não cria meta nova nem apaga nada.', inputSchema: { type: 'object', required: ['id', 'agente_id'], properties: { id: { type: 'string', description: 'id da meta em abacaxy_overview' }, agente_id: { type: 'string' }, titulo: { type: 'string' }, prazo: { type: 'string', description: 'YYYY-MM-DD; vazio limpa' }, pendencia: { type: 'string' }, fonte: { type: 'string', description: 'obrigatória com atual' }, atual: { type: 'object', properties: { inscritos: { type: 'number' }, horas: { type: 'number' }, seguidores: { type: 'number' }, vendas_brl: { type: 'number' }, views: { type: 'number' } } }, alvo_inscritos: { type: 'number' }, alvo_horas: { type: 'number' }, alvo_seguidores: { type: 'number' }, alvo_vendas_brl: { type: 'number' }, valor_mensal_brl: { type: 'number' } } },
    run: async (a) => {
      const id = String((a && a.id) || '').trim();
      if (!id) throw new Error('id da meta obrigatório (veja abacaxy_overview)');
      const all = await lerParcial(['metas']);
      const atualDs = ds(all, 'metas') || {};
      const lista = Array.isArray(atualDs.metas) ? atualDs.metas : [];
      const idx = lista.findIndex((m) => m && m.id === id);
      if (idx < 0) throw new Error('meta ' + id + ' não existe — ids atuais: ' + lista.map((m) => m && m.id).filter(Boolean).join(', '));
      const nova = mesclarMeta(lista[idx], a);
      const depois = lista.slice(); depois[idx] = nova;
      await rpc('abacaxi_put_dataset', { p_name: 'metas', p_payload: { ...atualDs, metas: depois }, p_fonte: 'abacaxy_atualizar_meta (' + a.agente_id + ')' });
      const conf = await lerParcial(['metas']);
      const gravada = (((ds(conf, 'metas') || {}).metas) || []).find((m) => m && m.id === id);
      if (!gravada || gravada.atualizado_em !== nova.atualizado_em) throw new Error('meta não confirmada na releitura; confira abacaxy_overview antes de repetir');
      await rpc('abacaxi_ingest', { p_tipo: 'atividade', p_payload: { ator: a.agente_id, tipo: 'cadastro', entidade: 'meta', entidade_id: id, mensagem: 'Meta atualizada: ' + (nova.titulo || id) } }).catch(() => {});
      return tx({ ok: true, meta: gravada, total_metas: depois.length });
    } },
  { name: 'abacaxy_criar_meta', description: 'Cria uma meta NOVA do painel (ex.: canal novo sem metas youtube-10k-<canal>/monetizacao-<canal>/instagram-50k-<canal>): id slug único, titulo, grupo (youtube, instagram, shopee, planos, outros), canal_id quando for de canal, prazo (YYYY-MM-DD), pendencia e ao menos um alvo (alvo_inscritos, alvo_horas, alvo_seguidores, alvo_vendas_brl, valor_mensal_brl). Número atual (atual) exige fonte de leitura real, nunca invente. Id já existente é recusado — para mudar meta existente use abacaxy_atualizar_meta. Nada é apagado.', inputSchema: { type: 'object', required: ['id', 'titulo', 'grupo', 'agente_id'], properties: { id: { type: 'string', description: 'slug único, ex.: youtube-10k-meditacao-do-dia' }, titulo: { type: 'string' }, grupo: { type: 'string', enum: ['youtube', 'instagram', 'shopee', 'planos', 'outros'] }, canal_id: { type: 'string' }, instagram: { type: 'string' }, tipo: { type: 'string' }, agente_id: { type: 'string' }, prazo: { type: 'string', description: 'YYYY-MM-DD' }, pendencia: { type: 'string' }, fonte: { type: 'string', description: 'obrigatória com atual' }, atual: { type: 'object', properties: { inscritos: { type: 'number' }, horas: { type: 'number' }, seguidores: { type: 'number' }, vendas_brl: { type: 'number' }, views: { type: 'number' } } }, alvo_inscritos: { type: 'number' }, alvo_horas: { type: 'number' }, alvo_seguidores: { type: 'number' }, alvo_vendas_brl: { type: 'number' }, valor_mensal_brl: { type: 'number' } } },
    run: async (a) => {
      const nova = montarMetaNova(a);
      const all = await lerParcial(['metas']);
      const atualDs = ds(all, 'metas') || {};
      const lista = Array.isArray(atualDs.metas) ? atualDs.metas : [];
      if (lista.some((m) => m && m.id === nova.id)) throw new Error('meta ' + nova.id + ' já existe — use abacaxy_atualizar_meta');
      const depois = lista.concat([nova]);
      await rpc('abacaxi_put_dataset', { p_name: 'metas', p_payload: { ...atualDs, metas: depois }, p_fonte: 'abacaxy_criar_meta (' + a.agente_id + ')' });
      const conf = await lerParcial(['metas']);
      const gravada = (((ds(conf, 'metas') || {}).metas) || []).find((m) => m && m.id === nova.id);
      if (!gravada || gravada.criado_em !== nova.criado_em) throw new Error('meta nova não confirmada na releitura; confira abacaxy_overview antes de repetir');
      await rpc('abacaxi_ingest', { p_tipo: 'atividade', p_payload: { ator: a.agente_id, tipo: 'cadastro', entidade: 'meta', entidade_id: nova.id, mensagem: 'Meta criada: ' + nova.titulo } }).catch(() => {});
      return tx({ ok: true, meta: gravada, total_metas: depois.length });
    } },
  { name: 'abacaxy_org_chart', description: 'Organograma da empresa Abacaxy: cargos, função, o que cada um entrega, a quem responde, equipe e regras. Passe cargo_id (ex.: editor, supervisor, roteirista-dobra) para ver só o seu cargo, seu chefe e sua equipe. Agentes rodam no Muse.',
    inputSchema: { type: 'object', properties: { cargo_id: { type: 'string' } } },
    run: async (a) => {
      const emp = ds(await lerParcial(['empresa']), 'empresa') || {};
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
    run: async () => tx(((ds(await lerParcial(['agentes']), 'agentes')) || {}).agentes || []) },
  { name: 'abacaxy_report_agent_run', description: 'Registra uma execução REAL de agente. ATENÇÃO: `resultado` é o ESTADO da execução e só aceita em_execucao | concluido | parcial | falhou | bloqueado — a frase do que foi feito vai em `resumo` (frase livre em resultado é recusada). Ao COMEÇAR uma tarefa envie resultado=em_execucao (você aparece sentado trabalhando no Escritório); ao TERMINAR envie o mesmo id com concluido, parcial, falhou ou bloqueado e o texto em resumo. Use o agente_id do abacaxy_take_role.',
    inputSchema: { type: 'object', required: ['id', 'agente_id', 'tarefa', 'resultado'], properties: { id: { type: 'string' }, agente_id: { type: 'string' }, tarefa: { type: 'string' }, inicio: { type: 'string' }, fim: { type: 'string' }, resultado: { type: 'string', enum: RESULTADOS_EXECUCAO, description: 'ESTADO da execução (não é texto livre). O que foi feito vai em resumo.' }, resumo: { type: 'string', description: 'frase do que foi feito/resultado em linguagem natural' }, erro: { type: 'string' }, registro_fonte: { type: 'string' } } },
    run: async (a) => { const e = erroResultadoExecucao(a.resultado); if (e) throw new Error(e); return tx(await rpc('abacaxi_ingest', { p_tipo: 'agente_execucao', p_payload: comInicioExecucao(a) })); } },
  { name: 'abacaxy_report_metrics_snapshot', description: 'Registra o snapshot diário de métricas (se o dia já existe, atualiza os campos enviados; null não apaga valor existente). Campos desconhecidos = null, nunca 0.',
    inputSchema: { type: 'object', required: ['data', 'fonte'], properties: { data: { type: 'string', description: 'YYYY-MM-DD' }, fonte: { type: 'string' }, youtube: { type: 'object' }, instagram: { type: 'object' }, tiktok: { type: 'object' }, facebook: { type: 'object' }, redes_sociais: { type: 'array', description: 'contas das outras redes: {rede, handle, canal_id, seguidores, posts, views, status ok|sem_acesso, fonte}' }, shopee: { type: 'object' } } },
    run: async (a) => tx(await rpc('abacaxi_ingest', { p_tipo: 'metricas_snapshot', p_payload: a })) },
  { name: 'abacaxy_registrar_redes_sociais', description: 'Registra os números das OUTRAS redes (Instagram, TikTok, Facebook) lidos de verdade: seguidores/posts/views por conta, com fonte e data. Sem acesso à conta = status sem_acesso e números null, nunca inventar. Grava no snapshot do dia (painel lê daí) e na tabela metricas_redes_sociais quando a migration 056 estiver aplicada. A rotina de sync chama isto depois de ler os connectors/páginas públicas.', inputSchema: { type: 'object', required: ['redes_sociais', 'agente_id'], properties: { data: { type: 'string', description: 'YYYY-MM-DD (padrão hoje)' }, fonte: { type: 'string' }, agente_id: { type: 'string' }, redes_sociais: { type: 'array', items: { type: 'object', required: ['rede', 'handle'], properties: { rede: { type: 'string', enum: ['instagram', 'tiktok', 'facebook'] }, handle: { type: 'string' }, canal_id: { type: 'string' }, nome: { type: 'string' }, url: { type: 'string' }, seguidores: { type: 'integer' }, posts: { type: 'integer' }, views: { type: 'integer' }, curtidas: { type: 'integer' }, status: { type: 'string', enum: ['ok', 'sem_acesso'] }, fonte: { type: 'string' } } } } } },
    run: async (a) => { const v = validarRedesSociais(a);
      const snap = await rpc('abacaxi_ingest', { p_tipo: 'metricas_snapshot', p_payload: { data: v.data, fonte: v.fonte, redes_sociais: v.redes_sociais } });
      let tabela = 'migration 056 pendente (só snapshot)';
      try { await rpc('abacaxi_redes_sociais', { p_payload: { data: v.data, redes_sociais: v.redes_sociais } }); tabela = 'gravado'; } catch (e) { if (!/PGRST202|abacaxi_redes_sociais|404|Could not find/i.test(e.message)) throw e; }
      return tx({ ok: true, data: v.data, contas: v.redes_sociais.length, snapshot: snap, tabela_metricas_redes_sociais: tabela }); } },
  { name: 'abacaxy_listar_redes_sociais', description: 'Última leitura de cada conta das outras redes (Instagram/TikTok/Facebook): seguidores, posts, views, fonte e data. Conta sem acesso aparece como sem_acesso, sem número inventado.', inputSchema: { type: 'object', properties: {} },
    run: async () => { const snaps = (ds(await lerParcial(['metricas']), 'metricas') || {}).snapshots || []; return tx({ redes_sociais: ultimasRedes(snaps) }); } },
  { name: 'abacaxy_report_routine_run', description: 'Registra a execução de uma rotina automática.',
    inputSchema: { type: 'object', required: ['rotina_id', 'resultado'], properties: { rotina_id: { type: 'string' }, resultado: { type: 'string' }, inicio: { type: 'string' }, fim: { type: 'string' }, duracao_s: { type: 'integer' }, resumo: { type: 'string' }, erro: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_ingest', { p_tipo: 'rotina_execucao', p_payload: a })) },
  { name: 'abacaxy_production_queue', description: 'Fila de produção por coluna (estilo Trello). `colunas` traz as 12 etapas na ordem (pauta, roteiro, capa, thumbnail, descricao, afiliado, audio, montagem, revisao, aprovado, agendado, no_ar) com contagem e os vídeos de cada uma; Agendado mostra agendado_para (data/hora real) e No ar mostra url_publica. Os grupos antigos (pauta, producao, revisao_humana, aprovados, agendados, publicados) continuam no resultado. PAGINAÇÃO (opcional): limite_por_coluna (1-500) corta os vídeos de cada coluna/grupo nesse teto (total de cada coluna segue o número real e truncado=true marca o corte) — para a fila inteira sem corte, não passe o parâmetro; para ler uma fase grande por completo, use abacaxy_list_videos com limite/deslocamento.', inputSchema: { type: 'object', properties: { canal_id: { type: 'string' }, limite_por_coluna: { type: 'integer', minimum: 1, maximum: 500 } } },
    run: async (a) => {
      const eps = (((ds(await lerParcial(['episodios']), 'episodios')) || {}).episodios || []).filter(cartaoAtivo);
      const col = (e) => e.etapa <= 1 ? 'pauta' : e.etapa <= 7 ? 'producao' : e.etapa === 8 ? 'revisao_humana' : e.etapa === 9 ? 'aprovados' : e.etapa === 10 ? 'agendados' : 'publicados';
      const out = { pauta: [], producao: [], revisao_humana: [], aprovados: [], agendados: [], publicados: [] };
      const colunas = FASES.map((f, i) => ({ fase: f, nome: FASE_NOMES[i], ordem: i + 1, total: 0, videos: [] }));
      eps.filter((e) => !a.canal_id || e.canal_id === a.canal_id).forEach((e) => { const f = faseDe(e), c = colunas[FASES.indexOf(f)]; if (c) { c.total++; c.videos.push({ id: e.id, canal_id: e.canal_id, titulo: e.titulo, formato: e.formato || 'longo', fase: f, etapa: e.etapa, etapa_sub: e.etapa_sub || null, capa_url: capaUrl(e), thumb_url: thumbUrl(e), tags: tagsDe(e), afiliado: e.afiliado || null, agendado_para: f === 'agendado' ? (e.agendado_para || null) : undefined, url_publica: f === 'no_ar' ? (e.url_publica || null) : undefined, video_revisao_url: e.video_revisao_url || null, responsavel: e.responsavel || null, travado: !!e.travado, travado_motivo: e.travado_motivo || null }); } });
      out.colunas = colunas;
      eps.filter((e) => !a.canal_id || e.canal_id === a.canal_id).forEach((e) => out[col(e)].push({ id: e.id, canal_id: e.canal_id, titulo: e.titulo, formato: e.formato || 'longo', thumb_url: thumbUrl(e), video_revisao_url: e.video_revisao_url || null, etapa: e.etapa, etapa_label: e.etapa_label, fase: faseDe(e), etapa_sub: e.etapa_sub || null, agendado_para: e.agendado_para || null, responsavel: e.responsavel || null, revisao: e.revisao || null, travado: !!e.travado, travado_motivo: e.travado_motivo || null, producao: resumoProducao(e.producao) }));
      if (a.limite_por_coluna != null) {
        const teto = inteiro(a.limite_por_coluna, 1, 500, 100);
        colunas.forEach((c) => { c.truncado = c.videos.length > teto; c.videos = c.videos.slice(0, teto); });
        ['pauta', 'producao', 'revisao_humana', 'aprovados', 'agendados', 'publicados'].forEach((k) => { out[k] = out[k].slice(0, teto); });
        out.limite_por_coluna = teto;
      }
      return tx(out);
    } },
  { name: 'abacaxy_move_video', description: 'Move um vídeo no fluxo de produção. Informe etapa (1-11, numeração antiga) OU fase (pauta | roteiro | capa | thumbnail | descricao | afiliado | audio | montagem | revisao | aprovado | agendado | no_ar). Descrição e Link de afiliado são colunas separadas da mesma etapa 5: use fase para distinguir. Agentes podem mover entre as etapas 1-8 (8 = enviar para Revisão humana; exige video_revisao_url gravado antes, via abacaxy_add_video). Aprovar (etapa 9) só o Presidente ou o agente do cargo assistente-aprovacao (use abacaxy_aprovar_video). Agendado (10) e no_ar (11): vídeo aprovado segue o fluxo normal. FATO EXTERNO: se o vídeo JÁ foi agendado/publicado no YouTube e o cartão não tem aprovação registrada (ex.: preso em Montagem), mova direto informando a evidência — fase=agendado com agendado_para (data/hora reais, ISO 8601) ou fase=no_ar com url_publica (link público real, https; data_publicacao se souber). Isso NÃO cria aprovação nem aprovador (revisao continua null), NÃO gera notificação de aprovação e fica marcado em fato_externo no cartão; sem a evidência o banco recusa. Aprovar continua só pelo caminho da etapa 9. DEVOLUÇÃO: vídeo desagendado no Studio volta de agendado para revisao (reprovado) ou aprovado (só desagendou) informando nota com o motivo — limpa agendado_para e fica auditado; publicado não volta por agente; aprovado SEM revisão registrada volta para revisao com nota (nunca foi aprovado de verdade; aprovado com revisão não volta por agente). Para trocar a url_publica e/ou video_revisao_url de vídeo já no_ar (substituição no YouTube: informe os dois links novos) ou reagendar vídeo já agendado, mova para a MESMA fase informando a nova url_publica/video_revisao_url/agendado_para e nota com o motivo — fica auditado. Para só corrigir o campo sem mover (ex.: video_revisao_url apontando p/ vídeo excluído), use abacaxy_add_video com id + video_revisao_url, SEM etapa/fase. Ao agendar, informe também video_revisao_url (ou url_publica) com o link do vídeo: fica gravado em video_revisao_url (agendado ainda não é público). O banco recusa transições inválidas.',
    inputSchema: { type: 'object', required: ['video_id', 'ator'], properties: { video_id: { type: 'string' }, etapa: { type: 'integer', minimum: 1, maximum: 11 }, fase: { type: 'string', enum: FASES }, ator: { type: 'string', description: 'id do agente que está agindo' }, responsavel: { type: 'string' }, nota: { type: 'string' }, url_publica: { type: 'string' }, video_revisao_url: { type: 'string', description: 'link https do vídeo agendado/não listado; gravado ao agendar e ao trocar URL de vídeo já no_ar (mesma fase)' }, agendado_para: { type: 'string' }, data_publicacao: { type: 'string' } } },
    run: async (a) => {
      if (a.fase == null && a.etapa == null) throw new Error('informe etapa (1-11) ou fase');
      return tx(await rpc(a.fase != null ? 'abacaxi_video_fase' : 'abacaxi_video_etapa', { p_payload: { ...a, ator_tipo: 'agente' } }));
    } },
  { name: 'abacaxy_arquivar_video', description: 'Arquiva (ou desarquiva com arquivado=false) um cartão duplicado/substituído/cancelado, com motivo obrigatório. NÃO apaga nada: o cartão sai do quadro, da fila e das contagens, continua legível em abacaxy_get_video e em abacaxy_list_videos com incluir_arquivados=true, e desarquivar devolve à coluna em que estava. Use para duplicado de versão aprovada — nunca para esconder vídeo com problema (para isso: travado com motivo).', inputSchema: { type: 'object', required: ['video_id', 'motivo', 'agente_id'], properties: { video_id: { type: 'string' }, arquivado: { type: 'boolean', description: 'true arquiva (padrão); false desarquiva' }, motivo: { type: 'string', description: 'por que arquivar/desarquivar (mín. 10 caracteres)' }, agente_id: { type: 'string' } } },
    run: async (a) => {
      const v = validarArquivar(a);
      try { return tx(await rpc('abacaxi_video_arquivar', { p_payload: v })); }
      catch (e) {
        if (/PGRST202|abacaxi_video_arquivar|404|Could not find/i.test(e.message)) throw new Error('arquivar ainda não está no banco: migration 058 pendente de aplicação no Supabase (passo do Vinícius); nada foi alterado');
        throw e;
      }
    } },
  { name: 'abacaxy_notificacoes_caxy', description: 'CANAL DE LEITURA IMEDIATA DO CAXY: decisões de revisão feitas no painel (Vinícius) ou por abacaxy_aprovar_video, uma notificação por decisão: tipo aprovacao | ajuste, com video_id, canal_id, titulo, aprovador, decidido_em, nota e agendado_para. acao=listar (padrão): devolve as pendentes (ainda não entregues) e as que o webhook falhou; incluir_enviadas=true traz também as entregues. acao=marcar_entregue com id (ou ids): marca como lida/entregue para não aparecer de novo. Chame no começo de cada execução do Caxy e ao ser acordado. A mesma decisão nunca gera duas notificações.',
    inputSchema: { type: 'object', properties: { acao: { type: 'string', enum: ['listar', 'marcar_entregue'] }, id: { type: 'string', description: 'id da notificação (marcar_entregue)' }, ids: { type: 'array', items: { type: 'string' }, description: 'vários ids (marcar_entregue)' }, incluir_enviadas: { type: 'boolean' }, limite: { type: 'integer', minimum: 1, maximum: 200 } } },
    run: async (a) => {
      if (a.acao === 'marcar_entregue') {
        if (!a.id && !(a.ids && a.ids.length)) throw new Error('informe id ou ids da notificação');
        const re = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if ([a.id].concat(a.ids || []).filter(Boolean).some((x) => !re.test(String(x)))) throw new Error('id de notificação inválido (uuid)');
        return tx(await rpc('abacaxi_caxy_notif', { p_payload: { op: 'entregue', id: a.id || null, ids: a.ids || null } }));
      }
      return tx(await rpc('abacaxi_caxy_notif', { p_payload: { op: 'listar', incluir_enviadas: !!a.incluir_enviadas, limite: a.limite || null } }));
    } },
  { name: 'abacaxy_video_history', description: 'Histórico de movimentos/aprovações de um vídeo.', inputSchema: { type: 'object', required: ['video_id'], properties: { video_id: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_video_historico', { p_video: a.video_id })) },
  { name: 'abacaxy_create_channel', description: 'Cria um canal NOVO no painel (fluxo permanente: canal novo não exige código novo). Idempotente: se o id já existe, devolve o canal existente sem duplicar. Informe id (minúsculas e hífen), nome, plataforma, handle, url e channel_id do YouTube (UC...) para o /api/sync e o WebSub pegarem o canal sozinhos. Só dados reais; métrica nasce vazia e é preenchida pela sincronização.',
    inputSchema: { type: 'object', required: ['id', 'nome'], properties: { id: { type: 'string', description: 'minúsculas e hífen, ex.: meditacao-do-dia' }, nome: { type: 'string' }, plataforma: { type: 'string', description: 'ex.: YouTube' }, handle: { type: 'string', description: 'ex.: @meditacaododiaoficial' }, url: { type: 'string' }, channel_id: { type: 'string', description: 'id UC... do canal no YouTube' }, instagram: { type: 'string' }, logo_url: { type: 'string' }, banner_url: { type: 'string' }, status: { type: 'string' }, status_label: { type: 'string' }, descricao_curta: { type: 'string' }, identidade: { type: 'object' }, proximo_passo: { type: 'string' }, ator: { type: 'string' } } },
    run: async (a) => {
      const id = String(a.id || '').trim();
      if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(id)) throw new Error('id inválido: use minúsculas, números e hífen (ex.: meditacao-do-dia)');
      if (!String(a.nome || '').trim()) throw new Error('nome é obrigatório');
      if (a.url && !/^https:\/\//.test(a.url)) throw new Error('url deve ser https');
      if (a.channel_id && !/^UC[A-Za-z0-9_-]{10,}$/.test(a.channel_id)) throw new Error('channel_id deve ser o id UC... do YouTube');
      const payload = { ator: a.ator || 'agente', id, slug: id, nome: a.nome, plataforma: a.plataforma || 'YouTube', handle: a.handle || null, url: a.url || null,
        channel_id: a.channel_id || null, instagram: a.instagram || null, logo_url: a.logo_url || null, banner_url: a.banner_url || null,
        status: a.status || 'no_ar', status_label: a.status_label || 'No ar', descricao_curta: a.descricao_curta || null,
        identidade: a.identidade || {}, bloqueadores: [], proximo_passo: a.proximo_passo || null };
      try { return tx(await rpc('abacaxi_create_canal', { p_payload: payload })); }
      catch (e) {
        // Migration 044 ainda não aplicada neste banco: caminho de reserva sem apagar nada.
        // Lê o dataset canais inteiro, anexa só se o id não existe e relê para conferir.
        if (!/PGRST202|abacaxi_create_canal|404|Could not find/i.test(e.message)) throw e;
        const all = await lerParcial(['canais']);
        const dsCanais = (all.datasets && all.datasets.canais) || {};
        const atual = dsCanais.payload || {};
        const lista = Array.isArray(atual.canais) ? atual.canais : [];
        const existente = lista.find((c) => c.id === id);
        if (existente) return tx({ ok: true, criado: false, ja_existia: true, canal: existente });
        const novo = { ...payload, metricas: {}, historico: [], criado_em: new Date().toISOString(), fonte: 'abacaxy_create_channel' };
        delete novo.ator;
        await rpc('abacaxi_put_dataset', { p_name: 'canais', p_payload: { ...atual, canais: lista.concat([novo]) }, p_fonte: 'abacaxy_create_channel (' + payload.ator + ')' });
        const conf = await lerParcial(['canais']);
        const depois = (((conf.datasets || {}).canais || {}).payload || {}).canais || [];
        const gravado = depois.find((c) => c.id === id);
        if (!gravado || depois.length !== lista.length + 1) throw new Error('canal não confirmado na releitura; confira abacaxy_list_channels antes de repetir');
        await rpc('abacaxi_ingest', { p_tipo: 'atividade', p_payload: { ator: payload.ator, tipo: 'cadastro', entidade: 'canal', entidade_id: id, mensagem: 'Canal criado no painel: ' + payload.nome + ' (' + id + ')' } }).catch(() => {});
        return tx({ ok: true, criado: true, via: 'put_dataset (migration 044 pendente)', total_canais: depois.length, canal: gravado });
      }
    } },
  { name: 'abacaxy_update_channel', description: 'Atualiza o cadastro de um canal: nome, url, handle, instagram, logo_url, banner_url, status, status_label, descricao_curta, identidade (objeto, mesclado), bloqueadores, proximo_passo. Só dados reais. Métricas NÃO entram aqui (use abacaxy_report_metrics_snapshot). Para enviar a imagem em si use abacaxy_upload_image.',
    inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string', description: 'id do canal no banco (ex.: dobra, meditacao-do-dia); canal novo entra por abacaxy_create_channel' }, ator: { type: 'string' }, nome: { type: 'string' }, url: { type: 'string' }, handle: { type: 'string' }, instagram: { type: 'string' }, logo_url: { type: 'string' }, banner_url: { type: 'string' }, status: { type: 'string' }, status_label: { type: 'string' }, descricao_curta: { type: 'string' }, identidade: { type: 'object' }, bloqueadores: { type: 'array', items: { type: 'string' } }, proximo_passo: { type: 'string' } } },
    run: async (a) => tx(await rpc('abacaxi_update_canal', { p_payload: { ator: 'agente', ...a } })) },
  { name: 'abacaxy_upload_image', description: 'Envia uma imagem para o Storage do Abacaxy e grava a URL no registro. Canal: canal_id + campo logo_url (quadrada) ou banner_url (2560x1440). Vídeo: video_id + campo thumb_url. Envie image_url (https público) OU image_base64 (PNG/JPG/WEBP/GIF, até 10 MB). Retorna a URL pública.',
    inputSchema: { type: 'object', required: ['campo'], properties: { canal_id: { type: 'string' }, video_id: { type: 'string' }, campo: { type: 'string', enum: ['logo_url', 'banner_url', 'thumb_url'] }, image_url: { type: 'string' }, image_base64: { type: 'string' }, ator: { type: 'string' } } },
    run: async (a) => tx(await salvarImagem(a, a.ator || 'agente')) },
  { name: 'abacaxy_add_video', description: 'Coloca um conteúdo NOVO na fila de produção (vídeo longo, short, reel, carrossel, post, story ou trailer), entre as etapas 1 e 8. Também atualiza cadastro de vídeo existente SEM mudar a etapa (inclusive aprovado/agendado/no ar: para corrigir o título de um cartão aprovado, mande só id + titulo, SEM etapa/fase — a etapa 9-11 é preservada; etapa/fase no payload de cartão existente é recusado pelo banco) (titulo, formato, capa_url (capa do livro/produto), thumb_url (miniatura do YouTube), afiliado {url, sub_id, comissao_pct...}, video_revisao_url, data_prevista, duracao_segundos, observacoes, responsavel, tags [array de textos, soma até 500 caracteres do YouTube]) — para mudar etapa use abacaxy_move_video. ANTES de mandar para Revisão humana: suba o vídeo final (a versão -upload.mp4, a mesma que vai ao ar) no YouTube como NÃO LISTADO e grave o link em video_revisao_url — sem esse link o banco recusa a etapa 8. id: minúsculas e hífen, ex.: dobra-short1-ep02.',
    inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, canal_id: { type: 'string' }, titulo: { type: 'string' }, formato: { type: 'string', enum: ['longo', 'short', 'reel', 'carrossel', 'post', 'story', 'trailer'] }, etapa: { type: 'integer', minimum: 1, maximum: 8 }, fase: { type: 'string', enum: FASES.slice(0, 8), description: 'alternativa a etapa ao criar' }, numero: { type: 'integer' }, capa_url: { type: 'string', description: 'capa do livro/produto (não é a thumbnail)' }, thumb_url: { type: 'string', description: 'miniatura do YouTube' }, afiliado: { type: 'object', description: '{url, sub_id, comissao_pct, comissao_por_venda_brl, loja, preco_brl, plataforma}' }, video_revisao_url: { type: 'string', description: 'link https do vídeo final para o humano assistir e aprovar (YouTube Não listado)' }, data_prevista: { type: 'string' }, duracao_segundos: { type: 'integer' }, responsavel: { type: 'string' }, observacoes: { type: 'array', items: { type: 'string' } }, travado: { type: 'boolean', description: 'true = travado (diga o motivo); false = trava resolvida' }, travado_motivo: { type: 'string' }, agendado_para: { type: 'string' }, tags: { type: 'array', items: { type: 'string' }, description: 'tags do YouTube estruturadas (soma até 500 caracteres); [] limpa' }, ator: { type: 'string' } } },
    run: async (a) => { const tags = validarTags(a.tags); const payload = { ator: 'agente', ...a }; if (tags == null) delete payload.tags; else payload.tags = tags; return tx(await rpc('abacaxi_upsert_video', { p_payload: payload })); } },
  { name: 'abacaxy_finance_summary', description: 'Financeiro real: lançamentos de receita e despesa (R$), totais do mês atual e dos últimos 12 meses, por categoria e por canal. Sem lançamento = sem valor (nunca estimado).', inputSchema: { type: 'object', properties: { meses: { type: 'integer', description: 'janela em meses (padrão 12)' } } },
    run: async (a) => {
      const fin = (await lerParcial([], ['financeiro'])).financeiro || [];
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
      const all = await lerParcial(['agentes', 'empresa', 'pops'], ['entregas']);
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
      const all = await lerParcial(['empresa']);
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
    run: async (a) => { const pops = (((ds(await lerParcial(['pops']), 'pops')) || {}).pops) || []; if (a.id) return tx(pops.find((p) => p.id === a.id) || { erro: 'POP não encontrado' }); return tx(pops.map(({ conteudo, ...r }) => r)); } },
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
  if (method === 'initialize') return ok({ protocolVersion: (params && params.protocolVersion) || '2025-03-26', capabilities: { tools: {} }, serverInfo: SERVER, instructions: 'Abacaxy: central de canais dark. O painel só mostra o que você REGISTRA aqui. Leia com abacaxy_overview. A cada etapa de um vídeo chame abacaxy_registrar_etapa (fazendo ao começar, pronto com o texto ou link ao terminar). Montagem pronta: link Não listado em video_revisao_url (abacaxy_add_video) e etapa 8 (abacaxy_move_video). Aprova só o Presidente ou o Assistente de Aprovação (abacaxy_aprovar_video). Publique só o que está em aprovados e registre etapa 11 + url_publica. Registre execuções com abacaxy_report_agent_run. Problema no app: abacaxy_reportar_problema. Escreva apenas eventos reais.' });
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
  if ((batch ? body : [body]).some((m) => m && m.method === 'tools/call')) { await despachar().catch(() => {}); await despacharCaxy().catch(() => {}); }
  if (!out.length) return res.status(202).end();
  res.status(200).json(batch ? out : out[0]);
};
module.exports.paginar = paginar;
module.exports.validarRespostaProblema = validarRespostaProblema;
module.exports.mesclarMeta = mesclarMeta;
module.exports.montarMetaNova = montarMetaNova;
module.exports.validarArquivar = validarArquivar;
module.exports.cartaoAtivo = cartaoAtivo;
module.exports.validarUrlEtapa = validarUrlEtapa;
module.exports.validarTags = validarTags;

// /api/cliente — área do cliente (onboarding + produção) com a sessão de CLIENTE.
// Também atende, por rewrite do vercel.json (uma função só, por causa do limite do plano grátis):
//   GET  /api/oauth        -> volta do Google (YouTube) e do Instagram depois que o cliente autoriza
//   POST /api/mcp-cliente  -> MCP do agente do Muse do cliente (token próprio de cada empresa)
// Chaves e tokens do cliente ficam cifrados no banco (AES-256-GCM) e nunca voltam para a tela.
const crypto = require('crypto');
const { env, sign, verify, bearer, send, rpc, origem, hashSenha, conferirSenha, senhaFraca, emailValido, cifrar, lerJsonLimitado, dentroDoLimite, sessaoCliente, marcaSenha } = require('./_lib');
const PR = require('./_producao');
const { NICHOS, PUBLICOS, VOZES, ESTILOS, P } = require('./_prompts');
const { limitesDaEmpresa, resumoPlano } = require('./_plano');

const DIAS = 7;
const base = (req) => (env('APP_URL') || ((req.headers['x-forwarded-proto'] || 'https') + '://' + (req.headers['x-forwarded-host'] || req.headers.host))).replace(/\/$/, '');
const disponivel = () => ({ youtube: !!(env('GOOGLE_CLIENT_ID') && env('GOOGLE_CLIENT_SECRET')), instagram: !!(env('META_APP_ID') && env('META_APP_SECRET')) });

// Suporte humano na área do cliente (lacuna: sem Muse, o cliente ficava sem canal).
// Configurável por variável da Vercel; sem SUPORTE_WHATSAPP vale o número já público
// na tela de troca de senha. Valor inválido NÃO vira link quebrado: o canal some.
const SUPORTE_WHATSAPP_PADRAO = '5571993357290';
function suporte() {
  const bruto = env('SUPORTE_WHATSAPP').trim();
  const digitos = (bruto || SUPORTE_WHATSAPP_PADRAO).replace(/\D/g, '');
  const whatsapp = digitos.length >= 12 && digitos.length <= 15
    ? 'https://wa.me/' + digitos + '?text=' + encodeURIComponent('Oi! Preciso de ajuda com o Abacaxy. Meu e-mail da compra é: ')
    : null;
  const email = env('SUPORTE_EMAIL').trim().toLowerCase();
  return {
    whatsapp_url: whatsapp,
    email: emailValido(email) ? email : null,
    horario: env('SUPORTE_HORARIO').trim().slice(0, 120) || null,
  };
}
const hashMcp = (t) => crypto.createHash('sha256').update('abacaxy-mcp:' + t).digest('hex');

// Passos do onboarding, calculados do estado REAL (nada marcado pronto sem estar pronto).
function passos(est) {
  const c = est.conexoes || {}, p = est.empresa.perfil || {};
  const ok = (t) => (c[t] || {}).status === 'conectado';
  // 1º vídeo: conta quando entrou na produção (o Muse cria pela conversa ou o cliente escolhe o tema aqui)
  const primeiro = (est.videos || []).length > 0;
  const lista = [
    { id: 'conta', nome: 'Criar a conta', feito: true },
    { id: 'muse', nome: 'Conectar o seu Muse', feito: ok('muse') && est.empresa.mcp_ligado && ok('muse_agente') },
    { id: 'youtube', nome: 'Conectar o YouTube', feito: ok('youtube') },
    { id: 'instagram', nome: 'Conectar o Instagram', feito: ok('instagram') || !!p.pular_instagram, pulado: !ok('instagram') && !!p.pular_instagram },
    { id: 'shopee', nome: 'Conectar a Shopee (afiliados)', feito: ok('shopee') || !!p.pular_shopee, pulado: !ok('shopee') && !!p.pular_shopee },
    { id: 'nicho', nome: 'Nicho e canal', feito: !!(p.canal_nome && p.nicho && p.publico) },
    { id: 'formato', nome: 'Voz e formato', feito: !!(p.voz && p.formato && p.estilo) },
    { id: 'video', nome: 'Primeiro vídeo', feito: primeiro },
  ];
  // Escritório é a tela final (a equipe trabalhando): pronto quando todos os passos anteriores estão prontos.
  lista.push({ id: 'escritorio', nome: 'Escritório', feito: lista.every((x) => x.feito) });
  let liberado = true;
  lista.forEach((x) => { x.liberado = liberado; if (!x.feito) liberado = false; });
  return lista;
}

function resumoParaAssistente(est) {
  return {
    empresa: est.empresa.nome, perfil: est.empresa.perfil,
    passos: passos(est).map((x) => ({ passo: x.nome, feito: x.feito, liberado: x.liberado })),
    conexoes: Object.fromEntries(Object.entries(est.conexoes || {}).map(([k, v]) => [k, { status: v.status, conta: k === 'youtube' ? { canal: v.conta.titulo, inscritos: v.conta.inscritos } : k === 'instagram' ? { usuario: v.conta.username } : undefined, erro: v.erro }])),
    videos: (est.videos || []).slice(0, 10).map((v) => ({ tema: v.tema, formato: v.formato, etapas: (v.etapas || []).map((e) => e.nome + ': ' + e.status + (e.erro ? ' (' + e.erro + ')' : '')) })),
    ultimos_eventos: (est.eventos || []).slice(0, 12),
  };
}

// ---------- OAuth: volta do Google / Instagram ----------
async function oauthVolta(req, res) {
  const q = req.query || {};
  const fim = (hash) => { res.statusCode = 302; res.setHeader('Location', '/comecar#' + hash); res.setHeader('Cache-Control', 'no-store'); res.end(); };
  const st = verify(String(q.state || ''), 'oauth');
  if (!st) return fim('erro=' + encodeURIComponent('A autorização expirou. Tente conectar de novo.'));
  if (q.error) return fim('erro=' + encodeURIComponent('Você não autorizou a conexão.'));
  const code = String(q.code || '').replace(/#_$/, '');
  const redir = base(req) + '/api/oauth';
  try {
    if (st.prov === 'google') {
      const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), redirect_uri: redir, grant_type: 'authorization_code' }) });
      const j = (await lerJsonLimitado(r, 64 * 1024, 'resposta do OAuth').catch(() => null)) || {};
      if (!r.ok || !j.access_token) return fim('erro=' + encodeURIComponent('O Google não confirmou a autorização. Tente de novo.'));
      const canal = await PR.ytCanal(j.access_token);
      await rpc('abacaxi_cli_conexao', { p_empresa: st.emp, p_payload: { tipo: 'youtube', status: 'conectado', conta: canal, segredo: cifrar(JSON.stringify({ rt: j.refresh_token || null, at: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 })), erro: null } });
      await rpc('abacaxi_cli_perfil', { p_empresa: st.emp, p_perfil: { canal_nome_youtube: canal.titulo } });
      await PR.evento(st.emp, 'conexao', 'YouTube conectado: ' + canal.titulo);
      return fim('ok=youtube');
    }
    if (st.prov === 'instagram') {
      const r = await fetch('https://api.instagram.com/oauth/access_token', { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: env('META_APP_ID'), client_secret: env('META_APP_SECRET'), grant_type: 'authorization_code', redirect_uri: redir, code }) });
      const j = (await lerJsonLimitado(r, 64 * 1024, 'resposta do OAuth').catch(() => null)) || {};
      if (!r.ok || !j.access_token) return fim('erro=' + encodeURIComponent('O Instagram não confirmou a autorização. A conta precisa ser profissional (criador ou empresa).'));
      const longo = await fetch('https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=' + encodeURIComponent(env('META_APP_SECRET')) + '&access_token=' + encodeURIComponent(j.access_token), { redirect: 'manual', signal: AbortSignal.timeout(15000) }).then((x) => lerJsonLimitado(x, 64 * 1024, 'resposta do Instagram')).then((x) => x || {}).catch(() => ({}));
      const at = longo.access_token || j.access_token;
      const eu = await PR.ig('me?fields=user_id,username,name,profile_picture_url,followers_count,media_count&access_token=' + encodeURIComponent(at));
      const conta = { username: eu.username, nome: eu.name || null, foto: eu.profile_picture_url || null, seguidores: eu.followers_count == null ? null : eu.followers_count, posts: eu.media_count == null ? null : eu.media_count };
      await rpc('abacaxi_cli_conexao', { p_empresa: st.emp, p_payload: { tipo: 'instagram', status: 'conectado', conta, segredo: cifrar(JSON.stringify({ at, user_id: eu.user_id || j.user_id, exp: Date.now() + (longo.expires_in || 3600) * 1000 })), erro: null } });
      await PR.evento(st.emp, 'conexao', 'Instagram conectado: @' + eu.username);
      return fim('ok=instagram');
    }
  } catch (e) {
    return fim('erro=' + encodeURIComponent(e.simples || 'Não consegui concluir a conexão. Tente de novo.'));
  }
  return fim('erro=' + encodeURIComponent('Conexão desconhecida.'));
}

// ---------- MCP do agente do Muse do cliente ----------
const tx = (o) => ({ content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o, null, 2) }] });
const ETAPAS_AGENTE = ['audio', 'video', 'thumbnail', 'upload', 'agendamento', 'postagem', 'reels'];
const NOME_CONEXAO = { youtube: 'YouTube', instagram: 'Instagram', shopee: 'Shopee afiliados' };
const videosAbertos = (e) => (e.videos || []).filter((v) => PR.pendente(v) && !['agendamento', 'postagem', 'reels'].includes(PR.pendente(v).id)).length;
// Cria um vídeo na produção (usado pela tela e pelo Muse do cliente)
async function novoVideo(emp, e, tema, fmt) {
  tema = String(tema || '').trim().slice(0, 300);
  if (tema.length < 4) throw Object.assign(new Error(), { simples: 'Escolha um tema.' });
  const perfil = e.empresa.perfil || {};
  const formato = ['longo', 'short'].includes(fmt) ? fmt : (perfil.formato === 'short' ? 'short' : 'longo');
  const abertos = videosAbertos(e);
  const teto = limitesDaEmpresa(e.empresa).videos_abertos;
  if (abertos >= teto) throw Object.assign(new Error(), { simples: 'Já há ' + abertos + ' vídeos em produção (limite do seu plano: ' + teto + '). Aprove ou termine algum antes.' });
  const r = await rpc('abacaxi_cli_video_salvar', { p_empresa: emp, p_video: { tema, formato, etapas: PR.novasEtapas(), saidas: {} } });
  await PR.evento(emp, 'video', 'Vídeo na fila: ' + tema);
  return { id: r.id, tema, formato };
}
const FERRAMENTAS = [
  { name: 'abacaxy_minhas_tarefas', description: 'COMECE POR AQUI. Lista as etapas que esperam por você (áudio, vídeo, thumbnail) com a instrução exata e as entradas (roteiro, link do áudio, texto da capa). Faça uma de cada vez.', inputSchema: { type: 'object', properties: {} },
    run: async (emp) => { const est = await rpc('abacaxi_cli_estado', { p_empresa: emp }); const t = PR.tarefasDoAgente(est); return tx(t.length ? { tarefas: t } : { tarefas: [], aviso: 'Nada esperando por você agora.' }); } },
  { name: 'abacaxy_comecar_etapa', description: 'Avise que começou uma etapa (o cliente vê "fazendo" na hora).', inputSchema: { type: 'object', required: ['video_id', 'etapa'], properties: { video_id: { type: 'string' }, etapa: { type: 'string', enum: ETAPAS_AGENTE } } },
    run: async (emp, a) => tx(await PR.agenteEtapa(emp, a, 'comecar')) },
  { name: 'abacaxy_entregar_etapa', description: 'Entrega o arquivo PRONTO de uma etapa: url = link https público do arquivo (MP3 do áudio, MP4 do vídeo, PNG/JPG da thumbnail). Só chame com o arquivo pronto de verdade.', inputSchema: { type: 'object', required: ['video_id', 'etapa', 'url'], properties: { video_id: { type: 'string' }, etapa: { type: 'string', enum: ETAPAS_AGENTE }, url: { type: 'string' }, obs: { type: 'string' } } },
    run: async (emp, a) => tx(await PR.agenteEtapa(emp, a, 'entregar')) },
  { name: 'abacaxy_etapa_falhou', description: 'Se não conseguiu fazer a etapa, explique o motivo em uma frase simples. Na 1ª falha a etapa volta para você tentar de novo; na 2ª fica travada e o cliente vê o motivo.', inputSchema: { type: 'object', required: ['video_id', 'etapa', 'motivo'], properties: { video_id: { type: 'string' }, etapa: { type: 'string', enum: ETAPAS_AGENTE }, motivo: { type: 'string' } } },
    run: async (emp, a) => tx(await PR.agenteEtapa(emp, a, 'falhou')) },
  { name: 'abacaxy_meu_canal', description: 'Mostra o canal do cliente (nome, nicho, público, voz, formato), as conexões e o que falta no começo da conta. Use antes de conversar com o cliente sobre o canal ou o primeiro vídeo.', inputSchema: { type: 'object', properties: {} },
    run: async (emp) => { const e = await rpc('abacaxi_cli_estado', { p_empresa: emp }); return tx(resumoParaAssistente(e)); } },
  { name: 'abacaxy_registrar_conexao', description: 'Depois que VOCÊ conectou de verdade uma conta do cliente (YouTube, Instagram ou Shopee afiliados) e conseguiu acessá-la, registre aqui com o nome e o link da conta. Nunca registre uma conta que você não conseguiu acessar.', inputSchema: { type: 'object', required: ['tipo', 'conta'], properties: { tipo: { type: 'string', enum: Object.keys(NOME_CONEXAO) }, conta: { type: 'string', description: 'nome do canal, @usuário ou ID de afiliado' }, url: { type: 'string', description: 'link https da conta (canal ou perfil)' } } },
    run: async (emp, a) => {
      if (!NOME_CONEXAO[a.tipo]) throw Object.assign(new Error(), { simples: 'tipo inválido' });
      const conta = String(a.conta || '').trim().slice(0, 120);
      if (conta.length < 2) throw Object.assign(new Error(), { simples: 'Informe o nome da conta.' });
      let url = null; if (a.url) { try { const u = new URL(String(a.url)); if (u.protocol === 'https:') url = u.href; } catch (_) {} }
      await rpc('abacaxi_cli_conexao', { p_empresa: emp, p_payload: { tipo: a.tipo, status: 'conectado', conta: { via: 'muse', nome: conta, url, registrado_em: new Date().toISOString() }, erro: null } });
      if (a.tipo === 'youtube') await rpc('abacaxi_cli_perfil', { p_empresa: emp, p_perfil: { canal_nome_youtube: conta } });
      if (a.tipo !== 'youtube') await rpc('abacaxi_cli_perfil', { p_empresa: emp, p_perfil: { ['pular_' + a.tipo]: false } }).catch(() => {});
      await PR.evento(emp, 'conexao', NOME_CONEXAO[a.tipo] + ' conectado pelo Muse: ' + conta);
      return tx({ ok: true, aviso: NOME_CONEXAO[a.tipo] + ' registrado. A tela do cliente já mostra como conectado.' });
    } },
  { name: 'abacaxy_criar_video', description: 'Coloca um vídeo na produção do Abacaxy com o tema que você combinou com o cliente na conversa. A pesquisa, a pauta, o roteiro e o SEO começam sozinhos.', inputSchema: { type: 'object', required: ['tema'], properties: { tema: { type: 'string' }, formato: { type: 'string', enum: ['longo', 'short'] } } },
    run: async (emp, a) => { const e = await rpc('abacaxi_cli_estado', { p_empresa: emp }); return tx({ ok: true, video: await novoVideo(emp, e, a.tema, a.formato) }); } },
];
async function mcpCliente(req, res) {
  const o = origem(req);
  const t = bearer(req);
  const emp = t && t.startsWith('abxc_') ? await rpc('abacaxi_cli_por_mcp', { p_hash: hashMcp(t) }).catch(() => null) : null;
  if (!emp) {
    if (!(await dentroDoLimite('mcpclifalha:' + o, 20, 900))) return send(res, 429, { erro: 'muitas_tentativas' });
    res.setHeader('WWW-Authenticate', 'Bearer');
    return send(res, 401, { erro: 'nao_autorizado' });
  }
  if (!(await dentroDoLimite('mcpcli:' + emp, 300, 60))) return send(res, 429, { erro: 'muitos_pedidos' });
  const um = async (m) => {
    if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'pedido inválido' } };
    const { id, method, params } = m;
    if (id === undefined) return null;
    const ok = (result) => ({ jsonrpc: '2.0', id, result });
    if (method === 'initialize') {
      await rpc('abacaxi_cli_conexao', { p_empresa: emp, p_payload: { tipo: 'muse_agente', status: 'conectado', conta: { cliente: String(((params || {}).clientInfo || {}).name || 'agente').slice(0, 60), visto_em: new Date().toISOString() }, erro: null } }).catch(() => {});
      return ok({ protocolVersion: (params && params.protocolVersion) || '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'abacaxy-cliente', version: '1.0.0' },
        instructions: 'Você é o agente de produção do Abacaxy deste cliente. Para conhecer o canal use abacaxy_meu_canal; quando conectar uma conta do cliente de verdade, registre com abacaxy_registrar_conexao; para começar um vídeo combinado na conversa use abacaxy_criar_video. Na produção, chame abacaxy_minhas_tarefas, faça UMA tarefa por vez seguindo a instrução, avise com abacaxy_comecar_etapa e entregue com abacaxy_entregar_etapa (link https do arquivo). Se falhar, use abacaxy_etapa_falhou. Nunca entregue arquivo falso nem diga que terminou sem terminar.' });
    }
    if (method === 'ping') return ok({});
    if (method === 'tools/list') return ok({ tools: FERRAMENTAS.map(({ run, ...f }) => f) });
    if (method === 'tools/call') {
      const f = FERRAMENTAS.find((x) => x.name === (params || {}).name);
      if (!f) return { jsonrpc: '2.0', id, error: { code: -32602, message: 'ferramenta desconhecida' } };
      try { return ok(await f.run(emp, (params || {}).arguments || {})); }
      catch (e) { return ok({ ...tx({ erro: e.simples || 'falha ao executar' }), isError: true }); }
    }
    return { jsonrpc: '2.0', id, error: { code: -32601, message: 'método não suportado' } };
  };
  const body = req.body;
  const lote = Array.isArray(body);
  if (!body || typeof body !== 'object' || (lote && (!body.length || body.length > 20))) return send(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'pedido inválido' } });
  const out = (await Promise.all((lote ? body : [body]).map(um))).filter(Boolean);
  if (!out.length) return res.status(202).end();
  return send(res, 200, lote ? out : out[0]);
}

// ---------- Ações da tela ----------
const PERFIL_CAMPOS = {
  canal_nome: (v) => String(v).trim().slice(0, 80),
  nicho: (v) => (NICHOS[v] ? v : null),
  nicho_texto: (v) => String(v).trim().slice(0, 80),
  publico: (v) => (PUBLICOS[v] ? v : null),
  publico_texto: (v) => String(v).trim().slice(0, 120),
  voz: (v) => (VOZES[v] ? v : null),
  estilo: (v) => (ESTILOS[v] ? v : null),
  formato: (v) => (['longo', 'short', 'ambos'].includes(v) ? v : null),
  duracao_min: (v) => ([10, 20, 30, 45].includes(Number(v)) ? Number(v) : null),
  shopee_palavra: (v) => String(v).trim().slice(0, 60),
};

async function acao(req, res, s, b) {
  const emp = s.emp;
  const est = () => rpc('abacaxi_cli_estado', { p_empresa: emp });
  const estadoTela = async () => {
    const e = await est();
    return { ...e, passos: passos(e), disponivel: disponivel(), suporte: suporte(), plano: resumoPlano(e.empresa, { usuarios: (e.usuarios || []).length, videos_abertos: videosAbertos(e) }), opcoes: { nichos: Object.fromEntries(Object.entries(NICHOS).map(([k, v]) => [k, v.nome])), publicos: PUBLICOS, vozes: VOZES, estilos: ESTILOS }, etapas: PR.ETAPAS, eu: { nome: s.nome } };
  };
  switch (b.acao) {
    case 'estado': return send(res, 200, await estadoTela());
    case 'avancar': {
      const r = await PR.avancar(emp);
      return send(res, 200, { resultado: r, estado: await estadoTela() });
    }
    case 'muse_conectar': {
      const chave = String(b.chave || '').trim();
      if (chave.length < 16 || chave.length > 400 || /\s/.test(chave)) return send(res, 400, { erro: 'Essa chave não parece uma chave do Muse. Copie de novo, inteira.' });
      if (!(await dentroDoLimite('muse:' + emp, 10, 600))) return send(res, 429, { erro: 'Muitas tentativas. Espere alguns minutos.' });
      try { await PR.chamarMuse(chave, { system: 'Responda só: ok', user: 'ok', max_tokens: 5 }, 20000); }
      catch (e) { return send(res, 400, { erro: e.simples || 'O Muse não aceitou essa chave.' }); }
      await rpc('abacaxi_cli_conexao', { p_empresa: emp, p_payload: { tipo: 'muse', status: 'conectado', conta: { verificado_em: new Date().toISOString() }, segredo: cifrar(chave), erro: null } });
      await PR.evento(emp, 'conexao', 'Muse conectado');
      return send(res, 200, { ok: true });
    }
    case 'agente_link': {
      const token = 'abxc_' + crypto.randomBytes(32).toString('base64url');
      await rpc('abacaxi_cli_mcp', { p_empresa: emp, p_hash: hashMcp(token) });
      await PR.evento(emp, 'conexao', 'Link do agente gerado (o anterior deixou de valer)');
      // mostrado UMA vez; o banco só guarda o hash
      return send(res, 200, { url: base(req) + '/api/mcp-cliente', token });
    }
    case 'youtube_iniciar': case 'instagram_iniciar': {
      const prov = b.acao === 'youtube_iniciar' ? 'google' : 'instagram';
      if (!disponivel()[prov === 'google' ? 'youtube' : 'instagram']) return send(res, 200, { indisponivel: 'Não disponível: o Abacaxy ainda não ativou a conexão com o ' + (prov === 'google' ? 'Google/YouTube' : 'Instagram') + '. Avisamos você quando estiver ativa.' });
      const state = sign({ tipo: 'oauth', prov, emp, exp: Date.now() + 10 * 60000, n: crypto.randomBytes(8).toString('hex') });
      const redir = base(req) + '/api/oauth';
      const url = prov === 'google'
        ? 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), redirect_uri: redir, response_type: 'code', access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', scope: 'https://www.googleapis.com/auth/youtube https://www.googleapis.com/auth/youtube.upload', state })
        : 'https://www.instagram.com/oauth/authorize?' + new URLSearchParams({ client_id: env('META_APP_ID'), redirect_uri: redir, response_type: 'code', scope: 'instagram_business_basic,instagram_business_content_publish', state });
      return send(res, 200, { url });
    }
    case 'shopee_conectar': {
      const app_id = String(b.app_id || '').trim(), secret = String(b.secret || '').trim();
      if (!/^\d{4,20}$/.test(app_id) || secret.length < 8 || secret.length > 200) return send(res, 400, { erro: 'Confira o App ID (só números) e a Senha (Secret) do programa de afiliados.' });
      if (!(await dentroDoLimite('shopee:' + emp, 10, 600))) return send(res, 429, { erro: 'Muitas tentativas. Espere alguns minutos.' });
      try { await PR.shopee({ app_id, secret }, '{ productOfferV2(keyword: "livro", limit: 1) { nodes { productName } } }'); }
      catch (e) { return send(res, 400, { erro: e.simples || 'A Shopee não aceitou esses dados.' }); }
      await rpc('abacaxi_cli_conexao', { p_empresa: emp, p_payload: { tipo: 'shopee', status: 'conectado', conta: { app_id_final: app_id.slice(-3), verificado_em: new Date().toISOString() }, segredo: cifrar(JSON.stringify({ app_id, secret })), erro: null } });
      if (b.palavra) await rpc('abacaxi_cli_perfil', { p_empresa: emp, p_perfil: { shopee_palavra: String(b.palavra).trim().slice(0, 60), pular_shopee: false } });
      await PR.evento(emp, 'conexao', 'Shopee afiliados conectada');
      return send(res, 200, { ok: true });
    }
    case 'pular': case 'despular': {
      if (!['instagram', 'shopee'].includes(b.tipo)) return send(res, 400, { erro: 'tipo inválido' });
      await rpc('abacaxi_cli_perfil', { p_empresa: emp, p_perfil: { ['pular_' + b.tipo]: b.acao === 'pular' } });
      return send(res, 200, { ok: true });
    }
    case 'desconectar': {
      if (!['muse', 'youtube', 'instagram', 'shopee'].includes(b.tipo)) return send(res, 400, { erro: 'tipo inválido' });
      if (b.tipo === 'youtube') { try { const at = await PR.googleAcesso(emp); await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(at), { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000) }); } catch (_) {} }
      await rpc('abacaxi_cli_conexao', { p_empresa: emp, p_payload: { tipo: b.tipo, status: 'remover' } });
      await PR.evento(emp, 'conexao', b.tipo + ' desconectado');
      return send(res, 200, { ok: true });
    }
    case 'perfil': {
      const novo = {};
      Object.entries(b.perfil || {}).forEach(([k, v]) => { if (PERFIL_CAMPOS[k] && v != null && v !== '') { const x = PERFIL_CAMPOS[k](v); if (x != null && x !== '') novo[k] = x; } });
      if (!Object.keys(novo).length) return send(res, 400, { erro: 'Nada para salvar.' });
      return send(res, 200, { perfil: await rpc('abacaxi_cli_perfil', { p_empresa: emp, p_perfil: novo }) });
    }
    case 'sugestoes': {
      const e = await est();
      const perfil = e.empresa.perfil || {};
      if (!perfil.nicho) return send(res, 400, { erro: 'Escolha o nicho primeiro (passo 6).' });
      let postados = [];
      try { const at = await PR.googleAcesso(emp); postados = await PR.ytTitulos(at, ((e.conexoes.youtube || {}).conta || {}).uploads, 150); }
      catch (x) { return send(res, 400, { erro: x.simples || 'Não consegui ler o seu canal do YouTube.' }); }
      const planejados = (e.videos || []).map((v) => v.tema);
      let temas;
      try { temas = (PR.jsonDe(await PR.chamarMuse(await PR.chaveMuse(emp), P.sugestoes(perfil, postados.slice(0, 120), planejados))).temas || []); }
      catch (x) { return send(res, 400, { erro: x.simples || 'O Muse não conseguiu sugerir agora.' }); }
      const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3);
      const parecido = (a, b) => { const x = new Set(norm(a)), y = norm(b); if (!x.size || !y.length) return false; const c = y.filter((w) => x.has(w)).length; return c / Math.min(x.size, y.length) >= 0.6; };
      const ja = postados.concat(planejados);
      temas = temas.filter((t) => t && t.tema && !ja.some((p) => parecido(p, t.tema))).slice(0, 8);
      return send(res, 200, { temas, lidos_do_canal: postados.length });
    }
    case 'video_criar': {
      const e = await est();
      if (!passos(e).find((x) => x.id === 'video').liberado) return send(res, 400, { erro: 'Termine os passos anteriores primeiro.' });
      try { return send(res, 200, await novoVideo(emp, e, b.tema, b.formato)); }
      catch (x) { if (x.simples) return send(res, 400, { erro: x.simples }); throw x; }
    }
    case 'tentar_de_novo': {
      const e = await est();
      const v = (e.videos || []).find((x) => x.id === b.video_id);
      const et = v && PR.pendente(v);
      if (!et || et.status !== 'travado') return send(res, 400, { erro: 'Essa etapa não está travada.' });
      await PR.gravar(emp, v.id, et.id, { status: et.quem === 'agente' ? 'aguardando_agente' : 'na_fila', tentativas: 0, erro: null, ocupado: null });
      await PR.evento(emp, 'etapa', 'Você pediu para tentar de novo: ' + et.nome);
      return send(res, 200, { ok: true });
    }
    case 'aprovar': {
      const e = await est();
      const v = (e.videos || []).find((x) => x.id === b.video_id);
      const et = v && PR.pendente(v);
      if (!et || et.id !== 'aprovacao') return send(res, 400, { erro: 'Esse vídeo não está esperando a sua aprovação.' });
      if (b.decisao === 'aprovar') {
        let quando = null;
        if (b.publicar_em) { quando = new Date(b.publicar_em); if (isNaN(quando)) return send(res, 400, { erro: 'Data inválida.' }); if (quando.getTime() > Date.now() + 180 * 86400000) return send(res, 400, { erro: 'Escolha uma data nos próximos 6 meses.' }); }
        await PR.gravar(emp, v.id, 'aprovacao', { status: 'pronto', fim: new Date().toISOString(), nota: b.nota ? String(b.nota).slice(0, 300) : null }, null, { aprovado_em: new Date().toISOString(), publicar_em: quando ? quando.toISOString() : new Date().toISOString() });
        await PR.evento(emp, 'aprovacao', 'Você aprovou: ' + (((v.saidas || {}).seo || {}).titulo || v.tema) + (quando && quando > new Date() ? ' (publicar em ' + quando.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) + ')' : ' (publicar agora)'));
        return send(res, 200, { ok: true });
      }
      if (b.decisao === 'ajuste') {
        const refazer = ['roteiro', 'audio', 'video', 'thumbnail', 'seo'].includes(b.refazer) ? b.refazer : null;
        const nota = String(b.nota || '').trim().slice(0, 500);
        if (!refazer || nota.length < 3) return send(res, 400, { erro: 'Diga o que refazer e o que mudar.' });
        // refaz só a etapa pedida e o que depende dela (ex.: ajuste na thumbnail não reescreve o SEO)
        const DEPENDE = { roteiro: ['roteiro', 'audio', 'video', 'seo'], audio: ['audio', 'video'], video: ['video'], thumbnail: ['thumbnail'], seo: ['seo'] };
        const refaz = DEPENDE[refazer].concat(['upload', 'aprovacao']);
        const etapas = v.etapas.map((x) => (refaz.includes(x.id) ? { ...x, status: x.id === refazer ? (x.quem === 'agente' ? 'aguardando_agente' : 'na_fila') : 'na_fila', tentativas: 0, erro: null, ocupado: null, fim: null, nota: x.id === refazer ? 'Ajuste pedido: ' + nota : null } : x));
        const saidas = { ...(v.saidas || {}) };
        DEPENDE[refazer].forEach((k) => { delete saidas[k]; });
        saidas.ajustes = (saidas.ajustes || []).concat([{ em: new Date().toISOString(), refazer, nota }]);
        saidas.youtube_anterior = saidas.youtube || saidas.youtube_anterior;
        delete saidas.youtube;
        await rpc('abacaxi_cli_video_salvar', { p_empresa: emp, p_video: { id: v.id, etapas, saidas } });
        await PR.evento(emp, 'aprovacao', 'Você pediu ajuste (' + refazer + '): ' + nota);
        return send(res, 200, { ok: true });
      }
      return send(res, 400, { erro: 'decisão inválida' });
    }
    case 'perguntar': {
      if (!(await dentroDoLimite('pergunta:' + emp, 20, 600))) return send(res, 429, { erro: 'Muitas perguntas seguidas. Espere um pouco.' });
      const msgs = (Array.isArray(b.mensagens) ? b.mensagens : []).slice(-10).filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string').map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));
      if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return send(res, 400, { erro: 'Escreva a pergunta.' });
      const e = await est();
      let chave;
      try { chave = await PR.chaveMuse(emp); }
      catch (_) {
        const falta = passos(e).find((x) => !x.feito);
        return send(res, 200, { resposta: 'Eu converso com você usando o seu Muse, que ainda não está conectado. ' + (falta ? 'O próximo passo é: ' + falta.nome + '. Siga as instruções na tela, sem precisar escrever nada técnico. ' : '') + 'Se travar em qualquer passo, fale com o suporte humano em Sua conta, na seção Suporte.', sem_muse: true });
      }
      try { return send(res, 200, { resposta: await PR.chamarMuse(chave, { system: P.assistente(resumoParaAssistente(e)), messages: msgs, max_tokens: 700 }, 45000) }); }
      catch (x) { return send(res, 200, { resposta: 'Não consegui responder agora: ' + (x.simples || 'erro no Muse') + '.', erro: true }); }
    }
    case 'convidar_usuario': case 'remover_usuario': {
      // Convite do 2º usuário (Semana 4): a empresa vem SEMPRE da sessão, nunca do corpo.
      // Senha temporária gerada aqui, mostrada uma vez; o convidado troca no 1º acesso.
      // Sem a migration 046 aplicada, responde 503 honesto em vez de quebrar.
      if (!(await dentroDoLimite('equipe:' + emp, 10, 600))) return send(res, 429, { erro: 'Muitas tentativas. Espere alguns minutos.' });
      const email = String(b.email || '').trim().toLowerCase();
      if (!emailValido(email)) return send(res, 400, { erro: 'E-mail inválido.' });
      try {
        if (b.acao === 'remover_usuario') {
          if (email === String(s.email || '').toLowerCase()) return send(res, 400, { erro: 'Você não pode remover o seu próprio acesso.' });
          await rpc('abacaxi_cli_equipe', { p_empresa: emp, p_payload: { op: 'remover', email, solicitante: s.email || '' } });
          return send(res, 200, { ok: true });
        }
        const nome = String(b.nome || '').trim().slice(0, 120);
        if (!nome) return send(res, 400, { erro: 'Informe o nome de quem você quer convidar.' });
        const temporaria = 'Abx-' + crypto.randomBytes(9).toString('base64url');
        await rpc('abacaxi_cli_equipe', { p_empresa: emp, p_payload: { op: 'convidar', email, nome, senha_hash: hashSenha(temporaria) } });
        return send(res, 200, { ok: true, email, senha_temporaria: temporaria, aviso: 'Mostre esta senha para a pessoa convidada agora: ela aparece só esta vez e ela troca no primeiro acesso.' });
      } catch (e) {
        const m = String(e.message || '');
        if (/PGRST202|abacaxi_cli_equipe|404/.test(m)) return send(res, 503, { erro: 'Convite ainda sendo ligado. Tente de novo mais tarde.' });
        if (/email_em_uso/.test(m)) return send(res, 409, { erro: 'Esse e-mail já tem acesso ao Abacaxy.' });
        if (/limite_usuarios/.test(m)) return send(res, 400, { erro: 'Limite de usuários do seu plano atingido. Remova alguém antes de convidar.' });
        if (/usuario_nao_encontrado|ultimo_usuario|nao_remover_si/.test(m)) return send(res, 400, { erro: 'Não consegui remover esse acesso.' });
        throw e;
      }
    }
    case 'excluir_conta': {
      const email = String(b.email || '').trim().toLowerCase();
      const u = emailValido(email) ? await rpc('abacaxi_cli_conta_buscar', { p_email: email }) : null;
      if (!u || u.empresa_id !== emp || !conferirSenha(String(b.senha || ''), u.senha_hash)) return send(res, 400, { erro: 'E-mail ou senha não conferem.' });
      try { const at = await PR.googleAcesso(emp); await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(at), { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000) }); } catch (_) {}
      await rpc('abacaxi_cli_excluir', { p_empresa: emp });
      return send(res, 200, { ok: true });
    }
    default: return send(res, 400, { erro: 'ação desconhecida' });
  }
}

module.exports = async (req, res) => {
  const via = (req.query || {}).via;
  if (via === 'oauth') return oauthVolta(req, res);
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  if (!env('SESSION_SECRET')) return send(res, 503, { erro: 'auth_nao_configurada' });
  try {
    if (via === 'mcp') return await mcpCliente(req, res);
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    // Cadastro aberto foi fechado: a conta nasce no 1º acesso com o e-mail da compra (liberado pelo dono) — ver api/login.js.
    if (b.acao === 'criar_conta') return send(res, 403, { erro: 'Não existe cadastro aberto. Entre com o e-mail usado na compra e o código ou a senha temporária que você recebeu.' });
    const s = await sessaoCliente(req);
    if (!s) return send(res, 401, { erro: 'nao_autenticado' });
    if (!(await dentroDoLimite('cli:' + s.emp, 240, 60))) return send(res, 429, { erro: 'Muitos pedidos. Espere um pouco.' });
    if (b.acao === 'trocar_senha') {
      const nova = String(b.senha || '');
      const fraca = senhaFraca(nova); if (fraca) return send(res, 400, { erro: fraca });
      if (s.trocar && !b.aceite) return send(res, 400, { erro: 'Confirme que leu os Termos de uso e a Política de privacidade.' });
      if (env('CLIENTE_SENHA_INICIAL') && nova === env('CLIENTE_SENHA_INICIAL')) return send(res, 400, { erro: 'Escolha uma senha diferente da senha inicial.' });
      const hashNova = hashSenha(nova);
      await rpc('abacaxi_cli_trocar_senha', { p_usuario: s.uid, p_hash: hashNova });
      const exp = Date.now() + DIAS * 86400000;
      // token novo p/ esta sessão seguir; as outras sessões caem (marca da senha mudou)
      return send(res, 200, { ok: true, token: sign({ exp, tipo: 'cliente', uid: s.uid, emp: s.emp, nome: s.nome || '', email: s.email || '', sh: marcaSenha(hashNova) }), expira: new Date(exp).toISOString() });
    }
    // senha inicial (ou redefinida pelo dono): nada funciona até criar a própria senha
    if (s.trocar) return send(res, 403, { erro: 'trocar_senha' });
    return await acao(req, res, s, b);
  } catch (e) {
    if (/empresa_nao_encontrada/.test(e.message || '')) return send(res, 401, { erro: 'nao_autenticado' });
    console.error('cliente', e);
    return send(res, 500, { erro: 'Algo deu errado do nosso lado. Tente de novo em instantes.' });
  }
};
module.exports.passos = passos;
module.exports.suporte = suporte;
module.exports.videosAbertos = videosAbertos;

// Utilitários compartilhados das funções serverless (Vercel, Node 18+). Sem dependências.
// Segredos vivem só em variáveis de ambiente da Vercel — nunca no frontend.
const crypto = require('crypto');

const env = (k) => process.env[k] || '';

// Rotação do SESSION_SECRET (lacuna 9): durante a janela de rotação, SESSION_SECRET é o
// segredo NOVO e SESSION_SECRET_ANTERIOR guarda o antigo só para CONFERIR (sessão, marca
// de senha, código por e-mail) e DECIFRAR o que já estava guardado. Assinar e cifrar usam
// sempre o novo. Sem o anterior configurado, nada muda. Procedimento: docs/rotacao-segredos.md.
function segredosSessao() {
  const atual = env('SESSION_SECRET'), anterior = env('SESSION_SECRET_ANTERIOR');
  return anterior && anterior !== atual ? [atual, anterior] : [atual];
}
const hmacCom = (segredo, texto) => crypto.createHmac('sha256', segredo).update(String(texto)).digest('base64url');
function hmacConfere(texto, esperado) {
  if (!esperado) return false;
  return segredosSessao().some((seg) => {
    const a = Buffer.from(hmacCom(seg, texto)), b = Buffer.from(String(esperado));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
}

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', env('SESSION_SECRET')).update(body).digest('base64url');
  return body + '.' + mac;
}

// Sessão assinada. tipo: 'dono' (painel da Abacaxy, padrão) ou 'cliente' (área do cliente).
// Um token de cliente NUNCA vale no painel e vice-versa.
function verify(token, tipo) {
  if (!token || !env('SESSION_SECRET')) return null;
  const [body, mac] = String(token).split('.');
  if (!body || !mac) return null;
  if (!hmacConfere(body, mac)) return null;
  let data; try { data = JSON.parse(Buffer.from(body, 'base64url').toString()); } catch (_) { return null; }
  if (!data || typeof data.exp !== 'number' || data.exp <= Date.now()) return null;
  return (data.tipo || 'dono') === (tipo || 'dono') ? data : null;
}

// Senhas: scrypt com sal aleatório (só o hash vai para o banco).
function hashSenha(senha) {
  const sal = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(senha), sal, 32, { N: 16384, r: 8, p: 1 });
  return 'scrypt$' + sal.toString('base64url') + '$' + h.toString('base64url');
}
function conferirSenha(senha, guardado) {
  const [alg, sal, h] = String(guardado || '').split('$');
  if (alg !== 'scrypt' || !sal || !h) { crypto.scryptSync('x', 'y', 32); return false; }
  const calc = crypto.scryptSync(String(senha), Buffer.from(sal, 'base64url'), 32, { N: 16384, r: 8, p: 1 });
  const esp = Buffer.from(h, 'base64url');
  return esp.length === calc.length && crypto.timingSafeEqual(esp, calc);
}
function senhaFraca(senha) {
  const s = String(senha || '');
  if (s.length < 10) return 'A senha precisa ter pelo menos 10 caracteres.';
  if (s.length > 200) return 'Senha longa demais.';
  if (!/[A-Za-z]/.test(s) || !/[0-9]/.test(s)) return 'Use letras e números na senha.';
  if (/^(.)\1+$/.test(s) || /123456|abcdef|senha|password|abacax/i.test(s)) return 'Essa senha é fácil de adivinhar. Escolha outra.';
  return null;
}
const emailValido = (e) => typeof e === 'string' && e.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());

// Segredos das conexões dos clientes (chave do Muse, tokens do Google etc.): AES-256-GCM.
// A chave de cifra deriva do SESSION_SECRET (fica só na Vercel). O banco guarda só o texto cifrado.
function chaveCifra(segredo) { return crypto.hkdfSync('sha256', segredo || env('SESSION_SECRET'), Buffer.from('abacaxy'), Buffer.from('conexoes-v1'), 32); }
function cifrar(texto) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', Buffer.from(chaveCifra()), iv);
  const ct = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
  return 'v1.' + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64url');
}
function decifrarCom(segredo, guardado) {
  try {
    const raw = Buffer.from(String(guardado).slice(3), 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(chaveCifra(segredo)), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
  } catch (_) { return null; }
}
function decifrar(guardado) {
  if (!guardado || !String(guardado).startsWith('v1.')) return null;
  for (const seg of segredosSessao()) { const t = decifrarCom(seg, guardado); if (t !== null) return t; }
  return null;
}
// Verdadeiro quando o texto guardado só abre com o segredo anterior: quem lê regrava com
// recifrar() para a rotação poder terminar (o anterior só sai da Vercel depois disso).
function precisaRecifrar(guardado) {
  if (!guardado || !String(guardado).startsWith('v1.') || segredosSessao().length < 2) return false;
  return decifrarCom(env('SESSION_SECRET'), guardado) === null && decifrar(guardado) !== null;
}
function recifrar(guardado) { const t = decifrar(guardado); return t === null ? null : cifrar(t); }

// Origem do pedido para o limite de tentativas: HMAC do IP (o IP puro nunca é guardado).
function origem(req) {
  const ip = String(req.headers['x-real-ip'] || req.headers['x-vercel-forwarded-for'] || (req.headers['x-forwarded-for'] || '').split(',')[0] || (req.socket && req.socket.remoteAddress) || 'sem-ip').trim();
  return crypto.createHmac('sha256', env('SESSION_SECRET') || 'abacaxy').update('ip:' + ip).digest('base64url').slice(0, 32);
}

// Bloqueia endereços internos (evita usar o servidor para acessar a rede interna ao baixar imagens por link).
const dns = require('dns').promises;
const net = require('net');
function ipInterno(ip) {
  if (net.isIPv4(ip)) {
    const [a, b, c] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) ||
      (a === 192 && b === 0 && c === 2) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113) || a >= 224;
  }
  // IPv6 por grupos, não por prefixo de texto: a URL normaliza ::ffff:127.0.0.1
  // para ::ffff:7f00:1 (hex), e a checagem antiga tratava isso como público —
  // SSRF p/ loopback/rede interna disfarçado de IPv6 mapeado. Idem link-local
  // fe80::/10 (fe80–febf, não só fe80) e multicast ff00::/8.
  let x = String(ip).toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  const v4 = x.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) { // cauda IPv4 embutida (::ffff:127.0.0.1, 64:ff9b::10.0.0.1): vira 2 grupos hex
    const [a, b, c, d] = v4[1].split('.').map(Number);
    x = x.slice(0, v4.index) + ((a << 8) | b).toString(16) + ':' + ((c << 8) | d).toString(16);
  }
  const [esq, dir] = x.split('::');
  const gEsq = esq ? esq.split(':').filter(Boolean) : [], gDir = dir ? dir.split(':').filter(Boolean) : [];
  if (x.includes('::') ? gEsq.length + gDir.length > 8 : gEsq.length !== 8) return true; // malformado: não é público
  const g = [...gEsq, ...Array(8 - gEsq.length - gDir.length).fill('0'), ...gDir].map((h) => parseInt(h, 16));
  if (g.some((n) => !Number.isFinite(n) || n < 0 || n > 0xffff)) return true;
  const embutido = [g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255].join('.');
  if (g.slice(0, 5).every((n) => n === 0) && g[5] === 0xffff) return ipInterno(embutido); // mapeado ::ffff:a.b.c.d
  if (g.slice(0, 6).every((n) => n === 0)) return true; // ::, ::1 e compatível ::a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((n) => n === 0)) return ipInterno(embutido); // NAT64 64:ff9b::/96
  return (g[0] & 0xfe00) === 0xfc00 || (g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xff00) === 0xff00 ||
    (g[0] === 0x2001 && g[1] === 0x0db8); // ULA fc00::/7, link-local fe80::/10, multicast, documentação
}
async function urlPublica(u) {
  let url; try { url = new URL(u); } catch (_) { return false; }
  if (url.protocol !== 'https:' || url.username || url.password) return false;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) return false;
  if (net.isIP(host)) return !ipInterno(host);
  try { const ips = await dns.lookup(host, { all: true }); return ips.length > 0 && ips.every((r) => !ipInterno(r.address)); } catch (_) { return false; }
}

// Base de API vinda de env (ex.: MODEL_BASE_URL) recebe chave/segredo em header:
// env errada/adulterada apontando p/ http, rede interna ou host com credencial
// vazaria a chave (do dono no chat, do cliente na producao). So https, sem
// credencial/query/fragmento, host nao-local e IP literal nao-interno, barra
// final normalizada. Sem DNS de proposito: quem define a env e o dono, e um
// soluco de DNS nao pode derrubar o chat (o fetch resolve o nome ele mesmo).
const basePublicaCache = new Map();
async function baseHttpsPublica(valor, padrao) {
  const bruto = String(valor || padrao || '').trim().replace(/\/+$/, '');
  if (!bruto) return null;
  if (basePublicaCache.has(bruto)) return basePublicaCache.get(bruto);
  let ok = false;
  try {
    const u = new URL(bruto), host = u.hostname.replace(/^\[|\]$/g, '');
    ok = u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash &&
      !/^(localhost|.*\.local|.*\.internal)$/i.test(host) && !(net.isIP(host) && ipInterno(host));
  } catch (_) { ok = false; }
  const base = ok ? bruto : null;
  basePublicaCache.set(bruto, base);
  return base;
}

function bearer(req) {
  const h = req.headers['authorization'] || '';
  return h.startsWith('Bearer ') ? h.slice(7) : '';
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Chama uma função RPC do Supabase usando a chave pública (anon) + chave de API do Abacaxi.
// As tabelas têm RLS sem policies: só as funções SECURITY DEFINER acessam os dados.
//
// Leitura geral (abacaxi_read): devolve TODOS os datasets de uma vez — é a consulta pesada do painel/MCP.
// Mesmo após a migration 042 (textos fora da linha quente), sob carga (sincronização a cada 5 min + frentes
// escrevendo) ela voltou a passar do statement_timeout de 8s (57014) nas rodadas de 17/12. Mitigação sem
// migration nova: (1) cache curto (20 s) por instância com dedupe — rajada de leituras (painel, chat, sync)
// compartilha UMA ida ao banco, e qualquer escrita invalida na hora; (2) retry do 57014 com janela compatível
// com o timeout do banco (antes a janela de 5,5 s era MENOR que os 8 s do banco: o retry nunca disparava).
// Leitura é idempotente e escrita com timeout teve a transação desfeita, então repetir é seguro.
// api/mcp.js e api/data.js têm maxDuration 60 em vercel.json para caber no retry.
let leituraCache = { ate: 0, valor: null, promessa: null };
const LEITURA_TTL_MS = 20000;
const clonarValor = (v) => (v == null ? v : (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v))));
function invalidarLeitura() { leituraCache = { ate: 0, valor: null, promessa: null }; parcialCache.clear(); }
const parcialCache = new Map();

// Leitura filtrada (migration 057): pede SO os datasets/secoes que a ferramenta usa, em vez da
// leitura geral inteira (raiz do 57014 com o quadro grande). Sem a migration aplicada, o PostgREST
// recusa a funcao (PGRST202/404) e cai para a leitura geral de antes, sem quebrar nada; o resultado
// tem a mesma forma nos dois caminhos. Cache curto por conjunto pedido, invalidado em qualquer escrita.
async function lerParcial(datasets, secoes) {
  const ds = [...new Set(datasets || [])].sort(), sc = [...new Set(secoes || [])].sort();
  const chave = ds.join(',') + '|' + sc.join(',');
  const hit = parcialCache.get(chave);
  if (hit && hit.valor !== null && Date.now() < hit.ate) return clonarValor(hit.valor);
  if (hit && hit.promessa) return clonarValor(await hit.promessa);
  const promessa = (async () => {
    try { return await executarRpc('abacaxi_read_parcial', { p_datasets: ds, p_secoes: sc }, 0, undefined); }
    catch (e) { if (/PGRST202|abacaxi_read_parcial|Could not find|supabase_404/.test(e.message)) return rpc('abacaxi_read', {}); throw e; }
  })();
  parcialCache.set(chave, { ate: 0, valor: null, promessa });
  try { const v = await promessa; if (parcialCache.get(chave) && parcialCache.get(chave).promessa === promessa) parcialCache.set(chave, { ate: Date.now() + LEITURA_TTL_MS, valor: clonarValor(v), promessa: null }); return clonarValor(v); }
  catch (e) { if (parcialCache.get(chave) && parcialCache.get(chave).promessa === promessa) parcialCache.delete(chave); throw e; }
}

async function rpc(fn, args) {
  if (fn === 'abacaxi_read') {
    if (leituraCache.valor !== null && Date.now() < leituraCache.ate) return clonarValor(leituraCache.valor);
    if (leituraCache.promessa) return clonarValor(await leituraCache.promessa);
    const promessa = executarRpc(fn, args, 0, undefined);
    leituraCache.promessa = promessa;
    try { return clonarValor(await promessa); }
    finally { if (leituraCache.promessa === promessa) leituraCache.promessa = null; }
  }
  return executarRpc(fn, args, 0, undefined);
}

// Leitura pura: RPC que so le (idempotente). So ela repete em erro transitorio de borda
// (521/502/503/504) e falha de rede, e so escrita invalida o cache de leitura — antes,
// QUALQUER rpc fora de read/parcial invalidava, inclusive historico/logs/inbox e o
// abacaxi_mcp_log que roda em toda chamada MCP: o cache de 20 s morria na hora e a
// leitura pesada voltava ao banco a cada rajada (raiz do 57014 sob carga).
const LEITURAS_PURAS = new Set([
  'abacaxi_read', 'abacaxi_read_parcial', 'abacaxi_versao', 'abacaxi_logs',
  'abacaxi_video_historico', 'abacaxi_entrega_texto', 'abacaxi_agente_conversa',
  'abacaxi_reunioes_ativas', 'abacaxi_reuniao_historico', 'abacaxi_chat_mensagens',
  'abacaxi_chat_conversas', 'abacaxi_admin_visao', 'abacaxi_admin_funil',
  'abacaxi_admin_reconciliacao', 'abacaxi_cli_estado', 'abacaxi_cli_conta_buscar',
  'abacaxi_cli_cadastro_status', 'abacaxi_cli_por_mcp', 'abacaxi_cli_segredo',
  'abacaxi_cli_senha_temp_buscar', 'abacaxi_inbox',
]);
// RPCs com op: so as ops de leitura sao puras; as demais escrevem e invalidam.
const OPS_LEITURA = {
  abacaxi_painel_usuario: ['contar', 'perfil', 'listar', 'buscar'],
  abacaxi_caxy_notif: ['listar'],
  abacaxi_push: ['ver'],
  abacaxi_passkey: ['buscar', 'listar'],
  abacaxi_totp: ['buscar'],
  abacaxi_itens: ['listar'],
};
// Escrita que nao muda dataset/secao lida pelo painel/MCP: nao invalida o cache
// (mas tambem nao repete em 521/rede — repetir duplicaria log/contador).
const SEM_INVALIDAR = new Set(['abacaxi_mcp_log', 'abacaxi_limite', 'abacaxi_login_limite']);
function ehLeituraPura(fn, args) {
  if (LEITURAS_PURAS.has(fn)) return true;
  const ops = OPS_LEITURA[fn];
  if (ops) return ops.includes(args && args.p_payload && args.p_payload.op);
  if (fn === 'abacaxi_reuniao') return !!(args && args.p_payload && args.p_payload.acao === 'ver');
  return false;
}

// Disjuntor do 402 (projeto restrito por egress, visto em 24/12): com o Supabase
// restrito, TODA chamada falha igual — sem disjuntor, cada agente/polling bate no
// banco de novo a cada poucos segundos. Apos um 402, falha rapido por 60 s sem
// fetch (mesma mensagem supabase_402); passado o prazo, a proxima chamada testa
// de verdade (se o dono destravou, volta sozinho em no maximo 60 s).
let supabaseRestritoAte = 0;
async function executarRpc(fn, args, tentativa, inicio) {
  // SUPABASE_URL recebe anon (header) + ABACAXI_API_KEY (corpo): mesmo guarda da
  // MODEL_BASE_URL — env p/ http/rede interna/credencial nao recebe segredo nenhum.
  const url = await baseHttpsPublica(env('SUPABASE_URL'));
  if (!url) throw Object.assign(new Error('supabase_nao_configurado'), { status: 503 });
  if (Date.now() < supabaseRestritoAte) throw Object.assign(new Error('supabase_402: projeto restrito (egress) — disjuntor aberto, sem bater no banco por 60 s'), { status: 502 });
  inicio = inicio || Date.now();
  const leitura = ehLeituraPura(fn, args);
  const repetir = async () => {
    await new Promise((ok) => setTimeout(ok, 300 + Math.floor(Math.random() * 700)));
    return executarRpc(fn, args, (tentativa || 0) + 1, inicio);
  };
  let r;
  try {
    // Timeout por tentativa: sem ele, uma conexao travada segura a funcao ate o
    // maxDuration e a janela de retry de 24 s nunca chega a valer. 20 s > statement_timeout
    // de 8 s do banco; TimeoutError cai no mesmo caminho de falha de rede abaixo
    // (leitura repete, escrita nao repete porque pode ter aplicado).
    r = await fetch(url + '/rest/v1/rpc/' + fn, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json', apikey: env('SUPABASE_ANON_KEY'), Authorization: 'Bearer ' + env('SUPABASE_ANON_KEY') },
      body: JSON.stringify({ p_key: env('ABACAXI_API_KEY'), ...args }),
    });
  } catch (e) {
    /* Falha de rede: em leitura (idempotente) repetir é seguro. Em escrita NÃO repete:
       não dá para saber se o banco aplicou antes de a conexão cair. */
    if (leitura && (tentativa || 0) < 2 && Date.now() - inicio < 24000) return repetir();
    throw e;
  }
  if (r.status === 402) supabaseRestritoAte = Date.now() + 60000;
  // Teto na resposta do RPC (leitura geral legitima tem poucos MB): sem teto,
  // resposta anomala gigante carrega inteira na memoria antes de qualquer recusa.
  const text = await lerTextoLimitado(r, 32 * 1024 * 1024, 'resposta do Supabase');
  /* tempo esgotado (57014): o banco desfaz tudo, então tentar de novo é seguro. Até 3 tentativas no total, com pausa aleatória
     (evita que vários pedidos que falharam juntos voltem juntos) e janela de 24 s — compatível com o statement_timeout de 8s
     do banco e com o maxDuration 60 das funções de leitura (a janela antiga de 5,5 s nunca deixava o retry disparar).
     Erro transitório de borda do Supabase (521/502/503/504, visto em 23/12): só leitura repete, pelo mesmo
     motivo da rede — escrita com 5xx pode ter aplicado, e repetir duplicaria o efeito. */
  if (!r.ok && (tentativa || 0) < 2 && Date.now() - inicio < 24000 &&
      (/57014|statement timeout/.test(text) || (leitura && [502, 503, 504, 521].includes(r.status)))) return repetir();
  if (!r.ok) throw Object.assign(new Error('supabase_' + r.status + ': ' + text.slice(0, 200)), { status: 502 });
  const valor = text ? JSON.parse(text) : null;
  if (fn === 'abacaxi_read') {
    /* Só popula o cache se esta leitura ainda é a promessa em voo: se uma escrita invalidou no meio,
       leituraCache já é outro objeto (promessa null) e o valor possivelmente velho não volta pro cache. */
    if (leituraCache.promessa) { leituraCache.ate = Date.now() + LEITURA_TTL_MS; leituraCache.valor = clonarValor(valor); }
  } else if (!leitura && !SEM_INVALIDAR.has(fn)) invalidarLeitura();
  return valor;
}

// Imagens: grava no Supabase Storage (bucket público abacaxy-midia). A escrita exige o header x-abacaxy-key,
// conferido por uma policy do banco contra private.api_keys — sem service_role no servidor.
const MIMES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX_IMG = 10 * 1024 * 1024;
function mimeDosBytes(b) {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  if (b.slice(0, 3).toString() === 'GIF') return 'image/gif';
  return null;
}
// Baixa só de link https público, seguindo até 3 redirecionamentos e conferindo CADA destino:
// sem isso, URL entregue por agente/cliente vira SSRF (servidor buscando rede interna) —
// o fetch comum segue redirect p/ dentro sem conferir.
async function baixarPublico(u, timeoutMs) {
  let alvo = String(u);
  for (let saltos = 0; ; saltos++) {
    if (!(await urlPublica(alvo))) throw Object.assign(new Error('link precisa ser https público'), { status: 400 });
    const r = await fetch(alvo, { redirect: 'manual', signal: AbortSignal.timeout(timeoutMs || 20000) });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location') && saltos < 3) { alvo = new URL(r.headers.get('location'), alvo).href; continue; }
    return r;
  }
}
async function lerImagem({ image_base64, image_url }) {
  let buf;
  if (image_base64) {
    const b64 = String(image_base64).replace(/^data:[^,]+,/, '');
    // Teto ANTES de decodificar: base64 gigante não pode virar buffer gigante na memória
    // (o limite de 10 MB só era conferido depois de decodificar/baixar tudo).
    if (b64.length > Math.ceil(MAX_IMG / 3) * 4 + 4) throw Object.assign(new Error('imagem maior que 10 MB'), { status: 413 });
    buf = Buffer.from(b64, 'base64');
  } else if (image_url) {
    const r = await baixarPublico(image_url, 20000).catch((e) => { throw Object.assign(new Error(e.status === 400 ? 'image_url precisa ser um link https público' : 'não consegui baixar a imagem'), { status: e.status || 400 }); });
    if (!r.ok) throw Object.assign(new Error('não consegui baixar a imagem (HTTP ' + r.status + ')'), { status: 400 });
    const declarado = Number(r.headers && r.headers.get && r.headers.get('content-length'));
    if (declarado > MAX_IMG) throw Object.assign(new Error('imagem maior que 10 MB'), { status: 413 });
    // Lê em fluxo e corta ao passar do teto: content-length pode mentir ou nem vir,
    // e arrayBuffer() carregaria o arquivo inteiro (sem limite) na memória da função.
    if (r.body && typeof r.body.getReader === 'function') {
      const leitor = r.body.getReader(), partes = []; let total = 0;
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) break;
        total += value.length;
        if (total > MAX_IMG) { try { await leitor.cancel(); } catch (_) {} throw Object.assign(new Error('imagem maior que 10 MB'), { status: 413 }); }
        partes.push(Buffer.from(value));
      }
      buf = Buffer.concat(partes);
    } else buf = Buffer.from(await r.arrayBuffer());
  } else throw Object.assign(new Error('envie image_base64 ou image_url'), { status: 400 });
  if (buf.length > MAX_IMG) throw Object.assign(new Error('imagem maior que 10 MB'), { status: 413 });
  const mime = mimeDosBytes(buf);
  if (!mime) throw Object.assign(new Error('formato não suportado (use PNG, JPG, WEBP ou GIF)'), { status: 415 });
  return { buf, mime };
}
// destino: {canal_id, campo:'logo_url'|'banner_url'} ou {video_id, campo:'thumb_url'}
async function salvarImagem(args, ator) {
  const campo = args.campo;
  const alvo = args.canal_id ? { tipo: 'canais', id: args.canal_id, ok: ['logo_url', 'banner_url'] } : args.video_id ? { tipo: 'videos', id: args.video_id, ok: ['thumb_url'] } : null;
  if (!alvo) throw Object.assign(new Error('informe canal_id ou video_id'), { status: 400 });
  if (!/^[a-z0-9-]{2,80}$/.test(alvo.id)) throw Object.assign(new Error('id inválido'), { status: 400 });
  if (!alvo.ok.includes(campo)) throw Object.assign(new Error('campo deve ser: ' + alvo.ok.join(' | ')), { status: 400 });
  const base = await baseHttpsPublica(env('SUPABASE_URL')); // Storage recebe x-abacaxy-key: mesmo guarda do RPC
  if (!base) throw Object.assign(new Error('supabase_nao_configurado'), { status: 503 });
  const { buf, mime } = await lerImagem(args);
  const caminho = alvo.tipo + '/' + alvo.id + '/' + campo.replace('_url', '') + '-' + Date.now() + '.' + MIMES[mime];
  const r = await fetch(base + '/storage/v1/object/abacaxy-midia/' + caminho, {
    method: 'POST', redirect: 'manual', body: buf, signal: AbortSignal.timeout(30000),
    headers: { 'Content-Type': mime, apikey: env('SUPABASE_ANON_KEY'), Authorization: 'Bearer ' + env('SUPABASE_ANON_KEY'), 'x-abacaxy-key': env('ABACAXI_API_KEY'), 'cache-control': '31536000' },
  });
  if (!r.ok) { const det = await lerTextoLimitado(r, 64 * 1024, 'resposta do Storage').catch(() => ''); throw Object.assign(new Error('falha ao gravar no Storage: ' + det.slice(0, 160)), { status: 502 }); }
  const url = base + '/storage/v1/object/public/abacaxy-midia/' + caminho;
  const registro = alvo.tipo === 'canais'
    ? await rpc('abacaxi_update_canal', { p_payload: { id: alvo.id, [campo]: url, ator } })
    : await rpc('abacaxi_upsert_video', { p_payload: { id: alvo.id, [campo]: url, ator } });
  return { ok: true, url, bytes: buf.length, mime, registro };
}

// Sessão do PAINEL. Depois que o dono cria o acesso por e-mail, as sessões antigas (feitas com a senha
// única da Vercel) deixam de valer. A checagem fica em cache por 5 min em cada instância.
let legado = { ate: 0, ok: true };
async function legadoPermitido() {
  if (Date.now() < legado.ate) return legado.ok;
  try { const r = await rpc('abacaxi_painel_usuario', { p_payload: { op: 'contar' } }); legado = { ate: Date.now() + 5 * 60 * 1000, ok: !(r && r.total > 0) }; }
  catch (_) { /* banco fora: mantém o último valor conhecido */ }
  return legado.ok;
}
// Revogação de sessão (Semana 4): o token carrega `email` + `sh` (marca HMAC do hash da senha
// no momento do login). Trocar a senha — no painel, na área do cliente ou pelo código por
// e-mail — muda o hash no banco e TODAS as sessões antigas deixam de valer, sem migration:
// a conferência usa as RPCs de busca que já existem, com cache de 60 s por usuário nesta
// instância. Token antigo sem `sh` vale até expirar (7 dias) para não deslogar ninguém no
// deploy; banco fora do ar não derruba a sessão (mesma regra do limite de uso).
const marcaSenha = (h) => hmacCom(env('SESSION_SECRET'), 'sh:' + (h || '')).slice(0, 22);
const marcasSenha = (h) => segredosSessao().map((seg) => hmacCom(seg, 'sh:' + (h || '')).slice(0, 22));
const marcaConfere = (h, marca) => !!marca && marcasSenha(h).includes(marca);
const revogacaoCache = new Map();
async function sessaoRevogada(s, buscar) {
  if (!s || !s.uid || !s.sh || !s.email) return false;
  const chave = (s.tipo || 'dono') + ':' + s.uid;
  const c = revogacaoCache.get(chave);
  if (c && Date.now() < c.ate) return !c.marcas.includes(s.sh);
  try {
    const reg = await buscar(s.email);
    const marcas = reg ? marcasSenha(reg.senha_hash) : [];
    revogacaoCache.set(chave, { ate: Date.now() + 60000, marcas });
    return !marcas.includes(s.sh);
  } catch (_) { return false; }
}
async function sessaoDono(req) {
  const s = verify(bearer(req));
  if (!s) return null;
  if (!s.uid && !(await legadoPermitido())) return null;
  if (await sessaoRevogada(s, (email) => rpc('abacaxi_painel_usuario', { p_payload: { op: 'buscar', email } }))) return null;
  return s;
}
async function sessaoCliente(req) {
  const s = verify(bearer(req), 'cliente');
  if (!s || !s.emp) return null;
  if (await sessaoRevogada(s, (email) => rpc('abacaxi_cli_conta_buscar', { p_email: email }))) return null;
  return s;
}

// Limite de uso (anti-abuso, grátis, no próprio banco). Se o banco falhar, não derruba o app.
async function dentroDoLimite(chave, max, janelaS) {
  try { return (await rpc('abacaxi_limite', { p_chave: String(chave).replace(/[^A-Za-z0-9:_-]/g, '').slice(0, 120), p_max: max, p_janela_s: janelaS })) !== false; }
  catch (_) { return true; }
}

// E-mail transacional (grátis): Brevo (BREVO_API_KEY, 300/dia) ou Resend (RESEND_API_KEY, 100/dia).
// Remetente em EMAIL_REMETENTE ("Abacaxy <contato@seudominio.com>"). Sem chave configurada, devolve false.
const emailConfigurado = () => !!((env('BREVO_API_KEY') || env('RESEND_API_KEY')) && env('EMAIL_REMETENTE'));
// Fallback entre provedores: com as duas chaves configuradas, se o Brevo recusar/cair o Resend
// tenta em seguida (e vice-versa na ordem Brevo -> Resend). Código de login não pode depender
// de um provedor só. Retorna true só quando um provedor aceita; nunca lança.
async function enviarEmail({ para, assunto, html, texto }) {
  if (!emailConfigurado() || !emailValido(para || '')) return false;
  const rem = env('EMAIL_REMETENTE'), m = rem.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  const nome = m ? m[1].replace(/^"|"$/g, '') : 'Abacaxy', email = m ? m[2] : rem.trim();
  const provedores = [];
  if (env('BREVO_API_KEY')) provedores.push(() => fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json', accept: 'application/json', 'api-key': env('BREVO_API_KEY') },
    body: JSON.stringify({ sender: { name: nome, email }, to: [{ email: para }], subject: assunto, htmlContent: html, textContent: texto }), signal: AbortSignal.timeout(10000) }));
  if (env('RESEND_API_KEY')) provedores.push(() => fetch('https://api.resend.com/emails', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env('RESEND_API_KEY') },
    body: JSON.stringify({ from: nome + ' <' + email + '>', to: [para], subject: assunto, html, text: texto }), signal: AbortSignal.timeout(10000) }));
  for (const tentar of provedores) {
    try { const r = await tentar(); if (r && r.ok) return true; } catch (_) { /* tenta o próximo provedor */ }
  }
  return false;
}

// Execução de agente: `resultado` é o ESTADO (check agente_execucoes_resultado_check), não o texto do que foi feito (isso vai em `resumo`).
// Em vez de deixar o banco devolver um 23514 cru, o servidor diz exatamente o que ajustar. Nada é corrigido em silêncio (não dá para
// adivinhar se uma frase livre significa concluído ou falhou) e o check do banco continua igual.
const RESULTADOS_EXECUCAO = ['em_execucao', 'concluido', 'parcial', 'falhou', 'bloqueado'];
function erroResultadoExecucao(v) {
  if (RESULTADOS_EXECUCAO.includes(v)) return null;
  const visto = v == null ? 'vazio' : '"' + String(v).replace(/\s+/g, ' ').slice(0, 60) + (String(v).length > 60 ? '…' : '') + '"';
  return 'resultado deve ser exatamente um destes estados: ' + RESULTADOS_EXECUCAO.join(' | ') + ' (recebido ' + visto + '). `resultado` é o ESTADO da execução, não o texto do que foi feito: ' +
    'coloque a frase descritiva em `resumo` e reenvie com resultado=concluido (ou parcial / falhou / bloqueado). Nada foi gravado.';
}

// Execução sem `inicio` (ou com início inválido) nunca pode nascer: no Escritório ela virava
// "trabalhando" para sempre (NaN nunca passa do limite de expiração). Quem registra sem dizer
// quando começou começou agora — o servidor carimba a hora do registro, sem inventar passado.
function comInicioExecucao(payload, agoraIso) {
  const p = { ...(payload || {}) };
  const t = p.inicio ? new Date(p.inicio).getTime() : NaN;
  if (!Number.isFinite(t)) p.inicio = agoraIso || new Date().toISOString();
  return p;
}

// Texto de resposta externa com teto de memoria: content-length acima do teto
// recusa sem baixar; em fluxo corta ao passar do teto mesmo sem content-length
// (ou mentindo). r.text() direto carregaria a resposta inteira antes de recusar.
async function lerTextoLimitado(r, limite, rotulo) {
  const teto = limite || 1024 * 1024;
  const grande = () => Object.assign(new Error((rotulo || 'resposta externa') + ' grande demais'), { status: 413 });
  const declarado = Number(r.headers && r.headers.get && r.headers.get('content-length'));
  if (Number.isFinite(declarado) && declarado > teto) throw grande();
  if (!r.body || typeof r.body.getReader !== 'function') {
    const t = await r.text();
    if (Buffer.byteLength(t) > teto) throw grande();
    return t;
  }
  const leitor = r.body.getReader(); const partes = []; let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.length;
    if (total > teto) { try { await leitor.cancel(); } catch (_) {} throw grande(); }
    partes.push(Buffer.from(value));
  }
  return Buffer.concat(partes).toString('utf8');
}

// JSON de resposta externa com o mesmo teto: grande demais LANCA 413 (nunca
// vira objeto vazio silencioso); JSON invalido devolve null, como o
// r.json().catch(() => null) que isto substitui.
async function lerJsonLimitado(r, limite, rotulo) {
  const t = await lerTextoLimitado(r, limite, rotulo);
  try { return t ? JSON.parse(t) : null; } catch (_) { return null; }
}

function send(res, status, body) {
  res.status(status).setHeader('Cache-Control', 'no-store').json(body);
}

module.exports = { ehLeituraPura, RESULTADOS_EXECUCAO, erroResultadoExecucao, comInicioExecucao, env, sign, verify, bearer, safeEqual, rpc, lerParcial, lerTextoLimitado, lerJsonLimitado, send, salvarImagem, lerImagem, baixarPublico, urlPublica, baseHttpsPublica, origem, hashSenha, conferirSenha, senhaFraca, emailValido, cifrar, decifrar, precisaRecifrar, recifrar, hmacConfere, marcaConfere, sessaoDono, sessaoCliente, marcaSenha, legadoPermitido, dentroDoLimite, emailConfigurado, enviarEmail, limparLegado: () => { legado = { ate: 0, ok: true }; }, invalidarLeituraCache: invalidarLeitura, limparRevogacao: () => revogacaoCache.clear(), limparDisjuntorSupabase: () => { supabaseRestritoAte = 0; } };

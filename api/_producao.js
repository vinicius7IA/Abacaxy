// Linha de produção do cliente: pesquisa → pauta → roteiro → áudio → vídeo → thumbnail → SEO →
// envio não listado → aprovação do cliente → agendamento → postagem (+ Reels).
// Regras: cada etapa tem status real; erro tenta de novo sozinho UMA vez e depois fica "travado" com o motivo;
// nada é marcado pronto sem a entrega de verdade; nada é publicado sem a aprovação do cliente.
const { env, rpc, cifrar, decifrar, precisaRecifrar, recifrar, lerImagem, baixarPublico, lerJsonLimitado, baseHttpsPublica } = require('./_lib');
const { P, FORMATOS, blocosDoLongo, instrucaoAgente } = require('./_prompts');
const crypto = require('crypto');

const ETAPAS = [
  { id: 'pesquisa', nome: 'Pesquisa', quem: 'muse' },
  { id: 'pauta', nome: 'Pauta', quem: 'muse' },
  { id: 'roteiro', nome: 'Roteiro', quem: 'muse' },
  { id: 'audio', nome: 'Áudio (narração)', quem: 'agente' },
  { id: 'video', nome: 'Vídeo (montagem)', quem: 'agente' },
  { id: 'thumbnail', nome: 'Thumbnail', quem: 'agente' },
  { id: 'seo', nome: 'SEO (título, descrição e tags)', quem: 'muse' },
  { id: 'upload', nome: 'Envio não listado ao YouTube', quem: 'servidor' },
  { id: 'aprovacao', nome: 'Sua aprovação', quem: 'cliente' },
  { id: 'agendamento', nome: 'Agendamento', quem: 'servidor' },
  { id: 'postagem', nome: 'Postagem no YouTube', quem: 'servidor' },
  { id: 'reels', nome: 'Reels no Instagram', quem: 'servidor' },
];
const FEITO = ['pronto', 'pulado'];
const agora = () => new Date().toISOString();
const err = (msg, definitivo) => Object.assign(new Error(msg), { simples: msg, definitivo: !!definitivo });

// O PUT do upload resumível vai p/ a URL do header Location da resposta do
// Google. Sem conferir, um Location adulterado/anômalo mandava o arquivo do
// cliente p/ qualquer destino (inclusive rede interna). Só https em
// googleapis.com (o host real do upload) recebe o vídeo.
function urlUploadYouTube(bruta) {
  try {
    const u = new URL(String(bruta || ''));
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    if (u.hostname !== 'googleapis.com' && !u.hostname.endsWith('.googleapis.com')) return null;
    return u.toString();
  } catch (_) { return null; }
}

function novasEtapas() { return ETAPAS.map((e) => ({ id: e.id, nome: e.nome, quem: e.quem, status: 'na_fila', tentativas: 0, erro: null, inicio: null, fim: null })); }
function proximaStatus(id) { const d = ETAPAS.find((e) => e.id === id); return d && d.quem === 'agente' ? 'aguardando_agente' : d && d.quem === 'cliente' ? 'aguardando_aprovacao' : 'na_fila'; }
const pendente = (v) => (v.etapas || []).find((e) => !FEITO.includes(e.status));
// Pedidos de ajuste do cliente para uma etapa: vão junto no prompt/instrução quando ela é refeita.
function ajustesDe(v, etapa) {
  const l = (((v.saidas || {}).ajustes) || []).filter((a) => a.refazer === etapa).slice(-3);
  return l.length ? '\n\nO CLIENTE PEDIU ESTE AJUSTE (obrigatório seguir): ' + l.map((a) => a.nota).join(' / ') : '';
}
const comAjuste = (prompt, v, etapa) => ({ ...prompt, user: prompt.user + ajustesDe(v, etapa) });

// ---------- Muse do cliente ----------
const MUSE_BASE = () => baseHttpsPublica(env('MODEL_BASE_URL'), 'https://api.meta.ai/v1'); // destino conferido: a chave do cliente nunca vai p/ http/rede interna
const MUSE_MODELO = () => env('MODEL_NAME') || 'muse-spark-1.3';
async function chamarMuse(chave, { system, user, messages, max_tokens }, timeoutMs) {
  let r;
  try {
    const base = await MUSE_BASE();
    if (!base) throw err('A configuração da IA está incorreta (MODEL_BASE_URL precisa ser https público). Avise o suporte.', true);
    r = await fetch(base + '/messages', {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(timeoutMs || 95000),
      headers: { 'Content-Type': 'application/json', 'x-api-key': chave, Authorization: 'Bearer ' + chave, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MUSE_MODELO(), max_tokens: max_tokens || 1500, system, messages: messages || [{ role: 'user', content: user }] }),
    });
  } catch (e) { throw err(e.name === 'TimeoutError' ? 'O Muse demorou demais para responder.' : 'Não consegui falar com o Muse (falha de rede).'); }
  if (r.status === 401 || r.status === 403) throw err('O Muse recusou a chave conectada. Conecte o Muse de novo no passo 2.', true);
  if (r.status === 429) throw err('O Muse pediu uma pausa (limite de uso da sua conta). Tento de novo em instantes.');
  if (!r.ok) throw err('O Muse respondeu com erro (' + r.status + ').');
  const j = await lerJsonLimitado(r, 2 * 1024 * 1024, 'resposta do Muse').catch(() => null);
  const texto = j && Array.isArray(j.content) ? j.content.filter((c) => c.type === 'text').map((c) => c.text).join('') : '';
  if (!texto.trim()) throw err('O Muse respondeu vazio.');
  return texto.trim();
}
function jsonDe(texto) {
  const s = String(texto || '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw err('A resposta do Muse veio fora do formato esperado.');
  try { return JSON.parse(s.slice(a, b + 1)); } catch (_) { throw err('A resposta do Muse veio fora do formato esperado.'); }
}
// Lê o segredo de uma conexão e, na janela de rotação do SESSION_SECRET, regrava cifrado
// com o segredo novo (melhor esforço: falhar a regrava não derruba o uso). A conta guardada
// é preservada pela RPC quando 'conta' não vai no payload.
async function segredoConexao(emp, tipo) {
  const guardado = await rpc('abacaxi_cli_segredo', { p_empresa: emp, p_tipo: tipo });
  const texto = decifrar(guardado);
  if (texto !== null && precisaRecifrar(guardado)) {
    try { await rpc('abacaxi_cli_conexao', { p_empresa: emp, p_payload: { tipo, status: 'conectado', segredo: recifrar(guardado) } }); } catch (_) { /* tenta de novo na próxima leitura */ }
  }
  return texto;
}
async function chaveMuse(emp) {
  const c = await segredoConexao(emp, 'muse');
  if (!c) throw err('O Muse não está conectado. Conecte no passo 2.', true);
  return c;
}

// ---------- Google / YouTube ----------
async function googleAcesso(emp) {
  const sec = await segredoConexao(emp, 'youtube');
  if (!sec) throw err('O YouTube não está conectado. Conecte no passo 3.', true);
  const t = JSON.parse(sec);
  if (t.at && t.exp > Date.now() + 60000) return t.at;
  if (!t.rt) throw err('A conexão com o YouTube expirou. Conecte de novo no passo 3.', true);
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), refresh_token: t.rt, grant_type: 'refresh_token' }) });
  const j = (await lerJsonLimitado(r, 64 * 1024, 'resposta do Google').catch(() => null)) || {};
  if (!r.ok || !j.access_token) {
    if (j.error === 'invalid_grant') { await rpc('abacaxi_cli_conexao', { p_empresa: emp, p_payload: { tipo: 'youtube', status: 'erro', erro: 'A autorização do YouTube foi revogada ou expirou. Conecte de novo.' } }); throw err('A autorização do YouTube foi revogada ou expirou. Conecte de novo no passo 3.', true); }
    throw err('O Google não renovou o acesso ao YouTube agora.');
  }
  await rpc('abacaxi_cli_conexao', { p_empresa: emp, p_payload: { tipo: 'youtube', status: 'conectado', segredo: cifrar(JSON.stringify({ ...t, at: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 })) } });
  return j.access_token;
}
async function yt(token, caminho, opts) {
  const r = await fetch('https://www.googleapis.com/youtube/v3/' + caminho, { ...(opts || {}), redirect: 'manual', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...((opts || {}).headers || {}) }, signal: AbortSignal.timeout(30000) });
  const j = (await lerJsonLimitado(r, 2 * 1024 * 1024, 'resposta do YouTube').catch(() => null)) || {};
  if (!r.ok) {
    const motivo = ((j.error || {}).errors || [{}])[0].reason || '';
    if (motivo === 'quotaExceeded') throw err('O limite diário da API do YouTube acabou. Tento de novo amanhã.');
    if (motivo === 'uploadLimitExceeded') throw err('O YouTube não aceita mais envios desse canal hoje (limite diário do canal).');
    throw err('O YouTube recusou o pedido (' + r.status + (motivo ? ': ' + motivo : '') + ').');
  }
  return j;
}
async function ytCanal(token) {
  const j = await yt(token, 'channels?part=snippet,statistics,contentDetails&mine=true');
  const c = (j.items || [])[0];
  if (!c) throw err('Essa conta do Google não tem canal no YouTube.', true);
  return { canal_id: c.id, titulo: c.snippet.title, handle: c.snippet.customUrl || null, foto: ((c.snippet.thumbnails || {}).default || {}).url || null,
    inscritos: c.statistics.hiddenSubscriberCount ? null : Number(c.statistics.subscriberCount), videos: Number(c.statistics.videoCount), uploads: c.contentDetails.relatedPlaylists.uploads };
}
async function ytTitulos(token, uploads, max) {
  const out = []; let page = '';
  while (out.length < (max || 150)) {
    const j = await yt(token, 'playlistItems?part=snippet&maxResults=50&playlistId=' + encodeURIComponent(uploads) + (page ? '&pageToken=' + page : ''));
    (j.items || []).forEach((i) => out.push(i.snippet.title));
    if (!j.nextPageToken) break; page = j.nextPageToken;
  }
  return out;
}

// ---------- Shopee afiliados ----------
async function shopee(cred, query) {
  const payload = JSON.stringify({ query });
  const ts = Math.floor(Date.now() / 1000);
  const assinatura = crypto.createHash('sha256').update(cred.app_id + ts + payload + cred.secret).digest('hex');
  let r;
  try {
    r = await fetch('https://open-api.affiliate.shopee.com.br/graphql', { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json', Authorization: 'SHA256 Credential=' + cred.app_id + ', Timestamp=' + ts + ', Signature=' + assinatura }, body: payload });
  } catch (_) { throw err('Não consegui falar com a Shopee agora.'); }
  const j = (await lerJsonLimitado(r, 1024 * 1024, 'resposta da Shopee').catch(() => null)) || {};
  if (j.errors && j.errors.length) throw err('A Shopee recusou: ' + String(j.errors[0].message || 'erro').slice(0, 140), true);
  if (!r.ok) throw err('A Shopee respondeu com erro (' + r.status + ').');
  return j.data || {};
}
async function shopeeProdutos(emp, palavra) {
  const sec = await segredoConexao(emp, 'shopee');
  if (!sec) return [];
  const d = await shopee(JSON.parse(sec), '{ productOfferV2(keyword: ' + JSON.stringify(String(palavra).slice(0, 60)) + ', sortType: 5, limit: 3) { nodes { productName offerLink } } }');
  return (((d.productOfferV2 || {}).nodes) || []).filter((n) => n.offerLink).map((n) => ({ nome: String(n.productName).slice(0, 80), link: n.offerLink }));
}

// ---------- Instagram ----------
async function igToken(emp) {
  const sec = await segredoConexao(emp, 'instagram');
  return sec ? JSON.parse(sec) : null;
}
async function ig(caminho, opts) {
  const r = await fetch('https://graph.instagram.com/v21.0/' + caminho, { ...(opts || {}), redirect: 'manual', signal: AbortSignal.timeout(30000) });
  const j = (await lerJsonLimitado(r, 1024 * 1024, 'resposta do Instagram').catch(() => null)) || {};
  if (!r.ok || j.error) throw err('O Instagram recusou: ' + String((j.error || {}).message || r.status).slice(0, 140));
  return j;
}

// ---------- Execução das etapas que o servidor faz ----------
async function rodar(emp, estado, v, et) {
  const perfil = estado.empresa.perfil || {};
  const s = v.saidas || {};
  if (et.id === 'pesquisa') {
    return { saida: { pesquisa: await chamarMuse(await chaveMuse(emp), comAjuste(P.pesquisa(perfil, v), v, 'pesquisa')) } };
  }
  if (et.id === 'pauta') {
    const pauta = jsonDe(await chamarMuse(await chaveMuse(emp), P.pauta(perfil, v, s.pesquisa)));
    if (!Array.isArray(pauta.partes) || !pauta.partes.length || !pauta.thumbnail) throw err('A pauta veio incompleta.');
    return { saida: { pauta } };
  }
  if (et.id === 'roteiro') {
    const pauta = s.pauta || {};
    const short = v.formato === 'short';
    const total = short ? 1 : Math.max(1, (pauta.partes || []).length);
    const meta = short ? null : blocosDoLongo(perfil.duracao_min);
    const partes = ((s.roteiro || {}).partes || []).slice();
    const i = partes.length;
    const txt = await chamarMuse(await chaveMuse(emp), comAjuste(P.roteiroBloco(perfil, v, pauta, i, total, meta ? Math.round(meta.total / total) : 0, partes[i - 1]), v, 'roteiro'));
    partes.push(txt);
    const texto = partes.join('\n\n');
    const palavras = texto.split(/\s+/).filter(Boolean).length;
    if (partes.length < total) return { saida: { roteiro: { partes, total, palavras } }, continua: true, progresso: partes.length + '/' + total };
    if (short && palavras < 60) throw err('O roteiro do Short ficou curto demais (' + palavras + ' palavras).');
    return { saida: { roteiro: { partes, total, palavras, texto, minutos_estimados: Math.round((palavras / FORMATOS.longo.palavras_min) * 10) / 10 } } };
  }
  if (et.id === 'seo') {
    let produtos = [];
    if ((estado.conexoes.shopee || {}).status === 'conectado') {
      try { produtos = await shopeeProdutos(emp, perfil.shopee_palavra || v.tema); } catch (_) { produtos = []; }
    }
    const seo = jsonDe(await chamarMuse(await chaveMuse(emp), comAjuste(P.seo(perfil, v, s.pauta || {}, (s.roteiro || {}).texto, produtos), v, 'seo')));
    if (!seo.titulo || !seo.descricao) throw err('O SEO veio incompleto.');
    seo.titulo = String(seo.titulo).slice(0, 100);
    seo.tags = (seo.tags || []).map(String).slice(0, 15);
    seo.produtos_shopee = produtos;
    return { saida: { seo } };
  }
  if (et.id === 'upload') {
    if (!(s.video || {}).url) throw err('O arquivo do vídeo não foi entregue.', true);
    const token = await googleAcesso(emp);
    const seo = s.seo || {};
    const infantil = perfil.nicho === 'infantil';
    const ant = s.youtube_anterior;
    const aplicarThumb = async (videoId) => {
      if (!(s.thumbnail || {}).url) return null;
      try {
        // lerImagem: só https público (anti-SSRF), teto de 10 MB antes da memória e mime pelos bytes.
        const { buf, mime } = await lerImagem({ image_url: s.thumbnail.url });
        const t = await fetch('https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=' + videoId, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { Authorization: 'Bearer ' + token, 'Content-Type': mime }, body: buf });
        return t.ok ? 'aplicada' : (t.status === 403 ? 'O YouTube só aceita thumbnail personalizada em canal verificado por telefone. Verifique o canal e aplique a thumbnail.' : 'O YouTube recusou a thumbnail (' + t.status + ').');
      } catch (_) { return 'Não consegui aplicar a thumbnail.'; }
    };
    const snippet = { title: seo.titulo, description: [seo.descricao, (seo.hashtags || []).join(' ')].filter(Boolean).join('\n\n').slice(0, 4900), tags: seo.tags, categoryId: '22', defaultLanguage: 'pt-BR' };
    if (ant && ant.video_id && ant.arquivo === s.video.url) {
      // só título/descrição/thumbnail mudaram: atualiza o MESMO vídeo não listado (não sobe outro)
      await yt(token, 'videos?part=snippet', { method: 'PUT', body: JSON.stringify({ id: ant.video_id, snippet }) });
      const thumb = await aplicarThumb(ant.video_id);
      return { saida: { youtube: { ...ant, thumbnail: thumb, atualizado_em: agora() } } };
    }
    const arq = await baixarPublico(s.video.url, 20000).catch(() => null); // https público, redirect conferido (anti-SSRF)
    if (!arq || !arq.ok || !arq.body) throw err('Não consegui baixar o vídeo entregue pelo agente (link fora do ar ou privado).');
    const tam = arq.headers.get('content-length');
    const meta = { snippet, status: { privacyStatus: 'unlisted', selfDeclaredMadeForKids: infantil, containsSyntheticMedia: true } };
    const ini = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(20000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': arq.headers.get('content-type') || 'video/mp4', ...(tam ? { 'X-Upload-Content-Length': tam } : {}) }, body: JSON.stringify(meta) });
    const destinoUpload = ini.ok ? urlUploadYouTube(ini.headers.get('location')) : null;
    if (ini.body) { try { await ini.body.cancel(); } catch (_) {} }
    if (!destinoUpload) throw err('O YouTube não abriu o envio (' + ini.status + ').');
    let up;
    try {
      up = await fetch(destinoUpload, { method: 'PUT', duplex: 'half', body: arq.body, redirect: 'manual', signal: AbortSignal.timeout(100000),
        headers: { 'Content-Type': arq.headers.get('content-type') || 'video/mp4', ...(tam ? { 'Content-Length': tam } : {}) } });
    } catch (e) { throw err(e.name === 'TimeoutError' ? 'O envio ao YouTube passou do tempo (arquivo grande demais para mandar de uma vez).' : 'O envio ao YouTube caiu no meio.'); }
    const j = (await lerJsonLimitado(up, 1024 * 1024, 'resposta do YouTube').catch(() => null)) || {};
    if (!up.ok || !j.id) throw err('O YouTube não aceitou o arquivo (' + up.status + ').');
    const thumb = await aplicarThumb(j.id);
    return { saida: { youtube: { video_id: j.id, url: 'https://youtu.be/' + j.id, privacidade: 'não listado', enviado_em: agora(), thumbnail: thumb, arquivo: s.video.url, ...(ant && ant.video_id ? { versao_anterior: ant.url } : {}) } } };
  }
  if (et.id === 'agendamento') {
    const token = await googleAcesso(emp);
    const id = (s.youtube || {}).video_id;
    if (!id) throw err('O vídeo não está no YouTube.', true);
    const quando = v.publicar_em ? new Date(v.publicar_em) : null;
    const futuro = quando && quando.getTime() > Date.now() + 15 * 60000;
    const status = futuro ? { privacyStatus: 'private', publishAt: quando.toISOString(), selfDeclaredMadeForKids: perfil.nicho === 'infantil' } : { privacyStatus: 'public', selfDeclaredMadeForKids: perfil.nicho === 'infantil' };
    await yt(token, 'videos?part=status', { method: 'PUT', body: JSON.stringify({ id, status }) });
    return { saida: { agendamento: { publicar_em: futuro ? quando.toISOString() : agora(), modo: futuro ? 'agendado' : 'publicar agora' } } };
  }
  if (et.id === 'postagem') {
    const token = await googleAcesso(emp);
    const id = (s.youtube || {}).video_id;
    const j = await yt(token, 'videos?part=status&id=' + encodeURIComponent(id));
    const st = ((j.items || [])[0] || {}).status;
    if (!st) throw err('O vídeo não foi encontrado no canal (pode ter sido apagado).', true);
    if (st.privacyStatus === 'public') return { saida: { postagem: { url: 'https://youtu.be/' + id, publicado_em: agora() } } };
    const hora = new Date(((s.agendamento || {}).publicar_em) || v.publicar_em || 0).getTime();
    if (Date.now() < hora + 2 * 3600000) return { esperar: true };
    throw err('Passou do horário e o YouTube ainda não publicou o vídeo (status: ' + st.privacyStatus + ').', true);
  }
  if (et.id === 'reels') {
    const tk = await igToken(emp);
    if (v.formato !== 'short' || !tk) return { pular: v.formato !== 'short' ? 'Só Shorts viram Reels.' : 'Instagram não conectado.' };
    const r = s.reels || {};
    if (!r.container) {
      const seo = s.seo || {};
      const c = await ig(tk.user_id + '/media', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ media_type: 'REELS', video_url: s.video.url, caption: [seo.titulo, (seo.hashtags || []).join(' ')].join('\n\n').slice(0, 2100), access_token: tk.at }) });
      return { saida: { reels: { container: c.id } }, continua: true, progresso: 'Instagram processando o vídeo' };
    }
    const st = await ig(r.container + '?fields=status_code&access_token=' + encodeURIComponent(tk.at));
    if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') throw err('O Instagram não conseguiu processar o vídeo do Reels.');
    if (st.status_code !== 'FINISHED') return { continua: true, progresso: 'Instagram processando o vídeo' };
    const pub = await ig(tk.user_id + '/media_publish', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ creation_id: r.container, access_token: tk.at }) });
    return { saida: { reels: { ...r, media_id: pub.id, publicado_em: agora() } } };
  }
  throw err('Etapa desconhecida.', true);
}

// Grava a mudança de UMA etapa sobre a versão mais nova do vídeo (outro processo pode ter mexido em outra etapa).
async function gravar(emp, videoId, etapaId, mudar, saida, extra) {
  const est = await rpc('abacaxi_cli_estado', { p_empresa: emp });
  const v = (est.videos || []).find((x) => x.id === videoId);
  if (!v) return null;
  const etapas = (v.etapas || []).map((e) => (e.id === etapaId ? { ...e, ...mudar } : e));
  const pos = etapas.findIndex((e) => e.id === etapaId);
  if (mudar.status === 'pronto' || mudar.status === 'pulado') {
    const prox = etapas[pos + 1];
    if (prox && prox.status === 'na_fila') etapas[pos + 1] = { ...prox, status: proximaStatus(prox.id) };
  }
  await rpc('abacaxi_cli_video_salvar', { p_empresa: emp, p_video: { id: videoId, etapas, saidas: { ...(v.saidas || {}), ...(saida || {}) }, ...(extra || {}) } });
  return { ...v, etapas };
}
const evento = (emp, tipo, texto) => rpc('abacaxi_cli_evento', { p_empresa: emp, p_tipo: tipo, p_texto: String(texto).slice(0, 400) }).catch(() => {});
const tituloDe = (v) => ((v.saidas || {}).seo || {}).titulo || v.tema;

// Conexão feita pelo próprio Muse (sem login do Google/Instagram no Abacaxy): quem publica é o agente do Muse.
const viaMuse = (estado, tipo) => { const c = (estado.conexoes || {})[tipo]; return !!(c && c.status === 'conectado' && (c.conta || {}).via === 'muse'); };
function precisaAgente(estado, v, id) {
  if (['upload', 'agendamento', 'postagem'].includes(id)) return viaMuse(estado, 'youtube');
  if (id === 'reels') return v.formato === 'short' && viaMuse(estado, 'instagram');
  return false;
}

// Avança a produção da empresa: roda no máximo UMA etapa do servidor por chamada (cabe no tempo da Vercel).
async function avancar(emp) {
  const estado = await rpc('abacaxi_cli_estado', { p_empresa: emp });
  const videos = (estado.videos || []).slice().reverse(); // mais antigo primeiro
  for (const v of videos) {
    const et = pendente(v);
    if (!et) continue;
    if (et.quem === 'servidor' && et.status === 'na_fila' && precisaAgente(estado, v, et.id)) {
      await gravar(emp, v.id, et.id, { quem: 'agente', status: 'aguardando_agente' });
      await evento(emp, 'etapa', et.nome + ': esperando o agente do Muse');
      continue;
    }
    if (et.quem === 'agente' || et.quem === 'cliente') {
      if (et.status === 'na_fila') await gravar(emp, v.id, et.id, { status: proximaStatus(et.id) });
      continue;
    }
    if (et.status === 'travado') continue;
    if (et.ocupado && Date.now() - new Date(et.ocupado).getTime() < 150000) continue; // outra chamada está fazendo
    if (et.id === 'postagem' && et.status === 'aguardando_horario' && et.checar_em && Date.now() < new Date(et.checar_em).getTime()) continue;
    // começa
    await gravar(emp, v.id, et.id, { status: 'fazendo', ocupado: agora(), inicio: et.inicio || agora(), erro: et.tentativas ? et.erro : null });
    try {
      const r = await rodar(emp, estado, v, et);
      if (r.pular) { await gravar(emp, v.id, et.id, { status: 'pulado', ocupado: null, fim: agora(), nota: r.pular }); return { feito: et.id, video: v.id }; }
      if (r.esperar) { await gravar(emp, v.id, et.id, { status: 'aguardando_horario', ocupado: null, checar_em: new Date(Date.now() + 10 * 60000).toISOString() }); return { esperando: et.id }; }
      if (r.continua) { await gravar(emp, v.id, et.id, { status: 'fazendo', ocupado: null, progresso: r.progresso, tentativas: 0, erro: null }, r.saida); return { andou: et.id, progresso: r.progresso, video: v.id }; }
      await gravar(emp, v.id, et.id, { status: 'pronto', ocupado: null, fim: agora(), erro: null, progresso: null }, r.saida);
      await evento(emp, 'etapa', et.nome + ' pronto: ' + tituloDe(v));
      return { feito: et.id, video: v.id };
    } catch (e) {
      const msg = e.simples || 'Erro inesperado nesta etapa.';
      if (!e.simples) console.error('etapa', et.id, e);
      const tent = (et.tentativas || 0) + 1;
      const travar = e.definitivo || tent > 1;
      await gravar(emp, v.id, et.id, { status: travar ? 'travado' : 'na_fila', ocupado: null, tentativas: tent, erro: msg });
      await evento(emp, travar ? 'travado' : 'erro', et.nome + (travar ? ' travou: ' : ' deu erro (vou tentar de novo): ') + msg);
      return { erro: msg, etapa: et.id, travado: travar };
    }
  }
  return { nada: true };
}

// Agente do Muse do cliente: tarefas, começo, entrega e falha.
const ENTRADA = {
  audio: (s) => ({ roteiro: (s.roteiro || {}).texto }),
  video: (s) => ({ audio_url: (s.audio || {}).url, roteiro: (s.roteiro || {}).texto }),
  thumbnail: (s) => ({ texto_da_capa: ((s.pauta || {}).thumbnail || {}).texto, visual: ((s.pauta || {}).thumbnail || {}).visual, titulo: ((s.pauta || {}).titulos || [])[0] }),
  upload: (s) => ({ video_url: (s.video || {}).url, thumbnail_url: (s.thumbnail || {}).url, titulo: (s.seo || {}).titulo, descricao: [(s.seo || {}).descricao, ((s.seo || {}).hashtags || []).join(' ')].filter(Boolean).join('\n\n'), tags: (s.seo || {}).tags }),
  agendamento: (s, v) => ({ youtube_url: (s.youtube || {}).url, publicar_em: v.publicar_em || null }),
  postagem: (s) => ({ youtube_url: (s.youtube || {}).url }),
  reels: (s) => ({ video_url: (s.video || {}).url, legenda: [(s.seo || {}).titulo, ((s.seo || {}).hashtags || []).join(' ')].filter(Boolean).join('\n\n') }),
};
const ytIdDe = (u) => { const m = String(u || '').match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{6,20})/); return m ? m[1] : null; };
// O que o agente entrega vira a mesma saída que o servidor gravaria (o resto da produção lê daqui).
function saidaDoAgente(id, url, a) {
  const em = agora(), obs = a.obs ? String(a.obs).slice(0, 300) : null;
  if (id === 'upload') { const vid = ytIdDe(url); if (!vid) throw err('Mande o link do vídeo no YouTube (youtu.be/… ou youtube.com/watch?v=…).'); return { youtube: { video_id: vid, url: 'https://youtu.be/' + vid, privacidade: 'não listado', enviado_em: em, via: 'muse', obs } }; }
  if (id === 'agendamento') return { agendamento: { url, modo: 'agendado pelo agente do Muse', registrado_em: em, obs } };
  if (id === 'postagem') { if (!ytIdDe(url)) throw err('Mande o link do vídeo no YouTube.'); return { postagem: { url, publicado_em: em, via: 'muse' } }; }
  if (id === 'reels') return { reels: { url, publicado_em: em, via: 'muse' } };
  return { [id]: { url, entregue_em: em, obs } };
}
function tarefasDoAgente(estado) {
  const perfil = estado.empresa.perfil || {};
  const out = [];
  (estado.videos || []).slice().reverse().forEach((v) => {
    const et = pendente(v);
    if (!et || et.quem !== 'agente' || !['aguardando_agente', 'fazendo', 'na_fila'].includes(et.status)) return;
    out.push({ video_id: v.id, etapa: et.id, status: et.status, tema: v.tema, formato: v.formato, tentativa_anterior_falhou: et.tentativas ? et.erro : null,
      instrucao: instrucaoAgente(et.id, perfil, v) + ajustesDe(v, et.id), entradas: (ENTRADA[et.id] || (() => ({})))(v.saidas || {}, v) });
  });
  return out;
}
async function agenteEtapa(emp, a, acao) {
  const estado = await rpc('abacaxi_cli_estado', { p_empresa: emp });
  const v = (estado.videos || []).find((x) => x.id === a.video_id);
  if (!v) throw err('Vídeo não encontrado.');
  const et = pendente(v);
  if (!et || et.id !== a.etapa || et.quem !== 'agente') throw err('Essa etapa não está esperando o agente agora' + (et ? ' (etapa atual: ' + et.id + ', ' + et.status + ').' : '.'));
  if (acao === 'comecar') { await gravar(emp, v.id, et.id, { status: 'fazendo', inicio: et.inicio || agora() }); await evento(emp, 'etapa', et.nome + ' começou (agente): ' + v.tema); return { ok: true }; }
  if (acao === 'entregar') {
    let u; try { u = new URL(String(a.url || '')); } catch (_) { throw err('Mande o link https do arquivo.'); }
    if (u.protocol !== 'https:') throw err('O link precisa começar com https://');
    await gravar(emp, v.id, et.id, { status: 'pronto', fim: agora(), erro: null }, saidaDoAgente(et.id, u.href, a));
    await evento(emp, 'etapa', et.nome + ' pronto (agente): ' + v.tema);
    return { ok: true, proxima: (ETAPAS[ETAPAS.findIndex((e) => e.id === et.id) + 1] || {}).id || null };
  }
  const motivo = String(a.motivo || 'sem motivo informado').slice(0, 300);
  const tent = (et.tentativas || 0) + 1;
  await gravar(emp, v.id, et.id, { status: tent > 1 ? 'travado' : 'aguardando_agente', tentativas: tent, erro: motivo });
  await evento(emp, tent > 1 ? 'travado' : 'erro', et.nome + (tent > 1 ? ' travou: ' : ' falhou, o agente vai tentar de novo: ') + motivo);
  return { ok: true, travado: tent > 1, dica: tent > 1 ? 'A etapa ficou travada; o cliente vê o motivo.' : 'Tente de novo uma vez.' };
}

module.exports = { urlUploadYouTube, ETAPAS, FEITO, viaMuse, novasEtapas, pendente, chamarMuse, jsonDe, chaveMuse, googleAcesso, ytCanal, ytTitulos, shopee, ig, avancar, gravar, evento, tarefasDoAgente, agenteEtapa, err };

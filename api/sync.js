// /api/sync — lê os canais no YouTube (página pública + feed de vídeos) e grava os números reais no banco.
// Grava só números públicos: inscritos, views e vídeos. Nunca muda etapa, aprovação ou publicação.
// Quem pode chamar: o painel (token de sessão), um agente (INGEST_TOKEN), o cron diário da Vercel
// (CRON_SECRET) ou a ferramenta MCP abacaxy_sync_youtube (cron do Muse a cada 5 min).
// Trava no servidor: no máximo 1 leitura do YouTube a cada 15 min (forcar=1 ignora, só painel/agente/MCP).
const { env, verify, sessaoDono, bearer, safeEqual, rpc, lerParcial, send } = require('./_lib');
const { despachar } = require('./_push');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const HEADERS = { 'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9', Cookie: 'CONSENT=YES+1; SOCS=CAI' };

async function autorizado(req) {
  const t = bearer(req);
  const sessao = await sessaoDono(req);
  if (sessao) return sessao.nome || 'painel';
  if (env('INGEST_TOKEN') && t && safeEqual(t, env('INGEST_TOKEN'))) return 'agente';
  if (env('CRON_SECRET') && t && safeEqual(t, env('CRON_SECRET'))) return 'agendamento diário';
  return null;
}

// Uma repetição só em falha passageira (429/5xx/rede/timeout): o feed do YouTube devolve
// 503 esporádico por canal (ex.: Professor 23/12 01:40) e sem repetir o canal fica sem
// métrica nova até o próximo ciclo. Erro definitivo (4xx) não repete.
// Teto do texto baixado (feed RSS e pagina do canal tem poucos MB): sem teto,
// r.text() carrega a resposta inteira na memoria da funcao antes de qualquer
// recusa. Content-length acima do teto recusa sem baixar; em fluxo corta ao
// passar do teto mesmo sem content-length (ou mentindo). 413 nao repete.
const LIMITE_TEXTO = 8 * 1024 * 1024;
async function lerTextoLimitado(r) {
  const declarado = Number(r.headers && r.headers.get && r.headers.get('content-length'));
  if (Number.isFinite(declarado) && declarado > LIMITE_TEXTO) throw Object.assign(new Error('resposta do YouTube grande demais'), { status: 413 });
  if (!r.body || typeof r.body.getReader !== 'function') {
    const t = await r.text();
    if (Buffer.byteLength(t) > LIMITE_TEXTO) throw Object.assign(new Error('resposta do YouTube grande demais'), { status: 413 });
    return t;
  }
  const leitor = r.body.getReader(); const partes = []; let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.length;
    if (total > LIMITE_TEXTO) { try { await leitor.cancel(); } catch (_) {} throw Object.assign(new Error('resposta do YouTube grande demais'), { status: 413 }); }
    partes.push(Buffer.from(value));
  }
  return Buffer.concat(partes).toString('utf8');
}

// Destino do sync conferido: so https em youtube.com (ou subdominio), sem
// credencial na URL. Antes o fetch seguia qualquer redirect sozinho
// p/ fora do YouTube, inclusive rede interna, se a resposta viesse errada.
function destinoSync(url) {
  try {
    const u = new URL(String(url || ''));
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    if (u.hostname !== 'youtube.com' && !u.hostname.endsWith('.youtube.com')) return null;
    return u.href;
  } catch (_) { return null; }
}

async function baixar(url, tentativa) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    let alvo = destinoSync(url);
    if (!alvo) throw Object.assign(new Error('destino do sync fora do YouTube'), { status: 400 });
    let r = null;
    for (let salto = 0; salto <= 3; salto++) {
      r = await fetch(alvo, { headers: HEADERS, signal: ctl.signal, redirect: 'manual' });
      if (r.status < 300 || r.status >= 400) break;
      const loc = r.headers && r.headers.get && r.headers.get('location');
      if (r.body && r.body.cancel) { try { await r.body.cancel(); } catch (_) {} }
      const proximo = loc && destinoSync(new URL(loc, alvo).href);
      if (!proximo || salto === 3) throw Object.assign(new Error('redirect do YouTube p/ destino nao conferido'), { status: 400 });
      alvo = proximo;
    }
    if (!r.ok) throw Object.assign(new Error('YouTube respondeu ' + r.status), { status: r.status });
    return await lerTextoLimitado(r);
  } catch (e) {
    const passageiro = !e.status || e.status === 429 || e.status >= 500;
    if (!tentativa && passageiro) {
      await new Promise((ok) => setTimeout(ok, 700));
      return baixar(url, 1);
    }
    throw e;
  } finally { clearTimeout(timer); }
}

const desfazer = (s) => String(s).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

// Feed RSS: os 15 vídeos públicos mais recentes, com views.
function lerFeed(xml) {
  return xml.split('<entry>').slice(1).map((e) => ({
    youtube_id: (e.match(/<yt:videoId>([^<]+)</) || [])[1],
    titulo: desfazer((e.match(/<title>([^<]*)</) || [])[1] || ''),
    publicado: ((e.match(/<published>([^<]+)</) || [])[1] || '').slice(0, 10),
    views: Number((e.match(/<media:statistics views="(\d+)"/) || [])[1]),
    url: (e.match(/<link rel="alternate" href="([^"]+)"/) || [])[1] || null,
  })).filter((v) => v.youtube_id && Number.isFinite(v.views));
}

// "12 inscritos", "1,2 mil inscritos", "3,4 mi de inscritos" → número (aproximado como o YouTube mostra). Sem texto → null.
function lerInscritos(html) {
  const m = html.match(/"(?:content|simpleText|accessibilityLabel|label)":"([\d.,]+)\s*(mil|mi|M|K|k)?\s*(?:de\s+)?(?:inscritos?|subscribers?)\b/);
  if (!m) return null;
  let n = Number(m[1].replace(/\./g, '').replace(',', '.'));
  if (m[2] === 'mil' || /k/i.test(m[2] || '')) n *= 1000;
  if (m[2] === 'mi' || m[2] === 'M') n *= 1e6;
  return Number.isFinite(n) ? Math.round(n) : null;
}

const INTERVALO_MIN_MS = 15 * 60 * 1000;
function ultimaSincronizacao(canais) {
  let ult = null;
  (canais || []).forEach((c) => {
    const t = c && c.metricas && c.metricas.sincronizado_em;
    if (t && (!ult || t > ult)) ult = t;
  });
  return ult;
}
function deveSincronizar(canais, agoraMs, forcar) {
  if (forcar) return true;
  const ult = ultimaSincronizacao(canais);
  if (!ult) return true;
  const t = Date.parse(ult);
  return !Number.isFinite(t) || (agoraMs - t) >= INTERVALO_MIN_MS;
}

async function executarSync(quem, opcoes) {
  const forcar = !!(opcoes && opcoes.forcar);
  try {
    // Leitura leve: o sync roda a cada 5 min, mas só sincroniza a cada 15 — checar o
    // carimbo não pode custar a leitura geral inteira (raiz do 57014). Só o dataset
    // canais p/ decidir; episodios (o pesado) só quando vai sincronizar de verdade.
    // Sem a migration 057, lerParcial cai p/ a leitura geral, como antes.
    const dsCanais = (await lerParcial(['canais'])).datasets || {};
    const canais = ((dsCanais.canais && dsCanais.canais.payload && dsCanais.canais.payload.canais) || []).filter((c) => c.channel_id);
    if (!deveSincronizar(canais, Date.now(), forcar)) {
      const ult = ultimaSincronizacao(canais);
      return { status: 200, corpo: { ok: true, pulado: true, motivo: 'sincronizado há menos de 15 min', ultima_sincronizacao: ult,
        proxima_em: new Date(Date.parse(ult) + INTERVALO_MIN_MS).toISOString() } };
    }
    const ds = (await lerParcial(['episodios'])).datasets || {};
    const eps = (ds.episodios && ds.episodios.payload && ds.episodios.payload.episodios) || [];
    const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Bahia' });

    const resultados = await Promise.all(canais.map(async (c) => {
      try {
        const [xml, html] = await Promise.all([
          baixar('https://www.youtube.com/feeds/videos.xml?channel_id=' + encodeURIComponent(c.channel_id)),
          baixar('https://www.youtube.com/channel/' + encodeURIComponent(c.channel_id)).catch(() => ''),
        ]);
        const videos = lerFeed(xml);
        const conhecidos = eps.filter((e) => e.url_publica).map((e) => e.url_publica).concat(c.trailer && c.trailer.url ? [c.trailer.url] : []);
        const naoCadastrados = videos.filter((v) => !conhecidos.some((u) => u.includes(v.youtube_id)));
        const inscritos = html ? lerInscritos(html) : null;
        const metricas = {
          sincronizado_em: new Date().toISOString(),
          inscritos,
          views_total: videos.reduce((s, v) => s + v.views, 0),
          videos_publicos: videos.length,
          videos_nao_cadastrados: naoCadastrados.map((v) => ({ youtube_id: v.youtube_id, titulo: v.titulo, publicado: v.publicado, views: v.views, url: v.url })),
          nota_views: 'Soma das views dos vídeos públicos do feed do YouTube (até os 15 mais recentes; não inclui vídeos excluídos).',
        };
        const anterior = c.metricas && c.metricas.inscritos != null ? c.metricas.inscritos : null;
        if (inscritos != null) metricas.nota_inscritos = null;
        else if (anterior != null) delete metricas.inscritos; // não consegui ler agora: mantém o último número real
        else metricas.nota_inscritos = 'O YouTube não mostra o número de inscritos na página pública deste canal.';
        return { ok: true, canal: { id: c.id, metricas }, videos, nome: c.nome };
      } catch (e) {
        return { ok: false, id: c.id, nome: c.nome, erro: String(e.message || e) };
      }
    }));

    const ok = resultados.filter((r) => r.ok);
    const falhas = resultados.filter((r) => !r.ok).map((r) => ({ canal: r.nome, erro: r.erro }));
    if (!ok.length) return { status: 502, corpo: { erro: 'Não consegui ler o YouTube agora. Tente de novo em alguns minutos.', falhas } };

    const resumo = 'YouTube sincronizado (' + quem + '): ' + ok.map((r) => {
      const m = r.canal.metricas;
      return r.nome + ' ' + (m.inscritos == null ? '' : m.inscritos + ' inscritos, ') + m.videos_publicos + ' vídeos, ' + m.views_total + ' views';
    }).join(' · ');
    const r = await rpc('abacaxi_sync_youtube', { p_payload: {
      data: hoje, fonte: 'YouTube — página pública e feed, sincronização de ' + hoje.split('-').reverse().join('/'),
      ator: 'Sincronização YouTube', resumo,
      canais: ok.map((x) => x.canal),
      videos: ok.flatMap((x) => x.videos.map((v) => ({ youtube_id: v.youtube_id, views: v.views }))),
    } });
    // Vídeo da fila (Revisão/Aprovado/Agendado) que JÁ está público no YouTube: registra e tira da fila de aprovação.
    const publicos = {}; ok.forEach((x) => x.videos.forEach((v) => { publicos[v.youtube_id] = v; }));
    const ytId = (u) => (String(u || '').match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{6,20})/) || [])[1];
    const jaNoAr = [];
    for (const e of eps.filter((x) => x.etapa >= 8 && x.etapa <= 10)) {
      const v = publicos[ytId(e.video_revisao_url)];
      if (!v) continue;
      try { await rpc('abacaxi_video_ja_publico', { p_payload: { video_id: e.id, url: e.video_revisao_url, data_publicacao: v.publicado || null } }); jaNoAr.push(e.id); } catch (err) { /* segue */ }
    }
    return { status: 200, corpo: { ok: true, quando: new Date().toISOString(), resultado: r, resumo, falhas, ja_no_ar: jaNoAr,
      canais: ok.map((x) => ({ id: x.canal.id, nome: x.nome, ...x.canal.metricas, videos_nao_cadastrados: x.canal.metricas.videos_nao_cadastrados.length })) } };
  } catch (e) {
    return { status: e.status || 500, corpo: { erro: String(e.message).replace(/^supabase_\d+: /, '') } };
  }
}

async function processar(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') return send(res, 405, { erro: 'metodo_nao_permitido' });
  const quem = await autorizado(req);
  if (!quem) return send(res, 401, { erro: 'nao_autorizado' });
  const forcar = String((req.query && req.query.forcar) || '') === '1' && quem !== 'agendamento diário';
  const r = await executarSync(quem, { forcar });
  return send(res, r.status, r.corpo);
}

// envia os avisos do celular gerados por esta ação antes de responder (a Vercel pode congelar depois da resposta)
module.exports = async (req, res) => {
  const json = res.json.bind(res); let corpo, tem = false;
  res.json = (b) => { corpo = b; tem = true; return res; };
  try { await processar(req, res); } finally {
    if (tem && res.statusCode < 400) await despachar().catch(() => {});
    res.json = json; if (tem) json(corpo);
  }
};
module.exports.executarSync = executarSync;
module.exports.baixar = baixar;
module.exports.destinoSync = destinoSync;
module.exports.lerTextoLimitado = lerTextoLimitado;
module.exports.LIMITE_TEXTO = LIMITE_TEXTO;
module.exports.deveSincronizar = deveSincronizar;
module.exports.ultimaSincronizacao = ultimaSincronizacao;
module.exports.INTERVALO_MIN_MS = INTERVALO_MIN_MS;

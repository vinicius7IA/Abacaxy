// /api/eventos — camada de tempo real. Um arquivo só (limite de funções do plano Hobby da Vercel), três portas via rewrites:
//   POST /api/eventos                       (Bearer INGEST_TOKEN) evento do Caxy/agentes -> aplica no banco, idempotente
//   GET|POST /api/webhooks/youtube          (público) WebSub do YouTube: GET = handshake, POST = vídeo publicado/atualizado
//   GET|POST /api/webhooks/youtube/renovar  (Bearer INGEST_TOKEN ou CRON_SECRET) reassina TODOS os canais do banco no hub (Vercel Cron, a cada 3 dias)
// Regras de negócio vivem no banco (abacaxi_evento / abacaxi_websub): aplicam tudo-ou-nada, em transação.
const crypto = require('crypto');
const { env, bearer, safeEqual, rpc, lerParcial, send, origem, dentroDoLimite } = require('./_lib');
const { despachar } = require('./_push');
const { despacharCaxy } = require('./_caxy');
const pagamento = require('./_pagamento');

const HUB = 'https://pubsubhubbub.appspot.com/subscribe';
// Reserva só se o banco não responder: a fonte certa é o dataset canais (channel_id de cada canal).
const CANAIS_RESERVA = {
  dobra: 'UCVA5co41Xbw7DAgxWFmGu4w',
  'prima-rica': 'UCZYSueNIMLNVioe2_yhIZfA',
  'infantil-cristao': 'UCnIDU0bqH8DGUCeYtI97Juw',
  'professor-historia': 'UCbVb9RcPuAT7ch7JXtgEz7Q',
  'meditacao-do-dia': 'UChiG8S9J7QlgunuDBdZDNEA',
};
async function canaisDoBanco() {
  try {
    const tudo = await lerParcial(['canais']);
    const lista = (((tudo.datasets || {}).canais || {}).payload || {}).canais || [];
    const mapa = {};
    lista.forEach((c) => { if (c && c.id && c.channel_id) mapa[c.id] = c.channel_id; });
    if (Object.keys(mapa).length) return mapa;
  } catch (_) { /* cai para a reserva */ }
  return CANAIS_RESERVA;
}
const MAX_XML = 1024 * 1024;

function tokenAgente(req) {
  return !!env('INGEST_TOKEN') && safeEqual(bearer(req), env('INGEST_TOKEN'));
}

// ---------------------------------------------------------------- POST /api/eventos
async function eventos(req, res) {
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  if (!tokenAgente(req)) {
    if (!(await dentroDoLimite('eventofalha:' + origem(req), 20, 900))) return send(res, 429, { erro: 'muitas_tentativas' });
    return send(res, 401, { erro: 'nao_autorizado' });
  }
  let corpo = req.body;
  if (typeof corpo === 'string') { try { corpo = JSON.parse(corpo); } catch (_) { corpo = null; } }
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return send(res, 422, { ok: false, erro: 'corpo deve ser um objeto JSON (envelope: id, tipo, ocorreu_em, fonte, dados)' });
  try {
    const r = await rpc('abacaxi_evento', { p_evento: corpo });
    if (!r.ok) return send(res, r.status || 422, { ok: false, erro: r.erro });
    if (r.duplicado) return send(res, 200, { ok: true, duplicado: true });
    return send(res, 200, { ok: true, aplicado: r.aplicado });
  } catch (e) { return send(res, e.status || 500, { ok: false, erro: String(e.message).replace(/^supabase_\d+: /, '') }); }
}

// ---------------------------------------------------------------- WebSub (YouTube)
async function lerCorpo(req) {
  const partes = []; let total = 0;
  if (!req.readableEnded && req.readable !== false) {
    try {
      for await (const p of req) { total += p.length; if (total > MAX_XML) throw Object.assign(new Error('grande'), { status: 413 }); partes.push(Buffer.from(p)); }
    } catch (e) { if (e.status === 413) throw e; }
  }
  if (partes.length) return Buffer.concat(partes);
  const b = req.body; // o runtime já consumiu o corpo
  if (Buffer.isBuffer(b)) return b;
  return Buffer.from(typeof b === 'string' ? b : '');
}
const desfazer = (s) => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'").replace(/&amp;/g, '&');
const pegar = (txt, re) => { const m = txt.match(re); return m ? desfazer(m[1]).trim() : null; };
function lerAtom(xml) {
  if (!/<feed[\s>]/.test(xml)) return null; // não é Atom
  return xml.split(/<entry[\s>]/).slice(1).map((e) => ({
    video_id: pegar(e, /<yt:videoId>([^<]+)</),
    titulo: pegar(e, /<title[^>]*>([^<]*)</),
    link: pegar(e, /<link[^>]*rel="alternate"[^>]*href="([^"]+)"/) || pegar(e, /<link[^>]*href="([^"]+)"[^>]*rel="alternate"/),
    publicado: pegar(e, /<published>([^<]+)</),
    atualizado: pegar(e, /<updated>([^<]+)</),
  })).filter((x) => x.video_id);
}

async function youtube(req, res) {
  if (req.method === 'GET') {
    const q = req.query || {};
    const modo = String(q['hub.mode'] || ''), chal = q['hub.challenge'];
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    if (modo && typeof chal === 'string' && chal.length > 0 && chal.length <= 200 && /^[\x21-\x7e]+$/.test(chal)) return res.status(200).send(chal);
    if (modo === 'denied') return res.status(200).send('ok');
    return res.status(400).send('hub.mode e hub.challenge obrigatórios');
  }
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  let raw;
  try { raw = await lerCorpo(req); } catch (e) { return send(res, e.status || 400, { erro: 'corpo_invalido' }); }
  if (env('YOUTUBE_WEBSUB_SECRET')) { // assinatura do hub (HMAC-SHA1 do corpo) — só se configuramos hub.secret
    const h = String(req.headers['x-hub-signature'] || '');
    const esperado = 'sha1=' + crypto.createHmac('sha1', env('YOUTUBE_WEBSUB_SECRET')).update(raw).digest('hex');
    if (!h || !safeEqual(h.toLowerCase(), esperado)) return send(res, 403, { erro: 'assinatura_invalida' });
  }
  const entradas = lerAtom(raw.toString('utf8'));
  if (entradas === null) return send(res, 400, { erro: 'xml_invalido' });
  let resultado = [];
  try { resultado = (await rpc('abacaxi_websub', { p_payload: { entradas } })).entradas || []; }
  catch (e) { console.error('websub falhou: ' + e.message); } // o hub não deve reenviar em loop; o /api/sync diário também pega vídeos já públicos
  res.status(200).setHeader('Cache-Control', 'no-store').json({ ok: true, entradas: resultado });
}

// ---------------------------------------------------------------- renovação da assinatura (vence em 5 dias)
async function renovarCanais() {
  const callback = (env('APP_URL') || 'https://abacaxy.vercel.app').replace(/\/$/, '') + '/api/webhooks/youtube';
  const canais = await canaisDoBanco();
  const resultados = await Promise.all(Object.entries(canais).map(async ([id, channel]) => {
    const f = new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.topic': 'https://www.youtube.com/xml/feeds/videos.xml?channel_id=' + channel,
      'hub.callback': callback, 'hub.verify': 'async', 'hub.lease_seconds': '432000' });
    if (env('YOUTUBE_WEBSUB_SECRET')) f.set('hub.secret', env('YOUTUBE_WEBSUB_SECRET'));
    try {
      const r = await fetch(HUB, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: f, signal: AbortSignal.timeout(15000) });
      return { canal: id, status: r.status, ok: r.status === 202 || r.status === 204 };
    } catch (e) { return { canal: id, ok: false, erro: String(e.message) }; }
  }));
  const ok = resultados.every((r) => r.ok);
  return { status: ok ? 200 : 502, corpo: { ok, quando: new Date().toISOString(), callback, canais: resultados } };
}
async function renovar(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  const t = bearer(req);
  if (!(tokenAgente(req) || (env('CRON_SECRET') && t && safeEqual(t, env('CRON_SECRET'))))) return send(res, 401, { erro: 'nao_autorizado' });
  const r = await renovarCanais();
  return send(res, r.status, r.corpo);
}

module.exports = async (req, res) => {
  const via = String((req.query && req.query.via) || '');
  const json = res.json.bind(res); let corpo, tem = false;
  res.json = (b) => { corpo = b; tem = true; return res; };
  try {
    if (via === 'youtube') await youtube(req, res);
    else if (via === 'renovar') await renovar(req, res);
    else if (via === 'checkout-infinitepay') await pagamento.checkout(req, res);
    else if (via === 'webhook-infinitepay') await pagamento.webhook(req, res);
    else await eventos(req, res);
  } finally {
    // avisos do celular (venda, vídeo publicado...) saem antes de responder: a Vercel pode congelar depois
    if (tem && res.statusCode < 400 && via !== 'renovar' && via !== 'webhook-infinitepay') { await despachar().catch(() => {}); await despacharCaxy().catch(() => {}); }
    res.json = json; if (tem) json(corpo);
  }
};
module.exports.renovarCanais = renovarCanais;

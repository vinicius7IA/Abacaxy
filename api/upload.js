// POST /api/upload — envia logo/banner de canal ou thumb de vídeo para o Supabase Storage e grava a URL no registro.
// Auth: token de sessão do painel (humano) ou INGEST_TOKEN (agente). Body JSON:
// { canal_id, campo: 'logo_url'|'banner_url', image_base64 | image_url }  ou  { video_id, campo: 'thumb_url', ... }
const { env, sessaoDono, bearer, safeEqual, send, salvarImagem, dentroDoLimite, origem } = require('./_lib');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  const t = bearer(req);
  const sessao = await sessaoDono(req);
  const agente = !sessao && env('INGEST_TOKEN') && safeEqual(t, env('INGEST_TOKEN'));
  if (!sessao && !agente) return send(res, 401, { erro: 'nao_autorizado' });
  if (!(await dentroDoLimite('upload:' + origem(req), 30, 60))) return send(res, 429, { erro: 'muitos_envios' });
  try { send(res, 200, await salvarImagem(req.body || {}, sessao ? (sessao.nome || 'painel') : ((req.body && req.body.ator) || 'agente'))); }
  catch (e) { send(res, e.status || 500, { erro: String(e.message).replace(/^supabase_\d+: /, '') }); }
};

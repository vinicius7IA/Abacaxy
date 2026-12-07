// GET /api/health — público, sem dados: diz se a configuração existe e se o banco responde.
const { env, send } = require('./_lib');
module.exports = async (req, res) => {
  const versao = (env('VERCEL_GIT_COMMIT_SHA') || 'local').slice(0, 12);
  if (/[?&]v=1/.test(req.url || '')) { res.setHeader('Cache-Control', 'no-store'); return send(res, 200, { versao }); }
  const cfg = { supabase: !!env('SUPABASE_URL') && !!env('SUPABASE_ANON_KEY') && !!env('ABACAXI_API_KEY'), auth: !!env('ABACAXI_PASSWORD') && !!env('SESSION_SECRET'), ingest: !!env('INGEST_TOKEN') };
  let banco = 'nao_configurado';
  if (cfg.supabase) {
    try { const { rpc } = require('./_lib'); await rpc('abacaxi_read', {}); banco = 'ok'; } catch (e) { banco = 'erro'; }
  }
  send(res, 200, { ok: banco === 'ok', config: cfg, banco, versao, hora: new Date().toISOString() });
};

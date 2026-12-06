// GET /api/health — público, sem dados: diz se a configuração existe e se o banco responde.
const { env, send } = require('./_lib');
module.exports = async (req, res) => {
  const cfg = { supabase: !!env('SUPABASE_URL') && !!env('SUPABASE_ANON_KEY') && !!env('ABACAXI_API_KEY'), auth: !!env('ABACAXI_PASSWORD') && !!env('SESSION_SECRET'), ingest: !!env('INGEST_TOKEN') };
  let banco = 'nao_configurado';
  if (cfg.supabase) {
    try { const { rpc } = require('./_lib'); await rpc('abacaxi_read', {}); banco = 'ok'; } catch (e) { banco = 'erro'; }
  }
  send(res, 200, { ok: banco === 'ok', config: cfg, banco, hora: new Date().toISOString() });
};

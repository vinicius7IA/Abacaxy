// GET /api/health — público, sem dados: diz se a configuração existe e se o banco responde.
const { env, send } = require('./_lib');
const { despachar } = require('./_push');
const { despacharCaxy } = require('./_caxy');
let ultimo = 0;
module.exports = async (req, res) => {
  const versao = (env('VERCEL_GIT_COMMIT_SHA') || 'local').slice(0, 12);
  if (/[?&]v=1/.test(req.url || '')) {
    if (Date.now() - ultimo > 20000) { ultimo = Date.now(); await despachar().catch(() => {}); await despacharCaxy().catch(() => {}); }
    res.setHeader('Cache-Control', 'no-store'); return send(res, 200, { versao });
  }
  const cfg = { supabase: !!env('SUPABASE_URL') && !!env('SUPABASE_ANON_KEY') && !!env('ABACAXI_API_KEY'), auth: !!env('SESSION_SECRET'), ingest: !!env('INGEST_TOKEN') };
  let banco = 'nao_configurado';
  if (cfg.supabase) {
    try { const { rpc } = require('./_lib'); await rpc('abacaxi_versao', {}); banco = 'ok'; /* consulta leve: só confere que o banco responde */ } catch (e) { banco = /supabase_402|exceed_egress_quota/.test(String((e && e.message) || e)) ? 'restrito' : 'erro'; }
  }
  // 503 quando o banco não responde: monitor de uptime alerta pelo status, não pelo corpo.
  send(res, banco === 'ok' ? 200 : 503, { ok: banco === 'ok', config: cfg, banco, versao, hora: new Date().toISOString() });
};

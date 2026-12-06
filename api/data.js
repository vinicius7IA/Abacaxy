// GET /api/data (Bearer token de sessão) -> datasets do Supabase no mesmo formato de data/*.json,
// + atividades recentes e histórico do chat. Dados sincronizados, não tempo real: cada dataset traz updated_at.
const { verify, bearer, rpc, send } = require('./_lib');
module.exports = async (req, res) => {
  if (!verify(bearer(req))) return send(res, 401, { erro: 'nao_autenticado' });
  try { send(res, 200, await rpc('abacaxi_read', {})); }
  catch (e) { send(res, e.status || 500, { erro: e.message }); }
};

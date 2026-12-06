// GET /api/data (Bearer token de sessão) -> datasets do Supabase no mesmo formato de data/*.json,
// + atividades recentes e histórico do chat. GET /api/data?versao=1 -> só a versão (para o painel atualizar sozinho).
const { verify, bearer, rpc, send } = require('./_lib');
module.exports = async (req, res) => {
  if (!verify(bearer(req))) return send(res, 401, { erro: 'nao_autenticado' });
  try { send(res, 200, await rpc(req.query && req.query.versao ? 'abacaxi_versao' : 'abacaxi_read', {})); }
  catch (e) { send(res, e.status || 500, { erro: e.message }); }
};

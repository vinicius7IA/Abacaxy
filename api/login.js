// POST /api/login {senha} -> {token, expira}. A senha vive na env ABACAXI_PASSWORD (não no código).
const { env, sign, safeEqual, send } = require('./_lib');
module.exports = (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  if (!env('ABACAXI_PASSWORD') || !env('SESSION_SECRET')) return send(res, 503, { erro: 'auth_nao_configurada' });
  const senha = (req.body && req.body.senha) || '';
  if (!safeEqual(senha, env('ABACAXI_PASSWORD'))) return send(res, 401, { erro: 'senha_invalida' });
  const exp = Date.now() + 7 * 24 * 3600 * 1000;
  send(res, 200, { token: sign({ exp, nome: env('ABACAXI_USER_NAME') || 'Revisor humano' }), expira: new Date(exp).toISOString() });
};

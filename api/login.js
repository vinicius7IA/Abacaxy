// POST /api/login {senha} -> {token, expira}. A senha vive na env ABACAXI_PASSWORD (não no código).
// Segurança: depois de 8 senhas erradas da mesma origem em 15 min, a origem fica bloqueada por 15 min
// (contagem no banco, com o IP guardado só como HMAC). Cada tentativa fica no registro de segurança.
const { env, sign, safeEqual, send, rpc, origem } = require('./_lib');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  if (!env('ABACAXI_PASSWORD') || !env('SESSION_SECRET')) return send(res, 503, { erro: 'auth_nao_configurada' });
  const o = origem(req);
  const limite = (fase) => rpc('abacaxi_login_limite', { p_origem: o, p_fase: fase }).catch(() => null);
  const antes = await limite('checar');
  if (antes && antes.bloqueado) {
    res.setHeader('Retry-After', String(antes.espera_s || 900));
    return send(res, 429, { erro: 'muitas_tentativas', espera_s: antes.espera_s || 900 });
  }
  const senha = (req.body && typeof req.body.senha === 'string') ? req.body.senha : '';
  if (!senha || senha.length > 256 || !safeEqual(senha, env('ABACAXI_PASSWORD'))) {
    const depois = await limite('falhou');
    await espera(600); // atrasa quem tenta adivinhar
    return send(res, 401, { erro: 'senha_invalida', restam: depois && !depois.bloqueado ? depois.restam : 0 });
  }
  await limite('ok');
  const exp = Date.now() + 7 * 24 * 3600 * 1000;
  send(res, 200, { token: sign({ exp, nome: env('ABACAXI_USER_NAME') || 'Revisor humano' }), expira: new Date(exp).toISOString() });
};

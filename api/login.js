// POST /api/login {email, senha} -> {token, expira, tipo:'dono'|'cliente', destino}
// - Painel da Abacaxy: e-mail + senha de painel_usuarios (hash scrypt no banco).
// - Cliente: e-mail + senha de cliente_usuarios -> sessão de cliente (só vale na área do cliente).
// - Transição: enquanto o dono ainda não criou o acesso por e-mail, a senha única da Vercel (ABACAXI_PASSWORD)
//   continua entrando ({senha} sem e-mail). Depois que existe um acesso por e-mail, ela deixa de valer.
// Segurança: 8 erros da mesma origem em 15 min bloqueiam a origem por 15 min (contagem no banco, IP só como HMAC).
const { env, sign, safeEqual, send, rpc, origem, conferirSenha, hashSenha, legadoPermitido, emailValido } = require('./_lib');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const DIAS = 7;

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  if (!env('SESSION_SECRET')) return send(res, 503, { erro: 'auth_nao_configurada' });
  const o = origem(req);
  const limite = (fase) => rpc('abacaxi_login_limite', { p_origem: o, p_fase: fase }).catch(() => null);
  const antes = await limite('checar');
  if (antes && antes.bloqueado) {
    res.setHeader('Retry-After', String(antes.espera_s || 900));
    return send(res, 429, { erro: 'muitas_tentativas', espera_s: antes.espera_s || 900 });
  }
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  const senha = typeof b.senha === 'string' ? b.senha : '';
  const falhou = async (erro) => {
    const depois = await limite('falhou');
    await espera(600); // atrasa quem tenta adivinhar
    return send(res, 401, { erro: erro || 'login_invalido', restam: depois && !depois.bloqueado ? depois.restam : 0 });
  };
  if (!senha || senha.length > 256) return falhou();
  const exp = Date.now() + DIAS * 24 * 3600 * 1000;
  const ok = async (payload, destino) => {
    await limite('ok');
    send(res, 200, { token: sign({ exp, ...payload }), expira: new Date(exp).toISOString(), tipo: payload.tipo || 'dono', destino });
  };

  try {
    if (email) {
      if (!emailValido(email)) return falhou();
      const dono = await rpc('abacaxi_painel_usuario', { p_payload: { op: 'buscar', email } });
      if (dono && conferirSenha(senha, dono.senha_hash)) return ok({ uid: dono.id, nome: dono.nome || 'Presidente', papel: dono.papel }, '/');
      const cli = dono ? null : await rpc('abacaxi_cli_conta_buscar', { p_email: email });
      if (cli && conferirSenha(senha, cli.senha_hash)) return ok({ tipo: 'cliente', uid: cli.usuario_id, emp: cli.empresa_id, nome: cli.nome || '', ...(cli.trocar_senha ? { trocar: 1 } : {}) }, '/comecar.html');
      // 1º acesso do comprador: e-mail liberado pelo dono + senha inicial (só na Vercel). Cria a conta e obriga trocar a senha.
      if (!dono && !cli && env('CLIENTE_SENHA_INICIAL') && safeEqual(senha, env('CLIENTE_SENHA_INICIAL'))) {
        const novo = await rpc('abacaxi_cli_primeiro_acesso', { p_payload: { email, senha_hash: hashSenha(senha) } });
        if (novo && novo.usuario_id) return ok({ tipo: 'cliente', uid: novo.usuario_id, emp: novo.empresa_id, nome: novo.nome || '', trocar: 1 }, '/comecar.html');
        return falhou('email_nao_liberado');
      }
      if (!dono && !cli) conferirSenha(senha, ''); // mesmo tempo de resposta com ou sem conta
      return falhou();
    }
    // senha única antiga: só enquanto não existe acesso por e-mail
    if (!(await legadoPermitido())) return falhou('use_email');
    if (!env('ABACAXI_PASSWORD') || !safeEqual(senha, env('ABACAXI_PASSWORD'))) return falhou();
    return ok({ nome: env('ABACAXI_USER_NAME') || 'Revisor humano' }, '/');
  } catch (e) {
    return send(res, 503, { erro: 'indisponivel' });
  }
};

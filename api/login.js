// POST /api/login {email, senha} -> {token, expira, tipo:'dono'|'cliente', destino}
// - Painel da Abacaxy: e-mail + senha de painel_usuarios (hash scrypt no banco).
// - Cliente: e-mail + senha de cliente_usuarios -> sessão de cliente (só vale na área do cliente).
// - Transição: enquanto o dono ainda não criou o acesso por e-mail, a senha única da Vercel (ABACAXI_PASSWORD)
//   continua entrando ({senha} sem e-mail). Depois que existe um acesso por e-mail, ela deixa de valer.
// Segurança: 8 erros da mesma origem em 15 min bloqueiam a origem por 15 min (contagem no banco, IP só como HMAC).
const crypto = require('crypto');
const { env, sign, verify, bearer, safeEqual, send, rpc, origem, conferirSenha, hashSenha, legadoPermitido, emailValido, senhaFraca, cifrar, decifrar, hmacConfere, marcaConfere, dentroDoLimite, emailConfigurado, enviarEmail, marcaSenha } = require('./_lib');
const { compartilhadaPermitida } = require('./_primeiro-acesso');
const { gerarSegredo, verificarTotp, urlOtpauth } = require('./_totp');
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
  const exp = Date.now() + DIAS * 24 * 3600 * 1000;
  const ok = async (payload, destino) => {
    await limite('ok');
    send(res, 200, { token: sign({ exp, ...payload }), expira: new Date(exp).toISOString(), tipo: payload.tipo || 'dono', destino });
  };
  if (typeof b.acao === 'string' && b.acao.startsWith('fid_')) {
    try { return await faceId(req, res, b, ok, falhou); } catch (e) { return b.acao === 'fid_entrar' ? falhou('faceid_invalido') : send(res, 400, { erro: 'faceid_falhou' }); }
  }
  if (typeof b.acao === 'string' && b.acao.startsWith('totp_')) {
    try { return await totp(req, res, b); } catch (e) { return send(res, 503, { erro: 'totp_indisponivel' }); }
  }
  if (b.acao === 'codigo_pedir' || b.acao === 'codigo_confirmar') {
    try { return await codigos(req, res, b, o, ok, falhou); } catch (e) { return send(res, 503, { erro: 'indisponivel' }); }
  }
  if (!senha || senha.length > 256) return falhou();

  try {
    if (email) {
      if (!emailValido(email)) return falhou();
      // Limite também por conta: quem tenta de vários endereços (rede de robôs) não passa de 10 tentativas por e-mail a cada 15 min.
      if (!(await dentroDoLimite('logine:' + hmac('login:' + email).slice(0, 24), 10, 900))) {
        res.setHeader('Retry-After', '900');
        return send(res, 429, { erro: 'muitas_tentativas', espera_s: 900 });
      }
      const dono = await rpc('abacaxi_painel_usuario', { p_payload: { op: 'buscar', email } });
      if (dono && conferirSenha(senha, dono.senha_hash)) { const t = await exigirTotp(email, b); if (t === 'necessario') return send(res, 401, { erro: 'totp_necessario', totp: true }); if (t === 'invalido') return falhou('totp_invalido'); return ok({ uid: dono.id, nome: dono.nome || 'Presidente', papel: dono.papel, email, sh: marcaSenha(dono.senha_hash) }, '/'); }
      const cli = dono ? null : await rpc('abacaxi_cli_conta_buscar', { p_email: email });
      if (cli && conferirSenha(senha, cli.senha_hash)) { const t = await exigirTotp(email, b); if (t === 'necessario') return send(res, 401, { erro: 'totp_necessario', totp: true }); if (t === 'invalido') return falhou('totp_invalido'); return ok({ tipo: 'cliente', uid: cli.usuario_id, emp: cli.empresa_id, nome: cli.nome || '', email, sh: marcaSenha(cli.senha_hash), ...(cli.trocar_senha ? { trocar: 1 } : {}) }, '/comecar'); }
      // 1º acesso do comprador sem conta: senha temporária INDIVIDUAL (migration 049) ou,
      // só em emergência ligada pelo dono, a senha inicial compartilhada. Cria a conta e obriga trocar.
      // Existindo temporária individual válida p/ o e-mail, a compartilhada NÃO vale p/ ele.
      if (!dono && !cli) {
        const temp = await rpc('abacaxi_cli_senha_temp_buscar', { p_email: email }).catch(() => null);
        const individual = !!(temp && temp.senha_hash);
        if ((individual && conferirSenha(senha, temp.senha_hash)) ||
            (!individual && compartilhadaPermitida() && safeEqual(senha, env('CLIENTE_SENHA_INICIAL')))) {
          const hashInicial = hashSenha(senha);
          const novo = await rpc('abacaxi_cli_primeiro_acesso', { p_payload: { email, senha_hash: hashInicial } });
          if (novo && novo.usuario_id) return ok({ tipo: 'cliente', uid: novo.usuario_id, emp: novo.empresa_id, nome: novo.nome || '', email, sh: marcaSenha(hashInicial), trocar: 1 }, '/comecar');
          return falhou('email_nao_liberado');
        }
        if (individual) return falhou();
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

// ------------------------------------------------------------------ Face ID / Touch ID (WebAuthn, sem dependências)
// O aparelho guarda a chave privada; o banco guarda só a chave pública. O desafio é assinado (dura 2 min).
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const de64 = (s) => Buffer.from(String(s || ''), 'base64url');
const sha = (buf) => crypto.createHash('sha256').update(buf).digest();
function rpDe(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().split(':')[0].toLowerCase();
  return host;
}
function origemOk(origin, rp) {
  try { const u = new URL(origin); return u.hostname === rp && (u.protocol === 'https:' || rp === 'localhost' || rp === '127.0.0.1'); } catch (_) { return false; }
}
function conferirCliente(b, rp, tipo) {
  const d = verify(b.desafio_token, 'wa');
  if (!d || d.rp !== rp) throw new Error('desafio');
  const cd = JSON.parse(de64(b.client_data).toString('utf8'));
  if (cd.type !== tipo || cd.challenge !== d.c || !origemOk(cd.origin, rp)) throw new Error('client_data');
  const ad = de64(b.auth_data);
  if (ad.length < 37 || !ad.subarray(0, 32).equals(sha(Buffer.from(rp)))) throw new Error('rp');
  const flags = ad[32];
  if (!(flags & 0x01) || !(flags & 0x04)) throw new Error('sem_verificacao'); // presença + biometria/código do aparelho
  return { d, ad, contador: ad.readUInt32BE(33) };
}
async function contaPorEmail(conta, email) {
  if (conta === 'dono') {
    const d = await rpc('abacaxi_painel_usuario', { p_payload: { op: 'buscar', email } });
    return d && d.id ? { payload: { uid: d.id, nome: d.nome || 'Presidente', papel: d.papel, email, sh: marcaSenha(d.senha_hash) }, destino: '/' } : null;
  }
  const c = await rpc('abacaxi_cli_conta_buscar', { p_email: email });
  return c && c.usuario_id ? { payload: { tipo: 'cliente', uid: c.usuario_id, emp: c.empresa_id, nome: c.nome || '', email, sh: marcaSenha(c.senha_hash), ...(c.trocar_senha ? { trocar: 1 } : {}) }, destino: '/comecar' } : null;
}
// sessão atual (dono ou cliente) que pede para ativar/gerenciar o Face ID; o e-mail tem de ser o da própria conta
async function sessaoComEmail(req, email) {
  const t = bearer(req);
  const dono = verify(t, 'dono'), cli = dono ? null : verify(t, 'cliente');
  const s = dono || cli;
  if (!s || !s.uid || !emailValido(email)) return null;
  const conta = dono ? 'dono' : 'cliente';
  const c = await contaPorEmail(conta, email);
  return c && c.payload.uid === s.uid ? { conta, uid: s.uid, nome: s.nome || '' } : null;
}
async function faceId(req, res, b, ok, falhou) {
  const rp = rpDe(req);
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  const desafio = (extra) => {
    const c = b64u(crypto.randomBytes(32));
    return { desafio: c, desafio_token: sign({ tipo: 'wa', c, rp, exp: Date.now() + 2 * 60 * 1000, ...(extra || {}) }), rp };
  };
  if (b.acao === 'fid_desafio') return send(res, 200, desafio());
  if (b.acao === 'fid_entrar') {
    const { ad, contador } = conferirCliente(b, rp, 'webauthn.get');
    const pk = await rpc('abacaxi_passkey', { p_payload: { op: 'buscar', id: String(b.id || '').slice(0, 512) } });
    if (!pk) return falhou('faceid_desconhecido');
    const dados = Buffer.concat([ad, sha(de64(b.client_data))]);
    const chave = crypto.createPublicKey({ key: de64(pk.chave_publica), format: 'der', type: 'spki' });
    const okAss = crypto.verify(pk.alg === -8 ? null : 'sha256', dados, chave, de64(b.assinatura));
    if (!okAss) return falhou('faceid_invalido');
    if (pk.contador > 0 && contador > 0 && contador <= pk.contador) return falhou('faceid_invalido');
    const conta = await contaPorEmail(pk.conta, pk.email);
    if (!conta) return falhou('faceid_desconhecido');
    await rpc('abacaxi_passkey', { p_payload: { op: 'usar', id: pk.id, contador } });
    return ok(conta.payload, conta.destino);
  }
  const s = await sessaoComEmail(req, email);
  if (!s) return send(res, 401, { erro: 'sessao' });
  if (b.acao === 'fid_opcoes') return send(res, 200, { ...desafio({ uid: s.uid }), usuario: { id: b64u(Buffer.from(String(s.uid))), nome: email, exibir: s.nome || email } });
  if (b.acao === 'fid_ativar') {
    const { d, contador } = conferirCliente(b, rp, 'webauthn.create');
    if (d.uid !== s.uid) return send(res, 401, { erro: 'sessao' });
    const alg = Number(b.alg);
    if (![-7, -257, -8].includes(alg)) return send(res, 400, { erro: 'alg' });
    crypto.createPublicKey({ key: de64(b.chave_publica), format: 'der', type: 'spki' }); // valida a chave
    const id = String(b.id || '');
    if (!/^[A-Za-z0-9_-]{16,512}$/.test(id)) return send(res, 400, { erro: 'id' });
    await rpc('abacaxi_passkey', { p_payload: { op: 'salvar', id, conta: s.conta, email, chave_publica: String(b.chave_publica), alg, contador, aparelho: String(b.aparelho || '').slice(0, 80) } });
    return send(res, 200, { ok: true });
  }
  if (b.acao === 'fid_listar') return send(res, 200, { aparelhos: await rpc('abacaxi_passkey', { p_payload: { op: 'listar', email } }) });
  if (b.acao === 'fid_remover') { await rpc('abacaxi_passkey', { p_payload: { op: 'remover', email, id: String(b.id || '') } }); return send(res, 200, { ok: true }); }
  return send(res, 400, { erro: 'acao' });
}

// ------------------------------------------------------------------ Código por e-mail: criar conta e esqueci a senha
// Resposta sempre igual, exista ou não a conta (ninguém descobre quais e-mails têm cadastro).
// O "token" volta cifrado (AES-GCM) para o navegador: só o servidor lê. O código vale 15 min, 5 tentativas,
// e só uma vez: a senha nova muda o hash guardado e o token antigo deixa de valer.
const hmac = (t) => crypto.createHmac('sha256', env('SESSION_SECRET')).update(String(t)).digest('base64url');
const marcaHash = marcaSenha; // mesma marca do token: trocar a senha revoga as sessões antigas
function emailDoCodigo(codigo, f) {
  const acao = f === 'cadastro' ? 'criar a sua conta' : 'criar uma senha nova';
  const texto = `Seu código do Abacaxy: ${codigo}\n\nUse este código para ${acao}. Ele vale por 15 minutos.\nSe não foi você, ignore este e-mail: nada muda na sua conta.`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;background:#050605;padding:32px 16px;color:#f4f6f1">
<div style="max-width:440px;margin:0 auto;background:#0e100d;border:1px solid #2a2f26;border-radius:18px;padding:28px">
<p style="margin:0 0 6px;font-size:13px;color:#a3e635;font-weight:700;letter-spacing:.06em;text-transform:uppercase">Abacaxy</p>
<h1 style="margin:0 0 14px;font-size:20px">Seu código</h1>
<p style="margin:0 0 18px;font-size:14px;color:#c9ccc5">Use este código para ${acao}. Ele vale por 15 minutos.</p>
<p style="margin:0 0 18px;font-size:34px;font-weight:800;letter-spacing:.3em;color:#fff">${codigo}</p>
<p style="margin:0;font-size:12px;color:#8d918a">Se não foi você, ignore este e-mail: nada muda na sua conta.</p></div></div>`;
  return { assunto: `Seu código do Abacaxy: ${codigo}`, texto, html };
}
async function codigos(req, res, b, o, ok, falhou) {
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  if (b.acao === 'codigo_pedir') {
    if (!emailConfigurado()) return send(res, 200, { ok: false, erro: 'email_nao_configurado' });
    if (!emailValido(email)) return send(res, 400, { erro: 'email_invalido' });
    if (!(await dentroDoLimite('cod:o:' + o, 6, 900)) || !(await dentroDoLimite('cod:e:' + hmac(email).slice(0, 24), 3, 900))) return send(res, 429, { erro: 'muitas_tentativas', espera_s: 900 });
    const st = (await rpc('abacaxi_cli_cadastro_status', { p_email: email })) || {};
    let f = 'nada', conta = '', sh = '';
    if (st.dono) { const d = await rpc('abacaxi_painel_usuario', { p_payload: { op: 'buscar', email } }); if (d) { f = 'senha'; conta = 'dono'; sh = marcaHash(d.senha_hash); } }
    else if (st.conta) { const c = await rpc('abacaxi_cli_conta_buscar', { p_email: email }); if (c) { f = 'senha'; conta = 'cliente'; sh = marcaHash(c.senha_hash); } }
    else if (st.comprador) { f = 'cadastro'; conta = 'cliente'; }
    const codigo = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const token = cifrar(JSON.stringify({ e: email, f, c: conta, sh, h: hmac('cod:' + email + ':' + codigo), exp: Date.now() + 15 * 60 * 1000, n: crypto.randomBytes(6).toString('base64url') }));
    if (f !== 'nada') { const m = emailDoCodigo(codigo, f); await enviarEmail({ para: email, assunto: m.assunto, html: m.html, texto: m.texto }); }
    return send(res, 200, { ok: true, token });
  }
  // confirmar: código + senha nova
  let t = null; try { t = JSON.parse(decifrar(b.token) || 'null'); } catch (_) { t = null; }
  if (!t || typeof t.exp !== 'number' || t.exp < Date.now()) return send(res, 400, { erro: 'codigo_expirado' });
  const fraca = senhaFraca(b.senha);
  if (fraca) return send(res, 400, { erro: 'senha_fraca', msg: fraca });
  if (!(await dentroDoLimite('codc:' + hmac(b.token).slice(0, 24), 5, 900))) return send(res, 429, { erro: 'muitas_tentativas', espera_s: 900 });
  const codigo = String(b.codigo || '').replace(/\D/g, '');
  if (codigo.length !== 6 || !hmacConfere('cod:' + t.e + ':' + codigo, t.h) || t.f === 'nada') return falhou('codigo_invalido');
  const hash = hashSenha(b.senha);
  if (t.f === 'senha' && t.c === 'dono') {
    const d = await rpc('abacaxi_painel_usuario', { p_payload: { op: 'buscar', email: t.e } });
    if (!d || !marcaConfere(d.senha_hash, t.sh)) return send(res, 400, { erro: 'codigo_expirado' });
    await rpc('abacaxi_painel_usuario', { p_payload: { op: 'trocar_senha', id: d.id, senha_hash: hash } });
    return ok({ uid: d.id, nome: d.nome || 'Presidente', papel: d.papel, email: t.e, sh: marcaSenha(hash) }, '/');
  }
  if (t.f === 'senha') {
    const c = await rpc('abacaxi_cli_conta_buscar', { p_email: t.e });
    if (!c || !marcaConfere(c.senha_hash, t.sh)) return send(res, 400, { erro: 'codigo_expirado' });
    await rpc('abacaxi_cli_trocar_senha', { p_usuario: c.usuario_id, p_hash: hash });
    return ok({ tipo: 'cliente', uid: c.usuario_id, emp: c.empresa_id, nome: c.nome || '', email: t.e, sh: marcaSenha(hash) }, '/comecar');
  }
  if (t.f === 'cadastro') {
    const novo = await rpc('abacaxi_cli_primeiro_acesso', { p_payload: { email: t.e, senha_hash: hash } });
    if (!novo || !novo.usuario_id) return send(res, 400, { erro: 'codigo_expirado' }); // já criada: use "Esqueci a senha"
    await rpc('abacaxi_cli_trocar_senha', { p_usuario: novo.usuario_id, p_hash: hash }); // a senha já é dela: não pede troca
    return ok({ tipo: 'cliente', uid: novo.usuario_id, emp: novo.empresa_id, nome: novo.nome || '', email: t.e, sh: marcaSenha(hash), novo: 1 }, '/comecar');
  }
  return falhou('codigo_invalido');
}

// ------------------------------------------------------------------ 2FA TOTP (opt-in, migration 055)
// Sem a migration/sem 2FA ativo, o login segue como antes. Com 2FA ativo, senha certa
// sem código responde totp_necessario (não conta como erro); código errado conta no limite.
async function exigirTotp(email, b) {
  const reg = await rpc('abacaxi_totp', { p_payload: { op: 'buscar', email } }).catch(() => null);
  if (!reg || !reg.ativo) return 'ok';
  const codigo = String((b && b.totp) || '').replace(/\D/g, '');
  if (!codigo) return 'necessario';
  const segredo = decifrar(reg.segredo_cifrado);
  const contador = segredo ? verificarTotp(segredo, codigo) : null;
  if (contador == null || contador <= Number(reg.ultimo_contador)) return 'invalido';
  const uso = await rpc('abacaxi_totp', { p_payload: { op: 'usar', email, contador } }).catch(() => null);
  return uso && uso.ok ? 'ok' : 'invalido'; // anti-replay atômico no banco
}
async function totp(req, res, b) {
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  const s = await sessaoComEmail(req, email);
  if (!s) return send(res, 401, { erro: 'sessao' });
  if (b.acao === 'totp_estado') {
    const reg = await rpc('abacaxi_totp', { p_payload: { op: 'buscar', email } }).catch(() => null);
    return send(res, 200, { ativo: !!(reg && reg.ativo), disponivel: reg !== undefined });
  }
  if (b.acao === 'totp_iniciar') {
    const segredo = gerarSegredo();
    await rpc('abacaxi_totp', { p_payload: { op: 'salvar', email, conta: s.conta, segredo_cifrado: cifrar(segredo) } });
    return send(res, 200, { segredo, url: urlOtpauth(segredo, email) }); // mostrado uma vez; nasce inativo
  }
  const reg = await rpc('abacaxi_totp', { p_payload: { op: 'buscar', email } }).catch(() => null);
  if (!reg) return send(res, 400, { erro: 'totp_nao_iniciado' });
  const segredo = decifrar(reg.segredo_cifrado);
  const contador = segredo ? verificarTotp(segredo, b.codigo) : null;
  if (contador == null) return send(res, 401, { erro: 'totp_invalido' });
  if (b.acao === 'totp_ativar') {
    await rpc('abacaxi_totp', { p_payload: { op: 'ativar', email, contador } });
    return send(res, 200, { ok: true, ativo: true });
  }
  if (b.acao === 'totp_remover') {
    if (reg.ativo && contador <= Number(reg.ultimo_contador)) return send(res, 401, { erro: 'totp_invalido' });
    await rpc('abacaxi_totp', { p_payload: { op: 'remover', email } });
    return send(res, 200, { ok: true, ativo: false });
  }
  return send(res, 400, { erro: 'acao' });
}
module.exports._totp = { exigirTotp };

// Lacuna 4: primeiro acesso sem senha compartilhada.
// Temporária individual vale; existindo ela, a do grupo não vale p/ aquele e-mail;
// sem temporária, a compartilhada só vale com a flag de emergência ligada.
process.env.SESSION_SECRET = 'segredo-de-teste';
process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_ANON_KEY = 'anon-de-teste';
process.env.ABACAXI_API_KEY = 'chave-de-teste';
process.env.CLIENTE_SENHA_INICIAL = 'senha-do-grupo-123';
delete process.env.CLIENTE_SENHA_INICIAL_COMPARTILHADA;

const assert = require('assert');
const { sign, hashSenha, conferirSenha, marcaSenha } = require('../api/_lib');
const hashDono = hashSenha('SenhaDoDono123');
const { gerarSenhaTemporaria, compartilhadaPermitida } = require('../api/_primeiro-acesso');
const login = require('../api/login');
const acao = require('../api/acao');

const hashTemp = hashSenha('Abx-temp-individual-1');
let semMigration = false;
const chamadas = [];
global.fetch = async (url, opts) => {
  const fn = String(url).split('/rpc/')[1];
  const args = JSON.parse(opts.body);
  chamadas.push({ fn, args });
  const responder = (v, status) => ({ ok: !status || status < 300, status: status || 200, text: async () => JSON.stringify(v) });
  switch (fn) {
    case 'abacaxi_limite': return responder(true);
    case 'abacaxi_login_limite': return responder({ bloqueado: false, restam: 8 });
    case 'abacaxi_painel_usuario':
      // dono p/ o admin_* (sessaoDono confere a marca da senha)
      return responder(args.p_payload && args.p_payload.op === 'buscar' && args.p_payload.email === 'dono@exemplo.com'
        ? { id: 'dono1', nome: 'Presidente', papel: 'dono', senha_hash: hashDono } : null);
    case 'abacaxi_cli_conta_buscar': return responder(null);
    case 'abacaxi_cli_senha_temp_buscar':
      if (semMigration) return responder({ code: 'PGRST202', message: 'Could not find the function public.abacaxi_cli_senha_temp_buscar' }, 404);
      return responder(args.p_email === 'comprador@exemplo.com' ? { senha_hash: hashTemp } : null);
    case 'abacaxi_cli_primeiro_acesso':
      return responder(['comprador@exemplo.com', 'legado@exemplo.com'].includes(args.p_payload.email)
        ? { usuario_id: 'user-novo', empresa_id: 'empresa-a', nome: 'Novo' } : null);
    case 'abacaxi_admin_compradores':
      if (semMigration) return responder({ code: 'PGRST202', message: 'column senha_temp_hash does not exist' }, 404);
      if (args.p_payload.email === 'comconta@exemplo.com') return responder({ message: 'conta_ja_existe' }, 400);
      return responder({ ok: true });
    default: return responder(null);
  }
};
const mockRes = () => { const r = { statusCode: null, corpo: null, headers: {} }; r.status = (s) => { r.statusCode = s; return r; }; r.setHeader = (k, v) => { r.headers[k] = v; return r; }; r.json = (b) => { r.corpo = b; return r; }; r.end = () => r; return r; };
const req = (body, token) => ({ method: 'POST', query: {}, headers: token ? { authorization: 'Bearer ' + token } : {}, body });

(async () => {
  assert.ok(gerarSenhaTemporaria().length >= 12 && gerarSenhaTemporaria() !== gerarSenhaTemporaria());
  assert.strictEqual(compartilhadaPermitida(), false, 'compartilhada desligada por padrão');

  // temporária individual cria a conta e obriga trocar
  let res = mockRes();
  await login(req({ email: 'comprador@exemplo.com', senha: 'Abx-temp-individual-1' }), res);
  assert.strictEqual(res.statusCode, 200); assert.strictEqual(res.corpo.tipo, 'cliente');

  // existindo temporária, a senha do grupo NÃO entra naquele e-mail (nem com a flag ligada)
  process.env.CLIENTE_SENHA_INICIAL_COMPARTILHADA = '1';
  res = mockRes();
  await login(req({ email: 'comprador@exemplo.com', senha: 'senha-do-grupo-123' }), res);
  assert.strictEqual(res.statusCode, 401, 'grupo não vale onde há temporária individual');

  // sem temporária: compartilhada só com a flag; desligada, recusa
  res = mockRes();
  await login(req({ email: 'legado@exemplo.com', senha: 'senha-do-grupo-123' }), res);
  assert.strictEqual(res.statusCode, 200, 'emergência ligada: legado ainda entra');
  delete process.env.CLIENTE_SENHA_INICIAL_COMPARTILHADA;
  res = mockRes();
  await login(req({ email: 'legado@exemplo.com', senha: 'senha-do-grupo-123' }), res);
  assert.strictEqual(res.statusCode, 401, 'emergência desligada: senha do grupo não cria conta');

  // admin: gerar temporária individual (só hash ao banco, senha mostrada uma vez)
  const tokDono = sign({ exp: Date.now() + 3600000, uid: 'dono1', nome: 'Presidente', papel: 'dono', email: 'dono@exemplo.com', sh: marcaSenha(hashDono) });
  chamadas.length = 0;
  res = mockRes();
  await acao(req({ acao: 'admin_senha_temp', email: 'novo@exemplo.com' }, tokDono), res);
  assert.strictEqual(res.statusCode, 200, 'admin_senha_temp do dono');
  {
    assert.ok(res.corpo.senha_temporaria.length >= 12);
    const c = chamadas.find((x) => x.fn === 'abacaxi_admin_compradores');
    assert.ok(conferirSenha(res.corpo.senha_temporaria, c.args.p_payload.senha_hash));
    assert.ok(!JSON.stringify(c.args).includes(res.corpo.senha_temporaria), 'senha pura nunca vai ao banco');
    res = mockRes();
    await acao(req({ acao: 'admin_senha_temp', email: 'comconta@exemplo.com' }, tokDono), res);
    assert.strictEqual(res.statusCode, 409, 'já tem conta: 409');
    semMigration = true;
    res = mockRes();
    await acao(req({ acao: 'admin_senha_temp', email: 'novo@exemplo.com' }, tokDono), res);
    assert.strictEqual(res.statusCode, 503, 'sem migration 049: 503 honesto');
    semMigration = false;
    // redefinir gera individual, sem depender da senha do grupo
    chamadas.length = 0;
    res = mockRes();
    await acao(req({ acao: 'admin_redefinir', usuario_id: 'user-1' }, tokDono), res);
    assert.strictEqual(res.statusCode, 200);
    assert.ok(res.corpo.senha_temporaria && res.corpo.senha_temporaria !== 'senha-do-grupo-123');
  }
  console.log('senha-temp OK');
})().catch((e) => { console.error(e); process.exit(1); });

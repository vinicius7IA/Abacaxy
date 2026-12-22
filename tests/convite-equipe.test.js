// Convite do 2º usuário (Semana 4): empresa sempre da sessão, senha temporária uma vez,
// e-mail em uso 409, migration 046 ausente 503 honesto, remover a si mesmo recusado.
process.env.SESSION_SECRET = 'segredo-de-teste';
process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_ANON_KEY = 'anon-de-teste';
process.env.ABACAXI_API_KEY = 'chave-de-teste';
const assert = require('assert');
const { sign, conferirSenha } = require('../api/_lib');
const cliente = require('../api/cliente');
const chamadas = [];
let modo = 'ok';
global.fetch = async (url, opts) => {
  const fn = String(url).split('/rpc/')[1];
  const args = JSON.parse(opts.body);
  chamadas.push({ fn, args });
  const responder = (v, status) => ({ ok: !status || status < 300, status: status || 200, text: async () => JSON.stringify(v) });
  if (fn === 'abacaxi_limite') return responder(true);
  if (fn === 'abacaxi_cli_equipe') {
    if (modo === 'sem-migration') return responder({ code: 'PGRST202', message: 'Could not find the function public.abacaxi_cli_equipe' }, 404);
    if (args.p_payload.email === 'usado@exemplo.com') return responder({ message: 'email_em_uso' }, 400);
    return responder({ ok: true, email: args.p_payload.email });
  }
  return responder(null);
};
const mockRes = () => { const r = { statusCode: null, corpo: null, headers: {} }; r.status = (s) => { r.statusCode = s; return r; }; r.setHeader = (k, v) => { r.headers[k] = v; return r; }; r.json = (b) => { r.corpo = b; return r; }; r.end = () => r; return r; };
const tok = sign({ exp: Date.now() + 3600000, tipo: 'cliente', uid: 'user-a', emp: 'empresa-a', nome: 'A', email: 'a@exemplo.com' });
const req = (body) => ({ method: 'POST', query: {}, headers: { authorization: 'Bearer ' + tok }, body });
(async () => {
  let res = mockRes();
  await cliente(req({ acao: 'convidar_usuario', nome: 'Parceira', email: 'parceira@exemplo.com', emp: 'empresa-b', p_empresa: 'empresa-b' }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.ok(res.corpo.senha_temporaria && res.corpo.senha_temporaria.length >= 12);
  const chamada = chamadas.find((c) => c.fn === 'abacaxi_cli_equipe');
  assert.strictEqual(chamada.args.p_empresa, 'empresa-a', 'empresa da sessão, nunca do corpo');
  assert.ok(conferirSenha(res.corpo.senha_temporaria, chamada.args.p_payload.senha_hash), 'hash confere com a temporária mostrada');
  assert.ok(!JSON.stringify(chamada.args).includes(res.corpo.senha_temporaria), 'senha pura nunca vai ao banco');

  res = mockRes();
  await cliente(req({ acao: 'convidar_usuario', nome: 'X', email: 'usado@exemplo.com' }), res);
  assert.strictEqual(res.statusCode, 409);

  modo = 'sem-migration'; res = mockRes();
  await cliente(req({ acao: 'convidar_usuario', nome: 'X', email: 'nova@exemplo.com' }), res);
  assert.strictEqual(res.statusCode, 503, 'sem migration 046, 503 honesto');
  modo = 'ok';

  res = mockRes();
  await cliente(req({ acao: 'remover_usuario', email: 'a@exemplo.com' }), res);
  assert.strictEqual(res.statusCode, 400, 'não remove a si mesmo');

  res = mockRes();
  await cliente(req({ acao: 'convidar_usuario', nome: '', email: 'invalido' }), res);
  assert.strictEqual(res.statusCode, 400);
  console.log('convite-equipe OK');
})().catch((e) => { console.error(e); process.exit(1); });

// Revogação de sessão (Semana 4): trocar a senha derruba as sessões antigas.
// Token carrega email + marca do hash da senha; a conferência usa as RPCs de busca
// existentes (sem migration), cache de 60 s, banco fora não derruba a sessão.
process.env.SESSION_SECRET = 'segredo-de-teste-revogacao';
process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_ANON_KEY = 'anon-de-teste';
process.env.ABACAXI_API_KEY = 'chave-de-teste';

const assert = require('assert');
const { sign, hashSenha, marcaSenha, sessaoDono, sessaoCliente, limparRevogacao } = require('../api/_lib');
const cliente = require('../api/cliente');

let hashDono = hashSenha('DonoForte123');
let hashCli = hashSenha('ClienteForte123');
let bancoFora = false;
global.fetch = async (url, opts) => {
  if (bancoFora) throw new Error('rede fora');
  const fn = String(url).split('/rpc/')[1];
  const args = JSON.parse(opts.body);
  const responder = (v) => ({ ok: true, status: 200, text: async () => JSON.stringify(v) });
  switch (fn) {
    case 'abacaxi_limite': return responder(true);
    case 'abacaxi_painel_usuario':
      if (args.p_payload.op === 'buscar') return responder({ id: 'dono1', nome: 'Dono', papel: 'dono', senha_hash: hashDono });
      if (args.p_payload.op === 'contar') return responder({ total: 1 });
      return responder(null);
    case 'abacaxi_cli_conta_buscar':
      return responder({ usuario_id: 'cli1', empresa_id: 'emp1', nome: 'Cli', senha_hash: hashCli, trocar_senha: false });
    case 'abacaxi_cli_trocar_senha':
      hashCli = args.p_hash; return responder(true);
    default: return responder(null);
  }
};
const req = (token, body) => ({ method: 'POST', query: {}, headers: { authorization: 'Bearer ' + token }, body: body || {} });
const exp = () => Date.now() + 3600000;

(async () => {
  // painel: token com a marca atual vale; depois da troca de senha, o mesmo token cai
  const tokDono = sign({ exp: exp(), uid: 'dono1', nome: 'Dono', papel: 'dono', email: 'dono@exemplo.com', sh: marcaSenha(hashDono) });
  assert.ok(await sessaoDono(req(tokDono)), 'sessão do dono válida');
  hashDono = hashSenha('OutraForte456');
  limparRevogacao(); // em produção o cache de 60 s expira sozinho
  assert.strictEqual(await sessaoDono(req(tokDono)), null, 'trocar a senha revoga a sessão antiga do painel');
  const tokDonoNovo = sign({ exp: exp(), uid: 'dono1', nome: 'Dono', papel: 'dono', email: 'dono@exemplo.com', sh: marcaSenha(hashDono) });
  assert.ok(await sessaoDono(req(tokDonoNovo)), 'sessão nova (marca nova) vale');

  // token antigo sem marca: vale até expirar (deploy não desloga ninguém)
  const tokLegado = sign({ exp: exp(), uid: 'dono1', nome: 'Dono', papel: 'dono' });
  assert.ok(await sessaoDono(req(tokLegado)), 'token legado sem sh segue válido');

  // banco fora: não derruba a sessão (fail-open, mesma regra do limite de uso)
  limparRevogacao(); bancoFora = true;
  assert.ok(await sessaoDono(req(tokDonoNovo)), 'banco fora não derruba a sessão');
  bancoFora = false; limparRevogacao();

  // cliente: idem, e o token devolvido pela troca de senha já nasce válido
  const tokCli = sign({ exp: exp(), tipo: 'cliente', uid: 'cli1', emp: 'emp1', nome: 'Cli', email: 'cli@exemplo.com', sh: marcaSenha(hashCli) });
  assert.ok(await sessaoCliente(req(tokCli)), 'sessão do cliente válida');
  const res = { statusCode: null, corpo: null, status(s) { this.statusCode = s; return this; }, setHeader() { return this; }, json(b) { this.corpo = b; return this; } };
  await cliente(req(tokCli, { acao: 'trocar_senha', senha: 'NovaDoCliente789' }), res);
  assert.strictEqual(res.statusCode, 200, 'troca de senha do cliente ok');
  assert.ok(res.corpo.token, 'troca devolve token novo');
  limparRevogacao();
  assert.strictEqual(await sessaoCliente(req(tokCli)), null, 'sessão antiga do cliente revogada');
  assert.ok(await sessaoCliente(req(res.corpo.token)), 'token novo do cliente vale');

  console.log('revogacao-sessao.test.js OK');
})().catch((e) => { console.error(e); process.exit(1); });

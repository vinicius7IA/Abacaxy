// Rotação do SESSION_SECRET (lacuna 9): com SESSION_SECRET_ANTERIOR configurado, sessão,
// marca de senha, código por e-mail e segredo cifrado antigos continuam valendo; tudo que
// nasce já usa o segredo novo; recifrar permite aposentar o anterior.
process.env.SESSION_SECRET = 'segredo-antigo-de-teste';
process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_ANON_KEY = 'anon-de-teste';
process.env.ABACAXI_API_KEY = 'chave-de-teste';

const assert = require('assert');
const crypto = require('crypto');
const lib = require('../api/_lib');
const { sign, verify, cifrar, decifrar, precisaRecifrar, recifrar, hmacConfere, marcaSenha, marcaConfere, hashSenha, sessaoDono, limparRevogacao } = lib;

const hashDono = hashSenha('DonoForte123');
global.fetch = async (url, opts) => {
  const fn = String(url).split('/rpc/')[1];
  const args = JSON.parse(opts.body);
  const responder = (v) => ({ ok: true, status: 200, text: async () => JSON.stringify(v) });
  if (fn === 'abacaxi_painel_usuario' && args.p_payload.op === 'buscar') return responder({ id: 'dono1', nome: 'Dono', papel: 'dono', senha_hash: hashDono });
  if (fn === 'abacaxi_painel_usuario' && args.p_payload.op === 'contar') return responder({ total: 1 });
  return responder(null);
};
const req = (token) => ({ method: 'POST', query: {}, headers: { authorization: 'Bearer ' + token }, body: {} });
const exp = () => Date.now() + 3600000;

(async () => {
  // antes da rotação: tudo nasce com o segredo antigo
  const tokAntigo = sign({ exp: exp(), uid: 'dono1', nome: 'Dono', papel: 'dono', email: 'dono@exemplo.com', sh: marcaSenha(hashDono) });
  const segredoAntigo = cifrar('chave-do-cliente');
  const marcaAntiga = marcaSenha(hashDono);
  const codigoHmac = crypto.createHmac('sha256', 'segredo-antigo-de-teste').update('cod:dono@exemplo.com:123456').digest('base64url');
  assert.strictEqual(precisaRecifrar(segredoAntigo), false, 'sem anterior configurado, nada a recifrar');

  // rotação: novo vira SESSION_SECRET, antigo vai para SESSION_SECRET_ANTERIOR
  process.env.SESSION_SECRET = 'segredo-novo-de-teste';
  process.env.SESSION_SECRET_ANTERIOR = 'segredo-antigo-de-teste';
  limparRevogacao();
  assert.ok(verify(tokAntigo), 'sessão antiga continua valendo na janela de rotação');
  assert.ok(await sessaoDono(req(tokAntigo)), 'marca de senha antiga não revoga a sessão na rotação');
  assert.strictEqual(decifrar(segredoAntigo), 'chave-do-cliente', 'segredo cifrado antigo decifra');
  assert.strictEqual(precisaRecifrar(segredoAntigo), true, 'segredo antigo pede recifra');
  assert.ok(marcaConfere(hashDono, marcaAntiga), 'marca antiga confere');
  assert.ok(hmacConfere('cod:dono@exemplo.com:123456', codigoHmac), 'código por e-mail antigo confere');
  assert.strictEqual(hmacConfere('cod:dono@exemplo.com:654321', codigoHmac), false, 'código errado continua recusado');

  // o que nasce na janela já usa só o segredo novo
  const tokNovo = sign({ exp: exp(), uid: 'dono1', email: 'dono@exemplo.com', sh: marcaSenha(hashDono) });
  const segredoNovo = cifrar('outra-chave');
  assert.strictEqual(precisaRecifrar(segredoNovo), false, 'segredo novo não pede recifra');
  const recifrado = recifrar(segredoAntigo);
  assert.ok(recifrado && recifrado !== segredoAntigo, 'recifrar gera texto novo');

  // fim da rotação: anterior apagado — o novo vale, o antigo não
  delete process.env.SESSION_SECRET_ANTERIOR;
  limparRevogacao();
  assert.ok(verify(tokNovo), 'sessão nova vale sem o anterior');
  assert.strictEqual(verify(tokAntigo), null, 'sessão antiga cai quando o anterior sai');
  assert.strictEqual(decifrar(segredoAntigo), null, 'segredo não recifrado não abre sem o anterior');
  assert.strictEqual(decifrar(recifrado), 'chave-do-cliente', 'segredo recifrado abre só com o novo');
  assert.strictEqual(marcaConfere(hashDono, marcaAntiga), false, 'marca antiga não confere sem o anterior');
  console.log('rotacao-segredo.test.js OK');
})().catch((e) => { console.error(e); process.exit(1); });

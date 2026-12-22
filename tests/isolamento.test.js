// Testes mínimos de confiança (Semana 3): isolamento cliente A x B, primeiro acesso e sessões.
// Sem rede e sem credencial real: o fetch do Supabase é substituído por um mock que registra
// cada RPC — a prova é que TODA chamada sai com p_empresa da sessão, nunca do corpo do pedido.
process.env.SESSION_SECRET = 'segredo-de-teste-isolamento';
process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_ANON_KEY = 'anon-de-teste';
process.env.ABACAXI_API_KEY = 'chave-de-teste';
process.env.CLIENTE_SENHA_INICIAL = 'inicial-de-teste-123';
process.env.CLIENTE_SENHA_INICIAL_COMPARTILHADA = '1'; // legado de emergência ligado só neste teste

const assert = require('assert');
const { sign, verify, hashSenha, conferirSenha, senhaFraca, cifrar, decifrar } = require('../api/_lib');
const cliente = require('../api/cliente');
const login = require('../api/login');

const EMP_A = 'empresa-a', EMP_B = 'empresa-b';
const senhaB = hashSenha('SenhaDoClienteB1');
const chamadas = [];
let hashNovo = null; // 1º acesso grava o hash; a busca da conta devolve o mesmo (revogação de sessão)
global.fetch = async (url, opts) => {
  const fn = String(url).split('/rpc/')[1];
  const args = JSON.parse(opts.body);
  chamadas.push({ fn, args });
  const responder = (v) => ({ ok: true, status: 200, text: async () => JSON.stringify(v) });
  switch (fn) {
    case 'abacaxi_limite': return responder(true);
    case 'abacaxi_login_limite': return responder({ bloqueado: false, restam: 8 });
    case 'abacaxi_cli_estado':
      return responder({ empresa: { nome: args.p_empresa, perfil: {}, mcp_ligado: false }, conexoes: {}, videos: [], eventos: [] });
    case 'abacaxi_cli_perfil': return responder({ ok: true, empresa: args.p_empresa });
    case 'abacaxi_cli_conta_buscar':
      // só existe a conta do cliente B
      if (args.p_email === 'b@exemplo.com') return responder({ usuario_id: 'user-b', empresa_id: EMP_B, nome: 'B', senha_hash: senhaB, trocar_senha: false });
      return responder(args.p_email === 'liberado@exemplo.com' && hashNovo
        ? { usuario_id: 'user-novo', empresa_id: EMP_A, nome: 'Novo', senha_hash: hashNovo, trocar_senha: true } : null);
    case 'abacaxi_painel_usuario': return responder(null);
    case 'abacaxi_cli_primeiro_acesso':
      if (args.p_payload.email !== 'liberado@exemplo.com') return responder(null);
      hashNovo = args.p_payload.senha_hash;
      return responder({ usuario_id: 'user-novo', empresa_id: EMP_A, nome: 'Novo' });
    case 'abacaxi_cli_trocar_senha': return responder(true);
    case 'abacaxi_cli_excluir': return responder(true);
    default: return responder(null);
  }
};

function mockRes() {
  const r = { statusCode: null, corpo: null, headers: {} };
  r.status = (s) => { r.statusCode = s; return r; };
  r.setHeader = (k, v) => { r.headers[k] = v; return r; };
  r.json = (b) => { r.corpo = b; return r; };
  r.end = () => r;
  return r;
}
const req = (body, token) => ({ method: 'POST', query: {}, headers: token ? { authorization: 'Bearer ' + token } : {}, body });
const tokenCliente = (emp, extra) => sign({ exp: Date.now() + 3600000, tipo: 'cliente', uid: 'user-' + emp, emp, nome: emp, ...(extra || {}) });

(async () => {
  // --- sessões: tipo, expiração e adulteração ---
  const tokA = tokenCliente(EMP_A);
  assert.strictEqual(verify(tokA, 'cliente').emp, EMP_A);
  assert.strictEqual(verify(tokA, 'dono'), null, 'token de cliente não vale no painel');
  assert.strictEqual(verify(sign({ exp: Date.now() + 3600000, uid: 'dono1' }), 'cliente'), null, 'token de dono não vale no cliente');
  assert.strictEqual(verify(tokenCliente(EMP_A, { exp: Date.now() - 1 }), 'cliente'), null, 'token expirado');
  const [corpo, mac] = tokA.split('.');
  const adulterado = Buffer.from(JSON.stringify({ exp: Date.now() + 3600000, tipo: 'cliente', uid: 'user-a', emp: EMP_B })).toString('base64url') + '.' + mac;
  assert.strictEqual(verify(adulterado, 'cliente'), null, 'trocar emp no token quebra a assinatura');
  assert.strictEqual(verify(corpo + '.' + mac.slice(0, -2) + 'xx', 'cliente'), null, 'assinatura adulterada');

  // --- senha e cifra de segredos ---
  assert.ok(conferirSenha('SenhaDoClienteB1', senhaB));
  assert.ok(!conferirSenha('outra-senha', senhaB));
  assert.ok(senhaFraca('curta1') && senhaFraca('senha12345') && !senhaFraca('FraseForte2026'));
  const cifrado = cifrar('chave-do-cliente');
  assert.strictEqual(decifrar(cifrado), 'chave-do-cliente');
  assert.strictEqual(decifrar(cifrado.slice(0, -3) + 'xxx'), null, 'segredo adulterado não decifra');

  // --- isolamento A x B na área do cliente: emp vem da sessão, nunca do corpo ---
  chamadas.length = 0;
  let res = mockRes();
  await cliente(req({ acao: 'estado', emp: EMP_B, empresa_id: EMP_B, p_empresa: EMP_B }, tokA), res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.corpo.empresa.nome, EMP_A, 'estado devolve a empresa da sessão (A), não a do corpo (B)');
  assert.ok(chamadas.every((c) => !c.args.p_empresa || c.args.p_empresa === EMP_A), 'nenhuma RPC saiu com p_empresa=B');

  chamadas.length = 0;
  res = mockRes();
  await cliente(req({ acao: 'perfil', emp: EMP_B, perfil: { canal_nome: 'Canal A' } }, tokA), res);
  assert.strictEqual(res.statusCode, 200);
  assert.ok(chamadas.filter((c) => c.fn === 'abacaxi_cli_perfil').every((c) => c.args.p_empresa === EMP_A));

  // excluir conta: e-mail+senha certos do cliente B, sessão do A -> recusado, nada excluído
  chamadas.length = 0;
  res = mockRes();
  await cliente(req({ acao: 'excluir_conta', email: 'b@exemplo.com', senha: 'SenhaDoClienteB1' }, tokA), res);
  assert.strictEqual(res.statusCode, 400);
  assert.ok(!chamadas.some((c) => c.fn === 'abacaxi_cli_excluir'), 'conta de outra empresa não é excluída');

  // sem sessão / sessão de dono / cadastro aberto
  res = mockRes(); await cliente(req({ acao: 'estado' }), res); assert.strictEqual(res.statusCode, 401);
  res = mockRes(); await cliente(req({ acao: 'estado' }, sign({ exp: Date.now() + 3600000, uid: 'dono1' })), res); assert.strictEqual(res.statusCode, 401);
  res = mockRes(); await cliente(req({ acao: 'criar_conta', email: 'x@exemplo.com' }), res); assert.strictEqual(res.statusCode, 403);

  // --- primeiro acesso: senha inicial só cria conta p/ e-mail liberado e obriga trocar ---
  res = mockRes();
  await login(req({ email: 'estranho@exemplo.com', senha: 'inicial-de-teste-123' }), res);
  assert.strictEqual(res.statusCode, 401); assert.strictEqual(res.corpo.erro, 'email_nao_liberado');

  res = mockRes();
  await login(req({ email: 'liberado@exemplo.com', senha: 'inicial-de-teste-123' }), res);
  assert.strictEqual(res.statusCode, 200); assert.strictEqual(res.corpo.tipo, 'cliente');
  const sessaoNova = verify(res.corpo.token, 'cliente');
  assert.strictEqual(sessaoNova.emp, EMP_A); assert.strictEqual(sessaoNova.trocar, 1, 'primeiro acesso obriga trocar a senha');

  // com trocar=1, nada funciona antes de criar a própria senha (e aceite é obrigatório)
  const tokNovo = res.corpo.token;
  res = mockRes(); await cliente(req({ acao: 'estado' }, tokNovo), res);
  assert.strictEqual(res.statusCode, 403); assert.strictEqual(res.corpo.erro, 'trocar_senha');
  const tokTrocar = tokenCliente(EMP_A, { trocar: 1 });
  res = mockRes(); await cliente(req({ acao: 'trocar_senha', senha: 'FraseForte2026' }, tokTrocar), res);
  assert.strictEqual(res.statusCode, 400, 'sem aceite dos termos não troca');
  res = mockRes(); await cliente(req({ acao: 'trocar_senha', senha: 'inicial-de-teste-123', aceite: true }, tokTrocar), res);
  assert.strictEqual(res.statusCode, 400, 'não pode manter a senha inicial');
  res = mockRes(); await cliente(req({ acao: 'trocar_senha', senha: 'FraseForte2026', aceite: true }, tokTrocar), res);
  assert.strictEqual(res.statusCode, 200);
  assert.ok(!verify(res.corpo.token, 'cliente').trocar, 'token novo já vem sem a obrigação de trocar');

  console.log('isolamento.test.js: OK');
})().catch((e) => { console.error(e); process.exit(1); });

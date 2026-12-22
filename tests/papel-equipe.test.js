// Papel equipe (lacuna 5): financeiro do painel é só do dono.
// Equipe segue produzindo/aprovando; fin_lancar/fin_remover respondem 403 sem tocar o banco.
process.env.SESSION_SECRET = 'segredo-de-teste-papel';
process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_ANON_KEY = 'anon-de-teste';
process.env.ABACAXI_API_KEY = 'chave-de-teste';

const assert = require('assert');
const { sign } = require('../api/_lib');
const acao = require('../api/acao');

const chamadas = [];
global.fetch = async (url, opts) => {
  const fn = String(url).split('/rpc/')[1];
  chamadas.push(fn);
  const responder = (v) => ({ ok: true, status: 200, text: async () => JSON.stringify(v) });
  if (fn === 'abacaxi_limite') return responder(true);
  return responder({ ok: true });
};
const req = (token, body) => ({ method: 'POST', query: {}, headers: { authorization: 'Bearer ' + token }, body });
const res = () => ({ statusCode: null, corpo: null, status(s) { this.statusCode = s; return this; }, setHeader() { return this; }, json(b) { this.corpo = b; return this; } });
const exp = () => Date.now() + 3600000;

(async () => {
  const equipe = sign({ exp: exp(), uid: 'eq1', nome: 'Equipe', papel: 'equipe' });
  const dono = sign({ exp: exp(), uid: 'dono1', nome: 'Dono', papel: 'dono' });

  let r = res();
  await acao(req(equipe, { acao: 'fin_lancar', lancamento: { valor: 10 } }), r);
  assert.strictEqual(r.statusCode, 403, 'equipe não lança financeiro');
  assert.ok(!chamadas.includes('abacaxi_fin_lancar'), 'banco não foi tocado');

  r = res();
  await acao(req(equipe, { acao: 'fin_remover', id: 'x' }), r);
  assert.strictEqual(r.statusCode, 403, 'equipe não remove financeiro');
  assert.ok(!chamadas.includes('abacaxi_fin_remover'), 'banco não foi tocado');

  r = res();
  await acao(req(dono, { acao: 'fin_lancar', lancamento: { valor: 10 } }), r);
  assert.strictEqual(r.statusCode, 200, 'dono lança financeiro');
  assert.ok(chamadas.includes('abacaxi_fin_lancar'));

  r = res();
  await acao(req(equipe, { acao: 'historico', video_id: 'v1' }), r);
  assert.strictEqual(r.statusCode, 200, 'equipe segue usando o painel de produção');

  // Logs sensíveis, remover item e editar agente: só dono, banco intocado.
  for (const corpo of [
    { acao: 'logs', fonte: 'seguranca' },
    { acao: 'logs', fonte: 'cliente' },
    { acao: 'itens', op: 'remover', tipo: 'brand', id: 'x' },
    { acao: 'agente_editar', agente_id: 'a1', nome_pessoa: 'X' },
  ]) {
    const antes = chamadas.length;
    r = res();
    await acao(req(equipe, corpo), r);
    assert.strictEqual(r.statusCode, 403, 'equipe barrada: ' + JSON.stringify(corpo));
    assert.ok(!chamadas.slice(antes).some((f) => f !== 'abacaxi_limite'), 'banco não foi tocado: ' + JSON.stringify(corpo));
  }

  // Equipe segue lendo log de produção e salvando item; dono lê log de segurança.
  r = res();
  await acao(req(equipe, { acao: 'logs', fonte: 'atividade' }), r);
  assert.strictEqual(r.statusCode, 200, 'equipe lê log de atividade');
  r = res();
  await acao(req(equipe, { acao: 'itens', op: 'salvar', tipo: 'prompt', dados: {} }), r);
  assert.strictEqual(r.statusCode, 200, 'equipe salva item');
  r = res();
  await acao(req(dono, { acao: 'logs', fonte: 'seguranca' }), r);
  assert.strictEqual(r.statusCode, 200, 'dono lê log de segurança');

  console.log('papel-equipe OK');
})().catch((e) => { console.error(e); process.exit(1); });

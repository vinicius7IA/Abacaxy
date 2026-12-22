// Métricas do funil comercial (Semana 4): só o dono, período em lista fechada,
// conversão null sem base (nunca inventada), migration 047 ausente = 503 honesto.
process.env.SESSION_SECRET = 'segredo-de-teste';
process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_ANON_KEY = 'anon-de-teste';
process.env.ABACAXI_API_KEY = 'chave-de-teste';
const assert = require('assert');
const { sign } = require('../api/_lib');
const { montarFunil } = require('../api/_funil');
const acao = require('../api/acao');
const chamadas = [];
let modo = 'ok';
global.fetch = async (url, opts) => {
  const fn = String(url).split('/rpc/')[1];
  const args = JSON.parse(opts.body);
  chamadas.push({ fn, args });
  const responder = (v, status) => ({ ok: !status || status < 300, status: status || 200, text: async () => JSON.stringify(v) });
  if (fn === 'abacaxi_limite') return responder(true);
  if (fn === 'abacaxi_admin_funil') {
    if (modo === 'sem-migration') return responder({ code: 'PGRST202', message: 'Could not find the function public.abacaxi_admin_funil' }, 404);
    return responder({ dias: args.p_payload.dias, pedidos_disponivel: true, pedidos_criados: 10, checkout_gerado: 8,
      pedidos_pagos: 4, receita_paga_centavos: 398800, estornados_contestados: 1,
      pedidos_por_status: { pago: 4 }, compradores_liberados: 4, compradores_por_origem: { 'infinitepay:abacaxy-997': 4 },
      contas_criadas: 3, senha_trocada: 3, empresas_com_conexao: 2, empresas_com_video: 1 });
  }
  return responder(null);
};
const mockRes = () => { const r = { statusCode: null, corpo: null, headers: {} }; r.status = (s) => { r.statusCode = s; return r; }; r.setHeader = (k, v) => { r.headers[k] = v; return r; }; r.json = (b) => { r.corpo = b; return r; }; r.end = () => r; return r; };
const dono = sign({ exp: Date.now() + 3600000, uid: 'dono-1', papel: 'dono', nome: 'Dono' });
const equipe = sign({ exp: Date.now() + 3600000, uid: 'eq-1', papel: 'equipe', nome: 'Equipe' });
const req = (tok, body) => ({ method: 'POST', query: {}, headers: tok ? { authorization: 'Bearer ' + tok } : {}, body });
(async () => {
  let res = mockRes();
  await acao(req(dono, { acao: 'admin_funil', dias: 30 }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.corpo.etapas.length, 8);
  assert.strictEqual(res.corpo.etapas[2].valor, 4);
  assert.strictEqual(res.corpo.etapas[2].conversao_anterior_pct, 50, '4 pagos de 8 checkouts');
  assert.strictEqual(res.corpo.etapas[7].conversao_topo_pct, 10, '1 de 10 pedidos');
  assert.strictEqual(res.corpo.receita_paga_centavos, 398800);

  res = mockRes();
  await acao(req(dono, { acao: 'admin_funil', dias: 999 }), res);
  assert.strictEqual(chamadas.filter((c) => c.fn === 'abacaxi_admin_funil').pop().args.p_payload.dias, null, 'período fora da lista vira tudo');

  res = mockRes();
  await acao(req(equipe, { acao: 'admin_funil' }), res);
  assert.strictEqual(res.statusCode, 403, 'funil é só do dono');

  res = mockRes();
  await acao(req(null, { acao: 'admin_funil' }), res);
  assert.strictEqual(res.statusCode, 401);

  modo = 'sem-migration'; res = mockRes();
  await acao(req(dono, { acao: 'admin_funil' }), res);
  assert.strictEqual(res.statusCode, 503, 'sem migration 047, 503 honesto');
  modo = 'ok';

  const vazio = montarFunil({});
  assert.ok(vazio.etapas.every((e) => e.valor === 0 && e.conversao_anterior_pct === null && e.conversao_topo_pct === null),
    'sem base, conversão é null — nunca inventada');
  console.log('funil OK');
})().catch((e) => { console.error(e); process.exit(1); });

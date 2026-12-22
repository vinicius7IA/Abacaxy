// Limites por plano (Semana 4): padrão = tetos que já valiam, ajuste do dono
// sanitizado, plano desconhecido recusado, admin_plano só do dono e 503 honesto
// sem a migration 048.
process.env.SESSION_SECRET = 'segredo-de-teste';
process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_ANON_KEY = 'anon-de-teste';
process.env.ABACAXI_API_KEY = 'chave-de-teste';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { sign } = require('../api/_lib');
const { limitesDaEmpresa, avaliarLimite, resumoPlano, validarDefinicaoPlano, sanitizarLimites } = require('../api/_plano');
const acao = require('../api/acao');

// padrão sem plano/limites no banco (empresa antiga): os tetos de sempre
assert.deepStrictEqual(limitesDaEmpresa({}), { usuarios: 5, videos_abertos: 5, conexoes_por_tipo: 1 });
assert.deepStrictEqual(limitesDaEmpresa(null), { usuarios: 5, videos_abertos: 5, conexoes_por_tipo: 1 });
// ajuste do dono vale; lixo e chave desconhecida são ignorados; faixa prende
assert.deepStrictEqual(
  limitesDaEmpresa({ plano: 'unico', limites: { usuarios: 2, videos_abertos: 999, conexoes_por_tipo: 0, canais: 99, extra: 'x' } }),
  { usuarios: 2, videos_abertos: 100, conexoes_por_tipo: 1 });
assert.deepStrictEqual(sanitizarLimites({ usuarios: 'abc', videos_abertos: null }), {});
assert.deepStrictEqual(sanitizarLimites('lixo'), {});
// plano desconhecido no banco cai no padrão, nunca em ilimitado
assert.strictEqual(resumoPlano({ plano: 'premium-inventado' }, {}).plano, 'unico');
const uso = avaliarLimite('usuarios', 5, {});
assert.strictEqual(uso.atingido, true);
assert.strictEqual(uso.restante, 0);
assert.strictEqual(avaliarLimite('videos_abertos', 2, { limites: { videos_abertos: 3 } }).restante, 1);

// validação do pedido do dono
const uuid = '123e4567-e89b-12d3-a456-426614174000';
assert.strictEqual(validarDefinicaoPlano({ op: 'listar' }).ok, true);
assert.deepStrictEqual(
  validarDefinicaoPlano({ empresa_id: uuid, limites: { usuarios: 3, videos_abertos: -2 } }).payload,
  { op: 'definir', empresa_id: uuid, plano: 'unico', limites: { usuarios: 3, videos_abertos: 1 } });
assert.strictEqual(validarDefinicaoPlano({ empresa_id: 'nao-e-uuid' }).ok, false);
assert.strictEqual(validarDefinicaoPlano({ empresa_id: uuid, plano: 'premium' }).ok, false, 'plano que não existe é recusado');
assert.strictEqual(validarDefinicaoPlano({ empresa_id: uuid, limites: [1, 2] }).ok, false);

// migration 048: colunas com padrão, teto de usuários vindo da empresa, sem apagar dado
const mig = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261219000048_limites_por_plano.sql'), 'utf8');
assert.ok(/add column if not exists plano/.test(mig) && /default 'unico'/.test(mig));
assert.ok(/limites->>'usuarios'/.test(mig), 'convite usa o teto da empresa');
assert.ok(!/drop table|delete from public\.cliente_empresas/i.test(mig), 'migration não apaga dado');
const cliente = fs.readFileSync(path.join(__dirname, '..', 'api/cliente.js'), 'utf8');
assert.ok(/limitesDaEmpresa\(e\.empresa\)\.videos_abertos/.test(cliente), 'vídeo novo respeita o teto do plano');
assert.ok(!/abertos >= 5/.test(cliente), 'teto fixo de 5 vídeos saiu');

// admin_plano pela rota: só dono, payload sanitizado, 503 sem migration
const chamadas = [];
let modo = 'ok';
global.fetch = async (url, opts) => {
  const fn = String(url).split('/rpc/')[1];
  const args = JSON.parse(opts.body);
  chamadas.push({ fn, args });
  const responder = (v, status) => ({ ok: !status || status < 300, status: status || 200, text: async () => JSON.stringify(v) });
  if (fn === 'abacaxi_limite') return responder(true);
  if (fn === 'abacaxi_admin_plano') {
    if (modo === 'sem-migration') return responder({ code: 'PGRST202', message: 'Could not find the function public.abacaxi_admin_plano' }, 404);
    return responder({ ok: true, empresa_id: args.p_payload.empresa_id, plano: 'unico', limites: args.p_payload.limites });
  }
  return responder(null);
};
const mockRes = () => { const r = { statusCode: null, corpo: null, headers: {} }; r.status = (s) => { r.statusCode = s; return r; }; r.setHeader = (k, v) => { r.headers[k] = v; return r; }; r.json = (b) => { r.corpo = b; return r; }; r.end = () => r; return r; };
const dono = sign({ exp: Date.now() + 3600000, uid: 'dono-1', papel: 'dono', nome: 'Dono' });
const equipe = sign({ exp: Date.now() + 3600000, uid: 'eq-1', papel: 'equipe', nome: 'Equipe' });
const req = (tok, body) => ({ method: 'POST', query: {}, headers: tok ? { authorization: 'Bearer ' + tok } : {}, body });
(async () => {
  let res = mockRes();
  await acao(req(dono, { acao: 'admin_plano', empresa_id: uuid, limites: { usuarios: 2, lixo: 9 } }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.deepStrictEqual(res.corpo.limites, { usuarios: 2 }, 'só limite conhecido e sanitizado chega ao banco');

  res = mockRes();
  await acao(req(equipe, { acao: 'admin_plano', empresa_id: uuid, limites: { usuarios: 99 } }), res);
  assert.strictEqual(res.statusCode, 403, 'plano é só do dono');

  res = mockRes();
  await acao(req(dono, { acao: 'admin_plano', empresa_id: uuid, plano: 'premium' }), res);
  assert.strictEqual(res.statusCode, 400, 'plano inventado não grava');

  modo = 'sem-migration'; res = mockRes();
  await acao(req(dono, { acao: 'admin_plano', op: 'listar' }), res);
  assert.strictEqual(res.statusCode, 503, 'sem migration 048, 503 honesto');
  console.log('plano OK');
})().catch((e) => { console.error(e); process.exit(1); });

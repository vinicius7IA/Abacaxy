// /api/health: 200 só com banco ok; 503 sem config ou com banco fora (monitor alerta pelo status).
const assert = require('assert');
const path = require('path');

function carregar({ envs, rpc }) {
  const lib = require.resolve('../api/_lib');
  const push = require.resolve('../api/_push');
  const caxy = require.resolve('../api/_caxy');
  const health = require.resolve('../api/health');
  require.cache[lib] = { exports: {
    env: (k) => envs[k] || '',
    send: (res, status, body) => { res.statusCode = status; res.body = body; },
    rpc,
  } };
  require.cache[push] = { exports: { despachar: async () => {} } };
  require.cache[caxy] = { exports: { despacharCaxy: async () => {} } };
  delete require.cache[health];
  return require(health);
}
const res = () => ({ setHeader() {} });
const cfgOk = { SUPABASE_URL: 'x', SUPABASE_ANON_KEY: 'x', ABACAXI_API_KEY: 'x', SESSION_SECRET: 'x', INGEST_TOKEN: 'x' };

(async () => {
  let r = res();
  await carregar({ envs: cfgOk, rpc: async () => ({}) })({ url: '/api/health' }, r);
  assert.strictEqual(r.statusCode, 200); assert.strictEqual(r.body.ok, true); assert.strictEqual(r.body.banco, 'ok');

  r = res();
  await carregar({ envs: cfgOk, rpc: async () => { throw new Error('fora'); } })({ url: '/api/health' }, r);
  assert.strictEqual(r.statusCode, 503); assert.strictEqual(r.body.ok, false); assert.strictEqual(r.body.banco, 'erro');

  r = res(); // 402 de egress é 'restrito', não erro genérico: a correção é outra (upgrade/spend cap)
  await carregar({ envs: cfgOk, rpc: async () => { throw new Error('supabase_402 exceed_egress_quota'); } })({ url: '/api/health' }, r);
  assert.strictEqual(r.statusCode, 503); assert.strictEqual(r.body.banco, 'restrito');

  r = res();
  await carregar({ envs: {}, rpc: async () => ({}) })({ url: '/api/health' }, r);
  assert.strictEqual(r.statusCode, 503); assert.strictEqual(r.body.banco, 'nao_configurado');

  r = res(); // ?v=1 (despacho de notificações) segue 200 sem tocar o banco
  await carregar({ envs: {}, rpc: async () => { throw new Error('nao deveria chamar'); } })({ url: '/api/health?v=1' }, r);
  assert.strictEqual(r.statusCode, 200);

  console.log('health.test.js: OK');
})().catch((e) => { console.error(e); process.exit(1); });

// SUPABASE_URL recebe anon (header) + ABACAXI_API_KEY (corpo do RPC e
// x-abacaxy-key no Storage): env p/ http/rede interna/credencial nao recebe
// segredo nenhum — mesmo guarda da MODEL_BASE_URL, sem fetch.
const assert = require('assert');
const fs = require('fs');
process.env.SUPABASE_ANON_KEY = 'anon'; process.env.ABACAXI_API_KEY = 'chave';
const { rpc, salvarImagem } = require('../api/_lib');
(async () => {
  let fetches = 0, ultimaUrl = '';
  global.fetch = async (u) => { fetches++; ultimaUrl = String(u); return { ok: true, status: 200, text: async () => '{}', headers: { get: () => null } }; };
  for (const u of ['http://8.8.8.8', 'https://127.0.0.1', 'https://10.0.0.5',
    'https://169.254.169.254', 'https://[::ffff:127.0.0.1]', 'https://localhost',
    'https://usuario:senha@8.8.8.8', 'lixo', '']) {
    process.env.SUPABASE_URL = u;
    await assert.rejects(() => rpc('abacaxi_versao', {}), /supabase_nao_configurado/, u);
    await assert.rejects(
      () => salvarImagem({ canal_id: 'dobra', campo: 'logo_url', image_base64: 'x' }, 'teste'),
      /supabase_nao_configurado/, u);
  }
  assert.strictEqual(fetches, 0); // segredo nunca saiu
  process.env.SUPABASE_URL = 'https://exemplo.supabase.co///'; // barra final normalizada
  await rpc('abacaxi_versao', {});
  assert.strictEqual(ultimaUrl, 'https://exemplo.supabase.co/rest/v1/rpc/abacaxi_versao');
  // realtime so entrega wss da base conferida
  const data = fs.readFileSync('api/data.js', 'utf8');
  assert.ok(data.includes("baseHttpsPublica(env('SUPABASE_URL'))"));
  assert.ok(!data.includes("env('SUPABASE_URL').replace"));
  console.log('supabase-base-publica.test.js: OK');
})().catch((e) => { console.error(e); process.exit(1); });

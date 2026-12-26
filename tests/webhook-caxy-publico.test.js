// Webhook painel→Caxy: destino da env também é https público (anti-SSRF).
// Antes destino() só conferia o esquema: CAXY_WEBHOOK_URL apontando p/ rede
// interna/metadata recebia POST assinado a cada decisão.
const assert = require('assert');
const caxy = require('../api/_caxy');
(async () => {
  process.env.CAXY_WEBHOOK_SECRET = 'segredo-de-teste';
  for (const u of ['https://127.0.0.1/hook', 'https://10.0.0.5/hook', 'https://192.168.1.1/hook',
    'https://169.254.169.254/latest/meta-data/', 'https://[::ffff:127.0.0.1]/hook',
    'https://localhost/hook', 'http://8.8.8.8/hook', 'https://usuario:senha@8.8.8.8/hook', 'lixo'])
    { process.env.CAXY_WEBHOOK_URL = u;
      assert.strictEqual(await caxy.destinoSeguro(), null, u); }
  // público normal e localhost http de teste seguem valendo
  process.env.CAXY_WEBHOOK_URL = 'https://8.8.8.8/hook';
  assert.strictEqual((await caxy.destinoSeguro()).url, 'https://8.8.8.8/hook');
  process.env.CAXY_WEBHOOK_URL = 'http://localhost:9999/hook';
  assert.ok(await caxy.destinoSeguro(), 'localhost de teste');
  // sem segredo: sem webhook (notificação fica pendente p/ leitura MCP)
  delete process.env.CAXY_WEBHOOK_SECRET;
  process.env.CAXY_WEBHOOK_URL = 'https://8.8.8.8/hook';
  assert.strictEqual(await caxy.destinoSeguro(), null);
  console.log('webhook-caxy-publico.test.js: OK');
})().catch((e) => { console.error(e); process.exit(1); });

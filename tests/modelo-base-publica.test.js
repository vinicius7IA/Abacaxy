// MODEL_BASE_URL recebe a chave da IA (dono no chat, cliente na producao):
// so https publico, sem credencial/query; barra final normalizada.
const assert = require('assert');
const fs = require('fs');
const { baseHttpsPublica } = require('../api/_lib');
(async () => {
  for (const u of ['http://8.8.8.8/v1', 'https://127.0.0.1/v1', 'https://10.0.0.5/v1',
    'https://169.254.169.254/latest', 'https://[::ffff:127.0.0.1]/v1',
    'https://localhost/v1', 'https://usuario:senha@8.8.8.8/v1',
    'https://8.8.8.8/v1?chave=1', 'https://8.8.8.8/v1#x', 'lixo', ''])
    assert.strictEqual(await baseHttpsPublica(u, ''), null, u);
  assert.strictEqual(await baseHttpsPublica('https://8.8.8.8/v1///', ''), 'https://8.8.8.8/v1');
  assert.strictEqual(await baseHttpsPublica('', 'https://8.8.4.4/v1/'), 'https://8.8.4.4/v1');
  // os dois chamadores usam o guarda (nada de fetch direto na env)
  for (const f of ['api/chat.js', 'api/_producao.js']) {
    const s = fs.readFileSync(f, 'utf8');
    assert.ok(s.includes('baseHttpsPublica(env(\'MODEL_BASE_URL\')'), f);
    assert.ok(!/fetch\((BASE|MUSE_BASE\(\))/.test(s), f);
  }
  console.log('modelo-base-publica.test.js: OK');
})().catch((e) => { console.error(e); process.exit(1); });

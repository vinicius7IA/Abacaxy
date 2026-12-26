// Push: endpoint da inscrição é dado de cliente — só https público, sem redirect.
// Antes só conferia o esquema https: inscrição apontando p/ rede interna fazia o
// servidor POSTar lá dentro a cada aviso (SSRF), e o fetch seguia redirect.
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs'); const path = require('path');

// chaves VAPID + da inscrição geradas na hora (nenhum segredo real)
const vapid = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = vapid.privateKey.export({ format: 'jwk' });
process.env.VAPID_PUBLIC_KEY = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
process.env.VAPID_PRIVATE_KEY = jwk.d;
const aparelho = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const aj = aparelho.privateKey.export({ format: 'jwk' });
const insc = (endpoint) => ({ endpoint,
  p256dh: Buffer.concat([Buffer.from([4]), Buffer.from(aj.x, 'base64url'), Buffer.from(aj.y, 'base64url')]).toString('base64url'),
  auth: crypto.randomBytes(16).toString('base64url') });

const push = require('../api/_push');
(async () => {
  const fetchReal = global.fetch; try {
    let chamadas = [];
    global.fetch = async (url, opt) => { chamadas.push([String(url), opt]); return { ok: true, status: 201 }; };
    // interno/localhost/http/com credencial: recusado ANTES de qualquer fetch
    for (const u of ['https://127.0.0.1/push', 'https://10.0.0.5/push', 'https://192.168.1.1/push',
      'https://169.254.169.254/latest/meta-data/', 'https://localhost/push', 'http://8.8.8.8/push',
      'https://usuario:senha@8.8.8.8/push', 'https://[::1]/push', 'lixo', ''])
      assert.strictEqual(await push.enviarUm(insc(u), { titulo: 't' }), 'invalido', u);
    assert.strictEqual(chamadas.length, 0, 'nenhum POST p/ destino interno');
    // público normal: envia, sem seguir redirect
    assert.strictEqual(await push.enviarUm(insc('https://8.8.8.8/push/abc'), { titulo: 't' }), 'ok');
    assert.strictEqual(chamadas.length, 1);
    assert.strictEqual(chamadas[0][1].redirect, 'manual', 'redirect não é seguido p/ dentro');
    // inscrição nova com endpoint interno nem entra no banco; ver/remover não são barrados
    const conta = fs.readFileSync(path.join(__dirname, '..', 'api', 'conta.js'), 'utf8');
    assert.ok(conta.includes("if (!(await urlPublica(endpoint))) return send(res, 400, { erro: 'inscricao_invalida' });"),
      'push_inscrever confere endpoint público');
    console.log('push-endpoint-publico.test.js: OK');
  } finally { global.fetch = fetchReal; }
})().catch((e) => { console.error(e); process.exit(1); });

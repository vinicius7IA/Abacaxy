// Monitor de uptime: saudável não alerta; 503 e queda de rede alertam no webhook.
'use strict';
const assert = require('node:assert');
const { verificar } = require('../scripts/monitorar-saude.js');

function fakeFetch(respostas) {
  const chamadas = [];
  const fn = async (url, opts) => {
    chamadas.push({ url, opts });
    const r = respostas.shift();
    if (r instanceof Error) throw r;
    return { status: r.status, ok: r.status >= 200 && r.status < 300, json: async () => r.corpo };
  };
  fn.chamadas = chamadas;
  return fn;
}

(async () => {
  // saudável: 200 + ok:true, nenhum alerta
  let f = fakeFetch([{ status: 200, corpo: { ok: true, banco: 'ok', versao: 'abc' } }]);
  let r = await verificar({ url: 'https://x/health', webhook: 'https://hook', fetchImpl: f });
  assert.strictEqual(r.saudavel, true);
  assert.strictEqual(f.chamadas.length, 1);

  // banco fora: 503 alerta com o estado no texto
  f = fakeFetch([
    { status: 503, corpo: { ok: false, banco: 'erro', versao: 'abc' } },
    { status: 200, corpo: {} },
  ]);
  r = await verificar({ url: 'https://x/health', webhook: 'https://hook', fetchImpl: f });
  assert.strictEqual(r.saudavel, false);
  assert.strictEqual(r.alerta, 'enviado');
  assert.strictEqual(f.chamadas.length, 2);
  assert.match(JSON.parse(f.chamadas[1].opts.body).texto, /503.*banco: erro/);

  // queda de rede: alerta também; sem webhook, só reporta
  f = fakeFetch([new Error('ECONNREFUSED')]);
  r = await verificar({ url: 'https://x/health', webhook: '', fetchImpl: f });
  assert.strictEqual(r.saudavel, false);
  assert.strictEqual(r.status, 0);
  assert.match(r.erro, /ECONNREFUSED/);

  // 200 com ok:false NÃO é saudável (corpo manda junto do status)
  f = fakeFetch([{ status: 200, corpo: { ok: false, banco: 'erro' } }, { status: 200, corpo: {} }]);
  r = await verificar({ url: 'https://x/health', webhook: 'https://hook', fetchImpl: f });
  assert.strictEqual(r.saudavel, false);
  assert.strictEqual(r.alerta, 'enviado');

  // banco restrito (402 egress): alerta diz a correção certa, não "verifique" genérico
  f = fakeFetch([
    { status: 503, corpo: { ok: false, banco: 'restrito', versao: 'abc' } },
    { status: 200, corpo: {} },
  ]);
  r = await verificar({ url: 'https://x/health', webhook: 'https://hook', fetchImpl: f });
  assert.strictEqual(r.saudavel, false);
  assert.match(JSON.parse(f.chamadas[1].opts.body).texto, /restrito por egress.*upgrade.*spend cap/);

  console.log('monitorar-saude.test.js OK');
})().catch((e) => { console.error(e); process.exit(1); });

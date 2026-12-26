// Resposta da InfinitePay com teto de 1 MB antes da memoria: content-length
// grande recusa sem baixar, fluxo corta ao passar do teto e vira 502 (nunca
// libera acesso com resposta anomala). JSON normal segue igual. Sem rede.
const assert = require('assert');
const { chamarInfinitePay } = require('../api/_pagamento');
const fluxo = (pedacos) => { let i = 0; return { getReader: () => ({ read: async () => (i < pedacos.length ? { done: false, value: pedacos[i++] } : { done: true }), cancel: async () => {} }) }; };
(async () => { const fetchReal = global.fetch; try {
  // 1) JSON normal
  global.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: fluxo([Buffer.from('{"paid":true,"amount":99700}')]) });
  assert.deepStrictEqual(await chamarInfinitePay('/payment_check', {}), { paid: true, amount: 99700 });
  // 2) content-length acima do teto: recusa sem ler o corpo, erro 502
  let leu = false;
  global.fetch = async () => ({ ok: true, status: 200, headers: { get: () => String(1024 * 1024 + 1) }, body: null, text: async () => { leu = true; return '{}'; } });
  await assert.rejects(() => chamarInfinitePay('/payment_check', {}), (e) => e.status === 502 && /resposta_grande/.test(e.message));
  assert.strictEqual(leu, false, 'nao baixou');
  // 3) fluxo sem content-length cortando ao passar do teto
  const pedaco = new Uint8Array(512 * 1024).fill(97);
  global.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: fluxo([pedaco, pedaco, pedaco]) });
  await assert.rejects(() => chamarInfinitePay('/links', {}), (e) => e.status === 502 && /resposta_grande/.test(e.message));
  console.log('pagamento-resposta-limite OK');
} finally { global.fetch = fetchReal; } })().catch((e) => { console.error(e); process.exit(1); });

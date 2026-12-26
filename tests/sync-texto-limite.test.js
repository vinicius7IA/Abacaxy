// Sync do YouTube: texto baixado tem teto de memoria (8 MB) antes de carregar
// tudo — content-length grande recusa sem baixar, fluxo corta ao passar do
// teto e 413 nao entra no retry de falha passageira. Sem rede.
const assert = require('assert');
process.env.SUPABASE_URL = 'https://exemplo.supabase.co'; process.env.SUPABASE_ANON_KEY = 'anon'; process.env.ABACAXI_API_KEY = 'chave';
delete require.cache[require.resolve('../api/_lib')]; delete require.cache[require.resolve('../api/sync')];
const sync = require('../api/sync');
const fluxo = (pedacos) => { let i = 0; return { getReader: () => ({ read: async () => (i < pedacos.length ? { done: false, value: pedacos[i++] } : { done: true }), cancel: async () => {} }) }; };
(async () => { const fetchReal = global.fetch; try {
  const LIM = sync.LIMITE_TEXTO;
  // 1) content-length acima do teto: recusa sem ler o corpo
  let leu = false;
  await assert.rejects(() => sync.lerTextoLimitado({ headers: { get: () => String(LIM + 1) }, body: null, text: async () => { leu = true; return 'x'; } }), /grande demais/);
  assert.strictEqual(leu, false, 'nao baixou');
  // 2) fluxo sem content-length cortando ao passar do teto
  const pedaco = new Uint8Array(1024 * 1024).fill(97);
  await assert.rejects(() => sync.lerTextoLimitado({ headers: { get: () => null }, body: fluxo(Array(9).fill(pedaco)) }), /grande demais/);
  // 3) fluxo normal entrega o texto inteiro
  const ok = await sync.lerTextoLimitado({ headers: { get: () => null }, body: fluxo([Buffer.from('<feed>'), Buffer.from('</feed>')]) });
  assert.strictEqual(ok, '<feed></feed>');
  // 4) baixar com resposta grande: 413 definitivo, sem retry
  let n = 0;
  global.fetch = async () => { n++; return { ok: true, status: 200, headers: { get: () => String(LIM + 1) }, body: null, text: async () => 'x' }; };
  await assert.rejects(() => sync.baixar('https://www.youtube.com/feeds/videos.xml?channel_id=UCx'), /grande demais/);
  assert.strictEqual(n, 1, '413 nao repete');
  console.log('sync-texto-limite OK');
} finally { global.fetch = fetchReal; } })().catch((e) => { console.error(e); process.exit(1); });

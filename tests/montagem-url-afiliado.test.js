// Anomalia 13/12: montagem.url guardava link Shopee em 12 cartões da Prima
// (+ shorts) — "montagem pronta" apontando para a loja. Etapa de arquivo
// recusa link de afiliado/loja; etapa afiliado segue aceitando.
const assert = require('assert');
const { validarUrlEtapa } = require('../api/mcp.js');

for (const etapa of ['capa', 'thumbnail', 'audio', 'montagem']) {
  assert.throws(() => validarUrlEtapa(etapa, 'https://s.shopee.com.br/6VQ9e4fKR2'), /link de afiliado\/loja/, etapa + ' recusa Shopee');
  assert.throws(() => validarUrlEtapa(etapa, 'https://www.amazon.com.br/dp/B0XXXX'), /link de afiliado\/loja/, etapa + ' recusa Amazon');
}
assert.strictEqual(validarUrlEtapa('afiliado', 'https://s.shopee.com.br/6VQ9e4fKR2'), 'https://s.shopee.com.br/6VQ9e4fKR2', 'afiliado aceita Shopee');
assert.strictEqual(validarUrlEtapa('montagem', 'https://youtu.be/abc123'), 'https://youtu.be/abc123', 'montagem aceita YouTube');
assert.strictEqual(validarUrlEtapa('montagem', 'https://mttpfbxnlsfqvbfiilin.supabase.co/storage/v1/object/public/abacaxy-midia/x.mp4').includes('supabase.co'), true, 'montagem aceita Supabase');
assert.strictEqual(validarUrlEtapa('montagem', null), null, 'sem url segue null');
assert.strictEqual(validarUrlEtapa('descricao', 'https://s.shopee.com.br/x'), 'https://s.shopee.com.br/x', 'descricao não é etapa de arquivo');
assert.throws(() => validarUrlEtapa('montagem', 'http://exemplo.com/x.mp4'), /https/, 'http recusado');
assert.throws(() => validarUrlEtapa('montagem', 'não-é-url'), /inválida/, 'lixo recusado');

console.log('montagem-url-afiliado OK');

// Teto de 10 MB da imagem vale ANTES de carregar tudo na memória: base64 gigante é
// recusado sem decodificar, content-length acima do teto recusa sem baixar, e o
// download em fluxo corta ao passar do teto mesmo sem content-length (ou mentindo).
// Antes, o limite só era conferido depois de decodificar/baixar o arquivo inteiro.
const assert = require('assert');
process.env.SUPABASE_URL = 'https://exemplo.supabase.co'; process.env.SUPABASE_ANON_KEY = 'anon'; process.env.ABACAXI_API_KEY = 'chave';
const lib = require('../api/_lib');
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(100)]);
const fluxo = (pedacos) => { let i = 0; return { getReader: () => ({ read: async () => (i < pedacos.length ? { done: false, value: pedacos[i++] } : { done: true }), cancel: async () => {} }) }; };
(async () => {
  const fetchReal = global.fetch; try {
    // base64 acima do teto: 413 sem precisar decodificar
    await assert.rejects(() => lib.salvarImagem({ video_id: 'ep1', campo: 'thumb_url', image_base64: 'A'.repeat(14 * 1024 * 1024) }), /maior que 10 MB/);
    // content-length declarado acima do teto: 413 sem ler o corpo
    global.fetch = async () => ({ ok: true, status: 200, headers: { get: (h) => (h === 'content-length' ? String(50 * 1024 * 1024) : null) }, body: fluxo([PNG]) });
    await assert.rejects(() => lib.salvarImagem({ video_id: 'ep1', campo: 'thumb_url', image_url: 'https://8.8.8.8/img.png' }), /maior que 10 MB/);
    // sem content-length, fluxo passa do teto no meio: corta e recusa
    const pedaco = Buffer.alloc(6 * 1024 * 1024);
    global.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, body: fluxo([PNG, pedaco, pedaco]) });
    await assert.rejects(() => lib.salvarImagem({ video_id: 'ep1', campo: 'thumb_url', image_url: 'https://8.8.8.8/img.png' }), /maior que 10 MB/);
    // imagem normal em fluxo segue funcionando (Storage + registro mockados)
    const chamadas = [];
    global.fetch = async (url) => {
      chamadas.push(String(url));
      if (String(url).includes('/storage/')) return { ok: true, status: 200, headers: { get: () => null }, text: async () => '{}' };
      if (String(url).includes('/rpc/')) return { ok: true, status: 200, headers: { get: () => null }, text: async () => '{"ok":true}' };
      return { ok: true, status: 200, headers: { get: () => null }, body: fluxo([PNG.subarray(0, 50), PNG.subarray(50)]) };
    };
    const r = await lib.salvarImagem({ video_id: 'ep1', campo: 'thumb_url', image_url: 'https://8.8.8.8/img.png' }, 'teste');
    assert.strictEqual(r.ok, true); assert.strictEqual(r.mime, 'image/png'); assert.strictEqual(r.bytes, PNG.length);
    assert.strictEqual(chamadas.length, 3, 'baixou, gravou no Storage e registrou');
    console.log('imagem-limite.test.js: OK');
  } finally { global.fetch = fetchReal; }
})().catch((e) => { console.error(e); process.exit(1); });

// Sync do YouTube: checar o carimbo de 15 min nao pode custar a leitura geral
// (raiz do 57014) e 503 passageiro do feed repete uma vez. Sem rede.
const assert = require('assert'); const fs = require('fs'); const path = require('path');
process.env.SUPABASE_URL = 'https://exemplo.supabase.co'; process.env.SUPABASE_ANON_KEY = 'anon'; process.env.ABACAXI_API_KEY = 'chave';
const resp = (c, ok = true, st = 200) => ({ ok, status: st, text: async () => typeof c === 'string' ? c : JSON.stringify(c) });
(async () => { const fetchReal = global.fetch; try {
  // 1) sincronizado ha pouco: so pede o dataset canais, nao episodios nem YouTube
  const pedidos = [];
  global.fetch = async (url, opt) => {
    pedidos.push([url, opt && opt.body ? JSON.parse(opt.body) : null]);
    if (url.includes('youtube.com')) throw new Error('nao devia ler o YouTube');
    return resp({ datasets: { canais: { payload: { canais: [{ id: 'dobra', channel_id: 'UCx', metricas: { sincronizado_em: new Date().toISOString() } }] } } } });
  };
  delete require.cache[require.resolve('../api/_lib')]; delete require.cache[require.resolve('../api/sync')];
  const sync = require('../api/sync');
  const r = await sync.executarSync('teste', {});
  assert.strictEqual(r.corpo.pulado, true);
  assert.strictEqual(pedidos.length, 1, 'uma leitura so p/ decidir pular');
  assert.ok(pedidos[0][0].endsWith('/rpc/abacaxi_read_parcial'));
  assert.deepStrictEqual(pedidos[0][1].p_datasets, ['canais'], 'sem episodios na checagem');
  // 2) baixar: 503 passageiro repete e entrega; 404 nao repete
  let n = 0; global.fetch = async () => (++n === 1 ? resp('fora', false, 503) : resp('<feed/>'));
  assert.strictEqual(await sync.baixar('https://www.youtube.com/feeds/videos.xml?channel_id=UCx'), '<feed/>');
  assert.strictEqual(n, 2, 'repetiu uma vez');
  n = 0; global.fetch = async () => { n++; return resp('sumiu', false, 404); };
  await assert.rejects(() => sync.baixar('https://www.youtube.com/feeds/videos.xml?channel_id=UCx'), /404/);
  assert.strictEqual(n, 1, 'erro definitivo nao repete');
  // 3) fonte: sync nao usa mais a leitura geral direto
  const fonte = fs.readFileSync(path.join(__dirname, '../api/sync.js'), 'utf8');
  assert.ok(!fonte.includes("rpc('abacaxi_read'"), 'sem leitura geral no sync');
  assert.ok(fonte.includes("lerParcial(['canais'])") && fonte.includes("lerParcial(['episodios'])"));
  console.log('sync-leitura-leve OK');
} finally { global.fetch = fetchReal; } })().catch((e) => { console.error(e); process.exit(1); });

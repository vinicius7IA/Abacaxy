// Sync do YouTube: baixar so segue redirect p/ https em youtube.com.
// Antes redirect:'follow' ia p/ qualquer destino da resposta.
const assert = require('assert');
process.env.SUPABASE_URL = 'https://exemplo.supabase.co'; process.env.SUPABASE_ANON_KEY = 'anon'; process.env.ABACAXI_API_KEY = 'chave';
delete require.cache[require.resolve('../api/_lib')]; delete require.cache[require.resolve('../api/sync')];
const sync = require('../api/sync');
assert.ok(sync.destinoSync('https://www.youtube.com/feeds/videos.xml?channel_id=UCx'));
assert.ok(sync.destinoSync('https://consent.youtube.com/m?continue=x'));
for (const u of ['https://127.0.0.1/', 'https://169.254.169.254/latest/meta-data/',
  'https://evilyoutube.com/', 'https://youtube.com.evil.com/', 'https://youtu.be/abc',
  'http://www.youtube.com/', 'https://usuario:senha@www.youtube.com/', '', null, 'lixo'])
  assert.strictEqual(sync.destinoSync(u), null, String(u));
(async () => { const fetchReal = global.fetch; try {
  const resp = (status, loc, texto) => ({ ok: status === 200, status,
    headers: { get: (h) => (h === 'location' ? loc : null) },
    body: { cancel: async () => {} }, text: async () => texto || '' });
  // redirect interno legitimo (relativo) e seguido
  let urls = [];
  global.fetch = async (u) => { urls.push(u); return urls.length === 1 ? resp(302, '/channel/UCx') : resp(200, null, '<feed/>'); };
  assert.strictEqual(await sync.baixar('https://www.youtube.com/feeds/videos.xml?channel_id=UCx'), '<feed/>');
  assert.strictEqual(urls[1], 'https://www.youtube.com/channel/UCx');
  // redirect p/ fora: recusa sem buscar o destino
  urls = [];
  global.fetch = async (u) => { urls.push(u); return resp(302, 'https://169.254.169.254/latest/meta-data/'); };
  await assert.rejects(() => sync.baixar('https://www.youtube.com/channel/UCx'), /destino nao conferido/);
  assert.strictEqual(urls.length, 1, 'nao buscou o destino interno');
  console.log('sync-destino OK');
} finally { global.fetch = fetchReal; } })().catch((e) => { console.error(e); process.exit(1); });

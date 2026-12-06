// Semeia data/*.json (+ snapshots de data/historico) no Supabase via RPC. Uso:
//   SUPABASE_URL=... SUPABASE_ANON_KEY=... ABACAXI_API_KEY=... node scripts/seed-supabase.js
// Idempotente: datasets são upsert. Snapshots históricos entram só se ainda não existirem.
const fs = require('fs'), path = require('path');
const { SUPABASE_URL, SUPABASE_ANON_KEY, ABACAXI_API_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !ABACAXI_API_KEY) { console.error('Faltam variáveis de ambiente.'); process.exit(1); }
async function rpc(fn, args) {
  const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY }, body: JSON.stringify({ p_key: ABACAXI_API_KEY, ...args }) });
  const t = await r.text(); if (!r.ok) throw new Error(fn + ' ' + r.status + ' ' + t.slice(0, 300)); return t ? JSON.parse(t) : null;
}
(async () => {
  const dir = path.join(__dirname, '..', 'data');
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
    const name = f.replace('.json', '');
    await rpc('abacaxi_put_dataset', { p_name: name, p_payload: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), p_fonte: 'seed:data/' + f });
    console.log('dataset', name);
  }
})().catch(e => { console.error(e.message); process.exit(1); });

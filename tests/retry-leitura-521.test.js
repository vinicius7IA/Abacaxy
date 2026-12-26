// Erro transitorio de borda do Supabase (521/502/503/504, visto em 23/12) e falha de rede:
// so LEITURA (abacaxi_read/abacaxi_read_parcial, idempotente) repete. Escrita com 5xx/rede
// pode ter aplicado no banco antes de cair: repetir duplicaria o efeito, entao nao repete.
const assert = require('assert');
process.env.SUPABASE_URL='https://exemplo.supabase.co'; process.env.SUPABASE_ANON_KEY='anon'; process.env.ABACAXI_API_KEY='chave-teste';
const recarregar=()=>{delete require.cache[require.resolve('../api/_lib')];return require('../api/_lib');};
const resp=(c,ok=true,st=200)=>({ok,status:st,text:async()=>typeof c==='string'?c:JSON.stringify(c)});
(async()=>{ const fetchReal=global.fetch; try{
  // 1) leitura parcial com 521 depois ok: repete e devolve
  let n=0; global.fetch=async()=>{n++; return n===1?resp('<html>521</html>',false,521):resp({datasets:{canais:{payload:{canais:[]}}}});};
  const lib=recarregar(); const r=await lib.lerParcial(['canais']);
  assert.strictEqual(n,2,'521 em leitura repete uma vez'); assert.deepStrictEqual(r.datasets.canais.payload.canais,[]);
  // 2) leitura geral com falha de rede depois ok: repete
  let m=0; global.fetch=async()=>{m++; if(m===1) throw new Error('fetch failed'); return resp({datasets:{}});};
  const lib2=recarregar(); await lib2.rpc('abacaxi_read',{}); assert.strictEqual(m,2,'rede em leitura repete');
  // 3) escrita com 521 NAO repete (pode ter aplicado)
  let k=0; global.fetch=async()=>{k++; return resp('<html>521</html>',false,521);};
  const lib3=recarregar(); await assert.rejects(()=>lib3.rpc('abacaxi_ingest',{p_tipo:'atividade',p_payload:{}}),/supabase_521/);
  assert.strictEqual(k,1,'escrita com 521 nao repete');
  // 4) escrita com falha de rede NAO repete
  let j=0; global.fetch=async()=>{j++; throw new Error('fetch failed');};
  const lib4=recarregar(); await assert.rejects(()=>lib4.rpc('abacaxi_ingest',{p_tipo:'atividade',p_payload:{}}),/fetch failed/);
  assert.strictEqual(j,1,'escrita com rede nao repete');
  // 5) leitura com 500 de verdade (nao transitorio de borda) nao repete
  let q=0; global.fetch=async()=>{q++; return resp('erro qualquer',false,500);};
  const lib5=recarregar(); await assert.rejects(()=>lib5.lerParcial(['canais']),/supabase_500/);
  assert.strictEqual(q,1,'500 nao vira retry');
  // 6) leitura so com 521: para em 3 tentativas, nao entra em loop
  let z=0; global.fetch=async()=>{z++; return resp('<html>521</html>',false,521);};
  const lib6=recarregar(); await assert.rejects(()=>lib6.lerParcial(['canais']),/supabase_521/);
  assert.strictEqual(z,3,'teto de 3 tentativas');
  console.log('retry-leitura-521.test.js: OK');
}finally{global.fetch=fetchReal;}})().catch(e=>{console.error(e);process.exit(1);});

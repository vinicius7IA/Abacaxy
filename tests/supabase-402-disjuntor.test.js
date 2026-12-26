// Disjuntor do 402 (Supabase restrito por egress, 24/12): apos um 402, as
// proximas chamadas falham rapido por 60 s SEM fetch novo (cada agente/polling
// nao bate no banco restrito a cada poucos segundos), com a mesma mensagem
// supabase_402. Passado o prazo (aqui via limparDisjuntorSupabase), volta a
// testar de verdade — se o dono destravou, o painel volta sozinho.
const assert = require('assert');
process.env.SUPABASE_URL='https://exemplo.supabase.co'; process.env.SUPABASE_ANON_KEY='anon'; process.env.ABACAXI_API_KEY='chave';
const recarregar=()=>{delete require.cache[require.resolve('../api/_lib')];return require('../api/_lib');};
const resp=(c,ok=true,st=200)=>({ok,status:st,headers:{get:()=>null},text:async()=>typeof c==='string'?c:JSON.stringify(c)});
(async()=>{ const fetchReal=global.fetch; try{
  // 1) 402 abre o disjuntor: leitura e escrita seguintes nao fazem fetch
  let n=0; global.fetch=async()=>{n++; return resp('{"message":"exceed_egress_quota"}',false,402);};
  const lib=recarregar();
  await assert.rejects(()=>lib.lerParcial(['canais']),/supabase_402/);
  assert.strictEqual(n,1,'primeira chamada bate no banco');
  await assert.rejects(()=>lib.lerParcial(['canais']),/supabase_402.*disjuntor/);
  await assert.rejects(()=>lib.rpc('abacaxi_ingest',{p_tipo:'atividade',p_payload:{}}),/supabase_402.*disjuntor/);
  assert.strictEqual(n,1,'disjuntor aberto: nenhum fetch novo (leitura nem escrita)');
  // 2) prazo vencido/limpo: volta a testar e, destravado, funciona
  lib.limparDisjuntorSupabase();
  global.fetch=async()=>{n++; return resp({datasets:{canais:{payload:{canais:[]}}}});};
  const r=await lib.lerParcial(['canais']);
  assert.strictEqual(n,2,'apos o prazo, testa de verdade');
  assert.deepStrictEqual(r.datasets.canais.payload.canais,[]);
  // 3) erro comum (500) NAO abre disjuntor
  let m=0; global.fetch=async()=>{m++; return m===1?resp('erro',false,500):resp({datasets:{}});};
  const lib2=recarregar();
  await assert.rejects(()=>lib2.lerParcial(['canais']),/supabase_500/);
  await lib2.lerParcial(['canais']);
  assert.strictEqual(m,2,'500 nao abre disjuntor');
  console.log('supabase-402-disjuntor.test.js: OK');
}finally{global.fetch=fetchReal;}})().catch(e=>{console.error(e);process.exit(1);});

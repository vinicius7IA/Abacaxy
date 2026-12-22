// Leitura filtrada (migration 057): lerParcial pede so os datasets/secoes usados; sem a migration,
// cai para a leitura geral; cache por conjunto, invalidado em escrita. Sem rede.
const assert = require('assert'); const fs = require('fs'); const path = require('path');
process.env.SUPABASE_URL='https://exemplo.supabase.co'; process.env.SUPABASE_ANON_KEY='anon'; process.env.ABACAXI_API_KEY='chave';
const recarregar=()=>{delete require.cache[require.resolve('../api/_lib')];return require('../api/_lib');};
const resp=(c,ok=true,st=200)=>({ok,status:st,text:async()=>typeof c==='string'?c:JSON.stringify(c)});
(async()=>{ const fetchReal=global.fetch; try{
  // 1) parcial ok: corpo leva p_datasets/p_secoes ordenados; 2a chamada igual = cache; escrita invalida
  let chamadas=[]; global.fetch=async(url,opt)=>{chamadas.push([url,JSON.parse(opt.body)]);return resp({datasets:{canais:{payload:{canais:[]}}},servidor_agora:'x'});};
  const lib=recarregar();
  await lib.lerParcial(['metricas','canais'],['atividades']); await lib.lerParcial(['canais','metricas'],['atividades']);
  assert.strictEqual(chamadas.length,1,'mesmo conjunto (ordem nao importa) = cache');
  assert.ok(chamadas[0][0].endsWith('/rpc/abacaxi_read_parcial'));
  assert.deepStrictEqual(chamadas[0][1].p_datasets,['canais','metricas']); assert.deepStrictEqual(chamadas[0][1].p_secoes,['atividades']);
  await lib.rpc('abacaxi_ingest',{p_tipo:'atividade',p_payload:{}}); await lib.lerParcial(['canais','metricas'],['atividades']);
  assert.strictEqual(chamadas.length,3,'escrita invalida o cache parcial');
  // 2) sem migration (PGRST202): cai para abacaxi_read geral, mesma forma
  const lib2=recarregar(); let urls=[]; global.fetch=async(url)=>{urls.push(url);return url.includes('parcial')?resp('{"code":"PGRST202","message":"Could not find the function public.abacaxi_read_parcial"}',false,404):resp({datasets:{},atividades:[]});};
  const r=await lib2.lerParcial(['canais']); assert.deepStrictEqual(r.atividades,[]); assert.strictEqual(urls.length,2); assert.ok(urls[1].endsWith('/rpc/abacaxi_read'));
  // 3) erro de verdade nao vira fallback silencioso
  const lib3=recarregar(); global.fetch=async()=>resp('erro qualquer',false,500);
  await assert.rejects(()=>lib3.lerParcial(['canais']),/supabase_500/);
  // 4) migration: so monta o pedido, check_key, reversivel; mcp usa parcial nas leituras de um dataset
  const mig=fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261221000057_leitura_parcial.sql'),'utf8');
  assert.ok(mig.includes('where name = any(p_datasets)')&&mig.includes('private.check_key')&&mig.includes('drop function'));
  const mcp=fs.readFileSync(path.join(__dirname,'../api/mcp.js'),'utf8');
  assert.ok((mcp.match(/lerParcial\(/g)||[]).length>=9,'ferramentas de leitura usam parcial');
  console.log('leitura-parcial.test.js: OK');
}finally{global.fetch=fetchReal;}})().catch(e=>{console.error(e);process.exit(1);});

// Leitura pura (historico, logs, conversa, buscar...) repete em 521/rede e NAO invalida
// o cache de leitura; escrita invalida; log/contador (mcp_log, limite) nao invalida nem
// repete. Antes, qualquer rpc fora de read/parcial invalidava o cache de 20 s — inclusive
// o abacaxi_mcp_log de toda chamada MCP — e a leitura pesada voltava ao banco a cada rajada.
const assert = require('assert');
process.env.SUPABASE_URL='https://exemplo.supabase.co'; process.env.SUPABASE_ANON_KEY='anon'; process.env.ABACAXI_API_KEY='chave';
const recarregar=()=>{delete require.cache[require.resolve('../api/_lib')];return require('../api/_lib');};
const resp=(c,ok=true,st=200)=>({ok,status:st,text:async()=>typeof c==='string'?c:JSON.stringify(c)});
(async()=>{ const fetchReal=global.fetch; try{
  const lib=recarregar();
  // classificacao
  assert.strictEqual(lib.ehLeituraPura('abacaxi_video_historico',{p_video:'x'}),true);
  assert.strictEqual(lib.ehLeituraPura('abacaxi_painel_usuario',{p_payload:{op:'buscar'}}),true);
  assert.strictEqual(lib.ehLeituraPura('abacaxi_painel_usuario',{p_payload:{op:'criar'}}),false);
  assert.strictEqual(lib.ehLeituraPura('abacaxi_caxy_notif',{p_payload:{op:'pegar'}}),false,'pegar desenfileira: nao e leitura');
  assert.strictEqual(lib.ehLeituraPura('abacaxi_reuniao',{p_payload:{acao:'ver'}}),true);
  assert.strictEqual(lib.ehLeituraPura('abacaxi_reuniao',{p_payload:{acao:'falar'}}),false);
  assert.strictEqual(lib.ehLeituraPura('abacaxi_ingest',{p_tipo:'atividade'}),false);
  assert.strictEqual(lib.ehLeituraPura('abacaxi_mcp_log',{}),false);
  assert.strictEqual(lib.ehLeituraPura('abacaxi_inbox',{p_agente:'x'}),true,'inbox e leitura: todo agente chama no inicio');
  // auditoria completa: toda RPC chamada em api/ esta classificada (pura, op de leitura,
  // sem-invalidar ou escrita conhecida) — RPC nova sem classificacao quebra aqui, nao em producao
  const fs=require('fs'),path=require('path');
  const ESCRITAS=new Set(['abacaxi_admin_compradores','abacaxi_admin_plano','abacaxi_agente_editar','abacaxi_agente_msg','abacaxi_assumir_cargo','abacaxi_chat_arquivar','abacaxi_chat_salvar','abacaxi_cli_conexao','abacaxi_cli_equipe','abacaxi_cli_evento','abacaxi_cli_excluir','abacaxi_cli_mcp','abacaxi_cli_perfil','abacaxi_cli_primeiro_acesso','abacaxi_cli_trocar_senha','abacaxi_cli_video_salvar','abacaxi_create_canal','abacaxi_evento','abacaxi_fin_lancar','abacaxi_fin_remover','abacaxi_ingest','abacaxi_pagamento_evento','abacaxi_pedido_criar','abacaxi_pedido_link','abacaxi_pedido_pago','abacaxi_pedido_status','abacaxi_pop_salvar','abacaxi_problema','abacaxi_put_dataset','abacaxi_redes_sociais','abacaxi_relatorio_daily','abacaxi_rotina_entregar','abacaxi_sync_youtube','abacaxi_tarefa_atualizar','abacaxi_tarefa_criar','abacaxi_update_canal','abacaxi_upsert_video','abacaxi_video_arquivar','abacaxi_video_comentar','abacaxi_video_etapa','abacaxi_video_fase','abacaxi_video_ja_publico','abacaxi_video_producao','abacaxi_websub']);
  const COM_OP=new Set(['abacaxi_painel_usuario','abacaxi_caxy_notif','abacaxi_push','abacaxi_passkey','abacaxi_totp','abacaxi_itens','abacaxi_reuniao','abacaxi_limite','abacaxi_login_limite','abacaxi_mcp_log']);
  const rpcsChamadas=new Set();
  for(const f of fs.readdirSync(path.join(__dirname,'..','api')).filter((x)=>x.endsWith('.js'))){
    const src=fs.readFileSync(path.join(__dirname,'..','api',f),'utf8');
    for(const m of src.matchAll(/rpc\('([a-z_]+)'/g)) rpcsChamadas.add(m[1]);
  }
  for(const fn of rpcsChamadas) assert.ok(lib.ehLeituraPura(fn,{})||ESCRITAS.has(fn)||COM_OP.has(fn),'RPC sem classificacao de leitura/escrita: '+fn);
  // historico com 521 depois ok: repete
  let n=0; global.fetch=async()=>{n++; return n===1?resp('<html>521</html>',false,521):resp([{evento:'x'}]);};
  const h=await lib.rpc('abacaxi_video_historico',{p_video:'ep1'});
  assert.strictEqual(n,2,'521 em historico repete'); assert.deepStrictEqual(h,[{evento:'x'}]);
  // cache: leitura geral popula; historico e mcp_log nao invalidam; escrita invalida
  const lib2=recarregar(); const chamadas=[];
  global.fetch=async(url)=>{ const fn=String(url).split('/rpc/')[1]; chamadas.push(fn); return resp(fn==='abacaxi_read'?{datasets:{canais:{payload:{canais:[1]}}}}:{ok:true}); };
  await lib2.rpc('abacaxi_read',{});
  await lib2.rpc('abacaxi_video_historico',{p_video:'ep1'});
  await lib2.rpc('abacaxi_mcp_log',{p_ferramenta:'x',p_agente:'y'});
  await lib2.rpc('abacaxi_read',{});
  assert.deepStrictEqual(chamadas,['abacaxi_read','abacaxi_video_historico','abacaxi_mcp_log'],'leitura pura e log nao invalidam o cache');
  await lib2.rpc('abacaxi_ingest',{p_tipo:'atividade',p_payload:{}});
  await lib2.rpc('abacaxi_read',{});
  assert.strictEqual(chamadas.filter((c)=>c==='abacaxi_read').length,2,'escrita invalida o cache');
  // mcp_log com 521 nao repete (duplicaria o log)
  let k=0; global.fetch=async()=>{k++; return resp('<html>521</html>',false,521);};
  const lib3=recarregar();
  await assert.rejects(()=>lib3.rpc('abacaxi_mcp_log',{p_ferramenta:'x'}),/supabase_521/);
  assert.strictEqual(k,1,'mcp_log com 521 nao repete');
  console.log('leitura-pura-cache.test.js: OK');
}finally{global.fetch=fetchReal;}})().catch(e=>{console.error(e);process.exit(1);});

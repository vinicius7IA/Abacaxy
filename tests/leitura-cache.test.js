// Testes do cache da leitura geral (abacaxi_read) e do retry do 57014 em api/_lib.js (sem rede):
// node tests/leitura-cache.test.js
// Contexto: em 17/12 as leituras pesadas do MCP voltaram a falhar com 57014 (statement timeout de 8s no
// banco). A janela antiga de retry (5,5s) era menor que o timeout do banco — o retry nunca disparava.
const assert = require('assert');

process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_ANON_KEY = 'anon-teste';
process.env.ABACAXI_API_KEY = 'chave-teste';

function recarregarLib() {
  delete require.cache[require.resolve('../api/_lib')];
  return require('../api/_lib');
}
const resposta = (corpo, ok = true, status = 200) => ({ ok, status, text: async () => (typeof corpo === 'string' ? corpo : JSON.stringify(corpo)) });
const TIMEOUT = '{"code":"57014","message":"canceling statement due to statement timeout"}';
const leituraOk = () => ({ datasets: { episodios: { payload: { episodios: [{ id: 'ep-teste' }] } } }, atividades: [] });

(async () => {
  const fetchReal = global.fetch;
  const agoraReal = Date.now;
  try {
    // 1) Rajada de leituras simultâneas vira UMA ida ao banco; hit de cache não volta ao banco;
    //    quem chama recebe cópia (mutar o retorno não suja o cache).
    let chamadas = 0;
    global.fetch = async () => { chamadas++; await new Promise((r) => setTimeout(r, 30)); return resposta(leituraOk()); };
    const lib = recarregarLib();
    const rajada = await Promise.all([lib.rpc('abacaxi_read', {}), lib.rpc('abacaxi_read', {}), lib.rpc('abacaxi_read', {}), lib.rpc('abacaxi_read', {}), lib.rpc('abacaxi_read', {})]);
    assert.strictEqual(chamadas, 1, 'rajada de 5 leituras deveria virar 1 chamada ao banco');
    rajada[0].datasets.episodios.payload.episodios.push({ id: 'mutado' });
    const hit = await lib.rpc('abacaxi_read', {});
    assert.strictEqual(chamadas, 1, 'hit de cache não deveria ir ao banco');
    assert.strictEqual(hit.datasets.episodios.payload.episodios.length, 1, 'mutação do chamador não pode vazar para o cache');
    assert.strictEqual(rajada[1].datasets.episodios.payload.episodios.length, 1, 'cada chamador recebe a própria cópia');

    // 2) Escrita qualquer invalida o cache na hora (leitura seguinte volta ao banco).
    await lib.rpc('abacaxi_ingest', { p_tipo: 'atividade', p_payload: {} });
    assert.strictEqual(chamadas, 2);
    await lib.rpc('abacaxi_read', {});
    assert.strictEqual(chamadas, 3, 'leitura após escrita não pode vir do cache');

    // 3) Retry do 57014: com o relógio avançando 9s por tentativa (timeout real do banco é 8s),
    //    a janela antiga de 5,5s desistia na 1ª; a nova (24s) tenta de novo e conclui na 3ª.
    const lib2 = recarregarLib();
    let relogio = 1000000, tentativas = 0;
    Date.now = () => relogio;
    global.fetch = async () => { tentativas++; relogio += 9000; return tentativas < 3 ? resposta(TIMEOUT, false, 500) : resposta(leituraOk()); };
    const depoisRetry = await lib2.rpc('abacaxi_read', {});
    assert.strictEqual(tentativas, 3, '57014 deveria ser tentado de novo até concluir');
    assert.strictEqual(depoisRetry.datasets.episodios.payload.episodios[0].id, 'ep-teste');
    Date.now = agoraReal;

    // 4) Erro que não é timeout NÃO repete.
    const lib3 = recarregarLib();
    let erros = 0;
    global.fetch = async () => { erros++; return resposta('erro qualquer', false, 500); };
    await assert.rejects(() => lib3.rpc('abacaxi_read', {}), /supabase_500/);
    assert.strictEqual(erros, 1, 'erro não-timeout não pode repetir');

    console.log('leitura-cache.test.js: OK');
  } finally {
    global.fetch = fetchReal;
    Date.now = agoraReal;
  }
})().catch((e) => { console.error(e); process.exit(1); });

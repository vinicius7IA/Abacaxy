// Paginação opt-in das leituras grandes (Semana 4): abacaxy_list_videos e abacaxy_production_queue.
// Sem limite/deslocamento a resposta é a de antes (lista inteira); com limite, fatia + total +
// proximo_deslocamento. Mock do _lib (sem rede/credencial): a leitura devolve 250 cartões falsos.
const assert = require('assert');

const EPISODIOS = Array.from({ length: 250 }, (_, i) => ({
  id: 'video-' + i, canal_id: i % 2 ? 'dobra' : 'prima-rica', numero: i, titulo: 'Vídeo ' + i,
  formato: 'longo', etapa: 7, etapa_label: 'Montagem', fase: 'montagem', producao: {}, metricas: {},
}));
const leitura = async () => ({
  datasets: { episodios: { payload: { episodios: EPISODIOS } } },
  atividades: [], problemas: [], financeiro: [],
});

function carregar() {
  const mock = (rel, exports) => { require.cache[require.resolve(rel)] = { exports }; };
  mock('../api/_lib', {
    env: (k) => (k === 'INGEST_TOKEN' ? 'token-de-teste' : ''),
    bearer: () => 'token-de-teste', safeEqual: (a, b) => a === b,
    rpc: async (fn) => (fn === 'abacaxi_read' ? leitura() : null), lerParcial: leitura,
    salvarImagem: async () => ({}), origem: () => 'teste', dentroDoLimite: async () => true,
    RESULTADOS_EXECUCAO: ['concluido'], erroResultadoExecucao: () => null,
  });
  mock('../api/_push', { despachar: async () => {} });
  mock('../api/_caxy', { despacharCaxy: async () => {} });
  mock('../api/sync', { executarSync: async () => ({ status: 200, corpo: {} }), ultimaSincronizacao: () => null });
  mock('../api/eventos', { renovarCanais: async () => ({ status: 200, corpo: {} }) });
  delete require.cache[require.resolve('../api/mcp')];
  return require('../api/mcp');
}

async function chamar(handler, nome, args) {
  const res = { headers: {}, statusCode: null, corpo: null,
    setHeader(k, v) { this.headers[k] = v; return this; },
    status(s) { this.statusCode = s; return this; },
    json(b) { this.corpo = b; return this; }, end() { return this; } };
  await handler({ method: 'POST', headers: {}, body: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: nome, arguments: args } } }, res);
  assert.strictEqual(res.statusCode, 200, nome + ' HTTP 200');
  const r = res.corpo.result;
  assert.ok(!r.isError, nome + ' sem isError: ' + JSON.stringify(r).slice(0, 200));
  return JSON.parse(r.content[0].text);
}

(async () => {
  const handler = carregar();

  // sem paginação: lista inteira, como antes (compatibilidade)
  const inteira = await chamar(handler, 'abacaxy_list_videos', { fase: 'montagem' });
  assert.ok(Array.isArray(inteira) && inteira.length === 250, 'sem limite devolve os 250');

  // páginas de 100: 100 + 100 + 50, sem repetir nem pular
  const ids = [];
  let deslocamento = 0, paginas = 0;
  while (deslocamento != null) {
    const pg = await chamar(handler, 'abacaxy_list_videos', { fase: 'montagem', limite: 100, deslocamento });
    assert.strictEqual(pg.total, 250); assert.strictEqual(pg.limite, 100);
    assert.strictEqual(pg.deslocamento, deslocamento);
    ids.push(...pg.videos.map((v) => v.id));
    deslocamento = pg.proximo_deslocamento; paginas++;
    assert.ok(paginas <= 5, 'paginação termina');
  }
  assert.strictEqual(paginas, 3);
  assert.deepStrictEqual(ids, EPISODIOS.map((e) => e.id), 'páginas cobrem tudo na ordem, sem duplicar');

  // filtro + paginação juntos; limite fora da faixa é preso em 1..500; deslocamento além do fim = vazio
  const dobra = await chamar(handler, 'abacaxy_list_videos', { canal_id: 'dobra', limite: 9999 });
  assert.strictEqual(dobra.total, 125); assert.strictEqual(dobra.limite, 500); assert.strictEqual(dobra.proximo_deslocamento, null);
  const alem = await chamar(handler, 'abacaxy_list_videos', { limite: 10, deslocamento: 9999 });
  assert.strictEqual(alem.videos.length, 0); assert.strictEqual(alem.proximo_deslocamento, null);

  // fila: sem limite, coluna inteira; com limite_por_coluna, corta e marca truncado (total real)
  const fila = await chamar(handler, 'abacaxy_production_queue', {});
  const montagem = fila.colunas.find((c) => c.fase === 'montagem');
  assert.strictEqual(montagem.total, 250); assert.strictEqual(montagem.videos.length, 250);
  assert.strictEqual(fila.limite_por_coluna, undefined, 'sem parâmetro, sem campo novo');
  const cortada = await chamar(handler, 'abacaxy_production_queue', { limite_por_coluna: 10 });
  const m2 = cortada.colunas.find((c) => c.fase === 'montagem');
  assert.strictEqual(m2.total, 250, 'total segue o número real');
  assert.strictEqual(m2.videos.length, 10); assert.strictEqual(m2.truncado, true);
  assert.strictEqual(cortada.producao.length, 10, 'grupo antigo também corta');
  assert.strictEqual(cortada.limite_por_coluna, 10);
  const vazia = cortada.colunas.find((c) => c.fase === 'pauta');
  assert.strictEqual(vazia.truncado, false);

  console.log('paginacao.test.js: OK');
})().catch((e) => { console.error(e); process.exit(1); });

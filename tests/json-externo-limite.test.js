// JSON de API externa (Muse, Google/YouTube, Shopee, Instagram, OAuth, chat)
// com teto antes da memoria: r.json() direto carregava a resposta inteira.
// lerJsonLimitado: normal parseia, invalido devolve null (como o catch antigo),
// grande demais lanca 413 sem baixar. Auditoria: nenhuma rota em api/ usa
// .json() direto. Sem rede.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { lerJsonLimitado } = require('../api/_lib');
const fluxo = (pedacos) => { let i = 0; return { getReader: () => ({ read: async () => (i < pedacos.length ? { done: false, value: pedacos[i++] } : { done: true }), cancel: async () => {} }) }; };
const resp = (corpo, declarado) => ({ headers: { get: () => (declarado == null ? null : String(declarado)) }, body: fluxo([Buffer.from(corpo)]) });
(async () => {
  assert.deepStrictEqual(await lerJsonLimitado(resp('{"id":"abc","n":1}'), 1024, 'teste'), { id: 'abc', n: 1 });
  assert.strictEqual(await lerJsonLimitado(resp('nao-json'), 1024, 'teste'), null, 'invalido vira null');
  assert.strictEqual(await lerJsonLimitado(resp(''), 1024, 'teste'), null, 'vazio vira null');
  // content-length acima do teto: recusa sem ler o corpo
  let leu = false;
  const grande = { headers: { get: () => '999999' }, body: null, text: async () => { leu = true; return '{}'; } };
  await assert.rejects(() => lerJsonLimitado(grande, 1024, 'resposta do YouTube'), (e) => e.status === 413 && /YouTube grande demais/.test(e.message));
  assert.strictEqual(leu, false, 'nao baixou');
  // fluxo sem content-length cortando ao passar do teto
  const pedaco = new Uint8Array(600).fill(97);
  const semDeclarado = { headers: { get: () => null }, body: fluxo([pedaco, pedaco]) };
  await assert.rejects(() => lerJsonLimitado(semDeclarado, 1024, 'teste'), (e) => e.status === 413);
  // auditoria estatica: .json() direto fora; lerJsonLimitado nas rotas externas
  const api = path.join(__dirname, '..', 'api');
  for (const f of fs.readdirSync(api).filter((x) => x.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(api, f), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
    assert.ok(!/\.json\(\)/.test(src), f + ' nao pode ler .json() sem teto');
  }
  for (const f of ['_producao.js', 'cliente.js', 'chat.js']) {
    assert.ok(fs.readFileSync(path.join(api, f), 'utf8').includes('lerJsonLimitado('), f + ' usa lerJsonLimitado');
  }
  console.log('json-externo-limite OK');
})().catch((e) => { console.error(e); process.exit(1); });

// /api/data (painel) nao pode custar a leitura geral (raiz do 57014): pede via lerParcial
// SO os datasets/secoes que o front consome. Este teste cobra a cobertura: todo dataset de
// ROUTE_DATA/data.* e toda secao lida em carregarDoBackend tem que estar nas listas do data.js,
// senao a tela quebra em silencio quando a migration 057 estiver aplicada.
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const raiz = path.join(__dirname, '..');
const dataJs = fs.readFileSync(path.join(raiz, 'api/data.js'), 'utf8');
assert.ok(!dataJs.includes("rpc('abacaxi_read'"), 'data.js sem leitura geral direta');
assert.ok(dataJs.includes('lerParcial(DATASETS_PAINEL, SECOES_PAINEL)'));
const handler = require('../api/data.js');
const datasets = new Set(handler.DATASETS_PAINEL), secoes = new Set(handler.SECOES_PAINEL);
assert.strictEqual(datasets.size, handler.DATASETS_PAINEL.length, 'sem dataset duplicado');
assert.strictEqual(secoes.size, handler.SECOES_PAINEL.length, 'sem secao duplicada');

const app = fs.readFileSync(path.join(raiz, 'assets/js/app.js'), 'utf8');
// datasets das rotas
const blocoRotas = app.match(/var ROUTE_DATA = \{([\s\S]*?)\n  \};/)[1];
for (const m of blocoRotas.matchAll(/'([a-z-]+)'/g)) {
  if (m[1].startsWith('/')) continue;
  assert.ok(datasets.has(m[1]), 'dataset de rota fora da leitura do painel: ' + m[1]);
}
// datasets via data.<nome> em todo o front
function* js(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) yield* js(p); else if (e.name.endsWith('.js')) yield p; } }
for (const arq of js(path.join(raiz, 'assets/js'))) {
  const fonte = fs.readFileSync(arq, 'utf8');
  for (const m of fonte.matchAll(/\bdata\.([a-z]+)\b/g)) {
    if (['size', 'split', 'value'].includes(m[1])) continue; // nao e dataset
    assert.ok(datasets.has(m[1]), 'data.' + m[1] + ' fora da leitura do painel (' + path.basename(arq) + ')');
  }
}
// secoes lidas de all.<secao> ao carregar do backend
for (const m of app.matchAll(/\ball\.([a-z_]+)\b/g)) {
  if (m[1] === 'datasets') continue;
  assert.ok(secoes.has(m[1]), 'secao all.' + m[1] + ' fora da leitura do painel');
}
// enxugar segue cortando texto longo da entrega
const d = { datasets: { episodios: { payload: { episodios: [{ producao: { roteiro: { texto: 'x'.repeat(900) } } }] } } } };
handler.enxugar(d);
assert.strictEqual(d.datasets.episodios.payload.episodios[0].producao.roteiro.texto.length, 600);
assert.strictEqual(d.datasets.episodios.payload.episodios[0].producao.roteiro.texto_tam, 900);
console.log('data-leitura-leve OK');

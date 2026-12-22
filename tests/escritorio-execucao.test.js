// Problema id7 (escritório): execução em_execucao sem início prendia o agente "trabalhando"
// para sempre (NaN nunca passa do limite) e execução aberta antiga nunca expirava na tela.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { comInicioExecucao } = require('../api/_lib.js');

const AGORA = '2026-12-22T08:09:00.000Z';
// Sem início / início inválido: servidor carimba a hora do registro.
assert.strictEqual(comInicioExecucao({ id: 'x', resultado: 'em_execucao' }, AGORA).inicio, AGORA);
assert.strictEqual(comInicioExecucao({ id: 'x', inicio: null }, AGORA).inicio, AGORA);
assert.strictEqual(comInicioExecucao({ id: 'x', inicio: 'não é data' }, AGORA).inicio, AGORA);
// Início válido é preservado; o payload original não é mutado.
const orig = { id: 'x', inicio: '2026-12-22T07:00:00.000Z' };
assert.strictEqual(comInicioExecucao(orig, AGORA).inicio, orig.inicio);
assert.strictEqual(comInicioExecucao({ id: 'x' }, AGORA).id, 'x');

// As duas portas de registro usam o carimbo.
const mcp = fs.readFileSync(path.join(__dirname, '..', 'api/mcp.js'), 'utf8');
const ingest = fs.readFileSync(path.join(__dirname, '..', 'api/ingest.js'), 'utf8');
assert.ok(mcp.includes('p_payload: comInicioExecucao(a)'));
assert.ok(ingest.includes('Object.assign(payload, comInicioExecucao(payload))'));

// Escritório e página de Agentes: sem início válido nunca é "trabalhando"; aberta >2h expira.
for (const f of ['assets/js/pages/escritorio.js', 'assets/js/pages/agentes.js']) {
  const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.ok(src.includes('if (!isFinite(ini))'), f + ': guarda de início inválido');
  assert.ok(src.includes('horas > 2'), f + ': expiração em 2 h');
  assert.ok(!src.includes('horas > 6'), f + ': limite antigo de 6 h removido');
}

console.log('escritorio-execucao OK');

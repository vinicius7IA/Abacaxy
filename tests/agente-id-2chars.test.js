// Problema id3: agente_id de 2 caracteres (qa) não pode ser rejeitado.
// A única validação de tamanho era abacaxi_assumir_cargo {3,60} (migration 009),
// corrigida para {2,60} na migration 018. Registro de execução/rotina
// (abacaxi_ingest) nunca teve mínimo — este teste trava a regressão.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const mig018 = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261207000018_correcoes_qa_reuniao_caxy.sql'), 'utf8');
assert.ok(mig018.includes("replace(v_def, '^[a-z0-9-]{3,60}$', '^[a-z0-9-]{2,60}$')"), 'migration 018 relaxa assumir_cargo para 2+ caracteres');

// Nenhuma migration posterior pode reintroduzir mínimo 3 para agente_id.
const migDir = path.join(__dirname, '..', 'supabase/migrations');
for (const f of fs.readdirSync(migDir).filter((x) => x.endsWith('.sql'))) {
  if (f <= '20261207000018_correcoes_qa_reuniao_caxy.sql') continue;
  const sql = fs.readFileSync(path.join(migDir, f), 'utf8');
  assert.ok(!/agente_id[^\n]*\{3,/.test(sql), f + ' reintroduz agente_id com mínimo 3');
  assert.ok(!sql.includes("assumir_cargo") || !sql.includes('{3,60}'), f + ' reintroduz {3,60} em assumir_cargo');
}

// Caminhos JS de registro não impõem tamanho mínimo ao agente_id.
for (const arq of ['api/mcp.js', 'api/ingest.js']) {
  const src = fs.readFileSync(path.join(__dirname, '..', arq), 'utf8');
  assert.ok(!/agente_id[^\n]*\{3,/.test(src), arq + ' impõe mínimo 3 ao agente_id');
}

console.log('agente-id-2chars OK');

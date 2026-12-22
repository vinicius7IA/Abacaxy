// Outras redes no app: validação honesta, última leitura e seed real de 21/12/2026.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { validarRedesSociais, ultimasRedes } = require('../api/_redes');

const v = validarRedesSociais({ data: '2026-12-21', agente_id: 'sync', redes_sociais: [
  { rede: 'instagram', handle: '@dobradapaginaoficial', canal_id: 'dobra', seguidores: 3, posts: 67 },
  { rede: 'tiktok', handle: '@viniciuscomia', seguidores: 9, posts: 3, curtidas: 2 },
  { rede: 'facebook', handle: 'Vinicius Growth', status: 'sem_acesso', seguidores: 999 },
]});
assert.strictEqual(v.redes_sociais[2].seguidores, null); // sem acesso nunca vira número
assert.throws(() => validarRedesSociais({ agente_id: 'x', redes_sociais: [{ rede: 'instagram', handle: '@a' }] }), /seguidores obrigatório/);
assert.throws(() => validarRedesSociais({ agente_id: 'x', redes_sociais: [{ rede: 'orkut', handle: '@a', seguidores: 1 }] }), /rede inválida/);
assert.throws(() => validarRedesSociais({ redes_sociais: [{ rede: 'tiktok', handle: '@a', seguidores: 1 }] }), /agente_id/);

const ult = ultimasRedes([
  { data: '2026-12-20', redes_sociais: [{ rede: 'instagram', handle: '@a', seguidores: 10 }] },
  { data: '2026-12-21', redes_sociais: [{ rede: 'instagram', handle: '@a', seguidores: 12 }, { rede: 'tiktok', handle: '@b', seguidores: 9 }] },
]);
assert.strictEqual(ult.length, 2); assert.strictEqual(ult[0].seguidores, 12);

// Seed com os números reais coletados em 21/12/2026 (fonte em cada conta).
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data/redes-sociais-seed.json'), 'utf8'));
const por = Object.fromEntries(seed.redes_sociais.map((c) => [c.handle, c]));
assert.strictEqual(por['@dobradapaginaoficial'].seguidores, 3);
assert.strictEqual(por['@viniciusmuse'].seguidores, 84);
assert.strictEqual(por['@euviniciusia'].seguidores, 459);
assert.strictEqual(por['@viniciuscomia'].seguidores, 9);
assert.strictEqual(por['Vinicius Growth'].status, 'sem_acesso');
seed.redes_sociais.forEach((c) => assert.ok(c.fonte && c.atualizado_em));

// MCP expõe registrar/listar, overview traz redes_sociais e a UI tem o card.
const mcp = fs.readFileSync(path.join(__dirname, '..', 'api/mcp.js'), 'utf8');
assert.ok(mcp.includes("name: 'abacaxy_registrar_redes_sociais'") && mcp.includes("name: 'abacaxy_listar_redes_sociais'"));
assert.ok(mcp.includes('redes_sociais: ultimasRedes(snaps)'));
const ui = fs.readFileSync(path.join(__dirname, '..', 'assets/js/pages/visao-geral.js'), 'utf8');
assert.ok(ui.includes("'Outras redes'") && ui.includes('sem acesso'));
const mig = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261221000056_metricas_redes_sociais.sql'), 'utf8');
assert.ok(mig.includes('metricas_redes_sociais') && mig.includes('abacaxi_redes_sociais'));
console.log('redes-sociais OK');

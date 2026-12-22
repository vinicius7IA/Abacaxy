// abacaxy_atualizar_meta: meta do painel editável via MCP, sem inventar número.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { mesclarMeta } = require('../api/mcp.js');

const AGORA = '2026-12-21T23:20:00.000Z';
const base = { id: 'monetizacao-dobra', titulo: 'Monetizar Dobra', canal_id: 'dobra', grupo: 'youtube',
  alvo_inscritos: 1000, alvo_horas: 4000, prazo: '2027-02-05', atual: { inscritos: 12, horas: 40 }, fonte: 'snapshot antigo' };

// Atualiza só inscritos: horas e demais campos preservados, carimbo novo.
const m1 = mesclarMeta(base, { agente_id: 'desenvolvedor-abacaxy', atual: { inscritos: 60 }, fonte: 'YouTube página pública 21/12' }, AGORA);
assert.strictEqual(m1.atual.inscritos, 60);
assert.strictEqual(m1.atual.horas, 40);
assert.strictEqual(m1.alvo_horas, 4000);
assert.strictEqual(m1.fonte, 'YouTube página pública 21/12');
assert.strictEqual(m1.atualizado_em, AGORA);
assert.strictEqual(m1.atualizado_por, 'desenvolvedor-abacaxy');
assert.strictEqual(base.atual.inscritos, 12); // original intacto

// Alvo/prazo/título/pendência sem número atual: não exige fonte.
const m2 = mesclarMeta(base, { agente_id: 'x', alvo_inscritos: 10000, prazo: '2027-06-06', pendencia: 'aguardando Studio' }, AGORA);
assert.strictEqual(m2.alvo_inscritos, 10000);
assert.strictEqual(m2.prazo, '2027-06-06');
assert.strictEqual(m2.pendencia, 'aguardando Studio');
assert.strictEqual(mesclarMeta(base, { agente_id: 'x', prazo: '' }, AGORA).prazo, null);

// Recusas: sem agente, número sem fonte, negativo, campo desconhecido, alvo zero,
// prazo torto e atualização vazia.
assert.throws(() => mesclarMeta(base, { atual: { inscritos: 1 }, fonte: 'f' }), /agente_id/);
assert.throws(() => mesclarMeta(base, { agente_id: 'x', atual: { inscritos: 1 } }), /fonte obrigatória/);
assert.throws(() => mesclarMeta(base, { agente_id: 'x', atual: { inscritos: -1 }, fonte: 'f' }), />= 0/);
assert.throws(() => mesclarMeta(base, { agente_id: 'x', atual: { likes: 1 }, fonte: 'f' }), /desconhecido/);
assert.throws(() => mesclarMeta(base, { agente_id: 'x', atual: {}, fonte: 'f' }), /atual vazio/);
assert.throws(() => mesclarMeta(base, { agente_id: 'x', alvo_horas: 0 }), /maior que zero/);
assert.throws(() => mesclarMeta(base, { agente_id: 'x', prazo: '06/06/2027' }), /YYYY-MM-DD/);
assert.throws(() => mesclarMeta(base, { agente_id: 'x' }), /nada para atualizar/);
assert.throws(() => mesclarMeta(null, { agente_id: 'x', titulo: 't' }), /não encontrada/);

// Ferramenta exposta: só meta existente, grava dataset preservando o resto e relê.
const mcp = fs.readFileSync(path.join(__dirname, '..', 'api/mcp.js'), 'utf8');
assert.ok(mcp.includes("name: 'abacaxy_atualizar_meta'"));
assert.ok(mcp.includes("rpc('abacaxi_put_dataset', { p_name: 'metas', p_payload: { ...atualDs, metas: depois }"));
assert.ok(mcp.includes('não existe — ids atuais'));
assert.ok(mcp.includes('meta não confirmada na releitura'));

console.log('atualizar-meta OK');

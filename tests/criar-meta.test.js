// abacaxy_criar_meta: canal novo ganha as metas que faltam, sem inventar número.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { montarMetaNova } = require('../api/mcp.js');

const AGORA = '2026-12-23T05:20:00.000Z';

// Meta de canal novo completa: id/grupo/canal/alvo/carimbos de criação.
const m = montarMetaNova({ id: 'youtube-10k-meditacao-do-dia', titulo: 'Meditação do Dia: 10 mil inscritos',
  grupo: 'youtube', canal_id: 'meditacao-do-dia', alvo_inscritos: 10000,
  atual: { inscritos: 24 }, fonte: 'sync YouTube 23/12 00:00', agente_id: 'desenvolvedor-abacaxy' }, AGORA);
assert.strictEqual(m.canal_id, 'meditacao-do-dia');
assert.strictEqual(m.alvo_inscritos, 10000);
assert.strictEqual(m.atual.inscritos, 24);
assert.strictEqual(m.criado_em, AGORA);
assert.strictEqual(m.criado_por, 'desenvolvedor-abacaxy');

// Sem número atual: atual vazio, sem exigir fonte (front mostra não disponível).
const m2 = montarMetaNova({ id: 'instagram-50k-meditacao-do-dia', titulo: 'Instagram Meditação',
  grupo: 'instagram', canal_id: 'meditacao-do-dia', alvo_seguidores: 50000,
  pendencia: 'Instagram ainda não cadastrado', agente_id: 'x' }, AGORA);
assert.deepStrictEqual(m2.atual, {});
assert.strictEqual(m2.pendencia, 'Instagram ainda não cadastrado');

// Recusas: slug torto, sem título, grupo inválido, sem alvo, número sem fonte.
assert.throws(() => montarMetaNova({ id: 'Meta Nova', titulo: 't', grupo: 'youtube', alvo_inscritos: 1, agente_id: 'x' }), /slug/);
assert.throws(() => montarMetaNova({ id: 'meta-x', titulo: ' ', grupo: 'youtube', alvo_inscritos: 1, agente_id: 'x' }), /titulo/);
assert.throws(() => montarMetaNova({ id: 'meta-x', titulo: 't', grupo: 'tiktok', alvo_inscritos: 1, agente_id: 'x' }), /grupo deve ser/);
assert.throws(() => montarMetaNova({ id: 'meta-x', titulo: 't', grupo: 'youtube', agente_id: 'x' }), /ao menos um alvo/);
assert.throws(() => montarMetaNova({ id: 'meta-x', titulo: 't', grupo: 'youtube', alvo_inscritos: 1, atual: { inscritos: 3 }, agente_id: 'x' }), /fonte obrigatória/);

// Ferramenta exposta: recusa id duplicado, grava preservando o dataset e relê.
const mcp = fs.readFileSync(path.join(__dirname, '..', 'api/mcp.js'), 'utf8');
assert.ok(mcp.includes("name: 'abacaxy_criar_meta'"));
assert.ok(mcp.includes('já existe — use abacaxy_atualizar_meta'));
assert.ok(mcp.includes('meta nova não confirmada na releitura'));

console.log('criar-meta OK');

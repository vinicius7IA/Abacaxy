// Tempo real YouTube: trava de 15 min do sync + crons registrados no vercel.json.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { deveSincronizar, ultimaSincronizacao, INTERVALO_MIN_MS } = require('../api/sync');

const agora = Date.parse('2026-12-18T20:30:00.000Z');
const canal = (iso) => ({ id: 'dobra', metricas: iso ? { sincronizado_em: iso } : {} });

assert.strictEqual(INTERVALO_MIN_MS, 15 * 60 * 1000);
assert.strictEqual(deveSincronizar([], agora, false), true, 'sem canal sincroniza');
assert.strictEqual(deveSincronizar([canal(null)], agora, false), true, 'sem carimbo sincroniza');
assert.strictEqual(deveSincronizar([canal('2026-12-18T20:20:00.000Z')], agora, false), false, '10 min atrás pula');
assert.strictEqual(deveSincronizar([canal('2026-12-18T20:15:00.000Z')], agora, false), true, '15 min atrás sincroniza');
assert.strictEqual(deveSincronizar([canal('2026-12-18T20:29:00.000Z')], agora, true), true, 'forcar ignora a trava');
assert.strictEqual(
  ultimaSincronizacao([canal('2026-12-18T20:00:00.000Z'), canal('2026-12-18T20:10:00.000Z'), canal(null)]),
  '2026-12-18T20:10:00.000Z', 'última sincronização é a maior');

const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
const crons = Object.fromEntries((vercel.crons || []).map((c) => [c.path, c.schedule]));
assert.strictEqual(crons['/api/webhooks/youtube/renovar'], '0 9 * * *', 'renovação WebSub diária');
assert.strictEqual(crons['/api/sync'], '0 12 * * *', 'sync YouTube diário na Vercel');

console.log('tempo-real.test.js OK');

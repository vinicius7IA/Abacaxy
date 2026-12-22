// Reconciliação diária (Semana 2): função pura + presença da RPC/ação.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { montarReconciliacao } = require('../api/_reconciliacao');

// Sem divergência: ok true, todas as chaves presentes com total 0.
const limpo = montarReconciliacao({ pedidos_disponivel: true, pedidos_total: 3, receita_paga_centavos: 99700, pedidos_por_status: { pago: 1 } });
assert.strictEqual(limpo.ok, true);
assert.strictEqual(limpo.total_divergencias, 0);
assert.strictEqual(limpo.divergencias.length, 6);
assert.ok(limpo.divergencias.every((d) => d.total === 0 && Array.isArray(d.exemplos)));

// Com divergência: soma, exemplos limitados a 20, ok false.
const sujo = montarReconciliacao({
  pedidos_total: 5,
  pago_sem_comprador: { total: 2, exemplos: [{ order_nsu: 'abx-1', email: 'a@b.com' }] },
  aguardando_antigo: { total: 30, exemplos: Array.from({ length: 25 }, (_, i) => ({ order_nsu: 'abx-' + i })) },
});
assert.strictEqual(sujo.ok, false);
assert.strictEqual(sujo.total_divergencias, 32);
assert.strictEqual(sujo.divergencias.find((d) => d.chave === 'aguardando_antigo').exemplos.length, 20);

// Sem migration 045: nunca ok, nunca inventa número.
const semBanco = montarReconciliacao({ pedidos_disponivel: false });
assert.strictEqual(semBanco.ok, false);
assert.strictEqual(semBanco.pedidos_disponivel, false);
assert.strictEqual(montarReconciliacao(null).pedidos_total, 0);

// Migration 051: só leitura, guardas de 045/050, sem escrita em acesso.
const mig = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261220000051_reconciliacao_pagamentos.sql'), 'utf8');
assert.ok(mig.includes('abacaxi_admin_reconciliacao'));
assert.ok(mig.includes("to_regclass('public.pedidos')"));
assert.ok(mig.includes('suspenso_em'));
assert.ok(!/insert into|update public\.|delete from/i.test(mig), 'reconciliação não escreve');

// Ação admin_reconciliacao existe e responde 503 honesto sem a migration.
const acao = fs.readFileSync(path.join(__dirname, '..', 'api/acao.js'), 'utf8');
assert.ok(acao.includes("b.acao === 'admin_reconciliacao'"));
assert.ok(acao.includes('reconciliacao_sem_banco'));

console.log('reconciliacao OK');

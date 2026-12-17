// Testes com mocks dos payloads oficiais InfinitePay (sem rede, sem credencial): node tests/pagamento.test.js
const assert = require('assert');
const { montarLink, decidirLiberacao, PRODUTOS } = require('../api/_pagamento');
const link = montarLink({ handle: 'loja', order_nsu: 'abx-teste-1', produto: 'abacaxy-997',
  cliente: { nome: 'Teste', email: 't@exemplo.com' }, redirect_url: 'https://abacaxy.vercel.app/obrigado?pedido=abx-teste-1',
  webhook_url: 'https://abacaxy.vercel.app/api/webhooks/infinitepay' });
assert.strictEqual(link.items[0].price, 99700);
assert.strictEqual(link.options.single_payment, true);
assert.ok(link.options.valid_until > new Date().toISOString());
assert.deepStrictEqual(link.webhook.events, ['paid','settled','payment_failed','canceled','refunded']);
assert.throws(() => montarLink({ produto: 'inventado' }));
const pedido = { status: 'aguardando_pagamento', valor_centavos: 99700 };
assert.strictEqual(decidirLiberacao(pedido, { paid: true, amount: 99700, paid_amount: 99700 }).liberar, true);
assert.strictEqual(decidirLiberacao(pedido, { paid: true, amount: 99700, paid_amount: 121560 }).liberar, true); // comprador assume parcelamento
assert.strictEqual(decidirLiberacao(pedido, { paid: false }).liberar, false); // webhook forjado sem pagamento
assert.strictEqual(decidirLiberacao(pedido, null).liberar, false);
assert.strictEqual(decidirLiberacao(pedido, { paid: true, paid_amount: 100 }).liberar, false); // valor divergente
assert.strictEqual(decidirLiberacao({ ...pedido, status: 'pago' }, { paid: true, paid_amount: 99700 }).ja_liberado, true); // idempotente
assert.strictEqual(PRODUTOS['entrada-47'].preco_centavos, 4700);
console.log('pagamento.test.js: OK');

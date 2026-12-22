// Oferta única R$ 997 (Semana 1): sem aulão vencido, sem preço divergente, sem placeholder.
// node tests/vendas-oferta.test.js
const assert = require('assert');
const fs = require('fs');
const ler = (p) => fs.readFileSync(__dirname + '/../' + p, 'utf8');

const vendas = ler('vendas.html') + ler('assets/js/vendas.js'); // checkout externalizado (CSP sem script inline)
assert.ok(vendas.includes('R$ 997'), 'vendas deve mostrar a oferta R$ 997');
assert.ok(vendas.includes("produto: 'abacaxy-997'"), 'checkout deve pedir o produto do servidor');
assert.ok(vendas.includes('/api/checkout/infinitepay'), 'form deve postar no checkout existente');
assert.ok(vendas.includes('checkout_url'), 'sucesso deve ir para a URL do checkout');
assert.ok(vendas.includes('Nada foi cobrado'), 'checkout desligado deve ser honesto, sem cobrança');
for (const proibido of ['15/12', 'R$ 47', '#LINK-', 'aulão', 'Aulão']) {
  assert.ok(!vendas.includes(proibido), 'vendas não pode conter ' + proibido);
}
for (const antiga of ['vendas-v2.html', 'vendas-v3.html']) {
  const html = ler(antiga);
  assert.ok(html.includes('url=/vendas'), antiga + ' deve redirecionar para a oferta única');
  assert.ok(!html.includes('R$'), antiga + ' não pode mostrar preço divergente');
}
const obrigado = ler('obrigado.html');
for (const proibido of ['#LINK-', '15/12', 'aulão', 'Aulão', 'Google Meet']) {
  assert.ok(!obrigado.includes(proibido), 'obrigado não pode conter ' + proibido);
}
assert.ok(obrigado.includes('e-mail usado na compra'), 'obrigado deve explicar a liberação pelo e-mail');
const termos = ler('termos.html');
assert.ok(termos.includes('R$ 997'), 'termos devem descrever a oferta R$ 997');
assert.ok(termos.includes('7 dias'), 'termos devem manter o arrependimento de 7 dias');
assert.ok(termos.includes('estorno'), 'termos devem tratar estorno');
assert.ok(termos.includes('suspenso'), 'estorno deve suspender o acesso');
console.log('vendas-oferta.test.js: OK');

// Suporte humano na área do cliente (api/cliente.js), sem rede: node tests/suporte.test.js
const assert = require('assert');
const handler = require('../api/cliente');
const suporte = handler.suporte;
assert.strictEqual(typeof suporte, 'function', 'cliente.js deve exportar suporte para teste');

const limpar = () => { delete process.env.SUPORTE_WHATSAPP; delete process.env.SUPORTE_EMAIL; delete process.env.SUPORTE_HORARIO; };

// Sem configuração: vale o WhatsApp já público na tela de troca de senha, sem e-mail/horário inventados.
limpar();
let s = suporte();
assert.ok(s.whatsapp_url.startsWith('https://wa.me/5571993357290?text='), s.whatsapp_url);
assert.strictEqual(s.email, null);
assert.strictEqual(s.horario, null);

// Configurado na Vercel: número formatado vira só dígitos; e-mail e horário aparecem.
process.env.SUPORTE_WHATSAPP = '+55 (71) 98888-7777';
process.env.SUPORTE_EMAIL = ' Suporte@Exemplo.com.br ';
process.env.SUPORTE_HORARIO = 'seg a sex, 9h às 18h';
s = suporte();
assert.ok(s.whatsapp_url.startsWith('https://wa.me/5571988887777?text='), s.whatsapp_url);
assert.strictEqual(s.email, 'suporte@exemplo.com.br');
assert.strictEqual(s.horario, 'seg a sex, 9h às 18h');

// Valor inválido não vira link quebrado nem e-mail falso: o canal some da tela.
process.env.SUPORTE_WHATSAPP = '123';
process.env.SUPORTE_EMAIL = 'nao-e-email';
s = suporte();
assert.strictEqual(s.whatsapp_url, null);
assert.strictEqual(s.email, null);
limpar();

console.log('suporte.test.js: OK');

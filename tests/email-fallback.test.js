// E-mail transacional com fallback Brevo -> Resend + boas-vindas pós-compra (sem rede real).
const assert = require('assert');
process.env.EMAIL_REMETENTE = 'Abacaxy <contato@exemplo.com>';
process.env.BREVO_API_KEY = 'chave-brevo-teste';
process.env.RESEND_API_KEY = 'chave-resend-teste';
const { enviarEmail, emailConfigurado } = require('../api/_lib');
const { montarBoasVindas } = require('../api/_pagamento');

(async () => {
  const chamadas = [];
  // Brevo recusa (500) -> Resend aceita: enviado, na ordem certa.
  global.fetch = async (url) => { chamadas.push(url); return { ok: url.includes('resend') }; };
  assert.strictEqual(emailConfigurado(), true);
  assert.strictEqual(await enviarEmail({ para: 'cliente@exemplo.com', assunto: 'a', html: '<p>x</p>', texto: 'x' }), true);
  assert.deepStrictEqual(chamadas.map((u) => u.includes('brevo') ? 'brevo' : 'resend'), ['brevo', 'resend']);

  // Brevo cai (exceção) -> Resend aceita.
  chamadas.length = 0;
  global.fetch = async (url) => { chamadas.push(url); if (url.includes('brevo')) throw new Error('rede'); return { ok: true }; };
  assert.strictEqual(await enviarEmail({ para: 'cliente@exemplo.com', assunto: 'a', html: 'x', texto: 'x' }), true);
  assert.strictEqual(chamadas.length, 2);

  // Brevo aceita de primeira -> Resend nem é chamado (sem e-mail duplicado).
  chamadas.length = 0;
  global.fetch = async (url) => { chamadas.push(url); return { ok: true }; };
  assert.strictEqual(await enviarEmail({ para: 'cliente@exemplo.com', assunto: 'a', html: 'x', texto: 'x' }), true);
  assert.strictEqual(chamadas.length, 1);

  // Os dois recusam -> false, sem lançar.
  global.fetch = async () => ({ ok: false });
  assert.strictEqual(await enviarEmail({ para: 'cliente@exemplo.com', assunto: 'a', html: 'x', texto: 'x' }), false);

  // Só um provedor configurado -> usa só ele; nenhum -> false sem chamar rede.
  delete process.env.BREVO_API_KEY;
  chamadas.length = 0;
  global.fetch = async (url) => { chamadas.push(url); return { ok: true }; };
  assert.strictEqual(await enviarEmail({ para: 'cliente@exemplo.com', assunto: 'a', html: 'x', texto: 'x' }), true);
  assert.deepStrictEqual(chamadas.map((u) => u.includes('resend')), [true]);
  delete process.env.RESEND_API_KEY;
  assert.strictEqual(emailConfigurado(), false);
  global.fetch = async () => { throw new Error('não devia chamar'); };
  assert.strictEqual(await enviarEmail({ para: 'cliente@exemplo.com', assunto: 'a', html: 'x', texto: 'x' }), false);
  // Destinatário inválido nunca chama provedor.
  process.env.BREVO_API_KEY = 'chave-brevo-teste';
  assert.strictEqual(await enviarEmail({ para: 'sem-arroba', assunto: 'a', html: 'x', texto: 'x' }), false);

  // Boas-vindas: e-mail da compra + link de primeiro acesso, sem senha, nome escapado no HTML.
  const bv = montarBoasVindas({ nome: '<b>Ana</b> Silva', email: 'ana@exemplo.com' });
  assert.ok(bv.assunto.includes('liberado'));
  assert.ok(bv.texto.includes('ana@exemplo.com') && bv.texto.includes('/comecar'));
  assert.ok(!/senha inicial|CLIENTE_SENHA/i.test(bv.texto));
  assert.ok(!bv.html.includes('<b>Ana</b>') && bv.html.includes('&lt;b&gt;'));
  assert.ok(montarBoasVindas({}).texto.startsWith('Olá!'));
  console.log('email-fallback.test.js: OK');
})().catch((e) => { console.error(e); process.exit(1); });

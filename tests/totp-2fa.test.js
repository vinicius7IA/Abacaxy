// 2FA TOTP: vetores RFC 6238, janela ±1, anti-replay no desenho e telas pedindo o código.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { base32Codificar, gerarSegredo, codigoNoContador, verificarTotp, urlOtpauth } = require('../api/_totp');

// Vetor RFC 6238 (SHA-1, segredo ASCII "12345678901234567890", 8 dígitos -> últimos 6)
const segredo = base32Codificar(Buffer.from('12345678901234567890'));
assert.strictEqual(codigoNoContador(segredo, Math.floor(59 / 30)), '287082');
assert.strictEqual(codigoNoContador(segredo, Math.floor(1111111109 / 30)), '081804');
assert.strictEqual(codigoNoContador(segredo, Math.floor(1234567890 / 30)), '005924');
// Janela: código do passo anterior/seguinte aceito, 2 passos fora recusado
const agora = 1234567890 * 1000;
assert.strictEqual(verificarTotp(segredo, '005924', agora), Math.floor(1234567890 / 30));
assert.ok(verificarTotp(segredo, codigoNoContador(segredo, Math.floor(1234567890 / 30) - 1), agora) != null);
assert.strictEqual(verificarTotp(segredo, codigoNoContador(segredo, Math.floor(1234567890 / 30) - 2), agora), null);
assert.strictEqual(verificarTotp(segredo, '000000', agora), null);
assert.strictEqual(verificarTotp(segredo, '12345', agora), null);
assert.ok(/^[A-Z2-7]{32}$/.test(gerarSegredo()), 'segredo novo tem 160 bits em base32');
assert.ok(urlOtpauth(segredo, 'a@b.com').startsWith('otpauth://totp/Abacaxy%3Aa%40b.com?secret='));

const raiz = path.join(__dirname, '..');
const login = fs.readFileSync(path.join(raiz, 'api/login.js'), 'utf8');
assert.ok(login.includes("exigirTotp(email, b)") && login.includes("'totp_necessario'"), 'login exige TOTP após a senha');
assert.ok(login.includes("op: 'usar'") && login.includes('contador <= Number(reg.ultimo_contador)'), 'anti-replay');
assert.ok(login.includes('segredo_cifrado: cifrar(segredo)'), 'segredo só cifrado no banco');
const mig = fs.readFileSync(path.join(raiz, 'supabase/migrations/20261221000055_totp_2fa.sql'), 'utf8');
assert.ok(mig.includes('ativo boolean not null default false') && mig.includes('v_contador > ultimo_contador'), 'migration: nasce inativo, usar é atômico');
assert.ok(fs.readFileSync(path.join(raiz, 'index.html'), 'utf8').includes('id="login-totp"'), 'tela do painel pede o código');
assert.ok(fs.readFileSync(path.join(raiz, 'assets/js/comecar.js'), 'utf8').includes('totp_necessario'), 'área do cliente pede o código');
console.log('totp-2fa.test.js OK');

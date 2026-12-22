// 2FA TOTP (RFC 6238): código de 6 números do app autenticador, além da senha/passkey.
// Puro e testável: segredo base32, janela de ±1 passo (30 s), contador p/ anti-replay no banco.
const crypto = require('crypto');
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Codificar(buf) {
  let bits = 0, valor = 0, saida = '';
  for (const byte of buf) {
    valor = (valor << 8) | byte; bits += 8;
    while (bits >= 5) { saida += ALFABETO[(valor >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) saida += ALFABETO[(valor << (5 - bits)) & 31];
  return saida;
}
function base32Decodificar(texto) {
  const limpo = String(texto || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, valor = 0; const bytes = [];
  for (const ch of limpo) {
    valor = (valor << 5) | ALFABETO.indexOf(ch); bits += 5;
    if (bits >= 8) { bytes.push((valor >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(bytes);
}
function gerarSegredo() { return base32Codificar(crypto.randomBytes(20)); }
function codigoNoContador(segredo, contador) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(contador));
  const h = crypto.createHmac('sha1', base32Decodificar(segredo)).update(msg).digest();
  const corte = h[h.length - 1] & 0x0f;
  const numero = ((h[corte] & 0x7f) << 24) | (h[corte + 1] << 16) | (h[corte + 2] << 8) | h[corte + 3];
  return String(numero % 1000000).padStart(6, '0');
}
function contadorAgora(agoraMs) { return Math.floor((agoraMs == null ? Date.now() : agoraMs) / 30000); }
// Devolve o contador aceito (p/ gravar anti-replay) ou null. Comparação em tempo constante.
function verificarTotp(segredo, codigo, agoraMs) {
  const cod = String(codigo || '').replace(/\D/g, '');
  if (!segredo || cod.length !== 6) return null;
  const base = contadorAgora(agoraMs);
  for (const delta of [0, -1, 1]) {
    const esperado = codigoNoContador(segredo, base + delta);
    if (crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(cod))) return base + delta;
  }
  return null;
}
function urlOtpauth(segredo, email) {
  return 'otpauth://totp/' + encodeURIComponent('Abacaxy:' + email) + '?secret=' + segredo + '&issuer=Abacaxy&digits=6&period=30';
}
module.exports = { base32Codificar, base32Decodificar, gerarSegredo, codigoNoContador, contadorAgora, verificarTotp, urlOtpauth };

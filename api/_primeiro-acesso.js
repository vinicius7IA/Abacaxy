// Primeiro acesso sem senha compartilhada (lacuna 4).
// Caminho normal: código por e-mail ou senha temporária INDIVIDUAL (uma por comprador,
// gerada pelo dono, mostrada uma vez, só o hash vai ao banco, vale 7 dias).
// A senha inicial compartilhada do grupo só volta se o dono ligar explicitamente
// CLIENTE_SENHA_INICIAL_COMPARTILHADA=1 na Vercel (emergência) — padrão desligada,
// porque quem soubesse a senha do grupo + um e-mail liberado criava a conta antes do comprador.
const crypto = require('crypto');
const { env } = require('./_lib');
const TEMP_DIAS = 7;
const gerarSenhaTemporaria = () => 'Abx-' + crypto.randomBytes(9).toString('base64url');
const compartilhadaPermitida = () => env('CLIENTE_SENHA_INICIAL_COMPARTILHADA') === '1' && !!env('CLIENTE_SENHA_INICIAL');
module.exports = { TEMP_DIAS, gerarSenhaTemporaria, compartilhadaPermitida };

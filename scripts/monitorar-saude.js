// Monitor de uptime do Abacaxy (Semana 3 — monitoramento com alerta).
// Consulta GET /api/health (200 = banco ok, 503 = banco fora/sem config) e,
// se estiver fora, avisa num webhook genérico (ALERTA_WEBHOOK_URL) — serve
// para qualquer receptor que aceite POST JSON {texto}. Sem segredo no código:
// a URL do webhook, se tiver chave, mora só na variável de ambiente.
// Uso: HEALTH_URL=https://abacaxy.vercel.app/api/health node scripts/monitorar-saude.js
// Saída: 0 = saudável, 1 = fora do ar (alerta tentado), 2 = uso errado.
'use strict';

async function verificar({ url, webhook, fetchImpl = fetch, timeoutMs = 15000 }) {
  let status = 0, corpo = null, erro = null;
  try {
    const r = await fetchImpl(url, { redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
    status = r.status;
    corpo = await r.json().catch(() => null);
  } catch (e) { erro = String((e && e.message) || e); }
  const saudavel = status === 200 && corpo && corpo.ok === true;
  const resultado = { saudavel, status, banco: corpo && corpo.banco, versao: corpo && corpo.versao, erro };
  if (!saudavel && webhook) {
    const texto = `Abacaxy fora do ar: ${url} respondeu ${status || 'sem resposta'}` +
      (resultado.banco ? ` (banco: ${resultado.banco})` : '') +
      (erro ? ` (${erro})` : '') + (resultado.banco === 'restrito'
        ? '. Supabase restrito por egress (402): destravar exige upgrade do plano ou remover o spend cap no Supabase.'
        : '. Verifique a Vercel e o Supabase.');
    try {
      const r = await fetchImpl(webhook, {
        method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto, health: resultado }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      resultado.alerta = r.ok ? 'enviado' : `falhou_http_${r.status}`;
    } catch (e) { resultado.alerta = 'falhou: ' + String((e && e.message) || e); }
  }
  return resultado;
}

if (require.main === module) {
  const url = process.env.HEALTH_URL || 'https://abacaxy.vercel.app/api/health';
  verificar({ url, webhook: process.env.ALERTA_WEBHOOK_URL || '' })
    .then((r) => {
      console.log(JSON.stringify(r));
      process.exit(r.saudavel ? 0 : 1);
    })
    .catch((e) => { console.error(String((e && e.message) || e)); process.exit(2); });
}

module.exports = { verificar };

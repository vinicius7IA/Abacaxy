// Painel → Caxy: entrega as notificações de decisão (aprovação / ajuste) por webhook assinado.
// Env: CAXY_WEBHOOK_URL (https; http só para localhost, em teste) e CAXY_WEBHOOK_SECRET (assinatura HMAC-SHA256).
// Sem as duas envs a notificação fica `pendente` na tabela notificacoes_caxy (e o Caxy lê pelo MCP abacaxy_notificacoes_caxy). Nada se perde.
// Cabeçalhos do POST: X-Abacaxy-Signature: sha256=<hex HMAC do corpo> · X-Abacaxy-Timestamp · X-Abacaxy-Notificacao (id) · X-Abacaxy-Evento (tipo)
// Quem recebe confere: HMAC-SHA256(secret, corpo bruto) == assinatura (timingSafeEqual); X-Abacaxy-Timestamp (segundos) serve para descartar entregas antigas.
const crypto = require('crypto');
const { env, rpc, urlPublica } = require('./_lib');

const TENTATIVAS = 3, ESPERA_MS = [0, 300, 900], TIMEOUT_MS = 4000;

function destino() {
  const url = env('CAXY_WEBHOOK_URL'), segredo = env('CAXY_WEBHOOK_SECRET');
  if (!url || !segredo) return null;
  let u; try { u = new URL(url); } catch (_) { return null; }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return null;
  return { url: u.href, segredo };
}
const webhookConfigurado = () => !!destino();
// Destino válido p/ POSTar: https público (mesmo guarda anti-SSRF do download/push) —
// env apontando p/ rede interna/metadata não recebe POST assinado. A única exceção é
// o http://localhost de teste, que destino() já restringe.
async function destinoSeguro() {
  const d = destino(); if (!d) return null;
  const u = new URL(d.url);
  if (u.protocol === 'http:') return d; // localhost de teste (destino já conferiu)
  return (await urlPublica(d.url)) ? d : null;
}
const assinar = (segredo, corpo) => 'sha256=' + crypto.createHmac('sha256', segredo).update(corpo).digest('hex');

async function postar(d, n, corpo) {
  const ts = String(Math.floor(Date.now() / 1000));
  try {
    const r = await fetch(d.url, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'abacaxy-webhook/1', 'X-Abacaxy-Signature': assinar(d.segredo, corpo), 'X-Abacaxy-Timestamp': ts, 'X-Abacaxy-Notificacao': n.id, 'X-Abacaxy-Evento': n.tipo },
      body: corpo });
    try { if (r.body && r.body.cancel) await r.body.cancel(); } catch (_) {} // não segura a conexão
    return { ok: r.status >= 200 && r.status < 300, http: r.status, erro: r.ok ? null : 'HTTP ' + r.status };
  } catch (e) { return { ok: false, http: null, erro: String(e && e.message || e).slice(0, 200) }; }
}

// Envia as pendentes (até 3 tentativas cada, com espera curta) e registra cada tentativa na tabela. Nunca derruba quem chamou.
async function despacharCaxy() {
  const d = await destinoSeguro();
  if (!d) return { enviadas: 0, motivo: 'sem_webhook' };
  let fila; try { fila = await rpc('abacaxi_caxy_notif', { p_payload: { op: 'pegar' } }); } catch (_) { return { enviadas: 0 }; }
  let enviadas = 0;
  await Promise.all((fila || []).map(async (n) => {
    const corpo = JSON.stringify(n.payload);
    for (let i = 0; i < TENTATIVAS; i++) {
      if (ESPERA_MS[i]) await new Promise((r) => setTimeout(r, ESPERA_MS[i]));
      const r = await postar(d, n, corpo);
      try { await rpc('abacaxi_caxy_notif', { p_payload: { op: 'tentativa', id: n.id, ok: r.ok, http: r.http, erro: r.erro } }); } catch (_) { /* registro best-effort */ }
      if (r.ok) { enviadas++; return; }
    }
  }));
  return { enviadas };
}

module.exports = { despacharCaxy, webhookConfigurado, assinar, destinoSeguro };

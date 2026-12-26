// Pagamento InfinitePay (Checkout Integrado) — primeiro passo de lançamento, ATRÁS DE FEATURE FLAG.
// Desligado por padrão: só funciona com INFINITEPAY_ATIVO=1 + INFINITEPAY_HANDLE + INFINITEPAY_API_KEY
// nas variáveis da Vercel (nunca no front, nunca no repo). Sem isso, as rotas respondem 503.
// Regras do estudo oficial (2026-12-17): webhook NÃO tem assinatura -> liberar acesso só depois do
// payment_check com paid:true; link sempre single_payment + valid_until; preço vem do servidor, nunca do navegador.
// Rotas (rewrites em vercel.json, sem nova função serverless — limite do plano Hobby):
//   POST /api/checkout/infinitepay   {produto, nome, email, whatsapp?} -> {order_nsu, checkout_url}
//   POST /api/webhooks/infinitepay   webhook da InfinitePay -> grava evento, confirma e libera (idempotente)
const crypto = require('crypto');
const { env, rpc, send, emailValido, enviarEmail, lerTextoLimitado } = require('./_lib');

const API = 'https://api.checkout.infinitepay.io';
// Preço no servidor (centavos). Mudar oferta = mudar aqui + página de vendas, nunca aceitar valor do cliente.
const PRODUTOS = {
  'abacaxy-997': { descricao: 'Abacaxy — ferramenta + comunidade', preco_centavos: 99700 },
  'entrada-47': { descricao: 'Abacaxy — entrada/aulão', preco_centavos: 4700 },
};

function ativo() { return env('INFINITEPAY_ATIVO') === '1' && !!env('INFINITEPAY_HANDLE') && !!env('INFINITEPAY_API_KEY'); }
function novoOrderNsu() { return 'abx-' + Date.now().toString(36) + '-' + crypto.randomBytes(6).toString('hex'); }

// Corpo do POST /links (documentação oficial). Puro p/ teste com mock.
function montarLink({ handle, order_nsu, produto, cliente, redirect_url, webhook_url, validade_horas }) {
  const p = PRODUTOS[produto];
  if (!p) throw new Error('produto desconhecido');
  const validUntil = new Date(Date.now() + (validade_horas || 48) * 3600 * 1000).toISOString();
  return {
    handle,
    order_nsu,
    items: [{ description: p.descricao, price: p.preco_centavos, quantity: 1 }],
    redirect_url,
    webhook: { url: webhook_url, events: ['paid', 'settled', 'payment_failed', 'canceled', 'refunded'] },
    customer: cliente && cliente.email ? { name: cliente.nome || undefined, email: cliente.email, phone_number: cliente.whatsapp || undefined } : undefined,
    options: { single_payment: true, valid_until: validUntil },
  };
}

// Decisão de liberação a partir do payment_check. Puro p/ teste. Nunca liberar por webhook/redirect sozinhos.
function decidirLiberacao(pedido, check) {
  if (!pedido) return { liberar: false, motivo: 'pedido_nao_encontrado' };
  if (pedido.status === 'pago') return { liberar: false, ja_liberado: true, motivo: 'ja_pago_idempotente' };
  if (!check || check.paid !== true) return { liberar: false, motivo: 'payment_check_nao_confirmou' };
  // paid_amount pode ser MAIOR que amount (comprador assume taxa de parcelamento); menor = divergência.
  const pago = Number(check.paid_amount != null ? check.paid_amount : check.amount);
  if (!Number.isFinite(pago) || pago < Number(pedido.valor_centavos)) return { liberar: false, motivo: 'valor_divergente' };
  return { liberar: true, motivo: 'pago_confirmado' };
}

// Boas-vindas pós-compra (puro p/ teste): só depois da liberação confirmada no banco.
// Sem senha no e-mail: o primeiro acesso é pelo código enviado ao e-mail da compra.
function montarBoasVindas({ nome, email } = {}) {
  const primeiro = String(nome || '').trim().split(/\s+/)[0] || '';
  const url = baseUrl() + '/comecar';
  const assunto = 'Bem-vindo ao Abacaxy — seu acesso foi liberado';
  const texto = (primeiro ? 'Olá, ' + primeiro + '!\n\n' : 'Olá!\n\n') +
    'Seu pagamento foi confirmado e o acesso ao Abacaxy já está liberado para este e-mail (' + String(email || '') + ').\n\n' +
    'Para entrar pela primeira vez: abra ' + url + ', informe este mesmo e-mail e peça o código de acesso. ' +
    'Depois é só seguir os passos da tela (conectar seus canais e o seu Muse).\n\n' +
    'Guarde este e-mail: é ele que libera a sua conta. Se travar em algum passo, responda a este e-mail ou fale com o suporte na sua área do cliente.';
  const html = '<p>' + texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br>') + '</p>';
  return { assunto, texto, html };
}

// Evento do webhook -> status do pedido (puro p/ teste). Estorno/contestação suspendem
// o acesso no banco (migration 050); cancelado/falhou sem pagamento não suspendem.
function statusDoEvento(tipo) {
  return { refunded: 'estornado', chargeback: 'contestado', contested: 'contestado',
    canceled: 'cancelado', cancelled: 'cancelado', payment_failed: 'falhou', expired: 'expirado' }[tipo] || null;
}

async function chamarInfinitePay(caminho, corpo) {
  const r = await fetch(API + caminho, {
    method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/json', 'X-Api-Key': env('INFINITEPAY_API_KEY') },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(15000),
  });
  // Resposta da InfinitePay e JSON pequeno (link/payment_check): teto de 1 MB
  // antes de carregar na memoria; gigante vira 502 nosso, nunca libera acesso.
  let texto;
  try { texto = await lerTextoLimitado(r, 1024 * 1024, 'resposta da InfinitePay'); }
  catch (e) { if (e.status === 413) throw Object.assign(new Error('infinitepay_resposta_grande'), { status: 502 }); throw e; }
  let dados = null; try { dados = JSON.parse(texto); } catch (_) {}
  if (!r.ok) throw Object.assign(new Error('infinitepay_' + r.status), { status: 502 });
  return dados || {};
}

function baseUrl() { return (env('APP_URL') || 'https://abacaxy.vercel.app').replace(/\/$/, ''); }

async function checkout(req, res) {
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  if (!ativo()) return send(res, 503, { erro: 'pagamento_desligado', detalhe: 'InfinitePay ainda não foi ligado (feature flag/conta pendente).' });
  const b = req.body || {};
  const produto = String(b.produto || '');
  if (!PRODUTOS[produto]) return send(res, 422, { erro: 'produto_invalido', produtos: Object.keys(PRODUTOS) });
  if (!emailValido(b.email || '')) return send(res, 422, { erro: 'email_invalido' });
  const order_nsu = novoOrderNsu();
  const cliente = { nome: String(b.nome || '').slice(0, 120), email: String(b.email).trim().toLowerCase(), whatsapp: String(b.whatsapp || '').slice(0, 30) };
  try {
    // Pedido nasce no banco ANTES do link (migration 045); sem a migration, não vende pela metade.
    await rpc('abacaxi_pedido_criar', { p_payload: { order_nsu, produto, valor_centavos: PRODUTOS[produto].preco_centavos, nome: cliente.nome, email: cliente.email, whatsapp: cliente.whatsapp } });
    const link = await chamarInfinitePay('/links', montarLink({
      handle: env('INFINITEPAY_HANDLE'), order_nsu, produto, cliente,
      redirect_url: baseUrl() + '/obrigado?pedido=' + encodeURIComponent(order_nsu),
      webhook_url: baseUrl() + '/api/webhooks/infinitepay',
    }));
    const checkout_url = link.url || link.checkout_url || link.link || null;
    if (!checkout_url) throw Object.assign(new Error('infinitepay_sem_url'), { status: 502 });
    await rpc('abacaxi_pedido_link', { p_payload: { order_nsu, checkout_url } });
    return send(res, 200, { ok: true, order_nsu, checkout_url });
  } catch (e) {
    if (/PGRST202|abacaxi_pedido|404/.test(e.message)) return send(res, 503, { erro: 'pagamento_sem_banco', detalhe: 'Migration 045 (pedidos) ainda não aplicada.' });
    return send(res, e.status || 500, { erro: 'falha_checkout' });
  }
}

async function webhook(req, res) {
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  if (!ativo()) return send(res, 503, { erro: 'pagamento_desligado' });
  const ev = req.body || {};
  const order_nsu = String(ev.order_nsu || '');
  const transaction_nsu = String(ev.transaction_nsu || '');
  const slug = String(ev.invoice_slug || ev.slug || '');
  const tipo = String(ev.event || ev.type || (ev.paid ? 'paid' : 'desconhecido'));
  try {
    // Grava o evento bruto primeiro (auditoria + idempotência por order_nsu+transaction_nsu+tipo).
    const gravado = await rpc('abacaxi_pagamento_evento', { p_payload: { order_nsu, transaction_nsu, invoice_slug: slug, tipo, bruto: ev } });
    if (gravado && gravado.duplicado) return send(res, 200, { ok: true, duplicado: true });
    if (tipo !== 'paid' && tipo !== 'settled') {
      const status = statusDoEvento(tipo);
      let suspenso = false;
      if (status) {
        const r = await rpc('abacaxi_pedido_status', { p_payload: { order_nsu, status } }).catch(() => null);
        suspenso = !!(r && r.suspenso);
      }
      return send(res, 200, { ok: true, tipo, suspenso });
    }
    // Webhook não tem assinatura: confirmar servidor-a-servidor antes de liberar qualquer acesso.
    const check = await chamarInfinitePay('/payment_check', { handle: env('INFINITEPAY_HANDLE'), order_nsu, transaction_nsu, slug });
    const pedido = gravado && gravado.pedido;
    const decisao = decidirLiberacao(pedido, check);
    if (!decisao.liberar) return send(res, 200, { ok: true, liberado: false, motivo: decisao.motivo });
    // Marca pago + libera comprador (cliente_compradores) numa transação só no banco; repetir não duplica.
    const r = await rpc('abacaxi_pedido_pago', { p_payload: { order_nsu, transaction_nsu, invoice_slug: slug, paid_amount_centavos: Number(check.paid_amount != null ? check.paid_amount : check.amount), installments: check.installments || null, capture_method: check.capture_method || null } });
    // Boas-vindas só na liberação de verdade (duplicado/idempotente retorna antes, sem reenviar).
    // Falha de e-mail nunca desfaz a liberação nem faz a InfinitePay reenviar o webhook.
    let boasVindas = false;
    try { if (pedido && emailValido(pedido.email || '')) boasVindas = await enviarEmail({ para: pedido.email, ...montarBoasVindas(pedido) }); } catch (_) {}
    return send(res, 200, { ok: true, liberado: true, boas_vindas: boasVindas, resultado: r });
  } catch (e) {
    // 400 faz a InfinitePay não reenviar em loop por erro nosso de formato; falha transitória = 500 p/ reenvio.
    if (/PGRST202|abacaxi_pedido|abacaxi_pagamento/.test(e.message)) return send(res, 503, { erro: 'pagamento_sem_banco' });
    return send(res, 500, { erro: 'falha_webhook' });
  }
}

module.exports = { chamarInfinitePay, PRODUTOS, ativo, montarLink, decidirLiberacao, montarBoasVindas, statusDoEvento, novoOrderNsu, checkout, webhook };

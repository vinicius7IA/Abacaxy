// Reconciliação diária de pagamentos (Semana 2): cruza pedidos × compradores ×
// eventos e lista só divergência acionável. Puro p/ teste; os dados brutos vêm
// da RPC abacaxi_admin_reconciliacao (migration 051, só leitura, só dono).
// Divergência nunca é corrigida aqui: reconciliar é apontar, não mexer em acesso.
const TIPOS = [
  ['pago_sem_comprador', 'Pedido pago sem comprador liberado'],
  ['pago_valor_menor', 'Pedido pago com valor menor que o preço'],
  ['estornado_com_acesso', 'Estornado/contestado ainda com acesso ativo'],
  ['aguardando_antigo', 'Aguardando pagamento há mais de 48h (link vencido)'],
  ['evento_sem_pedido', 'Evento de pagamento sem pedido correspondente'],
  ['comprador_sem_pedido_pago', 'Comprador InfinitePay sem pedido pago'],
];
function montarReconciliacao(bruto) {
  const b = bruto || {};
  const divergencias = TIPOS.map(([chave, nome]) => {
    const d = b[chave] || {};
    const exemplos = Array.isArray(d.exemplos) ? d.exemplos.slice(0, 20) : [];
    return { chave, nome, total: Math.max(0, Number(d.total) || 0), exemplos };
  });
  const totalDivergencias = divergencias.reduce((s, d) => s + d.total, 0);
  return {
    pedidos_disponivel: b.pedidos_disponivel !== false,
    pedidos_total: Math.max(0, Number(b.pedidos_total) || 0),
    receita_paga_centavos: Math.max(0, Number(b.receita_paga_centavos) || 0),
    pedidos_por_status: b.pedidos_por_status || {},
    divergencias,
    total_divergencias: totalDivergencias,
    ok: b.pedidos_disponivel !== false && totalDivergencias === 0,
    nota: 'Reconciliação só aponta divergência; nenhuma correção automática de acesso ou pedido.',
  };
}
module.exports = { montarReconciliacao, TIPOS };

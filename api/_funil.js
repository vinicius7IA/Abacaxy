// Métricas do funil comercial (Semana 4): monta as etapas a partir das contagens
// brutas do banco (RPC abacaxi_admin_funil). Conversão só existe com denominador
// real: etapa anterior zerada => null (nunca inventar %). Contagens são por
// período de cada evento, não coorte fechada — a tela/relatório deve dizer isso.
const ETAPAS = [
  ['pedidos_criados', 'Pedidos criados'],
  ['checkout_gerado', 'Checkout gerado'],
  ['pedidos_pagos', 'Pedidos pagos'],
  ['compradores_liberados', 'Compradores liberados'],
  ['contas_criadas', 'Contas criadas (1º acesso)'],
  ['senha_trocada', 'Senha inicial trocada'],
  ['empresas_com_conexao', 'Empresas com conexão'],
  ['empresas_com_video', 'Empresas com vídeo'],
];
function montarFunil(bruto) {
  const b = bruto || {};
  const topo = Number(b[ETAPAS[0][0]]) || 0;
  let anterior = null;
  const etapas = ETAPAS.map(([chave, nome]) => {
    const valor = Math.max(0, Number(b[chave]) || 0);
    const etapa = {
      chave, nome, valor,
      conversao_anterior_pct: anterior > 0 ? Math.round((valor / anterior) * 1000) / 10 : null,
      conversao_topo_pct: topo > 0 ? Math.round((valor / topo) * 1000) / 10 : null,
    };
    anterior = valor;
    return etapa;
  });
  return {
    dias: b.dias == null ? null : Number(b.dias),
    etapas,
    receita_paga_centavos: Math.max(0, Number(b.receita_paga_centavos) || 0),
    estornados_contestados: Math.max(0, Number(b.estornados_contestados) || 0),
    pedidos_por_status: b.pedidos_por_status || {},
    compradores_por_origem: b.compradores_por_origem || {},
    pedidos_disponivel: b.pedidos_disponivel !== false,
    nota: 'Contagens por período de cada evento (não é coorte fechada); conversão null = sem base no período.',
  };
}
module.exports = { montarFunil, ETAPAS };

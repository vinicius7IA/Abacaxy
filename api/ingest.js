// POST /api/ingest {tipo, payload} — entrada de eventos REAIS (agentes, rotinas, integrações, snapshots).
// Autenticação: Bearer INGEST_TOKEN (env). tipos: metricas_snapshot | agente_execucao | rotina_execucao |
// integracao_sync | atividade | chat. Snapshots são imutáveis (o banco recusa sobrescrever um dia).
const { env, bearer, safeEqual, rpc, send, origem, dentroDoLimite, erroResultadoExecucao, comInicioExecucao } = require('./_lib');
const TIPOS = ['metricas_snapshot', 'agente_execucao', 'rotina_execucao', 'integracao_sync', 'atividade', 'chat'];
module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  if (!env('INGEST_TOKEN') || !safeEqual(bearer(req), env('INGEST_TOKEN'))) {
    if (!(await dentroDoLimite('ingestfalha:' + origem(req), 20, 900))) return send(res, 429, { erro: 'muitas_tentativas' });
    return send(res, 401, { erro: 'nao_autorizado' });
  }
  const { tipo, payload } = req.body || {};
  if (!TIPOS.includes(tipo) || !payload || typeof payload !== 'object') return send(res, 400, { erro: 'tipo_ou_payload_invalido', tipos: TIPOS });
  if (tipo === 'agente_execucao') { const e = erroResultadoExecucao(payload.resultado); if (e) return send(res, 400, { erro: e }); Object.assign(payload, comInicioExecucao(payload)); }
  ['agente_id', 'ator'].forEach((k) => { if (payload[k] === 'ceo') payload[k] = 'caxy'; }); // Caxy tem um id só
  try { send(res, 200, await rpc('abacaxi_ingest', { p_tipo: tipo, p_payload: payload })); }
  catch (e) { send(res, e.status || 500, { erro: e.message }); }
};

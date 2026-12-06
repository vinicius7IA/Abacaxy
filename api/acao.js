// POST /api/acao (Bearer token de sessão) — ações HUMANAS no fluxo de produção.
// {acao:'aprovar'|'ajuste'|'mover', video_id, nota?, etapa?}. O ator_tipo 'humano' é definido AQUI,
// no servidor (nunca pelo navegador). As regras do fluxo são aplicadas pelo banco (abacaxi_video_etapa).
const { verify, bearer, rpc, send } = require('./_lib');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  const sessao = verify(bearer(req));
  if (!sessao) return send(res, 401, { erro: 'nao_autenticado' });
  const { acao, video_id, nota, etapa } = req.body || {};
  if (!video_id) return send(res, 400, { erro: 'video_id_obrigatorio' });
  const para = acao === 'aprovar' ? 9 : acao === 'ajuste' ? 7 : Number(etapa);
  if (!para) return send(res, 400, { erro: 'acao_invalida' });
  try {
    send(res, 200, await rpc('abacaxi_video_etapa', { p_payload: { video_id, etapa: para, nota: nota || null, ator: sessao.nome || 'Revisor humano', ator_tipo: 'humano' } }));
  } catch (e) { send(res, e.status || 400, { erro: String(e.message).replace(/^supabase_\d+: /, '') }); }
};

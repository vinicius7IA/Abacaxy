// GET /api/data (Bearer token de sessão) -> datasets do Supabase no mesmo formato de data/*.json,
// + atividades recentes e histórico do chat. GET /api/data?versao=1 -> só a versão (para o painel atualizar sozinho).
// Os textos longos das entregas (roteiros inteiros) vão só com o começo: o painel baixa o texto completo quando
// alguém abre "ler" (POST /api/acao {acao:'entrega_texto'}). Assim cada atualização fica leve.
const { env, sessaoDono, rpc, send } = require('./_lib');
const PREVIA = 600;
function enxugar(d) {
  const eps = d && d.datasets && d.datasets.episodios && d.datasets.episodios.payload && d.datasets.episodios.payload.episodios;
  if (!Array.isArray(eps)) return d;
  eps.forEach((e) => {
    const p = e && e.producao;
    if (!p || typeof p !== 'object') return;
    Object.keys(p).forEach((k) => {
      const it = p[k];
      if (it && typeof it.texto === 'string' && it.texto.length > PREVIA + 200) {
        p[k] = Object.assign({}, it, { texto: it.texto.slice(0, PREVIA), texto_parcial: true, texto_tam: it.texto.length });
      }
    });
  });
  return d;
}
module.exports = async (req, res) => {
  if (!(await sessaoDono(req))) return send(res, 401, { erro: 'nao_autenticado' });
  try {
    /* Tempo real: só para quem tem sessão. O canal de broadcast leva apenas "algo mudou" (sem dados); a leitura segue por aqui. */
    if (req.query && req.query.realtime) {
      if (!env('SUPABASE_URL') || !env('SUPABASE_ANON_KEY')) return send(res, 200, { ativo: false });
      return send(res, 200, { ativo: true, url: env('SUPABASE_URL').replace(/^http/, 'ws') + '/realtime/v1/websocket', apikey: env('SUPABASE_ANON_KEY'), topico: 'abacaxy-painel' });
    }
    if (req.query && req.query.versao) return send(res, 200, await rpc('abacaxi_versao', {}));
    send(res, 200, enxugar(await rpc('abacaxi_read', {})));
  } catch (e) { send(res, e.status || 500, { erro: e.message }); }
};

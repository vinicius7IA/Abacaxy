// Métricas das outras redes (Instagram, TikTok, Facebook) além do YouTube.
// Snapshot honesto: número só entra se foi lido de verdade; sem acesso = status
// "sem_acesso" e campos null (nunca 0 inventado).
const REDES = ['instagram', 'tiktok', 'facebook'];
const numOuNull = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Math.round(Number(v)));
function validarRedesSociais(a) {
  const lista = a && a.redes_sociais;
  if (!Array.isArray(lista) || !lista.length) throw new Error('redes_sociais obrigatório: lista com pelo menos uma conta');
  if (!String((a && a.agente_id) || '').trim()) throw new Error('agente_id obrigatório');
  const data = String((a && a.data) || new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Bahia' }));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error('data inválida (AAAA-MM-DD)');
  const contas = lista.map((c) => {
    const rede = String((c && c.rede) || '').toLowerCase();
    if (!REDES.includes(rede)) throw new Error('rede inválida: ' + rede + ' (use instagram, tiktok ou facebook)');
    const handle = String((c && c.handle) || '').trim();
    if (!handle) throw new Error('handle obrigatório em ' + rede);
    const status = c.status === 'sem_acesso' ? 'sem_acesso' : 'ok';
    const seguidores = status === 'sem_acesso' ? null : numOuNull(c.seguidores);
    if (status === 'ok' && seguidores == null) throw new Error('seguidores obrigatório (número lido) ou status sem_acesso: ' + handle);
    return { rede, handle, canal_id: c.canal_id || null, nome: c.nome || null, url: c.url || null,
      seguidores, posts: status === 'sem_acesso' ? null : numOuNull(c.posts),
      views: status === 'sem_acesso' ? null : numOuNull(c.views),
      curtidas: status === 'sem_acesso' ? null : numOuNull(c.curtidas),
      status, fonte: String(c.fonte || (a && a.fonte) || 'leitura manual').slice(0, 200),
      atualizado_em: c.atualizado_em || data };
  });
  return { data, fonte: String((a && a.fonte) || 'redes sociais').slice(0, 200), agente_id: a.agente_id, redes_sociais: contas };
}
// Última leitura de cada conta a partir dos snapshots diários (mais novo vence).
function ultimasRedes(snaps) {
  const por = {};
  (snaps || []).forEach((s) => (s.redes_sociais || []).forEach((c) => { por[c.rede + ':' + c.handle] = { ...c, data: s.data }; }));
  return Object.values(por).sort((x, y) => (y.seguidores || 0) - (x.seguidores || 0));
}
module.exports = { REDES, validarRedesSociais, ultimasRedes };

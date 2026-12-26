// POST /api/conta (sessão do painel) — o acesso por e-mail de quem usa o painel.
// {acao:'eu'} -> quem está logado e se ainda está na senha única antiga
// {acao:'criar_acesso', nome, email, senha} -> cria o acesso por e-mail. A 1ª vez (ninguém tem acesso ainda) vira o dono
//   e a senha única antiga deixa de valer na hora; depois, só o dono cria acessos para a equipe.
// {acao:'trocar_senha', atual, nova}
// {acao:'foto', foto:'data:image/jpeg;base64,...'} -> foto de perfil (até ~45 KB; vazio apaga)
const { env, sign, send, rpc, sessaoDono, hashSenha, conferirSenha, senhaFraca, emailValido, limparLegado, marcaSenha, dentroDoLimite, origem, urlPublica } = require('./_lib');

const { despachar, pushConfigurado } = require('./_push');
const TIPOS_PUSH = ['venda', 'comissao', 'postado', 'revisao', 'novo_tema'];

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  const s = await sessaoDono(req);
  if (!s) return send(res, 401, { erro: 'nao_autenticado' });
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  // senha e criação de acesso: limite curto (contra adivinhação); o resto (ex.: 'eu', chamado ao abrir o app) só contra abuso
  const sensivel = b.acao === 'trocar_senha' || b.acao === 'criar_acesso';
  if (!(await dentroDoLimite(sensivel ? 'conta:' + origem(req) : 'contag:' + (s.uid || origem(req)), sensivel ? 20 : 240, sensivel ? 600 : 60))) return send(res, 429, { erro: 'muitos_pedidos' });
  try {
    // notificações no celular (Web Push): a chave pública vai para o navegador; a privada fica só na Vercel
    if (b.acao === 'push_chave') return send(res, 200, { configurado: pushConfigurado(), chave: env('VAPID_PUBLIC_KEY') || null, tipos: TIPOS_PUSH });
    if (/^push_/.test(b.acao)) {
      const sub = b.inscricao || {}, endpoint = String(sub.endpoint || b.endpoint || '');
      if (!/^https:\/\/[^\s]{10,800}$/.test(endpoint)) return send(res, 400, { erro: 'inscricao_invalida' });
      if (b.acao === 'push_inscrever') {
        // endpoint interno nem entra no banco (o envio confere de novo em _push);
        // ver/remover seguem aceitando o endpoint gravado, p/ limpar inscrição velha.
        if (!(await urlPublica(endpoint))) return send(res, 400, { erro: 'inscricao_invalida' });
        const k = sub.keys || {};
        if (!/^[A-Za-z0-9_-]{80,100}$/.test(k.p256dh || '') || !/^[A-Za-z0-9_-]{16,30}$/.test(k.auth || '')) return send(res, 400, { erro: 'inscricao_invalida' });
        const tipos = (Array.isArray(b.tipos) ? b.tipos : TIPOS_PUSH).filter((t) => TIPOS_PUSH.includes(t));
        await rpc('abacaxi_push', { p_payload: { op: 'inscrever', endpoint, p256dh: k.p256dh, auth: k.auth, conta: 'dono', usuario: s.uid || null, tipos, aparelho: String(b.aparelho || '').slice(0, 80) } });
        return send(res, 200, { ok: true });
      }
      if (b.acao === 'push_ver') return send(res, 200, (await rpc('abacaxi_push', { p_payload: { op: 'ver', endpoint } })) || { tipos: null });
      if (b.acao === 'push_remover') { await rpc('abacaxi_push', { p_payload: { op: 'remover', endpoint } }); return send(res, 200, { ok: true }); }
      if (b.acao === 'push_teste') { await rpc('abacaxi_push', { p_payload: { op: 'teste', endpoint } }); return send(res, 200, { ok: true, ...(await despachar()) }); }
    }
    if (b.acao === 'eu') {
      const n = await rpc('abacaxi_painel_usuario', { p_payload: { op: 'contar' } });
      const perfil = s.uid ? await rpc('abacaxi_painel_usuario', { p_payload: { op: 'perfil', id: s.uid } }) : null;
      return send(res, 200, { nome: (perfil && perfil.nome) || s.nome || '', email: perfil ? perfil.email : '', foto: (perfil && perfil.foto) || '', papel: s.papel || (s.uid ? 'equipe' : 'dono'), por_email: !!s.uid, acessos: (n && n.total) || 0,
        equipe: s.papel === 'dono' ? (await rpc('abacaxi_painel_usuario', { p_payload: { op: 'listar' } })).map(({ id, ...r }) => r) : undefined });
    }
    if (b.acao === 'criar_acesso') {
      const nome = String(b.nome || '').trim().slice(0, 120), email = String(b.email || '').trim().toLowerCase();
      if (!nome) return send(res, 400, { erro: 'Informe o nome.' });
      if (!emailValido(email)) return send(res, 400, { erro: 'E-mail inválido.' });
      const fraca = senhaFraca(b.senha); if (fraca) return send(res, 400, { erro: fraca });
      const n = await rpc('abacaxi_painel_usuario', { p_payload: { op: 'contar' } });
      const primeiro = !(n && n.total > 0);
      if (!primeiro && s.papel !== 'dono') return send(res, 403, { erro: 'Só o dono cria acessos para a equipe.' });
      const hashNovo = hashSenha(b.senha);
      const u = await rpc('abacaxi_painel_usuario', { p_payload: { op: 'criar', email, nome, senha_hash: hashNovo, papel: primeiro ? 'dono' : 'equipe' } });
      limparLegado();
      const exp = Date.now() + 7 * 24 * 3600 * 1000;
      // quem criou o próprio acesso (1ª vez) já recebe a sessão nova; a sessão da senha antiga deixa de valer
      return send(res, 200, { ok: true, papel: u.papel, token: primeiro ? sign({ exp, uid: u.id, nome: u.nome, papel: u.papel, email, sh: marcaSenha(hashNovo) }) : undefined });
    }
    if (b.acao === 'foto') {
      if (!s.uid) return send(res, 400, { erro: 'Crie primeiro o seu acesso por e-mail.' });
      const foto = String(b.foto || '');
      if (foto && (foto.length > 60000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto))) return send(res, 400, { erro: 'Foto inválida ou grande demais.' });
      await rpc('abacaxi_painel_usuario', { p_payload: { op: 'foto', id: s.uid, foto } });
      return send(res, 200, { ok: true });
    }
    if (b.acao === 'trocar_senha') {
      if (!s.uid) return send(res, 400, { erro: 'Crie primeiro o seu acesso por e-mail.' });
      const fraca = senhaFraca(b.nova); if (fraca) return send(res, 400, { erro: fraca });
      const lista = await rpc('abacaxi_painel_usuario', { p_payload: { op: 'listar' } });
      const eu = (lista || []).find((x) => x.id === s.uid);
      const reg = eu && await rpc('abacaxi_painel_usuario', { p_payload: { op: 'buscar', email: eu.email } });
      if (!reg || !conferirSenha(String(b.atual || ''), reg.senha_hash)) return send(res, 400, { erro: 'Senha atual incorreta.' });
      const hashNova = hashSenha(b.nova);
      await rpc('abacaxi_painel_usuario', { p_payload: { op: 'trocar_senha', id: s.uid, senha_hash: hashNova } });
      // token novo p/ esta sessão seguir; as outras sessões caem (marca da senha mudou)
      const exp = Date.now() + 7 * 24 * 3600 * 1000;
      return send(res, 200, { ok: true, token: sign({ exp, uid: s.uid, nome: s.nome || '', papel: s.papel, email: eu.email, sh: marcaSenha(hashNova) }) });
    }
    send(res, 400, { erro: 'acao_invalida' });
  } catch (e) {
    const m = String(e.message || '');
    send(res, /email_em_uso/.test(m) ? 409 : (e.status || 500), { erro: /email_em_uso/.test(m) ? 'Esse e-mail já tem acesso.' : 'Não foi possível agora.' });
  }
};

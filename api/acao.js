// POST /api/acao (Bearer token de sessão) — ações HUMANAS do painel.
// Produção: {acao:'aprovar'|'ajuste'|'mover', video_id, nota?, etapa?} · {acao:'comentar', video_id, texto} · {acao:'historico', video_id}
// Reunião: {acao:'reuniao', op:'entrar'|'ver'|'falar'|'levantar_mao'|'abaixar_mao'|'sair'|'ping'|'decidir'|'encerrar', reuniao:'reuniao-AAAA-MM-DD', texto?, cargo_id?, agente_id?, prazo?}
// Financeiro: {acao:'fin_lancar', lancamento:{...}} · {acao:'fin_remover', id}
// O ator_tipo 'humano' é definido AQUI, no servidor (nunca pelo navegador). Regras de negócio ficam no banco.
const { sessaoDono, rpc, send, dentroDoLimite, origem, env, hashSenha, emailValido } = require('./_lib');
const { despachar } = require('./_push');
const { despacharCaxy } = require('./_caxy');
const { montarFunil } = require('./_funil');
const { montarReconciliacao } = require('./_reconciliacao');
const { validarDefinicaoPlano } = require('./_plano');
const { TEMP_DIAS, gerarSenhaTemporaria } = require('./_primeiro-acesso');
async function processar(req, res) {
  if (req.method !== 'POST') return send(res, 405, { erro: 'metodo_nao_permitido' });
  const sessao = await sessaoDono(req);
  if (!sessao) return send(res, 401, { erro: 'nao_autenticado' });
  if (!(await dentroDoLimite('acao:' + (sessao.uid || origem(req)), 240, 60))) return send(res, 429, { erro: 'muitos_pedidos' });
  const ator = sessao.nome || 'Revisor humano';
  const b = req.body || {};
  try {
    // Financeiro é só do dono: papel equipe produz/aprova, mas não lança nem remove dinheiro.
    if ((b.acao === 'fin_lancar' || b.acao === 'fin_remover') && sessao.papel !== 'dono') return send(res, 403, { erro: 'so_o_dono' });
    // Restrição fina do papel equipe (lacuna 5): logs de segurança/cliente, remover
    // itens do painel (live/prompt/template/brand) e editar agente são só do dono.
    // Equipe segue listando/salvando itens, lendo logs de produção e aprovando.
    if (sessao.papel !== 'dono' && (
      (b.acao === 'logs' && ['seguranca', 'cliente'].includes(b.fonte)) ||
      (b.acao === 'itens' && b.op === 'remover') ||
      b.acao === 'agente_editar'
    )) return send(res, 403, { erro: 'so_o_dono' });
    if (b.acao === 'fin_lancar') return send(res, 200, await rpc('abacaxi_fin_lancar', { p_payload: { ...(b.lancamento || {}), ator, ator_tipo: 'humano' } }));
    // Itens do painel: lives, prompts/templates, brand book por canal
    if (b.acao === 'itens') {
      const op = String(b.op || ''), tipo = String(b.tipo || '');
      if (!['listar', 'salvar', 'remover'].includes(op) || !['live', 'prompt', 'template', 'brand'].includes(tipo)) return send(res, 400, { erro: 'pedido_invalido' });
      return send(res, 200, await rpc('abacaxi_itens', { p_payload: { op, tipo, id: b.id || null, dados: b.dados || {}, ator } }));
    }
    if (b.acao === 'logs') {
      const fontes = ['atividade', 'mcp', 'video', 'reuniao', 'seguranca', 'cliente'];
      const fonte = fontes.includes(b.fonte) ? b.fonte : null;
      const antes = b.antes && !isNaN(Date.parse(b.antes)) ? new Date(b.antes).toISOString() : null;
      return send(res, 200, await rpc('abacaxi_logs', { p_payload: { fonte, antes, q: String(b.q || '').slice(0, 80), limite: 60 } }));
    }
    if (b.acao === 'fin_remover') return send(res, 200, await rpc('abacaxi_fin_remover', { p_id: b.id, p_ator: ator }));
    // Modo administrador: só o dono. Vê todos os clientes, libera e-mails de compradores e redefine senha.
    if (/^admin_/.test(b.acao || '')) {
      if (!sessao.uid || sessao.papel !== 'dono') return send(res, 403, { erro: 'so_o_dono' });
      if (b.acao === 'admin_visao') return send(res, 200, await rpc('abacaxi_admin_visao', {}));
      if (b.acao === 'admin_funil') {
        const dias = [7, 30, 90].includes(Number(b.dias)) ? Number(b.dias) : null;
        try { return send(res, 200, montarFunil(await rpc('abacaxi_admin_funil', { p_payload: { dias } }))); }
        catch (e) {
          if (/PGRST202|abacaxi_admin_funil|404/.test(e.message)) return send(res, 503, { erro: 'funil_sem_banco', detalhe: 'Migration 047 (métricas do funil) ainda não aplicada.' });
          throw e;
        }
      }
      if (b.acao === 'admin_reconciliacao') {
        try { return send(res, 200, montarReconciliacao(await rpc('abacaxi_admin_reconciliacao', { p_payload: {} }))); }
        catch (e) {
          if (/PGRST202|abacaxi_admin_reconciliacao|404/.test(e.message)) return send(res, 503, { erro: 'reconciliacao_sem_banco', detalhe: 'Migration 051 (reconciliação) ainda não aplicada.' });
          throw e;
        }
      }
      if (b.acao === 'admin_plano') {
        const v = validarDefinicaoPlano(b);
        if (!v.ok) return send(res, 400, { erro: v.erro });
        try { return send(res, 200, await rpc('abacaxi_admin_plano', { p_payload: v.payload })); }
        catch (e) {
          if (/PGRST202|abacaxi_admin_plano|404/.test(e.message)) return send(res, 503, { erro: 'plano_sem_banco', detalhe: 'Migration 048 (limites por plano) ainda não aplicada.' });
          if (/empresa_nao_encontrada/.test(e.message)) return send(res, 404, { erro: 'Empresa não encontrada.' });
          throw e;
        }
      }
      if (b.acao === 'admin_liberar') {
        const emails = String(b.emails || '').split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(emailValido).slice(0, 500);
        if (!emails.length) return send(res, 400, { erro: 'Nenhum e-mail válido.' });
        return send(res, 200, await rpc('abacaxi_admin_compradores', { p_payload: { op: 'liberar', emails, nome: String(b.nome || '').slice(0, 120), origem: 'manual' } }));
      }
      if (b.acao === 'admin_remover') return send(res, 200, await rpc('abacaxi_admin_compradores', { p_payload: { op: 'remover', email: String(b.email || '') } }));
      if (b.acao === 'admin_senha_temp') {
        // Senha temporária individual p/ comprador ainda sem conta: mostrada uma vez, só o hash vai ao banco.
        const email = String(b.email || '').trim().toLowerCase();
        if (!emailValido(email)) return send(res, 400, { erro: 'E-mail inválido.' });
        const temporaria = gerarSenhaTemporaria();
        const expira = new Date(Date.now() + TEMP_DIAS * 86400000).toISOString();
        try { await rpc('abacaxi_admin_compradores', { p_payload: { op: 'senha_temp', email, nome: String(b.nome || '').slice(0, 120), senha_hash: hashSenha(temporaria), expira_em: expira } }); }
        catch (e) {
          if (/conta_ja_existe/.test(e.message || '')) return send(res, 409, { erro: 'Este e-mail já tem conta. Use redefinir senha.' });
          if (/PGRST202|senha_temp|column|404/.test(e.message || '')) return send(res, 503, { erro: 'senha_temp_sem_banco', detalhe: 'Migration 049 (senha temporária individual) ainda não aplicada.' });
          throw e;
        }
        return send(res, 200, { ok: true, email, senha_temporaria: temporaria, expira_em: expira, aviso: 'Mostre esta senha para o comprador agora: ela aparece só esta vez, vale ' + TEMP_DIAS + ' dias e ele troca no primeiro acesso.' });
      }
      if (b.acao === 'admin_redefinir') {
        // Redefinir gera temporária individual (nunca a compartilhada do grupo), mostrada uma vez.
        const temporaria = gerarSenhaTemporaria();
        await rpc('abacaxi_admin_compradores', { p_payload: { op: 'redefinir', usuario_id: String(b.usuario_id || ''), senha_hash: hashSenha(temporaria) } });
        return send(res, 200, { ok: true, senha_temporaria: temporaria, aviso: 'Mostre esta senha para o cliente agora: ela aparece só esta vez e ele troca no próximo acesso.' });
      }
      return send(res, 400, { erro: 'acao_desconhecida' });
    }
    if (b.acao === 'criar') {
      const v = b.video || {};
      if (!v.canal_id || !String(v.titulo || '').trim()) return send(res, 400, { erro: 'canal_e_titulo_obrigatorios' });
      const id = v.canal_id + '-' + String(v.titulo).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) + '-' + Date.now().toString(36);
      return send(res, 200, await rpc('abacaxi_upsert_video', { p_payload: { id, canal_id: v.canal_id, titulo: String(v.titulo).trim(), formato: v.formato || 'longo', etapa: 1, data_prevista: v.data_prevista || null, ator } }));
    }
    // Escritório: o Presidente comanda os agentes (tarefa, conversa, mover de sala, dar nome)
    // Texto completo de uma entrega (o /api/data manda só o começo dos roteiros longos)
    if (b.acao === 'entrega_texto') return send(res, 200, await rpc('abacaxi_entrega_texto', { p_video: String(b.video_id || ''), p_etapa: String(b.etapa || '') }));
    // Escritório: reuniões acontecendo agora e quem está dentro (presença real)
    if (b.acao === 'reuniao_historico') {
      const id = b.reuniao && /^reuniao-\d{4}-\d{2}-\d{2}(-[a-z0-9-]{1,60})?$/.test(String(b.reuniao)) ? String(b.reuniao) : null;
      return send(res, 200, await rpc('abacaxi_reuniao_historico', { p_reuniao: id }));
    }
    if (b.acao === 'reunioes_ativas') return send(res, 200, { reunioes: (await rpc('abacaxi_reunioes_ativas', {})) || [] });
    if (b.acao === 'reuniao') {
      /* nomes oficiais (iguais aos da ferramenta abacaxy_reuniao): entrar, ver, falar, levantar_mao, abaixar_mao, sair.
         Só do Presidente no app: ping (presença), decidir, encerrar. Nomes antigos continuam aceitos. */
      const ALIAS = { iniciar: 'entrar', listar: 'ver', mao: 'levantar_mao', abaixar: 'abaixar_mao' };
      const op = ALIAS[b.op] || (['entrar', 'ver', 'falar', 'levantar_mao', 'abaixar_mao', 'sair', 'ping', 'decidir', 'encerrar'].includes(b.op) ? b.op : 'ver');
      const reu = String(b.reuniao || '');
      const chamar = (extra) => rpc('abacaxi_reuniao', { p_payload: { reuniao: reu, ator, ator_tipo: 'humano', ...extra } });
      /* o Presidente só fala/entra/sai por ele mesmo; pode abaixar a mão de outra pessoa (dar a palavra) */
      const quem = op === 'abaixar_mao' && b.quem ? String(b.quem) : 'presidente';
      const r = await chamar({ acao: op, quem, texto: b.texto || null, cargo_id: b.cargo_id || null, agente_id: b.agente_id || null, prazo: b.prazo || null, desde: b.desde || null, via: op === 'entrar' ? 'app' : null });
      const ia = !!process.env.MODEL_API_KEY;
      /* o Caxy do app (IA de verdade) entra e sai junto com o Presidente — só se a IA estiver ligada */
      if (ia && op === 'entrar') await chamar({ acao: 'entrar', quem: 'caxy', via: 'app' }).catch(() => null);
      if (ia && op === 'sair') {
        const est = await chamar({ acao: 'ver' }).catch(() => null);
        const cx = est && (est.presentes || []).find((p) => p.quem === 'caxy' && p.via === 'app');
        if (cx) await chamar({ acao: 'sair', quem: 'caxy' }).catch(() => null);
      }
      if (op === 'ver' && r) r.ia = ia;
      return send(res, 200, r);
    }
    if (b.acao === 'tarefa_criar') return send(res, 200, await rpc('abacaxi_tarefa_criar', { p_payload: { cargo_id: b.cargo_id, agente_id: b.agente_id || null, titulo: b.titulo, descricao: b.descricao || null, ator } }));
    if (b.acao === 'tarefa_status') return send(res, 200, await rpc('abacaxi_tarefa_atualizar', { p_payload: { id: b.id, status: b.status, ator, ator_tipo: 'humano' } }));
    if (b.acao === 'agente_msg') return send(res, 200, await rpc('abacaxi_agente_msg', { p_payload: { agente_id: b.agente_id, texto: b.texto, de: 'presidente', ator } }));
    if (b.acao === 'agente_conversa') return send(res, 200, { mensagens: await rpc('abacaxi_agente_conversa', { p_agente: String(b.agente_id || '') }) });
    if (b.acao === 'agente_editar') return send(res, 200, await rpc('abacaxi_agente_editar', { p_payload: { agente_id: b.agente_id, cargo_id: b.cargo_id || null, nome_pessoa: b.nome_pessoa || null, ator } }));
    if (!b.video_id) return send(res, 400, { erro: 'video_id_obrigatorio' });
    if (b.acao === 'comentar') return send(res, 200, await rpc('abacaxi_video_comentar', { p_payload: { video_id: b.video_id, texto: b.texto, ator, ator_tipo: 'humano' } }));
    if (b.acao === 'video_link') {
      const url = String(b.url || '').trim();
      if (url && !/^https:\/\//.test(url)) return send(res, 400, { erro: 'o link precisa começar com https://' });
      return send(res, 200, await rpc('abacaxi_upsert_video', { p_payload: { id: b.video_id, video_revisao_url: url || null, ator } }));
    }
    if (b.acao === 'historico') return send(res, 200, await rpc('abacaxi_video_historico', { p_video: b.video_id }));
    if (b.acao === 'mover_fase') return send(res, 200, await rpc('abacaxi_video_fase', { p_payload: { video_id: b.video_id, fase: b.fase, nota: b.nota || null, ator, ator_tipo: 'humano' } }));
    const para = b.acao === 'aprovar' ? 9 : b.acao === 'ajuste' ? 7 : Number(b.etapa);
    if (!para) return send(res, 400, { erro: 'acao_invalida' });
    send(res, 200, await rpc('abacaxi_video_etapa', { p_payload: { video_id: b.video_id, etapa: para, nota: b.nota || null, ator, ator_tipo: 'humano' } }));
  } catch (e) { send(res, e.status || 400, { erro: String(e.message).replace(/^supabase_\d+: /, '') }); }
}

// envia os avisos do celular gerados por esta ação antes de responder (a Vercel pode congelar depois da resposta)
module.exports = async (req, res) => {
  const json = res.json.bind(res); let corpo, tem = false;
  res.json = (b) => { corpo = b; tem = true; return res; };
  try { await processar(req, res); } finally {
    if (tem && res.statusCode < 400) { await despachar().catch(() => {}); await despacharCaxy().catch(() => {}); } // aprovação/ajuste chega ao Caxy antes de responder
    res.json = json; if (tem) json(corpo);
  }
};

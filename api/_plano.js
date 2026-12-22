// Limites por plano (Semana 4). Hoje a oferta é ÚNICA (R$ 997): existe um plano
// só, 'unico', e os tetos abaixo são exatamente os que já valiam no código
// (5 usuários/empresa, 5 vídeos abertos, 1 conexão de cada tipo) — nada muda
// para quem já usa. O dono pode ajustar os tetos de uma empresa (admin_plano);
// valor inválido é ignorado, nunca vira teto zero nem ilimitado por acidente.
// Plano novo (preço/limites diferentes) é decisão do Vinícius: entra aqui e na
// migration, nunca inventado na tela.
const PLANOS = {
  unico: {
    nome: 'Abacaxy (oferta única)',
    limites: { usuarios: 5, videos_abertos: 5, conexoes_por_tipo: 1 },
  },
};
// Faixas sãs por chave: fora disso o valor é preso na faixa (clamp), não aceito cru.
const FAIXAS = { usuarios: [1, 50], videos_abertos: [1, 100], conexoes_por_tipo: [1, 10] };

function sanitizarLimites(bruto) {
  const out = {};
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return out;
  for (const chave of Object.keys(FAIXAS)) {
    if (bruto[chave] == null) continue;
    const n = Number(bruto[chave]);
    if (!Number.isFinite(n)) continue;
    const [min, max] = FAIXAS[chave];
    out[chave] = Math.min(max, Math.max(min, Math.trunc(n)));
  }
  return out;
}

function planoDaEmpresa(empresa) {
  const id = empresa && PLANOS[empresa.plano] ? empresa.plano : 'unico';
  return { id, nome: PLANOS[id].nome };
}

function limitesDaEmpresa(empresa) {
  const { id } = planoDaEmpresa(empresa);
  return { ...PLANOS[id].limites, ...sanitizarLimites(empresa && empresa.limites) };
}

function avaliarLimite(chave, uso, empresa) {
  const limite = limitesDaEmpresa(empresa)[chave];
  const u = Math.max(0, Math.trunc(Number(uso) || 0));
  return { chave, uso: u, limite, restante: Math.max(0, limite - u), atingido: u >= limite };
}

function resumoPlano(empresa, uso) {
  const { id, nome } = planoDaEmpresa(empresa);
  const u = uso || {};
  return {
    plano: id,
    nome,
    limites: limitesDaEmpresa(empresa),
    uso: {
      usuarios: avaliarLimite('usuarios', u.usuarios, empresa),
      videos_abertos: avaliarLimite('videos_abertos', u.videos_abertos, empresa),
    },
  };
}

// Valida o pedido do dono (admin_plano). Só plano que existe de verdade e
// limites sanitizados chegam ao banco; o resto é erro claro, sem gravar nada.
function validarDefinicaoPlano(b) {
  const corpo = b || {};
  const op = corpo.op === 'listar' ? 'listar' : 'definir';
  if (op === 'listar') return { ok: true, payload: { op } };
  const empresaId = String(corpo.empresa_id || '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(empresaId)) {
    return { ok: false, erro: 'empresa_id inválido.' };
  }
  const plano = String(corpo.plano || 'unico').trim().toLowerCase();
  if (!PLANOS[plano]) return { ok: false, erro: 'Plano desconhecido: ' + plano + '. Hoje só existe o plano unico.' };
  if (corpo.limites != null && (typeof corpo.limites !== 'object' || Array.isArray(corpo.limites))) {
    return { ok: false, erro: 'limites precisa ser um objeto.' };
  }
  return { ok: true, payload: { op, empresa_id: empresaId, plano, limites: sanitizarLimites(corpo.limites) } };
}

module.exports = { PLANOS, FAIXAS, sanitizarLimites, planoDaEmpresa, limitesDaEmpresa, avaliarLimite, resumoPlano, validarDefinicaoPlano };

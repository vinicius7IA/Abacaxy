/* producao.js · #/producao · Quadro de produção no estilo Trello, só que automático.
   Listas = etapas. Cartões = vídeos. Agentes movem os cartões sozinhos (MCP) entre 1 e 8;
   Revisão humana (8) → você aprova (9) → o agente agenda/publica (10/11).
   Regras valem NO BANCO (abacaxi_video_etapa): agente não aprova; nada publica sem aprovação humana.
   Sem backend, ações ficam só neste navegador (modo local, sinalizado). */
(function () {
  'use strict';
  var A = window.Abacaxi;
  /* 12 ETAPAS ÚNICAS, nenhuma combina duas coisas. `etapa` = posição 1–12 = coluna. Cada etapa tem campo, status, responsável e critério de
     pronto (o banco calcula `falta`, `etapa_pronta` e `etapas_status` de cada cartão); o cartão só avança com a etapa de onde sai 100% concluída. */
  var LABEL = ['', 'Pauta', 'Roteiro', 'Capa', 'Thumbnail', 'Descrição', 'Link de afiliado', 'Áudio', 'Montagem', 'Revisão', 'Aprovado', 'Agendado', 'No ar'];
  var GRUPOS = { producao: { nome: 'Agentes produzem', cor: '#8b5cf6' }, revisao: { nome: 'Você revisa', cor: '#f5b83d' }, publicacao: { nome: 'Publicação', cor: '#a3e635' } };
  var ETAPAS = [
    { id: 'pauta', nome: 'Pauta', grupo: 'producao', resp: 'Pauteiro', campo: 'pauta (texto)', pronto: 'entrega pronta com o texto da pauta' },
    { id: 'roteiro', nome: 'Roteiro', grupo: 'producao', resp: 'Roteirista do canal', campo: 'roteiro (texto)', pronto: 'entrega pronta com o texto do roteiro' },
    { id: 'capa', nome: 'Capa', grupo: 'producao', resp: 'Diretor de arte', campo: 'capa_url', pronto: 'imagem da CAPA do livro/produto (diferente da thumbnail)' },
    { id: 'thumbnail', nome: 'Thumbnail', grupo: 'producao', resp: 'Diretor de arte', campo: 'thumb_url', pronto: 'imagem da MINIATURA do YouTube (diferente da capa)' },
    { id: 'descricao', nome: 'Descrição', grupo: 'producao', resp: 'Descrição', campo: 'descrição (texto)', pronto: 'título, descrição e tags prontos' },
    { id: 'afiliado', nome: 'Link de afiliado', grupo: 'producao', resp: 'Gerente de afiliados', campo: 'afiliado', pronto: 'link + sub_id + comissão (%)' },
    { id: 'audio', nome: 'Áudio', grupo: 'producao', resp: 'Locutor', campo: 'áudio (arquivo)', pronto: 'link do ARQUIVO do áudio' },
    { id: 'montagem', nome: 'Montagem', grupo: 'producao', resp: 'Editor', campo: 'montagem (arquivo) + video_revisao_url', pronto: 'ARQUIVO do vídeo final + vídeo Não listado no YouTube' },
    { id: 'revisao', nome: 'Revisão', grupo: 'revisao', resp: 'Você ou Assistente de Aprovação', campo: 'revisão', pronto: 'vídeo assistido e aprovado' },
    { id: 'aprovado', nome: 'Aprovado', grupo: 'publicacao', resp: 'Você', campo: 'checklist de upload', pronto: 'aprovação + vídeo + thumbnail + descrição + afiliado' },
    { id: 'agendado', nome: 'Agendado', grupo: 'publicacao', resp: 'Publicador', campo: 'agendado_para', pronto: 'data e hora reais do agendamento no Studio' },
    { id: 'no_ar', nome: 'No ar', grupo: 'publicacao', resp: 'Publicador', campo: 'url_publica + data_publicacao', pronto: 'link público e data de publicação' }
  ];
  var LISTAS = ETAPAS.map(function (e, i) { return { id: e.id, nome: e.nome, etapas: [i + 1], drop: i + 1, grupo: e.grupo }; });
  function faseDe(ep) { return LISTAS[Math.min(Math.max((ep.etapa || 1), 1), 12) - 1].id; }
  function ordemDe(ep) { return Math.min(Math.max((ep.etapa || 1), 1), 12); }
  var STATUS_ROT = { pronta: 'pronta', fazendo: 'fazendo', pendente: 'pendente', sem_prova: 'passou sem prova' };
  var ALERTAS = {
    capa_igual_thumb: 'capa = thumbnail', aprovado_sem_agendamento: 'aprovado sem agendamento', audio_pronto_sem_arquivo: 'áudio pronto sem arquivo',
    montagem_pronta_sem_arquivo: 'montagem pronta sem arquivo', sem_afiliado: 'sem link de afiliado'
  };
  var COR_CANAL = { dobra: '#ef4444', 'prima-rica': '#eab308', 'infantil-cristao': '#38bdf8', 'professor-historia': '#a16207', 'explicando-financas': '#eab308', 'goat-gta6': '#d946ef' };
  var CURTO = { dobra: 'Dobra', 'prima-rica': 'Prima Rica', 'infantil-cristao': 'Bíblia Kids', 'professor-historia': 'Prof. História', 'explicando-financas': 'Explicando Finanças', 'goat-gta6': 'GOAT GTA 6' };
  var PALETA_EXTRA = ['#22c55e', '#f97316', '#8b5cf6', '#14b8a6', '#ec4899'];
  /* Canal novo sem cor fixa: cor estável a partir do id. */
  function corDe(id) {
    if (COR_CANAL[id]) return COR_CANAL[id];
    var h = 0; String(id || '').split('').forEach(function (ch) { h = (h * 31 + ch.charCodeAt(0)) >>> 0; });
    return PALETA_EXTRA[h % PALETA_EXTRA.length];
  }
  var FORMATO = { longo: 'Vídeo longo', short: 'Short', reel: 'Reel', carrossel: 'Carrossel', post: 'Post', story: 'Story', trailer: 'Trailer' };
  var TONS = ['#6b705c', '#2f4156', '#8b6f5a', '#4a5a52', '#5b6470', '#7a5c4a', '#3b4252'];
  var LOCAL_KEY = 'abacaxy_fluxo_local';
  var filtros = { busca: '', canal: '', formato: '', membro: '', atrasados: false, alerta: '' };
  var recolhidas = {};
  var QUADRO = null; /* quadro aberto: { mount, recarregar } · o tempo real só troca os cartões, sem perder a rolagem */
  var compacto = localStorage.getItem('abacaxy_quadro_compacto') === '1';
  /* modo de visualização: quadro (cartões por etapa) ou linha de produção (o que está saindo agora) */
  var MODO = ['linha', 'agenda'].indexOf(localStorage.getItem('abacaxy_prod_modo')) >= 0 ? localStorage.getItem('abacaxy_prod_modo') : 'quadro';
  function modoHTML() {
    return '<div class="tb-modo" role="tablist" aria-label="Modo de visualização">' +
      '<button type="button" role="tab" data-modo="quadro" aria-selected="' + (MODO === 'quadro') + '">Quadro</button>' +
      '<button type="button" role="tab" data-modo="linha" aria-selected="' + (MODO === 'linha') + '">Linha de produção</button>' +
      '<button type="button" role="tab" data-modo="agenda" aria-selected="' + (MODO === 'agenda') + '">Agenda</button></div>';
  }
  /* filtros de canal e formato: os mesmos no Quadro, na Linha de produção e na Agenda */
  function passaBase(ep) {
    if (filtros.canal && ep.canal_id !== filtros.canal) return false;
    if (filtros.formato && (ep.formato || 'longo') !== filtros.formato) return false;
    return true;
  }
  function barraFiltros() {
    var todos = (A.data.episodios && A.data.episodios.episodios) || [];
    var canais = (A.data.canais && A.data.canais.canais) || [];
    var nCanal = {}, nFmt = {};
    todos.forEach(function (e) { nCanal[e.canal_id] = (nCanal[e.canal_id] || 0) + 1; if (!filtros.canal || e.canal_id === filtros.canal) { var f = e.formato || 'longo'; nFmt[f] = (nFmt[f] || 0) + 1; } });
    var ativo = filtros.canal || filtros.formato;
    return '<div class="pf-bar" role="group" aria-label="Filtrar produção">' +
      '<label class="pf' + (filtros.canal ? ' on' : '') + '"><span>Canal</span><select data-pf="canal"><option value="">Todos os canais</option>' + canais.map(function (c) { return '<option value="' + esc(c.id) + '"' + (filtros.canal === c.id ? ' selected' : '') + '>' + esc(c.nome) + ' (' + (nCanal[c.id] || 0) + ')</option>'; }).join('') + '</select></label>' +
      '<label class="pf' + (filtros.formato ? ' on' : '') + '"><span>Formato</span><select data-pf="formato"><option value="">Todos os formatos</option>' + Object.keys(FORMATO).map(function (f) { return '<option value="' + f + '"' + (filtros.formato === f ? ' selected' : '') + '>' + FORMATO[f] + ' (' + (nFmt[f] || 0) + ')</option>'; }).join('') + '</select></label>' +
      (ativo ? '<button type="button" class="pf-limpar" data-pf-limpar>Limpar</button>' : '') + '</div>';
  }
  function ligarFiltros(params, mount, depois) {
    mount.querySelectorAll('[data-pf]').forEach(function (el) { el.onchange = function () { filtros[el.getAttribute('data-pf')] = el.value; (depois || function () { render(params, mount); })(); }; });
    var l = mount.querySelector('[data-pf-limpar]'); if (l) l.onclick = function () { filtros.canal = ''; filtros.formato = ''; (depois || function () { render(params, mount); })(); };
  }
  function ligarModo(params, mount) {
    mount.querySelectorAll('[data-modo]').forEach(function (b) {
      b.onclick = function () { var m = b.getAttribute('data-modo'); if (m === MODO) return; MODO = m; localStorage.setItem('abacaxy_prod_modo', m); QUADRO = null; render(params, mount); };
    });
  }
  function renderLinha(params, mount) {
    mount.innerHTML =
      '<div class="tb-top"><div class="tb-title"><h1 class="page-title">Produção</h1>' + modoHTML() + '</div></div>' + barraFiltros() +
      '<div class="tb-linha" id="tb-linha"></div><dialog id="ag-dlg" class="dlg ag-dlg"></dialog>';
    ligarModo(params, mount); ligarFiltros(params, mount);
    var box = mount.querySelector('#tb-linha'), d = mount.querySelector('#ag-dlg');
    function redesenhar() { if (!A.linha) { box.innerHTML = '<p class="tb-dim">Linha de produção não disponível.</p>'; return; } box.innerHTML = A.linha.html(passaBase); A.linha.ligar(box, d, redesenhar); }
    redesenhar();
    QUADRO = { mount: mount, recarregar: function () { if (d.open) return; redesenhar(); } };
  }
  function renderAgenda(params, mount) {
    mount.innerHTML = '<div class="tb-top"><div class="tb-title"><h1 class="page-title">Produção</h1>' + modoHTML() + '</div></div>' + barraFiltros() + '<div class="ag" id="ag-box"></div>';
    ligarModo(params, mount); ligarFiltros(params, mount);
    var box = mount.querySelector('#ag-box');
    if (!A.agendaProd) { box.innerHTML = '<p class="tb-dim">Agenda não disponível.</p>'; return; }
    var o = {
      eps: function () { return ((A.data.episodios && A.data.episodios.episodios) || []).filter(passaBase); },
      filtrado: !!(filtros.canal || filtros.formato),
      canais: function () { return (A.data.canais && A.data.canais.canais) || []; },
      cor: corDe, nome: function (id) { return CURTO[id] || nomeCanal(id); }, capa: capaDe,
      etapa: function (n) { return LABEL[n]; },
      abrirNoQuadro: function (ep) { filtros.busca = ep.titulo || ''; MODO = 'quadro'; localStorage.setItem('abacaxy_prod_modo', 'quadro'); QUADRO = null; render(params, mount); }
    };
    A.agendaProd.render(box, o);
    QUADRO = { mount: mount, recarregar: function () { if (box.querySelector('dialog[open]')) return; A.agendaProd.render(box, o); } };
  }
  try { recolhidas = JSON.parse(localStorage.getItem('abacaxy_listas_recolhidas') || '{}'); } catch (e) { recolhidas = {}; }

  function esc(v) { return A.utils.escapeHtml(v); }
  function hoje() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function lerLocal() { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'); } catch (e) { return {}; } }
  function gravarLocal(m) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(m)); } catch (e) {} }
  function listaDe(x) {
    var id = typeof x === 'object' ? faseDe(x) : typeof x === 'string' ? x : (LISTAS[x - 1] || LISTAS[0]).id;
    for (var i = 0; i < LISTAS.length; i++) if (LISTAS[i].id === id) return LISTAS[i];
    return LISTAS[0];
  }
  /* "sáb, 14 dez · 15:00" no horário de Brasília (agendado_para vem do Studio) */
  function quandoAg(iso) {
    var d = new Date(iso); if (!iso || isNaN(d)) return '';
    var o = { timeZone: 'America/Bahia' };
    return d.toLocaleDateString('pt-BR', Object.assign({ weekday: 'short', day: '2-digit', month: 'short' }, o)).replace('.', '') + (/T\d/.test(iso) ? ' · ' + d.toLocaleTimeString('pt-BR', Object.assign({ hour: '2-digit', minute: '2-digit' }, o)) : '');
  }
  function hostLink(u) { try { return new URL(u).host.replace(/^www\./, '') + new URL(u).pathname.replace(/\/$/, ''); } catch (e) { return u; } }
  function nomeCanal(id) { var l = (A.data.canais && A.data.canais.canais) || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i].nome; return CURTO[id] || id; }
  function logoCanal(id) { var l = (A.data.canais && A.data.canais.canais) || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i].logo_url || ''; return ''; }

  function agente(id) {
    if (id === 'humano') return { id: 'humano', nome: 'Você', humano: true };
    var l = (A.data.agentes && A.data.agentes.agentes) || [];
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return { id: id, nome: l[i].nome_pessoa || l[i].nome, cargo: l[i].nome };
    return { id: id, nome: id };
  }
  function membro(ep) { return agente(ep.responsavel_etapa || ep.responsavel || 'humano'); }
  function avatar(ag, grande) {
    var cls = 'tb-av' + (grande ? ' lg' : '');
    if (ag.humano) return '<span class="' + cls + ' hum" title="Você">EU</span>';
    var h = 0; for (var i = 0; i < ag.id.length; i++) h = (h * 31 + ag.id.charCodeAt(i)) >>> 0;
    var ini = ag.nome.split(' ').filter(function (w) { return w.length > 2; }).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
    return '<span class="' + cls + '" style="background:' + TONS[h % TONS.length] + '" title="' + esc(ag.nome) + '">' + esc(ini) + '</span>';
  }
  function atrasado(ep) { return ep.data_prevista && ep.etapa < 10 && ep.data_prevista.slice(0, 10) < hoje(); }
  function prazoCurto(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + ' ' + ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+m[2] - 1] : ''; }

  var IC = {
    relogio: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    check: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 12l3 3 5-6"/></svg>',
    balao: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>',
    texto: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
    link: '<svg viewBox="0 0 24 24"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>',
    afiliado: '<svg viewBox="0 0 24 24"><path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/></svg>',
    robo: '<svg viewBox="0 0 24 24"><rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01"/></svg>',
    filtro: '<svg viewBox="0 0 24 24"><path d="M3 5h18l-7 8v6l-4-2v-4z"/></svg>',
    mais: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    seta: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
    fechar: '<svg viewBox="0 0 24 24"><path d="M14 6l-6 6 6 6M19 5v14"/></svg>',
    abrir: '<svg viewBox="0 0 24 24"><path d="M10 6l6 6-6 6M5 5v14"/></svg>'
  };

  function passa(ep) {
    if (filtros.canal && ep.canal_id !== filtros.canal) return false;
    if (filtros.formato && (ep.formato || 'longo') !== filtros.formato) return false;
    if (filtros.membro && membro(ep).id !== filtros.membro) return false;
    if (filtros.atrasados && !atrasado(ep) && !ep.travado) return false;
    if (filtros.alerta && (ep.alertas || []).indexOf(filtros.alerta) < 0) return false;
    if (filtros.busca && ((ep.titulo || '') + ' ' + (ep.autor || '') + ' ep' + ep.numero + ' ' + nomeCanal(ep.canal_id)).toLowerCase().indexOf(filtros.busca.toLowerCase()) < 0) return false;
    return true;
  }
  function filtrosAtivos() { return ['membro', 'alerta'].filter(function (k) { return filtros[k]; }).length + (filtros.atrasados ? 1 : 0) + (filtros.busca ? 1 : 0); }

  /* ---------------------------------------------------------------- cartão */
  function cartaoHTML(ep, idx) {
    var fmt = ep.formato || 'longo', lista = listaDe(ep), m = membro(ep), rev = ep.revisao;
    var passos = ordemDe(ep), cor = corDe(ep.canal_id);
    var badges = '';
    if (ep.data_prevista && ep.etapa < 12) badges += '<span class="tb-bdg' + (atrasado(ep) ? ' late' : '') + '" title="Prazo">' + IC.relogio + prazoCurto(ep.data_prevista) + '</span>';
    if (ep.observacoes && ep.observacoes.length) badges += '<span class="tb-bdg" title="Tem descrição">' + IC.texto + '</span>';
    badges += '<span class="tb-bdg' + (passos === 12 ? ' done' : '') + '" title="Processo: etapa ' + passos + ' de 12">' + IC.check + passos + '/12</span>';
    if (ep.comentarios_n) badges += '<span class="tb-bdg" title="Comentários">' + IC.balao + ep.comentarios_n + '</span>';
    if (ep.capa_url) badges += '<span class="tb-bdg" title="Capa do livro/produto registrada (separada da thumbnail)">capa</span>';
    if (ep.afiliado && ep.afiliado.url) badges += '<span class="tb-bdg ok" title="Link de afiliado' + (ep.afiliado.comissao_pct != null ? ' · comissão ' + ep.afiliado.comissao_pct + '%' : '') + '">' + IC.afiliado + (ep.afiliado.comissao_pct != null ? ep.afiliado.comissao_pct + '%' : '') + '</span>';
    if (ep.etapa_sub) badges += '<span class="tb-bdg" title="Subestado">' + esc(ep.etapa_sub) + '</span>';
    if (ep.url_publica) badges += '<span class="tb-bdg" title="No ar">' + IC.link + '</span>';
    else if (ep.video_revisao_url) badges += '<span class="tb-bdg" title="Vídeo para revisão enviado">▶</span>';
    else if (ep.etapa >= 10 && ep.etapa < 12) badges += '<span class="tb-bdg semlink" title="Aprovado sem link do vídeo para revisão">sem link</span>';
    var capa = capaDe(ep);
    if (!capa && ep.etapa >= 5) badges += '<span class="tb-bdg semlink" title="O agente ainda não enviou a thumbnail deste vídeo">sem thumb</span>';
    var nProd = ep.producao ? Object.keys(ep.producao).filter(function (k) { return ep.producao[k].status === 'pronto'; }).length : 0;
    if (nProd) badges += '<span class="tb-bdg" title="Etapas com entrega registrada"><svg class="tb-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/></svg>' + nProd + '/8</span>';
    var nota = '';
    if (rev && rev.status === 'ajuste' && ep.etapa < 9) nota = '<p class="tb-nota warn">↩ Ajuste: ' + esc(rev.nota) + '</p>';
    if (ep.travado) nota = '<p class="tb-nota bad"><svg class="tb-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>' + esc(ep.travado_motivo || 'Travado') + '</p>';
    if (false) nota += ep.afiliado && ep.afiliado.url
      ? '<p class="tb-nota ok">' + IC.afiliado.replace('<svg', '<svg class="tb-ico"') + ' ' + esc(hostLink(ep.afiliado.url)) + (ep.afiliado.sub_id ? ' · sub_id ' + esc(ep.afiliado.sub_id) : '') + (ep.afiliado.comissao_pct != null ? ' · ' + esc(ep.afiliado.comissao_pct) + '%' : '') + '</p>'
      : '<p class="tb-nota warn">Descrição pronta · falta registrar o link de afiliado</p>';
    if (lista.id === 'agendado') nota += ep.agendado_para
      ? '<p class="tb-nota ag"><svg class="tb-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg><b>Sai ' + esc(quandoAg(ep.agendado_para)) + '</b></p>'
      : '<p class="tb-nota warn">Agendado · sem data/hora do Studio registrada</p>';
    if (lista.id === 'no_ar') nota += ep.url_publica
      ? '<a class="tb-nota ok tb-nota-link" href="' + esc(ep.url_publica) + '" target="_blank" rel="noopener">▶ ' + esc(hostLink(ep.url_publica)) + ' ↗</a>'
      : '<p class="tb-nota warn">No ar · sem link público registrado</p>';
    /* etapa única: o que FALTA para fechar esta etapa (calculado no banco) e quem é o responsável */
    if (lista.id !== 'revisao' && lista.id !== 'agendado' && lista.id !== 'no_ar') {
      if (ep.falta && ep.falta.length) nota += '<p class="tb-nota warn" title="' + esc(ep.falta.join(' · ')) + '"><b>Falta:</b> ' + esc(ep.falta[0]) + (ep.falta.length > 1 ? ' <i>(+' + (ep.falta.length - 1) + ')</i>' : '') + '</p>';
      else if (ep.etapa_pronta) nota += '<p class="tb-nota ok">✓ Etapa 100% concluída</p>';
    } else if ((lista.id === 'agendado' || lista.id === 'no_ar') && ep.falta && ep.falta.length && (lista.id === 'agendado' ? !ep.agendado_para : !ep.url_publica)) nota += '<p class="tb-nota warn" title="' + esc(ep.falta.join(' · ')) + '"><b>Falta:</b> ' + esc(ep.falta[0]) + '</p>';
    nota += '<p class="tb-resp" title="Responsável por esta etapa">' + IC.robo + esc(m.nome) + '</p>' + pontosHTML(ep);
    if (lista.id === 'revisao') nota += ep.video_revisao_url ? '<p class="tb-nota ok">▶ Vídeo pronto para assistir · toque no cartão</p>' : '<p class="tb-nota warn">O agente ainda não enviou o vídeo</p>';
    var acoes = lista.id === 'revisao' ? '<div class="tb-acoes"><button type="button" class="btn btn-primary btn-sm" data-aprovar="' + esc(ep.id) + '">Aprovar</button><button type="button" class="btn btn-secondary btn-sm" data-ajuste="' + esc(ep.id) + '">Pedir ajuste</button></div>' : '';
    return '<article class="tb-card' + (ep.travado ? ' travado' : '') + '" draggable="true" data-id="' + esc(ep.id) + '" tabindex="0" aria-label="' + esc(ep.titulo) + '">' +
      (capa && !compacto ? '<div class="tb-capa' + (fmt === 'short' ? ' vert' : '') + '"><img src="' + esc(capa) + '" alt="" loading="lazy" onerror="this.parentNode.remove()"></div>' : '') +
      '<div class="tb-card-in"><div class="tb-labels"><span class="tb-lbl" style="--c:' + cor + '">' + esc(CURTO[ep.canal_id] || nomeCanal(ep.canal_id)) + '</span>' +
      (fmt !== 'longo' ? '<span class="tb-lbl f-' + fmt + '">' + FORMATO[fmt] + '</span>' : '') +
      '</div>' +
      '<h4>' + (ep.numero != null && fmt === 'longo' ? '<span class="tb-num">#' + ep.numero + '</span> ' : '') + esc(ep.titulo) + '</h4>' + nota +
      '<div class="tb-foot"><div class="tb-bdgs">' + badges + '</div>' + (A.cenas ? A.cenas.html(lista.id, { tam: 'p', vivo: idx < 3, atraso: idx }) : avatar(m)) + '</div>' + acoes + '</div></article>';
  }

  /* 12 pontinhos: o status de CADA etapa do cartão (verde pronta · azul fazendo · cinza pendente · âmbar passou sem prova) */
  function pontosHTML(ep) {
    var st = ep.etapas_status; if (!st) return '';
    return '<div class="tb-pontos" role="img" aria-label="Status de cada etapa">' + ETAPAS.map(function (e, i) {
      var v = st[e.id] || 'pendente'; return '<i class="pt-' + v + (i + 1 === ep.etapa ? ' atual' : '') + '" title="' + (i + 1) + '. ' + esc(e.nome) + ': ' + esc(STATUS_ROT[v] || v) + '"></i>';
    }).join('') + '</div>';
  }
  /* auditoria do quadro: o que está errado nos cartões, com contagem; clicar filtra */
  function auditoriaHTML(eps) {
    var n = {}; eps.forEach(function (e) { (e.alertas || []).forEach(function (a) { n[a] = (n[a] || 0) + 1; }); });
    var ks = Object.keys(ALERTAS).filter(function (k) { return n[k]; });
    if (!ks.length) return '';
    return '<div class="tb-audit" role="group" aria-label="Auditoria do quadro"><span class="au-t">Auditoria</span>' + ks.map(function (k) {
      return '<button type="button" class="au' + (filtros.alerta === k ? ' on' : '') + '" data-alerta="' + k + '" title="Mostrar só estes cartões"><b>' + n[k] + '</b> ' + esc(ALERTAS[k]) + '</button>';
    }).join('') + (filtros.alerta ? '<button type="button" class="au-limpa" data-alerta="">limpar</button>' : '') + '</div>';
  }
  /* faixa de resumo: deixa óbvio quantos estão aprovados, quantos agendados e quantos já estão no ar */
  function resumoHTML(eps) {
    var n = {}; LISTAS.forEach(function (l) { n[l.id] = 0; }); eps.forEach(function (e) { n[faseDe(e)]++; });
    var sem = eps.filter(function (e) { return faseDe(e) === 'aprovado'; }).length;
    return '<div class="tb-resumo" role="group" aria-label="Fila de publicação">' +
      '<button type="button" class="rs rs-ap" data-ir="aprovado"><b>' + n.aprovado + '</b><span>Aprovados</span><em>esperando horário</em></button>' +
      '<span class="rs-seta" aria-hidden="true">→</span>' +
      '<button type="button" class="rs rs-ag' + (n.agendado ? '' : ' zero') + '" data-ir="agendado"><b>' + n.agendado + '</b><span>Agendados</span><em>' + (n.agendado ? 'com data/hora do Studio' : 'nenhum agendado') + '</em></button>' +
      '<span class="rs-seta" aria-hidden="true">→</span>' +
      '<button type="button" class="rs rs-na" data-ir="no_ar"><b>' + n.no_ar + '</b><span>No ar</span><em>link público</em></button>' +
      (sem > n.agendado && sem > 3 ? '<p class="rs-alerta"><b>' + sem + ' aprovados</b> para ' + n.agendado + ' agendado' + (n.agendado === 1 ? '' : 's') + ': falta agendar no Studio.</p>' : '') + '</div>';
  }
  function quadroHTML(eps) {
    var grupo = null;
    return LISTAS.map(function (l) {
      var cards = eps.filter(function (e) { return passa(e) && faseDe(e) === l.id; });
      var total = eps.filter(function (e) { return faseDe(e) === l.id; }).length;
      var f = GRUPOS[l.grupo], novoGrupo = grupo !== l.grupo; grupo = l.grupo;
      var rec = recolhidas[l.id], cena = A.cenas ? A.cenas.html(l.id, { tam: 'g', vivo: total > 0 }) : '';
      return '<section class="tb-list' + (rec ? ' rec' : '') + (total ? '' : ' vazia') + ' l-' + l.id + (novoGrupo ? ' fase-ini' : '') + '" data-drop="' + l.drop + '" data-fase="' + l.id + '" data-lista="' + l.id + '" style="--fase:' + f.cor + '">' +
        (novoGrupo ? '<div class="tb-fase">' + esc(f.nome) + '</div>' : '<div class="tb-fase vazia"></div>') +
        '<div class="tb-list-in"><header class="tb-list-h">' + (rec
          ? '<button type="button" class="tb-list-t" data-recolher="' + l.id + '" title="Abrir a lista ' + esc(l.nome) + '" aria-expanded="false">' + IC.abrir + '<span>' + esc(l.nome) + '</span><span class="tb-count">' + (cards.length !== total ? cards.length + '/' : '') + total + '</span></button>'
          : '<div class="tb-list-t"><span>' + esc(l.nome) + '</span><span class="tb-count">' + (cards.length !== total ? cards.length + '/' : '') + total + '</span></div><button type="button" class="tb-rec" data-recolher="' + l.id + '" title="Fechar a lista" aria-label="Fechar a lista ' + esc(l.nome) + '" aria-expanded="true">' + IC.fechar + '</button>') + '</header>' +
        (rec ? '' : (cena ? '<div class="tb-cena">' + cena + '</div>' : '') + '<div class="tb-cards">' + (cards.length ? cards.map(cartaoHTML).join('') : '<div class="tb-empty">' + (l.id === 'revisao' ? 'Nada para revisar' : l.id === 'agendado' ? 'Nenhum vídeo agendado' : 'Sem cartões') + '</div>') + '</div>' +
          (l.id === 'pauta' ? '<button type="button" class="tb-add" data-novo>' + IC.mais + 'Adicionar cartão</button>' : '')) +
        '</div></section>';
    }).join('');
  }

  /* ---------------------------------------------------------------- vídeo para revisão (player que toca no iPhone) */
  /* Thumb real: a enviada pelo agente; se não houver, a do próprio YouTube (vídeo publicado ou de revisão). Nunca inventada. */
  function capaDe(ep) {
    if (ep.thumb_url) return ep.thumb_url;
    var id = ytId(ep.url_publica) || ytId(ep.video_revisao_url);
    return id ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : '';
  }
  function ytId(u) {
    var m = String(u || '').match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{6,20})/);
    return m ? m[1] : null;
  }
  function playerHTML(ep) {
    var u = ep.video_revisao_url, vertical = ep.formato === 'short' || ep.formato === 'reel';
    if (!u) return '<div class="tb-player vazio"><b>O agente ainda não enviou o vídeo</b><span>Quando o vídeo final for enviado (YouTube Não listado), ele aparece aqui para você assistir e aprovar.</span></div>';
    var id = ytId(u), drive = String(u).match(/drive\.google\.com\/file\/d\/([^/?#]+)/), cls = 'tb-player' + (vertical ? ' vertical' : '');
    if (id) return '<div class="' + cls + '"><iframe src="https://www.youtube-nocookie.com/embed/' + esc(id) + '?playsinline=1&rel=0&modestbranding=1" title="Vídeo para revisão" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe></div>';
    if (drive) return '<div class="' + cls + '"><iframe src="https://drive.google.com/file/d/' + esc(drive[1]) + '/preview" title="Vídeo para revisão" allow="autoplay; fullscreen" allowfullscreen loading="lazy"></iframe></div>';
    if (/\.(mp4|mov|m4v|webm)(\?|$)/i.test(u)) return '<div class="' + cls + '"><video src="' + esc(u) + '" controls playsinline preload="metadata"></video></div>';
    return '<div class="tb-player vazio"><b>Vídeo enviado</b><a class="btn btn-secondary btn-sm" href="' + esc(u) + '" target="_blank" rel="noopener">Abrir vídeo ↗</a></div>';
  }
  function secaoVideo(ep) {
    if (ep.etapa < 8 && !ep.video_revisao_url) return '';
    return '<section class="tb-sec tb-sec-video"><h4>▶ Vídeo para revisão</h4>' + playerHTML(ep) +
      (ep.video_revisao_url ? '<a class="tb-dim tb-vlink" href="' + esc(ep.video_revisao_url) + '" target="_blank" rel="noopener">Abrir no YouTube ↗</a>' : '') +
      '<details class="tb-vform"><summary>' + (ep.video_revisao_url ? 'Trocar link do vídeo' : 'Colar o link do vídeo') + '</summary><form class="tb-vlinkf"><input class="input" type="url" inputmode="url" placeholder="https://youtu.be/…" value="' + esc(ep.video_revisao_url || '') + '" aria-label="Link do vídeo para revisão"><button class="btn btn-secondary btn-sm" type="submit">Salvar</button></form></details></section>';
  }

  /* ---------------------------------------------------------------- detalhe do cartão (modal) */
  function detalheHTML(ep) {
    var m = membro(ep), lista = listaDe(ep), fmt = ep.formato || 'longo', rev = ep.revisao, cor = corDe(ep.canal_id);
    var check = '', ord = ordemDe(ep), st = ep.etapas_status || {};
    for (var i = 1; i <= 12; i++) {
      var E = ETAPAS[i - 1], v = st[E.id] || (ord > i ? 'pronta' : 'pendente'), atual = ord === i && i !== 12, feito = v === 'pronta' && ord >= i || (ord === 12 && i === 12);
      var cls = atual ? 'now' : v === 'pronta' ? 'ok' : v === 'sem_prova' ? 'sp' : '';
      check += '<li class="' + cls + '"><span class="bx">' + (v === 'pronta' ? '✓' : v === 'sem_prova' ? '!' : '') + '</span><div><b>' + i + '. ' + esc(E.nome) + '</b>' + (atual ? ' <em>agora</em>' : '') + ' <small>· ' + esc(STATUS_ROT[v] || v) + '</small>' +
        '<div class="tb-crit">' + esc(E.campo) + ' · ' + esc(E.pronto) + (atual && ep.falta && ep.falta.length ? '<br><span class="tb-falta">Falta: ' + ep.falta.map(esc).join(' · ') + '</span>' : '') + '</div></div></li>';
    }
    var pct = Math.round(ord / 12 * 100);
    var mover = '<select class="select" id="tb-mover" aria-label="Mover para">' + LISTAS.map(function (l) { return '<option value="' + l.id + '"' + (l === lista ? ' selected' : '') + '>' + esc(l.nome) + '</option>'; }).join('') + '</select>';
    var desc = (ep.observacoes || []).map(function (o) { return '<p>' + esc(o) + '</p>'; }).join('') || '<p class="tb-dim">Sem descrição.</p>';
    return '<div class="tb-modal">' +
      (capaDe(ep) ? '<div class="tb-m-capa"><span class="tb-m-capa-bg" style="background-image:url(&quot;' + esc(encodeURI(capaDe(ep)).replace(/["'()]/g, escape)) + '&quot;)"></span><img src="' + esc(capaDe(ep)) + '" alt=""></div>' : '<div class="tb-m-capa cor" style="--c:' + cor + '"></div>') +
      '<button class="tb-x" data-fechar type="button" aria-label="Fechar">✕</button>' +
      '<div class="tb-m-head"><h2>' + esc(ep.titulo) + '</h2><p class="tb-dim">na lista <b>' + esc(lista.nome) + '</b> · ' + esc(nomeCanal(ep.canal_id)) + '</p></div>' +
      secaoVideo(ep) +
      '<div class="tb-m-grid"><div class="tb-m-main">' +
      '<div class="tb-m-meta"><div><h5>Membro</h5><div class="tb-mem">' + avatar(m, true) + '<span>' + esc(m.nome) + '</span></div></div>' +
      '<div><h5>Etiquetas</h5><div class="tb-labels"><span class="tb-lbl" style="--c:' + cor + '">' + esc(CURTO[ep.canal_id] || nomeCanal(ep.canal_id)) + '</span><span class="tb-lbl ' + (fmt !== 'longo' ? 'f-' + fmt : 'neutro') + '">' + FORMATO[fmt] + '</span>' + (ep.travado ? '<span class="tb-lbl" style="--c:#ef4444">Travado</span>' : '') + '</div></div>' +
      '<div><h5>Prazo</h5><span class="tb-due' + (atrasado(ep) ? ' late' : '') + '">' + (ep.data_prevista ? esc(A.utils.fmtDate(ep.data_prevista)) + (atrasado(ep) ? ' · atrasado' : '') : 'não definido') + '</span></div>' +
      (ep.duracao_segundos ? '<div><h5>Duração</h5><span>' + esc(A.utils.fmtDuration(ep.duracao_segundos)) + '</span></div>' : '') + '</div>' +
      (ep.travado ? '<div class="tb-alerta"><svg class="tb-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>' + esc(ep.travado_motivo || 'Vídeo travado') + '</div>' : '') +
      (rev ? '<div class="tb-alerta ' + (rev.status === 'aprovado' ? 'ok' : 'warn') + '">' + (rev.status === 'aprovado' ? '✓ Aprovado' : '↩ Ajuste pedido') + ' por ' + esc(rev.por) + ' · ' + esc(A.utils.fmtDateTime(rev.em)) + (rev.nota ? '<br>' + esc(rev.nota) : '') + '</div>' : (ep.etapa >= 9 && ep.etapa <= 10 ? '<div class="tb-alerta warn">Aprovado antes do fluxo de revisão: sem registro de aprovação' + (ep.video_revisao_url ? '' : ' e sem link do vídeo para revisão') + '.</div>' : '')) +
      secaoMidia(ep) + secaoAfiliado(ep) + secaoPublicacao(ep) +
      '<section class="tb-sec"><h4>' + IC.texto + 'Descrição</h4><div class="tb-desc">' + desc + (ep.autor ? '<p><b>Livro / autor:</b> ' + esc(ep.autor) + '</p>' : '') + '</div></section>' +
      (A.linha ? '<section class="tb-sec"><h4>Entregas de cada etapa</h4>' + A.linha.entregasHTML(ep) + '</section>' : '') +
      '<section class="tb-sec"><h4>' + IC.check + 'Processo <span class="tb-dim">' + pct + '%</span></h4><div class="tb-prog"><i style="width:' + pct + '%"></i></div><ul class="tb-checklist">' + check + '</ul></section>' +
      '<section class="tb-sec"><h4>' + IC.balao + 'Atividade</h4>' +
      '<form class="tb-coment"><textarea class="input" data-rascunho="coment:' + esc(ep.id) + '" rows="2" maxlength="2000" placeholder="Escrever um comentário…" aria-label="Comentário"></textarea><button class="btn btn-primary btn-sm" type="submit">Salvar</button></form>' +
      '<div class="tb-hist" id="tb-hist"><p class="tb-dim">Carregando histórico…</p></div></section>' +
      '</div><aside class="tb-m-side"><h5>Ações</h5>' +
      (lista.id === 'revisao' ? '<button type="button" class="btn btn-primary btn-sm" data-aprovar="' + esc(ep.id) + '">✓ Aprovar</button><button type="button" class="btn btn-secondary btn-sm" data-ajuste="' + esc(ep.id) + '">↩ Pedir ajuste</button>' : '') +
      '<label class="tb-side-f"><span>Mover para</span>' + mover + '</label>' +
      (ep.url_publica ? '<a class="btn btn-secondary btn-sm" href="' + esc(ep.url_publica) + '" target="_blank" rel="noopener">' + IC.link + 'Abrir publicado</a>' : '') +
      (ep.afiliado && ep.afiliado.url ? '<a class="btn btn-secondary btn-sm" href="' + esc(ep.afiliado.url) + '" target="_blank" rel="noopener">Link de afiliado</a>' : '') +
      '<h5>Automação</h5><p class="tb-dim tb-auto">' + IC.robo + (ep.etapa <= 8 ? 'O agente avança este cartão sozinho quando a etapa fecha 100%.' : ep.etapa === 9 ? 'Aguardando aprovação: você ou o Assistente de Aprovação.' : ep.etapa <= 11 ? 'O agente de publicação agenda e publica quando a etapa fecha.' : 'Concluído.') + '</p>' +
      '</aside></div></div>';
  }

  /* capa do livro/produto e thumbnail (miniatura do YouTube) são coisas diferentes: campos, entregas e status separados */
  function stat(ep, k) { var it = (ep.producao || {})[k]; return it ? (it.status === 'pronto' ? 'pronta' : 'em andamento') : 'sem entrega'; }
  function secaoMidia(ep) {
    var capa = ep.capa_url, thumb = ep.thumb_url || (ytId(ep.url_publica) || ytId(ep.video_revisao_url) ? capaDe(ep) : '');
    function bloco(titulo, url, k, vazio) {
      return '<div class="tb-midia"><h5>' + titulo + '</h5>' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener"><img src="' + esc(url) + '" alt="" loading="lazy" onerror="this.parentNode.remove()"></a>' : '<div class="tb-midia-vazio">' + vazio + '</div>') + '<small>' + stat(ep, k) + '</small></div>';
    }
    return '<section class="tb-sec"><h4>Capa e thumbnail <span class="tb-dim">· coisas diferentes</span></h4><div class="tb-midias">' +
      bloco('Capa do livro/produto', capa, 'capa', 'Sem capa registrada') + bloco('Thumbnail do YouTube', thumb, 'thumbnail', 'Sem thumbnail') + '</div></section>';
  }
  function secaoAfiliado(ep) {
    var a = ep.afiliado || {};
    if (!a.url && ordemDe(ep) < 5) return '';
    var linhas = [['Link', a.url ? '<a href="' + esc(a.url) + '" target="_blank" rel="noopener">' + esc(hostLink(a.url)) + ' ↗</a>' : '<span class="tb-dim">ainda não registrado</span>'],
      ['sub_id', a.sub_id ? esc(a.sub_id) : '<span class="tb-dim">—</span>'],
      ['Comissão', a.comissao_pct != null ? esc(a.comissao_pct) + '%' + (a.comissao_por_venda_brl != null ? ' · R$ ' + esc(String(a.comissao_por_venda_brl).replace('.', ',')) + ' por venda' : '') : '<span class="tb-dim">—</span>']];
    if (a.loja || a.plataforma) linhas.push(['Loja', esc([a.plataforma, a.loja].filter(Boolean).join(' · '))]);
    if (a.preco_brl != null) linhas.push(['Preço', 'R$ ' + esc(String(a.preco_brl).replace('.', ','))]);
    return '<section class="tb-sec"><h4>' + IC.afiliado + 'Link de afiliado <span class="tb-dim">· ' + stat(ep, 'afiliado') + '</span></h4><dl class="tb-afil">' + linhas.map(function (l) { return '<div><dt>' + l[0] + '</dt><dd>' + l[1] + '</dd></div>'; }).join('') + '</dl></section>';
  }
  function secaoPublicacao(ep) {
    var f = faseDe(ep);
    if (f === 'agendado') return '<section class="tb-sec"><h4>Agendado</h4><p>' + (ep.agendado_para ? '<b>Sai ' + esc(quandoAg(ep.agendado_para)) + '</b> <span class="tb-dim">(horário de Brasília, do Studio)</span>' : '<span class="tb-dim">Sem data/hora do Studio registrada.</span>') + '</p></section>';
    if (f === 'no_ar') return '<section class="tb-sec"><h4>No ar</h4><p>' + (ep.url_publica ? '<a href="' + esc(ep.url_publica) + '" target="_blank" rel="noopener">' + esc(ep.url_publica) + ' ↗</a>' : '<span class="tb-dim">Sem link público registrado.</span>') + (ep.data_publicacao ? '<br><span class="tb-dim">Publicado em ' + esc(A.utils.fmtDate(ep.data_publicacao)) + (ep.agendado_para ? ' · agendado para ' + esc(quandoAg(ep.agendado_para)) : '') + '</span>' : '') + '</p></section>';
    if (f === 'aprovado') return '<section class="tb-sec"><h4>Aprovado</h4><p class="tb-dim">' + (ep.etapa_sub ? esc(ep.etapa_sub) + ' · ' : '') + 'ainda não agendado no Studio.</p></section>';
    return '';
  }

  function histHTML(evs) {
    if (!evs || !evs.length) return '<p class="tb-dim">Nenhum movimento registrado ainda.</p>';
    return evs.map(function (v) {
      var quem = v.ator_tipo === 'humano' ? { id: 'humano', nome: v.ator, humano: true } : agente(v.ator);
      var txt = v.acao === 'comentario' ? '<div class="tb-bal">' + esc(v.nota) + '</div>'
        : '<span>' + (v.acao === 'aprovar' || v.para_etapa === 10 ? 'aprovou' : v.acao === 'ajuste' ? 'pediu ajuste' : 'moveu de <b>' + esc(LABEL[v.de_etapa] || '—') + '</b> para <b>' + esc(LABEL[v.para_etapa] || '—') + '</b>' + '') + '</span>' + (v.nota ? '<div class="tb-bal">' + esc(v.nota) + '</div>' : '');
      return '<div class="tb-ev">' + avatar(quem) + '<div><b>' + esc(quem.nome) + '</b> ' + txt + '<time>' + esc(A.utils.fmtDateTime(v.quando)) + '</time></div></div>';
    }).join('');
  }

  function validar(ep, para) {
    if (para === 10 && ep.etapa !== 9) return 'Só vídeos em Revisão podem ser aprovados.';
    if ((para === 11 || para === 12) && ep.etapa < 10) return 'Agendar ou publicar exige aprovação humana antes.';
    /* o cartão só avança quando a etapa de onde sai está 100% concluída (o servidor repete a checagem) */
    if (para > ep.etapa && !(ep.etapa === 9 && para === 10) && !(ep.etapa === 10 && para === 12) && ep.falta && ep.falta.length) return 'Etapa ' + ep.etapa + ' (' + LABEL[ep.etapa] + ') não está 100% concluída. Falta: ' + ep.falta.join('; ');
    return null;
  }

  /* ---------------------------------------------------------------- render */
  function render(params, mount) {
    if (MODO === 'linha') return renderLinha(params, mount);
    if (MODO === 'agenda') return renderAgenda(params, mount);
    var canais = (A.data.canais && A.data.canais.canais) || [];
    var online = A.temBackend && A.temBackend();
    var local = online ? {} : lerLocal();
    function lerEps() {
      var l = (A.data.episodios && A.data.episodios.episodios) || [];
      Object.keys(local).forEach(function (id) { l.forEach(function (e) { if (e.id === id) { e._orig = e._orig || { etapa: e.etapa, etapa_label: e.etapa_label, revisao: e.revisao, comentarios_n: e.comentarios_n }; Object.assign(e, local[id]); } }); });
      return l;
    }
    var eps = lerEps();
    var membros = {}; eps.forEach(function (e) { var m = membro(e); membros[m.id] = m; });
    var nRev = eps.filter(function (e) { return e.etapa === 9; }).length;

    mount.innerHTML =
      '<div class="tb-top"><div class="tb-title"><h1 class="page-title">Produção</h1>' + modoHTML() +
      '<div class="tb-flow"><span style="--c:#8b5cf6">' + IC.robo + 'Agentes produzem</span>' + IC.seta + '<span style="--c:#f5b83d">Você revisa</span>' + IC.seta + '<span style="--c:#a3e635">Publicação automática</span></div></div>' +
      '<div class="tb-tools"><button type="button" class="tb-revbtn" data-irrev' + (nRev ? '' : ' hidden') + '>' + nRev + ' para revisar</button>' +
      '<input class="input" id="tb-busca" type="search" placeholder="Buscar cartões  ( / )" value="' + esc(filtros.busca) + '" aria-label="Buscar">' +
      '<button type="button" class="btn btn-secondary btn-sm" id="tb-compacto" aria-pressed="' + compacto + '" title="' + (compacto ? 'Mostrar as capas nos cartões' : 'Esconder as capas (cabem mais cartões na tela)') + '">Capas</button>' +
      '<button type="button" class="btn btn-secondary btn-sm tb-fbtn" id="tb-fbtn" aria-expanded="false">' + IC.filtro + 'Filtros<span class="tb-fn" id="tb-fn"></span></button>' +
      '<button type="button" class="btn btn-secondary btn-sm" id="tb-auto">' + IC.robo + 'Automação</button></div></div>' + barraFiltros() +
      '<div class="tb-fpanel" id="tb-fpanel" hidden>' +
      '<label><span>Membro</span><select class="select" data-f="membro"><option value="">Todos</option>' + Object.keys(membros).map(function (k) { return '<option value="' + esc(k) + '"' + (filtros.membro === k ? ' selected' : '') + '>' + esc(membros[k].nome) + '</option>'; }).join('') + '</select></label>' +
      '<label class="tb-chk"><input type="checkbox" data-f="atrasados"' + (filtros.atrasados ? ' checked' : '') + '> Só atrasados ou travados</label>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="tb-limpar">Limpar filtros</button></div>' +
      (!online ? '<div class="local-note" id="tb-local"' + (Object.keys(local).length ? '' : ' hidden') + '>Modo local: aprovações e movimentos ficam só neste navegador. <button type="button" class="btn btn-ghost btn-sm" id="tb-desfazer">Desfazer tudo</button></div>' : '') +
      '<div id="tb-resumo"></div><div class="tb-board" id="tb-board"></div>' +
      '<dialog id="tb-dlg" class="dlg tb-dlg"></dialog><dialog id="tb-dlg2" class="dlg"></dialog><div class="toast" id="tb-toast" hidden></div>';

    ligarModo(params, mount); ligarFiltros(params, mount);
    var board = mount.querySelector('#tb-board'), dlg = mount.querySelector('#tb-dlg'), dlg2 = mount.querySelector('#tb-dlg2');
    function posLista(l) { return l.getBoundingClientRect().left - board.getBoundingClientRect().left + board.scrollLeft; }
    function achar(id) { for (var i = 0; i < eps.length; i++) if (eps[i].id === id) return eps[i]; return null; }
    function toast(t, erro) { var el = mount.querySelector('#tb-toast'); el.textContent = t; el.className = 'toast' + (erro ? ' erro' : ''); el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { el.hidden = true; }, 3200); }
    /* redesenha só os cartões, guardando a rolagem do quadro e de cada lista */
    function desenhar() {
      var sx = board.scrollLeft, sy = {};
      board.querySelectorAll('.tb-list').forEach(function (l) { var c = l.querySelector('.tb-cards'); if (c) sy[l.getAttribute('data-lista')] = c.scrollTop; });
      mount.querySelector('#tb-resumo').innerHTML = resumoHTML(eps) + auditoriaHTML(eps);
      board.innerHTML = quadroHTML(eps); board.scrollLeft = sx;
      board.querySelectorAll('.tb-list').forEach(function (l) { var c = l.querySelector('.tb-cards'), y = sy[l.getAttribute('data-lista')]; if (c && y) c.scrollTop = y; });
      var n = filtrosAtivos(), fn = mount.querySelector('#tb-fn'); fn.textContent = n ? n : ''; fn.hidden = !n;
      var ln = mount.querySelector('#tb-local'); if (ln) ln.hidden = !Object.keys(lerLocal()).length;
      var nr = eps.filter(function (e) { return e.etapa === 9; }).length, rb = mount.querySelector('[data-irrev]');
      if (rb) { rb.hidden = !nr; rb.textContent = nr + ' para revisar'; }
    }
    /* no PC o quadro ocupa a altura da tela; cada lista rola por dentro (como no Trello) */
    function encaixar() {
      if (!document.body.contains(board)) { window.removeEventListener('resize', encaixar); return; }
      if (window.innerWidth < 768) { board.style.height = ''; return; }
      var topo = board.getBoundingClientRect().top + window.scrollY;
      board.style.height = Math.max(380, window.innerHeight - topo - 12) + 'px';
    }
    desenhar(); encaixar(); window.addEventListener('resize', encaixar);
    if (window.innerWidth < 768 && !filtros.busca) { var cheia = board.querySelector('.tb-list:not(.vazia)'); if (cheia) board.scrollLeft = posLista(cheia) - 16; }
    QUADRO = { mount: mount, recarregar: function () { if (arrastado) return; eps = lerEps(); desenhar(); } };

    function aplicar(ep, para, nota) {
      var erro = validar(ep, para); if (erro) { toast(erro, true); return; }
      if (ep.etapa === 9 && para < 9 && !nota) { abrirRevisao(ep, 'ajuste'); return; }
      var acao = para === 10 ? 'aprovar' : (ep.etapa === 9 && para < 9 ? 'ajuste' : 'mover');
      var msg = acao === 'aprovar' ? 'Aprovado: vai para a fila de publicação.' : acao === 'ajuste' ? 'Ajuste enviado ao agente.' : 'Movido para ' + LABEL[para] + '.';
      if (online) {
        return A.api('/api/acao', { acao: acao, video_id: ep.id, etapa: para, nota: nota || null }).then(function (r) { Object.assign(ep, r.video); desenhar(); toast(msg); if (dlg.open) abrirCartao(ep); })
          .catch(function (e) { toast(e.message, true); });
      }
      var m = lerLocal(), agora = new Date().toISOString(), mud = { etapa: para, etapa_label: LABEL[para], fase: LISTAS[para - 1].id };
      if (acao !== 'mover') mud.revisao = { status: acao === 'aprovar' ? 'aprovado' : 'ajuste', por: 'Você (local)', em: agora, nota: nota || null };
      m[ep.id] = Object.assign(m[ep.id] || {}, mud); gravarLocal(m); Object.assign(ep, mud); desenhar(); toast(msg + ' (modo local)');
      if (dlg.open) abrirCartao(ep);
    }

    function abrirRevisao(ep, modo) {
      var aj = modo === 'ajuste';
      dlg2.innerHTML = '<div class="dlg-head"><div><span class="kc-canal">Revisão humana</span><h3>' + esc(ep.titulo) + '</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
        '<p class="secondary">' + (aj ? 'Explique o que o agente precisa corrigir. O cartão volta para Montagem com sua nota.' : 'Ao aprovar, o cartão vai para Aprovados e o agente de publicação posta sozinho.') + '</p>' +
        '<textarea class="input" id="rev-nota" data-rascunho="rev:' + esc(ep.id) + '" rows="3" placeholder="' + (aj ? 'Ex.: áudio cortado aos 12:40; trocar a thumbnail' : 'Comentário opcional') + '" style="width:100%;margin-top:12px"></textarea>' +
        '<div class="dlg-acoes"><span></span><div><button class="btn btn-ghost btn-sm" data-fechar type="button">Cancelar</button> <button class="btn ' + (aj ? 'btn-secondary' : 'btn-primary') + ' btn-sm" id="rev-ok" type="button">' + (aj ? 'Pedir ajuste' : 'Aprovar vídeo') + '</button></div></div>';
      dlg2.showModal();
      dlg2.querySelectorAll('[data-fechar]').forEach(function (b) { b.onclick = function () { dlg2.close(); }; });
      dlg2.querySelector('#rev-ok').onclick = function () {
        var nota = dlg2.querySelector('#rev-nota').value.trim();
        if (aj && !nota) { var t = dlg2.querySelector('#rev-nota'); t.focus(); t.placeholder = 'A nota é obrigatória para pedir ajuste'; return; }
        dlg2.close(); if (A.rascunho) A.rascunho.limpar('rev:' + ep.id); aplicar(ep, aj ? 8 : 10, nota || null);
      };
    }

    function carregarHist(ep) {
      var box = dlg.querySelector('#tb-hist'); if (!box) return;
      if (!online) {
        var l = (lerLocal()[ep.id] || {}).comentarios || [];
        box.innerHTML = histHTML(l) + '<p class="tb-dim">Histórico completo aparece com o backend conectado.</p>'; return;
      }
      A.api('/api/acao', { acao: 'historico', video_id: ep.id }).then(function (evs) { if (dlg.open) box.innerHTML = histHTML(evs); })
        .catch(function () { box.innerHTML = '<p class="tb-dim">Não foi possível carregar o histórico.</p>'; });
    }

    function abrirCartao(ep) {
      dlg.innerHTML = detalheHTML(ep);
      if (!dlg.open) dlg.showModal();
      dlg.querySelector('[data-fechar]').onclick = function () { dlg.close(); };
      var mv = dlg.querySelector('#tb-mover');
      mv.onchange = function () {
        var destino = listaDe(mv.value), para = destino.drop;
        if (destino === listaDe(ep)) return;
        if (para === 10 && ep.etapa === 9) { abrirRevisao(ep, 'aprovar'); return; }
        if (ep.etapa === 9 && para < 9) { abrirRevisao(ep, 'ajuste'); return; }
        aplicar(ep, para);
      };
      dlg.querySelector('.tb-coment').onsubmit = function (ev) {
        ev.preventDefault();
        var ta = this.querySelector('textarea'), txt = ta.value.trim(); if (!txt) { ta.focus(); return; }
        var bt = this.querySelector('button'); bt.disabled = true;
        if (online) {
          A.api('/api/acao', { acao: 'comentar', video_id: ep.id, texto: txt }).then(function (r) { ep.comentarios_n = r.comentarios_n; ta.value = ''; if (A.rascunho) A.rascunho.limpar('coment:' + ep.id); bt.disabled = false; desenhar(); carregarHist(ep); })
            .catch(function (e) { bt.disabled = false; toast(e.message, true); });
        } else {
          var m = lerLocal(); m[ep.id] = m[ep.id] || {}; m[ep.id].comentarios = [{ acao: 'comentario', ator: 'Você (local)', ator_tipo: 'humano', nota: txt, quando: new Date().toISOString() }].concat(m[ep.id].comentarios || []);
          m[ep.id].comentarios_n = m[ep.id].comentarios.length; ep.comentarios_n = m[ep.id].comentarios_n; gravarLocal(m); ta.value = ''; bt.disabled = false; desenhar(); carregarHist(ep);
        }
      };
      var vf = dlg.querySelector('.tb-vlinkf');
      if (vf) vf.onsubmit = function (ev) {
        ev.preventDefault();
        var inp = vf.querySelector('input'), url = inp.value.trim(), bt = vf.querySelector('button');
        if (url && !/^https:\/\//.test(url)) { toast('O link precisa começar com https://', true); return; }
        if (!online) { toast('Salvar o link exige o backend conectado.', true); return; }
        bt.disabled = true;
        A.api('/api/acao', { acao: 'video_link', video_id: ep.id, url: url }).then(function () {
          ep.video_revisao_url = url || null; desenhar(); abrirCartao(ep); toast(url ? 'Vídeo salvo no cartão.' : 'Link removido.');
        }).catch(function (e) { bt.disabled = false; toast(e.message, true); });
      };
      carregarHist(ep);
    }

    function abrirNovo() {
      dlg2.innerHTML = '<div class="dlg-head"><div><span class="kc-canal">Pauta</span><h3>Novo cartão</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
        '<form class="fin-form" id="tb-novo"><label class="fld"><span>Título do vídeo</span><input class="input" name="titulo" required maxlength="160" placeholder="Ex.: O livro que mudou minha relação com dinheiro"></label>' +
        '<div class="fld-row"><label class="fld"><span>Canal</span><select class="select" name="canal_id">' + canais.map(function (c) { return '<option value="' + esc(c.id) + '"' + (filtros.canal === c.id ? ' selected' : '') + '>' + esc(c.nome) + '</option>'; }).join('') + '</select></label>' +
        '<label class="fld"><span>Formato</span><select class="select" name="formato">' + Object.keys(FORMATO).map(function (f) { return '<option value="' + f + '">' + FORMATO[f] + '</option>'; }).join('') + '</select></label></div>' +
        '<label class="fld"><span>Prazo <small>(opcional)</small></span><input class="input" type="date" name="data_prevista"></label>' +
        '<p class="tb-dim">O cartão entra em Pauta. A partir daí, os agentes levam até a sua revisão.</p><p class="fin-erro" hidden></p>' +
        '<div class="dlg-acoes"><span></span><div><button class="btn btn-ghost btn-sm" type="button" data-fechar>Cancelar</button> <button class="btn btn-primary btn-sm" type="submit">Adicionar cartão</button></div></div></form>';
      dlg2.showModal();
      dlg2.querySelectorAll('[data-fechar]').forEach(function (b) { b.onclick = function () { dlg2.close(); }; });
      var f = dlg2.querySelector('#tb-novo'), er = f.querySelector('.fin-erro');
      setTimeout(function () { f.titulo.focus(); }, 30);
      f.onsubmit = function (ev) {
        ev.preventDefault();
        var v = { titulo: f.titulo.value.trim(), canal_id: f.canal_id.value, formato: f.formato.value, data_prevista: f.data_prevista.value || null };
        if (!v.titulo) { er.textContent = 'Dê um título ao cartão.'; er.hidden = false; return; }
        if (!online) { er.textContent = 'Criar cartões exige o backend conectado (no modo local só dá para simular movimentos).'; er.hidden = false; return; }
        f.querySelector('[type=submit]').disabled = true;
        A.api('/api/acao', { acao: 'criar', video: v }).then(function (novo) { eps.push(novo); dlg2.close(); desenhar(); toast('Cartão criado em Pauta.'); })
          .catch(function (e) { er.textContent = e.message; er.hidden = false; f.querySelector('[type=submit]').disabled = false; });
      };
    }

    function abrirAutomacao() {
      var regra = function (q, e) { return '<li><span class="tb-q">' + q + '</span><span class="tb-e">' + e + '</span></li>'; };
      dlg2.innerHTML = '<div class="dlg-head"><div><span class="kc-canal">Automação</span><h3>Regras deste quadro</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
        '<p class="tb-dim">Estas regras rodam no banco de dados: nem um agente, nem o painel conseguem pular.</p><ul class="tb-regras">' +
        regra('Quando um vídeo entra em Pauta', 'os agentes levam o cartão por Roteiro → Capa → Thumbnail → Descrição → Link de afiliado → Áudio → Montagem; cada etapa entregue (texto ou arquivo) fica registrada no cartão') +
        regra('Quando a montagem termina', 'o agente sobe o vídeo no YouTube como <b>Não listado</b>, cola o link no cartão e só então move para <b>Revisão</b>') +
        regra('Se um vídeo for para revisão sem o link', 'o banco recusa: você sempre recebe algo para assistir') +
        regra('Quando você aprova', 'o cartão vai para <b>Aprovados</b> e o agente de publicação agenda e publica') +
        regra('Quando você pede ajuste', 'o cartão volta para <b>Montagem</b> com a sua nota (nota obrigatória)') +
        regra('Quem aprova', 'você ou o <b>Assistente de Aprovação</b> (cargo na Direção). Qualquer outro agente: o banco recusa') +
        regra('Se algo tentar publicar sem aprovação', 'o banco recusa: Agendado e Publicado só a partir de Aprovado') +
        '</ul><p class="tb-dim">Cada movimento fica no histórico do cartão, com quem fez e quando.</p>';
      dlg2.showModal();
      dlg2.querySelector('[data-fechar]').onclick = function () { dlg2.close(); };
    }

    /* ---- eventos */
    var busca = mount.querySelector('#tb-busca');
    var tBusca = 0;
    busca.addEventListener('input', function () { clearTimeout(tBusca); tBusca = setTimeout(function () { filtros.busca = busca.value; desenhar(); }, 120); });
    busca.addEventListener('keydown', function (e) { if (e.key === 'Escape' && busca.value) { e.preventDefault(); busca.value = ''; filtros.busca = ''; desenhar(); } });
    if (mount._tbKey) document.removeEventListener('keydown', mount._tbKey);
    document.addEventListener('keydown', mount._tbKey = function (e) {
      if (!document.body.contains(busca)) { document.removeEventListener('keydown', mount._tbKey); return; }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '') && !document.querySelector('dialog[open]')) { e.preventDefault(); busca.focus(); busca.select(); }
    });
    mount.querySelector('#tb-compacto').onclick = function () {
      compacto = !compacto; try { localStorage.setItem('abacaxy_quadro_compacto', compacto ? '1' : '0'); } catch (x) {}
      this.setAttribute('aria-pressed', String(compacto)); this.title = compacto ? 'Mostrar as capas nos cartões' : 'Esconder as capas (cabem mais cartões na tela)'; desenhar(); encaixar();
    };
    var fpanel = mount.querySelector('#tb-fpanel'), fbtn = mount.querySelector('#tb-fbtn');
    fbtn.onclick = function () { fpanel.hidden = !fpanel.hidden; fbtn.setAttribute('aria-expanded', String(!fpanel.hidden)); encaixar(); };
    fpanel.querySelectorAll('[data-f]').forEach(function (el) { el.onchange = function () { var k = el.getAttribute('data-f'); filtros[k] = el.type === 'checkbox' ? el.checked : el.value; desenhar(); }; });
    mount.querySelector('#tb-limpar').onclick = function () { filtros = { busca: '', canal: '', formato: '', membro: '', atrasados: false, alerta: '' }; render(params, mount); };
    mount.querySelector('#tb-auto').onclick = abrirAutomacao;
    mount.querySelector('#tb-resumo').addEventListener('click', function (e) {
      var al = e.target.closest('[data-alerta]'); if (al) { filtros.alerta = filtros.alerta === al.getAttribute('data-alerta') ? '' : al.getAttribute('data-alerta'); desenhar(); return; }
      var b = e.target.closest('[data-ir]'); if (!b) return;
      var l = board.querySelector('.l-' + b.getAttribute('data-ir')); if (l) { board.scrollTo({ left: posLista(l) - 8, behavior: 'smooth' }); l.classList.add('flash'); setTimeout(function () { l.classList.remove('flash'); }, 1200); }
    });
    var irrev = mount.querySelector('[data-irrev]');
    if (irrev) irrev.onclick = function () { var l = board.querySelector('.l-revisao'); if (l) { board.scrollTo({ left: posLista(l) - 8, behavior: 'smooth' }); l.classList.add('flash'); setTimeout(function () { l.classList.remove('flash'); }, 1200); } };
    var desf = mount.querySelector('#tb-desfazer');
    if (desf) desf.onclick = function () { eps.forEach(function (e) { if (e._orig) { Object.assign(e, e._orig); delete e._orig; } }); gravarLocal({}); desenhar(); };

    board.addEventListener('click', function (e) {
      var b = e.target.closest('[data-aprovar],[data-ajuste]');
      if (b) { e.stopPropagation(); var ep0 = achar(b.getAttribute('data-aprovar') || b.getAttribute('data-ajuste')); if (ep0) abrirRevisao(ep0, b.hasAttribute('data-aprovar') ? 'aprovar' : 'ajuste'); return; }
      var r = e.target.closest('[data-recolher]') || (e.target.closest('.tb-list.rec') && e.target.closest('.tb-list.rec').querySelector('[data-recolher]'));
      if (r) { var id = r.getAttribute('data-recolher'); recolhidas[id] = !recolhidas[id]; try { localStorage.setItem('abacaxy_listas_recolhidas', JSON.stringify(recolhidas)); } catch (x) {} desenhar(); return; }
      if (e.target.closest('[data-novo]')) { abrirNovo(); return; }
      if (e.target.closest('a[href]')) return;
      var card = e.target.closest('.tb-card'); if (!card) return;
      var ep = achar(card.getAttribute('data-id')); if (ep) abrirCartao(ep);
    });
    board.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.classList.contains('tb-card')) { var ep = achar(e.target.getAttribute('data-id')); if (ep) abrirCartao(ep); } });
    dlg.addEventListener('click', function (ev) {
      if (ev.target === dlg) { dlg.close(); return; }
      var b = ev.target.closest('[data-aprovar],[data-ajuste]');
      if (b) { var ep0 = achar(b.getAttribute('data-aprovar') || b.getAttribute('data-ajuste')); if (ep0) abrirRevisao(ep0, b.hasAttribute('data-aprovar') ? 'aprovar' : 'ajuste'); }
    });
    dlg2.addEventListener('click', function (ev) { if (ev.target === dlg2) dlg2.close(); });

    /* arrastar e soltar com marcador de posição (desktop). No celular, use "Mover para" no cartão. */
    var arrastado = null, ph = document.createElement('div'); ph.className = 'tb-ph';
    function limparArrasto() {
      var c = board.querySelector('.tb-card.drag'); if (c) c.classList.remove('drag'); if (ph.parentNode) ph.parentNode.removeChild(ph);
      board.querySelectorAll('.tb-list.over,.tb-list.nao').forEach(function (l) { l.classList.remove('over', 'nao'); }); board.classList.remove('arrastando');
    }
    board.addEventListener('dragstart', function (e) {
      var c = e.target.closest('.tb-card'); if (!c) return;
      arrastado = c.getAttribute('data-id'); e.dataTransfer.setData('text/plain', arrastado); e.dataTransfer.effectAllowed = 'move';
      ph.style.height = Math.min(c.offsetHeight, 120) + 'px'; setTimeout(function () { c.classList.add('drag'); board.classList.add('arrastando'); }, 0);
    });
    board.addEventListener('dragend', function () { limparArrasto(); arrastado = null; });
    board.addEventListener('dragover', function (e) {
      if (!arrastado) return;
      e.preventDefault();
      /* perto das bordas o quadro rola sozinho para os lados; dentro da lista, para cima e para baixo */
      var rb = board.getBoundingClientRect();
      if (e.clientX < rb.left + 70) board.scrollLeft -= 22; else if (e.clientX > rb.right - 70) board.scrollLeft += 22;
      var l = e.target.closest('.tb-list');
      if (!l) { e.dataTransfer.dropEffect = 'none'; return; }
      var ep = achar(arrastado), para = Number(l.getAttribute('data-drop')), mesma = ep && faseDe(ep) === l.getAttribute('data-fase');
      var proibido = ep && !mesma && validar(ep, para) && !(para === 10 && ep.etapa === 9);
      e.dataTransfer.dropEffect = proibido || mesma ? 'none' : 'move';
      board.querySelectorAll('.tb-list.over,.tb-list.nao').forEach(function (x) { if (x !== l) x.classList.remove('over', 'nao'); });
      l.classList.toggle('over', !proibido && !mesma); l.classList.toggle('nao', !!proibido);
      var cards = l.querySelector('.tb-cards');
      if (!cards || mesma || proibido) { if (ph.parentNode) ph.parentNode.removeChild(ph); return; }
      var rc = cards.getBoundingClientRect();
      if (e.clientY < rc.top + 40) cards.scrollTop -= 14; else if (e.clientY > rc.bottom - 40) cards.scrollTop += 14;
      if (ph.parentNode !== cards) cards.insertBefore(ph, cards.firstChild);
    });
    board.addEventListener('drop', function (e) {
      var l = e.target.closest('.tb-list'); if (!l) return; e.preventDefault();
      var ep = achar(e.dataTransfer.getData('text/plain') || arrastado), para = Number(l.getAttribute('data-drop'));
      limparArrasto(); arrastado = null;
      if (!ep || faseDe(ep) === l.getAttribute('data-fase')) return;
      if (para === 10 && ep.etapa === 9) { abrirRevisao(ep, 'aprovar'); return; }
      if (ep.etapa === 9 && para < 9) { abrirRevisao(ep, 'ajuste'); return; }
      aplicar(ep, para);
    });
    /* arrastar o quadro com o mouse no fundo (como no Trello) */
    var pan = null;
    board.addEventListener('mousedown', function (e) {
      if (e.button !== 0 || e.target.closest('.tb-card,button,select,input,a,.tb-ph')) return;
      var cs = e.target.closest('.tb-cards'); if (cs && e.clientX > cs.getBoundingClientRect().left + cs.clientWidth) return; /* barra de rolagem da lista */
      if (e.target === board && e.clientY > board.getBoundingClientRect().top + board.clientHeight) return; /* barra de rolagem do quadro */
      pan = { x: e.clientX, s: board.scrollLeft }; board.classList.add('panning'); e.preventDefault();
    });
    board.addEventListener('wheel', function (e) {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      var cs = e.target.closest('.tb-cards');
      if (cs && cs.scrollHeight > cs.clientHeight + 1) return; /* a lista rola por dentro */
      if (board.scrollWidth <= board.clientWidth) return;
      board.scrollLeft += e.deltaY; e.preventDefault();
    }, { passive: false });
    board.addEventListener('mousemove', function (e) { if (pan) board.scrollLeft = pan.s - (e.clientX - pan.x); });
    ['mouseup', 'mouseleave'].forEach(function (ev) { board.addEventListener(ev, function () { if (pan) { pan = null; board.classList.remove('panning'); } }); });
    void logoCanal;
  }
  /* tempo real: quando um agente move um cartão, só os cartões mudam · a tela não volta para o começo */
  function atualizar(params, mount) {
    if (QUADRO && QUADRO.mount === mount && mount.querySelector(MODO === 'linha' ? '#tb-linha' : '#tb-board')) return QUADRO.recarregar();
    render(params, mount);
  }

  A.registerPage({ id: 'producao', rota: '/producao', titulo: 'Produção', data: ['episodios', 'canais', 'agentes'], render: render, atualizar: atualizar });
})();

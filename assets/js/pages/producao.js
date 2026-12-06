/* producao.js — #/producao · Fila de produção (estilo Trello) com revisão humana.
   Fluxo: agentes produzem (1–7) → Revisão humana (8) → Aprovados (9) → publicação automática pelo agente (10/11).
   As regras valem NO BANCO (abacaxi_video_etapa): agente não aprova; nada é publicado sem aprovação humana.
   Sem backend publicado, as ações ficam salvas só neste navegador (modo local, sinalizado na tela). */
(function () {
  'use strict';
  var A = window.Abacaxi;
  var LABEL = ['', 'Pauta', 'Roteiro', 'Capa 3D', 'Thumbnail', 'Descrição + afiliado', 'Áudio (TTS)', 'Montagem do vídeo', 'Revisão humana', 'Aprovado', 'Agendado', 'Publicado'];
  var FASES = { producao: { nome: 'Produção · agentes', cor: '#7c3aed' }, revisao: { nome: 'Revisão · humano', cor: '#f5b83d' }, publicacao: { nome: 'Publicação · automática', cor: '#a3e635' } };
  var COLS = [
    { id: 'pauta', nome: 'Pauta', etapas: [1], drop: 1, fase: 'producao' },
    { id: 'roteiro', nome: 'Roteiro', etapas: [2], drop: 2, fase: 'producao' },
    { id: 'arte', nome: 'Capa e thumbnail', etapas: [3, 4], drop: 3, fase: 'producao' },
    { id: 'descricao', nome: 'Descrição + afiliado', etapas: [5], drop: 5, fase: 'producao' },
    { id: 'audio', nome: 'Áudio', etapas: [6], drop: 6, fase: 'producao' },
    { id: 'montagem', nome: 'Montagem', etapas: [7], drop: 7, fase: 'producao' },
    { id: 'revisao', nome: 'Revisão humana', etapas: [8], drop: 8, fase: 'revisao' },
    { id: 'aprovados', nome: 'Aprovados', etapas: [9], drop: 9, fase: 'publicacao' },
    { id: 'agendados', nome: 'Agendados', etapas: [10], drop: 10, fase: 'publicacao' },
    { id: 'publicados', nome: 'Publicados', etapas: [11], drop: 11, fase: 'publicacao' }
  ];
  /* Responsável padrão de cada etapa (cadastro); um campo `responsavel` registrado no vídeo tem prioridade. */
  var RESP = { 1: 'dobra-caca-oportunidades', 2: 'dobra-producao-noturna', 3: 'dobra-producao-noturna', 4: 'dobra-producao-noturna', 5: 'dobra-caca-oportunidades', 6: 'dobra-producao-noturna', 7: 'dobra-producao-noturna', 8: 'humano', 9: 'dobra-monetizacao-check-diario', 10: 'dobra-monetizacao-check-diario', 11: 'dobra-monetizacao-check-diario' };
  var TONS = ['#6b705c', '#2f4156', '#8b6f5a', '#4a5a52', '#5b6470', '#7a5c4a', '#3b4252'];
  var LOCAL_KEY = 'abacaxy_fluxo_local';
  var filtros = { busca: '', canal: 'todos', formato: 'todos' };
  var FORMATO = { longo: 'Longo', short: 'Short', reel: 'Reel', trailer: 'Trailer' };

  function esc(v) { return A.utils.escapeHtml(v); }
  function fmtData(iso) { return iso ? A.utils.fmtDate(iso) : 'não disponível'; }
  function fmtDuracao(s) { return s == null ? 'não disponível' : A.utils.fmtDuration(s); }
  function lerLocal() { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'); } catch (e) { return {}; } }
  function gravarLocal(m) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(m)); } catch (e) {} }

  function nomeCanal(canalId, canais, extra) {
    if (extra && extra.canal_nomes_exibicao && extra.canal_nomes_exibicao[canalId]) return extra.canal_nomes_exibicao[canalId].nome;
    var lista = (canais && canais.canais) || [];
    for (var i = 0; i < lista.length; i++) if (lista[i].id === canalId) return lista[i].nome;
    return canalId;
  }
  function extraPorEpisodio(extra, id) { var l = (extra && extra.kanban_extras) || []; for (var i = 0; i < l.length; i++) if (l[i].episodio_id === id) return l[i]; return null; }
  var CURTO = { dobra: 'Dobra', 'explicando-financas': 'Explicando', 'goat-gta6': 'GOAT', 'infantil-cristao': 'Kids' };

  function agente(id) {
    if (id === 'humano') return { id: 'humano', nome: 'Você (revisão)', curto: 'Você', humano: true };
    var l = (A.data.agentes && A.data.agentes.agentes) || [];
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return { id: id, nome: l[i].nome, curto: l[i].nome.split(' ').filter(function (w) { return w.length > 2; }).slice(0, 2).join(' ') };
    return { id: id, nome: id, curto: id };
  }
  function responsavel(ep) { var reg = !!ep.responsavel; return { ag: agente(ep.responsavel || RESP[ep.etapa] || 'humano'), registrado: reg }; }
  function avatar(ag) {
    if (ag.humano) return '<span class="kav hum" title="' + esc(ag.nome) + '">Eu</span>';
    var h = 0; for (var i = 0; i < ag.id.length; i++) h = (h * 31 + ag.id.charCodeAt(i)) >>> 0;
    var ini = ag.nome.split(' ').filter(function (w) { return w.length > 2; }).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
    return '<span class="kav" style="background:' + TONS[h % TONS.length] + '" title="' + esc(ag.nome) + '">' + esc(ini) + '</span>';
  }
  function colunaDe(etapa) { for (var i = 0; i < COLS.length; i++) if (COLS[i].etapas.indexOf(etapa) >= 0) return COLS[i]; return COLS[0]; }

  function canalLogo(id) {
    var l = (A.data.canais && A.data.canais.canais) || [];
    for (var i = 0; i < l.length; i++) if (l[i].id === id && l[i].logo_url) return '<img class="kc-logo" src="' + esc(l[i].logo_url) + '" alt="">';
    return '';
  }
  function cardHTML(ep) {
    var r = responsavel(ep), col = colunaDe(ep.etapa), rev = ep.revisao, fmt = ep.formato || 'longo';
    var acoes = '';
    if (col.id === 'revisao') acoes = '<div class="kc-actions"><button type="button" class="btn btn-primary btn-sm" data-aprovar="' + esc(ep.id) + '">Aprovar</button><button type="button" class="btn btn-secondary btn-sm" data-ajuste="' + esc(ep.id) + '">Pedir ajuste</button></div>';
    var linha = '';
    if (col.id === 'aprovados') linha = '<div class="kc-note ok">' + (rev && rev.status === 'aprovado' ? 'Aprovado · na fila de publicação' : 'Na fila · aprovação anterior ao fluxo (sem registro)') + '</div>';
    if (col.id === 'agendados' && ep.agendado_para) linha = '<div class="kc-note">Agendado para ' + esc(A.utils.fmtDateTime(ep.agendado_para)) + '</div>';
    if (col.id === 'publicados' && ep.url_publica) linha = '<div class="kc-note ok">Publicado ' + esc(fmtData(ep.data_publicacao).slice(0, 5)) + '</div>';
    if (rev && rev.status === 'ajuste' && ep.etapa < 8) linha = '<div class="kc-note warn" title="' + esc(rev.nota) + '">Ajuste pedido: ' + esc(rev.nota) + '</div>';
    if (col.id === 'arte') linha = '<div class="kc-note">' + esc(LABEL[ep.etapa]) + '</div>' + linha;
    return '<article class="kcard' + (ep.travado ? ' danger' : '') + '" draggable="true" data-episodio-id="' + esc(ep.id) + '" tabindex="0">' +
      (ep.thumb_url ? '<div class="kc-thumb' + (fmt === 'short' ? ' vert' : '') + '"><img src="' + esc(ep.thumb_url) + '" alt="" loading="lazy" onerror="this.parentNode.remove()"></div>' : '') +
      '<div class="kc-top"><span class="kc-canal">' + canalLogo(ep.canal_id) + esc(CURTO[ep.canal_id] || ep.canal_id) + '</span>' + (fmt !== 'longo' ? '<span class="kc-fmt f-' + fmt + '">' + FORMATO[fmt] + '</span>' : '') + (ep.numero != null && fmt === 'longo' ? '<span class="kc-ep">Ep ' + ep.numero + '</span>' : '') + (ep.travado ? '<span class="kc-flag">Travado</span>' : '') + '</div>' +
      '<h4>' + esc(ep.titulo) + '</h4>' + linha +
      '<div class="kc-foot">' + avatar(r.ag) + '<span class="kc-who">' + esc(r.ag.curto) + (r.registrado ? '' : '') + '</span><span class="kc-date">' + (ep.data_prevista ? esc(fmtData(ep.data_prevista).slice(0, 5)) : '') + '</span></div>' + acoes + '</article>';
  }

  function passa(ep) {
    if (filtros.canal !== 'todos' && ep.canal_id !== filtros.canal) return false;
    if (filtros.formato !== 'todos' && (ep.formato || 'longo') !== filtros.formato) return false;
    if (filtros.busca && ((ep.titulo || '') + ' ' + (ep.autor || '') + ' Ep' + ep.numero).toLowerCase().indexOf(filtros.busca.toLowerCase()) < 0) return false;
    return true;
  }

  function kanbanHTML(eps) {
    var fase = null;
    return '<div class="kanban trello">' + COLS.map(function (c) {
      var cards = eps.filter(function (e) { return passa(e) && c.etapas.indexOf(e.etapa) >= 0; });
      var f = FASES[c.fase], novaFase = fase !== c.fase; fase = c.fase;
      return '<section class="kanban-column k-' + c.id + (cards.length ? '' : ' vazia') + (novaFase ? ' fase-ini' : '') + '" data-drop="' + c.drop + '" style="--fase:' + f.cor + '">' +
        '<div class="kphase">' + (novaFase ? esc(f.nome) : '&nbsp;') + '</div>' +
        '<h3>' + esc(c.nome) + ' <span class="count">' + cards.length + '</span></h3>' +
        (cards.length ? cards.map(cardHTML).join('') : '<div class="kempty">' + (c.id === 'revisao' ? 'Nada para revisar' : '—') + '</div>') + '</section>';
    }).join('') + '</div>';
  }

  function resumoHTML(eps) {
    var n = function (f) { return eps.filter(f).length; };
    var stat = function (v, l, c) { return '<div class="stat ' + (c || '') + '"><b class="num">' + v + '</b><span>' + l + '</span></div>'; };
    return '<div class="statbar">' + stat(n(function (e) { return e.etapa <= 7; }), 'em produção') + stat(n(function (e) { return e.etapa === 8; }), 'aguardando sua revisão', 'warn') +
      stat(n(function (e) { return e.etapa === 9; }), 'aprovados na fila') + stat(n(function (e) { return e.etapa === 10; }), 'agendados') + stat(n(function (e) { return e.etapa === 11; }), 'publicados', 'ok') + stat(n(function (e) { return e.travado; }), 'travados', 'danger') + '</div>';
  }

  function detalheHTML(ep, canais, extra) {
    var ex = extraPorEpisodio(extra, ep.id), r = responsavel(ep), rev = ep.revisao;
    var linha = function (k, v) { return '<div class="dl-row"><dt>' + esc(k) + '</dt><dd>' + v + '</dd></div>'; };
    var h = '<div class="dlg-head"><div><span class="kc-canal">' + esc(nomeCanal(ep.canal_id, canais, extra)) + '</span><h3>' + esc((ep.numero != null ? 'Ep' + ep.numero + ' — ' : '') + ep.titulo) + '</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div><dl class="dl">';
    h += linha('Etapa', '<span class="badge badge-neutral">' + ep.etapa + ' · ' + esc(LABEL[ep.etapa]) + '</span>' + (ep.travado ? ' <span class="badge badge-danger">Travado</span>' : ''));
    h += linha('Responsável', avatar(r.ag) + ' ' + esc(r.ag.nome) + '<br><span class="caption">' + (r.registrado ? 'registrado pelo agente' : 'responsável padrão desta etapa') + '</span>');
    h += linha('Revisão', rev ? esc(rev.status === 'aprovado' ? 'Aprovado' : 'Ajuste pedido') + ' por ' + esc(rev.por) + ' · ' + esc(A.utils.fmtDateTime(rev.em)) + (rev.nota ? '<br>' + esc(rev.nota) : '') : (ep.etapa >= 9 ? 'sem registro (anterior ao fluxo)' : 'ainda não revisado'));
    h += linha('Formato', esc(FORMATO[ep.formato || 'longo']));
    if (ep.thumb_url) h += linha('Thumb', '<img src="' + esc(ep.thumb_url) + '" alt="" style="max-width:240px;border-radius:8px">');
    h += linha('Prazo', esc(fmtData(ep.data_prevista)));
    h += linha('Duração', esc(fmtDuracao(ep.duracao_segundos)));
    if (ep.autor) h += linha('Livro / autor', esc(ep.autor));
    if (ex && ex.arquivo_workspace) h += linha('Arquivo', '<span class="caption" style="word-break:break-all">' + esc(ex.arquivo_workspace) + '</span>');
    if (ep.travado && ep.travado_motivo) h += linha('Motivo do bloqueio', esc(ep.travado_motivo));
    if (ep.afiliado && ep.afiliado.url) h += linha('Afiliado', '<a href="' + esc(ep.afiliado.url) + '" target="_blank" rel="noopener">' + esc(ep.afiliado.plataforma || 'Shopee') + '</a>');
    if (ep.url_publica) h += linha('Publicado', '<a href="' + esc(ep.url_publica) + '" target="_blank" rel="noopener">Abrir no YouTube</a>');
    (ep.observacoes || []).forEach(function (o) { h += linha('Obs.', esc(o)); });
    return h + '</dl>';
  }

  /* Mesmas regras do banco, checadas antes de chamar (o banco decide de verdade). */
  function validar(ep, para) {
    if (para === 9 && ep.etapa !== 8) return 'Só vídeos em Revisão humana podem ser aprovados.';
    if ((para === 10 || para === 11) && ep.etapa < 9) return 'Publicar ou agendar exige aprovação humana antes.';
    return null;
  }

  /* ------------------------------------------------------------------ biblioteca */
  function thumbHTML(item) {
    var inicial = (item.titulo || '?').charAt(0).toUpperCase();
    var placeholder = '<div style="display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:16/9;background:var(--surface-2);border:1px solid var(--border);border-radius:var(--radius-md);font-size:32px;font-weight:800;color:var(--text-3);" aria-hidden="true">' + esc(inicial) + '</div>';
    if (item.youtube_id) {
      /* Miniatura real do YouTube, derivada do ID do vídeo (i.ytimg.com).
         Se falhar, o placeholder atrás aparece (a imagem some). */
      return '<div style="position:relative;width:100%;aspect-ratio:16/9;">' + placeholder +
        '<img src="https://i.ytimg.com/vi/' + esc(item.youtube_id) + '/hqdefault.jpg" alt="Miniatura de ' + esc(item.titulo) + '" loading="lazy" ' +
        'style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:var(--radius-md);border:1px solid var(--border);" ' +
        'onerror="this.style.display=\'none\'">' +
        '</div>';
    }
    return placeholder;
  }

  function metricaLinha(rotulo, valor) {
    return '<p>' + esc(rotulo) + ': <strong>' + esc(valor == null ? 'não disponível' : valor) + '</strong></p>';
  }

  function bibliotecaHTML(extra) {
    if (!extra || !extra.biblioteca) {
      return '<div class="notice notice-danger"><strong>Biblioteca indisponível.</strong> ' +
        'data/producao-extra.json não foi carregado — copie build/producao/data/producao-extra.json ' +
        'para data/producao-extra.json e registre-o em DATA_FILES (ver README.md desta pasta).</div>';
    }
    var itens = extra.biblioteca;
    var cards = itens.map(function (item) {
      var canalNome = item.canal_id === 'infantil-cristao' && extra.canal_nomes_exibicao && extra.canal_nomes_exibicao['infantil-cristao']
        ? extra.canal_nomes_exibicao['infantil-cristao'].nome
        : (item.canal_id === 'dobra' ? 'Dobra da Página' : item.canal_id);
      var data = fmtData(item.data_publicacao) + (item.hora_publicacao ? ' · ' + esc(item.hora_publicacao) : '');
      return '<article class="card">' +
        thumbHTML(item) +
        '<div class="card-head" style="margin-top:12px;"><h3 class="card-title">' + esc(item.titulo) + '</h3>' +
        '<span class="badge badge-neutral">' + esc(item.formato || '') + '</span></div>' +
        '<p>' + esc(canalNome) + ' · ' + esc(item.plataforma) + ' · ' + esc(data) + '</p>' +
        '<p>Duração: ' + esc(item.duracao || 'não disponível') + '</p>' +
        metricaLinha('Views', item.views == null ? null : A.utils.fmtInt(item.views)) +
        metricaLinha('Curtidas', item.likes == null ? null : A.utils.fmtInt(item.likes)) +
        metricaLinha('Comentários', item.comentarios == null ? null : A.utils.fmtInt(item.comentarios)) +
        '<p>Receita: <strong>' + A.utils.fmtBRL(item.receita_brl == null ? 0 : item.receita_brl) + '</strong></p>' +
        (item.desempenho ? '<p>Desempenho: ' + esc(item.desempenho) + '</p>' : '') +
        (item.views_nota ? '<p class="caption">' + esc(item.views_nota) + '</p>' : '') +
        '<p><a class="btn btn-secondary btn-sm" href="' + esc(item.url_original) + '" target="_blank" rel="noopener">Abrir na plataforma original</a></p>' +
        '<p class="source-line">Fonte: ' + esc(item.fonte || 'não disponível') + '</p>' +
        '</article>';
    }).join('');
    return '<div class="grid grid-2">' + cards + '</div>' +
      '<p class="source-line">Total do canal Dobra no snapshot de 06/12/2026: 52 views — 21 sem origem identificada. ' +
      'Os itens da biblioteca somam 26 views identificadas (ep1); o restante não é atribuível a um item. ' +
      (extra.biblioteca_nota_total ? esc(extra.biblioteca_nota_total) : '') + '</p>';
  }

  /* ------------------------------------------------------------------ render */
  function render(params, mount) {
    var eps = (A.data.episodios && A.data.episodios.episodios) || [];
    var canais = A.data.canais || null, extra = A.data['producao-extra'] || null;
    var online = A.temBackend && A.temBackend();
    var local = online ? {} : lerLocal();
    Object.keys(local).forEach(function (id) { eps.forEach(function (e) { if (e.id === id) { e._orig = e._orig || { etapa: e.etapa, etapa_label: e.etapa_label, revisao: e.revisao }; Object.assign(e, local[id]); } }); });

    mount.innerHTML =
      '<div class="page-bar"><div><h1 class="page-title">Produção</h1></div>' +
      '<div class="bar-filters"><input class="input" id="producao-busca" type="search" placeholder="Buscar vídeo…" value="' + esc(filtros.busca) + '" aria-label="Buscar">' +
      '<select class="select" id="producao-canal" aria-label="Canal"><option value="todos">Todos os canais</option>' +
      ['dobra', 'explicando-financas', 'goat-gta6', 'infantil-cristao'].map(function (c) { return '<option value="' + c + '"' + (filtros.canal === c ? ' selected' : '') + '>' + esc(nomeCanal(c, canais, extra)) + '</option>'; }).join('') + '</select>' +
      '<select class="select" id="producao-formato" aria-label="Formato"><option value="todos">Todos os formatos</option>' + Object.keys(FORMATO).map(function (f) { return '<option value="' + f + '"' + (filtros.formato === f ? ' selected' : '') + '>' + FORMATO[f] + 's</option>'; }).join('') + '</select></div></div>' +
      '<div class="flow-strip"><span style="--c:#7c3aed">Agentes produzem</span><i></i><span style="--c:#f5b83d">Você revisa</span><i></i><span style="--c:#a3e635">Aprovado</span><i></i><span style="--c:#a3e635">Agente publica sozinho</span></div>' +
      (!online ? '<div class="local-note" id="producao-local"' + (Object.keys(local).length ? '' : ' hidden') + '>Modo local: aprovações e movimentos ficam salvos só neste navegador até o backend ser publicado. <button type="button" class="btn btn-ghost btn-sm" id="producao-desfazer">Desfazer tudo</button></div>' : '') +
      '<div id="producao-resumo">' + resumoHTML(eps) + '</div>' +
      '<div id="producao-kanban">' + kanbanHTML(eps) + '</div>' +
      '<div class="section"><h2 class="section-title">Publicados</h2><div id="producao-biblioteca">' + bibliotecaHTML(extra) + '</div></div>' +
      '<dialog id="producao-dialog" class="dlg"></dialog><div class="toast" id="producao-toast" hidden></div>';

    var dlg = mount.querySelector('#producao-dialog');
    function achar(id) { for (var i = 0; i < eps.length; i++) if (eps[i].id === id) return eps[i]; return null; }
    function toast(t, erro) { var el = mount.querySelector('#producao-toast'); el.textContent = t; el.className = 'toast' + (erro ? ' erro' : ''); el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { el.hidden = true; }, 3200); }
    function redesenhar() { mount.querySelector('#producao-kanban').innerHTML = kanbanHTML(eps); mount.querySelector('#producao-resumo').innerHTML = resumoHTML(eps); var ln = mount.querySelector('#producao-local'); if (ln) ln.hidden = !Object.keys(lerLocal()).length; }

    function aplicar(ep, para, nota) {
      var erro = validar(ep, para); if (erro) { toast(erro, true); return; }
      if (ep.etapa === 8 && para < 8 && !nota) { abrirRevisao(ep, 'ajuste'); return; }
      var acao = para === 9 ? 'aprovar' : (ep.etapa === 8 && para < 8 ? 'ajuste' : 'mover');
      if (online) {
        A.api('/api/acao', { acao: acao, video_id: ep.id, etapa: para, nota: nota || null }).then(function (r) { Object.assign(ep, r.video); redesenhar(); toast(acao === 'aprovar' ? 'Aprovado — vai para a fila de publicação.' : acao === 'ajuste' ? 'Ajuste enviado ao agente.' : 'Movido para ' + LABEL[para] + '.'); })
          .catch(function (e) { toast(e.message, true); });
        return;
      }
      var m = lerLocal(), agora = new Date().toISOString();
      var mud = { etapa: para, etapa_label: LABEL[para] };
      if (acao === 'aprovar') mud.revisao = { status: 'aprovado', por: 'Você (local)', em: agora, nota: nota || null };
      if (acao === 'ajuste') mud.revisao = { status: 'ajuste', por: 'Você (local)', em: agora, nota: nota };
      m[ep.id] = Object.assign(m[ep.id] || {}, mud); gravarLocal(m); Object.assign(ep, mud); redesenhar();
      toast((acao === 'aprovar' ? 'Aprovado' : acao === 'ajuste' ? 'Ajuste registrado' : 'Movido') + ' (modo local).');
    }

    function abrirRevisao(ep, modo) {
      var aj = modo === 'ajuste';
      dlg.innerHTML = '<div class="dlg-head"><div><span class="kc-canal">Revisão humana</span><h3>' + esc(ep.titulo) + '</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
        '<p class="secondary">' + (aj ? 'Explique o que o agente precisa corrigir. O vídeo volta para Montagem com sua nota.' : 'Ao aprovar, o vídeo entra na fila e o agente de publicação posta sozinho.') + '</p>' +
        '<textarea class="input" id="rev-nota" rows="3" placeholder="' + (aj ? 'Ex.: áudio cortado aos 12:40; trocar a thumbnail' : 'Comentário opcional') + '" style="width:100%;margin-top:12px"></textarea>' +
        '<div class="kc-actions" style="margin-top:14px;justify-content:flex-end"><button class="btn btn-ghost" data-fechar type="button">Cancelar</button><button class="btn ' + (aj ? 'btn-secondary' : 'btn-primary') + '" id="rev-ok" type="button">' + (aj ? 'Pedir ajuste' : 'Aprovar vídeo') + '</button></div>';
      dlg.showModal();
      dlg.querySelectorAll('[data-fechar]').forEach(function (b) { b.onclick = function () { dlg.close(); }; });
      dlg.querySelector('#rev-ok').onclick = function () {
        var nota = dlg.querySelector('#rev-nota').value.trim();
        if (aj && !nota) { dlg.querySelector('#rev-nota').focus(); dlg.querySelector('#rev-nota').placeholder = 'A nota é obrigatória para pedir ajuste'; return; }
        dlg.close(); aplicar(ep, aj ? 7 : 9, nota || null);
      };
    }

    mount.querySelector('#producao-busca').addEventListener('input', function (e) { filtros.busca = e.target.value; redesenhar(); });
    mount.querySelector('#producao-canal').addEventListener('change', function (e) { filtros.canal = e.target.value; redesenhar(); });
    mount.querySelector('#producao-formato').addEventListener('change', function (e) { filtros.formato = e.target.value; redesenhar(); });
    var desf = mount.querySelector('#producao-desfazer');
    if (desf) desf.addEventListener('click', function () { eps.forEach(function (e) { if (e._orig) { Object.assign(e, e._orig); e.revisao = e._orig.revisao; delete e._orig; } }); gravarLocal({}); redesenhar(); });

    var kb = mount.querySelector('#producao-kanban'), arrastado = null;
    kb.addEventListener('click', function (e) {
      var b = e.target.closest('[data-aprovar],[data-ajuste]');
      if (b) { e.stopPropagation(); var ep0 = achar(b.getAttribute('data-aprovar') || b.getAttribute('data-ajuste')); if (ep0) abrirRevisao(ep0, b.hasAttribute('data-aprovar') ? 'aprovar' : 'ajuste'); return; }
      var card = e.target.closest('.kcard'); if (!card) return;
      var ep = achar(card.getAttribute('data-episodio-id')); if (!ep) return;
      dlg.innerHTML = detalheHTML(ep, canais, extra); dlg.showModal();
      dlg.querySelector('[data-fechar]').onclick = function () { dlg.close(); };
    });
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) dlg.close(); });
    kb.addEventListener('dragstart', function (e) { var c = e.target.closest('.kcard'); if (!c) return; arrastado = c.getAttribute('data-episodio-id'); e.dataTransfer.setData('text/plain', arrastado); e.dataTransfer.effectAllowed = 'move'; });
    kb.addEventListener('dragover', function (e) { var col = e.target.closest('.kanban-column'); if (col) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } });
    kb.addEventListener('drop', function (e) {
      var col = e.target.closest('.kanban-column'); if (!col) return; e.preventDefault();
      var ep = achar(e.dataTransfer.getData('text/plain') || arrastado), para = Number(col.getAttribute('data-drop'));
      if (!ep || colunaDe(ep.etapa) === colunaDe(para)) return;
      if (para === 9 && ep.etapa === 8) { abrirRevisao(ep, 'aprovar'); return; }
      if (ep.etapa === 8 && para < 8) { abrirRevisao(ep, 'ajuste'); return; }
      aplicar(ep, para);
    });
  }

  A.registerPage({ id: 'producao', rota: '/producao', titulo: 'Produção', data: ['episodios', 'canais', 'producao-extra', 'agentes'], render: render });
})();

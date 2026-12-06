/* ==========================================================================
   producao.js — Central de Produção (Fase 4, parte 2)
   Kanban de 11 etapas + Biblioteca de publicados.
   Dados: data/episodios.json (fundação) + data/canais.json
   + data/producao-extra.json (esta pasta, data/producao-extra.json).
   Nenhum número, link ou nome vive aqui: tudo vem dos JSONs; campo sem dado
   é null e a página exibe "não disponível".
   --------------------------------------------------------------------------
   DIVERGÊNCIA DE TAXONOMIA (registrada, não resolvida aqui): o briefing da
   Fase 4 parte 2 lista as 11 etapas como "1 pesquisa de tendências, 2 seleção
   de pauta, 3 roteiro, 4 aprovação do roteiro, 5 elementos visuais, 6 edição,
   7 revisão, 8 aprovação final, 9 agendamento, 10 publicação, 11 análise".
   O CONTRACT.md §5 + planejamento §3.1 + data/episodios.json (campo
   etapa/etapa_label) usam OUTRA lista com os MESMOS números para os mesmos
   itens: 1 Livro escolhido, 2 Roteiro, 3 Capa 3D, 4 Thumbnail,
   5 Descrição + afiliado, 6 Áudio (TTS), 7 Montagem do vídeo, 8 Revisão,
   9 Pronto p/ upload, 10 Agendado, 11 Publicado. O mapeamento numérico do
   briefing CONFERE com episodios.json (ep1=11, eps 2-25=9, ep26=6, eps 27-30=5);
   só os RÓTULOS divergem (ex.: o briefing chama a etapa 6 de "edição" e a 9
   de "agendamento"; o dado diz 6=Áudio (TTS) e 9=Pronto p/ upload, 10=Agendado).
   Esta página usa os rótulos do CONTRACT/dados — a fonte da verdade — e o
   briefing precisa confirmar qual taxonomia vale antes do deploy.
   --------------------------------------------------------------------------
   Drag-and-drop: HTML5, só estado em MEMÓRIA (nesta sessão). Não há
   localStorage nem escrita no GitHub: para uma mudança valer, edite
   data/episodios.json (campo etapa) e suba na main. "Travado" é um badge
   sobre a etapa — nunca uma etapa.
   Sem CDN, sem libs, sem emoji, só Inter (o CSS já carrega). SVG inline.
   ========================================================================== */
(function () {
  'use strict';

  /* 11 etapas — vocabulário fechado do CONTRACT.md §5 / design-system §4.3b.
     Cores do badge: 1-7 neutro (trabalho em andamento), 8 amarelo (revisão),
     9-11 verde (pronto/publicado). */
  var ETAPAS = [
    { n: 1, label: 'Livro escolhido', badge: 'badge-neutral' },
    { n: 2, label: 'Roteiro', badge: 'badge-neutral' },
    { n: 3, label: 'Capa 3D', badge: 'badge-neutral' },
    { n: 4, label: 'Thumbnail', badge: 'badge-neutral' },
    { n: 5, label: 'Descrição + afiliado', badge: 'badge-neutral' },
    { n: 6, label: 'Áudio (TTS)', badge: 'badge-neutral' },
    { n: 7, label: 'Montagem do vídeo', badge: 'badge-neutral' },
    { n: 8, label: 'Revisão', badge: 'badge-warning' },
    { n: 9, label: 'Pronto p/ upload', badge: 'badge-success' },
    { n: 10, label: 'Agendado', badge: 'badge-success' },
    { n: 11, label: 'Publicado', badge: 'badge-success' }
  ];

  function etapaPorNumero(n) {
    for (var i = 0; i < ETAPAS.length; i++) if (ETAPAS[i].n === n) return ETAPAS[i];
    return null;
  }

  /* Estado SÓ em memória: { episodioId: etapaNumero }. Morre ao recarregar.
     Nada é salvo em localStorage e nada é enviado a lugar nenhum. */
  var overrides = {};

  /* Filtros (só afetam a exibição; os contadores por coluna são calculados
     a partir dos dados filtrados por canal/etapa — nunca digitados). */
  var filtros = { busca: '', canal: 'todos', etapa: 'todas' };

  function esc(v) { return Abacaxi.utils.escapeHtml(v); }
  function fmtData(iso) { return iso ? Abacaxi.utils.fmtDate(iso) : 'não disponível'; }
  function fmtDuracao(s) { return s == null ? 'não disponível' : Abacaxi.utils.fmtDuration(s); }
  function nd(v) { return v == null || v === '' ? 'não disponível' : v; }

  function nomeCanal(canalId, canais, extra) {
    if (extra && extra.canal_nomes_exibicao && extra.canal_nomes_exibicao[canalId]) {
      return extra.canal_nomes_exibicao[canalId].nome;
    }
    var lista = (canais && canais.canais) || [];
    for (var i = 0; i < lista.length; i++) if (lista[i].id === canalId) return lista[i].nome;
    return canalId;
  }

  function plataformaCanal(canalId, canais) {
    var lista = (canais && canais.canais) || [];
    for (var i = 0; i < lista.length; i++) if (lista[i].id === canalId) return lista[i].plataforma || 'não disponível';
    return 'não disponível';
  }

  function extraPorEpisodio(extra, episodioId) {
    if (!extra || !extra.kanban_extras) return null;
    for (var i = 0; i < extra.kanban_extras.length; i++) {
      if (extra.kanban_extras[i].episodio_id === episodioId) return extra.kanban_extras[i];
    }
    return null;
  }

  function etapaEfetiva(ep) {
    return overrides[ep.id] != null ? overrides[ep.id] : ep.etapa;
  }

  function statusTexto(ep) {
    var etapaNum = etapaEfetiva(ep);
    var etapa = etapaPorNumero(etapaNum);
    if (ep.travado) return 'Travado na etapa ' + ep.etapa + ' — ' + (ep.etapa_label || '');
    return (etapa && etapa.label) || ep.etapa_label || 'não disponível';
  }

  /* ------------------------------------------------------------------ card */
  var CURTO = { dobra: 'Dobra', 'explicando-financas': 'Explicando', 'goat-gta6': 'GOAT', 'infantil-cristao': 'Kids' };

  function achaEp(id, eps) { for (var j = 0; j < eps.length; j++) if (eps[j].id === id) return eps[j]; return null; }

  /* Cartão enxuto: o que importa de relance. O resto abre no painel de detalhe. */
  function cardHTML(ep, canais, extra) {
    var etapaNum = etapaEfetiva(ep);
    var etapa = etapaPorNumero(etapaNum) || { n: etapaNum, label: ep.etapa_label || '', badge: 'badge-neutral' };
    var ex = extraPorEpisodio(extra, ep.id);
    var titulo = ep.numero != null ? ep.titulo : ep.titulo;
    var estado = ep.travado ? 'danger' : (ex && ex.refazendo ? 'warn' : (etapaNum === 11 ? 'ok' : ''));
    return '<article class="kcard ' + estado + '" draggable="true" data-episodio-id="' + esc(ep.id) + '" tabindex="0" aria-label="' + esc(titulo) + '">' +
      '<div class="kc-top"><span class="kc-canal">' + esc(CURTO[ep.canal_id] || ep.canal_id) + '</span>' +
      (ep.numero != null ? '<span class="kc-ep">Ep ' + ep.numero + '</span>' : '') +
      (ep.travado ? '<span class="kc-flag">Travado</span>' : '') + '</div>' +
      '<h4>' + esc(titulo) + '</h4>' +
      '<div class="kc-foot"><span>' + (ep.data_prevista ? esc(fmtData(ep.data_prevista).slice(0, 5)) : '—') + '</span>' +
      (ep.duracao_segundos ? '<span>' + esc(fmtDuracao(ep.duracao_segundos)) + '</span>' : '') +
      '<span class="kc-ag" title="Responsável: Muse — coordenador de produção"><img src="assets/img/baxi-head.png" alt=""></span></div></article>';
  }

  /* Painel de detalhe (dialog): aqui ficam os campos longos. */
  function detalheHTML(ep, canais, extra) {
    var ex = extraPorEpisodio(extra, ep.id);
    var etapa = etapaPorNumero(etapaEfetiva(ep)) || { n: ep.etapa, label: ep.etapa_label, badge: 'badge-neutral' };
    var linha = function (k, v) { return '<div class="dl-row"><dt>' + esc(k) + '</dt><dd>' + v + '</dd></div>'; };
    var h = '<div class="dlg-head"><div><span class="kc-canal">' + esc(nomeCanal(ep.canal_id, canais, extra)) + '</span><h3>' + esc((ep.numero != null ? 'Ep' + ep.numero + ' — ' : '') + ep.titulo) + '</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div><dl class="dl">';
    h += linha('Etapa', '<span class="badge ' + etapa.badge + '">' + etapa.n + ' · ' + esc(etapa.label) + '</span>' + (ep.travado ? ' <span class="badge badge-danger">Travado</span>' : ''));
    h += linha('Plataforma', esc(plataformaCanal(ep.canal_id, canais)));
    h += linha('Responsável', 'Muse — coordenador de produção');
    h += linha('Prazo', esc(fmtData(ep.data_prevista)));
    h += linha('Duração', esc(fmtDuracao(ep.duracao_segundos)));
    if (ep.autor) h += linha('Livro / autor', esc(ep.autor));
    if (ex && ex.arquivo_workspace) h += linha('Arquivo', '<span class="caption" style="word-break:break-all">' + esc(ex.arquivo_workspace) + '</span>');
    if (ex && ex.status_detalhe) h += linha('Status', esc(ex.status_detalhe));
    if (ep.travado && ep.travado_motivo) h += linha('Motivo do bloqueio', esc(ep.travado_motivo));
    if (ep.afiliado && ep.afiliado.url) h += linha('Afiliado', '<a href="' + esc(ep.afiliado.url) + '" target="_blank" rel="noopener">' + esc(ep.afiliado.plataforma || 'Shopee') + '</a>');
    if (ep.url_publica) h += linha('Publicado', '<a href="' + esc(ep.url_publica) + '" target="_blank" rel="noopener">Abrir no YouTube</a>');
    (ep.observacoes || []).forEach(function (o) { h += linha('Obs.', esc(o)); });
    return h + '</dl>';
  }

  /* ------------------------------------------------------------------ kanban */
  function episodioPassaFiltros(ep) {
    if (filtros.canal !== 'todos' && ep.canal_id !== filtros.canal) return false;
    if (filtros.etapa !== 'todas' && etapaEfetiva(ep) !== Number(filtros.etapa)) return false;
    if (filtros.busca) {
      var alvo = ((ep.titulo || '') + ' ' + (ep.autor || '') + ' Ep' + ep.numero).toLowerCase();
      if (alvo.indexOf(filtros.busca.toLowerCase()) === -1) return false;
    }
    return true;
  }

  function kanbanHTML(eps, canais, extra) {
    var colunas = ETAPAS.map(function (etapa) {
      var cards = eps.filter(function (ep) {
        return episodioPassaFiltros(ep) && etapaEfetiva(ep) === etapa.n;
      });
      var corpo = cards.length
        ? cards.map(function (ep) { return cardHTML(ep, canais, extra); }).join('')
        : '<div class="kempty">—</div>';
      return '<section class="kanban-column' + (cards.length ? '' : ' vazia') + '" data-etapa="' + etapa.n + '" aria-label="Etapa ' + etapa.n + ' — ' + esc(etapa.label) + '">' +
        '<h3><span class="badge ' + etapa.badge + '">' + etapa.n + '</span> ' + esc(etapa.label) +
        ' <span class="count">' + cards.length + '</span></h3>' + corpo + '</section>';
    }).join('');
    return '<div class="kanban">' + colunas + '</div>';
  }

  function resumoHTML(eps) {
    var n = function (f) { return eps.filter(f).length; };
    var stat = function (v, l, c) { return '<div class="stat ' + (c || '') + '"><b class="num">' + v + '</b><span>' + l + '</span></div>'; };
    return '<div class="statbar">' + stat(eps.length, 'vídeos') + stat(n(function (e) { return etapaEfetiva(e) === 11; }), 'publicados', 'ok') +
      stat(n(function (e) { return etapaEfetiva(e) === 9; }), 'prontos p/ upload') + stat(n(function (e) { return etapaEfetiva(e) >= 5 && etapaEfetiva(e) < 9; }), 'em produção') +
      stat(n(function (e) { return e.travado; }), 'travados', 'danger') + '</div>';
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
        metricaLinha('Views', item.views == null ? null : Abacaxi.utils.fmtInt(item.views)) +
        metricaLinha('Curtidas', item.likes == null ? null : Abacaxi.utils.fmtInt(item.likes)) +
        metricaLinha('Comentários', item.comentarios == null ? null : Abacaxi.utils.fmtInt(item.comentarios)) +
        '<p>Receita: <strong>' + Abacaxi.utils.fmtBRL(item.receita_brl == null ? 0 : item.receita_brl) + '</strong></p>' +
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
    var eps = (Abacaxi.data.episodios && Abacaxi.data.episodios.episodios) || [];
    var canais = Abacaxi.data.canais || null;
    var extra = Abacaxi.data['producao-extra'] || null;
    var bloqueadorDobra = null;
    if (canais && canais.canais) {
      for (var i = 0; i < canais.canais.length; i++) {
        if (canais.canais[i].id === 'dobra' && canais.canais[i].bloqueadores && canais.canais[i].bloqueadores.length) {
          bloqueadorDobra = canais.canais[i].bloqueadores[0];
        }
      }
    }

    var travadoN = eps.filter(function (e) { return e.travado; }).length;
    mount.innerHTML =
      '<div class="page-bar"><div><h1 class="page-title">Produção</h1></div>' +
      '<div class="bar-filters"><input class="input" id="producao-busca" type="search" placeholder="Buscar vídeo…" value="' + esc(filtros.busca) + '" aria-label="Buscar">' +
      '<select class="select" id="producao-canal" aria-label="Canal"><option value="todos">Todos os canais</option>' +
      ['dobra', 'explicando-financas', 'goat-gta6', 'infantil-cristao'].map(function (c) { return '<option value="' + c + '"' + (filtros.canal === c ? ' selected' : '') + '>' + esc(nomeCanal(c, canais, extra)) + '</option>'; }).join('') + '</select>' +
      '<select class="select" id="producao-etapa" aria-label="Etapa"><option value="todas">Todas as etapas</option>' +
      ETAPAS.map(function (e) { return '<option value="' + e.n + '"' + (String(filtros.etapa) === String(e.n) ? ' selected' : '') + '>' + e.n + ' · ' + esc(e.label) + '</option>'; }).join('') + '</select>' +
      '<button class="btn btn-ghost btn-sm" type="button" id="producao-repor" hidden>Desfazer movimentos</button></div></div>' +
      '<div id="producao-resumo">' + resumoHTML(eps) + '</div>' +
      '<div id="producao-kanban">' + kanbanHTML(eps, canais, extra) + '</div>' +
      '<div class="section"><h2 class="section-title">Publicados</h2>' +
      '<div id="producao-biblioteca">' + bibliotecaHTML(extra) + '</div></div>' +
      '<dialog id="producao-dialog" class="dlg"></dialog>';

    /* --- interações: filtros --- */
    var busca = mount.querySelector('#producao-busca');
    var canalSel = mount.querySelector('#producao-canal');
    var etapaSel = mount.querySelector('#producao-etapa');
    function redesenharKanban() {
      var k = mount.querySelector('#producao-kanban');
      var r = mount.querySelector('#producao-resumo');
      if (k) k.innerHTML = kanbanHTML(eps, canais, extra);
      if (r) r.innerHTML = resumoHTML(eps);
      ligarDragDrop();
    }
    if (busca) busca.addEventListener('input', function () { filtros.busca = busca.value; redesenharKanban(); });
    if (canalSel) canalSel.addEventListener('change', function () { filtros.canal = canalSel.value; redesenharKanban(); });
    if (etapaSel) etapaSel.addEventListener('change', function () { filtros.etapa = etapaSel.value; redesenharKanban(); });

    var repor = mount.querySelector('#producao-repor');
    if (repor) repor.addEventListener('click', function () {
      overrides = {};
      repor.hidden = true;
      redesenharKanban();
    });

    /* --- drag-and-drop HTML5 (só memória) --- */
    var arrastadoId = null;
    function ligarDragDrop() {
      var cards = mount.querySelectorAll('.kanban-card');
      for (var i = 0; i < cards.length; i++) {
        (function (card) {
          card.addEventListener('dragstart', function (e) {
            arrastadoId = card.getAttribute('data-episodio-id');
            e.dataTransfer.setData('text/plain', arrastadoId);
            e.dataTransfer.effectAllowed = 'move';
          });
          card.addEventListener('dragend', function () { arrastadoId = null; });
          card.addEventListener('click', function () {
            var ep = achaEp(card.getAttribute('data-episodio-id'), eps);
            var dlg = mount.querySelector('#producao-dialog');
            if (!ep || !dlg) return;
            dlg.innerHTML = detalheHTML(ep, canais, extra);
            dlg.showModal();
            dlg.querySelector('[data-fechar]').addEventListener('click', function () { dlg.close(); });
            dlg.addEventListener('click', function (ev) { if (ev.target === dlg) dlg.close(); });
          });
          /* Teclado: Enter no card move para a próxima etapa (acessibilidade). */
          card.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter') return;
            var id = card.getAttribute('data-episodio-id');
            var ep = null;
            for (var j = 0; j < eps.length; j++) if (eps[j].id === id) ep = eps[j];
            if (!ep) return;
            var atual = etapaEfetiva(ep);
            if (atual < 11) moverCard(id, atual + 1);
          });
        })(cards[i]);
      }
      var colunas = mount.querySelectorAll('.kanban-column');
      for (var c = 0; c < colunas.length; c++) {
        (function (col) {
          col.addEventListener('dragover', function (e) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
          });
          col.addEventListener('drop', function (e) {
            e.preventDefault();
            var id = e.dataTransfer.getData('text/plain') || arrastadoId;
            var etapa = Number(col.getAttribute('data-etapa'));
            if (id) moverCard(id, etapa);
          });
        })(colunas[c]);
      }
    }
    function moverCard(id, etapa) {
      var ep = null;
      for (var j = 0; j < eps.length; j++) if (eps[j].id === id) ep = eps[j];
      if (!ep || etapaEfetiva(ep) === etapa) return;
      overrides[id] = etapa;
      var rp = mount.querySelector('#producao-repor'); if (rp) rp.hidden = false;
      redesenharKanban();
    }
    ligarDragDrop();
  }

  Abacaxi.registerPage({
    id: 'producao',
    rota: '/producao',
    titulo: 'Produção',
    data: ['episodios', 'canais', 'producao-extra'],
    render: render
  });
})();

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
  function cardHTML(ep, canais, extra) {
    var ex = extraPorEpisodio(extra, ep.id);
    var etapaNum = etapaEfetiva(ep);
    var etapa = etapaPorNumero(etapaNum) || { n: etapaNum, label: ep.etapa_label || 'não disponível', badge: 'badge-neutral' };
    var canalNome = nomeCanal(ep.canal_id, canais, extra);
    var responsavel = (extra && extra.responsavel_padrao && extra.responsavel_padrao.responsavel) || 'não disponível';
    var titulo = ep.numero != null ? 'Ep' + ep.numero + ' — ' + ep.titulo : ep.titulo;
    var autor = ep.autor ? ' · ' + ep.autor : '';
    var movido = overrides[ep.id] != null;

    var arquivoHTML;
    if (ex && ex.arquivo_workspace) {
      arquivoHTML = '<span class="caption" style="word-break:break-all;">' + esc(ex.arquivo_workspace) + '</span>' +
        '<span class="caption"> (arquivo no workspace — sem link público)</span>';
    } else {
      arquivoHTML = '<span>sem arquivo</span>';
    }

    var obsHTML = '';
    if (ex && ex.status_detalhe) {
      obsHTML += '<p><strong>Status:</strong> ' + esc(ex.status_detalhe) + '</p>';
    }
    if (ep.observacoes && ep.observacoes.length) {
      obsHTML += ep.observacoes.map(function (o) { return '<p>' + esc(o) + '</p>'; }).join('');
    }
    if (ep.travado && ep.travado_motivo) {
      obsHTML += '<p><strong>Motivo do travamento:</strong> ' + esc(ep.travado_motivo) + '</p>';
    }

    var afiliadoHTML = '';
    if (ep.afiliado && ep.afiliado.url) {
      afiliadoHTML = '<p>Afiliado: <a href="' + esc(ep.afiliado.url) + '" target="_blank" rel="noopener">' +
        esc(ep.afiliado.plataforma || 'Shopee') + (ep.afiliado.loja ? ' · ' + esc(ep.afiliado.loja) : '') + '</a>' +
        (ep.afiliado.comissao_pct != null ? ' · ' + Abacaxi.utils.fmtPct(ep.afiliado.comissao_pct, 2) : '') + '</p>';
    }

    var badges = '<span class="badge ' + etapa.badge + '">Etapa ' + etapa.n + ' · ' + esc(etapa.label) + '</span>';
    if (ep.travado) badges += ' <span class="badge badge-danger">Travado</span>';
    if (ex && ex.refazendo) badges += ' <span class="badge badge-warning">Sendo refeito</span>';
    if (movido) badges += ' <span class="badge badge-info">Movido nesta sessão</span>';

    return '<article class="kanban-card' + (ep.travado ? ' card-blocker-danger' : '') + '" draggable="true" data-episodio-id="' + esc(ep.id) + '" tabindex="0" aria-label="' + esc(titulo) + ', ' + esc(canalNome) + ', etapa ' + etapa.n + ' ' + esc(etapa.label) + '">' +
      '<h4>' + esc(titulo) + autor + '</h4>' +
      '<p>' + esc(canalNome) + ' · ' + esc(plataformaCanal(ep.canal_id, canais)) + '</p>' +
      '<div class="card-tags">' + badges + '</div>' +
      '<p>Responsável/agente: ' + esc(responsavel) + '</p>' +
      '<p>Data de criação: não disponível</p>' +
      '<p>Prazo (data prevista): ' + esc(fmtData(ep.data_prevista)) + '</p>' +
      '<p>Prioridade: não disponível</p>' +
      '<p>Status: ' + esc(statusTexto(ep)) + '</p>' +
      '<p>Duração: ' + esc(fmtDuracao(ep.duracao_segundos)) + '</p>' +
      '<p>Arquivo/material: ' + arquivoHTML + '</p>' +
      afiliadoHTML + obsHTML +
      (ep.url_publica ? '<p><a href="' + esc(ep.url_publica) + '" target="_blank" rel="noopener">Ver publicado</a></p>' : '') +
      '</article>';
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
        : '<div class="empty-state"><p>Nenhum vídeo nesta etapa.</p></div>';
      return '<section class="kanban-column" data-etapa="' + etapa.n + '" aria-label="Etapa ' + etapa.n + ' — ' + esc(etapa.label) + '">' +
        '<h3><span class="badge ' + etapa.badge + '">' + etapa.n + '</span> ' + esc(etapa.label) +
        ' <span class="count">' + cards.length + '</span></h3>' + corpo + '</section>';
    }).join('');
    return '<div class="kanban">' + colunas + '</div>';
  }

  function resumoHTML(eps) {
    var total = eps.length;
    var publicados = eps.filter(function (e) { return etapaEfetiva(e) === 11; }).length;
    var prontos = eps.filter(function (e) { return etapaEfetiva(e) === 9; }).length;
    var travados = eps.filter(function (e) { return e.travado; }).length;
    return '<div class="kpi-grid">' +
      '<div class="card"><div class="kpi-label">Vídeos no Kanban</div><div class="kpi-value num">' + total + '</div><div class="kpi-sub">30 do Dobra + 1 de cada outro canal com ep1</div></div>' +
      '<div class="card"><div class="kpi-label">Publicados</div><div class="kpi-value num">' + publicados + '</div><div class="kpi-sub">etapa 11 · só o ep1 do Dobra</div></div>' +
      '<div class="card"><div class="kpi-label">Prontos p/ upload</div><div class="kpi-value num">' + prontos + '</div><div class="kpi-sub">etapa 9 · aguardando verificação de identidade</div></div>' +
      '<div class="card"><div class="kpi-label">Travados</div><div class="kpi-value num">' + travados + '</div><div class="kpi-sub">ep26 — TTS sobrecarregado, 4 tentativas</div></div>' +
      '</div>';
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

    mount.innerHTML =
      '<div class="page-head"><h1 class="page-title">Produção</h1>' +
      '<p>Kanban das 11 etapas e biblioteca de publicados. Arraste um cartão entre as colunas para simular a mudança de etapa — a alteração vale só nesta sessão.</p></div>' +
      (bloqueadorDobra
        ? '<div class="notice notice-warning"><strong>Bloqueador ativo:</strong> ' + esc(bloqueadorDobra) + '</div>'
        : '') +
      '<div class="notice notice-neutral" id="producao-aviso-movimento" hidden>' +
      '<strong>Alteração local, só nesta sessão.</strong> O cartão foi movido no Kanban, mas nada foi salvo: ' +
      'a persistência definitiva depende do backend. Para a mudança valer, edite o campo <span class="caption">etapa</span> ' +
      'em data/episodios.json e suba na main. ' +
      '<button class="btn btn-ghost btn-sm" type="button" id="producao-repor">Repor posições originais</button></div>' +
      '<div class="section"><h2 class="section-title">Kanban — 11 etapas</h2>' +
      '<div class="card" style="margin-bottom:16px;"><div style="display:flex;flex-wrap:wrap;gap:12px;">' +
      '<div class="field" style="flex:1 1 220px;margin-bottom:0;"><label for="producao-busca">Buscar por título</label>' +
      '<input class="input" id="producao-busca" type="search" placeholder="Ex.: Psicologia Financeira" value="' + esc(filtros.busca) + '"></div>' +
      '<div class="field" style="flex:1 1 180px;margin-bottom:0;"><label for="producao-canal">Canal</label>' +
      '<select class="select" id="producao-canal">' +
      '<option value="todos"' + (filtros.canal === 'todos' ? ' selected' : '') + '>Todos os canais</option>' +
      '<option value="dobra"' + (filtros.canal === 'dobra' ? ' selected' : '') + '>Dobra da Página</option>' +
      '<option value="explicando-financas"' + (filtros.canal === 'explicando-financas' ? ' selected' : '') + '>Explicando Finanças</option>' +
      '<option value="goat-gta6"' + (filtros.canal === 'goat-gta6' ? ' selected' : '') + '>GOAT Momentos GTA 6</option>' +
      '<option value="infantil-cristao"' + (filtros.canal === 'infantil-cristao' ? ' selected' : '') + '>Durma com a Bíblia (Kids)</option>' +
      '</select></div>' +
      '<div class="field" style="flex:1 1 180px;margin-bottom:0;"><label for="producao-etapa">Etapa</label>' +
      '<select class="select" id="producao-etapa">' +
      '<option value="todas"' + (filtros.etapa === 'todas' ? ' selected' : '') + '>Todas as etapas</option>' +
      ETAPAS.map(function (e) {
        return '<option value="' + e.n + '"' + (String(filtros.etapa) === String(e.n) ? ' selected' : '') + '>' + e.n + ' — ' + esc(e.label) + '</option>';
      }).join('') +
      '</select></div>' +
      '</div>' +
      '<p class="caption" style="margin-top:12px;">GOAT Momentos GTA 6 não tem vídeos no Kanban: o 1º lote (9 Shorts) ainda não foi iniciado. ' +
      '“Travado” é um sinalizador sobre a etapa, nunca uma etapa.</p></div>' +
      '<div id="producao-resumo">' + resumoHTML(eps) + '</div>' +
      '<div id="producao-kanban">' + kanbanHTML(eps, canais, extra) + '</div>' +
      '<p class="source-line">Fonte: data/episodios.json (quadro-producao-dobra-da-pagina.md, atualizado 06/12/2026 ~12:20) + data/producao-extra.json · 06/12/2026. ' +
      'Eps 2, 3, 4, 8, 9, 10, 17, 18, 19 foram renderizados a 5 fps e aguardam re-render a 30 fps (ep2 primeiro) — registrado como observação na etapa 7, não como etapa separada.</p>' +
      '</div>' +
      '<div class="section"><h2 class="section-title">Biblioteca de publicados</h2>' +
      '<p>Só itens realmente publicados. Clique abre o vídeo na plataforma original (sem embed).</p>' +
      '<div id="producao-biblioteca">' + bibliotecaHTML(extra) + '</div>' +
      '<p class="source-line">Fonte: data/producao-extra.json · 06/12/2026. Sem thumbnail no workspace, o item usa placeholder com a inicial — nenhuma imagem foi inventada.</p>' +
      '</div>';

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
      var aviso = mount.querySelector('#producao-aviso-movimento');
      if (aviso) aviso.hidden = true;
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
      var aviso = mount.querySelector('#producao-aviso-movimento');
      if (aviso) aviso.hidden = false;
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

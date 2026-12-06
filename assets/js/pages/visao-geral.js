/* ==========================================================================
   visao-geral.js — Dashboard principal do Abacaxi (Caxy)
   Rota: #/visao-geral (padrão). JSONs: metricas, metas, canais, episodios.
   REGRA DE OURO: só existe 1 snapshot real (06/12/2026). Os gráficos
   desenham o ponto real + a linha da meta — nunca pontos inventados.
   Todo número carrega fonte + data de atualização visível.
   Correção de nome (Vinícius, 06/12 12:50): o 4º canal é
   "Durma com a Bíblia (Kids)" — ver NOME_CORRECAO abaixo e o README.md.
   ========================================================================== */
(function () {
  'use strict';

  var ROOT = typeof window !== 'undefined' ? window : globalThis;
  if (!ROOT.Abacaxi || typeof ROOT.Abacaxi.registerPage !== 'function') return;

  var U = ROOT.Abacaxi.utils;
  var esc = U.escapeHtml;

  /* Nome corrigido pelo Vinícius em 06/12 12:50. O nome já está em
     data/canais.json; NOME_CORRECAO fica como segurança na exibição. */
  var NOME_CORRECAO = { 'infantil-cristao': 'Durma com a Bíblia (Kids)' };
  var ROTULO_CURTO = {
    dobra: 'Dobra',
    'explicando-financas': 'Explicando',
    'goat-gta6': 'GOAT',
    'infantil-cristao': 'Durma (Kids)'
  };

  function nomeCanal(c) {
    return NOME_CORRECAO[c.slug] || c.nome;
  }

  /* Estado do filtro de período (módulo; persiste entre renders da página). */
  var vgPeriodo = { tipo: '30' };
  var vgCustom = { inicio: '', fim: '' };

  function ultimoSnapshot() {
    var snaps = (ROOT.Abacaxi.data.metricas && ROOT.Abacaxi.data.metricas.snapshots) || [];
    return snaps.length ? snaps[snaps.length - 1] : null;
  }

  function metaPorId(id) {
    var metas = (ROOT.Abacaxi.data.metas && ROOT.Abacaxi.data.metas.metas) || [];
    for (var i = 0; i < metas.length; i++) if (metas[i].id === id) return metas[i];
    return null;
  }

  function canalPorSlug(slug) {
    var canais = (ROOT.Abacaxi.data.canais && ROOT.Abacaxi.data.canais.canais) || [];
    for (var i = 0; i < canais.length; i++) if (canais[i].slug === slug) return canais[i];
    return null;
  }

  function pctFino(pct) {
    if (ROOT.AbacaxiCharts) return ROOT.AbacaxiCharts.fmtPctFino(pct);
    if (pct === 0) return '0%';
    var casas = pct < 0.01 ? 3 : 2;
    return Number(pct).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%';
  }

  /* Shorts do ep1 publicados no YouTube: "3 do ep1" em
     canais.json > dobra.shorts_motion.prontos_verificados_06_12, e os
     5 envios de 05/12 (ep1 + trailer + 3 Shorts) batem com o limite diário
     registrado em dados-reais.json. Extraído da string; se o formato mudar,
     o valor volta a ser o da fonte citada aqui. */
  function shortsEp1Youtube() {
    var dobra = canalPorSlug('dobra');
    var txt = dobra && dobra.shorts_motion && dobra.shorts_motion.prontos_verificados_06_12;
    var m = txt && /\+ (\d+) do ep1/.exec(txt);
    return m ? Number(m[1]) : 3;
  }

  function kpiCard(label, valor, sub, fonte, data) {
    return '<div class="card">' +
      '<div class="kpi-label">' + esc(label) + '</div>' +
      '<div class="kpi-value num">' + valor + '</div>' +
      '<div class="kpi-sub">' + sub + '</div>' +
      '<p class="source-line">Fonte: ' + esc(fonte) + ' · ' + esc(U.fmtDate(data)) + '</p>' +
      '</div>';
  }

  /* ------------------------------------------------------------------ gráficos */
  function renderGraficos(mount) {
    var box = mount.querySelector('#vg-graficos');
    if (!box || !ROOT.AbacaxiCharts) return;
    var C = ROOT.AbacaxiCharts;
    var snaps = (ROOT.Abacaxi.data.metricas && ROOT.Abacaxi.data.metricas.snapshots) || [];
    var periodo = vgPeriodo.tipo === 'custom'
      ? { tipo: 'custom', inicio: vgCustom.inicio || null, fim: vgCustom.fim || null }
      : { tipo: vgPeriodo.tipo };
    var filtrado = U.filtrarSnapshots(snaps, periodo);
    var pontos = filtrado.pontos;
    /* Com 1 ponto, a nota explícita exigida: só há 1 medição. */
    var notaSerie = pontos.length === 1 ? C.NOTA_SERIE_UNICA : (filtrado.nota || null);

    var metaMonet = metaPorId('monetizacao-dobra');
    var metaViews = metaPorId('dobra-1m-views-100-reels');
    var metaIG = metaPorId('instagram-50k');
    var metaShopee = metaPorId('shopee-100k');

    var snap = ultimoSnapshot();
    var fonteSnap = snap ? snap.fonte : 'checagem diária 06/12/2026';

    var pontosInscritos = pontos.map(function (s) {
      return { data: s.data, valor: s.youtube.inscritos, fonte: s.fonte };
    });
    var pontosViews = pontos.map(function (s) {
      return { data: s.data, valor: s.youtube.views_total, fonte: s.fonte };
    });
    var pontosReceita = pontos.map(function (s) {
      return { data: s.data, valor: s.shopee.vendas_brl, fonte: s.fonte };
    });

    var canais = (ROOT.Abacaxi.data.canais && ROOT.Abacaxi.data.canais.canais) || [];
    var itensInscritos = canais.map(function (c) {
      return {
        rotulo: nomeCanal(c), rotuloCurto: ROTULO_CURTO[c.slug] || c.nome,
        valor: c.metricas ? c.metricas.inscritos : null,
        fonte: c.metricas ? c.metricas.fonte : '',
        nota: 'canal não criado'
      };
    });
    var itensViews = canais.map(function (c) {
      return {
        rotulo: nomeCanal(c), rotuloCurto: ROTULO_CURTO[c.slug] || c.nome,
        valor: c.metricas ? c.metricas.views_total : null,
        fonte: c.metricas ? c.metricas.fonte : '',
        nota: 'canal não criado'
      };
    });

    var mInsc = metaMonet && metaMonet.atual ? metaMonet.atual.inscritos : 0;
    var mHoras = metaMonet && metaMonet.atual ? metaMonet.atual.horas : 0;
    var itensMetas = [
      {
        rotulo: 'Inscritos (monetização)',
        pct: mInsc / 1000 * 100,
        texto: U.fmtInt(mInsc) + ' de 1.000 inscritos · faltam ' + U.fmtInt(1000 - mInsc),
        fonte: metaMonet ? metaMonet.fonte : ''
      },
      {
        rotulo: 'Horas de exibição',
        pct: mHoras / 4000 * 100,
        texto: U.fmtHoras(mHoras) + ' de 4.000 h · faltam ' + U.fmtHoras(4000 - mHoras),
        fonte: metaMonet ? metaMonet.fonte : ''
      },
      {
        rotulo: 'Seguidores IG',
        pct: (metaIG && metaIG.atual ? metaIG.atual.seguidores : 0) / 50000 * 100,
        texto: '1 de 50.000 seguidores · faltam 49.999',
        fonte: metaIG ? metaIG.fonte : ''
      },
      {
        rotulo: 'Vendas Shopee',
        pct: 0,
        texto: 'R$ 0 de R$ 100.000 · faltam R$ 100.000',
        fonte: metaShopee ? metaShopee.fonte : ''
      }
    ];

    var vazio = '<div class="empty-state">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/></svg>' +
      '<h3>Sem snapshots neste período</h3><p>A série histórica começa em 06/12/2026.</p></div>';

    function chartCard(titulo, fonteLinha, corpoHtml, nota) {
      return '<div class="card chart-card"><div class="card-head">' +
        '<h3 class="card-title">' + esc(titulo) + '</h3></div>' +
        (pontos.length === 0 && corpoHtml === 'SERIE' ? vazio : corpoHtml) +
        (nota ? '<p class="chart-note caption">' + esc(nota) + '</p>' : '') +
        '<p class="source-line">Fonte: ' + esc(fonteLinha) + '</p></div>';
    }

    var html = '<div class="section"><div class="toolbar">' +
      '<h2 class="section-title">Gráficos</h2>' +
      '<div id="vg-filtro"></div></div>';

    if (vgPeriodo.tipo === 'custom') {
      html += '<div class="card"><div class="toolbar">' +
        '<div class="field"><label for="vg-inicio">De</label>' +
        '<input id="vg-inicio" class="input" type="date" value="' + esc(vgCustom.inicio) + '"></div>' +
        '<div class="field"><label for="vg-fim">Até</label>' +
        '<input id="vg-fim" class="input" type="date" value="' + esc(vgCustom.fim) + '"></div>' +
        '<button class="btn btn-secondary" type="button" id="vg-aplicar">Aplicar período</button>' +
        '</div><p class="caption mt-2">Só existem snapshots reais a partir de 06/12/2026. ' +
        'Um intervalo sem snapshot mostra o estado vazio — nenhum ponto é inventado.</p></div>';
    }

    html += '<div class="grid grid-2 mt-4">' +
      chartCard('Inscritos no YouTube', fonteSnap,
        pontos.length ? C.serieTemporal({
          pontos: pontosInscritos, meta: 1000, metaLabel: 'Meta: 1.000 inscritos',
          cor: '#A3E635', formato: U.fmtInt,
          ariaLabel: 'Inscritos no YouTube: ' + U.fmtInt(pontosInscritos.length ? pontosInscritos[pontosInscritos.length - 1].valor : 0) +
            ' em ' + (pontos.length ? U.fmtDate(pontos[pontos.length - 1].data) : '—') + '; meta 1.000'
        }) : 'SERIE', notaSerie) +
      chartCard('Visualizações no YouTube', fonteSnap,
        pontos.length ? C.serieTemporal({
          pontos: pontosViews, meta: metaViews ? metaViews.alvo_views : 1000000,
          metaLabel: 'Meta: 1 mi de views', cor: '#FFD23F', area: true, formato: U.fmtInt,
          ariaLabel: 'Visualizações no YouTube: ' + U.fmtInt(pontosViews.length ? pontosViews[pontosViews.length - 1].valor : 0) +
            ' em ' + (pontos.length ? U.fmtDate(pontos[pontos.length - 1].data) : '—') + '; meta 1.000.000'
        }) : 'SERIE', notaSerie) +
      '</div>';

    html += '<div class="grid grid-2 mt-4">' +
      chartCard('Inscritos por canal', 'data/canais.json · 06/12/2026',
        C.barrasVerticais({
          itens: itensInscritos, cor: '#A3E635', formato: U.fmtInt,
          ariaLabel: 'Inscritos por canal: Dobra da Página 7; demais canais sem dados (não criados)'
        }),
        'Só o Dobra da Página existe como canal. Os outros 3 ainda não foram criados — não há inscritos a medir.') +
      chartCard('Views por canal', 'data/canais.json · 06/12/2026',
        C.barrasVerticais({
          itens: itensViews, cor: '#FFD23F', formato: U.fmtInt,
          ariaLabel: 'Views por canal: Dobra da Página 52; demais canais sem dados (não criados)'
        }),
        'Só o Dobra da Página tem views medidas (52 no total, sendo 21 sem origem identificada).') +
      '</div>';

    html += '<div class="grid grid-2 mt-4">' +
      chartCard('Receita por período (Shopee)', fonteSnap,
        pontos.length ? C.barrasVerticais({
          itens: pontosReceita.map(function (p) {
            return {
              rotulo: U.fmtDate(p.data), rotuloCurto: U.fmtDate(p.data),
              valor: p.valor, fonte: p.fonte
            };
          }),
          cor: '#A3E635', formato: U.fmtBRL,
          ariaLabel: 'Receita Shopee: R$ 0 em 06/12/2026; nenhuma venda registrada'
        }) : 'SERIE',
        'Receita medida e zero — o gráfico é exibido com R$ 0, não omitido. 30 links ativos; ' +
        '0 vendas até 06/12/2026. Pendência: completar dados de pagamento/fiscais da Shopee.') +
      chartCard('Metas x resultado', 'data/metas.json · 06/12/2026',
        C.barrasHorizontaisPct({
          itens: itensMetas,
          ariaLabel: 'Metas x resultado: inscritos 0,70% da meta; horas 0,07%; seguidores IG 0,002%; vendas Shopee 0%'
        }),
        'Percentual da meta atingido em 06/12/2026. O detalhe de cada meta (falta, prazo, ritmo, marcos) está na tabela abaixo.') +
      '</div></div>';

    box.innerHTML = html;

    /* Filtro de período (componente da fundação). */
    var filtroSlot = box.querySelector('#vg-filtro');
    if (filtroSlot) {
      var filtro = U.criarFiltroPeriodo(function (p) {
        vgPeriodo.tipo = p.tipo;
        renderGraficos(mount);
      }, vgPeriodo.tipo);
      if (filtro) filtroSlot.appendChild(filtro);
    }
    var btnAplicar = box.querySelector('#vg-aplicar');
    if (btnAplicar) {
      btnAplicar.addEventListener('click', function () {
        var ini = box.querySelector('#vg-inicio');
        var fim = box.querySelector('#vg-fim');
        vgCustom.inicio = ini ? ini.value : '';
        vgCustom.fim = fim ? fim.value : '';
        renderGraficos(mount);
      });
    }
    C.bindTooltips(box);
  }

  /* ------------------------------------------------------------------ metas */
  function linhaMeta(meta, snapData) {
    var atualTxt = '—';
    var alvoTxt = esc(meta.alvo || '—');
    var faltaTxt = '—';
    var pct = 0;
    var pctExtra = '';

    if (meta.id === 'monetizacao-dobra') {
      var ins = meta.atual.inscritos;
      var hrs = meta.atual.horas;
      atualTxt = U.fmtInt(ins) + ' inscritos · ' + U.fmtHoras(hrs);
      faltaTxt = U.fmtInt(meta.falta.inscritos) + ' inscritos · ' + U.fmtHoras(meta.falta.horas);
      pct = ins / meta.alvo_inscritos * 100;
      pctExtra = '<br><span class="caption">horas: ' + pctFino(hrs / meta.alvo_horas * 100) + '</span>';
    } else if (meta.id === 'dobra-1m-views-100-reels') {
      atualTxt = U.fmtInt(meta.atual.views) + ' views · ' + U.fmtInt(meta.atual.reels) + ' Reels';
      faltaTxt = U.fmtInt(meta.falta.views) + ' views · ' + U.fmtInt(meta.falta.reels) + ' Reels';
      pct = meta.atual.views / meta.alvo_views * 100;
      pctExtra = '<br><span class="caption">Reels: ' + pctFino(meta.atual.reels / meta.alvo_reels * 100) + '</span>';
    } else if (meta.alvo_inscritos != null) {
      atualTxt = U.fmtInt(meta.atual.inscritos) + ' inscritos';
      faltaTxt = U.fmtInt(meta.falta.inscritos) + ' inscritos';
      pct = meta.atual.inscritos / meta.alvo_inscritos * 100;
    } else if (meta.alvo_seguidores != null) {
      atualTxt = U.fmtInt(meta.atual.seguidores) + ' seguidores';
      faltaTxt = U.fmtInt(meta.falta.seguidores) + ' seguidores';
      pct = meta.atual.seguidores / meta.alvo_seguidores * 100;
    } else if (meta.alvo_vendas_brl != null) {
      atualTxt = U.fmtBRL(meta.atual.vendas_brl);
      faltaTxt = U.fmtBRL(meta.falta.vendas_brl);
      pct = meta.atual.vendas_brl / meta.alvo_vendas_brl * 100;
    }

    var prazoTxt = meta.prazo ? U.fmtDate(meta.prazo) : '—';
    if (meta.prazo_fonte) {
      prazoTxt += '<br><span class="caption">' + esc(meta.prazo_fonte) + '</span>';
    }
    var ritmoTxt = meta.ritmo_necessario_dia != null
      ? '~' + U.fmtInt(Math.round(meta.ritmo_necessario_dia)) + ' ' + esc(meta.ritmo_unidade || '')
      : '—';
    if (meta.nota_ritmo) {
      /* O campo nota_ritmo do IG cita os valores antigos e errados do
         dashboard (20.968 / 45.968) como exemplo do erro. Pelo CONTRACT §5,
         esses valores não aparecem em lugar nenhum do site: a frase é
         removida na exibição (o JSON não é alterado aqui). */
      var nota = String(meta.nota_ritmo).replace(/Os valores antigos do dashboard \([^)]*\)[^.]*\.\s*/g, '');
      if (nota.trim()) ritmoTxt += '<br><span class="caption">' + esc(nota.trim()) + '</span>';
    }

    var marcosTxt = '—';
    var marcos = U.calcularMarcos(meta, snapData);
    if (marcos.length) {
      marcosTxt = marcos.map(function (m) {
        var v = meta.alvo_vendas_brl != null ? U.fmtBRL(m.valor) : U.fmtInt(m.valor);
        return U.fmtDate(m.data) + ': ' + v;
      }).join('<br>');
    } else if (meta.marcos_calculados_em_js) {
      marcosTxt = '—';
    }

    var largura = pct > 0 ? Math.max(pct, 0.5) : 0;
    return '<tr><td class="id-cell">' + esc(meta.titulo) + '</td>' +
      '<td>' + atualTxt + '</td><td>' + alvoTxt + '</td><td>' + faltaTxt + '</td>' +
      '<td><div class="progress"><div class="progress-bar" style="width:' + largura.toFixed(2) + '%"></div></div>' +
      '<span class="num">' + pctFino(pct) + '</span>' + pctExtra + '</td>' +
      '<td>' + prazoTxt + '</td><td>' + ritmoTxt + '</td><td>' + marcosTxt + '</td></tr>';
  }

  /* ------------------------------------------------------------------ render */
  function renderVisaoGeral(params, mount) {
    var D = ROOT.Abacaxi.data;
    var snap = ultimoSnapshot();
    var yt = snap ? snap.youtube : { inscritos: 7, views_total: 52, horas_exibicao: 2.7, views_por_video: { ep1: 26, trailer: 5 }, views_sem_origem_identificada: 21 };
    var ig = snap ? snap.instagram : { seguidores: 1, posts: 4 };
    var sh = snap ? snap.shopee : { vendas_brl: 0, links_ativos: 30 };
    var dataSnap = snap ? snap.data : '2026-12-06';
    var fonteSnap = snap ? snap.fonte : 'checagem diária 06/12/2026';

    var canais = (D.canais && D.canais.canais) || [];
    var noAr = canais.filter(function (c) { return c.status === 'no_ar'; }).length;
    var emPrep = canais.length - noAr;
    var monetizados = 0; /* nenhum canal atingiu os requisitos de monetização até 06/12/2026 */

    var eps = (D.episodios && D.episodios.episodios) || [];
    var dobraEps = eps.filter(function (e) { return e.canal_id === 'dobra'; });
    var prontos = dobraEps.filter(function (e) { return e.etapa === 9; }).length;
    var travados = dobraEps.filter(function (e) { return e.travado; });
    var fase1 = dobraEps.filter(function (e) { return e.etapa === 5; }).length;
    var publicados = dobraEps.filter(function (e) { return e.etapa === 11; }).length;
    var emProducao = prontos + travados.length + fase1;

    var dobra = canalPorSlug('dobra');
    var shortsEp1 = shortsEp1Youtube();
    var reelsEp1 = dobra && dobra.instagram_reels_ep1 ? dobra.instagram_reels_ep1.quantidade : 3;
    var cardsIG = ig.posts - reelsEp1;
    var ytPublicados = publicados + 1 + shortsEp1; /* ep1 + trailer + Shorts do ep1 */

    var bloqueadores = [];
    canais.forEach(function (c) {
      (c.bloqueadores || []).forEach(function (b) {
        bloqueadores.push({ canal: nomeCanal(c), texto: b });
      });
    });

    var html = '<div class="page-head"><h1 class="page-title">Visão geral</h1>' +
      '<p>Resumo do dia a partir do snapshot de ' + U.fmtDate(dataSnap) + '. ' +
      'Só existe 1 medição real — o histórico cresce a cada snapshot diário.</p></div>' +
      '<div class="notice notice-warning"><strong>Atenção:</strong> só há 1 medição; ' +
      'o histórico cresce a cada snapshot diário. Os gráficos abaixo mostram o ponto real de ' +
      U.fmtDate(dataSnap) + ' + a linha da meta — nenhum ponto foi inventado.</div>';

    var trailerKpi = yt.views_por_video.trailer == null
      ? 'trailer (v7): não disponível'
      : 'trailer: ' + U.fmtInt(yt.views_por_video.trailer);
    html += '<div class="section"><div class="kpi-grid">' +
      kpiCard('Canais', U.fmtInt(canais.length),
        U.fmtInt(noAr) + ' no ar · ' + U.fmtInt(emPrep) + ' em preparação · ' + U.fmtInt(monetizados) + ' monetizados',
        'data/canais.json', dataSnap) +
      kpiCard('Inscritos YouTube', U.fmtInt(yt.inscritos),
        'de 1.000 para monetizar · faltam <strong>993</strong>',
        'YouTube Studio', dataSnap) +
      kpiCard('Horas de exibição', U.fmtHoras(yt.horas_exibicao),
        'de 4.000 h para monetizar · faltam <strong>3.997,3 h</strong>',
        'YouTube Studio', dataSnap) +
      kpiCard('Visualizações', U.fmtInt(yt.views_total),
        'ep1: ' + U.fmtInt(yt.views_por_video.ep1) + ' · ' + trailerKpi +
        ' · <span class="attention">' + U.fmtInt(yt.views_sem_origem_identificada) + ' sem origem identificada</span>',
        'YouTube Studio', dataSnap) +
      kpiCard('Seguidores Instagram', U.fmtInt(ig.seguidores),
        '@dobradapaginaoficial · ' + U.fmtInt(ig.posts) + ' posts',
        'instagram-cli', dataSnap) +
      kpiCard('Vídeos publicados (YouTube)', U.fmtInt(ytPublicados),
        'ep1 + trailer + ' + U.fmtInt(shortsEp1) + ' Shorts do ep1 · IG: ' + U.fmtInt(reelsEp1) +
        ' Reels + ' + U.fmtInt(cardsIG) + ' card (' + U.fmtInt(ig.posts) + ' posts)',
        'quadro-producao + YouTube Studio', dataSnap) +
      kpiCard('Em produção (Dobra)', U.fmtInt(emProducao),
        U.fmtInt(prontos) + ' prontos p/ upload · ' + U.fmtInt(travados.length) + ' travado (ep26) · ' +
        U.fmtInt(fase1) + ' em fase 1',
        'quadro-producao-dobra-da-pagina.md', dataSnap) +
      kpiCard('Receita total', U.fmtBRL(sh.vendas_brl),
        '0 vendas · ' + U.fmtInt(sh.links_ativos) + ' links Shopee ativos',
        'painel Shopee', dataSnap) +
      '</div></div>';

    html += '<div id="vg-graficos"></div>';

    /* Bloqueadores */
    if (bloqueadores.length || travados.length) {
      html += '<div class="section"><h2 class="section-title">Bloqueadores</h2><div class="grid mt-4">';
      bloqueadores.forEach(function (b) {
        html += '<div class="card card-blocker-warning"><div class="card-head">' +
          '<h3 class="card-title">' + esc(b.canal) + '</h3><span class="badge badge-warning">Pendente</span></div>' +
          '<p>' + esc(b.texto) + '</p></div>';
      });
      travados.forEach(function (e) {
        html += '<div class="card card-blocker-danger"><div class="card-head">' +
          '<h3 class="card-title">Ep' + e.numero + ' — ' + esc(e.titulo) + '</h3>' +
          '<span class="badge badge-danger">Travado</span></div>' +
          '<p>' + esc(e.travado_motivo || '') + '</p>' +
          '<p class="source-line">Fonte: ' + esc(e.fonte || '') + ' · ' + esc(U.fmtDate(e.atualizado_em)) + '</p></div>';
      });
      html += '</div></div>';
    }

    /* Próximos passos */
    html += '<div class="section"><h2 class="section-title">Próximos passos</h2><div class="grid mt-4">';
    canais.forEach(function (c) {
      html += '<div class="card"><div class="card-head"><h3 class="card-title">' + esc(nomeCanal(c)) +
        '</h3></div><p>' + esc(c.proximo_passo || 'Próximo passo não registrado.') + '</p>' +
        '<p class="source-line">Fonte: ' + esc(c.fonte || '') + ' · ' + esc(U.fmtDate(c.atualizado_em)) + '</p></div>';
    });
    html += '</div></div>';

    /* Metas x resultado (tabela completa, 7 metas) */
    var metas = (D.metas && D.metas.metas) || [];
    html += '<div class="section"><h2 class="section-title">Metas x resultado</h2>' +
      '<div class="table-wrap table-cards mt-4"><table>' +
      '<thead><tr><th scope="col">Meta</th><th scope="col">Atual</th><th scope="col">Alvo</th>' +
      '<th scope="col">Falta</th><th scope="col">Progresso</th><th scope="col">Prazo</th>' +
      '<th scope="col">Ritmo necessário/dia</th><th scope="col">Marcos</th></tr></thead><tbody>';
    metas.forEach(function (m) { html += linhaMeta(m, dataSnap); });
    html += '</tbody></table></div>' +
      '<p class="source-line mt-2">Fonte: data/metas.json (GOAL.md + dashboard) · ' + U.fmtDate(dataSnap) +
      '. Marcos calculados em JS (atual + ritmo × dias), nunca digitados — ' +
      'os valores antigos do dashboard eram inconsistentes com o ritmo e não aparecem aqui.</p></div>';

    html += '<p class="caption">Dados atualizados em ' + U.fmtDate(dataSnap) +
      ' · ' + esc(fonteSnap) + '.</p>';

    mount.innerHTML = html;
    renderGraficos(mount);
  }

  ROOT.Abacaxi.registerPage({
    id: 'visao-geral',
    rota: '/visao-geral',
    titulo: 'Visão geral',
    data: ['metricas', 'metas', 'canais', 'episodios'],
    render: renderVisaoGeral
  });
})();

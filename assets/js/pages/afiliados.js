/* ==========================================================================
   pages/afiliados.js · Central de Afiliados e Receitas (Fase 4, parte 2)
   Fonte de verdade: data/afiliados.json (plataformas, vendas, pendências)
   + data/episodios.json (os 30 links Shopee, no campo `afiliado` de cada
   episódio · NÃO duplicados aqui) + data/metricas.json (snapshot da série
   de receita) + data/metas.json (meta Shopee R$ 100 mil).
   Regras: nenhum número sem fonte + data; 0 = medido e zero; campo sem
   dado = "—" / "não disponível", nunca um número plausível.
   ========================================================================== */
(function () {
  'use strict';

  var U = Abacaxi.utils;
  var esc = U.escapeHtml;

  /* ------------------------------------------------------------------ dados */
  function plataforma(id) {
    var plats = (Abacaxi.data.afiliados && Abacaxi.data.afiliados.plataformas) || [];
    for (var i = 0; i < plats.length; i++) {
      if (plats[i].id === id) return plats[i];
    }
    return null;
  }

  /* Os 30 links Shopee vivem em episodios.json (canal Dobra, campo afiliado). */
  function linksShopee() {
    var eps = (Abacaxi.data.episodios && Abacaxi.data.episodios.episodios) || [];
    return eps
      .filter(function (e) { return e.canal_id === 'dobra' && e.afiliado && e.afiliado.url; })
      .map(function (e) {
        return {
          ep: e.numero,
          livro: e.titulo,
          autor: e.autor,
          url: e.afiliado.url,
          loja: e.afiliado.loja,
          preco_brl: e.afiliado.preco_brl,
          comissao_pct: e.afiliado.comissao_pct,
          comissao_por_venda_brl: e.afiliado.comissao_por_venda_brl,
          travado: !!e.travado
        };
      })
      .sort(function (a, b) { return a.ep - b.ep; });
  }

  function metaShopee() {
    var metas = (Abacaxi.data.metas && Abacaxi.data.metas.metas) || [];
    for (var i = 0; i < metas.length; i++) {
      if (metas[i].id === 'shopee-100k') return metas[i];
    }
    return null;
  }

  function snapshotShopee() {
    var snaps = (Abacaxi.data.metricas && Abacaxi.data.metricas.snapshots) || [];
    return snaps.slice().sort(function (a, b) { return a.data < b.data ? -1 : 1; });
  }

  /* ------------------------------------------------------------------ gráficos */
  /* Gráfico de barras SVG inline (design-system §5): só pontos reais.
     `itens` = [{ rotulo, valor, semDados }]; `meta` = valor da linha de
     referência (tracejada cinza) ou null. Valores 0 desenham barra de
     altura 0 + rótulo · o gráfico nunca é omitido por estar zerado. */
  function graficoBarras(itens, meta, rotuloMeta) {
    var W = 560, H = 220, base = 180, topo = 24;
    var max = meta || 0;
    itens.forEach(function (it) { if (it.valor != null && it.valor > max) max = it.valor; });
    if (max <= 0) max = 1;
    var n = itens.length;
    var larguraBarra = Math.min(72, (W - 60) / n * 0.5);
    var passo = (W - 60) / n;
    var partes = [];
    partes.push('<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Gráfico de barras: ' +
      esc(itens.map(function (it) { return it.rotulo + ' ' + (it.semDados ? 'sem dados' : U.fmtBRL(it.valor)); }).join('; ')) + '">');
    /* linhas de grade */
    [0, 0.5, 1].forEach(function (f) {
      var y = base - (base - topo) * f;
      partes.push('<line class="grid-line" x1="40" y1="' + y.toFixed(1) + '" x2="' + (W - 10) + '" y2="' + y.toFixed(1) + '"/>');
      partes.push('<text class="axis-label" x="36" y="' + (y + 4).toFixed(1) + '" text-anchor="end">' +
        esc(f === 0 ? 'R$ 0' : U.fmtBRL(max * f)) + '</text>');
    });
    /* linha da meta (referência, não dado) */
    if (meta) {
      var yMeta = base - (base - topo) * (meta / max);
      partes.push('<line class="goal-line" x1="40" y1="' + yMeta.toFixed(1) + '" x2="' + (W - 10) + '" y2="' + yMeta.toFixed(1) + '"/>');
      partes.push('<text class="goal-label" x="' + (W - 12) + '" y="' + (yMeta - 6).toFixed(1) + '" text-anchor="end">' + esc(rotuloMeta || 'Meta') + '</text>');
    }
    itens.forEach(function (it, i) {
      var cx = 40 + passo * i + passo / 2;
      var altura = it.valor != null ? (base - topo) * (it.valor / max) : 0;
      var y = base - altura;
      var cor = it.semDados ? '#8A96A5' : '#A3E635';
      partes.push('<rect class="bar" x="' + (cx - larguraBarra / 2).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + larguraBarra.toFixed(1) + '" height="' + Math.max(altura, 0).toFixed(1) + '" fill="' + cor + '"/>');
      partes.push('<text class="axis-label" x="' + cx.toFixed(1) + '" y="' + (y - 8).toFixed(1) + '" text-anchor="middle" font-weight="600">' +
        esc(it.semDados ? 'sem dados' : U.fmtBRL(it.valor)) + '</text>');
      partes.push('<text class="axis-label" x="' + cx.toFixed(1) + '" y="' + (base + 18) + '" text-anchor="middle">' + esc(it.rotulo) + '</text>');
    });
    partes.push('<line class="grid-line" x1="40" y1="' + base + '" x2="' + (W - 10) + '" y2="' + base + '"/>');
    partes.push('</svg>');
    return partes.join('');
  }

  /* ------------------------------------------------------------------ render */
  function render(params, mount) {
    var af = Abacaxi.data.afiliados || {};
    var shopee = plataforma('shopee') || {};
    var ml = plataforma('mercado-livre') || {};
    var amz = plataforma('amazon') || {};
    var links = linksShopee();
    var meta = metaShopee();
    var snaps = snapshotShopee();
    var fonte = af.fonte || shopee.fonte || 'dados-reais.json';
    var atualizado = af.atualizado_em || '2026-12-06';

    var comRegistrada = links.filter(function (l) { return l.comissao_pct != null; });
    var topPct = comRegistrada.slice().sort(function (a, b) { return b.comissao_pct - a.comissao_pct; }).slice(0, 5);
    var topValor = comRegistrada.slice().sort(function (a, b) { return b.comissao_por_venda_brl - a.comissao_por_venda_brl; }).slice(0, 4);
    var somaComissao1x = comRegistrada.reduce(function (acc, l) { return acc + (l.comissao_por_venda_brl || 0); }, 0);
    var vendas = af.vendas || [];
    var semComissao = links.filter(function (l) { return l.comissao_pct == null; });

    var html = '';

    /* Cabeçalho */
    html += '<div class="page-head"><h1 class="page-title">Afiliados e Receitas</h1>' +
      '<p>Links de afiliado, vendas e comissões. Shopee é a única plataforma com links ativos; Mercado Livre e Amazon não estão conectados. Nenhum número aqui é projeção.</p></div>';

    /* Pendência da Shopee · bloqueador real */
    if (shopee.pendencias && shopee.pendencias.length) {
      html += '<div class="notice notice-warning mb-4"><strong>Pendência do Vinícius:</strong> ' +
        esc(shopee.pendencias.join(' ')) +
        '. As vendas começam quando os vídeos publicarem · e as comissões só são pagas depois que os dados de pagamento/fiscais forem completados.</div>';
    }

    /* KPIs */
    html += '<div class="kpi-grid">' +
      '<div class="card"><div class="kpi-label">Receita total (Shopee)</div><div class="kpi-value num">' + U.fmtBRL(shopee.vendas_brl) + '</div>' +
      '<div class="kpi-sub">Vendas registradas até ' + U.fmtDate(atualizado) + ': <strong>' + U.fmtInt(vendas.length) + '</strong></div>' +
      '<p class="source-line">Fonte: ' + esc(shopee.fonte || fonte) + ' · ' + U.fmtDate(atualizado) + '</p></div>' +
      '<div class="card"><div class="kpi-label">Comissões recebidas</div><div class="kpi-value num">' + U.fmtBRL(shopee.comissoes_brl) + '</div>' +
      '<div class="kpi-sub">Regra: ' + esc(shopee.regra || 'priorizar as maiores comissões') + '</div>' +
      '<p class="source-line">Fonte: ' + esc(shopee.fonte || fonte) + ' · ' + U.fmtDate(atualizado) + '</p></div>' +
      '<div class="card"><div class="kpi-label">Links ativos (Shopee)</div><div class="kpi-value num">' + U.fmtInt(shopee.links_ativos) + '</div>' +
      '<div class="kpi-sub">Um link por episódio do Dobra da Página (eps 1–30)</div>' +
      '<p class="source-line">Fonte: data/episodios.json · ' + U.fmtDate(atualizado) + '</p></div>' +
      '<div class="card"><div class="kpi-label">Meta Shopee (6 meses)</div><div class="kpi-value num">' + (meta ? U.fmtBRL(meta.alvo_vendas_brl) : '—') + '</div>' +
      '<div class="kpi-sub">' + (meta ? 'Ritmo necessário: <strong>~R$ 549/dia</strong> · prazo ' + U.fmtDate(meta.prazo) : 'Meta não registrada') + '</div>' +
      '<p class="source-line">Fonte: ' + esc(meta ? meta.fonte : fonte) + ' · ' + U.fmtDate(atualizado) + '</p></div>' +
      '</div>';

    /* Maiores comissões */
    html += '<div class="section"><h2 class="section-title">Maiores comissões</h2>' +
      '<div class="grid mt-4">' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Por % de comissão</h3></div>' +
      '<div class="kv-list">' + topPct.map(function (l) {
        return '<div class="kv-row"><span class="kv-key">Ep' + l.ep + ' · ' + esc(l.livro) + '</span>' +
          '<span class="kv-value">' + U.fmtPct(l.comissao_pct) + ' · ' + U.fmtBRL(l.comissao_por_venda_brl) + '/venda</span></div>';
      }).join('') + '</div>' +
      '<p class="caption mt-3">Maior comissão do catálogo: <strong>A Sutil Arte de Ligar o F*da-se · 50% (' + U.fmtBRL(22) + '/venda)</strong>, loja ' + esc((topPct[0] && topPct[0].loja) || '') + '.</p></div>' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Por R$ por venda</h3></div>' +
      '<div class="kv-list">' + topValor.map(function (l) {
        return '<div class="kv-row"><span class="kv-key">Ep' + l.ep + ' · ' + esc(l.livro) + '</span>' +
          '<span class="kv-value">' + U.fmtBRL(l.comissao_por_venda_brl) + ' · ' + U.fmtPct(l.comissao_pct) + '</span></div>';
      }).join('') + '</div>' +
      '<p class="caption mt-3">Se 1 exemplar de cada livro com comissão registrada fosse vendido, a soma das comissões seria <strong>' + U.fmtBRL(somaComissao1x) + '</strong> (hipótese · não é receita real).</p></div>' +
      '</div></div>';

    /* Gráficos */
    html += '<div class="section"><h2 class="section-title">Vendas e receita</h2>' +
      '<div class="grid mt-4">' +
      '<div class="card chart-card"><div class="card-head"><h3 class="card-title">Vendas por plataforma</h3></div>' +
      '<div class="chart-wrap">' + graficoBarras([
        { rotulo: 'Shopee', valor: shopee.vendas_brl },
        { rotulo: 'Mercado Livre', valor: null, semDados: true },
        { rotulo: 'Amazon', valor: null, semDados: true }
      ], null) + '</div>' +
      '<p class="caption mt-3">Shopee: <strong>R$ 0 medido</strong> até ' + U.fmtDate(atualizado) + '. Mercado Livre e Amazon: sem dados · não conectados (ver cards abaixo).</p>' +
      '<p class="source-line">Fonte: ' + esc(shopee.fonte || fonte) + ' · ' + U.fmtDate(atualizado) + '</p></div>' +
      '<div class="card chart-card"><div class="card-head"><h3 class="card-title">Receita por período</h3><span class="card-action" data-periodo-slot></span></div>' +
      '<div class="chart-wrap" data-grafico-receita></div>' +
      '<div data-filtro-custom hidden><div class="field mt-3"><label for="receita-de">De</label>' +
      '<input class="input" type="date" id="receita-de" value="2026-12-06"></div>' +
      '<div class="field mt-2"><label for="receita-ate">Até</label>' +
      '<input class="input" type="date" id="receita-ate" value="2026-12-06"></div>' +
      '<button class="btn btn-secondary btn-sm mt-2" type="button" data-aplicar-periodo>Aplicar período</button></div>' +
      '<p class="caption mt-3" data-nota-receita></p>' +
      '<p class="source-line">Fonte: data/metricas.json (snapshots) · ' + U.fmtDate(atualizado) + '</p></div>' +
      '</div></div>';

    /* Cliques / conversões / canais que mais vendem */
    html += '<div class="section"><h2 class="section-title">O que ainda não dá para medir</h2>' +
      '<div class="grid mt-4">' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Cliques, conversões e taxa de conversão</h3><span class="badge badge-neutral">Não disponível</span></div>' +
      '<p>' + esc(af.nota || 'Cliques e conversões por link não são reportados pela Shopee no material consultado.') + '</p>' +
      '<p class="caption">Não inventamos cliques nem taxa de conversão: sem a fonte, o dado não existe no painel.</p></div>' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Quais canais, vídeos e campanhas geram mais vendas</h3><span class="badge badge-neutral">Sem vendas</span></div>' +
      '<div class="empty-state"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/></svg>' +
      '<h3>Sem vendas registradas ainda</h3>' +
      '<p>Nenhuma venda até ' + U.fmtDate(atualizado) + ' · sem ranking por canal, vídeo ou campanha. O ranking aparece aqui quando a primeira venda for registrada em data/afiliados.json.</p></div></div>' +
      '</div></div>';

    /* Plataformas não conectadas */
    html += '<div class="section"><h2 class="section-title">Outras plataformas</h2>' +
      '<div class="grid mt-4">' +
      [ml, amz].map(function (p) {
        return '<div class="card"><div class="card-head"><h3 class="card-title">' + esc(p.nome || '—') + '</h3><span class="badge badge-neutral-dim">Não conectado</span></div>' +
          '<p>' + esc(p.motivo || 'Sem dados · nenhum link, venda ou métrica no workspace.') + '</p>' +
          '<p><strong>O que falta para conectar:</strong> criar a conta de afiliado na plataforma e registrar os links (e as vendas) neste painel. Nenhum passo foi dado até ' + U.fmtDate(p.atualizado_em || atualizado) + ' · não há conta, link ou métrica registrada.</p>' +
          '<p class="source-line">Fonte: ' + esc(p.fonte || fonte) + ' · ' + U.fmtDate(p.atualizado_em || atualizado) + '</p></div>';
      }).join('') +
      '</div></div>';

    /* Tabela dos 30 links */
    html += '<div class="section"><h2 class="section-title">Os 30 links ativos · Shopee</h2>' +
      '<p class="caption mt-2">Links do Dobra da Página (eps 1–30). Preço e comissão são os do anúncio escolhido na Shopee · sempre o de maior comissão disponível no dia da busca.</p>' +
      '<div class="mt-4" data-estilo="display:flex;gap:8px;flex-wrap:wrap;">' +
      '<div class="field" data-estilo="flex:1;min-width:200px;"><label for="filtro-link">Buscar por livro</label>' +
      '<input class="input" type="search" id="filtro-link" placeholder="Ex.: Hábitos Atômicos" aria-label="Buscar por livro"></div>' +
      '<div class="field"><label for="ordem-link">Ordenar por</label>' +
      '<select class="select" id="ordem-link"><option value="ep">Episódio (1–30)</option>' +
      '<option value="pct">Maior comissão %</option><option value="valor">Maior R$ por venda</option>' +
      '<option value="preco">Maior preço</option></select></div></div>' +
      '<div class="table-wrap table-cards mt-4"><table><thead><tr>' +
      '<th scope="col">Ep</th><th scope="col">Livro</th><th scope="col">Loja</th>' +
      '<th scope="col" class="num">Preço</th><th scope="col" class="num">Comissão</th>' +
      '<th scope="col" class="num">Por venda</th><th scope="col">Link</th></tr></thead>' +
      '<tbody data-tabela-links></tbody></table></div>' +
      '<p class="caption mt-3" data-contagem-links></p>' +
      (semComissao.length
        ? '<p class="caption">Ep' + semComissao.map(function (l) { return l.ep; }).join(', ') + ': link ativo, mas preço/comissão não registrados em data/episodios.json · exibidos como "—".</p>'
        : '') +
      '<p class="source-line">Fonte: data/episodios.json (campo afiliado de cada episódio) · ' + U.fmtDate(atualizado) + '</p></div>';

    mount.innerHTML = html;

    /* ------------------------------------------------ tabela: filtro + ordenação */
    var tbody = mount.querySelector('[data-tabela-links]');
    var contagem = mount.querySelector('[data-contagem-links]');
    var inputBusca = mount.querySelector('#filtro-link');
    var selectOrdem = mount.querySelector('#ordem-link');

    function desenharTabela() {
      var termo = (inputBusca.value || '').toLowerCase();
      var lista = links.filter(function (l) {
        return !termo || l.livro.toLowerCase().indexOf(termo) !== -1 || (l.autor || '').toLowerCase().indexOf(termo) !== -1;
      });
      var ordem = selectOrdem.value;
      lista = lista.slice();
      if (ordem === 'pct') lista.sort(function (a, b) { return (b.comissao_pct || -1) - (a.comissao_pct || -1); });
      else if (ordem === 'valor') lista.sort(function (a, b) { return (b.comissao_por_venda_brl || -1) - (a.comissao_por_venda_brl || -1); });
      else if (ordem === 'preco') lista.sort(function (a, b) { return (b.preco_brl || -1) - (a.preco_brl || -1); });
      else lista.sort(function (a, b) { return a.ep - b.ep; });

      tbody.innerHTML = lista.map(function (l) {
        return '<tr>' +
          '<td data-label="Ep">' + l.ep + (l.travado ? ' <span class="badge badge-danger">Travado</span>' : '') + '</td>' +
          '<td data-label="Livro"><strong>' + esc(l.livro) + '</strong><br><span class="caption">' + esc(l.autor || '') + '</span></td>' +
          '<td data-label="Loja">' + esc(l.loja || '—') + '</td>' +
          '<td data-label="Preço" class="num">' + U.fmtBRL(l.preco_brl) + '</td>' +
          '<td data-label="Comissão" class="num">' + U.fmtPct(l.comissao_pct) + '</td>' +
          '<td data-label="Por venda" class="num">' + U.fmtBRL(l.comissao_por_venda_brl) + '</td>' +
          '<td data-label="Link"><a href="' + esc(l.url) + '" target="_blank" rel="noopener">Abrir link</a></td></tr>';
      }).join('');
      contagem.textContent = 'Mostrando ' + lista.length + ' de ' + links.length + ' links ativos.';
    }
    inputBusca.addEventListener('input', desenharTabela);
    selectOrdem.addEventListener('change', desenharTabela);
    desenharTabela();

    /* ------------------------------------------------ gráfico de receita por período */
    var slotGrafico = mount.querySelector('[data-grafico-receita]');
    var notaReceita = mount.querySelector('[data-nota-receita]');
    var slotFiltro = mount.querySelector('[data-periodo-slot]');
    var blocoCustom = mount.querySelector('[data-filtro-custom]');
    var periodoAtual = { tipo: '30' };

    function desenharReceita() {
      var res = U.filtrarSnapshots(snaps, periodoAtual);
      var itens = res.pontos.map(function (s) {
        return { rotulo: U.fmtDate(s.data), valor: (s.shopee && s.shopee.vendas_brl != null) ? s.shopee.vendas_brl : 0 };
      });
      if (itens.length === 0) {
        slotGrafico.innerHTML = '<div class="empty-state"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/></svg>' +
          '<h3>Sem snapshots neste período</h3><p>A série histórica começa em 06/12/2026.</p></div>';
      } else {
        slotGrafico.innerHTML = graficoBarras(itens, meta ? meta.alvo_vendas_brl : null,
          meta ? 'Meta ' + U.fmtBRL(meta.alvo_vendas_brl) + ' (' + U.fmtDate(meta.prazo) + ')' : 'Meta');
      }
      notaReceita.textContent = (res.nota || '') +
        ' As vendas começam quando os vídeos publicarem e os dados de pagamento da Shopee forem completados (pendência do Vinícius).';
    }

    var filtro = U.criarFiltroPeriodo(function (p) {
      periodoAtual = p;
      blocoCustom.hidden = (p.tipo !== 'custom');
      if (p.tipo !== 'custom') desenharReceita();
    }, '30');
    if (filtro) slotFiltro.appendChild(filtro);
    mount.querySelector('[data-aplicar-periodo]').addEventListener('click', function () {
      periodoAtual = {
        tipo: 'custom',
        inicio: mount.querySelector('#receita-de').value || null,
        fim: mount.querySelector('#receita-ate').value || null
      };
      desenharReceita();
    });
    desenharReceita();
  }

  Abacaxi.registerPage({
    id: 'afiliados',
    rota: '/afiliados',
    titulo: 'Afiliados e Receitas',
    data: ['afiliados', 'episodios', 'metricas', 'metas'],
    render: render
  });
})();

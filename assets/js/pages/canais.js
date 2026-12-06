/* ==========================================================================
   canais.js — Lista de canais + página individual por canal (Abacaxi)
   Rotas: #/canais e #/canais/:slug. JSONs: canais, episodios, metricas,
   metas. Nenhum número sem fonte; canal sem métricas mostra estado vazio,
   nunca zero inventado.
   CORREÇÃO DE NOME (Vinícius, 06/12/2026 12:50): o 4º canal é
   "Durma com a Bíblia (Kids)" — COM "(Kids)". O nome já está em
   data/canais.json; NOME_CORRECAO fica como segurança na exibição.
   O slug da rota segue "infantil-cristao".
   TRAILER (corrigido no deploy 06/12/2026): o trailer atual é o v7
   (https://youtu.be/rxuQVIkBHmw); o v6 foi EXCLUÍDO em 05/12 e suas
   5 views não foram transferidas — views do v7: não disponível.
   O link do trailer é lido de canais.json (c.trailer.url), nunca
   digitado aqui.
   ========================================================================== */
(function () {
  'use strict';

  var ROOT = typeof window !== 'undefined' ? window : globalThis;
  if (!ROOT.Abacaxi || typeof ROOT.Abacaxi.registerPage !== 'function') return;

  var U = ROOT.Abacaxi.utils;
  var esc = U.escapeHtml;

  var NOME_CORRECAO = { 'infantil-cristao': 'Durma com a Bíblia (Kids)' };

  function nomeCanal(c) {
    return NOME_CORRECAO[c.slug] || c.nome;
  }

  function iniciais(nome) {
    var palavras = String(nome || '').replace(/\(.*?\)/g, '').split(/\s+/).filter(function (p) {
      return p && p.length > 1 && /^[A-Za-zÀ-ÿ]/.test(p);
    });
    var a = palavras[0] ? palavras[0].charAt(0) : '?';
    var b = palavras[1] ? palavras[1].charAt(0) : '';
    /* "GOAT Momentos GTA 6" -> "GO"; "Durma com a Bíblia" -> "DB". */
    if (palavras[0] === 'GOAT') return 'GO';
    return (a + b).toUpperCase();
  }

  function avatarHtml(nome, tamanho, c) {
    var t = tamanho || 56;
    if (c && c.logo_url) return '<img class="canal-logo" src="' + esc(c.logo_url) + '" alt="Logo de ' + esc(nome) + '" style="width:' + t + 'px;height:' + t + 'px">';
    return '<span aria-hidden="true" style="display:inline-flex;align-items:center;justify-content:center;' +
      'width:' + t + 'px;height:' + t + 'px;border-radius:999px;flex-shrink:0;' +
      'background:var(--surface-2);border:1px solid var(--border);color:var(--text);' +
      'font-weight:800;font-size:' + Math.round(t * 0.36) + 'px;">' + esc(iniciais(nome)) + '</span>';
  }

  var STATUS_BADGE = {
    no_ar: ['badge-success', 'No ar'],
    em_criacao: ['badge-warning', 'Em criação'],
    plano_pronto: ['badge-info', 'Plano pronto'],
    ep1_pronto: ['badge-success', 'Ep1 pronto']
  };

  function statusBadge(c) {
    var b = STATUS_BADGE[c.status] || ['badge-neutral', c.status_label || c.status];
    return '<span class="badge ' + b[0] + '">' + esc(b[1]) + '</span>';
  }

  function monetizacaoBadge(c) {
    if (c.slug === 'dobra') {
      return '<span class="badge badge-warning">Não monetizado</span>';
    }
    return '<span class="badge badge-neutral-dim">Sem monetização — canal não criado</span>';
  }

  function situacaoBadge(c) {
    if (c.slug === 'dobra') return '<span class="badge badge-warning">Ativo — aguardando verificação</span>';
    if (c.slug === 'explicando-financas') return '<span class="badge badge-warning">Em criação — ep1 ' + (c.ep1 && /pronto/.test(c.ep1.video_v2 || '') ? 'v2 pronto' : 'v1 pronto') + '</span>';
    if (c.slug === 'goat-gta6') return '<span class="badge badge-info">Plano pronto — não iniciado</span>';
    return '<span class="badge badge-warning">Em criação — ep1 sendo refeito</span>';
  }

  function ultimoSnapshot() {
    var snaps = (ROOT.Abacaxi.data.metricas && ROOT.Abacaxi.data.metricas.snapshots) || [];
    return snaps.length ? snaps[snaps.length - 1] : null;
  }

  function canalPorSlug(slug) {
    var canais = (ROOT.Abacaxi.data.canais && ROOT.Abacaxi.data.canais.canais) || [];
    for (var i = 0; i < canais.length; i++) if (canais[i].slug === slug) return canais[i];
    return null;
  }

  function episodiosDoCanal(slug) {
    var eps = (ROOT.Abacaxi.data.episodios && ROOT.Abacaxi.data.episodios.episodios) || [];
    return eps.filter(function (e) { return e.canal_id === slug; });
  }

  function emptyState(titulo, texto) {
    return '<div class="empty-state">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/></svg>' +
      '<h3>' + esc(titulo) + '</h3><p>' + esc(texto) + '</p></div>';
  }

  function pctFino(pct) {
    if (ROOT.AbacaxiCharts) return ROOT.AbacaxiCharts.fmtPctFino(pct);
    if (pct === 0) return '0%';
    var casas = pct < 0.01 ? 3 : 2;
    return Number(pct).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%';
  }

  /* ------------------------------------------------------------------ lista */
  function desempenhoRecente(c) {
    if (c.slug === 'dobra') {
      var m = c.metricas;
      var trailerTxt = m.views_por_video.trailer == null
        ? 'trailer (v7): views não disponíveis'
        : 'trailer: ' + U.fmtInt(m.views_por_video.trailer) + ' views';
      return 'Ep1: ' + U.fmtInt(m.views_por_video.ep1) + ' views · ' + trailerTxt +
        ' · total ' + U.fmtInt(m.views_total) + ' views (06/12/2026). ' +
        U.fmtInt(m.views_sem_origem_identificada) + ' views sem origem identificada.';
    }
    if (c.slug === 'explicando-financas') {
      return 'Nenhum vídeo publicado ainda. Ep1 “' + ((c.ep1 && c.ep1.titulo) || '') + '” (' + ((c.ep1 && c.ep1.duracao) || '—') + '): v2 ' + ((c.ep1 && c.ep1.video_v2) || 'não disponível') + '.';
    }
    if (c.slug === 'goat-gta6') {
      return 'Nenhum vídeo publicado ainda. Plano pronto; 1º lote (9 Shorts) não iniciado.';
    }
    return 'Nenhum vídeo publicado ainda. Ep1 (A Arca de Noé) sendo refeito no formato final dark de no mínimo 10 minutos; a versão 4min21s com imagens paradas foi descartada.';
  }

  function publicacoesResumo(c) {
    if (c.slug === 'dobra') {
      var m = c.metricas;
      return '5 vídeos no YouTube (ep1 + trailer + 3 Shorts do ep1) · ' + U.fmtInt(m.instagram_posts) + ' posts no IG (3 Reels + 1 card)';
    }
    if (c.slug === 'explicando-financas') return '0 publicados · ep1 em etapa 7 (Montagem do vídeo)';
    if (c.slug === 'goat-gta6') return '0 publicados · 1º lote (9 Shorts) não iniciado';
    return '0 publicados · ep1 sendo refeito (formato final, mín. 10 min)';
  }

  function bannerHtml(c, nome) {
    if (c.banner_url) return '<div class="canal-banner"><img src="' + esc(c.banner_url) + '" alt="Banner de ' + esc(nome) + '" loading="lazy"></div>';
    var cor = (c.identidade && c.identidade.cores && c.identidade.cores[0]) || '#161B22';
    return '<div class="canal-banner vazio" style="--cb:' + esc(cor) + '"><span>' + esc(nome) + '</span><small>banner não enviado</small></div>';
  }

  function renderCanais(params, mount) {
    var canais = (ROOT.Abacaxi.data.canais && ROOT.Abacaxi.data.canais.canais) || [];
    var noAr = canais.filter(function (c) { return c.status === 'no_ar'; }).length;
    var html = '<div class="page-bar"><div><h1 class="page-title">Canais</h1><p class="caption">' + canais.length + ' canais · ' + noAr + ' no ar · ' + (canais.length - noAr) + ' em preparação · 0 monetizados</p></div></div>';
    html += '<div class="canal-grid">';
    canais.forEach(function (c) {
      var nome = nomeCanal(c), m = c.metricas;
      html += '<article class="canal-card">' + bannerHtml(c, nome) +
        '<div class="canal-body"><div class="canal-id">' + avatarHtml(nome, 64, c) +
        '<div class="canal-nome"><h3>' + esc(nome) + '</h3><p>' + (c.handle ? esc(c.handle) : 'canal ainda não criado') + (c.instagram ? ' · IG ' + esc(c.instagram) : '') + '</p></div>' + statusBadge(c) + '</div>' +
        '<p class="canal-desc">' + esc(c.descricao_curta || '') + '</p>' +
        '<div class="canal-kpis"><div><b class="num">' + (m ? U.fmtInt(m.inscritos) : '—') + '</b><span>inscritos</span></div><div><b class="num">' + (m ? U.fmtInt(m.views_total) : '—') + '</b><span>views</span></div><div><b class="num">' + (m ? U.fmtHoras(m.horas_exibicao) : '—') + '</b><span>exibição</span></div></div>' +
        '<div class="canal-acoes"><a class="btn btn-secondary btn-sm" href="#/canais/' + esc(c.slug) + '">Ver canal</a>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-imagens="' + esc(c.id) + '">Logo e banner</button></div>' +
        '</div></article>';
    });
    html += '</div><p class="caption mt-4">Métricas do snapshot de ' + U.fmtDate((ultimoSnapshot() || {}).data) + '. Canais não criados não têm métricas.</p><dialog class="dlg" id="canal-dlg"></dialog>';
    mount.innerHTML = html;
    ligarImagens(mount, function () { renderCanais(params, mount); });
  }

  /* ------------------------------------------------------------------ upload de logo/banner */
  function prepararArquivo(file, tipo) {
    /* Lê, mede e — se passar de ~3 MB — reduz para caber no limite de envio (JPEG 0,9, mantendo a proporção). */
    return new Promise(function (ok, erro) {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return erro(new Error('Use PNG, JPG, WEBP ou GIF.'));
      var leitor = new FileReader();
      leitor.onload = function () {
        var img = new Image();
        img.onload = function () {
          var w = img.naturalWidth, h = img.naturalHeight, aviso = '';
          if (tipo === 'logo_url' && Math.abs(w - h) > 2) aviso = 'A logo não é quadrada (' + w + '×' + h + ').';
          if (tipo === 'banner_url' && (w !== 2560 || h !== 1440)) aviso = 'O banner recomendado é 2560×1440 (este é ' + w + '×' + h + ').';
          if (file.size <= 3 * 1024 * 1024) return ok({ dataUrl: leitor.result, w: w, h: h, aviso: aviso, bytes: file.size });
          var max = tipo === 'banner_url' ? 2560 : 1024, esc2 = Math.min(1, max / Math.max(w, h));
          var cv = document.createElement('canvas'); cv.width = Math.round(w * esc2); cv.height = Math.round(h * esc2);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          var q = 0.9, d = cv.toDataURL('image/jpeg', q);
          while (d.length * 0.75 > 3 * 1024 * 1024 && q > 0.5) { q -= 0.1; d = cv.toDataURL('image/jpeg', q); }
          ok({ dataUrl: d, w: cv.width, h: cv.height, aviso: (aviso ? aviso + ' ' : '') + 'Reduzida para envio.', bytes: Math.round(d.length * 0.75) });
        };
        img.onerror = function () { erro(new Error('Não consegui ler a imagem.')); };
        img.src = leitor.result;
      };
      leitor.readAsDataURL(file);
    });
  }

  function ligarImagens(mount, aoSalvar) {
    mount._aoSalvarImg = aoSalvar;          /* o mount é reaproveitado entre renders: liga o clique uma vez só */
    if (mount._imgLigado) return; mount._imgLigado = true;
    mount.addEventListener('click', function (e) {
      var b = e.target.closest('[data-imagens]'); if (!b) return;
      var c = null, l = (ROOT.Abacaxi.data.canais && ROOT.Abacaxi.data.canais.canais) || [];
      for (var i = 0; i < l.length; i++) if (l[i].id === b.getAttribute('data-imagens')) c = l[i];
      if (c) abrirImagens(mount, c, function () { mount._aoSalvarImg(); });
    });
  }

  function abrirImagens(mount, c, aoSalvar) {
    var dlg = mount.querySelector('#canal-dlg'), online = ROOT.Abacaxi.temBackend && ROOT.Abacaxi.temBackend();
    var zona = function (campo, titulo, dica, atual) {
      return '<div class="drop" data-campo="' + campo + '"><div class="drop-prev ' + (campo === 'logo_url' ? 'q' : 'w') + '">' + (atual ? '<img src="' + esc(atual) + '" alt="">' : '<span>sem imagem</span>') + '</div>' +
        '<div class="drop-txt"><b>' + titulo + '</b><small>' + dica + '</small><label class="btn btn-secondary btn-sm"' + (online ? '' : ' aria-disabled="true"') + '>Escolher arquivo<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden' + (online ? '' : ' disabled') + '></label><span class="drop-msg"></span></div></div>';
    };
    dlg.innerHTML = '<div class="dlg-head"><div><span class="kc-canal">Logo e banner</span><h3>' + esc(nomeCanal(c)) + '</h3></div><button class="btn btn-ghost btn-icon" data-fechar type="button" aria-label="Fechar">✕</button></div>' +
      (online ? '<p class="caption">Arraste a imagem para o quadro ou escolha o arquivo. Confira a pré-visualização e salve.</p>' : '<p class="notice">Envio disponível no painel publicado (com o banco conectado).</p>') +
      zona('logo_url', 'Logo (foto de perfil)', 'Quadrada · PNG/JPG/WEBP', c.logo_url) + zona('banner_url', 'Banner', '2560×1440 · PNG/JPG/WEBP', c.banner_url) +
      '<div class="kc-actions" style="justify-content:flex-end;margin-top:14px"><button class="btn btn-ghost" data-fechar type="button">Fechar</button><button class="btn btn-primary" id="img-salvar" type="button" disabled>Salvar imagens</button></div>';
    dlg.showModal();
    var pend = {};
    dlg.querySelectorAll('[data-fechar]').forEach(function (x) { x.onclick = function () { dlg.close(); }; });
    dlg.querySelectorAll('.drop').forEach(function (z) {
      var campo = z.getAttribute('data-campo'), msg = z.querySelector('.drop-msg');
      var usar = function (file) {
        if (!online || !file) return;
        msg.textContent = 'Lendo…';
        prepararArquivo(file, campo).then(function (r) {
          pend[campo] = r; z.querySelector('.drop-prev').innerHTML = '<img src="' + r.dataUrl + '" alt="">';
          msg.textContent = r.w + '×' + r.h + ' · ' + Math.round(r.bytes / 1024) + ' KB' + (r.aviso ? ' — ' + r.aviso : '');
          dlg.querySelector('#img-salvar').disabled = false;
        }).catch(function (er) { msg.textContent = er.message; });
      };
      z.querySelector('input').addEventListener('change', function (ev) { usar(ev.target.files[0]); });
      z.addEventListener('dragover', function (ev) { if (online) { ev.preventDefault(); z.classList.add('over'); } });
      z.addEventListener('dragleave', function () { z.classList.remove('over'); });
      z.addEventListener('drop', function (ev) { ev.preventDefault(); z.classList.remove('over'); usar(ev.dataTransfer.files[0]); });
    });
    dlg.querySelector('#img-salvar').onclick = function () {
      var bt = this; bt.disabled = true; bt.textContent = 'Enviando…';
      var campos = Object.keys(pend), ultimo = null;
      campos.reduce(function (p, campo) {
        return p.then(function () { return ROOT.Abacaxi.api('/api/upload', { canal_id: c.id, campo: campo, image_base64: pend[campo].dataUrl }).then(function (r) { ultimo = r.registro; }); });
      }, Promise.resolve()).then(function () {
        if (ultimo) Object.assign(c, ultimo);
        dlg.close(); aoSalvar();
      }).catch(function (er) { bt.disabled = false; bt.textContent = 'Salvar imagens'; dlg.querySelector('.drop-msg').textContent = 'Erro: ' + er.message; });
    };
  }

  /* ------------------------------------------------------------------ detalhe */
  function kvRow(chave, valorHtml) {
    return '<div class="kv-row"><span class="kv-key">' + esc(chave) + '</span><span class="kv-value">' + valorHtml + '</span></div>';
  }

  function atividadesDoCanal(c) {
    var eps = episodiosDoCanal(c.slug);
    var acts = [];
    if (c.slug === 'dobra') {
      var ep1 = eps.filter(function (e) { return e.numero === 1; })[0];
      var ep26 = eps.filter(function (e) { return e.numero === 26; })[0];
      acts.push({ data: '2026-12-05', texto: 'Ep1 — Hábitos Atômicos (James Clear) publicado no YouTube (31:32).', fonte: 'quadro-producao-dobra-da-pagina.md' });
      acts.push({ data: '2026-12-05', texto: 'Trailer do canal publicado no YouTube (um dos 5 envios do dia: ep1 + trailer + 3 Shorts do ep1).', fonte: 'dados-reais.json (limite diário de envios)' });
      if (c.instagram_reels_ep1) {
        acts.push({ data: '2026-12-05', texto: '3 Reels motion do ep1 postados no Instagram (' + c.instagram_reels_ep1.postados_em.join(', ') + ').', fonte: 'quadro-producao-dobra-da-pagina.md' });
      }
      acts.push({ data: '2026-12-06', texto: 'Limite diário de envios do YouTube atingido às 09:00 — ep2 e Short 3 bloqueados (5 envios em 05/12 + 2 Shorts em 06/12).', fonte: 'dados-reais.json' });
      acts.push({ data: '2026-12-06', texto: 'Verificação de identidade do YouTube enviada pelo Vinícius (~09:49, vídeo do rosto); Google revisa em até 24h.', fonte: 'MEMORY.md' });
      if (ep26) {
        acts.push({ data: '2026-12-06', texto: 'Ep26 (A Startup Enxuta) travado — áudio: TTS sobrecarregado, 4 tentativas falhadas (chunks 53/35/7/37).', fonte: 'quadro-producao-dobra-da-pagina.md' });
      }
      acts.push({ data: '2026-12-06', texto: 'Snapshot de métricas: 7 inscritos, 52 views, 2,7 h, 1 seguidor no Instagram.', fonte: 'checagem diária 06/12/2026' });
      if (ep1) acts[0].texto += ' Views: ' + U.fmtInt(ep1.metricas && ep1.metricas.views != null ? ep1.metricas.views : 26) + ' (06/12).';
    }
    if (c.slug === 'explicando-financas') {
      acts.push({ data: '2026-12-06', texto: 'Ep1 “Como o dinheiro funciona” v1 (estático, 8min25s) verificado em disco; v2 em renderização — re-verificar.', fonte: 'workspace/explicando-financas/ (verificação em disco 06/12 ~12:33)' });
      acts.push({ data: '2026-12-06', texto: 'Canal ainda não criado — bloqueado pela verificação de identidade do YouTube.', fonte: 'data/canais.json' });
    }
    if (c.slug === 'goat-gta6') {
      acts.push({ data: '2026-12-06', texto: 'Nome “GOAT Momentos GTA 6” escolhido pelo Vinícius (11:31).', fonte: 'MEMORY.md' });
      acts.push({ data: '2026-12-06', texto: '1º lote (9 Shorts) não iniciado; criação do canal bloqueada pela verificação de identidade.', fonte: 'data/canais.json' });
    }
    if (c.slug === 'infantil-cristao') {
      acts.push({ data: '2026-12-06', texto: 'Nome “Durma com a Bíblia” escolhido pelo Vinícius (12:43) e formato final definido: canal dark, vídeos de no mínimo 10 minutos.', fonte: 'MEMORY.md' });
      acts.push({ data: '2026-12-06', texto: 'Correção do Vinícius (12:50): o nome final é “Durma com a Bíblia (Kids)” — com “(Kids)”.', fonte: 'briefing Fase 4 parte 2 (Vinícius, 06/12 12:50)' });
      acts.push({ data: '2026-12-06', texto: 'Ep1 (A Arca de Noé) sendo refeito no formato final — a versão 4min21s com imagens paradas foi descartada.', fonte: 'data/episodios.json + MEMORY.md' });
      acts.push({ data: '—', texto: 'Próximo episódio: Davi e Golias.', fonte: 'data/canais.json' });
    }
    return acts;
  }

  function secaoAtividades(c) {
    var acts = atividadesDoCanal(c);
    if (!acts.length) return emptyState('Sem atividades registradas', 'Nenhuma atividade deste canal deixou registro no material consultado.');
    var html = '<div class="table-wrap table-cards"><table><thead><tr>' +
      '<th scope="col">Data</th><th scope="col">Atividade</th><th scope="col">Fonte</th></tr></thead><tbody>';
    acts.forEach(function (a) {
      html += '<tr><td data-label="Data">' + (a.data === '—' ? '—' : U.fmtDate(a.data)) + '</td>' +
        '<td data-label="Atividade">' + esc(a.texto) + '</td>' +
        '<td data-label="Fonte">' + esc(a.fonte) + '</td></tr>';
    });
    return html + '</tbody></table></div>';
  }

  function secaoMonetizacao(c) {
    if (c.slug !== 'dobra') {
      return emptyState('Sem requisitos de monetização',
        'O canal ainda não foi criado — não há inscritos, views ou horas a medir. ' +
        'A monetização só entra na pauta depois da criação do canal e da primeira publicação.');
    }
    var meta = null;
    var metas = (ROOT.Abacaxi.data.metas && ROOT.Abacaxi.data.metas.metas) || [];
    for (var i = 0; i < metas.length; i++) if (metas[i].id === 'monetizacao-dobra') meta = metas[i];
    var ins = meta ? meta.atual.inscritos : 7;
    var hrs = meta ? meta.atual.horas : 2.7;
    var pctIns = ins / 1000 * 100;
    var pctHrs = hrs / 4000 * 100;
    return '<div class="kv-list">' +
      kvRow('Inscritos', U.fmtInt(ins) + ' de 1.000 · faltam ' + U.fmtInt(1000 - ins) + ' (' + pctFino(pctIns) + ')') +
      kvRow('Horas de exibição', U.fmtHoras(hrs) + ' de 4.000 h · faltam ' + U.fmtHoras(4000 - hrs) + ' (' + pctFino(pctHrs) + ')') +
      '</div>' +
      '<div class="progress mt-3"><div class="progress-bar" style="width:' + Math.max(pctIns, 0.5).toFixed(2) + '%"></div></div>' +
      '<p class="caption">Inscritos: ' + pctFino(pctIns) + ' da meta</p>' +
      '<div class="progress mt-2"><div class="progress-bar" style="width:' + Math.max(pctHrs, 0.5).toFixed(2) + '%"></div></div>' +
      '<p class="caption">Horas: ' + pctFino(pctHrs) + ' da meta</p>' +
      '<h3 class="mt-4">Requisitos</h3><ul>' +
      '<li><strong>Pendente</strong> — 1.000 inscritos (' + U.fmtInt(ins) + '/1.000)</li>' +
      '<li><strong>Pendente</strong> — 4.000 horas de exibição (' + U.fmtHoras(hrs) + '/4.000 h)</li>' +
      '<li><strong>Pendente</strong> — verificação de identidade do YouTube (enviada 06/12 ~09:49; revisão em até 24h)</li>' +
      '</ul>' +
      '<h3 class="mt-4">Próximas ações</h3><ul>' +
      '<li>Publicar o ep2 (A Psicologia Financeira) assim que a verificação de identidade for aprovada.</li>' +
      '<li>Re-render a 30 fps os episódios gravados a 5 fps (eps 2, 3, 4, 8, 9, 10, 17, 18, 19), ep2 primeiro.</li>' +
      '<li>Destravar o ep26 (A Startup Enxuta) — áudio travado no TTS.</li>' +
      '</ul>' +
      '<p class="source-line">Fonte: ' + esc(meta ? meta.fonte : 'GOAL.md goal_76295ad1b49f') + ' · 06/12/2026.</p>';
  }

  function secaoMetas(c) {
    if (c.slug !== 'dobra') {
      return emptyState('Nenhuma meta registrada para este canal',
        'As 7 metas do painel são do Dobra da Página e da operação (Shopee, Instagram, Caxy). ' +
        'Este canal ainda não tem meta própria registrada.');
    }
    var metas = (ROOT.Abacaxi.data.metas && ROOT.Abacaxi.data.metas.metas) || [];
    var html = '<div class="table-wrap table-cards"><table><thead><tr>' +
      '<th scope="col">Meta</th><th scope="col">Atual</th><th scope="col">Alvo</th>' +
      '<th scope="col">Progresso</th><th scope="col">Prazo</th></tr></thead><tbody>';
    metas.forEach(function (m) {
      var atual = '—';
      var pct = 0;
      if (m.id === 'monetizacao-dobra') { atual = U.fmtInt(m.atual.inscritos) + ' inscritos · ' + U.fmtHoras(m.atual.horas); pct = m.atual.inscritos / 1000 * 100; }
      else if (m.id === 'dobra-1m-views-100-reels') { atual = U.fmtInt(m.atual.views) + ' views · ' + U.fmtInt(m.atual.reels) + ' Reels'; pct = m.atual.views / m.alvo_views * 100; }
      else if (m.alvo_inscritos != null) { atual = U.fmtInt(m.atual.inscritos) + ' inscritos'; pct = m.atual.inscritos / m.alvo_inscritos * 100; }
      else if (m.alvo_seguidores != null) { atual = U.fmtInt(m.atual.seguidores) + ' seguidores'; pct = m.atual.seguidores / m.alvo_seguidores * 100; }
      else if (m.alvo_vendas_brl != null) { atual = U.fmtBRL(m.atual.vendas_brl); pct = m.atual.vendas_brl / m.alvo_vendas_brl * 100; }
      html += '<tr><td class="id-cell" data-label="Meta">' + esc(m.titulo) + '</td>' +
        '<td data-label="Atual">' + atual + '</td>' +
        '<td data-label="Alvo">' + esc(m.alvo) + '</td>' +
        '<td data-label="Progresso"><span class="num">' + pctFino(pct) + '</span></td>' +
        '<td data-label="Prazo">' + (m.prazo ? U.fmtDate(m.prazo) : '—') + '</td></tr>';
    });
    return html + '</tbody></table></div>' +
      '<p class="source-line">Fonte: data/metas.json · 06/12/2026.</p>';
  }

  function secaoVideosPublicados(c) {
    if (c.slug !== 'dobra') {
      return emptyState('Nenhum vídeo publicado neste canal ainda',
        'Este canal ainda não foi criado. Os vídeos publicados aparecem aqui quando existirem.');
    }
    var m = c.metricas;
    var trailerUrl = (c.trailer && c.trailer.url) || 'https://youtu.be/rxuQVIkBHmw';
    var trailerDur = (c.trailer && c.trailer.duracao) || '—';
    var trailerViews = m.views_por_video.trailer == null ? 'não disponível' : U.fmtInt(m.views_por_video.trailer);
    var html = '<div class="table-wrap table-cards"><table><thead><tr>' +
      '<th scope="col">Vídeo</th><th scope="col">Plataforma</th><th scope="col">Data</th>' +
      '<th scope="col">Duração</th><th scope="col" class="num">Views</th><th scope="col">Link</th></tr></thead><tbody>' +
      '<tr><td class="id-cell" data-label="Vídeo">Ep1 — Hábitos Atômicos (James Clear)</td>' +
      '<td data-label="Plataforma">YouTube</td><td data-label="Data">05/12/2026</td>' +
      '<td data-label="Duração">31:32</td><td class="num" data-label="Views">' + U.fmtInt(m.views_por_video.ep1) + '</td>' +
      '<td data-label="Link"><a href="https://youtu.be/ZdILXgbtHx4" target="_blank" rel="noopener">youtu.be/ZdILXgbtHx4</a></td></tr>' +
      '<tr><td class="id-cell" data-label="Vídeo">Trailer do canal (v7)</td>' +
      '<td data-label="Plataforma">YouTube</td><td data-label="Data">05/12/2026</td>' +
      '<td data-label="Duração">' + esc(trailerDur) + '</td><td class="num" data-label="Views">' + trailerViews + '</td>' +
      '<td data-label="Link"><a href="' + esc(trailerUrl) + '" target="_blank" rel="noopener">' + esc(trailerUrl.replace(/^https?:\/\//, '')) + '</a></td></tr>' +
      '<tr><td class="id-cell" data-label="Vídeo">3 Shorts motion do ep1</td>' +
      '<td data-label="Plataforma">YouTube</td><td data-label="Data">05/12/2026</td>' +
      '<td data-label="Duração">40–60s cada (regra do formato)</td><td class="num" data-label="Views">não medidas por vídeo</td>' +
      '<td data-label="Link">—</td></tr>' +
      '<tr><td class="id-cell" data-label="Vídeo">3 Reels motion do ep1</td>' +
      '<td data-label="Plataforma">Instagram</td><td data-label="Data">05/12/2026 21:33 / 22:19 / 23:10</td>' +
      '<td data-label="Duração">—</td><td class="num" data-label="Views">não medidas</td>' +
      '<td data-label="Link">@dobradapaginaoficial</td></tr>' +
      '<tr><td class="id-cell" data-label="Vídeo">1 card (Instagram)</td>' +
      '<td data-label="Plataforma">Instagram</td><td data-label="Data">não registrada</td>' +
      '<td data-label="Duração">—</td><td class="num" data-label="Views">não medidas</td>' +
      '<td data-label="Link">@dobradapaginaoficial</td></tr>' +
      '</tbody></table></div>' +
      '<p class="chart-note caption">Total no YouTube: ' + U.fmtInt(m.views_total) + ' views — ' +
      U.fmtInt(m.views_sem_origem_identificada) + ' sem origem identificada no workspace. ' +
      'Não é possível atribuir essas views aos Shorts sem dado por vídeo.</p>' +
      '<p class="source-line">Fonte: YouTube Studio + instagram-cli · 06/12/2026.</p>';
    return html;
  }

  function secaoVideosProducao(c) {
    var eps = episodiosDoCanal(c.slug);
    if (c.slug === 'dobra') {
      var prontos = eps.filter(function (e) { return e.etapa === 9; }).length;
      var fase1 = eps.filter(function (e) { return e.etapa === 5; }).length;
      var travado = eps.filter(function (e) { return e.travado; })[0];
      return '<div class="kv-list">' +
        kvRow('Prontos p/ upload', '<span class="num">' + U.fmtInt(prontos) + '</span> episódios (eps 2–25)') +
        kvRow('Travado', travado ? '<span class="num">1</span> — ep26 (A Startup Enxuta): ' + esc(travado.travado_motivo || '') : 'nenhum') +
        kvRow('Em fase 1', '<span class="num">' + U.fmtInt(fase1) + '</span> episódios (eps 27–30: roteiro/capa/thumb/descrição prontos; faltam áudio + vídeo)') +
        kvRow('Publicado', '<span class="num">1</span> — ep1 (Hábitos Atômicos)') +
        '</div>' +
        '<p class="mt-3">Observação: eps 2, 3, 4, 8, 9, 10, 17, 18, 19 foram renderizados a 5 fps e aguardam re-render a 30 fps (ep2 primeiro).</p>' +
        '<a class="btn btn-secondary mt-3" href="#/producao">Ver Produção</a>' +
        '<p class="source-line">Fonte: data/episodios.json · 06/12/2026.</p>';
    }
    if (c.slug === 'explicando-financas') {
      var ep1 = eps[0];
      return '<div class="kv-list">' +
        kvRow('Ep1 — Como o dinheiro funciona', 'etapa 7 (Montagem do vídeo)') +
        kvRow('Duração', '8min25s (áudio 505s)') +
        kvRow('Vídeo v1', 'pronto (estático, 505,16s)') +
        kvRow('Vídeo v2', 'em renderização durante a auditoria 06/12 ~12:33 — re-verificar') +
        kvRow('Descrição do YouTube', 'pronta (descricao-youtube.txt)') +
        kvRow('Canal', 'ainda não criado (bloqueado pela verificação de identidade)') +
        '</div>' +
        '<p class="source-line">Fonte: ' + esc(ep1 ? ep1.fonte : c.fonte) + ' · 06/12/2026.</p>';
    }
    if (c.slug === 'goat-gta6') {
      return '<div class="kv-list">' +
        kvRow('1º lote', '9 Shorts prontos antes de lançar (não iniciado)') +
        kvRow('Formato', esc(c.formato || 'Shorts 30–60s, 3/dia + compilação semanal 8–12 min')) +
        '</div>' +
        '<p class="mt-3">' + esc(c.conceito || '') + '</p>' +
        '<p class="source-line">Fonte: ' + esc(c.fonte || '') + ' · 06/12/2026.</p>';
    }
    /* infantil-cristao */
    var ep = eps[0];
    return '<div class="kv-list">' +
      kvRow('Ep1 — A Arca de Noé (Gênesis 6–9)', 'SENDO REFEITO no formato final (dark, mín. 10 min)') +
      kvRow('Versão atual', '4min21s, 6 cenas 3D + thumb 1280x720 — descartada (imagens paradas)') +
      kvRow('Próximo episódio', 'Davi e Golias') +
      kvRow('Canal', 'a criar — bloqueado pela verificação de identidade') +
      '</div>' +
      '<p class="mt-3"><strong>Formato final (Vinícius, 06/12 12:43):</strong> ' + esc(c.formato_final || '') + '</p>' +
      '<p class="source-line">Fonte: ' + esc(ep ? ep.fonte : c.fonte) + ' · 06/12/2026.</p>';
  }

  function secaoReceita(c) {
    if (c.slug !== 'dobra') {
      return emptyState('Sem receita',
        'Canal ainda não criado — nenhuma venda ou comissão registrada. Receita total do projeto até 06/12/2026: R$ 0.');
    }
    var snap = ultimoSnapshot();
    var sh = snap ? snap.shopee : { vendas_brl: 0, links_ativos: 30 };
    var metaShopee = null;
    var metas = (ROOT.Abacaxi.data.metas && ROOT.Abacaxi.data.metas.metas) || [];
    for (var i = 0; i < metas.length; i++) if (metas[i].id === 'shopee-100k') metaShopee = metas[i];
    return '<div class="kv-list">' +
      kvRow('Vendas (Shopee)', U.fmtBRL(sh.vendas_brl) + ' · 0 vendas registradas') +
      kvRow('Comissões recebidas', U.fmtBRL(0)) +
      kvRow('Links ativos', U.fmtInt(sh.links_ativos) + ' links Shopee (1 por episódio do Dobra)') +
      kvRow('Meta Shopee', 'R$ 100.000 em vendas até ' + (metaShopee ? U.fmtDate(metaShopee.prazo) : '—')) +
      '</div>' +
      '<p class="mt-3"><strong>Pendência:</strong> ' + esc(metaShopee && metaShopee.pendencia ? metaShopee.pendencia : 'Completar dados de pagamento/fiscais da Shopee — a conta bancária é de outra pessoa.') + '</p>' +
      '<p class="source-line">Fonte: painel Shopee + data/metas.json · 06/12/2026.</p>';
  }

  function secaoIdentidade(c) {
    var id = c.identidade || {};
    var cores = id.cores;
    var html = '';
    if (cores && cores.length) {
      html += '<div style="display:flex;flex-wrap:wrap;gap:8px;">' + cores.map(function (cor) {
        return '<span data-tooltip="' + esc(cor) + '" style="display:inline-flex;align-items:center;gap:6px;">' +
          '<span style="display:inline-block;width:18px;height:18px;border-radius:4px;border:1px solid var(--border);background:' + esc(cor) + ';"></span>' +
          '<span class="num">' + esc(cor) + '</span></span>';
      }).join('') + '</div>';
    } else if (!id.nota) {
      html += '<p>Identidade visual ainda não registrada.</p>';
    }
    html += '<div class="kv-list mt-3">' +
      kvRow('Fonte do canal', id.fonte ? esc(id.fonte) + ' (fonte do canal, não do Abacaxi)' : '—') +
      '</div>' +
      (id.nota ? '<p class="caption mt-2">' + esc(id.nota) + '</p>' : '');
    return html;
  }

  function secaoMetricas(c) {
    if (!c.metricas) {
      return emptyState('Sem métricas',
        'O canal ainda não foi criado — nenhum número de inscritos, views ou horas existe. ' +
        'As métricas aparecem aqui quando o canal existir e houver um snapshot.');
    }
    var m = c.metricas;
    var html = '<div class="kv-list">' +
      kvRow('Inscritos no YouTube', '<span class="num">' + U.fmtInt(m.inscritos) + '</span>') +
      kvRow('Views totais', '<span class="num">' + U.fmtInt(m.views_total) + '</span>') +
      kvRow('Horas de exibição', U.fmtHoras(m.horas_exibicao)) +
      kvRow('Views do ep1', '<span class="num">' + U.fmtInt(m.views_por_video.ep1) + '</span>') +
      kvRow('Views do trailer (v7)', '<span class="num">' + (m.views_por_video.trailer == null ? 'não disponível' : U.fmtInt(m.views_por_video.trailer)) + '</span>') +
      kvRow('Views sem origem identificada', '<span class="num">' + U.fmtInt(m.views_sem_origem_identificada) + '</span>') +
      kvRow('Seguidores no Instagram', '<span class="num">' + U.fmtInt(m.instagram_seguidores) + '</span> (@dobradapaginaoficial)') +
      kvRow('Posts no Instagram', '<span class="num">' + U.fmtInt(m.instagram_posts) + '</span> (3 Reels + 1 card)') +
      '</div>' +
      '<p class="source-line">Fonte: ' + esc(m.fonte) + ' · ' + esc(U.fmtDate(m.atualizado_em)) + '</p>';
    return html;
  }

  function secaoCrescimento(c) {
    if (!c.metricas) {
      return emptyState('Sem histórico de crescimento',
        'Só existe 1 snapshot real (06/12/2026) e ele é do Dobra da Página. ' +
        'O histórico deste canal começa quando o canal existir e houver medições.');
    }
    var snaps = (ROOT.Abacaxi.data.metricas && ROOT.Abacaxi.data.metricas.snapshots) || [];
    if (ROOT.AbacaxiCharts) {
      var pontos = snaps.map(function (s) {
        return { data: s.data, valor: s.youtube.inscritos, fonte: s.fonte };
      });
      var chart = ROOT.AbacaxiCharts.serieTemporal({
        pontos: pontos, meta: 1000, metaLabel: 'Meta: 1.000 inscritos',
        cor: '#A3E635', formato: U.fmtInt,
        ariaLabel: 'Inscritos no YouTube: 7 em 06/12/2026; meta 1.000'
      });
      return chart +
        '<p class="chart-note caption">Só há 1 medição; o histórico cresce a cada snapshot diário. ' +
        'A linha tracejada é a meta (referência, não dado).</p>' +
        '<p class="source-line">Fonte: ' + esc(snaps[0] ? snaps[0].fonte : '') + ' · 06/12/2026.</p>';
    }
    return '<p>7 inscritos em 06/12/2026 (meta: 1.000). Gráfico indisponível — charts.js não carregado.</p>';
  }

  /* ------------------------------------------------------------------ detalhe */
  /* Bloco do topo: onde o canal está, o que trava, o próximo passo e a produção dele. */
  var FASES_C = ['Plano', 'Em criação', 'No ar', 'Monetizado'];
  function situacaoAgora(c) {
    var f = c.monetizado === true ? 3 : c.status === 'no_ar' ? 2 : (c.status === 'em_criacao' || c.status === 'ep1_pronto') ? 1 : 0;
    var eps = episodiosDoCanal(c.id);
    var cont = { producao: 0, revisao: 0, prontos: 0, publicados: 0 };
    eps.forEach(function (e) { if (e.etapa === 11) cont.publicados++; else if (e.etapa >= 9) cont.prontos++; else if (e.etapa === 8) cont.revisao++; else cont.producao++; });
    var destaque = eps.filter(function (e) { return e.etapa === 8 || e.travado; })
      .concat(eps.filter(function (e) { return (e.etapa === 9 || e.etapa === 10) && !e.travado; }).sort(function (a, b) { return String(a.data_prevista || '9').localeCompare(String(b.data_prevista || '9')); }).slice(0, 3));
    var h = '<div class="section"><h2 class="section-title">Situação agora</h2><div class="card mt-4 cs-card">' +
      '<ol class="vg-fases" aria-label="Fase: ' + esc(FASES_C[f]) + '">' + FASES_C.map(function (x, i) { return '<li class="' + (i < f ? 'feito' : i === f ? 'atual' : '') + '"><span></span>' + esc(x) + '</li>'; }).join('') + '</ol>';
    if ((c.bloqueadores || []).length) {
      h += '<div class="cs-bloq"><b>O que trava</b><ul>' + c.bloqueadores.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul></div>';
    } else {
      h += '<p class="vg-linha"><b>Nada travando</b> este canal agora.</p>';
    }
    if (c.proximo_passo) h += '<p class="vg-linha vg-prox"><b>Próximo passo:</b> ' + esc(c.proximo_passo) + '</p>';
    h += eps.length
      ? '<div class="vg-prod"><span><b class="num">' + cont.producao + '</b> produzindo</span><span class="' + (cont.revisao ? 'alerta' : '') + '"><b class="num">' + cont.revisao + '</b> p/ revisar</span><span><b class="num">' + cont.prontos + '</b> prontos</span><span><b class="num">' + cont.publicados + '</b> no ar</span></div>'
      : '<div class="vg-prod vazio">Nenhum vídeo deste canal na fila de produção ainda.</div>';
    if (destaque.length) {
      h += '<ul class="vg-lista cs-lista">' + destaque.map(function (e) {
        var tag = e.travado ? '<span class="cs-tag t-travado">Travado</span>' : e.etapa === 8 ? '<span class="cs-tag t-revisar">Esperando você</span>' : '<span class="cs-tag">Pronto</span>';
        return '<li><div><b>' + esc((e.numero != null ? 'Ep' + e.numero + ' — ' : '') + e.titulo) + '</b><span>' + esc(e.travado ? (e.travado_motivo || 'travado') : (e.etapa_label || '')) + (e.data_prevista ? ' · previsto ' + esc(U.fmtDate(e.data_prevista)) : '') + '</span></div>' + tag + '</li>';
      }).join('') + '</ul>';
    }
    h += '<div class="cs-acoes"><a class="btn btn-primary btn-sm" href="#/producao">Abrir produção</a>' + (c.url ? '<a class="btn btn-secondary btn-sm" href="' + esc(c.url) + '" target="_blank" rel="noopener">Ver no YouTube ↗</a>' : '') + '<a class="btn btn-ghost btn-sm" href="#/chat">Perguntar ao Caxy</a></div>';
    return h + '</div></div>';
  }

  function renderCanalDetalhe(params, mount) {
    var slug = params.slug;
    var c = canalPorSlug(slug);
    if (!c) {
      ROOT.location.hash = '#/canais';
      return;
    }
    var nome = nomeCanal(c);

    var html = '<p><a href="#/canais">← Canais</a></p>' + '<div class="canal-hero">' + bannerHtml(c, nome) + '</div>' + '<div class="page-head">' +
      '<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;">' + avatarHtml(nome, 72, c) +
      '<div><h1 class="page-title">' + esc(nome) + '</h1>' +
      '<p>' + esc(c.handle || 'sem handle — canal não criado') + ' · ' + esc(c.plataforma) +
      (c.url ? ' · <a href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(c.url) + '</a>' : '') + '</p></div></div>' +
      '<p class="mt-3">' + esc(c.descricao_curta || '') + '</p>' +
      '<div class="mt-3">' + statusBadge(c) + ' ' + monetizacaoBadge(c) + ' ' + situacaoBadge(c) + ' <button type="button" class="btn btn-ghost btn-sm" data-imagens="' + esc(c.id) + '">Logo e banner</button></div></div><dialog class="dlg" id="canal-dlg"></dialog>';

    if (c.slug === 'infantil-cristao') {
      html += '<div class="notice notice-info">Canal dark de histórias da Bíblia para dormir, sem o Vinícius aparecer, vídeos de no mínimo 10 minutos.</div>';
    }
    if (c.nome_status) {
      html += '<p class="caption">Nome: ' + esc(c.nome_status) + '.</p>';
    }

    html += situacaoAgora(c);

    html += '<div class="section"><h2 class="section-title">Métricas</h2><div class="card mt-4">' + secaoMetricas(c) + '</div></div>';

    html += '<div class="section"><h2 class="section-title">Histórico de crescimento</h2><div class="card chart-card mt-4">' +
      secaoCrescimento(c) + '</div></div>';

    html += '<div class="section"><h2 class="section-title">Vídeos publicados</h2><div class="mt-4">' +
      secaoVideosPublicados(c) + '</div></div>';

    html += '<div class="section"><h2 class="section-title">Vídeos em produção</h2><div class="card mt-4">' +
      secaoVideosProducao(c) + '</div></div>';

    html += '<div class="section"><h2 class="section-title">Receita</h2><div class="card mt-4">' +
      secaoReceita(c) + '</div></div>';

    html += '<div class="section"><h2 class="section-title">Situação da monetização</h2><div class="card mt-4">' +
      secaoMonetizacao(c) + '</div></div>';

    html += '<div class="section"><h2 class="section-title">Metas</h2><div class="mt-4">' +
      secaoMetas(c) + '</div></div>';

    html += '<div class="section"><h2 class="section-title">Cadastro e identidade</h2><div class="grid grid-2 mt-4">' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Identificação</h3></div><div class="kv-list">' +
      kvRow('Plataforma', esc(c.plataforma)) +
      kvRow('Status operacional', esc(c.status_label || c.status)) +
      kvRow('Handle', c.handle ? esc(c.handle) : '— (canal não criado)') +
      kvRow('Instagram', c.instagram ? esc(c.instagram) : '—') +
      kvRow('Última atualização', U.fmtDate(c.atualizado_em)) +
      '</div><p class="source-line">Fonte: ' + esc(c.fonte || '') + ' · ' + esc(U.fmtDate(c.atualizado_em)) + '</p></div>' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Identidade visual</h3></div>' +
      secaoIdentidade(c) + '</div>' +
      '</div></div>';

    html += '<div class="section"><h2 class="section-title">Histórico de atividades</h2><div class="mt-4">' +
      secaoAtividades(c) + '</div></div>';

    html += '<p class="caption">Dados atualizados em ' + U.fmtDate(c.atualizado_em) +
      ' · data/canais.json, data/episodios.json, data/metricas.json, data/metas.json.</p>';

    mount.innerHTML = html;
    ligarImagens(mount, function () { renderCanalDetalhe(params, mount); });
    if (ROOT.AbacaxiCharts) ROOT.AbacaxiCharts.bindTooltips(mount);
  }

  ROOT.Abacaxi.registerPage({
    id: 'canais',
    rota: '/canais',
    titulo: 'Canais',
    data: ['canais', 'episodios', 'metricas'],
    render: renderCanais
  });

  ROOT.Abacaxi.registerPage({
    id: 'canal-detalhe',
    rota: '/canais/:slug',
    titulo: 'Canal',
    data: ['canais', 'episodios', 'metricas', 'metas'],
    render: renderCanalDetalhe
  });
})();

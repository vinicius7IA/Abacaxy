/* ==========================================================================
   canais.js · Lista de canais + página individual por canal (Abacaxy)
   Rotas: #/canais e #/canais/:slug. Tudo vem dos dados (canais, episodios,
   metricas, metas, atividades, financeiro) · nada escrito à mão por canal.
   Número que não existe aparece como "não disponível", nunca zero inventado.
   ========================================================================== */
(function () {
  'use strict';

  var ROOT = typeof window !== 'undefined' ? window : globalThis;
  if (!ROOT.Abacaxi || typeof ROOT.Abacaxi.registerPage !== 'function') return;

  var U = ROOT.Abacaxi.utils;
  var esc = U.escapeHtml;

  function nomeCanal(c) {
    return c.nome || c.slug;
  }

  function iniciais(nome) {
    var palavras = String(nome || '').replace(/\(.*?\)/g, '').split(/\s+/).filter(function (p) {
      return p && p.length > 1 && /^[A-Za-zÀ-ÿ]/.test(p);
    });
    var a = palavras[0] ? palavras[0].charAt(0) : '?';
    var b = palavras[1] ? palavras[1].charAt(0) : '';
    return (a + b).toUpperCase();
  }

  function avatarHtml(nome, tamanho, c) {
    var t = tamanho || 56;
    if (c && c.logo_url) return '<img class="canal-logo" src="' + esc(c.logo_url) + '" alt="Logo de ' + esc(nome) + '" data-estilo="width:' + t + 'px;height:' + t + 'px">';
    return '<span aria-hidden="true" data-estilo="display:inline-flex;align-items:center;justify-content:center;' +
      'width:' + t + 'px;height:' + t + 'px;border-radius:999px;flex-shrink:0;' +
      'background:var(--surface-2);border:1px solid var(--border);color:var(--text);' +
      'font-weight:800;font-size:' + Math.round(t * 0.36) + 'px;">' + esc(iniciais(nome)) + '</span>';
  }

  var STATUS_BADGE = {
    no_ar: ['badge-success', 'No ar'],
    em_criacao: ['badge-warning', 'Em criação'],
    canal_criado: ['badge-info', 'Criado · sem vídeos'],
    plano_pronto: ['badge-info', 'Plano pronto'],
    ep1_pronto: ['badge-success', 'Ep1 pronto']
  };

  function statusBadge(c) {
    var b = STATUS_BADGE[c.status] || ['badge-neutral', c.status_label || c.status];
    return '<span class="badge ' + b[0] + '">' + esc(b[1]) + '</span>';
  }

  function monetizacaoBadge(c) {
    if (c.monetizado === true) return '<span class="badge badge-success">Monetizado</span>';
    if (c.status === 'no_ar' || c.status === 'canal_criado') return '<span class="badge badge-warning">Não monetizado</span>';
    return '<span class="badge badge-neutral-dim">Sem monetização · canal não criado</span>';
  }

  /* Resumo do momento do canal, montado só com dados (status, bloqueios, vídeos). */
  function situacaoBadge(c) {
    var eps = episodiosDoCanal(c.id);
    var pub = eps.filter(function (e) { return e.etapa === 11; }).length;
    if ((c.bloqueadores || []).length) return '<span class="badge badge-warning">Com pendência · veja “O que trava”</span>';
    if (c.status === 'no_ar') return '<span class="badge badge-success">Ativo · ' + pub + ' vídeo' + (pub === 1 ? '' : 's') + ' no ar</span>';
    if (c.status === 'canal_criado') return '<span class="badge badge-info">Canal criado · falta publicar o 1º vídeo</span>';
    return '';
  }

  function videosPublicados(c) {
    return episodiosDoCanal(c.id).filter(function (e) { return e.etapa === 11; })
      .sort(function (a, b) { return String(b.data_publicacao || '').localeCompare(String(a.data_publicacao || '')); });
  }

  function viewsDe(e) {
    return e && e.metricas && e.metricas.views != null ? e.metricas.views : null;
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
  function bannerHtml(c, nome) {
    if (c.banner_url) return '<div class="canal-banner"><img src="' + esc(c.banner_url) + '" alt="Banner de ' + esc(nome) + '" loading="lazy"></div>';
    var cor = (c.identidade && c.identidade.cores && c.identidade.cores[0]) || '#161B22';
    return '<div class="canal-banner vazio" data-estilo="--cb:' + esc(cor) + '"><span>' + esc(nome) + '</span><small>banner não enviado</small></div>';
  }

  function renderCanais(params, mount) {
    var canais = (ROOT.Abacaxi.data.canais && ROOT.Abacaxi.data.canais.canais) || [];
    var noAr = canais.filter(function (c) { return c.status === 'no_ar'; }).length;
    var monet = canais.filter(function (c) { return c.monetizado === true; }).length;
    var html = '<div class="page-bar"><div><h1 class="page-title">Canais</h1><p class="caption">' + canais.length + ' canais · ' + noAr + ' no ar · ' + (canais.length - noAr) + ' sem vídeos ainda · ' + monet + ' monetizado' + (monet === 1 ? '' : 's') + '</p></div></div>';
    html += '<div class="canal-grid">';
    canais.forEach(function (c) {
      var nome = nomeCanal(c), m = c.metricas;
      html += '<article class="canal-card">' + bannerHtml(c, nome) +
        '<div class="canal-body"><div class="canal-id">' + avatarHtml(nome, 64, c) +
        '<div class="canal-nome"><h3>' + esc(nome) + (c.url ? '<button type="button" class="canal-copiar" data-copiar-link="' + esc(c.url) + '" title="Copiar o link do canal" aria-label="Copiar o link de ' + esc(nome) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 9V6.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15H9"/></svg></button>' : '') + '</h3><p>' + (c.handle ? esc(c.handle) : 'canal ainda não criado') + (c.instagram ? ' · IG ' + esc(c.instagram) : '') + '</p></div>' + statusBadge(c) + '</div>' +
        '<p class="canal-desc">' + esc(c.descricao_curta || '') + '</p>' +
        '<div class="canal-kpis"><div><b class="num">' + (m && m.inscritos != null ? U.fmtInt(m.inscritos) : '—') + '</b><span>inscritos</span></div><div><b class="num">' + (m && m.views_total != null ? U.fmtInt(m.views_total) : '—') + '</b><span>views</span></div><div><b class="num">' + (m && m.videos_publicos != null ? U.fmtInt(m.videos_publicos) : '—') + '</b><span>vídeos</span></div></div>' +
        '<div class="canal-acoes"><a class="btn btn-secondary btn-sm" href="#/canais/' + esc(c.slug) + '">Ver canal</a>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-imagens="' + esc(c.id) + '">Logo e banner</button></div>' +
        '</div></article>';
    });
    html += '</div><p class="caption mt-4">Números da última sincronização com o YouTube. “—” = o YouTube não mostra esse número publicamente (veja no Studio).</p><dialog class="dlg" id="canal-dlg"></dialog>';
    mount.innerHTML = html;
    ligarImagens(mount, function () { renderCanais(params, mount); });
    mount.querySelectorAll('[data-copiar-link]').forEach(function (b) {
      b.addEventListener('click', function () {
        var url = b.getAttribute('data-copiar-link');
        var ok = function () { b.classList.add('ok'); if (ROOT.Abacaxi.toast) ROOT.Abacaxi.toast('Link do canal copiado.'); setTimeout(function () { b.classList.remove('ok'); }, 1500); };
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(ok, function () { window.prompt('Copie o link:', url); });
        else window.prompt('Copie o link:', url);
      });
    });
  }

  /* ------------------------------------------------------------------ upload de logo/banner */
  function prepararArquivo(file, tipo) {
    /* Lê, mede e · se passar de ~3 MB · reduz para caber no limite de envio (JPEG 0,9, mantendo a proporção). */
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
      '<div class="kc-actions" data-estilo="justify-content:flex-end;margin-top:14px"><button class="btn btn-ghost" data-fechar type="button">Fechar</button><button class="btn btn-primary" id="img-salvar" type="button" disabled>Salvar imagens</button></div>';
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
          msg.textContent = r.w + '×' + r.h + ' · ' + Math.round(r.bytes / 1024) + ' KB' + (r.aviso ? ' · ' + r.aviso : '');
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
    var ids = {};
    episodiosDoCanal(c.id).forEach(function (e) { ids[e.id] = true; });
    return (ROOT.Abacaxi.atividades || []).filter(function (a) {
      if (a.entidade === 'canal') return a.entidade_id === c.id || a.entidade_id === 'todos';
      if (a.entidade === 'video') return !!ids[a.entidade_id];
      return false;
    }).slice(0, 30);
  }

  function secaoAtividades(c) {
    var acts = atividadesDoCanal(c);
    if (!acts.length) return emptyState('Sem atividades registradas', 'Nenhuma ação deste canal ou dos vídeos dele foi registrada no painel ainda.');
    var html = '<div class="table-wrap table-cards"><table><thead><tr>' +
      '<th scope="col">Quando</th><th scope="col">O que aconteceu</th><th scope="col">Quem</th></tr></thead><tbody>';
    acts.forEach(function (a) {
      html += '<tr><td data-label="Quando">' + esc(U.fmtDateTime ? U.fmtDateTime(a.quando) : U.fmtDate(a.quando)) + '</td>' +
        '<td data-label="O que aconteceu">' + esc(a.mensagem) + '</td>' +
        '<td data-label="Quem">' + esc(a.ator || '—') + '</td></tr>';
    });
    return html + '</tbody></table></div>';
  }

  function secaoMonetizacao(c) {
    if (c.monetizado === true) return '<p><strong>Canal monetizado.</strong></p>';
    if (c.status !== 'no_ar' && c.status !== 'canal_criado') {
      return emptyState('Sem requisitos de monetização', 'O canal ainda não existe no YouTube · não há inscritos nem horas a medir.');
    }
    var m = c.metricas || {};
    var ins = m.inscritos, hrs = m.horas_exibicao;
    var linhaIns = ins == null ? 'não disponível (o YouTube não mostra na página pública)' : U.fmtInt(ins) + ' de 1.000 · faltam ' + U.fmtInt(Math.max(0, 1000 - ins)) + ' (' + pctFino(ins / 10) + ')';
    var linhaHrs = hrs == null ? 'não disponível (só aparece no YouTube Studio)' : U.fmtHoras(hrs) + ' de 4.000 h · faltam ' + U.fmtHoras(Math.max(0, 4000 - hrs)) + ' (' + pctFino(hrs / 40) + ')';
    var html = '<div class="kv-list">' + kvRow('Inscritos', linhaIns) + kvRow('Horas de exibição (12 meses)', linhaHrs) + '</div>';
    if (ins != null) {
      html += '<div class="progress mt-3"><div class="progress-bar" data-estilo="width:' + Math.min(100, Math.max(ins / 10, 0.5)).toFixed(2) + '%"></div></div>' +
        '<p class="caption">Inscritos: ' + pctFino(ins / 10) + ' da meta de 1.000</p>';
    }
    if (hrs != null) {
      html += '<div class="progress mt-2"><div class="progress-bar" data-estilo="width:' + Math.min(100, Math.max(hrs / 40, 0.5)).toFixed(2) + '%"></div></div>' +
        '<p class="caption">Horas: ' + pctFino(hrs / 40) + ' da meta de 4.000 h</p>';
    }
    html += '<p class="caption mt-3">Regra do YouTube para monetizar: 1.000 inscritos e 4.000 horas de exibição em 12 meses (ou 10 milhões de views em Shorts em 90 dias).</p>';
    return html + '<p class="source-line">Fonte: ' + esc(m.fonte || '—') + (m.data ? ' · ' + esc(U.fmtDate(m.data)) : '') + '</p>';
  }

  function progressoMeta(m) {
    var a = m.atual || {};
    if (m.alvo_inscritos != null && a.inscritos != null) return [U.fmtInt(a.inscritos) + ' inscritos', a.inscritos / m.alvo_inscritos * 100];
    if (m.alvo_views != null && a.views != null) return [U.fmtInt(a.views) + ' views', a.views / m.alvo_views * 100];
    if (m.alvo_seguidores != null && a.seguidores != null) return [U.fmtInt(a.seguidores) + ' seguidores', a.seguidores / m.alvo_seguidores * 100];
    if (m.alvo_vendas_brl != null && a.vendas_brl != null) return [U.fmtBRL(a.vendas_brl), a.vendas_brl / m.alvo_vendas_brl * 100];
    if (a.inscritos != null) return [U.fmtInt(a.inscritos) + ' inscritos', a.inscritos / 10];
    return ['não disponível', null];
  }

  function secaoMetas(c) {
    var metas = ((ROOT.Abacaxi.data.metas && ROOT.Abacaxi.data.metas.metas) || []).filter(function (m) {
      return m.canal_id === c.id || String(m.id).indexOf(c.id) !== -1;
    });
    if (!metas.length) {
      return emptyState('Nenhuma meta registrada para este canal', 'Crie uma meta em Objetivos (ou peça ao Caxy) para acompanhar o progresso deste canal aqui.');
    }
    var html = '<div class="table-wrap table-cards"><table><thead><tr>' +
      '<th scope="col">Meta</th><th scope="col">Atual</th><th scope="col">Alvo</th>' +
      '<th scope="col">Progresso</th><th scope="col">Prazo</th></tr></thead><tbody>';
    metas.forEach(function (m) {
      var p = progressoMeta(m);
      html += '<tr><td class="id-cell" data-label="Meta">' + esc(m.titulo) + '</td>' +
        '<td data-label="Atual">' + esc(p[0]) + '</td>' +
        '<td data-label="Alvo">' + esc(m.alvo || '—') + '</td>' +
        '<td data-label="Progresso"><span class="num">' + (p[1] == null ? '—' : pctFino(p[1])) + '</span></td>' +
        '<td data-label="Prazo">' + (m.prazo ? U.fmtDate(m.prazo) : '—') + '</td></tr>';
    });
    return html + '</tbody></table></div><p class="caption mt-2">Os números de “Atual” são os registrados na meta; podem estar atrás das métricas mais recentes.</p>';
  }

  function fmtDur(s) {
    if (s == null) return '—';
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.round(s % 60);
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
  }

  function secaoVideosPublicados(c) {
    var pubs = videosPublicados(c);
    var linhas = pubs.map(function (e) {
      return { titulo: (e.numero != null && e.formato !== 'short' ? 'Ep' + e.numero + ' · ' : '') + e.titulo, tipo: e.formato === 'short' ? 'Short' : 'Vídeo', data: e.data_publicacao, dur: e.duracao_segundos, views: viewsDe(e), url: e.url_publica };
    });
    if (c.trailer && c.trailer.url) {
      linhas.push({ titulo: 'Trailer do canal' + (c.trailer.versao ? ' (' + c.trailer.versao + ')' : ''), tipo: 'Trailer', data: c.trailer.data_publicacao, durTxt: c.trailer.duracao, views: c.trailer.views != null ? c.trailer.views : null, url: c.trailer.url });
    }
    if (!linhas.length) {
      return emptyState('Nenhum vídeo publicado ainda',
        c.status === 'canal_criado' ? 'O canal já existe no YouTube, mas ainda não tem vídeos públicos.' : 'Os vídeos aparecem aqui quando forem publicados.');
    }
    var total = 0, temTodas = true;
    linhas.forEach(function (l) { if (l.views == null) temTodas = false; else total += l.views; });
    var html = '<div class="table-wrap table-cards"><table><thead><tr>' +
      '<th scope="col">Vídeo</th><th scope="col">Tipo</th><th scope="col">Publicado</th>' +
      '<th scope="col">Duração</th><th scope="col" class="num">Views</th><th scope="col">Link</th></tr></thead><tbody>';
    linhas.forEach(function (l) {
      html += '<tr><td class="id-cell" data-label="Vídeo">' + esc(l.titulo) + '</td>' +
        '<td data-label="Tipo">' + esc(l.tipo) + '</td>' +
        '<td data-label="Publicado">' + (l.data ? esc(U.fmtDate(l.data)) : 'não disponível') + '</td>' +
        '<td data-label="Duração">' + esc(l.durTxt || fmtDur(l.dur)) + '</td>' +
        '<td class="num" data-label="Views">' + (l.views == null ? 'não disponível' : U.fmtInt(l.views)) + '</td>' +
        '<td data-label="Link">' + (l.url ? '<a href="' + esc(l.url) + '" target="_blank" rel="noopener">Abrir ↗</a>' : '—') + '</td></tr>';
    });
    return html + '</tbody></table></div>' +
      '<p class="chart-note caption">' + linhas.length + ' vídeo' + (linhas.length === 1 ? '' : 's') + ' · ' + U.fmtInt(total) + ' views somadas' + (temTodas ? '' : ' (alguns sem número disponível)') + '.</p>';
  }

  function secaoVideosProducao(c) {
    var eps = episodiosDoCanal(c.id).filter(function (e) { return e.etapa !== 11; })
      .sort(function (a, b) { return (b.etapa - a.etapa) || ((a.numero || 0) - (b.numero || 0)); });
    if (!eps.length) {
      return emptyState('Nada em produção', 'Nenhum vídeo deste canal está na fila de produção. Peça ao agente de roteiro (ou ao Caxy) para começar o próximo.');
    }
    var grupos = {};
    eps.forEach(function (e) { var k = e.etapa_label || ('Etapa ' + e.etapa); (grupos[k] = grupos[k] || []).push(e); });
    var html = '<div class="kv-list">';
    Object.keys(grupos).forEach(function (k) {
      var g = grupos[k];
      html += kvRow(k, '<span class="num">' + g.length + '</span> · ' + esc(g.slice(0, 4).map(function (e) { return (e.numero != null ? 'Ep' + e.numero + ' ' : '') + e.titulo + (e.travado ? ' (travado)' : ''); }).join(', ')) + (g.length > 4 ? ' e mais ' + (g.length - 4) : ''));
    });
    return html + '</div><a class="btn btn-secondary mt-3" href="#/producao">Abrir Produção</a>';
  }

  function secaoReceita(c) {
    var eps = episodiosDoCanal(c.id);
    var links = eps.filter(function (e) { return e.afiliado && e.afiliado.url; }).length;
    var fin = (ROOT.Abacaxi.financeiro || []).filter(function (l) { return l.canal_id === c.id && l.tipo === 'receita'; });
    var soma = fin.reduce(function (s, l) { return s + (Number(l.valor) || 0); }, 0);
    if (!links && !fin.length) {
      return emptyState('Sem receita registrada', 'Nenhuma venda, comissão ou link de afiliado registrado para este canal.');
    }
    return '<div class="kv-list">' +
      kvRow('Receitas lançadas no Financeiro', fin.length ? U.fmtBRL(soma) + ' (' + fin.length + ' lançamento' + (fin.length === 1 ? '' : 's') + ')' : 'nenhuma') +
      kvRow('Vídeos com link de afiliado', links ? U.fmtInt(links) : 'nenhum') +
      kvRow('AdSense (YouTube)', c.monetizado === true ? 'ver no YouTube Studio' : 'canal ainda não monetizado') +
      '</div><a class="btn btn-secondary mt-3" href="#/financeiro">Abrir Financeiro</a>';
  }

  function secaoIdentidade(c) {
    var id = c.identidade || {};
    var cores = id.cores;
    var html = '';
    if (cores && cores.length) {
      html += '<div data-estilo="display:flex;flex-wrap:wrap;gap:8px;">' + cores.map(function (cor) {
        return '<span data-tooltip="' + esc(cor) + '" data-estilo="display:inline-flex;align-items:center;gap:6px;">' +
          '<span data-estilo="display:inline-block;width:18px;height:18px;border-radius:4px;border:1px solid var(--border);background:' + esc(cor) + ';"></span>' +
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
    var m = c.metricas;
    if (!m) {
      return emptyState('Sem métricas', 'O canal ainda não existe no YouTube. As métricas aparecem quando ele for criado e sincronizado.');
    }
    var nd = '<span class="caption">não disponível</span>';
    var html = '<div class="kv-list">' +
      kvRow('Inscritos no YouTube', m.inscritos == null ? nd + (m.nota_inscritos ? ' · ' + esc(m.nota_inscritos) : '') : '<span class="num">' + U.fmtInt(m.inscritos) + '</span>') +
      kvRow('Views (vídeos públicos)', m.views_total == null ? nd : '<span class="num">' + U.fmtInt(m.views_total) + '</span>') +
      kvRow('Vídeos públicos', m.videos_publicos == null ? nd : '<span class="num">' + U.fmtInt(m.videos_publicos) + '</span>') +
      kvRow('Horas de exibição', m.horas_exibicao == null ? nd + ' (só no YouTube Studio)' : U.fmtHoras(m.horas_exibicao)) +
      (function () { var por = {}; (((ROOT.Abacaxi.data.metricas || {}).snapshots) || []).forEach(function (sn) { (sn.redes_sociais || []).forEach(function (r) { if (r.canal_id === c.id) por[r.rede] = r; }); });
        var N = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook' };
        var linhas = Object.keys(por).map(function (k) { var r = por[k];
          return kvRow(N[k] || k, esc(r.handle) + (r.status === 'sem_acesso' || r.seguidores == null ? ' · sem acesso' : ' · <span class="num">' + U.fmtInt(r.seguidores) + '</span> seguidores' + (r.posts != null ? ' · ' + U.fmtInt(r.posts) + ' posts' : '')) + ' · ' + esc(U.fmtDate(r.atualizado_em))); }).join('');
        return linhas || (c.instagram ? kvRow('Instagram', esc(c.instagram)) : ''); })() +
      '</div>' +
      (m.nota_views ? '<p class="caption mt-2">' + esc(m.nota_views) + '</p>' : '') +
      '<p class="source-line">Fonte: ' + esc(m.fonte || '—') + ' · ' + esc(U.fmtDate(m.data || m.atualizado_em)) + '</p>';
    return html;
  }

  /* Snapshots só têm série do canal principal (campo youtube). Outros canais: histórico começa nas próximas sincronizações. */
  function secaoCrescimento(c) {
    var snaps = ((ROOT.Abacaxi.data.metricas && ROOT.Abacaxi.data.metricas.snapshots) || []).filter(function (s) {
      var dono = s.canal_id || 'dobra';
      return dono === c.id && s.youtube && s.youtube.inscritos != null;
    });
    if (!snaps.length) {
      return emptyState('Sem histórico ainda', 'O histórico deste canal começa a ser desenhado a partir das próximas sincronizações com o YouTube.');
    }
    var pontos = snaps.map(function (s) { return { data: s.data, valor: s.youtube.inscritos, fonte: s.fonte }; });
    var ult = snaps[snaps.length - 1];
    if (!ROOT.AbacaxiCharts) return '<p>' + U.fmtInt(ult.youtube.inscritos) + ' inscritos em ' + U.fmtDate(ult.data) + '.</p>';
    return ROOT.AbacaxiCharts.serieTemporal({
      pontos: pontos, meta: 1000, metaLabel: 'Meta: 1.000 inscritos', cor: '#A3E635', formato: U.fmtInt,
      ariaLabel: 'Inscritos no YouTube: ' + U.fmtInt(ult.youtube.inscritos) + ' em ' + U.fmtDate(ult.data) + '; meta 1.000'
    }) + '<p class="chart-note caption">' + snaps.length + (snaps.length === 1 ? ' medição' : ' medições') + '. A linha tracejada é a meta (referência, não dado).</p>' +
      '<p class="source-line">Fonte: ' + esc(ult.fonte || '') + ' · ' + esc(U.fmtDate(ult.data)) + '</p>';
  }

  /* ------------------------------------------------------------------ detalhe */
  /* Bloco do topo: onde o canal está, o que trava, o próximo passo e a produção dele. */
  var FASES_C = ['Plano', 'Em criação', 'No ar', 'Monetizado'];
  function situacaoAgora(c) {
    var f = c.monetizado === true ? 3 : c.status === 'no_ar' ? 2 : (c.status === 'em_criacao' || c.status === 'ep1_pronto' || c.status === 'canal_criado') ? 1 : 0;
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
        return '<li><div><b>' + esc((e.numero != null ? 'Ep' + e.numero + ' · ' : '') + e.titulo) + '</b><span>' + esc(e.travado ? (e.travado_motivo || 'travado') : (e.etapa_label || '')) + (e.data_prevista ? ' · previsto ' + esc(U.fmtDate(e.data_prevista)) : '') + '</span></div>' + tag + '</li>';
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
      '<div data-estilo="display:flex;gap:16px;align-items:center;flex-wrap:wrap;">' + avatarHtml(nome, 72, c) +
      '<div><h1 class="page-title">' + esc(nome) + '</h1>' +
      '<p>' + esc(c.handle || 'sem handle · canal não criado') + ' · ' + esc(c.plataforma || 'YouTube') +
      (c.url ? ' · <a href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(c.url) + '</a>' : '') + '</p></div></div>' +
      '<p class="mt-3">' + esc(c.descricao_curta || '') + '</p>' +
      '<div class="mt-3">' + statusBadge(c) + ' ' + monetizacaoBadge(c) + ' ' + situacaoBadge(c) + ' <button type="button" class="btn btn-ghost btn-sm" data-imagens="' + esc(c.id) + '">Logo e banner</button></div></div><dialog class="dlg" id="canal-dlg"></dialog>';

    if (c.formato_final) {
      html += '<div class="notice notice-info">' + esc(c.formato_final) + '</div>';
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

    html += '<p class="caption">Dados atualizados em ' + U.fmtDate((c.metricas && c.metricas.data) || c.atualizado_em) + '.</p>';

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

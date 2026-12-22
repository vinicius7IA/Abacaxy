/* biblioteca.js
   #/biblioteca · Tudo o que já foi ao ar: vídeos publicados de todos os canais (episódios na etapa
                  "No YouTube" + vídeos do canal que ainda não estão cadastrados na produção).
   #/brand      · Brand book: um livro de marca por canal (capa, logo, cores, fonte, voz, thumbnails reais,
                  regras) e o da própria Abacaxy (logos, cores, fonte, mascote Caxy).
   Só dados reais. O que não foi preenchido aparece como "não preenchido". */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var U = A.utils, esc = U.escapeHtml;

  function canais() { return (A.data.canais && A.data.canais.canais) || []; }
  function canalPor(id) { var l = canais(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function ytId(u) { var m = String(u || '').match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{6,20})/); return m ? m[1] : null; }
  function thumbDe(url, thumb) { if (thumb) return thumb; var id = ytId(url); return id ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : ''; }
  function dataBR(iso) { return iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : ''; }
  var FMT = { longo: 'Longo', short: 'Short', trailer: 'Trailer' };

  /* ================= Biblioteca ================= */
  var filtro = { canal: 'todos', formato: 'todos', ordem: 'recentes' };

  function publicados() {
    var eps = (A.data.episodios && A.data.episodios.episodios) || [], lista = [], vistos = {};
    eps.forEach(function (e) {
      if (e.etapa !== 11 || !e.url_publica) return;
      var id = ytId(e.url_publica); if (id) vistos[id] = 1;
      lista.push({ titulo: e.titulo, canal: e.canal_id, formato: e.formato || 'longo', url: e.url_publica, thumb: thumbDe(e.url_publica, e.thumb_url), data: e.data_publicacao || e.data_prevista, views: e.metricas && e.metricas.views, cadastrado: true });
    });
    canais().forEach(function (c) {
      ((c.metricas || {}).videos_nao_cadastrados || []).forEach(function (v) {
        if (vistos[v.youtube_id]) return; vistos[v.youtube_id] = 1;
        lista.push({ titulo: v.titulo, canal: c.id, formato: /shorts/.test(v.url) ? 'short' : 'longo', url: v.url, thumb: thumbDe(v.url), data: v.publicado, views: v.views, cadastrado: false });
      });
    });
    return lista;
  }

  function cardVideo(v) {
    var c = canalPor(v.canal) || { nome: v.canal };
    return '<a class="bl-card" href="' + esc(v.url) + '" target="_blank" rel="noopener">' +
      '<div class="bl-th' + (v.formato === 'short' ? ' vert' : '') + '">' + (v.thumb ? '<img src="' + esc(v.thumb) + '" alt="" loading="lazy" onerror="this.remove()">' : '') +
      '<span class="bl-fmt">' + esc(FMT[v.formato] || v.formato) + '</span><span class="bl-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5v14l11-7z" fill="currentColor"/></svg></span></div>' +
      '<div class="bl-info">' + (c.logo_url ? '<img class="bl-logo" src="' + esc(c.logo_url) + '" alt="" loading="lazy">' : '') +
      '<div><b>' + esc(v.titulo) + '</b><small>' + esc(c.nome) + ' · ' + dataBR(v.data) + (v.views != null ? ' · ' + U.fmtInt(v.views) + ' views' : '') + (v.cadastrado ? '' : ' · fora da produção') + '</small></div></div></a>';
  }

  function renderBiblioteca(params, mount) {
    var todos = publicados();
    var lista = todos.filter(function (v) { return (filtro.canal === 'todos' || v.canal === filtro.canal) && (filtro.formato === 'todos' || v.formato === filtro.formato); });
    lista.sort(filtro.ordem === 'vistos' ? function (a, b) { return (b.views || 0) - (a.views || 0); } : function (a, b) { return String(b.data || '').localeCompare(String(a.data || '')); });
    var views = lista.reduce(function (t, v) { return t + (Number(v.views) || 0); }, 0);
    var conta = function (f) { return lista.filter(function (v) { return v.formato === f; }).length; };
    var pill = function (k, val, rot, img) { return '<button type="button" class="bl-pill" data-f="' + k + '" data-v="' + esc(val) + '" aria-pressed="' + (filtro[k] === val) + '">' + (img ? '<img src="' + esc(img) + '" alt="">' : '') + esc(rot) + '</button>'; };
    var comVideo = canais().filter(function (c) { return todos.some(function (v) { return v.canal === c.id; }); });

    mount.innerHTML = '<div class="page-bar"><div><h1 class="page-title">Biblioteca</h1><p class="page-sub">Tudo o que já foi ao ar, de todos os canais. Toque para assistir no YouTube.</p></div></div>' +
      '<div class="bl-resumo"><div><b class="num">' + lista.length + '</b><span>vídeos no ar</span></div><div><b class="num">' + conta('longo') + '</b><span>longos</span></div><div><b class="num">' + conta('short') + '</b><span>shorts</span></div><div><b class="num">' + U.fmtInt(views) + '</b><span>views somadas</span></div></div>' +
      '<div class="bl-filtros"><div class="bl-pills">' + pill('canal', 'todos', 'Todos os canais') + comVideo.map(function (c) { return pill('canal', c.id, c.nome, c.logo_url); }).join('') + '</div>' +
      '<div class="bl-pills">' + pill('formato', 'todos', 'Todos') + pill('formato', 'longo', 'Longos') + pill('formato', 'short', 'Shorts') + pill('formato', 'trailer', 'Trailers') +
      '<span class="bl-sep"></span>' + pill('ordem', 'recentes', 'Mais recentes') + pill('ordem', 'vistos', 'Mais vistos') + '</div></div>' +
      (lista.length ? '<div class="bl-grid">' + lista.map(cardVideo).join('') + '</div>' : '<div class="empty-state"><h3>Nada publicado com esse filtro</h3><p>Quando um vídeo chega na etapa “No YouTube”, ele aparece aqui.</p></div>') +
      '<p class="source-line">Views da última sincronização com a página pública do YouTube. “Fora da produção” = vídeo que está no canal mas não foi cadastrado no quadro de Produção.</p>';
    mount.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { filtro[b.getAttribute('data-f')] = b.getAttribute('data-v'); renderBiblioteca(params, mount); }; });
  }

  /* ================= Brand book ================= */
  var marca = null; /* id do canal ou 'abacaxy' */
  var CAMPOS_BRAND = [
    { k: 'cores', rot: 'Cores (separe por vírgula)', dica: '#000000, #FFFFFF, #E93F40' },
    { k: 'fontes', rot: 'Fontes', meia: true, dica: 'Montserrat Bold (títulos)…' },
    { k: 'tom', rot: 'Tom de voz', meia: true, dica: 'Calmo, próximo, sem gírias…' },
    { k: 'publico', rot: 'Para quem é o canal', tipo: 'textarea', linhas: 2 },
    { k: 'thumb', rot: 'Thumbnail: como deve ser', tipo: 'textarea', linhas: 3, dica: 'Rosto + 3 palavras grandes, fundo escuro…' },
    { k: 'abertura', rot: 'Abertura e encerramento', tipo: 'textarea', linhas: 2 },
    { k: 'faca', rot: 'Sempre faça', tipo: 'textarea', linhas: 3 },
    { k: 'nao_faca', rot: 'Nunca faça', tipo: 'textarea', linhas: 3 }
  ];
  var CORES_ABX = [['#A3E635', 'Verde Abacaxy', 'cor principal, botões e destaques'], ['#65A30D', 'Verde profundo', 'início do degradê'], ['#FACC15', 'Amarelo', 'fim do degradê'], ['#050605', 'Preto Abacaxy', 'fundo do app'], ['#FFFFFF', 'Branco', 'textos'], ['#128BF9', 'Azul', 'cor principal do tema claro']];
  var LOGOS_ABX = [['marcas/abacaxy-logo.png', 'Logo para fundo escuro', 'escuro'], ['marcas/abacaxy-logo-escuro.png', 'Logo para fundo claro', 'claro'], ['marcas/abacaxy-simbolo.png', 'Símbolo', 'escuro'], ['favicon.png', 'Ícone do app', 'escuro']];
  var FOTOS = [['caxy/caxy.webp', 'Avatar principal'], ['caxy/caxy-cabeca.webp', 'Rosto'], ['caxy/caxy-parado.webp', 'Parado'], ['caxy/caxy-acordando.webp', 'Acordando'], ['caxy/caxy-trabalhando.webp', 'Trabalhando'], ['caxy/caxy-criando.webp', 'Criando'], ['caxy/caxy-conquista.webp', 'Conquista'], ['caxy/caxy-claro.webp', 'Modo claro'], ['caxy/caxy-app.png', 'Ícone do app']];
  var ANIMS = [['parado', 'Parado'], ['acordando', 'Acordando'], ['trabalhando', 'Trabalhando'], ['criando', 'Criando'], ['conquista', 'Conquista'], ['principal-claro', 'Principal (modo claro)']];

  function coresDe(v) { return (Array.isArray(v) ? v : String(v || '').split(',')).map(function (c) { return String(c).trim(); }).filter(function (c) { return /^#[0-9a-f]{3,8}$/i.test(c); }); }
  function claro(hex) { var h = hex.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16); return (r * 299 + g * 587 + b * 114) / 1000 > 150; }
  function sec(titulo, corpo, extra) { return '<section class="bk-sec' + (extra ? ' ' + extra : '') + '"><h3 class="bk-h">' + titulo + '</h3>' + corpo + '</section>'; }
  function vazio(t) { return '<p class="bk-vazio">' + (t || 'Não preenchido.') + '</p>'; }
  function swatches(lista) {
    return '<div class="bk-cores">' + lista.map(function (c) {
      if (typeof c === 'string') c = [c];
      var hex = c[0];
      return '<button type="button" class="bk-cor" data-cor="' + esc(hex) + '" title="Copiar ' + esc(hex) + '"><i data-estilo="background:' + esc(hex) + ';color:' + (claro(hex) ? '#0b0f14' : '#fff') + '"><span>Copiar</span></i><b>' + esc(c[1] || hex) + '</b><small>' + esc(c[1] ? hex : 'toque para copiar') + (c[2] ? ' · ' + esc(c[2]) : '') + '</small></button>';
    }).join('') + '</div>';
  }
  function tipografia(fonte, uso) {
    var familia = /montserrat/i.test(fonte || '') ? 'Montserrat,sans-serif' : 'inherit';
    return '<div class="bk-tipo" data-estilo="font-family:' + familia + '"><span class="bk-aa">Aa</span><div><b>' + esc(fonte) + '</b><p>ABCDEFGHIJKLMNOPQRSTUVWXYZ<br>abcdefghijklmnopqrstuvwxyz 0123456789</p>' + (uso ? '<small>' + esc(uso) + '</small>' : '') + '</div></div>';
  }

  function livroCanal(c, it) {
    var d = (it && it.dados) || {}, idt = c.identidade || {};
    var cores = coresDe(d.cores || idt.cores), fonte = d.fontes || idt.fonte || '';
    var eps = ((A.data.episodios && A.data.episodios.episodios) || []).filter(function (e) { return e.canal_id === c.id && (e.thumb_url || e.url_publica); })
      .sort(function (a, b) { return String(b.data_publicacao || b.data_prevista || '').localeCompare(String(a.data_publicacao || a.data_prevista || '')); }).slice(0, 6);
    var txt = function (v) { return v ? '<p class="bk-txt">' + esc(v) + '</p>' : vazio(); };
    return '<div class="bk-capa">' + (c.banner_url ? '<img class="bk-banner" src="' + esc(c.banner_url) + '" alt="">' : '<div class="bk-banner bk-banner-v"></div>') +
      '<div class="bk-capa-info">' + (c.logo_url ? '<img class="bk-logo" src="' + esc(c.logo_url) + '" alt="">' : '<span class="bk-logo">' + esc(c.nome.charAt(0)) + '</span>') +
      '<div><h2>' + esc(c.nome) + '</h2><small>' + esc(c.handle || '') + (c.descricao_curta ? ' · ' + esc(c.descricao_curta) : '') + '</small></div>' +
      '<button type="button" class="btn ' + (it ? 'btn-secondary' : 'btn-primary') + ' btn-sm" data-bb="' + esc(c.id) + '">' + (it ? 'Editar brand book' : 'Preencher brand book') + '</button></div></div>' +
      '<div class="bk-grade">' +
      sec('Logo', c.logo_url ? '<div class="bk-logos"><a class="bk-arq escuro" href="' + esc(c.logo_url) + '" target="_blank" rel="noopener" download><img src="' + esc(c.logo_url) + '" alt="Logo"><span>Logo</span></a>' + (c.banner_url ? '<a class="bk-arq escuro largo" href="' + esc(c.banner_url) + '" target="_blank" rel="noopener" download><img src="' + esc(c.banner_url) + '" alt="Banner"><span>Banner</span></a>' : '') + '</div>' : vazio('Logo: não disponível.')) +
      sec('Cores', cores.length ? swatches(cores) : vazio('Cores: não preenchidas.')) +
      sec('Tipografia', fonte ? tipografia(fonte) : vazio('Fonte: não preenchida.')) +
      sec('Voz e público', '<div class="bk-duo"><div><span class="bk-rot">Tom de voz</span>' + txt(d.tom) + '</div><div><span class="bk-rot">Para quem é</span>' + txt(d.publico) + '</div></div>') +
      sec('Thumbnails', txt(d.thumb) + (eps.length ? '<div class="bk-thumbs">' + eps.map(function (e) { var t = thumbDe(e.url_publica, e.thumb_url); return t ? '<a href="' + esc(e.url_publica || t) + '" target="_blank" rel="noopener" title="' + esc(e.titulo) + '"><img src="' + esc(t) + '" alt="' + esc(e.titulo) + '" loading="lazy" onerror="this.parentNode.remove()"></a>' : ''; }).join('') + '</div><small class="bk-nota">Thumbnails reais mais recentes do canal.</small>' : ''), 'largo') +
      sec('Abertura e encerramento', txt(d.abertura)) +
      sec('Regras', '<div class="bk-regras"><div class="sim"><span class="bk-rot">✓ Sempre faça</span>' + txt(d.faca) + '</div><div class="nao"><span class="bk-rot">✕ Nunca faça</span>' + txt(d.nao_faca) + '</div></div>', 'largo') +
      (idt.nota ? sec('Observações', '<p class="bk-txt">' + esc(idt.nota) + '</p>', 'largo') : '') +
      '</div>';
  }

  function livroAbacaxy() {
    return '<div class="bk-capa bk-capa-abx"><div class="bk-banner bk-banner-abx"><img src="/assets/img/marcas/abacaxy-logo.png" alt="Abacaxy"></div>' +
      '<div class="bk-capa-info"><img class="bk-logo" src="/assets/img/favicon.png" alt=""><div><h2>Abacaxy</h2><small>O sistema operacional dos seus canais dark · mascote: Caxy (com Y)</small></div></div></div>' +
      '<div class="bk-grade">' +
      sec('Logos', '<div class="bk-logos">' + LOGOS_ABX.map(function (l) { return '<a class="bk-arq ' + l[2] + '" href="/assets/img/' + l[0] + '" download><img src="/assets/img/' + l[0] + '" alt="' + esc(l[1]) + '"><span>' + esc(l[1]) + '</span></a>'; }).join('') + '</div><small class="bk-nota">Não alterar cores, distorcer ou aplicar efeitos. Toque para baixar.</small>', 'largo') +
      sec('Cores', swatches(CORES_ABX) + '<div class="bk-degrade"><i></i><span>Degradê oficial: #65A30D → #A3E635 → #FACC15</span></div>', 'largo') +
      sec('Tipografia', tipografia('Montserrat', 'Usada no app, na página de vendas e nos materiais.')) +
      sec('Mascote', '<div class="bk-caxy"><img src="/assets/img/caxy/caxy.webp" alt="Caxy"><p class="bk-txt">O Caxy é o assistente do Abacaxy. Use sempre as fotos oficiais abaixo.</p></div>') +
      sec('Caxy · fotos', '<div class="bk-midias">' + FOTOS.map(function (f) { return '<a class="bk-midia" href="/assets/img/' + f[0] + '" download><div' + (/claro|app/.test(f[0]) ? ' class="cl"' : '') + '><img src="/assets/img/' + f[0] + '" alt="' + esc(f[1]) + '" loading="lazy"></div><span>' + esc(f[1]) + '</span></a>'; }).join('') + '</div>', 'largo') +
      sec('Caxy · animações', '<div class="bk-midias">' + ANIMS.map(function (a) { return '<a class="bk-midia" href="/assets/video/caxy-' + a[0] + '.mp4" download><div><video src="/assets/video/caxy-' + a[0] + '.mp4" muted loop playsinline preload="metadata" onmouseenter="this.play()" onmouseleave="this.pause()"></video></div><span>' + esc(a[1]) + ' · MP4</span></a>'; }).join('') + '</div><small class="bk-nota">Passe o mouse para animar. Toque para baixar.</small>', 'largo') +
      '</div>';
  }

  function renderBrand(params, mount) {
    var lista = canais();
    if (!marca || (marca !== 'abacaxy' && !canalPor(marca))) marca = lista.length ? lista[0].id : 'abacaxy';
    var opc = lista.map(function (c) { return [c.id, c.nome, c.logo_url]; }).concat([['abacaxy', 'Abacaxy', '/assets/img/favicon.png']]);
    mount.innerHTML = '<div class="page-bar"><div><h1 class="page-title">Brand book</h1><p class="page-sub">A identidade de cada canal num lugar só. Os agentes seguem o que estiver aqui.</p></div></div>' +
      '<div class="bk"><nav class="bk-nav" aria-label="Marcas">' + opc.map(function (o) { return '<button type="button" data-marca="' + esc(o[0]) + '" aria-pressed="' + (marca === o[0]) + '">' + (o[2] ? '<img src="' + esc(o[2]) + '" alt="">' : '<span>' + esc(o[1].charAt(0)) + '</span>') + '<b>' + esc(o[1]) + '</b></button>'; }).join('') + '</nav>' +
      '<div class="bk-livro">' + (marca === 'abacaxy' ? livroAbacaxy() : '<p class="caption">Carregando…</p>') + '</div></div><dialog class="dlg" id="bb-dlg"></dialog>';
    var refazer = function () { renderBrand(params, mount); };
    mount.querySelectorAll('[data-marca]').forEach(function (b) { b.onclick = function () { marca = b.getAttribute('data-marca'); refazer(); }; });
    var ligarCores = function () { mount.querySelectorAll('[data-cor]').forEach(function (b) { b.onclick = function () { A.itens.copiar(b.getAttribute('data-cor'), null); b.classList.add('ok'); setTimeout(function () { b.classList.remove('ok'); }, 900); }; }); };
    if (marca === 'abacaxy') { ligarCores(); return; }
    var c = canalPor(marca), box = mount.querySelector('.bk-livro');
    A.itens.listar('brand').then(function (itens) {
      var it = itens.filter(function (x) { return x.dados && x.dados.canal === c.id; })[0];
      box.innerHTML = livroCanal(c, it); ligarCores();
      var bt = box.querySelector('[data-bb]');
      if (bt) bt.onclick = function () {
        var idt = c.identidade || {}, v = it ? it.dados : { cores: coresDe(idt.cores).join(', '), fontes: idt.fonte || '' };
        A.itens.formulario(mount.querySelector('#bb-dlg'), c.nome, 'Brand book do canal', CAMPOS_BRAND, v, function (d) { d.canal = c.id; return A.itens.salvar('brand', d, it && it.id).then(refazer); },
          it ? function () { return A.itens.remover('brand', it.id).then(refazer); } : null);
      };
    }).catch(function (e) { box.innerHTML = livroCanal(c, null) + '<p class="caption">Não consegui carregar o que foi preenchido (' + esc(e.message) + ').</p>'; ligarCores(); });
  }

  A.registerPage({ id: 'biblioteca', rota: '/biblioteca', titulo: 'Biblioteca', data: ['episodios', 'canais'], render: renderBiblioteca });
  A.registerPage({ id: 'brand', rota: '/brand', titulo: 'Brand book', data: ['canais', 'episodios'], render: renderBrand });
})();

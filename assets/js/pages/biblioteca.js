/* biblioteca.js · #/biblioteca · Vídeos, fotos do Caxy, Brand e pastas. */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var esc = A.utils.escapeHtml;
  var aba = 'videos';
  var CORES = [['#A3E635', 'Verde principal'], ['#0B0F14', 'Preto principal'], ['#161B22', 'Cinza escuro'], ['#FFFFFF', 'Branco'], ['#7C3AED', 'Roxo secundário'], ['#FFD23F', 'Amarelo']];
  var FOTOS = [['caxy/caxy.webp', 'Caxy · avatar principal'], ['caxy/caxy-cabeca.webp', 'Caxy · rosto (avatar pequeno)'], ['caxy/caxy-parado.webp', 'Caxy · parado'], ['caxy/caxy-acordando.webp', 'Caxy · acordando'], ['caxy/caxy-trabalhando.webp', 'Caxy · trabalhando'], ['caxy/caxy-criando.webp', 'Caxy · criando'], ['caxy/caxy-conquista.webp', 'Caxy · conquista'], ['caxy/caxy-claro.webp', 'Caxy · modo claro'], ['caxy/caxy-app.png', 'Caxy · ícone do app']];
  var ANIMS = [['parado', 'Parado'], ['acordando', 'Acordando'], ['trabalhando', 'Trabalhando'], ['criando', 'Criando'], ['conquista', 'Conquista'], ['principal-claro', 'Principal (modo claro)']];

  function videos() {
    var b = ((A.data['producao-extra'] || {}).biblioteca) || [];
    if (!b.length) return '<div class="empty-state"><h3>Nenhum vídeo publicado</h3><p>Os vídeos publicados aparecem aqui.</p></div>';
    return '<div class="media-grid">' + b.map(function (v) {
      var th = v.youtube_id ? '<img src="https://i.ytimg.com/vi/' + esc(v.youtube_id) + '/hqdefault.jpg" alt="" loading="lazy" onerror="this.remove()">' : '';
      return '<a class="media" href="' + esc(v.url_original) + '" target="_blank" rel="noopener"><div class="media-th"><span>' + esc((v.titulo || '?').charAt(0)) + '</span>' + th + '</div><b>' + esc(v.titulo) + '</b><small>' + esc(v.plataforma || '') + ' · ' + esc(v.duracao || '') + '</small></a>';
    }).join('') + '</div>';
  }
  function fotos() {
    return '<div class="media-grid">' + FOTOS.map(function (f) {
      return '<div class="media"><div class="media-th fit"' + (/claro|app/.test(f[0]) ? ' style="background:#fff"' : '') + '><img src="assets/img/' + f[0] + '" alt="' + esc(f[1]) + '" loading="lazy"></div><b>' + esc(f[1]) + '</b><a class="btn btn-secondary btn-sm" href="assets/img/' + f[0] + '" download>Baixar</a></div>';
    }).join('') + '</div><h3 class="section-title mt-4" style="margin-top:28px">Animações do Caxy</h3><div class="media-grid">' + ANIMS.map(function (a) {
      return '<div class="media"><div class="media-th"><video src="assets/video/caxy-' + a[0] + '.mp4" muted loop playsinline preload="metadata" onmouseenter="this.play()" onmouseleave="this.pause()" ontouchstart="this.paused?this.play():this.pause()" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video></div><b>' + esc(a[1]) + '</b><a class="btn btn-secondary btn-sm" href="assets/video/caxy-' + a[0] + '.mp4" download>Baixar MP4</a></div>';
    }).join('') + '</div><p class="caption mt-4">Fotos e animações oficiais do Caxy (pasta do Drive “Caxy · para Cláudio”). Passe o mouse ou toque para animar.</p>';
  }
  function brand() {
    return '<div class="grid grid-2"><div class="card"><h3 class="card-title">Logo e mascote</h3><div class="brand-row"><div class="brand-tile dark"><span class="bl">Abacaxy</span></div><div class="brand-tile dark"><img src="assets/img/caxy/caxy.webp" alt="Caxy"></div></div><p class="caption mt-2">Mascote: Caxy (com Y). Use sempre as fotos oficiais. Não alterar cores, distorcer ou aplicar efeitos exagerados.</p></div>' +
      '<div class="card"><h3 class="card-title">Cores oficiais</h3><div class="swatches">' + CORES.map(function (c) { return '<button type="button" class="sw" data-cor="' + c[0] + '"><i style="background:' + c[0] + '"></i><b>' + c[0] + '</b><small>' + c[1] + '</small></button>'; }).join('') + '</div></div>' +
      '<div class="card"><h3 class="card-title">Tipografia</h3><p style="font-size:28px;font-weight:800;letter-spacing:-.04em">Satoshi Bold</p><p class="caption">Logo · tracking −2%. Títulos: General Sans Semibold. Corpo: Inter Regular (usada no painel).</p></div>' +
      '<div class="card"><h3 class="card-title">Manuais</h3><div class="attn-list"><a class="attn" href="brand-book.html" target="_blank" rel="noopener"><div class="ico" style="background:var(--brand)"></div><div><b>Brand Book dos canais (YouTube)</b><span>Identidade de cada canal dark</span></div></a><a class="attn" href="docs/brand-book.md" target="_blank" rel="noopener"><div class="ico" style="background:var(--brand)"></div><div><b>Brand Book · versão texto</b><span>docs/brand-book.md</span></div></a></div></div></div>';
  }
  function pastas() {
    var drive = ''; try { drive = localStorage.getItem('abacaxy_drive') || ''; } catch (e) {}
    var pasta = function (n, d) { return '<div class="folder"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/></svg><div><b>' + n + '</b><small>' + d + '</small></div></div>'; };
    return '<div class="folders">' + pasta('Vídeos', 'Publicados e em produção') + pasta('Caxy', '9 fotos · 6 animações') + pasta('Brand', 'Cores, logo, tipografia') + pasta('Thumbnails', 'Por canal') + pasta('Áudios', 'TTS dos episódios') + '</div>' +
      '<div class="card mt-4"><h3 class="card-title">Pasta do Google Drive</h3>' + (drive ? '<p class="mt-2"><a href="' + esc(drive) + '" target="_blank" rel="noopener">' + esc(drive) + '</a></p>' : '<p class="caption mt-2">Nenhuma pasta vinculada. Configure o link em Conta e configurações.</p>') + '</div>';
  }
  function ligar(mount, refazer) {
    mount.querySelectorAll('[data-aba]').forEach(function (b) { b.addEventListener('click', function () { aba = b.getAttribute('data-aba'); refazer(); }); });
    mount.querySelectorAll('.sw').forEach(function (b) { b.addEventListener('click', function () { if (navigator.clipboard) navigator.clipboard.writeText(b.getAttribute('data-cor')); b.classList.add('ok'); setTimeout(function () { b.classList.remove('ok'); }, 900); }); });
  }
  function render(params, mount) {
    if (aba === 'brand') aba = 'videos';
    var tabs = [['videos', 'Vídeos'], ['fotos', 'Caxy: fotos e animações'], ['pastas', 'Pastas']];
    var corpo = aba === 'videos' ? videos() : aba === 'fotos' ? fotos() : pastas();
    mount.innerHTML = '<div class="page-bar"><h1 class="page-title">Biblioteca</h1></div><div class="tabs" role="tablist">' + tabs.map(function (t) { return '<button role="tab" type="button" data-aba="' + t[0] + '" aria-selected="' + (aba === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div><div class="mt-4">' + corpo + '</div>';
    ligar(mount, function () { render(params, mount); });
  }
  /* Brand book por canal: começa da identidade real do canal (cores e fonte já registradas) e você completa */
  var abaBrand = 'canais';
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
  function coresDe(v) { return (Array.isArray(v) ? v : String(v || '').split(',')).map(function (c) { return String(c).trim(); }).filter(function (c) { return /^#[0-9a-f]{3,8}$/i.test(c); }); }
  function brandCanais(mount, refazer) {
    var canais = (A.data.canais && A.data.canais.canais) || [];
    var box = mount.querySelector('.bb-corpo'), dlg = mount.querySelector('#bb-dlg');
    if (!canais.length) { box.innerHTML = '<div class="empty-state"><h3>Nenhum canal cadastrado</h3><p>Crie um canal para montar o brand book dele.</p></div>'; return; }
    A.itens.listar('brand').then(function (itens) {
      var porCanal = {}; itens.forEach(function (it) { if (it.dados && it.dados.canal) porCanal[it.dados.canal] = it; });
      box.innerHTML = '<div class="bb-grid">' + canais.map(function (c) {
        var it = porCanal[c.id], d = (it && it.dados) || {}, idt = c.identidade || {};
        var cores = coresDe(d.cores || idt.cores), fonte = d.fontes || idt.fonte || '';
        var linhas = [['Tom de voz', d.tom], ['Público', d.publico], ['Thumbnail', d.thumb], ['Sempre faça', d.faca], ['Nunca faça', d.nao_faca]].filter(function (x) { return x[1]; });
        return '<article class="bb-card"><div class="bb-top">' + (c.logo_url ? '<img src="' + esc(c.logo_url) + '" alt="" width="44" height="44" loading="lazy">' : '<span class="bb-ini">' + esc((c.nome || '?').charAt(0)) + '</span>') +
          '<div><b>' + esc(c.nome) + '</b><small>' + (it ? 'Brand book criado' : 'Ainda sem brand book') + '</small></div></div>' +
          (cores.length ? '<div class="bb-cores">' + cores.map(function (k) { return '<button type="button" class="bb-cor" data-cor="' + esc(k) + '" title="Copiar ' + esc(k) + '"><i style="background:' + esc(k) + '"></i>' + esc(k) + '</button>'; }).join('') + '</div>' : '<p class="caption">Cores: não disponível.</p>') +
          (fonte ? '<p class="bb-fonte">Fonte: <b>' + esc(fonte) + '</b></p>' : '') +
          (linhas.length ? '<dl class="bb-dl">' + linhas.map(function (x) { return '<dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>' : '') +
          '<button type="button" class="btn ' + (it ? 'btn-secondary' : 'btn-primary') + ' btn-sm" data-bb="' + esc(c.id) + '">' + (it ? 'Editar brand book' : 'Criar brand book') + '</button></article>';
      }).join('') + '</div>';
      box.querySelectorAll('[data-bb]').forEach(function (b) {
        b.onclick = function () {
          var c = canais.filter(function (x) { return x.id === b.getAttribute('data-bb'); })[0], it = porCanal[c.id], idt = c.identidade || {};
          var v = it ? it.dados : { cores: coresDe(idt.cores).join(', '), fontes: idt.fonte || '' };
          A.itens.formulario(dlg, c.nome, 'Brand book do canal', CAMPOS_BRAND, v, function (d) { d.canal = c.id; return A.itens.salvar('brand', d, it && it.id).then(refazer); },
            it ? function () { return A.itens.remover('brand', it.id).then(refazer); } : null);
        };
      });
      box.querySelectorAll('[data-cor]').forEach(function (b) { b.onclick = function () { A.itens.copiar(b.getAttribute('data-cor'), null); }; });
    }).catch(function (e) { box.innerHTML = '<p class="caption">Não consegui carregar os brand books (' + esc(e.message) + ').</p>'; });
  }
  function renderBrand(params, mount) {
    mount.innerHTML = '<div class="page-bar"><div><h1 class="page-title">Brand book</h1><p class="caption">A identidade de cada canal num lugar só. Os agentes seguem o que estiver aqui.</p></div></div>' +
      '<div class="tabs" role="tablist"><button type="button" role="tab" data-ab="canais" aria-selected="' + (abaBrand === 'canais') + '">Canais</button><button type="button" role="tab" data-ab="abacaxy" aria-selected="' + (abaBrand === 'abacaxy') + '">Abacaxy</button></div>' +
      '<div class="mt-4 bb-corpo">' + (abaBrand === 'abacaxy' ? brand() : '<p class="caption">Carregando…</p>') + '</div><dialog class="dlg" id="bb-dlg"></dialog>';
    var refazer = function () { renderBrand(params, mount); };
    mount.querySelectorAll('[data-ab]').forEach(function (b) { b.onclick = function () { abaBrand = b.getAttribute('data-ab'); refazer(); }; });
    if (abaBrand === 'abacaxy') ligar(mount, refazer); else brandCanais(mount, refazer);
  }
  A.registerPage({ id: 'biblioteca', rota: '/biblioteca', titulo: 'Biblioteca', data: ['producao-extra', 'episodios', 'canais'], render: render });
  A.registerPage({ id: 'brand', rota: '/brand', titulo: 'Brand book', data: ['canais'], render: renderBrand });
})();

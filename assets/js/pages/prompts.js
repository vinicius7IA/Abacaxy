/* prompts.js · #/prompts · Biblioteca de prompts e templates que você guarda e reaproveita (copiar com um toque).
   Começa vazia: só aparece o que você salva. */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var esc = A.utils.escapeHtml;
  var aba = 'prompt', busca = '';
  var CATS = [['roteiro', 'Roteiro'], ['titulo', 'Título e SEO'], ['thumb', 'Thumbnail'], ['descricao', 'Descrição'], ['shorts', 'Shorts e cortes'], ['live', 'Live'], ['afiliados', 'Afiliados'], ['outro', 'Outro']];
  var NOME_CAT = {}; CATS.forEach(function (c) { NOME_CAT[c[0]] = c[1]; });
  function campos(tipo) {
    return [
      { k: 'titulo', rot: tipo === 'prompt' ? 'Nome do prompt' : 'Nome do template', obrig: true },
      { k: 'categoria', rot: 'Categoria', tipo: 'select', op: CATS, meia: true },
      { k: 'canal', rot: 'Canal', tipo: 'select', op: [['', 'Todos os canais']].concat(((A.data.canais && A.data.canais.canais) || []).map(function (c) { return [c.id || c.slug, c.nome]; })), meia: true },
      { k: 'texto', rot: tipo === 'prompt' ? 'Texto do prompt' : 'Texto do template', tipo: 'textarea', linhas: 10, obrig: true, dica: tipo === 'prompt' ? 'Use {tema}, {canal}… para as partes que mudam.' : 'Ex.: estrutura da descrição, abertura do roteiro, CTA…' }
    ];
  }
  function canalNome(id) { var l = (A.data.canais && A.data.canais.canais) || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i].nome; return ''; }
  function render(params, mount) {
    mount.innerHTML = '<div class="page-bar"><div><h1 class="page-title">Prompts e templates</h1><p class="caption">Guarde o que funciona e copie com um toque.</p></div><button type="button" class="btn btn-primary btn-sm" data-novo>+ Novo</button></div>' +
      '<div class="pr-barra"><div class="tabs" role="tablist"><button type="button" role="tab" data-aba="prompt" aria-selected="' + (aba === 'prompt') + '">Prompts</button><button type="button" role="tab" data-aba="template" aria-selected="' + (aba === 'template') + '">Templates</button></div>' +
      '<input class="input pr-busca" type="search" placeholder="Buscar" value="' + esc(busca) + '" aria-label="Buscar"></div>' +
      '<div class="pr-corpo mt-4"><p class="caption">Carregando…</p></div><dialog class="dlg" id="pr-dlg"></dialog>';
    var corpo = mount.querySelector('.pr-corpo'), dlg = mount.querySelector('#pr-dlg'), itens = [];
    function pintar() {
      var q = busca.toLowerCase();
      var l = itens.filter(function (it) { var d = it.dados || {}; return !q || (String(d.titulo) + ' ' + String(d.texto)).toLowerCase().indexOf(q) >= 0; });
      if (!itens.length) { corpo.innerHTML = '<div class="empty-state"><h3>Nenhum ' + (aba === 'prompt' ? 'prompt' : 'template') + ' salvo</h3><p>Clique em <b>+ Novo</b> para guardar o primeiro.</p></div>'; return; }
      if (!l.length) { corpo.innerHTML = '<p class="caption">Nada encontrado para “' + esc(busca) + '”.</p>'; return; }
      corpo.innerHTML = '<div class="pr-grid">' + l.map(function (it) {
        var d = it.dados || {};
        return '<article class="pr-card"><div class="pr-tags"><span>' + esc(NOME_CAT[d.categoria] || 'Outro') + '</span>' + (d.canal ? '<span>' + esc(canalNome(d.canal) || d.canal) + '</span>' : '') + '</div>' +
          '<b>' + esc(d.titulo) + '</b><p>' + esc(String(d.texto || '').slice(0, 220)) + (String(d.texto || '').length > 220 ? '…' : '') + '</p>' +
          '<div class="pr-acoes"><button type="button" class="btn btn-secondary btn-sm" data-copiar="' + esc(it.id) + '">Copiar</button><button type="button" class="btn btn-ghost btn-sm" data-editar="' + esc(it.id) + '">Editar</button></div></article>';
      }).join('') + '</div>';
    }
    function carregar(forcar) { corpo.innerHTML = '<p class="caption">Carregando…</p>'; A.itens.listar(aba, forcar).then(function (l) { itens = l; pintar(); }).catch(function (e) { corpo.innerHTML = '<p class="caption">Não consegui carregar (' + esc(e.message) + ').</p>'; }); }
    function achar(id) { return itens.filter(function (x) { return x.id === id; })[0]; }
    function abrir(it) {
      A.itens.formulario(dlg, it ? 'Editar' : (aba === 'prompt' ? 'Novo prompt' : 'Novo template'), aba === 'prompt' ? 'Prompts' : 'Templates', campos(aba), it ? it.dados : { categoria: 'roteiro', canal: '' },
        function (d) { return A.itens.salvar(aba, d, it && it.id).then(function () { carregar(true); }); },
        it ? function () { return A.itens.remover(aba, it.id).then(function () { carregar(true); }); } : null);
    }
    mount.querySelector('[data-novo]').onclick = function () { abrir(null); };
    mount.querySelectorAll('[data-aba]').forEach(function (b) { b.onclick = function () { aba = b.getAttribute('data-aba'); mount.querySelectorAll('[data-aba]').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); }); carregar(false); }; });
    mount.querySelector('.pr-busca').oninput = function (e) { busca = e.target.value; pintar(); };
    corpo.addEventListener('click', function (ev) {
      var c = ev.target.closest('[data-copiar]'), e = ev.target.closest('[data-editar]');
      if (c) { var it = achar(c.getAttribute('data-copiar')); if (it) A.itens.copiar(it.dados.texto || '', c); }
      if (e) { var it2 = achar(e.getAttribute('data-editar')); if (it2) abrir(it2); }
    });
    carregar(false);
  }
  A.registerPage({ id: 'prompts', rota: '/prompts', titulo: 'Prompts e templates', data: ['canais'], render: render });
})();

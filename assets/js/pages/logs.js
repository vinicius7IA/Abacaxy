/* logs.js · #/logs · Tudo o que aconteceu, numa lista só: ações do painel, chamadas do MCP, mudanças de etapa
   dos vídeos, reuniões, segurança e clientes. Lê do servidor (POST /api/acao {acao:'logs'}), mais recente primeiro.
   Nenhuma chave, token ou senha passa por aqui. */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var esc = A.utils.escapeHtml;
  var FONTES = [
    ['', 'Tudo'], ['atividade', 'Painel e agentes'], ['mcp', 'Chamadas do MCP'], ['video', 'Vídeos'],
    ['reuniao', 'Reuniões'], ['seguranca', 'Segurança'], ['cliente', 'Clientes']
  ];
  var ROT = {}; FONTES.forEach(function (f) { ROT[f[0]] = f[1]; });
  var FUSO = 'America/Bahia';

  function hora(iso) { return new Date(iso).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
  function dia(iso) {
    var d = new Date(iso), hoje = new Date(), ontem = new Date(Date.now() - 864e5);
    var f = function (x) { return x.toLocaleDateString('pt-BR', { timeZone: FUSO }); };
    return f(d) === f(hoje) ? 'Hoje' : f(d) === f(ontem) ? 'Ontem' : d.toLocaleDateString('pt-BR', { timeZone: FUSO, weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function render(params, mount) {
    if (A.modoAdmin && !A.modoAdmin()) { mount.innerHTML = '<div class="page-head"><h1 class="page-title">Logs</h1><p>Os logs aparecem só no modo administrador. Ligue a chave <b>Modo administrador</b> na barra lateral.</p></div>'; return; }
    var fonte = '', q = '', itens = [], fim = false, carregando = false, totais = null, timer = null;

    mount.innerHTML = '<div class="page-head lg-head"><div><h1 class="page-title">Logs</h1>' +
      '<p>Tudo o que aconteceu na operação, do mais recente para o mais antigo: quem fez, o quê e quando.</p></div></div>' +
      '<div class="lg-barra"><div class="lg-fontes" role="group" aria-label="Filtrar por origem">' +
      FONTES.map(function (f, i) { return '<button type="button" class="agx-f' + (i ? '' : ' on') + '" data-fonte="' + f[0] + '" aria-pressed="' + (!i) + '">' + f[1] + ' <b data-tot="' + (f[0] || 'tudo') + '"></b></button>'; }).join('') +
      '</div><input class="input agx-busca" type="search" placeholder="Buscar (agente, vídeo, ação)" aria-label="Buscar nos logs"></div>' +
      '<div id="lg-lista" class="lg-lista"></div>' +
      '<div class="lg-pe"><button type="button" class="btn btn-secondary btn-sm" id="lg-mais" hidden>Carregar mais</button><span class="caption" id="lg-st"></span></div>';

    var lista = mount.querySelector('#lg-lista'), mais = mount.querySelector('#lg-mais'), st = mount.querySelector('#lg-st');

    function pintarTotais() {
      if (!totais) return;
      var soma = 0;
      Object.keys(totais).forEach(function (k) { soma += Number(totais[k]) || 0; var el = mount.querySelector('[data-tot="' + k + '"]'); if (el) el.textContent = Number(totais[k]).toLocaleString('pt-BR'); });
      var t = mount.querySelector('[data-tot="tudo"]'); if (t) t.textContent = soma.toLocaleString('pt-BR');
    }
    function pintar() {
      if (!itens.length) {
        lista.innerHTML = carregando ? '<div class="skeleton skeleton-text"></div>' : '<div class="card"><div class="empty-state"><h3>Nenhum registro</h3><p>' + (q ? 'Nada encontrado para “' + esc(q) + '”.' : 'Ainda não há registros nesta origem.') + '</p></div></div>';
        return;
      }
      var html = '', diaAtual = '';
      itens.forEach(function (it) {
        var d = dia(it.quando);
        if (d !== diaAtual) { if (diaAtual) html += '</ol>'; html += '<h2 class="lg-dia">' + esc(d.charAt(0).toUpperCase() + d.slice(1)) + '</h2><ol class="lg-ol">'; diaAtual = d; }
        html += '<li class="lg-it f-' + esc(it.fonte) + '"><span class="lg-h num">' + hora(it.quando) + '</span>' +
          '<span class="lg-f">' + esc(ROT[it.fonte] || it.fonte) + '</span>' +
          '<span class="lg-t"><b>' + esc(it.ator || '—') + '</b> ' + esc(it.texto || it.acao || '') + '</span></li>';
      });
      lista.innerHTML = html + '</ol>';
    }
    function carregar(novo) {
      if (carregando) return;
      carregando = true; st.textContent = 'Carregando…';
      if (novo) { itens = []; fim = false; pintar(); }
      var antes = !novo && itens.length ? itens[itens.length - 1].quando : null;
      A.api('/api/acao', { acao: 'logs', fonte: fonte, q: q, antes: antes }).then(function (j) {
        var novos = (j && j.itens) || [];
        itens = itens.concat(novos); fim = novos.length < 60;
        if (j && j.totais) { totais = j.totais; pintarTotais(); }
        st.textContent = itens.length ? itens.length + ' registros na tela' : '';
      }).catch(function (e) { st.textContent = 'Não consegui ler os logs: ' + e.message; }).then(function () {
        carregando = false; mais.hidden = fim || !itens.length; pintar();
      });
    }
    mount.querySelectorAll('[data-fonte]').forEach(function (b) {
      b.addEventListener('click', function () {
        mount.querySelectorAll('[data-fonte]').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
        b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); fonte = b.getAttribute('data-fonte'); carregar(true);
      });
    });
    mount.querySelector('.agx-busca').addEventListener('input', function (e) {
      clearTimeout(timer); var v = e.target.value.trim();
      timer = setTimeout(function () { q = v; carregar(true); }, 350);
    });
    mais.addEventListener('click', function () { carregar(false); });
    carregar(true);
  }

  A.registerPage({ id: 'logs', rota: '/logs', titulo: 'Logs', data: [], render: render });
})();

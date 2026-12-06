/* conta.js — #/conta · Conta, workspace e configurações. Preferências locais (localStorage); nada sensível. */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var esc = A.utils.escapeHtml;
  function get(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function render(params, mount) {
    var canais = (A.data.canais && A.data.canais.canais) || [];
    var ints = (A.data.integracoes && A.data.integracoes.integracoes) || [];
    var origem = A.origem === 'supabase';
    mount.innerHTML = '<div class="page-bar"><h1 class="page-title">Conta e configurações</h1></div>' +
      '<div class="grid grid-2"><div class="card"><div class="card-head"><h3 class="card-title">Conta ativa</h3></div>' +
      '<div class="user-card" style="margin-bottom:14px"><img src="assets/img/caxy/caxy-cabeca.webp" alt=""><div><div class="u-name">Vinícius</div><div class="u-sub">Workspace · ' + canais.length + ' canais</div></div></div>' +
      '<label class="caption" for="c-ws">Workspace</label><select class="select" id="c-ws"><option>Canais dark — Vinícius</option></select><p class="caption mt-2">Várias contas e workspaces chegam com o login por usuário (Supabase Auth). Hoje o acesso é por senha única validada no servidor.</p></div>' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Preferências</h3></div>' +
      '<label class="caption" for="c-tz">Fuso horário</label><select class="select" id="c-tz"><option>America/Bahia (UTC−3)</option><option>America/Sao_Paulo (UTC−3)</option></select>' +
      '<label class="caption mt-3" for="c-drive" style="display:block">Pasta do Google Drive (fotos e vídeos do Caxy)</label><input class="input" id="c-drive" placeholder="https://drive.google.com/drive/folders/…" value="' + esc(get('abacaxy_drive', '')) + '"><button class="btn btn-primary btn-sm mt-2" id="c-save" type="button">Salvar</button> <span class="caption" id="c-ok"></span></div>' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Dados</h3></div><div class="status-row"><span class="' + (origem ? 'dot-live' : 'dot-off') + '"></span>' + (origem ? 'Banco Supabase conectado' : 'Modo estático (JSON do repositório)') + '</div><div class="status-row"><span class="dot-off"></span>Login por usuário: pendente</div><p class="caption mt-2">Senha e tokens ficam só nas variáveis de ambiente da Vercel — nunca no navegador.</p></div>' +
      '<div class="card"><div class="card-head"><h3 class="card-title">Contas conectadas</h3><a class="card-action" href="#/integracoes">Integrações →</a></div>' +
      ints.slice(0, 6).map(function (i) { return '<div class="status-row"><span class="' + (i.status === 'conectada' ? 'dot-live' : 'dot-off') + '"></span><b>' + esc(i.nome) + '</b><span class="secondary" style="margin-left:auto">' + esc(i.conta || 'sem conta') + '</span></div>'; }).join('') + '</div></div>';
    mount.querySelector('#c-save').addEventListener('click', function () { set('abacaxy_drive', mount.querySelector('#c-drive').value.trim()); mount.querySelector('#c-ok').textContent = 'Salvo neste navegador.'; });
  }
  A.registerPage({ id: 'conta', rota: '/conta', titulo: 'Conta e configurações', data: ['canais', 'integracoes', 'meta'], render: render });
})();

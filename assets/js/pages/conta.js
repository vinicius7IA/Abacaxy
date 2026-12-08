/* conta.js — #/conta · Conta, acesso por e-mail, equipe e preferências. Nenhum segredo passa por aqui:
   a senha vai direto para o servidor, que guarda só o código cifrado (scrypt). */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var esc = A.utils.escapeHtml;
  function get(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function cartaoAcesso(eu) {
    if (!eu) return '<div class="card"><div class="card-head"><h3 class="card-title">Seu acesso</h3></div><p class="secondary">Carregando…</p></div>';
    if (!eu.por_email) {
      return '<div class="card acesso-card alerta"><div class="card-head"><h3 class="card-title">Crie o seu acesso por e-mail</h3></div>' +
        '<p class="secondary">Hoje o painel ainda entra com a senha única antiga. Crie o seu acesso com e-mail e uma senha só sua: <b>na mesma hora a senha antiga deixa de funcionar</b> em todos os aparelhos.</p>' +
        '<form id="ac-form" class="acesso-form" autocomplete="on">' +
        '<label class="caption" for="ac-nome">Seu nome</label><input class="input" id="ac-nome" autocomplete="name" required value="' + esc(eu.nome || '') + '">' +
        '<label class="caption" for="ac-email">E-mail</label><input class="input" id="ac-email" type="email" autocomplete="username" required>' +
        '<label class="caption" for="ac-senha">Senha nova (10+ caracteres, letras e números)</label><input class="input" id="ac-senha" type="password" autocomplete="new-password" minlength="10" required>' +
        '<label class="caption" for="ac-senha2">Repita a senha</label><input class="input" id="ac-senha2" type="password" autocomplete="new-password" minlength="10" required>' +
        '<button class="btn btn-primary mt-3" type="submit">Criar meu acesso</button><p class="caption mt-2" id="ac-msg" role="status"></p></form></div>';
    }
    return '<div class="card acesso-card"><div class="card-head"><h3 class="card-title">Seu acesso</h3><button class="btn btn-ghost btn-sm" type="button" id="ac-sair">Sair</button></div>' +
      '<div class="status-row"><span class="dot-live"></span>Entrando por e-mail e senha · ' + (eu.papel === 'dono' ? 'dono' : 'equipe') + '</div>' +
      '<details class="mt-3"><summary>Trocar a senha</summary><form id="ts-form" class="acesso-form">' +
      '<label class="caption" for="ts-atual">Senha atual</label><input class="input" id="ts-atual" type="password" autocomplete="current-password" required>' +
      '<label class="caption" for="ts-nova">Senha nova</label><input class="input" id="ts-nova" type="password" autocomplete="new-password" minlength="10" required>' +
      '<button class="btn btn-primary btn-sm mt-2" type="submit">Trocar</button><p class="caption mt-2" id="ts-msg" role="status"></p></form></details>' +
      (eu.papel === 'dono' ? '<details class="mt-3"><summary>Equipe com acesso (' + ((eu.equipe || []).length) + ')</summary>' +
        (eu.equipe || []).map(function (u) { return '<div class="status-row"><b>' + esc(u.nome || '') + '</b><span class="secondary" style="margin-left:auto">' + esc(u.email) + ' · ' + esc(u.papel) + '</span></div>'; }).join('') +
        '<form id="eq-form" class="acesso-form"><p class="caption">Novo acesso para alguém da equipe</p>' +
        '<input class="input" id="eq-nome" placeholder="Nome" required><input class="input" id="eq-email" type="email" placeholder="E-mail" required>' +
        '<input class="input" id="eq-senha" type="password" placeholder="Senha inicial (10+ caracteres)" autocomplete="new-password" minlength="10" required>' +
        '<button class="btn btn-ghost btn-sm mt-2" type="submit">Criar acesso</button><p class="caption mt-2" id="eq-msg" role="status"></p></form></details>' : '') +
      '</div>';
  }

  function render(params, mount) {
    var canais = (A.data.canais && A.data.canais.canais) || [];
    var ints = (A.data.integracoes && A.data.integracoes.integracoes) || [];
    var eu = null;
    function pintar() {
      mount.innerHTML = '<div class="page-bar"><h1 class="page-title">Conta e configurações</h1></div>' +
        '<div class="grid grid-2">' + cartaoAcesso(eu) +
        '<div class="card"><div class="card-head"><h3 class="card-title">Preferências</h3></div>' +
        '<label class="caption" for="c-tz">Fuso horário</label><select class="select" id="c-tz"><option>America/Bahia (UTC−3)</option><option>America/Sao_Paulo (UTC−3)</option></select>' +
        '<label class="caption mt-3" for="c-drive" style="display:block">Pasta do Google Drive (fotos e vídeos do Caxy)</label><input class="input" id="c-drive" placeholder="https://drive.google.com/drive/folders/…" value="' + esc(get('abacaxy_drive', '')) + '"><button class="btn btn-primary btn-sm mt-2" id="c-save" type="button">Salvar</button> <span class="caption" id="c-ok"></span></div>' +
        '<div class="card"><div class="card-head"><h3 class="card-title">Segurança</h3></div>' +
        '<div class="status-row"><span class="dot-live"></span>Login conferido no servidor, com limite de tentativas</div>' +
        '<div class="status-row"><span class="' + (eu && eu.por_email ? 'dot-live' : 'dot-off') + '"></span>' + (eu && eu.por_email ? 'Acesso individual por e-mail' : 'Ainda na senha única — crie o acesso por e-mail') + '</div>' +
        '<div class="status-row"><span class="dot-live"></span>Chaves e tokens só no servidor (Vercel)</div>' +
        '<p class="caption mt-2">' + canais.length + ' canais neste workspace.</p></div>' +
        '<div class="card"><div class="card-head"><h3 class="card-title">Contas conectadas</h3><a class="card-action" href="#/integracoes">Integrações →</a></div>' +
        ints.slice(0, 6).map(function (i) { return '<div class="status-row"><span class="' + (i.status === 'conectada' ? 'dot-live' : 'dot-off') + '"></span><b>' + esc(i.nome) + '</b><span class="secondary" style="margin-left:auto">' + esc(i.conta || 'sem conta') + '</span></div>'; }).join('') + '</div>' +
        '<div class="card"><div class="card-head"><h3 class="card-title">Links</h3></div><p><a href="/vendas.html" target="_blank" rel="noopener">Página de vendas</a></p><p><a href="/comecar.html" target="_blank" rel="noopener">Área do cliente (criar conta de cliente)</a></p></div>' +
        '</div>';
      ligar();
    }
    function msg(id, t, ok) { var el = mount.querySelector(id); if (el) { el.textContent = t; el.style.color = ok ? 'var(--brand, #A3E635)' : '#fca5a5'; } }
    function ligar() {
      mount.querySelector('#c-save').addEventListener('click', function () { set('abacaxy_drive', mount.querySelector('#c-drive').value.trim()); mount.querySelector('#c-ok').textContent = 'Salvo neste navegador.'; });
      var bs = mount.querySelector('#ac-sair'); if (bs) bs.addEventListener('click', function () { A.sair(); });
      var f = mount.querySelector('#ac-form');
      if (f) f.addEventListener('submit', function (e) {
        e.preventDefault();
        var s1 = mount.querySelector('#ac-senha').value, s2 = mount.querySelector('#ac-senha2').value;
        if (s1 !== s2) return msg('#ac-msg', 'As duas senhas não são iguais.');
        msg('#ac-msg', 'Criando…', true);
        A.api('/api/conta', { acao: 'criar_acesso', nome: mount.querySelector('#ac-nome').value, email: mount.querySelector('#ac-email').value, senha: s1 }).then(function (j) {
          if (j.token) { try { localStorage.setItem('abacaxy_token', j.token); } catch (err) {} }
          eu = null; pintar(); carregar();
        }).catch(function (err) { msg('#ac-msg', err.message); });
      });
      var t = mount.querySelector('#ts-form');
      if (t) t.addEventListener('submit', function (e) {
        e.preventDefault();
        A.api('/api/conta', { acao: 'trocar_senha', atual: mount.querySelector('#ts-atual').value, nova: mount.querySelector('#ts-nova').value })
          .then(function () { t.reset(); msg('#ts-msg', 'Senha trocada.', true); }).catch(function (err) { msg('#ts-msg', err.message); });
      });
      var q = mount.querySelector('#eq-form');
      if (q) q.addEventListener('submit', function (e) {
        e.preventDefault();
        A.api('/api/conta', { acao: 'criar_acesso', nome: mount.querySelector('#eq-nome').value, email: mount.querySelector('#eq-email').value, senha: mount.querySelector('#eq-senha').value })
          .then(function () { carregar(); }).catch(function (err) { msg('#eq-msg', err.message); });
      });
    }
    function carregar() { A.api('/api/conta', { acao: 'eu' }).then(function (j) { eu = j; pintar(); }).catch(function () { eu = { por_email: false, nome: '' }; pintar(); }); }
    pintar(); carregar();
  }
  A.registerPage({ id: 'conta', rota: '/conta', titulo: 'Conta e configurações', data: ['canais', 'integracoes', 'meta'], render: render });
})();

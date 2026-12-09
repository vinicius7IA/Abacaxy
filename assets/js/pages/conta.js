/* conta.js · #/conta (perfil, acesso e equipe) e #/configuracoes (modo administrador, contas, preferências, segurança). Nenhum segredo passa por aqui:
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
    return '<div class="acesso-card"><div class="card-head"><span></span><button class="btn btn-ghost btn-sm" type="button" id="ac-sair">Sair da conta</button></div>' +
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

  /* Seções em cascata: cada uma abre e fecha (a primeira já vem aberta). */
  function secao(id, titulo, sub, corpo, aberta) {
    return '<details class="cfg-sec" id="sec-' + id + '"' + (aberta ? ' open' : '') + '><summary><div><b>' + titulo + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div><span class="cfg-seta" aria-hidden="true"></span></summary><div class="cfg-corpo">' + corpo + '</div></details>';
  }

  function render(params, mount, tela) {
    tela = tela || 'conta';
    var canais = (A.data.canais && A.data.canais.canais) || [];
    var ints = (A.data.integracoes && A.data.integracoes.integracoes) || [];
    var eu = null;
    function pintar() {
      var dono = A.ehDono && A.ehDono();
      var adm = A.modoAdmin && A.modoAdmin();
      var foto = (eu && eu.foto) || 'assets/img/caxy/caxy-cabeca.webp';
      var perfil = '<div class="cfg-perfil"><img id="pf-img" src="' + esc(foto) + '" alt="Sua foto" width="84" height="84">' +
        '<div><b>' + esc((eu && eu.nome) || ((A.eu && A.eu.nome) || 'Seu perfil')) + '</b><small>' + esc((eu && eu.email) || '') + '</small>' +
        '<div class="cfg-botoes"><label class="btn btn-primary btn-sm" for="pf-arq">Trocar foto</label><input type="file" id="pf-arq" accept="image/*" hidden>' +
        ((eu && eu.foto) ? '<button class="btn btn-ghost btn-sm" type="button" id="pf-tirar">Tirar foto</button>' : '') + '</div><p class="caption" id="pf-msg" role="status"></p></div></div>';
      var modo = dono ? secao('modo', 'Modo administrador', adm ? 'Ligado: você vê todos os clientes' : 'Desligado: você vê só a sua operação',
        '<p class="secondary">No modo administrador aparece a área <b>Clientes e acessos</b>: todos os clientes, quem comprou, quem já entrou, o que cada um conectou e a redefinição de senha.</p>' +
        '<button class="btn ' + (adm ? 'btn-ghost' : 'btn-primary') + ' mt-2" type="button" id="cfg-modo">' + (adm ? 'Voltar para o modo usuário' : 'Ir para o painel de administrador') + '</button>', true) : '';
      var contas = ints.slice(0, 8).map(function (i) { return '<div class="status-row"><span class="' + (i.status === 'conectada' ? 'dot-live' : 'dot-off') + '"></span><b>' + esc(i.nome) + '</b><span class="secondary" style="margin-left:auto">' + esc(i.conta || 'sem conta') + '</span></div>'; }).join('') +
        '<a class="btn btn-ghost btn-sm mt-2" href="#/integracoes">Abrir Integrações</a>';
      var pref = '<label class="caption" for="c-tz">Fuso horário</label><select class="select" id="c-tz"><option>America/Bahia (UTC−3)</option><option>America/Sao_Paulo (UTC−3)</option></select>' +
        '<label class="caption mt-3" for="c-drive" style="display:block">Pasta do Google Drive (fotos e vídeos do Caxy)</label><input class="input" id="c-drive" placeholder="https://drive.google.com/drive/folders/…" value="' + esc(get('abacaxy_drive', '')) + '"><button class="btn btn-primary btn-sm mt-2" id="c-save" type="button">Salvar</button> <span class="caption" id="c-ok"></span>';
      var seg = '<div class="status-row"><span class="dot-live"></span>Login conferido no servidor, com limite de tentativas</div>' +
        '<div class="status-row"><span class="' + (eu && eu.por_email ? 'dot-live' : 'dot-off') + '"></span>' + (eu && eu.por_email ? 'Acesso individual por e-mail' : 'Ainda na senha única · crie o acesso por e-mail') + '</div>' +
        '<div class="status-row"><span class="dot-live"></span>Chaves e tokens só no servidor (Vercel)</div><p class="caption mt-2">' + canais.length + ' canais neste painel.</p>';
      var links = '<p><a href="/vendas.html" target="_blank" rel="noopener">Página de vendas</a></p><p><a href="/entrar" target="_blank" rel="noopener">Área do cliente (entrada dos compradores)</a></p><p><a href="/termos" target="_blank" rel="noopener">Termos de uso</a> · <a href="/privacidade" target="_blank" rel="noopener">Privacidade e LGPD</a></p>';
      mount.innerHTML = tela === 'conta'
        ? '<div class="page-bar"><h1 class="page-title">Conta</h1></div>' +
          '<div class="cfg-lista">' +
            secao('perfil', 'Perfil', 'Sua foto e seu nome', perfil, true) +
            secao('acesso', 'Acesso e senha', eu && eu.por_email ? 'Entrando por e-mail e senha' : '', cartaoAcesso(eu), true) +
          '</div>'
        : '<div class="page-bar"><h1 class="page-title">Configurações</h1></div>' +
          '<div class="cfg-lista">' +
            modo +
            secao('contas', 'Contas conectadas', ints.length + ' integrações', contas, !modo) +
            secao('pref', 'Preferências', 'Fuso horário e pasta do Drive', pref, false) +
            secao('seg', 'Segurança', '', seg, false) +
            secao('links', 'Links e documentos', '', links, false) +
          '</div>';
      ligar();
    }
    /* reduz a foto no navegador (quadrada, 160 px, JPEG) antes de enviar */
    function reduzir(arq) {
      return new Promise(function (ok, falha) {
        var fr = new FileReader();
        fr.onload = function () {
          var im = new Image();
          im.onload = function () {
            var L = 160, c = document.createElement('canvas'); c.width = L; c.height = L;
            var lado = Math.min(im.width, im.height), sx = (im.width - lado) / 2, sy = (im.height - lado) / 2;
            c.getContext('2d').drawImage(im, sx, sy, lado, lado, 0, 0, L, L);
            ok(c.toDataURL('image/jpeg', 0.82));
          };
          im.onerror = function () { falha(new Error('Não consegui ler essa imagem.')); };
          im.src = fr.result;
        };
        fr.onerror = function () { falha(new Error('Não consegui ler o arquivo.')); };
        fr.readAsDataURL(arq);
      });
    }
    function salvarFoto(dataUrl) {
      msg('#pf-msg', 'Salvando…', true);
      return A.api('/api/conta', { acao: 'foto', foto: dataUrl }).then(function () {
        if (eu) eu.foto = dataUrl; var u = document.getElementById('u-foto'); if (u) u.src = dataUrl || 'assets/img/caxy/caxy-cabeca.webp';
        pintar(); msg('#pf-msg', dataUrl ? 'Foto salva.' : 'Foto removida.', true);
      }).catch(function (err) { msg('#pf-msg', err.message); });
    }
    function msg(id, t, ok) { var el = mount.querySelector(id); if (el) { el.textContent = t; el.style.color = ok ? 'var(--brand, #A3E635)' : '#fca5a5'; } }
    function ligar() {
      var arq = mount.querySelector('#pf-arq');
      if (arq) arq.addEventListener('change', function () { var f = arq.files && arq.files[0]; if (!f) return; reduzir(f).then(salvarFoto).catch(function (err) { msg('#pf-msg', err.message); }); });
      var tira = mount.querySelector('#pf-tirar'); if (tira) tira.addEventListener('click', function () { salvarFoto(''); });
      var bm = mount.querySelector('#cfg-modo');
      if (bm) bm.addEventListener('click', function () { try { localStorage.setItem('abacaxy_modo', A.modoAdmin() ? 'usuario' : 'admin'); } catch (e) {} A.aplicarModo(true); });
      var cs = mount.querySelector('#c-save'); if (cs) cs.addEventListener('click', function () { set('abacaxy_drive', mount.querySelector('#c-drive').value.trim()); mount.querySelector('#c-ok').textContent = 'Salvo neste navegador.'; });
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
  A.registerPage({ id: 'conta', rota: '/conta', titulo: 'Conta', data: ['canais', 'integracoes', 'meta'], render: function (p, m) { render(p, m, 'conta'); } });
  A.registerPage({ id: 'configuracoes', rota: '/configuracoes', titulo: 'Configurações', data: ['canais', 'integracoes', 'meta'], render: function (p, m) { render(p, m, 'config'); } });
})();

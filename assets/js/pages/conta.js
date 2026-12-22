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
        (eu.equipe || []).map(function (u) { return '<div class="status-row"><b>' + esc(u.nome || '') + '</b><span class="secondary" data-estilo="margin-left:auto">' + esc(u.email) + ' · ' + esc(u.papel) + '</span></div>'; }).join('') +
        '<form id="eq-form" class="acesso-form"><p class="caption">Novo acesso para alguém da equipe</p>' +
        '<input class="input" id="eq-nome" placeholder="Nome" required><input class="input" id="eq-email" type="email" placeholder="E-mail" required>' +
        '<input class="input" id="eq-senha" type="password" placeholder="Senha inicial (10+ caracteres)" autocomplete="new-password" minlength="10" required>' +
        '<button class="btn btn-ghost btn-sm mt-2" type="submit">Criar acesso</button><p class="caption mt-2" id="eq-msg" role="status"></p></form></details>' : '') +
      '</div>';
  }

  /* Seções em cascata: cada uma abre e fecha (a primeira já vem aberta). */
  /* ---------- Notificações no celular (Web Push) ---------- */
  var TIPOS = [
    ['venda', 'Venda', 'Cada venda nova ou receita recebida'],
    ['comissao', 'Comissão', 'Afiliados, Shopee, Amazon e Hotmart'],
    ['postado', 'Postado', 'Quando um vídeo vai ao ar'],
    ['revisao', 'Revisão', 'Vídeo pronto para você revisar'],
    ['novo_tema', 'Novo tema encontrado', 'Pauta nova entrou na produção']
  ];
  var ICO = {
    venda: '<path d="M3 7h18v10H3z"/><circle cx="12" cy="12" r="2.5"/>',
    comissao: '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
    postado: '<path d="M4 6h16v12H4z"/><path d="m10 9 5 3-5 3z"/>',
    revisao: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    novo_tema: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.4 1 2.5h6c0-1.1.3-1.8 1-2.5A6 6 0 0 0 12 3z"/>'
  };
  function ehIOS() { var n = navigator; return /iP(hone|ad|od)/.test(n.userAgent) || (n.platform === 'MacIntel' && n.maxTouchPoints > 1); }
  function instalado() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function pushSuportado() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext; }
  function chaveBytes(b) { var s = atob(b.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b.length + 3) % 4)); var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function nomeAparelho() { var u = navigator.userAgent; return (/iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || ehIOS() ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Navegador') + (/Edg\//.test(u) ? ' · Edge' : /Chrome\//.test(u) ? ' · Chrome' : /Firefox\//.test(u) ? ' · Firefox' : /Safari\//.test(u) ? ' · Safari' : ''); }

  function cartaoAvisos(st) {
    var linhas = TIPOS.map(function (t) {
      var on = st.ligado && st.tipos.indexOf(t[0]) >= 0;
      return '<label class="av-tipo' + (st.ligado ? '' : ' av-off') + '"><span class="av-ic" aria-hidden="true"><svg viewBox="0 0 24 24">' + ICO[t[0]] + '</svg></span>' +
        '<span class="av-txt"><b>' + t[1] + '</b><small>' + t[2] + '</small></span>' +
        '<input type="checkbox" class="av-chk" data-tipo="' + t[0] + '"' + (on ? ' checked' : '') + (st.ligado ? '' : ' disabled') + '><span class="av-sw" aria-hidden="true"></span></label>';
    }).join('');
    var topo;
    if (st.fase === 'carregando') topo = '<p class="secondary">Verificando este aparelho…</p>';
    else if (st.fase === 'sem_servidor') topo = '<div class="av-aviso">Os avisos ainda não foram ativados no servidor. Status: não disponível.</div>';
    else if (st.fase === 'instalar') topo = '<div class="av-instalar"><b>No iPhone, os avisos funcionam com o Abacaxy na Tela de Início</b>' +
      '<ol><li>Toque em <span class="av-share" aria-label="Compartilhar"><svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 11v9h14v-9"/></svg></span> <b>Compartilhar</b> no Safari</li><li>Escolha <b>Adicionar à Tela de Início</b></li><li>Abra o Abacaxy pelo ícone e volte aqui</li></ol><small>Precisa do iOS 16.4 ou mais novo.</small></div>';
    else if (st.fase === 'sem_suporte') topo = '<div class="av-aviso">Este navegador não aceita avisos. Use o Chrome no Android ou no computador, ou o Safari no iPhone com o app na Tela de Início.</div>';
    else if (st.fase === 'bloqueado') topo = '<div class="av-aviso">Os avisos estão bloqueados para o Abacaxy neste aparelho. ' + (ehIOS() ? 'Libere em Ajustes → Notificações → Abacaxy.' : 'Libere no cadeado ao lado do endereço → Notificações → Permitir.') + '</div>';
    else topo = '<div class="av-mestre"><div><b>' + (st.ligado ? 'Ligadas neste aparelho' : 'Receber avisos neste aparelho') + '</b><small>' + esc(nomeAparelho()) + '</small></div>' +
      '<button type="button" class="btn ' + (st.ligado ? 'btn-ghost' : 'btn-primary') + ' btn-sm" id="av-ligar"' + (st.ocupado ? ' disabled' : '') + '>' + (st.ocupado ? 'Aguarde…' : st.ligado ? 'Desligar' : 'Ligar avisos') + '</button></div>';
    var podeTipos = st.fase === 'pronto';
    return topo + (podeTipos ? '<div class="av-lista">' + linhas + '</div>' +
      (st.ligado ? '<button type="button" class="btn btn-ghost btn-sm mt-2" id="av-teste">Enviar aviso de teste</button>' : '') : '') +
      '<p class="caption" id="av-msg" role="status"></p>';
  }

  var AV = { st: { fase: 'carregando', ligado: false, tipos: TIPOS.map(function (t) { return t[0]; }) }, chave: null, sub: null, pintar: function () {}, iniciado: false };

  function secao(id, titulo, sub, corpo, aberta) {
    return '<details class="cfg-sec" id="sec-' + id + '"' + (aberta ? ' open' : '') + '><summary><div><b>' + titulo + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div><span class="cfg-seta" aria-hidden="true"></span></summary><div class="cfg-corpo">' + corpo + '</div></details>';
  }

  function render(params, mount, tela) {
    tela = tela || 'conta';
    var canais = (A.data.canais && A.data.canais.canais) || [];
    var ints = (A.data.integracoes && A.data.integracoes.integracoes) || [];
    var eu = null;
    var av = AV.st; /* estado dos avisos vive fora da tela: re-render não volta para "Verificando" */
    function avPintarAqui(texto, ok) {
      var c = mount.querySelector('#av-corpo'); if (!c) return;
      c.innerHTML = cartaoAvisos(av); avLigar();
      var sm = mount.querySelector('#sec-avisos summary small'); if (sm) sm.textContent = av.ligado ? 'Ligadas neste aparelho' : 'Venda, comissão, postado, revisão e novo tema';
      if (texto) msg('#av-msg', texto, ok);
    }
    AV.pintar = avPintarAqui;
    function avCarregar() {
      if (!pushSuportado()) { av.fase = ehIOS() && !instalado() ? 'instalar' : 'sem_suporte'; return AV.pintar(); }
      A.api('/api/conta', { acao: 'push_chave' }).then(function (j) {
        if (!j || !j.configurado || !j.chave) { av.fase = 'sem_servidor'; return AV.pintar(); }
        AV.chave = j.chave;
        if (Notification.permission === 'denied') { av.fase = 'bloqueado'; return AV.pintar(); }
        return navigator.serviceWorker.register('/sw.js').then(function () { return navigator.serviceWorker.ready; })
          .then(function (reg) { return reg.pushManager.getSubscription(); })
          .then(function (sub) {
            AV.sub = sub; av.fase = 'pronto'; av.ligado = false;
            if (!sub) return AV.pintar();
            return A.api('/api/conta', { acao: 'push_ver', inscricao: sub.toJSON() }).then(function (r) {
              if (r && r.tipos) { av.ligado = true; av.tipos = r.tipos; AV.pintar(); }
              else return avSalvar(true); /* inscrito no navegador mas não no servidor: refaz */
            });
          });
      }).catch(function () { av.fase = 'sem_servidor'; AV.pintar(); });
    }
    function avSalvar(silencioso) {
      return A.api('/api/conta', { acao: 'push_inscrever', inscricao: AV.sub.toJSON(), tipos: av.tipos, aparelho: nomeAparelho() })
        .then(function () { av.ligado = true; AV.pintar(silencioso ? '' : 'Preferências salvas.', true); });
    }
    function avAtivar() {
      av.ocupado = true; AV.pintar();
      Notification.requestPermission().then(function (p) {
        if (p !== 'granted') { av.ocupado = false; av.fase = p === 'denied' ? 'bloqueado' : 'pronto'; return AV.pintar(p === 'denied' ? '' : 'Permissão não concedida.'); }
        return navigator.serviceWorker.ready.then(function (reg) {
          return reg.pushManager.getSubscription().then(function (s0) { return s0 || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBytes(AV.chave) }); });
        }).then(function (sub) {
          AV.sub = sub;
          return A.api('/api/conta', { acao: 'push_inscrever', inscricao: sub.toJSON(), tipos: av.tipos, aparelho: nomeAparelho() });
        }).then(function () {
          av.ocupado = false; av.ligado = true; AV.pintar('Pronto! Mandamos um aviso de teste.', true);
          return A.api('/api/conta', { acao: 'push_teste', inscricao: AV.sub.toJSON() });
        });
      }).catch(function (err) { av.ocupado = false; AV.pintar((err && err.message) || 'Não consegui ligar os avisos.'); });
    }
    function avDesligar() {
      av.ocupado = true; AV.pintar();
      var sub = AV.sub, json = sub && sub.toJSON();
      A.api('/api/conta', { acao: 'push_remover', inscricao: json }).catch(function () {})
        .then(function () { return sub ? sub.unsubscribe() : true; })
        .then(function () { AV.sub = null; av.ocupado = false; av.ligado = false; AV.pintar('Avisos desligados neste aparelho.', true); })
        .catch(function () { av.ocupado = false; AV.pintar('Não consegui desligar agora.'); });
    }
    function avLigar() {
      var b = mount.querySelector('#av-ligar'); if (b) b.addEventListener('click', function () { if (av.ligado) avDesligar(); else avAtivar(); });
      var t = mount.querySelector('#av-teste');
      if (t) t.addEventListener('click', function () {
        t.disabled = true; msg('#av-msg', 'Enviando…', true);
        A.api('/api/conta', { acao: 'push_teste', inscricao: AV.sub.toJSON() })
          .then(function (r) { msg('#av-msg', r && r.enviados ? 'Aviso enviado. Confira a tela do aparelho.' : 'O aviso entrou na fila e chega em instantes.', true); })
          .catch(function (err) { msg('#av-msg', err.message); }).then(function () { t.disabled = false; });
      });
      Array.prototype.forEach.call(mount.querySelectorAll('.av-chk'), function (c) {
        c.addEventListener('change', function () {
          av.tipos = Array.prototype.filter.call(mount.querySelectorAll('.av-chk'), function (x) { return x.checked; }).map(function (x) { return x.getAttribute('data-tipo'); });
          avSalvar().catch(function (err) { msg('#av-msg', err.message); });
        });
      });
    }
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
      var contas = ints.slice(0, 8).map(function (i) { return '<div class="status-row"><span class="' + (i.status === 'conectada' ? 'dot-live' : 'dot-off') + '"></span><b>' + esc(i.nome) + '</b><span class="secondary" data-estilo="margin-left:auto">' + esc(i.conta || 'sem conta') + '</span></div>'; }).join('') +
        '<a class="btn btn-ghost btn-sm mt-2" href="#/integracoes">Abrir Integrações</a>';
      var pref = '<label class="caption" for="c-tz">Fuso horário</label><select class="select" id="c-tz"><option>America/Bahia (UTC−3)</option><option>America/Sao_Paulo (UTC−3)</option></select>' +
        '<label class="caption mt-3" for="c-drive" data-estilo="display:block">Pasta do Google Drive (fotos e vídeos do Caxy)</label><input class="input" id="c-drive" placeholder="https://drive.google.com/drive/folders/…" value="' + esc(get('abacaxy_drive', '')) + '"><button class="btn btn-primary btn-sm mt-2" id="c-save" type="button">Salvar</button> <span class="caption" id="c-ok"></span>';
      var seg = '<div class="status-row"><span class="dot-live"></span>Login conferido no servidor, com limite de tentativas</div>' +
        '<div class="status-row"><span class="' + (eu && eu.por_email ? 'dot-live' : 'dot-off') + '"></span>' + (eu && eu.por_email ? 'Acesso individual por e-mail' : 'Ainda na senha única · crie o acesso por e-mail') + '</div>' +
        '<div class="status-row"><span class="dot-live"></span>Chaves e tokens só no servidor (Vercel)</div><p class="caption mt-2">' + canais.length + ' canais neste painel.</p>';
      var links = '<p><a href="/vendas" target="_blank" rel="noopener">Página de vendas</a></p><p><a href="/entrar" target="_blank" rel="noopener">Área do cliente (entrada dos compradores)</a></p><p><a href="/termos" target="_blank" rel="noopener">Termos de uso</a> · <a href="/privacidade" target="_blank" rel="noopener">Privacidade e LGPD</a></p>';
      mount.innerHTML = tela === 'conta'
        ? '<div class="page-bar"><h1 class="page-title">Conta</h1></div>' +
          '<div class="cfg-lista">' +
            secao('perfil', 'Perfil', 'Sua foto e seu nome', perfil, true) +
            secao('avisos', 'Notificações', 'Venda, comissão, postado, revisão e novo tema', '<div id="av-corpo">' + cartaoAvisos(av) + '</div>', true) +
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
      if (tela === 'conta') avLigar();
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
    if (tela === 'conta' && !AV.iniciado) { AV.iniciado = true; setTimeout(avCarregar, 0); }
    function carregar() { A.api('/api/conta', { acao: 'eu' }).then(function (j) { eu = j; pintar(); }).catch(function () { eu = { por_email: false, nome: '' }; pintar(); }); }
    pintar(); carregar();
  }
  A.registerPage({ id: 'conta', rota: '/conta', titulo: 'Conta', data: ['canais', 'integracoes', 'meta'], render: function (p, m) { render(p, m, 'conta'); } });
  A.registerPage({ id: 'configuracoes', rota: '/configuracoes', titulo: 'Configurações', data: ['canais', 'integracoes', 'meta'], render: function (p, m) { render(p, m, 'config'); } });
})();

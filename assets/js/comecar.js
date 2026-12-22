/* Área do cliente: onboarding em 9 passos + linha de produção + escritório + assistente.
   Tudo o que aparece vem do servidor (/api/cliente). Nenhuma chave ou token fica salvo na tela. */
(function () {
  'use strict';
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }).replace(/\s+—\s+/g, ' · '); };
  var KEY = 'abacaxy_cliente';
  var TOKEN = ''; try { TOKEN = localStorage.getItem(KEY) || ''; } catch (e) {}
  var EST = null, PASSO = null, SUJO = false, LINK = null, TEMAS = null, CHAT = [], ocupado = false, timer = null;

  var STATUS = { na_fila: 'na fila', fazendo: 'fazendo', pronto: 'pronto', aguardando_agente: 'esperando o agente do Muse', aguardando_aprovacao: 'aguardando sua aprovação', aguardando_horario: 'aguardando o horário', travado: 'travado', pulado: 'não se aplica' };
  var QUEM = { muse: 'seu Muse', agente: 'agente do seu Muse', servidor: 'Abacaxy', cliente: 'você' };

  function toast(t, ms) { var el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { el.hidden = true; }, ms || 3500); }
  function api(acao, dados) {
    return fetch('/api/cliente', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(Object.assign({ acao: acao }, dados || {})) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.status === 401) { sair(true); throw new Error('Sua sessão terminou. Entre de novo.'); }
          if (r.status === 403 && j.erro === 'trocar_senha') { $('#app').hidden = true; mostrarEntrada('trocar'); throw new Error(''); }
          if (!r.ok) throw new Error(j.erro || 'Não deu certo agora. Tente de novo.');
          return j;
        });
      }, function () { throw new Error('Sem conexão com o servidor.'); });
  }
  function guardar(t) { TOKEN = t || ''; try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch (e) {} }
  function sair(silencio) { guardar(''); EST = null; clearTimeout(timer); $('#app').hidden = true; if (window.ABX_QUIZ) ABX_QUIZ.esconder(); $('#topo-dir').hidden = true; $('#assist-btn').hidden = true; $('#assist').hidden = true; mostrarEntrada(true); if (!silencio) toast('Você saiu.'); }

  // ---------- Entrada ----------
  // Não existe cadastro aberto: o comprador entra com o e-mail da compra + código/senha temporária individual e cria a própria senha.
  function mostrarEntrada(modo) {
    modo = modo === true || !modo ? 'entrar' : modo;
    $('#entrada').hidden = false;
    $('#f-entrar').hidden = modo !== 'entrar'; $('#esqueci').hidden = modo !== 'esqueci'; $('#f-trocar').hidden = modo !== 'trocar';
    $('#entrada-titulo').textContent = modo === 'trocar' ? 'Crie sua senha' : modo === 'esqueci' ? 'Esqueci a senha' : 'Entrar';
    $('#entrada-sub').textContent = modo === 'trocar' ? 'Primeiro acesso: troque a senha temporária por uma só sua. Depois disso ela deixa de valer para a sua conta.'
      : modo === 'esqueci' ? '' : 'Use o e-mail da sua compra e a senha temporária que você recebeu, ou peça o código por e-mail em Esqueci a senha.';
    $('#entrada-sub').hidden = modo === 'esqueci';
  }
  $('#ir-esqueci').onclick = function (e) {
    e.preventDefault(); mostrarEntrada('esqueci');
    $('#f-cod1').hidden = false; $('#f-cod2').hidden = true; $('#m-cod1').textContent = '';
    var em = $('#f-entrar').email.value; if (em && !$('#f-cod1').email.value) $('#f-cod1').email.value = em;
  };
  // Esqueci a senha: código de 6 números por e-mail (conferido só no servidor) e senha nova.
  var COD = { token: '', email: '' };
  var WA = 'https://wa.me/5571993357290?text=' + encodeURIComponent('Oi! Preciso trocar a senha do Abacaxy.');
  function postLogin(dados) {
    return fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._st = r.status; return j; }); }, function () { throw new Error('Sem conexão. Tente de novo.'); });
  }
  function pedirCodigo(email, m, b) {
    m.textContent = ''; if (b) b.disabled = true;
    return postLogin({ acao: 'codigo_pedir', email: email }).then(function (j) {
      if (j._st === 429) throw new Error('Muitos pedidos seguidos. Espere alguns minutos.');
      if (j.erro === 'email_nao_configurado') { m.innerHTML = 'O envio de código por e-mail está em manutenção. <a href="' + WA + '" target="_blank" rel="noopener">Fale com a gente no WhatsApp</a> que a gente troca a sua senha.'; return false; }
      if (j.erro === 'email_invalido') throw new Error('Confira o e-mail.');
      if (!j.ok || !j.token) throw new Error('Não deu para enviar agora. Tente de novo.');
      COD.token = j.token; COD.email = email; $('#cod-para').textContent = email;
      $('#f-cod1').hidden = true; $('#f-cod2').hidden = false; $('#m-cod2').textContent = '';
      setTimeout(function () { $('#f-cod2').codigo.focus(); }, 50);
      return true;
    }).catch(function (x) { m.textContent = x.message; }).then(function (r) { if (b) b.disabled = false; return r; });
  }
  $('#f-cod1').onsubmit = function (e) { e.preventDefault(); var f = e.target; pedirCodigo(f.email.value.trim().toLowerCase(), $('#m-cod1'), f.querySelector('button')); };
  $('#cod-reenviar').onclick = function (e) { e.preventDefault(); if (COD.email) pedirCodigo(COD.email, $('#m-cod2'), null).then(function (ok) { if (ok) toast('Enviamos um código novo.'); }); };
  $('#f-cod2').onsubmit = function (e) {
    e.preventDefault(); var f = e.target, b = f.querySelector('button'), m = $('#m-cod2'); m.textContent = '';
    if (f.senha.value !== f.senha2.value) { m.textContent = 'As duas senhas não são iguais.'; return; }
    b.disabled = true;
    postLogin({ acao: 'codigo_confirmar', token: COD.token, codigo: f.codigo.value, senha: f.senha.value }).then(function (j) {
      if (j._st === 429) throw new Error('Muitas tentativas. Peça um código novo daqui a alguns minutos.');
      if (j.erro === 'codigo_expirado') throw new Error('O código venceu. Toque em "Enviar de novo".');
      if (j.erro === 'senha_fraca') throw new Error(j.msg || 'Escolha uma senha mais forte.');
      if (!j.token) throw new Error('Código incorreto. Confira os 6 números.');
      f.reset(); COD.token = '';
      if (j.tipo === 'cliente') { guardar(j.token); toast('Senha nova salva.'); iniciar(); return; }
      try { localStorage.setItem('abacaxy_token', j.token); } catch (x) {}
      location.href = j.destino || '/';
    }).catch(function (x) { m.textContent = x.message; }).then(function () { b.disabled = false; });
  };
  $('#ir-entrar').onclick = function (e) { e.preventDefault(); mostrarEntrada('entrar'); };
  $('#f-trocar').onsubmit = function (e) {
    e.preventDefault(); var f = e.target, b = f.querySelector('button'); var m = $('#m-trocar'); m.textContent = '';
    if (f.senha.value !== f.senha2.value) { m.textContent = 'As duas senhas não são iguais.'; return; }
    b.disabled = true;
    fetch('/api/cliente', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify({ acao: 'trocar_senha', senha: f.senha.value, aceite: f.aceite.checked }) })
      .then(function (r) { return r.json().then(function (j) { if (r.status === 401) { sair(true); throw new Error('Sua sessão terminou. Entre de novo.'); } if (!r.ok) throw new Error(j.erro || 'Não consegui salvar a senha.'); return j; }); })
      .then(function (j) { guardar(j.token); f.reset(); toast('Senha criada. Vamos montar a sua conta.'); iniciar(); }).catch(function (x) { m.textContent = x.message; }).then(function () { b.disabled = false; });
  };
  $('#f-entrar').onsubmit = function (e) {
    e.preventDefault(); var f = e.target, b = f.querySelector('button'); var m = $('#m-entrar'); m.textContent = ''; b.disabled = true;
    var tentar = function (totp) {
      var dados = { email: f.email.value, senha: f.senha.value }; if (totp) dados.totp = totp;
      return fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) })
        .then(function (r) { return r.json().then(function (j) { j._st = r.status; return j; }); });
    };
    tentar('')
      .then(function (j) {
        if (j.erro === 'totp_necessario') {
          var cod = (window.prompt('Digite o código de 6 números do seu app autenticador (2FA):') || '').replace(/\D/g, '');
          if (cod.length !== 6) throw new Error('Código do autenticador não digitado. Tente entrar de novo.');
          return tentar(cod);
        }
        return j;
      })
      .then(function (j) { if (j._st === 429) throw new Error('Muitas tentativas. Espere alguns minutos.'); if (j.erro === 'email_nao_liberado') throw new Error('Esse e-mail ainda não foi liberado. Use o e-mail da compra ou fale com a equipe no grupo.'); if (j.erro === 'totp_invalido') throw new Error('Código do autenticador incorreto ou já usado.'); if (j._st >= 400) throw new Error('E-mail ou senha incorretos.'); return j; })
      .then(function (j) {
        if (j.tipo === 'cliente') { guardar(j.token); f.reset(); iniciar(); return; }
        try { localStorage.setItem('abacaxy_token', j.token); } catch (x) {}
        location.href = j.destino || '/';
      }).catch(function (x) { m.textContent = x.message; }).then(function () { b.disabled = false; });
  };
  $('#btn-sair').onclick = function () { sair(); };
  $('#btn-conta').onclick = function () { PASSO = 'conta'; SUJO = false; render(true); };

  // ---------- Estado ----------
  var FRASES = ['Abrindo a sua conta…', 'Carregando seus canais…', 'Conferindo a conexão com o seu Muse…', 'Buscando a fila de vídeos…', 'Vendo o que está pronto para aprovar…', 'Organizando a sua agenda…', 'Chamando a equipe para o escritório…'];
  var carT = null;
  function carregando(on) {
    var el = $('#carregando'), tx = $('#car-txt'); if (!el) return;
    clearInterval(carT);
    if (!on) { el.hidden = true; return; }
    var i = 0; tx.textContent = FRASES[0]; el.hidden = false;
    carT = setInterval(function () { i = (i + 1) % FRASES.length; tx.style.opacity = 0; setTimeout(function () { tx.textContent = FRASES[i]; tx.style.opacity = 1; }, 220); }, 1400);
  }
  function iniciar() {
    $('#entrada').hidden = true; carregando(true);
    api('estado').then(function (e) {
      EST = e; $('#topo-dir').hidden = false; $('#assist-btn').hidden = false;
      $('#topo-nome').textContent = e.empresa.nome || '';
      lerHash(); render(true); agendar();
    }).catch(function (x) { if (TOKEN && x.message) toast(x.message); }).then(function () { carregando(false); });
  }
  function lerHash() {
    var h = location.hash.slice(1); if (!h) return;
    var p = new URLSearchParams(h);
    if (p.get('ok')) toast(p.get('ok') === 'youtube' ? 'YouTube conectado.' : p.get('ok') === 'instagram' ? 'Instagram conectado.' : 'Conectado.');
    if (p.get('erro')) toast(p.get('erro'), 6000);
    history.replaceState(null, '', location.pathname);
  }
  function precisaAvancar(e) {
    return (e.videos || []).some(function (v) {
      var et = pend(v); if (!et || et.quem === 'agente' || et.quem === 'cliente') return false;
      if (et.status === 'travado') return false;
      if (et.status === 'aguardando_horario') return !et.checar_em || Date.now() >= new Date(et.checar_em).getTime();
      return true;
    }) || (e.videos || []).some(function (v) { var et = pend(v); return et && et.status === 'na_fila' && (et.quem === 'agente' || et.quem === 'cliente'); });
  }
  function agendar() {
    clearTimeout(timer);
    if (!EST) return;
    var rapido = precisaAvancar(EST);
    timer = setTimeout(ciclo, rapido ? 2500 : 10000);
  }
  function ciclo() {
    if (!TOKEN || !EST) return;
    if (document.hidden || ocupado) return agendar();
    ocupado = true;
    var p = precisaAvancar(EST) ? api('avancar').then(function (r) { if (r.resultado && r.resultado.erro) toast((r.resultado.travado ? 'Travou: ' : 'Erro (vou tentar de novo): ') + r.resultado.erro, 5000); return r.estado; }) : api('estado');
    p.then(function (e) { EST = e; render(false); }).catch(function () {}).then(function () { ocupado = false; agendar(); });
  }
  function recarregar() { return api('estado').then(function (e) { EST = e; SUJO = false; render(true); agendar(); }); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && EST) { clearTimeout(timer); ciclo(); } });

  function pend(v) { return (v.etapas || []).filter(function (x) { return x.status !== 'pronto' && x.status !== 'pulado'; })[0]; }
  function passo(id) { return (EST.passos || []).filter(function (p) { return p.id === id; })[0]; }
  function passoPadrao() {
    var ps = EST.passos; for (var i = 0; i < ps.length; i++) if (!ps[i].feito && ps[i].liberado) return ps[i].id;
    return 'escritorio';
  }

  // ---------- Render ----------
  var ERA_FEITO = {};
  function render(forcar) {
    if (!EST) return;
    /* enquanto a conta não está montada, o cliente vê só o quiz (uma pergunta por vez) */
    if (window.ABX_QUIZ && PASSO !== 'conta' && ABX_QUIZ.ativo(EST)) { $('#app').hidden = true; ABX_QUIZ.render(forcar); return; }
    if (window.ABX_QUIZ) ABX_QUIZ.esconder();
    $('#app').hidden = false;
    if (!PASSO || (PASSO !== 'conta' && passo(PASSO) && !passo(PASSO).liberado)) PASSO = passoPadrao();
    // o passo aberto acabou de ficar pronto sozinho (ex.: o agente do Muse entrou): segue para o próximo
    var atual = passo(PASSO);
    if (atual && atual.feito && ERA_FEITO[PASSO] === false && !SUJO && PASSO !== 'video' && PASSO !== 'escritorio') { toast(atual.nome + ': pronto.'); PASSO = passoPadrao(); forcar = true; }
    EST.passos.forEach(function (x) { ERA_FEITO[x.id] = x.feito; });
    $('#lista-passos').innerHTML = EST.passos.map(function (p, i) {
      var cls = (p.feito ? (p.pulado ? 'feito pulado' : 'feito') : '') + (p.id === PASSO ? ' atual' : '');
      return '<li class="' + cls + '"><button type="button" data-passo="' + p.id + '"' + (p.liberado ? '' : ' disabled title="Termine o passo anterior"') + '><span class="n">' + (p.feito ? (p.pulado ? '–' : '✓') : i + 1) + '</span><span class="rot">' + esc(p.nome) + '</span></button></li>';
    }).join('');
    if (forcar && innerWidth < 860) { var at = $('#lista-passos .atual'); if (at) at.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    renderStatus();
    var foco = document.activeElement && $('#tela').contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (forcar || (!SUJO && !foco)) {
      var px = passo(PASSO), prox = passoPadrao();
      $('#tela').innerHTML = (px && px.feito && px.id !== 'escritorio' && prox !== PASSO ? '<div class="aviso ok continuar">Este passo está pronto. <button class="btn" type="button" data-ir="' + prox + '">Continuar</button></div>' : '') + (TELAS[PASSO] ? TELAS[PASSO]() : '');
    }
  }
  $('#lista-passos').onclick = function (e) { var b = e.target.closest('button[data-passo]'); if (!b || b.disabled) return; PASSO = b.dataset.passo; SUJO = false; render(true); window.scrollTo(0, 0); };
  $('#tela').addEventListener('input', function () { SUJO = true; });

  function renderStatus() {
    var agora = [], falta = [], hoje = new Date().toDateString();
    (EST.videos || []).forEach(function (v) {
      var et = pend(v); if (!et) return;
      var t = titulo(v);
      if (et.status === 'aguardando_aprovacao') falta.push('Aprovar: ' + t);
      else agora.push('<b>' + esc(et.nome) + '</b> · ' + esc(STATUS[et.status] || et.status) + (et.progresso ? ' (' + esc(et.progresso) + ')' : '') + '<br><small>' + esc(t) + '</small>');
    });
    Object.keys(EST.conexoes || {}).forEach(function (k) { var c = EST.conexoes[k]; if (c.status === 'erro') agora.unshift('<b>' + esc(k) + '</b>: ' + esc(c.erro || 'erro na conexão')); });
    EST.passos.forEach(function (p) { if (!p.feito && p.id !== 'escritorio') falta.push(p.nome); });
    var feitos = (EST.eventos || []).filter(function (ev) { return new Date(ev.quando).toDateString() === hoje; }).slice(0, 6);
    var lista = function (arr, vazio) { return arr.length ? '<ul>' + arr.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : '<p class="vazio">' + vazio + '</p>'; };
    $('#status').innerHTML =
      '<div class="caixa"><h3>Agora</h3>' + lista(agora, 'Nada rodando agora.') + '</div>' +
      '<div class="caixa"><h3>Feito hoje</h3>' + lista(feitos.map(function (ev) { return '<small>' + new Date(ev.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '</small> ' + esc(ev.texto); }), 'Nada ainda hoje.') + '</div>' +
      '<div class="caixa"><h3>Falta</h3>' + lista(falta.slice(0, 6).map(esc), 'Nada pendente com você.') + '</div>';
  }
  function titulo(v) { return ((v.saidas || {}).seo || {}).titulo || v.tema; }
  function cab(n, t, sub) { return '<header><small>Passo ' + n + ' de 9</small><h1>' + t + '</h1>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + '</header>'; }
  function conexao(t) { return (EST.conexoes || {})[t]; }
  /* conexão antiga feita direto (OAuth/chave): continua aparecendo como era. O resto é pelo Muse. */
  function nativa(c) { return !!(c && c.status === 'conectado' && !(c.conta && c.conta.via === 'muse')); }
  function viaMuse(tipo, n, titulo, texto, c, pulou) {
    var ok = c && c.status === 'conectado', conta = (c && c.conta) || {};
    return '<div class="tela-passo">' + cab(n, titulo, texto) + '<section class="cartao">' +
      (ok ? '<p><span class="etiqueta ok">conectado pelo Muse</span></p><p><b>' + esc(conta.nome || 'Conta conectada') + '</b>' + (conta.url ? '<br><a class="sub" href="' + esc(conta.url) + '" target="_blank" rel="noopener">' + esc(conta.url) + '</a>' : '') + '</p><div class="linha-btns"><button class="btn fantasma" data-desconectar="' + tipo + '" type="button">Desconectar</button></div>'
        : ABX_QUIZ.blocoConexao(tipo) + (tipo === 'youtube' ? '' : '<div class="linha-btns">' + (pulou ? '<span class="etiqueta">você escolheu seguir sem</span><button class="btn fantasma" type="button" data-despular="' + tipo + '">Desfazer</button>' : '<button class="btn sec" type="button" data-pular="' + tipo + '">Seguir sem</button>') + '</div>')) +
      '</section></div>';
  }
  function opcoes(nome, mapa, atual, extra) {
    return '<div class="opcoes">' + Object.keys(mapa).map(function (k) { return '<label class="opcao"><input type="radio" name="' + nome + '" value="' + esc(k) + '"' + (k === atual ? ' checked' : '') + ' required><span>' + esc(typeof mapa[k] === 'string' ? mapa[k] : mapa[k].nome) + (extra && extra[k] ? '<small>' + esc(extra[k]) + '</small>' : '') + '</span></label>'; }).join('') + '</div>';
  }

  var TELAS = {
    conta: function () {
      var c = EST.conexoes || {};
      var nomes = { muse: 'Muse', youtube: 'YouTube', instagram: 'Instagram', shopee: 'Shopee afiliados' };
      return '<div class="tela-passo"><header><h1>Sua conta</h1><p class="sub">' + esc(EST.empresa.nome) + ' · ' + esc((EST.usuarios[0] || {}).email || '') + '</p></header>' +
        '<section class="cartao"><h2>Conexões</h2><div class="temas">' + Object.keys(nomes).map(function (k) {
          return '<div class="tema"><div><strong>' + nomes[k] + '</strong><p>' + (c[k] ? esc(c[k].status === 'conectado' ? 'conectado' : 'com erro: ' + (c[k].erro || '')) : 'não conectado') + '</p></div>' + (c[k] ? '<button class="btn fantasma" data-desconectar="' + k + '" type="button">Desconectar</button>' : '') + '</div>';
        }).join('') + '</div></section>' +
        '<section class="cartao"><h2>Equipe</h2><p class="sub">Quem entra na sua empresa no Abacaxy. Convide outra pessoa: ela entra com o e-mail dela e uma senha temporária, e troca a senha no primeiro acesso.</p><div class="temas">' +
        (EST.usuarios || []).map(function (u) { return '<div class="tema"><div><strong>' + esc(u.nome || u.email) + '</strong><p>' + esc(u.email) + '</p></div><button class="btn fantasma" data-remover-usuario="' + esc(u.email) + '" type="button">Remover</button></div>'; }).join('') +
        '</div><form class="form" id="f-convidar"><label>Nome<input name="nome" required maxlength="120"></label><label>E-mail<input name="email" type="email" required autocomplete="email"></label><button class="btn sec" type="submit">Convidar para a equipe</button><p class="msg"></p></form></section>' +
        (EST.plano ? '<section class="cartao"><h2>Seu plano</h2><p class="sub">' + esc(EST.plano.nome) + ' · Equipe: ' + EST.plano.uso.usuarios.uso + ' de ' + EST.plano.uso.usuarios.limite + ' usuários · Vídeos em produção: ' + EST.plano.uso.videos_abertos.uso + ' de ' + EST.plano.uso.videos_abertos.limite + '.</p></section>' : '') +
        '<section class="cartao"><h2>Suporte humano</h2><p class="sub">Travou em algum passo, algo deu erro ou o assistente não resolveu? Fale com uma pessoa da equipe. Mande o e-mail da compra, o passo em que você está e um print do erro. Nunca mande sua senha nem a chave do Muse.</p>' +
        (function () { var s = EST.suporte || {}; var botoes = ''; if (s.whatsapp_url) botoes += '<a class="btn" href="' + esc(s.whatsapp_url) + '" target="_blank" rel="noopener">Falar no WhatsApp</a>'; if (s.email) botoes += '<a class="btn sec" href="mailto:' + esc(s.email) + '?subject=' + encodeURIComponent('Ajuda com o Abacaxy') + '">Mandar e-mail</a>'; return (botoes ? '<div class="linha-btns">' + botoes + '</div>' : '<p class="sub">Canal de suporte em configuração. Use o grupo de alunos enquanto isso.</p>') + (s.horario ? '<p class="sub">Horário de atendimento: ' + esc(s.horario) + '</p>' : ''); })() +
        '</section>' +
        '<section class="cartao"><h2>Excluir conta</h2><p class="sub">Apaga a sua empresa, conexões, vídeos e histórico do Abacaxy e revoga o acesso ao YouTube. Vídeos já publicados no seu canal continuam lá. Não dá para desfazer.</p>' +
        '<form class="form" id="f-excluir"><label>Confirme seu e-mail<input name="email" type="email" required autocomplete="email"></label><label>Senha<input name="senha" type="password" required autocomplete="current-password"></label><button class="btn perigo" type="submit">Excluir minha conta</button><p class="msg"></p></form></section>' +
        '<p><a href="/vendas">Conhecer o Abacaxy</a></p></div>';
    },
    muse: function () {
      var m = conexao('muse'), ag = conexao('muse_agente');
      return '<div class="tela-passo">' + cab(2, 'Conecte o seu Muse', 'O Abacaxy usa o SEU Muse para pesquisar, escrever e produzir. São duas partes: a chave (para escrever) e o agente (para gerar áudio, vídeo e thumbnail).') +
        '<section class="cartao"><h2>1. Chave do Muse ' + (m && m.status === 'conectado' ? '<span class="etiqueta ok">conectada</span>' : '') + '</h2>' +
        (m && m.status === 'conectado' ? '<p class="sub">Chave conferida e guardada cifrada. Ela nunca aparece de novo na tela.</p><button class="btn fantasma" data-desconectar="muse" type="button">Trocar chave</button>'
          : '<p class="sub">Copie a chave de API da sua conta do Muse e cole aqui. O Abacaxy faz um teste rápido antes de salvar.</p><form class="form" id="f-muse"><label>Chave de API do Muse<input name="chave" type="password" required autocomplete="off" spellcheck="false"></label><button class="btn" type="submit">Conectar o Muse</button><p class="msg"></p></form>') + '</section>' +
        '<section class="cartao"><h2>2. Agente do Muse ' + (ag && ag.status === 'conectado' ? '<span class="etiqueta ok">conectado</span>' : EST.empresa.mcp_ligado ? '<span class="etiqueta aguardando_agente">esperando o agente entrar</span>' : '') + '</h2>' +
        '<p class="sub">O agente do seu Muse recebe as tarefas de áudio, vídeo e thumbnail já com as instruções prontas.</p>' +
        (LINK ? '<div class="aviso ok">Copie agora: o token aparece só esta vez. Se perder, gere outro (o antigo para de valer).</div>' +
          '<div class="segredo"><b>Endereço (URL do conector MCP)</b><div class="campo"><code>' + esc(LINK.url) + '</code><button class="btn sec" type="button" data-copiar="url">Copiar</button></div>' +
          '<b>Token (cabeçalho Authorization: Bearer)</b><div class="campo"><code>' + '•'.repeat(24) + esc(LINK.token.slice(-4)) + '</code><button class="btn sec" type="button" data-copiar="token">Copiar</button></div></div>' +
          '<ol class="passo-a-passo"><li>No seu Muse, adicione um conector MCP.</li><li>Cole o endereço e o token acima.</li><li>Peça ao agente: “verifique as minhas tarefas no Abacaxy”. Quando ele entrar, este passo fica verde sozinho.</li></ol>'
          : '<button class="btn' + (m && m.status === 'conectado' ? '' : ' sec') + '" type="button" id="b-agente">' + (EST.empresa.mcp_ligado ? 'Gerar novo link do agente' : 'Gerar link do agente') + '</button>') +
        (ag && ag.status === 'conectado' ? '<p class="sub">Último contato do agente: ' + esc(new Date(ag.atualizado_em).toLocaleString('pt-BR')) + '</p>' : '') + '</section></div>';
    },
    youtube: function () {
      var y = conexao('youtube');
      if (window.ABX_QUIZ && !nativa(y)) return viaMuse('youtube', 3, 'Conecte o seu canal do YouTube', 'O seu Muse conecta o canal com você. Ainda não tem canal? Ele ajuda a criar.', y);
      return '<div class="tela-passo">' + cab(3, 'Conecte o seu canal do YouTube', 'Você autoriza no próprio Google. O Abacaxy lê o que o canal já postou (para não repetir tema) e envia os vídeos como NÃO LISTADOS para você aprovar.') +
        '<section class="cartao">' + (y && y.status === 'conectado' ? contaCard(y.conta.foto, y.conta.titulo, [y.conta.handle, y.conta.inscritos == null ? 'inscritos ocultos' : fmt(y.conta.inscritos) + ' inscritos', fmt(y.conta.videos) + ' vídeos'].filter(Boolean).join(' · ')) + '<div class="linha-btns"><button class="btn fantasma" data-desconectar="youtube" type="button">Desconectar</button></div>'
          : (y && y.status === 'erro' ? '<div class="aviso erro">' + esc(y.erro) + '</div>' : '') + (EST.disponivel.youtube ? '<button class="btn" type="button" data-oauth="youtube_iniciar">Conectar com o Google</button><p class="sub" data-estilo="margin-top:12px">Permissões pedidas: ver o canal, enviar vídeos e mudar a visibilidade (para agendar só o que você aprovar).</p>' : '<div class="aviso">Não disponível: o Abacaxy ainda não ativou a conexão com o Google/YouTube. Assim que estiver ativa, este botão aparece aqui.</div>')) + '</section></div>';
    },
    instagram: function () {
      var g = conexao('instagram'), p = EST.empresa.perfil || {};
      if (window.ABX_QUIZ && !nativa(g)) return viaMuse('instagram', 4, 'Conecte o Instagram', 'Para os Shorts aprovados também virarem Reels. O seu Muse faz a conexão com você.', g, p.pular_instagram);
      return '<div class="tela-passo">' + cab(4, 'Conecte o Instagram', 'Os Shorts aprovados também viram Reels no seu perfil. A conta precisa ser profissional (criador ou empresa).') +
        '<section class="cartao">' + (g && g.status === 'conectado' ? contaCard(g.conta.foto, '@' + g.conta.username, [g.conta.seguidores == null ? null : fmt(g.conta.seguidores) + ' seguidores', g.conta.posts == null ? null : fmt(g.conta.posts) + ' posts'].filter(Boolean).join(' · ')) + '<div class="linha-btns"><button class="btn fantasma" data-desconectar="instagram" type="button">Desconectar</button></div>'
          : (EST.disponivel.instagram ? '<button class="btn" type="button" data-oauth="instagram_iniciar">Conectar com o Instagram</button>' : '<div class="aviso">Não disponível: o Abacaxy ainda não ativou a conexão com o Instagram.</div>') +
            '<div class="linha-btns">' + (p.pular_instagram ? '<span class="etiqueta">você escolheu seguir sem Instagram</span><button class="btn fantasma" type="button" data-despular="instagram">Desfazer</button>' : '<button class="btn sec" type="button" data-pular="instagram">Não uso Instagram · seguir sem</button>') + '</div>') + '</section></div>';
    },
    shopee: function () {
      var s = conexao('shopee'), p = EST.empresa.perfil || {};
      if (window.ABX_QUIZ && !nativa(s)) return viaMuse('shopee', 5, 'Conecte a Shopee (afiliados)', 'Para colocar links de afiliado nos vídeos. O seu Muse faz a conexão com você.', s, p.pular_shopee);
      return '<div class="tela-passo">' + cab(5, 'Conecte a Shopee (afiliados)', 'Com a Shopee conectada, a descrição de cada vídeo leva links de afiliado REAIS de produtos ligados ao tema. Sem a Shopee, a descrição vai sem links.') +
        '<section class="cartao">' + (s && s.status === 'conectado' ? '<p><span class="etiqueta ok">conectada</span></p><p class="sub">Palavra dos produtos: ' + esc(p.shopee_palavra || 'o tema de cada vídeo') + '</p><button class="btn fantasma" data-desconectar="shopee" type="button">Desconectar</button>'
          : '<p class="sub">Pegue o App ID e a Senha (Secret) no portal de afiliados da Shopee, na área de Open API. O Abacaxy testa antes de salvar e guarda tudo cifrado.</p>' +
            '<form class="form" id="f-shopee"><label>App ID<input name="app_id" inputmode="numeric" required autocomplete="off"></label><label>Senha (Secret)<input name="secret" type="password" required autocomplete="off"></label><label>Que tipo de produto combina com o seu canal? <small>(ex.: livros, bíblia, brinquedos)</small><input name="palavra" maxlength="60"></label><button class="btn" type="submit">Conectar a Shopee</button><p class="msg"></p></form>' +
            '<div class="linha-btns">' + (p.pular_shopee ? '<span class="etiqueta">você escolheu seguir sem Shopee</span><button class="btn fantasma" type="button" data-despular="shopee">Desfazer</button>' : '<button class="btn sec" type="button" data-pular="shopee">Não sou afiliado · seguir sem</button>') + '</div>') + '</section></div>';
    },
    nicho: function () {
      var p = EST.empresa.perfil || {}, o = EST.opcoes;
      return '<div class="tela-passo">' + cab(6, 'Nicho e canal', 'Escolha o assunto e para quem é o canal. O Abacaxy já traz o tom, o gancho e os cuidados de cada nicho.') +
        '<form class="form cartao" id="f-nicho"><label>Nome do canal<input name="canal_nome" required maxlength="80" value="' + esc(p.canal_nome || p.canal_nome_youtube || '') + '"></label>' +
        '<fieldset><legend>Nicho</legend>' + opcoes('nicho', o.nichos, p.nicho) + '<label>Se escolheu “Outro”, qual? <input name="nicho_texto" maxlength="80" value="' + esc(p.nicho_texto || '') + '"></label></fieldset>' +
        '<fieldset><legend>Público</legend>' + opcoes('publico', o.publicos, p.publico) + '<label>Algo mais sobre o público? <small>(opcional)</small><input name="publico_texto" maxlength="120" value="' + esc(p.publico_texto || '') + '"></label></fieldset>' +
        '<button class="btn" type="submit">Salvar e continuar</button><p class="msg"></p></form></div>';
    },
    formato: function () {
      var p = EST.empresa.perfil || {}, o = EST.opcoes;
      var dur = p.duracao_min || 30;
      return '<div class="tela-passo">' + cab(7, 'Voz e formato', 'Escolha como os vídeos soam e parecem. Os parâmetros técnicos já vêm prontos.') +
        '<form class="form cartao" id="f-formato">' +
        '<fieldset><legend>Formato</legend>' + opcoes('formato', { longo: 'Vídeos longos', short: 'Shorts / Reels', ambos: 'Os dois' }, p.formato, { longo: '16:9, horizontal', short: '9:16, 40 a 60 segundos', ambos: 'longos e Shorts' }) + '</fieldset>' +
        '<fieldset><legend>Duração do vídeo longo</legend>' + opcoes('duracao_min', { 10: '10 minutos', 20: '20 minutos', 30: '30 minutos', 45: '45 minutos' }, String(dur), { 30: 'recomendado' }) + '</fieldset>' +
        '<fieldset><legend>Voz do narrador</legend>' + opcoes('voz', o.vozes, p.voz) + '</fieldset>' +
        '<fieldset><legend>Estilo visual</legend>' + opcoes('estilo', o.estilos, p.estilo) + '</fieldset>' +
        '<div class="param"><div><b>Vídeo longo</b>' + dur + ' min ≈ ' + fmt(dur * 140) + ' palavras de narração, escritas em ' + Math.max(1, Math.round(dur * 140 / 700)) + ' partes. 1920x1080.</div><div><b>Short / Reels</b>40 a 60 s ≈ 95 a 140 palavras. 1080x1920, legenda no centro.</div><div><b>Thumbnail</b>1280x720, 2 a 4 palavras grandes, no estilo do nicho.</div><div><b>SEO</b>Título até 70 caracteres, descrição com resumo, até 15 tags.</div></div>' +
        '<button class="btn" type="submit">Salvar e continuar</button><p class="msg"></p></form></div>';
    },
    video: function () {
      var vs = EST.videos || [];
      var primeiro = vs.slice().reverse()[0];
      return '<div class="tela-passo">' + cab(8, 'Primeiro vídeo', 'O Abacaxy lê o seu canal, sugere temas que você ainda não fez e produz tudo. O vídeo sobe como NÃO LISTADO para você assistir e aprovar. Nada é publicado sem a sua aprovação.') +
        (primeiro ? cartaoVideo(primeiro) : blocoNovoVideo()) + '</div>';
    },
    escritorio: function () {
      var vs = EST.videos || [];
      return '<div class="tela-passo">' + cab(9, 'Escritório', 'A sua equipe trabalhando agora, com o que cada um está fazendo de verdade.') +
        '<section class="escritorio">' + mesas() + '</section>' +
        '<section class="cartao"><h2>Novo vídeo</h2>' + blocoNovoVideo(true) + '</section>' +
        vs.map(cartaoVideo).join('') + '</div>';
    },
  };

  function fmt(n) { return n == null || isNaN(n) ? 'não disponível' : Number(n).toLocaleString('pt-BR'); }
  function contaCard(foto, nome, linha) { return '<div class="conta-card">' + (foto ? '<img src="' + esc(foto) + '" alt="" referrerpolicy="no-referrer">' : '') + '<div class="info"><strong>' + esc(nome) + '</strong><span>' + esc(linha) + '</span></div></div>'; }

  function blocoNovoVideo(compacto) {
    var p = EST.empresa.perfil || {};
    var fmtSel = p.formato === 'ambos' ? '<label>Formato<select id="sel-formato"><option value="longo">Vídeo longo</option><option value="short">Short / Reels</option></select></label>' : '';
    return '<div class="' + (compacto ? '' : 'cartao ') + 'tela-passo">' +
      '<div class="linha-btns" data-estilo="margin-top:0"><button class="btn" type="button" id="b-sugestoes">Sugerir temas a partir do meu canal</button></div>' +
      (TEMAS ? (TEMAS.erro ? '<div class="aviso erro">' + esc(TEMAS.erro) + '</div>' : '<p class="sub">Li ' + fmt(TEMAS.lidos) + ' vídeos do seu canal. Temas que você ainda não fez:</p><div class="temas">' + TEMAS.lista.map(function (t, i) { return '<div class="tema"><div><strong>' + esc(t.tema) + '</strong><p>' + esc(t.por_que || '') + '</p></div><button class="btn sec" type="button" data-produzir="' + i + '">Produzir</button></div>'; }).join('') + '</div>') : '') +
      '<form class="form" id="f-tema"><label>Ou escreva um tema <small>(só o assunto, sem prompt)</small><input name="tema" maxlength="300" placeholder="Ex.: A história de Davi e Golias"></label>' + fmtSel + '<button class="btn sec" type="submit">Produzir este tema</button><p class="msg"></p></form></div>';
  }

  function cartaoVideo(v) {
    var s = v.saidas || {}, et = pend(v);
    var yt = (s.youtube || {}).video_id;
    var linhas = (v.etapas || []).map(function (e) {
      var det = [];
      if (e.progresso && e.status !== 'pronto') det.push('<div class="det">' + esc(e.progresso) + '</div>');
      if (e.erro) det.push('<div class="det erro">' + esc(e.erro) + (e.status === 'travado' ? ' <button class="btn fantasma" type="button" data-tentar="' + v.id + '">Tentar de novo</button>' : e.status !== 'pronto' ? ' · tentando de novo.' : '') + '</div>');
      if (e.nota) det.push('<div class="det">' + esc(e.nota) + '</div>');
      if (e.status === 'aguardando_agente') det.push('<div class="det">As instruções já estão com o agente do seu Muse.' + (conexao('muse_agente') ? '' : ' O agente ainda não entrou: volte ao passo 2.') + '</div>');
      var sd = s[e.id] || {};
      if (sd.url && ['audio', 'video', 'thumbnail'].indexOf(e.id) >= 0) det.push('<div class="det"><a href="' + esc(sd.url) + '" target="_blank" rel="noopener noreferrer">abrir arquivo</a></div>');
      if (e.id === 'upload' && s.youtube) det.push('<div class="det"><a href="' + esc(s.youtube.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.youtube.url) + '</a> (não listado)' + (s.youtube.thumbnail && s.youtube.thumbnail !== 'aplicada' ? '<br>' + esc(s.youtube.thumbnail) : '') + (s.youtube.versao_anterior ? '<br>A versão anterior continua não listada no seu canal: <a href="' + esc(s.youtube.versao_anterior) + '" target="_blank" rel="noopener noreferrer">' + esc(s.youtube.versao_anterior) + '</a> (apague no YouTube Studio se quiser).' : '') + '</div>');
      if (e.id === 'agendamento' && s.agendamento) det.push('<div class="det">' + (s.agendamento.modo === 'agendado' ? 'Agendado no YouTube para ' + esc(new Date(s.agendamento.publicar_em).toLocaleString('pt-BR')) : 'Publicação imediata') + '</div>');
      if (e.id === 'postagem' && s.postagem) det.push('<div class="det">Publicado: <a href="' + esc(s.postagem.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.postagem.url) + '</a></div>');
      var ic = e.status === 'pronto' ? '✓' : e.status === 'pulado' ? '–' : e.status === 'travado' ? '!' : '';
      return '<li class="' + e.status + '"><span class="ic">' + ic + '</span><span>' + esc(e.nome) + ' <span class="quem">· ' + QUEM[e.quem] + '</span></span><span class="etiqueta ' + e.status + '">' + esc(STATUS[e.status] || e.status) + '</span>' + det.join('') + '</li>';
    }).join('');
    var saidas = '';
    if (s.pesquisa) saidas += '<details class="saida"><summary>Pesquisa</summary><pre>' + esc(s.pesquisa) + '</pre></details>';
    if (s.pauta) saidas += '<details class="saida"><summary>Pauta</summary><pre>' + esc('Títulos: ' + (s.pauta.titulos || []).join(' | ') + '\n\nGancho: ' + (s.pauta.gancho || '') + '\n\n' + (s.pauta.partes || []).map(function (p, i) { return (i + 1) + '. ' + p.titulo + '\n' + (p.pontos || []).map(function (x) { return '   - ' + x; }).join('\n'); }).join('\n') + '\n\nThumbnail: "' + ((s.pauta.thumbnail || {}).texto || '') + '" · ' + ((s.pauta.thumbnail || {}).visual || '')) + '</pre></details>';
    if (s.roteiro) saidas += '<details class="saida"><summary>Roteiro' + (s.roteiro.palavras ? ' · ' + fmt(s.roteiro.palavras) + ' palavras' + (s.roteiro.minutos_estimados ? ' (~' + String(s.roteiro.minutos_estimados).replace('.', ',') + ' min)' : '') : '') + (s.roteiro.texto ? '' : ' · ' + (s.roteiro.partes || []).length + '/' + s.roteiro.total + ' partes') + '</summary><pre>' + esc(s.roteiro.texto || (s.roteiro.partes || []).join('\n\n')) + '</pre></details>';
    if (s.seo) saidas += '<details class="saida"><summary>SEO</summary><pre>' + esc('Título: ' + s.seo.titulo + '\n\n' + s.seo.descricao + '\n\nTags: ' + (s.seo.tags || []).join(', ') + ((s.seo.produtos_shopee || []).length ? '\n\nProdutos Shopee: ' + s.seo.produtos_shopee.map(function (p) { return p.nome; }).join('; ') : '')) + '</pre></details>';
    if ((s.thumbnail || {}).url) saidas += '<img src="' + esc(s.thumbnail.url) + '" alt="Thumbnail" data-estilo="max-width:360px;border-radius:10px" referrerpolicy="no-referrer">';
    var aprova = '';
    if (et && et.id === 'aprovacao') {
      aprova = '<div class="aprovar"><h3>Assista e decida</h3>' + (yt ? '<div class="player' + (v.formato === 'short' ? ' vert' : '') + '"><iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(yt) + '" title="Vídeo não listado" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div>' : '') +
        '<form class="form" data-aprovar="' + v.id + '"><fieldset><legend>Quando publicar?</legend><div class="opcoes"><label class="opcao"><input type="radio" name="quando" value="agora" checked><span>Publicar agora</span></label><label class="opcao"><input type="radio" name="quando" value="agendar"><span>Agendar</span></label></div><input type="datetime-local" name="data"></fieldset><button class="btn" type="submit">Aprovar</button><p class="msg"></p></form>' +
        '<form class="form" data-ajuste="' + v.id + '"><label>Ou peça um ajuste em<select name="refazer"><option value="roteiro">Roteiro</option><option value="audio">Áudio</option><option value="video">Vídeo</option><option value="thumbnail">Thumbnail</option><option value="seo">Título e descrição</option></select></label><label>O que mudar?<textarea name="nota" maxlength="500" required></textarea></label><button class="btn sec" type="submit">Pedir ajuste</button><p class="msg"></p></form></div>';
    }
    return '<article class="video"><div class="video-topo"><h3>' + esc(titulo(v)) + '</h3><span class="etiqueta">' + (v.formato === 'short' ? 'Short' : 'Vídeo longo') + '</span></div>' + aprova + '<ol class="etapas">' + linhas + '</ol>' + saidas + '</article>';
  }

  var PAPEIS = [
    { cargo: 'Pesquisador', etapas: ['pesquisa'], ini: 'P' }, { cargo: 'Pauteiro', etapas: ['pauta'], ini: 'Pa' }, { cargo: 'Roteirista', etapas: ['roteiro'], ini: 'R' },
    { cargo: 'Narrador', etapas: ['audio'], ini: 'N' }, { cargo: 'Editor de vídeo', etapas: ['video'], ini: 'E' }, { cargo: 'Designer de thumbnail', etapas: ['thumbnail'], ini: 'D' },
    { cargo: 'Especialista em SEO', etapas: ['seo'], ini: 'S' }, { cargo: 'Publicador', etapas: ['upload', 'agendamento', 'postagem', 'reels'], ini: 'Pu' }, { cargo: 'Você (aprovação)', etapas: ['aprovacao'], ini: 'Vc' },
  ];
  function mesas() {
    return PAPEIS.map(function (p) {
      var achou = null;
      (EST.videos || []).forEach(function (v) { var et = pend(v); if (et && p.etapas.indexOf(et.id) >= 0 && (!achou || et.status === 'fazendo')) achou = { v: v, et: et }; });
      var cls = 'parado', faz = 'Livre agora.';
      if (achou) {
        var st = achou.et.status;
        cls = st === 'fazendo' ? 'trabalhando' : st === 'travado' ? 'travado' : 'esperando';
        faz = (st === 'fazendo' ? 'Fazendo ' : st === 'travado' ? 'Travado em ' : (STATUS[st] || st) + ': ') + achou.et.nome.toLowerCase() + ' · ' + titulo(achou.v) + (st === 'travado' && achou.et.erro ? ' (' + achou.et.erro + ')' : '');
      }
      return '<div class="mesa ' + cls + '"><div class="boneco">' + p.ini + '</div><div class="cargo">' + p.cargo + '</div><div class="faz">' + esc(faz) + '</div></div>';
    }).join('');
  }

  // ---------- Ações ----------
  function msg(form, t, ok) { var m = form.querySelector('.msg'); if (m) { m.textContent = t || ''; m.className = 'msg' + (ok ? ' ok' : ''); } }
  function enviando(form, sim) { var b = form.querySelector('button[type=submit]'); if (b) { b.disabled = sim; if (sim) { b.dataset.t = b.textContent; b.textContent = 'Aguarde…'; } else if (b.dataset.t) b.textContent = b.dataset.t; } }
  function proximo() { SUJO = false; return recarregar().then(function () { PASSO = passoPadrao(); render(true); window.scrollTo(0, 0); }); }

  $('#tela').addEventListener('submit', function (e) {
    var f = e.target; e.preventDefault(); msg(f, '');
    var dados = Object.fromEntries(new FormData(f).entries());
    var fazer;
    if (f.id === 'f-muse') fazer = api('muse_conectar', { chave: dados.chave }).then(function () { toast('Muse conectado.'); return recarregar(); });
    else if (f.id === 'f-shopee') fazer = api('shopee_conectar', dados).then(function () { toast('Shopee conectada.'); return proximo(); });
    else if (f.id === 'f-nicho') {
      if (dados.nicho === 'outro' && !String(dados.nicho_texto || '').trim()) { msg(f, 'Diga qual é o nicho.'); return; }
      fazer = api('perfil', { perfil: dados }).then(proximo);
    } else if (f.id === 'f-formato') fazer = api('perfil', { perfil: dados }).then(proximo);
    else if (f.id === 'f-tema') { if (String(dados.tema || '').trim().length < 4) { msg(f, 'Escreva o tema.'); return; } fazer = criarVideo(dados.tema); }
    else if (f.id === 'f-convidar') fazer = api('convidar_usuario', dados).then(function (j) { prompt('Senha temporária de ' + j.email + ' (aparece só esta vez; ela troca no primeiro acesso). Copie e mande para a pessoa:', j.senha_temporaria); return recarregar(); });
    else if (f.id === 'f-excluir') {
      if (!confirm('Excluir a conta e todos os dados no Abacaxy? Não dá para desfazer.')) return;
      fazer = api('excluir_conta', dados).then(function () { sair(true); toast('Conta excluída.'); });
    } else if (f.dataset.aprovar) {
      var quando = dados.quando === 'agendar' ? dados.data : null;
      if (dados.quando === 'agendar' && !quando) { msg(f, 'Escolha a data e a hora.'); return; }
      fazer = api('aprovar', { video_id: f.dataset.aprovar, decisao: 'aprovar', publicar_em: quando ? new Date(quando).toISOString() : null }).then(function () { toast('Aprovado. O Abacaxy agenda no YouTube.'); return recarregar(); });
    } else if (f.dataset.ajuste) fazer = api('aprovar', { video_id: f.dataset.ajuste, decisao: 'ajuste', refazer: dados.refazer, nota: dados.nota }).then(function () { toast('Ajuste pedido. A etapa volta para a fila.'); return recarregar(); });
    if (!fazer) return;
    enviando(f, true);
    fazer.catch(function (x) { msg(f, x.message); }).then(function () { if (document.body.contains(f)) enviando(f, false); });
  });
  function criarVideo(tema) {
    var sel = $('#sel-formato');
    return api('video_criar', { tema: tema, formato: sel ? sel.value : undefined }).then(function () { TEMAS = null; toast('Vídeo na fila. A produção começou.'); return recarregar(); });
  }

  $('#tela').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ir) { PASSO = b.dataset.ir; SUJO = false; render(true); window.scrollTo(0, 0); return; }
    if (b.id === 'b-agente') {
      if (EST.empresa.mcp_ligado && !confirm('Gerar um novo link? O link atual do agente para de funcionar.')) return;
      b.disabled = true; api('agente_link').then(function (j) { LINK = j; return recarregar(); }).catch(function (x) { toast(x.message); b.disabled = false; });
    } else if (b.dataset.copiar) {
      var v = LINK && LINK[b.dataset.copiar];
      (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { toast('Copiado.'); }, function () { prompt('Copie:', v); });
    } else if (b.dataset.oauth) {
      b.disabled = true; api(b.dataset.oauth).then(function (j) { if (j.url) location.href = j.url; else { toast(j.indisponivel || 'Não disponível.', 6000); b.disabled = false; } }).catch(function (x) { toast(x.message); b.disabled = false; });
    } else if (b.dataset.pular || b.dataset.despular) {
      api(b.dataset.pular ? 'pular' : 'despular', { tipo: b.dataset.pular || b.dataset.despular }).then(b.dataset.pular ? proximo : recarregar).catch(function (x) { toast(x.message); });
    } else if (b.dataset.removerUsuario) {
      if (!confirm('Remover o acesso de ' + b.dataset.removerUsuario + '? A pessoa não entra mais na sua empresa.')) return;
      b.disabled = true; api('remover_usuario', { email: b.dataset.removerUsuario }).then(function () { toast('Acesso removido.'); return recarregar(); }).catch(function (x) { toast(x.message); b.disabled = false; });
    } else if (b.dataset.desconectar) {
      if (!confirm('Desconectar? O Abacaxy para de usar essa conta até você conectar de novo.')) return;
      api('desconectar', { tipo: b.dataset.desconectar }).then(function () { if (b.dataset.desconectar === 'muse') LINK = null; toast('Desconectado.'); return recarregar(); }).catch(function (x) { toast(x.message); });
    } else if (b.id === 'b-sugestoes') {
      b.disabled = true; b.textContent = 'Lendo o seu canal…';
      api('sugestoes').then(function (j) { TEMAS = { lista: j.temas || [], lidos: j.lidos_do_canal }; if (!TEMAS.lista.length) TEMAS.erro = 'O Muse não trouxe temas novos agora. Tente de novo.'; })
        .catch(function (x) { TEMAS = { erro: x.message }; }).then(function () { SUJO = false; render(true); });
    } else if (b.dataset.produzir != null) {
      var t = TEMAS && TEMAS.lista[Number(b.dataset.produzir)]; if (!t) return;
      b.disabled = true; criarVideo(t.tema).catch(function (x) { toast(x.message); b.disabled = false; });
    } else if (b.dataset.tentar) {
      b.disabled = true; api('tentar_de_novo', { video_id: b.dataset.tentar }).then(function () { toast('Tentando de novo.'); return recarregar(); }).catch(function (x) { toast(x.message); b.disabled = false; });
    }
  });

  // ---------- Assistente ----------
  function abrirAssist(sim) {
    $('#assist').hidden = !sim; $('#assist-btn').setAttribute('aria-expanded', String(sim));
    if (sim && !CHAT.length) { CHAT.push({ role: 'assistant', content: 'Oi! Eu acompanho tudo o que o Abacaxy está fazendo para você. Pergunte o que quiser: o que falta, por que algo travou, como funciona cada passo.' }); pintarChat(); }
    if (sim) $('#assist-in').focus();
  }
  function pintarChat() { var el = $('#assist-msgs'); el.innerHTML = CHAT.map(function (m) { return '<div class="m ' + m.role + '">' + esc(m.content) + '</div>'; }).join(''); el.scrollTop = el.scrollHeight; }
  $('#assist-btn').onclick = function () { abrirAssist($('#assist').hidden); };
  $('#assist-x').onclick = function () { abrirAssist(false); };
  $('#assist-f').onsubmit = function (e) {
    e.preventDefault(); var i = $('#assist-in'), t = i.value.trim(); if (!t) return;
    i.value = ''; CHAT.push({ role: 'user', content: t }); CHAT.push({ role: 'assistant', content: '…' }); pintarChat();
    var hist = CHAT.slice(1, -1).filter(function (m) { return m.content !== '…'; });
    api('perguntar', { mensagens: hist }).then(function (j) { CHAT[CHAT.length - 1] = { role: 'assistant', content: j.resposta }; }, function (x) { CHAT[CHAT.length - 1] = { role: 'assistant', content: x.message }; }).then(pintarChat);
  };

  window.ABX_CLI = {
    est: function () { return EST; }, api: api, recarregar: recarregar, toast: toast,
    link: function (j) { if (j !== undefined) LINK = j; return LINK; },
    painel: function () { PASSO = null; SUJO = false; render(true); window.scrollTo(0, 0); }
  };
  if (TOKEN) iniciar(); else mostrarEntrada(location.hash === '#esqueci' ? 'esqueci' : /entrar/.test(location.search));
})();


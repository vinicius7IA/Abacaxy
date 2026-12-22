/* Onboarding do cliente em formato de quiz: uma tela por vez, obrigatório, animado.
   O cliente conecta SÓ o Muse. YouTube, Instagram e Shopee são conectados PELO MUSE: o Abacaxy entrega
   um prompt pronto, o cliente cola no Muse e o Muse registra a conexão (ferramenta abacaxy_registrar_conexao).
   Cada passo só fica verde com o estado REAL vindo do servidor (/api/cliente). O cliente nunca escreve prompt. */
(function () {
  'use strict';
  var C = function () { return window.ABX_CLI; };
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var LS = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };

  var raiz = null, chaveTela = null, sub = {}, poll = null, introTimer = null;
  var ORDEM = ['muse', 'youtube', 'instagram', 'shopee', 'nicho', 'formato', 'video'];
  var FOTO = { muse: 'd3', youtube: 'd1', instagram: 'd2', shopee: 'd4', nicho: 'd2', formato: 'd1', video: 'd3', pronto: 'd4' };
  var FOTO_M = { d1: 'm1', d2: 'm2', d3: 'm3', d4: 'm4' };
  var LOGO = { muse: 'muse-logo.svg', youtube: 'youtube-logo.webp', instagram: 'instagram-logo.webp', shopee: 'shopee-logo.webp' };

  /* Exemplos de canal por nicho (referências para escolher; nada disso vira dado da conta sem o cliente escolher). */
  var NICHO_INFO = {
    'resumo-livros': { ic: '📚', ex: ['“Hábitos Atômicos em 30 minutos”', '“O livro que mudou minha relação com dinheiro”'] },
    'historias-misterios': { ic: '🕯️', ex: ['“O navio que sumiu sem deixar rastro”', '“O caso que a polícia nunca explicou”'] },
    'curiosidades-ciencia': { ic: '🔭', ex: ['“Por que o céu é azul (de verdade)?”', '“O que acontece se você não dormir”'] },
    'fe-biblia': { ic: '✝️', ex: ['“Davi e Golias: a coragem que vem de Deus”', '“Salmo 23 explicado verso a verso”'] },
    'infantil': { ic: '🧸', ex: ['“A Arca de Noé para dormir”', '“O coelhinho que aprendeu a dividir”'] },
    'financas': { ic: '💰', ex: ['“O erro que deixa todo mundo sem dinheiro no fim do mês”', '“Como montar sua reserva de emergência”'] },
    'outro': { ic: '✨', ex: ['Você escolhe o tema', 'O Muse ajuda a definir o resto'] }
  };
  var PUB_IC = { adultos: '🧑‍💼', jovens: '🎧', familias: '👨‍👩‍👧', maduros: '🧓' };
  var VOZ_IC = { 'masculina-grave': '🎙️', 'masculina-jovem': '⚡', 'feminina-calma': '🌙', 'feminina-energetica': '✨', 'infantil-contadora': '📖' };
  var ESTILO_IC = { cinematografico: '🎬', pintura: '🖼️', 'animacao-2d': '🎨', documentario: '🗺️', minimalista: '◻️' };

  function est() { return C().est(); }
  function passo(id) { return (est().passos || []).filter(function (p) { return p.id === id; })[0] || {}; }
  function con(t) { return (est().conexoes || {})[t] || {}; }
  function ok(t) { return con(t).status === 'conectado'; }
  function perfil() { return (est().empresa || {}).perfil || {}; }
  function todosFeitos(e) { return (e.passos || []).every(function (p) { return p.id === 'escritorio' || p.feito; }); }
  function telaAtual() {
    if (!LS('abx_intro_visto')) return 'intro';
    for (var i = 0; i < ORDEM.length; i++) if (!passo(ORDEM[i]).feito) return ORDEM[i];
    return 'pronto';
  }
  function feitos() { return ORDEM.filter(function (id) { return passo(id).feito; }).length; }

  /* ---------------- moldura ---------------- */
  function moldura(id, corpo) {
    var n = ORDEM.indexOf(id), d = FOTO[id] || 'd1', pct = Math.round(feitos() / ORDEM.length * 100);
    return '<div class="qz-barra"><i data-estilo="width:' + pct + '%"></i></div>' +
      '<div class="qz-palco"><aside class="qz-foto"><picture><source media="(min-width: 900px)" srcset="/assets/img/login/' + d + '.webp"><img src="/assets/img/login/' + FOTO_M[d] + '.webp" alt=""></picture>' +
      '<div class="qz-foto-txt">' + (n >= 0 ? '<span>Passo ' + (n + 1) + ' de ' + ORDEM.length + '</span>' : '<span>Tudo pronto</span>') + '<ol class="qz-trilha">' + ORDEM.map(function (p, i) { return '<li class="' + (passo(p).feito ? 'ok' : p === id ? 'at' : '') + '" title="' + esc(passo(p).nome || p) + '"></li>'; }).join('') + '</ol></div></aside>' +
      '<section class="qz-tela" key="' + id + '">' + corpo + '</section></div>';
  }
  function cab(logo, titulo, texto) {
    return (logo ? '<div class="qz-logos">' + (logo === 'muse' ? '' : '<img class="qz-lg qz-sem" src="/assets/img/marcas/muse-logo.svg" alt="Muse"><span class="qz-seta">→</span>') + '<img class="qz-lg" src="/assets/img/marcas/' + LOGO[logo] + '" alt=""></div>' : '') +
      '<h1>' + titulo + '</h1>' + (texto ? '<p class="qz-sub">' + texto + '</p>' : '');
  }
  function caixaPrompt(id, texto) {
    return '<div class="qz-prompt"><div class="qz-prompt-top"><b>Prompt pronto para o Muse</b><button type="button" class="qz-copiar" data-copiar-txt="' + id + '">Copiar</button></div><pre id="qz-p-' + id + '">' + esc(texto) + '</pre></div>';
  }
  function esperando(txt) { return '<div class="qz-espera"><span class="qz-pulso"></span><div><b>' + txt + '</b><small>Esta tela muda sozinha quando o Muse confirmar.</small></div></div>'; }
  function feitoCaixa(txt) { return '<div class="qz-ok"><span>✓</span><b>' + txt + '</b></div>'; }

  /* ---------------- prompts ---------------- */
  function promptConexao(tipo) {
    var conta = { youtube: 'a minha conta do YouTube', instagram: 'a minha conta do Instagram', shopee: 'a minha conta de afiliado da Shopee' }[tipo];
    var extra = {
      youtube: 'Se eu ainda não tiver um canal, me ajude a criar agora, passo a passo, com um nome e uma descrição que combinem com o que eu quero postar.',
      instagram: 'A conta precisa ser profissional (criador ou empresa). Se for pessoal, me mostre como trocar.',
      shopee: 'Se eu ainda não for afiliado, me mostre como entrar no programa de afiliados da Shopee.'
    }[tipo];
    return 'Oi, Muse! Quero conectar ' + conta + ' ao Abacaxy, a ferramenta que produz os vídeos do meu canal.\n\n' +
      '1. Conecte ' + conta + ' aqui com você. ' + extra + '\n' +
      '2. Confira que você consegue acessar a conta de verdade.\n' +
      '3. Só depois disso, use a ferramenta abacaxy_registrar_conexao do conector Abacaxy com tipo "' + tipo + '", o nome da conta e o link dela.\n\n' +
      'Não registre nada se não conseguir acessar a conta. Me explique cada passo com palavras simples.';
  }
  function promptAgente(url) {
    return 'Oi, Muse! Vou conectar você ao Abacaxy, a ferramenta que produz os vídeos do meu canal.\n\n' +
      '1. Adicione um conector MCP com este endereço: ' + url + '\n' +
      '2. No campo de autenticação (Authorization: Bearer), use o token que eu vou colar em seguida.\n' +
      '3. Depois de conectar, chame a ferramenta abacaxy_meu_canal e me diga o que falta para começar.';
  }
  function promptVideo() {
    var p = perfil();
    return 'Muse, vamos fazer o PRIMEIRO vídeo do meu canal' + (p.canal_nome ? ' “' + p.canal_nome + '”' : '') + ' no Abacaxy.\n\n' +
      '1. Use a ferramenta abacaxy_meu_canal para ver o nicho, o público e o formato que eu escolhi.\n' +
      '2. Me sugira 5 temas que funcionam bem no YouTube para esse canal, com um título forte para cada.\n' +
      '3. Converse comigo até eu escolher um.\n' +
      '4. Quando eu escolher, use abacaxy_criar_video com o tema escolhido' + (p.formato === 'short' ? ' e formato "short"' : p.formato === 'longo' ? ' e formato "longo"' : '') + '.\n\n' +
      'Depois disso, o Abacaxy começa a pesquisa, a pauta e o roteiro sozinho.';
  }

  /* ---------------- telas ---------------- */
  var T = {};
  T.intro = function () {
    var cenas = [
      ['d1', 'Bem-vindo ao Abacaxy', 'Seus canais no automático, com o seu Muse trabalhando por você.'],
      ['d2', 'Você conecta só o Muse', 'O resto o Muse conecta com você, numa conversa. Sem nada técnico.'],
      ['d3', 'Do tema ao vídeo pronto', 'Pesquisa, roteiro, narração, edição e thumbnail numa linha de produção.'],
      ['d4', 'Nada vai ao ar sem você', 'Você aprova cada vídeo antes de publicar.']
    ];
    return '<div class="qz-intro">' + cenas.map(function (c, i) {
      return '<div class="qz-cena" data-estilo="--i:' + i + '"><picture><source media="(min-width: 900px)" srcset="/assets/img/login/' + c[0] + '.webp"><img src="/assets/img/login/' + FOTO_M[c[0]] + '.webp" alt=""></picture><div class="qz-cena-txt"><h2>' + c[1] + '</h2><p>' + c[2] + '</p></div></div>';
    }).join('') +
      '<div class="qz-cena qz-cena-fim" data-estilo="--i:4"><img class="qz-intro-logo" src="/assets/img/marcas/abacaxy-logo.png" alt="Abacaxy"><div class="qz-logos"><img class="qz-lg qz-sem" src="/assets/img/marcas/muse-logo.svg" alt="Muse"></div><h2>Leva uns 10 minutos</h2><p>7 passos, um de cada vez.</p><button type="button" class="btn qz-bt" data-q="intro-fim">Vamos começar</button></div>' +
      '<div class="qz-stories">' + [0, 1, 2, 3, 4].map(function (i) { return '<i data-estilo="--i:' + i + '"></i>'; }).join('') + '</div>' +
      '<button type="button" class="qz-pular" data-q="intro-fim">Pular</button></div>';
  };

  T.muse = function () {
    var m = ok('muse'), ag = ok('muse_agente'), link = C().link();
    if (!m) return moldura('muse', cab('muse', 'Conecte o seu Muse', 'O Muse é o cérebro do seu canal: ele pesquisa, escreve e produz. Cole aqui a chave de API da sua conta do Muse.') +
      '<form class="qz-form" id="qz-f-muse"><label>Chave de API do Muse<input name="chave" type="password" required autocomplete="off" spellcheck="false" placeholder="Cole a chave aqui"></label><button class="btn qz-bt" type="submit">Conectar o Muse</button><p class="qz-msg" role="alert"></p></form>' +
      '<p class="qz-nota">A chave é testada e guardada cifrada. Ela nunca aparece de novo na tela.</p>');
    if (!ag) return moldura('muse', cab('muse', 'Agora, ligue o Muse ao Abacaxy', 'Isso deixa o Muse receber as tarefas do seu canal e conectar o resto por você.') +
      feitoCaixa('Chave do Muse conectada') +
      (link ? '<div class="qz-aviso">Copie agora: o token aparece só esta vez.</div>' + caixaPrompt('agente', promptAgente(link.url)) +
        '<div class="qz-token"><span>Token</span><code>' + '•'.repeat(18) + esc(link.token.slice(-4)) + '</code><button type="button" class="qz-copiar" data-copiar-token>Copiar token</button></div>' +
        '<ol class="qz-passos"><li>Copie o prompt e cole numa conversa com o seu Muse.</li><li>Quando ele pedir, cole o token.</li></ol>' + esperando('Esperando o Muse se conectar…')
        : '<button type="button" class="btn qz-bt" data-q="agente-link">Gerar o meu link</button>' + (est().empresa.mcp_ligado ? '<p class="qz-nota">Já existe um link. Gerar outro faz o anterior parar de valer.</p>' : '')));
    return moldura('muse', cab('muse', 'Muse conectado', '') + feitoCaixa('Muse pronto para trabalhar'));
  };

  function telaConexao(tipo, titulo, texto, pularRot) {
    if (ok(tipo)) return moldura(tipo, cab(tipo, titulo, '') + feitoCaixa(esc((con(tipo).conta || {}).nome || 'Conectado')));
    return moldura(tipo, cab(tipo, titulo, texto) + caixaPrompt(tipo, promptConexao(tipo)) +
      '<ol class="qz-passos"><li>Toque em <b>Copiar</b>.</li><li>Abra o seu Muse e cole numa conversa.</li><li>Siga o que ele pedir. Quando terminar, ele avisa o Abacaxy.</li></ol>' +
      esperando('Esperando o Muse conectar o ' + (tipo === 'shopee' ? 'Shopee' : titulo.replace('Conecte o ', '')) + '…') +
      (pularRot ? '<button type="button" class="qz-link" data-q="pular" data-tipo="' + tipo + '">' + pularRot + '</button>' : ''));
  }
  T.youtube = function () { return telaConexao('youtube', 'Conecte o YouTube', 'Seu Muse conecta o canal com você. Ainda não tem canal? Ele ajuda a criar.'); };
  T.instagram = function () { return telaConexao('instagram', 'Conecte o Instagram', 'Para os Shorts também virarem Reels. O Muse faz a conexão com você.', 'Não uso Instagram agora'); };
  T.shopee = function () { return telaConexao('shopee', 'Conecte a Shopee', 'Para colocar links de afiliado nos vídeos e ganhar comissão.', 'Não sou afiliado da Shopee'); };

  function cartoes(nome, mapa, atual, info) {
    return '<div class="qz-cards">' + Object.keys(mapa).map(function (k) {
      var x = info ? info(k) : {};
      return '<button type="button" class="qz-card' + (k === atual ? ' on' : '') + '" data-esc="' + nome + '" data-v="' + esc(k) + '">' + (x.ic ? '<span class="qz-ic">' + x.ic + '</span>' : '') + '<b>' + esc(typeof mapa[k] === 'string' ? mapa[k] : mapa[k].nome || mapa[k]) + '</b>' + (x.sub ? '<small>' + x.sub + '</small>' : '') + '</button>';
    }).join('') + '</div>';
  }
  T.nicho = function () {
    var op = est().opcoes || {}, p = Object.assign({}, perfil(), sub.nicho || {}), q = (sub.nichoQ || 0);
    var perg = [
      function () { return cab(null, 'Sobre o que vai ser o seu canal?', 'Escolha o tema. Os exemplos mostram o tipo de vídeo de cada um.') + cartoes('nicho', op.nichos || {}, p.nicho, function (k) { var i = NICHO_INFO[k] || {}; return { ic: i.ic, sub: (i.ex || []).join('<br>') }; }) + (p.nicho === 'outro' ? '<label class="qz-campo">Qual tema?<input data-campo="nicho_texto" maxlength="80" value="' + esc(p.nicho_texto || '') + '" placeholder="Ex.: carros antigos"></label>' : ''); },
      function () { return cab(null, 'Quem vai assistir?', 'O Muse ajusta o jeito de falar para esse público.') + cartoes('publico', op.publicos || {}, p.publico, function (k) { return { ic: PUB_IC[k] }; }); },
      function () {
        var yt = perfil().canal_nome_youtube;
        return cab(null, 'Qual o nome do canal?', yt ? 'O Muse conectou o canal “' + esc(yt) + '”. Pode usar esse nome.' : 'Pode mudar depois.') +
          '<label class="qz-campo">Nome do canal<input data-campo="canal_nome" maxlength="80" value="' + esc(p.canal_nome || yt || '') + '" placeholder="Ex.: Dobra da Página"></label>';
      }
    ];
    var pode = [!!p.nicho && (p.nicho !== 'outro' || (p.nicho_texto || '').length > 1), !!p.publico, (p.canal_nome || perfil().canal_nome_youtube || '').length > 1][q];
    return moldura('nicho', '<div class="qz-q"><span class="qz-qn">Pergunta ' + (q + 1) + ' de 3</span>' + perg[q]() + '</div>' + navQ('nicho', q, 3, pode));
  };
  T.formato = function () {
    var op = est().opcoes || {}, p = Object.assign({}, perfil(), sub.formato || {}), q = (sub.formatoQ || 0);
    var FMT = { longo: 'Vídeos longos', short: 'Shorts e Reels', ambos: 'Os dois' };
    var FMT_SUB = { longo: '<i class="qz-tela-h"></i>16:9 · 10 a 45 min', short: '<i class="qz-tela-v"></i>9:16 · até 60 s', ambos: '<i class="qz-tela-h"></i><i class="qz-tela-v"></i>longos + cortes' };
    var perg = [
      function () { return cab(null, 'Que tipo de vídeo?', 'Dá para mudar quando quiser.') + cartoes('formato', FMT, p.formato, function (k) { return { sub: FMT_SUB[k] }; }) +
        (p.formato && p.formato !== 'short' ? '<div class="qz-mini"><span>Duração dos longos</span>' + [10, 20, 30, 45].map(function (m) { return '<button type="button" class="qz-pill' + (Number(p.duracao_min || 30) === m ? ' on' : '') + '" data-esc="duracao_min" data-v="' + m + '">' + m + ' min</button>'; }).join('') + '</div>' : ''); },
      function () { return cab(null, 'Qual voz combina com o canal?', 'É a voz da narração dos vídeos.') + cartoes('voz', op.vozes || {}, p.voz, function (k) { return { ic: VOZ_IC[k] }; }); },
      function () { return cab(null, 'Qual o visual dos vídeos?', 'O estilo das imagens que acompanham a narração.') + cartoes('estilo', op.estilos || {}, p.estilo, function (k) { return { ic: ESTILO_IC[k] }; }); }
    ];
    var pode = [!!p.formato, !!p.voz, !!p.estilo][q];
    return moldura('formato', '<div class="qz-q"><span class="qz-qn">Pergunta ' + (q + 1) + ' de 3</span>' + perg[q]() + '</div>' + navQ('formato', q, 3, pode));
  };
  function navQ(grupo, q, total, pode) {
    return '<div class="qz-nav">' + (q > 0 ? '<button type="button" class="btn sec" data-q="voltar" data-g="' + grupo + '">Voltar</button>' : '<span></span>') +
      '<button type="button" class="btn qz-bt" data-q="' + (q < total - 1 ? 'proxima' : 'salvar') + '" data-g="' + grupo + '"' + (pode ? '' : ' disabled') + '>' + (q < total - 1 ? 'Próxima' : 'Salvar e continuar') + '</button></div><p class="qz-msg" role="alert"></p>';
  }
  T.video = function () {
    return moldura('video', cab('muse', 'Primeiro vídeo: um papo com o Muse', 'Cole no Muse e converse. Ele sugere temas para o seu canal e, quando você escolher, coloca o vídeo na produção.') +
      caixaPrompt('video', promptVideo()) + esperando('Esperando o Muse criar o primeiro vídeo…') +
      '<details class="qz-alt"><summary>Prefiro escrever o tema aqui</summary><form class="qz-form" id="qz-f-video"><label>Tema do vídeo<input name="tema" maxlength="300" required placeholder="' + esc(((NICHO_INFO[perfil().nicho] || {}).ex || ['Ex.: O navio que sumiu'])[0].replace(/[“”]/g, '')) + '"></label><button class="btn qz-bt" type="submit">Colocar na produção</button><p class="qz-msg" role="alert"></p></form></details>');
  };
  T.pronto = function () {
    var p = perfil(), linhas = [['Muse', ok('muse_agente')], ['YouTube', ok('youtube')], ['Instagram', ok('instagram')], ['Shopee', ok('shopee')]];
    return moldura('pronto', '<div class="qz-fim"><img class="qz-caxy" src="/assets/img/caxy/caxy-conquista.webp" alt=""><h1>Seu canal está pronto' + (p.canal_nome ? ': ' + esc(p.canal_nome) : '') + '!</h1><p class="qz-sub">O primeiro vídeo já entrou na produção. Você acompanha tudo no painel e aprova antes de ir ao ar.</p>' +
      '<ul class="qz-resumo">' + linhas.map(function (l) { return '<li class="' + (l[1] ? 'ok' : '') + '"><span>' + (l[1] ? '✓' : '–') + '</span>' + l[0] + (l[1] ? '' : ' <small>não conectado</small>') + '</li>'; }).join('') + '</ul>' +
      '<button type="button" class="btn qz-bt" data-q="painel">Abrir meu painel</button><div class="qz-confete">' + new Array(18).join('<i></i>') + '</div></div>');
  };

  /* ---------------- render ---------------- */
  function garantirRaiz() {
    if (raiz) return raiz;
    raiz = document.createElement('main'); raiz.id = 'quiz'; raiz.className = 'qz';
    var app = $('#app'); app.parentNode.insertBefore(raiz, app);
    raiz.addEventListener('click', clique); raiz.addEventListener('submit', enviar); raiz.addEventListener('input', digitar);
    return raiz;
  }
  function assinatura(t) {
    var e = est(); if (t === 'intro') return 'intro';
    return t + '|' + [ok('muse'), ok('muse_agente'), !!C().link(), ok(t), passo(t).feito, (e.videos || []).length, JSON.stringify(sub[t] || null), sub[t + 'Q'] || 0].join(',');
  }
  function pintar(forcar) {
    var t = telaAtual(), a = assinatura(t);
    if (!forcar && a === chaveTela) return;
    var mudouTela = !chaveTela || chaveTela.split('|')[0] !== t;
    var foco = document.activeElement && raiz.contains(document.activeElement) && /INPUT/.test(document.activeElement.tagName);
    if (!forcar && !mudouTela && foco) return;
    chaveTela = a;
    raiz.innerHTML = T[t]();
    raiz.classList.toggle('qz-em-intro', t === 'intro');
    document.body.classList.add('qz-on');
    if (mudouTela) { window.scrollTo(0, 0); if (t === 'intro') iniciarIntro(); }
    vigiar(t);
  }
  /* telas que esperam o Muse: confere o estado a cada 4 s (só enquanto a tela está aberta) */
  function vigiar(t) {
    clearInterval(poll);
    var espera = (t === 'muse' && ok('muse') && !ok('muse_agente') && C().link()) || ((t === 'youtube' || t === 'instagram' || t === 'shopee') && !ok(t)) || t === 'video';
    if (!espera) return;
    poll = setInterval(function () { if (document.hidden) return; C().api('estado').then(function (e) { C().est().passos = e.passos; Object.assign(C().est(), e); pintar(false); }).catch(function () {}); }, 4000);
  }
  function iniciarIntro() {
    clearTimeout(introTimer);
    introTimer = setTimeout(function () { var b = raiz.querySelector('.qz-cena-fim .qz-bt'); if (b) b.focus(); }, 15000);
  }
  function msg(el, t) { var m = (el.closest('.qz-tela') || raiz).querySelector('.qz-msg'); if (m) m.textContent = t || ''; }

  function copiar(txt, bt) {
    var fim = function () { if (bt) { var o = bt.textContent; bt.textContent = 'Copiado ✓'; bt.classList.add('ok'); setTimeout(function () { bt.textContent = o; bt.classList.remove('ok'); }, 1600); } };
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(fim, function () { window.prompt('Copie:', txt); }); else window.prompt('Copie:', txt);
  }
  function clique(e) {
    var b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.hasAttribute('data-copiar-token')) { var l = C().link(); return l && copiar(l.token, b); }
    if (b.dataset.esc) {
      var t = telaAtual(); sub[t] = sub[t] || {}; sub[t][b.dataset.esc] = b.dataset.esc === 'duracao_min' ? Number(b.dataset.v) : b.dataset.v;
      return pintar(true);
    }
    var q = b.dataset.q; if (!q) return;
    if (q === 'intro-fim') { LS('abx_intro_visto', '1'); clearTimeout(introTimer); return pintar(true); }
    if (q === 'agente-link') { b.disabled = true; return C().api('agente_link').then(function (j) { C().link(j); pintar(true); }).catch(function (x) { C().toast(x.message); b.disabled = false; }); }
    if (q === 'pular') { b.disabled = true; return C().api('pular', { tipo: b.dataset.tipo }).then(function () { return C().api('estado'); }).then(function (e) { Object.assign(C().est(), e); pintar(true); }).catch(function (x) { C().toast(x.message); b.disabled = false; }); }
    var g = b.dataset.g;
    if (q === 'proxima') { sub[g + 'Q'] = (sub[g + 'Q'] || 0) + 1; return pintar(true); }
    if (q === 'voltar') { sub[g + 'Q'] = Math.max(0, (sub[g + 'Q'] || 0) - 1); return pintar(true); }
    if (q === 'salvar') {
      var dados = Object.assign({}, sub[g] || {});
      if (g === 'nicho') { dados.canal_nome = dados.canal_nome || perfil().canal_nome || perfil().canal_nome_youtube; }
      b.disabled = true; b.textContent = 'Salvando…';
      return C().api('perfil', { perfil: dados }).then(function () { return C().api('estado'); }).then(function (e) { Object.assign(C().est(), e); sub[g] = null; sub[g + 'Q'] = 0; pintar(true); })
        .catch(function (x) { msg(b, x.message); b.disabled = false; b.textContent = 'Salvar e continuar'; });
    }
    if (q === 'painel') { LS('abx_quiz_fim', (est().empresa || {}).id || '1'); esconder(); C().painel(); }
  }
  function digitar(e) {
    var i = e.target; if (!i.dataset || !i.dataset.campo) return;
    var t = telaAtual(); sub[t] = sub[t] || {}; sub[t][i.dataset.campo] = i.value;
    chaveTela = assinatura(t); /* não redesenha enquanto digita */
    var bt = raiz.querySelector('[data-q="proxima"],[data-q="salvar"]');
    if (bt && t === 'nicho') { var q = sub.nichoQ || 0; bt.disabled = q === 0 ? i.value.trim().length < 2 : q === 2 ? i.value.trim().length < 2 : bt.disabled; }
  }
  function enviar(e) {
    var f = e.target; e.preventDefault();
    var b = f.querySelector('button[type=submit]'); b.disabled = true; msg(f, '');
    var fim = function () { return C().api('estado').then(function (x) { Object.assign(C().est(), x); pintar(true); }); };
    var p = f.id === 'qz-f-muse' ? C().api('muse_conectar', { chave: f.chave.value }).then(function () { C().toast('Muse conectado.'); return fim(); })
      : f.id === 'qz-f-video' ? C().api('video_criar', { tema: f.tema.value }).then(function () { C().toast('Vídeo na produção.'); return fim(); }) : Promise.resolve();
    p.catch(function (x) { msg(f, x.message); }).then(function () { if (document.body.contains(b)) b.disabled = false; });
  }
  /* copiar prompt funciona também no painel (fora do quiz) */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-copiar-txt]'); if (!b) return;
    var pre = $('#qz-p-' + b.dataset.copiarTxt); copiar(pre ? pre.textContent : '', b);
  });
  function esconder() { clearInterval(poll); clearTimeout(introTimer); if (raiz) { raiz.hidden = true; raiz.innerHTML = ''; } chaveTela = null; document.body.classList.remove('qz-on'); }

  window.ABX_QUIZ = {
    ativo: function (e) { var emp = (e.empresa || {}).id || '1'; return !todosFeitos(e) || LS('abx_quiz_fim') !== String(emp); },
    render: function (forcar) { garantirRaiz().hidden = false; var st = $('#status'); if (st) st.hidden = true; pintar(!!forcar); },
    esconder: esconder,
    /* bloco usado nas telas do painel: conectar pelo Muse (não existe conexão nativa) */
    blocoConexao: function (tipo) {
      return caixaPrompt(tipo, promptConexao(tipo)) + '<ol class="qz-passos"><li>Toque em <b>Copiar</b>.</li><li>Abra o seu Muse e cole numa conversa.</li><li>Siga o que ele pedir. Quando terminar, ele avisa o Abacaxy e esta tela fica verde.</li></ol>';
    }
  };
})();

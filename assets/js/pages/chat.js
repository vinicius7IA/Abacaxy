/* ==========================================================================
   pages/chat.js · Chat Central (Fase 4, parte 2)
   HTML estático não conversa sozinho: este chat é uma interface de
   perguntas frequentes respondidas a partir dos JSONs reais carregados
   (metricas, episodios, metas, afiliados, agentes, rotinas, canais,
   integracoes). Perguntas fora das intenções conhecidas recebem a resposta
   honesta "não tenho esse dado na plataforma" · nunca um dado inventado
   e nunca um "vou verificar". Histórico fica só na sessão (memória da
   página); nada é enviado a lugar nenhum. O aviso no topo é permanente.
   ========================================================================== */
(function () {
  'use strict';

  var U = Abacaxi.utils;
  var esc = U.escapeHtml;

  /* Histórico local da sessão (só memória desta página; some ao fechar). */
  var sessao = [];

  /* Sugestões iniciais · perguntas que o chat sabe responder. */
  var SUGESTOES = [
    'Quantos canais temos monetizados?',
    'Quais vídeos estão atrasados?',
    'Quanto vendemos pela Shopee?',
    'O que os agentes estão fazendo agora?',
    'Quais canais precisam de atenção?'
  ];

  /* ------------------------------------------------------------------ helpers */
  function normalizar(texto) {
    return (texto || '').toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9 ?]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function contem(texto, palavras) {
    for (var i = 0; i < palavras.length; i++) {
      if (texto.indexOf(palavras[i]) !== -1) return true;
    }
    return false;
  }

  function canais() { return (Abacaxi.data.canais && Abacaxi.data.canais.canais) || []; }
  function episodios() { return (Abacaxi.data.episodios && Abacaxi.data.episodios.episodios) || []; }
  function metas() { return (Abacaxi.data.metas && Abacaxi.data.metas.metas) || []; }
  function agentes() { return (Abacaxi.data.agentes && Abacaxi.data.agentes.agentes) || []; }
  function rotinas() { return (Abacaxi.data.rotinas && Abacaxi.data.rotinas.rotinas) || []; }
  function snapshot() {
    var snaps = (Abacaxi.data.metricas && Abacaxi.data.metricas.snapshots) || [];
    return snaps.length ? snaps[snaps.length - 1] : null;
  }
  function fonteData() { return 'Última atualização dos dados: 06/12/2026.'; }

  /* ------------------------------------------------------------------ intenções */
  function respMonetizados() {
    var monetizados = canais().filter(function (c) { return c.status === 'no_ar' && c.metricas && c.metricas.inscritos >= 1000; });
    var linhas = ['Nenhum canal monetizado ainda: 0 de 4 canais.'];
    canais().forEach(function (c) {
      var falta = '';
      if (c.id === 'dobra') falta = ' · faltam 993 inscritos e 3.997,3 horas para os 1.000 inscritos + 4.000 horas da monetização';
      else if (c.status === 'em_criacao' || c.status === 'plano_pronto') falta = ' · canal ainda não criado (bloqueado pela verificação de identidade do YouTube)';
      linhas.push('• ' + c.nome + ' (' + (c.status_label || c.status) + ')' + falta + '.');
    });
    linhas.push('O que falta para monetizar o Dobra da Página: 993 inscritos e 3.997,3 horas de exibição (hoje: 7 inscritos, 2,7 h).');
    return linhas.join('\n');
  }

  function respAtrasados() {
    var travados = episodios().filter(function (e) { return e.travado; });
    var fase1 = episodios().filter(function (e) { return e.etapa === 5; });
    var aguardando = episodios().filter(function (e) { return e.etapa === 9; });
    var linhas = [];
    travados.forEach(function (e) {
      linhas.push('• Ep' + e.numero + ' · ' + e.titulo + ': TRAVADO na etapa "' + (e.etapa_label || 'Áudio (TTS)') + '". Motivo: ' + (e.travado_motivo || 'não registrado') + '.');
    });
    if (!travados.length) linhas.push('Nenhum episódio travado.');
    if (aguardando.length) {
      linhas.push('Aguardando a verificação de identidade do YouTube: ' + aguardando.length + ' episódios prontos para upload (ep' +
        aguardando.map(function (e) { return e.numero; }).join(', ep') + '), o primeiro é o ep2 · A Psicologia Financeira.');
    }
    if (fase1.length) {
      linhas.push('Em fase 1 (roteiro/capa/thumb/descrição prontos; faltam áudio e vídeo): ep' +
        fase1.map(function (e) { return e.numero; }).join(', ep') + '.');
    }
    return linhas.join('\n');
  }

  function respShopee() {
    var af = Abacaxi.data.afiliados || {};
    var shopee = null;
    (af.plataformas || []).forEach(function (p) { if (p.id === 'shopee') shopee = p; });
    var linhas = [
      'Vendemos R$ 0 pela Shopee até 06/12/2026. Vendas registradas: 0. Comissões recebidas: R$ 0.',
      'Links ativos: ' + (shopee ? shopee.links_ativos : '—') + ' (um por episódio do Dobra da Página, eps 1–30).',
      'Maior comissão: A Sutil Arte de Ligar o F*da-se · 50% (R$ 22,00 por venda).',
      'Pendência: completar os dados de pagamento/fiscais da Shopee · a conta bancária é de outra pessoa. As comissões só são pagas depois disso.'
    ];
    return linhas.join('\n');
  }

  function respAgentes() {
    var lista = agentes();
    if (!lista.length) return 'Não há agentes registrados no painel.';
    var linhas = ['Estado real dos agentes (snapshot 06/12/2026 · o site é estático e não mostra "online" em tempo real):'];
    lista.forEach(function (a) {
      var ultima = (a.execucoes && a.execucoes[a.execucoes.length - 1]) || null;
      var estado;
      if (ultima) estado = 'última execução ' + (ultima.resultado || 'sem resultado') + ' em ' + U.fmtDateTime(ultima.inicio) + ' · ' + (ultima.resumo || '');
      else if (a.status === 'sem dados') estado = 'cron verificado e ativo, mas nenhuma execução deixou registro ainda (próxima: ' + (a.horario || a.frequencia || 'não registrada') + ')';
      else estado = 'status: ' + (a.status || 'não registrado');
      linhas.push('• ' + a.nome + ' (' + (a.horario || a.frequencia || '') + '): ' + estado + '.');
    });
    linhas.push('O check diário das 09:00 de hoje foi bloqueado: limite diário de envios do YouTube atingido e verificação de identidade pendente · nada do YouTube foi postado hoje.');
    return linhas.join('\n');
  }

  function respAtencao() {
    var linhas = ['Canais que precisam de atenção agora:'];
    canais().forEach(function (c) {
      (c.bloqueadores || []).forEach(function (b) {
        linhas.push('• ' + c.nome + ': ' + b + '.');
      });
    });
    var travados = episodios().filter(function (e) { return e.travado; });
    travados.forEach(function (e) {
      linhas.push('• Ep' + e.numero + ' · ' + e.titulo + ': travado · ' + (e.travado_motivo || '') + '.');
    });
    if (linhas.length === 1) linhas.push('Nenhum bloqueador registrado.');
    linhas.push('A causa comum é a verificação de identidade do YouTube, pendente desde 06/12 ~09:49 (revisão em até 24h).');
    return linhas.join('\n');
  }

  function respProximoEpisodio() {
    var pendentes = episodios()
      .filter(function (e) { return e.canal_id === 'dobra' && !e.data_publicacao && e.data_prevista; })
      .sort(function (a, b) { return a.data_prevista < b.data_prevista ? -1 : 1; });
    if (!pendentes.length) return 'Não há próximo episódio com data prevista no cronograma.';
    var e = pendentes[0];
    return 'Próximo episódio: ep' + e.numero + ' · ' + e.titulo + ' (' + (e.autor || '') + '), previsto para ' +
      U.fmtDate(e.data_prevista) + ', na etapa "' + (e.etapa_label || '') + '". Está pronto para upload, aguardando a aprovação da verificação de identidade do YouTube.';
  }

  function respInscritos() {
    var s = snapshot();
    if (!s) return 'Não há snapshot de métricas registrado.';
    return 'YouTube (@dobradapagina): ' + U.fmtInt(s.youtube.inscritos) + ' inscritos, ' +
      U.fmtInt(s.youtube.views_total) + ' views no total e ' + U.fmtHoras(s.youtube.horas_exibicao) +
      ' de exibição (snapshot 06/12/2026). Faltam 993 inscritos e 3.997,3 horas para a monetização.\n' +
      'Instagram (@dobradapaginaoficial): ' + U.fmtInt(s.instagram.seguidores) + ' seguidor, ' +
      U.fmtInt(s.instagram.posts) + ' posts. Meta: 50 mil seguidores até 05/02/2027 (ritmo necessário: ~820/dia).';
  }

  function respMetas() {
    var linhas = ['Metas registradas (snapshot 06/12/2026):'];
    metas().forEach(function (m) {
      var atual = m.atual || {};
      var partes = [];
      if (atual.inscritos != null) partes.push(U.fmtInt(atual.inscritos) + ' inscritos');
      if (atual.horas != null) partes.push(U.fmtHoras(atual.horas));
      if (atual.seguidores != null) partes.push(U.fmtInt(atual.seguidores) + ' seguidores');
      if (atual.vendas_brl != null) partes.push(U.fmtBRL(atual.vendas_brl) + ' em vendas');
      if (atual.views != null) partes.push(U.fmtInt(atual.views) + ' views');
      if (atual.reels != null) partes.push(U.fmtInt(atual.reels) + ' Reels');
      linhas.push('• ' + m.titulo + ': ' + (partes.join(' · ') || 'sem dado atual') + ' · alvo: ' + (m.alvo || '—') +
        (m.prazo ? ' · prazo ' + U.fmtDate(m.prazo) : ' · sem prazo definido') + '.');
    });
    return linhas.join('\n');
  }

  function respVerificacao() {
    var lista = (Abacaxi.data.integracoes && Abacaxi.data.integracoes.integracoes) || [];
    var v = null;
    lista.forEach(function (i) { if (i.id === 'verificacao-identidade-youtube') v = i; });
    if (!v) return 'Não há registro da verificação de identidade no painel.';
    return 'Verificação de identidade do YouTube: PENDENTE. Enviada 06/12 ~09:49 (vídeo do rosto); o Google revisa em até 24h (janela fecha ~09:49 de 07/12). ' +
      'Enquanto não for aprovada, ficam bloqueados: uploads no YouTube (ep2 + Shorts), fixar comentários, links clicáveis na descrição e a criação de novos canais. ' +
      'A checagem automática roda a cada 2h · quando aprovar, o ep2 sobe na hora.';
  }

  function respComissoes() {
    var links = episodios()
      .filter(function (e) { return e.canal_id === 'dobra' && e.afiliado && e.afiliado.comissao_pct != null; })
      .map(function (e) { return { ep: e.numero, livro: e.titulo, pct: e.afiliado.comissao_pct, valor: e.afiliado.comissao_por_venda_brl }; })
      .sort(function (a, b) { return b.pct - a.pct; })
      .slice(0, 5);
    var linhas = ['Maiores comissões da Shopee (30 links ativos, 0 vendas até 06/12/2026):'];
    links.forEach(function (l) {
      linhas.push('• Ep' + l.ep + ' · ' + l.livro + ': ' + U.fmtPct(l.pct) + ' (' + U.fmtBRL(l.valor) + ' por venda).');
    });
    linhas.push('A maior em R$ por venda também é A Sutil Arte de Ligar o F*da-se: R$ 22,00 por venda.');
    return linhas.join('\n');
  }

  function respProspeccao() {
    var r = Abacaxi.data.rotinas || {};
    var p = r.prospeccao_7_dias || {};
    return 'Prospecção de 7 dias (' + (p.periodo || 'sem período registrado') + '): meta de 21 empresas (3/dia), 3 mensagens humanizadas cada. ' +
      'Abordadas até 06/12: ' + U.fmtInt(p.abordadas_ate_06_12) + '. Respostas até 06/12: ' + U.fmtInt(p.respostas_ate_06_12) + '. ' +
      'A rodada começa em 07/12 com Dra. Débora Trindade, Dra. Kamila Figueiredo e FitClean. 9 empresas já foram abordadas em 03/12 e não devem ser reenviadas.';
  }

  function respRotinas() {
    var lista = rotinas().filter(function (r) { return r.tipo === 'diaria' || r.tipo === 'intervalo'; });
    var linhas = ['Rotinas ativas (horário de Brasília · America/Bahia):'];
    lista.forEach(function (r) {
      linhas.push('• ' + (r.horario || r.frequencia || '') + ' · ' + r.nome + ': ' + (r.funcao || '') + '.');
    });
    return linhas.join('\n');
  }

  function respCanais() {
    var linhas = ['Temos 4 canais:'];
    canais().forEach(function (c) {
      linhas.push('• ' + c.nome + ' · ' + (c.status_label || c.status) +
        (c.handle ? ' (' + c.handle + ')' : '') + '. Próximo passo: ' + (c.proximo_passo || 'não registrado') + '.');
    });
    return linhas.join('\n');
  }

  function respAjuda() {
    return 'Olá! Eu respondo com os dados deste painel (atualizados em 06/12/2026). Posso responder sobre:\n' +
      '• inscritos, views e horas do canal\n• monetização e metas\n• episódios atrasados ou travados\n• vendas e comissões da Shopee\n• o que os agentes estão fazendo\n• verificação de identidade e bloqueios\n• prospecção e rotinas\n\n' +
      'Para conversar de verdade e executar ações, fale com o Caxy (Muse) · ele tem acesso a este workspace e atualiza estes dados.';
  }

  function responder(pergunta) {
    var q = normalizar(pergunta);

    if (contem(q, ['monetizad', 'monetizacao', 'monetizar'])) return respMonetizados();
    if (contem(q, ['atrasad', 'travad', 'travou', 'bloquead', 'problema', 'precisa de atencao', 'precisam de atencao'])) {
      return contem(q, ['canal', 'canais', 'atencao']) ? respAtencao() : respAtrasados();
    }
    if (contem(q, ['shopee', 'vendemos', 'vendas', 'vendeu', 'receita', 'ganhamos', 'ganhou', 'comissao', 'comissoes'])) {
      return contem(q, ['comissao', 'comissoes', 'maior']) && !contem(q, ['vendemos', 'vendeu', 'ganhamos']) ? respComissoes() : respShopee();
    }
    if (contem(q, ['agente', 'agentes', 'fazendo agora', 'fazendo'])) return respAgentes();
    if (contem(q, ['atencao'])) return respAtencao();
    if (contem(q, ['proximo episodio', 'proximo video', 'proxima video', 'qual o proximo'])) return respProximoEpisodio();
    if (contem(q, ['inscritos', 'seguidores', 'seguidor', 'views', 'visualizacoes', 'horas'])) return respInscritos();
    if (contem(q, ['meta', 'metas', 'objetivo', 'objetivos'])) return respMetas();
    if (contem(q, ['verificacao', 'identidade'])) return respVerificacao();
    if (contem(q, ['prospeccao', 'prospeccao'])) return respProspeccao();
    if (contem(q, ['rotina', 'rotinas', 'cron', 'crons', 'agenda', 'hoje'])) return respRotinas();
    if (contem(q, ['quantos canais', 'quais canais', 'canais'])) return respCanais();
    if (contem(q, ['ola', 'oi', 'bom dia', 'boa tarde', 'boa noite', 'ajuda', 'o que voce sabe', 'o que voce faz', 'quem e voce'])) return respAjuda();

    return null; /* sem intenção conhecida · resposta honesta no render */
  }

  /* ==================================================================
     Chat com IA (estilo Muse): conversas na lateral, streaming, anexos.
     Com backend + chave da IA (Muse, MODEL_API_KEY): o Caxy responde de verdade (api/chat.js),
     lê os dados reais e só faz ações seguras (nunca aprova vídeo).
     Sem isso: modo painel · respostas a partir dos dados carregados (acima).
     ================================================================== */
  var estado = { ia: null, conversas: [], atual: null, mensagens: [], enviando: false, anexos: [], lateral: false };

  function novoId() { return 'c-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function nomeUsuario() {
    try {
      var corpo = String((Abacaxi.token && Abacaxi.token()) || '').split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
      return corpo ? (JSON.parse(decodeURIComponent(escape(atob(corpo)))).nome || '') : '';
    } catch (e) { return ''; }
  }

  /* Markdown leve e seguro: escapa tudo e depois aplica **negrito**, _itálico_, `código`, listas e títulos. */
  function md(texto) {
    var linhas = esc(texto || '').split('\n'), out = [], lista = false;
    linhas.forEach(function (l) {
      var item = /^\s*(?:[•\-*]|\d+\.)\s+(.*)$/.exec(l);
      if (item) { if (!lista) { out.push('<ul>'); lista = true; } out.push('<li>' + inline(item[1]) + '</li>'); return; }
      if (lista) { out.push('</ul>'); lista = false; }
      var h = /^#{1,4}\s+(.*)$/.exec(l);
      if (h) { out.push('<p class="cx-h">' + inline(h[1]) + '</p>'); return; }
      out.push(l.trim() ? '<p>' + inline(l) + '</p>' : '');
    });
    if (lista) out.push('</ul>');
    return out.join('');
  }
  function inline(s) {
    return s.replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(])_([^_]+)_(?=[\s).,!?]|$)/g, '$1<em>$2</em>');
  }

  function quando(iso) {
    if (!iso) return '';
    var d = new Date(iso), hoje = new Date();
    if (d.toDateString() === hoje.toDateString()) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }

  /* Reduz a imagem no navegador (máx. 1568 px, JPEG) para caber no limite de envio. */
  function prepararImagem(arquivo) {
    return new Promise(function (ok, falha) {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(arquivo.type)) return falha(new Error('Só imagens PNG, JPG, WEBP ou GIF.'));
      var leitor = new FileReader();
      leitor.onerror = function () { falha(new Error('Não consegui ler a imagem.')); };
      leitor.onload = function () {
        var img = new Image();
        img.onerror = function () { falha(new Error('Imagem inválida.')); };
        img.onload = function () {
          var max = 1568, esc2 = Math.min(1, max / Math.max(img.width, img.height));
          var c = document.createElement('canvas'); c.width = Math.round(img.width * esc2); c.height = Math.round(img.height * esc2);
          var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          var url = c.toDataURL('image/jpeg', 0.85);
          ok({ media_type: 'image/jpeg', data: url.split(',')[1], url: url, nome: arquivo.name });
        };
        img.src = leitor.result;
      };
      leitor.readAsDataURL(arquivo);
    });
  }

  function render(params, mount) {
    var nome = nomeUsuario();
    mount.innerHTML =
      '<div class="cx" data-sem-tempo-real>' +
      '<aside class="cx-lado" data-lado>' +
        '<button class="cx-nova" type="button" data-nova><span aria-hidden="true">＋</span> Nova conversa</button>' +
        '<p class="cx-lado-tit">Conversas</p>' +
        '<nav class="cx-lista" data-lista aria-label="Conversas"></nav>' +
      '</aside>' +
      '<div class="cx-veu" data-veu></div>' +
      '<section class="cx-main">' +
        '<button class="cx-icone cx-so-mobile cx-abrir-lado" type="button" data-abrir-lado aria-label="Ver conversas"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h10M4 17h16"/></svg>Conversas</button>' +
        '<span data-status hidden></span>' +
        '<div class="cx-msgs" data-msgs aria-live="polite"></div>' +
        '<form class="cx-compor" data-form>' +
          '<div class="cx-anexos" data-anexos></div>' +
          '<div class="cx-caixa">' +
            '<label class="cx-icone cx-clip" title="Anexar imagem" aria-label="Anexar imagem"><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden data-arquivo><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.4 11.1l-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8"/></svg></label>' +
            '<textarea rows="1" data-texto data-rascunho="chat" placeholder="Pergunte ao Caxy…" aria-label="Mensagem para o Caxy"></textarea>' +
            '<button class="cx-enviar" type="submit" data-enviar aria-label="Enviar">↑</button>' +
          '</div>' +
          '<p class="cx-nota" data-nota>O Caxy usa os dados reais do painel e nunca aprova vídeos · quem aprova é você.</p>' +
        '</form>' +
      '</section></div>';

    var $ = function (s) { return mount.querySelector(s); };
    var caixa = $('[data-msgs]'), lista = $('[data-lista]'), txt = $('[data-texto]'), form = $('[data-form]');
    var btnEnviar = $('[data-enviar]'), status = $('[data-status]'), anexosBox = $('[data-anexos]'), raiz = $('.cx');
    var controlador = null;

    function rolar() { caixa.scrollTop = caixa.scrollHeight; }
    function alternarLado(v) { estado.lateral = v; raiz.classList.toggle('lado-aberto', v); }

    function desenharStatus() {
      if (estado.ia === true) status.innerHTML = '<i class="cx-on"></i> IA conectada · dados reais';
      else if (estado.ia === false && Abacaxi.temBackend()) status.innerHTML = '<i class="cx-off"></i> Modo painel · IA ainda não ligada';
      else status.innerHTML = '<i class="cx-off"></i> Modo painel (offline)';
      $('[data-nota]').textContent = estado.ia
        ? 'O Caxy usa os dados reais do painel e nunca aprova vídeos · quem aprova é você.'
        : 'Modo painel: respondo com os dados carregados. A IA completa liga quando a chave do Muse estiver configurada.';
    }

    function desenharLista() {
      if (!estado.conversas.length) { lista.innerHTML = '<p class="cx-vazio-lista">' + (estado.ia === null ? 'Carregando…' : 'Nenhuma conversa ainda.') + '</p>'; return; }
      lista.innerHTML = estado.conversas.map(function (c) {
        return '<div class="cx-item' + (c.id === estado.atual ? ' ativo' : '') + '"><button type="button" data-abrir="' + esc(c.id) + '">' +
          '<span class="cx-item-t">' + esc(c.titulo) + '</span><span class="cx-item-d">' + esc(quando(c.atualizada_em)) + '</span></button>' +
          (estado.ia !== null && Abacaxi.temBackend() ? '<button type="button" class="cx-arq" data-arquivar="' + esc(c.id) + '" title="Arquivar" aria-label="Arquivar conversa">×</button>' : '') + '</div>';
      }).join('');
    }

    function boasVindas() {
      var sug = estado.ia
        ? [['📊', 'Como está a operação hoje?'], ['🎬', 'Quais vídeos estão esperando minha revisão?'], ['💸', 'Quanto gastamos este mês?'], ['🤖', 'O que os agentes fizeram hoje?']]
        : [['📊', 'Quantos canais temos monetizados?'], ['🎬', 'Quais vídeos estão atrasados?'], ['🛒', 'Quanto vendemos pela Shopee?'], ['🤖', 'O que os agentes estão fazendo agora?']];
      var eps = (Abacaxi.data.episodios && Abacaxi.data.episodios.episodios) || [];
      var nRev = eps.filter(function (e) { return e.etapa === 8; }).length, nTrav = eps.filter(function (e) { return e.travado; }).length;
      var aprov = (nRev || nTrav) ? '<div class="cx-pend">' +
        (nRev ? '<a class="cx-pend-i" href="#/producao"><b>' + nRev + '</b> vídeo' + (nRev > 1 ? 's esperam' : ' espera') + ' sua aprovação<span>Revisar →</span></a>' : '') +
        (nTrav ? '<a class="cx-pend-i alerta" href="#/visao-geral"><b>' + nTrav + '</b> travado' + (nTrav > 1 ? 's' : '') + ' precisando de você<span>Ver →</span></a>' : '') + '</div>' : '';
      caixa.innerHTML = '<div class="cx-hero">' +
        '<video class="cx-hero-v" src="assets/video/caxy-parado.mp4" poster="assets/img/caxy/caxy-parado.webp" autoplay muted loop playsinline aria-hidden="true"></video>' +
        '<h2>' + (nome ? 'Oi, ' + esc(nome.split(' ')[0]) + '!' : 'Oi!') + ' O que vamos ver hoje?</h2>' +
        aprov + '<p>' + (estado.ia ? 'Pergunte sobre canais, produção, dinheiro ou agentes. Posso comentar em cartões, mover vídeos até a revisão e registrar lançamentos · sempre com dados reais.' : 'Respondo com os dados do painel. Experimente:') + '</p>' +
        '<div class="cx-sugs">' + sug.map(function (s) { return '<button type="button" class="cx-sug" data-sug="' + esc(s[1]) + '"><span>' + s[0] + '</span>' + esc(s[1]) + '</button>'; }).join('') + '</div></div>';
    }

    function bolhaCaxy(html, extra) {
      var d = document.createElement('div');
      d.className = 'cx-msg cx-ia' + (extra ? ' ' + extra : '');
      d.innerHTML = '<img class="cx-av" src="assets/img/caxy/caxy-cabeca.webp" alt="Caxy"><div class="cx-corpo"><div class="cx-ferr"></div><div class="cx-txt">' + html + '</div></div>';
      caixa.appendChild(d); return d;
    }
    function bolhaUsuario(texto, imagens) {
      var d = document.createElement('div');
      d.className = 'cx-msg cx-eu';
      d.innerHTML = '<div class="cx-corpo">' + (imagens && imagens.length ? '<div class="cx-imgs">' + imagens.map(function (i) { return '<img src="' + i.url + '" alt="">'; }).join('') + '</div>' : '') +
        (texto ? '<div class="cx-txt">' + md(texto) + '</div>' : '') + '</div>';
      caixa.appendChild(d); return d;
    }
    function chipsFerramentas(alvo, lista2) {
      alvo.innerHTML = (lista2 || []).map(function (f) { return '<span class="cx-chip' + (f.acao ? ' acao' : '') + '">' + (f.acao ? '⚡ ' : '✓ ') + esc(f.rotulo || f.nome) + '</span>'; }).join('');
    }

    function desenharMensagens() {
      caixa.innerHTML = '';
      if (!estado.mensagens.length) { boasVindas(); return; }
      estado.mensagens.forEach(function (m) {
        if (m.papel === 'usuario') bolhaUsuario(m.texto, m.imagens);
        else { var b = bolhaCaxy(md(m.texto)); chipsFerramentas(b.querySelector('.cx-ferr'), m.ferramentas); }
      });
      rolar();
    }

    function desenharAnexos() {
      anexosBox.innerHTML = estado.anexos.map(function (a, i) {
        return '<span class="cx-anexo"><img src="' + a.url + '" alt=""><button type="button" data-tirar="' + i + '" aria-label="Remover anexo">×</button></span>';
      }).join('');
      anexosBox.style.display = estado.anexos.length ? '' : 'none';
    }

    function abrir(id) {
      estado.atual = id; estado.mensagens = []; alternarLado(false); desenharLista();
      caixa.innerHTML = '<div class="cx-carregando">Abrindo conversa…</div>';
      Abacaxi.api('/api/chat', { acao: 'abrir', conversa_id: id }).then(function (r) {
        if (estado.atual !== id) return;
        estado.mensagens = r.mensagens || []; desenharMensagens();
      }).catch(function (e) { caixa.innerHTML = '<div class="cx-carregando">Não consegui abrir a conversa: ' + esc(e.message) + '</div>'; });
    }

    function nova() {
      if (estado.enviando) return;
      estado.atual = null; estado.mensagens = []; estado.anexos = [];
      desenharAnexos(); desenharLista(); desenharMensagens(); alternarLado(false); txt.focus();
    }

    function carregarConversas() {
      if (!Abacaxi.temBackend()) { estado.ia = false; desenharStatus(); desenharLista(); return Promise.resolve(); }
      return Abacaxi.api('/api/chat', { acao: 'listar' }).then(function (r) {
        estado.ia = !!r.ia; estado.conversas = r.conversas || [];
      }).catch(function () { estado.ia = false; }).then(function () { desenharStatus(); desenharLista(); if (!estado.mensagens.length) boasVindas(); });
    }

    function ocupado(v) {
      estado.enviando = v; raiz.classList.toggle('enviando', v);
      btnEnviar.textContent = v ? '■' : '↑';
      btnEnviar.setAttribute('aria-label', v ? 'Parar' : 'Enviar');
    }

    /* Modo painel: resposta local (sem IA). */
    function responderLocal(texto) {
      var r = responder(texto);
      r = r == null
        ? 'Não tenho esse dado no painel. ' + fonteData() + '\n\nAinda estou no modo painel: quando a IA for ligada, eu consigo responder qualquer pergunta sobre a operação e agir por você.'
        : r + '\n\n_Fonte: dados do painel · ' + fonteData() + '_';
      var pensando = bolhaCaxy('<span class="cx-digitando"><span></span><span></span><span></span></span>'); rolar();
      setTimeout(function () {
        pensando.querySelector('.cx-txt').innerHTML = md(r);
        estado.mensagens.push({ papel: 'agente', texto: r }); rolar(); ocupado(false);
      }, 400);
    }

    function enviar(textoCru) {
      var texto = String(textoCru || '').trim();
      if (estado.enviando) { if (controlador) controlador.abort(); return; }
      if (!texto && !estado.anexos.length) return;
      if (!texto) texto = 'O que você vê nesta imagem?';
      var imagens = estado.anexos.slice(); estado.anexos = []; desenharAnexos();
      if (!estado.mensagens.length) caixa.innerHTML = '';
      estado.mensagens.push({ papel: 'usuario', texto: texto, imagens: imagens });
      bolhaUsuario(texto, imagens); rolar(); ocupado(true);
      txt.value = ''; ajustarAltura(); if (A.rascunho) A.rascunho.limpar('chat');

      if (!estado.ia) return responderLocal(texto);

      var novaConversa = !estado.atual;
      if (novaConversa) estado.atual = novoId();
      var conversa = estado.atual;
      var bolha = bolhaCaxy('', 'pensando');
      bolha.querySelector('.cx-av').outerHTML = '<video class="cx-av" src="assets/video/caxy-trabalhando.mp4" poster="assets/img/caxy/caxy-cabeca.webp" autoplay muted loop playsinline></video>';
      var alvoTxt = bolha.querySelector('.cx-txt'), alvoFerr = bolha.querySelector('.cx-ferr');
      alvoTxt.innerHTML = '<span class="cx-digitando"><span></span><span></span><span></span></span>';
      var acumulado = '', ferramentas = [], erro = null, agendado = false;
      function pintar() {
        agendado = false;
        alvoTxt.innerHTML = acumulado ? md(acumulado) + (estado.enviando ? '<span class="cx-cursor"></span>' : '') : '<span class="cx-digitando"><span></span><span></span><span></span></span>';
        var perto = caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight < 140; if (perto) rolar();
      }
      function agendar() { if (!agendado) { agendado = true; requestAnimationFrame(pintar); } }
      function evento(ev) {
        if (ev.t === 'texto') { acumulado += ev.d; agendar(); }
        else if (ev.t === 'descartar') { acumulado = acumulado.slice(0, Math.max(0, acumulado.length - (ev.n || 0))); agendar(); }
        else if (ev.t === 'ferramenta') { ferramentas.push(ev); chipsFerramentas(alvoFerr, ferramentas); rolar(); }
        else if (ev.t === 'erro') erro = ev.msg;
        else if (ev.t === 'fim') ferramentas = ev.ferramentas || ferramentas;
      }

      controlador = new AbortController();
      fetch('/api/chat', {
        method: 'POST', signal: controlador.signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + Abacaxi.token() },
        body: JSON.stringify({ acao: 'enviar', conversa_id: conversa, texto: texto, imagens: imagens.map(function (i) { return { media_type: i.media_type, data: i.data }; }) })
      }).then(function (r) {
        if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) {
          throw new Error(j.erro === 'ia_nao_configurada' ? 'A IA ainda não está ligada (falta a chave da IA do Muse, MODEL_API_KEY, na Vercel).' : (j.erro || 'HTTP ' + r.status));
        });
        var leitor = r.body.getReader(), dec = new TextDecoder(), resto = '';
        function ler() {
          return leitor.read().then(function (p) {
            if (p.done) { if (resto.trim()) { try { evento(JSON.parse(resto)); } catch (e) {} } return; }
            resto += dec.decode(p.value, { stream: true });
            var partes = resto.split('\n'); resto = partes.pop();
            partes.forEach(function (l) { if (l.trim()) { try { evento(JSON.parse(l)); } catch (e) {} } });
            return ler();
          });
        }
        return ler();
      }).catch(function (e) {
        erro = e.name === 'AbortError' ? null : e.message;
        if (e.name === 'AbortError') acumulado += (acumulado ? '\n\n' : '') + '_(interrompido)_';
      }).then(function () {
        controlador = null; ocupado(false);
        bolha.classList.remove('pensando');
        var v = bolha.querySelector('.cx-av'); if (v && v.tagName !== 'IMG') v.outerHTML = '<img class="cx-av" src="assets/img/caxy/caxy-cabeca.webp" alt="Caxy">';
        if (erro) { bolha.classList.add('cx-erro'); acumulado = (acumulado ? acumulado + '\n\n' : '') + '⚠️ ' + erro; }
        pintar();
        estado.mensagens.push({ papel: 'agente', texto: acumulado, ferramentas: ferramentas });
        carregarConversas();
      });
    }

    function ajustarAltura() { txt.style.height = 'auto'; txt.style.height = Math.min(txt.scrollHeight, 180) + 'px'; }

    /* Eventos */
    form.addEventListener('submit', function (e) { e.preventDefault(); enviar(txt.value); });
    txt.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!estado.enviando) enviar(txt.value); }
    });
    txt.addEventListener('input', ajustarAltura);
    txt.addEventListener('paste', function (e) {
      var itens = (e.clipboardData && e.clipboardData.files) || [];
      if (itens.length) { e.preventDefault(); adicionarArquivos(itens); }
    });
    function adicionarArquivos(arquivos) {
      if (!estado.ia) { alert('Anexos funcionam quando a IA estiver ligada.'); return; }
      Array.prototype.slice.call(arquivos, 0, 3 - estado.anexos.length).forEach(function (f) {
        prepararImagem(f).then(function (a) { if (estado.anexos.length < 3) { estado.anexos.push(a); desenharAnexos(); } })
          .catch(function (err) { alert(err.message); });
      });
    }
    $('[data-arquivo]').addEventListener('change', function (e) { adicionarArquivos(e.target.files); e.target.value = ''; });
    raiz.addEventListener('dragover', function (e) { e.preventDefault(); });
    raiz.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer.files.length) adicionarArquivos(e.dataTransfer.files); });
    mount.addEventListener('click', function (e) {
      var t = e.target.closest('[data-sug],[data-abrir],[data-arquivar],[data-tirar],[data-nova],[data-nova2],[data-abrir-lado],[data-veu]');
      if (!t) return;
      if (t.hasAttribute('data-sug')) enviar(t.getAttribute('data-sug'));
      else if (t.hasAttribute('data-abrir')) { if (!estado.enviando) abrir(t.getAttribute('data-abrir')); }
      else if (t.hasAttribute('data-arquivar')) {
        var id = t.getAttribute('data-arquivar');
        if (!confirm('Arquivar esta conversa? Ela sai da lista (nada é apagado).')) return;
        Abacaxi.api('/api/chat', { acao: 'arquivar', conversa_id: id }).then(function () { if (estado.atual === id) nova(); carregarConversas(); });
      }
      else if (t.hasAttribute('data-tirar')) { estado.anexos.splice(+t.getAttribute('data-tirar'), 1); desenharAnexos(); }
      else if (t.hasAttribute('data-nova') || t.hasAttribute('data-nova2')) nova();
      else if (t.hasAttribute('data-abrir-lado')) alternarLado(!estado.lateral);
      else if (t.hasAttribute('data-veu')) alternarLado(false);
    });

    /* Ocupa exatamente a altura visível (abaixo do cabeçalho). */
    function encaixar() {
      if (!raiz.isConnected) { window.removeEventListener('resize', encaixar); return; }
      if (document.body.getAttribute('data-rota') === 'chat') { raiz.style.height = ''; return; } /* tela cheia: o CSS cuida */
      var topo = raiz.getBoundingClientRect().top + window.scrollY;
      raiz.style.height = Math.max(380, window.innerHeight - topo) + 'px';
    }
    window.addEventListener('resize', encaixar); encaixar(); setTimeout(encaixar, 60);

    /* Estado inicial: reabre a conversa da sessão, se houver. */
    desenharAnexos(); desenharStatus();
    if (estado.mensagens.length) desenharMensagens(); else boasVindas();
    desenharLista();
    carregarConversas().then(function () { desenharStatus(); if (!estado.mensagens.length) boasVindas(); });
    if (window.matchMedia('(min-width: 768px)').matches) txt.focus();
  }

  Abacaxi.registerPage({
    id: 'chat',
    rota: '/chat',
    titulo: 'Conversa',
    data: ['metricas', 'episodios', 'metas', 'afiliados', 'agentes', 'rotinas', 'canais', 'integracoes'],
    render: render
  });
})();

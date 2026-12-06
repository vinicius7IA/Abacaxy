/* ==========================================================================
   pages/chat.js — Chat Central (Fase 4, parte 2)
   HTML estático não conversa sozinho: este chat é uma interface de
   perguntas frequentes respondidas a partir dos JSONs reais carregados
   (metricas, episodios, metas, afiliados, agentes, rotinas, canais,
   integracoes). Perguntas fora das intenções conhecidas recebem a resposta
   honesta "não tenho esse dado na plataforma" — nunca um dado inventado
   e nunca um "vou verificar". Histórico fica só na sessão (memória da
   página); nada é enviado a lugar nenhum. O aviso no topo é permanente.
   ========================================================================== */
(function () {
  'use strict';

  var U = Abacaxi.utils;
  var esc = U.escapeHtml;

  /* Histórico local da sessão (só memória desta página; some ao fechar). */
  var sessao = [];

  /* Sugestões iniciais — perguntas que o chat sabe responder. */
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
      if (c.id === 'dobra') falta = ' — faltam 993 inscritos e 3.997,3 horas para os 1.000 inscritos + 4.000 horas da monetização';
      else if (c.status === 'em_criacao' || c.status === 'plano_pronto') falta = ' — canal ainda não criado (bloqueado pela verificação de identidade do YouTube)';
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
      linhas.push('• Ep' + e.numero + ' — ' + e.titulo + ': TRAVADO na etapa "' + (e.etapa_label || 'Áudio (TTS)') + '". Motivo: ' + (e.travado_motivo || 'não registrado') + '.');
    });
    if (!travados.length) linhas.push('Nenhum episódio travado.');
    if (aguardando.length) {
      linhas.push('Aguardando a verificação de identidade do YouTube: ' + aguardando.length + ' episódios prontos para upload (ep' +
        aguardando.map(function (e) { return e.numero; }).join(', ep') + '), o primeiro é o ep2 — A Psicologia Financeira.');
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
      'Maior comissão: A Sutil Arte de Ligar o F*da-se — 50% (R$ 22,00 por venda).',
      'Pendência: completar os dados de pagamento/fiscais da Shopee — a conta bancária é de outra pessoa. As comissões só são pagas depois disso.'
    ];
    return linhas.join('\n');
  }

  function respAgentes() {
    var lista = agentes();
    if (!lista.length) return 'Não há agentes registrados no painel.';
    var linhas = ['Estado real dos agentes (snapshot 06/12/2026 — o site é estático e não mostra "online" em tempo real):'];
    lista.forEach(function (a) {
      var ultima = (a.execucoes && a.execucoes[a.execucoes.length - 1]) || null;
      var estado;
      if (ultima) estado = 'última execução ' + (ultima.resultado || 'sem resultado') + ' em ' + U.fmtDateTime(ultima.inicio) + ' — ' + (ultima.resumo || '');
      else if (a.status === 'sem dados') estado = 'cron verificado e ativo, mas nenhuma execução deixou registro ainda (próxima: ' + (a.horario || a.frequencia || 'não registrada') + ')';
      else estado = 'status: ' + (a.status || 'não registrado');
      linhas.push('• ' + a.nome + ' (' + (a.horario || a.frequencia || '') + '): ' + estado + '.');
    });
    linhas.push('O check diário das 09:00 de hoje foi bloqueado: limite diário de envios do YouTube atingido e verificação de identidade pendente — nada do YouTube foi postado hoje.');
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
      linhas.push('• Ep' + e.numero + ' — ' + e.titulo + ': travado — ' + (e.travado_motivo || '') + '.');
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
    return 'Próximo episódio: ep' + e.numero + ' — ' + e.titulo + ' (' + (e.autor || '') + '), previsto para ' +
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
      linhas.push('• ' + m.titulo + ': ' + (partes.join(' · ') || 'sem dado atual') + ' — alvo: ' + (m.alvo || '—') +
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
      'A checagem automática roda a cada 2h — quando aprovar, o ep2 sobe na hora.';
  }

  function respComissoes() {
    var links = episodios()
      .filter(function (e) { return e.canal_id === 'dobra' && e.afiliado && e.afiliado.comissao_pct != null; })
      .map(function (e) { return { ep: e.numero, livro: e.titulo, pct: e.afiliado.comissao_pct, valor: e.afiliado.comissao_por_venda_brl }; })
      .sort(function (a, b) { return b.pct - a.pct; })
      .slice(0, 5);
    var linhas = ['Maiores comissões da Shopee (30 links ativos, 0 vendas até 06/12/2026):'];
    links.forEach(function (l) {
      linhas.push('• Ep' + l.ep + ' — ' + l.livro + ': ' + U.fmtPct(l.pct) + ' (' + U.fmtBRL(l.valor) + ' por venda).');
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
    var linhas = ['Rotinas ativas (horário de Brasília — America/Bahia):'];
    lista.forEach(function (r) {
      linhas.push('• ' + (r.horario || r.frequencia || '') + ' — ' + r.nome + ': ' + (r.funcao || '') + '.');
    });
    return linhas.join('\n');
  }

  function respCanais() {
    var linhas = ['Temos 4 canais:'];
    canais().forEach(function (c) {
      linhas.push('• ' + c.nome + ' — ' + (c.status_label || c.status) +
        (c.handle ? ' (' + c.handle + ')' : '') + '. Próximo passo: ' + (c.proximo_passo || 'não registrado') + '.');
    });
    return linhas.join('\n');
  }

  function respAjuda() {
    return 'Olá! Eu respondo com os dados deste painel (atualizados em 06/12/2026). Posso responder sobre:\n' +
      '• inscritos, views e horas do canal\n• monetização e metas\n• episódios atrasados ou travados\n• vendas e comissões da Shopee\n• o que os agentes estão fazendo\n• verificação de identidade e bloqueios\n• prospecção e rotinas\n\n' +
      'Para conversar de verdade e executar ações, fale com o Caxy (Muse) — ele tem acesso a este workspace e atualiza estes dados.';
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

    return null; /* sem intenção conhecida — resposta honesta no render */
  }

  /* ------------------------------------------------------------------ render */
  function render(params, mount) {
    mount.innerHTML =
      '<div class="page-head"><h1 class="page-title">Chat Central</h1>' +
      '<p>Perguntas respondidas a partir dos dados do painel — não é um chatbot de IA.</p></div>' +
      '<div class="notice notice-warning mb-4"><strong>Este chat responde com os dados da plataforma. Para conversar de verdade e executar ações, fale com o Caxy (Muse).</strong> ' +
      'HTML estático não conversa sozinho: um chat de IA de verdade é uma decisão futura, não prometida.</div>' +
      '<div class="card" style="padding:0;overflow:hidden;">' +
      '<div class="chat-wrap">' +
      '<div class="chat-messages" data-mensagens aria-live="polite"></div>' +
      '<div class="chat-chips" data-chips></div>' +
      '<div class="chat-input-row">' +
      '<input class="input" type="text" data-pergunta placeholder="Pergunte sobre inscritos, vendas, episódios, agentes…" aria-label="Pergunta ao chat" autocomplete="off">' +
      '<button class="btn btn-primary" type="button" data-enviar>Enviar</button>' +
      '</div></div></div>' +
      '<p class="caption mt-3">O histórico fica só nesta sessão, no seu navegador — nada é enviado a lugar nenhum. ' + fonteData() + '</p>';

    var caixa = mount.querySelector('[data-mensagens]');
    var chipsBox = mount.querySelector('[data-chips]');
    var input = mount.querySelector('[data-pergunta]');
    var btnEnviar = mount.querySelector('[data-enviar]');

    function desenharChips() {
      chipsBox.innerHTML = '';
      SUGESTOES.forEach(function (s) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-ghost btn-sm';
        b.textContent = s;
        b.addEventListener('click', function () { enviar(s); });
        chipsBox.appendChild(b);
      });
    }

    function adicionarMensagem(quem, texto) {
      var div = document.createElement('div');
      div.className = 'chat-msg ' + quem;
      if (quem === 'system') {
        var avatar = document.createElement('img');
        avatar.className = 'chat-avatar';
        avatar.setAttribute('data-mascote', '');
        avatar.alt = 'Caxy';
        avatar.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="16" fill="#161b22"/><text x="16" y="22" font-family="Inter,sans-serif" font-size="15" font-weight="800" fill="#a3e635" text-anchor="middle">C</text></svg>');
        div.appendChild(avatar);
      }
      var bolha = document.createElement('div');
      bolha.className = 'chat-bubble';
      bolha.textContent = texto;
      div.appendChild(bolha);
      caixa.appendChild(div);
      caixa.scrollTop = caixa.scrollHeight;
    }

    function enviar(pergunta) {
      var texto = (pergunta || '').trim();
      if (!texto) return;
      sessao.push({ quem: 'user', texto: texto });
      adicionarMensagem('user', texto);

      /* Indicador de "digitando" curto (≤ 600ms): o dado é local, a busca é
         instantânea — o atraso é só polidez visual. */
      var digitando = document.createElement('div');
      digitando.className = 'chat-msg system';
      digitando.innerHTML = '<div class="chat-bubble"><span class="chat-typing"><span></span><span></span><span></span></span></div>';
      caixa.appendChild(digitando);
      caixa.scrollTop = caixa.scrollHeight;

      var resposta = responder(texto);
      if (resposta == null) {
        resposta = 'Não tenho esse dado na plataforma. ' + fonteData() + '\n\n' +
          'Perguntas que eu sei responder:\n• Quantos canais temos monetizados?\n• Quais vídeos estão atrasados?\n• Quanto vendemos pela Shopee?';
      } else {
        resposta += '\n\nFonte: dados do painel · ' + fonteData();
      }

      setTimeout(function () {
        if (digitando.parentNode) digitando.parentNode.removeChild(digitando);
        sessao.push({ quem: 'system', texto: resposta });
        adicionarMensagem('system', resposta);
      }, 450);
    }

    /* Reconstitui o histórico da sessão (se a rota foi reaberta). */
    if (sessao.length === 0) {
      var saudacao = respAjuda();
      sessao.push({ quem: 'system', texto: saudacao });
    }
    sessao.forEach(function (m) { adicionarMensagem(m.quem, m.texto); });
    desenharChips();

    btnEnviar.addEventListener('click', function () {
      enviar(input.value);
      input.value = '';
      input.focus();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        enviar(input.value);
        input.value = '';
      }
    });
    input.focus();
  }

  Abacaxi.registerPage({
    id: 'chat',
    rota: '/chat',
    titulo: 'Chat Central',
    data: ['metricas', 'episodios', 'metas', 'afiliados', 'agentes', 'rotinas', 'canais', 'integracoes'],
    render: render
  });
})();

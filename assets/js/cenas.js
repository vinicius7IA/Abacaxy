/* cenas.js · cada etapa do quadro de Produção mostra o agente dessa etapa FAZENDO a tarefa dela.
   Reusa os retratos que já existem (A.avatar: o mesmo rosto de cada pessoa no Escritório); só a pose e a ação mudam por etapa.
   Tudo é SVG + CSS (assets/css/cenas.css): sem imagem nova, sem serviço externo, respeita "reduzir movimento".
   Uso: A.cenas.html('descricao', { tam: 'p' | 'g', vivo: true, atraso: 2 }) */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;

  /* quem faz cada etapa (ids dos agentes do organograma; o rosto vem do id, igual ao Escritório) */
  var PERSONAS = {
    pauta: 'pauteiro', roteiro: 'roteirista-dobra', capa: 'diretor-arte', thumbnail: 'diretor-arte',
    descricao: 'social-infantil-cristao', afiliado: 'gerente-afiliados', audio: 'locutor', montagem: 'editor',
    revisao: 'supervisor', aprovado: 'supervisor', agendado: 'publicador', no_ar: 'publicador'
  };
  var TAREFA = {
    pauta: 'pesquisando a pauta', roteiro: 'escrevendo o roteiro', capa: 'com a capa do livro', thumbnail: 'desenhando a thumbnail',
    descricao: 'escrevendo a descrição', afiliado: 'caçando o link de afiliado', audio: 'gravando a voz', montagem: 'editando na timeline',
    revisao: 'assistindo e conferindo o vídeo', aprovado: 'carimbando a aprovação', agendado: 'marcando no calendário', no_ar: 'empacotando e subindo o vídeo para o YouTube'
  };
  var FUNDO = {
    pauta: '#e3ecff', roteiro: '#efe6ff', capa: '#ffe9d6', thumbnail: '#ffe0ec', descricao: '#dff4ea', afiliado: '#fff1c9',
    audio: '#dcf3f6', montagem: '#e4e8f2', revisao: '#fdf0c8', aprovado: '#d9f3de', agendado: '#e6e1ff', no_ar: '#ffe1de'
  };

  function nomeDe(id) {
    var l = (A.data.agentes && A.data.agentes.agentes) || [];
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i].nome_pessoa || l[i].nome || id;
    return id;
  }
  function busto(id) {
    var svg = A.avatar ? A.avatar(id, { semFundo: true }) : '';
    return '<g class="cn-fig">' + svg.replace(/<svg xmlns="[^"]*"/, '<svg class="cn-busto" x="1" y="18" width="54" height="54"') + '</g>';
  }
  /* braço: ombro (47,66) até a mão; a mão leva o objeto (já dentro do grupo, então se mexe junto) */
  function braco(c, mx, my, extra, cls) {
    var cx = (47 + mx) / 2 + 2, cy = Math.max(my, 62) + 2;
    return '<g class="cn-braco ' + (cls || '') + '"><path d="M47 66Q' + cx + ' ' + cy + ' ' + mx + ' ' + my + '" fill="none" stroke="' + c.roupa + '" stroke-width="6.5" stroke-linecap="round"/>' +
      (extra || '') + '<circle cx="' + mx + '" cy="' + my + '" r="3.4" fill="' + c.pele + '"/></g>';
  }
  var L = function (x1, y1, x2, y2, st) { return '<path d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '" ' + (st || '') + '/>'; };

  var ACAO = {
    /* pauteiro pesquisando: gráfico de tendência + lupa que varre a página */
    pauta: function (c) {
      return '<rect x="58" y="10" width="34" height="32" rx="3" fill="#fff" stroke="#c4d0ee"/>' +
        '<g class="cn-barras" fill="#8b5cf6"><rect x="63" y="30" width="5" height="9"/><rect x="71" y="26" width="5" height="13"/><rect x="79" y="22" width="5" height="17"/></g>' +
        '<path class="cn-traco" d="M62 24L70 19L78 22L88 14" fill="none" stroke="#f5b83d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
        braco(c, 63, 54, '<circle cx="68" cy="45" r="7" fill="rgba(255,255,255,.55)" stroke="#f59e0b" stroke-width="2"/><path d="M63 50L62 54" stroke="#f59e0b" stroke-width="2.4" stroke-linecap="round"/>', 'cn-varre');
    },
    /* roteirista escrevendo: folha que ganha linhas, caneta se mexendo */
    roteiro: function (c) {
      return '<rect x="59" y="9" width="30" height="42" rx="3" fill="#fff" stroke="#cdbdf2"/>' +
        '<g class="cn-linhas" stroke="#8b6bd9" stroke-width="1.8" stroke-linecap="round">' +
        L(64, 17, 84, 17, 'class="l1"') + L(64, 23, 82, 23, 'class="l2"') + L(64, 29, 85, 29, 'class="l3"') + L(64, 35, 78, 35, 'class="l4"') + L(64, 41, 83, 41, 'class="l5"') + '</g>' +
        braco(c, 70, 50, '<path d="M70 50L77 41" stroke="#374151" stroke-width="2.2" stroke-linecap="round"/><path d="M77 41L78.4 38.6" stroke="#f59e0b" stroke-width="2.2" stroke-linecap="round"/>', 'cn-escreve');
    },
    /* capista: segura o livro, que gira mostrando a capa com brilho */
    capa: function (c) {
      return braco(c, 66, 50, '<g class="cn-livro"><rect x="58" y="14" width="26" height="36" rx="2" fill="#c0392b"/><rect x="58" y="14" width="4" height="36" fill="#8e271c"/>' +
        '<rect x="65" y="21" width="15" height="3" rx="1.5" fill="#fde68a"/><rect x="65" y="27" width="11" height="2" rx="1" fill="#fde68a" opacity=".8"/><circle cx="72.5" cy="40" r="4.2" fill="#fbbf24"/><path d="M72.5 36.8l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z" fill="#c0392b"/>' +
        '<rect class="cn-brilho" x="58" y="14" width="7" height="36" fill="#fff" opacity=".0"/></g>', 'cn-segura');
    },
    /* designer desenhando a miniatura 16:9: o traço aparece, a caneta desenha */
    thumbnail: function (c) {
      return '<rect x="57" y="12" width="36" height="22" rx="3" fill="#fff" stroke="#f2b8cf"/>' +
        '<path class="cn-traco" d="M62 29L68 18L75 26L81 16L88 28" fill="none" stroke="#ec4899" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path class="cn-play" d="M71 20v8l7-4z" fill="#ef4444"/>' +
        '<g class="cn-paleta"><circle cx="62" cy="42" r="3" fill="#ef4444"/><circle cx="70" cy="42" r="3" fill="#f59e0b"/><circle cx="78" cy="42" r="3" fill="#22c55e"/><circle cx="86" cy="42" r="3" fill="#3b82f6"/></g>' +
        braco(c, 74, 40, '<path d="M74 40L82 30" stroke="#374151" stroke-width="2.2" stroke-linecap="round"/><path d="M82 30L83.6 27.8" stroke="#ec4899" stroke-width="2.4" stroke-linecap="round"/>', 'cn-desenha');
    },
    /* Sofia na descrição: notebook onde as linhas de texto vão crescendo, cursor piscando */
    descricao: function (c) {
      return '<rect x="58" y="16" width="34" height="24" rx="2.5" fill="#fff" stroke="#9fd6bb"/>' +
        '<g class="cn-texto" fill="#34a56f"><rect class="t1" x="62" y="21" width="22" height="2.4" rx="1.2"/><rect class="t2" x="62" y="26" width="26" height="2.4" rx="1.2"/><rect class="t3" x="62" y="31" width="16" height="2.4" rx="1.2"/></g>' +
        '<rect class="cn-cursor" x="79" y="30" width="1.8" height="4.6" fill="#0f172a"/>' +
        '<path d="M54 42h42l-3 5H57z" fill="#cbd5e1"/>' +
        braco(c, 64, 49, '', 'cn-digita');
    },
    /* Carla caçando o link: etiqueta de preço, elo de corrente que pula, lupa procurando */
    afiliado: function (c) {
      return '<g class="cn-etiqueta"><path d="M60 12h14l9 9-14 14-9-9z" fill="#fff" stroke="#f0c14b" stroke-width="1.6"/><circle cx="65" cy="17" r="1.6" fill="#f0c14b"/><text x="66.5" y="29.5" font-size="8" font-weight="800" fill="#b7791f" font-family="system-ui,sans-serif" transform="rotate(45 68 26)">R$</text></g>' +
        '<g class="cn-elo"><rect x="78" y="31" width="13" height="7" rx="3.5" fill="none" stroke="#2563eb" stroke-width="2.2"/><rect x="85" y="35" width="13" height="7" rx="3.5" fill="none" stroke="#2563eb" stroke-width="2.2" transform="translate(-9 0)"/></g>' +
        '<path class="cn-faisca" d="M88 24l1.2 2.6 2.6 1.2-2.6 1.2L88 31.6l-1.2-2.6-2.6-1.2 2.6-1.2z" fill="#f59e0b"/>' +
        braco(c, 64, 52, '<circle cx="68" cy="43" r="6.5" fill="rgba(255,255,255,.5)" stroke="#2563eb" stroke-width="2"/><path d="M64 48L63 52" stroke="#2563eb" stroke-width="2.4" stroke-linecap="round"/>', 'cn-varre');
    },
    /* locutor gravando: microfone com filtro e ondas de som */
    audio: function () {
      return '<rect x="63" y="16" width="9" height="16" rx="4.5" fill="#475569"/><path d="M59 26a8.5 8.5 0 0 0 17 0M67.5 34v8M62 42h11" fill="none" stroke="#475569" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="67.5" cy="22" r="8" fill="none" stroke="#94a3b8" stroke-width="1" stroke-dasharray="2 2"/>' +
        '<g class="cn-ondas" fill="#0e9bb0"><rect class="o1" x="76" y="26" width="3" height="14" rx="1.5"/><rect class="o2" x="81" y="22" width="3" height="22" rx="1.5"/><rect class="o3" x="86" y="26" width="3" height="14" rx="1.5"/><rect class="o4" x="91" y="29" width="3" height="8" rx="1.5"/></g>' +
        '<path class="cn-arco a1" d="M74 20a8 8 0 0 1 0 10" fill="none" stroke="#0e9bb0" stroke-width="1.6" stroke-linecap="round"/>';
    },
    /* editor: timeline com clipes e cabeça de leitura passando */
    montagem: function (c) {
      return '<rect x="55" y="14" width="40" height="34" rx="3" fill="#1e293b"/>' +
        '<g class="cn-clipes"><rect x="58" y="19" width="14" height="6" rx="1.5" fill="#60a5fa"/><rect x="74" y="19" width="17" height="6" rx="1.5" fill="#a78bfa"/>' +
        '<rect x="58" y="28" width="22" height="6" rx="1.5" fill="#34d399"/><rect x="82" y="28" width="9" height="6" rx="1.5" fill="#fbbf24"/>' +
        '<rect x="58" y="37" width="10" height="6" rx="1.5" fill="#f472b6"/><rect x="70" y="37" width="21" height="6" rx="1.5" fill="#60a5fa"/></g>' +
        '<g class="cn-cabeca"><path d="M61 15v31" stroke="#f8fafc" stroke-width="1.6"/><path d="M58.5 14h5l-2.5 3.5z" fill="#ef4444"/></g>' +
        braco(c, 62, 54, '', 'cn-mouse');
    },
    /* verificador assistindo: tela com play, barra enchendo e o check aparecendo */
    revisao: function () {
      return '<rect x="56" y="12" width="38" height="26" rx="3" fill="#0f172a"/>' +
        '<path class="cn-play" d="M70 19v12l10-6z" fill="#f8fafc"/>' +
        '<rect x="60" y="33" width="30" height="2.4" rx="1.2" fill="#334155"/><rect class="cn-barra" x="60" y="33" width="30" height="2.4" rx="1.2" fill="#f5b83d"/>' +
        '<g class="cn-check"><circle cx="86" cy="20" r="7" fill="#22c55e"/><path class="ck" d="M82.5 20l2.5 2.6 4.5-5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>' +
        '<path d="M60 44h30M64 49h22" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/>';
    },
    /* aprovação: o carimbo desce e o selo de aprovado aparece */
    aprovado: function (c) {
      return '<rect x="56" y="48" width="36" height="5" rx="2" fill="#cbd5e1"/>' +
        '<g class="cn-selo"><circle cx="74" cy="32" r="13" fill="#22c55e" opacity=".92"/><circle cx="74" cy="32" r="10" fill="none" stroke="#fff" stroke-width="1.2" stroke-dasharray="2 2"/><path class="ck" d="M67.5 32.5l4.8 5 9-10" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></g>' +
        braco(c, 66, 42, '<rect x="60" y="30" width="12" height="4" rx="2" fill="#475569"/><rect x="64" y="22" width="4" height="9" rx="2" fill="#92400e"/>', 'cn-carimba');
    },
    /* publicador agendando: calendário com o dia marcado e o relógio girando */
    agendado: function () {
      return '<rect x="56" y="12" width="36" height="34" rx="3" fill="#fff" stroke="#bcb2f2"/><rect x="56" y="12" width="36" height="9" rx="3" fill="#7c5cff"/>' +
        '<g fill="#cfc8f6"><circle cx="63" cy="28" r="1.8"/><circle cx="70" cy="28" r="1.8"/><circle cx="77" cy="28" r="1.8"/><circle cx="84" cy="28" r="1.8"/><circle cx="63" cy="35" r="1.8"/><circle cx="70" cy="35" r="1.8"/><circle cx="84" cy="35" r="1.8"/><circle cx="63" cy="42" r="1.8"/><circle cx="70" cy="42" r="1.8"/></g>' +
        '<circle class="cn-dia" cx="77" cy="35" r="3.6" fill="#7c5cff"/>' +
        '<g class="cn-relogio"><circle cx="86" cy="46" r="10" fill="#fff" stroke="#7c5cff" stroke-width="2"/><path class="ponteiro" d="M86 46V39" stroke="#1e1b4b" stroke-width="2" stroke-linecap="round"/><path d="M86 46l4 2" stroke="#7c5cff" stroke-width="2" stroke-linecap="round"/></g>';
    },
    /* publicador no ar: fecha a caixa do vídeo e a envia para o YouTube */
    no_ar: function (c) {
      return '<g class="cn-yt"><rect x="73" y="9" width="22" height="15" rx="4" fill="#ef4444"/><path d="M81.5 12.6v7.8l6.6-3.9z" fill="#fff"/></g>' +
        '<g class="cn-setas" fill="none" stroke="#ef4444" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M70 36v-7M67.5 31.5L70 29l2.5 2.5"/></g>' +
        '<g class="cn-caixa"><path d="M58 40h24v17H58z" fill="#d6a15f"/><path d="M58 40h24l-3-5H61z" fill="#e8b878" class="cn-tampa"/><rect x="67" y="40" width="6" height="17" fill="#f5deb3" opacity=".8"/><path d="M66.5 47v6l5-3z" fill="#ef4444"/></g>' +
        braco(c, 60, 56, '', 'cn-empurra');
    }
  };

  /* html(fase, opcoes) → SVG da cena. tam: 'p' (cartão) | 'g' (cabeçalho da coluna). vivo: anima. atraso: defasa a animação. */
  function html(fase, o) {
    o = o || {};
    var f = ACAO[fase] ? fase : 'pauta', id = PERSONAS[f], c = A.avatarCores ? A.avatarCores(id) : { pele: '#eec19a', roupa: '#2f6fed', fundo: '#dbe7ff' };
    var nome = nomeDe(id), rot = nome + ' ' + TAREFA[f];
    return '<svg class="cn cn-' + f + ' cn-' + (o.tam === 'g' ? 'g' : 'p') + (o.vivo ? ' cn-vivo' : '') + '" viewBox="0 0 96 72" role="img" aria-label="' + A.utils.escapeHtml(rot) + '"' +
      (o.atraso ? ' data-estilo="--cn-atraso:' + (-((o.atraso * 0.37) % 2.4)).toFixed(2) + 's"' : '') + '><title>' + A.utils.escapeHtml(rot) + '</title>' +
      '<rect class="cn-fundo" width="96" height="72" rx="9" fill="' + FUNDO[f] + '"/>' + busto(id) + ACAO[f](c) + '</svg>';
  }
  A.cenas = { html: html, personas: PERSONAS, tarefas: TAREFA };
})();
